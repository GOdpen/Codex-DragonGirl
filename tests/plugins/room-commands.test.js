import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaults } from '../../plugins/room/view/layout.js';
import { hero, neighbors } from '../../plugins/room/view/life/roster.js';
import { excursions } from '../../plugins/room/view/life/excursions.js';
import { simulation } from '../../plugins/room/view/life/simulation.js';
const layout = defaults();
// 所有场景和存档均在 Node 内存中创建，不读取真实用户资料或系统时钟。
function room(seed = 17, now = new Date(2026, 5, 1, 22, 1).getTime(), notify) {
  const m = simulation(layout, null, { seed, now, notify, excursions });
  m.state.outing = m.state.nextVisit = 1e6;
  return m;
}
// 通过现有时钟接口走完整动作，避免手工改动角色坐标后误以为路线可达。
function tick(sim, time = 0.1) {
  sim.advance(sim.state.updated + time * 1000, true);
}
// 以正常的存取编码重开，保证中间状态可以续走。
function reload(sim) {
  const snapshot = JSON.parse(JSON.stringify(sim.snapshot()));
  const next = simulation(layout, snapshot, { now: snapshot.updated, excursions });
  assert.deepEqual(JSON.parse(JSON.stringify(next.snapshot())), snapshot);
  return next;
}
// 等到真实条件满足，超限时报告是哪一步发生阻塞。
function until(sim, condition, seconds = 100, step = 0.05) {
  for (let i = 0; i < seconds / step && !condition(); i++) tick(sim, step);
  assert.ok(
    condition(),
    JSON.stringify([
      sim.state.place,
      sim.state.lift,
      sim.state.party.map((p) => [p.id, p.x, p.z, p.level, p.site, p.mode, p.job?.kind, p.blocker]),
    ]),
  );
}

import { person, walk } from '../../plugins/room/view/life/movement.js';
import { point, distance } from '../../plugins/room/view/life/routes.js';
import { traceStreet } from '../../plugins/room/view/life/trail.js';
import { cityWalking } from '../../plugins/room/view/life/town.js';
import { cameraInput } from '../../plugins/room/view/life/camera-input.js';
import { outings, outingChoices, rememberVisit } from '../../plugins/room/view/life/outings.js';
import { storeStation, shopLife } from '../../plugins/room/view/life/stores.js';
import { outingMotion } from '../../plugins/room/view/life/outing-poses.js';

// 真实键位的方向、互相抵消、斜向移动和失焦恢复一起核对，不向桌面发送事件。
test('无界面 · WASD 和 Q/E 可以同时使用，旋转方向相反，不重复接管视角', () => {
  let turns = [],
    moves = [],
    manual = 0,
    locks = 0;
  const c = cameraInput({
    // 只记录输入系统发给镜头的参数。
    orbit: (amount) => turns.push(amount),
    // 检查平移是否独立。
    move: (...m) => moves.push(m),
    // 自动跟随由界面计时。
    locate: () => locks++,
    // 单次按下只接管一次。
    manual: () => manual++,
  });
  // 合成按键只传递纯对象。
  const key = (code) => ({ code, preventDefault() {} });
  c.press(key('KeyQ'), 0);
  c.frame(50, false, false);
  assert.ok(turns[0] < 0);
  assert.equal(moves.length, 0);
  c.press(key('KeyE'), 50);
  c.press(key('KeyW'), 50);
  c.frame(100, false, false);
  assert.equal(turns.length, 1);
  assert.ok(moves[0][1] === 1 && moves[0][0] === 0);
  c.release(key('KeyQ'), 100);
  c.frame(150, false, false);
  assert.ok(turns.at(-1) > 0 && moves.length === 2);
  c.reset();
  c.frame(160, false, false);
  c.frame(30159, false, false);
  assert.equal(locks, 0);
  c.frame(30160, false, false);
  assert.deepEqual([manual, locks, turns.length, moves.length], [3, 1, 2, 2]);
});

// 住宅中取消不会悬在踏板或穿过门扇。已经进厢便先抵达大堂，不能把隐身的同伴丢掉。
test('无界面 · 右键可撤销上楼、使用家具、走向电梯和已进厢的行程', () => {
  for (const path of ['stairs', 'seat', 'before', 'crossing', 'riding']) {
    let m = room();
    if (path === 'stairs') {
      m.interact('grand');
      until(m, () => m.state.party[0].step?.index === 5);
    } else if (path === 'seat') {
      m.interact('sofa');
      until(m, () => m.state.party[0].mode === 'use');
    } else {
      m.interact('lift');
      if (path === 'before') tick(m, 0.45);
      if (path === 'crossing') until(m, () => m.state.party[0].z < -0.76 && m.state.door);
      if (path === 'riding') until(m, () => m.state.lift?.phase === 'down');
    }
    assert.ok(m.home.cancelActivity());
    m = reload(m);
    const s = m.state;
    if (path === 'riding') {
      until(m, () => s.place === 'map');
      assert.ok(!s.journey.entry && !s.journey.goal);
      tick(m, 2.5);
      assert.equal(s.party[0].mode, 'wait');
    } else {
      const p = s.party[0];
      until(m, () => p.mode === 'idle' && !s.door);
      assert.equal(s.place, 'home');
      if (path === 'stairs') assert.equal(p.level, 2);
      assert.ok(!p.hidden && !p.step && !p.site && !p.job);
      tick(m, 2.9);
      assert.equal(p.mode, 'idle');
      until(m, () => p.mode !== 'idle', 8);
    }
  }
});

// 一组真实队伍。取消测试使用正常的门前站位与随机行人。
function team(seed) {
  const m = room(seed);
  for (const id of neighbors.slice(0, 3)) m.state.party.push(person(id, m.state.party[0]));
  m.town.outside();
  return m;
}

test('无界面 · 桥面、路口、狭窄桥头与跨店门后取消，队员停在人行区再自主出行', () => {
  const city = cityWalking();
  for (const [index, at] of [
    [2, 45],
    [2, 48],
    [2, 49],
    [14, 27],
    [14, 29],
    [14, 30],
    [14, 31],
    [16, 83],
    [0, 22],
  ]) {
    const m = team(3772 + index),
      name = Object.keys(outings)[index];
    assert.ok(m.town.travel(name));
    for (let i = 0; i < at; i++) tick(m, 0.615);
    const s = m.state;
    assert.equal(s.place, 'map');
    assert.ok(
      s.party.some((q) => q.hidden || city.terrain(q.x, q.z)?.cross || city.terrain(q.x, q.z)?.passage),
    );
    assert.ok(m.town.cancelTravel());
    assert.ok(s.journey.stopping && !s.journey.entry && !s.journey.goal);
    until(m, () => !s.journey.stopping, 26, 0.15);
    for (const p of s.party) {
      const t = city.terrain(p.x, p.z);
      assert.ok(!p.hidden && p.mode === 'wait' && t && !t.cross && !t.passage);
    }
    assert.equal(s.party.length, 4);
    tick(m, 4);
    assert.ok(!s.journey.goal);
    tick(m, 1.6);
    assert.ok(s.journey.goal);
  }
});

test('无界面 · 路线取自真实脚步，桥面高度连续，改道立即替换，取消不保留终点', () => {
  const m = team(56),
    city = cityWalking(),
    s = m.state,
    p = s.party[0];
  assert.ok(m.town.travel('cinema'));
  const mark = traceStreet(p, city.height);
  let previous = mark.left(p);
  assert.ok(previous > 15);
  let highest = 0;
  for (const q of mark.samples) {
    assert.ok(Math.abs(q.y - city.height(q.x, q.z) - 0.039) < 0.00005);
    highest = Math.max(highest, q.y);
  }
  assert.ok(highest > 0.145);
  for (let i = 0; i < 25; i++) {
    tick(m, 0.062);
    const next = mark.left(p);
    assert.ok(next <= previous + 0.0001);
    previous = next;
  }
  const original = mark.samples[0];
  assert.ok(m.town.travel('market'));
  const other = traceStreet(p, city.height);
  assert.notEqual(other.samples[0].x, original.x);
  assert.ok(m.town.cancelTravel());
  assert.equal(s.journey.entry, null);
  assert.equal(s.journey.goal, null);
});

// 检查自主探索与手动进店的共同机制。在实际到店前不写入访问历史，私人别墅不会被自动抽到。
test('无界面 · 每一轮完整覆盖 22 个不同的公共地点，店铺活动和手持物都有对应关系', () => {
  const ids = Object.keys(outings);
  assert.equal(ids.length, 22);
  assert.equal(new Set(Object.values(outings).map((x) => x[0])).size, 22);
  const state = { origin: 'home' };
  const seen = new Set();
  for (let i = 0; i < 22; i++) {
    const id = outingChoices(state, () => 0.397)[0];
    assert.ok(!seen.has(id));
    seen.add(id);
    rememberVisit(state, id);
    for (let index = 0; index < 4; index++) {
      const s = storeStation(id, index);
      assert.equal(s.action, outings[id][0]);
      if (['ramen', 'market'].includes(id)) continue;
      assert.equal(s.outing, outings[id][1]);
      for (const t of [0, 0.537, 1.74, 3.58, 28.94]) {
        assert.ok(Object.values(outingMotion(s.action, t)).every(Number.isFinite), id);
      }
    }
  }
  assert.deepEqual(seen, new Set(ids));
  assert.equal(state.visited.length, 1);
  for (const villa of ['guga', 'penguin']) {
    assert.ok(!ids.includes(villa));
    rememberVisit(state, villa);
    assert.equal(state.visited.length, 1);
    assert.equal(storeStation(villa, 0).action, 'watch');
  }
  const first = team(242);
  first.town.travel('music');
  first.town.travel('bank');
  assert.ok(!first.state.visited?.length);
  until(first, () => first.state.place === 'bank', 180, 0.2);
  assert.deepEqual(first.state.visited, ['bank']);
});

// 在手持动作转身后，多个顾客经不同支路同时离开。奶茶店原先在慢帧补算时可能互相挡住。
test('无界面 · 22 个室内外活动地点在低帧率和连续快帧下都能四人进出', () => {
  for (const name of Object.keys(outings))
    for (const dt of [0.019, 0.0222222, 0.051, 0.094, 0.147]) {
      const state = { party: [hero, ...neighbors.slice(0, 3)].map((id) => ({ id })) };
      const local = shopLife(state, {
        // 时间取固定值，改变帧长也应完成同一路线。
        random: () => 0.51,
        // 本地模拟无需通知界面。
        event() {},
        // 实际通过出口后才标记完成。
        outside() {
          state.place = 'map';
        },
      });
      local.enter(name);
      let full = false;
      for (let k = 0; state.place === name && k < 89 / dt; k++) {
        local.advance(dt);
        if (state.party.every((p) => p.mode === 'use')) full = true;
      }
      assert.ok(full && state.place === 'map', name + ' ' + dt);
    }
});

// 旧档中的公园路口站位，前两位刚到人行道，另两位仍在过街。
test('无界面 · 自主落点紧邻斑马线时，先到的队员能腾出车道出口', () => {
  const city = cityWalking();
  for (const step of [0.055, 0.093, 0.17]) {
    const m = team(12372102),
      s = m.state;
    const parked = [
      [7.21, 5.27],
      [7.27, 4.85],
      [7.05, 4.48],
      [7.04, 5.67],
    ];
    s.party.forEach((p, i) => {
      [p.x, p.z] = parked[i];
      p.y = city.height(p.x, p.z);
    });
    assert.ok(city.terrain(s.party[0].x, s.party[0].z).cross);
    assert.ok(m.town.travel(null, { x: 7.03, z: 4.466 }, false));
    until(m, () => !s.journey.goal, 20, step);
    assert.ok(s.party.every((p) => p.mode === 'wait' && !city.terrain(p.x, p.z).cross));
  }
});

// 旧行程里路人可能刚好在游乐园唯一的入口折返。检查四个相遇位置与两种步长，不允许互穿或传送。
test('无界面 · 游乐园尽头有人迎面走来时，路人先让开，队伍依次过门', () => {
  const city = cityWalking();
  const spots = [
    [12.394, -9.799],
    [12.394, -9.69],
    [12.612, -9.69],
    [12.584, -9.697],
  ];
  for (const [x, z] of spots)
    for (const dt of [0.094, 1 / 45]) {
      const m = team(397),
        s = m.state;
      const now = [
        [11.658, -10.228],
        [12.078, -10.122],
        [11.22, -10.338],
        [10.773, -10.449],
      ];
      s.party = s.party.map((p, i) => person(p.id, point(...now[i])));
      const q = person(neighbors[4], point(x, z));
      const path = city.grid.route(q, city.doors.home);
      walk(q, path, { kind: 'stroll', target: path.at(-1) });
      s.walkers = [q];
      assert.ok(m.town.travel('funfair'));
      const crew = [...s.party, q];
      const actual = city.doors.funfair;
      for (let i = 0; i < 13 / dt && s.place === 'map'; i++) {
        m.town.advance(dt, true);
        assert.ok(city.terrain(q.x, q.z));
        for (const p of crew) {
          if (p.hidden) {
            assert.ok(p !== q && distance(p, actual) < 0.4);
            continue;
          }
          for (const other of crew) if (p !== other && !other.hidden) assert.ok(distance(p, other) > 0.414);
        }
      }
      assert.equal(s.place, 'funfair');
      assert.equal(s.party.length, 4);
      assert.ok(distance(q, point(x, z)) > 0.06);
    }
});

// 复现双方先前都在让行、队首的临时终点和路人的前进方向相互交叉的存档。
test('无界面 · 读取已经发生双向避让的门前队列，恢复进门路线并等最后一位到达', () => {
  const city = cityWalking(),
    m = team(429),
    s = m.state;
  const spots = [
    [12.092, -9.983],
    [11.726, -10.211],
    [11.308, -10.316],
    [10.937, -10.538],
  ];
  s.party = s.party.map((p, i) => person(p.id, point(...spots[i])));
  const peer = person(neighbors[3], point(12.503, -9.799));
  const path = city.grid.route(peer, city.doors.central);
  walk(peer, path, { kind: 'stroll', target: path.at(-1) });
  s.walkers = [peer];
  assert.ok(m.town.travel('funfair'));
  const lead = s.party[0],
    side = point(12.503, -9.908);
  walk(lead, city.grid.route(lead, side), { kind: 'street', target: side, yielding: true, next: lead.job });
  const copy = reload(m);
  const old = copy.state.party;
  until(copy, () => copy.state.place !== 'map', 16);
  assert.equal(copy.state.place, 'funfair');
  assert.ok(old.every((p) => p.hidden && distance(p, city.doors.funfair) < 0.4));
  assert.deepEqual(
    copy.state.party.map((p) => p.id),
    old.map((p) => p.id),
  );
});

// 封闭路肩没有可后退的位置，门边的顾客仍要按次序进场，不能在门外反复绕行。
test('无界面 · 两位同行者在封闭路肩遇到逆行者后不会堵住游乐园入口', () => {
  const m = room(754);
  const city = cityWalking(),
    s = m.state;
  m.town.outside();
  s.party = [person(hero, point(12.078, -10.122)), person(neighbors[0], point(11.658, -10.228))];
  const road = person(neighbors[4], point(12.176, -9.69));
  const exit = city.resolve(point(10.724, -10.688));
  walk(road, city.grid.route(road, exit), { kind: 'stroll', target: exit });
  s.walkers = [road];
  assert.ok(m.town.travel('funfair'));
  const line = [...s.party, road];
  for (let i = 0; i < 210 && s.place === 'map'; i++) {
    m.town.advance(0.094, true);
    for (const p of line) {
      if (p.hidden) assert.ok(distance(p, city.doors.funfair) < 0.4);
      else for (const q of line) if (!q.hidden && q !== p) assert.ok(distance(p, q) > 0.414);
    }
  }
  assert.equal(s.place, 'funfair');
  assert.equal(s.party.length, 2);
});
