import { caseBack, counter, pendant, plaque, rack } from './building.js';
import { board, ticker, till, cup, mist, stool, bistro } from './fittings.js';
import { curve, pottery } from '../craft.js';
import { caustics } from './aquatic.js';
import { bread, bakery } from './pastries.js';
import { breakfast, burger } from './kitchens.js';

// 每家店有不同的进深、门洞、临街窗、货柜动线和配色。
export const designs = {
  cafe: {
    w: 10.84,
    d: 8.24,
    water: 1.875,
    entry: 1.133,
    floor: 'walnut',
    backGlass: true,
    rightGlass: true,
    wall: '#dfc6a9',
    accent: '#344f46',
    frame: '#48332b',
    area: { yaw: 0.314, pitch: 0.558, zoom: 1.125 },
  },
  tea: {
    w: 9.77,
    d: 7.13,
    water: 1.483,
    entry: 0.63,
    floor: 'pale',
    wall: '#f3d7cb',
    wainscot: '#6ea99d',
    rightGlass: true,
    accent: '#297f73',
    area: { yaw: 0.281, pitch: 0.582 },
  },
  bakery: {
    w: 12.13,
    d: 8.64,
    water: 1.55,
    entry: 1.537,
    wall: '#efd2a3',
    floor: 'oak',
    frame: '#673e2b',
    accent: '#934c32',
    area: { yaw: -0.244, pitch: 0.638 },
  },
  breakfast: {
    w: 10.56,
    d: 7.97,
    entry: -0.731,
    floor: 'moss',
    wall: '#f4e5cd',
    accent: '#b44127',
    wainscot: '#488173',
    rightGlass: true,
    area: { yaw: 0.298, pitch: 0.63 },
  },
  burger: {
    w: 11.774,
    d: 8.81,
    entry: -1.171,
    floor: 'stone',
    wall: '#f6edcf',
    accent: '#c94134',
    wainscot: '#248282',
    frame: '#414148',
    leftGlass: true,
    area: { yaw: -0.264, pitch: 0.587 },
  },
};
const forest = '#29594d',
  bean = '#5d3a2e',
  chalk = '#f9eace',
  copper = '#ae6542';

// 双头意式机、拉杆、手柄、压力表、滴水盘和暖杯架。
function espresso(c, p, x, z) {
  const { box, group, ring, tube, steel, ink, brass, frontDisk, rod } = c,
    g = group(p, x, 0.958, z);
  box(g, 0, 0.044, 0, 1.431, 0.089, 0.646, steel, 0.034);
  box(g, 0, 0.376, -0.219, 1.367, 0.674, 0.289, forest, 0.052);
  for (const s of [-1, 1]) {
    box(g, s * 0.643, 0.289, 0, 0.109, 0.59, 0.589, forest, 0.033);
    const x = s * 0.262;
    tube(g, x, 0.437, 0.134, 0.13, 0.119, steel);
    tube(g, x, 0.373, 0.134, 0.112, 0.053, brass);
    rod(g, [x, 0.379, 0.167], [x + s * 0.165, 0.375, 0.487], 0.022, ink, 0.029);
    frontDisk(g, x, 0.639, 0.334, 0.074, 0.031, ink);
    frontDisk(g, x, 0.639, 0.351, 0.063, 0.015, chalk);
    rod(g, [x, 0.637, 0.361], [x + s * 0.027, 0.667, 0.362], 0.006, '#b53b28');
    cup(c, g, x, 0.094, 0.132, chalk, true, 0.751);
  }
  box(g, 0, 0.619, 0, 1.451, 0.24, 0.638, forest, 0.043);
  box(g, 0, 0.718, 0, 1.47, 0.041, 0.679, steel, 0.013);
  for (let i = -7; i <= 7; i++) box(g, 0.069 * i, 0.094, 0.117, 0.018, 0.009, 0.316, ink);
  for (let i = -2; i <= 2; i++) cup(c, g, i * 0.264, 0.738, 0, i % 2 ? forest : chalk, true, 0.692);
  curve(
    c.kit,
    g,
    [
      [0.481, 0.489, 0.239],
      [0.532, 0.366, 0.387],
      [0.737, 0.173, 0.376],
    ],
    0.018,
    steel,
  );
  pottery(
    c.kit,
    g,
    0.794,
    0,
    0.273,
    [
      [0.001, 0],
      [0.111, 0.008],
      [0.073, 0.237],
      [0.069, 0.237],
      [0.054, 0.009],
    ],
    steel,
  );
  ring(g, 0.891, 0.162, 0.276, 0.069, 0.011, steel, false);
}

// 磨豆机的透明料斗和褐色咖啡豆分层建模。
function grinder(c, p, x, z) {
  const g = c.group(p, x, 0.96, z);
  c.box(g, 0, 0.049, 0, 0.412, 0.089, 0.398, c.ink, 0.023);
  c.tube(g, 0, 0.311, -0.072, 0.144, 0.512, c.stainless);
  c.tube(g, 0, 0.54, -0.072, 0.17, 0.066, c.ink);
  c.tube(g, 0, 0.726, -0.072, 0.201, 0.336, c.panel, 0.103);
  for (let i = 0; i < 49; i++) {
    const u = i * 2.399,
      r = (0.034 + i * 0.0019) * Math.sqrt(c.rng());
    c.orb(
      g,
      r * Math.cos(u),
      0.607 + i * 0.0046,
      -0.072 + r * Math.sin(u),
      0.031,
      0.023,
      0.033,
      i % 3 ? bean : '#6f4329',
    );
  }
  c.tube(g, 0, 0.895, -0.072, 0.204, 0.041, c.ink);
  c.box(g, 0, 0.389, 0.119, 0.119, 0.127, 0.184, c.ink, 0.018);
  c.tube(g, 0, 0.182, 0.148, 0.106, 0.18, c.steel, 0.071);
}

// 靠河的高脚吧台和双人桌分别朝向窗景及中间过道。
function cafe(c) {
  const { fixed, group, box, wood, darkWood, cream, L, R, B, plant, brass } = c;
  const coffee = counter(c, fixed, -2.164, -0.703, 5.153, 0.94, 0.961, forest, wood, 6);
  for (let j = -22; j <= 22; j++) box(coffee, 0.108 * j, 0.438, 0.496, 0.029, 0.543, 0.036, '#427664', 0.008);
  espresso(c, coffee, -0.683, -0.077);
  grinder(c, coffee, 0.516, -0.081);
  till(c, coffee, 1.799, 0.967, 0, forest);
  c.decor().vase(coffee, -2.144, 0.969, 0.147);
  const bar = counter(c, fixed, -4.288, -2.153, 2.12, 0.816, 0.953, forest, wood, 3, Math.PI / 2);
  for (let i = -2; i <= 2; i++) {
    const x = i * 0.334;
    c.tube(bar, x, 1.096, 0.057, 0.117, 0.287, i % 2 ? cream : bean);
    c.tube(bar, x, 1.263, 0.057, 0.123, 0.044, brass);
  }
  const menu = group(fixed, -1.996, 0, B + 0.317);
  box(menu, 0, 1.531, 0, 5.704, 3.103, 0.096, darkWood);
  const reverse = caseBack(c, menu, 0, 1.532, -0.052, 5.693, 3.05, '#986746');
  plaque(c, reverse, 0, 0.197, 0.084, 2.642, 0.456, '浮岸   /   COFFEE', forest, chalk);
  board(
    c,
    menu,
    -1.405,
    2.076,
    0.067,
    2.282,
    1.336,
    '今日咖啡',
    ['榛果拿铁/¥ 28', '手冲 · 花香/¥ 32', '冰美式/¥ 18', '海盐可可/¥ 24'],
    '#1f433a',
    '#fff5d3',
    0,
    'RIVER',
  );
  const shelf = rack(c, menu, 1.231, 0.24, 2.64, 0.29, 2.836, 5, 0, wood);
  for (const [j, y] of shelf.levels.entries())
    for (let i = 0; i < 8; i++) {
      const x = (i - 3.5) * 0.303;
      if (j % 2) cup(c, shelf.g, x, y, 0, chalk, true, 0.819);
      else {
        box(shelf.g, x, y + 0.171, 0, 0.231, 0.34, 0.151, [copper, forest, chalk][(i + j) % 3], 0.018);
        box(shelf.g, x, y + 0.33, 0, 0.229, 0.033, 0.157, brass);
        c.sign(shelf.g, x, y + 0.153, 0.079, 0.189, 0.094, 'BEANS', bean, chalk);
      }
    }
  for (let j = 0; j < 3; j++) pendant(c, fixed, -3.847 + 1.463 * j, -0.596, 2.306, 3.129, 0.237, brass);
  box(fixed, -2.397, 3.151, -0.598, 3.729, 0.046, 0.067, c.ink);
  for (let i = 0; i < 3; i++) stool(c, fixed, -3.74 + 1.169 * i, 0.362, Math.PI, '#bf875d', true);
  // 窗台用窄桌，让中央通道从大门直通河边。
  box(fixed, 2.892, 0.992, B + 0.513, 4.117, 0.088, 0.685, wood, 0.033);
  for (const s of [-1, 1]) box(fixed, 2.892 + s * 1.792, 0.489, B + 0.529, 0.09, 0.979, 0.566, c.ink);
  for (let j = 0; j < 3; j++) {
    const x = 1.584 + j * 1.289;
    stool(c, fixed, x, B + 1.314, Math.PI, forest, true, true);
    cup(c, fixed, x, 1.038, B + 0.563, cream, true, 1.169);
  }
  for (const [x, z] of [
    [3.493, -0.331],
    [3.434, 2.374],
    [-2.899, 2.467],
  ]) {
    const table = bistro(c, x, z, 0.703, c.marble);
    for (const s of [-1, 1]) {
      stool(c, fixed, x + s * 1.008, z, s < 0 ? Math.PI / 2 : -Math.PI / 2, forest, false, true);
      cup(c, table, s * 0.391, 0.781, 0.017, s < 0 ? forest : chalk);
    }
    c.tube(table, 0, 0.809, 0.257, 0.204, 0.032, c.ceramic);
    bread(c, table, 0, 0.841, 0.257, 'croissant', 0.599);
    plant(table, 0, 0.782, -0.345, 0.247, true);
    mist(c, x - 0.388, 0.971, z + 0.017, 0.733);
  }
  c.piece(fixed, 'shelf', L + 0.397, 1.953, Math.PI / 2, 1.037);
  plant(fixed, R - 0.577, 0, -1.633, 1.161);
  c.plants.hanging(c.left, L + 0.333, 2.731, -0.069);
  plaque(c, c.left, L + 0.159, 2.36, 2.06, 2.074, 0.399, '浮 岸 咖 啡', forest, chalk, Math.PI / 2);
  caustics(c, 2.689, 1.043, B + 0.519, 4.02, 0.477);
  caustics(c, 2.811, 0.01, -2.702, 4.74, 1.36);
  c.lightAt(-2.65, 2.39, -0.566, '#ffbe75', 6.187, 3.43);
}

// 茶桶里的茶汤、冰块和柠檬切片在透明桶内随时间漂动。
function infusion(c, x, z, index) {
  const { group, fixed, box, tube, ring, ink, steel, frontDisk, sign } = c,
    g = group(fixed, x, 0.96, z);
  const flavor = ['#d08e37', '#c37378', '#88ab57', '#8e5a32'][index];
  tube(g, 0, 0.112, 0, 0.289, 0.219, forest);
  tube(g, 0, 0.686, 0, 0.284, 0.922, c.panel);
  const tea = c.kit.surface(flavor, { transparent: true, opacity: 0.637, depthWrite: false, roughness: 0.184 });
  tube(g, 0, 0.625, 0, 0.269, 0.751, tea);
  tube(g, 0, 1.171, 0, 0.306, 0.096, steel);
  tube(g, 0, 1.255, 0, 0.071, 0.108, ink);
  box(g, 0, 0.309, 0.324, 0.097, 0.054, 0.181, ink);
  tube(g, 0, 0.259, 0.386, 0.033, 0.109, steel);
  sign(g, 0, 0.111, 0.3, 0.381, 0.127, ['桂花乌龙', '红柚茶', '四季春', '滇红'][index], forest, chalk);
  for (let k = 0; k < 5; k++) {
    const u = k * 2.399,
      fruit = group(c.live, x + 0.143 * Math.sin(u), 0, z + 0.149 * Math.cos(u));
    fruit.name = 'tea-fruit-' + index + '-' + k;
    fruit.rotation.z = 0.342 * k;
    fruit.rotation.y = u;
    frontDisk(fruit, 0, 0, 0, 0.096, 0.022, index === 1 ? '#d76457' : '#e3ba49');
    frontDisk(fruit, 0, 0, 0.014, 0.084, 0.009, index === 1 ? '#ffb37a' : '#fff3a0');
    for (let j = 0; j < 6; j++)
      c.rod(
        fruit,
        [0, 0, 0.021],
        [0.084 * Math.cos(j * 1.047), 0.084 * Math.sin(j * 1.047), 0.021],
        0.003,
        chalk,
      );
    // 让果片在桶内轻微漂浮，避开缸底和液面。
    c.animate((t) => {
      fruit.position.y = 1.412 + k * 0.09 + 0.031 * Math.sin(1.366 * t + u);
      fruit.rotation.x = 0.26 * Math.cos(t + u);
    });
  }
}

// 奶茶杯底有珍珠与渐变带，杯盖高度与压头运动的终点共有同一基准。
function milkCup(c, g, x, y, z, hue) {
  c.tube(g, x, y + 0.163, z, 0.122, 0.326, hue, 0.091);
  c.tube(g, x, y + 0.334, z, 0.129, 0.022, chalk);
  c.ring(g, x, y + 0.328, z, 0.129, 0.006, forest);
  for (let k = 0; k < 10; k++)
    c.orb(
      g,
      x + 0.077 * Math.cos(k * 0.625),
      y + 0.031,
      z + 0.077 * Math.sin(k * 0.625),
      0.022,
      0.022,
      0.022,
      bean,
    );
  c.sign(g, x, y + 0.176, z + 0.113, 0.16, 0.069, '春 屿', forest, chalk);
}

// 自动封杯动画分为进位、下压、停留和退出，杯托全程沿两条轨道移动。
function sealer(c, x, z) {
  const { box, group, steel, ink, orb, tube } = c,
    g = group(c.fixed, x, 0.951, z);
  box(g, 0, 0.426, -0.203, 0.497, 0.843, 0.231, forest, 0.039);
  box(g, 0, 0.815, 0, 0.589, 0.281, 0.566, forest, 0.033);
  for (const s of [-1, 1]) box(g, 0.195 * s, 0.024, 0.174, 0.054, 0.043, 0.714, steel);
  c.frontDisk(g, 0, 1.149, 0.011, 0.194, 0.272, copper);
  c.frontDisk(g, 0, 1.149, 0.156, 0.084, 0.046, ink);
  c.sign(g, 0, 0.823, 0.285, 0.353, 0.122, 'SEAL  165°', chalk, ink);
  const plate = group(c.live, x, 1.003, z);
  box(plate, 0, 0.024, 0, 0.459, 0.049, 0.414, steel, 0.017);
  milkCup(c, plate, 0, 0.049, 0, '#e7b07b');
  const press = group(c.live, x, 1.674, z + 0.127);
  plate.name = 'tea-tray';
  press.name = 'tea-press';
  tube(press, 0, -0.041, 0, 0.069, 0.166, steel);
  tube(press, 0, -0.14, 0, 0.154, 0.064, ink);
  // 杯托完全推入后压头才落下，复位后再送出饮品。
  c.animate((t) => {
    const cycle = t % 4.826;
    // 将单个动作的起止速度平滑降到零。
    const smooth = (u) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, u)));
    plate.position.z = z + 0.127 + 0.284 * (1 - smooth(cycle - 1) + smooth(cycle - 3.292));
    press.position.y = 1.674 - 0.105 * (smooth((cycle - 2.113) * 3) - smooth((cycle - 2.834) * 3));
  });
}

// 外带窗口、配料格和封口柜依照出杯顺序排列。
function tea(c) {
  const { fixed, R, L, B, box, plant, group, wood, marble } = c;
  counter(c, fixed, -0.606, B + 0.596, 7.779, 0.877, 0.958, '#89c1b0', marble, 8);
  for (let j = 0; j < 4; j++) infusion(c, -3.61 + j * 0.809, B + 0.627, j);
  board(
    c,
    c.back,
    1.816,
    2.297,
    B + 0.153,
    3.788,
    1.609,
    '春屿茶事',
    ['茉莉鲜奶茶/¥ 16', '柠檬四季春/¥ 14', '杨枝甘露/¥ 20', '珍珠乌龙/¥ 16'],
    forest,
    chalk,
    0,
    'FRESH TEA',
  );
  plaque(c, c.back, -2.476, 2.754, B + 0.212, 2.931, 0.406, '茶 汤 · 现 煮', '#cc6b65');
  // 茶罐、倒扣杯和量筒。
  for (let i = 0; i < 7; i++) {
    const x = 0.046 + i * 0.359;
    c.tube(fixed, x, 1.164, B + 0.526, 0.118, 0.394, i % 2 ? '#deb56d' : '#e6bcad');
    c.tube(fixed, x, 1.367, B + 0.526, 0.123, 0.042, forest);
    c.sign(fixed, x, 1.181, B + 0.649, 0.209, 0.096, ['春', '乌龙', '红茶'][i % 3], forest, chalk);
  }
  const bar = counter(c, fixed, -1.428, -0.419, 6.173, 1.063, 0.947, '#317b70', marble, 8);
  for (let j = -25; j <= 25; j++) box(bar, 0.116 * j, 0.439, 0.536, 0.034, 0.679, 0.033, '#77b2a1', 0.008);
  plaque(c, bar, 0, 0.52, 0.581, 1.871, 0.471, '春 屿 茶 事', forest);
  sealer(c, -1.296, -0.463);
  till(c, bar, 2.361, 0.954, 0.082, forest);
  for (let j = 0; j < 6; j++) {
    const x = -2.748 + (j % 3) * 0.51,
      z = -0.262 + Math.floor(j / 3) * 0.394;
    box(bar, x, 0.986, z, 0.47, 0.076, 0.352, c.steel, 0.017);
    const color = ['#3f2c2b', '#f6b442', '#ff917a', '#e5c3a1', '#ce535b', '#8ec251'][j];
    for (let k = 0; k < 20; k++)
      c.orb(
        bar,
        x + ((k % 5) - 2) * 0.079,
        1.033 + c.rng() * 0.029,
        z + (Math.floor(k / 5) - 1.5) * 0.073,
        0.043,
        0.042,
        0.041,
        color,
      );
  }
  for (let j = 0; j < 3; j++)
    milkCup(c, bar, 0.681 + j * 0.369, 0.958, 0.171, ['#f0b3a4', '#e3b988', '#acc89c'][j]);
  for (const x of [-3.55, -1.646, 0.426]) pendant(c, fixed, x, -0.373, 2.514, 3.217, 0.216, '#ed917e');
  box(fixed, -1.566, 3.226, -0.373, 4.446, 0.048, 0.049, forest);
  // 墙上取餐指引、吸管筒、杯套和纸袋构成一个单独的自取区。
  board(
    c,
    c.left,
    L + 0.166,
    2.171,
    1.858,
    2.081,
    1.316,
    '到店自取',
    ['看屏取号/01', '自取吸管/02', '杯套纸袋/03'],
    forest,
    chalk,
    Math.PI / 2,
  );
  const shelf = counter(c, fixed, -4.239, 1.113, 1.402, 0.632, 0.812, '#f2a895', wood, 2, Math.PI / 2);
  for (let i = 0; i < 2; i++) {
    c.tube(shelf, -0.43 + i * 0.249, 0.942, 0.034, 0.11, 0.252, forest);
    for (let j = -3; j <= 3; j++)
      c.tube(
        shelf,
        -0.43 + i * 0.249 + j * 0.019,
        1.129,
        0.026 + 0.033 * Math.sin(7 * j),
        0.009,
        0.237,
        i % 2 ? chalk : '#d8756e',
      ).rotation.z = -j * 0.067;
  }
  for (let i = 0; i < 2; i++) {
    box(shelf, 0.326, 1.012, 0.16 - i * 0.293, 0.422, 0.399, 0.217, '#d7ac79', 0.016);
    c.ring(shelf, 0.326, 1.213, 0.181 - i * 0.293, 0.088, 0.009, forest, false);
    c.sign(shelf, 0.328, 1.023, 0.272 - i * 0.293, 0.242, 0.148, '春屿', chalk, forest);
  }
  // 窗边长凳、取餐号与小圆桌。
  counter(c, fixed, R - 0.474, 0.17, 5.515, 0.642, 0.504, '#eb9c83', wood, 5, -Math.PI / 2);
  for (const z of [-1.563, 0.229, 2.073]) {
    const tab = bistro(c, 3.182, z, 0.527, marble);
    milkCup(c, tab, 0, 0.779, 0.042, '#ecb491');
    stool(c, fixed, 2.35, z, Math.PI / 2, forest, false, true);
  }
  counter(c, fixed, -2.998, 2.603, 2.641, 0.591, 0.458, '#e7a89a', wood, 3, Math.PI);
  for (let j = 0; j < 3; j++) c.tube(fixed, -3.814 + j * 0.798, 0.514, 2.603, 0.256, 0.109, forest);
  plant(fixed, -1.132, 0, 2.539, 1.06);
  plant(fixed, 3.864, 0, -2.831, 0.974);
  ticker(c, 1.003, 1.877, -0.633, 1.092, 0.37, ['出杯  019', '取茶  018', '取茶  019'], forest, chalk);
  box(fixed, 1.003, 1.336, -0.633, 0.061, 0.981, 0.061, c.ink);
  for (let j = -2; j <= 2; j++)
    box(fixed, R - 0.446, 0.564, 0.163 + j * 1.024, 0.471, 0.122, 0.819, forest, 0.057);
  for (const x of [-1, 1]) c.lightAt(x * 2.63, 2.311, -0.339, '#ffccaf', 5.811, 4.229);
}

// 各店只建自己的陈设，其他店的器械和纹理不提前创建。
export function decorate(c) {
  ({ cafe, tea, bakery, breakfast, burger })[c.id](c);
}
