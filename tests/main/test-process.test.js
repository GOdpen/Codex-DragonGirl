import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { waitForTestExit } from '../../scripts/test-process.mjs';

// 纯内存模拟子进程信号，不创建窗口，不向任何实际应用发送信号。
test('测试进程正常退出时，即使日志描述符尚未关闭也能立即继续', async () => {
  const child = new EventEmitter();
  const result = waitForTestExit(child);
  child.emit('exit', 0, null);
  assert.deepEqual(await result, { code: 0, signal: null, timedOut: false });
});

// 超时后自行清理并返回零也必须记为失败，不能把超时折算成成功。
test('超时后区分自行清理与忽略退出请求，不阻塞下一个测试', async () => {
  for (const stuck of [false, true]) {
    const child = Object.assign(new EventEmitter(), { exitCode: null, signalCode: null });
    const signals = [];
    // 第二个用例模拟 Playwright 卡在终止回调，只有强制结束时才上报退出。
    child.kill = (signal = 'SIGTERM') => {
      signals.push(signal);
      if (!stuck) child.emit('exit', 0, null);
      else if (signal === 'SIGKILL') child.emit('exit', null, signal);
    };
    const result = await waitForTestExit(child, 5, 5);
    assert.equal(result.timedOut, true);
    assert.deepEqual(signals, stuck ? ['SIGTERM', 'SIGKILL'] : ['SIGTERM']);
    assert.equal(result.code, stuck ? null : 0);
  }
});
