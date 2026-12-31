import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../plugins/room/view/vendor/three.module.min.js';
import { hero, modelFor } from '../../plugins/room/view/life/roster.js';
import { packModel, unpackModel } from '../../plugins/room/view/life/model-data.js';
import { characterRig } from '../../plugins/room/view/life/rig.js';
import { pickSkin, preparePicking } from '../../plugins/room/view/interaction/pick-skin.js';
import { indexScenery, surfaceBlocks } from '../../plugins/room/view/interaction/pick-static.js';
import { blocked } from '../../plugins/room/view/interaction/input.js';

// 用原生 Three 的最近交点校验精度。用真实顶点计算次数检查工作量，避免依赖测试机帧率。
function compare(meshes, ray) {
  const original = [], fast = [];
  let total = 0, evaluated = 0;
  for (const mesh of meshes) {
    mesh.computeBoundingSphere();
    mesh.raycast(ray, original);
    total += mesh.geometry.attributes.position.count;
    const visit = mesh.getVertexPosition;
    mesh.getVertexPosition = function (i, v) {
      evaluated++;
      return visit.call(this, i, v);
    };
    try {
      pickSkin(mesh, ray, fast);
    } finally {
      delete mesh.getVertexPosition;
    }
  }
  // 按距离取射线上最近的交点。
  const nearest = (hits) => hits.sort((a, b) => a.distance - b.distance)[0];
  const a = nearest(original), b = nearest(fast);
  assert.equal(a?.object.name, b?.object.name);
  if (a) {
    assert.ok(a.point.distanceTo(b.point) < 1e-6);
    assert.ok(Math.abs(a.distance - b.distance) < 1e-6);
  }
  assert.ok(evaluated < total / 2, `本次计算 ${evaluated} / ${total} 个顶点`);
  return !!a;
}

test('工作线程移交的分区与真实蒙皮相符，换姿势、闭眼和场景缩放后重新判定', async () => {
  const lib = await modelFor(hero);
  const actor = lib.createActor(T, { detail: 0.54, height: 1.25 });
  const { packed, buffers } = packModel(actor.model, true);
  assert.ok(packed.meshes.some((m) => m.picking?.length));
  const model = unpackModel(structuredClone(packed, { transfer: buffers }));
  actor.dispose();
  const rig = characterRig(lib.createActor(T, { model, height: 1.25 }));
  try {
    preparePicking(model);
    const meshes = model.children.filter((m) => m.isSkinnedMesh);
    const ray = new T.Raycaster();
    for (const [clip, yaw, scale, clock] of [['Idle', 0, 1, 0], ['Bench', 0.73, 1, 3.18], ['Walk', -1, 0.3, 1]]) {
      rig.sample(clip, 0.34);
      rig.expression(hero, clock, { strength: 1, icon: 'excited', age: 0.4 });
      rig.root.rotation.y = yaw;
      rig.root.scale.setScalar(scale);
      rig.root.position.set(-2, 0.1, 1.5);
      rig.root.updateMatrixWorld(true);
      const head = rig.bones.Head.getWorldPosition(new T.Vector3());
      const front = head.clone().add(new T.Vector3(0, 0.1 * scale, 3));
      ray.set(front, new T.Vector3(0, 0, -1));
      assert.ok(compare(meshes, ray), clip);
      ray.ray.origin.x += 1.8;
      assert.equal(compare(meshes, ray), false);
    }
  } finally { rig.dispose(); }
});

test('街景只挡住射线前段，末尾分组、组内起点和实例变动仍按真实几何判断', () => {
  const view = { world: new T.Scene(), life: { world: new T.Scene() } };
  const shape = new T.BoxGeometry(), material = new T.MeshBasicMaterial();
  const blocks = new T.InstancedMesh(shape, material, 67);
  const matrix = new T.Matrix4();
  for (let i = 0; i < blocks.count; i++) blocks.setMatrixAt(i, matrix.makeTranslation(i + 10, 0, 0));
  blocks.setMatrixAt(64, matrix.makeTranslation(0, 0, -4));
  blocks.setMatrixAt(65, matrix.makeTranslation(-2, 0, 3));
  blocks.position.x = 1;
  view.world.add(blocks);
  view.world.updateMatrixWorld(true);
  indexScenery(blocks);
  const ray = new T.Raycaster(new T.Vector3(1, 0, 0), new T.Vector3(0, 0, -1));
  try {
    assert.equal(blocked(view, ray, 3), false);
    assert.equal(blocked(view, ray, 4), true);
    ray.ray.origin.x = 0;
    assert.equal(blocked(view, ray, 8), false);
    blocks.setMatrixAt(1, matrix.makeTranslation(-1, 0, -2));
    blocks.instanceMatrix.needsUpdate = true;
    assert.equal(blocked(view, ray, 3), true);
    material.transparent = true;
    assert.equal(blocked(view, ray, 3), false);
  } finally {
    blocks.dispose();
    material.dispose();
    shape.dispose();
  }
});

test('合批遮挡与 Three 一致，覆盖正背面、非等比缩放、无索引和近裁面', () => {
  const grid = new T.PlaneGeometry(4, 4, 43, 24);
  const material = new T.MeshBasicMaterial(), flat = grid.toNonIndexed();
  const ray = new T.Raycaster(new T.Vector3(0, 0, 1), new T.Vector3(0, 0, -1));
  try {
    for (const geometry of [grid, flat]) {
      const mesh = new T.Mesh(geometry, material);
      mesh.rotation.y = 0.43;
      mesh.scale.set(0.9, 1.3, 1.5);
      mesh.position.z = -2;
      mesh.updateMatrixWorld(true);
      for (const side of [T.FrontSide, T.BackSide, T.DoubleSide]) {
        material.side = side;
        for (const x of [-1.1, 0, 1.6, 1.93]) {
          ray.ray.origin.x = x;
          for (const [near, end] of [[0, 2], [0, 5], [4.5, 5]]) {
            ray.near = near;
            const hits = ray.intersectObject(mesh, false);
            assert.equal(surfaceBlocks(mesh, ray, end), hits.some((h) => h.distance < end));
          }
        }
      }
      geometry.setDrawRange(0, 3);
      assert.equal(surfaceBlocks(mesh, ray, 5), undefined);
    }
  } finally {
    grid.dispose();
    flat.dispose();
    material.dispose();
  }
});

// 无界面模拟同一家具网格原地改动顶点，新的遮挡应立即生效。
test('大网格更新顶点后同时刷新遮挡分区和外层包围球', () => {
  const grid = new T.PlaneGeometry(3, 3, 40, 24);
  const material = new T.MeshBasicMaterial();
  const mesh = new T.Mesh(grid, material);
  const ray = new T.Raycaster(new T.Vector3(10, 0, 1), new T.Vector3(0, 0, -1));
  try {
    assert.equal(surfaceBlocks(mesh, ray, 2), false);
    const pos = grid.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setX(i, pos.getX(i) + 10);
    pos.needsUpdate = true;
    assert.equal(surfaceBlocks(mesh, ray, 2), true);
  } finally {
    grid.dispose();
    material.dispose();
  }
});
