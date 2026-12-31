import { applyParts } from './parts.js';
import * as T from '../vendor/three.module.min.js';
import { smooth } from '../life/movement.js';

const clamp = (x) => Math.min(1, Math.max(-1, x));

// 移动事件只改目标，绘制按绝对时间取样。释放时保留一点末速度，约 0.3 秒内回正。
export function strokeAt(track, now) {
  const dt = Math.max(0, now - track.at);
  if (track.released) {
    const u = Math.min(1, dt / 320), w = 1 - smooth(u);
    return { x: (track.x + track.vx * u) * w, y: (track.y + track.vy * u) * w };
  }
  const blend = 1 - Math.exp(-dt / 53);
  return {
    x: track.x + (track.toX - track.x) * blend,
    y: track.y + (track.toY - track.y) * blend,
  };
}

// 沿用当前插值位置，按拖动距离更新目标和松手速度。
export function moveStroke(track, now, dx, dy, released = false) {
  const { x, y } = track ? strokeAt(track, now) : { x: 0, y: 0 };
  return {
    x, y, at: now, released,
    toX: clamp(dx * 1.65),
    toY: clamp(dy * 1.65),
    vx: released ? clamp((track.toX - x) * 1.6) * 0.42 : 0,
    vy: released ? clamp((track.toY - y) * 1.6) * 0.42 : 0,
  };
}

// 屏幕位移转到头骨父节点坐标。侧视时保留左右倾斜，背面观察时方向反转。
function localDrag(stroke, camera, head) {
  if (!camera || !head?.parent) return { pitch: stroke.y, yaw: stroke.x, roll: 0 };
  const rotation = head.parent.getWorldQuaternion(new T.Quaternion()).invert();
  const v = new T.Vector3(stroke.x, -stroke.y, 0)
    .applyQuaternion(camera.getWorldQuaternion(new T.Quaternion()))
    .applyQuaternion(rotation);
  return { pitch: -v.y, yaw: v.x, roll: v.z };
}

// 起势、保持、收势。收势直接按剩余时间算，任何后续点击都不能把它推到截止线之后。
function beat(t, start, peak, hold, end) {
  return smooth((t - start) / (peak - start)) * (1 - smooth((t - hold) / (end - hold)));
}

// 按本轮经过的时间混合姿态，保持连续点击时的过渡。
export function sampleReaction(round, now, stroke, limits) {
  const age = Math.max(0, (now - round.start) / 1000);
  const left = (round.end - now) / 1000;
  const { motion, icon, amplitude, tempo, side, brief, follow, turn, tired } = round;
  const t = age * tempo * (brief ? 2.85 : 1);
  const since = (now - round.changed) / 1000;
  const strength = (0.36 + 0.64 * smooth(t / 0.18)) * smooth(left / (brief ? 0.23 : 0.58));
  const finish = smooth(left / (brief ? 0.3 : tired ? 1.18 : 0.78));
  const w = motion === 'stroke' ? 0 : amplitude * smooth(t / 0.18) * finish;
  // 连点先保留挥手轮廓，再转成缩肩、偷看或收手侧目。
  const second = follow ? smooth((age - 1.12) / 0.53) : 0;
  const acting = (kind) => (motion === kind ? 1 - second : 0) + (follow === kind ? second : 0);
  const wave = acting('wave') * beat(t, 0.06, 0.44, 2.24, 3.09);
  const bow = acting('bow') * beat(t, 0.29, 0.84, 1.29, 2.07);
  const surprise = acting('wonder') + acting('peek');
  const shrink = surprise * beat(follow ? age - 1.05 : t, 0, 0.38, 0.61, 1.04);
  const peek = surprise * beat(follow ? age - 1.05 : t, 0.56, 1.03, 1.58, 2.56);
  const glance = acting('glance') * beat(t, 0.18, 0.46, 2.51, 3.19);
  const tilt = acting('tilt') * beat(t, 0.2, 0.53, 1.79, 2.58);
  const cup = acting('cup') * beat(t, 0.16, 0.61, 2.05, 2.96);
  const nod = beat(t, 0.31, 0.57, 0.68, 1.03);
  const accent = round.count > 1 ? beat(since, 0, 0.14, 0.22, 0.58) : 0;
  const look = 0.14 + turn * (round.dragon ? 0.4 : 0.29);
  const pose = {
    pitch: (nod * 0.16 - 0.057 + 0.126 * bow - 0.157 * shrink + 0.12 * peek - accent * 0.1) * w,
    yaw: side * (look + 0.06 * wave - (look + 0.28) * glance - 0.21 * shrink) * w,
    roll: side * (0.075 + 0.205 * tilt + 0.103 * cup - 0.252 * peek - 0.11 * accent) * w,
    lean: (0.056 * nod - 0.04 * wave + 0.31 * bow - 0.13 * shrink + 0.139 * peek) * w,
    twist: side * (0.068 + 0.18 * turn + 0.107 * wave - 0.21 * glance) * w,
    wave: Math.min(1, wave * w),
    swing: Math.sin((t - 0.39) * 7.9) * beat(t, 0.25, 0.56, 1.82, 2.21),
    gather: Math.min(1, (cup + acting('peek') * (0.41 + 0.59 * shrink) + 0.37 * glance) * w),
    shrug: (0.16 * cup + 0.71 * shrink + 0.34 * accent) * w,
  };
  if (round.from) {
    const blend = smooth((now - round.changed) / Math.min(168, round.end - round.changed));
    for (const key of Object.keys(pose))
      pose[key] = round.from[key] + (pose[key] - round.from[key]) * blend;
  }
  return {
    id: round.id, part: round.part, icon, age, strength, look: pose.yaw, reply: true,
    limits, motion, pose, side, stroke, t, accent, brief, left, amplitude,
  };
}

// 手的目标在胸口局部高度附近。近侧手在头发外沿招呼，另一手保持自然；捧脸时以可达臂长为限。
function arms(rig, pose, side, weight) {
  const { bones } = rig;
  if (!bones.Chest) return;
  const chest = rig.joint('Chest');
  for (const sign of [-1, 1]) {
    const arm = sign > 0 ? 'L' : 'R';
    if (!bones['Arm' + arm] || !bones['Elbow' + arm] || !bones['Hand' + arm]) continue;
    const wave = sign === side ? pose.wave : 0;
    const gather = pose.gather;
    const shrug = pose.shrug;
    if (wave + gather + shrug <= 0) continue;
    const mix = wave / (wave + gather + shrug * 0.29);
    const x = 0.108 + 0.032 * gather + mix * (0.158 + 0.048 * pose.swing);
    const y = 0.025 + 0.051 * gather + 0.038 * shrug + 0.093 * mix;
    const z = 0.164 - 0.084 * mix;
    // 只插值互动的目标点。让原 IK 用真实的两节臂长解算，不改变生活中已有的接触插值。
    const factor = weight * Math.min(1, wave + gather + 0.52 * shrug);
    const hand = rig.joint('Hand' + arm);
    hand.lerp({ x: chest.x + sign * x, y: chest.y + y, z: chest.z + z }, factor);
    rig.hand(sign, hand.x, hand.y, hand.z);
  }
}

// 根据当前姿势限制将回应叠加到人物骨骼。
export function applyMotion(rig, sample) {
  if (sample.headTurn != null) {
    rig.bend('Head', 0, sample.headTurn);
    return;
  }
  const { pose, limits, stroke, side, facing } = sample;
  if (limits.sleep) return;
  if (limits.free) {
    const body = (limits.seated ? 0.7 : 1) * (sample.planted ?? 1);
    const twist = facing ? facing.chest + pose.twist * (1 - facing.gaze) : pose.twist;
    rig.bend('Chest', pose.lean * body, twist * body, pose.roll * 0.29 * body);
    arms(rig, pose, side, body);
  }
  const { pitch, yaw, roll } = stroke
    ? localDrag(stroke, limits.camera, rig.bones.Head)
    : { pitch: 0, yaw: 0, roll: 0 };
  const w = limits.head;
  const look = facing ? facing.head + pose.yaw * (1 - facing.gaze) : pose.yaw;
  rig.bend('Head',
    w * (pose.pitch + clamp(pitch) * 0.087),
    w * (look + clamp(yaw) * 0.139),
    w * (pose.roll + clamp(roll) * 0.089),
  );
  applyParts(rig, sample);
}
