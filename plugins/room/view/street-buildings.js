import { random } from './materials.js';
import { scenery } from './scenery.js';
import { skylineLots } from './street-layout.js';

const iron = '#37434b',
  steel = '#829299',
  cream = '#ebd7b7',
  oak = '#986449',
  leaf = '#558064',
  brass = '#ba905b';
// 原创街铺名称和招牌颜色。橱窗里的业态与招牌对应，清晰区分邻铺和当前可进入的店面。
const stores = [
  ['花间集 · 鲜花', '#326e59', 'flowers'],
  ['栖木咖啡', '#75513e', 'coffee'],
  ['一页书店', '#2e5268', 'books'],
  ['橘子面包房', '#b56436', 'bread'],
  ['春日果铺', '#57854e', 'fruit'],
  ['花笺照相馆', '#5d6377', 'photo'],
  ['南巷茶室', '#44665e', 'tea'],
  ['蓝调唱片', '#455477', 'records'],
  ['小满烘焙', '#ad6642', 'bread'],
  ['山野花房', '#497269', 'flowers'],
  ['晴空书屋', '#77544c', 'books'],
  ['拾光咖啡', '#68463a', 'coffee'],
  ['海盐吐司', '#bc7756', 'bread'],
  ['白露茶行', '#546b54', 'tea'],
  ['江湾影社', '#344454', 'photo'],
  ['一隅花店', '#7b595a', 'flowers'],
  ['杏林果子', '#888047', 'fruit'],
  ['森屿咖啡', '#42534d', 'coffee'],
  ['麦田点心局', '#a55239', 'bread'],
  ['听潮音像', '#334e66', 'records'],
  ['风铃花坊', '#65794d', 'flowers'],
  ['晚晴书局', '#45596d', 'books'],
  ['桂花乌龙', '#867456', 'tea'],
  ['岛上果园', '#558562', 'fruit'],
  ['松间咖啡', '#557165', 'coffee'],
  ['山海摄影', '#4c5a70', 'photo'],
  ['金穗西点', '#b3854a', 'bread'],
  ['月亮唱片', '#65486d', 'records'],
  ['晴川花艺', '#71605d', 'flowers'],
  ['半日书房', '#445973', 'books'],
  ['巷口水果', '#62834f', 'fruit'],
  ['青瓦茶社', '#426a6c', 'tea'],
  ['栗子面包', '#986039', 'bread'],
  ['湾里书店', '#485763', 'books'],
  ['漾漾咖啡', '#764d47', 'coffee'],
  ['岸边花屋', '#377967', 'flowers'],
];
const walls = ['#cec3ac', '#a68164', '#d2b592', '#899b98', '#b5afa4', '#b09983', '#bfb3a3', '#b88b72'];
const bright = ['#dc8557', '#4a8b82', '#ffc878', '#6d99ac', '#ddba8c', '#e8ac93', '#749563'];

// 盆器、分层叶簇和花心，集中放在外檐以内。
function planter(m, x, y, z, size, bloom = false) {
  const h = 0.391 * size;
  m.can(x, y + h * 0.5, z, size * 0.177, h, '#925a3f', 1.32);
  m.can(x, y + h, z, size * 0.241, 0.061 * size, '#c8865f');
  m.can(x, y + h + 0.031 * size, z, size * 0.209, 0.01, '#534034');
  for (let j = 0; j < 9; j++) {
    const a = j * 2.4,
      r = size * (j % 2 ? 0.165 : 0.096),
      dx = Math.cos(a) * r,
      dz = Math.sin(a) * r;
    const height = y + h + size * (0.147 + 0.133 * (j % 3));
    m.beam([x, y + h, z], [x + dx, height, z + dz], 0.017 * size, '#467145');
    m.orb(x + dx, height, z + dz, 0.124 * size, 0.138 * size, 0.124 * size, j % 2 ? leaf : '#83a352');
    if (bloom && j % 2)
      m.orb(
        x + dx,
        height + size * 0.117,
        z + dz,
        0.068 * size,
        0.074 * size,
        0.068 * size,
        j % 3 ? '#ed9587' : '#f3c168',
      );
  }
}

// 咖啡馆里是一整面吧台，意式机、磨豆机和瓷杯上方悬挂两盏暖色吊灯。
function espressoBar(m, x, w) {
  const g = m.at(x, 0, 0);
  g.box(0, 0.534, 0.18, w, 0.776, 0.31, '#554137');
  for (let i = -4; i <= 4; i++) g.box(i * w * 0.102, 0.546, 0.34, 0.041, 0.619, 0.027, oak);
  g.box(0, 0.952, 0.207, w, 0.088, 0.37, cream);
  const machine = g.at(-w * 0.19, 1, 0.241);
  machine.box(0, 0.202, 0, 0.628, 0.407, 0.237, iron);
  machine.box(0, 0.314, 0.127, 0.646, 0.172, 0.076, '#ae6555', m.silk);
  machine.box(0, 0.049, 0.102, 0.642, 0.069, 0.187, steel);
  for (const s of [-1, 1]) {
    machine.can(0.145 * s, 0.21, 0.14, 0.036, 0.09, steel);
    machine.can(0.145 * s, 0.128, 0.143, 0.069, 0.093, cream, 1.1);
    machine.orb(0.16 * s, 0.318, 0.171, 0.046, 0.046, 0.011, '#f3c87e', m.lamp);
    const a = s * w * 0.307;
    g.can(a, 1.899, 0.199, 0.012, 0.354, iron);
    g.can(a, 1.742, 0.199, 0.127, 0.14, brass, 0.438);
    g.orb(a, 1.659, 0.199, 0.059, 0.05, 0.059, '#ffde8c', m.lamp);
  }
  g.can(w * 0.133, 1.146, 0.205, 0.082, 0.298, iron);
  g.can(w * 0.133, 1.362, 0.205, 0.068, 0.137, '#532d25', 1.484);
  for (let k = 0; k < 3; k++) g.can(w * 0.302, 1.052 + k * 0.073, 0.214, 0.083, 0.096, cream, 1.19);
}

// 照相馆的样片用有厚度的相框和留白装裱，陈列台上放置两台带镜头的相机。
function photoWindow(m, x, w) {
  const g = m.at(x, 0, 0);
  g.box(0, 0.747, 0.197, w, 0.084, 0.281, oak);
  for (const s of [-1, 1]) {
    const photo = g.at(w * s * 0.235, 1.553, 0.082);
    photo.box(0, 0, 0, w * 0.415, 0.644, 0.036, iron);
    photo.box(0, 0, 0.026, w * 0.39, 0.588, 0.024, cream);
    photo.box(0, 0, 0.045, w * 0.35, 0.514, 0.02, s > 0 ? '#626487' : '#76a6aa');
    photo.box(0, -0.156, 0.057, w * 0.35, 0.21, 0.019, s > 0 ? '#33345d' : '#305f68');
    photo.orb(s * 0.082, 0.069, 0.076, 0.091, 0.091, 0.022, '#f9b66a');
    for (let j = -1; j <= 1; j++)
      photo.box(j * w * 0.086, -0.04, 0.083, 0.065, 0.189 + j * s * 0.07, 0.024, iron);
    const camera = g.at(s * w * 0.196, 0.909, 0.197);
    camera.box(0, 0, 0, 0.337, 0.21, 0.176, s > 0 ? iron : steel, m.silk);
    camera.box(0.013, 0.126, 0, 0.154, 0.057, 0.104, steel);
    camera.beam([0.024, 0, 0.049], [0.024, 0, 0.156], 0.087, '#21232c');
    camera.beam([0.024, 0, 0.156], [0.024, 0, 0.168], 0.063, '#576f8b', m.silk);
  }
}

// 花架前低后高，门外花桶与悬垂植物留在檐下，给人行道和路树留出净空。
function flowerStall(m, x, w) {
  const g = m.at(x, 0, 0);
  for (const s of [-1, 1]) {
    const dx = s * w * 0.308;
    for (const k of [-1, 1]) g.beam([dx, 2.011, 0.248], [dx + 0.128 * k, 1.471, 0.248], 0.009, iron);
    planter(g, dx, 1.307, 0.243, 0.534, true);
  }
  g.box(0, 0.602, 0.187, w, 0.542, 0.323, oak);
  g.box(0, 0.882, 0.19, w + 0.038, 0.051, 0.338, cream);
  g.box(0, 0.192, 0.469, w - 0.203, 0.381, 0.304, '#815a40');
  for (let j = 0; j < 5; j++) {
    const dx = (j - 2) * w * 0.169;
    planter(g, dx, 0.91, 0.186, 0.472 + (j % 2) * 0.156, true);
    planter(g, dx, 0.389, 0.491, 0.604 - (j % 2) * 0.078, true);
  }
}

// 织物雨篷、金属挑檐和茶社木格由商铺类型决定，招牌保留独立的色彩和厚度。
function awning(m, type, accent, span) {
  if (['records', 'books', 'photo'].includes(type)) {
    m.box(0, 2.182, 0.648, span - 0.016, 0.096, 0.726, iron, m.silk);
    m.box(0, 2.126, 0.937, span - 0.087, 0.049, 0.062, brass, m.silk);
    for (const k of [-1, 0, 1]) {
      m.can(k * span * 0.31, 2.082, 0.69, 0.064, 0.074, '#ffe1b4', 1, m.lamp, false);
      m.beam([k * span * 0.381, 2.378, 0.431], [k * span * 0.381, 2.213, 0.936], 0.018, steel);
    }
  } else if (type === 'tea') {
    m.box(0, 2.196, 0.611, span, 0.116, 0.749, '#4d3227');
    for (let i = 0; i < 18; i++) m.box(((i + 0.5) / 18 - 0.5) * span, 2.147, 0.66, 0.074, 0.098, 0.806, oak);
    for (const s of [-1, 1]) {
      m.can(s * span * 0.386, 1.724, 0.682, 0.134, 0.514, '#f8b96e', 0.91, m.lamp, false);
      for (const y of [1.441, 1.997]) m.can(s * span * 0.386, y, 0.682, 0.142, 0.044, iron);
    }
  } else {
    const strips = Math.ceil(span / 0.316),
      striped = type === 'bread' || type === 'fruit';
    for (let j = 0; j < strips; j++) {
      const x = ((j + 0.5) / strips - 0.5) * span,
        tone = j % 2 || !striped ? accent : '#f1d49d';
      m.tilt(x, 2.205, 0.64, span / strips, 0.063, 0.695, tone, 0.24);
      m.box(x, 2.087, 0.968, span / strips, 0.131, 0.043, tone);
      if (!striped) m.orb(x, 2.033, 0.967, (span / strips) * 0.508, 0.081, 0.023, tone);
    }
    if (!striped) m.box(0, 2.072, 0.991, span, 0.025, 0.008, cream);
  }
}

// 树池只放在对街空置的标牌位，收窄两侧枝叶，不占用行车道或相邻橱窗。
function streetTree(m, seed) {
  m.box(0, 0.029, 0, 0.849, 0.074, 0.746, iron);
  for (let j = -4; j <= 4; j++) m.box(j * 0.086, 0.078, 0, 0.039, 0.023, 0.666, steel);
  m.can(0, 1.349, 0, 0.102, 2.674, '#745344', 0.72);
  const colors = seed % 3 ? ['#375d4b', '#4e7f52', '#7d974a'] : ['#a75c3a', '#c68a38', '#e1a548'];
  for (let k = 0; k < 7; k++) {
    const a = k * 2.394,
      dx = Math.sin(a) * 0.389,
      dz = Math.cos(a) * 0.204,
      y = 2.837 + (k % 3) * 0.334;
    m.beam([0, 1.378, 0], [dx, y, dz], 0.041, '#745344');
    m.orb(dx, y, dz, 0.48, 0.535, 0.381, colors[k % 3]);
    m.orb(dx * 1.4, y + 0.209, dz * 1.23, 0.269, 0.327, 0.236, colors[(k + 1) % 3]);
  }
  m.orb(0, 3.735, 0, 0.527, 0.456, 0.427, colors[1]);
}

// 橱窗有不同进深，书脊、面包盘、花桶、咖啡豆罐和唱片可从侧面看到。
function display(m, type, x, span) {
  m.box(x, 1.112, 0.022, span, 1.997, 0.026, '#a0c3ba', m.panes, false);
  if (type === 'flowers') flowerStall(m, x, span);
  else if (type === 'coffee') espressoBar(m, x, span);
  else if (type === 'photo') photoWindow(m, x, span);
  else
    for (let row = 0; row < 3; row++) {
      const h = 0.456 + row * 0.508;
      m.box(x, h, 0.177, span, 0.059, 0.303, oak);
      if (type === 'books' || type === 'records') {
        const count = Math.floor(span / (type === 'books' ? 0.107 : 0.346));
        for (let j = 0; j < count; j++) {
          const w = span / count,
            dx = x + ((j + 0.5) / count - 0.5) * span;
          const h0 = type === 'books' ? 0.266 + (j % 5) * 0.03 : 0.337;
          m.box(dx, h + 0.03 + h0 * 0.5, 0.211, w - 0.015, h0, 0.155, bright[(j + row * 3) % 7]);
          if (type === 'records') m.orb(dx, h + 0.207, 0.295, 0.118, 0.119, 0.009, iron);
          else m.box(dx, h + 0.109, 0.291, w - 0.027, 0.026, 0.012, cream);
        }
      } else if (type === 'fruit' || type === 'bread') {
        const n = Math.floor(span / 0.247);
        for (let j = 0; j < n; j++) {
          const dx = x + ((j + 0.5) / n - 0.5) * span;
          const c = type === 'fruit' ? ['#cb5841', '#edb744', '#72a055'][row] : row % 2 ? '#ac6843' : '#e3a459';
          m.orb(dx, h + 0.147, 0.196, 0.112, row === 1 ? 0.082 : 0.11, 0.113, c);
          if (type === 'bread') m.box(dx, h + 0.21, 0.26, 0.021, 0.034, 0.06, cream, undefined, false, 0.361);
        }
      } else {
        const n = Math.floor(span / 0.243);
        for (let j = 0; j < n; j++) {
          const dx = x + ((j + 0.5) / n - 0.5) * span;
          m.can(dx, h + 0.186, 0.21, 0.093, 0.318, bright[(row + 2 * j) % 7]);
          m.can(dx, h + 0.337, 0.21, 0.103, 0.048, iron);
          m.box(dx, h + 0.182, 0.306, 0.086, 0.101, 0.014, cream);
        }
      }
    }
  for (const s of [-1, 1]) m.box(x + s * span * 0.492, 1.101, 0.343, 0.051, 2.07, 0.079, iron);
  m.box(x, 1.998, 0.343, span, 0.063, 0.081, iron);
}

// 立面局部朝向正 Z。每家店有门把、门框、分格窗、织物雨篷和自发光灯箱。
function shop(ctx, g, m, span, store, warm) {
  const [title, accent, type] = store;
  const w = span / 2;
  m.box(0, 1.358, 0.008, span, 2.716, 0.019, '#3e4d52');
  m.box(0, 0.166, 0.169, span, 0.322, 0.338, '#7b6554');
  const door = -w + 0.806;
  m.box(door, 1.059, 0.197, 1.108, 2.118, 0.154, '#4b6164');
  m.box(door, 1.161, 0.279, 0.936, 1.719, 0.034, '#88a1a1', m.panes, false);
  for (const s of [-1, 1]) m.box(door + s * 0.53, 1.058, 0.263, 0.073, 2.162, 0.091, iron);
  for (const y of [0.364, 1.067, 2.056]) m.box(door, y, 0.309, 1.064, 0.064, 0.043, iron);
  m.box(door + 0.387, 1.1, 0.343, 0.039, 0.421, 0.068, brass, m.silk);
  const pane = span - 1.736;
  display(m, type, 0.638, pane);
  for (const s of [-1, 1]) {
    m.box(s * (w - 0.087), 1.451, 0.215, 0.16, 2.891, 0.481, '#6b594e');
    m.box(s * (w - 0.079), 1.954, 0.538, 0.134, 0.356, 0.145, '#ffd793', m.lamp, false);
    m.box(s * (w - 0.079), 2.163, 0.527, 0.178, 0.082, 0.182, iron);
  }
  m.box(0, 2.609, 0.24, span - 0.031, 0.641, 0.437, accent);
  m.box(0, 2.962, 0.208, span + 0.015, 0.082, 0.523, iron);
  ctx.craft.sign(g, 0, 2.63, 0.461, span - 0.427, 0.511, title, '#ffebbe', accent, false, null, true);
  awning(m, type, accent, span);
  m.box(0, 2.106, 0.375, span * 0.893, 0.038, 0.066, '#ffdb8e', m.lamp, false);
  for (const dx of [-w + 0.176, w - 0.165]) planter(m, dx, 0.012, 0.805, 0.767, type === 'flowers');
  warm.add(g, 0, 0.014, 1.206, span * 1.28, 2.243);
}

// 住宅层区分石材窗楣、玻璃凹槽、纱帘与小阳台。坐落在地面商铺上方。
function upper(m, span, levels, seed) {
  const n = Math.max(2, Math.round(span / 2.41)),
    pitch = span / n;
  for (let j = 0; j < levels; j++) {
    const y = 4.362 + j * 2.657;
    m.box(0, y - 1.212, 0.085, span + 0.038, 0.114, 0.214, cream);
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n - 0.5) * span,
        w = pitch * 0.7,
        on = (i * 5 + j * 7 + seed) % 10 < 5;
      m.box(x, y, 0.049, w + 0.133, 1.734, 0.131, '#46535c');
      m.box(x, y, 0.119, w, 1.588, 0.027, on ? '#f3d9ac' : '#70909e', on ? m.panes : m.silk, false);
      m.box(x, y + 0.388, 0.151, w, 0.044, 0.062, iron);
      m.box(x, y, 0.147, 0.036, 1.597, 0.071, iron);
      m.box(x, y - 0.862, 0.14, w + 0.267, 0.098, 0.39, cream);
      if (on) m.box(x - w * 0.358, y - 0.216, 0.138, w * 0.165, 1.084, 0.019, '#dbbca2');
      if (j === 0 && (seed + i) % 3 === 0) {
        m.box(x, y - 0.927, 0.41, w + 0.272, 0.11, 0.761, iron);
        m.box(x, y - 0.154, 0.751, w + 0.232, 0.052, 0.064, iron);
        for (let k = -3; k <= 3; k++) m.box(x + (k * w) / 6, y - 0.541, 0.751, 0.028, 0.743, 0.031, iron);
        planter(m, x + 0.294, y - 0.861, 0.427, 0.668);
      } else if ((i + seed + 3 * j) % 5 === 0) {
        m.box(x, y - 0.514, 0.329, 0.733, 0.417, 0.423, '#cbcbc0');
        for (let k = -2; k <= 2; k++) m.box(x + 0.094, y - 0.52 + k * 0.055, 0.546, 0.414, 0.02, 0.021, steel);
      }
    }
  }
}

// 一根灯杆带底座、灯臂和双层灯罩，柱体全部退至步行区。
function streetlight(g, m, warm, x, z) {
  m.can(x, 1.68, z, 0.058, 3.36, iron, 0.637);
  m.can(x, 0.141, z, 0.114, 0.282, iron, 0.741);
  m.beam([x, 3.203, z], [x, 3.562, z + 0.483], 0.039, iron);
  m.box(x, 3.552, z + 0.472, 0.296, 0.127, 0.426, iron);
  m.box(x, 3.477, z + 0.486, 0.238, 0.038, 0.325, '#ffda8d', m.lamp, false);
  warm.add(g, x, 0.023, z - 0.332, 2.464, 2.537);
}

// 四个街角和四排对街店面。转角楼两侧都开窗，楼顶机房、排水管及栏杆有实际高度。
export function parade(ctx, lot, row, m, index, ramen, warm) {
  const { span: w, depth, corner, sx, sz } = lot,
    d = depth - 4.152;
  // 同一街区每次回访都保留原楼高、檐口与窗格图案。远端高层和滨水低层有不同的天际线。
  const identity = ctx.seed ?? 0;
  const style = (identity + index * 3) % 7;
  const low = ctx.spec?.water || ctx.id === 'central' || ctx.id === 'sakura';
  const levels = identity ? (low ? 1 + (style % 2) : 1 + (style % 3)) : [2, 1, 2, 1, 1, 2, 1, 2][index];
  const height = 3.114 + 2.657 * levels;
  m.box(0, height * 0.5, 0, w, height, d, walls[(index + (ctx.seed ?? (ramen ? 1 : 3))) % 8]);
  m.box(0, height + 0.064, 0, w + 0.234, 0.141, d + 0.239, cream);
  m.box(0, height + 0.161, 0, w - 0.206, 0.057, d - 0.206, '#7b8682');
  for (const s of [-1, 1]) {
    m.box(0, height + 0.301, s * (d * 0.5 - 0.076), w, 0.359, 0.167, steel);
    m.box(s * (w * 0.5 - 0.076), height + 0.301, 0, 0.167, 0.359, d, steel);
  }
  m.box(-1.174, height + 0.772, -1.035, 2.917, 1.174, 2.339, '#adb3ae');
  m.box(-1.174, height + 1.379, -1.035, 3.079, 0.167, 2.497, steel);
  for (let i = 0; i < 3; i++) {
    m.box(1.572, height + 0.451, -1.788 + i * 1.558, 1.448, 0.597, 1.218, '#c0beae');
    m.can(1.572, height + 0.762, -1.788 + i * 1.558, 0.538, 0.048, iron);
    for (let j = -3; j <= 3; j++)
      m.box(1.572, height + 0.795, -1.788 + i * 1.558 + j * 0.134, 0.683, 0.02, 0.028, steel);
  }
  // 各个新地块面对不同的沿街商家，使用稳定种子以便回访时保持原貌。
  const offset = ctx.seed ? ctx.seed % stores.length : ramen ? 0 : 13;
  // 四个朝向分别设置商铺与住宅窗。只有面向店门和路口的铺面使用独立字号。
  for (let k = 0; k < 4; k++) {
    const yaw = k * Math.PI * 0.5,
      side = k % 2 === 0 ? w : d,
      reach = k % 2 === 0 ? d : w;
    const facade = m.at(0, 0, 0, yaw).at(0, 0, reach * 0.5);
    const main = k === 0 || (corner && k === (sx * sz > 0 ? 1 : 3));
    upper(facade, side, levels, index + k + (identity % 113));
    for (const s of [-1, 1]) {
      facade.can(s * (side / 2 - 0.084), height * 0.504, 0.121, 0.044, height, steel);
      for (let j = 0; j < 4; j++)
        facade.can(s * (side / 2 - 0.084), 0.347 + 1.505 * j, 0.121, 0.065, 0.067, iron);
    }
    if (!main) {
      for (let j = -1; j <= 1; j++) {
        facade.box(j * side * 0.304, 1.436, 0.054, side * 0.241, 2.152, 0.132, iron);
        facade.box(
          j * side * 0.304,
          1.429,
          0.132,
          side * 0.215,
          1.923,
          0.058,
          '#688490',
          j ? m.silk : m.panes,
          false,
        );
        facade.box(j * side * 0.304, 1.447, 0.157, 0.059, 2.034, 0.032, iron);
        facade.box(j * side * 0.304, 0.367, 0.156, side * 0.23, 0.23, 0.316, cream);
      }
      continue;
    }
    // 不同年代的檐口分别使用陶土砖皮、拱肩或金属遮阳格栅。
    if (identity) {
      const trim = style < 2 ? '#995944' : style < 4 ? '#49756e' : '#4c5263';
      facade.box(0, height - 0.212, 0.17, side + 0.04, 0.196, 0.289, trim);
      if (style % 3 === 0) {
        for (const e of [-1, 1])
          for (let j = 0; j < 2; j++)
            facade.box(e * (side / 2 - 0.115 - j * 0.149), height / 2, 0.113, 0.071, height, 0.254, trim);
      } else if (style % 3 === 1) {
        for (let j = 0; j < levels; j++)
          for (let n = 0; n < 3; n++)
            facade.box(0, 5.317 + 2.657 * j + 0.073 * n, 0.331, side, 0.049, 0.518, trim);
      } else {
        for (let j = 0; j < levels; j++) {
          const y = 3.198 + 2.657 * j;
          facade.box(0, y, 0.193, side, 0.059, 0.409, trim);
          for (let k = -3; k <= 3; k++) facade.box((k * side) / 7, y + 0.164, 0.164, 0.113, 0.366, 0.287, cream);
        }
      }
    }
    // 正面和转角各自占一排铺位，同一条街不会出现相邻重名的招牌。
    const section = k === 0 ? index : 8 + (sx > 0 ? 2 : 0) + (sz > 0 ? 1 : 0);
    const facadeGroup = ctx.kit.group(row, 0, 0, 0, yaw);
    const sections = side < 10 ? 2 : 3;
    for (let j = 0; j < sections; j++) {
      const x = ((j + 0.5) / sections - 0.5) * (side - 0.184),
        span = (side - 0.236) / sections;
      const g = ctx.kit.group(facadeGroup, x, 0, reach * 0.5);
      shop(ctx, g, facade.at(x, 0, 0), span, stores[(offset + section * 3 + j) % stores.length], warm);
    }
    streetlight(facadeGroup, facade.at(0, 0, -reach / 2), warm, -side * 0.348, reach * 0.5 + 1.327);
    if (section % 3 === 0 || section === 7) {
      streetTree(facade.at(side * 0.295, 0, 1.434), section);
      continue;
    }
    const sign = facade.at(side * 0.341, 0, 1.532);
    sign.can(0, 0.928, 0, 0.038, 1.847, iron);
    sign.box(0, 1.862, 0, 0.787, 0.373, 0.071, '#175965');
    sign.box(0, 1.851, 0.041, 0.423, 0.039, 0.019, cream);
    sign.box(0, 1.764, 0.041, 0.321, 0.029, 0.018, cream);
    for (let j = -1; j <= 1; j++) sign.can(-0.218 + j * 0.531, 0.293, 0.181, 0.046, 0.586, iron);
  }
}

// 第二、三排楼随实际街口组合成不同的天际线。建筑沿外侧横街退让，低角度看不到大平面的边缘。
export function skylineDistrict(ctx, plan) {
  const { world, kit } = ctx;
  const rng = random(19792 + (ctx.seed ?? 0));
  const groups = [];
  for (let side = 0; side < 4; side++) {
    const yaw = (side * Math.PI) / 2;
    const group = kit.group(world, 0, -0.219, 0, yaw);
    const m = scenery(group);
    for (let ring = 0; ring < 3; ring++) {
      const lots = skylineLots(plan, side, ring);
      for (const [j, { center, width: w, distance }] of lots.entries()) {
        const x = center + (rng() - 0.5) * 0.137,
          z = -distance + rng() * 2.634;
        const floors = 2 + ring * 2 + Math.floor(rng() * (3 + ring * 2 + (ctx.seed && !ctx.spec?.water ? 1 : 0)));
        const d = 6.518 + rng() * 1.442,
          height = 2.85 * floors + 0.761;
        const b = m.at(x, 0, z);
        const tint = walls[Math.floor(rng() * walls.length)];
        b.box(0, height / 2, 0, w, height, d, tint, m.neutral, false);
        b.box(0, 0.207, 0, w + 0.419, 0.416, d + 0.936, steel, m.neutral, false);
        b.box(0, height, 0, w + 0.212, 0.284, d + 0.176, iron, m.neutral, false);
        b.box(w * 0.12, height + 0.541, 0, 2.416, 0.997, 2.347, steel, m.neutral, false);
        for (const dir of [0, -1, 1]) {
          const front = b.at(0, 0, 0, (dir * Math.PI) / 2);
          const width = dir ? d : w,
            depth = dir ? w : d;
          for (let i = 0; i < floors; i++) {
            const y = 1.713 + i * 2.85;
            front.box(0, y, depth * 0.5, width * 0.92, 1.977, 0.077, '#3b5165', m.silk, false);
            for (let f = -1; f <= 1; f++) {
              const on = rng() < 0.387;
              front.box(
                f * width * 0.291,
                y,
                depth * 0.5 + 0.046,
                width * 0.274,
                1.787,
                0.049,
                on ? '#fce9c2' : '#527088',
                on ? m.panes : m.silk,
                false,
              );
            }
          }
        }
        if ((j + side + ring) % 3 === 0) {
          b.can(-0.941, height + 1.883, 0.114, 0.052, 3.894, iron, 1, m.neutral, false);
          b.orb(-0.941, height + 3.852, 0.114, 0.123, 0.141, 0.122, '#e1473a', m.lamp, false);
        }
      }
    }
    m.complete();
    groups.push({ m, group, x: -Math.sin(yaw), z: -Math.cos(yaw) });
  }
  // 摄像机伸到街对面时舍去相机后方的整排外圈楼，避免视线穿过外墙。
  function update(camera, target) {
    const dx = camera.position.x - target.x,
      dz = camera.position.z - target.z;
    for (const row of groups) row.group.visible = dx * row.x + dz * row.z < Math.hypot(dx, dz) * 0.16;
  }
  // 日夜窗光在同一处更新。
  function set(time) {
    for (const row of groups) row.m.setTime(time);
  }
  return { update, set };
}
