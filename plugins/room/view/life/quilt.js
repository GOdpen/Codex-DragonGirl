import * as T from '../vendor/three.module.min.js';
import { sleeper, smooth, peel } from './movement.js';

// 把掀被、搭在膝上和拉到肩头串成连续动作。中途改道或起床时沿相同的轨迹解开。
export function beddingPhase(phase, time = 0) {
  const open = peel(phase);
  const gather = smooth((phase - 0.435) / 0.159);
  const pull = smooth((phase - 0.594) / 0.244);
  const breath = 0.012 * (Math.sin(time * 1.63) - 1);
  return {
    uncover: open * (1 - gather),
    lap: gather * (1 - pull),
    cover: pull * (1 + breath),
    pillow: smooth((phase - 0.085) / 0.375),
  };
}

// 绗缝、滚边和自然垂边在原网格的参数空间中计算，各个状态共享顶点拓扑和纹理坐标。
export function quiltPoint(u, v, side = 0, form = 'rest') {
  const a = (u - 0.5) * 2.666,
    b = -0.546 + v * 2.138;
  const edge = T.MathUtils.clamp((Math.abs(a) - 0.974) / 0.359, 0, 1);
  const foot = T.MathUtils.clamp((b - 1.055) / 0.537, 0, 1);
  const puff = (1 - edge) * (1 - foot);
  const x = edge ? Math.sign(a) * (0.974 + 0.108 * Math.sin(edge * 1.57)) : a;
  let z = foot ? 1.055 + 0.184 * Math.sin(foot * 1.57) : b;
  const line =
    0.011 * Math.pow(Math.cos(u * Math.PI * 11), 12) + 0.011 * Math.pow(Math.cos(v * Math.PI * 9), 12);
  const wave =
    0.008 * Math.cos(25 * a + b * 9) + 0.011 * Math.sin(a * 7 + b * 14) + 0.006 * Math.sin(a * 47 + 4 * b);
  let y = 0.682 + 0.074 * puff + wave - 0.341 * (1 - Math.cos(1.57 * Math.max(edge, foot))) - line * puff;
  if (side) {
    const across = side * x;
    const dx = across - sleeper.x;
    if (form === 'open') {
      const hand = smooth((across + 0.29) / 0.56);
      // 揭开一边时在床尾搭毯前收拢布料，下面露出床垫，另一边保持原位。
      const roll = hand * Math.max(0, 1 - (b + 0.546) / 1.095);
      z += 0.955 * roll;
      y += roll * (0.071 + 0.036 * Math.sin(37 * b + 2 * across) + 0.019 * Math.sin(54 * b - 5 * across));
      y += 0.088 * edge * roll;
    } else {
      // 被头在颈侧形成浅弧。裙摆处宽一些，足端缓落，垂边与搭毯不被一起拉向空中。
      const shoulder = Math.exp(-Math.pow(dx / 0.54, 4));
      // 手臂先在膝上接过布边，再拉向肩侧。中间状态也抬起整张被面，鞋尖不会顶穿布料。
      const lap = form === 'lap';
      z += (lap ? 0.463 : 0.294) * shoulder * (1 - smooth(v / 0.534));
      const bulge = Math.exp(-Math.pow(dx / 0.427, 4));
      const taper = 1 - smooth((z - 0.107) / 0.336);
      const knees = Math.exp(-Math.pow((z - 0.025) / 0.17, 2));
      const crease = Math.cos(39 * dx - 6 * z) * Math.sin(11 * z + 2 * across);
      const mound = lap ? 0.242 + 0.098 * knees : 0.285 + 0.131 * knees;
      y += taper * (bulge * mound + 0.018 * crease * shoulder);
    }
  }
  return [x + Math.sign(a) * edge * 0.012 * Math.sin(23 * b), y, z + 0.012 * Math.cos(27 * a) * foot];
}

// 只在首次创建时缓存抓点的三段形变。采用与真实网格一致的列、行，避免每帧重新计算曲面。
function anchor(side, col, row) {
  const u = col / 80,
    v = row / 64;
  const base = quiltPoint(u, v);
  const shapes = ['open', 'lap', 'rest'].map((form) =>
    quiltPoint(u, v, side, form).map((value, i) => value - base[i]),
  );
  return { base, shapes };
}

const corners = new Map();
for (const side of [-1, 1]) {
  for (const sign of [-1, 1]) {
    const edge = anchor(side, 40 + 35 * side, sign === side ? 17 : 9);
    const cuff = anchor(side, 40 + 13 * side + sign * 4, 0);
    corners.set(side * 10 + sign, { edge, cuff });
  }
}

// 根据被子实际折叠比例求出抓点，左右侧入睡和旋转摆放的床共用这一套模型空间坐标。
export function heldQuilt(phase, side, sign, cuff) {
  const pair = corners.get(side * 10 + sign);
  const {
    base,
    shapes: [a, b, c],
  } = cuff ? pair.cuff : pair.edge;
  const { uncover, lap, cover } = beddingPhase(phase);
  return base.map((value, i) => value + a[i] * uncover + b[i] * lap + c[i] * cover);
}
