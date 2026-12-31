import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEmotionState } from '../../plugins/room/view/interaction/emotion-state.js';
import { createController } from '../../plugins/room/view/interaction/controller.js';
import { defaults } from '../../plugins/room/view/layout.js';
import { simulation } from '../../plugins/room/view/life/simulation.js';
import { excursions } from '../../plugins/room/view/life/excursions.js';
import { hero, neighbors } from '../../plugins/room/view/life/roster.js';

test('三个维度会衰减，短期记忆不跨人、不跨会话，重复取样无副作用', () => {
  const mood = createEmotionState();
  const base = mood.read(hero, 0);
  mood.apply(hero, 'welcome', 0);
  mood.apply(hero, 'drink', 0);
  mood.apply(hero, 'tap', 0, { count: 2, focused: true });
  mood.remember(hero, 'tilt', 0);
  const first = mood.read(hero, 0);
  assert.equal(first.lastReaction, 'tilt');
  assert.deepEqual(mood.read(neighbors[0], 0), base);
  first.energy = 0;
  assert.ok(mood.read(hero, 0).energy > 0.5);
  const later = mood.read(hero, 60000);
  assert.equal(later.lastInteraction, undefined);
  for (const key of Object.keys(base))
    assert.ok(Math.abs(later[key] - (base[key] + mood.read(hero, 0)[key]) / 2) < 1e-10);
  assert.deepEqual(later, mood.read(hero, 60000));
  mood.clear();
  assert.deepEqual(mood.read(hero, 60000), base);
});

test('专注本身不提高烦躁，连点打扰比休息时更敏感，无限连点也有限幅', () => {
  const m = createEmotionState();
  assert.equal(m.apply('a', 'tap', 0, { focused: true, count: 1 }).irritation, 0);
  assert.ok(m.apply('a', 'tap', 5, { focused: true, count: 2 }).irritation >
    m.apply('b', 'tap', 5, { count: 2 }).irritation);
  for (let i = 1; i <= 15; i++) m.apply('a', 'tap', i * 10, { count: i });
  assert.equal(m.read('a', 150).irritation, 1);
  assert.ok(m.apply('a', 'exercise', 200).energy < 0.5);
});

const now = new Date(2026, 5, 1, 22, 1).getTime();
const layout = defaults();
// 用固定的初始布局与时钟创建独立模拟。
function room(enabled = true) {
  const emotion = createEmotionState();
  const controller = createController({ emotion });
  controller.configure({ interactionEmotion: enabled });
  const events = [];
  const sim = simulation(layout, null, {
    now, seed: 17, excursions, shouldHold: controller.shouldHold,
    // 记录生活事件，避免把重绘当作新的互动。
    notify(kind, value) {
      if (kind === 'emotion') {
        events.push(value);
        controller.event(value, events.length);
      }
    },
  });
  sim.state.outing = sim.state.nextVisit = 1e6;
  return { sim, emotion, events };
}
// 逐步推进模拟，确认目标条件在限定时间内出现。
function until(sim, done) {
  for (let i = 0; i < 500 && !done(); i++) sim.advance(sim.state.updated + 200, true);
  assert.ok(done());
}

test('真实进屋时每人一次，开关情绪不改变逐帧快照、排班和随机种子', () => {
  const a = room(), b = room(false);
  const guests = neighbors.slice(0, 2);
  for (const { sim, events } of [a, b]) {
    sim.home.visit(guests);
    assert.equal(events.length, 0);
  }
  for (let i = 1; i <= 200; i++) {
    for (const { sim } of [a, b]) sim.advance(now + 500 * i, true);
    assert.deepEqual(a.sim.snapshot(), b.sim.snapshot());
    for (const place of ['market', 'ramen'])
      assert.equal(a.sim.shifts.attendant(place), b.sim.shifts.attendant(place));
  }
  const arrivals = a.events.filter((e) => e.event === 'welcome');
  assert.deepEqual(arrivals.map((e) => e.id).sort(), [hero, ...guests].sort());
  assert.ok(a.emotion.read(hero, 100).at != null);
  assert.equal(b.emotion.read(hero, 100).at, undefined);
});

test('端茶仅在第一口完成时结算，重绘、后续饮用、离线补算不补发', () => {
  for (const live of [false, true]) {
    const { sim, events } = room();
    assert.ok(sim.interact('tea'));
    until(sim, () => sim.state.party[0].mode === 'use');
    assert.deepEqual(events, []);
    for (let i = 0; i < 10; i++) {
      sim.advance(sim.state.updated + 850, live);
      sim.advance(sim.state.updated, true);
    }
    assert.deepEqual(events, live ? [{ id: hero, event: 'drink' }] : []);
  }
});

test('休息与运动只在自然完成时结算，改道不结算', () => {
  for (const [site, event] of [['sofa', 'rest'], ['cycle', 'exercise']]) {
    const { sim, events } = room(), p = sim.state.party[0];
    assert.ok(sim.interact(site));
    until(sim, () => p.mode === 'use');
    assert.deepEqual(events, []);
    until(sim, () => p.mode === 'exit');
    assert.deepEqual(events, [{ id: hero, event }]);
    assert.ok(sim.interact(site));
    until(sim, () => p.mode === 'use');
    assert.ok(sim.interact('tea'));
    assert.equal(p.mode, 'exit');
    assert.equal(events.length, 1);
  }
});
