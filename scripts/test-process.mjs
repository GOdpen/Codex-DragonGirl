// 只看当前测试进程的退出事件。子孙进程继承日志描述符时，close 事件可能很久都不会到达。
export function waitForTestExit(child, timeout = 240000, grace = 5000) {
  return new Promise(resolve => {
    let timedOut = false, force;
    // 收到退出通知后立即清除两个定时器，不会影响后续启动的其他用例。
    function finish(result) {
      clearTimeout(timer);
      clearTimeout(force);
      resolve({ ...result, timedOut });
    }
    // 先请求当前测试自行释放资源。Playwright 若卡在退出处理器内，再强制结束同一个子进程。
    const timer = setTimeout(() => {
      timedOut = true;
      force = setTimeout(() => {
        if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
      }, grace);
      child.kill();
    }, timeout);
    child.once('error', error => finish({ code: -1, error: error.message }));
    child.once('exit', (code, signal) => finish({ code, signal }));
  });
}
