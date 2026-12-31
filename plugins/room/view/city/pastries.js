import { caseBack, counter, pendant, plaque, rack } from './building.js';
import { blower, till, board, bistro, stool, cup } from './fittings.js';
import { curve } from '../craft.js';

const honey = '#ce783a',
  pale = '#ffd898',
  cocoa = '#6a3427',
  milk = '#ffedcf',
  brick = '#9f4e36';

// 五类面包各自有不同的膨胀轮廓和烤色，托盘上的食物可以近看侧面与切口。
export function bread(c, parent, x, y, z, form, size = 1, yaw = 0) {
  const { group, box, orb, tube, ring, kit } = c,
    g = group(parent, x, y, z, yaw);
  g.scale.setScalar(size);
  if (form === 'croissant') {
    for (let j = -5; j <= 5; j++) {
      const a = j * 0.264,
        r = 0.104 - 0.012 * Math.abs(j);
      const dx = 0.197 * Math.sin(a),
        dz = 0.143 * (1 - Math.cos(a)) - 0.036;
      const puff = orb(g, dx, r + 0.004, dz, 0.071, r, r * 1.271, j % 2 ? honey : '#e49749');
      puff.rotation.y = -a;
      const seam = orb(g, dx + 0.031, r + 0.019, dz, 0.012, r * 0.973, r * 1.241, pale);
      seam.rotation.y = -a;
    }
  } else if (form === 'loaf') {
    box(g, 0, 0.126, 0, 0.372, 0.239, 0.246, honey, 0.046);
    for (const u of [-0.113, 0, 0.113]) orb(g, u, 0.224, 0, 0.104, 0.089, 0.119, '#c97831');
    box(g, 0, 0.142, 0.124, 0.298, 0.179, 0.019, pale, 0.009);
    for (let i = 0; i < 9; i++)
      orb(g, c.rng() * 0.233 - 0.112, 0.08 + c.rng() * 0.121, 0.134, 0.006, 0.009, 0.004, '#edba78');
  } else if (form === 'bagel') {
    ring(g, 0, 0.063, 0, 0.114, 0.064, '#b66b34');
    for (let j = 0; j < 9; j++) {
      const t = j * 0.697;
      orb(g, 0.111 * Math.sin(t), 0.122, 0.111 * Math.cos(t), 0.013, 0.004, 0.009, pale);
    }
  } else if (form === 'roll') {
    orb(g, 0, 0.106, 0, 0.191, 0.128, 0.171, '#e8a955');
    for (const s of [-1, 1])
      for (let j = -2; j <= 2; j++) {
        const p = group(g, 0, 0, 0, (s * Math.PI) / 4),
          t = j * 0.052;
        // 按面包表面弧度定位割口和烘焙纹理。
        const height = (u, v) => 0.108 + 0.128 * Math.sqrt(Math.max(0, 1 - (u * u + v * v) / 0.0316));
        const len = Math.sqrt(0.0271 - t * t);
        curve(
          kit,
          p,
          // 让可见烘焙纹理贴合面团曲率。
          Array.from({ length: 6 }, (_, k) => {
            const u = ((k / 5) * 2 - 1) * len;
            return [u, height(u, t), t];
          }),
          0.005,
          '#ffdf9a',
        );
      }
  } else {
    orb(g, 0, 0.093, 0, 0.347, 0.097, 0.108, '#c67136');
    for (let j = -2; j <= 2; j++)
      orb(g, 0.1 * j, 0.188 - 0.012 * j * j, 0, 0.027, 0.012, 0.079, '#ffdc9c').rotation.y = -0.422;
  }
}

// 实木托盘下沿包铜，圆包与长棍分别选用不同排列，前缘独立标名挂牌。
function tray(c, g, x, y, z, form, i) {
  const { box, wood, brass } = c;
  box(g, x, y + 0.022, z, 1.053, 0.044, 0.678, wood, 0.014);
  for (const s of [-1, 1]) {
    box(g, x + s * 0.515, y + 0.061, z, 0.036, 0.095, 0.68, wood, 0.012);
    box(g, x, y + 0.059, z + s * 0.329, 1.051, 0.073, 0.024, brass);
  }
  for (let j = 0; j < 4; j++) {
    const a = ((j % 2) - 0.5) * 0.451,
      b = (Math.floor(j / 2) - 0.5) * 0.309;
    bread(c, g, x + a, y + 0.045, z + b, form, form === 'long' ? 0.64 : 0.841, i % 2 ? 0.08 : -0.08);
  }
  c.sign(
    g,
    x,
    y + 0.06,
    z + 0.351,
    0.427,
    0.118,
    { croissant: '黄油可颂', loaf: '北海道吐司', roll: '菠萝包', long: '小法棍', bagel: '杂粮贝果' }[form],
    cocoa,
    milk,
  );
}

// 双层热风炉有发光炉膛、独立转动扇叶、金属格条与防热把手。
function oven(c, x, z) {
  const { fixed, box, steel, stainless, ink, bulb, frontDisk } = c;
  box(fixed, x, 1.182, z, 2.547, 2.325, 0.851, stainless, 0.049);
  caseBack(c, fixed, x, 1.181, z - 0.432, 2.517, 2.272, '#717d83', 'utility');
  for (let j = 0; j < 2; j++) {
    const y = 0.762 + j * 1.071;
    box(fixed, x - 0.188, y, z + 0.427, 1.993, 0.878, 0.044, ink, 0.012);
    blower(c, x - 0.175, y + 0.086, z + 0.494, 0.285, 0, steel);
    const warm = c.kit.surface('#ffd27e', {
      transparent: true,
      opacity: 0.309,
      depthWrite: false,
      emissive: '#ed770f',
      emissiveIntensity: 0.57,
    });
    box(fixed, x - 0.184, y, z + 0.711, 1.879, 0.793, 0.018, warm);
    // 炉门保留稳定底色，变化的热源在动态层。
    // 发光带由动态层单独绘制。
    const glow = new bulb.constructor({ color: '#ffd07d' });
    box(c.live, x - 0.187, y + 0.327, z + 0.514, 1.743, 0.038, 0.036, glow);
    // 各层烤箱的炉灯随烘烤阶段变化。
    c.animate((t) => {
      glow.color.set('#ffd07d').multiplyScalar(1.157 + 0.779 * Math.sin(t * 1.426 + j));
    });
    for (const s of [-1, 1]) {
      frontDisk(fixed, x + 1.026, y + s * 0.23, z + 0.484, 0.106, 0.058, ink);
      box(fixed, x + 1.026, y + 0.248 * s, z + 0.52, 0.024, 0.077, 0.018, milk);
    }
    box(fixed, x - 0.169, y + 0.425, z + 0.797, 1.892, 0.053, 0.061, steel, 0.015);
    box(fixed, x - 0.176, y - 0.233, z + 0.615, 1.751, 0.043, 0.183, steel);
    for (let n = 0; n < 6; n++) bread(c, fixed, x - 0.834 + n * 0.264, y - 0.212, z + 0.589, 'bagel', 0.583);
    c.sign(
      fixed,
      x + 1.023,
      y,
      z + 0.453,
      0.269,
      0.143,
      j ? '185°C' : '175°C',
      '#ffa05f',
      ink,
      false,
      null,
      true,
    );
  }
}

// 面包房按后场烘焙、中央出炉陈列、玻璃柜收银与临窗小桌组织。
export function bakery(c) {
  const { fixed, group, box, wood, darkWood, brass, B, L, R, plant } = c;
  const product = ['loaf', 'croissant', 'long', 'roll', 'bagel'];
  oven(c, -4.121, B + 0.662);
  for (let j = 0; j < 2; j++) {
    const shelf = rack(c, fixed, -1.261 + 2.65 * j, B + 0.633, 2.525, 0.893, 2.327, 4, 0, wood);
    for (const [k, y] of shelf.levels.entries())
      for (let i = 0; i < 2; i++) {
        tray(c, shelf.g, (i - 0.5) * 1.189, y, 0.039, product[(i + k + 2 * j) % 5], i);
      }
  }
  board(
    c,
    c.back,
    4.195,
    1.964,
    B + 0.252,
    2.448,
    1.899,
    '今日出炉',
    ['可颂/08:30', '法棍/10:20', '吐司/13:00', '贝果/15:00'],
    brick,
    milk,
    0,
    'BAKE',
  );
  plaque(c, c.back, -0.027, 2.801, B + 0.222, 4.158, 0.396, '麦 穗  ·  手 工 面 包', brick);
  // 中岛上层放长棍和标签，前后两排托盘相背摆放。
  const island = counter(c, fixed, -0.049, -0.758, 4.12, 1.844, 0.847, wood, c.maple, 6);
  for (const s of [-1, 1]) {
    const shelf = group(island, 0, 0.847, 0.433 * s, s < 0 ? Math.PI : 0);
    for (let i = -1; i <= 1; i++) tray(c, shelf, i * 1.225, 0, 0, product[(i + 3 + s) % 5], i);
  }
  for (let j = 0; j < 3; j++) pendant(c, fixed, -1.285 + 1.291 * j, -0.779, 2.213, 3.221, 0.286, brick);
  box(fixed, 0, 3.227, -0.781, 3.443, 0.055, 0.056, darkWood);
  // 面向进门视线的弧顶玻璃陈列柜。
  const kiosk = counter(c, fixed, -3.711, 1.979, 3.82, 0.964, 0.812, darkWood, c.marble, 4);
  for (let j = 0; j < 2; j++) {
    tray(c, kiosk, -1.154, 0.821 + 0.393 * j, 0, j ? 'bagel' : 'roll', j);
    tray(c, kiosk, 0.011, 0.821 + 0.393 * j, 0, j ? 'croissant' : 'loaf', j);
    box(kiosk, -0.602, 1.198 + j * 0.381, 0, 2.511, 0.029, 0.832, c.glass);
  }
  for (const u of [-1.855, 0.651]) {
    box(kiosk, u, 1.206, 0, 0.038, 0.827, 0.85, brass);
    for (const s of [-1, 1]) box(kiosk, u, 1.222, s * 0.416, 0.047, 0.828, 0.039, brass);
  }
  box(kiosk, -0.597, 1.211, 0.422, 2.484, 0.81, 0.026, c.glass);
  box(kiosk, -0.597, 1.605, 0.373, 2.539, 0.061, 0.109, c.bulb);
  till(c, kiosk, 1.227, 0.817, 0, brick);
  for (let i = 0; i < 2; i++) {
    const basket = group(fixed, -5.317 + i * 0.963, 0, 0.571);
    for (let j = 0; j < 10; j++)
      c.ring(basket, 0, 0.078 + j * 0.055, 0, 0.326 + j * 0.011, 0.027, j % 2 ? wood : '#c88549');
    for (let j = 0; j < 6; j++) {
      const loaf = group(basket, 0.223 * Math.sin(j * 1.047), 0.651, 0.205 * Math.cos(j * 1.047), -j * 1.047);
      loaf.rotation.z = 1.289;
      bread(c, loaf, 0, 0, 0, 'long', 1.41);
    }
  }
  for (const z of [-1.664, 1.56]) {
    const g = bistro(c, 4.19, z, 0.698, wood);
    for (const s of [-1, 1]) stool(c, fixed, 4.19 + s * 0.948, z, (-s * Math.PI) / 2, brick, false, true);
    cup(c, g, -0.231, 0.777, 0);
    bread(c, g, 0.232, 0.781, 0, 'croissant', 0.969);
  }
  plant(fixed, R - 0.578, 0, 3.161, 1.117);
  plant(fixed, 3.331, 0, B + 0.823, 0.922, true);
  plaque(c, c.right, R - 0.153, 1.95, 0.124, 2.139, 0.576, '鲜 烤 · 每 日', brick, milk, -Math.PI / 2);
  c.lightAt(-3.624, 2.047, 1.85, '#ffe4b1', 5.48, 3.34);
}
