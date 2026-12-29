import { DEFAULT_IDLE_BLINKS } from '../shared/status-expressions.js';

// 播放顺序与设置页的说明一致。
const IDLE_ACTIONS = ['sad', 'prayer', 'heart', 'white-eyes', 'spiral-eyes', 'omurice'];

// 利用原有 900 毫秒停顿的最后 360 毫秒平滑淡出，道具、眼睑与背景共用同一进度。
export function statusFade(remaining) {
  const t = Math.min(1, Math.max(0,remaining / 360));
  return t*t*(3-2*t);
}

// 只数自然眨眼，用户打断时重新计数，下一次继续轮到的动作。
export class IdleActionCycle {
  blinks = 0;
  nextIndex = 0;
  interval = DEFAULT_IDLE_BLINKS;

  // 修改频率后重新计数，保留下一项的顺序。
  setFrequency(interval) {
    this.interval = interval;
    this.resetInterval();
  }

  // 先判断是否需要停顿，不提前更改序号。
  get dueOnNextBlink() {
    return this.blinks + 1 === this.interval;
  }

  // 用户打断时只清空本轮计数。
  resetInterval() {
    this.blinks = 0;
  }

  // 关闭循环或切走龙娘后再开启时从第一项开始。
  restart() {
    this.resetInterval();
    this.nextIndex = 0;
  }

  // 眨眼达到阈值后返回本轮动作，再推进序号。
  afterBlink(skip = false) {
    if (++this.blinks < this.interval) return null;
    this.resetInterval();
    if (skip) return null;
    const name = IDLE_ACTIONS[this.nextIndex];
    this.nextIndex = (this.nextIndex + 1) % IDLE_ACTIONS.length;
    return name;
  }
}
