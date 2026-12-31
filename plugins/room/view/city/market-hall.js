import { caseBack, counter, plaque } from './building.js';
import { blower, till, mist } from './fittings.js';
import { chillers, gondolas } from '../market-shelves.js';
import { productRange } from '../market-goods.js';

const leaf = '#257250',
  milk = '#fff8df',
  wood = '#b88555',
  ink = '#294140',
  warm = '#ea9946';

// 由底板、横向金属杆和独立轮组组成的手推车。
function trolley(c, x, z, angle) {
  const { fixed, group, box, rod, steel } = c;
  const g = group(fixed, x, 0, z, angle);
  for (const s of [-1, 1]) {
    rod(g, [s * 0.268, 0.12, -0.311], [s * 0.268, 0.12, 0.451], 0.018, steel);
    rod(g, [s * 0.266, 0.112, -0.24], [s * 0.266, 0.947, -0.427], 0.024, steel);
    rod(g, [s * 0.268, 0.428, 0.451], [s * 0.268, 0.819, 0.481], 0.018, steel);
    for (let k = 0; k < 6; k++)
      rod(g, [s * 0.261, 0.414 + 0.078 * k, -0.339], [s * 0.261, 0.414 + 0.078 * k, 0.457], 0.009, steel);
    for (let j = 0; j < 8; j++)
      rod(g, [s * 0.26, 0.414, j * 0.108 - 0.311], [s * 0.26, 0.822, j * 0.108 - 0.311], 0.007, steel);
    for (const u of [-1, 1]) {
      const wheel = c.tube(g, s * 0.261, 0.086, 0.043 + u * 0.334, 0.077, 0.057, ink);
      wheel.rotation.z = Math.PI / 2;
      for (let k = 0; k < 5; k++) box(g, 0, 0.427 + 0.087 * k, u * 0.396 + 0.067, 0.517, 0.012, 0.014, steel);
    }
  }
  for (let j = 0; j < 7; j++) box(g, (j - 3) * 0.08, 0.402, 0.061, 0.012, 0.013, 0.812, steel);
  rod(g, [-0.291, 0.947, -0.427], [0.291, 0.947, -0.427], 0.043, leaf);
}

// 斜置果蔬木框有留缝、标签和独立的蔬果造型。每种商品的叶片大小不同。
function produce(c, x, z, row) {
  const g = c.group(c.fixed, x, 0, z),
    m = c.mini.at(x, 0, z);
  const crop = [
    ['红富士', '#d44a37'],
    ['蜜橘', '#ed8c32'],
    ['青梨', '#aeca4c'],
    ['番茄', '#e15b43'],
    ['青菜', '#5c974a'],
    ['胡萝卜', '#f58b43'],
  ];
  c.box(g, 0, 0.395, 0, 3.683, 0.748, 1.338, leaf, 0.048);
  for (let j = -1; j <= 1; j++) {
    const idx = row * 3 + j + 1,
      u = j * 1.172;
    for (const s of [-1, 1]) {
      c.box(g, u + 0.561 * s, 0.874, 0, 0.046, 0.28, 1.19, c.wood);
      for (const h of [0.798, 0.904]) c.box(g, u, h, 0.607 * s, 1.148, 0.082, 0.041, c.wood);
    }
    c.box(g, u, 0.804, 0, 1.092, 0.036, 1.125, wood);
    for (let i = 0; i < 5; i++)
      for (let k = 0; k < 5; k++) {
        const a = u - 0.419 + i * 0.209,
          b = -0.416 + k * 0.208,
          h = 0.899 + c.rng() * 0.046;
        const hue = crop[idx][1];
        if (idx === 4) {
          for (let n = 0; n < 5; n++)
            m.orb(
              a + 0.054 * Math.sin(n * 1.257),
              h + 0.067,
              b + 0.051 * Math.cos(n * 1.257),
              0.056,
              0.132,
              0.06,
              n % 2 ? hue : '#a7cd68',
            );
        } else if (idx === 5) {
          m.can(a, h + 0.031, b, 0.068, 0.34, hue, 0.132);
          m.orb(a, h + 0.195, b, 0.037, 0.077, 0.04, leaf);
        } else {
          m.orb(a, h, b, 0.101, idx === 2 ? 0.114 : 0.1, 0.098, hue);
          m.orb(a + 0.031, h + 0.091, b, 0.038, 0.016, 0.039, leaf);
        }
      }
    c.sign(g, u, 0.639, 0.68, 0.986, 0.194, crop[idx][0] + '  ¥' + [6, 4, 5, 3, 3, 2][idx] + '.90', milk, leaf);
  }
  c.shade(g, 0, 0.007, 0, 4.832, 2.318);
  c.rod(g, [-1.722, 1.713, -0.311], [1.722, 1.713, -0.311], 0.018, c.steel);
  for (const s of [-1, 1]) c.rod(g, [1.726 * s, 0.866, -0.306], [1.726 * s, 1.711, -0.306], 0.019, c.steel);
  for (const u of [-1.147, 0, 1.147]) {
    c.tube(g, u, 1.673, -0.306, 0.036, 0.069, c.brass, 0.071);
    mist(c, x + u, 1.633, z - 0.286, 0.767, true);
  }
}

// 纸品和家庭用品的侧墙货架，逐层印制品类与条码价签。
function general(c, goods, x, z) {
  const g = c.group(c.fixed, x, 0, z, -Math.PI / 2),
    m = c.mini.at(x, 0, z, -Math.PI / 2);
  c.box(g, 0, 1.146, -0.316, 6.742, 2.287, 0.086, ink);
  for (let j = -1; j <= 1; j++) caseBack(c, g, j * 2.232, 1.14, -0.36, 2.225, 2.242, '#667b7c', 'frame');
  for (let j = 0; j < 6; j++) {
    const y = 0.223 + j * 0.337;
    c.box(g, 0, y, 0, 6.742, 0.041, 0.61, milk);
    for (let k = 0; k < 32; k++) {
      const x = (k - 15.5) * 0.206;
      goods.household(g, m, x, y + 0.023, 0.139, (Math.floor(k / 4) + j) % 6, true);
      if (k % 4 === 0) c.sign(g, x + 0.3, y, 0.31, 0.364, 0.071, '¥ ' + (3 + j) + '.90', ink, milk);
    }
  }
  plaque(c, g, 0, 2.294, 0.027, 5.888, 0.285, '家 庭 清 洁    /    厨 房 纸 品', leaf);
}

// 三条收银通道由独立的传送带、装袋区、灯号和扫描头组成。
function checkout(c, x, z, index) {
  const bar = counter(c, c.fixed, x, z, 1.167, 2.459, 0.918, leaf, c.steel, 2);
  c.box(bar, -0.126, 0.932, -0.348, 0.761, 0.046, 1.454, ink, 0.013);
  for (let j = 0; j < 14; j++) c.box(bar, -0.127, 0.962, -0.987 + j * 0.096, 0.728, 0.01, 0.009, '#576568');
  c.box(bar, -0.044, 0.946, 0.864, 0.853, 0.029, 0.501, c.stainless);
  c.box(bar, -0.048, 0.962, 0.861, 0.572, 0.016, 0.27, '#233b45');
  till(c, bar, 0.127, 0.947, 0.511, leaf, Math.PI / 2);
  c.rod(bar, [0.471, 0.937, -1.039], [0.471, 2.482, -1.039], 0.026, ink);
  plaque(c, bar, 0.472, 2.436, -1.037, 0.711, 0.368, '0' + index + ' 收银', leaf, milk);
  c.sign(bar, 0, 0.609, 1.241, 0.993, 0.269, '请排队结账', milk, leaf);
}

// 大卖场有完整的冷柜长墙，两排生鲜、散称与中央货架。各处保留横向穿行空间。
export function supermarket(c) {
  const { fixed, B, R, L, F, box, group, plant } = c;
  const goods = productRange(c);
  chillers(c, goods);
  gondolas(c, goods);
  general(c, goods, R - 0.652, -1.271);
  for (const x of [-4.763, 4.688]) {
    box(fixed, x, 2.726, B + 0.615, 2.144, 0.647, 0.722, ink, 0.044);
    for (let j = 0; j < 5; j++) box(fixed, x, 2.491 + 0.033 * j, B + 0.982, 1.919, 0.009, 0.013, c.steel);

    for (let j = 0; j < 4; j++) blower(c, x + 0.473 * (j - 1.5), 2.793, B + 1.023, 0.184, 0, '#7c9b96');
  }
  plaque(c, c.back, 0, 3.138, B + 0.211, 7.516, 0.538, '禾 田 超 市    /    冷 藏 鲜 食', leaf, milk);
  for (const s of [-1, 1]) {
    const x = s * 7.394;
    const g = counter(c, fixed, x, B + 0.793, 2.067, 1.2, 0.938, c.wood, c.marble, 3);
    for (let j = -1; j <= 1; j++)
      for (let k = 0; k < 3; k++) {
        c.tube(g, j * 0.621, 1.07 + 0.271 * k, 0, 0.241, 0.26, s < 0 ? warm : leaf, 0.201);
        c.tube(g, j * 0.621, 1.212 + 0.271 * k, 0, 0.252, 0.031, milk);
      }
    plaque(c, c.back, x, 2.169, B + 0.237, 2, 0.441, s < 0 ? '时令推荐' : '粮油米面', leaf);
  }
  produce(c, -5.977, -2.816, 0);
  produce(c, -5.977, -0.337, 1);
  // 生鲜称重台保留空秤台、数字反馈和标签纸卷。
  const scale = counter(c, fixed, -6.456, 2.213, 2.691, 0.979, 0.852, c.wood, c.steel, 4);
  box(scale, -0.177, 0.954, 0, 0.924, 0.208, 0.689, ink, 0.034);
  box(scale, -0.177, 1.089, 0, 0.846, 0.061, 0.633, c.steel, 0.013);
  c.rod(scale, [0.444, 0.851, -0.236], [0.444, 1.547, -0.236], 0.026, c.steel);
  plaque(c, scale, 0.449, 1.577, -0.239, 0.799, 0.247, '0.000 kg', ink, '#9df77e');
  c.sign(scale, 0, 0.532, 0.509, 1.742, 0.327, '生鲜称重', milk, leaf);
  for (const j of [-1, 0, 1]) checkout(c, j * 2.829 - 0.633, 4.598, j + 2);
  for (let i = 0; i < 3; i++) trolley(c, 6.092 + i * 0.832, 4.73, Math.PI);
  for (let j = 0; j < 2; j++) {
    const x = 5.457,
      z = -2.268 + j * 2.976;
    const chest = counter(c, fixed, x, z, 1.956, 1.388, 0.691, '#a6cbc4', c.steel, 3);
    for (let n = 0; n < 20; n++)
      box(
        chest,
        ((n % 5) - 2) * 0.344,
        0.764,
        (Math.floor(n / 5) - 1.5) * 0.289,
        0.289,
        0.147,
        0.238,
        [warm, '#88c4db', '#cf545a', milk][(n + j) % 4],
        0.016,
      );
    box(chest, 0, 0.861, 0, 1.933, 0.022, 1.391, c.glass);
    for (const s of [-1, 1]) {
      box(chest, 0.972 * s, 0.794, 0, 0.038, 0.212, 1.406, ink);
      box(chest, 0, 0.788, 0.698 * s, 1.956, 0.183, 0.046, milk);
    }
    c.sign(chest, 0, 0.423, 0.701, 1.497, 0.248, j ? '速冻水饺' : '冷藏甜品', milk, leaf);
  }
  plant(fixed, L + 0.676, 0, F - 1.016, 1.16);
  c.lightAt(-5.653, 2.294, -1.473, '#ffe1a7', 9.84, 4.933);
}
