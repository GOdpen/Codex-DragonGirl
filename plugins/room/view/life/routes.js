// 距离均使用场景的世界单位。住宅为米，街区在出口处换算为微缩比例。
export function distance(a, b) {
  return Math.hypot(b.x - a.x, b.z - a.z);
}
// 路线首点、落脚点和存档共用同一种位置描述。
export function point(x, z, level = 1, y = 0) {
  return { x, z, level, y };
}
// 局部正面是 +Z。靠近点、入座点和设备握点都随家具一起旋转。
export function offset(origin, right, forward, angle = origin.yaw) {
  const c = Math.cos(angle),
    s = Math.sin(angle);
  return point(origin.x + right * c + forward * s, origin.z - right * s + forward * c, origin.level, origin.y);
}
// 二叉小根堆只保存本次路线的候选点；同分时用节点编号消除随机抖动。
function frontier() {
  const heap = [];
  // 把新选项上移到代价对应的位置。
  function push(k, f) {
    let j = heap.length;
    while (j > 0) {
      const i = (j - 1) >> 1;
      if (heap[i].f <= f) break;
      heap[j] = heap[i];
      j = i;
    }
    heap[j] = { k, f };
  }
  // 取当前最近的可达点。
  function pop() {
    const answer = heap[0].k,
      t = heap.pop();
    if (heap.length) {
      let i = 0;
      while (2 * i + 1 < heap.length) {
        let j = 2 * i + 1;
        if (j + 1 < heap.length && heap[j + 1].f < heap[j].f) j++;
        if (heap[j].f >= t.f) break;
        heap[i] = heap[j];
        i = j;
      }
      heap[i] = t;
    }
    return answer;
  }
  return { push, pop, heap };
}
// 走到另一人面前时，当前位置通常在格点之间。先沿身体外侧迈出一小步，再接入避让路径。
export function clearFirstStep(grid, from, path, others, radius) {
  if (!path?.length) return path;
  const near = others.filter((q) => distance(from, q) < radius + 0.55);
  if (!near.length) return path;
  // 连续检查线段与周围角色的最近距离，不能只验证终点。
  function clear(a, b) {
    const dx = b.x - a.x,
      dz = b.z - a.z;
    return near.every((q) => {
      const t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
      return Math.hypot(a.x + dx * t - q.x, a.z + dz * t - q.z) >= Math.min(distance(a, q), radius) - 0.000005;
    });
  }
  if (clear(from, path[0])) return path;
  // 略过贴身且无法踏到的舍入格，优先选择与原方向偏转最小的切线。
  for (let i = 0; i < Math.min(path.length, 4); i++) {
    const goal = path[i];
    if (i && clear(from, goal) && grid.clear(from, goal)) return path.slice(i);
    const facing = Math.atan2(goal.x - from.x, goal.z - from.z);
    for (const size of [0.139, 0.265, 0.43]) {
      for (let n = 1; n <= 48; n++) {
        const angle = facing + (Math.ceil(n / 2) * (n % 2 ? 1 : -1) * Math.PI) / 24;
        const v = offset(from, 0, size, angle);
        if (clear(from, v) && clear(v, goal) && grid.clear(from, v) && grid.clear(v, goal))
          return [v, ...path.slice(i)];
      }
    }
  }
  return null;
}
// 一层一张步行网。不可达小岛不能作为落点，斜走必须同时留出两侧净空。
export function walkGrid({ bounds, step, level = 1, cost, seed, continuous, urban = false }) {
  const [west, north, east, south] = bounds;
  const width = Math.ceil((east - west) / step) + 3,
    height = Math.ceil((south - north) / step) + 3,
    length = width * height;
  const terrain = new Float32Array(length);
  const links = new Uint8Array(length);
  const shifts = [1, -1, width, -width, 1 + width, 1 - width, -1 + width, -1 - width];
  // 边缘留一圈不可行走的哨兵格。
  const xOf = (i) => west + ((i % width) - 1) * step;
  // 按行号还原南北方向的位置。
  const zOf = (i) => north + (Math.floor(i / width) - 1) * step;
  // 网格坐标与人物移动共用同一个点结构。
  const toPoint = (i) => point(xOf(i), zOf(i), level);
  // 将投影到平面的落点吸附到网格，场景外的点击从边界向内搜索。
  function idOf({ x, z }) {
    const col = Math.max(1, Math.min(width - 2, Math.round((x - west) / step) + 1));
    const row = Math.max(1, Math.min(height - 2, Math.round((z - north) / step) + 1));
    return row * width + col;
  }
  for (let j = 1; j < height - 1; j++)
    for (let i = j * width + 1; i < (j + 1) * width - 1; i++) {
      terrain[i] = cost(xOf(i), zOf(i)) || 0;
    }
  for (let i = width; i < length - width; i++) {
    if (!terrain[i]) continue;
    let mask = 0;
    for (let d = 0; d < 8; d++) {
      if (!terrain[i + shifts[d]]) continue;
      if (d >= 4 && (!terrain[i + (d & 1 ? -width : width)] || !terrain[i + (d & 2 ? -1 : 1)])) continue;
      mask |= 1 << d;
    }
    links[i] = mask;
  }
  // 桥头护栏和路缘的夹角可能比一格更细。对紧挨轮廓的相邻节点再检验线段。
  if (continuous) {
    const borders = links.slice();
    for (let i = width; i < length - width; i++) {
      if (!links[i]) continue;
      for (const d of [0, 2, 4, 5]) {
        if (!(links[i] & (1 << d))) continue;
        const j = i + shifts[d];
        if (borders[i] === 255 && borders[j] === 255) continue;
        const x = xOf(i),
          z = zOf(i),
          dx = xOf(j) - x,
          dz = zOf(j) - z;
        if (
          !continuous(x + dx * 0.5, z + dz * 0.5) ||
          !continuous(x + dx * 0.25, z + dz * 0.25) ||
          !continuous(x + dx * 0.75, z + dz * 0.75)
        ) {
          links[i] &= ~(1 << d);
          links[j] &= ~(1 << (d < 4 ? d + 1 : 11 - d));
        }
      }
    }
  }
  // 优先最短欧氏距离，同距离优先更安全的步道。限制搜索半径时不跨越不可达区域。
  function nearestIndex(p, limit = Infinity, filter = null) {
    const start = idOf(p);
    if (terrain[start] && (!filter || filter(start)) && distance(p, toPoint(start)) <= limit) return start;
    let best = -1,
      score = limit * limit;
    const u = start % width,
      v = Math.floor(start / width);
    // 每条边只搜索一次。落在河中央也无需检查整张地图。
    function consider(i) {
      if (!terrain[i] || (filter && !filter(i))) return;
      const s = (xOf(i) - p.x) ** 2 + (zOf(i) - p.z) ** 2;
      if (s < score || (s === score && (best < 0 || terrain[i] < terrain[best]))) {
        best = i;
        score = s;
      }
    }
    const n = Math.min(Math.max(width, height), Math.ceil(limit / step) + 1);
    for (let r = 1; r <= n; r++) {
      const a = Math.max(1, u - r),
        b = Math.min(width - 2, u + r);
      for (const row of [v - r, v + r])
        if (row >= 1 && row < height - 1) for (let j = a; j <= b; j++) consider(row * width + j);
      for (const col of [u - r, u + r])
        if (col >= 1 && col < width - 1)
          for (let j = Math.max(1, v - r + 1); j <= Math.min(height - 2, v + r - 1); j++)
            consider(j * width + col);
      if (best >= 0 && score < ((r - 0.5) * step) ** 2) break;
    }
    return best;
  }
  // 从正常入口漫水填充，排除柜子背后、封闭天井、桥底等孤立小块。
  if (seed) {
    const first = nearestIndex(seed),
      seen = new Uint8Array(length),
      queue = new Int32Array(length);
    if (first < 0) throw Error('找不到场景入口');
    let n = 1;
    seen[first] = 1;
    queue[0] = first;
    for (let j = 0; j < n; j++) {
      const i = queue[j];
      for (let d = 0; d < 8; d++)
        if (links[i] & (1 << d)) {
          const k = i + shifts[d];
          if (!seen[k]) {
            seen[k] = 1;
            queue[n++] = k;
          }
        }
    }
    for (let i = 0; i < length; i++) if (!seen[i]) terrain[i] = links[i] = 0;
  }
  // 返回处于入口连通区域内的可见落点。
  function nearest(p, limit, canUse) {
    const k = nearestIndex(p, limit, canUse ? (i) => canUse(toPoint(i)) : null);
    return k < 0 ? null : toPoint(k);
  }
  // 临时让行必须选真正走得到的空位。以步数从近到远查找，避免退到墙另一侧或走回阻挡者身后。
  function refuge(from, limit, free, blocked) {
    const start = nearestIndex(from);
    if (start < 0) return null;
    const seen = new Set([start]),
      queue = [start];
    let first = 0,
      last = 1;
    for (let depth = 1; first < last && depth * step <= limit; depth++) {
      while (first < last) {
        const i = queue[first++];
        for (let d = 0; d < 8; d++) {
          if (!(links[i] & (1 << d))) continue;
          const k = i + shifts[d];
          if (seen.has(k)) continue;
          seen.add(k);
          if (blocked?.(xOf(k), zOf(k))) continue;
          const v = toPoint(k);
          if (free(v)) return v;
          queue.push(k);
        }
      }
      last = queue.length;
    }
    return null;
  }
  // 沿整条线检查穿格和对角线。缩短路线时不能抄近路穿墙或越过花坛。
  function clear(a, b, ceiling = Infinity, blocked) {
    // 弧形街区和旋转建筑的角可能比网格边更细，合并控制点时加密任意方向的线段采样。
    const hops = Math.ceil((distance(a, b) * (continuous ? 6 : 2.65)) / step);
    let prev = idOf(a);
    for (let k = 1; k <= hops; k++) {
      const f = k / hops,
        x = a.x + (b.x - a.x) * f,
        z = a.z + (b.z - a.z) * f;
      const i = idOf({ x, z });
      if (!terrain[i] || terrain[i] > ceiling || blocked?.(x, z) || (continuous && !continuous(x, z)))
        return false;
      if (i === prev) continue;
      const diff = i - prev;
      if (
        Math.abs(diff) > 1 &&
        Math.abs(diff) !== width &&
        (!terrain[prev + Math.sign(diff) * width] || !terrain[i - Math.sign(diff) * width])
      )
        return false;
      prev = i;
    }
    return true;
  }
  const spent = new Float64Array(length),
    parent = new Int32Array(length),
    closed = new Uint8Array(length);
  // A* 代价会优先选宽敞的过道。临时避让只影响本次路线，不修改共享的地形。
  function route(from, to, blocked, maxVisits = Infinity) {
    const a = nearestIndex(from),
      b = nearestIndex(to);
    if (a < 0 || b < 0) return null;
    if (a === b) return [toPoint(b)];
    // 短距离的临时避让只检查邻近街区。目标被人挡住时，不能每半秒遍历整座城市。
    if (blocked?.(xOf(b), zOf(b))) return null;
    const { heap, pop, push } = frontier();
    let visited = 0;
    spent.fill(Infinity);
    closed.fill(0);
    spent[a] = 0;
    parent[a] = -1;
    push(a, 0);
    const tx = b % width,
      tz = Math.floor(b / width);
    while (heap.length) {
      const i = pop();
      if (closed[i]) continue;
      if (i === b) break;
      if (++visited > maxVisits) return null;
      closed[i] = 1;
      for (let d = 0; d < 8; d++) {
        if (!(links[i] & (1 << d))) continue;
        const j = i + shifts[d];
        if (closed[j]) continue;
        const g = spent[i] + (terrain[i] + terrain[j]) * (d < 4 ? 0.5 : Math.SQRT1_2);
        if (g >= spent[j] || (blocked && blocked(xOf(j), zOf(j)))) continue;
        spent[j] = g;
        parent[j] = i;
        const dx = Math.abs((j % width) - tx),
          dz = Math.abs(Math.floor(j / width) - tz);
        push(j, g + Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz));
      }
    }
    if (!Number.isFinite(spent[b])) return null;
    const path = [];
    for (let i = b; i >= 0; i = parent[i]) path.push(i);
    path.reverse();
    // 尽量保留走廊中央的路线，再合并没有障碍、代价相近的直线段。
    const result = [];
    let cursor = 0;
    while (cursor < path.length - 1) {
      const start = urban && cursor === 0 ? from : toPoint(path[cursor]);
      let end = cursor + 1,
        ceiling = terrain[path[cursor]];
      for (let j = cursor + 1; j < path.length && j <= cursor + 120; j++) {
        ceiling = Math.max(ceiling, terrain[path[j]]);
        if (!clear(start, toPoint(path[j]), ceiling + 0.08, blocked)) break;
        end = j;
      }
      if (
        urban &&
        cursor === 0 &&
        !clear(start, toPoint(path[end]), Infinity, blocked) &&
        distance(start, toPoint(a)) > 0.0001
      )
        result.push(toPoint(a));
      result.push(toPoint(path[end]));
      cursor = end;
    }
    return result;
  }
  return {
    route,
    nearest,
    refuge,
    clear,
    step,
    // 只接受与入口连通的格点。
    valid: (p) => !!terrain[idOf(p)],
    // 代价越高，越接近家具或墙体。
    costAt: (p) => terrain[idOf(p)],
  };
}
