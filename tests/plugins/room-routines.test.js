import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaults, entrance } from '../../plugins/room/view/layout.js';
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
import { liftReading, canBoard } from '../../plugins/room/view/life/lift.js';
import { sips, choreStation } from '../../plugins/room/view/life/routines.js';
import { distance, point } from '../../plugins/room/view/life/routes.js';
import { feeling } from '../../plugins/room/view/life/gathering.js';
import { residentVisible } from '../../plugins/room/view/life/residents.js';

// 旧版的空 step 曾给 visible 返回 null。Three.js 只有在严格等于 false 时才会剔除。
test('无界面 · 单层剔除别层人物、上下楼只显示实际所在层、叠层保留全员', () => {
  for (const id of [hero, ...neighbors])
    for (const level of [1, 2, 3]) {
      for (const step of [null, undefined, { flight: Math.min(2, level) }]) {
        const p = { id, level, step };
        for (const shown of [0, 1, 2, 3]) {
          assert.equal(residentVisible(p, true, shown), shown === 0 || shown === level);
          assert.equal(residentVisible(p, false, shown), false);
          assert.equal(residentVisible({ ...p, hidden: true }, true, shown), false);
          assert.equal(residentVisible(p, true, shown, '2'), false);
        }
      }
    }
  const m = room();
  const host = m.state.party[0],
    observed = new Set();
  assert.ok(m.interact('grand'));
  until(m, () => {
    observed.add(host.level);
    assert.deepEqual(
      [1, 2, 3].filter((f) => residentVisible(host, true, f)),
      [host.level],
    );
    return host.mode === 'use';
  });
  assert.deepEqual([...observed], [1, 2, 3]);
});

// 确认住宅真实进门顺序、轿厢开闭及逐层显示。1F 不得覆盖 30 楼的门牌。
test('无界面 · 一至四人从大堂上 30 楼、近门才开、最后一位进厢再下到 1 楼', () => {
  for (let n = 1; n <= 4; n++) {
    const m = room(19 + n),
      s = m.state;
    const all = [hero, ...neighbors.slice(0, n - 1)];
    m.home.returnHome(all);
    const up = new Set(),
      down = new Set();
    let open = false,
      cross = false;
    until(
      m,
      () => {
        const { floor, gap } = liftReading(s);
        up.add(floor);
        if (floor < 30 || (!open && gap < 1)) assert.ok(s.party.every((p) => p.hidden));
        if (gap === 1) open = true;
        if (!cross && s.door) {
          const p = s.party[0];
          assert.ok(!p.hidden && distance(p, point(...entrance.waiting)) < 0.162);
          cross = true;
        }
        if (s.party.some((p) => !p.hidden && Math.abs(p.z - entrance.doorZ) < 0.262 && p.x > 9.5))
          assert.ok(s.door);
        return !s.homecoming;
      },
      30,
      0.034,
    );
    assert.deepEqual(
      [...up],
      Array.from({ length: 30 }, (_, i) => i + 1),
    );
    assert.ok(cross && !s.door && open);
    assert.ok(m.interact('lift'));
    let leaving = false,
      boarded = false;
    until(
      m,
      () => {
        if (s.place !== 'home') return true;
        const { floor, gap } = liftReading(s);
        down.add(floor);
        if (!leaving && s.door) {
          assert.ok(s.party.some((p) => distance(p, point(...entrance.host)) < 0.399));
          leaving = true;
        }
        if (s.party.some((p) => p.job?.kind === 'liftOut' && !p.hidden && p.z < -5.2)) {
          assert.equal(floor, 30);
          assert.equal(gap, 1);
          assert.ok(canBoard(s));
          boarded = true;
        }
        if (floor < 30) assert.ok(!gap && s.party.every((p) => p.hidden));
        return false;
      },
      130,
      0.046,
    );
    assert.ok(leaving && boarded);
    assert.deepEqual(
      [...down],
      Array.from({ length: 30 }, (_, i) => 30 - i),
    );
    assert.equal(s.place, 'map');
    assert.deepEqual(
      s.party.map((p) => p.id),
      all,
    );
  }
});

// 上下行途中、等待开关门、半途读档以及访客铃声都从同一时点恢复。
test('无界面 · 电梯、按铃和出行可以中途重开，朋友不会提前出现或重复进门', () => {
  let m = room(11);
  assert.ok(m.home.visit(neighbors.slice(0, 3)));
  for (const phase of ['pickup', 'in', 'unload', 'seal']) {
    until(m, () => m.state.lift.phase === phase);
    tick(m, 0.27);
    m = reload(m);
    if (phase !== 'seal') assert.ok(m.state.party.slice(1).every((p) => p.hidden));
    assert.equal(m.state.door, false);
  }
  until(m, () => m.state.visit.stage === 'stay');
  assert.ok(m.home.leave(true));
  for (const phase of ['board', 'close', 'down', 'lobby']) {
    until(m, () => m.state.lift.phase === phase, 130);
    tick(m, 0.31);
    m = reload(m);
  }
  until(m, () => m.state.place === 'map');
  assert.equal(m.state.party.length, 4);
});

test('无界面 · 五个杯子分别随轻抿减少，连点、起身、重开不会回满，低液位可以续杯', () => {
  assert.equal(sips(0), 0);
  assert.equal(sips(1), 0);
  assert.ok(Math.abs(sips(1.73) - 0.52) < 0.09);
  for (const id of ['tea', 'console', 'deckTea', 'gardenTable', 'skyTea']) {
    let m = room(),
      start = { ...m.state.drinks };
    assert.ok(m.interact(id));
    until(m, () => m.state.party[0].mode === 'use');
    const full = m.state.drinks[id];
    assert.ok(full > 0.45 && full < 0.9, id);
    tick(m, 0.75);
    assert.equal(m.state.drinks[id], full);
    tick(m, 1.55);
    assert.ok(Math.abs(m.state.drinks[id] - full + 0.174) < 0.00001, id);
    assert.ok(m.interact(id));
    m = reload(m);
    tick(m, 0.47);
    assert.ok(Math.abs(m.state.drinks[id] - full + 0.174) < 0.00001);
    for (const [other, value] of Object.entries(start))
      if (other !== id) assert.equal(m.state.drinks[other], value);
    until(m, () => m.state.party[0].mode === 'idle', 28);
    assert.equal(m.state.drinks[id], 0);
    m = reload(m);
    assert.ok(m.interact(id));
    until(m, () => m.state.party[0].mode === 'enter' && m.state.party[0].phase >= 0.36);
    assert.ok(m.state.drinks[id] > 0.21 && m.state.drinks[id] < 0.73);
    until(m, () => m.state.party[0].mode === 'use');
    assert.equal(m.state.drinks[id], 0.81);
  }
});

// 选中旧存档里的洗衣机不会在洗好前偷跑。每个状态都做一次真正的序列化和重读。
test('无界面 · 运动后才有换洗需求，洗好、取出、晾晒、晾干、收回、放入主卧衣柜', () => {
  let m = room(72);
  assert.equal(choreStation(m.state), null);
  for (const id of ['washer', 'wardrobe', 'clothesline']) {
    assert.ok(m.interact(id));
    until(m, () => m.state.party[0].mode === 'use' && m.state.party[0].site === id);
    assert.equal(m.state.party[0].chore, undefined);
    assert.equal(m.state.laundry.stage, 'clean');
  }
  for (const id of ['runner', 'shower']) {
    m.interact(id);
    until(m, () => m.state.party[0].site === id && m.state.party[0].mode === 'use');
    tick(m, 5);
    m.home.cancelActivity();
    until(m, () => m.state.party[0].mode === 'idle');
  }
  assert.equal(choreStation(m.state), 'washer');
  const history = [];
  for (const name of ['wash', 'wet', 'basket', 'drying', 'dry', 'folded', 'clean']) {
    until(m, () => m.state.laundry.stage === name, 210);
    const l = m.state.laundry;
    history.push([name, m.state.clock]);
    if (name === 'wash' || name === 'drying') {
      assert.equal(choreStation(m.state), null);
      assert.ok(l.until - m.state.clock >= 31.9);
      if (name === 'wash') {
        assert.equal(l.wear, 0);
        // 另一次淋浴留下的新衣物不能被正在洗的这一批抵消。
        m.interact('shower');
        until(m, () => m.state.party[0].site === 'shower' && m.state.party[0].mode === 'use');
        tick(m, 5);
        m.interact('seatC');
        until(m, () => m.state.party[0].site === 'seatC' && m.state.party[0].mode === 'use');
        assert.equal(l.wear, 1);
        while (m.state.clock < l.until - 0.05) {
          m.interact('seatC');
          tick(m, Math.min(0.25, l.until - m.state.clock));
        }
      }
      if (name === 'drying') {
        m.interact('clothesline');
        until(m, () => m.state.party[0].mode === 'use' && !m.state.party[0].chore);
        assert.equal(l.stage, 'drying');
        // 晾晒期间安排就餐，避免随机锻炼产生下一批需要清洗的衣服。
        while (m.state.clock < l.until - 0.05) {
          if (m.state.party[0].site !== 'seatC' || m.state.party[0].time > 6) m.interact('seatC');
          tick(m, Math.min(0.166, l.until - m.state.clock));
        }
      }
    }
    if (name === 'folded') assert.equal(choreStation(m.state), 'wardrobe');
    m = reload(m);
  }
  assert.ok(history[1][1] - history[0][1] >= 31.95 && history[4][1] - history[3][1] >= 73.95);
  // 主卧整理完上一批，未凑够下一批的换洗需求仍在。
  assert.equal(m.state.laundry.wear, 1);
  assert.equal(choreStation(m.state), null);
});

// 双方真实就座、轮流聊天和回应。强制中途换楼后不得继续隔层对话。
test('无界面 · 四人围坐轮流交谈，转头和回应随动作，玩家改道优先', () => {
  let m = room(17);
  assert.ok(m.home.visit(neighbors.slice(0, 3)));
  until(m, () => m.state.visit.talk && m.state.party.every((p) => p.mode === 'use'));
  tick(m, 0.69);
  const seats = m.state.party.map((p) => m.find(p.site).slot);
  assert.equal(new Set(seats).size, 4);
  assert.ok(seats.every((x) => /^seat[A-D]$/.test(x)));
  m = reload(m);
  const host = m.state.party[0],
    v = m.state.visit,
    friend = m.state.party.find((p) => p.id === v.talk.friend);
  assert.equal(feeling(m.state, host, m.find(host.site)).icon, 'chat');
  assert.ok(feeling(m.state, friend, m.find(friend.site)).listen);
  tick(m, 2.11);
  assert.equal(feeling(m.state, friend, m.find(friend.site)).icon, 'yum');
  assert.ok(feeling(m.state, friend, m.find(friend.site)).reply);
  until(m, () => v.turn === 2);
  assert.notEqual(v.talk.friend, friend.id);
  assert.equal(v.talk.guestFirst, true);
  m.interact('runner');
  tick(m);
  assert.ok(!v.talk);
  until(m, () => host.site === 'runner' && host.mode === 'use');
  assert.ok(m.state.party.slice(1).every((p) => !p.chore));
  assert.equal(host.level, 2);
});

// 首次餐桌、再次客厅、第三次露台。主客分配不同座位，至少完成一轮交谈和回应。
test('无界面 · 一至三位邻居都能在三种聚会中到位，不替主人收衣', () => {
  for (const meeting of [0, 1, 2])
    for (let size = 1; size <= 3; size++) {
      const m = room(160 + size),
        s = m.state;
      s.meetings = meeting;
      assert.ok(m.home.visit(neighbors.slice(0, size)));
      until(m, () => s.party.every((p) => p.mode === 'use') && s.visit?.turn >= 1, 90, 0.162);
      assert.equal(s.meetings, (meeting + 1) % 3);
      assert.equal(s.party[0].site, ['seatB', 'sofa', 'outB'][meeting]);
      assert.equal(new Set(s.party.map((p) => m.find(p.site).slot)).size, s.party.length);
      // 将一批晾好的衣服留在架上。主人忙于别的事情时，客人不能去碰衣架。
      s.laundry = { stage: 'dry', wear: 0, until: s.clock - 1 };
      m.interact('desk');
      for (let i = 0; i < 140; i++) {
        tick(m, 0.2);
        assert.ok(
          s.party
            .slice(1)
            .every(
              (p) => !p.chore && !p.carry && !['washer', 'clothesline', 'wardrobe'].includes(p.job?.site),
            ),
        );
        assert.equal(s.laundry.stage, 'dry');
      }
    }
});

// 旧版可能在离场时刚存下门口的行走坐标。不能在开门前跳到地图或丢掉队伍。
test('无界面 · 兼容旧档电梯前终点和没有茶杯、洗衣记录的旧存档', () => {
  const m = room();
  m.interact('lift');
  until(m, () => m.state.party[0].job?.kind === 'liftOut' && m.state.party[0].z < -2.21);
  const saved = m.snapshot();
  delete saved.drinks;
  delete saved.laundry;
  delete saved.lift;
  saved.party[0].route = saved.party[0].route.filter((p) => p.z > -5);
  const restored = simulation(layout, saved, { now: saved.updated, excursions });
  until(restored, () => restored.state.party[0].z < -5.53);
  assert.equal(restored.state.place, 'home');
  assert.equal(liftReading(restored.state).gap, 1);
  until(restored, () => restored.state.place === 'map');
  assert.equal(liftReading(restored.state).floor, 1);
  assert.equal(restored.state.laundry.stage, 'clean');
  assert.equal(Object.keys(restored.state.drinks).length, 5);
});

test('无界面 · 损坏的工序、杯量、电梯时钟和对话身份不会覆盖旧存档', () => {
  const s = room().snapshot();
  for (const broken of [
    { laundry: { stage: 'stale', until: 2, wear: 0 } },
    { drinks: { tea: 3.5 } },
    { drinks: { unknown: 0.5 } },
    { doorReady: Infinity },
    { lift: { phase: 'up', from: 0, to: 30, at: 0 } },
    { meetings: 5 },
    { visit: { stage: 'stay', time: 0, duration: 30, talk: { friend: 'ghost', at: 1, guestFirst: true } } },
  ]) {
    const saved = { ...s, ...broken };
    const original = structuredClone(saved);
    assert.throws(() => simulation(layout, saved, { now: s.updated, excursions }), /生活存档/);
    assert.deepEqual(original, saved);
  }
});

// 验证真正的蒙皮表情。自然眨眼仍由原来的生活时钟决定，走路或切换动作后表情不会残留。
test('无界面 · 九人的笑眼和惊喜随情绪复位，睡眠与自然眨眼的权重不越界', async () => {
  const T = await import('../../plugins/room/view/vendor/three.module.min.js');
  const { modelFor } = await import('../../plugins/room/view/life/roster.js');
  const { characterRig } = await import('../../plugins/room/view/life/rig.js');
  const { blinkAt } = await import('../../plugins/room/view/life/blink.js');
  for (const id of [hero, ...neighbors]) {
    const actor = (await modelFor(id)).createActor(T, { height: 1.25, detail: 0.445 });
    const rig = characterRig(actor);
    try {
      const mesh = actor.model.getObjectByName('Eyes');
      const { Blink, Crescent, Wonder } = mesh.morphTargetDictionary;
      for (const name of ['happy', 'love', 'yum', 'excited', 'think', null]) {
        const mood = name ? { icon: name, age: 0.651, strength: 1 } : null;
        for (const time of [0, 2.5, 3.2, 4.5, 9.1]) {
          rig.sample(name ? 'Idle' : 'Walk', 0.24);
          rig.expression(id, time, mood);
          const w = mesh.morphTargetInfluences;
          assert.equal(w[Blink], blinkAt(id, time));
          assert.ok(w.every(Number.isFinite) && w[Blink] + w[Crescent] + w[Wonder] <= 1.000001);
          if (!time) {
            assert.equal(w[Crescent] > 0.92, ['happy', 'love', 'yum'].includes(name));
            assert.equal(w[Wonder] > 0.31, ['think', 'excited'].includes(name));
          }
        }
      }
      rig.rest(1);
      rig.expression(id, 3.1, { icon: 'love', age: 0.71, strength: 1 });
      assert.equal(mesh.morphTargetInfluences[Blink], 1);
      assert.equal(mesh.morphTargetInfluences[Crescent], 0);
    } finally {
      rig.dispose();
    }
  }
});

// 四人来回进厢，开门和合门期间都要能看见人，不能在门还开着的时候先消失，也不能悬在其他楼层。
test('无界面 · 轿厢内一至四人分排站立，门缝收合后才隐藏，二楼不显示乘客', () => {
  for (let count = 1; count <= 4; count++) {
    const sim = room(81),
      s = sim.state;
    sim.home.returnHome([hero, ...neighbors.slice(0, count - 1)]);
    for (const arriving of [true, false]) {
      if (!arriving) assert.ok(sim.interact('lift'));
      let sawAll = false;
      until(
        sim,
        () => {
          if (s.place !== 'home') return !arriving;
          const reading = liftReading(s);
          const riders = s.party.filter((p) => p.z < -5.67 && p.x > 9.6);
          for (const p of riders) {
            assert.equal(residentVisible(p, true, 1, undefined, reading), reading.gap > 0);
            assert.equal(residentVisible(p, true, 2, undefined, reading), false);
            assert.equal(residentVisible(p, false, 0, undefined, reading), false);
            if (reading.gap > 0)
              for (const other of riders) if (other !== p) assert.ok(distance(p, other) > 0.71);
          }
          if (riders.length === count && reading.gap > 0 && reading.gap < 1) sawAll = true;
          return arriving && !s.homecoming;
        },
        150,
        0.045,
      );
      assert.equal(sawAll, true);
    }
  }
});

// 真实存档的两条相向路线。一人刚用完玄关柜准备上楼，另一人要去伞架。
test('无界面 · 玄关内迎面相遇会侧身，两位来客都能按原指令继续行动', () => {
  const sim = room(48),
    s = sim.state;
  const a = person(neighbors[2], point(9.928, 0.918)),
    b = person(neighbors[0], point(9.29, 0.79));
  s.party[0].until = 99;
  s.party.push(a, b);
  s.visit = { stage: 'stay', time: 0, duration: 144 };
  const route = sim.nav.route(point(9.35, 0.725), sim.find('gardenSofa').access);
  walk(a, [point(9.35, 0.725), ...route], { kind: 'activity', site: 'gardenSofa', shared: true });
  walk(b, [point(9.5, 0.8), point(9.8, 1.1), sim.find('umbrella').access], {
    kind: 'activity',
    site: 'umbrella',
  });
  let reached = false;
  until(
    sim,
    () => {
      assert.ok(a.blocked < 5 && b.blocked < 5);
      if (b.site === 'umbrella') reached = true;
      return reached && a.site === 'gardenSofa';
    },
    52,
  );
});
