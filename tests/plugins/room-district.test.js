import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as T from '../../plugins/room/view/vendor/three.module.min.js';
import { random } from '../../plugins/room/view/materials.js';
import { scenery } from '../../plugins/room/view/scenery.js';
import { destinations, streetNetwork } from '../../plugins/room/view/urban-plan.js';
import {
  cityPlan,
  clearOf,
  footprint,
  houseLot,
  roundLot,
  separated,
  landmarkLots,
} from '../../plugins/room/view/land-use.js';
import { blockHouse, buildings } from '../../plugins/room/view/town-architecture.js';
import { arborist } from '../../plugins/room/view/district.js';

const net = streetNetwork(),
  rng = random(66137),
  plan = cityPlan(net, rng);

// 无界面独立复核。沿每一段实际路面密集采样，以点到物件的真实欧氏距离核对留白。
function distance(shape, x, z) {
  const u = x - shape.x,
    v = z - shape.z;
  const a = Math.max(0, Math.abs(shape.c * u - shape.s * v) - shape.a);
  const b = Math.max(0, Math.abs(shape.s * u + shape.c * v) - shape.b);
  return Math.hypot(a, b) - shape.r;
}

// 不依赖占地算法的线段相交代码。路边的基准为沥青外缘，包含两侧铺装。
function clearance(shape, path) {
  let gap = Infinity;
  for (const edge of path.edges) {
    const n = Math.ceil(Math.sqrt(edge.length2) * 65);
    // 大型场馆也要覆盖最远屋檐，沿完整线段范围筛选。
    const r = shape.a + shape.b + shape.r + path.width / 2 + 3;
    if (edge.maxX < shape.x - r || edge.minX > shape.x + r || edge.maxZ < shape.z - r || edge.minZ > shape.z + r)
      continue;
    for (let k = 0; k <= n; k++) {
      const at = distance(shape, edge.x + (k * edge.u) / n, edge.z + (k * edge.v) / n) - path.width / 2;
      gap = Math.min(gap, at);
    }
  }
  return gap;
}

// 动态裁剪只压缩绘制数组，模拟坐标不变。重新转回来时矩阵和排列后的颜色必须匹配。
test('无界面 · 车船出入视野时保留各自的姿态和配色', () => {
  const world = new T.Scene(),
    mini = scenery(world),
    camera = new T.PerspectiveCamera(42, 1, 0.1, 100);
  const carts = [new T.Group(), new T.Group()];
  for (const [i, cart] of carts.entries()) {
    cart.position.set(i * 15, 0, -6);
    cart.updateMatrixWorld(true);
    mini.bind(cart, (model) => model.box(0, 0, 0, 1, 0.8, 0.74, i ? '#0000ff' : '#ff0000'));
  }
  mini.complete();
  const batch = world.children[0],
    tint = new T.Color(),
    worldMatrix = new T.Matrix4();
  for (const i of [0, 1, 2, 0]) {
    camera.position.x = 15 * i;
    camera.updateMatrixWorld(true);
    mini.sync(camera);
    assert.equal(batch.count, i < 2 ? 1 : 0);
    if (i === 2) continue;
    batch.getColorAt(0, tint);
    batch.getMatrixAt(0, worldMatrix);
    assert.equal(tint.getHex(), i ? 0x0000ff : 0xff0000);
    assert.equal(worldMatrix.elements[12], i * 15);
  }
  assert.equal(carts[1].position.x, 15);
});

// 连续曲线和完整外轮廓必须共同满足净距，防止人行道、建筑屋檐和河道互相穿插。
test('城市实景中所有建筑、树、桥、行道设施及初始车辆都有道路净空', (t) => {
  const { houses, trees, lots, cars } = plan;
  assert.equal(houses.filter((row) => row[7]).length, 25);
  assert.ok(houses.length >= 75 && trees.length >= 85 && cars.length >= 12);
  assert.equal(net.bridges.length, 8);
  assert.equal(lots.filter((row) => row.kind === 'landmark').length, 25);
  assert.equal(lots.filter((row) => row.kind === 'house').length, houses.length);
  assert.equal(lots.filter((row) => row.kind === 'tree').length, trees.length);
  const minimum = { tree: Infinity, house: Infinity, landmark: Infinity };
  for (const [index, item] of lots.entries()) {
    const { kind, shape } = item;
    const nearest = Math.min(...net.roads.map((road) => clearance(shape, road)));
    const label = kind + ' ' + shape.x + ' ' + shape.z;
    if (Object.hasOwn(minimum, kind)) {
      minimum[kind] = Math.min(minimum[kind], nearest);
      assert.ok(nearest >= 0.556, '未留出整条人行道 ' + label);
    }
    assert.ok(nearest >= item.roadGap - 1e-8, '侵入车道 ' + label);
    assert.ok(clearance(shape, net.water) >= item.waterGap - 1e-8, '侵入河道 ' + label);
    for (const other of lots.slice(index + 1))
      assert.ok(
        separated(shape, other.shape, Math.max(item.gap, other.gap)),
        '有重叠 ' + label + ' ' + other.kind,
      );
  }
  for (const [x, z, yaw] of cars) {
    assert.ok(net.junctions.every((p) => Math.hypot(p.x - x, p.z - z) > 2.4));
    for (const dx of [-0.404, 0.404])
      for (const dz of [-0.18, 0.18]) {
        const corner = roundLot(
          x + dx * Math.cos(yaw) + dz * Math.sin(yaw),
          z - dx * Math.sin(yaw) + dz * Math.cos(yaw),
          0.001,
        );
        assert.ok(
          net.roads.some((path) => clearance(corner, path) < -0.01),
          '车轮在车道之外',
        );
      }
  }
  t.diagnostic(
    '地标与楼房 ' +
      (houses.length + Object.keys(destinations).length) +
      ' 栋、树木 ' +
      trees.length +
      ' 棵、车辆 ' +
      cars.length +
      ' 台，最小净距 ' +
      JSON.stringify(minimum),
  );
});

// 原问题的回归样本。车道压到枝叶外缘或仅两个屋顶相交，都必须被挡下。
test('桥边旧树位与便利店后方旧屋顶确实被拒绝，接近角落和并行道路也计入', () => {
  const oldTree = roundLot(-3.383, 10.684, 0.843);
  assert.ok(net.roads.some((r) => !clearOf(r, oldTree, 0.556)));
  const a = houseLot([-14.537, -3.362, 0.106, 2.128, 1.915, 3, 3, true]);
  const b = houseLot([-11.895, -3.338, -0.132, 2.596, 2.361, 4, 4, true]);
  assert.ok(!separated(a, b, 0.32));
  const route = {
    width: 2,
    edges: [{ x: -10, z: 0, u: 20, v: 0, minX: -10, maxX: 10, minZ: 0, maxZ: 0, length2: 400 }],
  };
  assert.equal(clearOf(route, footprint(0, 2.78, Math.PI / 4, 3, 1), 0.56), false);
  assert.equal(clearOf(route, footprint(0, 2.78, 0, 3, 1), 0.56), true);
  assert.equal(clearOf(route, roundLot(0, 1.751, 0.392), 0.56), false);
  assert.ok(!separated(footprint(0, 0, 0.46, 2, 3), footprint(0.29, 0.85, -0.62, 2.1, 2), 0.01));
});

// 读取真实三维模型批处理后的实例矩阵和顶点。任何新增雨篷、树枝、瓦脊越出规划范围都会失败。
function checkVertices(label, lot, make) {
  const world = new T.Scene(),
    mini = scenery(world);
  make(mini);
  mini.complete();
  const m = new T.Matrix4(),
    v = new T.Vector3();
  let count = 0;
  for (const mesh of world.children) {
    const points = mesh.geometry.getAttribute('position');
    for (let j = 0; j < mesh.count; j++) {
      mesh.getMatrixAt(j, m);
      for (let k = 0; k < points.count; k++) {
        v.fromBufferAttribute(points, k).applyMatrix4(m);
        count++;
        if (!(distance(lot, v.x, v.z) <= 0.00001)) assert.fail(label + ' 的模型范围超出登记占地 ' + v.toArray());
      }
    }
  }
  assert.ok(count > 0);
  return count;
}

// 覆盖地图所有角色建筑、外圈住宅和实景植物，不使用摆设中心点代替真实尺寸。
test('实景模型的每一个顶点及招牌均位于检查过的完整地块内', (t) => {
  let count = 0;
  for (const [i, [id, p]] of Object.entries(destinations).entries()) {
    const lot = landmarkLots()[i],
      building = buildings[id];
    count += checkVertices(id, lot, building.build);
    const [x, , z, w] = building.sign;
    for (const end of [x - w / 2, x + w / 2]) {
      assert.equal(distance(lot, p.x + end * lot.c + z * lot.s, p.z - end * lot.s + z * lot.c), 0);
    }
  }
  for (const house of plan.houses)
    count += checkVertices('房屋 ' + house[6], houseLot(house), (mini) => blockHouse(mini, ...house));
  for (const [i, lot] of plan.lots.filter((l) => l.kind === 'tree').entries()) {
    count += checkVertices('树 ' + i, lot.shape, (mini) => arborist(mini, rng)(...plan.trees[i]));
  }
  t.diagnostic('实际覆盖 ' + count + ' 个模型顶点');
});

import { cityBounds, newLots, venues } from '../../plugins/room/view/city/places.js';
import { labels } from '../../plugins/room/view/labels.js';
import { pinLayout } from '../../plugins/room/view/travel.js';
import { landmarkPicker } from '../../plugins/room/view/town-architecture.js';

// 旧版固定街坊、地标、公园外沿的实测值。相机缩放和背景楼群不能代替城区扩建。
test('无界面 · 固定城区达到原先的两倍宽和两倍深，25 处入口都在可平移范围内', () => {
  const shapes = landmarkLots().concat(plan.houses.filter((row) => row[7]).map((row) => houseLot(row)));
  const xs = [],
    zs = [];
  for (const f of shapes)
    for (const s of [-1, 1])
      for (const t of [-1, 1]) {
        xs.push(f.x + s * f.a * f.c + t * f.b * f.s);
        zs.push(f.z - s * f.a * f.s + t * f.b * f.c);
      }
  const bounds = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  for (const [i, x] of bounds.entries()) assert.ok(Math.abs(x - cityBounds[i]) < 0.00001);
  assert.ok(Math.abs(bounds[1] - bounds[0] - 2 * 54.19352128196892) < 1e-6);
  assert.ok(Math.abs(bounds[3] - bounds[2] - 2 * 38.641341813832575) < 1e-6);
  assert.equal(plan.walkways.length, 22);
  const names =
    '咕嘎别墅 企鹅别墅 咖啡馆 奶茶店 面包店 健身房 早餐店 汉堡店 家具城 服装店 鲜花店 宠物店 电脑城 乐器店 超市 电影院 水族馆 游乐园 中央公园 樱花公园 医院 银行'.split(
      ' ',
    );
  assert.deepEqual(
    Object.keys(newLots)
      .map((id) => labels('zh-CN')[id])
      .sort(),
    names.sort(),
  );
  assert.deepEqual(Object.keys(newLots).sort(), Object.keys(venues).sort());
  for (const locale of ['zh-CN', 'zh-TW', 'zh-HK', 'en-US', 'ja-JP', 'ko-KR']) {
    const copy = labels(locale);
    for (const id of Object.keys(newLots))
      assert.ok(copy[id]?.length && copy['enter_' + id].includes(copy[id]), id);
  }
  for (const [u, v, a, d] of plan.walkways) {
    const path = footprint(u + (Math.sin(a) * d) / 2, v + (Math.cos(a) * d) / 2, a, 0.71, d);
    for (const p of plan.lots)
      if (['tree', 'house'].includes(p.kind)) assert.ok(separated(p.shape, path, 0.039), '挡住门口 ' + u);
  }
});

// 从实际相机射线验证公园、屋顶和邻楼的遮挡关系。
test('无界面 · 点地块可进入，点道路和遮挡建筑不穿透', () => {
  const pick = landmarkPicker(plan.houses);
  for (const [id, p] of Object.entries(destinations)) {
    assert.equal(pick(new T.Raycaster(new T.Vector3(p.x, 30, p.z), new T.Vector3(0, -1, 0))), id);
  }
  for (const [x, z] of plan.houses)
    assert.equal(pick(new T.Raycaster(new T.Vector3(x, 30, z), new T.Vector3(0, -1, 0))), null);
  for (const r of net.roads)
    for (const { x, z } of r.points)
      assert.equal(pick(new T.Raycaster(new T.Vector3(x, 30, z), new T.Vector3(0, -1, 0))), null);
  const [x, z] = plan.houses[0],
    dest = destinations.home;
  const dir = new T.Vector3(dest.x - x, 0, dest.z - z).normalize();
  const ray = new T.Raycaster(new T.Vector3(x, 0.45, z).addScaledVector(dir, -7), dir);
  assert.equal(pick(ray), null);
});

// 标签冲突的优先级只影响牌面，放大和键盘聚焦后恢复全名。
test('无界面 · 只收起冲突标签，显示焦点与无冲突的小牌', () => {
  const left = { id: 'home', width: 68, height: 24, x: 165, y: 92, priority: 100 };
  const close = { ...left, id: 'cafe', priority: 10, x: 187 };
  const far = { ...left, id: 'park', priority: 52, x: 307 };
  assert.deepEqual(
    pinLayout([close, far, left], 650, 450).map((t) => t.id),
    ['home', 'park'],
  );
  assert.deepEqual(
    pinLayout([left, far, { ...close, priority: 1000, focused: true }], 650, 450).map((t) => t.id),
    ['cafe', 'park'],
  );
  assert.equal(pinLayout([left, far, { ...close, x: 568 }], 650, 450).length, 3);
});
