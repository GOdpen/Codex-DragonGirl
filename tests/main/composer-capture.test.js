import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { useNativeComposerCapture } from '../../src/core/platform.js';
import { observeWindowsComposer } from '../../src/workers/windows-composer.js';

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
