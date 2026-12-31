import { destinations, sample, crossingExtent } from './urban-plan.js';

import { cityBounds, newLots } from './city/places.js';

// 地面坐标统一采用 Three.js 的绕 Y 轴正方向。檐口、台阶及临街雨篷都计入建筑的完整占地。
export function footprint(x, z, angle, width, depth, front = 0) {
  const c = Math.cos(angle),
    s = Math.sin(angle);
  return { x: x + (s * front) / 2, z: z + (c * front) / 2, c, s, a: width / 2, b: (depth + front) / 2, r: 0 };
}

// 用枝叶的最远半径占地，避免检查了树干却让树冠伸到马路上。
export function roundLot(x, z, r) {
  return { x, z, c: 1, s: 0, a: 0, b: 0, r };
}

// 投影到四条局部坐标轴做分离轴检验，圆形地物按最近点计算真实净距。
export function separated(p, q, gap) {
  const x = q.x - p.x,
    z = q.z - p.z,
    space = gap + p.r + q.r;
  if (p.r || q.r) {
    const rect = p.r ? q : p;
    const u = Math.max(0, Math.abs(x * rect.c - z * rect.s) - rect.a);
    const v = Math.max(0, Math.abs(x * rect.s + z * rect.c) - rect.b);
    return u * u + v * v >= space * space;
  }
  const c = Math.abs(p.c * q.c + p.s * q.s),
    s = Math.abs(p.c * q.s - p.s * q.c);
  return (
    Math.abs(x * p.c - z * p.s) >= p.a + q.a * c + q.b * s + space ||
    Math.abs(x * p.s + z * p.c) >= p.b + q.b * c + q.a * s + space ||
    Math.abs(x * q.c - z * q.s) >= q.a + p.a * c + p.b * s + space ||
    Math.abs(x * q.s + z * q.c) >= q.b + p.b * c + p.a * s + space
  );
}

// 和铺路用同一条折线，逐段检查。圆形用最近点，矩形按道路宽度向外扩张，再与线段做分离轴检验。
export function clearOf(path, p, gap) {
  const m = path.width / 2 + p.r + gap;
  const reach = p.a + p.b + 2 * m;
  const a = p.a + m,
    b = p.b + m;
  for (const e of path.edges) {
    if (p.x < e.minX - reach || p.x > e.maxX + reach || p.z < e.minZ - reach || p.z > e.maxZ + reach) continue;
    const x = p.x - e.x,
      z = p.z - e.z;
    if (p.r) {
      const t = Math.max(0, Math.min(1, (x * e.u + z * e.v) / e.length2));
      if ((x - t * e.u) ** 2 + (z - t * e.v) ** 2 < m * m) return false;
    } else {
      const u = x * p.c - z * p.s,
        v = x * p.s + z * p.c;
      const du = e.u * p.c - e.v * p.s,
        dv = e.u * p.s + e.v * p.c;
      if (
        Math.abs(2 * u - du) <= 2 * a + Math.abs(du) &&
        Math.abs(2 * v - dv) <= 2 * b + Math.abs(dv) &&
        Math.abs(v * du - u * dv) <= a * Math.abs(dv) + b * Math.abs(du)
      )
        return false;
    }
  }
  return true;
}

// 主楼有宽门廊，便利店的独立灯箱在左前角，拉面店还要预留瓦脊、灯笼和门前台阶。
export function landmarkLots() {
  const { home, market, ramen } = destinations;
  return [
    footprint(home.x, home.z, home.yaw, 4.55, 3.63, 0.545),
    footprint(market.x, market.z, market.yaw, 5.77, 3.686, 0.426),
    footprint(ramen.x, ramen.z, ramen.yaw, 5.388, 3.85, 0.356),
    ...Object.values(newLots).map((p) => footprint(p.x, p.z, p.yaw, p.w, p.d)),
  ];
}

// 只对已验过完整外轮廓的物件划地。占地表也供无界面回归检查覆盖全图。
export function landUse({ roads, water }) {
  const lots = [];
  // 车行道外的铺装带宽 .556，建筑留足整条人行道，路灯和滨河座椅才允许放在铺装上。
  function reserve(kind, shape, roadGap = 0.598, waterGap = 0.702, gap = 0.209) {
    if (roads.some((path) => !clearOf(path, shape, roadGap)) || !clearOf(water, shape, waterGap)) return false;
    if (lots.some((row) => !separated(shape, row.shape, Math.max(gap, row.gap)))) return false;
    lots.push({ kind, shape, roadGap, waterGap, gap });
    return true;
  }
  for (const [i, shape] of landmarkLots().entries()) {
    const id = Object.keys(destinations)[i];
    if (!reserve('landmark', shape)) throw Error('地标超出可用街区 ' + id);
    lots.at(-1).destination = id;
  }
  return { lots, reserve };
}

// 单独计算挑檐、屋脊、窗口挑板及店面遮阳篷的最大投影。
export function houseLot([x, z, yaw, w, d, n, index, shop]) {
  const pitched = n <= 6 && index % 3 !== 0;
  const width = pitched ? Math.max(w + 0.24, w * 1.062 + 0.025) : w + 0.174;
  const depth = pitched ? d * 1.092 + 0.061 : d + 0.201;
  return footprint(x, z, yaw, width, depth, shop ? Math.max(0, d * 0.5 + 0.398 - depth * 0.5) : 0);
}

// 地标周边人工定向的街坊，沿街店铺朝向弯道或河岸。各行依次为坐标、朝向、开间、进深、层数、立面编号和商铺标记。
const blocks = [
  [-18.828, -0.693, 0.31, 3.01, 2.202, 4, 1, true],
  [-22.233, 1.3, 0.126, 3.01, 3.014, 7, 2, true],
  [-13.562, -3.424, 0.092, 1.857, 1.663, 2, 3, true],
  [-10.502, -3.165, -0.09, 2.216, 1.934, 2, 4, true],
  [-20.289, 9.052, -0.303, 3.151, 3.641, 4, 6, true],
  [-12.988, 8.714, -0.228, 2.502, 2.011, 2, 7, true],
  [-10.127, 9.543, -0.224, 2.234, 2.1, 2, 8, true],
  [-7.513, 10.166, -0.033, 1.683, 1.601, 2, 9, true],
  [10.685, 10.341, 0.116, 2.316, 2.272, 2, 10, true],
  [13.531, 11.277, 0.302, 1.509, 1.449, 2, 11, true],
  [8.179, -2.247, 0.097, 1.374, 1.226, 1, 12, true],
  [-3.928, -13.193, -0.125, 2.934, 2.116, 6, 14, true],
  [0.327, -13.274, 0.07, 3.042, 2.393, 5, 15, true],
  [3.714, -13.009, 0.179, 2.34, 2.265, 7, 16, true],
  [-14.253, -15.126, -0.041, 3.438, 2.031, 6, 17, true],
  [-18.675, -13.879, 0.21, 2.737, 2.646, 8, 18, true],
  [-22.1, -16.241, -0.178, 2.774, 2.267, 9, 19, true],
  [5.89, cityBounds[2] + (2.636 + 0.201) * 0.5, 0, 2.979, 2.636, 7, 20, true],
  [25.781, -11.178, 0.283, 3.201, 2.338, 6, 21, true],
  [24.493, -1.117, 0.321, 2.621, 2.576, 3, 22, true],
  [-24.436, 8.455, -0.09, 3.333, 2.304, 4, 23, true],
  [-10.477, 17.43, 0.184, 3.114, 2.936, 5, 24, true],
  [-17.689, 20.67, -0.127, 3.537, 2.444, 3, 25, true],
  [4.982, 17.282, -0.133, 3.161, 2.704, 4, 26, true],
  [12.787, 18.377, 0.119, 2.81, 3.242, 3, 27, true],
];

// 住宅、商业街和滨水公园共享占地登记，不在已分配地块上重复摆放。
export function cityPlan(network, rng) {
  const { reserve, lots } = landUse(network);
  const houses = [],
    trees = [],
    shrubs = [],
    lamps = [],
    benches = [],
    cars = [];
  const { roads, water, junctions, bridges } = network;
  const { x, z, yaw } = newLots.funfair;
  const wheel = [x - Math.sin(yaw) * 0.574, z - Math.cos(yaw) * 0.574, yaw];
  const fountain = [-1.639, 2.776];
  if (!reserve('fountain', roundLot(...fountain, 0.677))) throw Error('公园设施超出规划范围');
  for (const row of blocks) {
    if (reserve('house', houseLot(row), 0.636, 0.729, 0.356)) houses.push(row);
  }
  // 先保留门前到人行道的连续铺地，街坊、树与路灯均不能挡住正门。
  const walkways = [];
  for (const site of Object.values(newLots)) {
    const [u, v] = site.entry,
      sin = Math.sin(site.yaw),
      cos = Math.cos(site.yaw);
    for (let d = 0.08; d < 6; d += 0.08) {
      const p = roundLot(u + sin * d, v + cos * d, 0.05);
      if (roads.some((r) => !clearOf(r, p, 0.39))) {
        walkways.push([u, v, site.yaw, d]);
        break;
      }
    }
  }
  // 候选街坊面向各自临街的一侧。背街为低密度坡屋顶，商业干路穿插公寓与绿地。
  for (const [i, road] of roads.entries())
    for (const side of [-1, 1]) {
      let at = 4 + rng() * 3;
      while (at < road.length - 5) {
        const w = 1.98 + rng() * 1.98,
          d = 1.79 + rng() * 1.36;
        const [u, v, a] = sample(road, at, side * (road.width * 0.5 + d * 0.5 + 0.97 + rng() * 0.61));
        at += w + 0.53 + rng() * 1.95;
        if (Math.abs(u) > 69 || Math.abs(v) > 52 || (Math.abs(u) < 16.4 && Math.abs(v) < 12.9)) continue;
        const high = Math.abs(v) > 28 || Math.abs(u) > 52;
        const levels = 2 + Math.floor(rng() * (high ? 10 : 5));
        const b = [u, v, a + (side > 0 ? Math.PI : 0), w, d, levels, 31 + houses.length, false];
        const shape = houseLot(b);
        if (visibleEntrance(shape, walkways) && reserve('house', shape, 0.626, 0.754, 0.389)) houses.push(b);
      }
    }
  // 树冠最远枝簇到树心为 (.593+.345+.571+.202) 倍主冠半径。
  function tree(x, z, h, pink = false, shore = false, free = false) {
    for (const scale of [1, 0.856, 0.717]) {
      const height = h * scale,
        radius = height * (pink ? 0.37 : 0.29) * 1.715;
      if (height < 0.628) break;
      // 街角优先向空地平移，湖边保持固定位置，确保环形步道畅通。
      for (let i = 0; i < (free ? 17 : 1); i++) {
        const dx = x + Math.cos(i * 2.4) * i * 0.046,
          dz = z + Math.sin(i * 2.4) * i * 0.046;
        if (
          visibleEntrance(roundLot(dx, dz, radius), walkways) &&
          reserve('tree', roundLot(dx, dz, radius), 0.591, shore ? 0.354 : 0.676, 0.042)
        ) {
          trees.push([dx, dz, height, pink]);
          return;
        }
      }
    }
  }
  // 园内树木在湖岸和步道之间，桥头、路口及出入口都保留通道。
  for (const row of [
    [-3.598, 9.525, 1.088, true],
    [-3.831, 10.569, 1.191],
    [-2.646, 11.754, 1.136, true],
    [-2.102, 7.11, 1.271],
    [3.558, 11.895, 1.087, true],
    [4.764, 9.153, 1.173],
    [5.697, 10.81, 1.347, true],
    [-1.877, 9.21, 1.268],
    [-1.292, 8.097, 0.847, true],
    [-0.172, 7.534, 0.891],
    [2.806, 7.866, 0.888, true],
    [3.659, 8.619, 1.012],
    [3.952, 9.793, 0.806],
    [3.252, 10.638, 0.934, true],
    [2.285, 11.064, 0.917],
    [-0.79, 10.636, 0.876],
    [-2.928, 7.569, 1.145, true],
    [-2.705, 10.507, 0.853],
    [-1.378, 11.975, 1.004],
    [4.893, 7.755, 1.319, true],
    [5.487, 8.536, 1.364],
    [5.369, 10.824, 1.567],
    [4.559, 11.864, 1.647, true],
    [5.897, 12.629, 1.256],
    [6.556, 11.572, 1.229],
  ])
    tree(...row);
  for (let j = 0; j < 56; j++) {
    const t = (2 * Math.PI * j) / 56,
      x = 1.042 + 2.91 * Math.cos(t),
      z = 9.288 + 1.901 * Math.sin(t) + 0.135 * Math.cos(t);
    if (Math.abs(x - 1.042 + (z - 9.288) * 0.21) < 0.891) continue;
    if (reserve('flowers', roundLot(x, z, 0.183), 0.614, 0.676, 0.014)) shrubs.push([x, z]);
  }
  // 避开门廊台阶及商店灯箱，保留通往人行道的整段空地。
  for (const row of [
    [-3.16, 1.634, 1.12, true],
    [3.064, 1.45, 1.047, true],
    [-7.633, -1.773, 1.465],
    [-13.935, -1.288, 1.21, true],
    [-14.319, 0.631, 0.951],
    [-6.677, 1.074, 1.313, true],
    [13.431, 1.841, 1.293],
    [12.496, -1.611, 1.037, true],
    [10.793, -1.975, 0.921],
    [6.129, 0.921, 0.926],
    [-3.228, -1.927, 1.414, true],
    [2.863, -1.955, 1.441],
    [-3.765, 0.085, 1.013],
    [3.328, -0.246, 0.965],
    [2.122, 2.907, 0.919],
    [-2.397, 2.989, 0.886, true],
    [-7.395, 4.246, 1.072, true],
    [11.709, 4.589, 1.365],
    [-11.287, 7.714, 0.841],
    [9.783, 8.053, 0.756],
    [8.127, 9.615, 1.222],
    [13.15, 8.578, 1.061, true],
    [-6.287, 7.919, 0.864],
    [9.291, -10.939, 1.376],
    [14.618, -9.281, 1.221, true],
  ])
    tree(row[0], row[1], row[2], row[3], false, true);
  // 沿河的树栽在步道外沿，路灯及座椅均需避开桥头与街口。
  function lamp(x, z, yaw, shore = false) {
    if (reserve('lamp', roundLot(x, z, 0.107), 0.113, shore ? 0.079 : 0.663, 0.045)) lamps.push([x, z, yaw]);
  }
  for (const side of [-1, 1])
    for (let j = 0; j < 199; j++) {
      const [x, z, a] = sample(water, (water.length * j) / 199, side * (j % 3 ? 2.588 : 3.445));
      if (Math.abs(x) > 63 || bridges.some((p) => Math.hypot(p.x - x, p.z - z) < 3.018)) continue;
      if (j % 3 === 0) tree(x, z, 1.042 + rng() * 0.344, side > 0 && j % 6 === 0, true, true);
      if (j % 3 === 1 && reserve('bench', footprint(x, z, a, 0.627, 0.281), 0.192, 0.106, 0.079))
        benches.push([x, z, a, side]);
      if (j % 3 === 2) lamp(x, z, a, true);
    }
  // 信号灯按实际停止线落在人行道内，路口太窄或已有树池时不强行插入灯杆。
  const signals = [];
  for (const [index, { arms }] of junctions.entries()) {
    if (arms.some(([path]) => path === roads[4])) continue;
    for (const [axis, [road, at]] of arms.entries())
      for (const dir of [-1, 1]) {
        const extent = crossingExtent(arms, road);
        for (const extra of [0.549, 0.397, 0.731, 0.871]) {
          const [x, z, a] = sample(road, at - dir * (extent + extra), dir * (road.width / 2 + 0.321));
          if (!reserve('signal', roundLot(x, z, 0.132), 0.108, 0.152, 0.059)) continue;
          signals.push({ index, axis, x, z, yaw: a + (dir === 1 ? 0 : Math.PI) });
          break;
        }
      }
  }
  // 车辆初始位置避开交叉口和斑马线，保留道路、里程和车道方向用于后续运行。路灯单独落在人行道上。
  for (const [j, road] of roads.entries()) {
    const count = Math.floor(road.length / 3.39);
    for (let i = 0; i < count; i++) {
      const side = i % 2 ? -1 : 1;
      const [x, z, yaw] = sample(road, ((i + 0.477) * road.length) / count, side * road.width * 0.244);
      if (Math.abs(x) > 55 || Math.abs(z) > 41) continue;
      if (i % 3 !== 2) {
        const [u, v, a] = sample(road, ((i + 0.589) * road.length) / count, -side * (road.width / 2 + 0.303));
        if (!roads.some((path) => path !== road && !clearOf(path, roundLot(u, v, 0.116), 0.672))) lamp(u, v, a);
      }
      if (
        (i % 3 === 2 || i % 5 === 3) &&
        !junctions.some((p) => Math.hypot(x - p.x, z - p.z) < 2.437) &&
        !cars.some(([u, v]) => Math.hypot(x - u, z - v) < 1.23)
      ) {
        cars.push([x, z, yaw + (i % 2 ? Math.PI : 0), i + j, j, ((i + 0.477) * road.length) / count, side]);
      }
    }
  }
  // 补足远景低密度小树林。树丛也要逐株满足道路、河岸与屋檐退距。
  for (let i = 0; i < 892; i++) {
    const a = i * 2.39996,
      d = 13.98 + rng() * 54;
    const x = Math.cos(a) * d,
      z = Math.sin(a) * d;
    if (Math.abs(z) > 50 || (Math.abs(x) < 13.8 && Math.abs(z) < 12.8)) continue;
    tree(x, z, 0.991 + rng() * 0.921, i % 9 === 0);
  }
  // 城外林带以不同密度围合远处道路，窄屏全城视角不会露出空旷的地图接缝。
  const groves = rng;
  for (let j = 0; j < 79; j++) {
    const u = groves() * 140 - 70,
      v = (j % 2 ? 1 : -1) * (49.9 + groves() * 24.7);
    for (let k = 0; k < 6; k++) {
      const a = k * 2.4,
        span = Math.sqrt(k) * 2.042;
      tree(u + Math.cos(a) * span, v + Math.sin(a) * span, 1.676 + groves() * 1.291, k === 4 && j % 4 === 0);
    }
  }
  return { houses, trees, shrubs, lamps, benches, cars, lots, wheel, fountain, signals, walkways };
}

// 门宽和两侧花台占地均计入步行通道。这里检测道路以外、院门之前的短路段。
function visibleEntrance(shape, walkways) {
  // 每条通道使用自身朝向的完整矩形检测净空。
  return walkways.every(([u, v, yaw, d]) =>
    separated(shape, footprint(u + (Math.sin(yaw) * d) / 2, v + (Math.cos(yaw) * d) / 2, yaw, 0.71, d), 0.04),
  );
}
