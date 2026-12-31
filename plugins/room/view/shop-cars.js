import * as T from './vendor/three.module.min.js';
import { batchDetails } from './materials.js';
import { curve } from './craft.js';

const colors = ['#f7b449', '#eeeae1', '#be4839', '#278e83', '#e4d9c8', '#57749c'];
const trim = '#293641';

// 在车辆纵轴上布置数个横截面。车肩、窗线和前盖各自收口，低角度时保留车身弧面。
function coachwork(kit, g, sections, material) {
  const position = [],
    indices = [];
  const ring = [
    [0, 0],
    [0.793, 0.006],
    [0.942, 0.072],
    [1, 0.263],
    [1, 0.646],
    [0.967, 0.814],
    [0.875, 0.972],
    [0.592, 0.992],
    [0, 1],
    [-0.592, 0.992],
    [-0.875, 0.972],
    [-0.967, 0.814],
    [-1, 0.646],
    [-1, 0.263],
    [-0.942, 0.072],
    [-0.793, 0.006],
  ];
  const size = ring.length;
  for (const [i, [x, lo, hi, r]] of sections.entries()) {
    for (const [z, h] of ring) position.push(x, lo + (hi - lo) * h, z * r);
    if (!i) continue;
    for (let k = 0; k < size; k++) {
      const a = (i - 1) * size + k,
        b = (i - 1) * size + ((k + 1) % size);
      indices.push(a, a + size, b, b, a + size, b + size);
    }
  }
  const end = (sections.length - 1) * size;
  for (let i = 1; i < size - 1; i++) indices.push(0, i, i + 1, end, end + i + 1, end + i);
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  kit.mesh(g, geo, material, 0, 0, 0);
}

// 轮胎外径与滚动距离一一对应。内侧轮拱独立安装，外部轮毂和辐条随轮胎转动。
function wheel(ctx, g, x, side) {
  const { kit, craft } = ctx;
  const { block, group, ring, rod } = kit;
  const { steel, frontDisk } = craft;
  frontDisk(g, x, 0.328, side * 0.837, 0.374, 0.094, '#252831');
  const tire = group(g, x, 0.328, side * 0.879);
  ring(tire, 0, 0, 0, 0.259, 0.069, '#20252b', false);
  frontDisk(tire, 0, 0, side * 0.047, 0.212, 0.034, '#48545f');
  ring(tire, 0, 0, side * 0.068, 0.202, 0.014, steel, false);
  ring(tire, 0, 0, side * 0.069, 0.131, 0.009, '#75828e', false);
  for (let k = 0; k < 7; k++) {
    const a = (k * Math.PI * 2) / 7;
    rod(tire, [0, 0, side * 0.071], [0.186 * Math.cos(a), 0.186 * Math.sin(a), side * 0.069], 0.026, steel, 0.013);
  }
  frontDisk(tire, 0, 0, side * 0.079, 0.059, 0.024, steel);
  return tire;
}

// 路面近景使用独立尺寸的城市轿车和旅行车。各车型有侧向分窗、行李架或顶灯。
export function roadVehicle(ctx, world, car, mats) {
  const { kit, craft } = ctx;
  const { block, rod, oval, group } = kit;
  const g = group(world),
    body = group(g),
    wheels = [];
  const { steel } = craft;
  const tint = colors[car.type],
    long = car.type === 1 || car.type === 5;
  const paint = kit.surface(tint, { metalness: 0.249, roughness: 0.357 });
  const glass = kit.surface('#294356', { metalness: 0.611, roughness: 0.203 });
  const lights = kit.surface('#ffd8a2', { emissive: '#ffc97b' });
  const rear = kit.surface('#bd271d', { emissive: '#f23822' });
  const low = long ? 1.014 : 0.945,
    high = long ? 1.619 : 1.469;
  const tail = long ? -1.429 : -1.061,
    nose = 0.571;
  coachwork(
    kit,
    body,
    [
      [-2.088, 0.298, 0.633, 0.657],
      [-2.02, 0.226, low - 0.054, 0.789],
      [-1.88, 0.178, low, 0.856],
      [-1.611, 0.177, low + 0.016, 0.873],
      [-0.642, 0.189, low + 0.017, 0.868],
      [0.763, 0.184, low - 0.009, 0.867],
      [1.269, 0.166, 0.872, 0.872],
      [1.839, 0.162, 0.797, 0.837],
      [2.021, 0.219, 0.712, 0.789],
      [2.073, 0.322, 0.592, 0.652],
    ],
    paint,
  );
  coachwork(
    kit,
    body,
    [
      [long ? -1.911 : -1.654, 0.851, low + 0.024, 0.702],
      [tail - 0.125, 0.867, high - 0.081, 0.744],
      [tail + 0.106, 0.851, high, 0.743],
      [0.166, 0.849, high, 0.728],
      [nose, 0.834, high - 0.058, 0.712],
      [1.234, 0.806, 0.89, 0.751],
    ],
    glass,
  );
  block(body, (tail + nose) * 0.5, high - 0.018, 0, nose - tail + 0.081, 0.094, 1.339, paint, 0.046);
  for (const side of [-1, 1]) {
    const z = side * 0.738;
    // A、B、C 柱和镀铬腰线沿车窗两侧排列，后视镜在前门前缘。
    rod(body, [nose - 0.026, high - 0.068, side * 0.662], [1.236, 0.884, z], 0.039, paint, 0.053);
    rod(body, [tail + 0.023, high - 0.066, side * 0.681], [long ? -1.88 : -1.637, low, z], 0.063, paint, 0.094);
    rod(body, [-0.227, 0.893, z], [-0.224, high - 0.026, side * 0.686], 0.047, trim, 0.038);
    curve(
      kit,
      body,
      [
        [tail - 0.491, low - 0.018, z],
        [-0.573, low + 0.018, side * 0.77],
        [0.564, low - 0.018, side * 0.773],
        [1.241, 0.884, z],
      ],
      0.018,
      steel,
    );
    rod(body, [-1.776, 0.392, side * 0.871], [1.739, 0.392, side * 0.871], 0.021, trim);
    for (const x of [-0.928, 0.221]) block(body, x, 0.79, side * 0.866, 0.207, 0.034, 0.048, steel, 0.015);
    rod(body, [0.764, 0.946, z], [0.807, 1.002, side * 0.962], 0.024, trim);
    oval(body, 0.798, 1.009, side * 0.951, 0.084, 0.068, 0.118, paint);
    oval(body, 0.741, 1.012, side * 0.951, 0.035, 0.048, 0.093, steel);
    if (long)
      rod(
        body,
        [tail + 0.083, high + 0.066, side * 0.493],
        [nose - 0.116, high + 0.066, side * 0.493],
        0.024,
        steel,
      );
    for (const x of [-1.303, 1.314]) wheels.push(wheel(ctx, g, x, side));
    block(body, 2.01, 0.58, side * 0.552, 0.085, 0.127, 0.366, trim, 0.028);
    block(body, 2.047, 0.597, side * 0.542, 0.087, 0.069, 0.319, lights, 0.023);
    block(body, -2.036, 0.669, side * 0.562, 0.063, 0.131, 0.352, rear, 0.029);
    block(body, -2.046, 0.698, side * 0.63, 0.064, 0.036, 0.152, '#ee9d65', 0.012);
    block(body, 3.146, 0.011, side * 0.467, 2.341, 0.009, 1.375, mats.beam);
  }
  block(body, 2.047, 0.377, 0, 0.059, 0.211, 0.896, trim, 0.029);
  for (let k = -1; k <= 1; k++) block(body, 2.081, 0.377 + 0.063 * k, 0, 0.027, 0.018, 0.774, steel);
  for (const side of [-1, 1]) {
    const plate = group(body, side * 2.094, 0.379, 0, (side * Math.PI) / 2);
    block(plate, 0, 0, 0, 0.449, 0.146, 0.026, car.type % 2 ? '#3b875e' : '#336295', 0.011);
    for (let j = -3; j <= 3; j++)
      block(plate, j * 0.05, 0, 0.016, 0.019, 0.084 - (j % 2) * 0.019, 0.007, '#b7cfcd');
  }
  if (car.type === 0) {
    block(body, -0.174, high + 0.079, 0, 0.204, 0.139, 0.578, trim, 0.028);
    block(body, -0.174, high + 0.122, 0, 0.221, 0.132, 0.494, lights, 0.028);
    for (const s of [-1, 1]) block(body, 0, 0.604, s * 0.867, 1.736, 0.106, 0.016, '#267570');
  }
  block(body, 0, 0.005, 0, 5.079, 0.009, 2.368, mats.contact);
  batchDetails(body);
  wheels.forEach((w) => batchDetails(w));
  g.traverse((item) => {
    item.castShadow = false;
  });
  // 轮胎按周长运动。车辆离开实际街巷后不再更新车轮和模型。
  function move() {
    g.visible = car.visible;
    if (!g.visible) return;
    g.position.set(car.x, car.y, car.z);
    g.rotation.y = car.yaw;
    const run = car.x * Math.cos(car.yaw) - car.z * Math.sin(car.yaw);
    for (const tire of wheels) tire.rotation.z = -run / 0.328;
  }
  // 黄昏到夜间打开近光灯。白天仍可看到抛光灯壳。
  function light(mode) {
    lights.emissiveIntensity = mode === 'day' ? 0.134 : mode === 'golden' ? 0.723 : 1.975;
    rear.emissiveIntensity = mode === 'day' ? 0.096 : 0.623;
  }
  return { move, light };
}
