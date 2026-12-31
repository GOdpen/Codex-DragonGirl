import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../plugins/room/view/vendor/three.module.min.js';
import { defaults, RISE } from '../../plugins/room/view/layout.js';
import { homeNavigator } from '../../plugins/room/view/life/home.js';
import { stations } from '../../plugins/room/view/life/stations.js';
import { roster, modelFor } from '../../plugins/room/view/life/roster.js';
import { characterRig } from '../../plugins/room/view/life/rig.js';
import { poseActor } from '../../plugins/room/view/life/poses.js';
import { person } from '../../plugins/room/view/life/movement.js';
import { offset } from '../../plugins/room/view/life/routes.js';
import { interval, keystroke, strokeCount, writing, scriptPoint } from '../../plugins/room/view/life/keys.js';
import { heldQuilt } from '../../plugins/room/view/life/quilt.js';
import { bedding } from '../../plugins/room/view/life/bedding.js';
import { mechanism, movingFurniture } from '../../plugins/room/view/life/mechanisms.js';
import { cups, serving } from '../../plugins/room/view/life/contact.js';

const layout = defaults(),
  find = stations(layout, homeNavigator(layout));
// 纯几何验收只在 Node 中运行，不读取系统输入，不创建窗口、图形上下文或音频设备。
function pose(rig, id, time, phase = 1) {
  const site = find(id);
  const p = Object.assign(person(rig.id, site.access, site.yaw), {
    mode: phase === 1 ? 'use' : 'enter',
    site: id,
    time,
    phase,
  });
  poseActor(rig, p, site, 0);
  rig.root.updateMatrixWorld(true);
}
// 实际手腕和蒙皮指腹换算到世界坐标，不用动作代码返回的目标坐标代替接触结果。
function hand(rig, sign, tip) {
  return rig.root.localToWorld(rig.joint(sign > 0 ? 'HandL' : 'HandR').add(tip));
}
// 近景对齐误差以米计，失败时同时列出角色、设备、帧和毫米距离。
function check(actual, desired, where, tolerance = 0.001) {
  const error = actual.distanceTo(desired);
  assert.ok(error < tolerance, where + ' 相差 ' + (error * 1000).toFixed(3) + ' mm');
}
// 按物理键盘的行列和白键铰链计算受压的高度，验证连续左右手切换和屏幕文字计数。
function checkKeys(rig, id) {
  const piano = id === 'grand',
    period = piano ? 0.245 : interval;
  const [x, z] = layout[id];
  for (let i = 0; i < 34; i++) {
    const time = 0.117 + i * period,
      sign = i % 2 ? -1 : 1;
    pose(rig, id, time);
    const key = keystroke(sign, time, piano);
    assert.ok(key.down > 0.999);
    if (!piano) assert.equal(strokeCount(time), i + 1);
    const actual = hand(rig, sign, rig.fingertip(sign).pad);
    const desired = piano
      ? new T.Vector3(
          x + key.x,
          2 * RISE + 0.843 + 0.0285 * Math.cos(0.083) - 0.014 - (1.179 - 1.037) * Math.tan(0.083),
          z + 1.179,
        )
      : new T.Vector3(x - 0.1 + key.x, 0.704 + 0.047 + 0.007 - 0.008, z + 0.704 + key.z);
    check(actual, desired, rig.id + ' ' + id + ' ' + i);
  }
}
// 按书本本身的书脊位置、倾角、缩放和行距，检查手中的笔尖是否到达正在绘制的纸面。
function checkInk(rig) {
  const { book, tip, top } = writing,
    [x, z] = layout.studyTable;
  for (let row = 0; row < writing.lines; row++) {
    for (const [portion, progress] of [
      [0, 0],
      [0.5, 0.5],
      [1, 1],
    ]) {
      pose(rig, 'studyTable', (row + portion * 0.787) / 0.92);
      const pt = scriptPoint(row, progress);
      const work = new T.Vector3(pt.x, book.paper, pt.z).applyAxisAngle(new T.Vector3(0, 0, 1), book.tilt);
      check(
        hand(rig, -1, new T.Vector3(...tip)),
        new T.Vector3(x - book.x - work.x, 2 * RISE + (book.y + work.y) * top, z - book.z - work.z),
        rig.id + ' 写字 ' + row + ' ' + portion,
      );
    }
  }
}
// 两床均检查揭被、扶住被角和两手将被子拉向颈侧的中间帧。
function checkCovers(rig, id) {
  const [x, z] = layout[id];
  for (const phase of [0.12, 0.145, 0.19, 0.23, 0.26, 0.6, 0.64, 0.68, 0.72, 0.75, 0.79]) {
    pose(rig, id, 0, phase);
    for (const sign of [-1, 1]) {
      if (sign < 0 && phase > 0.155 && phase < 0.6) continue;
      const pull = phase >= 0.6;
      const desired = new T.Vector3(...heldQuilt(phase, 1, sign, pull)).add(
        new T.Vector3(x, id === 'bed' ? 0 : RISE, z),
      );
      check(
        hand(rig, sign, new T.Vector3(0, pull ? 0.043 : 0.011, pull ? 0.024 : 0)),
        desired,
        rig.id + ' ' + id + ' ' + phase + ' ' + sign,
      );
    }
  }
}
test('九个真实骨架的指腹、琴键、笔尖和床品均在实际空间内相接', async () => {
  for (const { id } of roster) {
    const lib = await modelFor(id);
    const rig = characterRig(lib.createActor(T, { detail: 0.445, height: 1.25 }));
    try {
      rig.id = id;
      checkKeys(rig, 'desk');
      checkKeys(rig, 'grand');
      checkInk(rig);
      checkCovers(rig, 'bed');
      checkCovers(rig, 'guestBed');
    } finally {
      rig.dispose();
    }
  }
});

// 省掉材质生成和软枕纹路，仅搭建真实的被面、缎边和车线网格。
function group(parent, x = 0, y = 0, z = 0) {
  const q = new T.Group();
  parent.add(q);
  q.position.set(x, y, z);
  return q;
}
const kit = {
  group,
  // 无界面验收保留几何、法线和变形通道，不调用 WebGL。
  mesh(parent, geometry, color) {
    const mesh = new T.Mesh(geometry, new T.MeshStandardMaterial({ color }));
    parent.add(mesh);
    return mesh;
  },
};
test('试摆移动、旋转、复原时，可动部件与父物件始终对齐且保留拾取编号', () => {
  const world = new T.Group(), floor = group(world, 0, 2 * RISE, 0);
  const owner = group(floor, 2.45, 0, -3.5), keys = group(owner, 0.08, 0.73, 0.64);
  const piece = { id: 'grand', level: 3 }, pick = [], parts = movingFurniture(world);
  const key = kit.mesh(keys, new T.BoxGeometry(), 0xffffff);
  mechanism(owner, key, () => {});
  key.position.x = 0.17;
  const local = owner.worldToLocal(key.getWorldPosition(new T.Vector3()));
  parts.collect(owner, piece, pick);
  assert.deepEqual(pick, [key]);
  for (const [x, z, r] of [[2.45, -3.5, 0], [4.2, 1.8, 1], [3.7, 0, 3], [2.45, -3.5, 0]]) {
    owner.position.set(x, 0, z);
    owner.rotation.y = r * Math.PI / 2;
    parts.position(piece, owner);
    assert.equal(key.userData.piece, piece);
    const expected = owner.localToWorld(local.clone());
    assert.ok(key.getWorldPosition(new T.Vector3()).distanceTo(expected) < 1e-8);
  }
});
test('旋转的床从任一侧进出都使用原网格，揭被中断能归位，受力位置与抓点统一', () => {
  const world = new T.Group(),
    owner = group(world, -3, 0, 2),
    parts = movingFurniture(world),
    pick = [];
  owner.rotation.y = Math.PI * 0.5;
  const center = { x: -3, z: 2, level: 1, y: 0, yaw: owner.rotation.y };
  bedding(kit, owner, '#44556d', '#ecedfe', group, false);
  parts.collect(owner, { id: 'bed', level: 1 }, pick);
  const mesh = world.getObjectByName('bed-quilt');
  assert.ok(mesh);
  assert.equal(pick.length, 3);
  const original = mesh.geometry,
    vertex = new T.Vector3();
  for (const side of [-1, 1]) {
    const p = person('dragon-girl', offset(center, side * 1.49, 0.09));
    const uses = new Map([['bed', p]]);
    for (const phase of [0.08, 0.17, 0.32, 0.56, 0.62, 0.67, 0.8, 1, 0.74, 0.58, 0.31, 0.18]) {
      p.phase = phase;
      parts.update(1, uses);
      assert.equal(mesh, world.getObjectByName('bed-quilt'));
      assert.equal(mesh.geometry, original);
      const weights = mesh.morphTargetInfluences;
      assert.ok(weights.every((n) => n >= 0 && n <= 1));
      assert.ok(weights.reduce((a, b) => a + b, 0) <= 1.000001);
      assert.ok(pick.every((part) => part.morphTargetInfluences.every((n, i) => n === weights[i])));
      for (const sign of [-1, 1]) {
        const cuff = phase > 0.5;
        const j = cuff ? 40 + side * 13 + sign * 4 : 81 * (side === sign ? 17 : 9) + 40 + side * 35;
        mesh.getVertexPosition(j, vertex);
        check(vertex, new T.Vector3(...heldQuilt(phase, side, sign, cuff)), '被面 ' + phase, 0.000001);
      }
    }
    parts.update(1, new Map());
    assert.ok(pick.every((part) => part.morphTargetInfluences.every((n) => n === 0)));
  }
});
test('茶杯松手放回原杯垫，咖啡托盘先送出再举杯', () => {
  for (const cup of Object.values(cups)) {
    const start = serving(cup, 0);
    assert.ok(Math.abs(start.y - cup.y) < 1e-8 && Math.abs(start.z - cup.z) < 1e-8);
    assert.equal(start.tilt, 0);
    const ready = serving(cup, 0.76);
    assert.equal(ready.slide, cup.pull);
    assert.equal(ready.lift, 0);
    for (let i = 1, prior = start; i <= 100; i++) {
      const move = serving(cup, i / 100);
      assert.ok(Math.hypot(move.z - prior.z, move.y - prior.y) < 0.027);
      prior = move;
    }
    assert.ok(serving(cup, 1, 1.7).tilt > 0.3);
  }
});
