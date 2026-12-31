import * as T from './vendor/three.module.min.js';

// 地标、窗户、树木及货架包装会大量重复，以实例缓冲保存姿态、颜色。只给近景的实体投影。
export function scenery(parent) {
  const shapes = new Map(),
    batches = new Map();
  const neutral = new T.MeshStandardMaterial({ roughness: 0.74 });
  const silk = new T.MeshStandardMaterial({ roughness: 0.44, metalness: 0.23 });
  const lamp = new T.MeshBasicMaterial({ color: 0xffffff });
  const panes = new T.MeshStandardMaterial({ roughness: 0.34, metalness: 0.21 });
  const tint = new T.Color(),
    axis = new T.Vector3(0, 1, 0),
    q = new T.Quaternion(),
    vec = new T.Vector3();
  const temp = new T.Matrix4(),
    matrix = new T.Matrix4(),
    offset = new T.Vector3(),
    scale = new T.Vector3();
  const mobile = [];
  let anchor = null;
  const boxShape = new T.BoxGeometry();
  const orbShape = new T.IcosahedronGeometry(1, 1);
  // 将小物件直接变换到同一批次的根坐标，局部组仍能灵活旋转。
  function item(geometry, frame, position, size, rotation, color, material, cast) {
    if (anchor) cast = false;
    const key = geometry.id + '/' + material.id + '/' + cast + (anchor ? '/mobile' : '');
    if (!batches.has(key)) batches.set(key, { geometry, material, cast, objects: [], colors: [] });
    const batch = batches.get(key);
    if (anchor) (batch.anchors ??= []).push(anchor);
    temp.compose(
      offset.fromArray(position),
      typeof rotation === 'number' ? q.setFromAxisAngle(axis, rotation) : rotation,
      scale.fromArray(size),
    );
    matrix.multiplyMatrices(frame, temp);
    batch.objects.push(...matrix.elements);
    batch.colors.push(...tint.set(color).toArray());
  }
  // 绕局部原点放置完整建筑、街角小摊或一排商品。
  function frameOf(transform = new T.Matrix4()) {
    // 子坐标递归继承旋转与平移。
    function at(x, y, z, yaw = 0) {
      const m = new T.Matrix4().makeRotationY(yaw).setPosition(x, y, z);
      return frameOf(m.premultiply(transform));
    }
    // 长方形立面、路标与包装盒。
    function box(x, y, z, w, h, d, c, material = neutral, cast = true, yaw = 0) {
      item(boxShape, transform, [x, y, z], [w, h, d], yaw, c, material, cast);
    }
    // 各种倾角的屋顶、招牌和平放的书刊。
    function tilt(x, y, z, w, h, d, c, rx, rz = 0, material = neutral, cast = true) {
      item(boxShape, transform, [x, y, z], [w, h, d], q.setFromEuler(new T.Euler(rx, 0, rz)), c, material, cast);
    }
    // 山墙采用实心三棱柱，封住坡顶两侧与檐底，不让低视角直接看到对岸。
    function gable(x, y, z, w, h, d, c) {
      if (!shapes.has('gable')) {
        const a = [-0.5, 0, -0.5],
          b = [-0.5, 0, 0.5],
          e = [-0.5, 1, 0];
        const u = [0.5, 0, -0.5],
          v = [0.5, 0, 0.5],
          f = [0.5, 1, 0];
        const roof = new T.BufferGeometry();
        const vertices = [a, b, e, u, f, v, a, u, v, a, v, b, b, v, f, b, f, e, e, f, u, e, u, a];
        roof.setAttribute('position', new T.Float32BufferAttribute(vertices.flat(), 3));
        roof.computeVertexNormals();
        shapes.set('gable', roof);
      }
      item(shapes.get('gable'), transform, [x, y, z], [w, h, d], 0, c, neutral, true);
    }
    // 有圆滑法线的低面数树冠与水果。
    function orb(x, y, z, w, h, d, c, material = neutral, cast = true) {
      item(orbShape, transform, [x, y, z], [w, h, d], 0, c, material, cast);
    }
    // 圆柱按径向采样数和锥度共用几何。
    function cylinder(n, top) {
      const key = n + '/' + top;
      if (!shapes.has(key)) shapes.set(key, new T.CylinderGeometry(top, 1, 1, n));
      return shapes.get(key);
    }
    // 直立或收口的柱体。
    function can(x, y, z, r, h, c, top = 1, material = neutral, cast = true, n = 12) {
      item(cylinder(n, top), transform, [x, y, z], [r, h, r], 0, c, material, cast);
    }
    // 空间两点之间放置杆件。
    function beam(a, b, r, c, material = neutral, cast = true, n = 8) {
      vec.fromArray(b).sub(offset.fromArray(a));
      const len = vec.length();
      if (len < 1e-6) return;
      q.setFromUnitVectors(axis, vec.normalize());
      item(
        cylinder(n, 1),
        transform,
        a.map((v, i) => (v + b[i]) / 2),
        [r, len, r],
        q,
        c,
        material,
        cast,
      );
    }
    return { at, box, tilt, orb, can, beam, gable, neutral, silk, lamp, panes };
  }
  // 动态实例绑定独立车身、灯具或座舱，不为每个车轮创建一次绘制请求。
  function bind(object, build) {
    const previous = anchor;
    anchor = object;
    try {
      build(frameOf());
    } finally {
      anchor = previous;
    }
  }
  // 每个动态构件记录覆盖整件模型的局部包围球，车身、车灯和水纹按实际尺寸一起判断。
  const activeBounds = new Map(),
    frustum = new T.Frustum(),
    sphere = new T.Sphere();
  // 多个实例可以依附同一车身，合并各自的局部范围以便一次裁剪。
  function binding(object, geometry, objects, k) {
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    let item = activeBounds.get(object);
    if (!item) {
      item = { object, bounds: new T.Sphere(), shown: true };
      activeBounds.set(object, item);
    }
    item.bounds.union(sphere.copy(geometry.boundingSphere).applyMatrix4(temp.fromArray(objects, k * 16)));
    return item;
  }
  // 移动车船只提交镜头可见的部分，隐藏时仍正常模拟刹车、让行与过桥。
  function sync(camera) {
    if (camera)
      frustum.setFromProjectionMatrix(
        matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      );
    for (const entry of activeBounds.values()) {
      entry.shown =
        !camera || frustum.intersectsSphere(sphere.copy(entry.bounds).applyMatrix4(entry.object.matrixWorld));
    }
    for (const { mesh, anchors, local, colors, indices } of mobile) {
      let count = 0,
        refresh = false;
      for (let k = 0; k < anchors.length; k++) {
        if (!anchors[k].shown) continue;
        temp.fromArray(local, k * 16);
        mesh.setMatrixAt(count, matrix.multiplyMatrices(anchors[k].object.matrixWorld, temp));
        if (indices[count] !== k) {
          indices[count] = k;
          mesh.instanceColor.setXYZ(count, colors[k * 3], colors[k * 3 + 1], colors[k * 3 + 2]);
          refresh = true;
        }
        count++;
      }
      mesh.count = count;
      if (!count) continue;
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0, count * 16);
      mesh.instanceMatrix.needsUpdate = true;
      if (refresh) mesh.instanceColor.needsUpdate = true;
    }
  }
  // 静态地标按空间分批。主镜头和太阳阴影相机各用自己的视锥，画外建筑的投影不会随拖动消失。
  function placeBatch(batch, rows) {
    const { geometry, material, cast, objects, colors, anchors } = batch;
    const count = rows ? rows.length : objects.length / 16;
    const mesh = new T.InstancedMesh(geometry, material, count);
    mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(count * 3), 3);
    if (rows) {
      for (const [i, k] of rows.entries()) {
        mesh.setMatrixAt(i, temp.fromArray(objects, k * 16));
        mesh.instanceColor.setXYZ(i, colors[k * 3], colors[k * 3 + 1], colors[k * 3 + 2]);
      }
    } else {
      mesh.instanceMatrix.array.set(objects);
      mesh.instanceColor.array.set(colors);
    }
    mesh.castShadow = cast;
    mesh.receiveShadow = !material.isMeshBasicMaterial;
    if (anchors) {
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.instanceColor.setUsage(T.DynamicDrawUsage);
      mobile.push({
        mesh,
        anchors: anchors.map((o, i) => binding(o, geometry, objects, i)),
        local: mesh.instanceMatrix.array.slice(),
        colors: mesh.instanceColor.array.slice(),
        indices: new Int32Array(count).fill(-1),
      });
    }
    parent.add(mesh);
  }
  // 少量零件继续合批，只有大地图上成千上万扇窗和成片的树木需要分区裁剪。
  function complete(cell = 0) {
    for (const batch of batches.values()) {
      const n = batch.objects.length / 16;
      if (!cell || batch.anchors || n < 524) {
        placeBatch(batch);
        continue;
      }
      const tiles = new Map();
      for (let k = 0; k < n; k++) {
        const x = Math.round(batch.objects[k * 16 + 12] / cell);
        const z = Math.round(batch.objects[k * 16 + 14] / cell);
        const key = x + z * 256;
        if (!tiles.has(key)) tiles.set(key, []);
        tiles.get(key).push(k);
      }
      for (const rows of tiles.values()) placeBatch(batch, rows);
    }
    batches.clear();
  }
  // 店内灯箱和街区窗户在夜晚亮起，只有切换时段才改变材质。
  function setTime(time) {
    const night = time === 'night',
      sunset = time === 'golden';
    lamp.color.setScalar(night ? 2.12 : sunset ? 1.53 : 1.157);
    panes.color.set(night ? '#ffd29c' : sunset ? '#dbb38a' : '#afcad6');
    panes.emissive.set(night ? '#ef9957' : sunset ? '#eea968' : '#475951');
    panes.emissiveIntensity = night ? 0.946 : sunset ? 0.278 : 0.024;
  }
  return { ...frameOf(), complete, setTime, bind, sync };
}

// 街景与店内继承小屋时段。静止时不刷新，透明展示窗与发光面没有投影。
export function localLights(world, environment, mini, street = false) {
  world.environment = environment;
  const sky = new T.HemisphereLight('#fff6ec', '#b49c91', 1.64);
  const sun = new T.DirectionalLight('#ffe2bf', 2.34);
  const fill = new T.DirectionalLight('#bed9ff', 0.65);
  fill.position.set(-5, 4, -6);
  sun.castShadow = true;
  const limit = street ? 73 : 16;
  sun.shadow.mapSize.setScalar(street ? 3072 : 2048);
  Object.assign(sun.shadow.camera, {
    left: -limit,
    right: limit,
    top: limit,
    bottom: -limit,
    near: 0.7,
    far: street ? 225 : 132,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.000086;
  sun.shadow.normalBias = street ? 0.027 : 0.009;
  world.add(sky, sun, sun.target, fill);
  const bulbs = [];
  // 只在地标和主要照明区设置实际点光源，普通亮窗使用发光材质。
  function lightAt(x, y, z, color, power, radius) {
    const light = new T.PointLight(color, power, radius, 2);
    light.position.set(x, y, z);
    world.add(light);
    bulbs.push([light, power]);
  }
  // 色温和入射方向只由用户选择的时段决定。
  function set(time) {
    const night = time === 'night',
      gold = time === 'golden';
    sky.color.set(night ? '#abbdf4' : gold ? '#ffe2c7' : '#fffced');
    sky.groundColor.set(night ? '#a192c6' : gold ? '#e5b98e' : '#d5bb9c');
    sky.intensity = night ? (street ? 0.628 : 1.118) : gold ? 1.342 : 1.605;
    sun.color.set(night ? '#92b6ff' : gold ? '#ffbf81' : '#fff0d5');
    sun.intensity = night ? (street ? 0.621 : 0.773) : gold ? 2.458 : 2.13;
    sun.position.set(...(night ? [-21, 36, 24] : gold ? [-39, 24, 31] : [22, 43, 23]));
    if (street) sun.position.multiplyScalar(2);
    fill.intensity = night ? 0.338 : gold ? 0.461 : 0.642;
    world.environmentIntensity = night ? 0.137 : gold ? 0.235 : 0.29;
    for (const [light, power] of bulbs)
      light.intensity = power * (night ? 1 : gold ? 0.647 : street ? 0.069 : 0.414);
    mini.setTime(time);
  }
  return { set, lightAt };
}
