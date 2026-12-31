import * as T from '../vendor/three.module.min.js';
import { fabric } from '../materials.js';
import { panorama } from './screens.js';
import { till, ticker, board } from './fittings.js';
import { counter, plaque, windowWall } from './building.js';
import { curve } from '../craft.js';

const red = '#9f3044',
  velvet = '#751b32',
  ink = '#231f2e',
  gold = '#e2af64',
  paper = '#fff2cf';

// 每排椅子的扶手、杯架、脚座和缝线沿阶梯标高布置。
function auditorium(c) {
  const { fixed, box, group, ring, ink: frame, rod, brass, B, L } = c;
  const fabricSeat = fabric('#ac3346'),
    edge = fabric('#783042');
  const x = -1.991;
  for (let j = 0; j < 6; j++) {
    const h = 0.156 + j * 0.267,
      z = -3.639 + j * 1.217;
    const row = group(fixed, x, 0, z);
    box(row, 0, h / 2, 0, 9.793, h, 1.219, ink);
    box(row, 0, h - 0.026, -0.605, 9.783, 0.043, 0.039, velvet);

    for (let k = 0; k < 10; k++) {
      const u = (k - 4.5) * 0.903;
      const chair = group(row, u, h, 0);
      box(chair, 0, 0.194, 0, 0.646, 0.38, 0.532, frame, 0.035);
      box(chair, 0, 0.442, -0.042, 0.676, 0.166, 0.683, fabricSeat, 0.077);
      box(chair, 0, 0.766, 0.317, 0.751, 0.988, 0.216, fabricSeat, 0.095).rotation.x = 0.097;
      box(chair, 0, 1.036, 0.223, 0.673, 0.313, 0.127, edge, 0.063);
      box(chair, 0, 0.961, 0.441, 0.127, 0.073, 0.031, brass, 0.012);
      for (const s of [-1, 1]) {
        box(chair, s * 0.378, 0.428, 0, 0.101, 0.436, 0.512, edge, 0.047);
        box(chair, s * 0.381, 0.628, 0, 0.126, 0.079, 0.608, frame, 0.037);
        ring(chair, 0.382 * s, 0.673, -0.173, 0.045, 0.009, brass);
      }
      // 从银幕打来的柔和光泽附着在椅背上，不穿到外墙。
      const reflected = c.kit.surface('#db6b6d', {
        transparent: true,
        opacity: 0.121,
        depthWrite: false,
        emissive: '#ffb283',
        emissiveIntensity: 0.63,
      });
      const sheen = box(c.live, x + u, h + 1.228, z + 0.364, 0.639, 0.064, 0.136, reflected, 0.029);
      // 通道座位的屏幕反光按排数衰减。
      c.animate((t) => {
        reflected.opacity = (0.094 + 0.086 * Math.sin(t * 1.643 + k * 0.28)) * (1 - j * 0.092);
      });
    }
  }
  // 两边过道的踏步与座席分离，便于从走廊看清银幕和末排。
  for (const s of [-1, 1]) {
    for (let i = 0; i < 12; i++) {
      const y = 0.079 + i * 0.1335,
        z = -3.944 + i * 0.6085;
      box(fixed, x + s * 5.397, y / 2, z, 1.067, y, 0.609, '#724256');
      box(fixed, x + s * 5.397, y + 0.009, z - 0.259, 0.766, 0.012, 0.025, c.bulb);
    }
  }
}

// 放映窗、银幕和吸音墙。切到观影方向时能从通道看清完整画面。
function projection(c) {
  const { B, L, fixed, back, front, left, group, box, rod, brass, bulb } = c;
  const x = -1.991;
  box(back, x, 2.764, B + 0.034, 12.747, 5.546, 0.157, ink);
  box(back, x, 2.893, B + 0.214, 8.32, 4.713, 0.224, '#0d1526', 0.066);
  const display = c.kit.mesh(c.live, new T.PlaneGeometry(8.07, 4.539), panorama(c), x, 2.877, B + 0.336);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 11; i++)
      c.tube(
        back,
        x + s * (4.263 + i * 0.156),
        2.705,
        B + 0.378 + (i % 2) * 0.092,
        0.127,
        5.348,
        i % 2 ? velvet : red,
        0.147,
        12,
      );
    box(back, x + 4.131 * s, 2.865, B + 0.392, 0.031, 4.669, 0.016, gold);
    for (const y of [1.246, 3.669]) {
      const g = group(back, x + s * 5.593, y, B + 0.644);
      box(g, 0, 0, 0, 0.469, 1.437, 0.412, '#18202a', 0.023);
      for (const k of [-1, 1]) c.frontDisk(g, 0, k * 0.273, 0.222, 0.186, 0.038, frameTone);
    }
  }
  const rightWall = c.layer();
  for (const s of [-1, 1]) {
    const wall = s < 0 ? left : rightWall;
    for (let i = 0; i < 9; i++) {
      const z = -6.133 + i * 1.067;
      box(wall, x + 6.047 * s, 2.676, z, 0.151, 5.379, 1.066, i % 2 ? velvet : '#642939');
      box(wall, x + 5.941 * s, 2.677, z - 0.482, 0.067, 5.37, 0.052, gold);
      if (i % 2) box(wall, x + 5.886 * s, 3.269, z, 0.081, 1.052, 0.093, bulb);
    }
  }
  // 靠前景的放映室顶部按视线切去，底座留出阶梯连接与门洞。
  const booth = c.layer();
  box(booth, x, 2.948, 3.218, 9.674, 4.858, 0.215, ink);
  box(booth, x, 4.379, 3.074, 2.41, 0.684, 0.382, '#101424');
  box(booth, x, 4.369, 2.854, 2.004, 0.336, 0.095, '#526675');
  c.frontDisk(booth, x, 4.378, 2.781, 0.139, 0.128, bulb);
  const beam = new T.MeshBasicMaterial({
    transparent: true,
    opacity: 0.062,
    depthWrite: false,
    side: T.DoubleSide,
    color: '#aad6ff',
    blending: T.AdditiveBlending,
  });
  const cone = c.kit.mesh(c.live, new T.ConeGeometry(1.33, 9.13, 34, 1, true), beam, x, 3.707, -1.781);
  cone.rotation.x = Math.PI / 2 - 0.148;
  cone.scale.x = 1.859;
  // 模拟放映光柱的低幅呼吸变化。
  c.animate((t) => {
    beam.opacity = 0.046 + 0.016 * Math.cos(t * 1.518);
  });
  // 移除挡住观众席的放映室一侧，投影光束只在银幕可见时显示。
  c.onView((cam, target, top) => {
    const v = cam.position.clone().sub(target);
    display.visible = back.visible;
    cone.visible = back.visible && !top;
    booth.visible = !top && v.z < 0;
    rightWall.visible = !top && v.x < -0.087 * v.y;
  });
  // 两条楼梯从前厅地面登上最后一排的标高，右侧平台横向通往厅内过道。
  const rise = 0.079 + 11 * 0.1335;
  for (const [axis, side] of [
    [5.046, 1],
    [-7.53, -1],
  ]) {
    for (let j = 0; j < 11; j++) {
      const y = ((j + 1) * rise) / 11,
        z = 6.221 - j * 0.282;
      box(fixed, axis, y / 2, z, 1.185, y, 0.281, '#674256');
      box(fixed, axis, y + 0.009, z + 0.109, 1.014, 0.017, 0.024, bulb);
      if (j % 2 === 0) rod(fixed, [axis + side * 0.544, y, z], [axis + side * 0.544, y + 0.761, z], 0.019, brass);
    }
    rod(
      fixed,
      [axis + side * 0.544, 0.761 + rise / 11, 6.221],
      [axis + side * 0.544, rise + 0.761, 3.401],
      0.029,
      brass,
    );
  }
  box(fixed, 4.791, rise / 2, 2.623, 1.721, rise, 1.273, '#724256');
  box(fixed, 3.472, rise / 2, 3.218, 1.189, rise, 0.316, '#724256');
  box(fixed, -7.514, rise / 2, 3.156, 1.202, rise, 0.256, '#724256');
  box(fixed, x, 1.056, 3.234, 9.657, 2.097, 0.251, ink);
  box(fixed, x, 1.929, 3.377, 9.526, 0.042, 0.056, gold);
  for (const s of [-1, 1]) {
    const wall = group(fixed, x + s * 4.228, 0, 3.432);
    plaque(c, wall, 0, 1.679, 0, 0.787, 0.314, s > 0 ? '入 口 →' : '← 出 口', '#197260');
  }
}
const frameTone = '#394657';

// 前厅售票、零食柜、票根和爆米花机都可以从前门和侧面查看。
function lobby(c) {
  const { fixed, box, F, R, group, brass, bulb, B } = c;
  const ticket = counter(c, fixed, -4.117, 4.311, 5.028, 1.159, 0.962, red, c.marble, 7);
  for (const s of [-1, 1]) till(c, ticket, s * 1.473, 0.964, 0, red);
  plaque(c, ticket, 0, 0.523, 0.626, 2.264, 0.457, '星 幕 影 城', ink, gold);
  ticker(
    c,
    -1.967,
    2.123,
    3.404,
    3.67,
    0.391,
    ['云帆   14:30    1 号厅', '开场前 10 分钟检票', '云帆   16:20    1 号厅'],
    ink,
    '#ffd27f',
  );
  for (const s of [-1, 1]) box(fixed, -1.971 + s * 1.715, 1.936, 3.408, 0.044, 0.423, 0.049, brass);
  const treats = counter(c, fixed, 1.446, 4.312, 3.654, 1.166, 0.942, velvet, c.wood, 4);
  box(treats, -0.674, 1.612, 0, 1.317, 1.323, 0.827, c.glass);
  for (const s of [-1, 1])
    for (const k of [-1, 1]) box(treats, -0.674 + 0.631 * s, 1.594, 0.403 * k, 0.049, 1.376, 0.047, red);
  box(treats, -0.674, 2.296, 0, 1.419, 0.186, 0.971, red, 0.036);
  c.sign(treats, -0.674, 2.311, 0.489, 1.057, 0.166, '爆 米 花', paper, red);
  c.tube(treats, -0.674, 1.872, 0, 0.391, 0.327, c.steel);
  for (let j = 0; j < 180; j++)
    c.orb(
      treats,
      -1.218 + c.rng() * 1.069,
      1.055 + c.rng() * 0.281,
      c.rng() * 0.654 - 0.337,
      0.069,
      0.071,
      0.07,
      j % 3 ? '#ffcd75' : paper,
    );
  for (let j = 0; j < 5; j++) {
    c.tube(treats, 0.25 + 0.317 * j, 1.129, 0.067, 0.145, 0.371, red, 0.11);
    c.ring(treats, 0.25 + 0.317 * j, 1.319, 0.067, 0.144, 0.015, paper);
  }
  const side = c.group(c.right, R - 0.178, 0, -1.053, -Math.PI / 2);
  box(side, 0, 1.967, 0, 10.764, 3.927, 0.149, ink);
  for (let j = 0; j < 3; j++) {
    const poster = c.group(side, (j - 1) * 3.104, 0, 0.028);
    c.decor().picture(poster, 0, 1.778, 0.056, 2.429, 1.591, j === 1 ? 'hills' : 'print');
    plaque(c, poster, 0, 2.924, 0.131, 2.311, 0.336, ['云帆 · 首映', '山海 · 新片', '落日 · 特映'][j], red);
  }
  for (const s of [-1, 1]) {
    c.piece(fixed, 'bench', 6.587, -1.637 + s * 1.902, -Math.PI / 2, 1.055);
    c.plant(fixed, 6.644, 0, -1.642 + s * 3.224, 0.9);
  }
  // 入口在楼梯与票台之间，入口两边的落地玻璃宽度和实际楼梯边线一致。
  windowWall(c, c.front, -1.856, 0.031, F, Math.PI, 9.954, 3.059, 8, ink);
  windowWall(c, c.front, 6.411, 0.031, F, Math.PI, 3.886, 3.059, 4, ink);
  box(fixed, 3.802, 0.029, F, 1.352, 0.042, 0.271, brass);
  box(fixed, 3.806, 0.03, F - 0.517, 1.202, 0.023, 0.665, red);
  box(c.front, 0, 3.33, F, 16.857, 0.667, 0.205, red);
  plaque(c, c.front, 0, 3.332, F + 0.147, 4.116, 0.53, '星 幕 影 城    CINEMA', ink, gold);
  for (let j = -24; j <= 24; j++) c.orb(c.front, j * 0.331, 3.731, F + 0.116, 0.037, 0.041, 0.036, bulb);
  c.lightAt(0.823, 2.926, 4.537, '#ffc388', 15.13, 6.01);
  c.lightAt(-5.347, 2.331, 4.579, '#ffd585', 11.36, 5.39);
}

// 暗厅和售票厅用不同地材和灯带区分。片源在本地生成，全程无声。
export function cinema(c) {
  c.box(c.fixed, 0, -0.069, 0, c.w, 0.132, c.d, '#5c354b');
  c.box(
    c.fixed,
    6.232,
    0.008,
    0,
    4.227,
    0.022,
    c.d,
    c.craft.tiles(['#b49a87', '#b79f8a', '#bca391'], 5, 16, '#927d6a'),
  );
  c.box(c.fixed, -2.184, 0.009, 5.056, 12.64, 0.022, 3.346, '#654153');
  auditorium(c);
  projection(c);
  lobby(c);
  // 每次时段切换后单独压低影厅外光，重新设置时不累计。
  c.atTime(() => {
    // 室外天光压低，厅内保留银幕反光与通道照明。
    for (const light of c.world.children)
      if (light.isDirectionalLight || light.isHemisphereLight) light.intensity *= 0.661;
  });
}
