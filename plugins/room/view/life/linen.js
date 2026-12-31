import { batchDetails } from '../materials.js';
import { smooth } from './movement.js';

// 同一批衣物从手里的提篮移到晾衣杆，领口、滚边与纽扣沿用同一配色。
const colors = ['#597c99', '#f2dfce', '#b398bf'];
// 便携提篮的织带与衣物都按双手握距确定尺寸。
export function laundryBasket(kit, g) {
  const { block, rod, cream, wood } = kit;
  block(g, 0, -0.022, 0, 0.263, 0.113, 0.191, wood, 0.021);
  for (let i = -2; i < 3; i++)
    block(g, 0, -0.019 + 0.022 * i, 0, 0.268, 0.009, 0.196, i % 2 ? '#ddb083' : '#efc698', 0.004);
  for (const side of [-1, 1]) {
    for (let j = -3; j <= 3; j++)
      rod(g, [j * 0.037, -0.066, side * 0.098], [j * 0.037, 0.028, side * 0.098], 0.0029, cream);
    block(g, side * 0.131, 0.012, 0, 0.023, 0.04, 0.081, '#8e684e', 0.009);
  }
  colors.forEach((color, j) => {
    block(g, -0.078 + j * 0.079, 0.034, 0, 0.076, 0.06 + j * 0.008, 0.156, color, 0.022).rotation.y =
      0.07 - j * 0.067;
  });
}

// 衣架夹在原有栏杆上，不改变 92 件可移动家具的存档。夹子和滑杆在空架上也能看到。
export function dryingRail(world, kit) {
  const { group, block, rod, oval, cream, brass } = kit;
  const rail = group(world, -0.734, 0.748, 7.483),
    frame = group(rail);
  const steel = kit.surface('#bcaf9d', { metalness: 0.53, roughness: 0.36 });
  for (const x of [-0.619, 0.619]) {
    block(frame, x, 0.326, 0.168, 0.063, 0.058, 0.091, steel, 0.007);
    rod(frame, [x, 0.338, 0.125], [x, 0.338, 0], 0.012, steel);
    rod(frame, [x, 0.338, 0], [x, -0.048, 0], 0.011, steel);
    rod(frame, [x, -0.018, 0], [x, -0.018, 0.133], 0.013, steel);
    block(frame, x, -0.018, 0.145, 0.059, 0.071, 0.021, '#554f57', 0.006);
  }
  rod(frame, [-0.654, 0, 0], [0.654, 0, 0], 0.013, brass);
  const clothes = colors.map((color, i) => {
    const x = (i - 1) * 0.391;
    const g = group(rail, x, -0.008, -0.004);
    for (const sign of [-1, 1]) {
      block(frame, x + sign * 0.086, 0, -0.012, 0.022, 0.071, 0.025, cream, 0.005).rotation.z = sign * 0.091;
      rod(frame, [x + sign * 0.086, 0, -0.032], [x + sign * 0.086, 0, -0.024], 0.006, brass);
    }
    // 两件短衫、一条条纹浴巾。锚点位于夹子，只有衣摆随风轻动。
    if (i === 1) {
      block(g, 0, -0.184, 0, 0.276, 0.358, 0.04, color, 0.018);
      for (const y of [-0.305, -0.321]) block(g, 0, y, 0, 0.273, 0.006, 0.043, '#8b969c', 0.003);
      for (let j = 0; j < 13; j++)
        rod(g, [-0.118 + j * 0.019, -0.354, 0], [-0.119 + j * 0.019, -0.378, 0], 0.004, cream);
    } else {
      for (const side of [-1, 1]) {
        block(g, 0.129 * side, -0.062, 0, 0.081, 0.098, 0.036, color, 0.012).rotation.z = side * 0.396;
        block(g, 0.142 * side, -0.099, 0, 0.075, 0.009, 0.039, cream, 0.004).rotation.z = side * 0.396;
      }
      block(g, 0, -0.149, 0, 0.227, 0.297, 0.037, color, 0.018);
      // 一件朝里，一件朝外，站在屋内或从阳台侧看都能分辨翻领、门襟和口袋。
      const face = i ? -1 : 1;
      block(g, 0, -0.128, face * 0.019, 0.018, 0.225, 0.004, i ? '#d0bbd5' : '#7693a9');
      for (const sign of [-1, 1])
        block(g, sign * 0.027, -0.024, face * 0.024, 0.039, 0.051, 0.01, cream, 0.005).rotation.z =
          sign * 0.42;
      for (let j = 0; j < 4; j++) oval(g, 0, -0.066 - j * 0.053, face * 0.023, 0.006, 0.006, 0.004, cream);
      block(g, -0.061 * face, -0.112, face * 0.02, 0.051, 0.052, 0.008, color, 0.004);
      block(g, -0.061 * face, -0.088, face * 0.024, 0.051, 0.004, 0.004, cream);
      block(g, 0, -0.267, 0, 0.225, 0.006, 0.039, cream, 0.003);
    }
    batchDetails(g);
    return g;
  });
  batchDetails(frame);
  // 只在操作到位后接上批次状态，收衣和晾晒时逐件取放。
  return (open, l, p, clock) => {
    rail.visible = open;
    if (!open) return;
    const hanging = l?.stage === 'drying' || l?.stage === 'dry';
    for (const [i, g] of clothes.entries()) {
      let size = hanging ? 1 : 0;
      if (p?.mode === 'use' && (p.chore === 'hang' || p.chore === 'gather')) {
        const move = smooth((p.time - 1.88 - i * 0.31) / 0.28);
        size = p.chore === 'hang' ? move : 1 - move;
      }
      g.visible = size > 0.01;
      if (!g.visible) continue;
      g.scale.y = Math.max(0.01, size);
      g.rotation.x = 0.056 + 0.074 * Math.sin(clock * 1.48 + i * 0.874) + 0.019 * Math.sin(clock * 2.95 + i);
    }
  };
}

// 提篮随双手在滚筒、晾衣架、衣柜之间移动。中途改道时不继续端着它做其它事。
export function basketWeight(p) {
  if (p.chore) {
    const t = p.mode === 'use' ? p.time : p.mode === 'exit' ? (p.heldFor ?? 0) : 0;
    if (p.chore === 'load') return smooth((p.phase - 0.42) / 0.36) * (1 - smooth((t - 1.32) / 0.58));
    if (p.chore === 'unload' || p.chore === 'gather') return smooth((t - 1.81) / 0.85);
    return 1 - smooth((t - 1.71) / 0.95);
  }
  return p.carry ? 1 : 0;
}
