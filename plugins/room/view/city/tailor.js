import * as T from '../vendor/three.module.min.js';
import { sheet, curve } from '../craft.js';
import { counter, rack, plaque } from './building.js';
import { till } from './fittings.js';
import { batchDetails, fabric } from '../materials.js';
const plum = '#654358',
  dust = '#b96d72',
  linen = '#efe0cb',
  suede = '#ad7048',
  denim = '#426382';
const colors = [linen, dust, '#76918a', plum, '#e5aba3', denim, suede];

// 裙摆使用实算褶皱曲面，肩带、束腰和弧线衣摆各有厚度，旋转时不会看到纸片背面。
function dress(c, parent, hue, index = 0) {
  const { group, box, brass } = c;
  const g = group(parent);
  const cloth = c.textiles[hue];
  const long = index % 2 === 0,
    len = long ? 1.147 : 0.867;
  // 前后裁片在侧缝闭合，褶皱从高腰向下逐渐加深。
  const position = (u, v) => {
    const a = u * Math.PI * 2,
      t = Math.max(0, (v - 0.311) / 0.689);
    const fold = Math.sin(13 * a + v * 0.75) * (0.006 + 0.019 * t);
    const width = 0.154 + 0.062 * Math.max(0, 1 - v * 3.1) + 0.171 * t;
    const depth = 0.077 + 0.032 * Math.sin(Math.PI * v) + 0.072 * t;
    return [
      (width + fold) * Math.cos(a),
      -0.091 - v * len + 0.067 * Math.sin(a) ** 2 * (1 - v) - 0.013 * t * Math.cos(a * 6),
      (depth + fold) * Math.sin(a),
    ];
  };
  sheet(c.kit, g, 68, 23, position, cloth);
  const hem = Array.from({ length: 60 }, (_, j) => position(j / 60, 0.997));
  curve(c.kit, g, hem, 0.007, linen, true);
  c.tube(g, 0, -0.092 - 0.309 * len, 0, 0.165, 0.045, plum, 0.166, 32).scale.z = 0.633;
  box(g, 0.019, -0.087 - 0.31 * len, 0.109, 0.053, 0.031, 0.023, brass);
  for (const s of [-1, 1]) {
    const sleeve = box(g, 0.238 * s, -0.187, 0, 0.157, 0.251, 0.14, cloth, 0.045);
    sleeve.rotation.z = s * 0.454;
  }
  for (let j = 0; j < 3; j++) c.orb(g, 0, -0.081 - j * 0.068, 0.101, 0.011, 0.012, 0.009, brass);
}

// 每只衣架有独立挂钩与横杆，衣摆在过道一侧露出层次。
function rail(c, parent, x, z, len, count, yaw = 0) {
  const { group, rod, brass, wood, box } = c,
    g = group(parent, x, 0, z, yaw);
  for (const s of [-1, 1]) {
    rod(g, [(s * len) / 2, 0.036, 0], [(s * len) / 2, 1.945, 0], 0.023, brass);
    box(g, (s * len) / 2, 0.037, 0, 0.166, 0.067, 0.711, wood, 0.015);
  }
  rod(g, [-len / 2 - 0.055, 1.932, 0], [len / 2 + 0.055, 1.932, 0], 0.024, brass);
  for (let i = 0; i < count; i++) {
    const hook = group(g, ((i + 0.5) / count - 0.5) * len, 1.779, 0, 0.913 + i * 0.045);
    curve(
      c.kit,
      hook,
      [
        [0, 0, 0],
        [0, 0.103, 0],
        [0.043, 0.158, 0],
        [0.007, 0.197, 0],
        [-0.046, 0.164, 0],
      ],
      0.009,
      brass,
    );
    for (const s of [-1, 1]) rod(hook, [0, 0.012, 0], [s * 0.246, -0.114, 0], 0.018, wood);
    dress(c, hook, colors[(i + count) % colors.length], i);
  }
  c.shade(g, 0, 0.011, 0, len, 0.816);
}

// 拼接鞋底、鞋面和交叉鞋带，左右脚朝向一致。
function shoe(c, g, x, y, z, color) {
  c.box(g, x, y + 0.039, z, 0.154, 0.059, 0.354, linen, 0.029);
  c.box(g, x, y + 0.084, z - 0.039, 0.149, 0.092, 0.251, color, 0.043);
  c.orb(g, x, y + 0.071, z + 0.093, 0.078, 0.042, 0.091, color);
  for (let j = 0; j < 4; j++)
    c.box(g, x, y + 0.134, z + j * 0.021 - 0.041, 0.089, 0.011, 0.008, linen).rotation.y = j % 2 ? 0.195 : -0.192;
}

// 镜子带磨砂背衬和偏光条，后方两个试衣位各自有帘幕和独立挂钩。
export function fashion(c) {
  const { group, fixed, box, wood, brass, B, L, R, live } = c;
  // 每个色号只生成一次织物纹理，衣架内的同色衣物复用。
  c.textiles = Object.fromEntries(
    // 每个色号创建一种面料供成排成衣复用。
    colors.map((t) => {
      const material = fabric(t, 0.156);
      material.side = T.DoubleSide;
      return [t, material];
    }),
  );
  for (const x of [-4.629, -2.623]) {
    const cabin = group(fixed, x, 0, B + 0.978);
    for (const s of [-1, 1]) box(cabin, s * 0.949, 1.38, 0, 0.069, 2.76, 1.832, '#be967f');
    box(cabin, 0, 2.763, 0, 1.992, 0.097, 1.984, plum);
    c.rod(cabin, [-0.927, 2.47, 0.771], [0.927, 2.47, 0.771], 0.029, brass);
    sheet(
      c.kit,
      cabin,
      64,
      8,
      // 软布的下缘比肩线增加垂坠和折痕。
      (u, v) => [
        -0.889 + 1.503 * u,
        0.112 + 2.306 * v,
        0.729 + 0.089 * Math.cos(u * 55) + 0.116 * Math.sin(v * 3.14),
      ],
      c.textiles[x < -4 ? plum : dust],
    );
    for (let j = 0; j < 10; j++)
      c.ring(cabin, -0.877 + j * 0.163, 2.441, 0.769, 0.059, 0.009, brass, false).rotation.y = Math.PI / 2;
    plaque(c, cabin, 0, 2.717, 1.011, 0.933, 0.244, '试 衣 间', plum);
    box(cabin, 0, 0.026, 1.453, 1.468, 0.052, 0.675, '#eacba2', 0.022);
  }
  const mirror = group(c.left, L + 0.118, 0, 3.519, Math.PI / 2);
  box(mirror, 0, 1.274, 0, 1.236, 2.357, 0.093, brass, 0.041);
  box(mirror, 0, 1.267, 0.057, 1.133, 2.271, 0.041, c.steel, 0.017);
  const surface = c.kit.mesh(mirror, new T.PlaneGeometry(1.064, 2.214), c.reflection, 0, 1.267, 0.081);
  surface.castShadow = false;
  c.world.userData.mirrorArea = { axis: 'x' };
  for (const s of [-1, 1]) box(mirror, s * 0.535, 1.282, 0.084, 0.018, 2.151, 0.009, c.bulb);
  plaque(c, c.back, 0.72, 2.728, B + 0.176, 3.352, 0.551, '折 光  /  新 季', plum);
  rail(c, fixed, 0.565, B + 0.843, 3.34, 8);
  rail(c, fixed, L + 0.916, 0.671, 3.516, 8, Math.PI / 2);
  const wall = rack(c, fixed, 4.128, B + 0.575, 2.926, 0.688, 2.712, 5, 0, wood);
  for (const [j, y] of wall.levels.entries())
    for (let k = 0; k < 5; k++)
      for (const s of [-1, 1])
        shoe(c, wall.g, (k - 2) * 0.544 + s * 0.088, y, 0.009, colors[(j + k) % colors.length]);
  const stand = counter(c, fixed, -1.594, 0.135, 3.267, 1.521, 0.686, '#a77364', c.marble, 4);
  for (let j = 0; j < 2; j++)
    for (let i = -2; i <= 2; i++) {
      const h = 3 + ((i + j + 2) % 3);
      for (let k = 0; k < h; k++) {
        const stack = group(stand, i * 0.613, 0.741 + k * 0.097, (j - 0.5) * 0.613, 0.016 * Math.sin(2.31 * k));
        box(stack, 0, 0, 0, 0.477, 0.103, 0.492, c.textiles[colors[(j * 5 + i + 2 + (k % 2)) % 7]], 0.043);
        box(stack, 0.153, 0.053, 0.071, 0.053, 0.002, 0.111, linen);
        box(
          stack,
          0,
          0.009,
          0.236,
          0.402,
          0.022,
          0.013,
          c.textiles[colors[(j * 5 + i + 2 + (k % 2)) % 7]],
          0.006,
        );
      }
    }
  // 整个橱窗展示架缓慢转动，裙子跟随转台，不改变面料纹理。
  const display = group(live, 3.982, 0, 2.492);
  c.tube(fixed, 3.982, 0.148, 2.492, 1.439, 0.287, plum, 1.473, 52);
  c.tube(display, 0, 0.296, 0, 1.389, 0.059, c.marble, 1.397, 52);
  c.ring(display, 0, 0.319, 0, 1.393, 0.013, brass);
  for (const s of [-1, 1]) {
    const mannequin = group(display, s * 0.592, 0.331, 0, s * 0.319);
    c.tube(mannequin, 0, 0.056, 0, 0.27, 0.109, brass);
    c.tube(mannequin, 0, 0.839, 0, 0.023, 1.579, brass);
    const hanger = group(mannequin, 0, 1.65, 0);
    c.tube(hanger, 0, 0.066, 0, 0.058, 0.193, wood);
    hanger.scale.setScalar(1.183);
    dress(c, hanger, s > 0 ? denim : dust, s > 0 ? 0 : 1);
    for (const k of [-1, 1]) shoe(c, mannequin, 0.111 * k, 0, 0.417, s > 0 ? dust : denim);
  }
  batchDetails(display);
  // 橱窗模特缓慢旋转展示成衣侧面。
  c.animate((t) => {
    display.rotation.y = t * 0.239;
  });
  const desk = counter(c, fixed, 3.412, -0.608, 3.099, 0.942, 0.981, plum, c.marble, 3);
  till(c, desk, -0.519, 0.984, 0.036, plum);
  for (let j = 0; j < 3; j++) {
    box(desk, 0.79, 0.981 + 0.236, 0.216 - j * 0.232, 0.496, 0.463, 0.184, j % 2 ? dust : linen, 0.011);
    c.ring(desk, 0.79, 1.45, 0.221 - j * 0.232, 0.112, 0.008, brass, false);
    c.sign(desk, 0.79, 1.212, 0.314 - j * 0.232, 0.291, 0.173, '折光', linen, plum);
  }
  c.piece(fixed, 'bench', -2.456, 3.12);
  // 皮包和鞋履构成同一组搭配，拉近可见金属扣、提梁和肩带。
  const bag = c.group(fixed, -2.921, 0.49, 3.083);
  box(bag, 0, 0.157, 0, 0.382, 0.341, 0.161, suede, 0.046);
  box(bag, 0, 0.217, 0.094, 0.359, 0.179, 0.034, plum, 0.012);
  box(bag, 0, 0.162, 0.119, 0.068, 0.052, 0.023, brass, 0.005);
  curve(
    c.kit,
    bag,
    [
      [-0.114, 0.311, 0],
      [-0.057, 0.487, 0],
      [0.071, 0.488, 0],
      [0.126, 0.324, 0],
    ],
    0.014,
    plum,
  );
  c.plant(fixed, R - 0.493, 0, -2.316, 0.953);
  c.plant(fixed, L + 0.632, 0, 3.371, 1.091);
  c.lightAt(4.026, 2.864, 2.482, '#fff1ce', 11.772, 4.94);
}
