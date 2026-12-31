import * as T from '../vendor/three.module.min.js';
import { caseBack, floorFinish, windowWall, pendant, counter, waterSurface, plaque } from './building.js';
import { RISE } from '../layout.js';
import { staircase } from '../stairs.js';
import { curve, sheet, cushion } from '../craft.js';
import { batchDetails, fabric } from '../materials.js';

export const designs = {
  guga: {
    w: 18.9,
    d: 14.4,
    water: 1.78,
    custom: true,
    area: { yaw: 0.268, pitch: 0.656, zoom: 1.13, height: 4.08 },
  },
  penguin: {
    w: 20.4,
    d: 14.4,
    water: 1.91,
    custom: true,
    area: { yaw: -0.299, pitch: 0.682, zoom: 1.14, height: 4.37 },
  },
};
const half = Math.PI / 2,
  ivory = '#f2e8d9',
  walnut = '#70432e',
  stone = '#e8e4de',
  steel = '#263440',
  aqua = '#397c88';

// 楼板用多块不相交的面围出楼梯井、下沉客厅和跨层挑空，边沿加连续收边。
function slab(c, g, left, right, back, front, material, base = 0) {
  const x = (left + right) / 2,
    z = (back + front) / 2,
    w = right - left,
    d = front - back;
  c.box(g, x, base - 0.134, z, w, 0.231, d, ivory);
  c.box(g, x, base - 0.011, z, w, 0.022, d, material);
  c.box(g, x, base - 0.181, front - 0.016, w, 0.061, 0.039, c.warm ? walnut : steel);
}

// 玻璃护栏沿真实开口放置，扶手两端固定在立柱上。
function rail(c, g, x, z, w, angle = 0) {
  const root = c.group(g, x, 0, z, angle);
  c.box(root, 0, 0.542, 0, w, 0.839, 0.023, c.glass);
  const n = Math.max(1, Math.ceil(w / 1.27));
  for (let j = 0; j <= n; j++) c.box(root, w * (j / n - 0.5), 0.507, 0, 0.034, 1.009, 0.037, steel);
  c.box(root, 0, 1.013, 0, w + 0.035, 0.052, 0.055, c.warm ? c.wood : steel, 0.01);
  c.box(root, 0, 0.126, 0, w, 0.026, 0.036, c.brass);
}

// 高外墙有内外两层造型。单层与剖面按当前观察方位隐藏近墙，外观模式完整保留。
function shell(c, root, upper) {
  const { a, b, f, warm, box, group, layer, wood, bulb, brass } = c;
  const skin = warm ? '#eee1ca' : stone,
    trim = warm ? walnut : steel;
  const walls = [];
  // 面向内侧的正 Z 坐标统一处理整面门窗、木作和壁灯。
  function side(x, z, width, yaw, normal, door) {
    const g = layer(root, x, 0, z, yaw);
    g.userData.cutaway = true;
    walls.push({ g, normal });
    const count = Math.ceil(width / 3.9);
    // 落地窗和窗洞立柱，左右均保留承重角。
    // 门洞占掉正面一整段幕墙，左右窗带在门框处结束，门口不保留横贯玻璃与踢脚。
    if (door != null) {
      for (const [a, b] of [
        [-width / 2, -door - 1.163],
        [-door + 1.163, width / 2],
      ]) {
        const span = b - a;
        windowWall(c, g, (a + b) / 2, 0.11, 0, 0, span, 2.946, Math.ceil(span / 1.416), trim);
        box(g, (a + b) / 2, 0.061, 0, span, 0.122, 0.178, trim);
      }
      box(g, 0, 3.093, 0, width, 0.126, 0.307, trim);
    }
    for (let i = 0; i < count && door == null; i++) {
      const x = width * ((i + 0.5) / count - 0.5),
        span = width / count;
      const solid = normal === 'back' && ((upper && i !== 1) || (!upper && i >= count - 2));
      if (solid) {
        box(g, x, 1.571, 0, span + 0.004, 3.141, 0.144, skin);
        for (let j = 0; j < 6; j++)
          box(
            g,
            x + span * (0.5 - (j + 0.5) / 6),
            1.6,
            -0.081,
            0.021,
            3.011,
            0.026,
            warm ? c.darkWood : '#bcc0c2',
          );
      } else {
        windowWall(c, g, x, 0.112, 0, 0, span - 0.121, 2.941, 3, trim);
        if (normal !== 'front') {
          for (const s of [-1, 1])
            for (let k = 0; k < 4; k++)
              c.tube(
                g,
                x + s * (span / 2 - 0.125 - k * 0.056),
                1.602,
                0.087 + 0.023 * (k % 2),
                0.045,
                2.86,
                k % 2 ? '#eedbc3' : '#decbb5',
                0.059,
                8,
              );
        }
      }
      box(g, x - span / 2, 1.575, 0, 0.161, 3.154, 0.247, skin);
      box(g, x, 3.094, 0.01, span, 0.127, 0.307, trim);
      box(g, x, 3.004, 0.152, span - 0.176, 0.034, 0.024, bulb);
    }
    box(g, width / 2, 1.577, 0, 0.161, 3.154, 0.247, skin);
    if (door == null) box(g, 0, 0.067, 0, width, 0.131, 0.204, trim);
    box(g, 0, 3.175, -0.046, width + 0.168, 0.203, 0.317, skin);
    // 进门的双扇木门、磨砂侧窗、门把与迎宾灯。
    if (door != null) {
      const entry = group(g, -door, 0, -0.091, Math.PI);
      box(entry, 0, 2.652, 0, 2.376, 0.289, 0.282, trim);
      box(entry, 0, 0.014, 0, 1.591, 0.028, 0.276, brass);
      for (const s of [-1, 1]) {
        // 双扇推门沿外墙滑开，门芯、门把和侧窗均在开口净宽以外。
        box(entry, s * 0.993, 1.272, 0, 0.409, 2.532, 0.271, trim);
        box(entry, s * 1.275, 1.282, 0.263, 0.843, 2.544, 0.117, warm ? wood : steel, 0.018);
        box(entry, s * 0.946, 1.237, 0.342, 0.032, 0.752, 0.033, brass, 0.007);
        box(entry, s * 1.329, 1.574, 0.327, 0.309, 1.336, 0.021, '#a3bab7');
        box(entry, s * 0.984, 1.388, 0.157, 0.246, 2.401, 0.067, '#a3bab7');
        box(entry, s * 1.779, 1.574, 0.112, 0.101, 0.457, 0.289, bulb, 0.017);
      }
      box(entry, 0, 2.849, 0.399, 3.135, 0.138, 1.061, trim, 0.017);
      plaque(c, entry, 0, 2.573, 0.258, 1.029, 0.222, c.venue.shop, trim);
    }
    return g;
  }
  side(0, b, a * 2, 0, 'back');
  side(-a, (b + f) / 2, f - b, half, 'left');
  side(a, (b + f) / 2, f - b, -half, 'right');
  const face = side(0, f, a * 2, Math.PI, 'front', upper ? null : c.door);
  // 立面个性。木格栅延续庭院材质，白色别墅的转角有实心弧形挑檐、弧玻与压顶。
  if (warm) {
    for (const s of [-1, 1])
      for (let j = 0; j < 10; j++)
        box(face, s * (a - 0.156 - j * 0.165), 1.613, -0.212, 0.069, 3.071, 0.157, wood, 0.007);
  } else if (upper) {
    const arc = group(face, -a + 2.094, 0, 0);
    for (const y of [-0.09, 3.083]) {
      const lip = c.tube(arc, 0, y, 0, 1.873, 0.227, stone, 1.873, 56);
      lip.scale.z = 0.756;
    }
    const glass = c.kit.surface('#88c7d6', {
      transparent: true,
      depthWrite: false,
      opacity: 0.26,
      side: T.DoubleSide,
      roughness: 0.153,
    });
    sheet(
      c.kit,
      arc,
      38,
      1,
      (u, v) => [1.806 * Math.cos(u * Math.PI), 0.017 + v * 2.951, -1.312 * Math.sin(u * Math.PI)],
      glass,
    );
    for (let j = 0; j <= 9; j++)
      box(
        arc,
        1.806 * Math.cos((j * Math.PI) / 9),
        1.488,
        -1.312 * Math.sin((j * Math.PI) / 9),
        0.054,
        2.965,
        0.054,
        steel,
      );
  }
  // 隔断显示不影响全屋采光，近侧窗框剖开时室内亮度保持一致。
  c.onView((camera, target, top) => {
    const dx = camera.position.x - target.x,
      dz = camera.position.z - target.z,
      dy = camera.position.y - target.y;
    for (const { g, normal } of walls) {
      const hide = { left: -dx, right: dx, front: dz, back: -dz }[normal] > dy * 0.123;
      g.visible = c.mode === 'outside' || (c.mode === '2' && !upper) || (!top && !hide);
    }
  });
  return walls;
}

// 平屋顶配石材女儿墙与采光窗，坡屋顶配陶瓦、金属天沟和错落的烟囱。
function roof(c, g) {
  const { a, b, f, warm, box, group } = c,
    span = f - b,
    mid = (b + f) / 2;
  if (warm) {
    const tilt = 0.288,
      len = (span / 2 + 0.43) / Math.cos(tilt);
    for (const side of [-1, 1]) {
      const halfRoof = group(g, 0, 0.512, mid + (side * (span / 2 + 0.43)) / 2);
      halfRoof.rotation.x = side * tilt;
      box(halfRoof, 0, 0, 0, 2 * a + 1.052, 0.193, len, c.darkWood, 0.031);
      for (let j = -36; j <= 36; j++) box(halfRoof, j * 0.22, 0.127, 0, 0.087, 0.077, len, '#834833', 0.031);
      for (let j = -7; j <= 7; j++)
        box(halfRoof, 0, 0.096, j * (len / 15), 2 * a + 0.927, 0.045, 0.106, '#9a5940');
      box(halfRoof, 0, -0.089, side * len * 0.499, 2 * a + 1.086, 0.184, 0.135, steel);
    }
    box(g, 0, 1.234, mid, 2 * a + 1.072, 0.211, 0.212, walnut, 0.057);
    for (const s of [-1, 1]) {
      const e = group(g, s * a, 0, mid, s * half);
      for (let i = 0; i < 14; i++)
        box(e, 0, 0.042 + 0.083 * i, 0, Math.max(0.213, span * (1 - i / 14)), 0.088, 0.122, c.wood);
    }
    box(g, -a + 1.684, 0.879, mid - 0.841, 0.952, 1.977, 0.649, ivory);
    box(g, -a + 1.684, 1.927, mid - 0.841, 1.161, 0.136, 0.811, steel);
  } else {
    box(g, 0, -0.043, mid, a * 2 + 0.428, 0.159, span + 0.413, '#b6bec0');
    for (const s of [-1, 1]) {
      box(g, 0, 0.088, mid + (s * span) / 2, a * 2 + 0.626, 0.337, 0.225, stone);
      box(g, s * a, 0.088, mid, 0.218, 0.337, span + 0.065, stone);
    }
    for (let i = -2; i <= 2; i++)
      for (let j = 0; j < 2; j++) {
        const panel = group(g, -3.92 + i * 1.438, 0.274, b + 1.59 + j * 1.754);
        panel.rotation.x = 0.116;
        box(panel, 0, 0, 0, 1.356, 0.123, 1.656, steel);
        for (let n = -3; n <= 3; n++) box(panel, n * 0.181, 0.067, 0, 0.164, 0.021, 1.587, '#486b7f');
      }
    for (let j = 0; j < 5; j++) box(g, 4.76 + 0.435 * j, 0.153, -3.615, 0.414, 0.222, 2.436, c.mini.panes);
  }
}

// 沿着步行侧设置种植槽，以板条、暖灯、叶簇和碎石划开私家庭院与公共路面。
function courtyard(c, g) {
  const { a, warm, box, group, rod, tube, orb, brass, wood, ink, bulb, piece, plant, F, f } = c;
  const lawn = c.kit.surface(warm ? '#8caa62' : '#819976', { map: c.kit.rug.map, roughness: 1 });
  box(g, 0, -0.102, 0, c.w, 0.184, c.d, lawn, 0.019);
  for (const s of [-1, 1]) {
    const x = s * (c.R - 0.198);
    box(g, x, 0.191, 0, 0.29, 0.417, c.d - 0.369, c.marble);
    for (let j = 0; j < 37; j++)
      box(g, x, 0.628, c.B + 0.342 + j * 0.381, 0.103, 0.832, 0.298, warm ? wood : steel, 0.009);
    for (let j = 0; j < 17; j++) {
      const z = c.B + 0.674 + j * 0.806;
      // 深浅枝叶避免一字排列，花序错开高度与朝向。
      for (let k = 0; k < 5; k++) {
        const t = c.rng(),
          v = z + (k - 2) * 0.154,
          h = 0.433 + 0.199 * c.rng();
        orb(
          g,
          x - s * (0.246 + 0.216 * t),
          h * 0.618,
          v,
          0.249,
          h * 0.71,
          0.245,
          ['#40735a', '#658148', '#527540', '#517c56'][k % 4],
        );
        if (k % 2 === 0)
          orb(
            g,
            x - s * 0.423,
            h * 1.227,
            v + 0.046,
            0.053 + t * 0.032,
            0.061,
            0.064,
            j % 3 ? '#f6c36d' : '#ffe0d1',
          );
      }
    }
    for (const z of [F - 0.219, 1.617, -5.846]) {
      box(g, x, 0.703, z, 0.417, 1.402, 0.447, ink, 0.025);
      box(g, x, 1.416, z, 0.396, 0.187, 0.424, bulb, 0.012);
      box(g, x, 1.54, z, 0.529, 0.068, 0.509, ink);
    }
    for (let j = 0; j < 3; j++) piece(g, 'lantern', s * (a - 0.216), f + 1.1 + j * 1.518, 0, 0.856);
  }
  for (let j = 0; j < 8; j++) {
    if (warm || j > 0)
      box(g, c.door, 0.091 - j * 0.013, f + 0.291 + j * 0.623, 1.722, 0.147, 0.564, c.marble, 0.032);
    for (const s of [-1, 1]) {
      if (warm && s < 0 && (j === 3 || j === 5)) continue;
      const x = c.door + s * 1.144;
      box(g, x, 0.127, f + 0.326 + j * 0.614, 0.114, 0.273, 0.108, ink);
      box(g, x, 0.27, f + 0.326 + j * 0.614, 0.112, 0.053, 0.107, bulb);
    }
  }
  if (warm) {
    // 天然木廊架留下真实榫头，悬挂秋千沿一根横杆摆动。
    const arbor = group(g, -4.951, 0, 4.724);
    box(arbor, 0, 0.06, 0, 5.241, 0.143, 3.447, wood);
    for (const s of [-1, 1]) {
      for (const v of [-1, 1]) {
        box(arbor, 2.322 * s, 1.357, 1.394 * v, 0.149, 2.74, 0.148, wood);
        rod(arbor, [s * 2.322, 2.036, v * 1.394], [s * 1.794, 2.633, v * 1.394], 0.061, walnut);
      }
      box(arbor, 0, 2.695, s * 1.401, 5.122, 0.181, 0.173, walnut);
    }
    for (let i = -7; i <= 7; i++) box(arbor, i * 0.333, 2.822, 0, 0.119, 0.185, 3.622, wood, 0.016);
    const swing = group(c.live, -6.289, 2.684, 4.724, half);
    for (const s of [-1, 1]) {
      for (const k of [-1, 1]) rod(swing, [s * 0.624, 0, 0], [s * 0.624, -1.935, k * 0.232], 0.013, '#b6925d');
      box(swing, s * 0.655, -1.897, 0, 0.058, 0.116, 0.536, walnut);
    }
    box(swing, 0, -1.993, 0, 1.517, 0.113, 0.648, wood, 0.044);
    box(swing, 0, -1.882, 0, 1.393, 0.138, 0.549, '#ededc9', 0.057);
    box(swing, 0, -1.653, -0.269, 1.476, 0.536, 0.099, wood, 0.027);
    cushion(c.kit, swing, 0.329, -1.66, -0.066, 0.465, 0.411, 0.147, '#d99867');
    batchDetails(swing);
    // 秋千和吊绳绕同一悬挂点往复摆动。
    c.animate((t) => {
      swing.rotation.x = Math.sin(t * 1.747) * 0.107;
    });
    // 户外餐桌与长凳。
    const picnic = group(g, -3.981, 0.146, 4.714, half);
    box(picnic, 0, 0.747, 0, 2.319, 0.086, 0.738, wood, 0.023);
    for (const s of [-1, 1]) {
      for (const k of [-1, 1]) {
        box(picnic, 0.831 * s, 0.365, 0.255 * k, 0.083, 0.742, 0.081, walnut);
        box(picnic, 0.792 * s, 0.218, 0.713 * k, 0.123, 0.436, 0.204, walnut);
      }
      box(picnic, 0, 0.446, 0.711 * s, 2.153, 0.072, 0.262, wood, 0.021);
    }
    plant(picnic, 0, 0.791, 0, 0.321, true);
    // 桂花树沿庭院右侧生长，枝下设环形树池。
    const tree = group(g, 5.983, 0, 4.613);
    tube(tree, 0, 0.178, 0, 0.987, 0.347, '#b69a7f', 0.972, 36);
    tube(tree, 0, 0.353, 0, 0.881, 0.061, '#544431');
    rod(tree, [0, 0.39, 0], [0.104, 2.21, 0.003], 0.187, walnut, 0.089);
    for (let j = 0; j < 11; j++) {
      const t = j * 2.399,
        x = Math.cos(t) * (0.51 + j * 0.058),
        z = Math.sin(t) * (0.441 + j * 0.049),
        y = 2.951 - j * 0.087;
      rod(tree, [0.064, 1.361, 0], [x, y, z], 0.055, walnut, 0.016);
      for (let k = 0; k < 8; k++) {
        const dx = x + 0.444 * Math.sin(k * 1.914),
          dz = z + 0.41 * Math.cos(k * 1.708);
        orb(
          tree,
          dx,
          y + c.rng() * 0.522,
          dz,
          0.396,
          0.353,
          0.393,
          ['#426d38', '#558749', '#82a747', '#749b58'][k % 4],
        );
        orb(tree, dx + 0.073, y + 0.53, dz, 0.048, 0.059, 0.057, '#ffd587');
      }
    }
    for (let j = 0; j < 42; j++) {
      const a = j * 2.399,
        r = 0.38 + 0.473 * c.rng(),
        x = Math.cos(a) * r,
        z = Math.sin(a) * r;
      orb(tree, x, 0.431, z, 0.139, 0.128, 0.128, j % 2 ? '#7ca14b' : '#50783b');
      orb(tree, x, 0.559, z, 0.042, 0.047, 0.043, j % 2 ? '#f4a65c' : '#ffde96');
    }
    piece(g, 'bench', 3.634, 4.49, half);
    const stepping = [
      [-1.31, 3.69],
      [-0.711, 3.838],
      [-0.092, 3.992],
      [0.458, 4.164],
      [-1.501, 4.407],
      [-1.345, 5.029],
      [-0.79, 5.305],
      [-0.181, 5.475],
      [0.381, 5.578],
    ];
    for (const [x, z] of stepping) tube(g, x, 0.021, z, 0.276, 0.046, c.marble, 0.274, 8).scale.z = 0.813;
    plant(g, -1.843, 0, 2.99, 0.72, true);
    plant(g, -1.781, 0, 6.011, 0.63, true);
    plant(g, 3.729, 0, 6.11, 0.932, true);
  } else {
    // 浅景观水池与石板路等高，两只独立水口向内形成涟漪。
    const deck = group(g, -4.991, 0, 4.736);
    box(deck, 0, 0.069, 0, 6.26, 0.146, 3.419, steel, 0.171);
    waterSurface(c, deck, 0, 0.156, 0, 5.953, 3.103);
    for (const s of [-1, 1]) {
      const x = -4.991 + 1.535 * s;
      box(g, x, 0.268, 3.324, 0.498, 0.383, 0.32, c.marble, 0.031);
      curve(
        c.kit,
        g,
        [
          [x, 0.388, 3.369],
          [x, 0.511, 3.521],
          [x, 0.416, 3.826],
          [x, 0.154, 4.09],
        ],
        0.022,
        '#cdedf1',
      );
      for (let i = 0; i < 3; i++) {
        const r = c.ring(c.live, x, 0.161, 4.09, 0.417, 0.007, '#c5eaf0');
        // 涌泉在落水点产生逐渐扩张的水纹。
        c.animate((t) => {
          const v = 0.056 + ((t * 0.417 + i / 3) % 1) * 1.503;
          r.scale.set(v, v, 1);
        });
      }
    }
    box(g, 4.551, 0.038, 4.756, 6.77, 0.071, 3.544, c.marble);
    for (let j = 0; j < 16; j++) box(g, 1.342 + j * 0.424, 0.079, 4.756, 0.363, 0.057, 3.444, '#b8a391');
    for (const x of [2.576, 4.063]) piece(g, 'chaise', x, 4.771, Math.PI, 0.978, 0.123);
    piece(g, 'deckTable', 6.364, 4.291, 0, 1, 0.121);
    piece(g, 'outdoorSofa', 6.812, 5.079, -half, 0.818, 0.122);
    rail(c, g, 4.58, 6.668, 6.792);
    rail(c, g, -4.943, 6.623, 6.37);
    plant(g, 7.571, 0.091, 3.107, 1.171);
  }
  for (const s of [-1, 1]) {
    c.lightAt(4.545 * s, 2.948, 4.632, warm ? '#ffc37a' : '#bdeaf8', 11.1, 6.512);
    box(
      g,
      s * (c.R * 0.5) + c.door * 0.5,
      0.229,
      c.F - 0.118,
      c.R - s * c.door - 2.291,
      0.445,
      0.185,
      warm ? wood : c.marble,
    );
  }
}

// 室内轻隔断开口处做双门套与过门石，在剖面下仍能辨认动线。
function divider(c, g, x, z, w, yaw = 0, door = null, finish = ivory) {
  const p = c.group(g, x, 0, z, yaw);
  const bays =
    door == null
      ? [[-w / 2, w / 2]]
      : [
          [-w / 2, door - 0.546],
          [door + 0.546, w / 2],
        ];
  for (const [l, r] of bays) {
    if (r <= l) continue;
    c.box(p, (l + r) / 2, 0.654, 0, r - l, 1.314, 0.128, finish);
    c.box(p, (l + r) / 2, 1.326, 0, r - l, 0.041, 0.155, c.warm ? walnut : steel);
    c.box(p, (l + r) / 2, 0.065, 0.064, r - l, 0.107, 0.034, c.wood);
  }
  if (door != null) {
    for (const s of [-1, 1]) c.box(p, door + s * 0.538, 0.683, 0, 0.068, 1.371, 0.18, c.darkWood);
    c.box(p, door, 0.012, 0, 1.029, 0.024, 0.149, c.brass);
  }
}

// 卫浴间保留瓷砖缝、花洒、置物格和圆形背光镜。上层加长湿区。
function bath(c, parent, x, z, upper = false) {
  const { box, group, orb, ring, rod, tube, brass, bulb, ceramic, steel, glass, ink, craft } = c;
  const wet = group(parent, x, 0, z),
    depth = upper ? 3.286 : 2.56;
  const mat = craft.tiles(['#99b0b0', '#b2c2bc', '#c1cecc'], 5, 7, '#657779');
  box(wet, 0, 0.014, depth / 2, 2.17, 0.027, depth, mat);
  box(wet, 0, 1.347, 0.03, 2.171, 2.678, 0.087, mat);
  for (const s of [-1, 1]) divider(c, wet, s * 1.118, depth * 0.5, depth, half, null, '#a9bbbc');
  divider(c, wet, 0, depth, 2.317, 0, 0.388, '#b9c5c5');
  box(wet, -0.552, 0.531, 0.364, 0.976, 0.532, 0.527, c.wood, 0.034);
  box(wet, -0.552, 0.817, 0.364, 1.037, 0.084, 0.579, c.marble, 0.021);
  orb(wet, -0.576, 0.892, 0.404, 0.328, 0.093, 0.188, ceramic);
  orb(wet, -0.576, 0.962, 0.398, 0.244, 0.039, 0.136, '#c1d1d3');
  ring(wet, -0.568, 1.717, 0.116, 0.416, 0.023, bulb, false);
  const mirror = c.kit.mesh(wet, new T.CircleGeometry(0.393, 56), c.reflection, -0.568, 1.717, 0.116);
  mirror.castShadow = false;
  c.world.userData.mirrorArea = { axis: 'z' };
  curve(
    c.kit,
    wet,
    [
      [-0.893, 0.823, 0.183],
      [-0.893, 1.107, 0.183],
      [-0.817, 1.16, 0.231],
      [-0.761, 1.093, 0.315],
    ],
    0.018,
    brass,
  );
  const wc = group(wet, -0.528, 0, depth - 0.674, half);
  box(wc, 0, 0.447, -0.373, 0.496, 0.832, 0.249, ceramic, 0.058);
  tube(wc, 0, 0.886, -0.374, 0.044, 0.015, steel);
  tube(wc, 0, 0.186, 0.009, 0.203, 0.36, ceramic, 0.164);
  orb(wc, 0, 0.382, 0.044, 0.264, 0.153, 0.344, ceramic);
  orb(wc, 0, 0.494, 0.093, 0.205, 0.068, 0.238, '#b9cad0');
  ring(wc, 0, 0.531, 0.106, 0.221, 0.029, ceramic).scale.y = 1.196;
  if (upper) {
    box(wet, 0.561, 0.076, 0.724, 0.991, 0.11, 1.285, c.marble);
    box(wet, 0.073, 1.101, 0.736, 0.018, 2.212, 1.244, glass);
    box(wet, 0.325, 1.106, 1.331, 0.521, 2.217, 0.021, glass);
    for (const x of [0.071, 0.579]) rod(wet, [x, 0.083, 1.332], [x, 2.228, 1.332], 0.015, ink);
    curve(
      c.kit,
      wet,
      [
        [0.654, 0.711, 0.14],
        [0.654, 2.063, 0.14],
        [0.654, 2.317, 0.213],
        [0.654, 2.312, 0.643],
      ],
      0.022,
      brass,
    );
    tube(wet, 0.654, 2.288, 0.643, 0.157, 0.048, brass);
    box(wet, 0.352, 0.044, 1.922, 0.871, 0.024, 0.501, '#758d89', 0.008);
  } else {
    c.plant(wet, 0.789, 0.027, 0.523, 0.487);
    for (let i = 0; i < 3; i++)
      box(wet, 0.622, 1.297 + i * 0.134, 0.162, 0.446, 0.091, 0.193, i % 2 ? '#6a9f97' : ivory, 0.032);
  }
}

// 独立岛台可以从三面近看，水槽、燃气灶、五金和沿墙吊柜均为立体几何。
function kitchen(c, parent, x, z, w) {
  const { box, group, ring, tube, brass, plant, wood, ink, warm, marble, steel, sign } = c;
  const g = group(parent, x, 0, z),
    finish = warm ? wood : '#345760';
  counter(c, g, 0, 0.442, w, 0.818, 0.911, finish, marble, 7);
  caseBack(c, g, 0, 2.249, 0.024, w, 0.862, warm ? wood : steel, 'slats');
  box(g, 0, 1.362, 0.082, w, 0.934, 0.069, c.craft.tiles(['#98a69a', '#9eac9f', '#84998d'], 17, 4, '#e2d9c9'));
  for (let j = 0; j < 6; j++) {
    const x = ((j - 2.5) * w) / 6;
    box(g, x, 2.253, 0.224, w / 6 - 0.017, 0.872, 0.394, warm ? '#eee2c6' : ivory, 0.012);
    box(g, x, 1.879, 0.448, 0.198, 0.026, 0.027, brass);
  }
  box(g, 0, 1.783, 0.393, w - 0.056, 0.023, 0.056, c.bulb);
  box(g, w * 0.245, 0.927, 0.451, 1.126, 0.034, 0.566, ink, 0.032);
  for (const s of [-1, 1]) {
    ring(g, w * 0.245 + 0.273 * s, 0.957, 0.451, 0.19, 0.016, steel);
    ring(g, w * 0.245 + 0.273 * s, 0.96, 0.451, 0.118, 0.01, steel);
  }
  tube(g, w * 0.245 + 0.273, 1.078, 0.451, 0.163, 0.234, warm ? '#bd4b35' : steel);
  tube(g, w * 0.245 + 0.273, 1.206, 0.451, 0.17, 0.026, steel);
  tube(g, w * 0.245 + 0.273, 1.249, 0.451, 0.044, 0.064, ink);
  box(g, -w * 0.216, 0.923, 0.434, 0.931, 0.033, 0.526, steel, 0.026);
  box(g, -w * 0.216, 0.939, 0.434, 0.823, 0.032, 0.424, '#51616b', 0.029);
  curve(
    c.kit,
    g,
    [
      [-w * 0.216, 0.926, 0.151],
      [-w * 0.216, 1.278, 0.151],
      [-w * 0.216, 1.313, 0.387],
      [-w * 0.216, 1.173, 0.387],
    ],
    0.023,
    steel,
  );
  for (let j = 0; j < 3; j++) {
    const x = -0.28 + j * 0.203;
    tube(g, x, 1.054, 0.311, 0.089, 0.27, [ivory, '#347468', '#9b4933'][j]);
    tube(g, x, 1.197, 0.311, 0.092, 0.033, wood);
  }
  plant(g, -w * 0.41, 0.925, 0.4, 0.342);
  const island = counter(c, g, 0, 2.223, w * 0.749, 0.889, 0.952, finish, warm ? marble : steel, 5);
  c.decor().vase(island, -w * 0.221, 0.954, -0.026);
  c.decor().books(island, 0.398, 0.953, -0.024, 4);
  for (const s of [-1, 1]) pendant(c, g, w * 0.198 * s, 2.233, 2.131, 3.13, 0.236, warm ? brass : ink);
}

// 以一面石材壁炉和两侧收纳架形成起居室焦点，装饰灯在白天也保留暖色。
function fireplace(c, parent, x, z) {
  const { group, box, rod, brass, wood, darkWood, ink, warm, bulb } = c;
  const g = group(parent, x, 0, z);
  box(g, 0, 1.532, 0, 3.937, 3.095, 0.336, warm ? '#deccad' : c.marble);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 8; i++)
      box(g, s * (1.364 + i * 0.076), 1.511, 0.198, 0.041, 3.002, 0.084, warm ? darkWood : steel);
    box(g, s * 1.301, 1.546, 0.201, 0.024, 2.857, 0.042, bulb);
  }
  caseBack(c, g, 0, 1.526, -0.172, 3.917, 3.018, darkWood);
  box(g, 0, 0.391, 0.184, 2.437, 0.634, 0.176, ink, 0.016);
  box(g, 0, 0.092, 0.412, 2.628, 0.158, 0.665, c.marble, 0.032);
  for (let i = 0; i < 10; i++) {
    const x = -0.967 + i * 0.217;
    rod(g, [x - 0.145, 0.178, 0.331], [x + 0.153, 0.217, 0.416], 0.061, '#71513d');
    c.orb(
      g,
      x,
      0.278,
      0.373,
      0.073,
      0.164 + 0.091 * Math.sin(i * 3.7),
      0.051,
      i % 2 ? '#ffad37' : bulb,
    ).rotation.z = 0.293 * Math.cos(i);
  }
  box(g, 0, 0.822, 0.31, 2.582, 0.12, 0.493, wood, 0.025);
  c.decor().picture(g, 0, 1.97, 0.193, 2.11, 1.237, warm ? 'print' : 'hills');
  box(g, 0, 2.724, 0.391, 1.67, 0.068, 0.106, brass);
}

// 餐桌、两侧四把椅子和伴随的低吊灯。
function dinner(c, parent, x, z, yaw = 0, scale = 1) {
  const g = c.group(parent, x, 0, z, yaw);
  g.scale.setScalar(scale);
  c.piece(g, 'table', 0, 0);
  for (const dx of [-0.616, 0.616])
    for (const s of [-1, 1]) c.piece(g, 'chair', dx, 0.98 * s, s < 0 ? 0 : Math.PI);
  for (const dx of [-0.761, 0, 0.761]) pendant(c, g, dx, 0, 2.047, 3.092, 0.216, c.warm ? c.brass : steel);
  c.box(g, 0, 3.099, 0, 2.037, 0.048, 0.065, c.ink);
}

// 一层分别采用挑空起居室与带三面台阶的下沉会客区。
function living(c, root) {
  const { b, f, a, warm, box, group, plant, piece } = c;
  const g = c.layer(root);
  const oak = floorFinish(c, warm ? 'oak' : 'pale');
  if (warm) {
    slab(c, g, -a, a, b, f, oak);
    fireplace(c, g, -4.588, b + 0.224);
    piece(g, 'shelf', -6.936, -3.84, half, 0.894);
    piece(g, 'plant', -6.814, -5.443);
    piece(g, 'rug', -4.431, -1.366, 0, 1.074);
    piece(g, 'sofa', -4.38, -0.073, Math.PI, 1.12, 0.029);
    piece(g, 'tea', -4.387, -1.648, 0, 1.027, 0.032);
    piece(g, 'loungeSeat', -6.421, -1.756, 1.435, 0.961, 0.028);
    piece(g, 'stool', -2.537, -2.014, 0, 0.908, 0.028);
    piece(g, 'arcLamp', -6.773, 0.404, half, 0.851);
    piece(g, 'console', -1.259, -5.437, 0, 0.792);
    piece(g, 'plant', -1.283, 1.093);
    bath(c, g, 2.123, b + 0.145);
    kitchen(c, g, 5.493, b + 0.116, 3.862);
    dinner(c, g, 5.294, 0.032, 0, 1.052);
    piece(g, 'plant', 6.976, 1.246, 0, 1.1);
    piece(g, 'shelf', 7.132, -1.974, -half, 0.956);
    piece(g, 'bench', 2.953, 0.362, half, 0.857);
  } else {
    // 下沉区保留真实高度差，前后左右分别用踏步收边。
    const x = 4.713,
      z = -0.561,
      pw = 5.846,
      pd = 4.16,
      X = x - pw / 2,
      Z = z - pd / 2;
    slab(c, g, -a, X, b, f, oak);
    slab(c, g, X + pw, a, b, f, oak);
    slab(c, g, X, X + pw, b, Z, oak);
    slab(c, g, X, X + pw, Z + pd, f, oak);
    slab(c, g, X, X + pw, Z, Z + pd, oak, -0.347);
    for (const s of [-1, 1]) {
      box(g, x, -0.172, z + s * (pd / 2 - 0.128), pw, 0.054, 0.263, c.marble);
      box(g, x + s * (pw / 2 - 0.13), -0.175, z, 0.261, 0.059, pd - 0.535, c.marble);
      box(g, x, -0.205, z + s * (pd / 2 - 0.239), pw - 0.5, 0.014, 0.022, c.bulb);
      box(g, x + s * (pw / 2 - 0.219), -0.211, z, 0.014, 0.024, pd - 0.521, c.bulb);
    }
    const lounge = group(g, x, -0.347, z);
    piece(lounge, 'rug', 0, 0);
    piece(lounge, 'sofa', 0, -1.087, 0, 1.158, 0.029);
    piece(lounge, 'tea', -0.267, 0.193, 0, 1, 0.034);
    piece(lounge, 'loungeSeat', 2.034, 0.508, -1.964, 0.929, 0.02);
    piece(lounge, 'pouf', -2.009, 0.971, 0, 0.955, 0.026);
    piece(g, 'plant', 7.785, 1.484);
    kitchen(c, g, 4.163, b + 0.125, 5.566);
    bath(c, g, -1.078, b + 0.145);
    piece(g, 'shelf', 7.842, -4.855, -half, 0.966);
    // 影音室有吸音条、低音箱、独立座椅和壁挂投影。
    const cinema = group(g, -5.971, 0, b + 0.163);
    box(cinema, 0, 1.471, 0, 4.279, 2.973, 0.088, steel);
    caseBack(c, cinema, 0, 1.481, -0.047, 4.267, 2.922, '#597285');
    for (let i = -15; i <= 15; i++) box(cinema, i * 0.133, 1.451, 0.069, 0.063, 2.884, 0.056, '#445464');
    c.decor().picture(cinema, 0, 1.698, 0.146, 3.004, 1.658, 'hills');
    for (const s of [-1, 1]) {
      box(cinema, 1.831 * s, 0.679, 0.329, 0.324, 1.337, 0.426, c.ink, 0.026);
      for (const y of [0.361, 0.942]) c.frontDisk(cinema, 1.831 * s, y, 0.55, 0.121, 0.062, '#67747f');
      piece(cinema, 'loungeSeat', 0.687 * s, 2.223, Math.PI, 0.973);
    }
    divider(c, g, -6.017, -2.788, 4.592, 0, 1.606, '#617079');
    divider(c, g, -3.819, -4.53, 3.391, half, null, '#677379');
    dinner(c, g, -5.962, -0.441, half, 0.98);
    piece(g, 'console', -7.812, -0.445, half, 0.952);
    piece(g, 'plant', -4.599, 1.218);
    piece(g, 'nightBooks', 0.924, 0.736);
  }
  // 入户门脚垫、挂衣墙与吊灯给玄关留出通行侧。
  box(g, c.door, 0.02, f - 0.557, 1.528, 0.037, 0.925, warm ? '#b2885b' : '#536f7d', 0.019);
  for (let i = -5; i <= 5; i++) box(g, c.door + i * 0.13, 0.041, f - 0.569, 0.021, 0.009, 0.737, ivory);
  for (const x of [-4.365, 4.442]) c.lightAt(x, 2.612, -0.959, warm ? '#ffcb8b' : '#e6f4ff', 16.221, 6.827);
  return g;
}

// 主卧软包、门后的衣柜和不同灯具，另一侧给独立书房或客卧留门。
function bedroom(c, g, x, z, w, guest = false) {
  const { piece, box, group, b, plant } = c;
  const room = group(g, x, 0, z);
  box(room, 0, 1.506, 0.042, w - 0.096, 3.017, 0.174, guest ? '#ddc9bf' : c.warm ? '#c5a486' : '#8da7af');
  for (const s of [-1, 1]) {
    for (let j = 0; j < 6; j++)
      box(room, s * (w * 0.5 - 0.132 - j * 0.078), 1.481, 0.139, 0.048, 2.959, 0.051, c.wood);
    box(room, 1.067 * s, 2.894, 0.172, 1.982, 0.039, 0.045, c.bulb);
  }
  const scale = guest ? 0.922 : 1.075;
  piece(room, 'guestMat', 0, 2.181, 0, guest ? 0.79 : 0.947);
  piece(room, guest ? 'guestBed' : 'bed', 0, 1.616, 0, scale, 0.014);
  for (const s of [-1, 1])
    piece(room, guest && s < 0 ? 'nightBooks' : 'bedside', s * (guest ? 1.394 : 1.631), 0.647);
  c.decor().picture(room, 0, 2.228, 0.154, 1.757, 0.91, guest ? 'print' : 'hills');
  if (!guest) piece(room, 'bench', 0, 3.275, 0, 0.912);
  if (w > 4.419) plant(room, -w / 2 + 0.442, 0, 2.737, 0.784);
}

// 书房、电竞工作台和画室分别利用河景窗、窗边坐席和侧光。
function upperRooms(c, root, route) {
  const { a, b, f, warm, piece, plant, box, group } = c;
  const g = c.layer(root);
  const oak = floorFinish(c, warm ? 'walnut' : 'oak');
  const x = route.x,
    left = x - route.width / 2 - 0.022,
    right = x + route.width / 2 + 0.022;
  const back = route.end - 0.03,
    edge = route.start + 0.023;
  // 前后相通的折返平台、挑空与下行洞口不能重叠。
  slab(c, g, left, right, b, back, oak);
  slab(c, g, left, right, edge, f, oak);
  slab(c, g, right, a, b, f, oak);
  if (warm) {
    slab(c, g, -a, -2.075, b, -1.886, oak);
    slab(c, g, -2.075, left, b, f, oak);
    rail(c, g, (-a - 2.075) * 0.5, -1.991, a - 2.075);
    rail(c, g, -1.986, (f - 1.886) / 2, f + 1.886, half);
    bedroom(c, g, -4.836, b + 0.175, 5.38);
    divider(c, g, -2.075, (b - 1.885) / 2, -1.885 - b, half, -1.416);
    piece(g, 'wardrobe', -1.583, -4.747, half, 0.925);
    bedroom(c, g, 5.533, b + 0.163, 4.077, true);
    divider(c, g, 5.48, -2.227, 4.319, 0, -1.351);
    divider(c, g, 3.347, -4.201, 4.074, half, null, ivory);
    bath(c, g, 2.089, b + 0.145, true);
    // 开放画室有斜撑画架、颜料架和晒画区。
    piece(g, 'writing', 5.672, -1.652, 0, 0.866);
    piece(g, 'studyChair', 5.697, -0.656, Math.PI, 0.939);
    piece(g, 'easel', 3.121, 0.11, 0.363, 1.109);
    piece(g, 'shelf', 7.166, 0.14, -half, 1.163);
    piece(g, 'pouf', 4.123, 0.875);
    piece(g, 'plant', 1.514, 1.218);
    plant(g, 6.551, 0, 1.547, 0.526, true);
    for (let j = 0; j < 6; j++) {
      const frame = group(g, 1.429 + j * 0.098, 0, -0.628, half + 0.057 * j);
      frame.rotation.x = 0.086 * j;
      box(frame, 0, 0.578, 0, 0.816, 1.156, 0.041, c.wood);
      box(frame, 0, 0.573, 0.031, 0.742, 1.061, 0.032, j % 2 ? '#b4cbc9' : '#ded3c6');
    }
  } else {
    slab(c, g, -a, left, b, f, oak);
    bedroom(c, g, 5.751, b + 0.173, 5.161);
    piece(g, 'wardrobe', 3.61, -3.111, half, 0.818);
    divider(c, g, 3.082, -3.617, 4.976, half, 0.404, stone);
    divider(c, g, 5.801, -1.516, 5.412, 0, -1.314, stone);
    bath(c, g, -0.997, b + 0.145, true);
    piece(g, 'desk', 1.587, b + 0.854, 0, 0.911);
    piece(g, 'officeSeat', 1.662, -4.173, Math.PI, 0.969);
    box(g, 1.587, 1.658, b + 0.232, 2.375, 1.498, 0.061, '#3f4957', 0.023);
    for (let j = 0; j < 6; j++)
      box(
        g,
        1.588 + (j - 2.5) * 0.297,
        1.943 + (j % 2) * 0.283,
        b + 0.266,
        0.273,
        0.326,
        0.139,
        j % 3 === 0 ? '#6d86af' : '#acd4e5',
        0.043,
      );
    divider(c, g, 1.461, -2.89, 2.873, 0, 0.201, '#90a6ab');
    piece(g, 'library', -7.883, -3.88, half, 0.886);
    piece(g, 'ladder', -7.334, -3.349, half, 0.928);
    piece(g, 'writing', -5.82, -5.076, 0, 0.971);
    piece(g, 'studyChair', -5.769, -3.947, Math.PI);
    piece(g, 'globe', -4.329, -5.036);
    piece(g, 'rug', -6.023, -0.213, 0, 0.85);
    piece(g, 'loungeSeat', -6.816, -0.527, 0.731, 1.081, 0.028);
    piece(g, 'deckTable', -5.713, -0.017, 0, 1.112, 0.029);
    piece(g, 'arcLamp', -7.448, 0.663);
    // 南向观星露台。望远镜镜筒位于扶手之上，栏杆与支点连续。
    slab(c, g, 0.402, a, f, f + 1.535, c.marble);
    rail(c, g, (a + 0.402) / 2, f + 1.482, a - 0.402);
    for (const u of [0.47, a - 0.052]) rail(c, g, u, f + 0.751, 1.516, half);
    piece(g, 'scope', 3.183, f + 0.641, -0.239, 0.947);
    piece(g, 'deckChair', 1.389, f + 0.656, Math.PI, 0.881);
    piece(g, 'planter', 7.162, f + 0.833);
    piece(g, 'sofa', 5.655, -0.792, 0, 1.084);
    piece(g, 'tea', 5.589, 0.504);
    piece(g, 'plant', 7.833, 1.217);
    piece(g, 'bench', 0.672, -0.612, half, 0.986);
    counter(c, g, 0.866, 0.936, 1.51, 0.516, 0.648, '#637e83', c.marble, 2);
    c.decor().vase(g, 0.559, 0.654, 0.91);
    c.decor().books(g, 0.96, 0.653, 0.951, 5);
    piece(g, 'plant', 2.142, 0.518, 0, 0.943);
  }
  for (const u of [left, right]) rail(c, g, u, (back + edge) * 0.5, edge - back, half);
  rail(c, g, x, edge, right - left);
  for (const u of [-5.335, 4.949]) c.lightAt(u, RISE + 2.577, -3.821, warm ? '#ffcf9e' : '#d1e4ff', 13.99, 5.89);
}

// 门口进院时显示首层，外观、单层和剖面各有初始取景。点击楼梯不触碰主屋层号。
export function decorate(c) {
  const warm = c.id === 'guga',
    a = warm ? 7.679 : 8.434,
    b = -6.207,
    f = 2.132;
  Object.assign(c, { warm, a, b, f, door: warm ? 1.552 : -0.384, mode: '1' });
  // 现代住宅基座抬高，确保下沉地台底部高于庭院地坪。
  const lift = warm ? 0 : 0.445;
  const house = c.group(c.world, 0, lift, 0);
  const downstairs = c.group(house),
    upstairs = c.group(house, 0, RISE, 0);
  if (lift) {
    for (const s of [-1, 1]) {
      c.box(c.fixed, 0, 0.092, s > 0 ? f - 0.052 : b + 0.052, a * 2, 0.23, 0.104, steel);
      c.box(c.fixed, s * (a - 0.052), 0.092, (f + b) * 0.5, 0.104, 0.23, f - b, steel);
    }
    for (let step = 0; step < 3; step++)
      c.box(c.fixed, c.door, 0.385 - step * 0.128, f + 0.164 + step * 0.326, 2.143, 0.12, 0.381, c.marble, 0.017);
  }
  const cover = c.layer(house, 0, RISE * 2 - 0.086, 0);
  const route = { x: warm ? 0.055 : -3.019, start: 1.067, end: -3.463, width: 1.342, count: 18, from: 1, to: 2 };
  courtyard(c, c.fixed);
  shell(c, downstairs, false);
  shell(c, upstairs, true);
  roof(c, cover);
  living(c, downstairs);
  upperRooms(c, upstairs, route);
  const stairs = staircase(house, c.kit, route);
  const plane = new T.Plane(new T.Vector3(0, 1, 0), -RISE - lift);
  const local = new T.Vector3();
  const modes = {
    1: [1, 0.671, 1.116, 4.04],
    2: [RISE + 0.931, 0.736, 1.181, 7.02],
    all: [2.533, 0.436, 1.063, 6.95],
    outside: [2.616, 0.396, 1.051, 8.158],
  };
  // 只在实际梯井下行，剖面中点击楼板进入对应层。
  function pick(ray) {
    if (c.mode === 'outside') return null;
    const p = ray.ray.intersectPlane(plane, local);
    const inside =
      p &&
      Math.abs(p.x - route.x) < route.width / 2 + 0.044 &&
      p.z >= route.end - 0.117 &&
      p.z <= route.start + 0.073;
    if (c.mode === '1') return stairs.hit(ray, 1, null) ? 'villa-2' : null;
    if (inside) return 'villa-1';
    if (c.mode === 'all' && p && Math.abs(p.x) < a && p.z >= b && p.z <= f) {
      if (warm && p.x < -2.075 && p.z > -1.886) return 'villa-1';
      return 'villa-2';
    }
    return null;
  }
  // 改变相机目标高度与可见楼板，保留已选择的朝向。
  function set(view, lens) {
    if (!Object.hasOwn(modes, view)) return;
    c.mode = view;
    cover.visible = view === 'outside';
    upstairs.visible = view !== '1';
    stairs.landing.visible = view === '1';
    const [y, pitch, zoom, height] = modes[view];
    c.area.center = [0, y + lift, view === '2' ? -1.248 : 0.044];
    c.area.pitch = pitch;
    c.area.zoom = zoom;
    c.area.height = height + lift;
    c.area.focusY = (view === '2' ? RISE : 0) + lift;
    if (lens) lens.setView(c.area.focusY, zoom, pitch);
  }
  set('1');
  // 只读返回参观层级，切换楼层始终经过统一的可见性更新。
  return { section: { get: () => c.mode, set }, pick };
}
