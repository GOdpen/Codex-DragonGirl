import { streetDisplay } from './store-street.js';
import { chillers, produceAndIce, gondolas } from './market-shelves.js';
import { checkout } from './market-checkout.js';
import { productRange } from './market-goods.js';

const mint = '#11765f',
  ice = '#ffb441',
  cream = '#f7f5e8',
  dark = '#344149';

// 购物篮的透空提梁、叠合边和手柄都保留，最上面一只可见篮底。
function baskets(ctx) {
  const { fixed, kit, mini } = ctx;
  const g = kit.group(fixed, 4.67, 0, 3.601, 0.159),
    m = mini.at(4.67, 0, 3.601, 0.159);
  kit.shade(g, 0, 0.006, 0, 1.38, 0.993);
  kit.block(g, 0, 0.093, 0, 0.748, 0.167, 0.578, dark, 0.037);
  for (let j = 0; j < 8; j++) {
    const y = 0.22 + j * 0.067;
    m.box(0, y, 0, 0.563, 0.037, 0.39, mint);
    for (const s of [-1, 1]) {
      m.box(0, y + 0.279, s * 0.236, 0.711, 0.036, 0.039, ice);
      m.box(s * 0.334, y + 0.279, 0, 0.041, 0.037, 0.466, ice);
      for (let k = -6; k <= 6; k++)
        m.beam([k * 0.045, y, s * 0.181], [k * 0.052, y + 0.276, s * 0.231], 0.012, mint);
      for (let k = -4; k <= 4; k++) m.beam([s * 0.27, y, k * 0.045], [s * 0.33, y + 0.281, k * 0.053], 0.013, mint);
    }
  }
  for (const s of [-1, 1]) {
    m.box(0, 1.012, s * 0.175, 0.669, 0.029, 0.029, dark);
    for (const end of [-1, 1]) m.beam([end * 0.313, 0.996, 0], [end * 0.326, 1.012, s * 0.175], 0.013, dark);
  }
}

// 社区便利店的代收点分待取件和已登记两栏。纸箱带封胶和无个人信息的模拟面单。
function services(ctx) {
  const { kit, craft, mini, fixed, right } = ctx;
  const { block, group, ink, shade } = kit;
  const g = group(fixed, 5.694, 0, 2.113, -Math.PI / 2),
    m = mini.at(5.694, 0, 2.113, -Math.PI / 2);
  block(g, 0, 0.986, -0.317, 1.876, 1.972, 0.076, dark);
  for (const x of [-0.917, 0, 0.917])
    for (const z of [-0.32, 0.314]) block(g, x, 0.984, z, 0.043, 1.978, 0.049, '#335c5d');
  for (let i = 0; i < 4; i++) {
    const h = 0.131 + i * 0.471;
    block(g, 0, h, 0, 1.891, 0.039, 0.702, '#a3b2af');
    for (let k = 0; k < 4; k++) {
      const x = (k - 1.5) * 0.454,
        w = 0.315 + ((i + 2 * k) % 3) * 0.043,
        d = 0.398 + 0.087 * ((i + k) % 3);
      const h0 = 0.164 + ((k * 2 + i) % 3) * 0.075;
      const c = ['#ce9b63', '#b88858', '#e7be89', '#b77b4f'][(k * 3 + i) % 4];
      m.box(x, h + 0.019 + h0 / 2, 0.012, w, h0, d, c);
      m.box(x, h + h0 + 0.02, 0.013, 0.062, 0.007, d + 0.017, '#e8be64');
      m.box(x, h + h0 / 2 + 0.019, 0.018 + d / 2, 0.064, h0, 0.009, '#deb659');
      m.box(x + 0.063, h + h0 / 2 + 0.02, 0.024 + d / 2, 0.134, 0.089, 0.01, cream);
      for (let j = 0; j < 8; j++)
        m.box(x + 0.021 + j * 0.011, h + h0 / 2 + 0.045, 0.031 + d / 2, 0.005, 0.029, 0.004, dark);
    }
    craft.sign(g, 0, h, 0.354, 1.673, 0.036, '  ' + (i + 1) + '排     左区     |     右区   ', cream, mint);
  }
  block(g, 0, 2.135, -0.086, 1.976, 0.334, 0.552, mint, 0.021);
  craft.sign(g, 0, 2.136, 0.196, 1.792, 0.257, '快递代收 · 凭码取件', cream, mint, false, null, true);
  block(g, 0, 1.953, 0, 1.917, 0.049, 0.701, '#cfdbd4');
  // 取件说明朝向入口，柜体背面采用包裹图示与分栏维护板。
  const side = group(g, 0.946, 1.395, 0, Math.PI / 2),
    back = group(g, 0, 0, -0.361, Math.PI);
  block(side, 0, 0, 0, 0.674, 1.08, 0.036, mint, 0.012);
  craft.sign(side, 0, 0, 0.021, 0.578, 0.961, '快递代收', cream, mint, true);
  for (const u of [-0.45, 0.45]) {
    block(back, u, 1.08, 0, 0.852, 1.446, 0.041, '#456261', 0.012);
    for (let j = 0; j < 6; j++) block(back, u, 0.47 + j * 0.051, 0.026, 0.751, 0.022, 0.026, '#223e3e');
    block(back, u, 1.284, 0.025, 0.741, 0.718, 0.011, cream);
    block(back, u, 1.297, 0.035, 0.457, 0.319, 0.018, '#c28747');
    block(back, u, 1.297, 0.044, 0.081, 0.324, 0.019, '#fdcc62');
    block(back, u + 0.117, 1.272, 0.052, 0.142, 0.084, 0.014, cream);
  }
  craft.sign(back, 0, 2.14, 0.007, 1.803, 0.251, '社区取件点', cream, mint);
  shade(g, 0, 0.005, 0, 2.646, 1.446, 0.564);
  // 平面广告和立体货物取相同文字与颜色，让沿街玻璃在反向观察时仍有可识别的门店特征。
  for (const [i, name] of ['每日鲜果', '早餐到店', '醇香豆浆'].entries()) {
    const x = -2.107 + i * 1.269;
    block(right, x, 1.912, 0.097, 1.016, 1.369, 0.054, dark);
    craft.sign(
      right,
      x,
      1.912,
      0.126,
      0.954,
      1.3,
      name,
      cream,
      ['#c37035', mint, '#784c32'][i],
      false,
      (c, w, h) => {
        c.fillStyle = cream;
        c.font = 'bold ' + w * 0.119 + 'px sans-serif';
        c.textAlign = 'center';
        c.fillText(name, w / 2, h * 0.172, w * 0.894);
        c.fillRect(w * 0.09, h * 0.21, w * 0.82, h * 0.007);
        c.beginPath();
        c.arc(w * 0.5, h * 0.519, w * 0.312, 0, Math.PI * 2);
        c.fill();
        if (i === 0) {
          for (let j = 0; j < 3; j++) {
            c.fillStyle = ['#d58925', '#daa538', '#ffb54c'][j];
            c.beginPath();
            c.arc(w * (0.432 + 0.15 * (j % 2)), h * (0.46 + 0.105 * (j >> 1)), w * 0.118, 0, Math.PI * 2);
            c.fill();
          }
        } else if (i === 1) {
          c.fillStyle = '#d9a266';
          c.beginPath();
          c.ellipse(w * 0.5, h * 0.548, w * 0.203, w * 0.129, 0, 0, Math.PI * 2);
          c.fill();
          for (let j = -3; j <= 3; j++) {
            c.fillStyle = '#efc987';
            c.beginPath();
            c.ellipse(w * (0.5 + j * 0.038), h * 0.489, w * 0.059, w * 0.095, j * 0.179, 0, Math.PI * 2);
            c.fill();
          }
          c.fillStyle = '#c88838';
          c.beginPath();
          c.ellipse(w * 0.5, h * 0.437, w * 0.059, w * 0.027, 0, 0, Math.PI * 2);
          c.fill();
        } else {
          c.fillStyle = '#935639';
          c.fillRect(w * 0.34, h * 0.42, w * 0.314, h * 0.207);
          c.fillStyle = cream;
          c.fillRect(w * 0.382, h * 0.493, w * 0.23, h * 0.043);
          c.fillStyle = '#513933';
          c.fillRect(w * 0.31, h * 0.391, w * 0.383, h * 0.034);
        }
        c.fillStyle = cream;
        c.font = 'bold ' + w * 0.076 + 'px sans-serif';
        c.fillText('朝夕便利', w / 2, h * 0.894);
      },
    );
  }
}

// 灯位对应三条通道，实体灯条固定在剖面墙顶，环绕时不会悬在货架前。
function fittings(ctx) {
  const { kit, craft, back, left, right, front, lights, plants, fixed, d } = ctx;
  const { block, bulb, ink } = kit;
  for (const wall of [left, right]) {
    block(wall, 0, 2.879, 0.098, d - 0.152, 0.129, 0.069, mint);
    block(wall, 0, 2.775, 0.092, d - 0.15, 0.064, 0.065, ice);
    block(wall, 0, 3.009, 0.206, d - 0.227, 0.112, 0.282, '#667776', 0.011);
    block(wall, 0, 2.959, 0.312, d - 0.247, 0.037, 0.1, bulb, 0.012);
  }
  block(back, 0, 2.788, 0.099, 12.475, 0.547, 0.061, mint);
  block(back, 0, 2.489, 0.115, 12.412, 0.055, 0.082, ice);
  for (const s of [-1, 1]) block(back, s * 4.549, 2.797, 0.131, 3.106, 0.021, 0.023, cream);
  craft.sign(back, 0, 2.792, 0.165, 5.273, 0.421, '朝夕便利  ·  街坊好邻居', cream, mint, false, null, true);
  craft.sign(front, -3.037, 2.825, 0.091, 1.725, 0.26, '欢迎下次光临', cream, mint, false, null, true);
  for (const s of [-1, 1]) {
    // 自动门处于打开状态，内外两套门框和推拉导轨只占开口两侧。
    const x = -3.017 + s * 1.277;
    block(front, x, 1.201, 0.103, 0.827, 2.392, 0.02, craft.panel);
    for (const dx of [-0.42, 0.42]) block(front, x + dx, 1.201, 0.11, 0.03, 2.414, 0.034, ink);
    block(front, x, 1.022, 0.132, 0.821, 0.081, 0.032, mint);
  }
  block(front, 0, 2.828, 0.084, 3.474, 0.494, 0.052, mint);
  craft.sign(front, 0, 2.828, 0.112, 3.311, 0.392, '朝夕便利  ·  全天营业', cream, mint, false, null, true);
  block(front, -3.017, 2.432, 0.107, 3.644, 0.108, 0.137, ink);
  for (const x of [-1.048, 1.193, 3.572]) {
    lights.lightAt(x, 2.637, -0.193, '#eefffb', 4.893, 4.123);
  }
  lights.lightAt(2.22, 2.854, 2.485, '#fff1db', 4.813, 4.081);
  plants.plant(fixed, 5.707, 0, 3.904, 0.739);
}

// 所有零售陈列和设备都在独立场景中初始化，不写入住宅布置和插件全局设置。
export function convenienceStore(ctx) {
  const goods = productRange(ctx);
  chillers(ctx, goods);
  gondolas(ctx, goods);
  produceAndIce(ctx);
  checkout(ctx, goods);
  baskets(ctx);
  services(ctx);
  fittings(ctx);
  // 店外同一面立牌突出豆浆和门店标记，玻璃门另一侧留给进店的购物篮。
  streetDisplay(ctx, false, (c, w, h) => {
    c.textAlign = 'center';
    c.font = 'bold ' + w * 0.143 + 'px sans-serif';
    c.fillStyle = cream;
    c.fillText('早餐搭档', w / 2, h * 0.188, w * 0.916);
    c.beginPath();
    c.arc(w * 0.5, h * 0.476, w * 0.291, 0, 2 * Math.PI);
    c.fill();
    c.fillStyle = '#cf925e';
    c.fillRect(w * 0.371, h * 0.384, w * 0.26, h * 0.229);
    c.fillStyle = dark;
    c.fillRect(w * 0.336, h * 0.352, w * 0.331, h * 0.039);
    c.fillStyle = cream;
    c.font = 'bold ' + w * 0.124 + 'px sans-serif';
    c.fillText('鲜豆浆  3元', w / 2, h * 0.858, w * 0.877);
  });
}
