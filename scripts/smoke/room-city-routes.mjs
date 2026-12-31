import assert from 'node:assert/strict';
import { trafficFlow } from '../../plugins/room/view/traffic.js';
import { cityWalking, doorway } from '../../plugins/room/view/life/town.js';
import { excursions } from '../../plugins/room/view/life/excursions.js';
import { hero, neighbors } from '../../plugins/room/view/life/roster.js';
import { distance } from '../../plugins/room/view/life/routes.js';
import { random } from '../../plugins/room/view/materials.js';
import { destinations } from '../../plugins/room/view/urban-plan.js';
import { labels } from '../../plugins/room/view/labels.js';

// 独立无界面长程检查。只推进本地时间步，没有窗口、网络、声音或存档写入。
const city = cityWalking(),
  ids = Object.keys(city.doors);
const [mode = 'pairs', start = '0', end = String(ids.length)] = process.argv.slice(2);
assert.ok(['pairs', 'traffic', 'slow', 'entrances', 'traffic-from'].includes(mode));
// 按起点拆分跨区车流验收，单次只跑该地到其他所有入口，便于按四分钟时限逐项留证和定位。
if (mode === 'traffic-from') assert.ok(ids.includes(start), '需要提供有效的出发地点编号');
const names = labels('zh-CN');
const flow = ['traffic', 'slow', 'traffic-from'].includes(mode) ? trafficFlow(city.network, city.plan) : null;
const summary = {
  mode,
  vehicles: flow?.cars.length ?? 0,
  trips: 0,
  seconds: 0,
  minPerson: Infinity,
  minCar: Infinity,
  waiting: 0,
};
const failures = [];

// 从当前站立点累加实际路线的折线长度。计时上限随路程调整，避免小段卡住仍被长途时限掩盖。
function length(p) {
  return p.route.reduce((s, q, i) => s + distance(q, p.route[i - 1] ?? p), 0);
}

// 按车身的局部纵横轴计算净距。不能只看中心点或只看斑马线内的队首。
function vehicleGap(p, car) {
  const dx = p.x - car.x,
    dz = p.z - car.z;
  if (Math.abs(dx) > 1.7 || Math.abs(dz) > 1.7) return Infinity;
  const cos = Math.cos(car.yaw),
    sin = Math.sin(car.yaw);
  const a = Math.abs(dx * cos - dz * sin) - car.half;
  const b = Math.abs(dx * sin + dz * cos) - 0.188;
  return Math.hypot(Math.max(0, a), Math.max(0, b));
}

// 每条路线使用可重放的种子。车流跨行程连续推进，不能在堵车后重置路口。
function journey(origin, dest, count, seed) {
  const party = [hero, ...neighbors.slice(0, count - 1)].map((id) => ({ id }));
  const state = { place: origin, party };
  const town = excursions(state, {
    random: random(seed),
    // 回家事件是地图段的终点，住宅内通行在主屋专组验证。
    home: {
      // 完成住宅入门时结束街区的计时。
      returnHome() {
        state.place = 'home';
      },
    },
    // 独立路线检查无须向界面派发提示。
    event() {},
  });
  town.outside();
  const record = { origin, dest, count, seed, seconds: 0, blocked: 0, people: Infinity, vehicles: Infinity };
  try {
    assert.ok(town.travel(dest), '无法寻路');
    const route = length(state.party[0]);
    const dt = mode === 'slow' ? 0.0833 : flow ? 1 / 30 : 0.094;
    const deadline = route * 1.85 + (flow ? 62 : 38);
    while (state.place === 'map' && record.seconds < deadline) {
      if (flow) flow.advance(dt, town.crossings());
      // 前台与住宅生活使用相同的碰撞细分时间步，离线模式仍按全部路程推进。
      const parts = flow ? Math.ceil(dt * 45) : 1;
      for (let k = 0; k < parts && state.place === 'map'; k++) town.advance(dt / parts, !flow);
      record.seconds += dt;
      if (state.place !== 'map') break;
      const crowd = [...state.party, ...state.walkers].filter((p) => !p.hidden);
      for (const [j, p] of crowd.entries()) {
        if (state.party.includes(p)) record.blocked = Math.max(record.blocked, p.blocked);
        assert.ok(city.terrain(p.x, p.z), '人物离开可走地面 ' + p.id);
        for (let k = 0; k < j; k++) record.people = Math.min(record.people, distance(p, crowd[k]));
        assert.ok(record.people > 0.414, '人物站位重叠');
        if (flow)
          for (const car of flow.cars) {
            const gap = vehicleGap(p, car);
            if (gap < record.vehicles) {
              record.vehicles = gap;
              if (gap <= 0.123)
                throw Error(
                  '车辆过近 ' + JSON.stringify([p.id, p.x, p.z, car.lane.id, car.travel, car.x, car.z]),
                );
            }
          }
      }
      assert.ok(record.blocked < (flow ? 32 : 16), '队伍阻塞');
    }
    assert.equal(state.place, dest, '绕远、停滞或误入其他场所');
    assert.ok(record.seconds >= route / 0.672 - 0.16, '中途跳过步行');
  } catch (error) {
    failures.push({ origin, dest, count, seed, reason: error.message });
    console.warn(
      '异常',
      JSON.stringify(record),
      error.message,
      JSON.stringify([...state.party, ...state.walkers].map((p) => [p.id, p.x, p.z, p.mode, p.blocker])),
    );
  }
  summary.trips++;
  summary.seconds += record.seconds;
  summary.minPerson = Math.min(summary.minPerson, record.people);
  summary.minCar = Math.min(summary.minCar, record.vehicles);
  summary.waiting = Math.max(summary.waiting, record.blocked);
  if (flow) console.log('步行', JSON.stringify(record));
}

// 输出带朝向的真实地块和门口坐标，并独立检查寻路格点没有落在其他地块上。
function entrance(id) {
  const { x, z, yaw, w, d } = destinations[id],
    target = city.doors[id],
    p = doorway(id);
  assert.ok(city.grid.valid(target) && distance(p, target) < 0.08);
  assert.ok(city.clearOfLots(target.x, target.z));
  console.log(
    JSON.stringify({
      id,
      name: id === 'home' ? names.tower : names[id],
      x,
      z,
      yaw,
      w,
      d,
      door: [target.x, target.z],
      offset: distance(p, target),
    }),
  );
}

if (mode === 'entrances') {
  for (const id of ids) entrance(id);
} else if (mode === 'traffic' || mode === 'slow') {
  let seed = 1;
  for (const count of [1, 4])
    for (const id of ids.slice(1)) {
      journey('home', id, count, ++seed);
      journey(id, 'home', count, seed);
    }
  assert.equal(summary.trips, 4 * (ids.length - 1));
} else {
  // 与无车流的全排列共用相同的同行队伍和种子，在 24 次连续行程之间不重置车辆或红绿灯。
  const origins = mode === 'traffic-from' ? [start] : ids.slice(Number(start), Number(end));
  assert.ok(origins.length);
  for (const origin of origins) {
    for (const dest of ids) {
      if (dest !== origin) journey(origin, dest, 4, 120 + ids.indexOf(origin) * ids.length + ids.indexOf(dest));
    }
    console.log('已检查', origin, summary.trips, failures.length);
  }
  assert.equal(summary.trips, origins.length * (ids.length - 1));
}
if (summary.trips) console.log('汇总', JSON.stringify(summary));
assert.deepEqual(failures, []);
