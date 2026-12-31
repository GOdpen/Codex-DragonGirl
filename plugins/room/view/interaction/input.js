import * as T from '../vendor/three.module.min.js';

const holdDelay = 450,
  repeatDelay = 350;
export const dragThreshold = 5;

// WheelEvent 的像素、行和页统一为 CSS 像素。每个事件限制最大步幅。
export function wheelPixels(event, height) {
  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height : 1;
  return T.MathUtils.clamp(event.deltaY * unit, -160, 160);
}

// 每串滚动只认起点，保护刚进入或退出的近景，剩余惯性不能操作另一人或下一场景。
export function wheelGestures() {
  let group;
  // 吞掉本轮剩余惯性，避免误触下一目标。
  function cancel() {
    if (group) group = { at: group.at, consumed: true };
  }
  // 按起始位置累计滚轮输入，同一串滚动只尝试一次近景。
  function scroll(pixels, x, y, now, pick, enter) {
    if (!pixels) return null;
    if (!group || now - group.at >= 150) {
      group = { x, y, at: now, amount: 0, target: pixels < 0 ? pick(x, y) : null };
    }
    group.at = now;
    if (group.consumed) return null;
    if (group.target) {
      group.amount += pixels;
      if (pixels < 0 && group.amount > -36) return null;
      const target = group.target;
      group.target = null;
      if (pixels < 0 && enter(target)) {
        cancel();
        return null;
      }
      // 尚未达到入镜阈值就改向，丢弃未生效的向上意图，不能反而把场景拉近。
      if (pixels < 0) pixels = group.amount;
    }
    return pixels ? { pixels, x: group.x, y: group.y } : null;
  }
  return { scroll, cancel };
}

// 对每个网格仅扫描一次绑定姿势。蒙皮顶点是各骨骼变换结果的加权平均，
// 因此当前姿势的各骨骼包围盒取并集，仍然包含网格上的每个三角形。
const bounds = new WeakMap();
// 按骨骼缓存受影响顶点的局部范围。
function boneBoxes(mesh) {
  if (bounds.has(mesh)) return bounds.get(mesh);
  const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
  const byBone = new Map(), v = new T.Vector3();
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i).applyMatrix4(mesh.bindMatrix);
    for (let j = 0; j < 4; j++) {
      if (!skinWeight.getComponent(i, j)) continue;
      const id = skinIndex.getComponent(i, j);
      if (!byBone.has(id)) byBone.set(id, new T.Box3());
      byBone.get(id).expandByPoint(v);
    }
  }
  bounds.set(mesh, byBone);
  return byBone;
}

// 眼睛等真实形变通道使用原生逐顶点边界。其余只更新骨骼变换，射线命中后再精测。
function skinFilter(ray) {
  const box = new T.Box3(), moved = new T.Box3(), matrix = new T.Matrix4();
  return (mesh) => {
    if (mesh.geometry.morphAttributes.position?.length) {
      mesh.computeBoundingSphere();
      return true;
    }
    box.makeEmpty();
    const { bones, boneInverses } = mesh.skeleton;
    for (const [i, bind] of boneBoxes(mesh)) {
      matrix.multiplyMatrices(bones[i].matrixWorld, boneInverses[i]).premultiply(mesh.bindMatrixInverse);
      box.union(moved.copy(bind).applyMatrix4(matrix));
    }
    box.expandByScalar(0.001);
    box.getBoundingSphere(mesh.boundingSphere ??= new T.Sphere());
    return ray.ray.intersectsBox(box.applyMatrix4(mesh.matrixWorld));
  };
}

// 所有部位均来自实际命中的网格。脸颊还需在头骨局部坐标中排除后脑和额头。
export function actorPart(rig, hit, id) {
  const name = hit.object.name;
  if (name === 'Horns') return 'horn';
  if (name === 'Ears' || name === 'Fin_Ears') return 'ear';
  if (/Tail$|^Caudal_Fin$|^Plume$/.test(name)) return 'tail';
  if (name === 'Wing_Pins') return 'wing';
  if ((id === 'claude-girl' && ['Pendant', 'Hair_Bow', 'Sunburst'].includes(name)) ||
      (id === 'kimi-girl' && ['Pendant', 'Golden_Notes', 'Crescent_Bow', 'Prism'].includes(name)) ||
      (id === 'qwen-girl' && ['Hat_Ribbon', 'Braid', 'Braid_Ribbon', 'Earrings'].includes(name)))
    return 'ornament';
  if (name === 'Face' && rig.bones.Head) {
    const v = rig.bones.Head.worldToLocal(hit.point.clone());
    if (v.z > 0.04 && Math.abs(v.x) > 0.062 && v.y > -0.024 && v.y < 0.105) return 'cheek';
    return 'head';
  }
  return /^(Hair_|Eyes|Braid|Diadem|Ahoge|Hat_|Headband|Temple_|Maid_Bonnet|Beret_|Bonnet_)/.test(name)
    ? 'head'
    : 'body';
}

// 遮挡查询同时覆盖静态建筑和动态层。相机射线由场所共享，使用副本限制距离。
export function blocked(view, ray, distance) {
  const hits = [], sphere = new T.Sphere();
  let covered = false;
  // 跳过不可见物体，检测角色前方是否存在实体遮挡。
  function inspect(obj) {
    if (covered || !obj.isMesh || obj.isSkinnedMesh || !obj.layers.test(ray.layers)) return;
    const mat = obj.material;
    if (mat.visible === false || mat.transparent || mat.colorWrite === false) return;
    // 城市的静态实例已按街区分批，先排除射线段外的整批。车船的实例矩阵会随帧变化。
    if (obj.isInstancedMesh) {
      if (!obj.count) return;
      if (!obj.boundingSphere || obj.instanceMatrix.usage === T.DynamicDrawUsage) obj.computeBoundingSphere();
      sphere.copy(obj.boundingSphere).applyMatrix4(obj.matrixWorld);
      if (ray.ray.origin.distanceToSquared(sphere.center) > (distance + sphere.radius) ** 2 ||
          !ray.ray.intersectsSphere(sphere)) return;
    }
    hits.length = 0;
    obj.raycast(ray, hits);
    covered = hits.some((h) => h.distance < distance);
  }
  view.world.traverseVisible(inspect);
  if (!covered) view.life.world.traverseVisible(inspect);
  return covered;
}

// 只在按下、松手及长按确认时精测。先按整个角色的活动范围排除远处模型。
export function pickActor(x, y, view, targets, closeId) {
  if (!targets.size || ['outside', '2'].includes(view.section?.get())) return null;
  const ray = new T.Raycaster();
  ray.ray.copy(view.lens.cast(x, y).ray);
  ray.camera = view.lens.camera;
  ray.near = ray.camera.near;
  ray.far = ray.camera.far;
  let chosen = null;
  const center = new T.Vector3(),
    mayHit = skinFilter(ray),
    hits = [];
  for (const [id, rig] of targets) {
    if (!rig.root.visible) continue;
    rig.root.getWorldPosition(center);
    const scale = rig.root.scale.x;
    center.y += 0.54 * scale;
    if (ray.ray.distanceSqToPoint(center) > (1.64 * scale) ** 2) continue;
    rig.actor.model.traverseVisible((mesh) => {
      if (!mesh.isSkinnedMesh || mesh.material.visible === false) return;
      if (!mayHit(mesh)) return;
      hits.length = 0;
      mesh.raycast(ray, hits);
      for (const hit of hits) {
        if (hit.distance >= ray.far) continue;
        ray.far = hit.distance;
        chosen = { id, rig, hit };
      }
    });
  }
  if (!chosen || blocked(view, ray, ray.far - 0.001)) return null;
  const { id, rig, hit } = chosen;
  const part = closeId === id ? actorPart(rig, hit, id) : 'whole';
  const depth = -hit.point.clone().applyMatrix4(ray.camera.matrixWorldInverse).z;
  const width = (0.49 * rig.root.scale.x * ray.camera.projectionMatrix.elements[5]) / (2 * depth);
  return { id, part, distance: hit.distance, width };
}

// 画布保留指针捕获和镜头操作。这里仅持有一个候选和最近一次有效的点击。
export function actorGestures() {
  let current, recent;
  // 丢弃当前目标和连点记录。
  function cancel() {
    current = recent = null;
  }
  // 按下时记录目标和屏幕位置，等待区分点击、长按与拖动。
  function begin(hit, x, y, now, closeAllowed) {
    if (!hit) return cancel();
    current = { ...hit, x, y, now, closeAllowed, mode: 'candidate' };
  }
  // 仅统计同一人物在连点时间窗内的连续点击。
  function intent(kind, now, dx = 0, dy = 0) {
    const { id, part } = current;
    const repeat = kind === 'tap' && recent?.id === id && now - recent.at <= repeatDelay;
    const result = { id, part, kind, at: now, count: repeat ? recent.count + 1 : 1, dx, dy };
    recent = kind === 'tap' ? result : null;
    return result;
  }
  // 长按只认同一人，期间走出射线则吃掉本次候选，不把点击穿透到家具。
  function hold(now, pick) {
    if (current?.mode !== 'candidate' || !current.closeAllowed || now - current.now < holdDelay) return;
    current.mode = 'held';
    if (pick(current.x, current.y)?.id === current.id) return intent('hold', now);
  }
  // 近景头部拖动转为抚摸，其余拖动交回镜头。
  function move(x, y, travel, now) {
    if (!current) return null;
    if (current.mode === 'held') return { owner: 'actor' };
    if (travel < dragThreshold) return { owner: 'candidate' };
    if (current.part !== 'head') {
      cancel();
      return null;
    }
    const dx = T.MathUtils.clamp((x - current.x) / current.width, -1, 1);
    const dy = T.MathUtils.clamp((y - current.y) / current.width, -1, 1);
    const first = current.mode !== 'stroke';
    current.mode = 'stroke';
    return { owner: 'actor', dx, dy, intent: first ? intent('stroke', now, dx, dy) : null };
  }
  // 松手时复核命中对象，确保一个手势只触发一次回应。
  function release(x, y, now, pick) {
    if (!current) return null;
    let action = hold(now, pick);
    if (current.mode === 'candidate') {
      if (pick(x, y)?.id === current.id) action = intent('tap', now);
      else recent = null;
    }
    const result = { intent: action, stroke: current.mode === 'stroke' };
    current = null;
    return result;
  }
  return { begin, hold, move, release, cancel, get mode() { return current?.mode; } };
}
