import { entrance, flights, RISE, levels, LEFT, RIGHT, REAR, footprint, onFloor } from '../layout.js';
import { steps } from '../stairs.js';
import { distance, point, walkGrid } from './routes.js';

// 保留真实门洞，不能复用禁止摆放的整块房间包围盒。四元组为中心与宽深。
const walls = [
  [
    [-1.62, -3.41, 0.15, 4.48],
    [1.5, -3.41, 0.15, 4.48],
    [6.48, -3.4, 0.18, 4.48],
    [-5.45, -1.17, 4.9, 0.14],
    [-1.045, -1.17, 1.13, 0.14],
    [1.045, -1.17, 0.902, 0.14],
    [3.078, -1.17, 3.156, 0.14],
    [6.138, -1.17, 0.68, 0.1],
    [-4.631, 3.65, 6.538, 0.1],
    [5.574, 3.65, 7.252, 0.1],
    [-7.2, 7.29, 1.3, 0.5],
    [8.35, 7.29, 1.57, 0.5],
    [-0.914, -5.238, 1.21, 0.7],
    [-1.12, -2.775, 0.77, 0.515],
    [0.942, -2.38, 0.81, 0.86],
    [-0.215, -4.84, 0.03, 1.39],
    [0.997, -4.097, 0.799, 0.036],
    [-1.46, -3.68, 0.12, 0.89],
    [RIGHT, (REAR + entrance.passage[0]) / 2, 0.12, entrance.passage[0] - REAR],
    [RIGHT, (entrance.front + entrance.passage[1]) / 2, 0.12, entrance.front - entrance.passage[1]],
    [10.638, 1.828, 1.727, 0.46],
    [9.492, 1.76, 0.32, 0.32],
    [10.63, entrance.doorZ, 2.86, 0.16],
  ],
  [
    [-1.35, -3.912, 0.15, 3.475],
    [-1.35, 1.35, 0.12, 4.599],
    [4.98, -3.28, 0.15, 4.727],
    [1.04, -0.91, 4.784, 0.15],
    [4.79, -0.91, 0.395, 0.15],
  ],
  [
    [-1.11, -3.59, 0.15, 4.125],
    [-4.99, -0.29, 5.82, 0.12],
    [3.8, -0.29, 4.16, 0.12],
    [8.134, 3.286, 1.875, 0.5],
    [-7.311, 3.247, 0.96, 0.5],
  ],
];
const flat = new Set(['rug', 'guestMat', 'patioMat', 'musicRug', 'yoga']);
export const homeStart = point(-0.69, 1.32);
// 根部比冠幅小的盆栽、斜放梯和器械按真实通行轮廓收边，保留头身净空。
export function furnitureBarriers(item, pose) {
  if (flat.has(item.kind)) return [];
  const [x, z, w, d] = footprint(item, pose);
  if (['plant', 'citrus', 'maple', 'fern', 'blossom', 'arcLamp', 'lamp'].includes(item.kind)) {
    return [[x, z, Math.min(w * 0.84, 0.68), Math.min(d * 0.84, 0.68)]];
  }
  if (item.kind === 'weights' && pose[2] === 0) {
    return [
      [x, z - 0.37, 1.41, 1.62],
      [x, z + 0.68, 0.56, 0.71],
      [x, z - 0.251, 2.13, 0.46],
    ];
  }
  const margin = ['loungeSeat', 'deckChair', 'sofa', 'swing', 'wardrobe', 'guestBed', 'bed'].includes(item.kind)
    ? 0.022
    : 0.048;
  return [[x, z, w - margin, d - margin]];
}
// 按地板材质计算鞋底标高，地毯和瑜伽垫可踩，卡在玻璃后的墙角不作为目的地。
export function homeGrid(layout, level) {
  const obstacles = walls[level - 1].slice();
  const rugs = [];
  const upper = level > 1,
    edge = levels[level - 1].edge;
  for (const f of flights)
    if (f.from === level || f.to === level) {
      obstacles.push([f.x, (f.start + f.end) / 2, f.width + 0.065, Math.abs(f.end - f.start) + 0.082]);
    }
  // 楼梯背面与电梯走廊之间的角落没有通往室内的出口。
  if (level === 1) obstacles.push([8.48, -2.15, 1.39, 4.68]);
  for (const p of onFloor(level)) {
    const pose = layout[p.id];
    obstacles.push(...furnitureBarriers(p, pose));
    if (flat.has(p.kind)) {
      const [x, z, w, d] = footprint(p, pose);
      rugs.push({ x, z, w, d, y: p.kind === 'yoga' ? 0.052 : 0.033 });
    }
  }
  // 路线通过成本随净空变化，使墙体拐角留有转身空间。
  function cost(x, z) {
    if (x < LEFT + 0.34 || x > (upper ? RIGHT : entrance.right) - 0.34 || z < REAR + 0.34 || z > edge - 0.34)
      return 0;
    if (!upper && x > RIGHT - 0.31 && (z < entrance.doorZ + 0.308 || z > entrance.front - 0.31)) return 0;
    let gap = 0.53;
    for (const [a, b, w, d] of obstacles) {
      const dx = Math.abs(x - a) - w * 0.5,
        dz = Math.abs(z - b) - d * 0.5;
      if (dx > gap || dz > gap) continue;
      const g = dx > 0 && dz > 0 ? Math.sqrt(dx * dx + dz * dz) : Math.max(dx, dz);
      if (g < 0.253) return 0;
      gap = Math.min(gap, g);
    }
    return 1 + (0.53 - gap) ** 2 * 8;
  }
  // 颜色和贴图不会影响真实接触面。
  function height(x, z) {
    if (level === 1 && Math.abs(x - 10.61) < 1.38) return 0.014;
    if (level === 1 && x > -0.25 && x < 1.36 && z < -4.11) return 0.096;
    for (const r of rugs) if (2 * Math.abs(x - r.x) < r.w && 2 * Math.abs(z - r.z) < r.d) return r.y;
    return 0.005;
  }
  const grid = walkGrid({
    bounds: [-7.9, -5.65, upper ? RIGHT : entrance.right, edge],
    step: 0.075,
    level,
    cost,
    seed: level === 1 ? point(7.15, 0.82) : level === 2 ? point(7.15, -4.98) : point(8.5, 0.81),
  });
  return { ...grid, height, obstacles };
}
// 上楼和下楼引用同一块实际踏面，每一步对准踏面中心，两个方向的末端都延伸到平台。
export function stairPath(f, up) {
  const sign = Math.sign(f.end - f.start),
    base = point(f.x, f.start - sign * 0.13, f.from),
    top = point(f.x, f.end + sign * 0.13, f.to);
  const treads = steps(f).map(({ y, z }, i) => ({
    ...point(f.x, z, f.from, y),
    stair: f.from,
    tread: i + 1,
    up,
  }));
  const path = [
    { ...base, stair: f.from, tread: 0, up },
    ...treads,
    { ...top, stair: f.from, tread: f.count + 1, up },
  ];
  return up ? path : path.reverse();
}
// 跨层路线只能经过指定踏面。临时有人占道时先尝试绕行，窄路留给通行调度排队。
export function homeNavigator(layout) {
  const grids = new Map();
  // 延迟建立尚未访问的楼层，避免拉长第一帧。
  function grid(level) {
    if (!grids.has(level)) grids.set(level, homeGrid(layout, level));
    return grids.get(level);
  }
  // 精确楼梯中心和普通地面之间的连接使用同一套坐标。
  function route(from, to, avoid) {
    const result = [];
    let cursor = from;
    // 地面段到达台阶前必须完全走到平台，不能斜穿扶手。
    function walk(end) {
      const floor = grid(cursor.level);
      const blocked = avoid?.(cursor.level);
      const part = (blocked && floor.route(cursor, end, blocked)) || floor.route(cursor, end);
      if (!part) return false;
      for (const p of part) if (distance(result.at(-1) ?? cursor, p) > 0.014) result.push(p);
      return true;
    }
    while (cursor.level !== to.level) {
      const up = cursor.level < to.level;
      const f = flights[cursor.level - (up ? 1 : 2)];
      if (!f) return null;
      const path = stairPath(f, up);
      if (!walk(path[0])) return null;
      if (result.length && distance(result.at(-1), path[0]) < 0.095) result.pop();
      result.push(...path);
      const last = path.at(-1);
      cursor = point(f.x, last.z + Math.sign(last.z - path.at(-2).z) * 0.323, last.level);
      result.push(cursor);
    }
    if (!walk(to)) return null;
    return result;
  }
  return { grid, route };
}
// 地面与踏步之间的世界高度，楼层切换不改变这个值。
export function altitude(p) {
  return (p.level - 1) * RISE + p.y;
}
