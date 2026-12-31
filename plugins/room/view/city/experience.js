import * as T from '../vendor/three.module.min.js';
import { workshop, batchDetails, random } from '../materials.js';
import { furnish } from '../furniture.js';
import { botanics } from '../botanical.js';
import { scenery, localLights } from '../scenery.js';
import { shopKit, pavement } from '../shop-kit.js';
import { roadVehicle } from '../shop-cars.js';
import { movingShop } from '../street-life.js';
import { neighbourhood } from '../streetscape.js';
import { venues } from './places.js';
import { shopfront, riverwalk } from './building.js';

// 到访时只解析所选业态的模型。清单中的每一项都有对应的室内或园区工厂。
const sources = {
  guga: villas,
  penguin: villas,
  central: gardens,
  sakura: gardens,
  // 水族馆和游乐园各自体量较大，分别取用。
  funfair: () => import('./funfair.js'),
  // 水族馆的展缸和鱼群无需随公园一起初始化。
  aquarium: () => import('./aquarium.js'),
  cafe: food,
  tea: food,
  bakery: food,
  breakfast: food,
  burger: food,
  furniture: retail,
  fashion: retail,
  florist: retail,
  pet: retail,
  gym: equipment,
  music: equipment,
  computer: equipment,
  cinema: equipment,
  hospital: services,
  bank: services,
  supermarket: services,
};
// 组件随场景集按需加载，切回同一区时浏览器可复用已解析的模块。
function villas() {
  return import('./villas.js');
}
// 两座公园共用造园工具与拱桥。
function gardens() {
  return import('./gardens.js');
}
// 餐饮区共用器皿与加工设备。
function food() {
  return import('./food.js');
}
// 生活店共享展柜、花束和衣架。
function retail() {
  return import('./retail.js');
}
// 设备区分别组装试听、电脑、训练和放映设施。
function equipment() {
  return import('./equipment.js');
}
// 公共大厅共享取号屏、座椅和入口。
function services() {
  return import('./services.js');
}

// 每个地点有独立的资源所有权和世界坐标。主体、可剖切外墙和动态物体分别合批。
export async function destinationScene(id, sharedKit, unusedDecor, environment, wanted) {
  if (!Object.hasOwn(sources, id)) throw Error('未知地点');
  const mod = await sources[id]();
  // 目标已撤回时到此为止，迟到的代码模块不抢占当前场所的缓存和显存。
  if (wanted && !wanted()) return null;
  const spec = mod.designs[id];
  const { w, d, water = 0 } = spec;
  const world = new T.Scene(),
    kit = workshop(),
    craft = shopKit(kit, false),
    mini = scenery(world);
  const lights = localLights(world, environment, mini);
  const seed = Array.from(id).reduce((a, ch) => ((a * 29) % 100000) + ch.charCodeAt(0), 13);
  const plants = botanics(kit);
  const area = {
    bounds: [-w / 2 - 0.47, w / 2 + 0.47, -d / 2 - 0.42, d / 2 + 0.69],
    center: [0, 1.06, 0],
    height: 3.45,
    frontHeight: 1.08,
    yaw: 0.238,
    pitch: 0.611,
    zoom: 1.11,
    minZoom: 0.677,
    maxZoom: 5.57,
    minPitch: 0.128,
    panRange: w * 1.8,
    ...spec.area,
  };
  const blocks = [],
    animators = [],
    modes = [],
    angles = [];
  // 同步剖切的构件放到同一批，保持灯光与室内固定物件独立。
  function layer(parent = world, x = 0, y = 0, z = 0, angle = 0) {
    const part = kit.group(parent, x, y, z, angle);
    blocks.push(part);
    return part;
  }
  const fixed = layer(),
    left = layer(),
    right = layer(),
    front = layer(),
    back = layer(),
    high = layer();
  const {
    group,
    block: box,
    oval: orb,
    ring,
    rod,
    tube,
    brass,
    wood,
    darkWood,
    ink,
    cream,
    bulb,
    shade,
    marble,
    glass,
  } = kit;
  const { sign, frontDisk, ceramic, maple, panel, steel, stainless } = craft;
  let furniture;
  // 主屋工艺复用独立材质与造型，绝不从主屋借走可移动的物件。
  function decor() {
    return (furniture ??= furnish(kit));
  }
  // 按场地坐标安放独立家具，接地影只施加一次。
  function piece(parent, kind, x, z, yaw = 0, scale = 1, y = 0) {
    const node = group(parent, x, y, z, yaw);
    node.scale.setScalar(scale);
    decor().makers[kind](node);
    if (!['rug', 'guestMat', 'musicRug', 'yoga', 'arcLamp'].includes(kind))
      shade(node, 0, 0.004, 0, 1.27, 1.06, 0.43);
    return node;
  }
  // 不同房间使用同一套线性照明。色温变化只发生在切换时段时。
  function lightAt(...values) {
    lights.lightAt(...values);
  }
  // 只在当前场所播放期间推进环境动画。
  function animate(fn) {
    animators.push(fn);
  }
  // 时段变化时单独更新店内灯光或显示屏。
  function atTime(fn) {
    modes.push(fn);
  }
  // 移动镜头时只调整遮挡关系。
  function onView(fn) {
    angles.push(fn);
  }
  const c = {
    id,
    reflection: sharedKit.mirror,
    venue: venues[id],
    spec,
    world,
    kit,
    craft,
    mini,
    lights,
    plants,
    decor,
    area,
    seed,
    rng: random(seed),
    w,
    d,
    L: -w / 2,
    R: w / 2,
    B: -d / 2,
    F: d / 2,
    fixed,
    left,
    right,
    front,
    back,
    high,
    layer,
    lightAt,
    animate,
    atTime,
    onView,
    piece,
    group,
    box,
    orb,
    rod,
    tube,
    ring,
    shade,
    brass,
    wood,
    darkWood,
    marble,
    glass,
    ink,
    cream,
    bulb,
    sign,
    frontDisk,
    ceramic,
    maple,
    panel,
    steel,
    stainless,
    plant: plants.plant,
  };
  // 临河店铺与院落在后排退进一段，留出完整水岸。交通和外侧街楼沿新的路缘排列。
  const streetContext = { ...c, w: w + (spec.verge ?? 0) * 2, d: d + 2 * water };
  const trees = pavement(world, kit, mini, streetContext.w, streetContext.d, false);
  const street = neighbourhood(streetContext, false);
  const traffic = movingShop(streetContext, false, roadVehicle, environment);
  c.live = kit.group(traffic.world);
  c.live.name = 'ambience-' + id;
  if (water) riverwalk(c, water);
  if (!spec.custom) shopfront(c);
  const special = mod.decorate(c) ?? {};
  mini.complete();
  // 各个独立剖切面分开合批，避免对父子组重复展开。
  for (const part of blocks) {
    batchDetails(part);
    if ([left, right, back, front, high].includes(part) || part.userData.cutaway)
      // 可剖切面只改变可见性，不加入固定投影。
      part.traverse((item) => {
        item.castShadow = false;
      });
  }
  let clock = 0;
  // 轻量绘制层只更新可见场景。暂停、切走或恢复时不补算后台时间。
  function advance(dt) {
    clock += dt;
    traffic.advance(dt);
    for (const step of animators) step(clock, dt);
  }
  // 各店内灯箱、建筑与窗外共用当前时段。
  function light(time) {
    lights.set(time);
    street.set(time);
    traffic.light(time);
    kit.bulb.color.set(spec.lamp ?? '#fff0c5').multiplyScalar(time === 'night' ? 2.49 : 1.41);
    kit.halo.opacity = time === 'night' ? 0.24 : 0.089;
    world.background = new T.Color(time === 'night' ? '#223456' : time === 'day' ? '#acc7d3' : '#efb6a0');
    for (const set of modes) set(time);
  }
  // 视角只影响挡住入口的墙、树冠和近侧装饰，不改变材质参数。
  function update(camera, target) {
    trees(camera, target);
    street.update(camera, target);
    const dx = camera.position.x - target.x,
      dz = camera.position.z - target.z;
    const height = camera.position.y - target.y,
      top = Math.hypot(dx, dz) < height * 0.171;
    left.visible = !top && dx > -0.081 * height;
    right.visible = !top && dx < 0.081 * height;
    back.visible = !top && dz > -0.084 * height;
    front.visible = !top && dz < 0.084 * height;
    high.visible = !top && camera.position.distanceTo(target) > Math.max(w * 0.824, 7.53);
    for (const draw of angles) draw(camera, target, top);
  }
  advance(0);
  return {
    world,
    area,
    light,
    update,
    life: { world: traffic.world, advance, light: traffic.light },
    ...special,
  };
}
