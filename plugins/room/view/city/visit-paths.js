import { point } from '../life/routes.js';

const left = -Math.PI / 2,
  right = Math.PI / 2,
  ahead = Math.PI;
// 公园桥梁轴线供建模和行走共用，半径与高度均以园内世界单位计。
export const footbridges = {
  central: { x: -0.377, z: 0, length: 7.421, width: 1.524, angle: -0.199, arch: 0.741 },
  sakura: { x: -0.152, z: 0, length: 6.038, width: 1.693, angle: 0.178, arch: 0.951 },
};

// 桥的局部纵深投影到平面。四人由远到近站在桥上，两端对齐现有岸边木栈道。
function garden(id, x, z, turn) {
  const b = footbridges[id];
  // 朝向湖里或亭子的一侧，身体中心始终在护栏内侧。
  function deck(u, yaw) {
    return [b.x + u * Math.sin(b.angle), b.z + u * Math.cos(b.angle), yaw];
  }
  return hall(
    x,
    z,
    [turn, deck(b.length / 2 + 0.028)],
    [-0.913, 0.052, 1.019, 2.033].map((d, i) => deck(d, i % 2 ? left : right)),
  );
}

// 入口通过门槛，在公共路线末端分开。不同同伴的参观点错开，离场时反向复用各自走过的路。
function hall(x, z, common, stops) {
  return { x, z, common: [[x, z + 0.526], [x, z], ...common], stops };
}

// 供地图目的地、室内访问与旧存档共用的静态路线，加载路线无需载入详细家具或纹理。
export const tours = {
  guga: hall(
    1.552,
    7.2,
    [
      [1.552, 2.132],
      [1.552, 0.842],
    ],
    [
      [1.712, -2.166, right],
      [1.56, -1.097, -2.013],
      [1.556, -0.096, left],
      [1.563, 1.277, 1.429],
    ],
  ),
  penguin: hall(
    -0.384,
    7.2,
    [
      [-0.384, 2.132],
      [-0.384, 1.275],
    ],
    [
      [0.721, -1.455, right],
      [-1.346, -1.484, -2.179],
      [-0.304, -0.278, ahead],
      [-0.926, 1.202, left],
    ],
  ),
  central: garden('central', -0.166, 7.105, [-0.454, 5.188]),
  sakura: garden('sakura', 1.659, 6.95, [1.082, 5.179]),
  funfair: hall(
    0,
    8.14,
    [
      [0, 4.959],
      [-0.182, 2.773],
    ],
    [
      [-1.347, 0.03, -2.379],
      [1.487, 0.357, 2.168],
      [-1.669, 1.488, left],
      [1.054, 2.351, right],
    ],
  ),
  aquarium: hall(
    0,
    5.8205,
    [
      [0, 5.062],
      [4.354, 5.062],
      [4.354, 2.281],
    ],
    [
      [-1.796, 2.27, -2.184],
      [-0.316, 2.327, 2.705],
      [1.114, 2.189, -1.897],
      [2.398, 2.361, 2.522],
    ],
  ),
  cafe: hall(
    1.133,
    4.12,
    [[0.888, 2.089]],
    [
      [-0.735, 0.284, ahead],
      [1.136, -0.207, -2.056],
      [-0.727, 1.525, left],
      [0.848, 1.893, right],
    ],
  ),
  tea: hall(
    0.63,
    3.565,
    [[0.636, 1.172]],
    [
      [-2.916, 0.812, ahead],
      [1.468, 0.785, ahead],
      [-1.353, 0.833, ahead],
      [0.107, 0.843, ahead],
    ],
  ),
  bakery: hall(
    1.537,
    4.32,
    [[1.203, 2.641]],
    [
      [-1.48, 0.846, -2.711],
      [1.355, 0.817, ahead],
      [0.011, 1.242, -2.912],
      [2.192, 2.046, right],
    ],
  ),
  breakfast: hall(
    -0.731,
    3.985,
    [[-0.897, 3.248]],
    [
      [-1.177, 0.063, ahead],
      [-0.915, 1.102, left],
      [-1.012, 2.063, right],
      [-0.932, 3.047, left],
    ],
  ),
  burger: hall(
    -1.171,
    4.405,
    [[-0.788, 2.697]],
    [
      [0.775, -0.119, ahead],
      [-1.289, -0.158, ahead],
      [0.397, 1.198, right],
      [-1.042, 1.659, left],
    ],
  ),
  furniture: hall(
    0.216,
    5.638,
    [[0.269, 3.587]],
    [
      [-0.473, -0.75, left],
      [0.337, 0.573, right],
      [-1.193, 2.113, left],
      [0.875, 2.572, right],
    ],
  ),
  fashion: hall(
    0.323,
    4.635,
    [[0.351, 2.336]],
    [
      [0.931, -0.459, right],
      [-1.912, 1.861, ahead],
      [1.579, 1.641, 2.127],
      [-0.878, 2.971, left],
    ],
  ),
  florist: hall(
    1.373,
    4.229,
    [[1.138, 2.539]],
    [
      [1.38, -0.874, 2.012],
      [1.286, 0.742, left],
      [-0.781, 2.247, ahead],
      [2.489, 2.361, right],
    ],
  ),
  pet: hall(
    -0.567,
    4.5215,
    [[-0.351, 2.109]],
    [
      [-0.897, -0.812, left],
      [1.418, 0.864, ahead],
      [-0.611, 0.778, left],
      [0.564, 2.433, right],
    ],
  ),
  computer: hall(
    0.232,
    4.5805,
    [[0.084, 1.799]],
    [
      [-3.285, 1.711, ahead],
      [2.995, 1.709, ahead],
      [-0.534, -0.849, left],
      [0.438, 0.267, right],
    ],
  ),
  music: hall(
    -0.791,
    4.9115,
    [[-0.932, 2.297]],
    [
      [2.581, 1.187, ahead],
      [-1.298, 0.039, left],
      [0.228, 1.157, ahead],
      [-1.509, 2.588, left],
    ],
  ),
  gym: hall(
    1.042,
    5.0805,
    [
      [0.698, 2.826],
      [0.345, 1.923],
    ],
    [
      [0.931, -0.578, ahead],
      [-1.002, -0.19, left],
      [-1.353, 1.419, left],
      [0.232, 1.571, right],
    ],
  ),
  cinema: hall(
    3.811,
    6.735,
    [[3.815, 5.721]],
    [
      [-5.279, 5.743, ahead],
      [-2.754, 5.747, ahead],
      [0.234, 5.738, ahead],
      [2.643, 5.761, ahead],
    ],
  ),
  supermarket: hall(
    4.484,
    6.82,
    [
      [3.869, 3.888],
      [3.83, 2.509],
    ],
    [
      [-3.013, 2.421, -2.682],
      [-0.871, 2.487, ahead],
      [1.121, 2.435, ahead],
      [3.126, 2.556, 2.863],
    ],
  ),
  hospital: hall(
    -0.619,
    6.05,
    [[-0.672, 3.802]],
    [
      [-0.247, -1.688, 2.737],
      [-0.468, 0.611, -2.646],
      [3.596, 3.677, ahead],
      [1.995, 3.644, ahead],
    ],
  ),
  bank: hall(
    0.456,
    5.831,
    [[0.448, 4.731]],
    [
      [0.066, -2.034, ahead],
      [0.265, -0.641, -2.371],
      [0.209, 0.742, right],
      [0.445, 2.348, 2.489],
    ],
  ),
};

// 首层庭院石板、候诊坡道、拱桥和水下隧道分别计算高度，不用瞬间切换楼层模拟高差。
export function visitorHeight(id, x, z) {
  const b = footbridges[id];
  if (b) {
    const along = (x - b.x) * Math.sin(b.angle) + (z - b.z) * Math.cos(b.angle);
    const offset = Math.abs(along) - b.length / 2;
    return offset > 0
      ? Math.max(0.003, 0.145 - 0.6 * offset)
      : 0.145 + b.arch * (1 - ((2 * along) / b.length) ** 2);
  }
  if (id === 'aquarium' && z < 3.817) return x < 3.61 ? 0.224 : x < 4.041 ? 0.102 : 0;
  if (id === 'penguin' && z < 3.034) return z < 2.506 ? 0.445 : z < 2.816 ? 0.317 : 0.19;
  const { z: front } = tours[id];
  if (id === 'penguin' || id === 'guga') {
    if (z < 2.16) return z > 0.551 ? 0.04 : 0.002;
    if (z < 7.05) return 0.1645 - 0.013 * Math.max(0, Math.round((z - 2.423) / 0.623));
  }
  if (z > front) return Math.max(-0.076, 0.021 - 0.132 * (z - front));
  if (id === 'hospital' || id === 'bank' || !['guga', 'penguin', 'funfair', 'aquarium', 'cinema'].includes(id))
    return z > front - 0.826 ? 0.038 : 0.002;
  return id === 'cinema' ? 0.022 : 0.003;
}

// 地图进楼与自动离开都使用相同的门洞。返回一份可消耗的独立队列。
export function visitRoute(id, index, reverse = false) {
  const plan = tours[id];
  const route = [...plan.common, plan.stops[index]].map(([x, z]) => point(x, z, 1, visitorHeight(id, x, z)));
  return reverse ? route.reverse() : route;
}
