// 系统开启减弱动态效果时，镜头和实体门一次到位，手动拖动不受影响。
export function reducedMotion() {
  return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

// 让第一帧和最后一帧都有平顺的加减速。计时依据帧时间，长任务后仍保留必要的中间帧。
export function transition(duration, apply) {
  let elapsed = 0,
    previous;
  return (now) => {
    if (previous === undefined) previous = now - 1000 / 60;
    elapsed += Math.min(duration / 4, Math.max(0, now - previous));
    previous = now;
    const t = reducedMotion() ? 1 : Math.min(1, elapsed / duration);
    apply(t * t * (3 - 2 * t));
    return t < 1;
  };
}

// 环绕多圈后回正仍只走距离最近的一段，不倒放之前的整圈操作。
export function arc(from, to) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}
