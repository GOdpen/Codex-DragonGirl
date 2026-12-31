import * as T from '../vendor/three.module.min.js';
import { outingMotion } from './outing-poses.js';

// 可分离部件单独合批。绳线、指示灯、卷尺和细小食品各自随手势运动。
const parts = {
  croissant: ['croissant', 'breadBag'],
  steamer: ['steamer', 'bao'],
  tape: ['tape', 'tapeLine'],
  catToy: ['catToy', 'tassel', 'kitten', 'muzzle', 'paw', 'tail'],
  weights: ['weight', 'weight'],
  popcorn: ['popcorn', 'kernel'],
  basket: ['basket', 'carton'],
  pulseMeter: ['pulseMeter', 'pulseLight'],
  passbook: ['passbook', 'ticket'],
  kite: ['kite', 'string'],
  camera: ['camera', 'flash'],
  windmill: ['windmill', 'stem'],
};

// 单件物品直接按场所编号绑定，其余从上表取各个活动件。
export function outingParts(key) {
  return parts[key] ?? [key];
}
const peach = '#f58876',
  honey = '#ffbd53',
  blue = '#4a6690',
  sea = '#47ae9e',
  red = '#bc5147';
const sky = '#a6e0de',
  paper = '#fff3d6',
  green = '#629864',
  black = '#243047',
  pink = '#f4aac7';

// 餐饮、影院与超市的实物按角色手掌尺度制作，顶面的饮料、珍珠和食物截面保留俯视细节。
function food(kit, g, key) {
  const { block, tube, oval, ring, rod, cream } = kit;
  switch (key) {
    case 'latte':
      tube(g, 0, 0, 0, 0.068, 0.121, sea, 0.045);
      ring(g, 0.067, 0.003, 0, 0.034, 0.009, sea, false);
      ring(g, 0, 0.059, 0, 0.065, 0.004, paper);
      tube(g, 0, 0.06, 0, 0.061, 0.003, '#9f6236');
      for (const s of [-1, 1])
        oval(g, s * 0.013, 0.063, 0, 0.016, 0.002, 0.035, cream).rotation.y = -s * 0.52;
      break;
    case 'milkTea':
      tube(g, 0, 0, 0, 0.061, 0.167, '#e3b888', 0.048);
      for (let i = 0; i < 20; i++)
        oval(
          g,
          Math.cos(i * 2.4) * 0.049,
          -0.068 + (i % 3) * 0.012,
          Math.sin(i * 2.4) * 0.049,
          0.009,
          0.009,
          0.009,
          '#492e2d',
        );
      tube(g, 0, 0.09, 0, 0.065, 0.014, paper);
      tube(g, 0, 0.016, 0, 0.059, 0.035, peach);
      rod(g, [0.023, 0.088, 0], [0.023, 0.192, -0.052], 0.008, pink);
      break;
    case 'croissant':
      for (let i = -3; i <= 3; i++) {
        const k = 1 - 0.16 * Math.abs(i);
        oval(
          g,
          i * 0.025,
          0,
          i * i * 0.006,
          0.032,
          0.052 * k,
          0.062 * k,
          i % 2 ? '#d38831' : '#edab4a',
        ).rotation.y = -i * 0.31;
      }
      break;
    case 'breadBag':
      block(g, 0, -0.024, 0, 0.139, 0.162, 0.096, '#d39b68', 0.011);
      block(g, 0, 0.061, 0, 0.147, 0.019, 0.105, '#f1cb8a', 0.004);
      oval(g, 0, -0.013, 0.052, 0.041, 0.035, 0.006, paper);
      break;
    case 'steamer':
      tube(g, 0, 0, 0, 0.106, 0.06, '#dda463');
      for (const y of [0.028, -0.022]) ring(g, 0, y, 0, 0.104, 0.006, '#a47343');
      for (let i = -1; i <= 1; i++) oval(g, i * 0.052, 0.039, i ? 0 : 0.04, 0.034, 0.029, 0.034, paper);
      break;
    case 'bao':
      oval(g, 0, 0.003, 0, 0.042, 0.037, 0.042, paper);
      for (let i = 0; i < 8; i++)
        rod(g, [Math.sin(i * 0.785) * 0.033, 0.02, Math.cos(i * 0.785) * 0.033], [0, 0.044, 0], 0.005, cream);
      break;
    case 'burger':
      oval(g, 0, -0.053, 0, 0.105, 0.03, 0.105, '#e6a049');
      tube(g, 0, -0.019, 0, 0.104, 0.034, '#673c2a');
      block(g, 0, 0, 0, 0.185, 0.009, 0.179, honey, 0.004).rotation.y = 0.46;
      for (let i = 0; i < 9; i++)
        oval(g, Math.sin(i * 0.698) * 0.082, 0.014, Math.cos(i * 0.698) * 0.082, 0.04, 0.016, 0.032, green);
      oval(g, 0, 0.048, 0, 0.107, 0.049, 0.107, '#e49942');
      for (let i = 0; i < 10; i++)
        oval(g, Math.sin(i * 2.41) * 0.063, 0.089, Math.cos(i * 2.41) * 0.063, 0.006, 0.003, 0.003, paper);
      break;
    case 'popcorn':
      tube(g, 0, -0.018, 0, 0.088, 0.148, red, 0.061);
      for (let i = 0; i < 10; i++) {
        const x = Math.sin(i * 0.628),
          z = Math.cos(i * 0.628);
        rod(g, [x * 0.06, -0.088, z * 0.06], [x * 0.086, 0.057, z * 0.086], 0.005, cream, 0.009);
      }
      for (let i = 0; i < 24; i++) {
        const r = 0.015 * Math.sqrt(i);
        oval(
          g,
          Math.sin(i * 2.4) * r,
          0.08 - r * 0.24,
          Math.cos(i * 2.4) * r,
          0.019,
          0.02,
          0.019,
          i % 3 ? paper : honey,
        );
      }
      break;
    case 'kernel':
      oval(g, 0, 0, 0.012, 0.023, 0.018, 0.022, paper);
      break;
    case 'basket':
      block(g, 0, -0.131, 0, 0.185, 0.118, 0.164, sea, 0.014);
      for (const s of [-1, 1]) ring(g, 0, -0.069, s * 0.034, 0.068, 0.006, black, false);
      for (let i = -2; i <= 2; i++) block(g, i * 0.031, -0.123, 0.082, 0.012, 0.062, 0.004, sky);
      for (const s of [-1, 1]) oval(g, s * 0.037, -0.071, 0.017, 0.041, 0.04, 0.04, s > 0 ? peach : honey);
      break;
    case 'carton':
      block(g, 0, 0, 0, 0.101, 0.151, 0.075, paper, 0.009);
      block(g, 0, 0.011, 0, 0.103, 0.059, 0.077, blue);
      tube(g, -0.02, 0.08, 0, 0.018, 0.017, sky);
      break;
    default:
      return false;
  }
  return true;
}

// 商店、健身与公共服务的小物按各自握点建模。能收拢的部件在下方独立定位。
export function buildOutingProp(kit, g, key) {
  if (food(kit, g, key)) return;
  const { block, rod, tube, ring, oval, brass, wood, cream } = kit;
  switch (key) {
    case 'tape':
      block(g, 0, 0, 0, 0.099, 0.097, 0.065, honey, 0.019);
      ring(g, 0, 0, 0.034, 0.032, 0.008, black, false);
      break;
    case 'tapeLine':
      block(g, 0, 0, 0, 1, 0.029, 0.006, '#f9e797');
      for (let i = -11; i <= 11; i++)
        block(g, i / 24, 0.008, 0.004, 0.006, i % 4 ? 0.009 : 0.017, 0.002, black);
      break;
    case 'hanger':
      ring(g, 0, 0.065, 0, 0.03, 0.006, brass, false);
      for (const s of [-1, 1]) {
        rod(g, [0, 0.044, 0], [s * 0.147, -0.012, 0], 0.009, wood);
        block(g, s * 0.119, -0.052, 0, 0.081, 0.087, 0.035, blue, 0.012).rotation.z = 0.35 * s;
      }
      block(g, 0, -0.101, 0, 0.182, 0.222, 0.041, blue, 0.021);
      for (const y of [-0.04, -0.082, -0.124, -0.166]) block(g, 0, y, 0, 0.183, 0.012, 0.042, paper);
      ring(g, 0, -0.013, 0.021, 0.039, 0.007, cream, false);
      break;
    case 'flowers':
      tube(g, 0, 0.01, 0, 0.109, 0.215, '#d7ad79', 0.038, 10);
      ring(g, 0, -0.035, 0, 0.066, 0.009, red);
      for (let j = 0; j < 9; j++) {
        const r = 0.036 * Math.sqrt(j),
          theta = j * 2.4;
        const x = r * Math.cos(theta),
          z = r * Math.sin(theta),
          y = 0.167 - 0.37 * r;
        rod(g, [0, 0, 0], [x, y, z], 0.005, green);
        for (let i = 0; i < 5; i++)
          oval(
            g,
            x + 0.019 * Math.cos(i * 1.257),
            y,
            z + 0.019 * Math.sin(i * 1.257),
            0.023,
            0.025,
            0.023,
            [pink, peach, paper][j % 3],
          );
        oval(g, x, y + 0.018, z, 0.018, 0.014, 0.018, honey);
      }
      break;
    case 'catToy':
      rod(g, [0, 0, -0.06], [0, 0.075, 0.31], 0.011, wood, 0.006);
      break;
    case 'tassel':
      rod(g, [0, 0, 0], [0, -0.215, 0], 0.003, paper);
      oval(g, 0, -0.22, 0, 0.032, 0.055, 0.03, peach);
      for (const s of [-1, 1]) oval(g, s * 0.027, -0.266, 0, 0.017, 0.044, 0.01, pink).rotation.z = s * 0.41;
      break;
    // 趴在地上的小猫只抬头和伸前爪，四个部件各自绕颈、肩和尾根转动。
    case 'kitten':
      oval(g, 0, 0.098, 0.067, 0.091, 0.092, 0.142, '#d69152');
      oval(g, 0, 0.086, -0.018, 0.077, 0.083, 0.076, cream);
      for (const s of [-1, 1]) {
        oval(g, s * 0.055, 0.051, 0.146, 0.054, 0.052, 0.073, '#c5884b');
        if (s === -1) oval(g, -0.056, 0.026, -0.059, 0.032, 0.021, 0.067, cream);
        for (let i = 0; i < 3; i++)
          oval(g, s * 0.076, 0.13, 0.014 + i * 0.055, 0.012, 0.041, 0.014, '#a9613e').rotation.z = -s * 0.28;
      }
      for (let i = 0; i < 3; i++)
        oval(
          g,
          0,
          0.005,
          0.067,
          0.112 + i * 0.009,
          0.002,
          0.167 + i * 0.009,
          kit.surface('#352323', { transparent: true, opacity: 0.082, depthWrite: false }),
        );
      break;
    case 'muzzle':
      oval(g, 0, 0, 0, 0.103, 0.086, 0.084, '#d69152');
      for (const s of [-1, 1]) {
        oval(g, s * 0.073, 0.063, 0.009, 0.033, 0.064, 0.026, '#d69152').rotation.z = s * 0.3;
        oval(g, s * 0.074, 0.074, -0.005, 0.017, 0.035, 0.014, pink).rotation.z = s * 0.32;
        oval(g, s * 0.035, -0.022, -0.063, 0.043, 0.034, 0.021, cream);
        oval(g, s * 0.043, 0.009, -0.073, 0.012, 0.015, 0.009, black);
        oval(g, s * 0.044 - 0.003, 0.014, -0.081, 0.004, 0.005, 0.002, paper);
        for (let i = 0; i < 2; i++)
          rod(
            g,
            [s * 0.044, -0.019 - i * 0.007, -0.081],
            [s * 0.128, -0.017 - i * 0.021, -0.077],
            0.0016,
            cream,
          );
      }
      oval(g, 0, -0.012, -0.086, 0.011, 0.008, 0.005, '#8d4f4f');
      ring(g, 0, -0.052, 0, 0.074, 0.006, red);
      oval(g, 0, -0.067, -0.074, 0.011, 0.011, 0.009, brass);
      break;
    case 'paw':
      oval(g, 0, 0, -0.052, 0.027, 0.025, 0.069, '#d69152');
      oval(g, 0, 0, -0.114, 0.029, 0.025, 0.033, cream);
      break;
    case 'tail':
      for (let i = 0; i < 10; i++) {
        const u = i / 9;
        oval(
          g,
          -0.071 * Math.sin(u * 2.11),
          0.031 * u + 0.076 * u * u,
          0.118 * u,
          0.026,
          0.024,
          0.023,
          i >= 8 ? cream : i % 4 === 1 ? '#995535' : '#c58754',
        );
      }
      break;
    case 'controller':
      block(g, 0, 0, 0, 0.236, 0.085, 0.09, black, 0.035);
      for (const s of [-1, 1]) {
        block(g, s * 0.087, -0.033, -0.018, 0.067, 0.108, 0.082, s > 0 ? peach : sky, 0.028);
        tube(g, s * 0.067, 0.046, 0.002, 0.018, 0.023, cream);
      }
      block(g, 0, 0.042, 0.015, 0.059, 0.005, 0.019, blue);
      break;
    case 'ukulele':
      for (const [x, r] of [
        [-0.133, 0.102],
        [-0.032, 0.074],
      ])
        oval(g, x, 0, 0, r, r, 0.042, '#bb6a39');
      block(g, 0.124, 0, 0, 0.289, 0.047, 0.032, '#7a4b39', 0.008);
      block(g, 0.254, 0, 0, 0.084, 0.069, 0.046, wood, 0.008);
      for (let i = 0; i < 7; i++) block(g, 0.052 + i * 0.026, 0, 0.018, 0.003, 0.043, 0.008, brass);
      oval(g, -0.089, 0, 0.043, 0.036, 0.036, 0.003, black);
      ring(g, -0.089, 0, 0.046, 0.039, 0.004, paper, false);
      for (let i = -1.5; i <= 1.5; i++)
        rod(g, [-0.164, i * 0.009, 0.048], [0.26, i * 0.009, 0.026], 0.0015, cream);
      break;
    case 'pulseMeter':
      block(g, 0, 0, 0, 0.107, 0.066, 0.098, cream, 0.014);
      block(g, 0, 0.033, 0, 0.088, 0.007, 0.07, blue, 0.003);
      ring(g, 0, -0.041, 0, 0.039, 0.013, sea, false);
      break;
    case 'pulseLight':
      for (const s of [-1, 1]) oval(g, s * 0.009, 0, 0, 0.014, 0.005, 0.021, peach).rotation.y = -s * 0.65;
      break;
    case 'passbook':
      block(g, 0, 0, 0, 0.157, 0.118, 0.021, red, 0.01);
      ring(g, 0, 0.014, 0.014, 0.021, 0.004, honey, false);
      block(g, 0, -0.027, 0.011, 0.088, 0.008, 0.004, paper);
      break;
    case 'ticket':
      block(g, 0, 0, 0, 0.097, 0.143, 0.006, paper);
      for (let i = 0; i < 6; i++)
        block(g, 0, i * 0.017 - 0.037, 0.004, 0.069, i === 4 ? 0.014 : 0.004, 0.002, i === 4 ? red : blue);
      break;
    case 'camera':
      block(g, 0, 0, 0, 0.244, 0.133, 0.084, black, 0.017);
      block(g, 0, 0.061, 0, 0.236, 0.021, 0.081, '#bac0c4', 0.007);
      block(g, 0, 0.083, 0, 0.084, 0.036, 0.074, black, 0.006);
      rod(g, [0, 0, 0.035], [0, 0, 0.116], 0.057, blue);
      ring(g, 0, 0, 0.114, 0.053, 0.006, cream, false);
      oval(g, 0, 0, 0.115, 0.042, 0.042, 0.012, '#4884a1');
      oval(g, -0.014, 0.015, 0.127, 0.011, 0.011, 0.003, sky);
      break;
    case 'flash':
      for (let i = 0; i < 4; i++)
        block(g, 0, 0, 0, 0.015, i % 2 ? 0.149 : 0.235, 0.018, kit.bulb, 0.006).rotation.z =
          (i * Math.PI) / 4;
      break;
    default:
      parkProp(kit, g, key);
  }
}

// 风筝和小风车都以手中的牵引点为轴，樱花用多瓣曲面保持不同角度的厚度。
function parkProp(kit, g, key) {
  const { block, oval, rod } = kit;
  if (key === 'stem') {
    rod(g, [0, -0.083, 0], [0, 0.283, 0.062], 0.007, paper);
  } else if (key === 'windmill') {
    for (let i = 0; i < 6; i++) {
      const blade = kit.group(g);
      blade.rotation.z = (i * Math.PI) / 3;
      oval(blade, 0.025, 0.076, 0, 0.044, 0.084, 0.013, [red, honey, sea, sky, pink, peach][i]).rotation.z =
        -0.51;
      rod(blade, [0, 0, 0], [0.012, 0.085, 0.011], 0.006, paper, 0.003);
    }
    oval(g, 0, 0, 0, 0.025, 0.025, 0.026, paper);
  } else if (key === 'kite') {
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      block(
        g,
        Math.cos(a) * 0.087,
        Math.sin(a) * 0.087,
        0,
        0.122,
        0.122,
        0.013,
        [honey, peach, sea, sky][i],
        0.008,
      ).rotation.z = Math.PI / 4;
    }
    for (const s of [-1, 1]) rod(g, [0.174 * s, 0, 0.01], [0, 0, 0.01], 0.005, paper);
    rod(g, [0, -0.282, 0.01], [0, 0.173, 0.01], 0.004, paper);
    for (let i = 0; i < 2; i++)
      for (const s of [-1, 1])
        oval(g, s * 0.021, -0.199 - 0.076 * i, 0.009, 0.028, 0.011, 0.01, i ? peach : honey).rotation.z =
          s * 0.36;
  } else if (key === 'string') {
    rod(g, [0, 0, 0], [0, 1, 0], 0.0043, paper);
  } else if (key === 'petals') {
    for (let j = 0; j < 5; j++)
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI) / 2.5;
        oval(
          g,
          j * 0.073 - 0.15 + 0.019 * Math.cos(a),
          Math.sin(j * 5.4) * 0.085,
          0.019 * Math.sin(a),
          0.022,
          0.007,
          0.014,
          j % 2 ? pink : '#ffe0ee',
        ).rotation.y = -a;
      }
  }
}

const up = new T.Vector3(0, 1, 0);
const delta = new T.Vector3();
// 将实体工具放到姿态求解后的掌心，不用面向相机的平面图。拿起前和放下后会由通用工具架收纳。
export function holdOuting(site, t, objects, left, right, center) {
  const { u, beat, lift } = outingMotion(site.action, t);
  const [a, b] = objects;
  switch (site.outing) {
    case 'latte':
    case 'milkTea':
      a.position.z += 0.033;
      a.rotation.x = site.outing === 'latte' ? -0.413 * lift : -0.057 * beat;
      break;
    case 'croissant':
    case 'steamer':
    case 'popcorn':
    case 'basket':
    case 'passbook':
      a.position.copy(left);
      b.position.copy(right);
      if (site.outing === 'popcorn' || site.outing === 'steamer') {
        a.position.x -= 0.044;
        a.position.z += 0.059;
        b.position.z += 0.043;
      }
      if (site.outing === 'croissant') {
        a.rotation.z = -0.29 * lift;
        a.position.z += 0.044;
      }
      if (site.outing === 'basket') {
        a.position.x += 0.046;
        b.rotation.y = 0.76 * beat;
      }
      if (site.outing === 'passbook') b.rotation.z = -0.18 * lift;
      break;
    case 'burger':
      a.position.z += 0.053;
      a.rotation.x = -0.146 * lift;
      break;
    case 'tape':
      a.position.copy(right);
      b.position.copy(center);
      delta.subVectors(left, right);
      b.scale.x = delta.length() * a.scale.x;
      b.rotation.z = Math.atan2(delta.y, delta.x);
      b.rotation.y = -Math.atan2(delta.z, delta.x);
      break;
    case 'hanger':
      a.position.z += 0.051;
      a.rotation.y = 0.181 * beat;
      break;
    case 'flowers':
      a.rotation.x = 0.19 - 0.236 * lift;
      a.position.z += 0.079;
      break;
    case 'catToy':
      a.position.copy(right);
      a.rotation.y = 0.59 * beat;
      b.position.set(0, 0.075, 0.31).multiplyScalar(a.scale.x).applyQuaternion(a.quaternion).add(right);
      b.rotation.z = 0.52 * Math.cos(t * 2.244);
      {
        const [body, head, paw, tail] = objects.slice(2);
        const x = -0.141,
          z = 0.558;
        const reach = Math.max(0, Math.sin(t * 2.244 - 0.419));
        body.position.set(x, 0, z);
        head.position.set(x, 0.162 + 0.014 * reach, z - 0.052);
        head.rotation.set(0.218 + 0.157 * reach, -0.584 * beat, 0.081 * beat);
        paw.position.set(x + 0.051, 0.087, z - 0.031);
        paw.rotation.set(0.931 * reach - 0.437, -0.4 * beat, 0);
        tail.position.set(x, 0.098, z + 0.164);
        tail.rotation.y = 0.752 * Math.sin(t * 2.23);
      }
      break;
    case 'controller':
      a.rotation.z = 0.28 * beat;
      a.position.z += 0.027;
      break;
    case 'ukulele':
      a.position.set(left.x - 0.219, left.y - 0.038, left.z + 0.045);
      a.rotation.z = 0.164;
      a.rotation.y = 0.173;
      break;
    case 'weights':
      a.position.copy(left);
      b.position.copy(right);
      break;
    case 'pulseMeter':
      a.position.copy(left);
      b.position.copy(left);
      b.position.y += 0.04;
      b.scale.multiplyScalar(0.89 + 0.33 * Math.pow(Math.max(0, Math.sin(7.1 * t)), 6));
      break;
    case 'camera':
      a.position.z += 0.061;
      b.position.set(0.081, 0.046, 0.068).add(a.position);
      b.visible = Math.abs(u - 0.485) < 0.034;
      b.scale.multiplyScalar(Math.max(0, 1 - Math.abs(u - 0.485) / 0.034));
      break;
    case 'kite': {
      // 真实线头固定在手上。各人在桥上放出的长度不同，收线时纸鸢由天空逐渐回到掌心。
      const rank = Number(site.id.at(-1));
      const height = [2.42, 1.93, 1.755, 2.342][rank] ?? 2.22;
      const released = Math.min(1, a.scale.x);
      const sway = 0.283 * Math.sin(t * 1.31 + rank) + (rank % 2 ? -0.38 : 0.362);
      a.position
        .set(sway, height + 0.262 * lift, 0.925 + 0.178 * beat)
        .multiplyScalar(released)
        .add(left);
      a.scale.multiplyScalar(1.63);
      a.rotation.z = beat * 0.328;
      a.rotation.x = -0.365 + 0.055 * beat;
      a.rotation.y = 0.159 * Math.cos(t * 0.946);
      b.position.copy(left);
      delta.subVectors(a.position, left);
      b.scale.y = delta.length();
      b.quaternion.setFromUnitVectors(up, delta.normalize());
      break;
    }
    case 'petals':
      a.position.y += 0.027 + 0.532 * (1 - lift);
      a.position.z += 0.212 - 0.127 * lift;
      a.rotation.y = t * 1.05;
      a.scale.multiplyScalar(Math.min(1, u * 7, (1 - u) * 7));
      break;
    case 'windmill':
      b.position.copy(left);
      a.position.set(0, 0.283, 0.077).multiplyScalar(b.scale.x).add(left);
      a.rotation.z = t * 5.6 - Math.cos(t * 1.1);
      break;
  }
}
