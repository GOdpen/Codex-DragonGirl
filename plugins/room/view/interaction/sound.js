const files = {
  greet: new URL('./audio/greet.wav', import.meta.url),
  pet: new URL('./audio/pet.wav', import.meta.url),
  surprise: new URL('./audio/surprise.wav', import.meta.url),
};

// 只在真实输入时解锁设备。加载完成只作缓存，不保留等待发声的事件。
export function createInteractionSound({
  assets = files,
  create = () => new AudioContext(),
  load = async (url, signal) => {
    const response = await fetch(url, { signal });
    if (!response.ok) throw Error('音效不可用');
    return response.arrayBuffer();
  },
  now = () => performance.now(),
} = {}) {
  let device, bus, source, pending, volume = 0, lastRound = 0, lastPlay = -Infinity;
  const buffers = new Map();

  // 停止当前音效并断开节点，避免重叠播放。
  function stop() {
    if (!source) return;
    source.onended = null;
    source.stop();
    source.disconnect();
    source = null;
  }

  // 停止播放、取消加载并释放音频上下文。
  function close() {
    stop();
    pending?.abort();
    bus?.disconnect();
    if (device && device.state !== 'closed') void device.close().catch(() => {});
    device = bus = pending = null;
  }

  // 按照主程序的音量调整增益，静音时释放设备。
  function set(value) {
    volume = Math.min(1, Math.max(0, Number(value) || 0));
    if (!volume) close();
    else if (bus) bus.gain.value = 0.42 * volume;
  }

  // 异步加载并解码包内音效，忽略已取消的结果。
  async function prepare(key, url, current, signal) {
    try {
      const bytes = await load(url, signal);
      if (signal.aborted) return;
      const buffer = await current.decodeAudioData(bytes);
      if (!signal.aborted) buffers.set(key, buffer);
    } catch {
      // 单个资源缺失或格式不支持不影响其余回应。
    }
  }

  // 用户首次操作时准备音频设备并缓存各类提示音。
  function prime() {
    if (!volume || !Object.keys(assets).length) return;
    try {
      const current = (device ??= create());
      if (current.state === 'suspended')
        void current.resume().catch(() => {
          if (device === current) close();
        });
      if (pending) return;
      pending = new AbortController();
      for (const [key, url] of Object.entries(assets))
        if (!buffers.has(key)) void prepare(key, url, current, pending.signal);
    } catch {
      close();
    }
  }

  // 同一轮只播一次，解码未完成或触发过密时跳过。
  function play(roundId, key) {
    if (roundId <= lastRound) return false;
    lastRound = roundId;
    const at = now(), buffer = buffers.get(key);
    if (!buffer || !volume || device?.state !== 'running' || source || at - lastPlay < 380) return false;
    try {
      if (!bus) {
        bus = device.createGain();
        bus.gain.value = 0.42 * volume;
        bus.connect(device.destination);
      }
      const cue = device.createBufferSource();
      cue.buffer = buffer;
      cue.connect(bus);
      cue.onended = () => {
        cue.disconnect();
        if (source === cue) source = null;
      };
      cue.start();
      source = cue;
      lastPlay = at;
      return true;
    } catch {
      close();
      return false;
    }
  }
  return { set, prime, play, stop, close };
}
