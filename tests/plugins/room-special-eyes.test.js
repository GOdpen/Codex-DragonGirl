import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../plugins/room/view/vendor/three.module.min.js';
import { hero, neighbors, modelFor } from '../../plugins/room/view/life/roster.js';
import { characterRig } from '../../plugins/room/view/life/rig.js';
import { packModel, unpackModel } from '../../plugins/room/view/life/model-data.js';
import { eyeSurfaces } from '../../plugins/room/view/life/daily-eyes.js';
import { createController, interactionContext } from '../../plugins/room/view/interaction/controller.js';
import { actorGestures } from '../../plugins/room/view/interaction/input.js';

function setup(id = hero, place = 'home', site) {
  const p = { id, mode: 'idle', x: 0, z: 0, yaw: 0 };
  const state = { place, party: [p] };
  const ctx = interactionContext({ id, p, place, state, site });
  const control = createController(), gestures = actorGestures();
  const hit = { id, part: 'head', width: 100 };
  function tap(now) {
    gestures.begin(hit, 0, 0, now - 10, false);
    return control.accept(gestures.release(0, 0, now, () => hit).intent, ctx);
  }
  function stroke(now) {
    gestures.begin(hit, 0, 0, now - 10, false);
    return control.accept(gestures.move(10, 0, 10, now).intent, ctx);
  }
  const eyes = (now) => control.sample(id, now, ctx)?.specialEyes;
  return { control, ctx, tap, stroke, eyes };
}

test('同人第二下以 350 毫秒为界，星光柔入柔出，连点不延时', () => {
  const { tap, eyes } = setup();
  const end = tap(0).end;
  assert.equal(eyes(220), undefined);
  tap(351);
  assert.equal(eyes(520), undefined);
  tap(701);
  assert.deepEqual(eyes(791), { kind: 'star', weight: 0.5 });
  assert.equal(eyes(881).weight, 1);
  for (let now = 1000; now < 2500; now += 300) assert.equal(tap(now).end, end);
  assert.equal(eyes(2451).weight, 0.5);
  assert.equal(eyes(2701), undefined);
  tap(3500);
  tap(3700);
  assert.ok(eyes(3900).weight < 0.2);
  assert.equal(eyes(end), undefined);
});

test('抚摸覆盖星光，松手随头部收回，切场和取消不留下符号', () => {
  const { tap, stroke, eyes, ctx, control } = setup();
  tap(0);
  tap(230);
  assert.equal(eyes(440).kind, 'star');
  stroke(500);
  assert.deepEqual(eyes(680), { kind: 'heart', weight: 1 });
  control.endStroke(820);
  assert.equal(eyes(980).weight, 0.5);
  assert.equal(eyes(1140), undefined);
  stroke(1500);
  assert.equal(eyes(3900).kind, 'heart');
  assert.equal(eyes(4010), undefined);
  control.cancel();
  stroke(4100);
  control.tick(4360, { ...ctx, generation: 2 });
  assert.equal(eyes(4400), undefined);
  stroke(4500);
  control.configure({ interactionEnabled: false });
  assert.equal(eyes(4700), undefined);
});

test('地图、短回应、睡眠和伙伴仍用原有表情', () => {
  const busy = setup();
  busy.ctx.brief = true;
  for (const { tap, stroke, eyes } of [
    busy, setup(hero, 'map'), setup(hero, 'home', { action: 'sleep' }), setup(neighbors[0]),
  ]) {
    tap(0);
    tap(300);
    assert.equal(eyes(520), undefined);
    stroke(560);
    assert.equal(eyes(900), undefined);
  }
});

// 在真实日常眼睛上复核变动范围和深度。四个高光之外的顶点（含眼线、瞳孔）都保持原状。
test('主线程与后台还原的星心只改变原高光，贴合虹膜且闭眼和回落清零', async () => {
  const lib = await modelFor(hero);
  const source = lib.createActor(T, { detail: 0.54 });
  const worker = lib.createActor(T, { model: unpackModel(structuredClone(packModel(source.model).packed)) });
  for (const actor of [source, worker]) {
    const rig = characterRig(actor), mesh = actor.model.getObjectByName('Eyes');
    const { geometry: g, morphTargetDictionary: dict, morphTargetInfluences: weights } = mesh;
    const forms = g.morphAttributes, parts = eyeSurfaces(g), index = g.index.array;
    const original = g.attributes.color.array.slice();
    const open = Array.from({ length: g.attributes.position.count }, (_, i) =>
      new T.Vector3().fromBufferAttribute(g.attributes.position, i)
        .add(new T.Vector3().fromBufferAttribute(forms.position[dict.Daily], i)));
    const ray = new T.Ray(), hit = new T.Vector3();
    for (const [kind, slot] of [['star', dict.Star], ['heart', dict.Heart]]) {
      const mood = { specialEyes: { kind, weight: 1 }, icon: 'love', age: 0.6, strength: 1 };
      rig.expression(hero, 1, mood);
      assert.equal(weights[slot], 1);
      assert.equal(weights[dict.Daily], 1);
      assert.equal(weights[dict.Crescent], 0);
      for (const sign of [-1, 1]) {
        const [outline, iris, primary, secondary, liner] = parts.filter((p) => p.sign === sign);
        for (const { start, end } of [outline, iris, liner])
          for (const attr of [forms.position[slot], forms.color[slot]])
            assert.ok(attr.array.subarray(start * 3, end * 3).every((v) => v === 0));
        const triangles = [];
        for (let i = 0; i < index.length; i += 3)
          if (index[i] >= iris.start && index[i] < iris.end)
            triangles.push([open[index[i]], open[index[i + 1]], open[index[i + 2]]]);
        for (const { start, end } of [primary, secondary]) {
          const box = new T.Box3();
          for (let i = start; i < end; i++) {
            const v = new T.Vector3().fromBufferAttribute(forms.position[slot], i).add(open[i]);
            box.expandByPoint(v);
            if (v.distanceTo(open[iris.start]) < 0.003) continue;
            ray.origin.set(v.x, v.y, 1);
            assert.ok(triangles.some(([a, b, c]) => ray.intersectTriangle(a, b, c, false, hit)));
            assert.ok(v.z - hit.z > 0.001 && v.z - hit.z < 0.003);
          }
          const width = (box.max.x - box.min.x) / iris.width;
          assert.ok(start === primary.start ? width > 0.55 : width < 0.25);
        }
      }
      rig.expression(hero, 3.18, mood);
      assert.equal(weights[dict.Blink], 1);
      assert.equal(weights[slot], 0);
      rig.expression(hero, 3.5, null);
      assert.equal(weights[dict.Star] + weights[dict.Heart], 0);
      assert.equal(weights[dict.Daily], 1);
      assert.deepEqual(g.attributes.color.array, original);
    }
    rig.dispose();
  }
});
