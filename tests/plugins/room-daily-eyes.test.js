import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../plugins/room/view/vendor/three.module.min.js';
import { hero, roster, modelFor } from '../../plugins/room/view/life/roster.js';
import { characterRig } from '../../plugins/room/view/life/rig.js';
import { eyelidsFor } from '../../plugins/room/view/life/blink.js';
import { eyeSurfaces } from '../../plugins/room/view/life/daily-eyes.js';
import { packModel, unpackModel } from '../../plugins/room/view/life/model-data.js';
import { poseActor } from '../../plugins/room/view/life/poses.js';
import { person } from '../../plugins/room/view/life/movement.js';
import { homeStart } from '../../plugins/room/view/life/home.js';

// 由形变名称查找对应的顶点通道。
function shape(mesh, name) {
  return mesh.geometry.morphAttributes.position[mesh.morphTargetDictionary[name]];
}

// 确认日常表情只改变指定眉眼区域。
function checkFace(face, eyes, id) {
  const ranges = face.userData.skinMap, brow = shape(face, 'Relax');
  const allowed = new Set();
  for (let j = 0; j < ranges.length; j += 3) {
    if (ranges[j + 2] !== 3) continue;
    for (let i = ranges[j]; i < ranges[j] + ranges[j + 1]; i++) allowed.add(i);
  }
  let count = 0;
  for (let i = 0; i < brow.count; i++) {
    if (brow.getY(i) === 0) continue;
    assert.ok(allowed.has(i), id + ' 只移动已标记的眉片');
    count++;
  }
  assert.ok(count > 0);
  const daily = shape(eyes, 'Daily'), surfaces = eyeSurfaces(eyes.geometry);
  for (const sign of [-1, 1]) {
    const [, iris, , , lash] = surfaces.filter((s) => s.sign === sign);
    const rise = daily.getY(lash.end - 1) - daily.getY(lash.start);
    assert.ok(rise > 0 && rise < lash.drop, id + ' 眼尾落差减小，不上挑');
    assert.ok(Math.abs(daily.getY(iris.start)) < 0.007, id + ' 保留瞳心');
    assert.equal(Math.abs(daily.getX(iris.start)), 0);
  }
}

// 检查闭眼睫毛粗细及工作线程传输一致性。
function checkLashes(eyes, before, restored, id) {
  const pos = eyes.geometry.attributes.position, blink = shape(eyes, 'Blink');
  const smile = shape(restored, 'Crescent'), surfaces = eyeSurfaces(eyes.geometry);
  assert.deepEqual(shape(restored, 'Blink').array, blink.array);
  for (const sign of [-1, 1]) {
    const parts = surfaces.filter((s) => s.sign === sign), lash = parts.at(-1);
    for (const { start, end } of parts.slice(0, -1)) {
      assert.deepEqual(blink.array.slice(start * 3, end * 3), before.array.slice(start * 3, end * 3));
    }
    // 每两个相邻截面之间有两圈三角形，反推截面点数，独立核对两侧的笔宽和中线。
    const count = eyes.geometry.index.array.filter((i) => i >= lash.start && i < lash.end).length;
    const stride = lash.end - lash.start - count / 6;
    assert.ok(stride >= 3 && Number.isInteger(stride));
    let measured = 0;
    for (let first = lash.start; first < lash.end; first += stride) {
      const indices = Array.from({ length: stride }, (_, i) => first + i);
      for (const i of indices) {
        assert.equal(blink.getX(i), before.getX(i));
        assert.equal(blink.getZ(i), before.getZ(i));
      }
      // 读取同一截面上的睫毛轮廓。
      const line = (shape) => {
        const y = indices.map((i) => pos.getY(i) + (shape?.getY(i) ?? 0));
        const lo = Math.min(...y), hi = Math.max(...y);
        return { center: (lo + hi) / 2, thickness: hi - lo };
      };
      const open = line().thickness, shut = line(blink);
      assert.ok(Math.abs(shut.center - line(before).center) < 1e-6, id + ' 闭眼弧线不漂移');
      if (open < 0.003) continue;
      for (const { thickness } of [shut, line(smile)]) {
        assert.ok(thickness / open > 0.8 && thickness / open < 0.85, id + ' 闭眼和笑眼保留主线');
      }
      measured++;
    }
    assert.ok(measured > 8, id + ' 双侧均覆盖眼线主体');
  }
}

test('九人图鉴和生活使用相同日常眼神，主线程和工作线程还原一致，只改眼部及眉笔', async () => {
  for (const { id } of roster) {
    const lib = await modelFor(id);
    const actor = lib.createActor(T, { detail: id === hero ? 0.54 : 0.445, height: 1.25 });
    const packet = structuredClone(packModel(actor.model).packed);
    const rig = characterRig(lib.createActor(T, { model: unpackModel(packet), height: 1.25 }));
    try {
      actor.play('Idle', 0.18);
      const before = shape(actor.model.getObjectByName('Eyes'), 'Blink').clone();
      const preview = eyelidsFor(actor);
      preview(id, 0);
      rig.sample('Idle', 0.18);
      rig.expression(id, 0, null);
      const face = actor.model.getObjectByName('Face'), eyes = actor.model.getObjectByName('Eyes');
      checkFace(face, eyes, id);
      checkLashes(eyes, before, rig.actor.model.getObjectByName('Eyes'), id);
      for (const [mesh, name] of [[face, 'Relax'], [eyes, 'Daily']]) {
        const restored = rig.actor.model.getObjectByName(mesh.name);
        assert.deepEqual(shape(restored, name).array, shape(mesh, name).array);
        assert.equal(mesh.morphTargetInfluences[mesh.morphTargetDictionary[name]], 1);
        assert.equal(restored.morphTargetInfluences[restored.morphTargetDictionary[name]], 1);
      }
      for (const rest of [0.5, 1]) {
        preview(id, 0, rest);
        assert.equal(eyes.morphTargetInfluences[eyes.morphTargetDictionary.Daily], 1 - rest);
        assert.equal(face.morphTargetInfluences[face.morphTargetDictionary.Relax], 1);
      }
    } finally {
      rig.dispose();
      actor.dispose();
    }
  }
});

test('问候高光、舒适弯眼和惊讶睁圆均可回落，眨眼、睡眠和地图回眸保留各自优先级', async () => {
  const actor = (await modelFor(hero)).createActor(T, { detail: 0.54, height: 1.25 });
  const rig = characterRig(actor);
  try {
    const eyes = actor.model.getObjectByName('Eyes');
    const face = actor.model.getObjectByName('Face');
    const { Daily, Blink, Shine, Crescent, Wonder } = eyes.morphTargetDictionary;
    const w = eyes.morphTargetInfluences;
    const mood = { icon: 'happy', motion: 'wave', age: 0.19, strength: 1 };
    rig.sample('Idle', 0);
    rig.expression(hero, 0, null);
    const initial = w.slice();
    rig.expression(hero, 0, mood);
    assert.ok(w[Shine] > 0.95 && w[Crescent] === 0);
    rig.expression(hero, 0, { ...mood, age: 0.65 });
    assert.ok(w[Crescent] > 0.95 && w[Shine] === 0);
    rig.expression(hero, 0, { ...mood, age: 0.45, icon: 'excited' });
    assert.ok(w[Wonder] > 0.95 && w[Crescent] === 0);
    rig.expression(hero, 3.18, mood);
    assert.equal(w[Blink], 1);
    assert.equal(face.morphTargetInfluences[face.morphTargetDictionary.Relax], 1);
    assert.ok(w[Daily] === 0 && w[Shine] === 0);
    rig.expression(hero, 4, null);
    assert.deepEqual(w, initial);
    rig.rest(1);
    rig.expression(hero, 4, { ...mood, age: 0.65 });
    assert.ok(w[Blink] === 1 && w[Crescent] === 0);
    const p = { ...person(hero, homeStart), mode: 'walk', walking: true, gait: 0.38 };
    poseActor(rig, p, null, 4, 0.54, { ...mood, pose: {}, headTurn: 0.32 });
    assert.deepEqual(w, initial);
  } finally { rig.dispose(); }
});
