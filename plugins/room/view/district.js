import * as T from './vendor/three.module.min.js';
import { random } from './materials.js';
import { scenery, localLights } from './scenery.js';
import { riverCrossings } from './bridges.js';
import { movingDistrict } from './street-life.js';
import { landscape, destinations, streetNetwork } from './urban-plan.js';
import { cityPlan } from './land-use.js';
import { landmarks, blockHouse } from './town-architecture.js';
import { cityBounds } from './city/places.js';
import { walkingTrail } from './life/trail.js';

// 街边树冠由非对称枝簇组成。同一片林带有不同株高、叶色和花期。
export function arborist(mini, rng) {
  const greens = ['#337960', '#62914f', '#769c51', '#4e855c', '#55937b', '#77a66b'];
  const cherry = ['#f2acae', '#ffccb8', '#dd8994', '#f0b5ac', '#efa6b6', '#f4c4b8'];
  return (x, z, h, pink = false) => {
    const trees = pink ? cherry : greens;
    const canopy = h * (pink ? 0.37 : 0.29);
    const tone = Math.floor(rng() * 5);
    const g = mini.at(x, 0, z, rng() * 6.283);
    g.can(0, h * 0.308, 0, 0.049 * h, h * 0.632, '#735746', 0.739);
    // 近景树池沿树脚环植低灌木和小花，全部控制在已检查的树冠半径之内。
    if (Math.abs(x) < 17 && Math.abs(z) < 14) {
      const r = canopy * 0.846;
      for (let n = 0; n < 6; n++) {
        const dx = r * Math.cos(n * 1.047),
          dz = r * Math.sin(n * 1.047);
        g.orb(dx, 0.074, dz, 0.105, 0.079, 0.101, n % 2 ? '#759344' : '#477a50', mini.neutral, false);
        if (n % 2 || pink)
          g.orb(dx, 0.147, dz, 0.043, 0.042, 0.047, n % 2 ? '#ffcf84' : '#fbbbce', mini.neutral, false);
      }
    }
    g.orb(0, h * 0.703, 0, canopy, canopy * (pink ? 0.788 : 1.173), canopy, trees[tone]);
    for (let j = 0; j < 5; j++) {
      const a = j * 2.392,
        len = canopy * (0.593 + rng() * 0.345);
      const dx = Math.cos(a) * len,
        dz = Math.sin(a) * len,
        y = (0.514 + rng() * 0.232) * h;
      if (j % 2 === 0) g.beam([0, h * 0.269, 0], [dx, y, dz], h * 0.024, '#785941');
      const r = canopy * (0.571 + rng() * 0.202);
      g.orb(dx, y, dz, r, r * (pink ? 0.791 : 1.24), r, trees[(tone + j) % 6]);
    }
  };
}

// 沿河步道只渲染经过用地检查的座椅和街灯。
function embankment(mini, plan) {
  const iron = '#45535e';
  for (const [x, z, a, side] of plan.benches) {
    const b = mini.at(x, 0, z, a);
    for (const x0 of [-0.243, 0.243]) b.box(x0, 0.107, 0, 0.047, 0.219, 0.221, iron);
    b.box(0, 0.22, 0, 0.61, 0.047, 0.25, '#af714a');
    b.box(0, 0.317, 0.109 * side, 0.614, 0.173, 0.041, '#9f5d38');
  }
  for (const [x, z, a] of plan.lamps) streetlamp(mini.at(x, 0, z, a), mini);
}

// 小路灯上部保留金色灯罩和下透光面。
function streetlamp(b, mini) {
  b.can(0, 0.437, 0, 0.026, 0.874, '#4b4d51', 0.737);
  b.can(0, 0.069, 0, 0.063, 0.149, '#384659', 0.764);
  b.can(0, 0.927, 0, 0.066, 0.155, '#ffdf95', 1.17, mini.lamp, false);
  b.can(0, 1.043, 0, 0.104, 0.089, '#474551', 0.18);
}

// 中心花园、步行栈桥和广场水景，不把地标依次放在互不相干的方形地块上。
function garden(mini, rng, plan) {
  const fountain = mini.at(plan.fountain[0], 0, plan.fountain[1]);
  fountain.can(0, 0.081, 0, 0.672, 0.153, '#c9bda5', 1, mini.neutral, true, 36);
  fountain.can(0, 0.174, 0, 0.602, 0.057, '#51b8c5', 1, mini.silk, false, 36);
  fountain.can(0, 0.417, 0, 0.171, 0.557, '#eff0d8', 0.483);
  fountain.can(0, 0.643, 0, 0.232, 0.092, '#d9c89a', 1.63);
  fountain.orb(0, 0.786, 0, 0.135, 0.136, 0.135, '#e7ae46', mini.silk);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    fountain.beam(
      [0.31 * Math.cos(a), 0.659, 0.31 * Math.sin(a)],
      [0.415 * Math.cos(a), 0.219, 0.415 * Math.sin(a)],
      0.011,
      '#bceae6',
    );
  }
  const bridge = mini.at(1.042, 0.061, 9.288, -1.779);
  for (let j = 0; j < 19; j++)
    bridge.box(-1.782 + j * 0.197, 0.122 * Math.cos((j - 9) * 0.167), 0, 0.196, 0.123, 0.971, '#c38b5c');
  for (const s of [-1, 1]) {
    for (let i = 0; i <= 6; i++) bridge.box(-1.774 + i * 0.591, 0.211, s * 0.476, 0.068, 0.561, 0.074, '#9e4f38');
    bridge.box(0, 0.452, s * 0.477, 3.714, 0.073, 0.061, '#d9614b');
  }
  for (const [i, [x, z]] of plan.shrubs.entries()) {
    mini.orb(x, 0.091, z, 0.177, 0.159, 0.157, i % 2 ? '#6b9551' : '#46835c');
    for (let j = 0; j < 4; j++)
      mini.orb(
        x + rng() * 0.156 - 0.078,
        0.215,
        z + rng() * 0.151 - 0.079,
        0.04,
        0.045,
        0.04,
        i % 2 ? '#ffd5bf' : '#ffe092',
      );
  }
}

// 地图和店内使用独立世界坐标。自然曲线形成街区，所有入口由建筑的真实高度跟随镜头投影。
export function district(id, kit, decor, environment) {
  const world = new T.Scene(),
    mini = scenery(world),
    rng = random(66137);
  const network = streetNetwork();
  const plan = cityPlan(network, rng);
  const ground = landscape(world, kit, network, plan);
  riverCrossings(world, kit, mini, network, ground);
  const lights = localLights(world, environment, mini, true);
  const pick = landmarks(world, kit, mini, plan.houses);
  for (const house of plan.houses) blockHouse(mini, ...house);
  const tree = arborist(mini, rng);
  for (const row of plan.trees) tree(...row);
  embankment(mini, plan);
  const life = movingDistrict(network, plan, mini);
  const trail = walkingTrail(life.world);
  garden(mini, rng, plan);
  for (const [x, z] of [
    [-13.189, 3.327],
    [-7.855, 3.549],
    [8.373, 3.281],
    [11.849, 2.97],
    [-2.076, 1.629],
    [2.212, 1.729],
    [0.19, 9.22],
  ])
    lights.lightAt(x, 1.768, z, '#ffd18a', 9.61, 6.66);
  mini.complete(19);
  const area = {
    fov: 11,
    near: 9,
    far: 4650,
    bounds: cityBounds,
    framingSpan: 280,
    center: [0, 1.04, 0.11],
    height: 1.781,
    frontHeight: 1.235,
    extra: [[0, 8.281, -0.684]],
    yaw: 0.098,
    pitch: 0.832,
    zoom: 3.6,
    minZoom: 0.922,
    maxZoom: 11.321,
    minPitch: 0.554,
    panBounds: cityBounds,
    panRange: 106,
  };
  const anchors = Object.fromEntries(
    Object.entries(destinations).map(([name, p]) => [name, new T.Vector3(p.x, p.h + 0.239, p.z)]),
  );
  // 保存世界锚点的副本，每次绘制只重新投影地标位置。
  function update(camera, target, project) {
    const points = {};
    for (const [name, v] of Object.entries(anchors)) points[name] = v.clone().project(camera);
    project(points);
  }
  // 天空与路灯共用时段，不随镜头移动改变光照。
  function light(time) {
    world.background = new T.Color(time === 'night' ? '#18273f' : time === 'golden' ? '#dfb59e' : '#c5d7dd');
    lights.set(time);
    life.light(time);
  }
  return { world, area, pick, update, light, life, destinations, trail };
}
