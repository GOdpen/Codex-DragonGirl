import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaults, entrance } from '../../plugins/room/view/layout.js';
import { point, distance } from '../../plugins/room/view/life/routes.js';
import { hero, neighbors } from '../../plugins/room/view/life/roster.js';
import { homeStart } from '../../plugins/room/view/life/home.js';
import { person } from '../../plugins/room/view/life/movement.js';
import { simulation } from '../../plugins/room/view/life/simulation.js';
import { excursions } from '../../plugins/room/view/life/excursions.js';
import { cityWalking } from '../../plugins/room/view/life/town.js';
import { trafficFlow } from '../../plugins/room/view/traffic.js';
import { counterSeat } from '../../plugins/room/view/life/stores.js';

const layout = defaults();
// 所有时间都是独立的整数或小数秒，既不读用户数据，也不创建图形和音频设备。
function create(seed = 143, saved = null, now = saved?.updated ?? 0) {
  return simulation(layout, saved, { seed, excursions, now });
}
// 从住宅带实际队伍出门，沿路的邻居由居民系统另行挑选。
function start(size) {
  const sim = create();
  for (const id of neighbors.slice(0, size - 1)) sim.state.party.push(person(id, homeStart));
  sim.town.outside();
  return sim;
}
// 便于分别检查可见帧、后台和重新唤醒。
function tick(sim, seconds, live = true) {
  sim.advance(sim.state.updated + seconds * 1000, live);
}
// 只统计同一画面内的角色，过门和从电梯出来都有自己的时间间隔。
function clearance(players) {
  let closest = Infinity;
  for (const [i, p] of players.entries())
    if (!p.hidden) {
      for (const q of players.slice(i + 1))
        if (!q.hidden) closest = Math.min(closest, distance(p.pose ?? p, q.pose ?? q));
    }
  return closest;
}
// 点击房顶、水面、车道和地图边角都应该能得到连通的落点。
test('全城点选映射到步道，公园木桥和跨河拱桥按实体高度连续行走', () => {
  const city = cityWalking(),
    home = city.doors.home;
  for (const [x, z] of [
    [1.04, 9.288],
    [1, -10.64],
    [-14.24, -12.78],
    [14.88, -10.77],
    [22, 5],
    [-3, 19],
    [-17.23, -14.26],
    [6.545, -8.21],
    [0, -0.537],
    [42, 40],
  ]) {
    const goal = city.resolve(point(x, z));
    assert.ok(goal && city.grid.valid(goal));
    assert.equal(!!city.terrain(goal.x, goal.z)?.cross, false);
    let at = home,
      highest = 0;
    const route = city.grid.route(home, goal);
    assert.ok(route?.length, '落点不可达 ' + [x, z]);
    for (const b of route) {
      const steps = Math.ceil(distance(at, b) / 0.031);
      for (let i = 1; i <= steps; i++) {
        const u = at.x + ((b.x - at.x) * i) / steps,
          v = at.z + ((b.z - at.z) * i) / steps;
        assert.ok(city.terrain(u, v), '路段穿过障碍物 ' + [x, z, u, v]);
        highest = Math.max(highest, city.height(u, v));
      }
      at = b;
    }
    assert.ok(distance(at, goal) < 0.001);
    if (x === 1.04) assert.ok(highest > 0.22);
    if (z < -10) assert.ok(highest > 0.75);
  }
  assert.equal(city.resolve(point(NaN, 1)), null);
});
// 根据车辆朝向把人物投影到实际车身边界。分别记录最后一名成员到达门口的时间，不含加载耗时。
test('实际车流下独行和四人同行过街让行，住宅到拉面店约十六秒', (t) => {
  const city = cityWalking();
  for (const dest of ['market', 'ramen', 'park', 'bridge'])
    for (const count of [1, 4]) {
      const m = start(count),
        s = m.state,
        flow = trafficFlow(city.network, city.plan);
      assert.ok(m.town.travel(dest, dest === 'park' ? point(1, 9.21) : point(6.434, -11.124)));
      let gap = Infinity,
        closest = Infinity;
      for (let i = 0; i < 1800 && s.place === 'map' && s.journey.goal; i++) {
        const crowd = [...s.party, ...s.walkers];
        assert.equal(new Set(crowd.map((p) => p.id)).size, crowd.length);
        flow.advance(1 / 30, m.town.crossings());
        tick(m, 1 / 30);
        if (s.place !== 'map') break;
        closest = Math.min(closest, clearance(crowd));
        for (const p of crowd)
          if (!p.hidden)
            for (const car of flow.cars) {
              const dx = p.x - car.x,
                dz = p.z - car.z;
              if (Math.abs(dx) > 2 || Math.abs(dz) > 2) continue;
              const u = Math.abs(dx * Math.cos(car.yaw) - dz * Math.sin(car.yaw)) - car.half;
              const v = Math.abs(dx * Math.sin(car.yaw) + dz * Math.cos(car.yaw)) - 0.188;
              gap = Math.min(gap, Math.hypot(Math.max(0, u), Math.max(0, v)));
            }
      }
      assert.ok(gap > 0.123 && closest > 0.414, dest + ' ' + gap + ' ' + closest);
      if (['market', 'ramen'].includes(dest)) assert.equal(s.place, dest);
      else {
        assert.equal(s.place, 'map');
        assert.equal(s.journey.goal, null);
      }
      if (dest === 'ramen') assert.ok(Math.abs(s.clock - 16) < 1.6);
      t.diagnostic(
        [
          dest,
          count,
          s.clock.toFixed(2) + 's',
          '车身净距 ' + gap.toFixed(3),
          '人物间距 ' + closest.toFixed(3),
        ].join(' '),
      );
    }
});
// 观察镜头离开街区、减弱动态和丢失图形上下文时，都不能等一辆已停止模拟的车。
test('车辆反馈按帧隔离，关闭动态后不保留旧车位，已改道的队伍不进原店', () => {
  const city = cityWalking(),
    m = start(4),
    s = m.state;
  const traffic = trafficFlow(city.network, city.plan);
  assert.ok(m.town.travel('ramen'));
  tick(m, 3.84);
  const left = s.party.map((p) => [p.x, p.z]);
  assert.ok(m.town.travel(null, point(-4, 2)));
  assert.deepEqual(
    s.party.map((p) => [p.x, p.z]),
    left,
  );
  tick(m, 2.33);
  assert.ok(m.town.travel(null, point(1.041, 9.288)));
  const goal = { ...s.journey.goal };
  assert.equal(s.journey.entry, null);
  let tested = false;
  for (let i = 0; i < 530 && s.journey.goal; i++) {
    const active = m.town.crossings();
    if (active.length) {
      for (const lane of active) lane.busy = true;
      tested = true;
    }
    m.town.crossings(false);
    tick(m, 0.1);
    assert.equal(s.place, 'map');
  }
  assert.ok(tested);
  assert.equal(s.journey.goal, null);
  assert.ok(distance(s.party[0], goal) < 0.73);
  assert.equal(
    city.stripes.some((v) => v.busy),
    false,
  );
  traffic.advance(12.8);
  traffic.park();
  for (const car of traffic.cars)
    assert.ok(city.stripes.every((l) => l.road !== car.lane.id || Math.abs(car.at - l.at) > car.half + 0.32));
  tick(m, 7.5);
  assert.ok(s.journey.goal, '游览后应自行出发');
});

// 四名顾客从店外分次进门，固定营业时间后按顺序离店。只通过时间推进，不直接指定座位。
test('两家店四人不重叠，过门与就餐时保存并恢复，离店保留同行者', () => {
  for (const name of ['ramen', 'market']) {
    let m = start(4);
    const party = m.state.party.map((p) => p.id);
    assert.ok(m.town.travel(name));
    for (let i = 0; i < 700 && m.state.place === 'map'; i++) tick(m, 0.05);
    assert.equal(m.state.place, name);
    let seated = false,
      entered = false,
      gap = Infinity;
    for (let i = 0; i < 1900 && m.state.place === name; i++) {
      tick(m, 0.05);
      const s = m.state;
      if (s.place !== name) break;
      gap = Math.min(gap, clearance(s.party));
      if ((!entered && i > 29) || (!seated && s.party.every((p) => p.mode === 'use'))) {
        if (entered) {
          seated = true;
          if (name === 'ramen') {
            for (const [i, p] of s.party.entries()) {
              assert.ok(Math.abs(p.pose.x - counterSeat(4 - i)) < 0.001);
              assert.ok(Math.abs(p.pose.z - 0.916) < 0.001);
            }
          } else assert.equal(new Set(s.party.map((p) => p.pose.x)).size, 4);
        }
        const stored = JSON.parse(JSON.stringify(m.snapshot()));
        m = create(0, stored);
        assert.deepEqual(m.state, stored);
        entered = true;
      }
    }
    assert.ok(seated && gap > 0.628, name + ' ' + gap);
    assert.equal(m.state.place, 'map');
    assert.deepEqual(
      m.state.party.map((p) => p.id),
      party,
    );
  }
});
// 验证从门廊穿过客厅的实际路径。回家中途点三楼钢琴，不应让先到者抢占门道。
test('回家四人根据当前脚凳位置绕开家具，过门期间的指令不丢失，龙娘最后离开', () => {
  const m = create(227),
    s = m.state;
  const ids = [hero, ...neighbors.slice(0, 3)];
  m.home.returnHome(ids);
  const floor = m.nav.grid(1);
  for (const p of s.party) {
    const k = p.route.findIndex((v) => distance(v, point(...entrance.landing)) < 0.01);
    assert.ok(k > 0);
    for (let i = k + 1; i < p.route.length; i++) assert.ok(floor.clear(p.route[i - 1], p.route[i]));
  }
  tick(m, 0.4);
  assert.ok(m.interact('grand'));
  for (let i = 0; i < 350 && s.homecoming; i++) {
    tick(m, 0.05);
    assert.ok(clearance(s.party) > 0.625);
  }
  assert.ok(!s.homecoming && !s.door);
  for (let i = 0; i < 850 && s.party[0].site !== 'grand'; i++) tick(m, 0.1);
  assert.equal(s.party[0].site, 'grand');
  assert.ok(m.home.leave(true));
  const left = new Set();
  for (let i = 0; i < 1450 && s.place === 'home'; i++) {
    tick(m, 0.1);
    for (const p of s.party) if (p.hidden) left.add(p.id);
  }
  assert.equal(s.place, 'map');
  assert.deepEqual([...left], [...ids.slice(1), hero]);
  assert.deepEqual(
    s.party.map((p) => p.id),
    ids,
  );
});
// 保留在公园、拱桥、玄关和书房遇到过的相向路线。这里只用确定性数据，不读取墙钟。
test('自主生活经过书房窄道、桥面和公园岔路，聚会和出行可以继续', () => {
  for (const sample of [29, 35, 43, 44, 70, 84, 109, 116, 138, 212, 249]) {
    const m = create(sample * 76371),
      s = m.state;
    let previous = '',
      still = 0,
      visits = 0,
      changes = 0,
      place = s.place;
    for (let n = 0; n < 250; n++) {
      tick(m, 4, false);
      if (s.visit) visits++;
      if (place !== s.place) {
        place = s.place;
        changes++;
      }
      const key = s.place + s.party.map((p) => [p.x.toFixed(2), p.z.toFixed(2), p.level, p.mode]).join('/');
      still = key === previous ? still + 4 : 0;
      previous = key;
      assert.ok(still <= 60, sample + ' ' + key);
      assert.ok(JSON.stringify(s).length < 524288);
    }
    assert.ok(visits > 0 && changes >= 2, sample + ' 未完成来访与出行');
  }
});
