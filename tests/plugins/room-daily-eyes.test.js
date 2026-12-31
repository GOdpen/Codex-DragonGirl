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

function shape(mesh, name) {
  return mesh.geometry.morphAttributes.position[mesh.morphTargetDictionary[name]];
}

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

test('九人图鉴和生活使用相同日常眼神，主线程和工作线程还原一致，只改眼部及眉笔', async () => {
  for (const { id } of roster) {
    const lib = await modelFor(id);
    const actor = lib.createActor(T, { detail: id === hero ? 0.54 : 0.445, height: 1.25 });
    const packet = structuredClone(packModel(actor.model).packed);
    const rig = characterRig(lib.createActor(T, { model: unpackModel(packet), height: 1.25 }));
    try {
      actor.play('Idle', 0.18);
      const preview = eyelidsFor(actor);
      preview(id, 0);
      rig.sample('Idle', 0.18);
      rig.expression(id, 0, null);
      const face = actor.model.getObjectByName('Face'), eyes = actor.model.getObjectByName('Eyes');
      checkFace(face, eyes, id);
      for (const [mesh, name] of [[face, 'Relax'], [eyes, 'Daily']]) {
        const restored = rig.actor.model.getObjectByName(mesh.name);
        assert.deepEqual(shape(restored, name).array, shape(mesh, name).array);
        assert.equal(mesh.morphTargetInfluences[mesh.morphTargetDictionary[name]], 1);
        assert.equal(restored.morphTargetInfluences[restored.morphTargetDictionary[name]], 1);
      }
      preview(id, 0, 1);
      assert.equal(eyes.morphTargetInfluences[eyes.morphTargetDictionary.Daily], 0);
      assert.equal(face.morphTargetInfluences[face.morphTargetDictionary.Relax], 0);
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
