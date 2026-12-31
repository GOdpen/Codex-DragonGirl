import { curve } from './craft.js';

// 城市通勤车停入靠墙车架。车轮、把手、链条和前篮都落在同一局部坐标内。
function bicycle(ctx, x, z, color) {
  const { kit, fixed, craft } = ctx;
  const { group, block, ring, rod, oval, shade, ink, brass } = kit;
  const { steel, stainless, frontDisk } = craft;
  const g = group(fixed, x, -0.076, z, -0.071);
  const leather = '#76452d';
  shade(g, 0, 0.004, 0, 2.067, 0.499, 0.76);
  for (const sx of [-0.557, 0.557]) {
    ring(g, sx, 0.334, 0, 0.314, 0.021, '#302e32', false);
    ring(g, sx, 0.334, 0, 0.288, 0.012, steel, false);
    frontDisk(g, sx, 0.334, 0, 0.048, 0.138, stainless, 16);
    const arc = [];
    for (let k = 0; k < 18; k++) {
      const a = (k * Math.PI) / 9;
      rod(
        g,
        [sx, 0.334, (k % 2 ? 1 : -1) * 0.038],
        [sx + 0.29 * Math.cos(a), 0.334 + 0.29 * Math.sin(a), 0],
        0.0027,
        steel,
      );
      const b = k * 0.139 + 0.336;
      arc.push([sx + 0.36 * Math.cos(b), 0.334 + 0.36 * Math.sin(b), 0]);
    }
    curve(kit, g, arc, 0.017, color);
    for (const s of [-1, 1]) {
      rod(g, [sx, 0.334, s * 0.053], [sx > 0 ? 0.408 : -0.221, 0.831, s * 0.039], 0.014, color);
      rod(g, [sx, 0.334, s * 0.066], [sx > 0 ? 0.318 : -0.874, 0.542, s * 0.013], 0.006, steel);
    }
  }
  // 低跨点车架和两侧踏板。
  for (const s of [-1, 1]) {
    rod(g, [-0.557, 0.334, s * 0.061], [-0.081, 0.311, s * 0.039], 0.017, color);
    rod(g, [-0.081, 0.311, s * 0.039], [-0.227, 0.849, 0], 0.013, color);
    rod(g, [-0.081, 0.311, s * 0.067], [-0.081 + s * 0.107, 0.311 - s * 0.096, s * 0.112], 0.011, steel);
    block(g, -0.081 + s * 0.107, 0.311 - s * 0.096, s * 0.158, 0.074, 0.029, 0.092, ink, 0.009);
  }
  for (const y of [0.323, 0.404])
    curve(
      kit,
      g,
      [
        [-0.124, y, 0],
        [0.078, y + 0.019, 0],
        [0.318, y + 0.201, 0],
        [0.427, y + 0.364, 0],
      ],
      0.019,
      color,
    );
  frontDisk(g, -0.081, 0.311, 0.064, 0.103, 0.027, stainless);
  ring(g, -0.081, 0.311, 0.081, 0.088, 0.009, brass, false);
  rod(g, [-0.549, 0.373, 0.081], [-0.081, 0.401, 0.081], 0.008, ink);
  rod(g, [-0.549, 0.304, 0.081], [-0.081, 0.221, 0.081], 0.008, ink);
  rod(g, [-0.207, 0.815, 0], [-0.243, 0.936, 0], 0.019, steel);
  oval(g, -0.23, 0.943, 0, 0.137, 0.048, 0.104, leather);
  rod(g, [0.409, 0.823, 0], [0.36, 1.042, 0], 0.014, steel);
  curve(
    kit,
    g,
    [
      [0.254, 1.078, -0.238],
      [0.338, 1.046, -0.187],
      [0.36, 1.042, 0],
      [0.338, 1.046, 0.187],
      [0.254, 1.078, 0.238],
    ],
    0.012,
    steel,
  );
  for (const s of [-1, 1]) rod(g, [0.294, 1.061, s * 0.211], [0.185, 1.111, s * 0.247], 0.021, leather);
  // 车头灯、钢丝网篮和后部停车支架。
  oval(g, 0.467, 0.818, 0, 0.075, 0.059, 0.065, '#fff3d1');
  rod(g, [-0.15, 0.312, -0.07], [-0.277, 0.006, -0.217], 0.011, steel);
  for (const s of [-1, 1]) {
    rod(g, [0.558, 0.339, s * 0.061], [0.645, 0.788, s * 0.091], 0.009, steel);
    for (let j = -3; j <= 3; j++) {
      rod(g, [0.631 + s * 0.104, 0.769, j * 0.041], [0.631 + s * 0.145, 1.002, j * 0.051], 0.0043, ink);
      rod(g, [0.631 + j * 0.032, 0.769, s * 0.128], [0.631 + j * 0.046, 1.002, s * 0.161], 0.0043, ink);
    }
    rod(g, [0.485, 1.002, s * 0.161], [0.777, 1.002, s * 0.161], 0.008, ink);
    rod(g, [0.631 + s * 0.146, 1.002, -0.162], [0.631 + s * 0.146, 1.002, 0.162], 0.008, ink);
  }
  block(g, 0.63, 0.773, 0, 0.222, 0.018, 0.26, ink);
}

// 店前立牌立在檐下，支脚不侵占盲道、门口及店内排队区。
export function streetDisplay(ctx, ramen, paint) {
  const { kit, craft, fixed, F, L, R, plants } = ctx;
  const { group, block, rod, brass, wood, darkWood, shade } = kit;
  const x = ramen ? -0.266 : 1.087;
  const sign = group(fixed, x, -0.075, F + 0.556, ramen ? 0.225 : -0.23);
  for (const s of [-1, 1])
    for (const a of [-1, 1]) rod(sign, [s * 0.297, 0.005, a * 0.274], [s * 0.297, 1.071, a * 0.022], 0.028, wood);
  const board = group(sign, 0, 0.612, 0.134);
  board.rotation.x = -0.229;
  block(board, 0, 0, 0, 0.698, 0.886, 0.065, darkWood, 0.017);
  craft.sign(
    board,
    0,
    0,
    0.036,
    0.612,
    0.809,
    ramen ? '今月の一杯' : '店頭特集',
    '#ffefd3',
    ramen ? '#8c3528' : '#167e70',
    false,
    paint,
  );
  for (const s of [-1, 1]) craft.frontDisk(board, s * 0.306, 0.392, 0.035, 0.014, 0.021, brass);
  shade(sign, 0, 0.002, 0, 0.967, 0.939);
  // 两家店的入口方向不同，单车停在离门较远的一侧。
  bicycle(ctx, ramen ? R - 1.441 : L + 1.613, F + 0.571, ramen ? '#2f706e' : '#b95438');
  plants.plant(fixed, ramen ? 0.563 : L + 0.149, -0.076, F + 0.45, 0.647, true);
}
