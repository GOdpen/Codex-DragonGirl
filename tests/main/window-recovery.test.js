import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import { loadUntilClosed } from '../../src/main/window-recovery.js';

// 纯内存窗口复现原生关闭后导航一直没有回执，不需要运行桌面应用。
test('页面在加载途中关闭时释放等待，迟来的导航失败不会影响新窗口', { timeout: 2000 }, async () => {
  const win = new EventEmitter();
  const navigation = Promise.withResolvers();
  win.loadURL = () => navigation.promise;
  const loading = loadUntilClosed(win, 'fixture.html');
  win.emit('closed');
  await loading;
  navigation.reject(new Error('ERR_ABORTED'));
  assert.equal(win.listenerCount('closed'), 0);
});

// 提出关闭请求和真正销毁是两件事，取消关闭后仍应等待完整页面并报告实际加载错误。
test('取消关闭后不提前结束加载，成功和失败都释放监听', async () => {
  for (const fail of [false, true]) {
    const win = new EventEmitter();
    const navigation = Promise.withResolvers();
    win.loadURL = () => navigation.promise;
    const loading = loadUntilClosed(win, 'fixture.html');
    win.emit('close');
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(win.listenerCount('closed'), 1);
    if (fail) {
      navigation.reject(new Error('导航失败'));
      await assert.rejects(loading, /导航失败/);
    } else {
      navigation.resolve();
      await loading;
    }
    assert.equal(win.listenerCount('closed'), 0);
  }
});
