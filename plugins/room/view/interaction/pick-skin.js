import * as T from '../vendor/three.module.min.js';

// 模型按衣片、发束和笔画连续写入索引。按小段记录受各骨骼影响的顶点范围，
// 只缓存绑定姿势的静态数据。不同姿态、镜头和人物之间不复用命中结果。
const partitions = new WeakMap();
const batchSize = 96 * 3;

// 逐段统计影响顶点的骨骼和形变范围，供精测前筛选。
export function skinBounds(g) {
  const { position, skinIndex, skinWeight } = g.attributes;
  const index = g.index.array, shapes = g.morphAttributes.position ?? [];
  const seen = new Uint32Array(position.count);
  const low = new T.Vector3(), high = new T.Vector3(), delta = new T.Vector3();
  // 每行八个数，依次为索引段起点、骨骼编号和三维上下界。方便随模型直接移交缓冲。
  const rows = [];
  for (let start = 0; start < index.length; start += batchSize) {
    const end = Math.min(start + batchSize, index.length), bones = new Map();
    for (let j = start; j < end; j++) {
      const i = index[j];
      if (seen[i] === end) continue;
      seen[i] = end;
      low.fromBufferAttribute(position, i);
      high.copy(low);
      // 包含各相对形变通道在 [0, 1] 的全部组合，包括眨眼、坐下和裙摆收起。
      for (const shape of shapes) {
        delta.fromBufferAttribute(shape, i);
        low.x += Math.min(0, delta.x);
        low.y += Math.min(0, delta.y);
        low.z += Math.min(0, delta.z);
        high.x += Math.max(0, delta.x);
        high.y += Math.max(0, delta.y);
        high.z += Math.max(0, delta.z);
      }
      for (let k = 0; k < 4; k++) {
        if (!skinWeight.getComponent(i, k)) continue;
        const id = skinIndex.getComponent(i, k);
        let box = bones.get(id);
        if (!box) bones.set(id, box = new T.Box3());
        box.expandByPoint(low).expandByPoint(high);
      }
    }
    for (const [id, { min, max }] of bones)
      rows.push(start, id, min.x, min.y, min.z, max.x, max.y, max.z);
  }
  return new Float32Array(rows);
}

// 按几何对象共享静态数据，模型释放后索引跟随回收。
export function indexSkin(g, batches = skinBounds(g)) {
  partitions.set(g, batches);
  return batches;
}

// 眼睛和眉毛的形变在主线程才全部装好。没有工作线程时其余部件也在挂载时准备。
export function preparePicking(model) {
  model.traverse((mesh) => {
    const g = mesh.geometry;
    if (mesh.isSkinnedMesh && g.index && !partitions.has(g)) indexSkin(g);
  });
}

// 同一条射线内，多个三角形共用的顶点只做一次精确蒙皮。暂存空间按最大单件增长。
const vertices = [], stamps = [];
let serial = 0;
// 仅在本次射线检测中复用同一顶点的蒙皮结果。
function vertex(mesh, i) {
  if (stamps[i] !== serial) {
    stamps[i] = serial;
    mesh.getVertexPosition(i, vertices[i] ??= new T.Vector3());
  }
  return vertices[i];
}

const local = new T.Ray(), inverse = new T.Matrix4(), matrices = [];
const box = new T.Box3(), moved = new T.Box3(), point = new T.Vector3();

// 仅处理小屋使用的索引蒙皮。非常规材质、绘制范围或外插形变仍交给 Three。
export function pickSkin(mesh, ray, hits) {
  const g = mesh.geometry, weights = mesh.morphTargetInfluences;
  if (!g.index || Array.isArray(mesh.material) || mesh.material.side !== T.FrontSide ||
      g.drawRange.start !== 0 || g.drawRange.count < g.index.count ||
      (weights?.length && (!g.morphTargetsRelative || weights.some((w) => w < 0 || w > 1)))) {
    mesh.computeBoundingSphere();
    return mesh.raycast(ray, hits);
  }
  const rows = partitions.get(g) ?? indexSkin(g);
  const { bones, boneInverses } = mesh.skeleton;
  const index = g.index.array;
  local.copy(ray.ray).applyMatrix4(inverse.copy(mesh.matrixWorld).invert());
  serial++;
  let best = ray.far, closest;
  for (let i = 0; i < rows.length;) {
    const start = rows[i], end = Math.min(start + batchSize, index.length);
    // 蒙皮后的点是骨骼变换结果的加权平均，故必在这些包围盒的并集中。
    box.makeEmpty();
    for (; i < rows.length && rows[i] === start; i += 8) {
      const id = rows[i + 1];
      const item = matrices[id] ??= { transform: new T.Matrix4() };
      if (item.stamp !== serial) {
        item.stamp = serial;
        item.transform.multiplyMatrices(bones[id].matrixWorld, boneInverses[id])
          .premultiply(mesh.bindMatrixInverse).multiply(mesh.bindMatrix);
      }
      moved.min.fromArray(rows, i + 2);
      moved.max.fromArray(rows, i + 5);
      box.union(moved.applyMatrix4(item.transform));
    }
    if (!local.intersectsBox(box.expandByScalar(1e-5))) continue;
    for (let j = start; j < end; j += 3) {
      if (!local.intersectTriangle(vertex(mesh, index[j]), vertex(mesh, index[j + 1]),
          vertex(mesh, index[j + 2]), true, point)) continue;
      point.applyMatrix4(mesh.matrixWorld);
      const distance = ray.ray.origin.distanceTo(point);
      if (distance < ray.near || distance >= best) continue;
      best = distance;
      (closest ??= new T.Vector3()).copy(point);
    }
  }
  if (closest) hits.push({ object: mesh, distance: best, point: closest });
}
