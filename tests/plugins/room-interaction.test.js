import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import * as T from '../../plugins/room/view/vendor/three.module.min.js';
import { orbitCamera } from '../../plugins/room/view/camera.js';
import { labels } from '../../plugins/room/view/labels.js';
import { characterRig } from '../../plugins/room/view/life/rig.js';
import { newLots } from '../../plugins/room/view/city/places.js';
import { moodBubbles } from '../../plugins/room/view/life/bubbles.js';
import { nameplates } from '../../plugins/room/view/life/nameplates.js';
import { modelFor, roster } from '../../plugins/room/view/life/roster.js';
import { actorGestures, actorPart, pickActor, wheelGestures, wheelPixels } from '../../plugins/room/view/interaction/input.js';
import { closeupCamera } from '../../plugins/room/view/interaction/closeup.js';
import { bindPrefs, readPrefs, preferenceKeys } from '../../plugins/room/view/interaction/settings.js';

test('滚动按起点分段，触控板累积和惯性只入镜一次，失败、禁用与空白退回锚点缩放', () => {
  assert.equal(wheelPixels({ deltaMode: 1, deltaY: -3 }, 800), -48);
  assert.equal(wheelPixels({ deltaMode: 2, deltaY: 1 }, 800), 160);
  assert.equal(wheelPixels({ deltaMode: 0, deltaY: 0.6 }, 800), 0.6);
  const wheels = wheelGestures();
  const picks = [], entered = [];
  // 为手势测试提供确定的命中结果。
  const pick = (x) => { picks.push(x); return x === 0 ? null : { id: x }; };
  // 记录入镜请求，同时模拟遮挡导致的失败。
  const enter = (ctx) => { entered.push(ctx.id); return ctx.id !== 3; };
  // 让不同强度的输入使用同一滚轮分流逻辑。
  const scroll = (px, x, now) => wheels.scroll(px, x, 210, now, pick, enter);
  assert.equal(scroll(0, 55, 0), null);
  for (let i = 0; i < 6; i++) assert.equal(scroll(-6, i + 1, i * 10), null);
  assert.deepEqual(picks, [1]);
  assert.deepEqual(entered, [1]);
  assert.equal(scroll(120, 2, 180), null);
  assert.equal(scroll(-120, 2, 230), null);
  assert.deepEqual(scroll(-100, 0, 400), { pixels: -100, x: 0, y: 210 });
  assert.deepEqual(scroll(-100, 1, 420), { pixels: -100, x: 0, y: 210 });
  assert.deepEqual(scroll(-100, 3, 600), { pixels: -100, x: 3, y: 210 });
  assert.deepEqual(scroll(50, 4, 760), { pixels: 50, x: 4, y: 210 });
  assert.equal(scroll(-10, 5, 950), null);
  wheels.cancel();
  assert.equal(scroll(-100, 2, 980), null, '失焦或切换场景后吞掉惯性');
  assert.equal(scroll(-100, 2, 1140), null);
  assert.equal(scroll(-16, 7, 1330), null);
  assert.deepEqual(scroll(3, 7, 1340), { pixels: 3, x: 7, y: 210 }, '触控板未触发即改向');
  assert.deepEqual(picks, [1, 0, 3, 5, 2, 7]);
  assert.deepEqual(entered, [1, 3, 2]);
});

test('角色手势只结算一次，按下再漂出、拖动、长按及抚摸分别归属', () => {
  const g = actorGestures();
  const whole = { id: 'a', part: 'whole', width: 100 };
  // 为手势测试提供确定的命中结果。
  const pick = () => whole;
  g.begin(whole, 0, 0, 0, true);
  assert.equal(g.release(0, 0, 100, pick).intent.count, 1);
  g.begin(whole, 0, 0, 200, true);
  assert.equal(g.release(0, 0, 250, pick).intent.count, 2);
  g.begin(whole, 0, 0, 310, true);
  assert.equal(g.release(0, 0, 330, () => ({ id: 'b' })).intent, undefined);
  g.begin(whole, 0, 0, 400, true);
  assert.equal(g.mode, 'candidate');
  assert.equal(g.hold(849, pick), undefined);
  assert.equal(g.hold(850, pick).kind, 'hold');
  assert.equal(g.mode, 'held');
  assert.equal(g.move(15, 0, 15, 880).owner, 'actor');
  assert.equal(g.release(15, 0, 930, pick).intent, undefined);
  assert.equal(g.release(15, 0, 930, pick), null);
  g.begin(whole, 0, 0, 990, true);
  assert.equal(g.move(5, 0, 5, 1030), null);
  assert.equal(g.hold(1700, pick), undefined);
  g.begin({ ...whole, part: 'head' }, 0, 0, 2000, false);
  const first = g.move(30, -10, 32, 2020);
  assert.equal(first.intent.kind, 'stroke');
  assert.equal(g.mode, 'stroke');
  assert.equal(first.dx, 0.3);
  assert.equal(first.dy, -0.1);
  assert.equal(g.move(305, -122, 400, 2200).dx, 1);
  assert.equal(g.release(305, -122, 2500, pick).stroke, true);
  assert.equal(g.mode, undefined);
  g.begin(whole, 0, 0, 2600, false);
  assert.equal(g.release(0, 0, 3500, pick).intent.kind, 'tap');
  g.begin(whole, 0, 0, 3600, true);
  g.cancel();
  assert.equal(g.release(0, 0, 4400, pick), null);
});

test('九个实际模型可命中，前景遮挡、隐藏与别墅楼层过滤生效', async () => {
  const camera = new T.PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(0, 0.86, 4);
  camera.updateMatrixWorld();
  const ray = new T.Raycaster();
  ray.setFromCamera({ x: 0, y: 0 }, camera);
  const scene = new T.Scene(), life = new T.Scene();
  const view = { world: scene, life: { world: life }, lens: { camera, cast: () => ray } };
  const wall = new T.Mesh(new T.BoxGeometry(2, 2, 0.2), new T.MeshBasicMaterial());
  scene.add(wall);
  wall.position.set(0, 1, 2);
  scene.updateMatrixWorld(true);
  for (const { id } of roster) {
    const rig = characterRig((await modelFor(id)).createActor(T, { detail: 0.445, height: 1.25 }));
    life.add(rig.root);
    rig.sample('Idle', 0.3);
    rig.root.updateMatrixWorld(true);
    const targets = new Map([[id, rig]]);
    // 根据当前近景状态对真实模型执行射线拾取。
    const hit = (close) => pickActor(0, 0, view, targets, close);
    wall.visible = false;
    assert.equal(hit()?.part, 'whole', id);
    assert.equal(hit(id)?.id, id);
    assert.equal(ray.far, Infinity);
    wall.visible = true;
    assert.equal(hit(), null, '不能穿墙 ' + id);
    wall.material.transparent = true;
    assert.equal(hit()?.id, id);
    wall.material.transparent = false;
    wall.visible = false;
    for (const floor of ['outside', '2']) {
      view.section = { get: () => floor };
      assert.equal(hit(), null);
    }
    view.section = null;
    rig.root.visible = false;
    assert.equal(hit(), null);
    rig.dispose();
  }
  wall.geometry.dispose();
  wall.material.dispose();
});

test('脸颊使用头骨空间，背面不会误判为脸颊，角耳尾分开识别', () => {
  const head = new T.Bone();
  head.rotation.y = 0.74;
  const rig = { bones: { Head: head } };
  // 用指定网格和部位坐标验证命中分类。
  const part = (name, z, id) => actorPart(rig, {
    object: { name }, point: head.localToWorld(new T.Vector3(0.12, 0.06, z)),
  }, id);
  assert.equal(part('Face', 0.14), 'cheek');
  assert.equal(part('Face', -0.14), 'head');
  assert.equal(part('Horns', 0), 'horn');
  assert.equal(part('Fin_Ears', 0), 'ear');
  assert.equal(part('CatTail', 0), 'tail');
  assert.equal(part('Plume', 0), 'tail');
  assert.equal(part('Wing_Pins', 0), 'wing');
  assert.equal(part('Braid', 0, 'qwen-girl'), 'ornament');
  assert.equal(part('Hair_Bow', 0, 'claude-girl'), 'ornament');
  assert.equal(part('Pendant', 0, 'kimi-girl'), 'ornament');
  assert.equal(part('Pendant', 0, 'dragon-girl'), 'body');
  assert.equal(part('Dress', 0), 'body');
});

test('手动退镜沿当前视线后退，定位恢复常规跟随，切换场景后丢弃旧视角', () => {
  const canvas = { clientWidth: 1060, clientHeight: 700 };
  const lens = orbitCamera(canvas, () => {});
  lens.camera.aspect = canvas.clientWidth / canvas.clientHeight;
  lens.floor(1);
  lens.top();
  const scene = {
    current: 'home', level: 1, villaLevel: () => undefined,
    active: { lens, world: new T.Scene(), life: { world: new T.Scene() } },
  };
  const ctx = { id: 'visitor', generation: 1, p: {}, closeup: true,
    rig: { root: new T.Group(), bones: { Head: new T.Bone() } } };
  ctx.rig.bones.Head.position.set(1, 0.78, 1);
  let follow = true;
  const close = closeupCamera(scene, (next) => { follow = next; });
  // 推进镜头缓动至稳定帧后再比较取景位置。
  function settle() {
    for (let i = 0; i < 20; i++) lens.advance(i * 50);
    lens.update();
  }
  assert.ok(close.enter(ctx, follow));
  settle();
  assert.equal(follow, false);
  assert.ok(lens.snapshot().zoom > 5.41);
  assert.equal(close.enter(ctx, follow), false);
  lens.orbit(80, 20);
  lens.pan(35, -16);
  lens.update();
  const start = lens.snapshot();
  const axis = lens.camera.position.clone().sub(start.target).normalize();
  assert.ok(close.exit('manual'));
  assert.equal(close.exit('manual'), false);
  assert.equal(follow, false);
  assert.deepEqual(lens.snapshot(), start);
  let last = start.zoom;
  for (let i = 0; i < 34; i++) {
    lens.advance(i * 16);
    lens.update();
    const view = lens.snapshot();
    assert.ok(view.target.distanceTo(start.target) < 1e-8);
    assert.ok(lens.camera.position.clone().sub(start.target).normalize().distanceTo(axis) < 1e-8);
    assert.ok(view.zoom <= last && view.zoom >= last * 0.85);
    if (i === 14) assert.ok(view.zoom < start.zoom && view.zoom > 2.32);
    last = view.zoom;
  }
  assert.ok(Math.abs(last - 2.32) < 1e-8);
  assert.equal(lens.moving, false);
  assert.ok(close.enter(ctx, follow));
  settle();
  assert.ok(close.exit('locate'));
  lens.track(2, 0.64, 3, 0.01, 'returnHero');
  settle();
  assert.equal(lens.snapshot().zoom, 2.32);
  assert.ok(close.enter(ctx, false));
  settle();
  scene.active.lens = orbitCamera(canvas, () => {});
  const other = scene.active.lens.snapshot();
  assert.equal(close.track(ctx, 0.01, false), false);
  close.exit('invalid');
  assert.deepEqual(scene.active.lens.snapshot(), other);
});

test('独立室内外按当前状态进近景，地图和当班禁止。按头移动跟随，只有相机手势接管', async () => {
  const { interactionContext } = await import('../../plugins/room/view/interaction/controller.js');
  for (const place of ['map', 'home', 'market', 'ramen', ...Object.keys(newLots)]) {
    const canvas = { clientWidth: place === 'central' ? 430 : 1060, clientHeight: 700 };
    const lens = orbitCamera(canvas, () => {}, {
      bounds: [-6, 6, -4, 4], center: [0, 1.06, 0], height: 3.45, frontHeight: 1.08,
      zoom: 1.11, maxZoom: 5.57, fov: place === 'map' ? 11 : 30,
    });
    lens.camera.aspect = canvas.clientWidth / canvas.clientHeight;
    lens.home();
    const scene = { current: place, level: 1, villaLevel: () => undefined,
      active: { lens, world: new T.Scene(), life: { world: new T.Scene() } } };
    const root = new T.Group(), head = new T.Bone();
    root.add(head);
    head.position.set(0, 1, 0);
    const p = { id: 'visitor', mode: 'idle', level: 1 };
    const data = { id: p.id, p, place, state: { party: [p] }, rig: { root, bones: { Head: head } } };
    const ctx = interactionContext(data);
    const close = closeupCamera(scene, () => {});
    const prior = lens.snapshot();
    assert.equal(close.enter(interactionContext({ ...data, p: null, staff: true }), false), false);
    assert.equal(close.enter(ctx, false), place !== 'map', place);
    if (place === 'map') {
      assert.deepEqual(lens.snapshot(), prior);
      continue;
    }
    for (let i = 0; i < 20; i++) lens.advance(i * 50);
    lens.update();
    for (let i = 0; i < 90; i++) {
      root.position.x += 0.017;
      assert.equal(close.track(ctx, 1 / 60, i < 8 ? 'candidate' : 'stroke'), true);
      assert.ok(Math.abs(lens.snapshot().target.x - root.position.x) < 0.16, place);
    }
    const held = lens.snapshot();
    close.track(ctx, 1 / 60);
    assert.ok(lens.snapshot().target.distanceTo(held.target) < 0.03, '松手不能突然追赶');
    const manually = lens.snapshot();
    root.position.x += 1;
    close.track(ctx, 1 / 60, 'camera');
    close.track(ctx, 1 / 60, 'pinch');
    assert.deepEqual(lens.snapshot(), manually);
    assert.equal(close.track({ ...ctx, generation: 2 }, 1 / 60), false);
    close.exit('invalid');
    assert.deepEqual(lens.snapshot(), prior);
  }
});

// 使用真实相机投影和姓名排布，DOM 只负责记录两枚节点的坐标与可见状态。
test('地图气泡按人物跟随，临界避让保持同侧，完全遮挡、离场和重入不留残影', () => {
  // 用最小的节点模型记录姓名与气泡的布局结果。
  const node = () => ({
    children: [], style: { setProperty() {} }, dataset: {}, setAttribute() {},
    append(item) { this.children.push(item); }, remove() { this.removed = true; },
  });
  const width = 720, height = 400, scale = 0.5;
  const parent = { ...node(), ownerDocument: { createElement: node, createElementNS: node },
    clientWidth: width, clientHeight: height };
  const camera = new T.PerspectiveCamera(30, width / height, 0.1, 100);
  camera.position.set(0, 0.6, 20);
  camera.updateMatrixWorld();
  const bubbles = moodBubbles(parent), names = nameplates();
  const space = { width, height, reserved: [] };
  // 把屏幕横坐标换算为指定深度下的三维坐标。
  const project = (x) => (x - width / 2) * 40 / (height * camera.projectionMatrix.elements[5]);
  const a = { id: 'a', label: { ...node(), pinWidth: 50 } };
  const b = { id: 'b', label: { ...node(), pinWidth: 58 } };
  // 在同一帧中排布姓名和气泡并检查对应关系。
  function frame(positions, priority = 'a') {
    const pins = [], items = [];
    for (const [actor, x] of positions) {
      const pos = { x: project(x), z: 0 };
      const head = new T.Bone();
      head.position.set(pos.x, 1.03 * scale, 0);
      pins.push({ ...actor, pos, base: 0 });
      items.push({ id: actor.id, rig: { bones: { Head: head } },
        emotion: { age: 0, icon: 'happy', strength: 1 } });
    }
    names(pins, camera, space, scale);
    bubbles.show(items, camera, scale, pins, space, priority);
    const seen = new Map();
    for (const el of parent.children) {
      if (el.hidden) continue;
      const [x, y] = el.style.transform.match(/-?\d+(?=px)/g).map(Number);
      for (const rect of space.reserved)
        assert.ok(x + 20 <= rect.left || x - 20 >= rect.right || y + 28 <= rect.top || y - 17 >= rect.bottom);
      for (const { label } of pins) {
        if (label.hidden) continue;
        assert.ok(Math.abs(x - label.lastPosition.x) >= label.pinWidth / 2 + 20 ||
          y + 28 <= label.lastPosition.y - 10 || y - 17 >= label.lastPosition.y + 10);
      }
      seen.set(el.dataset.actor, { x, y });
    }
    return seen;
  }
  const first = frame([[a, 240]]).get('a');
  assert.ok(first);
  for (let i = 0; i < 36; i++) {
    const x = 240 + i;
    const left = first.x + i + (i % 2 ? 23 : 24);
    space.reserved = [{ left, right: left + 70, top: first.y - 14, bottom: first.y + 14 }];
    const now = frame([[a, x]]).get('a');
    assert.deepEqual(now, { x: first.x + i, y: first.y }, '边缘一个像素变化不能切侧');
  }
  space.reserved = [{ left: 0, right: width, top: 0, bottom: height }];
  assert.equal(frame([[a, 280]]).size, 0);
  space.reserved = [];
  assert.equal(frame([[a, 283]]).get('a').x, first.x + 43);
  assert.equal(frame([[a, -60]]).size, 0);
  for (let i = 0; i <= 80; i++) {
    const x = 180 + i * 4, y = 500 - i * 4;
    const seen = frame([[a, x], [b, y]], i % 2 ? 'a' : 'b');
    assert.equal(seen.size, 2, '交叉时尽量保留两人');
    assert.ok(Math.abs(seen.get('a').x - x) < 66);
    assert.ok(Math.abs(seen.get('b').x - y) < 66);
  }
  assert.equal(frame([]).size, 0);
  assert.deepEqual(frame([[a, 240]]).get('a'), first);
  bubbles.clear();
  assert.ok(parent.children.every((el) => el.hidden));
  bubbles.dispose();
  assert.equal(parent.children.length, 2);
  assert.ok(parent.children.every((el) => el.removed));
});

test('四项偏好的清单、六语、从属、写入失败和晚到回执', async () => {
  const manifest = JSON.parse(await fs.readFile(new URL('../../plugins/room/package/manifest.json', import.meta.url)));
  const prefs = readPrefs({ interactionSound: false });
  assert.equal(prefs.interactionCloseup, true);
  assert.equal(readPrefs({ interactionCloseup: false }).interactionCloseup, false, '升级沿用旧近景开关');
  const nodes = new Map();
  for (const key of preferenceKeys) {
    const field = manifest.settings[key];
    assert.equal(field.type, 'boolean');
    assert.equal(field.default, true);
    for (const locale of Object.keys(manifest.name)) assert.equal(field.label[locale], labels(locale)[key]);
    nodes.set(key, { setAttribute(name, value) { this[name] = value; } });
  }
  const $ = (key) => nodes.get(key);
  let changes = 0, errors = 0;
  const api = { preference: async () => {} };
  const close = bindPrefs($, api, prefs, () => changes++, () => errors++);
  await $('interactionEnabled').onclick();
  assert.equal($('interactionSound').disabled, true);
  await $('interactionEnabled').onclick();
  assert.equal($('interactionSound')['aria-checked'], 'false');
  api.preference = async () => { throw Error('拒绝'); };
  await $('interactionEmotion').onclick();
  assert.equal(errors, 1);
  assert.equal(changes, 2);
  assert.equal(prefs.interactionEmotion, true);
  const pending = Promise.withResolvers();
  api.preference = () => pending.promise;
  const waiting = $('interactionCloseup').onclick();
  assert.equal($('interactionEnabled').disabled, true);
  close();
  pending.resolve();
  await waiting;
  assert.equal(changes, 2);
  assert.equal(prefs.interactionCloseup, true);
})
