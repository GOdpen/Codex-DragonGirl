import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaults, RISE } from '../../plugins/room/view/layout.js';
import { hero, neighbors, roster } from '../../plugins/room/view/life/roster.js';
import { followTargets } from '../../plugins/room/view/life/follow-target.js';
import { shiftPlan, workplaces } from '../../plugins/room/view/life/shifts.js';
import { simulation } from '../../plugins/room/view/life/simulation.js';
import { excursions } from '../../plugins/room/view/life/excursions.js';
import { residents } from '../../plugins/room/view/life/residents.js';
import { person } from '../../plugins/room/view/life/movement.js';
import { point } from '../../plugins/room/view/life/routes.js';

// 固定营业日期以覆盖上下班边界。
const at = (h, m = 0, s = 0) => new Date(2026, 5, 1, h, m, s).getTime();
const layout = defaults(), guest = neighbors[0];

test('名单按角色顺序去重，班前预备不占柜台，交班只复位一次', () => {
  const shifts = shiftPlan();
  const state = { place: 'map', party: [person(hero, point(0, 0))],
    walkers: [person(neighbors[2], point(1, 0)), person(guest, point(2, 0))] };
  const cashier = workplaces.market.id, cook = workplaces.ramen.id;
  shifts.sync(at(10, 59));
  const lost = [];
  const targets = followTargets(state, shifts, () => lost.push(targets.id));
  assert.equal(targets.id, hero);
  assert.equal(shifts.expected('ramen'), cook);
  assert.ok(!targets.candidates().includes(cook));
  assert.equal(targets.select(cook), false);
  assert.equal(targets.select('absent'), false);
  shifts.sync(at(11));
  const present = [hero, guest, neighbors[2], cashier, cook];
  assert.deepEqual(targets.candidates(), roster.map((p) => p.id).filter((id) => present.includes(id)));
  assert.ok(targets.select(cashier));
  assert.deepEqual(targets.current(), { place: 'market', p: null });
  assert.ok(targets.select(cook));
  assert.deepEqual(targets.current(), { place: 'ramen', p: null });
  shifts.sync(at(14));
  assert.equal(targets.select(cook), false);
  assert.equal(targets.current(), null);
  assert.equal(targets.current().p, state.party[0]);
  assert.deepEqual(lost, [hero]);
  shifts.sync(at(17));
  assert.ok(targets.candidates().includes(cook));
  assert.equal(targets.id, hero);
  assert.deepEqual(lost, [hero]);
});

test('真实同行进店重建角色仍按身份跟随，街头行人离场后释放，镜头选择不写入行程或存档', () => {
  const now = at(22);
  const sim = simulation(layout, null, { now, seed: 17, excursions });
  const { state, shifts, town } = sim;
  state.party.push(person(guest, state.party[0]));
  town.outside();
  assert.ok(town.travel('market'));
  const before = sim.snapshot();
  const member = followTargets(state, shifts), lost = [];
  const walker = followTargets(state, shifts, () => lost.push(walker.id));
  const passerby = state.walkers[0], companion = state.party[1];
  assert.ok(member.select(guest));
  assert.ok(walker.select(passerby.id));
  assert.equal(walker.current().p, passerby);
  assert.equal(member.current().p, companion);
  assert.deepEqual(sim.snapshot(), before);
  for (let i = 1; i <= 600 && state.place === 'map'; i++) {
    sim.advance(now + 250 * i, true);
    const target = member.current();
    assert.equal(target.p.id, guest);
    assert.equal(target.place, state.place);
    walker.current();
  }
  assert.equal(state.place, 'market');
  assert.equal(member.id, guest);
  assert.equal(member.current().p, state.party[1]);
  assert.ok(!walker.candidates().includes(passerby.id));
  assert.equal(walker.id, hero);
  assert.deepEqual(lost, [hero]);
});

test('乘梯时保留访客，真正离队才回龙娘，再来访不抢镜头', () => {
  const sim = simulation(layout, null, { now: at(22), seed: 17, excursions });
  assert.ok(sim.home.visit([guest]));
  const { state, shifts } = sim;
  const lost = [];
  const targets = followTargets(state, shifts, () => lost.push(targets.id));
  assert.ok(state.party[1].hidden && state.party[1].job.fromLift);
  assert.ok(targets.select(guest));
  assert.equal(targets.current().p, state.party[1]);
  state.party[1].mode = 'away';
  state.party[1].job = { kind: 'liftOut' };
  assert.equal(targets.current().p.id, guest);
  const departed = state.party.pop();
  assert.equal(targets.current(), null);
  assert.equal(targets.select(guest), false);
  state.party.push(departed);
  assert.equal(targets.current().p.id, hero);
  assert.deepEqual(lost, [hero]);
});

// 只替换视图边界。时间、生活存档、当班查询、角色坐标和镜头分流使用正式居民模块。
function view(t, now, setup) {
  const clock = { now };
  t.mock.method(Date, 'now', () => clock.now);
  const seed = simulation(layout, null, { now, seed: 17, excursions });
  setup?.(seed.state);
  const calls = [], lost = [];
  // 最小视图替身只接收居民模块的更新。
  const node = () => ({ append() {}, setAttribute() {}, remove() {} });
  const layer = { ...node(), ownerDocument: { createElement: node, createElementNS: node } };
  const scene = {
    kit: {}, current: 'home', level: 1, circuits() {}, request() {}, toggleDoor() {},
    active: { lens: { track: (...args) => calls.push(['track', ...args]) } },
  };
  const ui = {
    controller: {}, $: () => layer, save() {}, busy: () => false, dragging: () => false,
    show(level, manual, preserve) {
      scene.level = level;
      calls.push(['floor', level, manual, preserve]);
    },
    go(place, automatic) { calls.push(['go', place, automatic]); },
    onFollowLost: () => lost.push(life.followTarget),
  };
  const life = residents(scene, layout, { save: { life: seed.snapshot() } }, ui);
  life.visible(true, 0);
  life.start();
  t.after(() => life.dispose());
  return { life, ui, scene, calls, lost, clock };
}

test('跟随访客使用实际楼层和坐标，切层、拖动和加载不清选择', (t) => {
  const { life, scene, ui, calls } = view(t, at(22), (state) => {
    state.party.push(person(guest, point(2.4, -1.2, 3, 0.15)));
  });
  const before = life.snapshot();
  assert.equal(life.followTarget, hero);
  assert.ok(life.followCandidates().includes(guest));
  assert.ok(life.selectFollow(guest));
  life.following(true);
  ui.dragging = () => true;
  life.locate(true);
  ui.dragging = () => false;
  ui.busy = () => true;
  life.invalidate();
  life.locate(true);
  assert.deepEqual(calls, []);
  assert.equal(life.followTarget, guest);
  ui.busy = () => false;
  life.locate(true);
  assert.deepEqual(calls[0], ['floor', 3, false, true]);
  assert.deepEqual(calls[1].slice(0, 6), ['track', 2.4, RISE * 2 + 0.15 + 0.649, -1.2, 0.03, 'returnHero']);
  assert.equal(scene.level, 3);
  assert.deepEqual(life.snapshot(), before);
  assert.ok(life.selectFollow(hero));
  assert.equal(life.followTarget, hero);
});

test('柜台跨店切镜只请求视图，实际取景复用柜台踏台，换班时清掉选择', (t) => {
  const { life, calls, lost, scene, clock } = view(t, at(15, 59, 59));
  const before = life.snapshot();
  assert.ok(life.selectFollow(workplaces.market.id));
  assert.deepEqual(calls, []);
  life.following(true);
  life.locate(true);
  assert.deepEqual(calls, [['go', 'market', true]]);
  scene.current = 'market';
  scene.active.counter = { position: { x: -3.2, y: 0.52, z: 0.61, yaw: 1.25 } };
  life.locate(true);
  assert.deepEqual(calls[1], ['track', -3.2, 0.52 + 0.649, 0.61, 0.03, 'returnHero', [1.25, 0.56]]);
  assert.deepEqual(life.snapshot(), before);
  clock.now += 1200;
  life.visible(false, 0);
  assert.deepEqual(lost, [hero]);
  assert.equal(life.followTarget, hero);
  assert.equal(life.selectFollow(workplaces.market.id), false);
});
