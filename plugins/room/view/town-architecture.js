import * as T from './vendor/three.module.min.js';
import { texture } from './materials.js';
import { destinations } from './urban-plan.js';
import { extraBuildings } from './city/facades.js';

const sand = '#e9dcc8',
  frame = '#3c4c5b',
  gold = '#edb669',
  hot = '#ffe4a7',
  ink = '#323b49';
const roofs = ['#9f6453', '#577776', '#516689', '#997765', '#496069', '#bb7e67', '#76676a'];

// 日间是有天光的玻璃，傍晚和夜间部分住户亮灯。窗格按固定种子排布。
function windows(mini, g, width, depth, levels, h, offset, seed, glass = false) {
  const rows = Math.max(1, Math.floor(width / 0.482));
  const w = width / rows;
  for (let row = 0; row < levels; row++) {
    const y = offset + h * (row + 0.525);
    for (let i = 0; i < rows; i++) {
      const x = w * (i + 0.5) - width / 2;
      const on = (13 * i + 7 * row + seed * 11) % 17 < 6;
      const color = glass ? (row % 3 ? '#81adbb' : '#77a0b3') : i % 2 ? '#6f8799' : '#5e7487';
      g.box(
        x,
        y,
        depth / 2 + 0.006,
        w * (glass ? 0.918 : 0.684),
        h * (glass ? 0.829 : 0.562),
        0.035,
        on ? '#e1eef3' : color,
        on ? mini.panes : mini.silk,
        false,
      );
      if (!glass) g.box(x, y - 0.161, depth / 2 + 0.026, w * 0.762, 0.037, 0.073, sand, mini.neutral, false);
    }
  }
}

// 以长边朝向临街一侧，二层以上有折线屋脊、檐口或退台，底层保留小铺招篷。
export function blockHouse(mini, x, z, yaw, w, d, n, index, shop = false) {
  const g = mini.at(x, 0, z, yaw),
    h = 0.557;
  const c = ['#dfc7ad', '#e8dcca', '#c7927c', '#b7c2c1', '#aeb5bf', '#d2a17f', '#b49a87', '#d8cbbd'][index % 8];
  const roof = roofs[index % roofs.length],
    tower = n > 6,
    base = shop ? 0.708 : 0.12;
  const top = base + h * n;
  g.box(0, 0.061, 0, w + 0.131, 0.122, d + 0.144, '#b1aca7');
  g.box(0, (base + top) * 0.5, 0, w, n * h, d, c);
  for (const angle of [0, Math.PI]) {
    windows(mini, g.at(0, 0, 0, angle), w, d, n, h, base, index, tower);
    windows(mini, g.at(0, 0, 0, angle + Math.PI / 2), d, w, n, h, base, index + 3, tower);
  }
  if (shop) {
    g.box(0, 0.403, 0, w - 0.072, 0.676, d - 0.043, frame);
    g.box(0, 0.414, d * 0.501, w - 0.128, 0.498, 0.036, '#acc6c3', mini.panes, false);
    for (let i = -2; i <= 2; i++) g.box((i * (w - 0.18)) / 4, 0.395, d * 0.501 + 0.034, 0.037, 0.629, 0.041, ink);
    g.box(0, 0.723, d / 2 + 0.089, w + 0.071, 0.199, 0.266, roof);
    for (let j = 0; j < 9; j++)
      g.tilt(
        w * ((j + 0.5) / 9 - 0.5),
        0.65,
        d / 2 + 0.221,
        w / 9 + 0.003,
        0.064,
        0.325,
        j % 2 === 0 ? sand : roof,
        0.211,
      );
  }
  g.box(0, top, 0, w + 0.109, 0.098, d + 0.107, tower ? frame : sand);
  if (!tower && index % 3) {
    const pitch = 0.431,
      len = (d * 0.55) / Math.cos(pitch);
    g.gable(0, top + 0.042, 0, w - 0.046, Math.sin(pitch) * len, d + 0.041, c);
    for (const s of [-1, 1]) {
      g.tilt(0, top + 0.077 + Math.sin(pitch) * len * 0.5, s * d * 0.271, w + 0.23, 0.122, len, roof, s * pitch);
      for (const k of [-1, 1])
        g.beam([k * w * 0.456, top + 0.046, s * d * 0.401], [k * w * 0.456, top + 0.264, 0], 0.082, c);
    }
    g.beam(
      [-w * 0.531, top + len * Math.sin(pitch) + 0.091, 0],
      [w * 0.531, top + len * Math.sin(pitch) + 0.091, 0],
      0.079,
      frame,
    );
    g.box(w * 0.269, top + 0.361, -d * 0.153, 0.262, 0.715, 0.249, '#a8765c');
  } else {
    g.box(0, top + 0.066, 0, w - 0.117, 0.123, d - 0.121, '#9dabb0');
    g.box(-w * 0.164, top + 0.314, 0.104, w * 0.46, 0.39, d * 0.396, tower ? '#9ba9b2' : '#d9ccba');
    g.box(-w * 0.164, top + 0.529, 0.104, w * 0.46 + 0.05, 0.053, d * 0.404, frame);
    for (let j = 0; j < 2; j++) {
      g.box(w * 0.258, top + 0.214, 0.3 - j * 0.61, 0.49, 0.208, 0.496, sand);
      g.can(w * 0.258, top + 0.321, 0.3 - j * 0.61, 0.168, 0.022, frame);
    }
    if (tower) {
      for (const s of [-1, 1]) g.box(s * (w * 0.5 - 0.095), top * 0.5, d * 0.5 + 0.047, 0.105, top, 0.093, sand);
      g.can(-w * 0.164, top + 1.021, 0.104, 0.021, 1.064, frame);
      g.orb(-w * 0.164, top + 1.553, 0.104, 0.065, 0.059, 0.065, '#ff5541', mini.lamp, false);
    }
  }
}

// 只在入口、屋面和朝街灯箱上绘制原创字号。三维模型可从另外三面观察。
function sign(world, kit, place, x, y, z, width, height, text, color, back) {
  const frame = kit.group(world, place.x, 0, place.z, place.yaw);
  const map = texture(512, 112, (c, w, h) => {
    c.fillStyle = back;
    c.fillRect(0, 0, w, h);
    c.fillStyle = color;
    c.font = '700 79px sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, w / 2, h * 0.53, w - 28);
  });
  kit.mesh(frame, new T.PlaneGeometry(width, height), new T.MeshBasicMaterial({ map }), x, y, z);
}

// 住宅标志物是浅色石材主楼与蓝绿幕墙，两次退台给顶楼的露天花园留出位置。
function residence(mini) {
  const p = destinations.home,
    g = mini.at(p.x, 0, p.z, p.yaw);
  g.box(0, 0.113, 0, 4.54, 0.221, 3.611, '#bfae95');
  g.box(0, 0.58, 0, 4.18, 0.878, 3.297, frame);
  for (const a of [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2]) {
    const m = g.at(0, 0, 0, a),
      width = a % Math.PI === 0 ? 4.21 : 3.319,
      depth = a % Math.PI === 0 ? 3.319 : 4.21;
    m.box(0, 0.609, depth / 2, width - 0.108, 0.72, 0.042, '#c0d9d4', mini.panes, false);
    for (let i = 0; i <= 8; i++)
      m.box((i / 8 - 0.5) * (width - 0.19), 0.612, depth / 2 + 0.048, 0.034, 0.784, 0.057, '#5b5c5b');
    for (const s of [-1, 1]) m.box(s * (width * 0.5 - 0.082), 0.6, depth / 2, 0.149, 0.861, 0.159, sand);
  }
  g.box(0, 1.049, 0, 4.383, 0.209, 3.55, sand);
  g.box(0, 0.912, 1.851, 1.981, 0.127, 0.665, '#714e3e');
  g.box(0, 0.868, 2.177, 1.824, 0.038, 0.039, hot, mini.lamp);
  for (let i = 0; i < 3; i++) g.box(0, 0.031 + 0.062 * i, 2.207 - i * 0.161, 1.991, 0.061, 0.291, '#e4d9bd');
  for (const s of [-1, 1]) {
    g.box(s * 1.582, 0.192, 1.846, 0.843, 0.392, 0.537, '#b69278');
    for (let k = 0; k < 3; k++)
      g.orb(s * (1.31 + k * 0.289), 0.396, 1.839, 0.237, 0.21, 0.218, k % 2 ? '#437556' : '#6a8e45');
  }
  for (let i = 0; i < 3; i++) {
    const height = [3.249, 1.789, 1.236][i],
      bottom = [1.138, 4.387, 6.176][i];
    const w = [3.651, 3.232, 2.961][i],
      d = [2.817, 2.404, 1.997][i],
      floors = [7, 4, 3][i];
    const b = g.at(-0.032 * i, 0, -i * 0.104);
    b.box(0, bottom + height / 2, 0, w, height, d, '#436373');
    for (let j = 0; j < 4; j++) {
      const f = b.at(0, 0, 0, (j * Math.PI) / 2),
        span = j % 2 ? d : w,
        reach = j % 2 ? w : d;
      windows(mini, f, span, reach, floors, height / floors, bottom, j, true);
      for (const s of [-1, 1]) {
        f.box(s * (span / 2 - 0.094), bottom + height / 2, reach / 2 + 0.054, 0.211, height, 0.167, sand);
        f.box(
          s * (span / 2 - 0.241),
          bottom + height / 2,
          reach / 2 + 0.077,
          0.029,
          height,
          0.077,
          gold,
          mini.lamp,
          false,
        );
      }
      for (let k = 1; k < 6; k++)
        f.box((k / 6 - 0.5) * span, bottom + height / 2, reach / 2 + 0.041, 0.053, height, 0.066, '#395964');
    }
    for (let k = 1; k <= floors; k++) {
      const y = bottom + (k * height) / floors;
      b.box(0, y, 0, w + 0.187, k === floors ? 0.096 : 0.056, d + 0.188, k === floors ? sand : '#c1c9c9');
      if (k % 2 || i === 2) {
        b.box(0, y - 0.04, d * 0.5 + 0.089, w * 0.798, 0.074, 0.341, '#c6b59d');
        for (let q = -3; q <= 3; q++)
          b.box(q * w * 0.129, y + 0.054, d * 0.5 + 0.232, 0.022, 0.188, 0.022, frame);
        b.box(0, y + 0.144, d * 0.5 + 0.232, w * 0.79, 0.022, 0.026, frame);
      }
    }
  }
  // 楼顶的小屋轮廓与一楼露台玻璃边框相呼应，避免只用一个图标代表住宅。
  g.box(0, 7.451, -0.178, 3.184, 0.107, 2.26, sand);
  g.box(0, 7.524, -0.179, 3.04, 0.053, 2.143, '#798a68');
  g.box(0.221, 7.793, -0.397, 1.921, 0.49, 1.13, '#446174');
  g.box(0.221, 7.841, 0.178, 1.858, 0.316, 0.052, '#c4d6d5', mini.panes);
  g.box(0.221, 8.061, -0.364, 2.183, 0.093, 1.253, sand);
  for (const x of [-1.239, -0.914, 1.253]) g.orb(x, 7.757, -0.638, 0.254, 0.289, 0.259, '#5e864a');
  g.can(-0.904, 7.743, 0.56, 0.338, 0.052, '#e4bd7e', 0.263);
  g.can(-0.904, 7.874, 0.56, 0.48, 0.216, '#f8c391', 0.048);
  g.box(0.739, 7.639, 0.622, 0.776, 0.157, 0.265, '#f7ecdd');
}

// 沿弧形商业街布置带薄荷色灯带的便利店，店前留出停车和出入口空间。
function convenience(mini) {
  const p = destinations.market,
    b = mini.at(p.x, 0, p.z, p.yaw);
  const mint = '#11765f',
    aqua = '#ffb136';
  b.box(0, 0.078, 0, 5.556, 0.161, 3.672, '#b5b4a6');
  b.box(0, 0.854, 0, 5.191, 1.619, 3.107, '#e2ddcb');
  for (const [yaw, span, d] of [
    [0, 5.208, 3.107],
    [Math.PI / 2, 3.107, 5.208],
    [-Math.PI / 2, 3.107, 5.208],
  ]) {
    const g = b.at(0, 0, 0, yaw);
    g.box(0, 0.888, d / 2 + 0.011, span - 0.16, 1.189, 0.057, '#6395a0', mini.silk);
    for (let j = 0; j < 9; j++) {
      const x = ((j - 4) * (span - 0.16)) / 9;
      g.box(
        x,
        0.887,
        d / 2 + 0.046,
        (span - 0.16) / 9 - 0.046,
        1.122,
        0.022,
        j % 2 ? '#c5d9cb' : '#9ac4bf',
        mini.panes,
        false,
      );
      g.box(x, 0.562, d / 2 + 0.065, (span - 0.16) / 9 - 0.04, 0.042, 0.022, mint);
      if (j % 3 === 1) g.box(x, 1.036, d / 2 + 0.066, 0.23, 0.374, 0.03, '#f6c069');
    }
    g.box(0, 1.697, d * 0.5, span + 0.352, 0.517, 0.454, '#f7f2de');
    g.box(0, 1.579, d * 0.5 + 0.239, span + 0.383, 0.141, 0.044, mint);
    g.box(0, 1.72, d * 0.5 + 0.239, span + 0.383, 0.067, 0.044, aqua, mini.lamp);
    g.box(0, 1.934, d * 0.5 + 0.213, span + 0.387, 0.052, 0.077, gold);
  }
  b.box(0, 2.014, 0, 5.548, 0.153, 3.533, mint);
  b.box(0, 2.106, 0, 5.323, 0.048, 3.31, '#c5d3ce');
  for (const x of [-1.929, -1.18]) {
    b.box(x, 2.219, -0.826, 0.586, 0.239, 0.588, '#9fa6a5');
    b.can(x, 2.339, -0.826, 0.22, 0.029, frame);
  }
  for (let i = 0; i < 4; i++) b.tilt(0.134 + i * 0.538, 2.226, -0.079, 0.489, 0.059, 1.524, '#4f7286', 0.121);
  b.box(0, 0.205, 1.741, 1.589, 0.133, 0.426, sand);
  b.box(0.021, 1.746, 1.824, 2.808, 0.613, 0.141, mint);
  for (const x of [-1.93, -1.6, 1.784, 2.139])
    b.box(x, 0.314, 1.815, 0.278, 0.462, 0.291, x > 0 ? '#87939a' : '#e78047');
  b.box(-2.345, 1.25, 2.146, 0.076, 2.479, 0.076, frame);
  b.box(-2.345, 2.25, 2.146, 1.021, 0.932, 0.184, mint);
  b.box(-2.345, 2.423, 2.247, 0.671, 0.101, 0.028, aqua, mini.lamp);
  b.box(-2.345, 2.188, 2.247, 0.449, 0.19, 0.028, sand, mini.lamp);
}

// 拉面店外观保留双坡瓦顶、出檐、木格、红提灯和靛蓝暖帘，入内仍能认出同一家店。
function noodles(mini) {
  const p = destinations.ramen,
    b = mini.at(p.x, 0, p.z, p.yaw);
  const roof = '#344e57',
    red = '#c04935',
    wood = '#855235';
  b.box(0, 0.106, 0, 4.924, 0.217, 3.561, '#ad9683');
  b.box(0, 1.07, 0, 4.421, 1.973, 3.05, '#cca276');
  b.gable(0, 2.028, 0, 4.412, 0.782, 3.227, '#976044');
  for (const s of [-1, 1]) {
    b.tilt(0, 2.407, s * 0.899, 5.104, 0.142, 2.096, roof, s * 0.431);
    for (let j = 0; j < 31; j++)
      b.beam([-2.47 + j * 0.165, 2.887, 0], [-2.47 + j * 0.165, 2.056, s * 1.861], 0.051, '#50616a');
    b.beam([-2.537, 2.034, s * 1.831], [2.537, 2.034, s * 1.831], 0.06, ink);
    b.box(s * 1.616, 1.029, 1.545, 0.989, 1.426, 0.062, '#f0b778', mini.panes);
    for (let i = -3; i <= 3; i++) b.box(s * 1.616 + i * 0.141, 1.023, 1.599, 0.036, 1.458, 0.076, wood);
    b.box(s * 2.199, 1.104, 1.551, 0.139, 1.866, 0.131, wood);
    b.box(s * 2.211, 1.119, 0, 0.037, 0.971, 2.931, '#a76c46');
    b.box(s * 0.959, 1.127, 1.625, 0.114, 1.824, 0.177, wood);
    b.can(s * 1.016, 1.522, 1.964, 0.17, 0.648, red);
    b.orb(s * 1.016, 1.527, 1.964, 0.226, 0.367, 0.226, '#f6753f', mini.lamp);
    for (const y of [1.194, 1.862]) b.can(s * 1.016, y, 1.964, 0.12, 0.088, ink);
  }
  b.beam([-2.626, 2.937, 0], [2.626, 2.937, 0], 0.083, roof);
  b.box(0, 0.939, 1.572, 1.862, 1.714, 0.073, '#41373a');
  for (let i = -2; i <= 2; i++) {
    b.box(i * 0.341, 1.384, 1.832, 0.314, 0.603, 0.051, '#354e67');
    b.orb(i * 0.341, 1.424, 1.865, 0.081, 0.082, 0.012, sand);
  }
  b.box(0, 1.984, 1.984, 2.339, 0.555, 0.158, wood);
  b.box(1.979, 1.796, 1.983, 0.457, 1.973, 0.083, red);
  for (let j = 0; j < 4; j++) b.box(1.982, 1.209 + j * 0.413, 2.039, 0.212, 0.187, 0.023, sand, mini.lamp);
  for (let i = 0; i < 3; i++) b.box(0, 0.061 + 0.061 * i, 2.17 - i * 0.159, 1.828, 0.074, 0.206, '#dfc5a1');
}

// 分离印刷招牌与实体轮廓，无界面测试直接测量 GPU 实例的顶点，不需要图片或浏览器。
export const buildings = {
  ...extraBuildings,
  home: { build: residence, sign: [0, 1.111, 1.819, 1.749, 0.242, '龍  娘  大  厦', '#ffe6b5', '#554254'] },
  market: { build: convenience, sign: [0.021, 1.75, 1.902, 2.65, 0.531, '朝夕便利', '#fff4ce', '#11765f'] },
  ramen: { build: noodles, sign: [0, 1.984, 2.071, 2.197, 0.482, '麺 処   凪', '#fff4d4', '#874532'] },
};

// 地图点击区域和各自的屋顶尺寸对应，不把周围不可进入的街坊误认为商店。
export function landmarks(world, kit, mini, houses = []) {
  for (const [id, p] of Object.entries(destinations)) {
    buildings[id].build(mini);
    sign(world, kit, p, ...buildings[id].sign);
  }
  return landmarkPicker(houses);
}

// 拾取体独立于贴图创建，普通楼房挡住后方的地标，各角度共用同一进门判断。
export function landmarkPicker(houses) {
  const targets = [];
  const material = new T.MeshBasicMaterial();
  for (const [id, p] of Object.entries(destinations)) {
    const geo =
      id === 'central' || id === 'sakura'
        ? new T.CylinderGeometry(1, 1, p.h, 32).scale(p.w / 2, 1, p.d / 2)
        : new T.BoxGeometry(p.w, p.h, p.d);
    const box = new T.Mesh(geo, material);
    box.position.set(p.x, p.h / 2, p.z);
    box.rotation.y = p.yaw;
    box.updateMatrixWorld();
    box.userData.location = id;
    targets.push(box);
  }
  // 普通街坊参与拾取遮挡，不能穿过近处的楼点中远处商家。
  for (const [x, z, angle, w, d, n, index, shop] of houses) {
    const top = (shop ? 0.708 : 0.12) + n * 0.557;
    const height = top + (n <= 6 && index % 3 ? d * 0.55 * Math.tan(0.431) + 0.119 : 0.549);
    const solid = new T.Mesh(new T.BoxGeometry(w, height, d), material);
    solid.position.set(x, height / 2, z);
    solid.rotation.y = angle;
    solid.updateMatrixWorld();
    targets.push(solid);
  }
  // 屋面和正立面共用同一个三维边界。
  return (ray) => ray.intersectObjects(targets, false)[0]?.object.userData.location ?? null;
}
