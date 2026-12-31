// 用真实的绘制完成信号隔开视图挂载和揭开遮罩。后台与试运行都不等待不可见的帧。
export function presentation(canvas, redraw, onFailure) {
  const gl = canvas.getContext('webgl2');
  let frame = 0,
    fence = null,
    epoch = 0,
    stop,
    resubmit,
    shown = true;
  // 隐藏时释放上一帧的标记，保留切换请求。再显示时一定重新提交，不能把没有绘制的空帧当作完成。
  function visible(value) {
    if (shown === value) return;
    shown = value;
    if (shown) {
      resubmit?.();
      return;
    }
    cancelAnimationFrame(frame);
    if (fence && !gl.isContextLost()) gl.deleteSync(fence);
    fence = null;
  }
  // 每次重显只保留一个等待者。旧帧的完成通知不能揭掉新场景的加载层。
  function cancel() {
    epoch++;
    cancelAnimationFrame(frame);
    if (fence && !gl.isContextLost()) gl.deleteSync(fence);
    fence = null;
    stop?.(false);
    stop = resubmit = null;
  }
  // 将首帧排在宿主挂载后的布局之后，异步轮询显卡标记，避免同步阻塞界面。
  function painted() {
    cancel();
    const token = epoch;
    return new Promise((resolve) => {
      stop = resolve;
      let started,
        size,
        attempts = 0;
      // 等待浏览器合成完成后再替换加载页。过程中若尺寸改变，整帧重画。
      function reveal() {
        if (token !== epoch) return;
        if (gl.isContextLost()) return cancel();
        if (size !== dimensions()) return queue();
        stop = resubmit = null;
        resolve(true);
      }
      // 比较逻辑尺寸和实际显存尺寸，防止跨屏时把旧帧当作新帧。
      function dimensions() {
        return [canvas.clientWidth, canvas.clientHeight, canvas.width, canvas.height, devicePixelRatio].join(
          '/',
        );
      }
      // 当前绘制被丢弃时只做一次主动重试，超时退回可操作的错误页。
      function poll() {
        if (token !== epoch) return;
        if (gl.isContextLost()) return cancel();
        const status = fence ? gl.clientWaitSync(fence, 0, 0) : gl.WAIT_FAILED;
        if (status === gl.TIMEOUT_EXPIRED && performance.now() - started < 8000) {
          frame = requestAnimationFrame(poll);
          return;
        }
        if (fence) gl.deleteSync(fence);
        fence = null;
        if (status !== gl.ALREADY_SIGNALED && status !== gl.CONDITION_SATISFIED) {
          if (attempts++ === 0) return queue();
          cancel();
          onFailure();
          return;
        }
        frame = requestAnimationFrame(reveal);
      }
      // 渲染与标记必须位于同一帧，不能只依赖加载回执或等若干毫秒。
      function submit() {
        if (token !== epoch) return;
        if (gl.isContextLost()) return cancel();
        try {
          if (!canvas.clientWidth || !canvas.clientHeight) return queue();
          redraw();
          size = dimensions();
          started = performance.now();
          fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl.flush();
          frame = requestAnimationFrame(poll);
        } catch (error) {
          cancel();
          onFailure(error);
        }
      }
      // 已挪入窗口但区域仍在布局时，下一帧按实际宽高提交。
      function queue() {
        if (shown && token === epoch) frame = requestAnimationFrame(submit);
      }
      resubmit = queue;
      queue();
    });
  }
  return { painted, cancel, visible };
}
