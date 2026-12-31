import { serviceCounter } from './life/counter.js';
import * as T from './vendor/three.module.min.js';
import { workshop, batchDetails } from './materials.js';
import { botanics } from './botanical.js';
import { scenery, localLights } from './scenery.js';
import { shopKit, pavement } from './shop-kit.js';
import { movingShop } from './street-life.js';
import { roadVehicle } from './shop-cars.js';
import { neighbourhood } from './streetscape.js';

// 独立的室内场景只开放浏览。主屋家具、编辑记录、窗框投影和备用镜面不带进店铺。
export async function storefront(id, unused, decor, environment) {
  const ramen = id === 'ramen';
  if (!ramen && id !== 'market') throw Error('未知场所');
  // 只加载当前场所的模型代码，首次进店不等待另一家商铺。
  const decorate = ramen
    ? (await import('./ramen.js')).noodleBar
    : (await import('./market.js')).convenienceStore;
  const world = new T.Scene(),
    kit = workshop(),
    craft = shopKit(kit, ramen),
    plants = botanics(kit);
  const mini = scenery(world),
    lights = localLights(world, environment, mini);
  const { group, block, ink, wood, darkWood } = kit;
  const w = ramen ? 9.62 : 12.54,
    d = ramen ? 7.41 : 9.34;
  const L = -w / 2,
    R = w / 2,
    B = -d / 2,
    F = d / 2;
  const fixed = group(world);
  // 四面外墙各自剖切，纯室内小件不依赖外墙的可见性。
  const left = group(world, L, 0, 0, Math.PI / 2),
    right = group(world, R, 0, 0, -Math.PI / 2);
  const back = group(world, 0, 0, B),
    front = group(world, 0, 0, F, Math.PI);
  const high = group(world);
  const trees = pavement(world, kit, mini, w, d, ramen);
  const floor = ramen
    ? craft.tiles(['#b4997f', '#b0967d', '#bca68b', '#aa8c76'], 12, 9, '#8d7969', 0.72)
    : craft.tiles(['#efede1', '#e4e5d9', '#eae8dd', '#f3f1e6'], 16, 12, '#b2bbb3', 0.379);
  block(fixed, 0, -0.114, 0, w + 0.134, 0.214, d + 0.134, ramen ? darkWood : '#79867e');
  block(fixed, 0, -0.011, 0, w, 0.022, d, floor);
  // 窗框与木作顶边做成连续压条，俯视时只留地面压线。
  for (const [wall, span] of [
    [back, w],
    [left, d],
    [right, d],
  ]) {
    block(wall, 0, 1.571, 0, span, 3.136, 0.126, ramen ? '#d7bb90' : '#eaeadd');
    block(wall, 0, 3.139, 0, span + 0.107, 0.104, 0.171, ramen ? darkWood : ink);
    block(wall, 0, 0.118, 0.089, span, 0.222, 0.058, ramen ? wood : '#939899');
  }
  for (const s of [-1, 1]) {
    block(fixed, s * R, 0.036, 0, 0.144, 0.078, d, ink);
    block(fixed, 0, 0.027, s * F, w, 0.064, 0.084, ink);
  }
  // 正面橱窗与门头在从街上向店内查看时剖去，旋到收银台或厨房后就能看到反面窗景。
  const entry = ramen ? 1.976 : -3.017;
  for (const [a, b] of [
    [L, entry - 0.859],
    [entry + 0.859, R],
  ]) {
    const width = b - a,
      sections = Math.ceil(width / 1.437);
    block(front, (a + b) / 2, 1.267, 0, width, 2.512, 0.029, craft.panel);
    for (let j = 0; j <= sections; j++)
      block(front, a + (j * width) / sections, 1.212, 0, 0.052, 2.491, 0.083, ramen ? darkWood : ink);
    if (ramen)
      for (let i = 0; i < Math.floor(width / 0.107); i++)
        block(front, a + 0.066 + i * 0.107, 0.589, 0.027, 0.049, 1.119, 0.084, wood);
    else
      for (const [y, h, color] of [
        [1.047, 0.083, '#238a79'],
        [1.15, 0.042, '#ffb341'],
      ])
        block(front, (a + b) / 2, y, 0.017, width, h, 0.039, color);
  }
  block(front, 0, 2.844, 0, w, 0.619, 0.172, ramen ? wood : '#d8e8dc');
  block(front, 0, 3.121, 0, w + 0.123, 0.105, 0.189, ink);
  block(fixed, -entry, 0.016, F, 0.139 + 1.665, 0.044, 0.346, craft.steel);
  block(fixed, -entry, 0.019, F - 0.531, 1.684, 0.029, 0.709, ramen ? '#404454' : '#1e695e', 0.012);
  for (let j = 0; j < 14; j++)
    block(fixed, -entry, 0.037, F - 0.854 + 0.048 * j, 1.604, 0.004, 0.007, ramen ? '#6e6865' : '#428777');
  const params = {
    world,
    kit,
    craft,
    mini,
    plants,
    lights,
    fixed,
    left,
    right,
    back,
    front,
    high,
    w,
    d,
    L,
    R,
    B,
    F,
  };
  const street = neighbourhood(params, ramen);
  const life = movingShop(params, ramen, roadVehicle, environment);
  decorate(params);
  // 本店只持有营业设施，店员的身份与小屋访客、街区行人共享。
  const counter = serviceCounter(params, life.world, id);
  mini.complete();
  // 固定室内陈设独立于每面外墙合批。外墙只影响可见性，照明不会因转过一个角度跳变。
  for (const part of [fixed, back, front, left, right, high]) {
    batchDetails(part);
    if (part !== fixed)
      part.traverse((mesh) => {
        mesh.castShadow = false;
      });
  }
  const area = {
    bounds: [L - 0.546, R + 0.546, B - 0.449, F + 1.072],
    height: 3.34,
    frontHeight: 1.836,
    center: [0, 0.934, 0.397],
    yaw: ramen ? 0.357 : 0.511,
    pitch: ramen ? 0.619 : 0.571,
    zoom: ramen ? 1.073 : 1.091,
    minZoom: 0.761,
    maxZoom: 5.055,
    minPitch: 0.223,
    focus: ramen
      ? [
          [-2.15, -2.677, 2.31, 0.116, 0.56],
          [-0.971, 0.512, 2.356, -0.28, 0.486],
          [2.73, 0.201, 2.104, 0.61, 0.556],
          [-3.834, 1.829, 2.679, 0.558, 0.49],
          [3.111, 2.191, 2.766, -0.511, 0.561],
        ]
      : [
          [-4.629, 1.751, 2.254, 0.641, 0.535],
          [2.33, -3.89, 2.239, -0.243, 0.454],
          [-2.84, -3.876, 2.222, 0.293, 0.491],
          [1.13, 0.07, 2.026, 0.651, 0.543],
          [4.776, 1.629, 2.511, -0.484, 0.574],
        ],
  };
  // 所有时间段保留实景局部光。正上方移除遮住操作台的吊灯和长招牌。
  function update(camera, target) {
    trees(camera, target);
    street.update(camera, target);
    const nearTop = camera.getWorldDirection(viewDirection).y < -0.971;
    left.visible = !nearTop && camera.position.x > L;
    right.visible = !nearTop && camera.position.x < R;
    back.visible = !nearTop && camera.position.z > B;
    front.visible = !nearTop && camera.position.z < F;
    high.visible = !nearTop && camera.position.distanceTo(target) > (ramen ? 8.26 : 9.785);
  }
  const viewDirection = new T.Vector3();
  // 店内灯箱在夜间保持可读，照明与商店招牌的色温相匹配。
  function light(time) {
    lights.set(time);
    street.set(time);
    life.light(time);
    const night = time === 'night';
    kit.bulb.color.set(ramen ? '#ffdda0' : '#eeffff').multiplyScalar(night ? 2.586 : 1.764);
    kit.halo.opacity = night ? 0.268 : 0.097;
    world.background = new T.Color(night ? '#273858' : time === 'day' ? '#aab8c4' : '#e7c6b4');
  }
  return { world, area, light, update, life, counter };
}
