import { curve, pottery } from './craft.js';

// 热厨靠墙集中在排烟罩下，和面向吧台的配菜台之间保留连续的操作通道。
export function kitchen(ctx) {
  const { kit, craft, back, B, fixed, mini, left } = ctx;
  const { brass, ink, bulb, wood, cream, block, tube, ring, rod, oval, group } = kit;
  const { stainless, steel, ceramic, tiles, sign, frontDisk } = craft;
  const backsplash = tiles(['#48807c', '#54867e', '#39766e', '#669286', '#507b70'], 20, 11, '#bbc3ac', 0.252);
  // 后墙亮面小砖、金属挡油板、抽风格栅、灯条和回风管。
  block(back, -1.403, 1.467, 0.074, 6.703, 2.796, 0.054, backsplash);
  block(back, -0.683, 1.492, 0.117, 4.576, 1.127, 0.039, stainless);
  for (let j = 0; j < 3; j++) block(back, -2.922 + j * 2.217, 1.496, 0.141, 0.018, 1.113, 0.031, steel);
  const hood = group(back, -0.685, 0, 0);
  block(hood, 0, 2.402, 0.498, 4.745, 0.547, 0.892, steel, 0.071);
  block(hood, 0, 2.15, 0.548, 4.846, 0.112, 1.142, stainless, 0.03);
  block(hood, 0, 2.429, 0.948, 4.382, 0.292, 0.021, '#393c3e');
  for (let j = 0; j < 62; j++)
    block(hood, (j - 30.5) * 0.069, 2.431, 0.975, 0.029, 0.274, 0.051, steel).rotation.z = -0.168;
  for (const x of [-1.311, 1.311]) {
    tube(hood, x, 2.851, 0.382, 0.196, 0.499, stainless);
    for (let j = 0; j < 6; j++) ring(hood, x, 2.711 + j * 0.052, 0.382, 0.202, 0.012, steel);
    block(hood, x, 2.083, 0.941, 1.798, 0.017, 0.109, bulb);
  }
  for (const z of [0.186, 0.233]) rod(back, [-2.954, 1.936, z], [1.505, 1.936, z], 0.016, steel);
  for (let i = 0; i < 7; i++) {
    const x = -2.7 + i * 0.443;
    ring(back, x, 1.914, 0.259, 0.039, 0.007, ink, false);
    rod(back, [x, 1.897, 0.268], [x, 1.536, 0.292], 0.013, i % 3 === 0 ? wood : steel);
    if (i % 2) oval(back, x, 1.49, 0.306, 0.08, 0.096, 0.03, steel);
    else frontDisk(back, x, 1.447, 0.293, 0.091, 0.037, stainless);
  }
  // 立式冷藏柜，区分冷冻格、冷藏格、温控器和门封。
  const fridge = group(fixed, -3.922, 0, B + 0.68);
  block(fridge, 0, 1.193, 0, 1.354, 2.285, 1.007, stainless, 0.04);
  block(fridge, 0, 2.167, 0.524, 1.268, 0.247, 0.045, '#384043', 0.018);
  for (let k = 0; k < 7; k++) block(fridge, -0.17, 2.078 + k * 0.029, 0.554, 0.831, 0.011, 0.023, steel);
  sign(fridge, 0.411, 2.164, 0.549, 0.263, 0.151, '−18°', '#cdeedb', '#253334', false, null, true);
  for (const x of [-0.323, 0.323])
    for (const h of [0.608, 1.542]) {
      block(fridge, x, h, 0.516, 0.637, 0.92, 0.065, steel, 0.017);
      block(fridge, x * 0.147, h, 0.564, 0.057, 0.393, 0.079, ink, 0.023);
      tube(fridge, x * 1.59, 0.061, 0.36, 0.042, 0.124, steel);
    }
  // 冰箱的侧面与后背有散热百叶、铭牌及可拆检修盖。
  const service = group(fridge, 0, 0, -0.51, Math.PI);
  block(service, 0, 1.106, 0, 1.231, 1.936, 0.028, '#778284', 0.018);
  block(service, 0, 1.106, 0.014, 1.179, 1.887, 0.021, stainless, 0.012);
  for (let j = 0; j < 11; j++) block(service, 0, 1.549 + j * 0.039, 0.034, 0.953, 0.023, 0.038, '#5e696e');
  for (const s of [-1, 1]) {
    block(fridge, s * 0.681, 1.096, 0, 0.021, 1.97, 0.869, '#778283');
    block(fridge, s * 0.694, 1.096, 0, 0.016, 1.933, 0.843, stainless);
    for (let j = 0; j < 7; j++) block(fridge, s * 0.709, 0.319 + j * 0.048, 0, 0.032, 0.024, 0.642, '#58656c');
    block(fridge, s * 0.711, 1.788, 0.121, 0.022, 0.167, 0.308, '#d5d7cb');
  }
  for (let j = -3; j <= 3; j++) block(service, j * 0.128, 0.761, 0.043, 0.044, 0.917, 0.047, steel);
  // 灶前各自的燃气调节钮和熄火保护面板。
  function range(x, w, h) {
    const g = group(fixed, x, 0, B + 0.671);
    for (const x0 of [w * 0.43, -w * 0.43])
      for (const z of [-0.303, 0.302]) tube(g, x0, 0.139, z, 0.047, 0.271, steel);
    block(g, 0, h / 2 + 0.099, 0, w, h - 0.22, 0.854, stainless, 0.018);
    block(g, 0, h, 0, w + 0.013, 0.071, 0.896, steel, 0.02);
    block(g, 0, h - 0.157, 0.432, w - 0.061, 0.206, 0.056, steel, 0.014);
    for (const x0 of [-0.31, 0, 0.31]) {
      frontDisk(g, x0 * w, h - 0.147, 0.482, 0.052, 0.063, ink);
      block(g, x0 * w, h - 0.143, 0.519, 0.009, 0.045, 0.008, '#d59464');
    }
    block(g, 0, h - 0.311, 0.429, w * 0.838, 0.061, 0.021, '#3d4445');
    return g;
  }
  // 两口高汤锅有卷边、锅耳、汤面、葱段、木勺和含气泡的浮油。
  const stoves = range(-2.078, 1.843, 0.593);
  for (const s of [-1, 1]) {
    const pot = group(stoves, s * 0.431, 0.632, 0.017);
    tube(pot, 0, 0.029, 0, 0.35, 0.071, ink);
    ring(pot, 0, 0.096, 0, 0.244, 0.014, '#5798c5');
    const top = s > 0 ? 0.686 : 0.794;
    pottery(
      kit,
      pot,
      0,
      0.097,
      0,
      [
        [0, 0],
        [0.276, 0],
        [0.329, 0.032],
        [0.327, top - 0.053],
        [0.341, top - 0.017],
        [0.339, top],
        [0.316, top],
        [0.313, top - 0.1],
        [0.3, 0.116],
      ],
      steel,
      44,
    );
    for (const dir of [-1, 1])
      curve(
        kit,
        pot,
        [
          [dir * 0.312, top - 0.063, -0.099],
          [dir * 0.394, top - 0.049, -0.089],
          [dir * 0.394, top - 0.049, 0.089],
          [dir * 0.312, top - 0.063, 0.099],
        ],
        0.017,
        stainless,
      );
    tube(pot, 0, top + 0.029, 0, 0.311, 0.013, s > 0 ? '#c68b4e' : '#905623', 0.311, 42);
    for (let j = 0; j < 14; j++) {
      const a = j * 2.42,
        r = 0.069 + (j % 6) * 0.039;
      oval(
        pot,
        r * Math.cos(a),
        top + 0.04,
        r * Math.sin(a),
        0.014 + (j % 3) * 0.013,
        0.005,
        0.016,
        j % 2 ? '#eab05e' : '#fbdb81',
      );
    }
    rod(pot, [0.024, top - 0.049, -0.036], [0.227, top + 0.48, 0.153], 0.018, wood, 0.031);
    ring(pot, 0, top + 0.084, 0, 0.34, 0.016, stainless);
  }
  // 煮面槽有六个独立滤网、圆孔、不锈钢边沿及向外错开的木握把。
  const boiler = range(-0.39, 1.438, 0.846);
  block(boiler, 0, 0.893, 0, 1.204, 0.043, 0.743, '#738183', 0.008);
  for (const x of [-0.387, 0, 0.387])
    for (const s of [-1, 1]) {
      const z = s * 0.176;
      tube(boiler, x, 0.934, z, 0.155, 0.054, ink, 0.157);
      ring(boiler, x, 0.975, z, 0.151, 0.012, steel);
      for (let i = 0; i < 3; i++) ring(boiler, x, 0.967, z, 0.054 + 0.033 * i, 0.009, '#e2bf79');
      for (let j = -2; j <= 2; j++)
        rod(boiler, [x + j * 0.048, 0.971, z - 0.094], [x + j * 0.048, 0.971, z + 0.093], 0.003, stainless);
      rod(boiler, [x, 0.977, z + 0.149], [x + 0.078, 1.237, z + 0.25], 0.013, stainless);
      rod(boiler, [x + 0.078, 1.237, z + 0.25], [x + 0.143, 1.462, z + 0.322], 0.019, wood, 0.026);
    }
  const grill = range(1.053, 1.335, 0.881);
  block(grill, 0, 0.939, 0, 1.127, 0.041, 0.723, ink, 0.015);
  for (let j = 0; j < 3; j++)
    for (let k = 0; k < 5; k++) {
      const x = (k - 2) * 0.203,
        z = (j - 1) * 0.191;
      oval(grill, x, 1.012, z, 0.082, 0.055, 0.05, '#dfb378');
      for (let n = -2; n <= 2; n++) oval(grill, x + n * 0.024, 1.055, z, 0.009, 0.019, 0.034, cream);
    }
  // 左侧双槽洗碗区和冲洗弯管，沥水架不与火口共用。
  const sink = group(fixed, -4.303, 0, -1.171, Math.PI / 2);
  block(sink, 0, 0.462, 0, 1.897, 0.783, 0.773, stainless, 0.028);
  block(sink, 0, 0.88, 0, 1.937, 0.086, 0.831, steel, 0.014);
  for (const x of [-0.454, 0.454]) {
    block(sink, x, 0.926, 0, 0.808, 0.038, 0.628, '#4b5b60', 0.018);
    block(sink, x, 0.937, 0.012, 0.661, 0.033, 0.496, '#73868b', 0.015);
    tube(sink, x, 0.953, 0.019, 0.059, 0.011, steel);
  }
  curve(
    kit,
    sink,
    [
      [0, 0.906, -0.343],
      [0, 1.446, -0.312],
      [0, 1.489, -0.071],
      [0, 1.292, 0],
    ],
    0.023,
    steel,
  );
  block(left, 1.166, 1.781, 0.281, 1.739, 0.065, 0.426, stainless);
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < 5; j++)
      tube(left, 0.542 + i * 0.314, 1.832 + j * 0.044, 0.287, 0.139, 0.044, ceramic, 0.114);
  // 冷藏配菜、台面切板和收纳抽屉在吧台内侧，面向锅台。
  const prep = group(fixed, -0.738, 0, -0.573);
  block(prep, 0, 0.478, 0, 4.687, 0.796, 0.721, stainless, 0.036);
  block(prep, 0, 0.869, 0, 4.781, 0.063, 0.797, steel, 0.019);
  for (let i = -2; i <= 2; i++) {
    block(prep, i * 0.922, 0.478, -0.361, 0.904, 0.659, 0.031, steel, 0.012);
    block(prep, i * 0.922, 0.663, -0.381, 0.491, 0.049, 0.022, ink);
  }
  for (let i = 0; i < 7; i++) {
    const x = -0.629 + i * 0.326;
    block(prep, x, 0.913, 0.048, 0.314, 0.061, 0.442, '#505256', 0.011);
    block(
      prep,
      x,
      0.944,
      0.048,
      0.275,
      0.053,
      0.399,
      ['#54753c', '#89543b', '#ede1ba', '#e4b561', '#6e9b49', '#2a4140', '#cf7a47'][i],
      0.012,
    );
    for (let j = 0; j < 12; j++)
      mini.orb(
        -0.733 + x + Math.sin(j * 3.846) * 0.094,
        0.982,
        -0.524 + 0.146 * Math.cos(j * 4.47),
        0.034,
        0.023,
        0.027,
        ['#98c975', '#dfad8a', '#fef7e2', '#ffe5ad', '#699056', '#37564a', '#b74735'][i],
      );
  }
  block(prep, -1.223, 0.935, -0.056, 0.796, 0.056, 0.514, wood, 0.024);
  block(prep, -1.133, 0.977, -0.125, 0.384, 0.027, 0.096, steel, 0.012).rotation.y = -0.249;
  rod(prep, [-1.326, 0.983, -0.171], [-1.547, 0.983, -0.225], 0.03, ink);
  for (let k = 0; k < 4; k++) {
    const x = -2.958 + (k % 2) * 0.343,
      z = -0.753 + Math.floor(k / 2) * 0.349;
    for (let j = 0; j < 4; j++) {
      tube(fixed, x, 0.951 + j * 0.057, z, 0.147, 0.108, ceramic, 0.072);
      ring(fixed, x, 1.003 + j * 0.057, z, 0.144, 0.006, '#2b5967');
    }
  }
}
