// 在无头页面内以签名包里的原始构造函数建立店铺，只读取网格，不修改生产场景或存档。
export async function checkWalkways(id) {
  const { storefront } = await import('./shops.js');
  const T = await import('./vendor/three.module.min.js');
  const { streetLayout } = await import('./street-layout.js');
  const layout = id === 'market' ? streetLayout(12.54, 9.34) : streetLayout(9.62, 7.41);
  // 读取实际印入材质的文字，内容检查覆盖货架小标签、商品图集、海报和侧墙，避免只改了招牌。
  const labels = new Set();
  const prototype = CanvasRenderingContext2D.prototype,
    original = prototype.fillText;
  let world;
  try {
    // 在无头测试页临时记录文字，绘制仍由原方法完成。
    prototype.fillText = function (value, ...args) {
      labels.add(String(value));
      return original.call(this, value, ...args);
    };
    ({ world } = await storefront(id, null, null, null));
  } finally {
    prototype.fillText = original;
  }
  const printed = [...labels].join(' ');
  const messages =
    id === 'market'
      ? ['朝夕便利', '茶叶蛋', '鲜豆浆', '元/斤', '鲜肉包', '快递代收', '请出示付款码', '酸梅汤', '酸辣粉']
      : ['中華そば', 'おつり', '自家製麺', '円'];
  for (const label of messages) if (!printed.includes(label)) throw Error(id + ' 缺少 ' + label);
  if (id === 'market' && /[ぁ-ヿ]|円|MINT MART/.test(printed)) throw Error('便利店仍有旧版店面或商品文字');
  let streetVertices = 0;
  // 按实际三角形扫描行走高度。柜体、椅背、篮筐、灯具、商品和合批实例共同参与。
  const scale = 40,
    width = 16 * scale,
    height = 14 * scale;
  const grid = new Uint8Array(width * height);
  const matrix = new T.Matrix4(),
    instance = new T.Matrix4();
  const v = new T.Vector3();
  let triangles = 0;
  // 使用各三角面的保守包围盒，避免斜边或不规则商品卡在通道里。
  function obstacle(geometry, sky) {
    const {
      index,
      attributes: { position },
    } = geometry;
    const count = index?.count ?? position.count;
    for (let i = 0; i < count; i += 3) {
      let ax = Infinity,
        bx = -Infinity,
        az = Infinity,
        bz = -Infinity,
        ay = Infinity,
        by = -Infinity;
      for (let j = i; j < i + 3; j++) {
        v.fromBufferAttribute(position, index ? index.getX(j) : j).applyMatrix4(matrix);
        // 路面纹理、井盖和反光在车道内；高度超过路缘的实体必须完整处于道路之外。
        if (!sky && v.y > 0.015) {
          const x = Math.abs(v.x),
            z = Math.abs(v.z);
          if ((x > layout.ix + 0.001 && x < layout.ox - 0.001) || (z > layout.iz + 0.001 && z < layout.oz - 0.001))
            throw Error(id + ' 街景实体侵入行车道 ' + v.toArray());
          if (x > layout.ox || z > layout.oz) streetVertices++;
        }
        ax = Math.min(ax, v.x);
        bx = Math.max(bx, v.x);
        ay = Math.min(ay, v.y);
        by = Math.max(by, v.y);
        az = Math.min(az, v.z);
        bz = Math.max(bz, v.z);
      }
      if (!Number.isFinite(ax + bx + az + bz + ay + by)) throw Error(id + ' 存在非有限顶点');
      if (ay > 1.824 || by < 0.089 || az > 7 || bz < -7 || ax > 8 || bx < -8) continue;
      triangles++;
      const from = Math.max(0, Math.floor((ax + 8) * scale)),
        end = Math.min(width, Math.floor((bx + 8) * scale) + 1);
      for (let z = Math.max(0, Math.floor((az + 7) * scale)); z < height && z <= (bz + 7) * scale; z++) {
        grid.fill(1, z * width + from, z * width + end);
      }
    }
  }
  world.updateMatrixWorld(true);
  world.traverse((item) => {
    if (!item.isMesh) return;
    if (item.isInstancedMesh) {
      for (let j = 0; j < item.count; j++) {
        item.getMatrixAt(j, instance);
        matrix.multiplyMatrices(item.matrixWorld, instance);
        obstacle(item.geometry);
      }
    } else {
      matrix.copy(item.matrixWorld);
      obstacle(item.geometry, item.material.side === T.BackSide);
    }
  });
  // 顾客从门外到各货架、座位和自助设施。另验收烹饪、补货及收银操作区。
  const paths =
    id === 'market'
      ? [
          [
            [-7.35, 6.23],
            [7.35, 6.23],
          ],
          [
            [3.017, 6.23],
            [3.017, 2.612],
            [-2.958, 2.612],
            [-2.958, -2.61],
            [4.16, -2.61],
          ],
          ...[-0.709, 1.533, 3.977].map((x) => [
            [x, 2.612],
            [x, -2.61],
          ]),
          [
            [3.977, 2.612],
            [4.653, 2.612],
            [4.653, 1.362],
            [3.977, 1.362],
          ],
          [
            [-2.958, -2.61],
            [-4.936, -2.61],
            [-4.936, 3.932],
            [-2.958, 3.932],
            [-2.958, 2.612],
          ],
        ]
      : [
          [
            [-5.96, 5.265],
            [5.96, 5.265],
          ],
          [
            [-1.976, 5.265],
            [-1.976, 2.403],
            [-3.477, 2.403],
            [-3.477, -1.768],
            [1.309, -1.768],
          ],
          [
            [-3.477, 1.627],
            [1.921, 1.627],
            [2.222, 1.258],
            [3.699, 1.258],
            [3.699, -2.446],
          ],
          [
            [-1.976, 2.403],
            [2.063, 2.403],
            [2.063, 1.627],
          ],
        ];
  // 每隔约 1 厘米以半径 25 厘米的行人截面走过完整折线，不只抽查几个目标点。
  const radius = 0.25 * scale;
  let checked = 0;
  for (const [n, path] of paths.entries()) {
    for (let i = 1; i < path.length; i++) {
      const [x, z] = path[i - 1],
        dx = path[i][0] - x,
        dz = path[i][1] - z;
      const steps = Math.ceil(Math.hypot(dx, dz) * 100);
      for (let j = 0; j <= steps; j++) {
        const u = (x + (dx * j) / steps + 8) * scale,
          v = (z + (dz * j) / steps + 7) * scale;
        checked++;
        for (let a = Math.floor(u - radius); a <= u + radius; a++)
          for (let b = Math.floor(v - radius); b <= v + radius; b++) {
            if ((u - a - 0.5) ** 2 + (v - b - 0.5) ** 2 <= radius ** 2 && grid[b * width + a])
              throw Error(id + ' 通道 ' + n + ' 被遮挡，障碍在 ' + [a / scale - 8, b / scale - 7]);
          }
      }
    }
  }
  if (streetVertices < 10000) throw Error('未构建完整店外街区');
  return { id, checked, triangles, streetVertices, labels: labels.size };
}
