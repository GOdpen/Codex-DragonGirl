import * as T from '../vendor/three.module.min.js';
import { caseBack, counter, rack, plaque, windowWall } from './building.js';
import { board, till, blower, ticker } from './fittings.js';
import { curve } from '../craft.js';
import { panorama, trainingMap } from './screens.js';
import { music } from './music-shop.js';
import { cinema } from './cinema.js';

export const designs = {
  computer: {
    w: 13.352,
    d: 9.161,
    entry: 0.232,
    h: 3.739,
    floor: 'graphite',
    wall: '#243a58',
    wainscot: '#192c45',
    frame: '#1f2a3a',
    accent: '#225392',
    lamp: '#bde7ff',
    area: { yaw: 0.258, pitch: 0.597, zoom: 1.11 },
  },
  music: {
    w: 12.937,
    d: 9.823,
    entry: -0.791,
    h: 3.814,
    floor: 'walnut',
    wall: '#b58c6b',
    wainscot: '#604536',
    frame: '#594239',
    accent: '#663644',
    area: { yaw: -0.271, pitch: 0.605, zoom: 1.103 },
  },
  gym: {
    w: 15.387,
    d: 10.161,
    entry: 1.042,
    h: 4.021,
    wall: '#aec0b9',
    leftGlass: true,
    backGlass: true,
    wainscot: '#2b5957',
    frame: '#233f45',
    accent: '#297562',
    floor: 'cement',
    area: { yaw: 0.255, pitch: 0.654, zoom: 1.117 },
  },
  cinema: {
    w: 16.822,
    d: 13.47,
    entry: 3.811,
    h: 5.55,
    wall: '#382333',
    frame: '#342735',
    accent: '#9f3344',
    floor: 'graphite',
    custom: true,
    area: { height: 5.606, frontHeight: 1.68, center: [0, 2.149, 0], pitch: 0.57, yaw: -0.276, zoom: 1.149 },
  },
};
const navy = '#1d2a3f',
  ink = '#132033',
  silver = '#a2bac7',
  lemon = '#efaa41',
  mint = '#58c6c0';

// 全尺寸键盘分列布置空格、回车、方向区和鼠标滚轮，近看仍能看清键帽与底座之间的缝隙。
function keyboard(c, g, x, y, z) {
  const pad = c.group(g, x, y, z);
  c.box(pad, 0.051, 0.004, 0, 0.861, 0.011, 0.333, navy, 0.004);
  c.box(pad, -0.041, 0.022, 0, 0.536, 0.028, 0.207, ink, 0.008);
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < 15; j++) {
      if (i === 4 && j >= 4 && j <= 9) continue;
      const key = i === 4 && j === 3;
      c.box(
        pad,
        (j - 7) * 0.033 - 0.037 + (key ? 0.099 : 0),
        0.042,
        (i - 2) * 0.036,
        key ? 0.222 : 0.03,
        0.021,
        0.032,
        (i === 0 && j === 0) || j === 14 ? mint : i === 4 || j === 0 ? '#74818e' : '#dce2ec',
        0.003,
      );
    }
  c.orb(pad, 0.346, 0.04, 0.012, 0.052, 0.043, 0.084, '#394959');
  c.box(pad, 0.346, 0.079, -0.013, 0.011, 0.009, 0.037, silver, 0.003);
}

// 侧窗机箱可透视看见主板、显卡、内存、模组电源和连接线，风扇各有固定转轴。
function chassis(c, x, y, z, n) {
  const { group, box, rod, ring, steel } = c;
  const g = group(c.fixed, x, y, z);
  const color = [mint, '#ee71bb', '#a79bfa'][n % 3];
  box(g, 0, 0.587, -0.349, 1.032, 1.154, 0.076, ink, 0.019);
  caseBack(c, g, 0, 0.592, -0.394, 0.942, 1.117, navy, 'utility');
  for (let j = 0; j < 4; j++)
    box(g, -0.267, 0.454 + 0.047 * j, -0.467, 0.177, 0.027, 0.018, j === 1 ? color : c.steel);
  for (const s of [-1, 1]) {
    box(g, 0.506 * s, 0.568, 0, 0.048, 1.14, 0.747, navy, 0.019);
    box(g, 0, 0.568 + 0.539 * s, 0, 1.056, 0.071, 0.758, n % 2 ? silver : navy, 0.018);
    box(g, 0.462 * s, 0.582, 0.334, 0.033, 1.041, 0.041, color);
  }
  box(g, 0, 0.137, -0.042, 0.982, 0.17, 0.478, ink);
  box(g, 0.087, 0.757, -0.222, 0.646, 0.578, 0.124, '#27354b');
  for (let i = -2; i <= 2; i++)
    box(g, 0.282 + i * 0.047, 0.824, -0.078, 0.032, 0.395, 0.086, i % 2 ? color : steel, 0.006);
  for (let k = 0; k < 18; k++) box(g, -0.081 + 0.018 * k, 0.371, -0.044, 0.011, 0.142, 0.386, steel);
  box(g, 0.021, 0.453, 0.012, 0.894, 0.057, 0.38, ink);
  box(g, 0.026, 0.459, 0.211, 0.692, 0.014, 0.018, color);
  {
    const px = -0.041,
      py = 0.778;
    blower(c, x + px, y + py, z + 0.098, 0.18, 0, color);
    ring(g, px, py, 0.189, 0.195, 0.018, color, false);
  }
  for (const yMid of [0.316, 0.793]) {
    const px = x + 0.528;
    blower(c, px, y + yMid, z, 0.17, Math.PI / 2, color);
    ring(g, 0.622, yMid, 0, 0.184, 0.021, color, false).rotation.y = Math.PI / 2;
  }
  for (let j = 0; j < 4; j++)
    curve(
      c.kit,
      g,
      [
        [0.182, 0.241, 0.098],
        [0.354, 0.348, 0.227],
        [0.398, 0.494 + j * 0.039, 0.145],
        [0.399, 0.884, -0.189],
      ],
      0.013,
      j % 2 ? color : ink,
    );
  for (const s of [-1, 1])
    for (const j of [-1, 1]) c.frontDisk(g, 0.46 * s, 0.567 + j * 0.476, 0.382, 0.016, 0.019, steel);
  box(g, 0, 0.581, 0.351, 1.007, 1.031, 0.026, c.glass);
}

// 显示器与弧形支架连接。屏幕在动态层播放岛屿和风帆的演示动画。
function monitor(c, x, z, y, width = 1.397) {
  const { box, fixed, ink } = c;
  box(fixed, x, y + 0.029, z, 0.463, 0.061, 0.368, ink, 0.027);
  box(fixed, x, y + 0.286, z - 0.091, 0.087, 0.617, 0.123, c.steel);
  box(fixed, x, y + 0.689, z, width, width * 0.588, 0.089, ink, 0.024);
  c.kit.mesh(
    c.live,
    new T.PlaneGeometry(width - 0.061, (width - 0.069) * 0.5625),
    panorama(c),
    x,
    y + 0.698,
    z + 0.047,
  );
  box(fixed, x, y + 0.689 - width * 0.293, z + 0.047, 0.128, 0.013, 0.012, mint);
}

// 电脑城的主机展示墙、封闭配件架和体验桌组成两条环形过道。
function computer(c) {
  const { fixed, L, R, B, box, group, sign, steel } = c;
  const bar = counter(c, fixed, -0.053, B + 0.888, 11.929, 1.331, 0.843, '#374963', steel, 10);
  for (let i = -3; i <= 3; i++) chassis(c, 1.643 * i, 0.848, B + 0.92, i + 3);
  plaque(c, c.back, 0, 2.969, B + 0.271, 5.981, 0.572, '晶 核 数 码  /  SYSTEMS', navy, '#8cf0e5');
  for (const s of [-1, 1]) {
    for (let j = 0; j < 3; j++)
      box(c.back, s * (3.911 + j * 0.681), 2.917, B + 0.241, 0.107, 0.548, 0.051, mint).rotation.z = -0.426;
    const x = 3.497 * s;
    counter(c, fixed, x, -0.639, 4.656, 1.46, 0.797, navy, c.stainless, 4);
    for (const k of [-1, 1]) {
      const a = x + k * 1.103;
      monitor(c, a, -0.955, 0.801, 1.729);
      keyboard(c, c.fixed, a, 0.802, -0.253);
      c.piece(fixed, 'officeSeat', a, 0.711, Math.PI);
    }
    box(fixed, x, 0.602, 0.133, 4.379, 0.061, 0.027, mint);
    c.lightAt(x, 2.384, -0.702, '#5bafef', 9.714, 4.837);
  }
  // 装机工位内摆放防静电桌垫、主板、内存槽与螺丝刀。
  const work = counter(c, fixed, -3.641, 2.957, 4.492, 1.21, 0.861, '#46526a', steel, 5);
  box(work, -0.016, 0.873, 0, 3.36, 0.014, 0.927, ink);
  for (let j = 0; j < 2; j++) {
    const m = group(work, -1.062 + j * 1.37, 0.887, 0.006, -0.13);
    box(m, 0, 0.016, 0, 0.869, 0.023, 0.659, '#226951', 0.008);
    for (let k = -2; k <= 2; k++) box(m, 0.183 + 0.047 * k, 0.077, -0.089, 0.031, 0.11, 0.29, silver);
    box(m, -0.193, 0.063, -0.031, 0.248, 0.096, 0.218, ink);
    for (let i = 0; i < 6; i++) c.tube(m, -0.364 + i * 0.119, 0.092, 0.217, 0.031, 0.126, c.steel);
  }
  for (let j = 0; j < 4; j++) {
    c.rod(work, [1.239, 0.914, j * 0.11 - 0.171], [1.653, 0.914, j * 0.11 - 0.171], 0.011, steel);
    c.rod(work, [1.379, 0.914, j * 0.11 - 0.171], [1.668, 0.914, j * 0.11 - 0.171], 0.039, j % 2 ? lemon : mint);
  }
  const desk = counter(c, fixed, 3.963, 2.969, 3.797, 0.982, 0.958, navy, c.marble, 4);
  till(c, desk, -0.862, 0.968, 0.046);
  plaque(c, desk, 0.353, 0.571, 0.534, 1.483, 0.361, '装机服务', navy);
  for (let j = 0; j < 3; j++)
    box(desk, 0.864, 0.991 + j * 0.053, -0.014, 0.723, 0.046, 0.456, j % 2 ? '#7398b8' : ink, 0.018);
  for (let s of [-1, 1]) {
    const g = group(s > 0 ? c.right : c.left, s * (R - 0.193), 0, -0.091, (-s * Math.PI) / 2);
    for (let i = -2; i <= 2; i++) {
      const x = i * 1.37;
      for (let k = 0; k < 2; k++) {
        const y = 1.317 + k * 0.863;
        box(g, x, y, 0.108, 1.069, 0.691, 0.063, navy);
        c.ring(g, x, y, 0.221, 0.209, 0.027, k ? mint : lemon, false);
        for (const v of [-1, 1]) box(g, x + v * 0.19, y - 0.073, 0.269, 0.118, 0.294, 0.137, ink, 0.034);
      }
    }
  }
}

// 跑步带与哑铃的受力支架复用主屋模型，镜墙、风扇、壶铃与跑道为健身房专用陈设。
function gym(c) {
  const { fixed, L, R, B, box, piece, plant, ink, rod, tube, live } = c;
  const color = '#47b699';
  box(fixed, -3.931, 0.009, 0.052, 6.158, 0.021, 9.267, '#354247');
  for (let j = -2; j <= 2; j++) box(fixed, -3.941 + j * 1.102, 0.023, 0.051, 0.018, 0.007, 9.201, '#687976');
  for (let i = 0; i < 3; i++) {
    const x = -6.023 + 1.949 * i,
      z = -2.833;
    piece(fixed, 'treadmill', x, z, 0, 1, 0.023);
    const group = c.group(live, x, 1.426, z - 0.849);
    group.rotation.x = -0.47;
    c.kit.mesh(group, new T.PlaneGeometry(0.652, 0.367), trainingMap(c), 0, 0, 0.034);
    piece(fixed, 'bike', x, 0.23, 0, 1, 0.024);
  }
  for (const x of [-5.643, -2.562]) piece(fixed, 'gymBench', x, 2.913, 0, 1.149, 0.023);
  for (const s of [-1, 1]) {
    const locker = piece(fixed, 'locker', L + 0.379, 1.631 + s * 1.097, Math.PI / 2, 0.95);
    caseBack(c, locker, 0, 1.05, -0.257, 1.774, 2.007, '#445956', 'utility');
  }
  // 自由力量区的落地镜和铝合金分段压条。
  c.world.userData.mirrorArea = { axis: 'z' };
  plaque(c, c.back, 3.497, 3.456, B + 0.319, 3.966, 0.404, '动 能 · 力 量 训 练', navy, paperText);
  plaque(c, c.back, -3.988, 3.417, B + 0.157, 3.746, 0.391, '滨 河 · 有 氧', navy, paperText);
  box(c.back, 3.423, 1.594, B + 0.191, 7.971, 3.131, 0.139, '#274855');
  for (let j = 0; j < 6; j++) {
    const x = 0.246 + j * 1.248;
    c.kit.mesh(c.back, new T.PlaneGeometry(1.214, 2.582), c.reflection, x, 1.544, B + 0.301).castShadow = false;
    box(c.back, x, 2.893, B + 0.311, 1.136, 0.036, 0.048, c.bulb);
  }
  piece(fixed, 'dumbbells', 0.984, -4.034);
  piece(fixed, 'weights', 3.645, -3.137);
  piece(fixed, 'dumbbells', 6.884, -2.964, -Math.PI / 2);
  for (let i = 0; i < 5; i++) {
    const x = -0.131 + i * 0.559;
    c.orb(fixed, x, 0.22, -1.776, 0.201, 0.234, 0.192, i % 2 ? ink : color);
    c.ring(fixed, x, 0.451, -1.776, 0.113, 0.028, c.steel, false);
  }
  for (let j = 0; j < 3; j++) piece(fixed, 'yoga', 4.716, 0.194 + 1.549 * j, 0, 0.972);
  for (let i = 0; i < 3; i++) {
    const z = 1.225 * i + 0.521;
    c.orb(fixed, R - 0.865, 0.504, z, 0.512, 0.512, 0.512, [color, '#dcb255', '#876d98'][i]);
    for (let n = -3; n <= 3; n++)
      c.ring(fixed, R - 0.865, 0.504 + 0.098 * n, z, Math.sqrt(0.513 ** 2 - (n * 0.098) ** 2), 0.006, '#d8d9cc');
  }
  // 吊扇只绕竖直轴转动，吊杆从承重梁下伸至电机。
  for (const x of [-3.693, 3.301]) {
    const z = -0.951;
    rod(fixed, [x, 3.923, B], [x, 3.923, z], 0.039, ink);
    tube(fixed, x, 3.636, z, 0.042, 0.55, ink);
    const motor = c.group(live, x, 3.308, z);
    tube(motor, 0, 0, 0, 0.128, 0.161, c.steel);
    for (let j = 0; j < 4; j++) {
      const p = c.group(motor, 0, 0, 0, (j * Math.PI) / 2);
      box(p, 0.653, 0, 0, 1.181, 0.043, 0.143, '#3b4949', 0.018).rotation.x = 0.146;
    }
    // 用独立转轴驱动顶扇。
    c.animate((t) => {
      motor.rotation.y = t * 1.463;
    });
    // 俯视收起高处机件，露出下方器械。
    c.onView((cam, target, top) => {
      motor.visible = !top;
    });
  }
  const low = counter(c, fixed, 1.491, 2.697, 1.914, 0.618, 0.693, '#49615c', c.wood, 2, Math.PI / 2);
  for (let j = -1; j < 2; j++)
    for (let k = 0; k < 3; k++)
      box(low, j * 0.521, 0.754 + 0.11 * k, 0, 0.437, 0.112, 0.397, k % 2 ? mint : '#f2deb8', 0.038);
  plant(fixed, -0.052, 0.017, 3.856, 0.89);
  board(
    c,
    c.right,
    R - 0.183,
    2.144,
    0.218,
    3.355,
    1.667,
    '今日课程',
    ['基础力量/08:30', '核心训练/14:00', '全身拉伸/17:00'],
    navy,
    paperText,
    -Math.PI / 2,
  );
}
const paperText = '#ebf3e5';
// 设备类场景仅在进入时创建动态屏幕与器械。
export function decorate(c) {
  ({ computer, gym, music, cinema })[c.id](c);
}
