import assert from 'node:assert/strict';
import { test } from 'node:test';
import { random } from '../../plugins/room/view/materials.js';
import { streetNetwork } from '../../plugins/room/view/urban-plan.js';
import { cityPlan, footprint, separated } from '../../plugins/room/view/land-use.js';
import { trafficFlow, archHeight } from '../../plugins/room/view/traffic.js';
import { cityWalking } from '../../plugins/room/view/life/town.js';
import { streetLayout, localTraffic } from '../../plugins/room/view/street-layout.js';

const net = streetNetwork();
const plan = cityPlan(net, random(66137));

// 复现早餐店到奶茶店的四人队伍沿路口侧面换过街点。先让队尾经过远侧，再让队首请求近侧。
test('无界面 · 步行街两侧的斑马线不能互相堵住，队伍通过后双向车流恢复', () => {
  const city = cityWalking();
  const footway = net.roads[4];
  const junctions = net.junctions.filter(({ arms }) => arms.some(([path]) => path === footway));
  assert.equal(junctions.length, 3);
  for (const { arms } of junctions) {
    const [path, at] = arms.find(([road]) => road !== footway);
    const id = net.roads.indexOf(path);
    // 取实景中的两条过街线。只复制行人占用标记，不向模拟器预置停车位置。
    const stripes = city.stripes.filter((s) => s.road === id && Math.abs(s.at - at) < 2);
    assert.equal(stripes.length, 2);
    for (const dir of [-1, 1]) {
      const flow = trafficFlow(net, plan);
      const [near, far] = stripes.map((s) => ({ ...s })).sort((a, b) => dir * (a.at - b.at));
      const queue = flow.lanes.find((l) => l.id === id && l.dir === dir).queue;
      // 远侧持续有人，给驶入路口的车留出时间，同时让跟车队列形成。
      for (let i = 0; i < 200; i++) flow.advance(0.1, [far]);
      for (let i = 0; i < 50; i++) flow.advance(0.1, [near, far]);
      assert.equal(near.busy || far.busy, false, '路口仍有车挡住斑马线 ' + id + ' / ' + dir);
      // 制动公式可能保留微小浮点速度，直接检查亮着刹车灯的车在一整秒内里程严格不变。
      const stopped = queue.filter((c) => (near.at - c.at) * dir > c.half && (near.at - c.at) * dir < 3 && c.braking);
      assert.ok(stopped.length, '确有车辆在路口外让行');
      const positions = stopped.map((c) => c.travel);
      for (let i = 0; i < 10; i++) {
        flow.advance(0.1, [near, far]);
        assert.equal(near.busy || far.busy, false);
        assert.deepEqual(stopped.map((c) => c.travel), positions);
      }
      // 两条线都放开后，队首必须能通过整段路口。
      for (let i = 0; i < 115; i++) flow.advance(0.1);
      assert.ok(stopped.some((c) => (c.at - far.at) * dir > c.half), '过街后车辆未恢复通行');
    }
  }
});

// 乐器店至超市路线曾有车辆在停止线内侧 0.0004 处停下，绿灯时错误地越过正在使用的过街线。
test('无界面 · 停在停止线舍入边界的车辆在行人通过前不能随绿灯起步', () => {
  const city = cityWalking(),
    flow = trafficFlow(net, plan);
  const stripe = { ...city.stripes.find((s) => s.road === 7 && Math.abs(s.at - 106.184) < 0.01) };
  const lane = flow.lanes.find((l) => l.id === stripe.road && l.dir === -1);
  const at = lane.length - stripe.at;
  const crossing = lane.crossings.find((k) => k.stop < at && k.exit > at);
  // 先让车辆正常排队，再还原实测的车头位置。不要改动信号相位或领车关系。
  for (let i = 0; i < 1250; i++) flow.advance(0.025, [stripe]);
  const car = lane.queue.find((c) => Math.abs(c.travel + c.half - crossing.stop) < 0.00001);
  assert.ok(car?.braking && !stripe.busy && crossing.gate.axis !== crossing.axis);
  const start = crossing.stop - car.half + 0.0004;
  car.travel = start;
  let sawGreen = false;
  for (let i = 0; i < 740; i++) {
    flow.advance(0.025, [stripe]);
    if (crossing.gate.axis === crossing.axis && !crossing.gate.amber) sawGreen = true;
    assert.equal(stripe.busy, false, '已允许过街后车辆重新占用斑马线');
    assert.equal(car.travel, start, '还有人过街时就跟随绿灯起步');
  }
  assert.ok(sawGreen);
  // 车道清空后仍能按下一次绿灯通行。
  for (let i = 0; i < 920; i++) flow.advance(0.025);
  assert.ok(car.travel - car.half > crossing.exit);
});

// 直接在道路折线寻找投影，不使用行车程序的方向插值或车道位置，单独验证净距和桥高。
function projection(path, x, z, near) {
  let best = Infinity,
    at = 0;
  for (const e of path.edges) {
    if (Math.abs(e.distance - near) > 4.5) continue;
    const u = x - e.x,
      v = z - e.z;
    const t = Math.max(0, Math.min(1, (u * e.u + v * e.v) / e.length2));
    const d = (u - e.u * t) ** 2 + (v - e.v * t) ** 2;
    if (d < best) {
      best = d;
      at = e.distance + Math.sqrt(e.length2) * t;
    }
  }
  return { distance: Math.sqrt(best), at };
}

// 与 Three.js 的 Y 轴旋转方向一致，按车壳和船舱真实外沿取样。
function relative(actor, along, across) {
  return [
    actor.x + Math.cos(actor.yaw) * along + Math.sin(actor.yaw) * across,
    actor.z - Math.sin(actor.yaw) * along + Math.cos(actor.yaw) * across,
  ];
}

// 检查同向跟车、弯道会车、交叉口横向车辆和远端迂回；车身四角也必须位于道路内。
test('城市车流连续运行十二分钟，能排队再起步，不越界、不穿过其他车辆', (t) => {
  const flow = trafficFlow(net, plan);
  // 扩建后仅第 5 条为步行街，逐条车道都要有双向车流。
  assert.equal(net.roads.length, 14);
  assert.equal(flow.lanes.length, 26);
  for (const [i, path] of net.roads.entries())
    if (i !== 4)
      for (const dir of [-1, 1])
        assert.ok(flow.lanes.some((l) => l.path === path && l.dir === dir && l.queue.length));
  assert.ok(flow.cars.length > 60);
  assert.ok(plan.signals.length >= 30);
  const records = flow.cars.map((c) => ({ last: c.travel, travel: 0, wait: 0 }));
  let minEdge = Infinity,
    maxWait = 0,
    stopped = 0,
    departed = 0;
  const climbed = new Set();
  for (let tick = 0; tick < 7200; tick++) {
    flow.advance(0.1);
    for (const [i, c] of flow.cars.entries()) {
      const { lane } = c,
        log = records[i];
      const delta = (c.travel - log.last + lane.length) % lane.length;
      assert.ok(delta >= 0 && delta <= c.speed * 0.1 + 1e-6);
      log.travel += delta;
      log.last = c.travel;
      if (c.v < 0.01) {
        log.wait++;
        if (log.wait === 5) stopped++;
        maxWait = Math.max(maxWait, log.wait);
        assert.ok(c.braking);
      } else {
        if (log.wait >= 5) departed++;
        log.wait = 0;
      }
      assert.ok(Number.isFinite(c.tilt) && Number.isFinite(c.y) && Number.isFinite(c.yaw));
      if (c.y > 0.7) climbed.add(lane.path);
      // 车长含前后灯与牌照；近距离车辆才需要做完整有向矩形相交测试。
      for (let j = i + 1; j < flow.cars.length; j++) {
        const other = flow.cars[j];
        if (Math.abs(c.x - other.x) > 1.2 || Math.abs(c.z - other.z) > 1.2) continue;
        const one = footprint(c.x, c.z, c.yaw, c.half * 2 + 0.043, 0.375);
        const two = footprint(other.x, other.z, other.yaw, other.half * 2 + 0.043, 0.375);
        if (!separated(one, two, 0.036)) assert.fail('车身过近 ' + i + ' / ' + j + '，时刻 ' + flow.time);
      }
      if (tick % 4 === 0)
        for (const dx of [-c.half - 0.022, c.half + 0.022])
          for (const dz of [-0.188, 0.188]) {
            const [x, z] = relative(c, dx, dz);
            const { distance } = projection(lane.path, x, z, c.at);
            minEdge = Math.min(minEdge, lane.path.width / 2 - distance);
          }
    }
  }
  assert.ok(minEdge > 0, '车身越过路缘，余量 ' + minEdge);
  assert.ok(stopped > 0 && departed > 0 && maxWait < 420, '车辆没有完成停车和通行');
  assert.ok(
    records.every((row, i) => row.travel > flow.cars[i].lane.length * 3),
    '有车辆长时间堵塞',
  );
  assert.equal(climbed.size, net.bridges.length);
  t.diagnostic(
    flow.cars.length +
      ' 辆车，' +
      departed +
      ' 次停稳后起步，最长等待 ' +
      maxWait / 10 +
      ' 秒，最小路缘净距 ' +
      minEdge.toFixed(4),
  );
});

// 每个桥下双向通航。按实际船体和灯柱采样，包含斜桥两边窄于桥面的挑檐与护栏。
test('两条船道均可通过全城八座桥，烟囱、航行灯和船舷低于拱底', (t) => {
  const flow = trafficFlow(net, plan);
  const passages = new Set();
  let min = Infinity,
    samples = 0;
  const probes = [
    [-0.274, 0.464, 0.063],
    [0.44, 0.357, 0.213],
    [-0.51, 0.354, 0.213],
    [0.543, 0.181, 0.197],
    [-0.619, 0.14, 0.171],
    [0.11, 0.372, 0.166],
  ];
  for (let i = 0; i < 2000; i++) {
    flow.advance(0.0625);
    for (const boat of flow.boats)
      for (const [index, { arms }] of net.bridges.entries()) {
        const [[road, center, half], [, channel]] = arms;
        if (Math.abs(channel - boat.at) > 3.4) continue;
        if (Math.abs(channel - boat.at) < 0.05) passages.add(index + '-' + boat.dir);
        for (const [u, y, w] of probes)
          for (const side of [-w, w]) {
            const [x, z] = relative(boat, u, side);
            const { distance, at } = projection(road, x, z, center);
            if (distance > road.width / 2 + 0.58) continue;
            const underside =
              archHeight(at, center, half) - 0.01 - (distance > road.width / 2 + 0.34 ? 0.064 : 0);
            min = Math.min(min, underside - y - boat.y - u * Math.sin(boat.tilt));
            samples++;
          }
      }
  }
  assert.equal(passages.size, net.bridges.length * 2);
  assert.ok(samples > 1500);
  assert.ok(min > 0.04, '船与桥底的净距不足 ' + min);
  t.diagnostic(flow.boats.length + ' 艘客轮，' + samples + ' 个桥下采样，最小净空 ' + min.toFixed(4));
});

// 门口两条车道按真实卷尺尺寸检查后视镜和车牌的最外沿，整轮错峰放行都不能碰到其它车或路缘。
test('拉面店和便利店街道四面均有双向车流，过街时完整车身留在车道', () => {
  for (const size of [
    [9.62, 7.41],
    [12.54, 9.34],
  ]) {
    const layout = streetLayout(...size),
      street = localTraffic(layout);
    const passed = new Set();
    for (let i = 0; i <= 1500; i++) {
      street.move(i / 50);
      const bodies = [];
      for (const car of street.vehicles) {
        if (!car.visible) continue;
        const u = car.axis ? -car.z : car.x,
          v = Math.abs(car.axis ? car.x : car.z);
        assert.ok(v - 1.08 > (car.axis ? layout.ix : layout.iz) + 0.24);
        assert.ok(v + 1.08 < (car.axis ? layout.ox : layout.oz) - 0.24);
        const body = footprint(car.x, car.z, car.yaw, 4.27, 2.16);
        assert.ok(
          bodies.every((other) => separated(body, other, 0.2)),
          '路口两方向车辆相撞',
        );
        bodies.push(body);
        if (Math.abs(u) < 0.12) passed.add(car.index);
      }
    }
    assert.equal(passed.size, 8);
  }
});

// 每个路口在黄灯后必须先放走已进入的车；观察完整的两轮信号周期，包括同向相邻的排队车。
test('交叉方向清空后才允许越过停止线，红灯等待时亮刹车灯', () => {
  const flow = trafficFlow(net, plan);
  const previous = new Float64Array(flow.cars.length);
  let departures = 0,
    waits = 0;
  for (let i = 0; i < 1800; i++) {
    for (const [j, c] of flow.cars.entries()) previous[j] = c.travel;
    flow.advance(1 / 40);
    const directions = new Map();
    for (const [j, c] of flow.cars.entries()) {
      for (const { axis, stop, exit, gate } of c.lane.crossings) {
        const line = stop - c.half,
          blocked = gate.axis !== axis || gate.held === 1 - axis;
        if (blocked && c.v === 0 && Math.abs(c.travel - line) < 0.001) {
          assert.ok(c.braking);
          waits++;
        }
        if (previous[j] <= line && c.travel > line) {
          assert.ok(!blocked, '仍有横向来车时越过停止线');
          departures++;
        }
        if (c.travel > line + 0.001 && c.travel < exit + c.half) {
          if (directions.has(gate)) assert.equal(directions.get(gate), axis);
          directions.set(gate, axis);
        }
      }
    }
  }
  assert.ok(departures > 100 && waits > 100);
});
