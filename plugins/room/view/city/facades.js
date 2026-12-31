import { venues, newLots, parkBeds, parkSeats, parkSign } from './places.js';

const milk = '#fff1d3',
  frame = '#384959',
  cedar = '#996044',
  brass = '#e7b361',
  blue = '#74acba',
  porcelain = '#f7eee1';

// 沿窗框分割四面的玻璃和石材裙墙。近景才需要读到细线，远观靠楼体轮廓和色块识别。
function glazing(g, z, w, y, h, n, verge = frame) {
  const pane = (w - 0.12) / n;
  g.box(0, y, z, w, h, 0.055, verge);
  for (let i = 0; i < n; i++) {
    const x = pane * (i - (n - 1) / 2);
    g.box(
      x,
      y,
      z + 0.034,
      pane - 0.052,
      h - 0.127,
      0.038,
      i % 3 === 0 ? '#b9d7e1' : '#86a6b7',
      i % 3 === 0 ? g.panes : g.silk,
      false,
    );
    g.box(x, y + h * 0.291, z + 0.06, pane, 0.028, 0.026, verge, g.neutral, false);
  }
  g.box(0, y - h * 0.5, z, w + 0.04, 0.068, 0.124, porcelain);
}

// 长椅、矮篱和花池均使用本地坐标。叶冠顶部散开，保留可识别的花瓣与石材压顶。
function planter(g, x, z, w, tone = '#b65f73') {
  g.box(x, 0.151, z, w, 0.305, 0.352, '#b98c71');
  g.box(x, 0.304, z, w + 0.035, 0.07, 0.392, milk);
  for (let i = 0; i < 5; i++) {
    const u = x + w * (i - 2) * 0.18;
    g.orb(u, 0.394, z, w * 0.142, 0.164, 0.177, i % 2 ? '#3b7159' : '#639762');
    g.orb(u, 0.561, z + 0.03, 0.074, 0.061, 0.069, i % 2 ? tone : '#f6dca2');
  }
}

// 瓦脊、压边和屋面分缝。
function roof(g, x, y, z, w, d, tone) {
  const angle = 0.393,
    len = (d * 0.5) / Math.cos(angle),
    rise = Math.sin(angle) * len;
  g.gable(x, y - 0.051, z, w - 0.181, rise + 0.014, d - 0.12, tone === '#80b7b7' ? '#71a8a2' : '#c9a177');
  for (const s of [-1, 1]) {
    g.tilt(x, y + rise * 0.5, z + s * d * 0.25, w, 0.103, len, tone, s * angle);
    for (let i = -4; i <= 4; i++)
      g.tilt(
        x + i * w * 0.109,
        y + 0.056 + rise * 0.5,
        z + s * d * 0.25,
        0.032,
        0.029,
        len,
        cedar,
        s * angle,
        0,
        g.neutral,
        false,
      );
  }
  g.box(x, y + rise + 0.041, z, w + 0.033, 0.09, 0.116, frame);
}

// 无框的玻璃天窗靠压条分成若干扇，玻璃表面单独使用屋顶的冷色反射。
function skylight(g, x, y, z, w, d, n, angle = 0) {
  const top = g.at(x, y, z, angle);
  top.box(0, 0.06, 0, w, 0.12, d, frame);
  for (let i = 0; i < n; i++) {
    const dx = w * ((i + 0.5) / n - 0.5);
    top.tilt(dx, 0.164, 0, w / n - 0.033, 0.055, d - 0.107, i % 2 ? '#76b8ca' : '#81aabb', 0.118, 0, g.silk);
    for (const side of [-1, 1]) top.box(dx, 0.181, side * d * 0.221, w / n - 0.026, 0.03, 0.036, milk);
  }
}

// 设备房、隔音百叶和风扇只出现在检修区域，另给景观平台留出独立面积。
function vents(g, x, y, z, n) {
  for (let j = 0; j < n; j++) {
    const u = x + j * 0.653;
    g.box(u, y + 0.131, z, 0.567, 0.251, 0.453, '#d3dbd7');
    g.can(u, y + 0.261, z, 0.164, 0.041, frame);
    g.can(u, y + 0.284, z, 0.052, 0.028, porcelain);
    for (let i = 0; i < 4; i++) {
      g.box(u, y + 0.061 + i * 0.043, z + 0.229, 0.386, 0.021, 0.029, '#818d96');
      g.box(u, y + 0.289, z, 0.297, 0.007, 0.018, '#8e9b9e', g.silk, false, (i * Math.PI) / 4);
    }
  }
}

// 各类平屋顶用不同轮廓和图案从俯视角区分。屋面设施不影响沿街入口和地块边界。
function terrace(g, id, a, b, y, trim) {
  const deck = g.at(0, y, 0);
  const base =
    id === 'gym'
      ? '#589889'
      : id === 'computer'
        ? '#284966'
        : id === 'tea'
          ? '#c69276'
          : id === 'furniture'
            ? '#c49974'
            : '#bcb5a6';
  deck.box(0, 0.084, 0, 2 * a - 0.075, 0.092, 2 * b - 0.069, base);
  for (const s of [-1, 1]) {
    deck.box(0, 0.12, s * (b - 0.019), 2 * a + 0.102, 0.169, 0.093, trim);
    deck.box(s * (a - 0.031), 0.127, 0, 0.104, 0.177, 2 * b - 0.113, trim);
  }
  if (id === 'gym') {
    // 顶楼半场、白线与两端的篮板。
    deck.box(0, 0.14, 0, 4.67, 0.048, 2.991, '#29746d');
    for (const s of [-1, 1]) {
      deck.box(0, 0.17, s * 1.398, 4.498, 0.012, 0.047, milk);
      deck.box(2.239 * s, 0.17, 0, 0.047, 0.012, 2.812, milk);
      deck.box(s * 1.801, 0.169, 0, 0.815, 0.009, 1.254, '#d89368');
      deck.box(s * 2.336, 0.372, 0, 0.074, 0.518, 0.069, frame);
      deck.box(s * 2.239, 0.637, 0, 0.048, 0.289, 0.579, porcelain);
      deck.can(s * 2.084, 0.557, 0, 0.131, 0.028, '#f08244');
    }
    deck.box(0, 0.171, 0, 0.033, 0.012, 2.757, milk);
    deck.can(0, 0.184, 0, 0.438, 0.02, milk, 1, g.neutral, false, 24);
    deck.can(0, 0.199, 0, 0.398, 0.02, '#29746d', 1, g.neutral, false, 24);
    return;
  }
  if (id === 'pet') {
    // 散步露台的爪印防滑垫。
    deck.box(0.146, 0.144, 0.174, 3.402, 0.036, 2.164, '#65875a');
    deck.orb(0.118, 0.184, 0.524, 0.711, 0.051, 0.427, '#f5db9c');
    deck.orb(0.118, 0.184, 0.322, 0.488, 0.053, 0.492, '#f5db9c');
    for (let i = 0; i < 4; i++)
      deck.orb(0.118 + (i - 1.5) * 0.588, 0.192, i === 0 || i === 3 ? 0.012 : -0.452, 0.234, 0.057, 0.276, milk);
    for (const s of [-1, 1]) planter(deck, s * 1.488, -1.055, 0.996);
    return;
  }
  if (id === 'tea') {
    for (let i = -7; i <= 7; i++) deck.box(i * 0.242, 0.138, 0, 0.021, 0.027, 2.283, cedar);
    for (const s of [-1, 1]) {
      const patio = deck.at(s * 0.923, 0.123, 0.177);
      patio.can(0, 0.159, 0, 0.411, 0.079, milk);
      patio.can(0, 0.351, 0, 0.037, 0.691, frame);
      patio.can(0, 0.723, 0, 0.671, 0.216, s > 0 ? '#db7b82' : '#f6d89e', 0.192, g.neutral, true, 8);
      for (const r of [-1, 1]) patio.can(r * 0.501, 0.098, 0.327, 0.134, 0.197, cedar);
    }
    planter(deck, 0, -1.028, 2.484, '#fff2ba');
    return;
  }
  if (id === 'furniture') {
    // 木格廊架下的露台沙发和相邻的采光顶。
    const nook = deck.at(-1.477, 0.131, 0.227);
    for (const s of [-1, 1])
      for (const z of [-1.113, 1.113]) nook.box(s * 1.137, 0.382, z, 0.077, 0.766, 0.079, cedar);
    for (let j = -4; j <= 4; j++) nook.box(j * 0.278, 0.789, 0, 0.134, 0.093, 2.457, cedar);
    nook.box(0, 0.212, -0.673, 2.01, 0.376, 0.657, milk);
    nook.box(0, 0.288, 0.262, 1.319, 0.094, 0.663, frame);
    skylight(deck, 1.343, 0.137, 0.447, 2.209, 2.011, 5);
    vents(deck, 0.43, 0.128, -1.526, 4);
    planter(deck, -1.531, -1.769, 2.29);
    return;
  }
  if (id === 'computer') {
    // 俯视可见处理器的散热片和成组引脚。
    deck.box(0, 0.181, 0, 2.05, 0.133, 2.05, '#142738');
    deck.box(0, 0.266, 0, 1.613, 0.059, 1.613, '#7293ab', g.silk);
    for (let j = 0; j < 4; j++) {
      const side = deck.at(0, 0, 0, (j * Math.PI) / 2);
      for (let i = -3; i <= 3; i++) {
        side.box(i * 0.23, 0.205, 1.139, 0.106, 0.041, 0.251, brass);
        side.box(i * 0.23, 0.148, 1.456, 0.042, 0.012, 0.603, i % 2 ? '#82bed3' : '#3e909e');
      }
    }
    for (let i = -3; i <= 3; i++) deck.box(0, 0.311, i * 0.195, 1.463, 0.106, 0.117, '#b7dbdb', g.silk);
    for (const s of [-1, 1]) skylight(deck, 2.124 * s, 0.136, 0.005, 2.641, 0.744, 6, Math.PI / 2);
    return;
  }
  if (id === 'supermarket') {
    for (const s of [-1, 1]) skylight(deck, s * 1.61, 0.129, 0.404, 2.971, 1.974, 6);
    vents(deck, -2.713, 0.131, -1.516, 4);
    vents(deck, 0.754, 0.131, -1.516, 4);
    return;
  }
  if (id === 'fashion') {
    for (let k = -1; k <= 1; k++) skylight(deck, 1.257 * k, 0.132, 0, 1.134, 2.055, 2);
    for (const s of [-1, 1]) deck.box(0, 0.19, s * 1.344, 3.577, 0.107, 0.054, brass);
    return;
  }
  if (id === 'music') return;
  vents(deck, -a + 0.573, 0.131, -b + 0.41, 1);
}

// 暖木坡顶、开敞廊架与内院桂花，轻奢错层、蓝色玻璃和石阶分别延续室内外观。
function villa(g, p, id) {
  const warm = id === 'guga',
    a = p.w * 0.5,
    b = p.d * 0.5,
    c = warm ? cedar : frame;
  g.box(0, 0.056, 0, p.w - 0.08, 0.117, p.d - 0.08, warm ? '#b1bb75' : '#e3dfcf');
  g.box(0.03, 0.135, -0.24, p.w - 0.6, 0.086, p.d - 0.98, warm ? '#cfa575' : '#adbdc2');
  g.box(0.37, 0.641, -0.16, p.w - 0.2 * a - 1.43, 0.98, p.d - 2.19, warm ? '#f5dfba' : porcelain);
  const w = p.w - 2.41,
    d = p.d - 2.15;
  for (const side of [1, -1]) {
    const f = g.at(0.35, 0, -0.16, side > 0 ? 0 : Math.PI);
    glazing(f, d / 2, w, 0.654, 0.81, 8, c);
    g.box(0.35, 1.164, -0.16 + side * d * 0.5, w + 0.53, 0.13, 0.369, c);
    const h = g.at(0.35, 0, -0.16, (side * Math.PI) / 2);
    glazing(h, (p.w - 0.2 * a - 1.43) / 2, d - 0.26, 0.652, 0.692, 4, c);
  }
  g.box(0.72, 1.56, -0.256, w * 0.784, 0.853, d * 0.816, warm ? '#f3dab4' : porcelain);
  for (const side of [1, -1]) {
    const f = g.at(0.72, 0, -0.256, side > 0 ? 0 : Math.PI);
    glazing(f, d * 0.408, w * 0.775, 1.59, 0.769, 6, c);
    for (let j = -2; j <= 2; j++) f.box(j * 0.612, 1.316, d * 0.501, 0.031, 0.328, 0.03, c);
    f.box(0, 1.49, d * 0.501, 3.18, 0.041, 0.044, c);
  }
  if (warm) {
    roof(g, 0.72, 2.037, -0.24, w * 0.863, d * 0.942, '#734c3e');
    for (let i = 0; i < 8; i++) g.box(-a + 0.33 + i * 0.227, 1.206, -0.155, 0.112, 0.172, 3.2, '#875039');
    for (const z of [-1.58, 1.29])
      for (const x of [-a + 0.38, -a + 1.776]) g.box(x, 0.671, z, 0.091, 1.092, 0.091, cedar);
    for (let i = 0; i < 8; i++) g.box(1.23 + i * 0.208, 0.698, d / 2 + 0.01, 0.062, 1.08, 0.09, '#834324');
    g.can(-a + 0.88, 0.765, b - 0.711, 0.076, 1.375, cedar);
    for (let j = 0; j < 6; j++)
      g.orb(
        -a + 0.92 + Math.cos(j) * 0.322,
        1.478 + j * 0.066,
        b - 0.73 + Math.sin(j) * 0.286,
        0.52,
        0.448,
        0.41,
        j % 2 ? '#6f993e' : '#467658',
      );
  } else {
    g.box(0.72, 2.06, -0.24, w * 0.881, 0.175, d * 0.948, porcelain);
    g.box(0.72, 2.16, -0.24, w * 0.766, 0.036, d * 0.841, '#698089');
    skylight(g, 1.017, 2.178, -0.55, 2.577, 1.359, 6);
    vents(g, -1.197, 2.181, -1.039, 1);
    g.box(-a + 1.11, 0.2, 0.07, 1.166, 0.087, 3.21, '#68bec7', g.silk);
    g.can(2.383, 1.599, 0.732, 0.78, 0.85, '#7096ab', 1, g.panes, true, 32);
    for (const y of [1.18, 2.065]) g.can(2.383, y, 0.732, 0.895, 0.173, porcelain, 1, g.neutral, true, 32);
    for (let j = 0; j < 5; j++) g.box(-0.22, 0.146, b - 0.197 - j * 0.184, 1.29, 0.065, 0.12, porcelain);
  }
  for (const s of [-1, 1]) {
    planter(g, s * 1.931, b - 0.317, 1.46);
    g.box(s * 0.979, 0.391, b - 0.229, 0.191, 0.717, 0.235, c);
    g.box(s * 0.979, 0.779, b - 0.229, 0.186, 0.086, 0.211, '#ffecae', g.lamp);
  }
}

// 空间地标的造型不依赖店铺外壳，公园入口与环湖步道、观景台分别建模。
function gardens(g, id, p) {
  if (id === 'central') {
    // 内圈花木属于公园本身，沿水岸布置，留出桥头、长椅和步道。
    for (const { i, x, z } of parkBeds) {
      g.orb(x, 0.116, z, 0.187, 0.146, 0.157, i % 2 ? '#527c4a' : '#759847');
      for (const s of [-1, 1])
        g.orb(x + s * 0.063, 0.237, z - 0.032 * s, 0.052, 0.046, 0.056, i % 2 ? '#ffd275' : '#fff1c7');
      if (i % 4 === 1) {
        g.can(x, 0.429, z, 0.046, 0.749, '#75533b');
        for (let j = 0; j < 5; j++)
          g.orb(
            x + 0.171 * Math.sin(j * 1.32),
            0.773 + j * 0.063,
            z + 0.117 * Math.cos(j * 1.32),
            0.218,
            0.276,
            0.166,
            i === 5 || i === 29 ? (j % 2 ? '#f0aba0' : '#ffccbd') : j % 2 ? '#6b984c' : '#508158',
          );
      }
    }
    for (const x of parkSeats) {
      const b = g.at(x, 0, 0, -Math.sign(x) * Math.PI * 0.5);
      for (const u of [-0.266, 0.266]) b.box(u, 0.125, 0, 0.052, 0.25, 0.25, frame);
      b.box(0, 0.255, 0, 0.741, 0.057, 0.311, cedar);
      b.box(0, 0.393, -0.141, 0.741, 0.259, 0.037, cedar);
    }
    return;
  }
  if (id === 'sakura') {
    g.orb(0, 0.005, 0, 3.995, 0.028, 2.61, '#89ac66', g.neutral, false);
    for (let i = 0; i < 11; i++) {
      const t = i * 0.61 + 0.28,
        x = 3.014 * Math.cos(t),
        z = 1.649 * Math.sin(t);
      if (Math.abs(x) < 0.934 && z > 0) continue;
      g.can(x, 0.56, z, 0.089, 1.137, cedar, 0.62);
      for (let j = 0; j < 5; j++) {
        const u = x + 0.361 * Math.sin(j * 1.5),
          v = z + 0.294 * Math.cos(j * 1.5);
        g.beam([x, 0.39, z], [u, 1.03, v], 0.048, '#795556');
        g.orb(
          u,
          1.07 + j * 0.107,
          v,
          0.591,
          0.512,
          0.516,
          ['#ee9ba9', '#eb889d', '#ffc6c1', '#fed1c6', '#eda6b1'][j],
        );
      }
    }
    const gate = g.at(0, 0, 0.13);
    for (const s of [-1, 1])
      for (const z of [-0.55, 0.55]) gate.box(s * 0.89, 0.614, z, 0.096, 1.24, 0.096, cedar);
    roof(gate, 0, 1.194, 0, 2.419, 1.79, '#6f777d');
    return;
  }
  // 摩天轮的动静两层由街区时钟驱动。补齐入口、彩棚和木马亭。
  g.box(0, 0.027, 0, p.w - 0.092, 0.066, p.d - 0.122, '#d5b180');
  for (const s of [-1, 1]) {
    const c = g.at(1.919 * s, 0, 1.051);
    c.can(0, 0.144, 0, 0.657, 0.166, '#f2e7cc');
    c.can(0, 0.53, 0, 0.073, 0.91, brass);
    for (let j = 0; j < 8; j++)
      c.at(0, 0, 0, (j * Math.PI) / 4).tilt(
        0,
        0.892,
        0.303,
        0.562,
        0.103,
        0.793,
        j % 2 ? '#e36a48' : milk,
        0.465,
      );
    for (let i = -2; i <= 2; i++) c.box(i * 0.191, 0.373, 0.265, 0.058, 0.341, 0.066, cedar);
    c.orb(0, 1.138, 0, 0.081, 0.099, 0.081, brass, c.lamp);
  }
  for (const s of [-1, 1]) g.box(0.93 * s, 0.492, 1.366, 0.132, 0.993, 0.125, brass);
}

// 主要公共建筑采用圆顶展馆、带檐石柱、圆弧楼梯等轮廓，缩小时仍能区分。
function civic(g, p, id) {
  const a = p.w / 2,
    b = p.d / 2;
  if (id === 'aquarium') {
    for (const [x, y, z, r, h, c] of [
      [0, 0.449, -0.176, 1.93, 0.89, '#31677a'],
      [0, 0.96, -0.176, 2.02, 0.22, porcelain],
      [0, 1.201, -0.176, 1.94, 0.29, '#45869f'],
    ])
      g.can(x, y, z, r, h, c, 1, g.neutral, true, 36);
    g.orb(0, 1.27, -0.176, 1.917, 1.659, 1.917, '#48a2b5', g.silk);
    for (let n = 0; n < 14; n++) {
      const spoke = g.at(0, 1.29, -0.176, (Math.PI * n) / 7);
      for (let i = 0; i < 8; i++) {
        const t = (i * Math.PI) / 16,
          u = ((i + 1) * Math.PI) / 16;
        spoke.beam(
          [0, 1.689 * Math.sin(t), 1.915 * Math.cos(t)],
          [0, 1.689 * Math.sin(u), 1.915 * Math.cos(u)],
          0.036,
          milk,
        );
      }
    }
    for (const s of [-1, 1]) {
      const wing = g.at(s * 2.257, 0, 0, s * 0.327);
      wing.box(0, 0.661, 0, 1.889, 1.298, 2.87, '#d5ebeb');
      glazing(wing, 1.44, 1.781, 0.71, 0.96, 4);
      wing.box(0, 1.341, 0, 1.994, 0.111, 3.013, '#36899a');
    }
    g.box(0, 0.454, 1.556, 2.171, 0.767, 0.755, frame);
    glazing(g, 1.965, 2.038, 0.451, 0.791, 5);
    return;
  }
  const hospital = id === 'hospital',
    bank = id === 'bank',
    accent = venues[id].color;
  if (bank) {
    g.box(0, 1.128, -0.388, p.w - 0.434, 2.256, p.d - 1.374, '#d3c3ab');
    for (let i = -2; i <= 2; i++) {
      const x = i * 0.973;
      g.can(x, 1.178, b - 0.873, 0.128, 1.931, porcelain);
      for (const y of [0.274, 2.061]) g.box(x, y, b - 0.873, 0.327, 0.172, 0.338, milk);
    }
    glazing(g, b - 1.068, p.w - 0.57, 1.207, 1.937, 8);
    for (let i = 0; i < 3; i++)
      g.box(0, 0.049 + i * 0.071, b - 0.325 - i * 0.117, p.w - 0.566, 0.092, 0.464, milk);
    g.box(0, 2.221, -0.115, p.w - 0.259, 0.191, p.d - 0.791, porcelain);
    // 石材山花包住两端，蓝灰色金属瓦在中脊相接。
    const peak = g.at(0, 2.314, -0.113, Math.PI / 2);
    peak.gable(0, 0, 0, p.d - 1.041, 0.769, p.w - 0.427, '#dbc8a4');
    for (const s of [-1, 1]) {
      peak.tilt(0, 0.395, (s * (p.w - 0.426)) / 4, p.d - 1.018, 0.084, 2.848, '#67868d', s * 0.278);
      for (let j = -3; j <= 3; j++)
        peak.tilt(j * 0.521, 0.438, (s * (p.w - 0.426)) / 4, 0.043, 0.035, 2.824, '#abc3c2', s * 0.278);
    }
    peak.box(0, 0.834, 0, p.d - 0.999, 0.084, 0.14, brass);
    g.can(0, 2.624, b - 0.582, 0.102, 0.211, brass);
    return;
  }
  if (hospital) {
    for (const s of [-1, 1]) {
      const wing = g.at(s * 1.825, 0, -0.444);
      wing.box(0, 1.464, 0, 3.547, 2.919, 3.808, '#eeeeea');
      for (let j = 0; j < 5; j++)
        for (const angle of [0, Math.PI, -Math.PI / 2, Math.PI / 2])
          glazing(
            wing.at(0, 0, 0, angle),
            Math.abs(Math.cos(angle)) < 0.1 ? 1.778 : 1.909,
            3.394,
            j * 0.524 + 0.368,
            0.432,
            7,
            blue,
          );
      wing.box(0, 2.995, 0, 3.651, 0.163, 4.005, '#3c9699');
      wing.box(0, 3.145, 0, 2.395, 0.314, 1.664, '#d5dfe1');
    }
    // 分区天台的设备间与带警示灯的停机位，顶视仍能辨认医院。
    g.can(-2.163, 3.339, -0.444, 1.35, 0.125, porcelain, 1, g.neutral, true, 32);
    g.can(-2.163, 3.413, -0.444, 1.257, 0.069, '#38847f', 1, g.neutral, true, 32);
    for (const s of [-1, 1]) {
      g.box(-2.163 + s * 0.415, 3.464, -0.444, 0.224, 0.053, 1.408, milk);
      for (const t of [-1, 1])
        g.can(-2.163 + s * 0.951, 3.446, -0.444 + t * 0.919, 0.068, 0.159, '#ffc56d', 1, g.lamp);
    }
    g.box(-2.163, 3.464, -0.444, 0.887, 0.054, 0.216, milk);
    vents(g, 1.396, 3.307, -0.427, 3);
    g.box(0, 1.953, 0, 1.871, 3.897, 4.187, '#eae9df');
    glazing(g, 2.108, 1.716, 1.616, 3.031, 5);
    for (const s of [0, 1]) g.box(0, 3.353, 2.269, s ? 0.24 : 0.957, s ? 0.95 : 0.24, 0.096, '#1c9184');
    g.box(0, 0.289, 2.441, 1.594, 0.536, 0.467, '#8bb6c4');
    for (const s of [-1, 1]) g.box(s * 1.061, 0.568, 2.573, 0.117, 1.073, 0.124, milk);
    return;
  }
  // 阶梯式影厅与招贴墙。
  g.box(0, 1.587, -0.277, p.w - 0.64, 3.149, p.d - 1.144, '#633746');
  for (let j = 0; j < 3; j++)
    g.box(0, 3.149 + j * 0.186, -0.334, p.w - 0.56 - j * 0.86, 0.213, p.d - 1.097 - j * 0.695, '#423f58');
  // 胶片卷盘与两端齿孔在高位镜头中保持可读。
  for (const s of [-1, 1]) {
    const r = g.at(1.132 * s, 3.622, -0.327);
    r.can(0, 0.093, 0, 1.035, 0.147, brass, 1, g.neutral, true, 32);
    r.can(0, 0.168, 0, 0.164, 0.039, frame);
    for (let j = 0; j < 5; j++)
      r.can(Math.sin(j * 1.2566) * 0.618, 0.171, Math.cos(j * 1.2566) * 0.618, 0.243, 0.028, '#4a354a');
    for (let j = -7; j <= 7; j++) g.box(j * 0.333, 3.64, -0.347 + s * 1.414, 0.168, 0.042, 0.122, milk);
  }
  for (let k = -5; k <= 5; k++) {
    g.box(k * 0.616, 2.31, b - 0.842, 0.087, 1.812, 0.113, brass);
    if (k % 2 === 0) g.box(k * 0.616, 2.23, b - 0.76, 0.047, 1.467, 0.05, milk, g.lamp);
  }
  glazing(g, b - 0.836, p.w - 0.858, 0.639, 1.104, 12);
  for (const s of [-1, 1]) {
    const wall = g.at(0, 0, -0.348, (s * Math.PI) / 2);
    glazing(wall, a - 0.32, 4.107, 1.12, 1.6, 5);
    for (let j = 0; j < 3; j++)
      wall.box(1.1 * (j - 1), 1.606, a - 0.19, 0.888, 1.589, 0.084, [accent, '#307a93', '#da7949'][j]);
  }
}

// 每种店面分别配置立面材料、屋顶、雨篷、招牌和户外陈列。
const finishes = {
  cafe: ['#c9966b', '#55403b', 'gable'],
  tea: ['#f1bfa1', '#743d5c', 'shade'],
  bakery: ['#e1ac69', '#a25b3d', 'gable'],
  breakfast: ['#eed6a0', '#773e36', 'tiles'],
  burger: ['#eee1cc', '#ad3522', 'retro'],
  furniture: ['#b88453', '#49372c', 'slat'],
  fashion: ['#e1d6cc', '#786074', 'boutique'],
  florist: ['#ddc7ac', '#376759', 'greenhouse'],
  pet: ['#f4d4a9', '#695035', 'shade'],
  computer: ['#607383', '#172d47', 'tech'],
  music: ['#b25443', '#4d393b', 'keys'],
  gym: ['#30615e', '#172f33', 'slat'],
  supermarket: ['#eee9d2', '#327052', 'arcade'],
};
// 按实际面宽拼装门窗、屋面、遮棚和业态装饰。
function store(g, p, id) {
  const [wall, edge, style] = finishes[id],
    accent = venues[id].color;
  const a = p.w * 0.5 - 0.351,
    b = p.d * 0.5 - 0.464,
    h = p.h - 0.318;
  const pitch = ['gable', 'greenhouse', 'tiles'].includes(style);
  const eaves = pitch ? h - 0.427 : h;
  g.box(0, 0.064, 0, p.w - 0.109, 0.133, p.d - 0.041, '#d3c5b5');
  g.box(0, eaves * 0.5, 0, 2 * a, eaves, 2 * b, wall);
  for (const s of [1, -1]) {
    const face = g.at(0, 0, 0, s > 0 ? 0 : Math.PI);
    glazing(face, b, 2 * a - 0.24, 0.682, 0.998, Math.round(a * 2.99), edge);
    const flank = g.at(0, 0, 0, (s * Math.PI) / 2);
    glazing(flank, a, 2 * b - 0.236, 0.688, 0.856, Math.round(2 * b), edge);
    if (h > 1.985) {
      glazing(face, b, a * 2 - 0.254, (eaves + 1.4) / 2, eaves - 1.538, Math.round(3 * a), edge);
      glazing(flank, a, b * 2 - 0.22, (eaves + 1.4) / 2, eaves - 1.533, Math.round(3 * b), edge);
    }
    g.box(s * 0.326, 0.595, b + 0.131, 0.063, 0.946, 0.065, edge);
    g.box(s * (a - 0.52), 0.341, b + 0.146, 0.524, 0.446, 0.113, accent);
  }
  g.box(0, eaves, 0, 2 * a + 0.232, 0.098, 2 * b + 0.246, edge);
  if (pitch) {
    roof(
      g,
      0,
      eaves + 0.074,
      0,
      2 * a + 0.443,
      2 * b + 0.443,
      style === 'greenhouse' ? '#80b7b7' : style === 'tiles' ? '#694f46' : '#a45335',
    );
  } else {
    terrace(g, id, a, b, h, edge);
  }
  if (['greenhouse', 'shade', 'gable', 'tiles', 'boutique'].includes(style)) {
    for (let i = 0; i < 13; i++)
      g.tilt((i - 6) * a * 0.153, 1.176, b + 0.24, a * 0.154, 0.071, 0.437, i % 2 ? milk : edge, 0.327);
    for (const s of [-1, 1]) planter(g, s * (a - 0.55), b + 0.224, 0.76, accent);
  }
  if (style === 'slat' || style === 'tech') {
    for (let i = -6; i <= 6; i++) {
      g.box(a * i * 0.143, (h + 1.4) * 0.5, b + 0.107, 0.067, h - 1.219, 0.137, i % 3 ? edge : brass);
      if (i % 3 === 0)
        g.box(
          a * i * 0.143,
          h + 0.04,
          b + 0.187,
          0.091,
          0.067,
          0.051,
          style === 'tech' ? '#75e5ff' : milk,
          g.lamp,
        );
    }
  } else if (style === 'keys') {
    for (let i = 0; i < 14; i++) {
      g.box((i - 6.5) * 0.265, h + 0.144, 0.044, 0.255, 0.124, 1.819, milk);
      if (![2, 6].includes(i % 7)) g.box((i - 6) * 0.265, h + 0.229, -0.317, 0.161, 0.112, 1.073, frame);
    }
  } else if (style === 'retro') {
    for (let j = 0; j < 3; j++)
      g.box(0, h - 0.219 + j * 0.128, 0, 2 * a + 0.19, 0.091, 2 * b + 0.212, j % 2 ? milk : accent);
    g.can(0.302, h + 0.131, 0, 0.777, 0.081, brass, 1, g.neutral, true, 24);
    g.orb(0.302, h + 0.217, 0, 0.755, 0.28, 0.755, '#eca14b');
  } else if (style === 'arcade') {
    for (let i = -3; i <= 3; i++) g.box(i * 0.884, 0.594, b + 0.298, 0.102, 1.194, 0.088, edge);
    for (let j = 0; j < 3; j++)
      g.box(0, 1.211 + j * 0.087, b + 0.209, a * 2 + 0.174, 0.086, 0.479, [edge, brass, milk][j]);
  }
}

// 字号贴在实体灯箱正面，沿街角度与入口和点击区域一致。
function facade(id) {
  const p = newLots[id],
    v = venues[id],
    garden = ['central', 'sakura', 'funfair'].includes(id),
    house = ['guga', 'penguin'].includes(id);
  const y =
    { central: 1.19, sakura: 1.106, funfair: 0.968, hospital: 1.049, cinema: 1.266, bank: 2.24, aquarium: 1.016 }[
      id
    ] ?? (house ? 1.121 : 1.391);
  const width = house ? 1.46 : garden ? 2.002 : Math.min(p.w - 0.926, v.shop.length * 0.427 + 0.334),
    height = house ? 0.29 : garden ? 0.288 : 0.363;
  const z = p.d / 2 - 0.233;
  // 只由地图工厂注册一次，灯箱与地块一起接受顶点检查。
  function build(mini) {
    const g = mini.at(p.x, 0, p.z, p.yaw);
    if (house) villa(g, p, id);
    else if (garden) gardens(g, id, p);
    else if (finishes[id]) store(g, p, id);
    else civic(g, p, id);
    g.box(0, y, z - 0.077, width + 0.069, height + 0.057, 0.145, v.color);
    if (garden || house) {
      const posts = id === 'central' ? parkSign : { half: width * 0.5 - 0.073, z: z - 0.093 };
      for (const s of [-1, 1]) g.box(s * posts.half, y * 0.5, posts.z, 0.058, y, 0.072, frame);
    } else g.box(0, y + 0.02, z - 0.237, width, 0.075, 0.493, frame);
  }
  return { build, sign: [0, y, z, width, height, v.shop, milk, v.color] };
}
export const extraBuildings = Object.fromEntries(Object.keys(newLots).map((id) => [id, facade(id)]));
