import { curve } from './craft.js';
const mint = '#11765f',
  ice = '#f7b546',
  dark = '#32434a',
  cream = '#f8f2df',
  tomato = '#b84c31';

// 入口一侧的热柜，接近收银员一面没有玻璃。夹具和托盘各有位置。
function warmCase(ctx, desk, detail) {
  const { kit, craft } = ctx;
  const { group, block, rod, bulb, ink } = kit;
  const g = group(desk, -1.372, 0.963, 0.023),
    m = detail.at(-1.372, 0.963, 0.023);
  block(g, 0, 0.06, 0, 1.129, 0.117, 0.707, dark, 0.027);
  for (const s of [-1, 1]) {
    block(g, s * 0.532, 0.48, 0, 0.019, 0.757, 0.65, craft.panel);
    for (const z of [-0.295, 0.307]) block(g, s * 0.521, 0.491, z, 0.037, 0.728, 0.033, craft.steel);
  }
  block(g, 0, 0.461, 0.327, 1.034, 0.707, 0.019, craft.panel);
  for (let j = 0; j < 3; j++) {
    const h = 0.168 + j * 0.224;
    block(g, 0, h, 0, 1.058, 0.044, 0.621, craft.steel, 0.014);
    for (let k = 0; k < 5; k++)
      for (let n = 0; n < 2; n++) {
        const x = (k - 2) * 0.184,
          z = 0.117 - n * 0.237;
        if (j === 0) {
          // 肉包顶端做成收口的褶子。
          m.orb(x, h + 0.087, z, 0.079, 0.067, 0.079, '#fff1d6');
          for (let k = 0; k < 7; k++) {
            const a = (k * 2 * Math.PI) / 7;
            m.beam(
              [x + Math.cos(a) * 0.053, h + 0.114, z + Math.sin(a) * 0.053],
              [x, h + 0.151, z],
              0.018,
              '#f6e4c8',
            );
          }
        } else if (j === 1) {
          // 烧卖底沿与表面香菇糯米分开着色。
          m.can(x, h + 0.084, z, 0.064, 0.122, '#ffce76', 1.16);
          for (let k = 0; k < 6; k++)
            m.orb(
              x + 0.041 * Math.sin(k * 1.047),
              h + 0.151,
              z + 0.041 * Math.cos(k * 1.047),
              0.023,
              0.017,
              0.024,
              k % 2 ? '#a55c2b' : '#bb8a56',
            );
        } else {
          m.beam([x - 0.041, h + 0.079, z + 0.044], [x + 0.051, h + 0.079, z - 0.051], 0.054, '#ffc640');
          for (let k = -2; k <= 2; k++)
            m.beam(
              [x + 0.021 * k, h + 0.079, z - 0.021 * k],
              [x + 0.021 * k + 0.012, h + 0.079, z - 0.021 * k - 0.012],
              0.056,
              '#f0aa31',
            );
        }
      }
    block(g, 0, h + 0.009, 0.312, 1.032, 0.062, 0.034, tomato);
    craft.sign(
      g,
      0,
      h + 0.009,
      0.331,
      0.643,
      0.061,
      ['鲜肉包  3元', '烧卖  2元', '甜玉米  4元'][j],
      cream,
      tomato,
      false,
      null,
      true,
    );
  }
  block(g, 0, 0.846, 0, 1.155, 0.14, 0.723, tomato, 0.021);
  block(g, 0, 0.769, 0.215, 1.012, 0.025, 0.047, bulb);
  craft.sign(g, 0, 0.851, 0.365, 1.005, 0.131, '热气腾腾 · 元气早餐', cream, tomato, false, null, true);
  for (const s of [-1, 1]) rod(g, [0.59, 0.016, -0.199], [0.59 + 0.024 * s, 0.016, 0.103], 0.009, ink);
}

// 面向工作人员的是收银屏和键盘，顾客这边是金额屏与扫码窗口。
function register(ctx, desk, detail, x) {
  const { kit, craft } = ctx;
  const { block, group, ink, tube } = kit;
  const g = group(desk, x, 0.963, 0),
    m = detail.at(x, 0.963, 0);
  block(g, 0, 0.071, -0.088, 0.702, 0.133, 0.483, '#d8dfdc', 0.022);
  block(g, 0, 0.229, -0.018, 0.132, 0.302, 0.153, dark, 0.027);
  const monitor = group(g, 0, 0.428, -0.036, Math.PI);
  monitor.rotation.x = -0.178;
  block(monitor, 0, 0, 0, 0.626, 0.429, 0.073, dark, 0.023);
  craft.sign(
    monitor,
    0,
    0.01,
    0.041,
    0.558,
    0.34,
    '收银终端',
    dark,
    '#ebf6f3',
    false,
    (c, w, h) => {
      c.fillStyle = mint;
      c.fillRect(0, 0, w, h * 0.139);
      c.fillStyle = '#437679';
      for (let j = 0; j < 7; j++) c.fillRect(w * 0.034, h * (0.214 + j * 0.092), w * 0.442, h * 0.036);
      for (let i = 0; i < 3; i++)
        for (let j = 0; j < 3; j++) {
          c.fillStyle = [ice, '#dfca77', '#ce7b63'][(i + j) % 3];
          c.fillRect(w * (0.532 + i * 0.157), h * (0.21 + j * 0.232), w * 0.133, h * 0.212);
        }
    },
    true,
  );
  block(g, 0, 0.159, -0.231, 0.587, 0.042, 0.223, dark, 0.013);
  for (let i = -6; i <= 6; i++)
    for (let j = 0; j < 4; j++)
      m.box(i * 0.042, 0.182, -0.306 + j * 0.046, 0.037, 0.015, 0.039, i === 6 ? ice : '#b6c0bb');
  block(g, 0, 0.236, 0.135, 0.421, 0.22, 0.063, ink, 0.018);
  craft.sign(g, 0, 0.234, 0.17, 0.386, 0.17, '请出示付款码', '#bdf7cd', '#233b3d', false, null, true);
  block(g, 0.484, 0.105, 0.212, 0.196, 0.203, 0.176, dark, 0.021);
  block(g, 0.484, 0.126, 0.307, 0.149, 0.119, 0.024, '#101c22', 0.012);
  block(g, 0.484, 0.155, 0.322, 0.122, 0.012, 0.006, '#ff765c');
  block(g, -0.474, 0.032, 0.209, 0.201, 0.044, 0.298, mint, 0.024);
  block(g, -0.474, 0.056, 0.209, 0.161, 0.007, 0.25, '#8aa896', 0.002);
  // 短柄扫码枪和弯曲的线缆只到终端背部。
  const hand = group(g, 0.446, 0.006, -0.163, -0.48);
  tube(hand, 0, 0.117, 0, 0.026, 0.216, dark);
  block(hand, 0, 0.217, 0.016, 0.089, 0.081, 0.152, '#636e72', 0.021);
  curve(
    kit,
    g,
    [
      [0.456, 0.02, -0.167],
      [0.512, 0.034, -0.218],
      [0.419, 0.01, -0.256],
      [0.35, 0.055, -0.076],
    ],
    0.008,
    ink,
  );
}

// 后柜的微波炉、豆浆桶和茶叶蛋锅都朝向收银工作通道，杯架与耗材安放在同一台面。
function backCounter(ctx) {
  const { kit, fixed, craft, mini, L } = ctx;
  const { block, group, tube, ring, ink, wood } = kit;
  const g = group(fixed, L + 0.507, 0, 1.196, Math.PI / 2);
  const m = mini.at(L + 0.507, 0, 1.196, Math.PI / 2);
  block(g, 0, 0.472, 0, 4.562, 0.871, 0.654, wood, 0.034);
  block(g, 0, 0.932, 0, 4.617, 0.079, 0.729, craft.steel, 0.016);
  for (let k = 0; k < 6; k++) {
    const x = (k - 2.5) * 0.753;
    block(g, x, 0.466, 0.332, 0.726, 0.739, 0.032, '#efe9d9', 0.014);
    block(g, x, 0.671, 0.368, 0.344, 0.03, 0.036, ink);
  }
  // 店外方向看到的柜体背面加上透气栅、分缝和金属包角。
  for (const s of [-1, 1]) {
    block(g, s * 2.244, 0.479, -0.332, 0.034, 0.864, 0.028, craft.steel);
    block(g, s * 0.739, 0.479, -0.333, 0.016, 0.864, 0.019, '#714635');
  }
  for (let j = 0; j < 6; j++) block(g, 1.45, 0.279 + j * 0.047, -0.335, 0.861, 0.019, 0.016, '#583722');
  // 后柜右侧独立加热位。
  {
    const x = 1.498;
    block(g, x, 1.267, 0, 0.81, 0.581, 0.552, '#e7e3dd', 0.037);
    block(g, x - 0.071, 1.271, 0.289, 0.551, 0.463, 0.052, dark, 0.023);
    block(g, x - 0.094, 1.268, 0.324, 0.439, 0.324, 0.024, '#151f24', 0.013);
    block(g, x + 0.164, 1.246, 0.346, 0.031, 0.351, 0.058, craft.steel, 0.009);
    block(g, x + 0.285, 1.277, 0.293, 0.143, 0.443, 0.029, '#596067');
    craft.sign(g, x + 0.283, 1.432, 0.311, 0.121, 0.059, '1:30', ice, dark, false, null, true);
    for (let j = 0; j < 4; j++)
      for (let k = 0; k < 3; k++)
        m.box(x + 0.247 + k * 0.036, 1.133 + j * 0.057, 0.314, 0.024, 0.03, 0.014, j % 3 ? cream : tomato);
  }
  // 立式豆浆桶、纸杯和茶叶蛋锅，后柜不挤占收银通道。
  const milk = group(g, -1.799, 0.974, -0.062);
  tube(milk, 0, 0.106, 0, 0.314, 0.211, dark);
  tube(milk, 0, 0.608, 0, 0.286, 0.837, craft.steel);
  for (const y of [0.237, 0.944, 1.026]) ring(milk, 0, y, 0, 0.287, 0.021, dark);
  kit.oval(milk, 0, 1.035, 0, 0.31, 0.057, 0.31, craft.stainless);
  tube(milk, 0, 1.104, 0, 0.057, 0.065, ink);
  block(milk, 0, 0.652, 0.289, 0.436, 0.204, 0.037, mint, 0.011);
  craft.sign(milk, 0, 0.656, 0.312, 0.402, 0.177, '热豆浆', cream, mint, false, null, true);
  block(milk, 0, 0.365, 0.316, 0.073, 0.091, 0.114, dark);
  tube(milk, 0, 0.308, 0.362, 0.033, 0.092, craft.steel);
  const egg = group(g, 0.029, 0.973, 0);
  tube(egg, 0, 0.146, 0, 0.302, 0.277, '#b14729', 0.268);
  tube(egg, 0, 0.288, 0, 0.308, 0.033, craft.steel);
  tube(egg, 0, 0.31, 0, 0.286, 0.018, '#643825');
  for (let i = 0; i < 14; i++) {
    const a = i * 2.398,
      r = 0.064 * Math.sqrt(i);
    kit.oval(egg, Math.sin(a) * r, 0.332, Math.cos(a) * r, 0.048, 0.056, 0.039, i % 2 ? '#c88951' : '#d6965c');
  }
  for (const s of [-1, 1]) block(egg, s * 0.306, 0.219, 0, 0.079, 0.063, 0.195, ink, 0.022);
  block(egg, 0, 0.159, 0.287, 0.427, 0.132, 0.035, craft.steel, 0.013);
  craft.sign(egg, 0, 0.159, 0.306, 0.413, 0.112, '茶叶蛋  2元', cream, '#a4432b');
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 8; i++) {
      const x = -1.196 + j * 0.233;
      tube(g, x, 1.042 + i * 0.039, 0.031, 0.086, 0.141, cream, 0.068);
      ring(g, x, 1.109 + i * 0.039, 0.031, 0.085, 0.004, mint);
    }
}

// 收银台侧置，正面留出顾客队列，后侧与补货通道相通。
export function checkout(ctx, goods) {
  const { kit, craft, mini, fixed, left, lights } = ctx;
  const { group, block, wood, ink, shade } = kit;
  // 向顾客侧平移 30 厘米，柜内踏台和背后的补货通道各自保留净空。
  const x = -3.776,
    z = 1.159;
  const desk = group(fixed, x, 0, z, Math.PI / 2);
  const detail = mini.at(x, 0, z, Math.PI / 2);
  block(desk, 0, 0.474, 0, 4.286, 0.862, 0.827, wood, 0.029);
  block(desk, 0, 0.095, 0, 4.324, 0.164, 0.849, ink);
  block(desk, 0, 0.917, 0, 4.413, 0.092, 0.943, craft.ceramic, 0.021);
  block(desk, 0, 0.781, 0.414, 4.297, 0.153, 0.034, mint);
  block(desk, 0, 0.655, 0.414, 4.296, 0.049, 0.034, ice);
  shade(desk, 0, 0.004, 0, 6.192, 1.697, 0.58);
  craft.sign(desk, -0.412, 0.78, 0.436, 1.369, 0.143, '朝夕便利', cream, mint);
  warmCase(ctx, desk, detail);
  // 终端贴近热食柜，右侧留出店员看向顾客的视线和扫码工作区。
  register(ctx, desk, detail, -0.214);
  // 柜台靠出口的一小架即食糖果和口香糖。
  for (let j = 0; j < 2; j++) {
    const h = 0.984 + j * 0.25;
    block(desk, 1.567, h, 0.037, 0.883, 0.037, 0.524, '#7d6754');
    for (let k = 0; k < 5; k++)
      goods.snack(desk, detail, 1.218 + k * 0.176, h + 0.019, 0.119, 4, (k + j) % 6, true);
  }
  block(desk, 1.559, 1.222, -0.229, 0.88, 0.491, 0.039, wood);
  // 店员背后的发光店招与立面采用同一薄荷绿色。
  block(left, -1.144, 2.537, 0.124, 4.618, 0.611, 0.149, mint, 0.022);
  block(left, -1.143, 2.197, 0.131, 4.648, 0.037, 0.157, ice);
  craft.sign(left, -1.133, 2.551, 0.203, 4.278, 0.472, '收银台　·　早餐供应', cream, mint, false, null, true);
  // 热食上方的早餐小灯箱和实物价签一致，在微波炉、蛋锅和纸杯之上留出散热空间。
  for (const [i, [item, price, tone]] of [
    ['豆浆', '3', mint],
    ['茶叶蛋', '2', '#a2452a'],
    ['鲜肉包', '3', '#8f5533'],
    ['烧卖', '2', mint],
  ].entries()) {
    const x = -2.192 + i * 0.839;
    block(left, x, 1.881, 0.109, 0.798, 0.486, 0.079, '#795840', 0.023);
    craft.sign(
      left,
      x,
      1.881,
      0.152,
      0.755,
      0.443,
      '早市 · ' + item,
      tone,
      cream,
      false,
      (c, w, h) => {
        c.fillStyle = tone;
        c.fillRect(0, 0, w, h * 0.486);
        c.fillStyle = '#fff1ca';
        c.font = 'bold ' + h * 0.298 + 'px sans-serif';
        c.textAlign = 'center';
        c.fillText(item, w * 0.5, h * 0.353);
        c.font = 'bold ' + h * 0.311 + 'px sans-serif';
        c.fillStyle = tone;
        c.fillText(price + ' 元', w * 0.5, h * 0.857);
        for (const s of [-1, 1]) c.fillRect(w * (0.479 + s * 0.334), h * 0.708, w * 0.056, h * 0.022);
      },
      true,
    );
  }
  backCounter(ctx);
  lights.lightAt(-3.902, 2.781, 0.566, '#fff2df', 5.719, 3.822);
  lights.lightAt(-3.505, 1.594, 2.542, '#ffd28f', 0.457, 1.501);
}
