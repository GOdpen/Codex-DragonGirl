import * as T from '../vendor/three.module.min.js';
import { rack, counter, plaque } from './building.js';
import { till, stool } from './fittings.js';
import { curve } from '../craft.js';

const charcoal = '#252334',
  cream = '#f3e0bc',
  oxblood = '#822f30',
  wood = '#a87447';

// 以左右对称曲线拉伸琴箱，琴桥、品丝、弦轴和指板分开，六根琴弦从琴桥连续到弦枕。
function guitar(c, parent, x, y, z, shell, yaw = 0) {
  const { group, box, frontDisk, ring, rod, steel, brass } = c;
  const g = group(parent, x, y, z, yaw);
  const shape = new T.Shape();
  shape.moveTo(0, 0.021);
  shape.bezierCurveTo(-0.281, 0.019, -0.337, 0.227, -0.211, 0.399);
  shape.bezierCurveTo(-0.118, 0.49, -0.241, 0.529, -0.199, 0.659);
  shape.bezierCurveTo(-0.172, 0.754, 0.172, 0.754, 0.199, 0.659);
  shape.bezierCurveTo(0.241, 0.529, 0.118, 0.49, 0.211, 0.399);
  shape.bezierCurveTo(0.337, 0.227, 0.281, 0.019, 0, 0.021);
  const geometry = new T.ExtrudeGeometry(shape, {
    depth: 0.123,
    bevelThickness: 0.009,
    bevelSize: 0.011,
    bevelSegments: 2,
    curveSegments: 14,
  });
  c.kit.mesh(g, geometry, shell, 0, 0, 0);
  const border = shape.getPoints(30).map((p) => [p.x, p.y, 0.129]);
  border.pop();
  curve(c.kit, g, border, 0.008, cream, true);
  frontDisk(g, 0, 0.471, 0.135, 0.102, 0.006, charcoal, 36);
  for (const r of [0.103, 0.126]) ring(g, 0, 0.471, 0.146, r, 0.007, cream, false);
  box(g, 0, 0.219, 0.148, 0.229, 0.052, 0.026, charcoal, 0.007);
  box(g, 0, 1.016, 0.083, 0.096, 0.768, 0.096, c.darkWood, 0.014);
  box(g, 0, 1.006, 0.143, 0.094, 0.807, 0.013, charcoal, 0.005);
  for (let j = 0; j < 18; j++)
    box(g, 0, 0.617 + 0.0167 * j + 0.001698 * j * j, 0.152, 0.093, 0.004, 0.007, brass);
  box(g, 0, 1.511, 0.081, 0.129, 0.232, 0.091, shell, 0.018);
  for (let j = -1; j <= 1; j++)
    for (const s of [-1, 1]) {
      const xx = s * (0.025 + j * 0.014);
      rod(g, [xx, 0.227, 0.173], [xx, 1.409, 0.16], 0.00198, steel);
      rod(g, [xx, 1.409, 0.16], [s * 0.045, 1.51 + 0.062 * j, 0.139], 0.00191, steel);
      box(g, s * 0.077, 1.509 + 0.062 * j, 0.071, 0.061, 0.024, 0.059, steel, 0.008);
    }
  return g;
}

// 架子鼓使用实心鼓壳、鼓皮、金属箍和独立镲架。
function drums(c, x, z) {
  const { fixed, group, rod, tube, ring, steel, brass, box } = c;
  const g = group(fixed, x, 0, z, -0.45);
  const kick = group(g, 0, 0.448, 0.477);
  kick.rotation.x = Math.PI / 2;
  tube(kick, 0, 0, 0, 0.414, 0.472, oxblood, 0.414, 44);
  for (const s of [-1, 1]) {
    tube(kick, 0, 0.248 * s, 0, 0.403, 0.021, charcoal, 0.403, 48);
    ring(kick, 0, s * 0.249, 0, 0.416, 0.026, steel);
  }
  c.sign(g, 0, 0.457, 0.748, 0.39, 0.201, '和 弦', cream, charcoal);
  for (const [x, y, z, r] of [
    [-0.606, 0.746, 0.076, 0.344],
    [0.609, 0.694, 0.185, 0.303],
    [0.274, 1.099, 0.388, 0.245],
    [-0.271, 1.083, 0.416, 0.211],
  ]) {
    tube(g, x, y, z, r, 0.323, oxblood, r, 36);
    tube(g, x, y + 0.17, z, r, 0.018, cream, r, 36);
    for (const s of [-1, 1]) ring(g, x, y + 0.154 * s, z, r, 0.017, steel);
    for (let j = 0; j < 6; j++)
      rod(
        g,
        [x + r * Math.sin(j * 1.047), y - 0.152, z + r * Math.cos(j * 1.047)],
        [x + r * Math.sin(j * 1.047), y + 0.162, z + r * Math.cos(j * 1.047)],
        0.011,
        steel,
      );
    rod(g, [x, 0.072, z], [x, y - 0.134, z], 0.022, steel);
    for (let j = 0; j < 3; j++)
      rod(
        g,
        [x + 0.233 * Math.cos(j * 2.094), 0.008, z + 0.233 * Math.sin(j * 2.094)],
        [x, 0.208, z],
        0.013,
        steel,
      );
  }
  for (const s of [-1, 1]) {
    const y = s < 0 ? 1.477 : 1.632;
    for (let i = 0; i < 3; i++)
      rod(
        g,
        [s * 0.929 + 0.243 * Math.cos(i * 2.094), 0.026, 0.476 + 0.243 * Math.sin(i * 2.094)],
        [s * 0.929, 0.412, 0.476],
        0.012,
        steel,
      );
    tube(g, s * 0.929, y / 2, 0.476, 0.022, y, steel);
    tube(g, s * 0.929, y, 0.476, 0.096, 0.069, brass, 0.379, 44).rotation.z = -s * 0.181;
    c.orb(g, s * 0.929, y + 0.049, 0.476, 0.084, 0.052, 0.086, brass);
  }
  stool(c, g, 0, -0.482, 0, charcoal);
}

// 调音台只展示跳动的电平灯，节拍器的配重与摆针共用支点。
function mixing(c, x, z) {
  const { fixed, group, box, brass, tube } = c;
  const desk = counter(c, fixed, x, z, 2.619, 1.048, 0.784, c.darkWood, charcoal, 3);
  for (let j = 0; j < 12; j++) {
    const u = (j - 5.5) * 0.163;
    box(desk, u, 0.798, 0.155, 0.022, 0.024, 0.489, '#748793');
    box(
      desk,
      u,
      0.828,
      0.069 + 0.114 * Math.sin(j * 7),
      0.114,
      0.048,
      0.072,
      j % 4 === 0 ? oxblood : cream,
      0.009,
    );
    for (let k = 0; k < 3; k++)
      tube(desk, u, 0.841, -0.146 - 0.117 * k, 0.047, 0.08, ['#c77147', '#a9bfbe', '#5585ad'][k]);
    const strip = group(c.live, x + u, 0.856, z - 0.456);
    const leds = [];
    for (let k = 0; k < 7; k++) {
      const m = new T.MeshBasicMaterial({ color: k < 4 ? '#6fe694' : k < 6 ? '#ffbf44' : '#fb6459' });
      leds.push(box(strip, 0, 0.043 * k, 0, 0.098, 0.031, 0.025, m));
    }
    // 显示器按频段依次亮起，不产生实际音频。
    c.animate((t) => {
      const v = 3.918 + 2.37 * Math.sin(t * 3 + j * 0.617) + 0.763 * Math.cos(t * 5.618 + j);
      for (let i = 0; i < leds.length; i++) leds[i].visible = v > i;
    });
  }
  box(desk, 0, 0.985, -0.514, 2.297, 0.329, 0.049, charcoal);
  const u = x + 1.744;
  const base = c.group(fixed, u, 0, z);
  tube(base, 0, 0.469, 0, 0.082, 0.92, brass);
  tube(base, 0, 0.062, 0, 0.301, 0.119, charcoal);
  tube(base, 0, 0.91, 0, 0.321, 0.094, c.wood);
  tube(base, 0, 1.241, 0, 0.12, 0.592, c.darkWood, 0.303, 4).rotation.y = 0.785;
  const arm = group(c.live, u, 1.053, z + 0.233);
  box(arm, 0, 0.196, 0, 0.021, 0.439, 0.018, brass);
  box(arm, 0, 0.254, 0.015, 0.102, 0.056, 0.053, cream);
  // 节拍器的摆臂绕底端摆动。
  c.animate((t) => {
    arm.rotation.z = 0.479 * Math.sin(4.397 * t);
  });
}

// 乐器陈列沿弧形台阶展开。钢琴、木吉他、打击乐和录音区之间留出完整走道。
export function music(c) {
  const { piece, fixed, box, B, L, R, group, wood, brass } = c;
  for (let i = -13; i <= 13; i++)
    box(c.back, i * 0.447, 1.912, B + 0.084, 0.189, 3.621, 0.139, i % 3 ? c.darkWood : wood);
  box(c.back, -2.163, 2.616, B + 0.236, 7.97, 0.071, 0.214, c.brass);
  for (let j = 0; j < 8; j++) {
    const x = -5.513 + j * 0.962;
    guitar(c, c.back, x, 0.743, B + 0.381, [wood, oxblood, charcoal, '#b8824c', '#21695f'][j % 5]);
    box(c.back, x, 2.107, B + 0.283, 0.274, 0.061, 0.302, brass);
    c.sign(c.back, x, 0.48, B + 0.249, 0.47, 0.149, '木吉他 ' + (j + 1), charcoal, cream);
  }
  plaque(c, c.back, -2.162, 3.091, B + 0.242, 4.278, 0.547, '和 弦  /  乐 器', oxblood);
  const shelf = rack(c, fixed, 4.191, B + 0.527, 3.481, 0.793, 2.462, 3, 0, c.darkWood);
  for (let j = 0; j < 3; j++)
    for (let k = 0; k < 4; k++) {
      const x = (k - 1.5) * 0.821,
        y = shelf.levels[j];
      box(shelf.g, x, y + 0.311, 0, 0.719, 0.612, 0.534, charcoal, 0.041);
      c.frontDisk(shelf.g, x, y + 0.294, 0.277, 0.247, 0.039, '#645754');
      c.frontDisk(shelf.g, x, y + 0.294, 0.317, 0.119, 0.063, charcoal);
      c.ring(shelf.g, x, y + 0.294, 0.302, 0.246, 0.018, brass, false);
    }
  c.tube(fixed, -3.953, 0.122, -0.537, 2.097, 0.222, c.wood, 2.098, 52);
  c.ring(fixed, -3.953, 0.212, -0.537, 2.106, 0.028, c.brass);
  piece(fixed, 'piano', -3.977, -0.974, 0.141, 1.086, 0.241);
  piece(fixed, 'pianoSeat', -3.692, 0.831, 0.141, 0.969, 0.24);
  drums(c, 4.284, -1.37);
  mixing(c, 0.581, -0.646);
  const casework = counter(c, fixed, 3.075, 3.147, 4.421, 1.093, 0.881, c.darkWood, c.wood, 5);
  till(c, casework, 1.479, 0.892, 0.017);
  for (let j = 0; j < 4; j++)
    box(
      casework,
      -1.654 + j * 0.496,
      0.924,
      0.041,
      0.391,
      0.088,
      0.593,
      [wood, '#43686e', cream, oxblood][j],
      0.009,
    );
  for (let j = 0; j < 3; j++) {
    const x = -5.47 + j * 1.121;
    guitar(c, fixed, x, 0.197, 3.493, [oxblood, '#ce9151', '#7a4430'][j], 0.338);
    c.tube(fixed, x, 0.081, 3.448, 0.326, 0.161, charcoal);
    c.rod(fixed, [x, 0.117, 3.346], [x, 1.454, 3.416], 0.026, brass);
  }
  c.lightAt(-3.917, 2.767, -1.163, '#ffc37b', 10.531, 4.832);
  c.plant(fixed, R - 0.46, 0, 2.244, 0.962);
}
