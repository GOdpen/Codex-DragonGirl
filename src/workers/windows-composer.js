import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { nativeBridgePath } from '../core/platform.js';
import { detectComposerAnchor, expiredComposerAnchor, normalizedComposerAnchor } from '../shared/composer-anchor.js';
import { COMPOSER_ANCHOR_GRACE, COMPOSER_RETRY_DELAYS, COMPOSER_STABLE_MS } from '../shared/composer-placement.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));

// 兼容采样与常驻窗口桥分开运行。命令行只传宿主身份，灰度数据只进入当前 Worker。
function launchSampler({ pid, id }) {
  return spawn(nativeBridgePath(ROOT), ['--composer', String(pid), String(id)], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
}

// 一个本地对话同一时间只有一个采样请求。宿主失效时不回退到 Windows 图形捕获。
export function observeWindowsComposer(host, report, launch = launchSampler) {
  let child, timer, failures = 0;

  // 停用和超时都先让迟到的管道事件失效，再结束可能正在等待宿主绘制的进程。
  function stop() {
    clearTimeout(timer);
    const active = child;
    child = null;
    active?.kill();
  }

  // 错误、超时和退出可能相继到达，一次失败只消耗一次重试机会。
  function retry() {
    stop();
    const delay = COMPOSER_RETRY_DELAYS[failures++];
    report(null, delay === undefined);
    if (delay !== undefined) timer = setTimeout(start, delay);
  }

  // 只有前一帧已完成识别才会发出下一次请求，避免宿主卡住时堆积采样。
  function start() {
    try { child = launch(host); } catch { retry(); return; }
    const active = child;
    let header, previous, previousAt = 0, firstFrameAt, size;
    // 只处理当前管道的故障，取消操作不会触发重启。
    const failed = () => { if (child === active) retry(); };
    // 每次都给同步的 PrintWindow 设置独立的等待上限。
    function request() {
      timer = setTimeout(failed, 3000);
      active.stdin.write('frame\n');
    }
    active.once('error', failed);
    active.once('close', failed);
    active.stdin.on('error', failed);
    active.stdout.on('error', failed);
    // 管道可能拆开任意字节。先读三个小端整数，再按核实后的尺寸读取一条灰度带。
    active.stdout.on('readable', () => {
      if (child !== active) return;
      header ??= active.stdout.read(12);
      if (!header) return;
      if (header.length !== 12) { failed(); return; }
      const width = header.readUInt32LE(0), height = header.readUInt32LE(4), band = header.readUInt32LE(8);
      let anchor = null;
      // 全零头表示绘制时尺寸发生变化，不读取任何像素。
      if (width || height || band) {
        if (width < 400 || width > 8192 || height < 300 || height > 8192 || band !== Math.min(330, height)) { failed(); return; }
        const pixels = active.stdout.read(width * band);
        if (!pixels) return;
        if (pixels.length !== width * band) { failed(); return; }
        const now = Date.now();
        firstFrameAt ??= now;
        if (now - firstFrameAt >= COMPOSER_STABLE_MS) failures = 0;
        // 与视频采集一致，尺寸变化完全重置，遮挡超时只保留已确认的分栏信息。
        if (size !== width + ':' + height) previous = null;
        else if (now - previousAt > COMPOSER_ANCHOR_GRACE) previous = expiredComposerAnchor(previous);
        size = width + ':' + height;
        const found = detectComposerAnchor({ width, height: band, pixels }, previous);
        if (found && !found.obscured) { previous = found; previousAt = now; }
        anchor = normalizedComposerAnchor(found, width, height, band);
      }
      clearTimeout(timer);
      header = null;
      timer = setTimeout(request, 500);
      report(anchor, false);
    });
    request();
  }
  start();
  return stop;
}
