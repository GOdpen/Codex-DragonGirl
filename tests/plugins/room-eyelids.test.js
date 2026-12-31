import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../plugins/room/view/vendor/three.module.min.js';
import { defaults, flights } from '../../plugins/room/view/layout.js';
import { homeNavigator, homeStart, stairPath } from '../../plugins/room/view/life/home.js';
import { person, walk, advanceWalk } from '../../plugins/room/view/life/movement.js';
import { stations } from '../../plugins/room/view/life/stations.js';
import { roster, modelFor } from '../../plugins/room/view/life/roster.js';
import { packModel, unpackModel } from '../../plugins/room/view/life/model-data.js';
import { characterRig } from '../../plugins/room/view/life/rig.js';
import { poseActor } from '../../plugins/room/view/life/poses.js';
import { blinkAt } from '../../plugins/room/view/life/blink.js';

const layout = defaults(),
  find = stations(layout, homeNavigator(layout));

// 纯 Node 取样，覆盖轮盘与居民共同使用的眼睑时钟，跨过两个完整循环和离线恢复点。
test('九位住户短促眨眼，间隔有变化，跨周期不连眨且各自错开', () => {
  const first = new Set(),
    busy = new Set();
  for (const { id } of roster) {
    const starts = [];
    let last = 0;
    for (let i = 0; i < 80 * 120; i++) {
      const t = i / 120,
        value = blinkAt(id, t);
      assert.ok(value >= 0 && value <= 1 && Math.abs(value - last) < 0.2);
      if (value > 0) {
        assert.ok(!busy.has(i), '住户眨眼重叠');
        busy.add(i);
      }
      if (value >= 0.5 && last < 0.5) starts.push(t);
      if (value < 0.5 && last >= 0.5) {
        const duration = t - starts.at(-1);
        assert.ok(duration >= 0.09 && duration <= 0.15);
      }
      last = value;
    }
    first.add(starts[0]);
    assert.ok(starts.length >= 11 && starts.length <= 15);
    const gaps = starts.slice(1).map((time, i) => time - starts[i]);
    assert.ok(Math.min(...gaps) > 4 && Math.max(...gaps) < 7.5);
    assert.ok(Math.max(...gaps) - Math.min(...gaps) > 1);
    // 直接恢复到数日后不重排下一次眨眼，也没有需要回放的事件队列。
    const future = 864000 + starts[0];
    const expected = blinkAt(id, future);
    blinkAt(id, 0);
    assert.equal(blinkAt(id, future), expected);
  }
  assert.equal(first.size, roster.length);
});

// 读回蒙皮上的实际形变权重。原剪辑即使停在闭眼那一帧，站住后也必须正常睁眼。
function checkFace(rig, p, site, clock, minimum = 0) {
  poseActor(rig, p, site, clock);
  const eyes = rig.actor.model.getObjectByName('Eyes');
  const amount = eyes.morphTargetInfluences[eyes.morphTargetDictionary.Blink];
  assert.ok(
    Math.abs(amount - Math.max(minimum, blinkAt(p.id, clock))) < 1e-6,
    p.id + ' ' + p.mode + ' ' + clock + ' ' + amount,
  );
  return amount;
}

// 以真实运动积分推进步幅，分别覆盖后台线程还原的模型和无工作线程的回退模型。
test('步行速度、停步、上下楼、跑带和转身不再重放动作里的闭眼帧', async () => {
  for (const [i, { id }] of roster.entries()) {
    const lib = await modelFor(id);
    const native = lib.createActor(T, { detail: 0.445, height: 1.25 });
    const copy = lib.createActor(T, { height: 1.25, model: unpackModel(packModel(native.model).packed) });
    const rig = characterRig(copy);
    try {
      const starts = [];
      for (const speed of i ? [1.2] : [0.78, 1.2, 1.72]) {
        const p = person(id, homeStart);
        const path = Array.from({ length: 22 }, (_, n) => ({ ...homeStart, x: n % 2 ? -2 : 2 }));
        walk(p, path, { kind: 'walk' });
        let last = 0;
        const times = [];
        for (let frame = 0; frame < 1800; frame++) {
          assert.equal(advanceWalk(p, 1 / 60, { speed, stride: 0.493 }), false);
          const current = checkFace(rig, p, null, frame / 60);
          if (current > 0.5 && last <= 0.5) times.push(frame);
          last = current;
        }
        assert.ok(times.length >= 4 && times.length <= 6);
        if (starts.length) assert.deepEqual(times, starts);
        else starts.push(...times);
      }
      // 从眼睑关键帧附近停下，重复定帧后仍应由生活时钟决定表情。
      const still = person(id, homeStart);
      still.gait = 0.69 / 1.08;
      for (const t of [0, 3.18, 42, 42, 92000]) {
        still.walking = true;
        checkFace(rig, still, null, t);
        still.walking = false;
        checkFace(rig, still, null, t);
      }
      for (const up of [true, false]) {
        const path = stairPath(flights[0], up),
          p = person(id, path.shift());
        walk(p, path, { kind: 'stair' });
        for (let frame = 0; frame < 400; frame++) {
          if (advanceWalk(p, 1 / 30)) break;
          checkFace(rig, p, null, frame / 30);
        }
      }
      const runner = find('runner');
      const run = Object.assign(person(id, runner.access, runner.yaw), {
        mode: 'use',
        phase: 1,
        site: 'runner',
      });
      for (let frame = 0; frame < 360; frame++) {
        run.time = frame / 30;
        checkFace(rig, run, runner, run.time + 8.5);
      }
      for (const name of ['bed', 'guestBed']) {
        const bed = find(name);
        const asleep = Object.assign(person(id, bed.access, bed.yaw), { mode: 'use', phase: 1, site: name });
        for (const t of [0, 3.18, 7, 18, 90]) checkFace(rig, asleep, bed, t, 1);
        asleep.phase = 0.821;
        asleep.mode = 'exit';
        checkFace(rig, asleep, bed, 0, 0.5);
        assert.equal(checkFace(rig, still, null, 0), 0);
      }
    } finally {
      rig.dispose();
      native.dispose();
    }
  }
});
