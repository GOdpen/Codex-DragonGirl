// 只合成一次短门铃，两个不同的谐振音来自本地振荡器。静音时连音频上下文也不创建。
export function doorbell(create = () => new AudioContext()) {
  let sound,
    bus,
    volume = 0;
  // 最小化或静音后立即切断余音，恢复时不重放。
  function set(value) {
    volume = Math.max(0, Math.min(1, Number(value) || 0));
    if (bus) bus.gain.value = volume * 0.22;
    if (!volume) close();
  }
  // 用户在页面内操作时允许音频设备先完成初始化。这里只准备设备，不发声。
  function prime() {
    if (!volume || sound?.state === 'running') return;
    try {
      const current = (sound ??= create());
      if (current.state === 'suspended')
        void current.resume().catch(() => {
          if (sound === current) close();
        });
    } catch {
      close();
    }
  }
  // 新建音频上下文可能要到下一次调度才进入运行态。只允许接续本次门铃，不能在日后解锁时补响。
  function ring() {
    if (!volume) return false;
    try {
      const current = (sound ??= create());
      if (current.state === 'suspended') {
        const start = performance.now();
        const timer = setTimeout(() => {
          if (current === sound) close();
        }, 265);
        current
          .resume()
          .then(() => {
            clearTimeout(timer);
            if (current !== sound || !volume) return;
            if (current.state === 'running' && performance.now() - start < 265) ring();
            else close();
          })
          .catch(() => {
            clearTimeout(timer);
            if (current === sound) close();
          });
        return true;
      }
      if (current.state !== 'running') {
        close();
        return false;
      }
      if (!bus) {
        bus = current.createGain();
        bus.connect(current.destination);
      }
      bus.gain.value = 0.22 * volume;
      for (const [delay, f] of [
        [0, 784],
        [0.292, 587.33],
      ]) {
        for (const [ratio, amount] of [
          [1, 0.6],
          [2.021, 0.083],
          [3.006, 0.025],
        ]) {
          const osc = sound.createOscillator(),
            env = sound.createGain(),
            at = sound.currentTime + delay;
          osc.frequency.value = f * ratio;
          env.gain.setValueAtTime(0.00001, at);
          env.gain.exponentialRampToValueAtTime(amount, at + 0.009);
          env.gain.exponentialRampToValueAtTime(0.00001, at + 0.963 / Math.sqrt(ratio));
          osc.connect(env);
          env.connect(bus);
          osc.start(at);
          osc.stop(at + 1.045);
        }
      }
      return true;
    } catch {
      close();
      return false;
    }
  }
  // 停止后不再持有输出设备或音量节点。
  function close() {
    bus?.disconnect();
    bus = null;
    if (sound && sound.state !== 'closed') void sound.close().catch(() => {});
    sound = null;
  }
  return { set, ring, close, prime };
}
