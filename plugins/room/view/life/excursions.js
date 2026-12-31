import { parkLift } from './lift.js';
import { neighbors, hero } from './roster.js';
import { cityWalking } from './town.js';
import { point, distance, clearFirstStep } from './routes.js';
import { person, walk, advanceWalk, occupied, phase } from './movement.js';
import { shopLife } from './stores.js';
import { outingChoices } from './outings.js';

// 街面以微缩比例显示角色。到达普通落点后先停留，再和同伴继续逛街。
const scale = 0.544;
// 同一扇门的入场范围。只允许确实站在门前且已经被其他角色挡住的队员从门侧进场。
const doorwayReach = 0.398;
// 扩建后新增的房屋、河道与斑马线会改变旧路线，只在读取旧城区存档时重算一次。
export const streetEdition = 2;
const stops = [
  [1.04, 9.286],
  [3.219, 10.606],
  [-2.748, 8.966],
  [-2.589, 2.189],
  [3.105, 1.041],
  [7.03, 4.466],
  [-9.56, 4.5],
  [12.26, -10.7],
  [6.574, -8.235],
  [-10.84, 9.35],
  [-3.738, -3.198],
  [1.53, -2.982],
  [-12.67, 4.194],
];
// 首次外出才需要街区。门前站位、街道漫步、同行和室内行为共用真实人员名单。
export function excursions(state, { random, event, home, shifts, held, release }) {
  const shop = shopLife(state, { random, event, outside, shifts, held });
  // 每帧单独接收当前交通反馈，不把占用标记写回其它存档共用的道路。
  let activeCrossings = [];
  // 从已经建好的道路取最近落脚点。队伍中每个人都有独立起始位置。
  function line(origin, count) {
    const city = cityWalking(),
      positions = [origin];
    for (let i = 1; i < count; i++) {
      const q = city.resolve(
        point(origin.x + [0, -0.556, 0.556, 1.112][i], origin.z + 0.109),
        (v) => positions.every((p) => distance(p, v) > 0.462) && city.grid.clear(origin, v),
      );
      positions.push(q ?? city.resolve(point(origin.x, origin.z + 0.485 * i)));
    }
    return positions;
  }
  // 路人可以经过门口，但驻足地点要避开建筑入口和单行桥，留出迎客和排队的余地。
  let doorways;
  // 通过沿街站位的实际坐标检查所有可进店的门廊。
  function scenicStop(city, at, ground) {
    doorways ??= Object.values(city.doors);
    return !ground.passage && doorways.every((v) => distance(v, at) > 1.048);
  }
  // 挑选不在队里的邻居，行程结束后仍在城里自行探索。
  function pedestrians() {
    const city = cityWalking();
    const available = neighbors.filter(
      (id) => (!shifts || shifts.free(id)) && !state.party.some((p) => p.id === id),
    );
    state.walkers = [];
    const n = 1 + Math.floor(random() * 2);
    for (let i = 0; i < n; i++) {
      const id = available.splice(Math.floor(random() * available.length), 1)[0];
      const here = city.resolve(
        point(...stops[(i * 3 + Math.floor(random() * 7)) % stops.length]),
        (v, t) =>
          scenicStop(city, v, t) && [...state.party, ...state.walkers].every((q) => distance(q, v) > 1.184),
      );
      const p = person(id, here);
      p.until = 0.12 + i;
      state.walkers.push(p);
    }
  }
  // 仅对需要上班的邻居改道，沿同一张步行网从脚下走到自己的店门，保留龙娘原来的目标。
  function goToWork(p, place) {
    const city = cityWalking(),
      target = city.doors[place];
    const route = city.grid.route(p, target);
    if (!route?.length) {
      p.hidden = true;
      phase(p, 'away');
    } else walk(p, route, { kind: 'stroll', target, commute: true });
  }
  // 营业切换在角色移动之前完成。队友只在班前离队一次，关店后不会凭空回到原队伍。
  function changeShift() {
    if (!shifts) return;
    if (state.place !== 'map') {
      state.party = state.party.filter((p) => !shifts.busy(p.id));
      return;
    }
    for (let i = state.party.length - 1; i > 0; i--) {
      const p = state.party[i];
      if (shifts.free(p.id)) continue;
      state.party.splice(i, 1);
      if (!p.hidden && shifts.commute(p.id)) state.walkers.push(p);
    }
    state.walkers = state.walkers.filter((p) => !shifts.busy(p.id));
    for (const p of state.walkers) {
      const place = shifts.commute(p.id);
      if (place && !p.job?.commute) goToWork(p, place);
    }
  }
  // 地图按钮表示到所在场所门口看地图。左上角返回只操作相机，不走这里。
  function outside(automatic = false) {
    if (state.place === 'map') return;
    release?.();
    const city = cityWalking(),
      origin = state.place;
    const spots = line(city.doors[origin], state.party.length);
    state.party = state.party.map(({ id }, i) => person(id, spots[i], 0.012));
    state.origin = origin;
    state.place = 'map';
    state.store = null;
    state.leaving = state.visit = null;
    state.homecoming = false;
    state.door = false;
    delete state.doorReady;
    if (origin === 'home') parkLift(state);
    event('door', false);
    state.journey = {
      district: streetEdition,
      origin,
      wait: automatic ? 1.17 : 7.35,
      elapsed: 0,
      count: 0,
      goal: null,
      entry: null,
    };
    pedestrians();
    changeShift();
    event('outside');
  }
  // 窄桥无法并排时，原本走在龙娘前面的朋友继续向前几步，给她留出点选位置。
  function bridgeStops(city, goal, routes) {
    if (!city.terrain(goal.x, goal.z)?.passage || routes.length < 2) return;
    const lengths = routes.map((route, i) =>
      route.reduce((sum, b, j) => sum + distance(route[j - 1] ?? state.party[i], b), 0),
    );
    const ahead = state.party
      .map((_, i) => i)
      .filter((i) => lengths[i] + 0.065 < lengths[0])
      .sort((a, b) => lengths[a] - lengths[b]);
    const assigned = [goal];
    const lead = routes[0].at(-2) ?? state.party[0];
    const angle = Math.atan2(goal.x - lead.x, goal.z - lead.z);
    const u = Math.sin(angle),
      v = Math.cos(angle);
    for (const [rank, i] of ahead.entries()) {
      const route = routes[i],
        prev = route.at(-2) ?? state.party[i];
      // 从对岸过来的同伴在原侧停下，不能穿过另一半队伍再折返。
      if ((goal.x - prev.x) * u + (goal.z - prev.z) * v <= 0) continue;
      const best = city.grid.nearest(
        point(goal.x + u * (ahead.length - rank) * 0.56, goal.z + v * (ahead.length - rank) * 0.56),
        0.48,
        (p) =>
          assigned.every((q) => distance(p, q) > 0.49) &&
          !city.terrain(p.x, p.z)?.cross &&
          city.grid.clear(goal, p),
      );
      if (best) {
        assigned.push(best);
        route.push(best);
      }
    }
  }
  // 选择一处符合实际占地的目的地。点普通地面时队伍在周围留出站位，不强制进入附近建筑。
  function travel(via, pos, manual = true) {
    if (state.place !== 'map') outside();
    const city = cityWalking(),
      entry = Object.hasOwn(city.doors, via) ? via : null;
    if (entry && state.journey.entry === entry) return true;
    const goal = entry ? city.doors[entry] : city.resolve(pos);
    if (!goal) return false;
    const routes = state.party.map((p) => city.grid.route(p, goal));
    if (routes.some((r) => !r)) return false;
    if (!entry) bridgeStops(city, goal, routes);
    const previous = state.journey;
    state.journey = {
      district: streetEdition,
      goal,
      entry,
      origin: state.origin,
      elapsed: 0,
      count: manual ? 0 : previous.count + 1,
      manual,
      wait: 0,
    };
    for (const [i, p] of state.party.entries()) {
      // 已经进门的同伴从原入口逐一返回，不同时叠在门外。
      const atDoor = p.hidden;
      walk(
        p,
        routes[i],
        { kind: 'street', target: routes[i].at(-1), follower: i },
        atDoor ? 0.18 + i * 0.114 : 0,
      );
    }
    if (manual && entry !== 'home') state.onReturn = null;
    event('route', goal);
    return true;
  }
  // 沿用升级前的出行目标、同行者、归家安排和计时。新建筑占用的旧站位挪到最近的安全步道。
  function reconnect() {
    const j = state.journey;
    if (state.place !== 'map' || j.district === streetEdition) return;
    if (j.district != null && j.district !== 1) throw Error('小屋街区存档版本不受支持');
    const city = cityWalking();
    const placed = [];
    for (const p of [...state.party, ...state.walkers]) {
      if (p.hidden && p.mode === 'away') continue;
      // 原本就在斑马线上的角色保留位置，不能刚打开场景就越过路口。
      const clear = (v) => placed.every((other) => distance(other, v) >= 0.427);
      if (!city.terrain(p.x, p.z) || !city.grid.nearest(p, 0.083) || !clear(p)) {
        const landing = city.resolve(p, clear);
        if (!landing) throw Error('没有可恢复的街区落点');
        Object.assign(p, landing);
      }
      p.y = city.height(p.x, p.z);
      if (!p.hidden) placed.push(p);
    }
    if (j.goal) {
      const goal = j.entry ? city.doors[j.entry] : city.resolve(j.goal);
      if (!goal) throw Error('旧街区目标无法到达');
      const paths = state.party.map((p) => city.grid.route(p, goal));
      if (paths.some((r) => !r)) throw Error('旧街区路线无法恢复');
      if (!j.entry) bridgeStops(city, goal, paths);
      j.goal = goal;
      for (const [i, p] of state.party.entries()) {
        if (p.hidden && p.mode === 'away') continue;
        walk(p, paths[i], { kind: 'street', target: paths[i].at(-1), follower: i }, p.delay);
      }
    }
    // 散步的邻居同样不能继续穿过新落成的建筑。
    for (const p of state.walkers) {
      if (p.mode !== 'walk') continue;
      const dest = city.resolve(p.job.target);
      const route = dest && city.grid.route(p, dest);
      if (route) walk(p, route, { kind: 'stroll', target: dest }, p.delay);
      else phase(p, 'idle', 0.5);
    }
    j.district = streetEdition;
  }
  // 同一轮活动尽量去尚未体验的场所。结束后保留回家和普通地面探索的机会。
  function explore() {
    const j = state.journey;
    if (state.onReturn || (j.count >= 2 && random() < 0.65) || (j.origin !== 'home' && random() < 0.4))
      return travel('home', null, false);
    if (j.count > 0 || random() < 0.78) {
      const choices = outingChoices(state, random);
      for (const id of choices) if (travel(id, null, false)) return true;
    }
    return travel(null, point(...stops[Math.floor(random() * stops.length)]), false);
  }
  // 右键撤掉原目的地。已在路口、桥面或门内的角色先沿步道离开，其他人原地停下。
  function cancelTravel() {
    if (state.place !== 'map') return false;
    const city = cityWalking(),
      parked = [];
    state.onReturn = null;
    const j = state.journey;
    state.journey = { ...j, goal: null, entry: null, elapsed: 0, wait: 5.4, manual: false, stopping: true };
    for (const p of state.party) {
      const ground = city.terrain(p.x, p.z);
      if (!p.hidden && ground && !ground.cross && !ground.passage) parked.push(p);
    }
    for (const p of state.party) {
      if (!parked.includes(p)) {
        // 仅用可步行的距离挑选两岸落点，不把桥面旁边隔着护栏的草地当成最近的岸。
        const free = (q) =>
          safeToPause(q) &&
          parked.every((v) => distance(q, v) > 0.56) &&
          state.walkers.every((v) => v.hidden || distance(q, v) > 0.51);
        const target = city.grid.refuge(p, 15, free) ?? city.resolve(p, free);
        if (p.hidden && target) {
          // 已跨进门洞的同伴从最近的空闲门前落脚，不能永久挤在下一位等待者身后。
          Object.assign(p, target);
          p.y = city.height(p.x, p.z);
          p.hidden = false;
          parked.push(p);
        } else if (target) {
          const route = city.grid.route(p, target);
          if (route) {
            parked.push(target);
            walk(p, route, { kind: 'street', target });
            continue;
          }
        }
      }
      p.leg = p.step = p.job = null;
      p.route = [];
      phase(p, 'wait');
    }
    event('stop');
    return true;
  }
  // 桥梁和斑马线上必须先走到安全地面，不能因为旁边的队友停下就结束整段过街。
  function safeToPause(p) {
    const t = cityWalking().terrain(p.x, p.z);
    return !!t && !t.cross && (!state.journey.stopping || !t.passage);
  }
  // 仅声明行人即将通过的斑马线。车辆控制器计算刹停距离，并返回尚未清空的路口。
  function crossings(active = true) {
    activeCrossings = [];
    if (!active || state.place !== 'map') return activeCrossings;
    const city = cityWalking();
    const list = state.party.concat(state.walkers);
    activeCrossings = city.stripes
      .filter((line) => list.some((p) => !p.hidden && p.mode === 'walk' && city.nearby(p, line, 0.839)))
      .map((line) => ({ ...line, busy: false }));
    return activeCrossings;
  }
  // 不与已在路口的车抢道。被停止线挡在外侧的车不会影响行人通过。
  function waitForCar(p, x, z) {
    const city = cityWalking();
    for (const line of activeCrossings)
      if (line.busy && city.nearby({ x, z }, line, 0.045) && !city.nearby(p, line, -0.032)) return line;
    return null;
  }
  // 斑马线与窄桥为单列，先判断路径是否已被更优先的队伍使用。
  function reserved(route, from) {
    const city = cityWalking(),
      reserved = new Set();
    // 把队伍后续的过街动作连同路口落点纳入预留。
    function register(a, b, check) {
      const n = Math.ceil(distance(a, b) / 0.231);
      for (let i = 0; i <= n; i++) {
        const v = {
          x: a.x + ((b.x - a.x) * i) / Math.max(1, n),
          z: a.z + ((b.z - a.z) * i) / Math.max(1, n),
        };
        const t = city.terrain(v.x, v.z);
        const crossing = t?.cross ?? t?.passage;
        if (crossing) {
          if (check && reserved.has(crossing)) return true;
          if (!check) reserved.add(crossing);
        }
      }
      return false;
    }
    for (const p of state.party.concat(state.walkers)) {
      if (p === from || p.hidden || p.mode !== 'walk') continue;
      let last = p;
      for (const v of [p.leg?.target, ...p.route])
        if (v) {
          register(last, v, false);
          last = v;
        }
    }
    let prev = from;
    for (const v of route) {
      if (register(prev, v, true)) return true;
      prev = v;
    }
    return false;
  }
  // 计算当前位置到一段步行路线的垂距，找让行位置时要避开整条队伍。
  function clearOfPath(v, walker, radius) {
    let a = walker;
    if (distance(v, a) < radius) return false;
    if (walker.mode !== 'walk') return true;
    for (const b of [walker.leg?.target, ...walker.route]) {
      if (!b) continue;
      const dx = b.x - a.x,
        dz = b.z - a.z;
      const u = Math.min(1, Math.max(0, ((v.x - a.x) * dx + (v.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
      if ((v.x - a.x - dx * u) ** 2 + (v.z - a.z - dz * u) ** 2 < radius * radius) return false;
      a = b;
    }
    return true;
  }
  // 遇到逆行队伍时，散步的邻居退到与当前位置相通的路肩或桥头。适当延长等候，避免立刻折返。
  function makeWay(p, q, others) {
    const city = cityWalking();
    const busy = others.filter((o) => o !== p && !o.hidden);
    // 给同一条路上的其他人留出侧身空间。
    const avoid = (x, z) => busy.some((o) => Math.hypot(x - o.x, z - o.z) < 0.439);
    const together = state.party.includes(p);
    const pass = together ? [q] : state.party.includes(q) ? state.party.filter((o) => !o.hidden) : [q];
    const goal = state.journey.goal,
      ending = goal && city.terrain(goal.x, goal.z)?.passage;
    const side = city.grid.refuge(
      p,
      11.8,
      (v) => {
        if (distance(v, p) < 0.52 || distance(v, q) < 0.77) return false;
        // 门槛上的位置不能作为临时避让点，否则路人和队首可能同时折返到同一个落点。
        if (state.journey.entry && distance(v, goal) < 0.436) return false;
        const t = city.terrain(v.x, v.z);
        // 终点本身在桥上时，可以让到终点后方。桥台尽头只有一条过道，不能强求退到另一岸。
        return (
          t &&
          !t.cross &&
          (!t.passage || (t.passage === ending && distance(v, goal) > 0.865)) &&
          pass.every((o) => clearOfPath(v, o, 0.551))
        );
      },
      avoid,
    );
    if (!side) return false;
    const path = clearFirstStep(city.grid, p, city.grid.route(p, side, avoid, 6000), busy, 0.427);
    if (!path?.length) return false;
    if (together && !state.party.includes(q)) {
      // 行人从只有一个出口的小径往外走时，队伍退到路口等其离开，原目标保持不变。
      walk(p, path, { kind: 'street', target: side, yielding: true, next: p.job });
    } else if (together) {
      // 两位同行者在岔路相向时，先让出前方通道，再从让行点接入同伴已经选定的前进方向。
      const toward = [q.leg?.target, ...q.route].filter(Boolean);
      const at = toward.findIndex(
        (v) => distance(v, side) < 3.7 && distance(v, q) > 0.68 && city.grid.clear(side, v),
      );
      const tail =
        at >= 0 && distance(p.job.target, q.job.target) < 0.1
          ? toward.slice(at)
          : city.grid.route(side, p.job.target);
      if (!tail) return false;
      walk(p, [...path, ...tail], p.job);
    } else walk(p, path, { kind: 'stroll', target: side, yielding: true });
    return true;
  }
  // 桥头可能只能单列通行。若最近的出口拥堵，应沿仍能通过的通道去另一端停靠。
  function accessibleStop(p, others) {
    const city = cityWalking(),
      busy = others.filter((q) => q !== p && !q.hidden);
    // 沿整条疏散路线给迎面而来的行人留出通行空间。
    const avoid = (x, z) => busy.some((q) => Math.hypot(x - q.x, z - q.z) < 0.436);
    const side = city.grid.refuge(
      p,
      13.2,
      (v) => safeToPause(v) && busy.every((q) => distance(v, q) > 0.5),
      avoid,
    );
    if (!side) return false;
    const path = clearFirstStep(city.grid, p, city.grid.route(p, side, avoid, 9200), busy, 0.427);
    if (!path?.length) return false;
    walk(p, path, { kind: 'street', target: side });
    return true;
  }
  // 老街的两个桥口带直角转弯。靠得太近时要先让出转身半径，再请岸上的同伴移开。
  function openCorner(p, q, others) {
    if (p.job.next || safeToPause(p)) return false;
    const city = cityWalking(),
      busy = others.filter((o) => o !== p && !o.hidden);
    // 退半步转身时也要避开身后正在排队的人。
    const avoid = (x, z) => busy.some((o) => Math.hypot(x - o.x, z - o.z) < 0.43);
    const step = city.grid.refuge(p, 1.375, (v) => distance(v, q) > 0.943, avoid);
    const path = step && clearFirstStep(city.grid, p, city.grid.route(p, step, avoid, 800), busy, 0.427);
    if (!path?.length) return false;
    walk(p, path, { kind: 'street', target: step, yielding: true, waitFor: q.id, next: p.job });
    return true;
  }
  // 安全停下时，已上岸的人如果堵住同伴出口，向路旁再让一步而非卡在桥头。
  function yieldAtStop(p, q, others, visited = new Set([p])) {
    visited.add(q);
    const city = cityWalking(),
      busy = others.filter((o) => o !== q && !o.hidden);
    // 每向旁边让一步都要重新核对当前的可见行人。
    const avoid = (x, z) => busy.some((o) => Math.hypot(o.x - x, o.z - z) < 0.434);
    // 某些路肩只有约半米深，先沿同一方向给后方角色腾出一个落脚点。
    const side =
      city.grid.refuge(
        q,
        4.7,
        (v) => safeToPause(v) && distance(q, v) > 0.56 && distance(v, p) > 0.867 && clearOfPath(v, p, 0.518),
        avoid,
      ) ?? city.grid.refuge(q, 2, (v) => safeToPause(v) && distance(v, p) > distance(q, p) + 0.063, avoid);
    const path = side && clearFirstStep(city.grid, q, city.grid.route(q, side, avoid, 3800), busy, 0.427);
    if (path?.length) {
      walk(q, path, { kind: 'street', target: side, yielding: true });
      return true;
    }
    // 队首可能紧贴第二位已停下的朋友。按相邻关系依次让行，不能只挪动最后一个堵在桥口的人。
    return busy.some(
      (v) =>
        !visited.has(v) && v.mode === 'wait' && distance(q, v) < 0.82 && yieldAtStop(q, v, others, visited),
    );
  }
  // 游乐园等单行尽头，队伍要走到门口，路人在门侧仅需挪出一人的宽度，不能再沿唯一的通道迎面返回。
  function yieldEntrance(p, q, others, city) {
    const goal = state.journey.goal;
    if (
      !goal ||
      !state.journey.entry ||
      !state.party.includes(p) ||
      !state.walkers.includes(q) ||
      distance(p, goal) > 1.14 ||
      distance(q, goal) > 0.775
    )
      return false;
    // 当另一侧是封闭路肩，站在门内侧的成员按普通队列相同的净宽先过门，不从墙后隔空转场。
    if (distance(p, goal) < doorwayReach && safeToPause(p) && city.grid.clear(p, goal)) {
      phase(p, 'away');
      p.hidden = true;
      return true;
    }
    // 两人已经互相让过路时，队首先结束原来的临时绕行，按剩余进门路线为行人留出侧面空间。
    if (p.job.next) {
      if (!p.job.yielding || p.job.next.kind !== 'street') return false;
      const entrance = city.grid.route(p, goal);
      if (!entrance?.length) return false;
      walk(p, entrance, p.job.next);
    }
    const nearby = others.filter((o) => o !== q && !o.hidden && distance(q, o) < 2.54);
    // 在同一段步道上找最近的空地，连同最后一位伙伴的路线一起检查，不能后退到车道或贴着栏杆穿行。
    const side = city.grid.nearest(q, 1.54, (v) => {
      const t = city.terrain(v.x, v.z);
      return (
        t &&
        !t.passage &&
        !t.cross &&
        distance(v, q) > 0.073 &&
        distance(v, goal) > 0.436 &&
        nearby.every((o) => clearOfPath(v, o, 0.435)) &&
        city.grid.clear(q, v)
      );
    });
    if (!side) return false;
    const route = clearFirstStep(city.grid, q, [side], nearby, 0.427);
    if (!route?.length) return false;
    walk(q, route, { kind: 'stroll', target: side, yielding: true });
    return true;
  }
  // 在邻居占用的宽阔区域绕行；窄桥和过街处保持排队，不踏入车道或水面。
  function reroute(p, others) {
    const city = cityWalking(),
      q = others.find((o) => o.id === p.blocker);
    if (!q || q.hidden || p.step) return;
    if (q.job?.yielding && q.mode === 'walk' && q.blocked < 0.853) return;
    if (yieldEntrance(p, q, others, city)) return;
    // 普通落点若恰在斑马线出口，也要给仍在过街的人腾位，不能停在机动车道里。
    const blockedExit = !state.journey.entry && q.mode === 'wait' && !safeToPause(p);
    if ((state.journey.stopping || blockedExit) && state.party.includes(p)) {
      if (safeToPause(p) && !p.job.yielding) {
        phase(p, 'wait');
        return;
      }
      if (q.mode === 'wait' && yieldAtStop(p, q, others)) return;
      // 若前面的两人已站满整段路肩，队尾可以先向桥的另一端退让，让夹在中间的人也有出口。
      if ((q.mode === 'wait' || q.blocked > 0.68) && accessibleStop(p, others)) return;
      if (q.mode === 'wait' && openCorner(p, q, others)) return;
    }
    const dest = p.job.target;
    if (q.mode === 'idle' && state.walkers.includes(q) && makeWay(q, p, others)) return;
    if (
      state.party.includes(p) &&
      state.walkers.includes(q) &&
      p.blocked > 2.45 &&
      !p.job.next &&
      makeWay(p, q, others)
    )
      return;
    if (p.job.kind === 'stroll' && (state.party.includes(q) || q.job?.yielding)) {
      if (makeWay(p, q, others)) return;
      if (q.mode === 'wait') {
        phase(p, 'idle', 0.57);
        return;
      }
    }
    // 从桥两端同时靠近目标时，已在桥心的同伴留在原位，后面的队员依次站好。
    const target = state.journey.goal;
    if (
      !state.journey.entry &&
      target &&
      state.party.includes(p) &&
      state.party.includes(q) &&
      city.terrain(target.x, target.z)?.passage &&
      distance(p, target) < 0.337
    ) {
      phase(p, 'wait');
      return;
    }
    const near = distance(p, dest);
    if (
      !p.job.next &&
      p.job.kind === 'street' &&
      safeToPause(p) &&
      ((q.job?.kind === 'street' && near < doorwayReach && near <= distance(q, dest)) ||
        (!state.journey.entry && near < 0.47 && state.walkers.includes(q)))
    ) {
      if (state.journey.entry) {
        phase(p, 'away');
        p.hidden = true;
      } else phase(p, 'wait');
      return;
    }
    // 同队按实际位置排队。前方的人正在前进时，后方保持原路线，不在窄桥上反复折返。
    if (p.job.kind === 'street' && q.job?.kind === 'street' && q.mode === 'walk') {
      if (!q.blocker || (q.blocked < 0.48 && q.blocker !== p.id)) return;
      // 传递斑马线前的停车原因。队尾不为躲避正在等车的队首，多绕一个街区。
      let next = q;
      for (let i = 0; i < state.party.length && next !== p; i++) {
        if (!next.blocker) return;
        next = others.find((other) => other.id === next.blocker);
        if (!next || next.job?.kind !== 'street') break;
      }
      // 对向相遇先验证外侧第一步，仍有可走的原路线就不必重新搜索整片街区。
      if (q.blocker === p.id) {
        const path = [p.leg?.target, ...p.route].filter(Boolean);
        const nearby = others.filter((o) => o !== p && !o.hidden && o.mode !== 'away');
        const local = clearFirstStep(city.grid, p, path, nearby, 0.428);
        if (local && local !== path) {
          walk(p, local, p.job);
          return;
        }
      }
      if (q.blocker === p.id && others.indexOf(p) > others.indexOf(q) && makeWay(p, q, others)) return;
    }
    if (others.indexOf(p) < others.indexOf(q) && q.mode === 'walk' && p.blocked < 3.6) return;
    if (
      !p.job.next &&
      !state.journey.entry &&
      p.job.kind === 'street' &&
      q.mode === 'wait' &&
      safeToPause(p) &&
      distance(p, dest) < 1.842
    ) {
      phase(p, 'wait');
      return;
    }
    if (distance(dest, q) < 0.435) {
      if (p.job.kind === 'stroll') phase(p, 'idle', 0.63);
      return;
    }
    const priority = others.indexOf(p) < others.indexOf(q);
    const limit = Math.max(1700, Math.ceil(distance(p, dest) * 960));
    const obstacles = others.filter(
      (o) => o !== p && !o.hidden && distance(o, p) < 1.55 && distance(o, dest) > 0.48,
    );
    // 优先避开近处的真实站位，不把远处散步者当成永久路障。
    const blocked = (x, z) => obstacles.some((o) => Math.hypot(x - o.x, z - o.z) < 0.469);
    const route = clearFirstStep(city.grid, p, city.grid.route(p, dest, blocked, limit), obstacles, 0.427);
    if (priority && q.blocked > 0.86 && route && route.length > p.route.length + 4) return;
    if (route) {
      walk(p, route, p.job);
      return;
    }
    if (p.id !== hero && q.mode === 'walk' && q.blocker === p.id) {
      // 只接受一步能退到的点，搜索本身也必须有界。尽头无路时不能为一次侧身扫描整座城市。
      const retreat = city.grid.nearest(p, 1.83, (v) => {
        const span = distance(v, p);
        if (span <= 0.57 || span >= 1.83 || distance(v, q) <= 0.847) return false;
        const ground = city.terrain(v.x, v.z);
        return ground && !ground.cross && others.every((o) => distance(o, v) > 0.46) && city.grid.clear(p, v);
      });
      if (retreat) {
        retreat.y = city.height(retreat.x, retreat.z);
        const tail = city.grid.route(retreat, dest);
        if (tail) walk(p, [retreat, ...tail], p.job);
      }
    }
  }
  // 来往的人物共享同一条细分路线。行至拐角减速转向，按步行距离而不是帧数计时。
  function march(p, others, dt, away, passerby) {
    const city = cityWalking();
    p.time += dt;
    if (p.mode === 'idle' && passerby && p.time > p.until) {
      // 让行结束后继续通勤，不能把上班途中短暂停下的邻居重新派去游园。
      const workplace = shifts?.commute(p.id);
      if (workplace) {
        goToWork(p, workplace);
        return;
      }
      const destination = state.journey.goal;
      // 行人只在宽阔位置驻足看风景，过街或上桥时持续前行。
      const goal = city.resolve(
        point(...stops[Math.floor(random() * stops.length)]),
        (v, t) =>
          scenicStop(city, v, t) &&
          distance(v, p) > 1.183 &&
          (!destination || distance(destination, v) > 1.028) &&
          others.every((o) => distance(o, v) > 0.547),
      );
      const route = city.grid.route(p, goal);
      if (route && !reserved(route, p)) walk(p, route, { kind: 'stroll', target: goal });
      else phase(p, 'idle', 0.343 + random() * 0.61);
    }
    if (p.mode !== 'walk') return;
    if (p.hidden) {
      if (p.delay > 0) {
        p.delay = Math.max(0, p.delay - dt);
        return;
      }
      if (others.some((q) => q !== p && !q.hidden && distance(p, q) < 0.468)) return;
      p.hidden = false;
    }
    // 自由探索允许伙伴先到。桥上不能叠站在同一个中心点，队伍从先到者旁边按次序停下。
    if (
      !passerby &&
      !p.job.next &&
      !p.job.yielding &&
      !state.journey.entry &&
      distance(p, p.job.target) < (p.id === hero ? 0.705 : 1.81) &&
      safeToPause(p) &&
      state.party.some((q) => q.mode === 'wait' && distance(p, q) < 0.538)
    ) {
      phase(p, 'wait');
      return;
    }
    const speed = passerby ? 0.553 : state.party.length > 1 ? 0.672 : 0.628;
    const finished = advanceWalk(p, dt, {
      speed,
      ground: city.height,
      stride: 0.277,
      turnSpeed: 11,
      // 先判断车流放行，再检查人员净距。
      space: (who, x, z, h) => (!away && waitForCar(who, x, z)) || occupied(who, others, x, z, h, 0.427),
    });
    if (finished) {
      if (passerby) {
        if (p.job.commute) {
          phase(p, 'away');
          p.hidden = true;
          return;
        }
        phase(p, 'idle', (p.job.yielding ? 5.14 : 2.23) + random() * 5.07);
        return;
      }
      if (p.job.next) {
        const job = p.job.next;
        const waiting = p.job.waitFor && others.find((v) => v.id === p.job.waitFor && v.mode === 'wait');
        if (waiting) yieldAtStop(p, waiting, others);
        walk(p, city.grid.route(p, job.target), job, 1.76);
        return;
      }
      if (state.journey.entry) {
        phase(p, 'away');
        p.hidden = true;
      } else phase(p, 'wait');
    } else if (p.blocked > 0.796 && Math.floor(p.blocked * 2) !== Math.floor((p.blocked - dt) * 2))
      reroute(p, others);
  }
  // 等整队到门口再换场景。取消旧目标时没有挂起的计时回调可误触发进店。
  function advance(dt, away) {
    if (state.place !== 'map') {
      shop.advance(dt);
      return;
    }
    const j = state.journey;
    j.elapsed += dt;
    const everyone = [...state.party, ...state.walkers];
    for (const p of state.party) march(p, everyone, dt, away, false);
    for (const p of state.walkers) march(p, everyone, dt, away, true);
    if (state.walkers.some((p) => p.mode === 'away'))
      state.walkers = state.walkers.filter((p) => p.mode !== 'away');
    if (!j.goal) {
      if (j.stopping) {
        j.elapsed = 0;
        if (state.party.every((p) => p.mode === 'wait' && !p.hidden)) delete j.stopping;
        return;
      }
      if (j.elapsed >= j.wait) explore();
      return;
    }
    if (!state.party.every((p) => p.mode === 'away' || p.mode === 'wait')) return;
    if (!j.entry) {
      state.journey = { ...j, elapsed: 0, wait: 3.41 + random() * 3.066, goal: null };
      event('stop');
      return;
    }
    const entry = j.entry;
    state.walkers = [];
    if (entry === 'home') {
      state.journey = null;
      home.returnHome(state.party.map((p) => p.id));
      event('home');
    } else shop.enter(entry);
  }
  // 离线推算前先恢复旧版的步行路径，不发送到达事件，也不改动原始存档。
  reconnect();
  return {
    outside,
    travel,
    cancelTravel,
    advance,
    crossings,
    scale,
    changeShift,
    site: shop.site,
    // 仅在所有人进电梯并到达大堂后启动自主出行。
    depart: () => outside(true),
  };
}
