// 闲置计时只用界面的单调时钟。切换模拟时段、回拨系统时间都不会抢过镜头。
export const followDelay = 30000;
const directions = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE']);

// 仅持有当前视图内的按键，不读取桌面输入，也不把玩家的镜头状态写进生活存档。
export function cameraInput({ manual, move, orbit, locate }) {
  const held = new Set();
  let previous = null,
    lastAction = null,
    acceleration = 0,
    fast = false;
  // 每次交互重新计算闲置时间，长按期间不依赖系统的按键重复频率。
  function touch(now) {
    lastAction = now;
  }
  // 切层、放弃手势、弹窗、失焦和页面隐藏都释放方向键。
  function reset(keepIdle = false) {
    held.clear();
    acceleration = 0;
    fast = false;
    previous = null;
    if (!keepIdle) lastAction = null;
  }
  // 快速点按也按实际按下时间移动。斜向组合保持相同速度，长帧不会飞过一栋楼。
  function advance(now) {
    if (!held.size) return;
    const dt = Math.max(0, Math.min(0.066, (now - previous) * 0.001));
    if (!dt) return;
    previous = now;
    touch(now);
    const x = Number(held.has('KeyD')) - Number(held.has('KeyA'));
    const z = Number(held.has('KeyW')) - Number(held.has('KeyS'));
    const length = Math.hypot(x, z);
    const turn = Number(held.has('KeyE')) - Number(held.has('KeyQ'));
    if (!length && !turn) {
      acceleration = 0;
      return;
    }
    acceleration = Math.min(1, acceleration + dt * 9);
    const speed = (0.55 + 0.45 * acceleration) * (fast ? 1.85 : 1);
    // 平移和绕目标旋转彼此独立，同时按下时能围绕人物边走边看。
    if (turn) orbit(turn * speed * dt * 175);
    if (length) move(x / length, z / length, speed * dt);
  }
  // 游戏键不拦截输入法、表单、浏览器和系统组合键。
  function press(e, now) {
    // 方向键按住以后再按 Shift 也立即加速，不等待系统产生下一个重复键事件。
    if (held.size && (e.code === 'ShiftLeft' || e.code === 'ShiftRight')) {
      advance(now);
      fast = true;
      return false;
    }
    if (
      !directions.has(e.code) ||
      e.defaultPrevented ||
      e.isComposing ||
      e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      e.target?.isContentEditable ||
      e.target?.closest?.('input, textarea, select, [contenteditable=true]')
    )
      return false;
    if (e.repeat && !held.has(e.code)) return false;
    if (!held.has(e.code)) {
      advance(now);
      manual();
      held.add(e.code);
      previous = now;
    }
    fast = e.shiftKey;
    touch(now);
    e.preventDefault();
    return true;
  }
  // 即使松开时焦点已经变到窗外，也不遗留上一次的移动方向。
  function release(e, now) {
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      advance(now);
      fast = e.shiftKey;
    }
    if (!held.has(e.code)) return;
    advance(now);
    held.delete(e.code);
    touch(now);
    if (!held.size) acceleration = 0;
  }
  // 正在操作、查看弹窗或加载时不抢镜头，恢复可操作状态后重新计满三十秒。
  function frame(now, blocked, followingHero) {
    if (blocked) return reset();
    if (held.size) return advance(now);
    if (lastAction === null) touch(now);
    if (!followingHero && now - lastAction >= followDelay) {
      touch(now);
      locate();
    }
  }
  return { touch, reset, press, release, frame, get active() { return held.size > 0; } };
}
