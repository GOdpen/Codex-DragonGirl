import { roster } from './roster.js';

// 以选中角色为原点，前后各四个位置，首尾相接。
export const wrap = (i) => ((i % roster.length) + roster.length) % roster.length;
// 绝对编号投影到轮盘两侧的位置，支持小数过渡。
export function arcDistance(i, center) {
  const back = roster.length * 0.5;
  return wrap(i - center + back) - back;
}

// 以主角的模型单位量间距，留出头饰和尾巴的宽度。落脚处仅有很浅的纵深。
const lateral = [0, 0.83, 1.368, 1.762, 2.18];
const heightLoss = [0, 0.083, 0.175, 0.258, 0.346];
const apparent = [1, 0.62, 0.433, 0.338, 0.301];
const depth = [0, 355, 516, 610, 685];
// 在相邻站位间以连续的切线移动，中心的深度和大小使用左右对称的平滑曲线。
function along(values, d) {
  const u = Math.min(4, Math.abs(d)),
    i = Math.min(3, Math.floor(u)),
    t = u - i;
  const a = values[i],
    b = values[i + 1];
  const slopeA = (b - (i ? values[i - 1] : values === lateral ? -b : b)) * 0.5;
  const slopeB = ((i === 3 ? b : values[i + 2]) - a) * 0.5;
  return a + (b - a) * t * t * (3 - 2 * t) + t * (1 - t) * ((1 - t) * slopeA - t * slopeB);
}

// 只收窄视野，不把所有人硬塞进窄窗。所有角色用相同的中心位置，切人时地面不会升降。
export function lineup(width, height, cursor) {
  const compact = width <= 690;
  const reserve = (height < 415 ? 65 : compact ? 106 : 80) + Math.min(36, Math.max(10, height * 0.035));
  const area = Math.max(82, height - reserve - 44);
  const portrait = Math.min(1, Math.max(0, (1.75 - width / area) * 1.36));
  // 窄窗的前排与两侧第一位始终完整，给最宽的鱼尾和发饰各留至少 1.5% 的边距。
  const unit = Math.min(width * Math.min(0.42, 0.291 + 0.158 * portrait), area * 0.718);
  const stride = Math.max(unit, width * 0.291);
  const foot = area - (area - unit * 1.25) * (0.29 - 0.13 * portrait);
  const slots = roster.map((_, i) => {
    const d = arcDistance(i, cursor);
    const x = width / 2 + Math.sign(d) * stride * along(lateral, d);
    const size = unit * along(apparent, d);
    // 遮罩外至少留半个身宽才停绘。名册首尾换侧时，角色连同地面阴影都已完全出屏。
    const visible = x + size * 0.62 > 0 && x - size * 0.62 < width;
    return { x, y: foot - unit * along(heightLoss, d), size, depth: along(depth, d), visible };
  });
  return { slots, width, height, arrowX: Math.min(width * 0.325, area * 0.49), arrowY: area + 15 };
}

// 拾取按各位角色的面部和身体占据的范围计算。头发相交时优先离指针较近的脸。
export function pickedSlot(slots, x, y) {
  let best = -1,
    distance = Infinity;
  for (const [i, s] of slots.entries()) {
    if (!s.visible) continue;
    const dx = (x - s.x) / s.size,
      dy = (s.y - y) / s.size;
    if (Math.abs(dx) > 0.47 || dy < -0.055 || dy > 1.275) continue;
    const cost = Math.hypot(dx, (dy - 0.711) * 0.63);
    if (cost < distance) {
      best = i;
      distance = cost;
    }
  }
  return best;
}
