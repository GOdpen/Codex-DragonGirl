import * as T from '../vendor/three.module.min.js';
import { indexSkin, skinBounds } from '../interaction/pick-skin.js';

// 九套伙伴模型共用一种骨骼、变形目标和顶点色格式。传递底层缓冲，不把数十万浮点数转为 JSON。
export function packModel(model, picking = false) {
  const buffers = new Set(),
    meshes = [];
  // 顶点、索引、变形和动画轨道可以共享同一底层数组。
  function send(arr) {
    buffers.add(arr.buffer);
    return arr;
  }
  // 保留索引类型、步长和形变名称，确保眨眼和裙摆仍可被原剪辑寻址。
  function attribute(a) {
    return { name: a.name, array: send(a.array), size: a.itemSize, normalized: a.normalized };
  }
  // 局部变换按原值传递，避免分解矩阵造成额外旋转误差。
  function transform(o) {
    return {
      name: o.name,
      position: o.position.toArray(),
      scale: o.scale.toArray(),
      rotation: o.quaternion.toArray(),
    };
  }
  const first = model.children.find((obj) => obj.isSkinnedMesh);
  const skeleton = first.skeleton;
  const bones = skeleton.bones.map((bone, i) => ({
    ...transform(bone),
    parent: skeleton.bones.indexOf(bone.parent),
    inverse: skeleton.boneInverses[i].toArray(),
  }));
  for (const child of model.children) {
    if (child.isBone) continue;
    if (child.skeleton !== skeleton || child.material !== first.material) throw Error('模型需要独立骨架或材质');
    const geometry = child.geometry;
    const attributes = {},
      morph = {};
    for (const [k, a] of Object.entries(geometry.attributes)) attributes[k] = attribute(a);
    for (const [k, a] of Object.entries(geometry.morphAttributes)) morph[k] = a.map(attribute);
    meshes.push({
      ...transform(child),
      // Face 和 Eyes 在装配表情后才有最终的形变通道。图鉴只展示，不准备拾取数据。
      picking: picking && child.name !== 'Face' && child.name !== 'Eyes' ? send(skinBounds(geometry)) : null,
      attrs: attributes,
      morph,
      index: attribute(geometry.index),
      relative: geometry.morphTargetsRelative,
      bind: child.bindMatrix.toArray(),
      data: child.userData,
      influences: child.morphTargetInfluences,
      cast: child.castShadow,
      receive: child.receiveShadow,
      frustum: child.frustumCulled,
      order: child.renderOrder,
    });
  }
  const clips = [];
  for (const clip of model.animations) {
    const tracks = [];
    for (const t of clip.tracks)
      tracks.push({
        type: t.ValueTypeName,
        name: t.name,
        times: send(t.times),
        values: send(t.values),
        interpolation: t.getInterpolation(),
      });
    clips.push({ name: clip.name, duration: clip.duration, blend: clip.blendMode, tracks });
  }
  const packed = {
    ...transform(model),
    data: model.userData,
    bones,
    meshes,
    clips,
    material: first.material.toJSON(),
  };
  return { packed, buffers: [...buffers] };
}

// 白名单只包括交付模型实际使用的数值、四元数和向量轨道。
const trackTypes = {
  number: T.NumberKeyframeTrack,
  quaternion: T.QuaternionKeyframeTrack,
  vector: T.VectorKeyframeTrack,
};

// 主线程只创建轻量 Three.js 对象，动画控制器、骨架与显存仍由当前实例独占。
export function unpackModel(packet) {
  // 接管转移过来的原始缓冲，不拷贝网格。
  function attribute({ array, size, name, normalized }) {
    const a = new T.BufferAttribute(array, size, normalized);
    a.name = name;
    return a;
  }
  // 重建节点的局部坐标及模型附带的关节信息。
  function apply(o, p) {
    o.name = p.name;
    o.position.fromArray(p.position);
    o.scale.fromArray(p.scale);
    o.quaternion.fromArray(p.rotation);
    if (p.data) o.userData = p.data;
    return o;
  }
  const model = apply(new T.Group(), packet);
  const bones = packet.bones.map((b) => apply(new T.Bone(), b));
  for (let i = 0; i < bones.length; i++) {
    const parent = packet.bones[i].parent;
    (parent < 0 ? model : bones[parent]).add(bones[i]);
  }
  const skeleton = new T.Skeleton(
    bones,
    packet.bones.map((b) => new T.Matrix4().fromArray(b.inverse)),
  );
  const material = new T.MaterialLoader().parse(packet.material);
  for (const record of packet.meshes) {
    const g = new T.BufferGeometry();
    for (const [k, a] of Object.entries(record.attrs)) g.setAttribute(k, attribute(a));
    for (const [k, attrs] of Object.entries(record.morph)) g.morphAttributes[k] = attrs.map(attribute);
    g.morphTargetsRelative = record.relative;
    g.setIndex(attribute(record.index));
    if (record.picking) indexSkin(g, record.picking);
    const mesh = apply(new T.SkinnedMesh(g, material), record);
    mesh.bind(skeleton, new T.Matrix4().fromArray(record.bind));
    mesh.castShadow = record.cast;
    mesh.receiveShadow = record.receive;
    mesh.frustumCulled = record.frustum;
    mesh.renderOrder = record.order;
    if (record.influences) mesh.morphTargetInfluences = record.influences;
    model.add(mesh);
  }
  for (const { name, duration, tracks, blend } of packet.clips) {
    const keys = tracks.map((t) => new trackTypes[t.type](t.name, t.times, t.values, t.interpolation));
    model.animations.push(new T.AnimationClip(name, duration, keys, blend));
  }
  model.updateMatrixWorld(true);
  return model;
}
