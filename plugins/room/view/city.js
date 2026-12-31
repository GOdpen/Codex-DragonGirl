import * as T from './vendor/three.module.min.js';
import { random } from './materials.js';
import { atmosphere, architectureSkin } from './atmosphere.js';
import { indexScenery } from './interaction/pick-static.js';

const streetY = -55.65;
const concrete = '#aab4bf',
  rail = '#576875',
  pale = '#c8cdda',
  lamp = '#ffd98b',
  red = '#ff5142',
  steel = '#7c8ea1';

// 不同长度的梁、塔楼和街灯共用少数网格，所有立面用同一套时段参数。
function cityParts(scene, sky) {
  const skin = architectureSkin(sky);
  const blockData = [],
    barData = [],
    trees = [],
    shadows = [];
  const orientation = new T.Quaternion(),
    unit = new T.Vector3(0, 1, 0);
  // 传入尺寸均为真实世界米数，风格编号单独写入实例属性。
  function box(x, y, z, w, h, d, color, style = 0, seed = 0, yaw = 0) {
    blockData.push([x, y, z, w, h, d, color, style, seed, yaw]);
  }
  // 用空间中的两个点确定钢缆、桅杆或桥梁的长度与旋转。
  function beam(a, b, r, color, glow = false) {
    const diff = new T.Vector3(...b).sub(new T.Vector3(...a));
    const len = diff.length();
    const q = new T.Quaternion().setFromUnitVectors(unit, diff.normalize());
    barData.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, r, len, r, color, glow ? 4 : 0, 0, q]);
  }
  // 不同朝向的树冠用多组错开的分枝实现，根部额外留出柔和的接触投影。
  function tree(x, y, z, h, tint) {
    const size = h * 0.219;
    box(x, y + h * 0.283, z, 0.129, h * 0.56, 0.129, '#615346');
    const near = Math.hypot(x, z) < 78;
    if (near) {
      for (let i = 0; i < 4; i++) {
        const a = i * 1.554 + h * 0.336,
          dx = Math.cos(a) * size * 0.837,
          dz = Math.sin(a) * size * 0.837;
        if (i % 2 === 0) beam([x, y + 0.208 * h, z], [x + dx, y + 0.615 * h, z + dz], 0.047, '#69584c');
        trees.push([
          x + dx,
          y + h * (0.559 + 0.089 * Math.sin(a * 3.2)),
          z + dz,
          size,
          size * 1.039,
          size * 0.981,
          ['#526e4d', tint, '#63814e', tint][i],
          8,
          h,
          a,
        ]);
      }
    }
    trees.push([x, y + h * 0.73, z, size * 1.26, size * 1.644, size * 1.137, tint, 8, h, h * 1.76]);
    shadows.push([x, y + 0.015, z, h * 0.791, 1, h * 0.721, '#2b3b47', 9, h, 0]);
  }
  // 实例化保证数千个窗间柱和街景细节只占少量绘制调用。
  function batch(items, geometry) {
    if (!items.length) {
      geometry.dispose();
      return;
    }
    const count = items.length,
      style = new Float32Array(count * 2);
    const geom = new T.InstancedMesh(geometry, skin, count);
    const position = new T.Vector3(),
      scale = new T.Vector3(),
      transform = new T.Matrix4(),
      tint = new T.Color();
    for (let i = 0; i < count; i++) {
      const [x, y, z, w, h, d, color, kind, seed, yaw] = items[i];
      const rotation = typeof yaw === 'number' ? orientation.setFromAxisAngle(unit, yaw) : yaw;
      transform.compose(position.set(x, y, z), rotation, scale.set(w, h, d));
      geom.setMatrixAt(i, transform);
      geom.setColorAt(i, tint.set(color));
      style[i * 2] = kind;
      style[i * 2 + 1] = seed;
    }
    geometry.setAttribute('style', new T.InstancedBufferAttribute(style, 2));
    indexScenery(geom);
    geom.frustumCulled = false;
    geom.renderOrder = 24;
    scene.add(geom);
    items.length = 0;
  }
  // 相同拓扑的部件只上传一次，完成后丢弃临时变换表。
  function complete() {
    batch(blockData, new T.BoxGeometry());
    batch(barData, new T.CylinderGeometry(1, 1, 1, 7));
    batch(trees, new T.IcosahedronGeometry(1, 0));
    if (shadows.length) batch(shadows, new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
  }
  return { box, beam, tree, complete };
}

// 在近处屋顶补上压顶、设备间、风机、太阳能板和障碍灯，避免俯视时只出现纯色方块。
function rooftop(parts, rng, x, y, z, w, d, index) {
  const { box, beam, tree } = parts;
  const halfW = w * 0.5,
    halfD = d * 0.5;
  box(x, y + 0.074, z, w + 0.126, 0.151, d + 0.126, steel);
  for (const s of [-1, 1]) {
    box(x + s * (halfW - 0.111), y + 0.367, z, 0.21, 0.662, d, concrete);
    box(x, y + 0.367, z + s * (halfD - 0.111), w, 0.662, 0.21, concrete);
  }
  const a = x - w * 0.168,
    b = z - d * 0.187;
  box(a, y + 1.342, b, w * 0.42, 2.419, d * 0.34, '#919ba8');
  box(a, y + 2.616, b, w * 0.436, 0.188, d * 0.352, pale);
  for (const side of [-1, 1]) box(a + w * 0.162 * side, y + 1.369, b, 0.146, 2.538, d * 0.356, '#6c7d8b');
  // 每座设备间有独立的排风机、铜管和检修道。
  for (const j of [-1, 1]) {
    const u = a + j * w * 0.076;
    beam([u, y + 2.612, b], [u, y + 2.863, b], 0.739, '#526778');
    beam([u, y + 2.862, b], [u, y + 2.877, b], 0.601, '#344756');
    beam([u, y + 2.861, b], [u, y + 2.921, b], 0.152, concrete);
    for (let k = 0; k < 5; k++) {
      const q = k * 1.256;
      beam([u, y + 2.89, b], [u + 0.496 * Math.cos(q), y + 2.89, b + 0.496 * Math.sin(q)], 0.078, steel);
    }
  }
  for (let j = 0; j < 2; j++) {
    box(a + w * 0.249, y + 0.309, b + 0.331 * j, w * 0.193, 0.146, 0.126, rail);
    box(a + w * 0.342, y + 0.309, b + 1.683 + j * 0.196, 0.146, 0.146, 3.299, rail);
  }
  box(a + w * 0.096, y + 1.126, b + d * 0.172, 1.094, 1.936, 0.135, rail);
  for (let i = 0; i < 3; i++)
    box(a - w * 0.095, y + 0.971 + i * 0.366, b + d * 0.177, 1.685, 0.26, 0.144, steel, 7);
  for (let i = 0; i < 2; i++) {
    const cx = x + w * 0.262,
      cz = z - d * 0.204 + i * 2.291;
    box(cx, y + 0.751, cz, 2.571, 1.196, 1.909, concrete);
    box(cx, y + 1.384, cz, 2.203, 0.171, 1.693, rail, 7);
    for (const offset of [-0.558, 0.558])
      beam([cx + offset, y + 1.473, cz], [cx + offset, y + 1.537, cz], 0.437, steel);
    box(cx, y + 0.627, cz + 1.169, 0.273, 0.252, 0.678, steel);
  }
  box(x + w * 0.263, y + 0.306, z + d * 0.18, 0.231, 0.181, d * 0.447, steel);
  if (index % 4 === 0) {
    // 屋顶花园有浅色铺装、绿篱和两棵露天乔木。
    box(x - w * 0.083, y + 0.281, z + d * 0.267, w * 0.68, 0.232, d * 0.27, '#8d9f7d');
    for (let j = 0; j < 4; j++)
      tree(x - w * 0.312 + j * w * 0.161, y + 0.386, z + d * 0.316, 2.554 + rng() * 1.869, '#4c775e');
    box(x, y + 0.421, z + d * 0.165, w * 0.736, 0.066, 0.672, pale);
  } else {
    for (let j = 0; j < 3; j++) {
      const px = x - w * 0.306 + w * 0.173 * j,
        pz = z + d * 0.272;
      box(px, y + 0.702, pz, w * 0.16, 0.204, d * 0.224, '#3e5b70', 7);
      box(px, y + 0.524, pz, w * 0.171, 0.141, d * 0.237, steel);
      box(px, y + 0.367, pz, w * 0.132, 0.306, 0.443, rail);
    }
  }
  if (index % 3) {
    box(x - w * 0.31, y + 4.241, z - d * 0.287, 0.128, 4.16, 0.128, rail);
    box(x - w * 0.31, y + 6.36, z - d * 0.287, 0.288, 0.453, 0.288, red, 4);
    for (const s of [-1, 1])
      beam(
        [x - w * 0.31, y + 4.78, z - d * 0.287],
        [x - w * 0.31 + s * 1.002, y + 2.684, z - d * 0.287],
        0.034,
        concrete,
      );
  }
}

// 高层有不同的基座、腰线、退台和外骨架。楼群采用固定随机种子，旋转时始终是同一座城市。
function tower(parts, rng, x, z, w, d, top, index) {
  const { box } = parts;
  const palette = [
    '#6e93a1',
    '#7e91a6',
    '#b5a69c',
    '#a0afb8',
    '#808e9d',
    '#587f90',
    '#c1b7a7',
    '#9aa8b4',
    '#758698',
    '#637e89',
  ];
  const type = 1 + (index % 3),
    color = palette[Math.floor(rng() * palette.length)],
    seed = rng();
  const edge = type === 1 ? rail : type === 3 ? pale : concrete;
  const distance = Math.hypot(x, z),
    close = distance < 87;
  const base = streetY + 0.328,
    step = index % 5 === 0 && top - base > 31,
    low = step ? top - 12.96 : top;
  box(x, (base + low) * 0.5, z, w, low - base, d, color, type, seed);
  if (close) {
    box(x, base + 1.554, z, w + 0.556, 3.447, d + 0.657, rail, 3, seed);
    box(x, base + 3.262, z, w + 0.896, 0.39, d + 0.928, pale);
    for (const s of [-1, 1]) {
      for (const dir of [-1, 1])
        box(
          x + s * (w * 0.5 - 0.207),
          (base + low) / 2,
          z + dir * (d * 0.5 - 0.092),
          0.513,
          low - base,
          0.415,
          edge,
        );
      if (type === 1 && index % 2)
        for (let i = 1; i < 6; i++) {
          box(x + (i / 6 - 0.5) * w, (base + low) * 0.5, z + s * d * 0.5, 0.182, low - base, 0.395, '#a8b8c1');
          box(x + s * w * 0.5, (base + low) * 0.5, z + (i / 6 - 0.5) * d, 0.395, low - base, 0.182, '#a8b8c1');
        }
    }
    // 水平楼板和退入式阳台形成独立的实体阴影线，立面最外侧再包窄金属框。
    if (type === 2) {
      for (const sign of [-1, 1])
        for (let j = -1; j <= 1; j++) {
          box(x + j * w * 0.31, (base + low) * 0.5, z + sign * d * 0.5, 0.263, low - base, 0.489, '#908d89');
          box(x + sign * w * 0.5, (base + low) * 0.5, z + j * d * 0.31, 0.442, low - base, 0.281, '#a3a5a8');
        }
    }
    const gap = type === 3 ? 3.24 : type === 2 ? 9.72 : 16.2;
    for (let y = low - gap; y > base + 4; y -= gap) {
      box(x, y, z, w + (type === 3 ? 0.905 : 0.396), 0.286, d + (type === 3 ? 0.99 : 0.457), edge);
      if (type === 3) {
        box(x, y + 0.175, z, w + 0.412, 0.114, d + 0.571, rail);
        for (const s of [-1, 1]) {
          box(x, y + 0.766, z + s * (d / 2 + 0.417), w * 0.99, 0.067, 0.063, steel);
          for (let j = -3; j <= 3; j++)
            box(x + j * w * 0.146, y + 0.461, z + s * (d / 2 + 0.417), 0.055, 0.674, 0.061, steel);
        }
      }
    }
  }
  if (step) {
    box(x, low, z, w + 0.136, 0.352, d + 0.136, pale);
    w *= 0.797;
    d *= 0.752;
    box(x, top - 6.48, z, w, 12.96, d, color, type, seed);
  }
  if (close) rooftop(parts, rng, x, top, z, w, d, index);
  else {
    box(x, top + 0.127, z, w + 0.082, 0.255, d + 0.082, concrete);
    box(x, top + 1.39, z, w * 0.467, 2.678, d * 0.44, steel);
  }
  if (index % 4 === 0 || top > 35) {
    const neon = ['#78dcea', '#ffd5a4', '#a5a6ff', '#ffaca1'][Math.floor(rng() * 4)];
    box(x, top - 0.669, z, w + 0.121, 0.126, d + 0.127, neon, 4);
    for (const s of [-1, 1])
      box(x + s * (w * 0.5 - 0.338), top - 3.568, z + d * 0.5 + 0.159, 0.161, 5.763, 0.119, neon, 4);
  }
}

// 玻璃外墙向下延伸至街面，住宅的露天平台在主体之外有支撑梁。
function highRise(parts) {
  const { box } = parts;
  const h = -streetY - 0.35;
  box(0.65, -0.35 - h * 0.5, -1, 16.91, h, 9.121, '#536e7f', 1, 0.03);
  for (let j = 0; j < 17; j++) {
    const y = -0.522 - j * 3.24;
    box(0.65, y, -1, 17.075, 0.325, 9.391, '#515866');
    box(0.65, y - 0.16, 3.697, 17.097, 0.098, 0.081, '#b79c7c');
    for (const s of [-1, 1]) box(0.65 + s * 8.531, y - 0.031, -1, 0.217, 0.288, 9.386, concrete);
  }
  for (let i = 0; i <= 12; i++) {
    for (const z of [-5.571, 3.577]) box(-7.732 + i * 1.404, -0.35 - h * 0.5, z, 0.109, h, 0.202, '#344859');
  }
}

// 分层查看时楼下保留与主楼同色的幕墙，不让横梁或遮挡面穿进当前楼层。
export function storeyWindows(parent, sky) {
  const parts = cityParts(parent, sky);
  for (const z of [-5.597, 3.515]) parts.box(0.65, 1.478, z, 17, 2.965, 0.04, '#577383', 1, 0.03);
  for (const x of [-7.795, 9.131]) parts.box(x, 1.478, -1.06, 0.041, 2.965, 9.15, '#577383', 1, 0.03);
  parts.complete();
}

// 带车灯的电车、出租车与路边的树木只在邻近街区使用实体模型。
function streetBlock(parts, rng, x, z, index) {
  const { box, tree } = parts;
  box(x, streetY + 0.135, z, 20.429, 0.27, 20.429, '#a6a7a5');
  for (const side of [-1, 1]) {
    const tint = ['#4d795a', '#768967', '#567e69', '#86904e'][index % 4];
    for (let j = 0; j < 3; j++) {
      const a = (j - 1) * 6.118;
      tree(x + side * 9.037, streetY + 0.264, z + a, 3.17 + rng() * 1.76, tint);
      tree(x + a, streetY + 0.264, z + side * 9.04, 3.467 + rng() * 1.511, tint);
    }
    box(x + side * 9.699, streetY + 2.361, z - 3.854, 0.137, 4.423, 0.137, rail);
    box(x + side * 10.146, streetY + 4.637, z - 3.854, 1.082, 0.129, 0.257, rail);
    box(x + side * 10.514, streetY + 4.564, z - 3.854, 0.664, 0.106, 0.257, lamp, 4);
    const a = rng() * 13 - 6.5;
    const tintCar = ['#ead3c6', '#865955', '#c0d4d9', '#385369', '#eabe4b'][Math.floor(rng() * 5)];
    if (index % 2 || side > 0) car(parts, x + a, z + 13 + side * 1.263, streetY, side, tintCar);
    if (z > -52 && index % 4 === 2) car(parts, x + 13 + side * 1.21, z + a, streetY, side, '#b8a9ae', true);
  }
}

// 单车车头和车尾的光源颜色有别，桥上与街面共用同一造型。
function car({ box }, x, z, y, sign, color, vertical = false) {
  // 在两个路网方向之间交换横纵坐标。
  function detail(a, b, c, w, h, d, tint, lit = 0) {
    if (vertical) box(x + c, y + b, z + a, d, h, w, tint, lit);
    else box(x + a, y + b, z + c, w, h, d, tint, lit);
  }
  detail(0, 0.449, 0, 3.61, 0.639, 1.481, color);
  detail(-0.084, 0.954, 0, 2.467, 0.488, 1.392, '#32445b');
  detail(-0.087, 1.234, 0, 2.081, 0.105, 1.39, color);
  detail(-0.041, 0.871, 0, 0.124, 0.697, 1.419, color);
  for (const end of [-1, 1]) {
    detail(end * 1.013, 0.891, 0, 0.14, 0.548, 1.421, color);
    detail(end * 1.173, 0.329, 0, 0.601, 0.45, 1.499, '#283847');
    detail(end * 1.167, 0.312, 0, 0.309, 0.299, 1.538, steel);
  }
  for (const s of [-1, 1]) {
    detail(1.821 * sign, 0.531, s * 0.49, 0.211, 0.199, 0.387, '#fff1c1', 4);
    detail(-1.813 * sign, 0.568, s * 0.469, 0.196, 0.217, 0.292, red, 4);
  }
}

// 跨河斜拉桥两侧分别布置索塔、连续钢缆和桥面灯，桥下保留通航空间。
function harbour(parts, rng) {
  const { box, beam, tree } = parts;
  const y = streetY;
  box(0, y - 1.439, -91, 712, 0.577, 52.612, '#65919d', 6);
  for (const bank of [-65, -117]) {
    const sign = bank === -65 ? 1 : -1;
    box(0, y - 0.527, bank, 655, 1.966, 1.18, concrete);
    box(0, y + 0.376, bank, 655, 0.23, 3.616, '#c9b79d');
    for (let j = -18; j <= 18; j++) {
      const x = j * 6.031;
      tree(x, y + 0.24, bank + 1.495 * sign, 3.68 + rng() * 1.76, j % 2 ? '#6d8659' : '#446955');
      box(x, y + 1.251, bank, 0.117, 2.681, 0.117, rail);
      box(x, y + 2.671, bank, 0.313, 0.43, 0.317, lamp, 4);
    }
  }
  for (const x of [-22, 91]) {
    const deck = y + 4.556;
    box(x, deck - 0.451, -91, 6.794, 0.892, 68.481, rail);
    box(x, deck + 0.019, -91, 0.13, 0.067, 66.52, pale);
    for (const dir of [-1, 1]) {
      box(x + dir * 3.238, deck + 0.438, -91, 0.212, 0.873, 68.441, concrete);
      box(x + dir * 3.261, deck + 0.907, -91, 0.224, 0.097, 68.482, lamp, 4);
      for (const anchor of [-78, -104]) {
        box(x, deck - 4.327, anchor, 7.77, 6.823, 2.551, steel);
        beam([x + dir * 3.321, deck - 1.621, anchor], [x + dir * 0.481, deck + 24.43, anchor], 0.496, pale);
        beam([x + dir * 3.097, deck + 1.445, anchor], [x - dir * 2.402, deck + 9.794, anchor], 0.221, steel);
        for (let k = 1; k <= 8; k++) {
          for (const side of [-1, 1]) {
            const top = deck + 12.783 + k * 1.365;
            beam(
              [x + dir * (1.778 - k * 0.155), top, anchor],
              [x + dir * 3.232, deck + 0.406, anchor + side * (k * 1.49)],
              0.049,
              '#d6d9dc',
            );
          }
        }
        box(x + dir * 0.46, deck + 24.77, anchor, 0.359, 0.616, 0.334, red, 4);
      }
      for (let j = 0; j < 5; j++)
        car(parts, x + dir * 1.455, -114 + j * 11.421 + rng() * 6, deck, dir, j % 3 ? '#89a3bd' : '#dba847', true);
    }
  }
  // 沿岸步道每隔一段布置成对的路灯、木栈桥和浮标。
  for (let j = -5; j <= 4; j++) {
    const x = j * 21.637 + 7.342;
    if (Math.abs(x + 22) < 13 || Math.abs(x - 91) < 9) continue;
    box(x, y - 0.106, -67.24, 7.181, 0.644, 3.352, '#906d57');
    for (let i = -3; i <= 3; i++) {
      box(x + i * 1.061, y + 0.131, -67.404, 1.019, 0.231, 3.19, '#c5946a');
      if (Math.abs(i) === 3) {
        box(x + i * 1.061, y + 0.033, -68.801, 0.185, 2.597, 0.19, rail);
        box(x + i * 1.061, y + 1.349, -68.821, 0.236, 0.293, 0.231, lamp, 4);
      }
    }
  }
  // 港内小船的上部舱体、烟囱与随水面延展的两道白浪。
  for (const [x, z, s] of [
    [7, -78, 1],
    [52, -101, -1],
    [-52, -91, -1],
    [113, -79, 1],
  ]) {
    box(x, y - 0.912, z, 10.423, 1.226, 3.149, '#2d4e5a');
    box(x - 0.395 * s, y + 0.235, z, 8.371, 1.22, 2.984, pale);
    box(x - 0.395 * s, y + 0.449, z, 8.493, 0.412, 3.041, rail);
    box(x + s * 1.488, y + 1.44, z, 3.491, 1.25, 2.561, concrete);
    box(x + s * 1.481, y + 1.462, z, 3.547, 0.508, 2.642, '#376070');
    box(x - 2.86 * s, y + 1.5, z, 0.917, 1.271, 1.12, '#c47946');
    for (const side of [-1, 1])
      beam([x - s * 4.211, y - 1.124, z + side * 1.17], [x - s * 11.48, y - 1.121, z + side * 2.859], 0.08, pale);
  }
  // 滨水摩天轮的轮辋、辐条和座舱形成不会与写字楼混淆的天际线。
  const u = 7,
    v = -60.7,
    center = y + 19.626,
    r = 16.281;
  for (const side of [-1, 1])
    for (const s of [-1, 1])
      beam([u + s * 6.106, y + 0.407, v + side * 2.67], [u, center, v + side * 1.046], 0.335, concrete);
  beam([u, center, v - 1.874], [u, center, v + 1.874], 1.284, pale);
  for (let i = 0; i < 48; i++) {
    const a = (i * Math.PI) / 24,
      b = ((i + 1) * Math.PI) / 24;
    const w = u + r * Math.cos(a),
      h = center + r * Math.sin(a);
    for (const s of [-1, 1]) {
      beam(
        [w, h, v + s * 1.11],
        [u + r * Math.cos(b), center + r * Math.sin(b), v + s * 1.11],
        0.11,
        s === 1 ? '#ffd193' : '#96cee5',
        true,
      );
      if (i % 2 === 0) beam([w, h, v + s * 1.11], [u, center, v + s * 1.11], 0.056, concrete);
    }
    if (i % 2 === 0) {
      beam([w, h + 0.026, v - 1.129], [w, h + 0.026, v + 1.129], 0.097, rail);
      box(w, h - 0.524, v, 1.514, 1.351, 1.729, i % 4 ? '#a1494e' : '#3a6677');
      box(w, h + 0.194, v, 1.668, 0.167, 1.834, pale);
      box(w, h - 1.209, v, 1.395, 0.161, 1.66, rail);
      for (const dx of [-0.661, 0, 0.661]) box(w + dx, h - 0.552, v, 0.077, 1.306, 1.807, rail);
      box(w, h - 0.562, v, 1.546, 0.623, 1.761, i % 4 ? '#db976b' : '#6297b1', 4);
    }
  }
}

// 细长的观景塔、错层办公楼与沿河低层建筑分开生成，避免统一缩放的纸片城市。
function landmark(parts, x, z, height) {
  const { box, beam } = parts;
  const base = streetY + 0.261;
  for (let i = 0; i < 5; i++) {
    const w = 19 - i * 2.845,
      y = base + (height - base) * [0, 0.482, 0.748, 0.863, 0.946][i];
    const h = (height - base) * [0.482, 0.266, 0.115, 0.083, 0.054][i];
    box(x, y + h / 2, z, w, h, w * 0.821, '#688499', 1, 0.576);
    box(x, y + h, z, w + 0.419, 0.631, w * 0.82 + 0.557, pale);
    box(x, y + h - 0.723, z, w + 0.131, 0.204, w * 0.82 + 0.226, '#ffdbb3', 4);
    for (const s of [-1, 1]) {
      box(x + s * w * 0.422, y + h / 2, z, 1.16, h, w * 0.851, concrete);
      box(x, y + h / 2, z + s * w * 0.34, w + 0.178, h, 0.659, steel);
    }
  }
  beam([x, height, z], [x, height + 16, z], 0.347, concrete);
  box(x, height + 16, z, 0.439, 0.619, 0.439, red, 4);
}

// 将住宅放在河畔街区。近楼留出视廊，远楼随景深过渡到另一岸的天际线。
export function skyline(scene) {
  const weather = atmosphere(scene);
  const parts = cityParts(scene, weather.sky),
    rng = random(1861);
  for (const [l, r] of [
    [-380, -117],
    [-65, 380],
  ])
    parts.box(0, streetY - 0.105, (l + r) / 2, 760, 0.213, r - l, rail, 5);
  harbour(parts, rng);
  highRise(parts);
  let index = 1;
  for (let a = -10; a <= 10; a++)
    for (let b = -10; b <= 10; b++) {
      if ((!a && !b) || b === -4 || b === -3) continue;
      const x = a * 26,
        z = b * 26,
        dist = Math.hypot(x, z);
      if (dist > 253) continue;
      index++;
      const wide = 12.5 + rng() * 5.54,
        deep = 11.49 + rng() * 6.485;
      const lowRise = dist < 47,
        waterfront = b === -2 || b === -5;
      let height = streetY + 12.96 + Math.floor(rng() * rng() * 28) * 3.24;
      if (lowRise) height = -22.148 + rng() * 15.83;
      if (waterfront) height = streetY + 6.48 + 3.24 * Math.floor(rng() * 5);
      if (dist < 91) streetBlock(parts, rng, x, z, index);
      if (b === -2 && a >= -1 && a <= 1) continue;
      if (a === 0 && b === -1) height = -32.411;
      if (a === -1 && b === -1) height = -15.55;
      if (a === 1 && b === -1) height = -5.669;
      if (a === -2 && b === -1) height = 8.436;
      if (a === 2 && b === -1) height = 17.324;
      if ((a === 0 && b === -6) || (a === -4 && b === 0) || (a === 2 && b === 4)) {
        landmark(parts, x, z, b === -6 ? 77 : 58);
      } else tower(parts, rng, x + (rng() - 0.5) * 1.736, z + (rng() - 0.5) * 1.53, wide, deep, height, index);
    }
  // 远方的剪影收住地平线，楼间留出窄窄的天空和辨识度较高的塔尖。
  for (let j = 0; j < 124; j++) {
    const a = j * 2.39996,
      radius = 264 + rng() * 69;
    const x = Math.cos(a) * radius,
      z = Math.sin(a) * radius;
    const h = 47.54 + rng() * 89;
    parts.box(x, streetY + h / 2, z, 14 + rng() * 19, h, 17 + rng() * 16, '#6983a1', 1, rng());
    if (j % 4 === 1) parts.box(x, streetY + h + 3, z, 9, 7, 11, steel, 2, rng());
  }
  parts.complete();
  return weather;
}
