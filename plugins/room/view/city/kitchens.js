import * as T from '../vendor/three.module.min.js';
import { counter, pendant, plaque } from './building.js';
import { board, till, mist, stool, ticker } from './fittings.js';
import { pottery, curve } from '../craft.js';

const red = '#b63e30',
  mint = '#41877a',
  blue = '#315477',
  ceramic = '#fff3d9',
  soy = '#d49957',
  honey = '#e4ad59';

// 包子从圆肚收拢成顶部褶口，褶线随高度轻微旋转。
function bun(c, g, x, y, z) {
  const dough = new T.SphereGeometry(0.094, 32, 17),
    p = dough.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const a = p.getX(i),
      b = p.getY(i),
      d = p.getZ(i);
    const high = Math.max(0, b / 0.094);
    const f = 1 - 0.206 * high + 0.098 * high * Math.cos(10 * Math.atan2(d, a) + high * 3);
    p.setXYZ(i, a * f, 0.732 * b + high * high * 0.019, d * f);
  }
  dough.computeVertexNormals();
  c.kit.mesh(g, dough, ceramic, x, y + 0.067, z);
  c.ring(g, x, y + 0.15, z, 0.013, 0.004, '#f7d692');
}

// 一组叠放的竹屉，底部篾片、铜扣、交叉编带和提手都有独立体积。
function steamer(c, g, x, y, z, levels, open = true) {
  const { tube, ring, box, brass, wood, maple } = c;
  for (let j = 0; j < levels; j++) {
    const base = y + 0.197 * j;
    tube(g, x, base + 0.022, z, 0.36, 0.042, maple);
    for (let i = 0; i < 32; i++) {
      const a = (i * Math.PI) / 16;
      box(
        g,
        x + 0.364 * Math.sin(a),
        base + 0.09,
        z + 0.364 * Math.cos(a),
        0.074,
        0.17,
        0.029,
        i % 2 ? '#dca663' : '#dcac70',
      ).rotation.y = a;
    }
    for (const h of [0.028, 0.17]) ring(g, x, base + h, z, 0.385, 0.012, wood);
    for (const side of [-1, 1]) box(g, x + side * 0.391, base + 0.084, z, 0.037, 0.088, 0.181, brass, 0.006);
  }
  const top = y + 0.197 * levels;
  if (open) {
    tube(g, x, top - 0.106, z, 0.34, 0.018, '#edca83');
    for (let i = 0; i < 6; i++)
      bun(c, g, x + 0.215 * Math.sin(i * 1.047), top - 0.094, z + 0.215 * Math.cos(i * 1.047));
    bun(c, g, x, top - 0.098, z);
  } else {
    tube(g, x, top, z, 0.384, 0.064, wood);
    for (let k = -6; k <= 6; k++) {
      const len = 2 * Math.sqrt(0.37 ** 2 - (0.053 * k) ** 2);
      box(g, x, top + 0.046, z + 0.053 * k, len, 0.017, 0.044, maple);
      box(g, x + 0.053 * k, top + 0.056, z, 0.024, 0.011, len, wood);
    }
    curve(
      c.kit,
      g,
      [
        [x - 0.094, top + 0.05, z],
        [x, top + 0.166, z],
        [x + 0.094, top + 0.05, z],
      ],
      0.019,
      wood,
    );
  }
}

// 搪瓷碗和双股油条，碗沿有蓝色珐琅线。
function setMeal(c, g, x, y, z) {
  pottery(
    c.kit,
    g,
    x,
    y,
    z,
    [
      [0, 0],
      [0.079, 0],
      [0.102, 0.023],
      [0.168, 0.14],
      [0.164, 0.152],
      [0.147, 0.149],
      [0.141, 0.111],
      [0.035, 0.013],
    ],
    ceramic,
  );
  c.ring(g, x, y + 0.151, z, 0.158, 0.009, blue);
  c.tube(g, x, y + 0.123, z, 0.144, 0.019, '#ead5ae');
  c.tube(g, x + 0.356, y + 0.016, z, 0.17, 0.027, ceramic);
  for (const s of [-1, 1])
    for (const k of [-1, 1])
      c.orb(g, x + 0.352 + s * 0.061 + k * 0.021, y + 0.057, z, 0.036, 0.047, 0.23, honey).rotation.y = 0.112;
  for (const k of [-1, 1])
    c.rod(
      g,
      [x + 0.236, y + 0.042, z + 0.212 + k * 0.018],
      [x + 0.622, y + 0.042, z + 0.212 + k * 0.018],
      0.009,
      c.darkWood,
    );
}

// 街口早点铺，临门明档、豆浆锅和靠窗的几张家常小桌分开布置。
export function breakfast(c) {
  const { fixed, L, R, B, box, tube, wood, steel, brass, ink, group } = c;
  const prep = counter(c, fixed, -1.036, B + 0.595, 7.616, 0.824, 0.864, mint, steel, 7);
  const tiles = c.craft.tiles(['#eeeada', '#e2e5d5', '#f0e9d5'], 36, 7, '#bbb69d');
  box(c.back, -0.926, 1.023, B + 0.122, 7.847, 2.004, 0.069, tiles);
  board(
    c,
    c.back,
    -2.579,
    2.381,
    B + 0.236,
    3.543,
    1.269,
    '巷早 · 现蒸现磨',
    ['鲜肉包　香菇菜包/¥ 2', '咸豆浆　甜豆浆/¥ 3', '油条　葱油饼/¥ 2'],
    red,
    ceramic,
    0,
    '早餐',
  );
  for (const [j, t] of ['豆', '浆', '油', '条'].entries())
    plaque(c, c.back, 0.223 + 0.594 * j, 2.413, B + 0.223, 0.476, 0.671, t, mint, ceramic);
  // 豆浆锅的液面翻滚，蒸汽从锅口与竹屉间隙散开。
  for (const x of [-3.92, -2.836]) {
    tube(fixed, x, 1.196, B + 0.632, 0.402, 0.627, steel);
    c.ring(fixed, x, 1.524, B + 0.632, 0.389, 0.022, c.stainless);
    tube(fixed, x, 1.522, B + 0.632, 0.376, 0.012, '#ecd6a9');
    c.rod(fixed, [x + 0.109, 1.46, B + 0.633], [x + 0.203, 1.881, B + 0.563], 0.022, wood);
    for (let i = 0; i < 14; i++) {
      const b = c.orb(
        c.live,
        x + c.rng() * 0.453 - 0.228,
        1.53,
        B + 0.392 + c.rng() * 0.412,
        0.03,
        0.013,
        0.03,
        ceramic,
      );
      // 让锅面气泡依次鼓起回落。
      c.animate((t) => {
        b.scale.y = 0.026 * Math.max(0.01, Math.sin(i + t * 3));
      });
    }
    mist(c, x, 1.532, B + 0.638, 1.066);
  }
  // 取餐侧有刚出锅的油条和放沥油架的长托盘。
  const crisp = group(prep, -0.998, 0.89, 0.086);
  box(crisp, 0, 0.056, 0, 1.491, 0.081, 0.622, steel, 0.024);
  for (let k = 0; k < 12; k++) {
    const stick = group(
      crisp,
      ((k % 6) - 2.5) * 0.229,
      0.142 + Math.floor(k / 6) * 0.112,
      0,
      k % 2 ? 0.049 : -0.062,
    );
    for (const s of [-1, 1]) box(stick, s * 0.04, 0, 0, 0.091, 0.109, 0.562, k % 3 ? honey : '#d99447', 0.038);
  }
  plaque(c, c.left, L + 0.159, 2.117, 1.332, 2.547, 0.452, '老 面 · 鲜 磨', red, ceramic, Math.PI / 2);
  for (let j = 2; j < 6; j++) tube(prep, -0.821 + j * 0.241, 1.036, 0.011, 0.095, 0.336, j % 2 ? blue : ceramic);
  for (let n = 0; n < 3; n++)
    for (let j = 0; j < 7; j++) {
      tube(prep, 1.239 + n * 0.428, 0.919 + j * 0.062, 0.002, 0.177, 0.091, ceramic, 0.08);
      c.ring(prep, 1.239 + n * 0.428, 0.967 + j * 0.062, 0.002, 0.176, 0.007, blue);
    }
  const bar = counter(c, fixed, -2.446, -0.887, 4.946, 1.12, 0.921, '#b25b3a', steel, 6);
  for (let j = 0; j < 4; j++) {
    const x = -1.859 + j * 0.927,
      levels = [4, 2, 3, 1][j];
    steamer(c, bar, x, 0.923, -0.047, levels, j % 2 === 1);
    mist(c, x - 2.446, 0.943 + levels * 0.197, -0.936, 0.819);
  }
  plaque(c, bar, 0, 0.509, 0.59, 2.611, 0.493, '热 气 腾 腾  ·  手 工 包 子', red);
  till(c, bar, 1.876, 0.931, 0.037, mint);
  const pass = counter(c, fixed, -4.388, 1.169, 0.894, 2.373, 0.921, mint, wood, 1);
  for (let i = 0; i < 3; i++) steamer(c, pass, -0.023, 0.921, 0.784 - i * 0.786, 1 + (i % 2), false);
  // 明档小灯笼的上下黑圈与竖肋分开。
  for (let i = 0; i < 3; i++) {
    const x = -4.31 + 1.81 * i;
    tube(fixed, x, 2.864, -0.793, 0.013, 0.617, ink);
    c.orb(fixed, x, 2.434, -0.793, 0.216, 0.259, 0.213, red);
    for (const h of [2.189, 2.661]) tube(fixed, x, h, -0.793, 0.126, 0.061, ink);
    for (let k = 0; k < 9; k++)
      c.ring(fixed, x, 2.254 + 0.043 * k, -0.793, 0.218 * Math.sqrt(1 - ((k - 4) * 0.171) ** 2), 0.006, brass);
  }
  box(fixed, -2.501, 3.164, -0.793, 4.095, 0.041, 0.048, ink);
  for (const [x, z] of [
    [3.471, -1.81],
    [3.431, 1.591],
    [0.724, 1.713],
    [-2.514, 1.673],
  ]) {
    const table = group(fixed, x, 0, z);
    box(table, 0, 0.744, 0, 1.368, 0.083, 0.936, wood, 0.022);
    for (const s of [-1, 1]) {
      for (const k of [-1, 1]) box(table, s * 0.554, 0.363, k * 0.341, 0.065, 0.728, 0.061, c.darkWood);
      stool(c, table, 0, s * 0.848, s < 0 ? 0 : Math.PI, mint, false, true);
    }
    setMeal(c, table, -0.421, 0.793, 0.117);
    c.tube(table, 0.448, 0.904, -0.213, 0.084, 0.229, red);
    c.tube(table, 0.448, 1.036, -0.213, 0.088, 0.043, ink);
    c.shade(table, 0, 0.007, 0, 1.911, 1.264);
  }
  c.plant(fixed, 4.632, 0, -3.266, 1.039);
  c.lightAt(-2.567, 2.539, -0.713, '#ffb85e', 8.136, 4.289);
}

// 汉堡由面包、起伏的菜叶、肉饼、芝士片和芝麻组成。
function combo(c, g, x, y, z) {
  const { box, orb, tube } = c;
  const tray = c.group(g, x, y, z);
  box(tray, 0, 0.023, 0, 0.773, 0.042, 0.441, red, 0.017);
  box(tray, 0, 0.047, 0, 0.746, 0.013, 0.418, ceramic);
  tube(tray, -0.188, 0.091, 0, 0.148, 0.076, honey);
  tube(tray, -0.188, 0.157, 0, 0.144, 0.063, '#713f2a');
  box(tray, -0.188, 0.193, 0, 0.243, 0.014, 0.24, '#f9c546').rotation.y = 0.494;
  for (let i = 0; i < 7; i++)
    orb(
      tray,
      -0.188 + 0.111 * Math.sin(i * 0.898),
      0.224,
      0.112 * Math.cos(i * 0.898),
      0.058,
      0.031,
      0.061,
      '#8ca640',
    );
  orb(tray, -0.188, 0.278, 0, 0.161, 0.081, 0.159, honey);
  for (let i = 0; i < 16; i++) {
    const x = Math.sin(i * 2.399) * 0.027 * Math.sqrt(i),
      z = Math.cos(i * 2.399) * 0.027 * Math.sqrt(i);
    orb(tray, x - 0.188, 0.358 - 1.77 * (x * x + z * z), z, 0.009, 0.006, 0.019, ceramic);
  }
  box(tray, 0.107, 0.127, 0.024, 0.183, 0.144, 0.142, red, 0.026);
  for (let i = 0; i < 13; i++)
    box(
      tray,
      0.049 + c.rng() * 0.116,
      0.226,
      0.071 - c.rng() * 0.091,
      0.019,
      0.147 + c.rng() * 0.087,
      0.017,
      '#ffc552',
    ).rotation.z = (c.rng() - 0.5) * 0.659;
  tube(tray, 0.281, 0.157, -0.105, 0.068, 0.207, ceramic, 0.054);
  tube(tray, 0.281, 0.27, -0.105, 0.076, 0.019, red);
  tube(tray, 0.281, 0.336, -0.105, 0.009, 0.129, red);
}

// 复古快餐店，弧角卡座与吧凳分开。后场炸篮、烤台与保温灯均能从顾客一侧看清。
export function burger(c) {
  const { fixed, L, R, B, box, tube, steel, ink, group } = c;
  // 黑白相间的地砖带一圈细线收边。
  for (let i = 0; i < 20; i++)
    for (let j = 0; j < 15; j++) {
      const dx = (c.w - 0.141) / 20,
        dz = (c.d - 0.148) / 15;
      box(
        fixed,
        (i - 9.5) * dx,
        0.004,
        (j - 7) * dz,
        dx - 0.011,
        0.007,
        dz - 0.011,
        (i + j) % 2 ? '#e6ddc9' : '#44615f',
      );
    }
  const kitchen = counter(c, fixed, -0.116, B + 0.694, 10.327, 1.071, 0.921, steel, c.stainless, 9);
  for (const [i, label] of ['双层牛肉堡', '香脆薯条', '厚切鸡排', '鲜橙汽水'].entries())
    board(
      c,
      c.back,
      -4.003 + i * 2.662,
      2.467,
      B + 0.19,
      2.401,
      1.311,
      label,
      ['单品/¥ ' + [23, 9, 18, 8][i], '套餐/¥ ' + [32, 16, 26, 14][i]],
      i % 2 ? mint : red,
      ceramic,
      0,
      '0' + (i + 1),
    );
  box(kitchen, -2.909, 0.959, 0, 3.643, 0.086, 0.776, ink, 0.029);
  for (let i = 0; i < 6; i++) {
    const x = -4.4 + (i % 3) * 0.489,
      z = i < 3 ? -0.171 : 0.18;
    tube(kitchen, x, 1.039, z, 0.159, 0.077, '#7e4132');
    for (let j = -2; j <= 2; j++) box(kitchen, x + 0.04 * j, 1.079, z, 0.008, 0.007, 0.239, '#4a2a21');
  }
  for (const x of [-0.343, 0.521]) {
    box(kitchen, x, 1.016, 0.012, 0.817, 0.19, 0.837, steel);
    box(kitchen, x, 1.118, 0.012, 0.744, 0.021, 0.741, '#cf882d');
    for (let j = -5; j <= 5; j++) {
      box(kitchen, x + 0.071 * j, 1.177, 0.338, 0.008, 0.16, 0.009, ink);
      box(kitchen, x, 1.252, 0.071 * j, 0.731, 0.008, 0.011, steel);
      const p = c.orb(
        c.live,
        x - 0.116 + 0.092 * (j % 3),
        1.834,
        B + 0.694 + j * 0.057,
        0.017,
        0.019,
        0.022,
        '#ffda71',
      );
      // 炸篮内各处油泡在锅沿以内短暂升起。
      c.animate((t) => {
        p.position.y = 1.117 + Math.max(0, Math.sin(t * 3.52 + j * 3)) * 0.093;
      });
    }
    box(kitchen, x, 1.362, 0.56, 0.049, 0.058, 0.529, red, 0.017).rotation.x = -0.324;
  }
  for (let j = 0; j < 3; j++) {
    const u = 1.367 + j * 0.947;
    box(kitchen, u, 1.241, 0, 0.063, 0.638, 0.588, steel);
    if (j < 2) combo(c, kitchen, u + 0.468, 0.921, 0.044);
  }
  box(kitchen, 2.321, 1.578, 0, 2.065, 0.141, 0.737, red);
  box(kitchen, 2.328, 1.498, 0, 1.955, 0.028, 0.656, c.bulb);
  const bar = counter(c, fixed, -0.181, -1.322, 8.928, 0.942, 0.96, red, c.marble, 9);
  for (const s of [-1, 1]) {
    box(bar, 0, 0.494 + s * 0.218, 0.482, 8.864, 0.052, 0.042, ceramic);
    till(c, bar, 2.783 * s, 0.963, 0.142, mint);
  }
  plaque(c, bar, 0, 0.509, 0.526, 1.587, 0.324, '双 层 汉 堡', red);
  ticker(
    c,
    -0.184,
    1.763,
    -1.413,
    2.142,
    0.478,
    ['取餐   076  078', '取餐   079  080', '制作中   081'],
    ink,
    '#ffce63',
  );
  box(bar, 0, 1.332, -0.089, 0.049, 0.791, 0.049, steel);
  combo(c, bar, 1.507, 0.966, 0.026);
  // 两组相向的卡座。
  for (const x of [-3.813, 2.948]) {
    const booth = group(fixed, x, 0, 1.737);
    box(booth, 0, 0.773, 0, 1.164, 0.087, 1.77, c.marble, 0.042);
    for (const s of [-1, 1]) {
      tube(booth, 0, 0.397, s * 0.524, 0.064, 0.771, steel);
      box(booth, 1.141 * s, 0.28, 0, 0.761, 0.547, 1.894, mint, 0.087);
      box(booth, 1.447 * s, 0.611, 0, 0.249, 1.171, 1.956, mint, 0.096);
      box(booth, 1.447 * s, 1.114, 0, 0.26, 0.066, 1.898, ceramic, 0.016);
      for (let i = -4; i <= 4; i++)
        box(booth, 1.304 * s, 0.851, i * 0.201, 0.074, 0.539, 0.157, '#4d9c90', 0.028);
      combo(c, booth, 0, 0.821, s * 0.414);
    }
    pendant(c, booth, 0, 0, 2.127, 3.16, 0.313, red);
  }
  // 饮料机有独立杯座、落水格和三支分色扳手。
  const soda = group(kitchen, 4.073, 0.924, 0);
  box(soda, 0, 0.583, 0, 1.167, 1.108, 0.462, ink, 0.044);
  box(soda, 0, 0.109, 0.19, 1.197, 0.198, 0.587, steel, 0.023);
  box(soda, 0, 0.915, 0.239, 1.198, 0.441, 0.384, red, 0.047);
  c.sign(soda, 0, 0.947, 0.436, 0.953, 0.229, '冰爽汽水', ceramic, red);
  for (const s of [-1, 0, 1]) {
    box(soda, s * 0.35, 0.588, 0.326, 0.117, 0.271, 0.052, [red, mint, honey][s + 1], 0.016);
    tube(soda, s * 0.35, 0.324, 0.397, 0.091, 0.236, ceramic, 0.071);
  }
  board(
    c,
    c.right,
    R - 0.176,
    2.151,
    0.66,
    2.661,
    1.309,
    '午间特选',
    ['手作牛肉汉堡/¥ 23', '薯条 + 冰汽水/¥ 12'],
    red,
    ceramic,
    -Math.PI / 2,
    'LUNCH',
  );
  c.plant(fixed, R - 0.554, 0.011, 3.547, 1.04);
  c.lightAt(2.413, 2.342, B + 1.391, '#ffc169', 7.471, 4.34);
}
