import * as T from '../vendor/three.module.min.js';
import { RISE } from '../layout.js';
import { smooth } from './movement.js';
import { expressionLayer } from './emotion.js';
import { eyelidsFor } from './blink.js';

// 关节解算统一使用局部米制向量。
const vector = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
// 逐节求解时使用独立旋转对象。
const rotation = () => new T.Quaternion();
// 原始角色只有站、走和几种坐姿。手脚接触解算在原剪辑采样后执行，完全不更改角色包。
export function characterRig(actor) {
  const root = new T.Group(),
    model = actor.object,
    bones = {};
  root.add(model);
  model.traverse((node) => {
    if (node.isBone) bones[node.name] = node;
  });
  const dirty = new Map(),
    originals = new WeakMap(),
    hands = new Map();
  let clip,
    timeInfo,
    closed = 0;
  const eyelids = eyelidsFor(actor);
  const face = expressionLayer(actor);
  // 本帧姿势给出最低闭合程度，睡眠和观星的过渡不受行走剪辑影响。
  function rest(amount) {
    closed = amount;
  }
  // 动作采样结束后只结算一次眼睑，避免奔跑加速或定帧时闭眼卡住。
  function expression(id, clock, emotion) {
    eyelids(id, clock, closed);
    face?.(emotion);
  }
  // 每次取样前还原附加姿势，防止动画混合器跳过相同时间的定帧而累积骨骼偏移。
  function restore() {
    for (const [node, values] of dirty) {
      node.quaternion.copy(values.rotation);
      node.position.copy(values.position);
    }
    dirty.clear();
    closed = 0;
    model.position.set(0, 0, 0);
    model.rotation.set(0, 0, 0);
  }
  // 只备份受到修正的节点。换动作时原剪辑重新管理所有关节。
  function remember(bone) {
    if (dirty.has(bone)) return;
    // 骨架数量固定，复用每根骨骼的姿态备份，连续敲击时不再逐帧克隆四元数。
    let data = originals.get(bone);
    if (!data) {
      data = { rotation: rotation(), position: vector() };
      originals.set(bone, data);
    }
    data.rotation.copy(bone.quaternion);
    data.position.copy(bone.position);
    dirty.set(bone, data);
  }
  // 保留原模型的头发、睫毛、衣摆、呼吸和尾巴运动，站姿不反复 play。
  function sample(action, seconds = 0, phase = 1) {
    restore();
    if (action !== clip) {
      actor.play(action);
      timeInfo = actor.status();
      clip = action;
    }
    const { intro, length } = timeInfo;
    const t = phase < 1 ? intro * phase : intro + (seconds % Math.max(0.001, length - intro));
    actor.seek(t);
    return timeInfo;
  }
  // 把骨骼世界坐标变换回角色脚下的局部米制空间，地图小比例也适用。
  function joint(name) {
    const bone = bones[name];
    return root.worldToLocal(bone.getWorldPosition(vector()));
  }
  // 世界空间的定向转回父骨骼空间。描边壳和真正的皮肤共用骨架。
  function aim(bone, end, target, weight = 1) {
    remember(bone);
    const base = bone.getWorldPosition(vector());
    const from = end.getWorldPosition(vector()).sub(base).normalize();
    const to = root.localToWorld(target.clone()).sub(base).normalize();
    const parent = bone.parent.getWorldQuaternion(rotation());
    const delta = rotation().setFromUnitVectors(from, to);
    const q = parent.clone().invert().multiply(delta).multiply(parent).multiply(bone.quaternion);
    bone.quaternion.slerp(q, weight);
  }
  // 解析两节肢体的三角形。至多保留毫米级的余量，手足不会因伸直而翻向另一侧。
  function solve(names, goal, pole, weight = 1) {
    if (weight <= 0) return;
    const [start, mid, end] = names;
    const a = joint(start),
      b = joint(mid),
      c = joint(end);
    if (weight < 1) goal = c.lerp(goal, weight);
    const l = a.distanceTo(b),
      r = b.distanceTo(c);
    const unit = goal.clone().sub(a);
    const d = T.MathUtils.clamp(unit.length(), Math.abs(l - r) + 0.0002, l + r - 0.0002);
    unit.normalize();
    const along = (l * l - r * r + d * d) / (2 * d),
      height = Math.sqrt(Math.max(0, l * l - along * along));
    pole.addScaledVector(unit, -pole.dot(unit)).normalize();
    const pivot = a.clone().addScaledVector(unit, along).addScaledVector(pole, height);
    aim(bones[start], bones[mid], pivot);
    aim(bones[mid], bones[end], a.addScaledVector(unit, d));
  }
  // 左臂处于局部 +X，肘部始终向身侧、略向下。
  function hand(sign, x, y, z, weight = 1) {
    const side = sign > 0 ? 'L' : 'R';
    solve(
      ['Arm' + side, 'Elbow' + side, 'Hand' + side],
      vector(x, y, z),
      vector(sign * 0.57, -0.82, -0.28),
      weight,
    );
  }
  // 九人的手套、袖口和指节长度不同。每只手首次使用按键时从实际蒙皮上测出指腹的接触中心。
  function fingertip(sign) {
    if (hands.has(sign)) return hands.get(sign);
    const bone = bones[sign > 0 ? 'HandL' : 'HandR'];
    const orient = rotation().setFromEuler(new T.Euler(-0.49, 0, -sign * 0.21));
    const points = [],
      v = vector();
    let low = Infinity;
    actor.model.traverse((mesh) => {
      if (!mesh.isSkinnedMesh) return;
      const at = mesh.skeleton.bones.indexOf(bone);
      if (at < 0) return;
      const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
      const bind = mesh.skeleton.boneInverses[at];
      for (let i = 0; i < position.count; i++) {
        if (skinIndex.getX(i) !== at || skinWeight.getX(i) < 0.83) continue;
        v.fromBufferAttribute(position, i)
          .applyMatrix4(mesh.bindMatrix)
          .applyMatrix4(bind)
          .applyQuaternion(orient)
          .multiplyScalar(model.scale.x);
        low = Math.min(low, v.y);
        points.push(v.clone());
      }
    });
    const pad = vector();
    let used = 0;
    for (const point of points)
      if (point.y < low + 0.003) {
        pad.add(point);
        used++;
      }
    if (used) pad.multiplyScalar(1 / used);
    if (used) pad.y = low;
    const result = { bone, orient, pad };
    hands.set(sign, result);
    return result;
  }
  // 先把手腕放在按键上方，再把手掌转到敲击角度，返回的触点可直接用来验收。
  function touch(sign, x, y, z, weight = 1) {
    if (weight <= 0) return;
    const { bone, orient, pad } = fingertip(sign);
    hand(sign, x - pad.x, y - pad.y, z - pad.z, weight);
    remember(bone);
    const q = bone.parent
      .getWorldQuaternion(rotation())
      .invert()
      .multiply(root.getWorldQuaternion(rotation()))
      .multiply(orient);
    bone.quaternion.slerp(q, weight);
  }
  // 小腿跟随踏步和脚踏。最后把脚掌还原到水平面，脚尖不会扎入踏板。
  function foot(sign, x, y, z, weight = 1, pitch = 0, yaw = 0) {
    const side = sign > 0 ? 'L' : 'R';
    solve(
      ['Thigh' + side, 'Shin' + side, 'Foot' + side],
      vector(x, y, z),
      vector(0.141 * sign, 0.026, 1),
      weight,
    );
    const ankle = bones['Foot' + side];
    remember(ankle);
    const q = ankle.parent
      .getWorldQuaternion(rotation())
      .invert()
      .multiply(root.getWorldQuaternion(rotation()));
    if (yaw) q.multiply(rotation().setFromAxisAngle(vector(0, 1, 0), yaw));
    if (pitch) q.multiply(rotation().setFromAxisAngle(vector(1, 0, 0), pitch));
    ankle.quaternion.slerp(q, weight);
  }
  // 对原剪辑作微小关节叠加，不直接覆写躯干朝向。
  function bend(name, x = 0, y = 0, z = 0) {
    const bone = bones[name];
    if (!bone) return;
    remember(bone);
    bone.rotateX(x);
    bone.rotateY(y);
    bone.rotateZ(z);
  }
  // 重新对准骨盆而非模型最外层，对齐同一张桌椅的不同身高与坐姿。
  function pelvis(x, y, z, tilt = 0) {
    model.rotation.x = tilt;
    const target = vector(x, y, z).sub(joint('Pelvis'));
    model.position.add(target);
  }
  // 骨骼、容器及随身道具全部从场景中解绑。
  function dispose() {
    restore();
    actor.dispose();
    root.removeFromParent();
  }
  return {
    actor,
    root,
    model,
    bones,
    rest,
    expression,
    sample,
    joint,
    hand,
    fingertip,
    touch,
    foot,
    bend,
    pelvis,
    dispose,
  };
}
// 连续踏步采用交替落脚。支撑脚位于真正的踏面，摆动脚先抬高再越过下一阶的前沿。
export function stairFeet(rig, p) {
  const step = p.step,
    u = step.fraction;
  const dir = step.up ? 1 : -1,
    lead = step.index % 2 === 0 ? 1 : -1;
  const run = Math.abs(step.end.z - step.start.z);
  const rise = step.end.y + (step.end.level - step.start.level) * RISE - step.start.y;
  // Q 版角色单腿短于两级间距，采用一脚先登、另一脚并步的步式。下楼先伸脚再下降。
  function footTarget(sign) {
    const f = Math.max(0, Math.min(1, u * 2 - (sign === lead ? 0 : 1)));
    const lift = Math.sin(Math.PI * f);
    const stride = smooth((f - (step.up ? 0.211 : 0)) / 0.789);
    const climb = step.up ? smooth(f / 0.421) : smooth((f - 0.579) / 0.421);
    return { sign, z: run * (stride - u), y: 0.062 + rise * (climb - u) + lift * 0.051, lift };
  }
  const a = footTarget(lead),
    b = footTarget(-lead);
  // 取两腿都能够到的支撑高度，膝盖按实测腿长弯曲。摆动脚抬起时躯干轻微偏向支撑脚。
  const mid = (a.z + b.z) / 2;
  // 按支撑腿长度限制骨盆高度，避免脚掌离地。
  const ceiling = (leg) => leg.y + 0.017 + Math.sqrt(Math.max(0, 0.238 ** 2 - (leg.z - mid) ** 2));
  const body = Math.min(0.304, ceiling(a), ceiling(b));
  rig.pelvis(0.014 * lead * (b.lift - a.lift), body, mid);
  rig.bend('Spine', 0.096 * dir);
  for (const leg of [a, b]) rig.foot(leg.sign, leg.sign * 0.073, leg.y, leg.z, 1, -0.138 * leg.lift);
  rig.bend('ArmL', lead * 0.31 * Math.sin(u * Math.PI));
  rig.bend('ArmR', -lead * 0.31 * Math.sin(u * Math.PI));
}
// 实际跨距与根部位移保持同步。支撑期鞋跟向后，离地期脚尖向前。
export function strideFeet(rig, cycle, run = false, planted = 0) {
  const pace = run ? 0.493 : 0.455;
  const bounce = Math.cos(4 * Math.PI * cycle);
  rig.pelvis(0, (run ? 0.299 : 0.294) - bounce * (run ? 0.017 : 0.009), 0);
  if (run) rig.bend('Spine', 0.173);
  for (const sign of [-1, 1]) {
    const f = (cycle + (sign > 0 ? 0 : 0.5)) % 1;
    const support = run ? 0.391 : 0.5;
    const air = Math.max(0, (f - support) / (1 - support));
    // 停在双支撑附近，保留脚掌的前后落点，只收完最后少量抬脚高度。
    const lift = Math.sin(air * Math.PI) * (1 - planted);
    const z = f < support ? (support * 0.5 - f) * pace : (smooth(air) - 0.5) * pace * support;
    rig.foot(sign, sign * 0.073, 0.063 + (run ? 0.121 : 0.057) * lift, z, 1, (run ? 0.47 : 0.21) * lift);
    const swing = Math.cos(Math.PI * 2 * f);
    if (run) rig.hand(sign, sign * 0.156, 0.437 + 0.054 * swing, 0.078 - 0.133 * swing);
    else rig.bend(sign > 0 ? 'ArmL' : 'ArmR', 0.33 * swing * (1 - planted));
  }
}
