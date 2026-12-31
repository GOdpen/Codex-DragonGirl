import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { setImmediate } from 'node:timers/promises';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { useNativeComposerCapture } from '../../src/core/platform.js';
import { COMPOSER_ANCHOR_GRACE } from '../../src/shared/composer-placement.js';
import { observeWindowsComposer } from '../../src/workers/windows-composer.js';

// 无界面测试直接运行悬浮条控制器，隔离 Electron 和桌宠窗口，不启动采集或账本。
const hook = registerHooks({
  // 原生边界全部置空，误用时立即报错。
  resolve(specifier, context, nextResolve) {
    if (specifier === 'electron') return { shortCircuit: true,
      url: 'data:text/javascript,export const BrowserWindow=null,ipcMain=null,screen=null,shell=null,systemPreferences=null' };
    if (specifier === './companion.js') return { shortCircuit: true, url: 'data:text/javascript,export const Companion=null' };
    return nextResolve(specifier, context);
  },
});
let ComposerOverlay;
try { ({ ComposerOverlay } = await import('../../src/main/composer-overlay.js')); }
finally { hook.deregister(); }

// 构造已在同一宿主上确认的用量位置，后续只喂入内存中的窗口快照和视频坐标。
function trackedOverlay() {
  const frame = { id: 11, x: 10, y: 10, width: 1200, height: 800 };
  const host = { home: '/fixture', pid: 77, windows: [frame], frontmost: true };
  const overlay = Object.assign(Object.create(ComposerOverlay.prototype), {
    monitor: { instances: [host], processes: [host] }, target: { ...host, frame },
    // 内存夹具假定有数据，禁止读取真实录屏权限。
    capturePermission: () => 'granted', usage: {}, nativeCapture: true,
    // 仅跳过线程、窗口创建和外部通知，真实布局逻辑会在读取系统窗口前结束。
    ensureWorker() {}, ensureWindow() {}, onStatus() {},
  });
  const anchor = { width: 1200, height: 800, scale: 1, dark: false, left: .3, right: .68, y: .95 };
  overlay.acceptAnchor({ anchor });
  overlay.acceptAnchor({ anchor });
  assert.equal(overlay.anchor.right, anchor.right);
  return { overlay, anchor, host };
}

// 短暂重排和视频尺寸变化都不能绕过连续帧确认，真实模型名变化仍应及时跟随。
test('输入栏拒绝单帧小跳动与跨分辨率误定位，连续确认才移动', () => {
  const { overlay, anchor } = trackedOverlay();
  for (const noise of [{ right: anchor.right - 16 / anchor.width }, { y: anchor.y - 8 / anchor.height },
    { width: 1202, height: 801, right: .92 }, { width: 2400, height: 1600, scale: 2, right: .9 }]) {
    overlay.acceptAnchor({ anchor: { ...anchor, ...noise } });
    assert.equal(overlay.anchor.right, anchor.right);
    assert.equal(overlay.anchor.y, anchor.y);
    overlay.acceptAnchor({ anchor });
  }
  const longer = { ...anchor, right: .53 };
  overlay.acceptAnchor({ anchor: longer });
  overlay.acceptAnchor({ anchor: null });
  overlay.acceptAnchor({ anchor: longer });
  assert.equal(overlay.anchor.right, anchor.right, '丢帧会打断连续确认');
  overlay.acceptAnchor({ anchor: longer });
  assert.equal(overlay.anchor.right, longer.right);
});

// 无界面回归：视频停顿前后的两帧不能拼成连续确认，同一位置换采样比例则不应卡住。
test('输入栏丢弃超时的待确认位置，同一工具栏的不同分辨率可连续确认', t => {
  t.mock.timers.enable({ apis: ['Date'], now: 100000 });
  const { overlay, anchor } = trackedOverlay();
  const moved = { ...anchor, right: .56 };
  overlay.acceptAnchor({ anchor: moved });
  t.mock.timers.tick(COMPOSER_ANCHOR_GRACE + 1);
  overlay.acceptAnchor({ anchor: moved });
  assert.notEqual(overlay.anchor?.right, moved.right);
  overlay.acceptAnchor({ anchor: { ...moved, width: 2400, height: 1600, scale: 2 } });
  assert.equal(overlay.anchor.right, moved.right);
  assert.equal(overlay.anchor.scale, 2);
});

// 宿主快照先于新画面到达时，不得把旧圆环按新的窗口宽度拉伸到错误坐标。
test('输入栏随窗口平移，改变尺寸后等新帧再定位', () => {
  const { overlay, anchor, host } = trackedOverlay();
  host.windows = [{ ...host.windows[0], x: 160 }];
  overlay.syncHost();
  assert.equal(overlay.target.frame.x, 160);
  assert.equal(overlay.anchor.right, anchor.right);
  host.windows = [{ ...host.windows[0], width: 1280 }];
  overlay.syncHost();
  assert.equal(overlay.anchor, null);
  overlay.acceptAnchor({ anchor });
  assert.equal(overlay.anchor, null, '迟到的单个旧帧不能让文字重现');
  const resized = { ...anchor, width: 1280, right: .64 };
  overlay.acceptAnchor({ anchor: resized });
  overlay.acceptAnchor({ anchor: resized });
  assert.equal(overlay.anchor.right, resized.right);
});

// 反馈机型为 22621.4541。无法识别的 Windows 版本也不尝试图形捕获。
test('只在有系统修复的 Windows 版本上使用 Chromium 视频', () => {
  for (const release of ['10.0.19045', '10.0.22621.4541', '10.0.22631', 'unknown'])
    assert.equal(useNativeComposerCapture('win32', release), true);
  for (const release of ['10.0.26100', '10.0.26200']) assert.equal(useNativeComposerCapture('win32', release), false);
  assert.equal(useNativeComposerCapture('darwin', '25.0.0'), false);
});

// 加载实际渲染入口，用可控制的媒体流统计请求数，无需访问桌面或摄像头。
test('窗口捕获串行、忽略迟到结果、连续失败暂停，关闭时释放全部资源', async t => {
  const events = [], reports = [], requests = [];
  let target, video, unload;
  t.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: 100000 });
  // 每次导入的模块只在本测试进程中使用临时浏览器对象。
  function replace(key, value) {
    const saved = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => { if (saved) Object.defineProperty(globalThis, key, saved); else delete globalThis[key]; });
  }
  replace('window', { composerUsage: {
    onContent() {}, onTarget(callback) { target = callback; }, anchor(value) { reports.push(value); },
  }, addEventListener(name, callback) { if (name === 'unload') unload = callback; } });
  replace('document', {
    getElementById: () => ({ getContext: () => ({}) }),
    createElement: name => name === 'video' ? (video = { readyState: 0, async play() {} }) : { getContext: () => ({}) },
  });
  replace('HTMLMediaElement', { HAVE_CURRENT_DATA: 2 });
  replace('navigator', { mediaDevices: {
    // 保留未完成的请求，可按指定顺序模拟拒绝、窗口退出及返回聊天。
    getUserMedia(options) {
      const request = Promise.withResolvers();
      events.push(options.video.mandatory.chromeMediaSourceId);
      requests.push(request);
      return request.promise;
    },
  } });
  // 一个轨道既能由系统结束，也能由窗口主动停止。
  function open(request) {
    const track = Object.assign(new EventTarget(), { readyState: 'live', stop() { this.readyState = 'ended'; } });
    request.resolve({ getTracks: () => [track], getVideoTracks: () => [track] });
    return track;
  }
  await import('../../src/renderer/composer-usage.js');
  for (let generation = 1; generation <= 50; generation++) target({ generation, sourceId: 'window:' + generation });
  assert.equal(events.length, 1);
  const late = open(requests[0]);
  await setImmediate();
  assert.equal(late.readyState, 'ended');
  assert.deepEqual(events, ['window:1', 'window:50']);
  // 短暂起播也算一次失败，不能靠反复触发 ended 刷新重试额度。
  const short = open(requests[1]);
  await setImmediate();
  short.dispatchEvent(new Event('ended'));
  for (const delay of [2000, 4000, 8000, 16000, 32000]) {
    const count = requests.length;
    t.mock.timers.tick(delay - 1);
    assert.equal(requests.length, count);
    t.mock.timers.tick(1);
    assert.equal(requests.length, count + 1);
    requests.at(-1).reject(Error('采集失败'));
    await setImmediate();
  }
  assert.equal(reports.at(-1).paused, true);
  t.mock.timers.tick(600000);
  assert.equal(events.length, 7);
  target(null);
  target({ generation: 51, sourceId: 'window:51' });
  const live = open(requests.at(-1));
  await setImmediate();
  assert.ok(video.srcObject);
  unload();
  live.dispatchEvent(new Event('ended'));
  t.mock.timers.tick(60000);
  assert.equal(live.readyState, 'ended');
  assert.equal(video.srcObject, null);
  assert.equal(events.length, 8);
});

// 模拟无响应的宿主以及 error 和 close 连续到达，不能并发启动或持续重试。
test('Windows 兼容采样限制阻塞时间，关闭时取消在途采样和退避', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const children = [], reports = [];
  // 两个独立管道与实际桥保持一致，测试不会读取系统窗口。
  function launch() {
    const child = Object.assign(new EventEmitter(), { stdin: new PassThrough(), stdout: new PassThrough(),
      kill() { this.killed = true; this.emit('close'); } });
    children.push(child);
    return child;
  }
  const stop = observeWindowsComposer({}, (anchor, paused) => reports.push({ anchor, paused }), launch);
  t.mock.timers.tick(3000);
  assert.equal(children[0].killed, true);
  t.mock.timers.tick(2000);
  assert.equal(children.length, 2);
  children[1].emit('error', Error('模拟中断'));
  stop();
  t.mock.timers.tick(600000);
  assert.equal(children.length, 2);
  assert.equal(reports.length, 2);
  assert.ok(children.every(item => item.killed));
});
