import { smooth } from '../life/movement.js';

// 只叠加真实绑定的骨骼，原剪辑仍负责基础摆动、坐姿及尾根位置。缺骨时 rig.bend 自动跳过。
const tails = ['TailRoot', 'Tail01', 'Tail02', 'Tail03', 'Tail04', 'Tail05', 'Tail06', 'Tail07', 'TailTip'];

// 在指定时间段内平滑增强并减弱部位动作。
function pulse(t, start, width) {
  const u = Math.max(0, Math.min(1, (t - start) / width));
  return Math.sin(u * Math.PI) ** 2;
}

// 根部先抬离地面，反向带出尾尖。坐姿、工作和移动中仅给末端留小幅自由度。
function tail(rig, sample, amount, shape) {
  const { accent, limits, facing } = sample;
  const clear = !!facing && limits.free && !limits.seated;
  const cat = shape === 'cat', whale = shape === 'whale', plume = shape === 'plume';
  // 龙尾本身弯向角色右侧，先顺原弧度扫出轮廓，回摆带起尾尖，避免朝腿内硬折。
  const side = shape === 'dragon' && clear ? 1 : sample.side;
  const t = clear ? 3.61 * facing.elapsed / facing.span : sample.t;
  const lift = cat ? 0.084 : plume ? 0.064 : 0.244;
  const moving = limits.walking && !limits.seated;
  for (let i = clear ? 0 : moving ? 3 : 5; i < tails.length; i++) {
    const u = t - i * (cat ? 0.047 : 0.083);
    const sweep = pulse(u, 0.07, 1.49) - 0.69 * pulse(u, 1.08, 1.37) + 0.21 * pulse(u, 2.1, 0.84);
    const tip = Math.max(0, (i - 3) / 5);
    const liftWeight = pulse(u, 0, 2.28) * (i === 0 ? 1 : 0.19);
    const curl = cat ? 0.28 * pulse(u, 0.31, 0.68) + 0.137 * pulse(u, 1.28, 0.54) : 0;
    const sway = i === 0 ? (plume ? 0.24 : 0.44)
      : plume && i < 5 ? 0.071 : i < 4 ? 0.096 : 0.133;
    rig.bend(tails[i],
      amount * (lift * liftWeight + tip * (curl + 0.088 * accent)),
      amount * side * (sweep * sway + tip * 0.11 * accent),
      amount * tip * (cat ? -curl : plume ? 0.077 * sweep : 0));
  }
  if (whale) {
    const fan = amount * (0.24 * pulse(t, 0.32, 1.33) + 0.11 * pulse(t, 1.6, 0.96) + accent * 0.11);
    rig.bend('FlukeA', fan * 0.64, 0, fan);
    rig.bend('FlukeB', -fan * 0.54, 0, -fan);
  }
}

// 只驱动模型实际具有的耳朵、尾巴和装饰骨骼。
export function applyParts(rig, sample) {
  const { id, t, part, side, accent, brief, limits, left, amplitude, motion } = sample;
  if (left <= 0 || limits.sleep) return;
  const pet = motion === 'stroke';
  const settle = smooth(left / (brief ? 0.3 : 0.53));
  const amount = settle * amplitude * (pet ? 0.44 : brief ? 0.58 : 1);
  const ears = amount * (part === 'ear' || part === 'horn' ? 1.38 : 1);
  const trim = amount * (part === 'ornament' || part === 'wing' ? 1.42 : 1);
  const flick = pulse(t, 0.03, 0.52) - 0.39 * pulse(t, 0.39, 0.5) + 0.57 * accent;
  const bow = pulse(t, 0.18, 0.93) - 0.52 * pulse(t, 0.89, 0.79) + 0.36 * accent;
  const trail = pulse(t, 0.38, 0.89) - 0.52 * pulse(t, 1.04, 0.83) + 0.26 * accent;
  const shape = tailShape[id];
  if (shape) {
    const room = sample.facing ? sample.planted : limits.walking ? 0.69 : 0.38;
    const tailWeight = settle * amplitude * (pet ? 0.46 : 1);
    tail(rig, sample, tailWeight * room * (part === 'tail' ? 1.22 : 1), shape);
  }
  if (rig.bones.Sprout) rig.bend('Sprout', -0.19 * amount * flick, 0, 0.22 * amount * side * bow);
  for (const sign of [-1, 1]) {
    const name = sign > 0 ? 'L' : 'R';
    const u = t - (sign === side ? 0 : 0.078);
    const twitch = pulse(u, 0, 0.34) - 0.47 * pulse(u, 0.28, 0.33) + 0.64 * accent;
    if (shape === 'cat') {
      rig.bend('Ear' + name, -0.23 * ears * twitch, 0.08 * sign * ears * flick,
        -sign * ears * (0.25 * twitch + 0.095 * pulse(u, 0.72, 0.42)));
    } else if (shape === 'whale') {
      rig.bend('Ear' + name, 0.12 * ears * flick, 0.19 * sign * ears * bow, 0.14 * sign * ears * flick);
      rig.bend('FinTip' + name, 0.16 * ears * bow, 0, 0.22 * sign * ears * trail);
    } else if (shape || rig.bones['Wing' + name]) {
      rig.bend('Ear' + name, -0.084 * ears * twitch, sign * 0.12 * ears * bow, sign * 0.18 * ears * flick);
    }
    // 翼饰只在发结上轻扇。短发只动发梢，不能转动与头部一体的耳廓。
    if (rig.bones['Wing' + name]) rig.bend('Wing' + name, 0.14 * trim * flick,
      sign * 0.19 * trim * bow, sign * 0.158 * trim * trail);
    if (rig.bones['Bob' + name]) {
      rig.bend('Bob' + name, -0.091 * trim * flick, 0, 0.065 * sign * trim * bow);
      rig.bend('End' + name, -0.16 * trim * bow, 0, 0.137 * sign * trim * trail);
    }
    if (rig.bones['Earring' + name]) rig.bend('Earring' + name, -0.12 * trim * bow, 0, sign * 0.18 * trim * trail);
  }
  if (rig.bones.CurlTip) {
    rig.bend('Curl', -0.064 * trim * flick, 0, 0.085 * trim * bow);
    rig.bend('CurlTip', -0.12 * trim * bow, 0, 0.18 * trim * trail);
  }
  if (rig.bones.Tassel) rig.bend('Tassel', 0.15 * trim * bow, 0, side * 0.27 * trim * trail);
  if (rig.bones.ChimeTip) {
    rig.bend('HairBow', 0.039 * trim * flick, 0, 0.068 * trim * flick);
    rig.bend('Chain', 0.12 * trim * flick, 0, 0.21 * trim * bow);
    rig.bend('ChimeTip', 0.16 * trim * bow, 0, 0.28 * trim * trail);
  }
  if (rig.bones.BraidRoot) {
    rig.bend('HatDrop', 0.15 * trim * bow, 0, -0.21 * trim * trail);
    rig.bend('BraidMid', -0.077 * trim * bow, 0, 0.068 * trim * bow);
    rig.bend('BraidBow', -0.08 * trim * trail, 0, 0.125 * trim * trail);
    rig.bend('BraidTip', -0.09 * trim * trail, 0, 0.208 * trim * trail);
  }
}

// 尾骨名相同，蒙皮和默认弯曲方向不同，按实际模型区分。
const tailShape = {
  'dragon-girl': 'dragon',
  'jiqi-cat': 'cat',
  'da-fei-yu': 'whale',
  'glm-girl': 'plume',
};
