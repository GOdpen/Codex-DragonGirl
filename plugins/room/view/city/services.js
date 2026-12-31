import { caseBack, counter, plaque } from './building.js';
import { board, ticker } from './fittings.js';
import { supermarket } from './market-hall.js';

const teal = '#167e8a',
  sea = '#b4d9d7',
  ice = '#e8f4ef',
  fog = '#d6e2e3',
  blue = '#194570',
  sky = '#5ca4bd',
  gold = '#ddbb72',
  chalk = '#faf5dd';
const half = Math.PI / 2;

export const designs = {
  supermarket: {
    w: 18.9,
    d: 13.64,
    entry: 4.484,
    door: 2.724,
    h: 3.846,
    frame: '#29443e',
    wainscot: '#6e8f67',
    wall: '#e3deb9',
    floor: 'pale',
    leftGlass: true,
    lamp: '#fffadf',
    area: { height: 3.96, pitch: 0.698 },
  },
  hospital: {
    w: 15.6,
    d: 12.1,
    entry: -0.619,
    door: 2.766,
    h: 3.711,
    frame: '#327485',
    wainscot: '#c6dfdc',
    wall: ice,
    floor: 'pale',
    rightGlass: true,
    lamp: '#eefaff',
    area: { height: 3.796, yaw: 0.192, pitch: 0.64 },
  },
  bank: {
    w: 14.48,
    d: 11.662,
    entry: 0.456,
    door: 2.409,
    h: 3.74,
    frame: '#2d4158',
    wainscot: '#a78865',
    wall: '#eaddc7',
    floor: 'stone',
    lamp: '#ffead1',
    area: { height: 3.81, yaw: -0.225, pitch: 0.621 },
  },
};

// 雨棚只与门头一同剖开。坡面的一端与门槛齐平，另一端直接落在人行道上。
function porch(c, hospital) {
  const { box, fixed, front, F, spec, brass, bulb, rod } = c;
  const x = spec.entry,
    w = spec.door + 0.163,
    y = spec.h - 0.766;
  const material = hospital ? teal : blue;
  const shade = c.group(front, x, y, F);
  box(shade, 0, 0.036, 0.808, w + 1.115, 0.138, 1.69, material, 0.039);
  box(shade, 0, -0.049, 1.578, w + 0.946, 0.033, 0.105, bulb);
  box(shade, 0, 0.129, 1.603, w + 1.118, 0.043, 0.064, hospital ? ice : brass);
  for (const s of [-1, 1]) {
    const u = (w / 2 + 0.361) * s;
    if (hospital) {
      rod(shade, [u, 0.577, 0.111], [u, 0.077, 1.49], 0.027, c.steel);
      for (let i = 0; i < 5; i++) box(shade, u * 0.954, 0.113, 0.223 + i * 0.264, 0.123, 0.033, 0.212, sea);
    } else {
      box(shade, u, -y / 2, 0.985, 0.328, y + 0.075, 0.384, c.marble, 0.04);
      for (let i = -1; i <= 1; i++) box(shade, u + 0.081 * i, -y / 2, 1.179, 0.015, y - 0.127, 0.032, brass);
      for (const ly of [-0.147, -y + 0.088]) box(shade, u, ly, 0.985, 0.439, 0.143, 0.491, blue, 0.026);
    }
  }
  box(fixed, x, -0.051, F + 0.783, w, 0.048, 1.419, hospital ? c.steel : c.marble).rotation.x = 0.073;
  for (let j = 0; j < 11; j++)
    box(
      fixed,
      x,
      0.018 - j * 0.0085,
      F + 0.173 + j * 0.117,
      w - 0.083,
      0.007,
      0.024,
      hospital ? '#8db2b3' : gold,
    );
  if (hospital)
    for (const s of [-1, 1]) {
      const u = x + (s * w) / 2;
      for (const z of [0.215, 1.311])
        rod(fixed, [u, -0.067, F + z], [u, 0.848 - z * 0.067, F + z], 0.023, c.steel);
      for (const h of [0.616, 0.848]) rod(fixed, [u, h, F + 0.107], [u, h - 0.102, F + 1.39], 0.024, c.steel);
    }
}

// 无论显示的窗口号怎样更换，设备本身都只有外形和预绘的示意画面。
function monitor(c, g, x, y, z, theme) {
  const root = c.group(g, x, y, z);
  c.box(root, 0, 0.015, 0, 0.353, 0.031, 0.222, c.ink, 0.014);
  c.box(root, 0, 0.169, 0, 0.06, 0.312, 0.071, c.steel);
  c.box(root, 0, 0.361, 0, 0.605, 0.364, 0.055, c.ink, 0.021);
  c.box(root, 0, 0.361, -0.029, 0.551, 0.305, 0.014, theme);
  for (let j = 0; j < 5; j++)
    c.box(root, 0.038, 0.447 - j * 0.04, -0.039, 0.27 + 0.089 * Math.sin(j), 0.013, 0.008, j % 2 ? fog : ice);
  c.box(root, 0, 0.021, -0.266, 0.429, 0.036, 0.141, c.ink, 0.009);
  for (let j = 0; j < 3; j++)
    for (let k = -5; k <= 5; k++)
      c.box(root, k * 0.036, 0.046, -0.309 + j * 0.042, 0.029, 0.016, 0.029, '#485564');
  return root;
}

// 连排候诊椅采用一根横梁和两组落地脚，边上留轮椅转向的空位。
function seats(c, x, z, n, bank = false) {
  const { box, rod, steel, shade } = c;
  const g = c.group(c.fixed, x, 0, z, Math.PI),
    offset = (n - 1) * 0.317;
  shade(g, 0, 0.006, 0, n * 0.734, 1.018, 0.51);
  box(g, 0, 0.327, 0, n * 0.607, 0.082, 0.103, steel, 0.021);
  for (const s of [-1, 1]) {
    const u = s * (offset - 0.062);
    box(g, u, 0.184, 0, 0.109, 0.331, 0.136, steel, 0.015);
    box(g, u, 0.044, 0, 0.119, 0.073, 0.556, steel, 0.028);
  }
  for (let i = 0; i < n; i++) {
    const u = i * 0.634 - offset;
    const skin = bank ? '#735545' : i % 2 ? sky : '#078295';
    box(g, u, 0.431, 0, 0.598, 0.133, 0.501, skin, 0.054);
    const back = c.group(g, u, 0.655, -0.235);
    back.rotation.x = -0.142;
    box(back, 0, 0, 0, 0.596, 0.508, 0.117, skin, 0.056);
    box(back, 0, 0.111, 0.057, 0.505, 0.189, 0.041, bank ? '#956f54' : '#b6dee1', 0.02);
    if (!bank) for (let k = -4; k <= 4; k++) box(back, k * 0.049, -0.088, 0.061, 0.018, 0.081, 0.006, '#225467');
    if (i !== 0 && i !== n - 1 && !bank) continue;
    for (const s of [-1, 1]) {
      if ((bank && s === 1 && i !== n - 1) || (!bank && ((i === 0 && s === 1) || (i === n - 1 && s === -1))))
        continue;
      rod(g, [u + s * 0.301, 0.323, 0], [u + s * 0.301, 0.607, 0.144], 0.024, steel);
      box(g, u + s * 0.301, 0.617, 0.028, 0.058, 0.041, 0.37, bank ? c.wood : steel, 0.017);
    }
  }
}

// 轮椅的轮轴沿 X 方向，手圈、辐条和脚踏板均在独立的局部坐标中放置。
function wheelchair(c, x, z) {
  const { group, box, rod, ring, tube, steel, ink } = c;
  const g = group(c.fixed, x, 0, z, 2.643);
  box(g, 0, 0.463, 0, 0.497, 0.065, 0.468, blue, 0.029);
  box(g, 0, 0.699, -0.229, 0.498, 0.507, 0.058, blue, 0.02);
  for (const s of [-1, 1]) {
    const u = 0.249 * s;
    rod(g, [u, 0.133, 0.232], [u, 1.013, -0.294], 0.019, steel);
    rod(g, [u, 0.123, 0.242], [u, 0.348, -0.118], 0.022, steel);
    rod(g, [u, 0.349, -0.113], [u, 0.629, 0.114], 0.017, steel);
    rod(g, [u, 0.64, -0.256], [u, 0.641, 0.143], 0.025, ink);
    rod(g, [u, 0.999, -0.281], [u, 0.999, -0.462], 0.023, ink);
    const wheel = group(g, 0.31 * s, 0.319, -0.112, half);
    ring(wheel, 0, 0, 0, 0.294, 0.025, ink, false);
    ring(wheel, 0, 0, s * 0.038, 0.26, 0.011, steel, false);
    c.frontDisk(wheel, 0, 0, 0, 0.036, 0.137, steel);
    for (let j = 0; j < 16; j++)
      rod(
        wheel,
        [0, 0, 0],
        [0.291 * Math.sin((j * Math.PI) / 8), 0.291 * Math.cos((j * Math.PI) / 8), 0],
        0.004,
        steel,
      );
    tube(g, u, 0.086, 0.263, 0.083, 0.061, ink).rotation.z = half;
    rod(g, [u, 0.457, 0.183], [u * 0.832, 0.121, 0.388], 0.017, steel);
    box(g, u * 0.611, 0.124, 0.433, 0.209, 0.03, 0.184, ink, 0.009);
  }
  c.shade(g, 0, 0.006, 0, 1.084, 1.443, 0.61);
}

// 每道门有门楣、观察窗、磨砂带、把手和引导色，形成连续的诊室走廊。
function clinicDoor(c, x, index, title) {
  const z = c.B + 0.155;
  const { back, box, group, brass, ink } = c;
  const g = group(back, x, 0, z);
  box(g, 0, 1.207, 0, 1.671, 2.414, 0.189, teal, 0.029);
  box(g, 0, 1.156, 0.083, 1.522, 2.306, 0.085, sea, 0.011);
  box(g, 0.467, 1.549, 0.128, 0.473, 0.986, 0.027, ink);
  box(g, 0.467, 1.545, 0.144, 0.38, 0.901, 0.011, '#a3bbc4');
  for (let i = 0; i < 4; i++) box(g, 0.467, 1.416 + i * 0.048, 0.154, 0.381, 0.021, 0.008, ice);
  box(g, -0.384, 1.046, 0.163, 0.222, 0.036, 0.059, brass, 0.013);
  box(g, 0, 0.128, 0.134, 1.48, 0.192, 0.028, c.steel);
  plaque(c, g, 0, 2.633, 0.094, 2.003, 0.329, '0' + index + '  ' + title, teal, ice);
  c.sign(g, -0.208, 1.665, 0.138, 0.739, 0.281, '诊 室 ' + index, teal, ice);
}

// 两座电梯的呼梯面板与层显分开建模，楼层显示按不同相位逐层往返。
function lift(c, x, reverse) {
  const { box, fixed, B, steel } = c;
  const z = B + 0.258;
  const g = c.group(fixed, x, 0, z);
  box(g, 0, 1.507, 0, 2.078, 3.014, 0.213, '#677b80', 0.024);
  caseBack(c, g, 0, 1.507, -0.108, 2.021, 2.983, '#859ba3', 'utility');
  for (const s of [-1, 1]) {
    box(g, s * 0.425, 1.204, 0.104, 0.839, 2.409, 0.06, steel);
    box(g, s * 0.845, 1.209, 0.124, 0.035, 2.418, 0.068, ice);
  }
  box(g, 0, 2.421, 0.154, 1.7, 0.043, 0.06, ice);
  box(g, 0, 0.011, 0.171, 1.748, 0.021, 0.126, steel);
  box(g, 0.945, 1.125, 0.119, 0.129, 0.447, 0.051, c.ink, 0.011);
  for (const s of [-1, 1])
    c.frontDisk(g, 0.946, 1.129 + s * 0.091, 0.148, 0.045, 0.019, s === 1 ? c.bulb : steel);
  const levels = ['↑ 1', '↑ 2', '↑ 3', '↑ 4', '· 5', '↓ 4', '↓ 3', '↓ 2', '· 1'];
  ticker(
    c,
    x,
    2.704,
    z + 0.152,
    0.733,
    0.262,
    reverse ? levels.slice(4).concat(levels.slice(0, 4)) : levels,
    '#153349',
    '#b7fff3',
    0,
    1.317,
  );
}

// 一层门诊分为候诊、导诊、分诊和电梯厅。两段引导线从门内分别通向候诊与服务区。
function hospital(c) {
  const { fixed, back, left, box, B, L, R, F, plant, sign } = c;
  porch(c, true);
  for (const [i, name] of ['全科门诊', '内科门诊', '外科门诊'].entries())
    clinicDoor(c, -6.081 + 2.647 * i, i + 1, name);
  for (const x of [3.94, 6.188]) lift(c, x, x > 5);
  plaque(c, back, 5.081, 3.237, B + 0.214, 3.037, 0.262, '住 院 部    ↑    电 梯 厅', teal);
  board(
    c,
    back,
    1.626,
    1.724,
    B + 0.184,
    1.634,
    1.746,
    '楼层导引',
    ['门诊服务 /1F', '影像中心 /2F', '检验中心 /3F', '康复中心 /4F', '住院病区 /5F'],
    teal,
    ice,
    0,
    '滨河医院',
  );
  for (const x of [-6.039, -3.369, -0.687]) box(fixed, x, 0.009, B + 1.076, 1.416, 0.014, 0.062, teal);
  // 匿名序号只在本地动画帧之间切换，场景中没有表单。
  for (const u of [-5.93, -2.228]) box(fixed, u, 1.293, -3.234, 0.064, 2.587, 0.087, c.steel);
  plaque(c, fixed, -4.079, 2.713, -3.242, 4.312, 0.399, '滨河医院    ·    门诊候诊区', teal, ice);
  ticker(
    c,
    -4.079,
    2.213,
    -3.227,
    4.252,
    0.452,
    ['A 019   →   01 全科门诊', 'B 037   →   02 内科门诊', 'C 026   →   03 外科门诊', 'A 020   →   01 全科门诊'],
    '#103753',
    '#a8fbef',
    0,
    2.186,
  );
  for (const row of [-1.805, -0.399, 1.007]) seats(c, -4.153, row, row > 0 ? 4 : 6);
  // 让出最后一排外侧的轮椅席，保持从门口贯通至诊室的轴线。
  for (const x of [-6.503, -1.831]) {
    for (const side of [-1, 1]) {
      box(fixed, x + 0.485 * side, 0.012, 1.003, 0.038, 0.013, 1.043, teal);
      box(fixed, x, 0.012, 1.003 + side * 0.522, 1.003, 0.013, 0.038, teal);
    }
    c.ring(fixed, x, 0.019, 1.132, 0.202, 0.025, teal);
    box(fixed, x - 0.14, 0.019, 0.928, 0.049, 0.011, 0.359, teal);
    box(fixed, x, 0.019, 0.958, 0.312, 0.013, 0.057, teal);
    c.tube(fixed, x - 0.136, 0.02, 0.633, 0.08, 0.016, teal);
  }
  wheelchair(c, -6.467, 1.006);
  for (const z of [-2.16, 0.045, 2.246])
    board(
      c,
      left,
      L + 0.143,
      1.994,
      z,
      1.73,
      1.366,
      '门诊指南',
      ['挂号与咨询/01', '分诊与候诊/02', '就诊与检查/03'],
      z < 0 ? teal : '#34738e',
      ice,
      half,
    );
  const triage = counter(c, fixed, 4.907, -1.795, 4.246, 0.933, 1.029, sea, c.marble, 6);
  monitor(c, triage, -1.088, 1.029, 0.05, teal);
  monitor(c, triage, 0.781, 1.029, 0.05, teal);
  plaque(c, triage, 0, 0.599, 0.498, 2.229, 0.411, '分 诊 台   /   预 检', teal, ice);
  for (const x of [-1.971, 1.971]) box(triage, x, 1.667, -0.362, 0.049, 1.381, 0.052, c.steel);
  plaque(c, triage, 0, 2.383, -0.347, 4.153, 0.437, '←  诊 室     /     分 诊     /     电 梯  ↑', teal);
  for (let i = -1; i <= 1; i++) box(triage, 0.155, 1.082 + i * 0.021, 0.046, 0.324, 0.019, 0.249, i ? ice : teal);
  const help = counter(c, fixed, 3.998, 2.249, 4.982, 1.08, 0.956, c.wood, c.marble, 6);
  monitor(c, help, -0.344, 0.956, 0.04, teal);
  for (let i = -1; i <= 1; i++)
    box(help, -1.571 + i * 0.014, 0.978 + (i + 1) * 0.018, 0.043, 0.372, 0.017, 0.268, i ? ice : sky).rotation.y =
      0.129 * i;
  plant(help, 1.91, 0.956, 0.016, 0.466, true);
  box(help, 0, 0.521, 0.568, 4.889, 0.691, 0.069, teal, 0.034);
  sign(help, 0.081, 0.522, 0.605, 2.351, 0.386, '门 诊 · 导 诊 台', ice, teal);
  box(help, -1.653, 0.523, 0.624, 0.143, 0.476, 0.034, ice);
  box(help, -1.653, 0.523, 0.624, 0.476, 0.143, 0.034, ice);
  for (let i = 0; i < 3; i++) box(help, 1.832, 0.425 + i * 0.101, 0.607, 0.594, 0.042, 0.016, sea);
  // 门厅采用同一套线性指引，箭头沿行进方向落在地砖上。
  for (const s of [-1, 1]) {
    const x = -0.483 + s * 0.129,
      z = s > 0 ? 3.819 : 2.924,
      reach = s > 0 ? 2.955 : 3.556,
      tone = s > 0 ? sky : teal;
    box(fixed, x, 0.008, (z + F - 0.94) / 2, 0.071, 0.013, F - 0.94 - z, tone);
    box(fixed, x + s * reach * 0.5, 0.008, z, reach, 0.013, 0.069, tone);
    for (const sign of [-1, 1])
      box(fixed, x + s * (reach - 0.126), 0.008, z + 0.064 * sign, 0.298, 0.012, 0.057, tone).rotation.y =
        s * sign * 0.56;
  }
  plant(fixed, L + 0.799, 0, F - 0.816, 1.381);
  plant(fixed, 1.911, 0, B + 1.114, 1.04, true);
  plant(fixed, R - 0.659, 0, F - 0.837, 1.114, true);
  // 靠窗一列服务终端含凭条口与明示分区。
  for (let i = 0; i < 3; i++) terminal(c, -6.051 + i * 1.271, 4.235, 0.531, false, i);
  c.lightAt(-3.79, 2.999, -1.12, '#f5ffff', 10.87, 6.739);
}

// 自助机采用内凹屏、遮光沿、键盘和凭条纸口。状态灯亮度随场景时钟变化。
function terminal(c, x, z, angle, bank, index, ticket = false) {
  const { fixed, group, box, ink, steel, sign } = c;
  const g = group(fixed, x, 0, z, angle);
  const paint = bank ? blue : teal,
    border = bank ? gold : sea;
  box(g, 0, 0.051, 0, 0.842, 0.099, 0.742, ink, 0.02);
  box(g, 0, 0.908, 0, 0.799, 1.688, 0.653, bank ? '#d4d2c9' : ice, 0.036);
  box(g, 0, 1.695, 0.054, 0.842, 0.266, 0.797, paint, 0.031);
  sign(
    g,
    0,
    1.691,
    0.459,
    0.756,
    0.196,
    ticket ? '取 号' : bank ? '自 助 服 务' : ['自助挂号', '报告打印', '费用查询'][index],
    chalk,
    paint,
    false,
    null,
    true,
  );
  box(g, 0, 1.271, 0.339, 0.656, 0.501, 0.039, ink, 0.015);
  sign(
    g,
    0,
    1.274,
    0.364,
    0.583,
    0.396,
    ticket ? 'A · 028' : bank ? '新湾银行' : '滨河医院',
    ice,
    paint,
    false,
    null,
    true,
  );
  box(g, 0, 0.942, 0.342, 0.739, 0.079, 0.399, steel, 0.019);
  for (let i = -1; i <= 1; i++)
    for (let k = -1; k <= 1; k++)
      box(g, i * 0.062, 0.993, 0.439 + k * 0.058, 0.052, 0.027, 0.043, k === 1 && i === 1 ? border : ink, 0.005);
  box(g, 0, 0.751, 0.337, 0.47, 0.088, 0.038, ink, 0.01);
  box(g, 0, 0.767, 0.369, 0.281, 0.012, 0.085, ice);
  box(g, 0, 0.38, 0.331, 0.678, 0.451, 0.029, paint, 0.021);
  const socket = group(c.live, x, 0, z, angle);
  const signal = c.kit.surface('#94f1c6', { emissive: '#29dda1' });
  box(socket, 0.235, 1.553, 0.337, 0.167, 0.039, 0.034, signal, 0.009);
  // 不同自助机的指示灯错开亮起。
  c.animate((t) => {
    signal.emissiveIntensity = 0.578 + 0.572 * Math.sin(t * 2.468 + index * 1.537);
  });
  c.shade(g, 0, 0.008, 0, 1.17, 1.134, 0.64);
}

// 文件托盘的两层浅盘错开，纸张与隔边有独立厚度。
function forms(c, g, x, y, z) {
  for (const k of [0, 1]) {
    const shelf = c.group(g, x, y + k * 0.094, z - 0.055 * k);
    c.box(shelf, 0, 0.014, 0, 0.358, 0.027, 0.291, c.ink, 0.008);
    for (const u of [-1, 1]) c.box(shelf, 0.173 * u, 0.061, 0, 0.013, 0.09, 0.291, c.ink);
    for (let i = 0; i < 3; i++)
      c.box(shelf, i * 0.007, 0.032 + i * 0.011, 0.032, 0.301, 0.009, 0.216, i === 1 ? gold : chalk).rotation.y =
        0.041 * i;
    c.box(shelf, 0, 0.061, -0.144, 0.334, 0.091, 0.021, c.ink);
  }
}

// 柜台下段有凹入的传递槽，上段是整片玻璃。传声器与号牌位置逐台对齐。
function teller(c, x, z, index) {
  const { fixed, box, sign, brass, marble, steel, ink } = c;
  const g = counter(c, fixed, x, z, 2.368, 1.357, 0.902, c.darkWood, marble, 3);
  box(g, 0, 0.438, 0.682, 2.359, 0.793, 0.069, blue, 0.009);
  for (const y of [0.124, 0.751]) box(g, 0, y, 0.727, 2.344, 0.023, 0.014, brass);
  box(g, 0, 1.836, 0.031, 2.302, 1.845, 0.047, c.glass);
  for (const u of [-1, 1]) {
    box(g, u * 1.151, 1.838, 0.04, 0.069, 1.944, 0.131, brass);
    box(g, u * 0.821, 1.019, 0.047, 0.594, 0.204, 0.11, steel);
  }
  box(g, 0, 2.773, 0.023, 2.376, 0.351, 0.193, blue);
  box(g, 0, 2.617, 0.118, 2.369, 0.028, 0.034, c.bulb);
  sign(g, 0, 2.775, 0.123, 1.537, 0.246, '0' + index + '  ·  综合服务', chalk, blue, false, null, true);
  sign(g, 0, 0.442, 0.721, 0.774, 0.462, '0' + index, gold, blue);
  c.frontDisk(g, 0, 1.431, 0.061, 0.153, 0.041, steel);
  for (let k = -1; k <= 1; k++)
    for (let i = -1; i <= 1; i++) c.frontDisk(g, i * 0.054, 1.431 + k * 0.054, 0.087, 0.012, 0.02, ink, 12);
  box(g, 0, 0.91, 0.243, 0.915, 0.035, 0.383, ink, 0.01);
  box(g, 0, 0.93, 0.263, 0.808, 0.008, 0.273, steel);
  box(g, 0, 0.997, 0.056, 0.895, 0.144, 0.023, ink);
  forms(c, g, 0.737, 0.902, 0.392);
  monitor(c, g, -0.392, 0.902, -0.342, blue);
  // 柜外双座靠近写字台，柜内工作椅独立于玻璃隔断。
  for (const u of [-1, 1]) {
    const chair = c.group(g, u * 0.384, 0, 1.22);
    c.tube(chair, 0, 0.032, 0, 0.226, 0.063, steel);
    c.tube(chair, 0, 0.249, 0, 0.043, 0.434, brass);
    c.tube(chair, 0, 0.471, 0, 0.262, 0.124, '#865c48');
    c.ring(chair, 0, 0.499, 0, 0.257, 0.01, brass);
  }
  c.piece(fixed, 'officeSeat', x, z - 1.323, 0, 0.852);
}

// 四排伸缩带两边交错留口，队首通向柜台，末端朝着取号机。
function queue(c) {
  const { fixed, box, tube, brass, ink } = c;
  for (let row = 0; row < 4; row++) {
    const offset = row === 0 || row % 2 === 0 ? -0.657 : 0.657,
      z = -1.051 + row * 1.341;
    for (let j = -1; j <= 1; j++) {
      const x = -3.027 + offset + j * 1.682;
      tube(fixed, x, 0.03, z, 0.179, 0.057, ink, 0.206);
      tube(fixed, x, 0.479, z, 0.033, 0.908, c.steel);
      tube(fixed, x, 0.901, z, 0.063, 0.128, brass);
      tube(fixed, x, 0.971, z, 0.06, 0.019, blue);
      if (j < 1) box(fixed, x + 0.841, 0.876, z, 1.706, 0.083, 0.021, blue);
      if (j === 0 && row === 0) plaque(c, fixed, x, 1.197, z, 1.105, 0.374, '请在此等候', blue);
    }
  }
}

// 门厅左侧为取号与蛇形队列，右侧为等候席和刷卡设备间。完整隔墙留一道员工门。
function bank(c) {
  const { fixed, back, right, left, B, R, L, box, plant, brass } = c;
  porch(c, false);
  const stations = [1, 2, 3, 4];
  for (const k of stations) teller(c, -4.714 + (k - 1) * 2.368, -3.964, k);
  const endL = -4.714 - 1.184,
    endR = -4.714 + 3.5 * 2.368;
  for (const [a, b] of [
    [L, endL],
    [endR, R],
  ]) {
    box(fixed, (a + b) / 2, 1.471, -3.942, b - a, 2.951, 0.131, c.wood);
    box(fixed, (a + b) / 2, 2.875, -3.942, b - a, 0.174, 0.264, blue);
  }
  box(fixed, 5.971, 1.187, -3.831, 1.396, 2.374, 0.11, blue, 0.013);
  box(fixed, 5.971, 1.145, -3.756, 1.217, 2.29, 0.072, '#826149');
  box(fixed, 6.372, 1.059, -3.691, 0.178, 0.046, 0.049, brass, 0.007);
  c.sign(fixed, 5.967, 1.697, -3.71, 0.838, 0.228, '内部通道', chalk, blue);
  for (let i = 0; i < 7; i++) box(back, -6.833 + i * 0.142, 1.593, B + 0.119, 0.077, 3.181, 0.086, brass);
  plaque(c, back, -0.846, 3.249, B + 0.211, 5.384, 0.519, '新 湾 银 行    /    RIVER BANK', blue, gold);
  ticker(
    c,
    4.407,
    2.069,
    -3.816,
    1.523,
    0.468,
    stations.map((k) => 'A0' + (23 + k) + '    →    0' + k + '号'),
    blue,
    '#fcce78',
    0,
    2.638,
  );
  for (let j = 0; j < 3; j++) seats(c, 2.283, -0.924 + 1.356 * j, 4, true);
  queue(c);
  terminal(c, -1.96, 4.758, 0, true, 0, true);
  plaque(c, left, L + 0.147, 2.478, 1.126, 3.37, 0.54, '请取号后按序等候', blue, chalk, half);
  // 隔断里侧设置资料架与台灯，从背街也能辨认柜员工作区。
  for (const i of stations) {
    const x = -4.714 + (i - 1) * 2.368;
    box(back, x, 1.307, B + 0.24, 2.147, 0.574, 0.325, c.wood);
    for (let j = -3; j <= 3; j++) {
      box(
        back,
        x + 0.264 * j,
        1.311,
        B + 0.409,
        0.231,
        0.476,
        0.122,
        [blue, '#586c6f', '#704331'][j + 3 === 0 ? 0 : (j + 3) % 3],
        0.013,
      );
      box(back, x + 0.264 * j, 1.437, B + 0.475, 0.171, 0.087, 0.019, chalk);
      box(back, x + 0.264 * j, 1.109, B + 0.475, 0.153, 0.045, 0.019, brass);
    }
    for (const h of [1.036, 1.573]) box(back, x, h, B + 0.267, 2.137, 0.066, 0.47, c.wood);
  }
  for (let j = 0; j < 2; j++)
    board(
      c,
      left,
      L + 0.167,
      1.314,
      -0.18 + 2.561 * j,
      1.903,
      1.365,
      j ? '窗口指引' : '便民服务',
      j
        ? ['综合业务/01 – 04', '自助服务/右侧', '号码显示/右前方']
        : ['取号机/入口', '等候区/大厅', '咨询服务/窗口'],
      blue,
      chalk,
      half,
    );
  // 半独立自助区留一侧大开口，玻璃屏风落地并有防撞腰线。
  for (let i = 0; i < 3; i++) terminal(c, R - 0.844, -1.665 + i * 1.727, -half, true, i);
  plaque(c, right, R - 0.189, 2.472, 0.099, 4.426, 0.481, '自 助 服 务 区', blue, chalk, -half);
  box(fixed, 4.259, 1.186, 1.229, 0.052, 2.376, 3.344, c.glass);
  for (const z of [-0.449, 2.904]) box(fixed, 4.259, 1.19, z, 0.084, 2.388, 0.089, brass);
  for (const y of [0.073, 1.142, 2.367]) box(fixed, 4.259, y, 1.227, 0.078, 0.069, 3.374, blue);
  const table = counter(c, fixed, 2.467, 4.065, 2.122, 0.771, 0.954, c.wood, c.marble, 3);
  forms(c, table, -0.687, 0.954, 0);
  c.tube(table, 0.641, 1.054, 0, 0.079, 0.206, blue);
  for (let k = -1; k <= 1; k++)
    c.rod(table, [0.631, 1.078, 0], [0.637 + k * 0.069, 1.306, 0], 0.011, k ? gold : blue);
  c.sign(table, 0, 0.611, 0.403, 1.374, 0.274, '填 单 台', chalk, blue);
  plant(fixed, -6.592, 0, 4.802, 1.427);
  plant(fixed, 6.327, 0, 4.69, 1.451);
  plant(fixed, -6.609, 0, -3.061, 1.062, true);
  c.lightAt(-2.127, 2.928, 0.124, '#fff2d4', 8.732, 6.31);
}

// 三个地点只会构建本次选择的大厅。
export function decorate(c) {
  return { hospital, bank, supermarket }[c.id](c);
}
