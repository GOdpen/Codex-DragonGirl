import { glimmer } from './craft.js';

const mint = '#11765f',
  ocean = '#265c60',
  ice = '#fdc365',
  milk = '#eeeede',
  dark = '#344146',
  orange = '#de6a37';

// 一整条价签共用图案，升高观察仍可分辨品牌条、单价与条码。
function priceRail(ctx, g, x, y, z, w, n, seed = 0) {
  const { block } = ctx.kit;
  block(g, x, y, z, w, 0.057, 0.029, '#c8ceca');
  ctx.craft.sign(
    g,
    x,
    y,
    z + 0.015,
    w - 0.008,
    0.05,
    '价签' + n + '-' + seed,
    dark,
    milk,
    false,
    (c, width, height) => {
      const span = width / n;
      for (let j = 0; j < n; j++) {
        const a = span * j;
        c.fillStyle = j % 4 === 0 ? '#ffe180' : '#f6f5e8';
        c.fillRect(a, 0, span - 2, height);
        c.fillStyle = j % 4 ? '#333437' : '#bc4026';
        c.fillRect(a, 0, span - 2, 0.166 * height);
        c.textAlign = 'center';
        c.font = 'bold ' + height * 0.657 + 'px sans-serif';
        c.fillText(
          '¥' + [2, 3.5, 5.9, 4, 6.5, 9.9, 3][(j + seed) % 7].toFixed(2),
          a + span * 0.48,
          height * 0.864,
          span * 0.873,
        );
      }
    },
  );
}

// 后墙区分带门饮料冷柜与开放式轻食冷柜，均有灯箱、踢脚格栅与独立层板。
export function chillers(ctx, goods) {
  const { kit, fixed, mini, B, craft, lights } = ctx;
  const { group, block, bulb, shade } = kit;
  const { sign, steel, panel } = craft;
  const z = B + 0.614;
  const left = -5.971;
  for (let i = 0; i < 10; i++) {
    const food = i >= 7,
      width = food ? 1.592 : 1.028;
    const x = left + (food ? 7 * 1.028 + (i - 6.5) * width : (i + 0.5) * width);
    const g = group(fixed, x, 0, z);
    const m = mini.at(x, 0, z);
    block(g, 0, 1.217, -0.091, width - 0.014, 2.393, 0.681, food ? milk : dark, 0.024);
    block(g, 0, 1.208, 0.246, width - 0.065, 2.067, 0.157, food ? '#d9dbce' : '#627982');
    block(g, 0, 0.121, 0.073, width - 0.011, 0.221, 0.836, dark);
    for (let j = 0; j < 5; j++)
      m.box(0, 0.053 + j * 0.031, 0.506, width - 0.062, 0.009, 0.021, '#969c97', mini.silk, false);
    for (const s of [-1, 1])
      block(g, s * (width * 0.5 - 0.023), 1.247, 0.476, 0.038, 2.206, 0.551, food ? milk : steel);
    // 冷柜外壳收口、通风槽、检修门和电缆盖。转到街道背面也看得到设备结构。
    block(g, 0, 2.371, 0.387, width - 0.021, 0.057, 0.332, food ? milk : dark);
    block(g, 0, 2.421, -0.069, width * 0.839, 0.026, 0.462, '#899690');
    for (let j = 0; j < 8; j++) m.box(0, 2.436, -0.219 + j * 0.043, width * 0.743, 0.007, 0.019, dark);
    block(g, 0, 1.294, -0.441, width - 0.107, 1.968, 0.033, '#9ca8a5');
    block(g, 0, 1.559, -0.464, width - 0.182, 1.179, 0.021, '#899591');
    for (let j = 0; j < 9; j++) m.box(0, -0.056 + 0.556 + j * 0.031, -0.47, width - 0.243, 0.015, 0.042, dark);
    // 货架内背板靠墙，商品摆在两条竖向冷光灯带之间。
    for (const s of [-1, 1]) block(g, s * (width * 0.5 - 0.062), 1.205, 0.465, 0.014, 1.905, 0.029, bulb);
    for (let j = 0; j < 6; j++) {
      const y = 0.271 + j * 0.309;
      block(g, 0, y, 0.543, width - 0.051, 0.035, 0.417, food ? milk : steel);
      priceRail(ctx, g, 0, y + 0.011, 0.748, width - 0.052, food ? 6 : 4, j);
      if (!food) {
        for (let k = -3; k <= 3; k++) {
          const u = k * 0.128;
          for (let r = 0; r < 2; r++)
            goods.beverage(
              g,
              m,
              u,
              y + 0.019,
              0.643 - r * 0.136,
              [0, k < 1 ? 1 : 2, 4, 5, 3, 0, [1, 2, 5][j % 3]][i],
              i >= 5,
              r === 0,
            );
        }
      } else {
        const style = i - 7;
        const count = [5, 8, 7][style];
        for (let k = 0; k < count; k++)
          for (let r = 0; r < 2; r++) {
            goods.prepared(
              m,
              ((k + 0.5 - count / 2) * (width - 0.147)) / count,
              y + 0.019,
              0.642 - r * 0.187,
              style,
              k + j,
            );
          }
      }
    }
    if (!food) {
      // 外门框包住层板和整列商品，门把手不与价签相交。
      block(g, 0, 1.189, 0.806, width - 0.067, 1.939, 0.019, panel);
      for (const s of [-1, 1]) block(g, s * (width * 0.5 - 0.022), 1.211, 0.817, 0.041, 1.992, 0.049, dark);
      block(g, width * 0.5 - 0.123, 1.198, 0.874, 0.043, 0.549, 0.058, steel, 0.017);
      for (const y of [0.976, 1.431]) block(g, width * 0.5 - 0.123, y, 0.845, 0.052, 0.044, 0.094, dark);
    }
    block(g, 0, 2.269, 0.539, width - 0.01, 0.213, 0.621, food ? ocean : mint);
    block(g, 0, 2.146, 0.731, width - 0.046, 0.032, 0.139, bulb);
    block(g, 0, 2.389, 0.523, width, 0.042, 0.67, ice);
    const names = [
      '饮用水',
      '茶饮料',
      '碳酸饮料',
      '咖啡',
      '果茶',
      '鲜奶',
      '鲜果汁',
      '中式简餐',
      '低温酸奶',
      '卤味熟食',
    ];
    sign(g, 0, 2.269, 0.853, width * 0.921, 0.187, names[i], '#f3fff6', food ? ocean : mint, false, null, true);
    shade(g, 0, 0.011, 0.559, width * 1.3, 1.19, 0.548);
  }
  // 把照明集中在柜前，减少大量冷柜灯对室外的照度影响。
  for (const x of [-4.232, -0.777, 3.842]) lights.lightAt(x, 2.106, z + 1.567, '#d6f8ff', 2.781, 3.911);
}

// 双面中岛货架，每个端架面向店门。开架商品前后分层，顶牌高于最高一包货物。
export function gondolas(ctx, goods) {
  const { kit, craft, mini, fixed } = ctx;
  const { block, group, wood, shade } = kit;
  for (const [index, x] of [-1.828, 0.409, 2.638].entries()) {
    const len = 3.172,
      z = -0.442;
    const g = group(fixed, x, 0, z),
      m = mini.at(x, 0, z);
    block(g, 0, 0.108, 0, 0.895, 0.203, len + 0.029, '#838d8a', 0.019);
    block(g, 0, 0.841, 0, 0.062, 1.564, len, milk);
    shade(g, 0, 0.004, 0, 1.823, len * 1.562, 0.613);
    const color = [orange, '#af4932', mint][index];
    for (const s of [-1, 1]) {
      const side = group(g, 0, 0, 0, (s * Math.PI) / 2),
        rack = m.at(0, 0, 0, (s * Math.PI) / 2);
      for (let j = 0; j < 5; j++) {
        const y = 0.218 + j * 0.286;
        block(side, 0, y, 0.222, len, 0.025, 0.442, milk);
        priceRail(ctx, side, 0, y + 0.007, 0.441, len, 11, j);
        const row = 2 + index;
        for (let i = 0; i < 15; i++) {
          const u = (i - 7) * 0.205;
          const col = (Math.floor(i / 3) + 2 * j + index) % 6;
          if (index === 2 && s === 1) {
            goods.household(side, rack, u, y + 0.013, 0.314, col, true);
            goods.household(side, rack, u, y + 0.013, 0.117, col, false);
            continue;
          }
          goods.snack(side, rack, u, y + 0.012, 0.314, row, col, true);
          goods.snack(side, rack, u, y + 0.012, 0.117, row, col, false);
        }
      }
      for (const u of [-len / 2, 0, len / 2]) block(side, u, 0.828, 0.036, 0.031, 1.466, 0.027, craft.steel);
      block(side, 0, 1.682, 0.013, len, 0.213, 0.037, color);
      craft.sign(
        side,
        0,
        1.684,
        0.034,
        1.378,
        0.182,
        ['休闲零食', '方便速食', s === 1 ? '日用家清' : '饼干糖果'][index],
        milk,
        color,
      );
    }
    // 小端架摆当季推荐，前方让出从入口到收银台的横向通道。
    const end = group(g, 0, 0, len / 2 + 0.036),
      rack = m.at(0, 0, len / 2 + 0.036);
    block(end, 0, 0.723, 0, 0.872, 1.384, 0.047, wood);
    block(end, 0, 0.079, 0.192, 0.879, 0.156, 0.423, '#7f8782');
    for (let j = 0; j < 4; j++) {
      const y = 0.179 + j * 0.291;
      block(end, 0, y, 0.195, 0.88, 0.035, 0.397, milk);
      priceRail(ctx, end, 0, y + 0.016, 0.39, 0.879, 4, j + 1);
      for (let k = 0; k < 4; k++)
        goods.snack(end, rack, (k - 1.5) * 0.207, y + 0.019, 0.252, index + 2, (j * 2 + index) % 6, true);
    }
    block(end, 0, 1.439, 0.067, 0.897, 0.261, 0.112, color, 0.018);
    craft.sign(end, 0, 1.437, 0.126, 0.832, 0.204, ['新品上架', '人气推荐', '本周特价'][index], '#fff8e3', color);
  }
}

// 靠窗的时令水果台由五个倾斜木筐组成，分品类放置生鲜标签，入口和横向通道保持净空。
function produce(ctx) {
  const { kit, mini, fixed, craft, F } = ctx;
  const { block, group, wood, shade } = kit;
  const x = -0.468,
    z = F - 0.494;
  const g = group(fixed, x, 0, z),
    s = mini.at(x, 0, z);
  block(g, 0, 0.106, 0, 4.061, 0.211, 0.721, '#495b52', 0.024);
  block(g, 0, 0.413, 0, 4.126, 0.506, 0.749, wood, 0.025);
  for (let i = -19; i <= 19; i++) s.box(i * 0.104, 0.39, 0.379, 0.086, 0.411, 0.029, '#b97c4a');
  shade(g, 0, 0.003, 0, 5.511, 1.438, 0.525);
  const goods = [
    ['苹果', '5.98', '#b24432'],
    ['脐橙', '4.98', '#f19825'],
    ['青梨', '6.80', '#a6bb53'],
    ['火龙果', '7.90', '#d74c74'],
    ['柠檬', '3.99', '#efcb43'],
  ];
  for (const [i, [label, price, tone]] of goods.entries()) {
    const u = (i - 2) * 0.808;
    const b = s.at(u, 0.675, 0);
    b.tilt(0, 0.036, 0, 0.761, 0.061, 0.678, '#76502d', -0.109);
    for (const v of [-1, 1]) {
      b.tilt(v * 0.38, 0.088, 0, 0.027, 0.137, 0.711, '#deb47b', -0.109);
      b.box(0, 0.085 + v * 0.032, v * 0.339, 0.788, 0.164, 0.036, '#ddb37d');
    }
    for (let r = 0; r < 3; r++)
      for (let k = 0; k < 4; k++) {
        const x = (k - 1.5) * 0.17,
          z = (r - 1) * 0.181;
        const h = 0.151 + z * 0.106 + 0.006 * Math.sin(r * 3 + k * 1.642);
        const ry = [0.088, 0.084, 0.107, 0.096, 0.074][i];
        b.orb(x, h, z, 0.081, ry, 0.081, tone);
        b.beam([x, h + ry - 0.009, z], [x + 0.007, h + ry + 0.013, z], 0.005, '#554f2b');
        if (i % 2 === 0 || k % 2 === 0) b.orb(x + 0.029, h + ry + 0.003, z, 0.032, 0.01, 0.016, '#4c8139');
        if (i === 3) for (const v of [-1, 1]) b.orb(x + v * 0.056, h + 0.076, z, 0.013, 0.036, 0.012, '#95a453');
      }
    b.box(0, 0.065, -0.356, 0.718, 0.143, 0.019, mint);
    const tag = group(g, u, 0.74, -0.367, Math.PI);
    craft.sign(tag, 0, 0, 0, 0.692, 0.119, label + ' ' + price + '元/斤', milk, mint);
  }
  block(g, 0, 0.417, 0.401, 2.859, 0.322, 0.051, mint, 0.017);
  craft.sign(g, 0, 0.42, 0.428, 2.652, 0.277, '每日鲜果   当季上新', '#fff9dc', mint);
  for (const s of [-1, 1]) block(g, s * 1.787, 0.418, 0.407, 0.413, 0.028, 0.044, '#fdbe53');
}

// 两扇推拉玻璃盖和分篮包装共同组成店内雪糕柜。
export function produceAndIce(ctx) {
  const { kit, mini, fixed, craft } = ctx;
  const { block, group, ink, bulb, shade } = kit;
  produce(ctx);
  const ice = group(fixed, 5.231, 0, -0.719, -Math.PI / 2),
    box = mini.at(5.231, 0, -0.719, -Math.PI / 2);
  shade(ice, 0, 0.005, 0, 4.176, 1.942);
  block(ice, 0, 0.368, 0, 2.614, 0.702, 1.135, '#d9ece6', 0.084);
  block(ice, 0, 0.694, 0, 2.496, 0.109, 0.991, '#73a7ab');
  for (let j = 0; j < 6; j++) {
    for (let k = 0; k < 4; k++) {
      const x = (j - 2.5) * 0.398 + (k % 2) * 0.039,
        z = (k - 1.5) * 0.207;
      box.box(
        x,
        0.773,
        z,
        0.32,
        0.058,
        0.138,
        ['#edbd71', '#d98881', '#85412e', '#faf5dd', '#87bd9b', '#69a5bc'][j],
      );
      box.box(x - 0.036, 0.805, z, 0.071, 0.008, 0.111, '#fcf8d9');
    }
    if (j !== 5) block(ice, (j - 2) * 0.398, 0.787, 0, 0.016, 0.09, 0.946, '#faf6ec');
  }
  for (const s of [-1, 1]) {
    block(ice, s * 0.621, 0.859, 0, 1.221, 0.042, 0.975, craft.panel);
    block(ice, s * 1.231, 0.793, 0, 0.139, 0.196, 1.131, '#d5ece1', 0.039);
    block(ice, s * 0.61, 0.895, 0.416, 0.268, 0.048, 0.053, ink, 0.018);
    block(ice, 0, 0.792, s * 0.503, 2.521, 0.198, 0.133, '#d6e3dc', 0.023);
  }
  block(ice, 0, 0.815, 0, 0.061, 0.147, 1.079, craft.steel);
  block(ice, 0, 0.518, 0.563, 2.55, 0.259, 0.037, '#43828c');
  craft.sign(ice, 0, 0.523, 0.586, 1.83, 0.228, '雪糕 · 冷饮', milk, '#43828c');
  block(ice, 0, 0.864, -0.43, 2.351, 0.02, 0.047, bulb);
  glimmer(kit, ice, 0, 0.873, -0.43, 0.619);
}
