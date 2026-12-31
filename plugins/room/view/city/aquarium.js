import * as T from '../vendor/three.module.min.js';
import { sheet, curve } from '../craft.js';
import { texture, batchDetails } from '../materials.js';
import { plaque, windowWall } from './building.js';
import { shoal, reef, bubbles, caustics } from './aquatic.js';

const navy = '#0b263e',
  floor = '#17405a',
  ink = '#102639',
  cerulean = '#227082',
  white = '#e0ffff',
  gold = '#e5bd73';
export const designs = {
  aquarium: {
    w: 16.261,
    d: 11.641,
    custom: true,
    water: 1.565,
    lamp: '#96efff',
    area: { yaw: 0.211, pitch: 0.494, zoom: 1.119, height: 5.04, center: [0, 1.754, 0.172], minPitch: 0.08 },
  },
};

// 深浅海水、上方折射和阳光光束绘到缸壁，构成远层礁群。前排珊瑚和鱼都是真实网格。
function deep(c) {
  // 从水面到缸底的色带与光束只在创建纹理时生成一次。
  const map = texture(1024, 448, (g, w, h) => {
    const sea = g.createLinearGradient(0, 0, 0, h);
    for (const [at, color] of [
      [0, '#5be1e7'],
      [0.156, '#139dbf'],
      [0.627, '#075083'],
      [1, '#072449'],
    ])
      sea.addColorStop(at, color);
    g.fillStyle = sea;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 126; i++) {
      const x = c.rng() * w,
        wide = c.rng() * 65;
      const shaft = g.createLinearGradient(x, 0, x - 118, h);
      shaft.addColorStop(0, '#affffc22');
      shaft.addColorStop(1, '#92effe00');
      g.fillStyle = shaft;
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x + wide, 0);
      g.lineTo(x - 188 + wide * 1.6, h);
      g.lineTo(x - 237, h);
      g.fill();
    }
    for (let i = 0; i < 200; i++) {
      const u = c.rng() * w,
        v = h * (0.76 + c.rng() * 0.283);
      g.fillStyle = i % 2 ? '#12375f46' : '#082d4766';
      g.beginPath();
      g.ellipse(u, v, 9 + c.rng() * 47, 8 + c.rng() * 79, c.rng(), 0, 6.28);
      g.fill();
    }
    g.fillStyle = '#d6faff83';
    for (let j = 0; j < 960; j++) g.fillRect(c.rng() * w, c.rng() * h, 1.5, c.rng() * 2.5);
  });
  return new T.MeshBasicMaterial({ map });
}

// 主缸观景窗微微向外弯曲，底座和灯槽沿同一组控制点收口。
function mainReef(c) {
  const { fixed, back, box, orb, group, bulb, L, R, B } = c;
  const led = new T.MeshBasicMaterial({ color: '#73ecfd' });
  const body = deep(c);
  const cap = 5.116;
  // 在同一曲面上计算每片观景窗和上下压条的进深。
  const zAt = (x) => -1.403 - 0.0231 * x * x;
  // 缸底和不锈钢裙边跟着玻璃向两侧退，让出弧形参观通路。
  box(back, 0, 2.704, B + 0.13, c.w, 0.257 + cap, 0.231, navy);
  c.kit.mesh(back, new T.PlaneGeometry(c.w - 0.413, 4.983), body, 0, 2.803, B + 0.254);
  const sand = c.kit.surface('#9cc2bb', { side: T.DoubleSide });
  sheet(
    c.kit,
    fixed,
    52,
    1,
    // 将浅色沙床铺到弧形玻璃下方。
    (u, v) => {
      const x = 15.837 * (u - 0.5);
      return [x, 0.408, (B + 0.113) * (1 - v) + zAt(x) * v];
    },
    sand,
  );
  sheet(
    c.kit,
    fixed,
    52,
    1,
    // 按外沿曲率封住池底立面。
    (u, v) => {
      const x = 15.838 * (u - 0.5);
      return [x, 0.439 * v, zAt(x)];
    },
    c.kit.surface(navy, { side: T.DoubleSide }),
  );
  const glass = c.kit.surface('#55bfd6', {
    side: T.DoubleSide,
    roughness: 0.144,
    metalness: 0.126,
    transparent: true,
    opacity: 0.134,
    depthWrite: false,
  });
  sheet(
    c.kit,
    fixed,
    56,
    2,
    // 使主缸通高玻璃与固定压条逐片重合。
    (u, v) => {
      const x = (u - 0.5) * 15.832;
      return [x, 0.371 + 4.573 * v, zAt(x)];
    },
    glass,
  );
  for (const y of [0.439, 4.94]) {
    const line = [];
    for (let j = 0; j <= 48; j++) {
      const x = (j / 48 - 0.5) * 15.838;
      line.push([x, y, zAt(x)]);
      if (j % 12 === 0) box(fixed, x, 2.724, zAt(x), 0.078, 4.74, 0.077, cerulean);
    }
    curve(c.kit, fixed, line, 0.118, navy);
    curve(
      c.kit,
      fixed,
      line.map(([x, y, z]) => [x, y + 0.022, z + 0.113]),
      0.024,
      led,
    );
  }
  for (let j = -3; j <= 3; j++) {
    const x = j * 2.196;
    if (Math.abs(j) > 1) box(back, x, 5.136, B + 0.309, 1.432, 0.114, 0.414, bulb, 0.018);
    for (let i = 0; i < 2; i++) {
      const xx = x + 0.496 * (i ? 1 : -1);
      reef(c, fixed, xx, 0.409, -3.994 - 0.614 * Math.sin(j + i * 1.48), 0.696 + 0.676 * c.rng(), 3 + j + i);
    }
    bubbles(c, x, 0.448, -3.986 + 0.281 * Math.cos(j), 4.16, 23);
  }
  for (let j = 0; j < 34; j++) {
    const x = (c.rng() - 0.5) * 14.81;
    orb(
      fixed,
      x,
      0.45,
      zAt(x) - 0.676 - c.rng() * 0.891,
      0.12 + c.rng() * 0.284,
      0.117 + 0.234 * c.rng(),
      0.214,
      j % 2 ? '#2a6573' : '#8fc2b8',
    );
  }
  // 上层鲨鱼和下层珊瑚鱼的深度错开，尾鳍不碰玻璃。
  shoal(c, c.live, 0, 1.783, -4.024, 14.337, 2.762, 2.513, 17, 1);
  shoal(c, c.live, 0.116, 1.282, -2.906, 9.328, 1.277, 1.214, 14, 0.711);
  caustics(c, 0, 2.859, B + 0.29, 15.62, 4.671, true);
  caustics(c, 0, 0.009, -0.664, 13.161, 2.448);
  for (const s of [-1, 1]) {
    const side = s < 0 ? c.left : c.right;
    const g = group(side, s * (R - 0.132), 0, -4.277, (-s * Math.PI) / 2);
    box(g, 0, 2.526, 0, 2.871, 4.933, 0.142, navy);
    c.kit.mesh(g, new T.PlaneGeometry(2.776, 4.517), body, 0, 2.628, 0.081);
    c.lightAt(s * 4.148, 3.341, -2.974, '#4cdfff', 45.441, 7.91);
  }
  plaque(c, back, 0, 5.247, B + 0.361, 5.391, 0.568, '洄 游   /   深 蓝 海 域', navy, '#bbfcff');
  const band = c.kit.surface('#6cf6ff', {
    roughness: 0.243,
    transparent: true,
    opacity: 0.243,
    depthWrite: false,
  });
  sheet(
    c.kit,
    fixed,
    56,
    2,
    // 从上方封闭弧形主缸，保留水面透明度。
    (u, v) => {
      const x = 15.837 * (u - 0.5);
      return [x, 4.828, (B + 0.268) * (1 - v) + zAt(x) * v];
    },
    band,
  );
}

// 弧面通道由两层连续曲面和八榀环形支撑组成。通道净高按真实半径计算，俯视时保留地面灯带。
function tunnel(c) {
  const { box, fixed, rod, group } = c;
  const roof = c.layer(),
    x = -0.392,
    z = 2.289;
  roof.userData.cutaway = true;
  const shell = c.kit.surface('#78daea', {
    metalness: 0.169,
    roughness: 0.141,
    transparent: true,
    opacity: 0.322,
    depthWrite: false,
    side: T.DoubleSide,
  });
  const bright = new T.MeshBasicMaterial({ color: '#8bf0f9' });
  const r = 1.742,
    outer = 2.326;
  box(fixed, x, 0.092, z, 7.981, 0.191, 2 * r + 0.664, navy, 0.067);
  for (let j = -10; j <= 10; j++) {
    box(fixed, x + j * 0.371, 0.197, z, 0.362, 0.054, 3.259, j % 2 ? '#42828f' : '#437687', 0.011);
    for (const s of [-1, 1]) box(fixed, x + j * 0.371, 0.239, z + s * 1.479, 0.307, 0.02, 0.052, bright);
  }
  for (const s of [-1, 1]) {
    box(fixed, x, 0.578, z + s * r, 7.978, 0.85, 0.319, cerulean, 0.057);
    box(fixed, x, 1.041, z + s * r, 7.961, 0.051, 0.367, bright);
    for (let j = -5; j <= 5; j++)
      box(fixed, x + j * 0.742, 0.55, z + s * (r + 0.164), 0.049, 0.667, 0.064, navy);
    box(fixed, x + s * 4.184, 0.051, z, 0.512, 0.102, 3.476, '#305267', 0.031);
  }
  // 走廊呈拱顶，沿 X 轴延伸，阳光沿上缘扫过。
  sheet(
    c.kit,
    roof,
    18,
    47,
    (u, v) => [x + 7.879 * (u - 0.5), 1.054 + r * Math.sin(v * Math.PI), z + r * Math.cos(v * Math.PI)],
    shell,
  );
  // 鱼群只在内拱顶与外缸之间游动，端面用环形玻璃收口。
  sheet(
    c.kit,
    roof,
    12,
    48,
    (u, v) => [
      x + 7.878 * (u - 0.5),
      1.054 + outer * Math.sin(v * Math.PI),
      z + outer * Math.cos(v * Math.PI),
    ],
    shell,
  );
  for (const end of [-1, 1]) {
    sheet(
      c.kit,
      roof,
      1,
      48,
      // 通道两端按内外半径填充玻璃。
      (u, v) => [
        x + end * 3.943,
        1.054 + (r + (outer - r) * u) * Math.sin(v * Math.PI),
        z + (r + (outer - r) * u) * Math.cos(v * Math.PI),
      ],
      shell,
    );
    // 通道端口使用连续的拱圈压住玻璃外沿。
    const rim = Array.from({ length: 30 }, (_, j) => [
      x + end * 3.943,
      1.054 + outer * Math.sin((j * Math.PI) / 29),
      z + outer * Math.cos((j * Math.PI) / 29),
    ]);
    curve(c.kit, roof, rim, 0.059, navy);
  }
  for (const s of [-1, 1])
    box(fixed, x, 0.516, z + s * (r + outer) * 0.5, 7.886, 1.062, outer - r + 0.019, navy);
  for (let i = -4; i <= 4; i++) {
    const xx = x + i * 0.981;
    // 扶圈采样保留底边与两端的平顺连接。
    const path = Array.from({ length: 28 }, (_, j) => [
      xx,
      1.056 + Math.sin((j * Math.PI) / 27) * (r + 0.018),
      z + Math.cos((j * Math.PI) / 27) * (r + 0.018),
    ]);
    curve(c.kit, roof, path, i % 4 === 0 ? 0.112 : 0.052, navy);
    if (i % 2 === 0)
      curve(
        c.kit,
        roof,
        path.map(([x, y, z]) => [x + (i > 0 ? 0.092 : -0.092), y, z]),
        0.022,
        bright,
      );
  }
  caustics(c, x, 0.231, z, 7.481, 2.896);
  const crown = group(c.live, x, 0, z);
  shoal(c, crown, 0, 2.938, 0, 7.235, 0.201, 1.142, 10, 0.487);
  // 定位到隧道内或俯视时剖开拱顶，避免拱圈挡住手中的相机。拉远仍能看见完整水缸。
  c.onView((camera, target, top) => {
    const inside =
      Math.abs(target.x - x) < 4.03 &&
      Math.abs(target.z - z) < 1.66 &&
      camera.position.distanceTo(target) < 18.5;
    crown.visible = roof.visible = !top && !inside;
  });
}

// 圆柱水母展缸，用半球伞、裙缘和弯曲触须表现不同深度的漂动。
function jellies(c, x, z) {
  const { fixed, tube, ring, group, bulb } = c;
  const glass = c.kit.surface('#51cdd4', {
    side: T.DoubleSide,
    transparent: true,
    opacity: 0.225,
    depthWrite: false,
  });
  tube(fixed, x, 1.701, z, 0.964, 2.762, glass, 0.964, 48);
  for (const y of [0.307, 3.094]) {
    tube(fixed, x, y, z, 1.041, 0.44, navy, 1.041, 56);
    ring(fixed, x, y + 0.17, z, 1.039, 0.028, bulb);
  }
  for (let j = 0; j < 4; j++) {
    const g = group(c.live, x + Math.sin(j * 1.57) * 0.503, 1 + j * 0.35, z + Math.cos(j * 1.57) * 0.437);
    const pink = new T.MeshBasicMaterial({
      color: j % 2 ? '#f7b4df' : '#a5e7ff',
      transparent: true,
      opacity: 0.871,
      side: T.DoubleSide,
    });
    c.kit.mesh(g, new T.SphereGeometry(0.225, 18, 13, 0, Math.PI * 2, 0, 1.838), pink, 0, 0, 0);
    for (let i = 0; i < 7; i++) {
      const dx = 0.134 * Math.sin(i * 0.897),
        dz = 0.134 * Math.cos(i * 0.897);
      curve(
        c.kit,
        g,
        [
          [dx, -0.029, dz],
          [dx * 1.157, -0.212, dz],
          [dx + 0.062, -0.415, dz],
          [dx + 0.014, -0.586, dz * 0.847],
        ],
        0.008,
        j % 2 ? '#fbc9e6' : '#c9ecf3',
      );
    }
    // 水母在各自水层内上浮和收缩，触手跟随旋转。
    c.animate((t) => {
      g.position.y = 1.323 + j * 0.352 + 0.148 * Math.sin(t + j * 2.1);
      g.scale.y = 1 + 0.14 * Math.sin(t * 2.741 + j);
      g.rotation.y = t * 0.293;
    });
  }
  bubbles(c, x - 0.332, 0.491, z - 0.23, 2.426, 21);
  c.lightAt(x, 2.674, z, '#42dfff', 18.629, 4.117);
}

// 两座边缸与隧道之间保留入口通道，唤起近景时不会翻到缸体背面。
export function decorate(c) {
  const { fixed, box, L, R, F, B, d, w } = c;
  box(fixed, 0, -0.129, 0, w, 0.253, d, floor);
  box(
    fixed,
    0,
    -0.009,
    0,
    w - 0.043,
    0.02,
    d - 0.047,
    c.craft.tiles(['#245171', '#204967', '#284f6b', '#223f54'], 21, 15, navy, 0.317),
  );
  mainReef(c);
  tunnel(c);
  jellies(c, -6.571, 2.408);
  jellies(c, 6.181, 0.271);
  for (const s of [-1, 1]) {
    const wall = s < 0 ? c.left : c.right;
    windowWall(c, wall, s * (R - 0.069), 0, 1.374, (-s * Math.PI) / 2, d - 3.137, 3.48, 7, navy);
    box(wall, s * (R - 0.033), 1.899, 1.371, 0.093, 3.901, d - 3.12, navy);
    for (let i = -1; i <= 1; i++) {
      const wallCard = plaque(
        c,
        wall,
        s * (R - 0.192),
        1.67,
        1.593 + 2.169 * i,
        1.823,
        0.885,
        ['月光水母', '珊瑚浅海', '逐浪小径'][i + 1],
        cerulean,
        white,
        (-s * Math.PI) / 2,
      );
      c.box(wallCard, 0, 0.644, 0.047, 1.59, 0.035, 0.069, c.bulb);
    }
    const g = c.group(fixed, s * 5.531, 0, 4.877, 0.164 * s);
    box(g, 0, 0.496, 0, 0.096, 0.932, 0.091, c.steel);
    box(g, 0, 0.079, 0, 0.69, 0.143, 0.52, ink, 0.023);
    const card = plaque(
      c,
      g,
      0,
      1.019,
      0,
      1.369,
      0.611,
      s > 0 ? '隧道出口   →' : '←   海底隧道',
      navy,
      white,
    );
    card.rotation.x = -0.382;
    box(fixed, s * (R / 2 + 1), 0.132, F, R - 2, 0.263, 0.168, navy);
    windowWall(c, c.front, s * (R / 2 + 1), 0.038, F, Math.PI, R - 2, 3.05, 5, navy);
  }
  box(c.front, 0, 3.322, F, w, 0.673, 0.214, navy);
  plaque(c, c.front, 0, 3.391, F + 0.162, 4.224, 0.502, '洄游水族馆   AQUARIUM', navy, '#7af8ef');
  c.lightAt(0, 3.29, 3.452, '#7ae4fc', 26.363, 7.4);
}
