import * as T from '../vendor/three.module.min.js';
import { caseBack, counter, plaque, pendant, rack } from './building.js';
import { till, board, mist } from './fittings.js';
import { curve, pottery, sheet } from '../craft.js';
import { fabric, batchDetails } from '../materials.js';
import { reef, bubbles, shoal } from './aquatic.js';
import { fashion } from './tailor.js';

export const designs = {
  furniture: {
    w: 15.84,
    d: 11.276,
    entry: 0.216,
    h: 4.073,
    wall: '#e4cfb3',
    floor: 'oak',
    frame: '#594338',
    rightGlass: true,
    accent: '#644536',
    area: { yaw: 0.179, pitch: 0.644, zoom: 1.121 },
  },
  fashion: {
    w: 11.951,
    d: 9.27,
    entry: 0.323,
    rightGlass: true,
    wall: '#eddeda',
    floor: 'pale',
    wainscot: '#bf9689',
    frame: '#423742',
    accent: '#684459',
    area: { yaw: -0.266, pitch: 0.619 },
  },
  florist: {
    w: 10.461,
    d: 8.458,
    entry: 1.373,
    wall: '#efdec3',
    wainscot: '#4a7568',
    leftGlass: true,
    rightGlass: true,
    floor: 'moss',
    frame: '#335345',
    accent: '#386d60',
    area: { yaw: -0.307, pitch: 0.602 },
  },
  pet: {
    w: 11.789,
    d: 9.043,
    entry: -0.567,
    wall: '#f2debb',
    floor: 'oak',
    wainscot: '#5b8f8d',
    leftGlass: true,
    accent: '#b0663d',
    area: { yaw: 0.231, pitch: 0.607 },
  },
};
const teal = '#447365',
  paper = '#fcefdc',
  gold = '#daa965',
  rose = '#c37570',
  plum = '#704656',
  chestnut = '#815538';

// 灯墙每一列独立改变光色。落地窗帘只在下摆摆动，天轨处固定。
function lightShow(c) {
  const { R, B, fixed, live, box, tube, brass } = c;
  const colors = ['#ffbc67', '#ffe8ae', '#b3dafa'];
  const bay = c.group(fixed, 0.017, 0, B + 0.541);
  box(bay, 0, 1.611, 0, 2.721, 3.211, 0.161, chestnut);
  caseBack(c, bay, 0, 1.628, -0.082, 2.715, 3.127, c.wood);
  plaque(c, bay, 0, 2.844, 0.096, 2.436, 0.425, '灯光实验室', teal);
  for (let j = 0; j < 3; j++) {
    const x = (j - 1) * 0.829;
    const bulb = new T.MeshBasicMaterial({ color: colors[j] });
    for (const y of [1.148, 2.14]) {
      tube(bay, x, y, 0.456, 0.037, 0.739, brass);
      box(bay, x, y - 0.36, 0.321, 0.28, 0.058, 0.456, brass);
      tube(live, x, y + 0.182, B + 0.997, 0.155, 0.346, bulb, 0.311, 36);
      c.sign(bay, x, y - 0.146, 0.107, 0.41, 0.153, ['2700 K', '3500 K', '5000 K'][j], paper, teal);
    }
    // 样板间依次展示不同灯罩的暖光。
    c.animate((t) => {
      bulb.color.set(colors[j]).multiplyScalar(0.584 + 1.679 * Math.max(0, Math.sin(t * 1.039 + j * 2.094)));
    });
  }
  for (const z of [-4.602, -1.023]) {
    const cloth = fabric('#e3dfc9');
    cloth.side = T.DoubleSide;
    const drape = sheet(
      c.kit,
      live,
      32,
      10,
      (u, v) => [R - 0.309 + 0.071 * Math.sin(u * 26), 0.139 + v * 3.619, z + u * 0.931],
      cloth,
    );
    const pos = drape.geometry.attributes.position;
    const origin = pos.array.slice();
    // 让布帘下摆的位移大于固定的顶部。
    c.animate((t) => {
      for (let j = 0; j < pos.count; j++) {
        const y = origin[j * 3 + 1],
          f = Math.max(0, 1 - y / 3.758);
        pos.setX(j, origin[j * 3] - 0.171 * f * (1 + Math.cos(t * 1.386 + pos.getZ(j) + f)));
      }
      pos.needsUpdate = true;
    });
    // 关掉处于观察者一侧的窗帘以便观察室内。
    c.onView((cam) => {
      drape.visible = cam.position.x < R;
    });
  }
}

// 客餐厅、卧室和材料样册区依次连到出口，展陈只读取自己的家具工厂。
function furniture(c) {
  const { fixed, B, L, R, group, box, wood, brass, piece, plant } = c;
  const west = group(fixed, -4.337, 0, -2.251),
    east = group(fixed, 4.543, 0, -2.754);
  for (const [room, text, finish] of [
    [west, '01   松木客厅', '#a2795e'],
    [east, '02   云杉卧室', '#71918d'],
  ]) {
    box(room, 0, 0.052, 0, 6.331, 0.101, 5.394, finish, 0.041);
    box(room, 0, 0.115, 0, 6.244, 0.024, 5.322, c.marble);
    // 展厅后景板随背墙剖开，保留低平台和样板家具，反看也能看到床头与五金。
    const panel = group(c.back, room.position.x, 0, room.position.z);
    box(panel, 0, 1.497, -2.597, 6.297, 2.761, 0.12, finish);
    box(panel, 0, 2.952, -2.535, 6.39, 0.094, 0.266, brass);
    for (let i = -7; i <= 7; i++) box(panel, i * 0.389, 1.558, -2.506, 0.027, 2.751, 0.06, c.wood);
    plaque(c, panel, 0, 2.434, -2.413, 2.073, 0.398, text, finish);
    box(room, 0, 0.132, 2.613, 6.127, 0.016, 0.033, brass);
  }
  piece(west, 'rug', 0, 0.163, 0, 1.08, 0.132);
  piece(west, 'sofa', 0, -1.163, 0, 1.196, 0.157);
  piece(west, 'loungeSeat', -2.205, 0.684, 1.863, 1, 0.136);
  piece(west, 'tea', 0, 0.398, 0, 1, 0.151);
  piece(west, 'arcLamp', 2.398, -1.017, -1.23, 1, 0.133);
  piece(west, 'stool', 1.787, 1.061, 0, 1, 0.149);
  plant(west, -2.578, 0.132, -1.73, 1.063);
  piece(east, 'guestMat', -0.507, -0.184, 0, 1.129, 0.131);
  piece(east, 'guestBed', -0.507, -0.542, 0, 1.211, 0.156);
  piece(east, 'bench', -0.483, 1.333, 0, 1.111, 0.136);
  for (const s of [-1, 1]) piece(east, 'bedside', -0.507 + s * 1.786, -1.633, 0, 1, 0.139);
  piece(east, 'wardrobe', 2.367, -0.374, -Math.PI / 2, 1.186, 0.146);
  plant(east, -2.547, 0.144, 0.875, 0.864);
  piece(fixed, 'console', L + 0.465, 3.16, Math.PI / 2, 1.057);
  const table = group(fixed, -4.181, 0, 2.982);
  piece(table, 'table', 0, 0, 0, 1.099);
  for (const s of [-1, 1])
    for (const x of [-0.687, 0.687]) piece(table, 'chair', x, 1.146 * s, s > 0 ? Math.PI : 0);
  for (const x of [-0.81, 0, 0.81]) pendant(c, table, x, 0, 2.197, 3.596, 0.252);
  box(table, 0, 3.596, 0, 2.172, 0.047, 0.057, c.ink);
  const samples = counter(c, fixed, 4.497, 2.669, 4.281, 1.357, 0.859, c.darkWood, c.marble, 6);
  const cloth = ['#95635a', '#cdad84', '#b39769', '#517772', '#819a98', '#e3c895', '#905664', '#d8ad86'];
  for (const [i] of cloth.entries()) {
    const x = ((i % 4) - 1.5) * 0.762,
      z = i < 4 ? -0.343 : 0.341;
    for (let j = 0; j < 5; j++)
      box(
        samples,
        x + 0.034 * j,
        0.894 + j * 0.027,
        z,
        0.488,
        0.026,
        0.407,
        cloth[(i + j) % 8],
        0.008,
      ).rotation.y = j * 0.081;
    c.sign(samples, x, 0.684, 0.694, 0.292, 0.154, '样布 0' + (i + 1), chestnut, paper);
  }
  for (let j = 0; j < 5; j++) {
    const roll = c.tube(fixed, 7.37, 0.911, 1.536 + j * 0.534, 0.244, 1.819, fabric(cloth[j]));
    c.ring(fixed, roll.position.x, 1.831, roll.position.z, 0.107, 0.048, wood);
  }
  lightShow(c);
  for (const [i, name] of ['餐厅', '客厅', '卧室'].entries()) {
    const u = c.group(fixed, [-1.931, -1.574, 1.657][i], 0, [3.164, 0.826, 0.823][i]);
    c.tube(u, 0, 0.411, 0, 0.018, 0.779, brass);
    c.tube(u, 0, 0.037, 0, 0.119, 0.057, c.ink);
    plaque(c, u, 0, 0.874, 0, 0.513, 0.24, name, chestnut).rotation.x = -0.369;
  }
  c.decor().picture(group(c.left, L + 0.128, 0, 2.918, Math.PI / 2), 0, 2.079, 0, 1.922, 1.163, 'hills');
  plant(fixed, -1.531, 0, 4.591, 1.23);
  plant(fixed, 1.724, 0, 4.677, 0.826, true);
}

// 花束使用展开的双层纸、交错花茎和带两道折痕的丝带。花头位置由蒸腾喷雾共用。
function bouquet(c, parent, x, y, z, hue, size = 1) {
  const g = c.group(parent, x, y, z);
  g.scale.setScalar(size);
  const paperMat = c.kit.surface('#ebd3ad', { side: T.DoubleSide });
  for (const sign of [-1, 1]) {
    // 两张花纸按不同角度卷起，边缘保留松弛的波纹。
    sheet(
      c.kit,
      g,
      20,
      5,
      // 把两层包装纸的开口错开。
      (u, v) => {
        const a = u * 4.38 + sign * 1.62,
          r = 0.071 + v * 0.207;
        return [r * Math.sin(a), 0.201 + v * (0.444 + 0.112 * Math.cos(a * 3)), r * Math.cos(a)];
      },
      paperMat,
    );
  }
  for (let j = 0; j < 9; j++) {
    const a = j * 2.399,
      x = 0.204 * Math.sin(a),
      z = 0.186 * Math.cos(a),
      h = 0.784 + 0.22 * c.rng();
    c.rod(g, [0.02 * x, 0.017, 0.02 * z], [x, h, z], 0.013, teal);
    for (let k = 0; k < 6; k++)
      c.orb(
        g,
        x + 0.063 * Math.sin(k * 1.047),
        h,
        z + 0.061 * Math.cos(k * 1.047),
        0.054,
        0.078,
        0.054,
        k % 4 ? hue : paper,
      );
    c.orb(g, x, h + 0.051, z, 0.039, 0.061, 0.038, gold);
  }
  c.ring(g, 0, 0.302, 0, 0.121, 0.022, rose);
  for (const s of [-1, 1]) c.ring(g, s * 0.082, 0.281, 0.108, 0.074, 0.013, rose, false).scale.y = 0.597;
}

// 花店从入口的桶花过渡到玻璃暖房、修枝台和墙上吊盆。
function florist(c) {
  const { group, box, plant, plants, fixed, B, L, R, F, brass, wood } = c;
  const tones = ['#df6582', '#f4ac6a', '#faebce', '#bb8dc0', '#e99592'];
  for (let j = 0; j < 3; j++) {
    const y = 0.344 + j * 0.591,
      z = B + 1.974 - j * 0.674;
    const tier = group(fixed, -1.256, 0, z);
    box(tier, 0, y / 2, 0, 6.885, y, 0.657, j % 2 ? wood : teal);
    if (j === 2) caseBack(c, tier, 0, y / 2, -0.331, 6.844, y - 0.044, '#649583');
    box(tier, 0, y, 0, 6.937, 0.084, 0.688, c.maple, 0.017);
    for (let k = 0; k < 10; k++) {
      const x = (k - 4.5) * 0.682;
      if ((k + j) % 3 === 0) {
        pottery(
          c.kit,
          tier,
          x,
          y + 0.042,
          0,
          [
            [0.012, 0],
            [0.124, 0.007],
            [0.171, 0.389],
            [0.15, 0.399],
            [0.143, 0.017],
          ],
          c.steel,
          20,
        );
        bouquet(c, tier, x, y + 0.064, 0, tones[(k + j) % 5], 0.869);
      } else plant(tier, x, y + 0.047, 0, 0.51 + c.rng() * 0.236, k % 4 !== 0, j % 2 ? 'lavender' : 'pink');
    }
  }
  plaque(c, c.back, -1.406, 2.842, B + 0.211, 2.726, 0.421, '野 枝 · 花 房', teal);
  // 透明软管和喷嘴由横梁承托，花叶在喷雾下方独立摆动。
  c.rod(fixed, [-4.493, 2.386, B + 1.716], [1.871, 2.386, B + 1.716], 0.033, brass);
  for (const x of [-4.45, 1.824]) c.rod(fixed, [x, 2.386, B + 1.716], [x, 0.377, B + 1.716], 0.036, c.darkWood);
  for (let j = 0; j < 5; j++) {
    const x = -4.143 + j * 1.408;
    c.tube(fixed, x, 2.311, B + 1.716, 0.032, 0.131, brass, 0.066);
    mist(c, x, 2.239, B + 1.716, 1.136, true);
  }
  const island = counter(c, fixed, -1.812, 0.727, 4.427, 1.344, 0.916, teal, wood, 7);
  for (let j = 0; j < 4; j++) {
    const x = -1.637 + 0.51 * j;
    const wrap = c.tube(island, x, 0.997, -0.124, 0.076, 0.729, ['#c19471', '#dfba9b', '#bac8c1', paper][j]);
    wrap.rotation.x = Math.PI / 2;
    c.ring(island, x, 0.99, 0.241, 0.066, 0.013, c.brass, false);
  }
  for (const u of [0.517, 0.94]) c.ring(island, u, 0.949, 0.211, 0.081, 0.023, rose);
  c.rod(island, [0.546, 0.948, 0.142], [0.884, 0.971, -0.234], 0.015, c.steel);
  c.rod(island, [0.926, 0.948, 0.142], [0.643, 0.971, -0.234], 0.015, c.steel);
  till(c, island, 1.659, 0.921, -0.137, teal);
  for (const x of [L + 0.664, R - 0.721])
    for (let k = 0; k < 4; k++) {
      const z = -1.059 + k * 1.393;
      const high = 0.212 + (k % 3) * 0.185;
      box(fixed, x, high * 0.5, z, 0.841, high, 0.79, wood, 0.024);
      for (let i = -2; i <= 2; i++) box(fixed, x + 0.138 * i, high / 2, z + 0.393, 0.083, high, 0.036, c.maple);
      plant(fixed, x, high + 0.002, z, 0.758 + c.rng() * 0.226, k % 2 === 0, k === 0 ? 'lavender' : 'pink');
    }
  for (let j = 0; j < 4; j++) {
    const x = -3.121 + 0.714 * j;
    c.tube(fixed, x, 0.219, F - 0.761, 0.262, 0.436, c.stainless, 0.212, 24);
    bouquet(c, fixed, x, 0.117, F - 0.761, tones[j], 1.039);
  }
  const vase = group(c.live, 3.229, 0, -2.349);
  plant(vase, 0, 0.022, 0, 1.367, true, 'lavender');
  batchDetails(vase);
  // 花器连同花材整体轻轻转动。
  c.animate((t) => {
    vase.rotation.y = 0.075 * Math.sin(t * 1.97);
  });
  for (const x of [-4.547, -3.363, 0.456, 1.817]) plants.hanging(c.back, x, 3.31, B + 0.342, 24 + x);
  // 彩带架和高低玻璃花瓶让转角也有陈列。
  const spools = group(c.fixed, 2.973, 0, 0.655);
  tubeStand(c, spools);
  for (let j = 0; j < 3; j++) {
    const g = group(fixed, -1.371 + j * 0.563, 0, -1.588);
    pottery(
      c.kit,
      g,
      0,
      0,
      0,
      [
        [0.042, 0],
        [0.198, 0.031],
        [0.211, 0.286],
        [0.142, 0.627],
        [0.16, 0.671],
        [0.147, 0.686],
        [0.124, 0.608],
        [0.17, 0.139],
        [0, 0.062],
      ],
      c.glass,
      24,
    );
    for (let k = 0; k < 4; k++) {
      const h = 0.892 + c.rng() * 0.346,
        x = (k - 1.5) * 0.085;
      c.rod(g, [0, 0.064, 0], [x, h, 0], 0.009, teal);
      c.orb(g, x, h, 0, 0.055, 0.081, 0.068, tones[j]);
    }
  }
  board(
    c,
    c.back,
    3.687,
    1.766,
    B + 0.241,
    2.193,
    1.676,
    '今日花材',
    ['洋桔梗/束', '风信子/盆', '小雏菊/枝'],
    teal,
  );
  c.lightAt(0, 2.894, -2.121, '#ffe6c3', 11.56, 5.184);
}

// 丝带轴以对角排列，剪裁时可直接抽取。
function tubeStand(c, g) {
  c.tube(g, 0, 0.074, 0, 0.467, 0.148, teal);
  c.tube(g, 0, 0.893, 0, 0.035, 1.768, c.brass);
  for (let j = 0; j < 3; j++) {
    c.tube(g, 0, 0.419 + j * 0.459, 0, 0.563, 0.076, c.wood, 0.575);
    for (let k = 0; k < 6; k++) {
      const x = Math.cos(k * 1.047) * 0.37,
        z = Math.sin(k * 1.047) * 0.37;
      c.tube(g, x, 0.558 + j * 0.459, z, 0.145, 0.202, [rose, plum, teal, paper, gold][(j + k) % 5]);
      c.tube(g, x, 0.671 + j * 0.459, z, 0.156, 0.024, paper);
      c.tube(g, x, 0.689 + j * 0.459, z, 0.04, 0.015, chestnut);
    }
  }
  bouquet(c, g, 0, 1.376, 0, rose, 0.733);
}

// 猫爬架各层通过立柱、绳梯与软垫相连。猫窝开口是独立内衬，近看有麻绳缠绕。
function climbing(c, x, z, scale = 1) {
  const g = c.group(c.fixed, x, 0, z);
  g.scale.setScalar(scale);
  const cloth = fabric('#ddb98c');
  c.box(g, 0, 0.092, 0, 1.76, 0.18, 1.287, c.wood, 0.084);
  for (const [x, z, h] of [
    [-0.59, -0.26, 1.811],
    [0.534, -0.23, 2.361],
    [0.073, 0.343, 0.938],
  ]) {
    c.tube(g, x, h / 2, z, 0.089, h, chestnut);
    for (let i = 0; i < h / 0.051; i++) c.ring(g, x, i * 0.051, z, 0.101, 0.024, i % 4 ? '#cc9e6e' : '#e5c194');
    c.box(g, x, h, z, 0.871, 0.132, 0.852, cloth, 0.059);
    if (h > 2) {
      c.tube(g, x, h + 0.092, z, 0.412, 0.126, c.cream, 0.394);
      c.ring(g, x, h + 0.173, z, 0.37, 0.063, cloth);
      c.rod(g, [x + 0.361, h, z + 0.305], [x + 0.361, h - 0.372, z + 0.305], 0.008, chestnut);
      c.orb(g, x + 0.361, h - 0.436, z + 0.305, 0.091, 0.091, 0.091, rose);
    }
  }
  c.box(g, -0.467, 0.577, -0.049, 0.753, 0.732, 0.761, cloth, 0.092);
  c.frontDisk(g, -0.467, 0.579, 0.346, 0.241, 0.027, '#524838', 32);
  c.ring(g, -0.467, 0.579, 0.368, 0.23, 0.043, c.cream, false);
  for (const s of [-1, 1])
    c.rod(g, [-0.073 + s * 0.177, 0.926, 0.294], [-0.552 + s * 0.177, 1.79, -0.178], 0.021, chestnut);
  for (let j = 0; j < 5; j++)
    c.box(g, -0.073 - j * 0.11, 1.014 + j * 0.172, 0.248 - j * 0.093, 0.454, 0.049, 0.156, c.wood, 0.009);
}

// 水族观察区与宠物用品架分开设置，鱼群和过滤泡沿玻璃内部运动。
function pet(c) {
  const { fixed, box, group, tube, sign, plant, L, R, B, wood, ink } = c;
  const x = -3.103,
    z = B + 0.922;
  counter(c, fixed, x, z, 4.126, 1.236, 0.744, teal, c.marble, 5);
  const aqua = c.kit.surface('#a4ecec', {
    transparent: true,
    depthWrite: false,
    opacity: 0.177,
    roughness: 0.16,
  });
  box(fixed, x, 1.606, z, 4.044, 1.692, 1.151, aqua);
  // 鱼缸背后为半透玻璃和过滤管路，转到后街仍能看到鱼与水草。
  box(c.back, x, 1.607, z - 0.573, 4.057, 1.704, 0.036, '#225676');
  for (const s of [-1, 1]) {
    tube(fixed, x + s * 1.724, 1.587, z - 0.619, 0.047, 1.586, ink);
    box(fixed, x + s * 1.724, 1.07, z - 0.621, 0.173, 0.463, 0.121, c.steel, 0.031);
    for (let j = 0; j < 6; j++) box(fixed, x + s * 1.724, 0.964 + j * 0.043, z - 0.686, 0.118, 0.017, 0.017, ink);
  }
  box(fixed, x, 2.47, z, 4.132, 0.178, 1.258, ink, 0.032);
  box(fixed, x, 2.357, z + 0.489, 3.899, 0.039, 0.053, c.bulb);
  for (const s of [-1, 1])
    for (const j of [-1, 1]) box(fixed, x + s * 1.997, 1.594, z + j * 0.565, 0.056, 1.696, 0.061, teal);
  for (let i = 0; i < 6; i++) reef(c, fixed, x + (i - 2.5) * 0.581, 0.766, z - 0.161, 0.358 + c.rng() * 0.212, i);
  shoal(c, c.live, x, 1.365, z, 3.767, 0.864, 0.904, 11, 0.458);
  bubbles(c, x - 1.678, 0.788, z - 0.073, 1.569, 19, 0.763);
  c.lightAt(x, 2.177, z + 0.144, '#87eaff', 6.243, 2.821);
  plaque(c, c.back, x, 2.903, B + 0.178, 3.09, 0.397, '水草造景   AQUA', teal);
  for (const [k, u] of [1.096, 4.16].entries()) {
    const shelf = rack(c, fixed, u, B + 0.555, 2.79, 0.654, 2.519, 4, 0, wood);
    for (const [j, y] of shelf.levels.entries())
      for (let i = 0; i < 6; i++) {
        const x = (i - 2.5) * 0.429,
          tint = [gold, teal, rose, '#57839b'][(i + j * 3) % 4];
        if (k === 0) {
          box(shelf.g, x, y + 0.214, 0, 0.342, 0.434, 0.264, tint, 0.034);
          box(shelf.g, x, y + 0.427, 0, 0.35, 0.049, 0.11, paper, 0.017);
          sign(shelf.g, x, y + 0.226, 0.137, 0.254, 0.163, j % 2 ? '成猫粮' : '鲜肉粮', teal, paper);
        } else if (j % 2 === 0) {
          for (let n = 0; n < 3; n++) {
            tube(shelf.g, x, y + 0.073 + n * 0.148, 0, 0.151, 0.14, j % 3 ? tint : paper);
            c.ring(shelf.g, x, y + 0.147 + n * 0.148, 0, 0.147, 0.011, c.steel);
          }
        } else {
          c.ring(shelf.g, x, y + 0.264, 0.145, 0.171, 0.032, tint, false);
          box(shelf.g, x, y + 0.471, 0.118, 0.036, 0.092, 0.148, c.steel);
          tube(shelf.g, x, y + 0.052, -0.139, 0.146, 0.096, tint, 0.173);
        }
      }
  }
  plaque(c, c.back, 2.646, 2.928, B + 0.122, 3.527, 0.379, '毛 球 · 爱 宠 杂 货', c.venue.color);
  climbing(c, -3.829, -0.482);
  climbing(c, -2.029, 0.573, 0.737);
  const table = counter(c, fixed, 3.333, 2.533, 3.711, 1.137, 0.942, '#d48c59', c.marble, 4);
  till(c, table, -0.855, 0.946, 0);
  plant(table, 1.249, 0.944, -0.119, 0.442);
  for (let j = 0; j < 3; j++) {
    const basket = group(fixed, 0.812 + 1.44 * j, 0, -0.681);
    tube(basket, 0, 0.097, 0, 0.551, 0.168, [rose, teal, gold][j]);
    c.ring(basket, 0, 0.247, 0, 0.463, 0.132, [rose, teal, gold][j]);
    c.orb(basket, 0, 0.157, 0, 0.391, 0.079, 0.386, paper);
    for (const s of [-1, 1]) c.orb(basket, 0.141 * s, 0.223, 0.017, 0.109, 0.102, 0.105, j % 2 ? rose : teal);
  }
  for (let i = 0; i < 4; i++) {
    const shelf = group(fixed, -4.673 + i * 0.833, 0, 2.839);
    box(shelf, 0, 0.29, 0, 0.787, 0.578, 0.651, wood, 0.032);
    for (let j = 0; j < 4; j++)
      for (let k = 0; k < 3; k++)
        c.orb(
          shelf,
          j * 0.178 - 0.267,
          0.632 + c.rng() * 0.084,
          k * 0.182 - 0.174,
          0.102,
          0.115,
          0.097,
          [rose, gold, teal, paper][(j + i + k) % 4],
        );
  }
  for (let i = 0; i < 6; i++) {
    const p = group(c.right, R - 0.182, 1.98, -1.866 + i * 0.636, -Math.PI / 2);
    c.frontDisk(p, 0, 0.397, 0, 0.061, 0.082, c.brass);
    curve(
      c.kit,
      p,
      [
        [0, 0.441, 0.049],
        [-0.129, 0.207, 0.047],
        [-0.173, -0.606, 0.049],
        [0, -0.822, 0.051],
        [0.151, -0.674, 0.049],
        [0.147, 0.13, 0.052],
        [0, 0.441, 0.048],
      ],
      0.029,
      [rose, gold, teal][i % 3],
    );
  }
  plant(fixed, R - 0.546, 0, 3.687, 1.143);
}

// 店与店之间只共享建模工具，陈列、材质和动态对象分场景创建。
export function decorate(c) {
  ({ furniture, florist, fashion, pet })[c.id](c);
}
