import { smooth } from './movement.js';

// 每种体验拥有独立节奏。角色的左右手与手中物件使用同一段时间，不受帧率或相机缩放影响。
export function outingMotion(action, t) {
  const period = {
    latte: 4.6,
    pearls: 3.5,
    tasteBread: 3.8,
    breakfast: 3.2,
    bite: 4.2,
    measure: 5.4,
    tryOn: 5.6,
    bouquet: 4.7,
    tease: 2.8,
    testPad: 1.7,
    strum: 1.13,
    liftPair: 2.7,
    popcorn: 3.1,
    compare: 4.3,
    pulse: 3.4,
    ticket: 4.9,
    flyKite: 6.2,
    catchPetals: 4.8,
    takePhoto: 5.3,
    pinwheel: 3.7,
  }[action];
  const u = (t % period) / period;
  const beat = Math.sin(Math.PI * 2 * u);
  const lift = smooth((u - 0.09) / 0.27) * (1 - smooth((u - 0.61) / 0.26));
  return { u, beat, lift };
}

// 通过实测手臂长度求解动作。双手以胸口为参照，适配九人的比例和各自的袖口。
export function outingGesture(rig, site, t, w) {
  const { action } = site;
  const { u, beat, lift } = outingMotion(action, t);
  const chest = rig.joint('Chest');
  // 视线只在到位后随道具移动。
  const look = (x, y = 0, z = 0) => rig.bend('Head', x * w, y * w, z * w);
  // 手腕相对胸口的前后位移，入场和收起工具时与原站姿平滑混合。
  const hand = (s, x, y, z) => rig.hand(s, x, chest.y + y, chest.z + z, w);
  // 端稳一件物品，允许双手同向平移或向两侧展开。
  function both(half, y, z, center = 0) {
    for (const s of [-1, 1]) hand(s, center + s * half, y, z);
  }
  switch (action) {
    case 'latte':
      both(0.087, -0.074 + 0.128 * lift, 0.162 + 0.018 * lift);
      look(0.154 - 0.229 * lift, 0.105 * beat);
      rig.rest(0.66 * lift * w);
      break;
    case 'pearls':
      both(0.069, -0.119 + 0.101 * lift, 0.148 + 0.029 * lift, beat * 0.025);
      look(0.127 * lift, 0.08 * beat, 0.037 * beat);
      break;
    case 'tasteBread':
      hand(-1, -0.132, -0.074, 0.151);
      hand(1, 0.126 - 0.089 * lift, -0.065 + 0.146 * lift, 0.151 + 0.032 * lift);
      look(0.104, 0.102, 0.055 * lift);
      break;
    case 'breakfast':
      hand(1, 0.078, -0.098, 0.149);
      hand(-1, -0.032 - 0.054 * beat, 0.006 + 0.071 * lift, 0.164);
      look(0.182 - 0.15 * lift, 0.043 * beat);
      break;
    case 'bite':
      both(0.116, -0.046 + 0.106 * lift, 0.18);
      look(0.113 * lift, 0.06 * beat, 0.03 * Math.sin(t * 7.2) * lift);
      rig.bend('Spine', 0.125 * lift * w);
      break;
    case 'measure':
      both(0.083 + 0.171 * lift, -0.044, 0.143 - 0.077 * lift);
      look(0.19, 0.31 * beat);
      break;
    case 'tryOn':
      both(0.136, -0.095 + 0.132 * lift, 0.162 - 0.058 * lift);
      rig.bend('Spine', 0.021, 0.334 * beat * w);
      look(0.167 - 0.175 * lift, 0.11 * beat, -0.083 * beat);
      break;
    case 'bouquet':
      both(0.066, -0.102 + 0.095 * lift, 0.159 + 0.031 * lift);
      rig.rest(0.83 * lift * w);
      look(0.145 * lift, -0.1 * beat);
      break;
    case 'tease':
      rig.bend('Spine', 0.38 * w, 0.201 * beat * w);
      hand(-1, -0.18 + beat * 0.126, -0.065, 0.121);
      hand(1, 0.149, -0.16, 0.069);
      look(0.202, 0.173 * beat);
      break;
    case 'testPad':
      for (const s of [-1, 1]) hand(s, s * 0.096, -0.047 + beat * s * 0.028, 0.174);
      rig.bend('Spine', 0, -0.092 * beat * w, 0.065 * beat * w);
      look(-0.082, 0.124 * beat);
      break;
    case 'strum':
      hand(1, 0.232, 0.013, 0.108);
      hand(-1, -0.105, -0.037 + 0.052 * Math.sin(t * 11.12), 0.189);
      look(0.026 + 0.052 * beat, 0.135, 0.074 * beat);
      break;
    case 'liftPair':
      for (const s of [-1, 1]) {
        const h = 0.5 + 0.5 * s * beat;
        hand(s, s * (0.165 + 0.042 * h), -0.144 + 0.237 * h, 0.093 + 0.052 * Math.sin(h * Math.PI));
      }
      look(-0.039, 0.077 * beat);
      break;
    case 'popcorn':
      hand(1, 0.104, -0.067, 0.135);
      hand(-1, 0.031 - 0.093 * lift, 0.018 + 0.052 * lift, 0.146 + 0.019 * lift);
      look(-0.116, 0.094 * beat);
      break;
    case 'compare':
      hand(1, 0.187, -0.127, 0.063);
      hand(-1, -0.127, -0.102 + 0.136 * lift, 0.139);
      look(0.158 - 0.087 * lift, -0.224 * lift);
      break;
    case 'pulse':
      hand(1, 0.007, -0.019, 0.155);
      hand(-1, -0.057, -0.027 + 0.038 * lift, 0.151);
      look(0.273, -0.053, 0.036 * beat);
      break;
    case 'ticket':
      hand(1, 0.102, -0.067, 0.161);
      hand(-1, -0.075 - 0.077 * lift, -0.043 + 0.065 * lift, 0.161);
      look(0.22 - 0.295 * lift, -0.124 * beat);
      break;
    case 'flyKite':
      hand(-1, -0.128, -0.067, 0.14);
      hand(1, 0.146 + 0.056 * beat, 0.028 + 0.109 * lift, 0.123);
      look(-0.232, 0.193 * beat);
      break;
    case 'catchPetals':
      both(0.096 + 0.092 * (1 - lift), 0.024 + 0.08 * lift, 0.155, beat * 0.057);
      look(-0.212 * (1 - lift), 0.163 * beat);
      break;
    case 'takePhoto':
      both(0.119, -0.048 + 0.159 * lift, 0.167 + 0.003 * beat);
      rig.bend('Spine', -0.066 * lift * w, 0.134 * beat * w);
      look(-0.045, 0.048 * beat, 0.055 * lift);
      break;
    case 'pinwheel':
      hand(1, 0.18, -0.081 + 0.101 * lift, 0.153);
      hand(-1, -0.145, -0.054 + 0.074 * beat, 0.163);
      look(-0.067, 0.134 * beat, -0.076 * lift);
      break;
  }
}
