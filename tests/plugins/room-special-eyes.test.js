import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../plugins/room/view/vendor/three.module.min.js';
import { hero, neighbors, modelFor } from '../../plugins/room/view/life/roster.js';
import { characterRig } from '../../plugins/room/view/life/rig.js';
import { packModel, unpackModel } from '../../plugins/room/view/life/model-data.js';
import { eyeSurfaces } from '../../plugins/room/view/life/daily-eyes.js';
import { createController, interactionContext } from '../../plugins/room/view/interaction/controller.js';
import { actorGestures } from '../../plugins/room/view/interaction/input.js';

// 创建独立的角色回应与手势环境。
function setup(id = hero, place = 'home', site) {
  const p = { id, mode: 'idle', x: 0, z: 0, yaw: 0 };
  const state = { place, party: [p] };
  const ctx = interactionContext({ id, p, place, state, site });
  const control = createController(), gestures = actorGestures();
  const hit = { id, part: 'head', width: 100 };
  // 发送一次完整点击并记录连点次数。
  function tap(now) {
    gestures.begin(hit, 0, 0, now - 10, false);
    return control.accept(gestures.release(0, 0, now, () => hit).intent, ctx);
  }
  // 用头部拖动触发抚摸手势。
  function stroke(now) {
    gestures.begin(hit, 0, 0, now - 10, false);
    return control.accept(gestures.move(10, 0, 10, now).intent, ctx);
  }
  // 只读取指定时刻的眼神强度。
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
  assert.deepEqual(eyes(791), { kind: 'star', weight: 0.5, star: 0.5, heart: 0, age: 0.09, heartAge: 0 });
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
  assert.deepEqual(eyes(500), { kind: 'heart', weight: 1, star: 1, heart: 0, age: 0.27, heartAge: 0 });
  assert.deepEqual(eyes(590), { kind: 'heart', weight: 1, star: 0.5, heart: 0.5, age: 0.36, heartAge: 0.09 });
  assert.deepEqual(eyes(680), { kind: 'heart', weight: 1, star: 0, heart: 1, age: 0.45, heartAge: 0.18 });
  control.endStroke(820);
  assert.equal(eyes(980).weight, 0.5);
  assert.equal(eyes(1140), undefined);
  stroke(1500);
  assert.equal(eyes(1680).heartAge, 0.18);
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

test('短摸先完整亮起，随后的单击不触发星光，临近截止也不延长回应', () => {
  const { tap, stroke, eyes, control, ctx } = setup();
  const { end } = stroke(0);
  control.endStroke(60);
  assert.equal(eyes(90).heart, 0.5);
  assert.equal(tap(125).end, end);
  assert.equal(eyes(180).heart, 1);
  assert.equal(eyes(300).heart, 1);
  control.tick(390, ctx);
  assert.equal(control.sample(hero, 390, ctx).stroke, null);
  assert.equal(eyes(460).heart, 0.5);
  assert.equal(eyes(620), undefined);
  assert.equal(stroke(end - 200).end, end);
  control.endStroke(end - 190);
  assert.equal(eyes(end - 120).heart, 1);
  assert.ok(eyes(end - 15).heart < 0.1);
  assert.equal(eyes(end), undefined);
});

test('星光最后一帧改摸头，首帧继承当前亮度，收势中再次摸头也不跳变', () => {
  const { tap, stroke, eyes, control } = setup();
  tap(0);
  tap(200);
  const before = eyes(2184);
  assert.ok(before.star > 0 && before.star < 0.01);
  stroke(2184);
  assert.equal(eyes(2184).star, before.star);
  assert.equal(eyes(2184).age, before.age);
  assert.equal(eyes(2364).heart, 1);
  control.endStroke(2500);
  const fading = eyes(2660);
  assert.equal(fading.heartAge, 0.476);
  stroke(2660);
  assert.deepEqual(eyes(2660), fading);
  assert.equal(eyes(2840).heart, 1);
  assert.equal(eyes(2840).heartAge, 0.656);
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

// 眼神附着在原眼睛和面颊的曲面上。眼眶、眼线、眉毛和描边没有着色标记。
function checkSurface(eyes, face) {
  const g = eyes.geometry, parts = eyeSurfaces(g);
  const uv = g.attributes.expressionUV;
  assert.equal(uv.count, g.attributes.position.count);
  for (const sign of [-1, 1]) {
    const side = parts.filter((p) => p.sign === sign);
    const center = side[1].start;
    assert.equal(uv.getX(center), 0);
    assert.equal(uv.getY(center), 0);
    assert.equal(side.length, 5);
    for (const [k, { start, end }] of side.entries()) {
      const zone = [0, 1, 2, 3, 0][k];
      for (let i = start; i < end; i++) {
        assert.equal(uv.getZ(i), zone);
        assert.ok(Number.isFinite(uv.getX(i) + uv.getY(i)));
      }
    }
  }
  const zones = face.geometry.attributes.expressionUV, skin = face.userData.skinMap;
  const allowed = new Set();
  for (let j = 0; j < skin.length; j += 3)
    if (skin[j + 2] === 1) for (let i = skin[j]; i < skin[j] + skin[j + 1]; i++) allowed.add(i);
  let count = 0;
  for (let i = 0; i < zones.count; i++) {
    if (!zones.getZ(i)) continue;
    assert.ok(allowed.has(i));
    assert.equal(zones.getZ(i), 4);
    count++;
  }
  assert.ok(count > 0);
}

test('主线程和后台模型共用原曲面，满星微睁、爱心微弯，切换不闪闭，眨眼与取消清零', async () => {
  const lib = await modelFor(hero);
  const source = lib.createActor(T, { detail: 0.54 });
  const worker = lib.createActor(T, { model: unpackModel(structuredClone(packModel(source.model).packed)) });
  for (const actor of [source, worker]) {
    const eyes = actor.model.getObjectByName('Eyes'), face = actor.model.getObjectByName('Face');
    const original = eyes.material;
    const attributes = [eyes, face].flatMap(({ geometry: g }) => [g.attributes.position, g.attributes.color]);
    const before = attributes.map((attr) => attr.array.slice());
    const rig = characterRig(actor);
    const { Daily, Wonder, Crescent, Blink } = eyes.morphTargetDictionary;
    const w = eyes.morphTargetInfluences, material = eyes.material, signal = material.userData.expression;
    const { control, tap, stroke, ctx } = setup();
    // 对同一角色按给定时间取样。
    const sample = (now) => control.sample(hero, now, ctx);
    let disposed = 0;
    material.addEventListener('dispose', () => disposed++);
    try {
      assert.notEqual(material, original);
      assert.equal(material, face.material);
      checkSurface(eyes, face);
      const shader = { ...T.ShaderLib.basic, uniforms: {} };
      material.onBeforeCompile(shader);
      assert.equal(shader.uniforms.expression.value, signal);
      const { heartAge } = shader.uniforms;
      assert.equal(heartAge, material.userData.heartAge);
      assert.match(shader.vertexShader, /expressionUV/);
      assert.match(shader.fragmentShader, /uniform vec3 expression/);
      tap(0);
      rig.expression(hero, 1, sample(220));
      const previous = w.slice();
      tap(220);
      rig.expression(hero, 1, sample(220));
      assert.deepEqual(w, previous);
      for (let t = 220; t <= 400; t += 10) {
        rig.expression(hero, 1, sample(t));
        assert.ok(w[Wonder] <= 0.6);
      }
      rig.expression(hero, 1, sample(599));
      assert.equal(signal.x, 1);
      assert.equal(heartAge.value, 0);
      assert.ok(w[Wonder] > 0.3 && w[Wonder] < 0.8);
      const fullStar = w[Wonder];
      stroke(600);
      rig.expression(hero, 1, sample(600));
      assert.equal(w[Wonder], fullStar);
      assert.equal(w[Crescent], 0);
      control.endStroke(660);
      for (let t = 600; t <= 1220; t += 10) {
        rig.expression(hero, 1, sample(t));
        assert.ok(w[Crescent] < 0.25 && w[Wonder] <= fullStar);
        assert.ok(Math.abs(w[Daily] + w[Wonder] + w[Crescent] - 1) < 1e-6);
        if (t === 690) {
          assert.deepEqual(signal.toArray(), [0.5, 0.5, 0.47]);
          assert.equal(heartAge.value, 0.09);
        }
        if (t === 780) assert.ok(signal.y === 1 && w[Crescent] > 0.05);
      }
      assert.equal(w[Daily], 1);
      assert.equal(signal.length(), 0);
      assert.equal(heartAge.value, 0);
      // 旧预览只带 kind、weight；夜色仍由角色原材质统一控制。
      actor.setNight(true);
      assert.ok(material.color.equals(original.color));
      const old = { specialEyes: { kind: 'heart', weight: 1 }, age: 0.55, strength: 1 };
      rig.expression(hero, 1, old);
      assert.ok(w.every(Number.isFinite) && signal.y === 1 && w[Crescent] > 0);
      assert.equal(heartAge.value, old.age);
      rig.expression(hero, 3.18, old);
      assert.equal(w[Blink], 1);
      assert.equal(signal.length(), 0);
      assert.equal(heartAge.value, 0);
      stroke(1500);
      rig.expression(hero, 4, sample(1720));
      assert.equal(signal.y, 1);
      control.cancel();
      rig.expression(hero, 4, sample(1740));
      assert.equal(signal.length(), 0);
      assert.equal(w[Daily], 1);
      attributes.forEach((attr, i) => assert.deepEqual(attr.array, before[i]));
    } finally { rig.dispose(); }
    assert.equal(disposed, 1);
  }
});
