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

import { person } from '../../plugins/room/view/life/movement.js';
import { shiftPlan, workplaces } from '../../plugins/room/view/life/shifts.js';
import { homeStart } from '../../plugins/room/view/life/home.js';
import { shopLife } from '../../plugins/room/view/life/stores.js';
import { outings } from '../../plugins/room/view/life/outings.js';

// 时间只给模拟器传入，测试不改变系统时区与进程的本地时间。
function at(hour, minute = 0, second = 0) {
  return new Date(2026, 5, 1, hour, minute, second).getTime();
}
const grok = 'grok-girl',
  doubao = 'doubao-girl';
const shifts = [
  [grok, 'ramen', 11, 14],
  [grok, 'ramen', 17, 21],
  [doubao, 'market', 8, 16],
];

test('无界面 · 每分钟核对两家店的固定班次、班前告别、班间休息和自助，不依赖灯光', () => {
  const plan = shiftPlan();
  assert.deepEqual(workplaces, {
    ramen: {
      id: grok,
      periods: [
        [11, 14],
        [17, 21],
      ],
    },
    market: { id: doubao, periods: [[8, 16]] },
  });
  for (const offset of [0, 1440]) {
    for (let t = 0; t < 1440; t++) {
      const min = offset ? 1439 - t : t;
      plan.sync(at(0, min));
      for (const [id, shop] of [
        [grok, 'ramen'],
        [doubao, 'market'],
      ]) {
        const on = shifts.some(([worker, , from, to]) => id === worker && min >= 60 * from && min < 60 * to);
        const soon = shifts.some(
          ([worker, , from]) => id === worker && min >= 60 * from - 5 && min < 60 * from,
        );
        assert.equal(plan.commute(id), soon ? shop : undefined);
        assert.equal(plan.attendant(shop), on ? id : null);
        assert.equal(plan.expected(shop), on || soon ? id : null);
        assert.equal(plan.free(id), !(soon || on));
        assert.equal(plan.busy(id), on);
      }
      assert.equal(plan.attendant('cafe'), null);
      assert.ok(plan.free(neighbors[0]));
    }
  }
});

test('无界面 · 午市只能邀请其余六人，下班后所有邻居重新成为随机访客', () => {
  const seen = new Set(),
    after = new Set();
  for (let i = 0; i < 33; i++) {
    const m = room(29127 * (i + 1), at(12, 0));
    assert.equal(m.home.visit([grok]), false);
    assert.equal(m.home.visit([neighbors[0], doubao]), false);
    assert.ok(m.home.visit());
    assert.ok(m.state.party.length >= 2 && m.state.party.length <= 4);
    for (const p of m.state.party.slice(1)) seen.add(p.id);
    m.town.outside();
    assert.ok(m.state.walkers.every((p) => p.id !== grok && p.id !== doubao));
    const off = room(29127 * (i + 1), at(21, 1));
    off.home.visit();
    for (const p of off.state.party.slice(1)) after.add(p.id);
  }
  assert.deepEqual(seen, new Set(neighbors.filter((id) => id !== grok && id !== doubao)));
  assert.deepEqual(after, new Set(neighbors));
});

test('无界面 · 同一批留客中仅快上班的人挥手、乘电梯离开，整点只在柜台出现', () => {
  for (const [id, shop, hour, end] of shifts) {
    const events = [];
    let m = room(35, at(hour - 1, 53, 40), (name, value) => {
      if (name === 'farewell') events.push(value);
    });
    assert.ok(m.home.visit([id, neighbors[0]]));
    until(m, () => m.state.visit?.stage === 'stay');
    until(m, () => m.shifts.commute(id) === shop);
    assert.deepEqual(events, [id]);
    assert.equal(m.shifts.attendant(shop), null);
    assert.equal(m.shifts.expected(shop), id);
    m = reload(m);
    until(m, () => m.state.party.some((q) => q.id === id && q.job?.shift && q.mode === 'greeting'));
    until(m, () => m.state.party.some((q) => q.id === id && q.job?.kind === 'liftOut'));
    assert.ok(m.state.party.some((q) => q.id === neighbors[0]));
    until(m, () => !m.state.party.some((q) => q.id === id));
    assert.ok(m.state.updated < at(hour));
    assert.equal(m.shifts.free(id), false);
    m.advance(at(hour), false);
    assert.equal(m.shifts.attendant(shop), id);
    assert.ok(!m.state.party.concat(m.state.walkers).some((p) => p.id === id));
    m.advance(at(end), false);
    assert.equal(m.shifts.attendant(shop), null);
    assert.ok(m.shifts.free(id));
  }
});

// 营业交接时保留主人已指定的路线。朋友不能以随行者和地图行人两个身份同时存在。
test('无界面 · 街区同行者提前离队去值班，工作途中重开无分身', () => {
  for (const [id, shop, hour] of shifts) {
    let m = room(29, at(hour - 1, 54, 57));
    m.state.party.push(person(id, homeStart), person(neighbors[0], homeStart));
    m.town.outside();
    assert.ok(m.town.travel('pet'));
    tick(m, 3.2);
    assert.deepEqual(
      m.state.party.map((p) => p.id),
      [hero, neighbors[0]],
    );
    assert.equal(m.state.journey.entry, 'pet');
    const friend = m.state.walkers.filter((p) => p.id === id);
    assert.equal(friend.length, 1);
    assert.ok(friend[0].job?.commute);
    m = reload(m);
    until(m, () => !m.state.walkers.some((p) => p.id === id));
    assert.equal(m.shifts.expected(shop), id);
    m.advance(at(hour), false);
    assert.ok(!m.state.party.concat(m.state.walkers).some((p) => p.id === id));
  }
});

// 正在店内做客时，班前先撤出自己的工位，不能重排同行者的座位。
test('无界面 · 进店、提前退席与整点重开，原有客人和营业员共用唯一身份', () => {
  for (const [id, shop, hour] of shifts) {
    const prior = room(293, at(hour - 1, 51));
    prior.state.party.push(person(id, homeStart), person(neighbors[0], homeStart));
    prior.town.outside();
    prior.town.travel('ramen');
    until(prior, () => prior.state.place === 'ramen' && prior.state.party.every((p) => p.mode === 'use'));
    const old = prior.snapshot();
    // 还没有排班数据的旧档分别移到交接前和上岗时读入。
    old.updated = at(hour - 1, 54, 59);
    let m = simulation(layout, old, { now: old.updated, excursions });
    tick(m, 1.1);
    assert.equal(m.state.party[1].mode, 'exit');
    m = reload(m);
    until(m, () => !m.state.party.some((p) => p.id === id), 20);
    assert.equal(m.state.place, 'ramen');
    assert.deepEqual(
      m.state.party.map((p) => p.job.index),
      [0, 2],
    );
    old.updated = at(hour);
    m = simulation(layout, old, { now: old.updated, excursions });
    assert.equal(m.shifts.attendant(shop), id);
    assert.equal(m.state.party.length, 2);
    assert.deepEqual(
      m.state.party.map((p) => p.job.index),
      [0, 2],
    );
    m = reload(m);
    until(m, () => m.state.place === 'map');
    assert.ok(!m.state.party.concat(m.state.walkers).some((p) => p.id === id));
    assert.equal(old.party.length, 3);
  }
});

// 原住户编号是存档键。改名仅改变英文和英文回退文本。
test('无界面 · 极其猫沿用旧存档编号，英文和英文回退都显示 Gemini', async () => {
  const { friendName } = await import('../../plugins/room/view/life/roster.js');
  const id = 'jiqi-cat';
  assert.equal(friendName(id, 'en-US'), 'Gemini');
  assert.equal(friendName(id, 'en-GB'), 'Gemini');
  assert.equal(friendName(id, 'zh-CN'), '极其猫');
  assert.equal(friendName(id, 'zh-TW'), '極其貓');
  const m = room();
  assert.ok(m.home.visit([id]));
  const restored = reload(m);
  assert.equal(restored.state.party[1].id, id);
  restored.town.outside();
  assert.equal(friendName(restored.state.party[1].id, 'en-US'), 'Gemini');
});

// 复现最后一位客人还在门口、第一位同行者接到上班提醒的时刻。旧档可能早已到店，没有提前留座。
test('无界面 · 上班前进入 22 处场所，进门的人和告别的人不在窄道相向卡住', () => {
  const notice = at(10, 55);
  const group = [hero, grok, neighbors[0], neighbors[1]];
  for (const place of Object.keys(outings)) {
    for (const seated of [true, false]) {
      // 旧档保留原顺序，新行程让即将出发的一位靠门，队伍身份始终不改变。
      const state = { party: group.map((id) => ({ id })) };
      const plan = shiftPlan();
      plan.sync(notice - (seated ? 180000 : 2000));
      const shop = shopLife(state, {
        shifts: plan,
        // 固定用餐时间，便于比较读档与新行程。
        random: () => 0,
        // 只观察人员位置，不播放声音。
        event() {},
        // 走完出门路线后结束这次验收。
        outside() {
          state.place = 'map';
        },
      });
      shop.enter(place);
      assert.deepEqual(
        state.party.map((p) => p.id),
        group,
      );
      assert.equal(state.party[1].job.index, seated ? 1 : 3);
      let left = 0;
      for (let i = 1; i <= 900 && state.place === place; i++) {
        plan.sync(notice - 2000 + 94 * i);
        shop.advance(0.094);
        assert.ok(
          state.party.every((p) => p.blocked < 2),
          place + ' 进出应互相避让',
        );
        if (!left && state.party.length === 3) {
          left = i * 0.094;
          assert.deepEqual(
            state.party.map((p) => p.id),
            [hero, neighbors[0], neighbors[1]],
          );
        }
      }
      assert.ok(left > 2 && left < (seated ? 80 : 34), place + ' 告别后未能按时离场');
      assert.equal(state.place, 'map');
    }
  }
});
