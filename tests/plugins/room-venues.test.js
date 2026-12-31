import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parkBeds, parkSeats, parkSign, newLots } from '../../plugins/room/view/city/places.js';
import { destinations } from '../../plugins/room/view/urban-plan.js';
import { tours, visitRoute, visitorHeight } from '../../plugins/room/view/city/visit-paths.js';
import { sceneCache } from '../../plugins/room/view/city/cache.js';
import { defaults } from '../../plugins/room/view/layout.js';
import { cityWalking, doorway } from '../../plugins/room/view/life/town.js';
import { simulation } from '../../plugins/room/view/life/simulation.js';
import { excursions } from '../../plugins/room/view/life/excursions.js';
import { shopLife } from '../../plugins/room/view/life/stores.js';
import { distance, offset } from '../../plugins/room/view/life/routes.js';
import { hero, neighbors } from '../../plugins/room/view/life/roster.js';
import { person } from '../../plugins/room/view/life/movement.js';
import { homeStart } from '../../plugins/room/view/life/home.js';

const places = Object.keys(newLots);

// 各场馆的门口不能仅仅吸附到某个连通位置，必须能从正门出入。
test('无界面 · 25 个正门与实际地图、行人步道和场内参观点相接', (t) => {
  const city = cityWalking();
  assert.deepEqual(Object.keys(city.doors).sort(), Object.keys(destinations).sort());
  assert.deepEqual(Object.keys(tours).sort(), places.slice().sort());
  let samples = 0,
    longest = 0;
  for (const [id, target] of Object.entries(city.doors)) {
    assert.ok(distance(target, doorway(id)) < 0.08, id + ' 门口偏离主路');
    assert.ok(city.grid.valid(target) && !city.terrain(target.x, target.z).cross);
    let a = city.doors.home,
      len = 0;
    const nodes = city.grid.route(a, target);
    assert.ok(nodes?.length);
    for (const b of nodes) {
      const n = Math.ceil(distance(a, b) / 0.016);
      len += distance(a, b);
      for (let k = 0; k < n; k++) {
        const x = a.x + ((b.x - a.x) * k) / n,
          z = a.z + ((b.z - a.z) * k) / n;
        assert.ok(city.terrain(x, z), id + ' 步行路线离开有效地面 ' + x + ',' + z);
        samples++;
      }
      a = b;
    }
    assert.ok(distance(a, target) < 0.001);
    longest = Math.max(len, longest);
  }
  t.diagnostic(samples + ' 个连续路段采样，最长 ' + longest.toFixed(2) + ' 个街区单位');
});

// 中央公园在地图上保留桥与步道。局部的长椅、花带和门牌柱与场内陈设同样不能穿过。
test('无界面 · 公园内的花带、长椅、立柱和拱桥分开处理', () => {
  const city = cityWalking();
  const park = destinations.central;
  const items = [
    ...parkBeds,
    ...parkSeats.map((x) => ({ x, z: 0 })),
    ...[-1, 1].map((s) => ({ x: s * parkSign.half, z: parkSign.z })),
  ];
  for (const item of items) {
    const { x, z } = offset(park, item.x, item.z);
    assert.equal(city.terrain(x, z), null);
  }
  assert.ok(city.terrain(park.x, park.z).bridge);
  const gate = offset(park, 0, parkSign.z);
  assert.ok(city.terrain(gate.x, gate.z));
});

// 四名实际成员依次经门洞入场，分别到达专属参观点，之后反向离开；测试包含低帧率下的步行碰撞。
test('无界面 · 22 处新场景四人从入口参观后能逐一离开', (t) => {
  let minimum = Infinity;
  for (const id of places) {
    const state = { party: [hero, ...neighbors.slice(0, 3)].map((id) => ({ id })) };
    const local = shopLife(state, {
      // 统一离场时长便于跨场所比较。
      random: () => 0.2,
      // 忽略独立无界面场景的提示事件。
      event: () => {},
      // 回到地图表示完成一次离店。
      outside: () => {
        state.place = 'map';
      },
    });
    for (let j = 0; j < 4; j++) {
      const walk = visitRoute(id, j);
      assert.deepEqual(walk.slice().reverse(), visitRoute(id, j, true));
      assert.ok(walk.every((p) => [p.x, p.y, p.z].every(Number.isFinite)));
    }
    local.enter(id);
    let full = false;
    for (let k = 0; k < 1000 && state.place === id; k++) {
      local.advance(0.089);
      for (const [i, p] of state.party.entries()) {
        if (p.hidden) continue;
        assert.ok(Math.abs(p.y - visitorHeight(id, p.x, p.z)) < 0.001, id + ' 脚下高度');
        for (const q of state.party.slice(i + 1)) {
          if (q.hidden) continue;
          const gap = distance(p, q);
          assert.ok(gap >= 0.643, id + ' 同行者过近 ' + gap);
          minimum = Math.min(minimum, gap);
        }
      }
      if (state.party.every((p) => p.mode === 'use')) {
        full = true;
        for (const [i, p] of state.party.entries()) assert.equal(local.site(p).id, id + i);
      }
    }
    assert.ok(full, id + ' 并非所有伙伴抵达');
    assert.equal(state.place, 'map', id + ' 未能离开');
  }
  t.diagnostic('88 处站位，最小中心间距 ' + minimum.toFixed(3));
});

// 从在途存档重新打开，恢复同一条队列，不能直接把居民放进新地点或丢失家里物品。
test('无界面 · 远途保存、改道、室内重开与不支持地点保护', () => {
  const layout = defaults(),
    copy = structuredClone(layout);
  const opts = { seed: 143, excursions, now: 1000 };
  const run = simulation(layout, null, opts);
  for (const id of neighbors.slice(0, 3)) run.state.party.push(person(id, homeStart));
  assert.ok(run.town.travel('sakura'));
  run.advance(8721, true);
  const saved = run.snapshot();
  assert.equal(saved.place, 'map');
  assert.equal(saved.journey.entry, 'sakura');
  const next = simulation(layout, saved, { ...opts, now: saved.updated });
  const old = next.state.party.map((p) => [p.x, p.z]);
  assert.ok(next.town.travel('aquarium'));
  assert.deepEqual(
    next.state.party.map((p) => [p.x, p.z]),
    old,
  );
  for (let j = 0; j < 190 && next.state.place === 'map'; j++) next.advance(next.state.updated + 1000, true);
  assert.equal(next.state.place, 'aquarium');
  next.advance(next.state.updated + 19000, true);
  const last = next.snapshot();
  const back = simulation(layout, last, { ...opts, now: last.updated });
  assert.equal(back.state.place, 'aquarium');
  assert.equal(back.state.party.length, 4);
  assert.ok(back.state.party.every((p) => p.mode === 'use'));
  assert.deepEqual(back.snapshot(), last);
  assert.deepEqual(layout, copy);
  const fake = structuredClone(saved);
  fake.journey.entry = 'not-a-venue';
  assert.throws(() => simulation(layout, fake, opts));
  assert.deepEqual(saved.journey.entry, 'sakura');
});

// 升级时只替换已经变更的城市路线，保留之前的实际位置、出发点、同行者和计时。
test('无界面 · 旧版在途存档重算路径一次并保留归家安排', () => {
  const current = simulation(defaults(), null, { now: 0, seed: 403, excursions });
  for (const id of neighbors.slice(0, 3)) current.state.party.push(person(id, homeStart));
  assert.ok(current.town.travel('ramen'));
  current.advance(3850, true);
  const legacy = current.snapshot();
  delete legacy.journey.district;
  // 一名同行者的旧站位被新房屋占用，旧路径仍穿过新的建筑。
  const oldPlot = newLots.cafe;
  const covered = { x: oldPlot.x, z: oldPlot.z, level: 1, y: 0.001 };
  Object.assign(legacy.party[3], covered);
  for (const p of [...legacy.party, ...legacy.walkers]) p.route.push(covered);
  legacy.journey.count = 1;
  const copy = structuredClone(legacy);
  const options = { now: legacy.updated, excursions };
  const restored = simulation(defaults(), legacy, options);
  const state = restored.state,
    city = cityWalking();
  assert.deepEqual(legacy, copy);
  assert.deepEqual(
    state.party.map((p) => p.id),
    legacy.party.map((p) => p.id),
  );
  assert.equal(state.journey.entry, 'ramen');
  assert.equal(state.journey.elapsed, legacy.journey.elapsed);
  assert.equal(state.journey.count, 1);
  assert.equal(state.seed, legacy.seed);
  assert.equal(distance(legacy.party[0], state.party[0]), 0);
  assert.ok(distance(legacy.party[3], state.party[3]) > 1);
  for (const p of [...state.party, ...state.walkers]) {
    assert.ok(city.terrain(p.x, p.z));
    assert.ok(p.route.every((v) => city.terrain(v.x, v.z)));
  }
  assert.deepEqual(simulation(defaults(), state, options).snapshot(), state);
  for (let i = 0; i < 180 && state.place === 'map'; i++) restored.advance(state.updated + 1000, true);
  assert.equal(state.place, 'ramen');
  const higher = structuredClone(legacy);
  higher.journey.district = 999;
  assert.throws(() => simulation(defaults(), higher, options));
});

// 用共享材质和各自独立的模型验证回访、容量、释放、陈旧请求和镜头恢复。
test('无界面 · 场景逐出不会释放共享纹理、活动场景或旧镜头', () => {
  const cleared = [];
  // 模拟 Three.js 资源的直接引用与释放路径。
  function asset(key) {
    return {
      isTexture: true,
      // 记录实际销毁的资源以核对共享材质。
      dispose() {
        cleared.push(key);
      },
    };
  }
  const shared = asset('shared');
  // 只提供缓存直接需要的公开场景接口。
  function make(id) {
    const frame = asset(id + '-frame');
    const material = { ...asset(id + '-material'), isTexture: false, map: shared };
    // 只提供缓存所需的网格和材质访问接口。
    const world = { traverse: (fn) => fn({ geometry: frame, material }) };
    return {
      world,
      lens: {
        // 以地点编号代替镜头快照。
        snapshot: () => id,
        // 每个地点应当恢复自己的镜头。
        restore: (pose) => {
          assert.equal(pose, id);
        },
      },
      visited: true,
    };
  }
  const entries = new Map(['home', 'map', 'guga', 'market'].map((id) => [id, make(id)]));
  const cache = sceneCache(entries, 2, [shared]);
  cache.touch('guga');
  entries.set('bank', make('bank'));
  cache.trim('map', 'bank');
  assert.deepEqual(cleared.sort(), ['market-frame', 'market-material']);
  const item = make('market');
  item.visited = false;
  entries.set('market', item);
  cache.touch('market');
  assert.ok(item.visited);
  cache.trim('guga', 'market');
  assert.deepEqual([...entries.keys()], ['home', 'map', 'guga', 'market']);
  assert.ok(!cleared.includes('shared'));
});
