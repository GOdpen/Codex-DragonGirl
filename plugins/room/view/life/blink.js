import { roster } from './roster.js';

// 步态、坐姿和衣摆仍取原剪辑。眨眼只读连续秒数，角色间错开，掉帧、停步或读档不用补播。
const cycle = 34;
const beats = [3.1, 8.55, 12.88, 19.83, 24.41, 30.63];
// 每人错开 5.16 秒，首帧九人的眼睛均睁开，同一时钟下相邻的眨眼也不会重叠。
const offset = new Map(roster.map(({ id }, i) => [id, i * 5.16]));

// 眼睑合得快、睁得慢，闭合峰值略作停留。所有关键点的左右速度都连续。
export function blinkAt(id, seconds) {
  const t = (seconds + (offset.get(id) ?? 0)) % cycle;
  for (const beat of beats) {
    const age = t - beat;
    if (age < 0) break;
    if (age >= 0.208) continue;
    const u = Math.min(1, age / 0.068, (0.208 - age) / 0.114);
    return u * u * (3 - 2 * u);
  }
  return 0;
}

// 每个模型只找一次眼睛。按表情名覆盖动作用的闭眼通道，其余变形和原始资产保持原样。
export function eyelidsFor(actor) {
  const eyes = actor.model.getObjectByName('Eyes');
  const index = eyes?.morphTargetDictionary?.Blink;
  // 睡眠或眯眼时保留姿势给出的闭合程度，自然眨眼只能让眼睛再合拢。
  return (id, seconds, rest = 0) => {
    if (index !== undefined) eyes.morphTargetInfluences[index] = Math.max(rest, blinkAt(id, seconds));
  };
}
