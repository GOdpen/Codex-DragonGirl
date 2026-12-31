import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../plugins/room/view/vendor/three.module.min.js';
import { orbitCamera } from '../../plugins/room/view/camera.js';
import { cityBounds } from '../../plugins/room/view/city/places.js';
import { defaults } from '../../plugins/room/view/layout.js';
import { hero, modelFor, neighbors } from '../../plugins/room/view/life/roster.js';
import { simulation } from '../../plugins/room/view/life/simulation.js';
import { excursions } from '../../plugins/room/view/life/excursions.js';
import { feeling } from '../../plugins/room/view/life/gathering.js';
import { person } from '../../plugins/room/view/life/movement.js';
import { characterRig } from '../../plugins/room/view/life/rig.js';
import { poseActor } from '../../plugins/room/view/life/poses.js';
import { moodBubbles } from '../../plugins/room/view/life/bubbles.js';
import { nameplates } from '../../plugins/room/view/life/nameplates.js';
import { createController, interactionContext } from '../../plugins/room/view/interaction/controller.js';

const width = 1200, height = 800;
// 用最小的节点模型记录姓名与气泡的布局结果。
function node() {
  return {
    children: [], dataset: {}, style: { setProperty(k, v) { this[k] = v; } },
    append(child) { this.children.push(child); }, remove() {}, setAttribute() {},
  };
}

test('地图真实路程、连续跟随与转弯中，姓名和气泡跟随本帧头部，避让后回位', async () => {
  const target = {
    ...node(), ownerDocument: { createElement: node, createElementNS: node },
    clientWidth: width, clientHeight: height,
  };
  const names = nameplates(), moods = moodBubbles(target);
  const lens = orbitCamera(target, () => {}, {
    fov: 11, near: 9, far: 4650, bounds: cityBounds, framingSpan: 280,
    center: [0, 1.04, 0.11], height: 1.781, frontHeight: 1.235,
    extra: [[0, 8.281, -0.684]], yaw: 0.098, pitch: 0.832, zoom: 3.6,
    minZoom: 0.922, maxZoom: 11.321, minPitch: 0.554, panBounds: cityBounds, panRange: 106,
  });
  const camera = lens.camera;
  camera.aspect = width / height;
  lens.home();
  const epoch = new Date(2026, 5, 1, 22, 1).getTime(), c = createController();
  let now = 0;
  const sim = simulation(defaults(), null, {
    now: epoch, seed: 17, excursions, shouldHold: c.shouldHold, monotonic: () => now,
  });
  const { state, shifts, town } = sim, { scale } = town;
  state.party.push(person(neighbors[0], state.party[0]));
  town.outside();
  state.walkers = [];
  assert.ok(town.travel('market'));
  const actors = [];
  for (const p of state.party) {
    const lib = await modelFor(p.id);
    const rig = characterRig(lib.createActor(T, { detail: p.id === hero ? 0.54 : 0.445, height: 1.25 }));
    actors.push({ id: p.id, p, rig, label: { ...node(), pinWidth: 52 } });
  }
  const [lead, friend] = actors;
  // 读取当前人物、场景与相机组成的交互上下文。
  const ctx = () => interactionContext({ ...lead, state, shifts, place: 'map', camera });
  // 模拟同一角色的点击次数和输入时间。
  const tap = (count) => c.accept({ kind: 'tap', id: hero, part: 'whole', at: now, count }, ctx());
  const records = [];
  try {
    for (let frame = 0; frame < 320; frame++) {
      now += 40;
      c.tick(now, ctx());
      sim.advance(epoch + now, true);
      if (state.place !== 'map') break;
      const p = lead.p;
      if (frame === 1) lens.target.set(p.x, 0.35, p.z);
      lens.orbit(0.89, 0.17 * Math.cos(frame / 50));
      lens.track(p.x, 0.35, p.z, 0.04);
      lens.update();
      if (frame === 8 || frame === 167 || frame === 235) tap(1);
      if (frame === 11) tap(2);
      const items = [], pins = [];
      for (const a of actors) {
        const { id, rig, p } = a;
        const emotion = (id === hero && c.sample(id, now, ctx())) || feeling(state, p);
        const pos = poseActor(rig, p, null, state.clock, scale, emotion);
        pins.push({ ...a, pos, base: pos.y, mood: emotion?.strength > 0.01 });
        if (emotion) items.push({ id, rig, emotion });
      }
      const head = lead.rig.bones.Head.getWorldPosition(new T.Vector3());
      head.y += 0.173 * scale;
      head.applyMatrix4(camera.matrixWorldInverse);
      const radius = -0.49 * scale * height * 0.5 * camera.projectionMatrix.elements[5] / head.z;
      head.applyMatrix4(camera.projectionMatrix);
      const x = (1 + head.x) * width / 2, y = (1 - head.y) * height / 2 - radius;
      const blocked = frame >= 8 && frame < 16;
      const reserved = [{ left: width - 61, right: width, top: height - 240, bottom: height }];
      if (blocked) reserved.push({ left: x - 25, right: x + 25, top: y - 110, bottom: y - 5 });
      const space = { width, height, reserved };
      names(pins, camera, space, scale, c.activeId);
      moods.show(items, camera, scale, pins, space, c.activeId);
      const seen = {};
      for (const el of target.children) {
        if (el.hidden) continue;
        const [u, v] = el.style.transform.match(/-?\d+(?=px)/g).map(Number);
        const owner = pins.find((pin) => pin.id === el.dataset.actor);
        const { anchor } = owner;
        const tx = parseFloat(el.style['--far-x']), ty = parseFloat(el.style['--far-y']);
        const dot = Math.hypot(tx, ty), distance = Math.hypot(anchor.x - u, anchor.y - v);
        assert.ok(dot > 25 && dot < 29);
        assert.ok((tx * (anchor.x - u) + ty * (anchor.y - v)) / (distance * dot) > 0.9999);
        const nameBoxes = pins.filter((pin) => !pin.label.hidden).map(({ label }) => {
          const { x, y } = label.lastPosition;
          return { left: x - 26, right: x + 26, top: y - 10, bottom: y + 10 };
        });
        for (const box of [...nameBoxes, ...reserved, ...pins.map((pin) => pin.body)]) {
          assert.ok(u + 20 <= box.left || u - 20 >= box.right || v + 17 <= box.top || v - 17 >= box.bottom);
          assert.ok(u + tx <= box.left || u + tx >= box.right || v + ty <= box.top || v + ty >= box.bottom);
        }
        seen[el.dataset.actor] = { u, v, tx, ty };
      }
      records.push({ frame, x, y, name: lead.label.lastPosition, blocked, seen, yaw: p.yaw,
        interaction: !!items.find((v) => v.id === hero && v.emotion.strength > 0.01),
        planted: c.sample(hero, now, ctx())?.planted,
        natural: !!items.find((v) => v.id === friend.id && v.emotion.strength > 0.01) });
    }
    assert.equal(records.length, 320);
    assert.ok(new Set(records.map((r) => r.yaw)).size > 5, '实际路线经过转弯');
    assert.ok(records.filter((r) => r.natural).length > 40);
    assert.ok(records.filter((r) => r.interaction).length >= 80);
    for (const r of records) {
      assert.equal(!!r.seen[friend.id], r.natural, '自然表情不要因为切换优先级而闪断');
      assert.equal(!!r.seen[hero], r.interaction, '行进点击回应不串人、不闪断');
      if (r.name) assert.ok(Math.abs(r.name.x + r.name.dx - r.x) <= 0.51);
      if (r.blocked) assert.ok(Math.abs(r.x - r.seen[hero].u) > 45);
    }
    const initial = records.slice(16, 35);
    assert.ok(records.every((r) => !r.planted), '地图交互全程跟随移动头骨，不改变步态');
    let offset = Infinity;
    for (const r of initial) {
      const d = Math.abs(r.x - r.seen[hero].u);
      assert.ok(d <= offset + 1 && (offset === Infinity || offset - d <= 10.1));
      if (r.frame >= 22) assert.ok(d <= 0.51, '避让结束 240 毫秒后头顶水平误差至多半像素');
      offset = d;
    }
    assert.equal(state.journey.entry, 'market');
    moods.clear();
    assert.ok(target.children.every((el) => el.hidden));
  } finally {
    moods.dispose();
    for (const a of actors) a.rig.dispose();
  }
});
