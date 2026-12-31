import * as T from '../vendor/three.module.min.js';
import { texture, timber } from '../materials.js';
import { curve } from '../craft.js';

// 定向实木与平铺水磨石各自按物理尺寸贴图，近看有顺纹、拼缝和细颗粒。
export function floorFinish(c, tone = 'oak') {
  if (tone === 'oak' || tone === 'walnut') {
    const map = timber();
    map.repeat.set(c.w / 8.1, c.d / 6.7);
    return c.kit.surface(tone === 'oak' ? '#fff4de' : '#916a56', {
      map,
      bumpMap: map,
      bumpScale: 0.004,
      roughness: 0.61,
    });
  }
  const colors = {
    pale: ['#eae3d6', '#e2ddd3', '#e4dbca', '#eae2d7'],
    stone: ['#c1bab4', '#bcb8b3', '#ccc5bb', '#bcb7ac'],
    graphite: ['#424950', '#4b555e', '#545d67', '#47525e'],
    moss: ['#d1c5ab', '#ccbd9b', '#ddcead', '#bad1c3'],
    slate: ['#789299', '#64818a', '#708b97', '#608494'],
    cement: ['#a2a8a6', '#acb4b0', '#a7ada8', '#abaea9'],
  };
  return c.craft.tiles(
    colors[tone] ?? colors.pale,
    Math.round(c.w / 0.73),
    Math.round(c.d / 0.73),
    tone === 'graphite' ? '#343337' : '#908b83',
  );
}

// 幕墙边框与两侧压条。局部正 Z 朝向房间内部。
export function windowWall(c, parent, x, y, z, yaw, width, height, count = 6, frame = c.ink) {
  const { box, group, glass, brass } = c;
  const wall = group(parent, x, y, z, yaw);
  box(wall, 0, height / 2, 0, width, height, 0.023, glass);
  for (let i = 0; i <= count; i++)
    box(
      wall,
      width * (i / count - 0.5),
      height / 2,
      0,
      i === 0 || i === count ? 0.104 : 0.049,
      height,
      0.092,
      frame,
      0.005,
    );
  for (const h of [0.042, height - 0.042, height * 0.813])
    box(wall, 0, h, 0, width + 0.072, 0.06, 0.084, frame, 0.005);
  box(wall, 0, 0.112, 0.045, width, 0.014, 0.028, brass);
  return wall;
}

// 吊灯使用实心灯座、锥形灯罩、内透光面和一段细电线。
export function pendant(c, g, x, z, bottom, ceil = 3.31, r = 0.234, shade = c.brass) {
  const { tube, ring, bulb, ink } = c;
  tube(g, x, (bottom + ceil + r) / 2, z, 0.009, Math.max(0.01, ceil - bottom - r), ink);
  tube(g, x, ceil - 0.028, z, 0.071, 0.057, ink);
  tube(g, x, bottom + r * 0.993, z, 0.058, 0.136, c.brass);
  tube(g, x, bottom + r * 0.479, z, r * 0.239, r * 0.941, shade, r, 34);
  ring(g, x, bottom, z, r, 0.013, c.brass);
  tube(g, x, bottom - 0.011, z, r * 0.942, 0.028, bulb);
}

// 单独的灯箱或丝印牌，四周留实体包边。图文与支架在同一局部坐标下转动。
export function plaque(c, parent, x, y, z, w, h, name, bg, fg = '#fff5db', yaw = 0, lit = true) {
  const g = c.group(parent, x, y, z, yaw);
  c.box(g, 0, 0, 0, w + 0.064, h + 0.069, 0.077, c.ink, 0.026);
  c.sign(g, 0, 0, 0.041, w, h, name, fg, bg, false, null, lit);
  return g;
}

// 柜门压缝、脚线与金属拉手，台面上表面严格落在标称高度。
export function counter(c, parent, x, z, w, d, h, front = c.wood, top = c.marble, n = 4, angle = 0) {
  const { group, box, shade, brass } = c,
    root = group(parent, x, 0, z, angle);
  shade(root, 0, 0.008, 0, w * 1.21, d * 1.51);
  box(root, 0, 0.081, 0, w - 0.139, 0.158, d - 0.117, c.ink, 0.019);
  box(root, 0, h / 2 + 0.027, -0.019, w - 0.067, h - 0.17, d - 0.097, front, 0.017);
  for (let j = 0; j < n; j++) {
    const x = ((j + 0.5 - n / 2) * (w - 0.064)) / n;
    box(root, x, (h + 0.04) * 0.5, d / 2 - 0.032, (w - 0.064) / n - 0.018, h - 0.192, 0.051, front, 0.011);
    box(root, x, h - 0.18, d / 2 + 0.003, Math.min(0.237, (w * 0.56) / n), 0.018, 0.031, brass, 0.007);
  }
  box(root, 0, h - 0.047, 0, w, 0.094, d, top, 0.027);
  // 背面保留接缝、踢线和配件槽。
  if (w > 1.432) {
    const z = -d / 2 + 0.024;
    for (let i = 0; i <= n; i++)
      box(root, (i / n - 0.5) * (w - 0.157), h * 0.503, z, 0.021, h - 0.226, 0.027, brass);
    for (const y of [0.176, h - 0.149]) box(root, 0, y, z, w - 0.087, 0.021, 0.031, brass);
  }
  return root;
}

// 高低搁板带背板、底脚、侧框与金属封边，返回每层可以直接摆放陈列品的高度。
export function rack(c, parent, x, z, w, d, h, rows, angle = 0, finish = c.wood, sides = true) {
  const g = c.group(parent, x, 0, z, angle),
    levels = [];
  c.box(g, 0, h * 0.5, -d * 0.5, w, h, 0.055, finish);
  for (const s of [-1, 1]) c.box(g, s * w * 0.5, h / 2, 0, 0.053, h, sides ? d : 0.064, finish);
  for (let j = 0; j < rows; j++) {
    const y = 0.153 + (j * (h - 0.221)) / rows;
    c.box(g, 0, y - 0.028, 0, w, 0.056, d, finish, 0.008);
    c.box(g, 0, y - 0.037, d * 0.5, w, 0.022, 0.013, c.brass);
    levels.push(y);
  }
  c.box(g, 0, h, 0, w + 0.102, 0.081, d + 0.044, finish, 0.013);
  if (w > 1.146 && h > 1.3) caseBack(c, g, 0, h * 0.5, -d * 0.5 - 0.034, w + 0.034, h, c.darkWood, 'frame');
  return { g, levels };
}

// 各店专用墙面、橱窗、门头和地面。室内一侧展示灯槽，室外一侧保留完整背立面。
export function shopfront(c) {
  const {
    w,
    d,
    L,
    R,
    B,
    F,
    box,
    shade,
    group,
    spec,
    fixed,
    back,
    left,
    right,
    front,
    high,
    wood,
    bulb,
    ink,
    venue,
  } = c;
  const h = spec.h ?? 3.38,
    frame = spec.frame ?? ink,
    wall = spec.wall ?? '#eadbc5',
    accent = spec.accent ?? venue.color;
  const entry = spec.entry ?? 0,
    door = spec.door ?? 1.763;
  box(fixed, 0, -0.128, 0, w + 0.209, 0.221, d + 0.19, frame, 0.021);
  box(fixed, 0, -0.01, 0, w + 0.036, 0.021, d + 0.034, floorFinish(c, spec.floor));
  for (const [parent, px, pz, a, span, glazed] of [
    [back, 0, B, 0, w, spec.backGlass],
    [left, L, 0, Math.PI / 2, d, spec.leftGlass],
    [right, R, 0, -Math.PI / 2, d, spec.rightGlass],
  ]) {
    const f = group(parent, px, 0, pz, a);
    if (glazed) windowWall(c, f, 0, 0.12, 0, 0, span, h - 0.164, Math.round(span / 1.273), frame);
    else {
      box(f, 0, h * 0.5, 0, span + 0.095, h, 0.134, wall);
      box(f, 0, 0.563, 0.073, span, 1.083, 0.033, spec.wainscot ?? wood);
      box(f, 0, 1.121, 0.109, span, 0.057, 0.073, frame, 0.011);
      // 背街墙体也具有压条、窗洞与顶部泛光。
      for (let j = -1; j <= 1; j++) {
        const win = group(f, j * span * 0.29, h - 0.774, -0.075, Math.PI);
        box(win, 0, 0, 0, span * 0.231, 0.881, 0.068, frame);
        for (const k of [-1, 1]) box(win, k * span * 0.053, 0, 0.042, span * 0.099, 0.767, 0.031, c.mini.panes);
        box(win, 0, -0.42, 0.073, span * 0.236, 0.084, 0.179, c.cream);
      }
    }
    box(f, 0, h + 0.021, 0, span + 0.221, 0.129, 0.242, frame, 0.019);
    box(f, 0, h - 0.179, 0.098, span, 0.063, 0.09, accent);
    box(f, 0, h - 0.222, 0.112, span, 0.026, 0.067, bulb);
    box(f, 0, 0.074, 0.089, span, 0.152, 0.068, frame);
  }
  for (const s of [-1, 1]) {
    const x = s * (w / 2 - 0.045);
    box(fixed, x, 0.049, 0, 0.108, 0.1, d + 0.061, frame);
    const a = s < 0 ? L : entry + door / 2,
      b = s < 0 ? entry - door / 2 : R;
    if (b - a < 0.22) continue;
    windowWall(
      c,
      front,
      (a + b) / 2,
      0,
      F,
      Math.PI,
      b - a,
      h - 0.68,
      Math.max(1, Math.round((b - a) / 1.083)),
      frame,
    );
    box(fixed, (a + b) / 2, 0.064, F, b - a, 0.147, 0.158, frame);
    box(front, entry + s * (door / 2 + 0.064), h / 2, F, 0.131, h, 0.196, frame);
    box(front, entry + s * (door / 2 + 0.061), 1.371, F + 0.11, 0.055, 0.42, 0.049, c.brass, 0.019);
  }
  box(front, 0, h - 0.309, F, w + 0.191, 0.723, 0.207, accent);
  box(front, 0, h + 0.073, F, w + 0.271, 0.114, 0.298, frame);
  plaque(c, front, 0, h - 0.283, F + 0.123, Math.min(w * 0.57, 5.26), 0.532, venue.shop, accent);
  // 外廊与门垫永远留在地面，门牌位于门洞侧边。
  box(fixed, entry, 0.013, F, door, 0.027, 0.29, c.steel, 0.008);
  box(fixed, entry, 0.019, F - 0.497, door - 0.061, 0.031, 0.616, spec.mat ?? accent, 0.011);
  for (let i = -7; i <= 7; i++)
    box(fixed, entry + (i * (door - 0.153)) / 15, 0.038, F - 0.497, 0.017, 0.006, 0.579, '#4b4847');
  const stand = group(
    fixed,
    Math.min(R - 0.547, entry + door / 2 + (c.id === 'bank' ? 1.031 : 0.596)),
    -0.063,
    F + 0.737,
    -0.23,
  );
  for (const side of [-1, 1])
    box(stand, 0, 0.464, -side * 0.127, 0.624, 0.963, 0.052, frame, 0.009).rotation.x = side * 0.291;
  plaque(c, stand, 0, 0.616, 0.176, 0.516, 0.359, venue.shop.slice(0, 4), accent).rotation.x = -0.291;
  shade(stand, 0, 0.006, 0, 1.09, 0.827);
  c.plant(fixed, L + 0.359, -0.066, F + 0.373, 0.821, true);
  // 射灯直接装在墙顶压条上。门窗剖开时灯具一同收起，固定补光仍保留。
  for (const s of [-1, 1]) {
    const side = s < 0 ? left : right;
    for (const u of [-1, 0, 1]) {
      const fitting = group(side, s * (w * 0.5 - 0.19), h - 0.23, u * d * 0.312);
      fitting.rotation.z = -s * 0.37;
      c.tube(fitting, 0, -0.049, 0, 0.066, 0.203, frame);
      c.tube(fitting, 0, -0.153, 0, 0.061, 0.018, bulb);
    }
    c.lightAt(s * w * 0.274, h - 0.516, -d * 0.214, spec.lamp ?? '#ffe0ae', 12.22, 6.77);
    c.lightAt(s * w * 0.259, h - 0.768, F - 1.992, spec.lamp ?? '#ffe1b2', 7.51, 5.051);
  }
  c.lightAt(entry, h - 0.713, F - 0.963, '#ffe4c4', 8.426, 5.597);
}

// 雕刻水面细纹，岸边轮廓和水体共用局部坐标，折射色随时段平滑变化。
export function waterSurface(c, parent, x, y, z, width, depth, tint = '#52acb4') {
  const r = c.rng;
  // 绘制细碎的波光，叠加在水面的本色之上。
  const map = texture(512, 256, (b, w, h) => {
    const fill = b.createLinearGradient(0, 0, 0, h);
    fill.addColorStop(0, '#cbe8e6');
    fill.addColorStop(0.37, '#86cbd9');
    fill.addColorStop(1, '#dcf6d9');
    b.fillStyle = fill;
    b.fillRect(0, 0, w, h);
    for (let i = 0; i < 1280; i++) {
      const xx = r() * w,
        yy = r() * h;
      b.strokeStyle = i % 4 ? '#ecffff51' : '#46888344';
      b.lineWidth = 0.5 + 1.8 * r();
      b.beginPath();
      b.moveTo(xx, yy);
      b.lineTo(xx + 2 + r() * 26, yy + 1);
      b.stroke();
    }
  });
  map.repeat.set(Math.max(1, width / 7), Math.max(1, depth / 5));
  const surface = c.kit.surface(tint, { map, roughness: 0.22, bumpMap: map, bumpScale: 0.012, metalness: 0.151 });
  return c.box(parent, x, y - 0.03, z, width, 0.06, depth, surface);
}

// 河岸后的步道、低栏和流动水纹。河面保持在后墙外侧，与两端人行道由石岸相隔。
export function riverwalk(c, reach) {
  const { w, B, F, fixed, box, live, brass, animate, ink } = c;
  const z = B - reach;
  waterSurface(c, fixed, 0, -0.042, z, w - 0.137, 2 * reach - 0.57);
  for (const s of [-1, 1]) {
    box(fixed, 0, 0.03, z + s * (reach - 0.128), w, 0.23, 0.287, c.marble, 0.022);
    box(fixed, (s * w) / 2, 0.021, z, 0.128, 0.22, 2 * reach, c.marble);
    for (let i = 0; i <= 12; i++)
      box(fixed, w * (i / 12 - 0.5), 0.493, z + s * (reach - 0.171), 0.037, 0.787, 0.047, ink);
    for (const y of [0.428, 0.871]) box(fixed, 0, y, z + s * (reach - 0.171), w, 0.037, 0.037, brass);
  }
  // 将水纹按不同相位分散在整条河面。
  const streaks = Array.from({ length: 34 }, (_, i) =>
    box(
      live,
      0,
      -0.038,
      z + (0.82 * reach - 0.175) * Math.sin(i * 2.419),
      0.067 + c.rng() * 0.491,
      0.003,
      0.014,
      '#a6dede',
    ),
  );
  // 反光随水流沿岸线缓慢移动。
  animate((t) => {
    for (const [j, m] of streaks.entries()) {
      const u = (t * 0.035 + j * 0.618) % 1;
      m.position.x = (w - 0.711) * (u - 0.5);
      m.scale.x = Math.max(0.001, Math.sin(Math.PI * u));
    }
  });
  for (const s of [-1, 1])
    for (let k = 0; k < 2; k++) {
      const gx = s * (w * 0.27 + 0.65 * k);
      if (Math.abs(gx) > w * 0.5 - 0.4) continue;
      if (Math.abs(gx - (c.spec.entry ?? 0) - 1.478) < 0.764 || c.spec.custom) continue;
      c.plant(fixed, gx, -0.068, F + reach * 0.83, 0.644 + k * 0.13, true);
    }
}

// 展架反面和独立墙板都需要完整侧视收口。面板造型由其用途决定，正面仍朝局部 +Z。
export function caseBack(c, root, x, y, z, w, h, trim = c.brass, kind = 'slats') {
  const rear = c.group(root, x, y, z, Math.PI);
  const { box, rod } = c;
  for (const s of [-1, 1]) {
    box(rear, s * (w - 0.115) * 0.5, 0, 0.016, 0.079, h, 0.041, trim);
    box(rear, 0, s * (h - 0.098) * 0.5, 0.019, w - 0.058, 0.071, 0.044, trim);
  }
  if (kind === 'slats') {
    const n = Math.ceil(w / 0.197);
    for (let i = 0; i < n; i++) {
      const u = ((i + 0.5 - n / 2) * (w - 0.192)) / n;
      box(rear, u, 0, 0.008, 0.021, h - 0.162, 0.035, trim);
    }
    box(rear, 0, 0.196 * h, 0.049, w - 0.188, 0.022, 0.028, c.brass);
  } else if (kind === 'frame') {
    for (const s of [-1, 1])
      rod(
        rear,
        [s * (w / 2 - 0.125), h / 2 - 0.11, 0.013],
        [-s * (w / 2 - 0.125), -h / 2 + 0.11, 0.013],
        0.015,
        trim,
      );
    for (const s of [-1, 1])
      for (const t of [-1, 1])
        c.frontDisk(rear, s * (w / 2 - 0.126), t * (h / 2 - 0.115), 0.028, 0.034, 0.022, c.steel, 12);
  } else if (kind === 'utility') {
    // 金属机柜留有可拆检修盖、独立散热格栅和螺丝。
    const n = Math.max(1, Math.floor(w / 1.138));
    for (let j = 0; j < n; j++) {
      const span = (w - 0.17) / n;
      const panel = c.group(rear, (j + 0.5 - n / 2) * span, 0, 0.035);
      box(panel, 0, 0.003, 0, span - 0.046, h - 0.235, 0.037, trim, 0.009);
      for (const s of [-1, 1]) {
        for (let i = 0; i < 6; i++)
          box(panel, 0, s * (h * 0.342 - 0.036 * i), 0.022, span * 0.647, 0.015, 0.021, c.ink);
        for (const t of [-1, 1])
          c.frontDisk(panel, s * (span * 0.5 - 0.088), t * (h * 0.5 - 0.196), 0.026, 0.013, 0.018, c.steel, 12);
      }
      box(panel, 0, -h * 0.07, 0.022, span * 0.331, h * 0.092, 0.019, c.cream);
      for (let i = 0; i < 3; i++)
        box(panel, 0, -h * 0.05 - h * 0.021 * i, 0.036, span * (i === 2 ? 0.157 : 0.253), 0.007, 0.018, c.ink);
    }
  }
  return rear;
}
