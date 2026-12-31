import * as T from '../vendor/three.module.min.js';

// 窗外街景是一整批数千个实例，整批包围球覆盖住宅。只给建成后固定的街景建立索引。
const fixed = new WeakMap();
const stride = 32;
const matrix = new T.Matrix4(), box = new T.Box3(), point = new T.Vector3();

// 合批后的静态网格可能横跨整层。局部坐标下按连续的三角形分段，物件平移或转动时
// 只变换射线，不改动渲染几何或绘制区间。顶点和索引发生变化时重建。
const surfaces = new WeakMap(), step = 3 * 128;
const local = new T.Ray(), a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
const sphere = new T.Sphere();
// 顶点或索引改动时使整层缓存失效。外层包围球必须先刷新，否则射线可能提前被旧范围排除。
function surfaceIndex(g, pos, index) {
  const saved = surfaces.get(g);
  if (saved && saved.pos === pos && saved.index === index &&
      saved.vertices === pos.version && saved.indices === index?.version && g.boundingSphere) return saved;
  g.computeBoundingSphere();
  const entry = { pos, index, vertices: pos.version, indices: index?.version, groups: null };
  surfaces.set(g, entry);
  return entry;
}

// 射线穿过外层包围球后才为该批网格划分局部区域。
function chunks(pos, index, count) {
  const groups = [];
  for (let start = 0; start < count; start += step) {
    const bounds = new T.Box3(), end = Math.min(start + step, count);
    for (let i = start; i < end; i++)
      bounds.expandByPoint(point.fromBufferAttribute(pos, index ? index.getX(i) : i));
    groups.push(bounds);
  }
  return groups;
}

// 按实际材质朝向和遮挡距离精测命中的静态分区。
export function surfaceBlocks(mesh, ray, distance) {
  const g = mesh.geometry, pos = g.attributes.position, index = g.index;
  const count = index?.count ?? pos?.count;
  if (!count || count < 3000 || mesh.raycast !== T.Mesh.prototype.raycast ||
      Array.isArray(mesh.material) || g.morphAttributes.position?.length ||
      pos.usage !== T.StaticDrawUsage || g.drawRange.start !== 0 || g.drawRange.count < count) return;
  const entry = surfaceIndex(g, pos, index);
  sphere.copy(g.boundingSphere).applyMatrix4(mesh.matrixWorld);
  if (!ray.ray.intersectsSphere(sphere) ||
      ray.ray.origin.distanceToSquared(sphere.center) > (distance + sphere.radius) ** 2) return false;
  const groups = entry.groups ??= chunks(pos, index, count);
  local.copy(ray.ray).applyMatrix4(matrix.copy(mesh.matrixWorld).invert());
  const side = mesh.material.side;
  for (let k = 0; k < groups.length; k++) {
    if (!local.intersectsBox(groups[k])) continue;
    const first = k * step, end = Math.min(first + step, count);
    for (let j = first; j < end; j += 3) {
      a.fromBufferAttribute(pos, index ? index.getX(j) : j);
      b.fromBufferAttribute(pos, index ? index.getX(j + 1) : j + 1);
      c.fromBufferAttribute(pos, index ? index.getX(j + 2) : j + 2);
      const hit = side === T.BackSide ? local.intersectTriangle(c, b, a, true, point)
        : local.intersectTriangle(a, b, c, side !== T.DoubleSide, point);
      if (!hit) continue;
      const depth = point.applyMatrix4(mesh.matrixWorld).distanceTo(ray.ray.origin);
      if (depth >= ray.near && depth <= ray.far && depth < distance) return true;
    }
  }
  return false;
}

// 静态实例按组缓存局部边界，避免每次拾取扫描整座街区。
export function indexScenery(mesh) {
  const { geometry, instanceMatrix, count } = mesh;
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const groups = [];
  for (let first = 0; first < count; first += stride) {
    const bounds = new T.Box3();
    for (let i = first; i < Math.min(first + stride, count); i++) {
      mesh.getMatrixAt(i, matrix);
      bounds.union(box.copy(geometry.boundingBox).applyMatrix4(matrix));
    }
    groups.push(bounds);
  }
  fixed.set(mesh, { groups, count, version: instanceMatrix.version, proxy: new T.Mesh(geometry, mesh.material) });
}

// 只需知道眼前是否有遮挡。候选组内仍走原几何精测，首个挡住射线的实例即可结束。
// 未登记的实例（车船、水滴等）或更新过矩阵的批次继续走原有拾取。
export function sceneryBlocks(mesh, ray, distance, hits) {
  const entry = fixed.get(mesh);
  if (!entry || entry.version !== mesh.instanceMatrix.version || entry.count !== mesh.count) return;
  const { groups, count, proxy } = entry;
  proxy.material = mesh.material;
  for (let group = 0; group < groups.length; group++) {
    box.copy(groups[group]).applyMatrix4(mesh.matrixWorld);
    if (!box.containsPoint(ray.ray.origin) &&
        (!ray.ray.intersectBox(box, point) || point.distanceToSquared(ray.ray.origin) > distance * distance)) continue;
    const first = group * stride;
    for (let i = first; i < Math.min(first + stride, count); i++) {
      mesh.getMatrixAt(i, matrix);
      proxy.matrixWorld.multiplyMatrices(mesh.matrixWorld, matrix);
      hits.length = 0;
      proxy.raycast(ray, hits);
      if (hits.some((h) => h.distance < distance)) return true;
    }
  }
  return false;
}
