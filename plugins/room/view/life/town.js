import { destinations, sample, streetNetwork, crossingExtent } from '../urban-plan.js';
import { cityPlan, footprint, roundLot } from '../land-use.js';
import { parkBeds, parkSeats, parkSign } from '../city/places.js';
import { archHeight, approach } from '../traffic.js';
import { random } from '../materials.js';
import { walkGrid, point, distance, offset } from './routes.js';

// 与街景共用城市种子和用地表。不在行人代码里布置或挪动任何楼房。
const step = 0.109;
// 以原始网格节点向外增加整列整行，旧档的步行坐标与桥面采样点保持不变。
const limits = [-38.4 - step * 175, -30.4 - step * 93, 58.3, 44.6];
const pond = { x: 1.042, z: 9.288, yaw: -1.779 };
const cache = {};
// 沿建筑门廊法线找落点，避免把人放到屋顶中心或突出屋檐下方。
export function doorway(id) {
  const building = destinations[id];
  if (building.entry) return offset(building, 0, building.d * 0.5 + 0.298, building.yaw);
  const distance = id === 'home' ? 2.677 : id === 'market' ? 2.598 : 2.584;
  return offset(building, 0, distance, building.yaw);
}
// 按两个世界单位分桶。每个查询只比较邻近道路、障碍物和桥段。
function spatialIndex() {
  const buckets = new Map(),
    empty = [];
  // 空间桶的行间距大于整个地图宽度。
  const key = (x, z) => x + z * 256;
  // 矩形同时登记在所有覆盖的小区域，长路段和旋转房子都不会被漏掉。
  function add(minX, maxX, minZ, maxZ, value) {
    for (let z = Math.floor(minZ / 2); z <= Math.floor(maxZ / 2); z++)
      for (let x = Math.floor(minX / 2); x <= Math.floor(maxX / 2); x++) {
        const k = key(x, z);
        if (!buckets.has(k)) buckets.set(k, []);
        buckets.get(k).push(value);
      }
  }
  // 只查询当前格周围的几何体。
  return { add, buckets, key, at: (x, z) => buckets.get(key(Math.floor(x / 2), Math.floor(z / 2))) ?? empty };
}
// 投影回建模用的实际弧长，弯道两侧的步道宽度不随网格方向变化。
function closest(path, x, z) {
  let minimum = Infinity,
    best;
  for (const edge of path.at(x, z)) {
    const dx = x - edge.x,
      dz = z - edge.z;
    const t = Math.max(0, Math.min(1, (dx * edge.u + dz * edge.v) / edge.length2));
    const d = (dx - edge.u * t) ** 2 + (dz - edge.v * t) ** 2;
    if (d >= minimum) continue;
    minimum = d;
    best = { dist: Math.sqrt(d), at: edge.distance + edge.length * t };
  }
  return best;
}
// 从河流和道路的同一份折线索引路程，零散的高亮标记不依赖像素识别。
function indexTrack(track, width) {
  const index = spatialIndex();
  for (const edge of track.edges)
    index.add(edge.minX - width, edge.maxX + width, edge.minZ - width, edge.maxZ + width, {
      ...edge,
      length: Math.sqrt(edge.length2),
    });
  return index;
}
// 小公园的木桥和跨河车桥是两种不同的几何体，前者沿短轴接通椭圆湖两岸。
function footbridge(x, z, gap = 0) {
  const dx = x - pond.x,
    dz = z - pond.z;
  if (Math.abs(dx) > 2.6 || Math.abs(dz) > 2.3) return null;
  const u = Math.abs(dx * Math.cos(pond.yaw) - dz * Math.sin(pond.yaw));
  const v = Math.abs(dx * Math.sin(pond.yaw) + dz * Math.cos(pond.yaw));
  if (u < 1.885 + gap && v < 0.329 - gap)
    return { height: 0.122 + 0.122 * Math.cos(u * 0.848), bridge: true, passage: 'park' };
  const a = dx * 0.99769 + dz * 0.06795,
    b = dz * 0.99769 - dx * 0.06795;
  if ((a / (2.246 + gap)) ** 2 + (b / (1.534 + gap)) ** 2 <= 1 || (u < 1.876 + gap && v < 0.533 + gap))
    return { blocked: true };
  return null;
}
// 无论住宅、游园还是商店出发，始终从同一个连通区域选择安全落点。
export function townSurface(network = streetNetwork(), plan = cityPlan(network, random(66137))) {
  const buildings = spatialIndex(),
    river = indexTrack(network.water, 3.13);
  // 用世界坐标登记独立障碍物，不把可步行的整块公园当作建筑。
  function obstacle(kind, shape) {
    const { x, z, a, b, r } = shape;
    const radius = a + b + r + 0.26;
    buildings.add(x - radius, x + radius, z - radius, z + radius, { kind, ...shape });
  }
  for (const { kind, shape, destination } of plan.lots) if (destination !== 'central') obstacle(kind, shape);
  const park = destinations.central;
  for (const bed of parkBeds) {
    const p = offset(park, bed.x, bed.z);
    obstacle('flowers', roundLot(p.x, p.z, 0.188));
  }
  for (const x of parkSeats) {
    const p = offset(park, x, 0);
    obstacle('bench', footprint(p.x, p.z, park.yaw, 0.322, 0.746));
  }
  for (const s of [-1, 1]) {
    const p = offset(park, s * parkSign.half, parkSign.z);
    obstacle('post', roundLot(p.x, p.z, 0.047));
  }
  const roads = network.roads.map((road, index) => ({
    index,
    path: indexTrack(road, road.width / 2 + 0.78),
    radius: road.width / 2,
    bridges: network.bridges.filter((b) => b.arms[0][0] === road).map((b) => b.arms[0]),
    lines: [],
  }));
  // 先剔除整个分桶里不可能途经的道路，四倍城区也只查询脚边的少数线段。
  const lanes = spatialIndex();
  for (const road of roads)
    for (const k of road.path.buckets.keys()) {
      if (!lanes.buckets.has(k)) lanes.buckets.set(k, []);
      lanes.buckets.get(k).push(road);
    }
  // 斑马线法向、宽度和停止线源自道路实际绘制参数，保留两端安全等候区。
  const stripes = [];
  for (const junction of network.junctions)
    for (const [road, at] of junction.arms)
      for (const sign of [-1, 1]) {
        const along = at + sign * (crossingExtent(junction.arms, road) + 0.19);
        if (along < 0 || along > road.length) continue;
        const [x, z, yaw] = sample(road, along);
        const stripe = {
          road: network.roads.indexOf(road),
          x,
          z,
          yaw,
          at: along,
          half: road.width / 2,
          busy: false,
        };
        stripes.push(stripe);
        roads[stripe.road].lines.push(stripe);
      }
  // 用地保留完整檐口和橱窗范围。树木按树冠下部和花池留出余量。
  function clearOfLots(x, z, gap = 0) {
    for (const lot of buildings.at(x, z)) {
      const dx = x - lot.x,
        dz = z - lot.z;
      if (lot.r) {
        const rad =
          lot.kind === 'tree' ? lot.r * 0.76 : lot.kind === 'lamp' ? 0.04 : lot.kind === 'signal' ? 0.068 : lot.r;
        if (dx * dx + dz * dz < (rad + 0.109 + gap) ** 2) return false;
      } else if (
        Math.abs(dx * lot.c - dz * lot.s) < lot.a + 0.137 + gap &&
        Math.abs(dx * lot.s + dz * lot.c) < lot.b + 0.137 + gap
      )
        return false;
    }
    return true;
  }
  // 经过桥梁时跟随原有拱形高度，桥栏外侧不能从河岸斜切入桥。
  function terrain(x, z, gap = 0) {
    if (!clearOfLots(x, z, gap)) return null;
    const pondPart = footbridge(x, z, gap);
    if (pondPart?.blocked) return null;
    if (pondPart) return { cost: 1, ...pondPart };
    let cost = 1.257,
      bridge = false,
      height = 0.001,
      cross = null,
      passage = null;
    for (const road of lanes.at(x, z)) {
      const p = closest(road.path, x, z);
      if (!p || p.dist > road.radius + 0.765) continue;
      const side = p.dist - road.radius;
      for (const [, center, half] of road.bridges) {
        if (Math.abs(p.at - center) > half + approach) continue;
        if (side > 0.341 - gap && side < 0.567 + gap && Math.abs(p.at - center) < half + approach - 0.083 + gap)
          return null;
        if (side >= 0.012 && side <= 0.341) {
          height = archHeight(p.at, center, half) + 0.004;
          bridge = true;
          passage = 'bridge' + road.index;
        }
      }
      // 窄商业巷没有机动车，其他道路只在实际斑马线上横穿。
      if (side < 0.02 + gap && road.index !== 4) {
        const line = road.lines.find(
          (k) => Math.abs(k.at - p.at) <= 0.163 - 1.45 * gap + Math.max(0, side + 0.234) * 0.77,
        );
        if (!line) return null;
        cross = line;
      }
      if (side >= 0.067 && side < 0.561) cost = Math.min(cost, 1 + Math.abs(side - 0.247) * 0.259);
      else if (side < 0.067) cost = 1.156;
    }
    const bank = closest(river, x, z);
    if (!bridge && bank) {
      if (bank.dist < network.water.width * 0.5 + 0.105 + gap) return null;
      if (bank.dist < 2.779) cost = 1.053;
    }
    if (!cross && !bridge && Math.abs(x) < 15 && Math.abs(z) < 5) cost = Math.min(cost, 1.074);
    return { cost, bridge, cross, height, passage };
  }
  // 离散节点外另留半个采样间隔。连续轨迹仍按原始地形复核，桥头和转角不借用圆角内的无效点。
  const inset = (x, z) => terrain(x, z, 0.021);
  const grid = walkGrid({
    bounds: limits,
    seed: doorway('home'),
    step,
    // 封闭地块的代价为零，寻路时排除。
    cost: (x, z) => inset(x, z)?.cost ?? 0,
    continuous: inset,
    urban: true,
  });
  // 点在河中、车道、楼顶或边界之外时吸附到最近的连通步道，不停在机动车道内。
  function resolve(pos, filter) {
    if (!pos || ![pos.x, pos.z].every(Number.isFinite)) return null;
    const p = point(
      Math.min(limits[2], Math.max(limits[0], pos.x)),
      Math.min(limits[3], Math.max(limits[1], pos.z)),
    );
    const nearest = grid.nearest(p, Infinity, (candidate) => {
      const t = terrain(candidate.x, candidate.z);
      return t && !t.cross && (!filter || filter(candidate, t));
    });
    if (nearest) nearest.y = height(nearest.x, nearest.z);
    return nearest;
  }
  // 连续位置的落脚高度不从上一帧累加。
  function height(x, z) {
    const f = footbridge(x, z);
    if (f?.bridge) return f.height;
    for (const road of lanes.at(x, z))
      if (road.bridges.length) {
        const p = closest(road.path, x, z);
        if (p && p.dist < road.radius + 0.417)
          for (const [, center, half] of road.bridges) {
            const h = archHeight(p.at, center, half);
            if (h > 0) return h + 0.004;
          }
      }
    return 0.001;
  }
  // 路口预告采用横向距离与沿路距离，接近的行人只影响自己要通过的车道。
  function nearby(p, line, extra = 0.746) {
    const x = p.x - line.x,
      z = p.z - line.z;
    return (
      Math.abs(x * Math.cos(line.yaw) - z * Math.sin(line.yaw)) < 0.279 + extra * 0.32 &&
      Math.abs(x * Math.sin(line.yaw) + z * Math.cos(line.yaw)) < line.half + extra
    );
  }
  const doors = Object.fromEntries(Object.keys(destinations).map((id) => [id, resolve(doorway(id))]));
  return { grid, resolve, height, terrain, stripes, doors, nearby, network, plan, clearOfLots };
}
// 首次进入街区时再生成步行网。返回小屋可以释放三维角色，路网仍按原城市复用。
export function cityWalking() {
  return (cache.map ??= townSurface());
}
