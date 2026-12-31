import { counterSeat } from './life/stores.js';
import { streetDisplay } from './store-street.js';
import { kitchen } from './ramen-kitchen.js';
import { curve, glimmer } from './craft.js';
import { serveBowl, seasonings, drinks, ramenPrint } from './ramen-service.js';

const red = '#a73529',
  blue = '#263e55',
  paper = '#fff2cd',
  woodBrown = '#673c2a';

// 桧木台面折成 L 形，前排和侧排各自朝向内厨。候餐通道与操作通道分开。
function counter(ctx) {
  const { kit, fixed, craft } = ctx;
  const { block, ring, tube, group, rod, wood, darkWood, ink, brass, shade } = kit;
  const { maple, steel } = craft;
  const finish = kit.surface('#da5941', { roughness: 0.421 });
  // 两段柜体拼接在转角，靠厨房是递碗高台，顾客这边是宽台面和金属搁脚。
  function run(g, len, count) {
    block(g, 0, 0.491, -0.076, len, 0.921, 0.486, wood, 0.021);
    block(g, 0, 0.095, -0.066, len + 0.013, 0.187, 0.528, darkWood);
    const boards = Math.ceil(len / 0.118);
    for (let j = 0; j < boards; j++)
      block(g, ((j + 0.5) / boards - 0.5) * len, 0.511, 0.179, len / boards - 0.016, 0.659, 0.037, woodBrown);
    block(g, 0, 0.873, 0.171, len, 0.069, 0.081, brass);
    block(g, 0, 0.939, 0.151, len, 0.071, 0.516, wood, 0.014);
    block(g, 0, 1.006, 0, len, 0.102, 0.753, maple, 0.034);
    block(g, 0, 1.15, -0.334, len, 0.216, 0.078, darkWood);
    block(g, 0, 1.269, -0.328, len, 0.061, 0.193, maple, 0.016);
    rod(g, [-len * 0.466, 0.237, 0.414], [len * 0.466, 0.237, 0.414], 0.026, steel);
    for (let i = 0; i < count; i++) {
      // 折角留出回身的空间，末座与窗边椅之间可以从前排走到侧排。
      const x = count === 6 ? counterSeat(i) + 0.368 : ((i + 0.5 - count / 2) * len) / count;
      if (i % 2 === 0) rod(g, [x, 0.237, 0.167], [x, 0.237, 0.418], 0.021, steel);
      // 座椅软垫带包边、脚踏和重型底盘。
      const seat = group(g, x, 0, 0.821);
      shade(seat, 0, 0.004, 0, 0.914, 0.868, 0.55);
      tube(seat, 0, 0.028, 0, 0.191, 0.049, ink, 0.206);
      tube(seat, 0, 0.057, 0, 0.161, 0.036, steel, 0.199);
      tube(seat, 0, 0.365, 0, 0.043, 0.621, steel, 0.053);
      ring(seat, 0, 0.241, 0, 0.154, 0.014, steel);
      for (const angle of [0, 2.094, 4.189])
        rod(seat, [0, 0.24, 0], [0.15 * Math.cos(angle), 0.24, 0.15 * Math.sin(angle)], 0.009, steel);
      tube(seat, 0, 0.664, 0, 0.215, 0.073, ink, 0.182);
      tube(seat, 0, 0.731, 0, 0.213, 0.093, red, 0.219, 36);
      ring(seat, 0, 0.746, 0, 0.212, 0.009, '#ed8d6e');
      kit.oval(seat, 0, 0.771, 0, 0.212, 0.027, 0.212, finish);
      if (i % 2 === 0) drinks(ctx, g, x - 0.247, 1.057, 0.139);
      if (i % 2 === 1) seasonings(ctx, g, x, 1.057, -0.17);
      else if (i !== 0 || count === 6) serveBowl(ctx, g, x, 1.058, 0.071, i / 2);
    }
  }
  const front = group(fixed, -0.368, 0, 0.226);
  run(front, 5.526, 6);
  run(group(fixed, 2.018, 0, -1.371, Math.PI / 2), 2.436, 3);
  drinks(ctx, front, -1.436, 1.298, -0.317, true);
  drinks(ctx, front, 1.384, 1.298, -0.317, true);
  for (const x of [-2.243, 0.042, 2.188])
    for (let j = 0; j < 4; j++) {
      const z = -0.331;
      tube(front, x, 1.331 + j * 0.023, z, 0.077, 0.038, craft.ceramic, 0.059);
      ring(front, x, 1.349 + j * 0.023, z, 0.076, 0.004, blue);
    }
}

// 券卖机为纸币口、硬币槽、找零盒与逐格背光菜牌留出不同深度。饮水机在旁边。
function ticketing(ctx) {
  const { kit, craft, fixed, L, plants } = ctx;
  const { block, group, ring, tube, ink, bulb } = kit;
  const { steel, sign, frontDisk } = craft;
  const g = group(fixed, L + 0.494, 0, 2.26, Math.PI / 2);
  block(g, 0, 0.12, 0, 1.085, 0.22, 0.713, ink, 0.032);
  block(g, 0, 1.132, 0, 1.194, 1.998, 0.711, '#ebdcc1', 0.071);
  block(g, 0, 1.938, 0.362, 1.092, 0.301, 0.029, red, 0.014);
  sign(g, 0, 1.939, 0.383, 1.057, 0.258, '食 券 を お 求 め く だ さ い', paper, red, false, null, true);
  block(g, 0, 1.303, 0.363, 1.094, 0.879, 0.032, '#473f38', 0.014);
  const trays = [
    ['醤油 850', '味噌 900', '塩 850', '特製 950'],
    ['辛味 980', 'つけ麺 980', '大盛 120', '替玉 150'],
    ['味玉 100', '海苔 100', '葱 100', '焼豚 300'],
    ['餃子 380', '小丼 380', 'ご飯 150', '半炒飯 450'],
    ['ビール 550', 'お茶 180', 'ラムネ 250', '取消'],
  ];
  for (const [row, names] of trays.entries())
    for (const [i, name] of names.entries()) {
      const x = (i - 1.5) * 0.256,
        y = 1.646 - 0.173 * row;
      block(g, x, y, 0.397, 0.239, 0.141, 0.048, row > 2 ? '#c4d7c9' : '#f5d993', 0.012);
      sign(
        g,
        x,
        y + 0.018,
        0.422,
        0.225,
        0.089,
        name,
        '#393532',
        row === 0 ? '#f1c981' : row >= 3 ? '#bbd4bc' : paper,
        false,
        null,
        true,
      );
      block(g, x, y - 0.049, 0.424, 0.113, 0.014, 0.012, row === 4 && i === 3 ? red : '#7bc4ad');
    }
  block(g, -0.189, 0.709, 0.386, 0.643, 0.218, 0.065, ink, 0.012);
  block(g, -0.209, 0.731, 0.426, 0.431, 0.043, 0.04, steel);
  block(g, -0.204, 0.737, 0.444, 0.396, 0.029, 0.037, '#22262a');
  frontDisk(g, 0.343, 0.72, 0.422, 0.099, 0.064, steel);
  block(g, 0.343, 0.72, 0.457, 0.017, 0.133, 0.019, ink);
  block(g, -0.278, 0.417, 0.376, 0.397, 0.193, 0.051, ink, 0.023);
  block(g, -0.278, 0.359, 0.426, 0.409, 0.057, 0.122, steel);
  block(g, 0.275, 0.413, 0.377, 0.359, 0.109, 0.051, '#535452', 0.014);
  sign(g, 0.274, 0.536, 0.368, 0.291, 0.085, 'おつり', '#263932', '#ebdcc1');
  // 入口方向看到的是券机侧面。侧贴、维护门、铭牌、锁孔与背面散热槽都随柜体转动。
  const panel = group(g, -0.598, 0, 0, -Math.PI / 2),
    rear = group(g, 0, 0, -0.356, Math.PI);
  block(panel, 0, 1.251, 0.003, 0.615, 1.542, 0.013, '#8c3e2e', 0.014);
  // 券机侧面用靛蓝波纹与圆形店印，远看也能和餐桌上的菜单、门外招牌区分。
  sign(panel, 0, 1.523, 0.011, 0.57, 0.846, '麺処凪 · 入口', paper, blue, false, (c, w, h) => {
    c.strokeStyle = '#446681';
    c.lineWidth = w * 0.009;
    for (let j = 0; j < 12; j++)
      for (let i = -1; i < 5; i++) {
        for (let k = 0; k < 4; k++) {
          c.beginPath();
          c.arc(
            (i + (j % 2) * 0.5) * w * 0.263,
            (j + 1) * h * 0.091,
            w * (0.029 + k * 0.033),
            Math.PI,
            2 * Math.PI,
          );
          c.stroke();
        }
      }
    c.fillStyle = paper;
    c.beginPath();
    c.arc(w * 0.5, h * 0.362, w * 0.34, 0, Math.PI * 2);
    c.fill();
    c.textAlign = 'center';
    c.font = 'bold ' + w * 0.463 + 'px serif';
    c.fillStyle = blue;
    c.fillText('凪', w * 0.5, h * 0.467);
    c.fillStyle = paper;
    c.font = 'bold ' + w * 0.125 + 'px serif';
    c.fillText('自 家 製 麺', w * 0.5, h * 0.731);
    c.font = 'bold ' + w * 0.108 + 'px serif';
    c.fillText('食 券 販 売 機', w * 0.5, h * 0.891);
  });
  sign(panel, 0, 0.812, 0.011, 0.471, 0.326, '営業中', paper, '#8c3e2e');
  block(rear, 0, 1.107, 0.003, 1.014, 1.768, 0.014, '#b5a791', 0.016);
  block(rear, 0, 1.107, 0.014, 0.993, 1.747, 0.012, '#d7ccb4', 0.011);
  for (const y of [0.498, 1.751])
    for (let j = -3; j <= 3; j++) {
      block(rear, 0, y + j * 0.039, 0.023, 0.739, 0.019, 0.018, '#807462');
      block(rear, 0, y + j * 0.039 + 0.01, 0.034, 0.759, 0.014, 0.026, '#e5dcc6');
    }
  for (const x of [-0.462, 0.462])
    for (const y of [0.294, 1.91]) frontDisk(rear, x, y, 0.019, 0.013, 0.011, steel, 10);
  frontDisk(rear, 0.428, 1.023, 0.029, 0.035, 0.018, ink);
  sign(rear, 0, 1.243, 0.023, 0.623, 0.404, '食券のご案内', paper, blue);
  sign(rear, 0, 0.936, 0.023, 0.613, 0.152, '入口側でお求めください', blue, paper);
  // 菱形接水盘和倒扣的冷水杯。
  const water = group(fixed, L + 0.436, 0, 0.776, Math.PI / 2);
  block(water, 0, 0.458, 0, 1.016, 0.912, 0.651, kit.wood, 0.021);
  block(water, 0, 0.931, 0, 1.089, 0.044, 0.683, steel);
  block(water, -0.184, 1.375, -0.032, 0.538, 0.818, 0.483, '#e6e0d9', 0.041);
  block(water, -0.184, 1.298, 0.226, 0.433, 0.515, 0.099, '#394c58', 0.031);
  block(water, -0.182, 1.684, 0.214, 0.384, 0.073, 0.041, bulb);
  tube(water, -0.181, 1.502, 0.292, 0.026, 0.141, steel);
  block(water, -0.181, 1.043, 0.264, 0.412, 0.058, 0.212, steel, 0.016);
  for (let j = 0; j < 10; j++) block(water, -0.35 + j * 0.038, 1.073, 0.291, 0.014, 0.008, 0.137, '#36414a');
  for (const x of [0.218, 0.349])
    for (let j = 0; j < 7; j++) {
      tube(water, x, 1.007 + 0.037 * j, 0.078, 0.046, 0.094, '#82a7a3', 0.052, 16);
      ring(water, x, 1.052 + 0.037 * j, 0.078, 0.045, 0.004, '#c1dad3');
    }
  for (let j = 0; j < 8; j++) block(water, -0.182, 1.243 + j * 0.039, -0.277, 0.326, 0.016, 0.011, '#676c68');
  sign(group(water, -0.18, 1.594, -0.278, Math.PI), 0, 0, 0, 0.33, 0.101, '冷水', paper, blue);
  plants.plant(water, 0.279, 0.956, -0.173, 0.39);
}

// 两人桌在侧面靠窗，客人从吧台后方通行。椅背有木曲面和横撑。
function windowTable(ctx) {
  const { kit, craft, fixed } = ctx;
  const { group, block, tube, rod, wood, darkWood, ink, shade } = kit;
  const g = group(fixed, 3.462, 0, 2.296);
  block(g, 0, 0.041, 0, 0.704, 0.074, 0.528, ink, 0.034);
  tube(g, 0, 0.409, 0, 0.071, 0.697, ink);
  block(g, 0, 0.779, 0, 1.157, 0.089, 0.916, craft.maple, 0.036);
  shade(g, 0, 0.006, 0, 1.925, 1.513);
  for (const s of [-1, 1]) {
    const chair = group(g, s * 0.756, 0, 0, (s * Math.PI) / 2);
    for (const a of [-1, 1])
      for (const b of [-1, 1])
        rod(chair, [a * 0.232, 0.006, b * 0.222], [a * 0.194, 0.454, b * 0.187], 0.027, darkWood, 0.036);
    block(chair, 0, 0.456, 0, 0.51, 0.092, 0.481, wood, 0.037);
    block(chair, 0, 0.517, 0, 0.486, 0.065, 0.443, red, 0.036);
    for (const x of [-0.211, 0.211]) rod(chair, [x, 0.438, 0.201], [x, 0.953, 0.267], 0.027, darkWood);
    for (let j = 0; j < 3; j++)
      curve(
        kit,
        chair,
        [
          [-0.241, 0.887 + j * 0.047, 0.219],
          [0, 0.887 + j * 0.047, 0.283],
          [0.241, 0.887 + j * 0.047, 0.219],
        ],
        0.029,
        wood,
      );
    serveBowl(ctx, g, s * 0.317, 0.825, 0.089, s < 0 ? 1 : 0);
    drinks(ctx, g, s * 0.427, 0.825, -0.219);
  }
  seasonings(ctx, g, 0, 0.826, -0.354);
}

// 后场碗架、价目木牌、入口暖帘、海报和壁板构成同一家临街面馆的室内立面。
function fittings(ctx) {
  const { kit, craft, back, right, left, front, plants, fixed, B, L } = ctx;
  const { block, wood, group, darkWood, ink, tube, ring, rod, brass } = kit;
  const { sign, ceramic } = craft;
  for (const [wall, span] of [
    [right, 7.3],
    [left, 7.3],
    [back, 9.54],
  ]) {
    block(wall, 0, 0.527, 0.109, span, 1.053, 0.056, darkWood);
    for (let i = 0.042; i < span; i += 0.112)
      block(wall, i - span * 0.5, 0.53, 0.157, 0.084, 1.024, 0.046, wood);
    block(wall, 0, 1.071, 0.155, span, 0.061, 0.116, darkWood);
    block(wall, 0, 2.913, 0.11, span, 0.087, 0.119, darkWood);
    for (const s of [-1, 1]) block(wall, s * (span * 0.5 - 0.036), 1.594, 0.123, 0.112, 3.003, 0.147, wood);
  }
  // 在后厨小砖上方露出店名与竖排木牌，冷盘和开水壶在下方取用。
  const rack = group(fixed, 3.308, 0, B + 0.51);
  block(rack, 0, 0.537, 0, 2.538, 1.021, 0.53, darkWood, 0.02);
  for (let i = -1; i <= 1; i++) {
    const x = i * 0.831;
    block(rack, x, 0.534, 0.274, 0.797, 0.818, 0.052, wood, 0.018);
    block(rack, x, 0.762, 0.327, 0.327, 0.035, 0.069, brass, 0.013);
  }
  block(rack, 0, 1.078, 0, 2.596, 0.066, 0.62, craft.maple, 0.015);
  block(rack, 0, 1.457, -0.016, 2.616, 0.051, 0.54, wood);
  for (let j = -3; j <= 3; j++) {
    for (const y of [1.111, 1.484]) {
      const x = j * 0.339;
      if (y > 1.2 && j === 3) {
        plants.plant(rack, x, y, 0.046, 0.49);
        continue;
      }
      if (y < 1.2 && j < -1) {
        drinks(ctx, rack, x, y, 0, true);
        continue;
      }
      for (let k = 0; k < 4; k++) {
        tube(rack, x, y + 0.049 + k * 0.044, 0, 0.141, 0.093, ceramic, 0.077);
        ring(rack, x, y + 0.093 + k * 0.044, 0, 0.14, 0.006, j % 2 ? blue : red);
      }
    }
  }
  for (const s of [-1, 1]) block(rack, s * 1.264, 1.331, 0.041, 0.058, 0.417, 0.452, darkWood);
  block(back, 3.266, 2.289, 0.165, 2.674, 1.059, 0.089, darkWood, 0.017);
  sign(back, 3.265, 2.292, 0.218, 2.539, 0.915, '麺 処　凪', paper, blue);
  // 碗柜背面镶入木格和拉手，剖开后墙时仍然完整。
  for (const side of [-1, 1]) {
    block(rack, side * 0.608, 0.537, -0.272, 1.151, 0.864, 0.021, wood, 0.012);
    for (let k = -3; k <= 3; k++)
      block(rack, side * 0.608 + k * 0.138, 0.52, -0.295, 0.039, 0.698, 0.031, darkWood);
    block(rack, side * 0.608, 0.932, -0.301, 0.319, 0.026, 0.044, brass);
  }
  const dishes = [
    '中華そば',
    '塩そば',
    '味噌そば',
    '辛味噌',
    'つけ麺',
    '焼き餃子',
    '半炒飯',
    '味付玉子',
    '生ビール',
  ];
  // 菜单独占从吧台到窗边的墙面，海报放在另一侧，不相互覆盖。
  block(right, 1.032, 2.072, 0.116, 3.617, 1.446, 0.044, darkWood, 0.014);
  const prices = ['850', '850', '900', '980', '980', '380', '450', '100', '550'];
  for (let i = 0; i < dishes.length; i++) {
    const x = -0.513 + i * 0.386;
    const p = group(right, x, 0, 0.158);
    block(p, 0, 2.073, 0, 0.323, 1.342, 0.067, wood, 0.01);
    sign(p, 0, 2.218, 0.036, 0.301, 0.926, dishes[i], i === 0 || i === 5 ? red : ink, '#ebcc96', true);
    sign(p, 0, 1.584, 0.036, 0.306, 0.298, prices[i] + '円', ink, '#ebcc96');
    craft.frontDisk(p, 0, 2.69, 0.042, 0.013, 0.01, brass, 10);
  }
  // 折叠暖帘朝向室内，顾客进店方向和同一处门槛对齐。
  rod(front, [0.91, 2.446, 0.112], [3.04, 2.446, 0.112], 0.029, wood);
  for (let j = 0; j < 5; j++) {
    const x = 1.976 + (j - 2) * 0.371;
    const p = group(front, x, 0, 0.125, (j - 2) * 0.073);
    block(p, 0, 2.171, 0, 0.355, 0.526, 0.019, blue);
    sign(p, 0, 2.163, 0.011, 0.317, 0.423, Array.from('中華そば凪')[j], paper, blue, true);
    block(p, 0, 1.943, 0.013, 0.352, 0.015, 0.005, '#b8b6a3');
  }
  for (const [wall, x] of [
    [left, -2.177],
    [right, -1.382],
    [right, -2.673],
  ]) {
    const y = wall === left ? 2.468 : 2.038,
      h = wall === left ? 0.953 : 1.346,
      w = h * 0.735;
    block(wall, x, y, 0.142, w + 0.094, h + 0.094, 0.064, darkWood, 0.016);
    if (wall === right && x < -2.1) sign(wall, x, y, 0.183, w, h, '本日も営業中', paper, '#30505d', true);
    else sign(wall, x, y, 0.183, w, h, '特製醤油そば', paper, red, false, ramenPrint);
  }
  // 窗上沿的店印、木格和灯笼托座从后厨方向可见。
  block(front, -1.584, 2.854, 0.102, 3.533, 0.527, 0.082, darkWood, 0.024);
  sign(front, -1.584, 2.854, 0.149, 3.322, 0.436, '自家製麺   中華そば   凪', paper, blue);
  for (const x of [-4.349, -3.988, 0.698, 3.29, 3.632, 3.971, 4.315])
    block(front, x, 2.821, 0.121, 0.052, 0.554, 0.069, darkWood);
  // 顾客从入口能看到食券和自助饮水的小标记。
  sign(left, -0.742, 2.019, 0.157, 0.831, 0.279, 'お冷はこちら', blue, paper);
  plants.plant(fixed, L + 0.578, 0, 3.238, 0.589);
  plants.hanging(back, -3.891, 2.867, 0.486);
}

// 纸灯笼的透光灯罩、束口和竹篾独立建模，灯光位置固定在台面上方。
function lighting(ctx) {
  const { kit, craft, high, lights } = ctx;
  const { tube, ring, oval, block, group, ink, bulb, darkWood, brass } = kit;
  const lantern = kit.surface('#d44524', { emissive: '#f45c24', emissiveIntensity: 0.45, roughness: 0.69 });
  // 档口左右各一盏提灯，与街面红灯笼呼应。
  function pendant(x, z, text) {
    const g = group(high, x, 0, z);
    tube(g, 0, 2.878, 0, 0.014, 0.578, ink);
    oval(g, 0, 2.332, 0, 0.229, 0.363, 0.229, lantern);
    for (let j = -6; j <= 6; j++)
      ring(g, 0, 2.332 + j * 0.045, 0, 0.23 * Math.sqrt(1 - ((j * 0.045) / 0.363) ** 2), 0.0058, '#9a3021');
    for (const y of [1.998, 2.661]) tube(g, 0, y, 0, 0.125, 0.089, ink);
    tube(g, 0, 1.948, 0, 0.078, 0.018, bulb);
    // 竖排字沿灯笼曲率分别贴附。
    for (const [j, ch] of Array.from(text).entries()) {
      const y = ((text.length - 1) / 2 - j) * 0.136,
        depth = 0.237 * Math.sqrt(1 - (y / 0.363) ** 2);
      const label = craft.sign(
        g,
        0,
        2.332 + y,
        depth,
        0.15,
        0.134,
        ch,
        '#332426',
        '#e86337',
        false,
        null,
        true,
      );
      label.rotation.x = -y * 1.761;
    }
    glimmer(kit, g, 0, 2.225, 0.167, 0.971, 0.91);
    lights.lightAt(x, 1.856, z, '#ffb15d', 4.18, 3.623);
  }
  block(high, -0.35, 3.02, -0.536, 5.894, 0.138, 0.145, darkWood, 0.015);
  // 支撑从递碗台两端向上接到照明横梁，避开席位和备餐面。
  for (const x of [-3.046, 2.331]) {
    kit.rod(high, [x, 1.16, -0.107], [x, 3.034, -0.107], 0.029, darkWood);
    kit.rod(high, [x, 3.034, -0.107], [x, 3.034, -0.608], 0.031, darkWood);
    kit.rod(high, [x, 2.622, -0.107], [x, 2.994, -0.495], 0.017, brass);
  }
  pendant(-2.652, -0.534, 'らーめん');
  pendant(2.011, -0.534, '餃子');
  for (const x of [-1.746, -0.351, 1.062]) {
    tube(high, x, 2.789, -0.524, 0.012, 0.497, ink);
    tube(high, x, 2.539, -0.524, 0.052, 0.143, brass);
    tube(high, x, 2.399, -0.524, 0.066, 0.176, ink, 0.214);
    ring(high, x, 2.308, -0.524, 0.211, 0.009, brass);
    oval(high, x, 2.303, -0.524, 0.108, 0.044, 0.108, bulb);
    glimmer(kit, high, x, 2.292, -0.524, 0.886, 0.82);
    lights.lightAt(x, 2.144, 0.085, '#ffd994', 3.891, 3.873);
  }
  lights.lightAt(-0.744, 2.003, -2.617, '#ffe6be', 6.28, 4.087);
  lights.lightAt(3.411, 2.314, 2.074, '#ffe0a2', 7.13, 4.024);
  lights.lightAt(-3.527, 2.339, 2.121, '#ffdfaf', 5.791, 3.726);
}

// 入店从完整的用餐区开始，所有食具均为静态陈设，不引入雇员、交易或额外存档。
export function noodleBar(ctx) {
  kitchen(ctx);
  counter(ctx);
  ticketing(ctx);
  windowTable(ctx);
  fittings(ctx);
  lighting(ctx);
  streetDisplay(ctx, true, ramenPrint);
}
