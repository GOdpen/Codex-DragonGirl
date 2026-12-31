import * as T from '../vendor/three.module.min.js';
import { batchDetails } from '../materials.js';
import { curve, pottery } from '../craft.js';
import { plaque } from './building.js';
import { terrain, bed, pathLight, bench } from './landscape.js';

export const designs = {
  funfair: {
    w: 22.8,
    d: 16.28,
    custom: true,
    area: {
      height: 10.721,
      frontHeight: 3.36,
      center: [0, 2.348, 0],
      yaw: 0.243,
      pitch: 0.47,
      zoom: 1.083,
      minPitch: 0.117,
      extra: [[-7, 10.471, -4.536]],
    },
  },
};
const gold = '#ecad50',
  navy = '#1e5063',
  cherry = '#bc3947',
  milk = '#ffedc6',
  mint = '#3daba9';
const hues = [cherry, '#e66c3a', '#13899e', '#d89438', '#785e9e', mint];

// 铆钉、轮缘灯、钢索与轴毂共用主轮，悬挂舱各有水平轴。
function ferris(c) {
  const { fixed, live, group, tube, orb, box, rod, brass, frontDisk, ink, bulb } = c;
  const x = -4.937,
    z = -4.18,
    rot = 0.151,
    H = 5.84,
    R = 4.593;
  const struts = group(fixed, x, 0, z, rot),
    hub = group(live, x, H, z, rot),
    wheel = group(hub);
  box(struts, 0, 0.132, 0, 9.927, 0.263, 4.051, navy, 0.054);
  box(struts, 0, 0.293, 0, 9.617, 0.074, 3.85, milk, 0.043);
  for (let i = 0; i < 3; i++)
    box(struts, 1.325, 0.054 + i * 0.096, 2.609 - i * 0.244, 2.66, 0.117, 0.301, '#c8a480', 0.019);
  for (const s of [-1, 1]) {
    for (const k of [-1, 1]) {
      const a = [s * 2.327, 0.271, 1.428 * k],
        b = [0, H, 0.975 * k];
      rod(struts, a, b, 0.154, navy, 0.121);
      rod(struts, [s * 2.358, 0.271, 1.565 * k], [0, H, 1.078 * k], 0.021, bulb);
      box(struts, s * 2.33, 0.461, k * 1.42, 0.478, 0.371, 0.44, cherry, 0.041);
    }
    rod(struts, [-1.084, 3.131, s * 1.183], [1.084, 3.131, s * 1.183], 0.065, brass);
  }
  frontDisk(struts, 0, H, 0, 0.278, 2.16, brass);
  for (const s of [-1, 1]) {
    frontDisk(struts, 0, H, s * 1.105, 0.61, 0.224, cherry, 44);
    frontDisk(struts, 0, H, s * 1.232, 0.478, 0.064, gold);
    for (let j = 0; j < 10; j++) {
      const a = (j * Math.PI) / 5;
      orb(struts, 0.348 * Math.sin(a), H + 0.348 * Math.cos(a), s * 1.292, 0.049, 0.049, 0.044, bulb);
    }
    orb(struts, 0, H, s * 1.302, 0.267, 0.267, 0.107, milk);
  }
  const n = 72;
  // 轮辐和座舱使用相同的圆周分度。
  const rim = (i, r, z) => [Math.cos((2 * Math.PI * i) / n) * r, Math.sin((2 * Math.PI * i) / n) * r, z];
  for (let j = 0; j < n; j++) {
    for (const s of [-1, 1]) {
      const a = s * 0.682;
      rod(wheel, rim(j, R, a), rim(j + 1, R, a), 0.072, cherry);
      rod(wheel, rim(j, R - 0.363, a), rim(j + 1, R - 0.363, a), 0.047, gold);
      rod(wheel, rim(j, R, a), rim(j + 1, R - 0.363, a), 0.025, milk);
      if (j % 3 === 0) rod(wheel, [0, 0, s * 0.681], rim(j, R - 0.365, a), 0.034, milk);
      orb(wheel, ...rim(j, R - 0.022, a + s * 0.073), 0.054, 0.054, 0.053, bulb);
    }
    if (j % 4 === 0) rod(wheel, rim(j, R, -0.711), rim(j, R, 0.711), 0.059, brass);
  }
  batchDetails(wheel);
  for (let j = 0; j < n; j += 4) {
    const seat = group(wheel, ...rim(j, R, 0)),
      tint = hues[(j / 4) % hues.length];
    seat.name = 'wheel-cabin-' + j;
    box(seat, 0, -0.516, 0, 0.865, 0.429, 0.97, tint, 0.091);
    box(seat, 0, -0.331, 0, 0.897, 0.046, 1.001, brass, 0.014);
    box(seat, 0, -0.167, 0, 0.866, 0.307, 0.932, '#adcbd2', 0.076);
    box(seat, 0, 0.013, 0, 0.974, 0.117, 1.049, tint, 0.048);
    for (const side of [-1, 1]) {
      for (const k of [-1, 0, 1]) box(seat, k * 0.357, -0.163, side * 0.464, 0.038, 0.327, 0.048, tint);
      box(seat, 0, -0.46, side * 0.491, 0.198, 0.196, 0.013, milk, 0.041);
    }
    batchDetails(seat);
    // 座舱与轮盘反向转动，底板始终水平。
    c.animate((t) => {
      seat.rotation.z = -t * 0.142;
    });
  }
  // 按统一角速度推进轮圈、辐条及悬挂点。
  c.animate((t) => {
    wheel.rotation.z = t * 0.142;
  });
  c.lightAt(x, 3.42, z + 2, '#ffc887', 24, 8);
}

// 木马的膝关节、鬃毛、鞍具与缰绳按奔跑姿态布置。马头沿转盘切线朝向行进方向。
function horse(c, g, tint) {
  const { orb, rod, box, brass, ink } = c;
  orb(g, 0, 0, 0, 0.442, 0.197, 0.17, milk);
  orb(g, 0.187, 0.196, 0, 0.14, 0.34, 0.121, milk).rotation.z = -0.423;
  orb(g, 0.347, 0.417, 0, 0.213, 0.121, 0.102, milk).rotation.z = -0.334;
  orb(g, 0.513, 0.361, 0, 0.082, 0.083, 0.093, '#d6977b');
  for (const s of [-1, 1]) {
    orb(g, 0.244, 0.558, s * 0.048, 0.039, 0.109, 0.046, milk).rotation.z = 0.218;
    orb(g, 0.373, 0.456, s * 0.098, 0.023, 0.027, 0.014, ink);
    curve(
      c.kit,
      g,
      [
        [0.461, 0.433, 0.092 * s],
        [0.41, 0.279, 0.121 * s],
        [0.15, 0.23, 0.155 * s],
        [-0.152, 0.178, 0.145 * s],
      ],
      0.012,
      tint,
    );
    for (const k of [-1, 1]) {
      const knee = [k * (0.324 + 0.103 * s), -0.273 + 0.105 * s * k, 0.112 * s];
      const tip = [k * (0.512 + 0.123 * s), -0.371 - 0.047 * s, 0.118 * s];
      rod(g, [k * 0.217, 0.03, 0.103 * s], knee, 0.072, milk, 0.053);
      rod(g, knee, tip, 0.053, milk, 0.038);
      orb(g, ...tip, 0.061, 0.054, 0.049, '#825638');
    }
  }
  for (let j = 0; j < 7; j++) orb(g, 0.021 + j * 0.026, 0.135 + j * 0.062, 0, 0.071, 0.09, 0.112, tint);
  for (let j = 0; j < 3; j++)
    curve(
      c.kit,
      g,
      [
        [-0.339, 0.082, 0],
        [-0.546, 0.141, j * 0.023],
        [-0.692, -0.03, j * 0.032],
        [-0.791, -0.062, j * 0.047],
      ],
      0.034,
      tint,
    );
  box(g, -0.088, 0.119, 0, 0.308, 0.11, 0.369, tint, 0.052);
  box(g, -0.088, 0.178, 0, 0.269, 0.049, 0.33, brass, 0.012);
  batchDetails(g);
}

// 分片缝制的旋转木马顶棚，金属导杆带动每匹木马交错升降。
function carousel(c) {
  const { fixed, live, group, box, tube, ring, orb, rod, brass, bulb } = c;
  const x = 5.763,
    z = -2.514;
  const pedestal = group(fixed, x, 0, z),
    turn = group(live, x, 0, z);
  tube(pedestal, 0, 0.161, 0, 3.394, 0.326, navy, 3.428, 64);
  for (const [r, y, tone] of [
    [3.326, 0.304, gold],
    [3.121, 0.39, cherry],
    [3.055, 0.488, milk],
  ])
    tube(pedestal, 0, y, 0, r, 0.109, tone, r + 0.015, 64);
  tube(pedestal, 0, 1.847, 0, 0.61, 2.698, cherry, 0.637, 24);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    const mirror = group(pedestal, 0, 0, 0, a);
    box(mirror, 0, 1.661, 0.634, 0.251, 1.731, 0.032, brass, 0.011);
    box(mirror, 0, 1.667, 0.659, 0.187, 1.621, 0.024, '#89bbc2', 0.007);
  }
  const cap = c.layer(c.world, x, 0, z);
  for (let i = 0; i < 20; i++) {
    const start = (i * Math.PI) / 10,
      step = Math.PI / 10;
    const canvas = new T.CylinderGeometry(0.185, 3.427, 1.453, 8, 1, false, start, step + 0.001);
    c.kit.mesh(cap, canvas, i % 2 ? milk : cherry, 0, 3.899, 0);
    const eave = group(cap, 0, 3.113, 0, start + step / 2);
    box(eave, 0, 0, 3.393, 1.091, 0.316, 0.139, navy, 0.03);
    orb(eave, 0, -0.109, 3.428, 0.441, 0.216, 0.067, i % 2 ? cherry : milk);
    for (const dx of [-0.361, 0, 0.361]) orb(eave, dx, -0.092, 3.501, 0.053, 0.054, 0.056, bulb);
    rod(
      cap,
      [0.177 * Math.sin(start), 4.655, 0.177 * Math.cos(start)],
      [3.427 * Math.sin(start), 3.182, 3.427 * Math.cos(start)],
      0.028,
      gold,
    );
  }
  for (const y of [3.248, 2.971]) ring(cap, 0, y, 0, 3.471, 0.054, brass);
  tube(cap, 0, 4.785, 0, 0.096, 0.431, brass, 0.244);
  orb(cap, 0, 5.033, 0, 0.154, 0.164, 0.151, gold);
  // 俯看时收起彩棚，露出木马的活动范围。
  c.onView((cam, target, top) => {
    cap.visible = !top;
  });
  const riders = [];
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5,
      r = 2.36;
    const pivot = group(turn, r * Math.sin(a), 0, r * Math.cos(a), a);
    rod(pivot, [0, 0.512, 0], [0, 3.253, 0], 0.022, brass);
    const rider = group(pivot, 0, 1.323, 0);
    horse(c, rider, hues[i % 6]);
    riders.push(rider);
  }
  // 旋转木马与上下起伏共用园区时钟。
  c.animate((t) => {
    turn.rotation.y = t * 0.376;
    for (const [j, rider] of riders.entries())
      rider.position.y = 1.409 + 0.306 * Math.sin(1.455 * t + j * Math.PI);
  });
  c.lightAt(x, 2.424, z, '#ffd091', 24.512, 6.222);
}

// 茶杯巡游同时围绕公转轴与各自杯底自转，杯柄最大外沿不靠近外圈栏杆。
function teaRide(c, x, z) {
  const { tube, group, ring, brass } = c;
  tube(c.fixed, x, 0.154, z, 2.761, 0.299, mint, 2.847, 52);
  tube(c.fixed, x, 0.324, z, 2.669, 0.077, milk, 2.693, 52);
  tube(c.fixed, x, 1.092, z, 0.223, 1.46, cherry, 0.577, 20);
  c.orb(c.fixed, x, 1.832, z, 0.386, 0.366, 0.387, brass);
  const disk = group(c.live, x, 0.367, z);
  for (let i = 0; i < 5; i++) {
    const a = (2 * Math.PI * i) / 5;
    const pivot = group(disk, 1.713 * Math.sin(a), 0, 1.713 * Math.cos(a));
    const hue = hues[i];
    pottery(
      c.kit,
      pivot,
      0,
      0,
      0,
      [
        [0, 0],
        [0.442, 0],
        [0.488, 0.094],
        [0.499, 0.212],
        [0.671, 0.461],
        [0.689, 0.789],
        [0.632, 0.783],
        [0.614, 0.563],
        [0.468, 0.332],
        [0, 0.309],
      ],
      hue,
      32,
    );
    ring(pivot, 0, 0.792, 0, 0.66, 0.041, brass);
    ring(pivot, 0.65, 0.544, 0, 0.216, 0.052, hue, false);
    tube(pivot, 0, 0.553, 0, 0.029, 0.445, brass);
    ring(pivot, 0, 0.796, 0, 0.191, 0.026, milk);
    for (const s of [-1, 1]) c.box(pivot, 0, 0.419, s * 0.377, 0.484, 0.135, 0.203, milk, 0.059);
    batchDetails(pivot);
    // 相邻茶杯按相反方向自转。
    c.animate((t) => {
      pivot.rotation.y = (i % 2 ? 0.83 : -0.744) * t + a;
    });
  }
  // 外盘带动所有茶杯一起公转。
  c.animate((t) => {
    disk.rotation.y = t * 0.327;
  });
}

// 复古售票窗、独立检票口和折返排队区，大门中央留出通道。
function entrance(c) {
  const { group, fixed, box, tube, rod, brass, bulb } = c;
  const g = group(fixed, -0.051, 0, 6.385);
  for (const s of [-1, 1]) {
    box(g, 1.838 * s, 1.427, 0, 0.316, 2.871, 0.347, navy, 0.036);
    for (const y of [0.165, 2.484, 2.699]) box(g, 1.838 * s, y, 0, 0.432, 0.109, 0.471, brass);
    box(g, 0.826 * s, 0.539, -0.176, 0.297, 1.073, 0.705, mint, 0.041);
    box(g, 0.826 * s, 1.068, -0.09, 0.274, 0.058, 0.33, bulb);
    for (const k of [-1, 1]) rod(g, [s * 0.826, 0.797, 0.18], [s * 0.826 + 0.32 * k, 0.727, 0.18], 0.019, brass);
    const f = group(g, s * 2.906, 0, 0);
    box(f, 0, 0.567, 0, 1.597, 1.133, 1.364, cherry, 0.023);
    for (let j = -4; j <= 4; j++) box(f, j * 0.16, 0.563, 0.683, 0.029, 1.059, 0.031, milk);
    box(f, 0, 1.151, 0.241, 1.695, 0.112, 1.202, navy, 0.017);
    for (const k of [-1, 1])
      for (const side of [-1, 1]) box(f, side * 0.739, 1.671, k * 0.586, 0.084, 1.18, 0.094, milk);
    for (let j = -4; j <= 4; j++)
      box(f, j * 0.197, 2.311, 0.026, 0.191, 0.108, 1.579, j % 2 ? milk : cherry).rotation.x = 0.113;
    plaque(c, f, 0, 1.939, 0.684, 1.231, 0.273, s > 0 ? '星 轮 票 务' : '入 园 指 南', navy);
    c.sign(f, 0, 1.57, -0.468, 1.332, 0.591, s > 0 ? '儿童票   成人票' : '游园 · 10:00 — 22:00', navy, milk);
  }
  for (let j = -8; j <= 8; j++) {
    const x = 0.24 * j,
      y = 3.189 - 0.078 * x * x;
    box(g, x, y, 0, 0.244, 0.619, 0.324, navy);
    c.orb(g, x, y + 0.211, 0.178, 0.049, 0.049, 0.046, bulb);
  }
  plaque(c, g, 0, 2.952, 0.222, 2.927, 0.507, '星 轮 游 乐 园', cherry);
  c.lightAt(-0.051, 2.71, 6.589, '#ffb670', 16.7, 6.291);
  for (const z of [-1.345, -0.442, 0.438]) {
    for (let j = 0; j < 8; j++) {
      const x = -8.356 + j * 0.76;
      tube(fixed, x, 0.415, z, 0.027, 0.827, brass);
      tube(fixed, x, 0.062, z, 0.11, 0.107, navy);
      if (j > 0)
        curve(
          c.kit,
          fixed,
          [
            [x - 0.76, 0.774, z],
            [x - 0.38, 0.596, z],
            [x, 0.774, z],
          ],
          0.014,
          cherry,
        );
    }
  }
  // 手推车的有边轮辋和成束的系绳气球。
  const cart = group(fixed, 3.56, 0, 2.652, -0.334);
  box(cart, 0, 0.668, 0, 1.282, 0.668, 0.752, mint, 0.084);
  for (const k of [-1, 1]) {
    c.ring(cart, k * 0.447, 0.265, 0.393, 0.247, 0.04, navy, false);
    for (let j = 0; j < 6; j++)
      rod(
        cart,
        [k * 0.447, 0.265, 0.383],
        [k * 0.447 + 0.232 * Math.sin(j * 1.047), 0.265 + 0.232 * Math.cos(j * 1.047), 0.384],
        0.012,
        brass,
      );
  }
  plaque(c, cart, 0, 0.746, 0.412, 0.943, 0.246, '彩色气球', cherry);
  for (let i = 0; i < 13; i++) {
    const x = 0.42 * Math.cos(2.4 * i) * Math.sqrt(i / 3),
      z = 0.35 * Math.sin(2.4 * i) * Math.sqrt(i / 3),
      y = 2.983 - 0.072 * i;
    rod(cart, [0, 0.961, 0], [x, y, z], 0.006, milk);
    c.orb(cart, x, y, z, 0.217, 0.288, 0.229, hues[i % 6]);
  }
}

// 游园主路从门口分流到三个游乐项目，绿地里的矮灯照亮长椅和花池。
export function decorate(c) {
  // 以主路为轴，画出连通木马和摩天轮的弧形步道。
  terrain(
    c,
    // 沿主路和游乐设施的边界绘制步道。
    (b, path) => {
      path(
        [
          [0, 8.298],
          [-0.034, 4.231],
          [-0.568, 0.278],
          [0.548, -4.376],
          [0.563, -8.281],
        ],
        3.33,
        '#d6b28c',
      );
      path(
        [
          [-11.56, 1.664],
          [-5.71, 1.278],
          [1.183, 1.381],
          [6.112, 0.975],
          [11.636, -1.712],
        ],
        2.483,
        '#f1cf9a',
      );
      path(
        [
          [-7.33, 8.431],
          [-9.779, 4.335],
          [-10.232, -2.667],
        ],
        1.279,
      );
      path(
        [
          [9.633, 8.51],
          [8.331, 3.139],
          [9.964, -5.633],
          [7.184, -8.452],
        ],
        1.259,
      );
    },
    '#9fbe7a',
  );
  ferris(c);
  carousel(c);
  teaRide(c, -6.32, 4.168);
  entrance(c);
  bed(c, 6.417, 4.691, 1.424, 0.31, '#ffd172');
  for (const s of [-1, 1]) {
    bench(c, 6.432, 4.691 + s * 0.584, s < 0 ? Math.PI : 0);
    bed(c, 9.949, 3.974 + s * 1.853, 0.626, 0.913, '#ff9574');
    pathLight(c, 8.301 * s, 7.559, 2.276);
    pathLight(c, 9.479 * s, -6.917, 2.483);
  }
  // 栏杆沿园界布置，不跨过正门和侧向小径。
  for (const s of [-1, 1]) {
    for (let j = 0; j < 8; j++) {
      const x = s * (4.142 + 0.561 * j);
      c.tube(c.fixed, x, 0.362, 7.814, 0.026, 0.739, navy);
      c.orb(c.fixed, x, 0.729, 7.814, 0.061, 0.061, 0.061, c.bulb);
      if (j > 0)
        for (const y of [0.245, 0.636]) c.box(c.fixed, x - s * 0.278, y, 7.814, 0.563, 0.028, 0.034, navy);
    }
    // 细钢索下的彩旗和串灯。
    for (const [z0, z1] of [
      [-7.391, -2.167],
      [2.356, 6.311],
    ]) {
      const x = 10.967 * s;
      for (const z of [z0, z1]) c.tube(c.fixed, x, 1.948, z, 0.039, 3.91, navy);
      curve(
        c.kit,
        c.fixed,
        [
          [x, 3.765, z0],
          [x, 3.284, (z0 + z1) / 2],
          [x, 3.765, z1],
        ],
        0.014,
        navy,
      );
      for (let i = 0; i < 13; i++) {
        const u = (i + 0.5) / 13,
          z = z0 + (z1 - z0) * u,
          y = 3.224 + 1.924 * (u - 0.5) ** 2;
        if (i % 2) c.tube(c.fixed, x, y - 0.146, z, 0.156, 0.298, hues[i % 6], 0.012, 4).rotation.y = 0.785;
        else c.orb(c.fixed, x, y - 0.061, z, 0.057, 0.079, 0.057, c.bulb);
      }
    }
  }
  c.lightAt(-6.393, 2.564, 4.155, '#ffd896', 18, 5.219);
  for (let j = 0; j < 7; j++) bed(c, -8.1 + j * 2.69, -7.422, 1.229, 0.527, j % 2 ? '#ff9a87' : milk);
}
