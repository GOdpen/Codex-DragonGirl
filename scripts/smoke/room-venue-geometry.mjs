// 只在已经验签的无头隔离页内运行。查询各场馆真实顶点，不读取开发目录或预生成碰撞表。
export async function inspectVenue(id) {
  const T = await import('./vendor/three.module.min.js');
  const { destinationScene } = await import('./city/experience.js');
  const { workshop } = await import('./materials.js');
  const { visitRoute, visitorHeight, tours } = await import('./city/visit-paths.js');
  const { venues } = await import('./city/places.js');
  const titles = new Set(),
    context = CanvasRenderingContext2D.prototype,
    write = context.fillText;
  let place;
  try {
    // 只记下画进材质的文字，店招与设备信息均由正式模型本身提供。
    context.fillText = function (label, ...args) {
      titles.add(String(label));
      return write.call(this, label, ...args);
    };
    place = await destinationScene(id, workshop(), null, null);
  } finally {
    context.fillText = write;
  }
  const { world, life, area } = place;
  const ambient = life.world.getObjectByName('ambience-' + id);
  const width = (area.bounds[1] - 0.47) * 2,
    depth = (-area.bounds[2] - 0.42) * 2;
  const front = tours[id];
  if (!ambient || Math.abs(depth / 2 - front.z) > 0.001) throw Error(id + ' 缺少动画组或入口未对齐');
  const samples = new Map();
  let points = 0,
    triangles = 0,
    parts = 0;
  // 身体净空按人体中部和肩部两个高度计算，门槛、石板和桥面由脚底高度独立校验。
  function sample(x, z) {
    const y = visitorHeight(id, x, z);
    const bodies = [
      new T.Box3(new T.Vector3(x - 0.153, y + 0.174, z - 0.153), new T.Vector3(x + 0.153, y + 0.669, z + 0.153)),
      new T.Box3(new T.Vector3(x - 0.214, y + 0.669, z - 0.214), new T.Vector3(x + 0.214, y + 1.237, z + 0.214)),
    ];
    const key = Math.floor(x * 2) + 64 * Math.floor(z * 2);
    if (!samples.has(key)) samples.set(key, []);
    samples.get(key).push({ bodies, x, y, z });
    points++;
  }
  for (let n = 0; n < 4; n++) {
    const path = visitRoute(id, n);
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i],
        steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) * 14);
      for (let j = 0; j <= steps; j++) sample(a.x + ((b.x - a.x) * j) / steps, a.z + ((b.z - a.z) * j) / steps);
    }
  }
  const composite = new T.Matrix4(),
    instance = new T.Matrix4();
  const tri = new T.Triangle(),
    v = [tri.a, tri.b, tri.c];
  const collisions = [];
  // 测试场内上百种几何的合批结果。对实际三角面做相交检查，避免把中空的拱顶或扇形玻璃当成实心墙。
  function visit(mesh) {
    const geometry = mesh.geometry,
      index = geometry.index,
      position = geometry.attributes.position;
    if (!position || mesh.isSprite) return;
    const total = index?.count ?? position.count;
    parts++;
    for (let k = 0; k < total; k += 3) {
      let minX = Infinity,
        maxX = -Infinity,
        minY = Infinity,
        maxY = -Infinity,
        minZ = Infinity,
        maxZ = -Infinity;
      for (let j = 0; j < 3; j++) {
        const p = v[j];
        p.fromBufferAttribute(position, index ? index.getX(k + j) : k + j).applyMatrix4(composite);
        minX = Math.min(minX, p.x);
        maxX = Math.max(maxX, p.x);
        minZ = Math.min(minZ, p.z);
        maxZ = Math.max(maxZ, p.z);
        minY = Math.min(minY, p.y);
        maxY = Math.max(maxY, p.y);
      }
      if (!Number.isFinite(minX + maxX + minZ + maxZ + minY + maxY)) throw Error(id + ' 存在非有限的顶点');
      if (
        minY > 2.365 ||
        maxY < 0.068 ||
        minZ > depth * 0.5 + 1 ||
        maxZ < -depth / 2 ||
        minX > width / 2 ||
        maxX < -width / 2
      )
        continue;
      triangles++;
      if (collisions.length >= 2) continue;
      for (let col = Math.floor((minX - 0.214) * 2); col <= Math.floor((maxX + 0.214) * 2); col++) {
        for (let row = Math.floor((minZ - 0.214) * 2); row <= Math.floor((maxZ + 0.214) * 2); row++) {
          const group = samples.get(col + 64 * row);
          if (!group) continue;
          for (const spot of group) {
            if (
              maxY < spot.y + 0.174 ||
              minY > spot.y + 1.237 ||
              spot.x < minX - 0.214 ||
              spot.x > maxX + 0.214 ||
              spot.z < minZ - 0.214 ||
              spot.z > maxZ + 0.214
            )
              continue;
            if (spot.bodies.some((body) => body.intersectsTriangle(tri))) {
              collisions.push(
                [spot.x, spot.y, spot.z, minX, minY, minZ, maxX, maxY, maxZ].map((n) => +n.toFixed(3)),
              );
              return;
            }
          }
        }
      }
    }
  }
  world.updateMatrixWorld(true);
  life.world.updateMatrixWorld(true);
  // 先组合场馆和实例两层变换，逐一比对模型三角形与人体空间。
  for (const root of [world, ambient])
    // 仅使用真实可见的几何体进行采样。
    root.traverseVisible((mesh) => {
      if (!mesh.isMesh || mesh.isSprite || !mesh.geometry?.attributes.position) return;
      if (mesh.isInstancedMesh) {
        for (let i = 0; i < mesh.count; i++) {
          mesh.getMatrixAt(i, instance);
          composite.multiplyMatrices(mesh.matrixWorld, instance);
          visit(mesh);
        }
      } else {
        composite.copy(mesh.matrixWorld);
        visit(mesh);
      }
    });
  // 独立于门外车流，只比较本店的真实位置、姿态、材质、粒子实例或动态纹理的变化。
  function signature() {
    ambient.updateWorldMatrix(true, true);
    const bits = [];
    // 记录环境动画涉及的世界矩阵、动态顶点和纹理版本。
    ambient.traverse((o) => {
      const m = o.material;
      bits.push(
        ...o.matrixWorld.elements,
        o.instanceMatrix?.version,
        o.geometry?.attributes.position?.version,
        m?.color?.getHex(),
        m?.opacity,
        m?.emissiveIntensity,
        m?.map?.version,
        m?.uniforms?.tick?.value,
      );
    });
    return JSON.stringify(bits);
  }
  place.light('day');
  const original = signature();
  for (let k = 0; k < 35; k++) life.advance(0.097);
  const changed = signature() !== original;
  const cabins = [],
    fish = [];
  // 只收集真实鱼体和座舱，排除展板图案和装饰件。
  ambient.traverse((m) => {
    if (m.name.startsWith('wheel-cabin-')) cabins.push(m);
    if (m.name.startsWith('reef-fish-')) fish.push(m);
  });
  let minClearance = Infinity;
  if (id === 'funfair') {
    if (cabins.length !== 18) throw Error('座舱数量变化');
    // 连续一圈中都要竖直，最低点仍要高于地台和两边的压条。
    const up = new T.Vector3(),
      bound = new T.Box3();
    for (let j = 0; j < 360; j++) {
      life.advance((Math.PI * 2) / 360 / 0.142);
      ambient.updateWorldMatrix(true, true);
      for (const cabin of cabins) {
        up.set(0, 1, 0).transformDirection(cabin.matrixWorld);
        if (up.y < 0.99999) throw Error('摩天轮座舱倾倒');
        minClearance = Math.min(minClearance, bound.setFromObject(cabin).min.y - 0.33);
      }
    }
    if (minClearance < 0.1) throw Error('摩天轮座舱触地 ' + minClearance);
  }
  let fishMargin = Infinity;
  if (id === 'aquarium' || id === 'pet') {
    const expected = id === 'aquarium' ? 41 : 11;
    if (fish.length !== expected) throw Error('鱼群数量变化 ' + fish.length);
    const box = new T.Box3();
    // 主缸为弧面，通道需验证内外两层玻璃。用整条鱼的外接盒，连尾鳍也不能跨过水界。
    function clearance(v) {
      if (id === 'pet')
        return Math.min(
          1.965 - Math.abs(v.x + 3.103),
          0.551 - Math.abs(v.z + depth / 2 - 0.922),
          2.369 - v.y,
          v.y - 0.773,
        );
      if (v.z < 0)
        return Math.min(
          7.854 - Math.abs(v.x),
          v.z + depth / 2 - 0.254,
          -1.403 - 0.0231 * v.x * v.x - v.z,
          4.82 - v.y,
          v.y - 0.448,
        );
      const r = Math.hypot(v.y - 1.054, v.z - 2.289);
      return Math.min(3.937 - Math.abs(v.x + 0.392), 2.317 - r, r - 1.751);
    }
    const point = new T.Vector3();
    // 连续采样时间长于游速最慢的一圈；方向变化较大时再对外接盒可疑的部位做实际顶点检查。
    for (let i = 0; i < 372; i++) {
      life.advance(0.089);
      ambient.updateWorldMatrix(true, true);
      for (const animal of fish) {
        box.setFromObject(animal);
        let margin = Infinity;
        for (const x of [box.min.x, box.max.x])
          for (const y of [box.min.y, box.max.y])
            for (const z of [box.min.z, box.max.z]) margin = Math.min(margin, clearance(point.set(x, y, z)));
        if (margin < 0.005) {
          margin = Infinity;
          // 旋转后的保守包围盒可能大于真实鱼体，以所绘顶点最终判定。
          animal.traverse((mesh) => {
            if (!mesh.isMesh) return;
            const p = mesh.geometry.getAttribute('position');
            for (let k = 0; k < p.count; k++)
              margin = Math.min(
                margin,
                clearance(point.fromBufferAttribute(p, k).applyMatrix4(mesh.matrixWorld)),
              );
          });
        }
        if (margin < 0) throw Error('鱼鳍穿过缸壁 ' + [animal.name, i, margin, animal.position.toArray()]);
        fishMargin = Math.min(fishMargin, margin);
      }
    }
  }
  let cycleGap = Infinity;
  if (id === 'tea') {
    const tray = ambient.getObjectByName('tea-tray'),
      press = ambient.getObjectByName('tea-press');
    const cup = new T.Box3(),
      head = new T.Box3();
    const fruit = [];
    // 每片水果保留自身所属的茶桶编号。
    ambient.traverse((item) => {
      if (item.name.startsWith('tea-fruit-')) fruit.push(item);
    });
    if (!tray || !press || fruit.length !== 20) throw Error('茶饮制作部件不完整');
    let travel = 0;
    const pos = new T.Vector3();
    // 完整开合两次以上。只有托盘到位后压头才能下降到杯盖上方。
    for (let i = 0; i < 294; i++) {
      life.advance(0.037);
      ambient.updateWorldMatrix(true, true);
      const gap = head.setFromObject(press).min.y - cup.setFromObject(tray).max.y;
      const offset = Math.abs(tray.position.z - press.position.z);
      travel = Math.max(offset, travel);
      cycleGap = Math.min(gap, cycleGap);
      if (gap < -0.00001 || (gap < 0.087 && offset > 0.001)) throw Error('压头与托盘错位 ' + [gap, offset]);
      for (const slice of fruit) {
        const x = -3.61 + 0.809 * Number(slice.name.split('-')[2]);
        // 固定玻璃位置与杯内液体的真实半径，转动中的果片也要完整浸在桶内。
        slice.traverse((mesh) => {
          if (!mesh.isMesh) return;
          const p = mesh.geometry.getAttribute('position');
          for (let j = 0; j < p.count; j++) {
            pos.fromBufferAttribute(p, j).applyMatrix4(mesh.matrixWorld);
            if (Math.hypot(pos.x - x, pos.z + depth / 2 - 0.627) > 0.269 || pos.y > 1.961 || pos.y < 1.209)
              throw Error('果片离开茶桶');
          }
        });
      }
    }
    if (Math.abs(cycleGap) > 0.00001 || travel < 0.28) throw Error('封口机没有完成压合与出杯');
  }
  // 房屋和店面内各自生成不同的门头及图案数据。
  const sign = [...titles].join(' ');
  if (!sign.replace(/\s/g, '').includes(venues[id].shop)) throw Error('入口招牌缺失 ' + id);
  return {
    id,
    points,
    parts,
    triangles,
    collisions,
    changed,
    labels: titles.size,
    fish: fish.length,
    fishMargin: isFinite(fishMargin) ? fishMargin : null,
    cycleGap: isFinite(cycleGap) ? cycleGap : null,
    cabins: cabins.length,
    clearance: Number.isFinite(minClearance) ? minClearance : 0,
  };
}
