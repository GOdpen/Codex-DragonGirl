import { curve, pottery } from './craft.js';

const vermilion = '#ab3929',
  indigo = '#294353';

// 面碗从胚底旋转到内沿，汤面之上的卷面、叉烧、海苔、溏心蛋及葱圈都可侧看。
export function serveBowl(ctx, parent, x, y, z, variant = 0) {
  const { kit, craft } = ctx;
  const { group, tube, ring, oval, block, rod, shade } = kit;
  const g = group(parent, x, y, z, variant * 0.218 - 0.14);
  const rim = variant % 2 ? indigo : vermilion;
  shade(g, 0, 0.003, 0, 0.517, 0.474, 0.63);
  pottery(
    kit,
    g,
    0,
    0,
    0,
    [
      [0, 0.003],
      [0.068, 0.003],
      [0.072, 0.021],
      [0.097, 0.038],
      [0.137, 0.076],
      [0.172, 0.129],
      [0.169, 0.139],
      [0.159, 0.138],
      [0.151, 0.12],
      [0.137, 0.101],
      [0.096, 0.061],
      [0.054, 0.038],
      [0, 0.038],
    ],
    craft.ceramic,
    44,
  );
  for (const [r, h, band] of [
    [0.162, 0.114, 0.003],
    [0.169, 0.127, 0.004],
    [0.167, 0.138, 0.002],
  ])
    ring(g, 0, h, 0, r, band, rim);
  tube(g, 0, 0.111, 0, 0.151, 0.008, variant === 1 ? '#d3ac70' : variant === 2 ? '#ba5935' : '#965428', 0.148, 42);
  // 每条曲线在汤面有两个出汤点，保留中央浇头下面的汤色。
  for (let i = -5; i <= 5; i++) {
    const path = [];
    for (let j = 0; j <= 12; j++) {
      const a = (j / 12) * Math.PI;
      path.push([
        0.108 * Math.cos(a),
        0.115 + 0.006 * Math.sin(j * 1.738 + i * 0.72) + 0.006 * Math.sin(a),
        i * 0.015 + 0.009 * Math.sin(a * 5 + i),
      ]);
    }
    curve(kit, g, path, 0.0036, i % 3 ? '#f7cf74' : '#fbe6a1');
  }
  for (let i = 0; i < 2; i++) {
    const meat = group(g, -0.067 + i * 0.069, 0.127 + i * 0.008, -0.035);
    meat.rotation.z = 0.096;
    meat.rotation.x = -0.15;
    tube(meat, 0, 0, 0, 0.052, 0.012, '#974a2c', 0.05);
    tube(meat, 0, 0.006, 0, 0.046, 0.005, '#d99167');
    const swirl = [];
    for (let k = 0; k <= 17; k++) {
      const a = k * 0.632,
        r = 0.006 + 0.00203 * k;
      swirl.push([r * Math.cos(a), 0.009, r * Math.sin(a)]);
    }
    curve(kit, meat, swirl, 0.0031, '#f1c699');
  }
  const egg = group(g, 0.077, 0.128, 0.034, -0.623);
  egg.rotation.x = 0.227;
  oval(egg, 0, 0, 0, 0.034, 0.019, 0.047, craft.ceramic);
  oval(egg, 0, 0.016, 0.005, 0.022, 0.007, 0.023, '#ff9c27');
  for (let j = 0; j < 2; j++) {
    const nori = group(g, 0.048 + j * 0.051, 0.169, -0.103 + j * 0.032, -0.382 - j * 0.394);
    nori.rotation.x = -0.363;
    block(nori, 0, 0, 0, 0.071, 0.097, 0.004, '#253932');
    for (let k = -2; k <= 2; k++) block(nori, 0.012 * k, 0, 0.002, 0.0014, 0.082, 0.002, '#485038');
  }
  for (let j = 0; j < 12; j++) {
    const a = j * 2.4,
      r = 0.007 + 0.008 * (j % 4);
    ring(
      g,
      -0.046 + r * Math.cos(a),
      0.127 + j * 0.0017,
      0.059 + r * Math.sin(a),
      0.007,
      0.0025,
      j % 2 ? '#618743' : '#a4c954',
    );
  }
  for (let j = 0; j < 3; j++)
    block(g, 0.012 + j * 0.011, 0.125, 0.077, 0.009, 0.009, 0.041, '#dd9651').rotation.y = -0.294;
  oval(g, -0.114, 0.127, 0.013, 0.023, 0.014, 0.044, vermilion);
  curve(
    kit,
    g,
    [
      [-0.113, 0.132, 0.052],
      [-0.124, 0.143, 0.098],
      [-0.132, 0.164, 0.154],
      [-0.139, 0.178, 0.161],
    ],
    0.009,
    vermilion,
  );
  for (let j = 0; j < 2; j++)
    rod(g, [0.188, 0.012, -0.093], [0.211 + j * 0.015, 0.012, 0.138], 0.0032, '#79432c', 0.006);
}

// 左右两侧都能取到酱油、醋、辣油、胡椒和竹筷，瓶口带小盖和细嘴。
export function seasonings(ctx, parent, x, y, z, yaw = 0) {
  const { kit, craft } = ctx;
  const { group, block, tube, ring, rod, oval, ink, cream } = kit;
  const g = group(parent, x, y, z, yaw);
  block(g, 0, 0.012, 0, 0.465, 0.024, 0.163, ink, 0.013);
  for (const [i, tint] of ['#5b3023', '#c7854a', '#a33523'].entries()) {
    const x0 = -0.175 + i * 0.091;
    tube(g, x0, 0.075, 0, 0.033, 0.099, tint, 0.04, 16);
    tube(g, x0, 0.133, 0, 0.025, 0.026, tint, 0.033, 16);
    tube(g, x0, 0.091, 0, 0.037, 0.043, i === 2 ? '#e4a851' : cream, 0.039, 16);
    tube(g, x0, 0.147, 0, 0.038, 0.017, i === 1 ? ink : vermilion, 0.034, 16);
    rod(g, [x0, 0.149, 0], [x0 - 0.021, 0.161, 0.035], 0.008, ink);
    block(g, x0, 0.093, 0.039, 0.014, 0.033, 0.005, tint);
  }
  tube(g, 0.082, 0.065, 0.012, 0.029, 0.083, '#e2d3ae', 0.03, 16);
  oval(g, 0.082, 0.114, 0.012, 0.03, 0.022, 0.031, craft.steel);
  tube(g, 0.167, 0.099, 0, 0.056, 0.153, indigo, 0.048, 18);
  ring(g, 0.167, 0.172, 0, 0.056, 0.005, cream);
  for (let j = 0; j < 21; j++) {
    const a = j * 2.399,
      r = 0.007 + Math.sqrt(j) * 0.0079;
    rod(
      g,
      [0.167 + r * Math.cos(a), 0.164, r * Math.sin(a)],
      [0.167 + 1.28 * r * Math.cos(a), 0.263 + (j % 5) * 0.0047, 1.28 * r * Math.sin(a)],
      0.0041,
      j % 4 ? '#efd29d' : '#cd955b',
      0.0049,
    );
  }
}

// 壶身有亮釉、把手和盖，配套水杯在座位右侧。
export function drinks(ctx, parent, x, y, z, pitcher = false) {
  const { kit } = ctx;
  const { group, tube, ring, oval } = kit;
  const g = group(parent, x, y, z);
  if (pitcher) {
    tube(g, 0, 0.119, 0, 0.073, 0.236, '#527079', 0.088);
    tube(g, 0, 0.242, 0, 0.081, 0.026, '#30464e');
    oval(g, 0, 0.258, 0, 0.08, 0.027, 0.081, indigo);
    curve(
      kit,
      g,
      [
        [0.067, 0.224, 0],
        [0.116, 0.213, 0],
        [0.127, 0.091, 0],
        [0.082, 0.069, 0],
      ],
      0.011,
      indigo,
    );
    kit.block(g, -0.076, 0.236, 0, 0.069, 0.021, 0.047, indigo, 0.01).rotation.z = -0.272;
  } else {
    tube(g, 0, 0.054, 0, 0.044, 0.103, '#87afa9', 0.036);
    tube(g, 0, 0.102, 0, 0.042, 0.005, '#42797a');
    ring(g, 0, 0.106, 0, 0.043, 0.003, '#d6efe0');
  }
}

// 票机、墙上的定食海报共用店内照片风格的小插画，按印刷尺寸绘制原创食物图案。
export function ramenPrint(c, w, h) {
  const x = w * 0.49,
    y = h * 0.406,
    r = Math.min(w, h) * 0.381;
  // 绘制汤碗、面条和各层配菜的圆形局部。
  function disk(dx, dy, size, shade) {
    c.fillStyle = shade;
    c.beginPath();
    c.arc(x + r * dx, y + r * dy, size * r, 0, 2 * Math.PI);
    c.fill();
  }
  c.fillStyle = '#893730';
  c.fillRect(0, 0, w, h);
  for (const [size, tint] of [
    [1, '#fdf2d7'],
    [0.91, '#1f3541'],
    [0.886, '#f9e4b3'],
    [0.83, '#a4612c'],
  ])
    disk(0, 0, size, tint);
  c.strokeStyle = '#f7c666';
  c.lineWidth = r * 0.025;
  for (let j = 0; j < 7; j++) {
    c.beginPath();
    c.arc(x, y, (0.2 + j * 0.095) * r, 0.03 * j, Math.PI * 1.59 + j * 0.245);
    c.stroke();
  }
  c.fillStyle = '#1c3132';
  c.fillRect(x - 0.36 * r, y - 0.92 * r, 0.654 * r, 0.456 * r);
  for (const [u, v] of [
    [-0.466, -0.181],
    [-0.149, -0.218],
    [0.167, -0.17],
  ]) {
    disk(u, v, 0.234, '#753b23');
    disk(u, v, 0.202, '#e4a477');
    disk(u, v, 0.154, '#f9d8af');
    disk(u, v, 0.091, '#ab654a');
  }
  disk(0.363, 0.246, 0.251, '#fff8d8');
  disk(0.357, 0.24, 0.139, '#f49e34');
  for (let j = 0; j < 18; j++)
    disk(
      -0.241 + 0.224 * Math.cos(j * 2.384),
      0.339 + 0.129 * Math.sin(j * 4.416),
      0.048,
      j % 3 ? '#7c9a52' : '#acbb62',
    );
  c.fillStyle = '#fff3d4';
  c.textAlign = 'center';
  c.font = 'bold ' + w * 0.124 + 'px serif';
  c.fillText('特製 醤油そば', w / 2, h * 0.835, w * 0.905);
  c.fillStyle = '#f6cf7e';
  c.font = 'bold ' + w * 0.086 + 'px serif';
  c.fillText('味玉入り　九五〇円', w / 2, h * 0.932, w * 0.89);
}
