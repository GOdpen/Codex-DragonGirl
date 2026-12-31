import * as T from '../vendor/three.module.min.js';
import { bed, tree, terrain, bench, pathLight, ripples } from './landscape.js';
import { waterSurface, plaque } from './building.js';
import { curve, pottery } from '../craft.js';
import { footbridges } from './visit-paths.js';
import { texture } from '../materials.js';

export const designs = {
  central: { custom: true, w: 19.8, d: 14.21, area: { pitch: 0.721, yaw: 0.19, height: 4.2, zoom: 1.11 } },
  sakura: { custom: true, w: 19.12, d: 13.9, area: { pitch: 0.682, yaw: -0.323, height: 4.51, zoom: 1.113 } },
};

// 拱桥桥面严格沿着抛物线轴升高，栏杆和各条压边逐节衔接。桥头与岸同高。
function bridge(c, stone = false) {
  const { x, z, length, width, angle, arch } = footbridges[c.id];
  const { group, box, orb, rod, bulb, wood, marble, ink } = c;
  const g = group(c.fixed, x, 0, z, angle),
    count = stone ? 22 : 36;
  const rail = stone ? '#bfb4a6' : '#a93f2e',
    trim = stone ? '#dad2c1' : '#df6a46';
  const run = length / count;
  // 桥面曲线共用相同的端点，使望柱底座、栏板和踏板之间没有间隙。
  const level = (u) => 0.084 + arch * (1 - ((2 * u) / length) ** 2);
  for (let i = 0; i < count; i++) {
    const t = run * (i + 0.5) - length / 2,
      slope = level(t + run / 2) - level(t - run / 2);
    box(
      g,
      0,
      level(t),
      t,
      width,
      0.121,
      Math.hypot(run, slope) - 0.005,
      stone ? marble : wood,
      0.009,
    ).rotation.x = -Math.atan2(slope, run);
    for (const side of [-1, 1]) {
      const bx = side * (width * 0.5 - 0.051);
      for (const [y, size, color] of [
        [-0.056, 0.085, rail],
        [0.38, 0.031, rail],
        [0.824, 0.055, trim],
      ])
        rod(g, [bx, y + level(t - run / 2), t - run / 2], [bx, y + level(t + run / 2), t + run / 2], size, color);
      if (i % (stone ? 2 : 4) === 0 || i === count - 1) {
        box(g, bx, level(t) + 0.462, t, 0.087, 0.948, 0.087, rail, 0.012);
        orb(g, bx, level(t) + 0.973, t, 0.071, 0.085, 0.071, stone ? marble : c.brass);
      }
    }
  }
  for (const s of [-1, 1])
    for (const j of [-1, 1]) {
      box(g, s * (width * 0.5 - 0.056), 0.344, j * (length / 2 - 0.036), 0.193, 0.747, 0.188, rail, 0.021);
      box(g, s * (width * 0.5 - 0.056), 0.843, j * (length / 2 - 0.036), 0.181, 0.264, 0.173, bulb);
      box(g, s * (width * 0.5 - 0.056), 1.014, j * (length / 2 - 0.036), 0.283, 0.093, 0.279, ink);
    }
}

// 中央水景的落水点保持固定，水滴速度、喷射高度和水纹按各自相位变化。
function fountain(c, x, z) {
  const g = c.group(c.fixed, x, 0, z);
  c.tube(g, 0, 0.097, 0, 1.543, 0.19, c.marble, 1.601, 56);
  c.ring(g, 0, 0.277, 0, 1.348, 0.149, c.marble);
  c.tube(g, 0, 0.268, 0, 1.331, 0.039, '#57b0bb', 1.331, 56);
  pottery(
    c.kit,
    g,
    0,
    0.264,
    0,
    [
      [0.563, 0],
      [0.474, 0.133],
      [0.27, 0.231],
      [0.149, 0.757],
      [0.237, 0.81],
      [0.479, 0.846],
      [0.637, 1.024],
      [0.671, 1.113],
      [0.589, 1.117],
      [0.316, 1.041],
      [0, 1.032],
    ],
    c.marble,
    40,
  );
  c.ring(g, 0, 1.353, 0, 0.631, 0.025, c.brass);
  c.tube(g, 0, 1.336, 0, 0.552, 0.027, '#61b0b4', 0.552, 44);
  c.orb(g, 0, 1.455, 0, 0.163, 0.164, 0.163, c.brass);
  const tint = new T.MeshBasicMaterial({ color: '#a7e6f6', transparent: true, opacity: 0.691 });
  const drops = new T.InstancedMesh(new T.SphereGeometry(1, 8, 6), tint, 16 * 13);
  c.live.add(drops);
  const p = new T.Object3D();
  for (let i = 0; i < 8; i++)
    ripples(c, x + 1.042 * Math.sin((i * Math.PI) / 4), 0.298, z + 1.042 * Math.cos((i * Math.PI) / 4), 0.194);
  // 十六支喷水管按当前相位计算落点，水珠落在池沿内侧。
  c.animate((t) => {
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8,
        h = 1.256 + 0.576 * Math.sin(a * 3 + t * 1.448);
      for (let j = 0; j < 13; j++) {
        const u = (j / 13 + t * 0.915) % 1,
          r = 0.168 + 0.874 * u;
        p.position.set(x + Math.sin(a) * r, 1.386 + h * u - (h + 1.091) * u * u, z + Math.cos(a) * r);
        p.scale.set(0.022, 0.059 + 0.037 * u, 0.022);
        p.quaternion.setFromUnitVectors(
          new T.Vector3(0, 1, 0),
          new T.Vector3(Math.sin(a) * 0.874, h - 2 * (h + 1.091) * u, Math.cos(a) * 0.874).normalize(),
        );
        p.updateMatrix();
        drops.setMatrixAt(i * 13 + j, p.matrix);
      }
    }
    drops.instanceMatrix.needsUpdate = true;
  });
}

// 高低荷叶和白鹭色水鸟在桥的一侧，水面不截断岸边的草地。
function lake(c) {
  // 从各个入口连向桥头和喷泉，避免石板中断。
  terrain(c, (p, path) => {
    const a = [];
    for (let i = 0; i <= 50; i++)
      a.push([-0.499 + 5.939 * Math.cos((i * Math.PI) / 25), 4.167 * Math.sin((i * Math.PI) / 25)]);
    path(a, 1.181);
    path(
      [
        [-0.166, 7.201],
        [-0.338, 5.09],
        [-0.946, 3.446],
      ],
      1.438,
    );
    path(
      [
        [0.462, -7.311],
        [0.216, -4.22],
        [0.313, -3.116],
      ],
      1.752,
    );
    path(
      [
        [-9.99, 0.547],
        [-7.511, 0.176],
        [-6.252, -0.072],
      ],
      1.424,
    );
    path(
      [
        [5.227, 0.066],
        [7.221, 0.157],
        [9.974, -0.463],
      ],
      3.861,
    );
    path(
      [
        [4.529, 2.33],
        [6.586, 3.65],
        [8.158, 7.269],
      ],
      1.031,
    );
  });
  const lake = c.group(c.fixed, -0.449, 0, 0, -0.08);
  for (const [radius, depth, h, color] of [
    [4.798, 3.386, 0.061, '#bea077'],
    [4.677, 3.277, 0.084, '#e6dbb3'],
    [4.482, 3.111, 0.091, '#64b4c5'],
  ]) {
    const m = c.tube(lake, 0, h / 2, 0, radius, h, color, radius, 100);
    m.scale.z = depth / radius;
  }
  // 湖心浅色短线表现细碎天光。
  const detail = texture(768, 512, (b, w, h) => {
    b.fillStyle = '#52b3be';
    b.fillRect(0, 0, w, h);
    for (let i = 0; i < 1451; i++) {
      b.fillStyle = i % 4 ? '#b4f0d977' : '#1b829442';
      b.fillRect(c.rng() * w, c.rng() * h, 0.64 + c.rng() * 17, c.rng() * 2.08 + 0.149);
    }
  });
  const disc = c.kit.mesh(
    lake,
    new T.CircleGeometry(4.464, 112),
    c.kit.surface('#ffffff', { map: detail, roughness: 0.224, bumpMap: detail, bumpScale: 0.008 }),
    0,
    0.096,
    0,
  );
  disc.rotation.x = -Math.PI / 2;
  disc.scale.y = 3.103 / 4.464;
  bridge(c);
  fountain(c, 7.327, 0.002);
  for (let j = 0; j < 46; j++) {
    const t = j * 2.4,
      rad = 0.841 + c.rng() * 0.101;
    const u = 4.43 * Math.cos(t) * rad,
      v = 3.041 * Math.sin(t) * rad;
    if (Math.abs(u) < 2.536) continue;
    c.tube(
      lake,
      u,
      0.11 + j * 0.0002,
      v,
      0.119 + c.rng() * 0.083,
      0.018,
      j % 2 ? '#60a353' : '#418356',
      undefined,
      19,
    );
    if (j % 4 === 0)
      for (let k = 0; k < 6; k++)
        c.orb(
          lake,
          u + 0.061 * Math.cos(k * 1.047),
          0.167,
          v + 0.061 * Math.sin(k * 1.047),
          0.05,
          0.071,
          0.062,
          k % 2 ? '#ffa4b3' : '#ffe9da',
        );
  }
  for (let j = 0; j < 7; j++) ripples(c, j % 2 ? 1.815 : -2.987, 0.104, 0.559 * (j - 3), 0.275);
  // 两只游禽沿椭圆缓游，朝向取路径切线。
  for (const [i, offs] of [0, 1.663].entries()) {
    const duck = c.group(c.live);
    c.orb(duck, 0, 0.091, 0, 0.296, 0.135, 0.177, ivory);
    c.orb(duck, -0.042, 0.134, 0.113, 0.194, 0.097, 0.097, '#dbd8cd');
    c.orb(duck, 0.174, 0.253, 0, 0.118, 0.127, 0.117, i ? '#476a5d' : ivory);
    c.orb(duck, 0.297, 0.214, 0, 0.106, 0.033, 0.058, '#ee924a');
    for (const s of [-1, 1]) c.orb(duck, 0.223, 0.278, s * 0.098, 0.019, 0.018, 0.017, c.ink);
    // 小鸭在空旷湖面巡游，身体起伏和水纹使用同一时钟。
    c.animate((t) => {
      const a = 0.393 * t + offs;
      duck.position.set(1.946 + 0.66 * Math.cos(a), 0.11 + 0.015 * Math.cos(t * 3), 0.231 + 1.223 * Math.sin(a));
      duck.rotation.y = Math.atan2(-1.223 * Math.cos(a), -0.66 * Math.sin(a));
    });
  }
  for (const s of [-1, 1]) {
    bench(c, s * 3.281, 4.494, Math.PI + s * 0.519);
    bench(c, -6.989, s * 2.044, 1.576 + s * 0.463);
    pathLight(c, -1.739, 5.373 * s);
    pathLight(c, 1.311, 5.29 * s);
    bed(c, 2.145, s * 3.047, 0.686, 0.237);
    bed(c, -3.46, s * 2.91, 0.659, 0.239, '#f0a29b');
    bed(c, -7.41, s * 3.546, 0.917, 0.491, '#fcfaef');
    for (const u of [-8.314, -5.446, -2.651, 2.866, 5.58, 8.477])
      tree(c, u, s * (5.276 + c.rng() * 0.496), 2.998 + c.rng() * 1.355, Math.abs(u) < 3.3);
    tree(c, -8.512, s * 2.491, 3.323);
    tree(c, 8.302, s * 3.236, 3.066);
  }
  c.lightAt(7.327, 2.231, 0, '#c3ffff', 14, 6.113);
  c.lightAt(-0.35, 2.164, 0, '#ffb175', 12.567, 6.331);
}
const ivory = '#fff1d5';

// 六角赏花亭的瓦面分瓣向上收拢，梁头、风铃和檐角在低机位仍能看见。
function pavilion(c, x, z) {
  const g = c.group(c.fixed, x, 0, z, 0.28);
  const tint = '#6d575d',
    pillar = '#923f39';
  for (let i = 0; i < 3; i++)
    c.tube(g, 0, 0.073 + 0.135 * i, 0, 1.924 - i * 0.132, 0.143, c.marble, 1.941 - i * 0.132, 6);
  for (let j = 0; j < 6; j++) {
    const p = c.group(g, 0, 0, 0, (Math.PI * j) / 3);
    c.tube(p, 0, 1.542, 1.482, 0.086, 2.32, pillar, 0.11);
    c.tube(p, 0, 0.478, 1.482, 0.142, 0.149, c.marble);
    c.box(p, 0, 2.605, 1.419, 0.426, 0.237, 0.223, c.wood);
    const a = c.group(p, 0, 0, 0, Math.PI / 6);
    if (j !== 3 && j !== 1) {
      c.box(a, 0, 0.846, 1.284, 1.366, 0.093, 0.363, c.wood, 0.019);
      for (const s of [-1, 1]) c.box(a, s * 0.479, 0.616, 1.279, 0.082, 0.464, 0.186, pillar);
    }
    c.box(a, 0, 2.651, 1.28, 1.537, 0.211, 0.192, pillar);
    c.box(a, 0, 2.826, 1.33, 1.769, 0.121, 0.261, c.brass);
    // 弧面脊线连接檐角，横向瓦片随屋面坡度变窄。
    for (let k = 0; k < 17; k++) {
      const u = k / 17;
      const radius = 1.751 * (1 - u);
      c.box(a, 0, 2.747 + 1.142 * u * u, radius, 2.066 * (1 - u) + 0.121, 0.105, 0.172, tint).rotation.x =
        Math.atan(1.314 * u);
    }
    curve(
      c.kit,
      p,
      [
        [0, 3.074, 2.29],
        [0, 2.881, 1.724],
        [0, 3.133, 0.984],
        [0, 3.916, 0],
      ],
      0.071,
      '#a07662',
    );
    c.tube(p, 0, 2.746, 1.92, 0.011, 0.542, c.brass);
    c.orb(p, 0, 2.374, 1.92, 0.108, 0.144, 0.109, c.bulb);
  }
  c.tube(g, 0, 4.014, 0, 0.044, 0.464, c.brass, 0.172);
  c.lightAt(x, 2.071, z, '#ffc389', 12.42, 5.1);
}

// 漫步樱堤。落花轨迹在桥、亭子和树根之外取样，飘到水面后进入沿流线漂浮的阶段。
function cherry(c) {
  // 两侧步道和河岸共用弯曲的水线。
  const edge = (x) => 0.112 * x + 0.427 * Math.sin(x * 0.683);
  // 沿中心线连续取样以连接水岸。
  const stream = Array.from({ length: 34 }, (_, i) => {
    const x = (i / 33 - 0.5) * c.w;
    return [x, edge(x)];
  });
  // 从门口绕到拱桥，两岸保留散步空间。
  terrain(
    c,
    // 栈道入口与园内小径避开河道。
    (p, path) => {
      path(
        [
          [-9.66, 4.796],
          [-6.786, 3.524],
          [-2.946, 3.277],
          [1.782, 3.786],
          [5.55, 3.874],
          [9.678, 5.978],
        ],
        1.143,
      );
      path(
        [
          [-9.68, -5.423],
          [-6.347, -4.365],
          [-1.144, -3.399],
          [2.042, -2.982],
          [9.633, -3.712],
        ],
        1.431,
      );
      path(
        [
          [1.659, 7.14],
          [1.078, 5.233],
          [0.46, 3.493],
          [0.216, 2.529],
        ],
        1.42,
      );
      path(
        [
          [-0.773, -2.335],
          [-1.365, -4.458],
          [-0.974, -7.372],
        ],
        1.173,
      );
      path(
        [
          [-6.919, 3.45],
          [-7.3, 1.119],
        ],
        0.869,
      );
      path(stream, 3.957, '#b5b69c', '#ac987b');
    },
    '#92af73',
  );
  // 按两条岸线连接水面网格，颜色与流向连续，不使用方形水池代替自然岸线。
  const fill = c.kit.surface('#5db8bc', { roughness: 0.176, metalness: 0.143, side: T.DoubleSide });
  const geo = new T.PlaneGeometry(c.w, 3.456, 96, 8),
    pt = geo.attributes.position;
  for (let i = 0; i < pt.count; i++) pt.setXYZ(i, pt.getX(i), 0.047, edge(pt.getX(i)) - pt.getY(i));
  geo.computeVertexNormals();
  c.kit.mesh(c.fixed, geo, fill, 0, 0, 0);
  for (let j = 0; j < 72; j++) {
    const x = c.w * (j / 71 - 0.5) * 0.973;
    if (Math.abs(x) < 1.167) continue;
    for (const s of [-1, 1]) {
      const z = edge(x) + s * (1.763 + c.rng() * 0.08);
      c.mini.orb(
        x,
        0.139,
        z,
        0.21 + c.rng() * 0.12,
        0.14 + c.rng() * 0.111,
        0.236,
        j % 3 ? '#9a9484' : '#b9ae99',
      );
      if (j % 2 === 0) c.mini.orb(x, 0.26, z + s * 0.141, 0.195, 0.16, 0.165, j % 3 ? '#729452' : '#54834d');
    }
  }
  for (let j = 0; j < 120; j++) {
    const x = (c.rng() - 0.5) * 18.55;
    c.mini.box(
      x,
      0.054,
      edge(x) + (c.rng() - 0.5) * 3.05,
      0.083 + c.rng() * 0.387,
      0.006,
      0.015,
      j % 4 ? '#a5d9d1' : '#477f82',
      c.mini.neutral,
      false,
      -0.108,
    );
  }
  bridge(c, true);
  pavilion(c, 5.863, -4.247);
  const trees = [];
  for (const [x, z, h] of [
    [-8.13, -5.43, 3.646],
    [-5.59, -5.381, 4.492],
    [-2.913, -5.36, 3.923],
    [1.49, -4.836, 3.71],
    [3.662, -5.679, 3.593],
    [8.319, -5.259, 3.658],
    [-8.164, 2.345, 3.664],
    [-5.749, 2.128, 3.498],
    [-3.112, 1.979, 3.583],
    [-7.632, 5.541, 2.896],
    [-3.778, 5.377, 3.124],
    [3.998, 5.442, 3.61],
    [6.792, 5.516, 3.086],
    [8.373, 3.389, 3.41],
  ]) {
    const root = tree(c, x, z, h, true);
    trees.push([x, z, h, root]);
    bed(c, x, z, 0.846, 0.515, '#eaa5bc');
    for (let j = 0; j < 43; j++) {
      const a = c.rng() * 6.28,
        r = 0.512 + c.rng() * 1.038,
        u = x + Math.sin(a) * r,
        v = z + Math.cos(a) * r;
      if (Math.abs(u) < c.R - 0.041 && Math.abs(v) < c.F - 0.048)
        c.mini.tilt(u, 0.008, v, 0.058, 0.007, 0.043, j % 2 ? '#ffc8c7' : '#ef969f', 0, 0, c.mini.neutral, false);
    }
  }
  for (const [x, z, a] of [
    [-4.579, -3.273, -0.137],
    [2.677, -2.335, 0.034],
    [-5.916, 4.408, Math.PI],
    [6.232, 3.216, Math.PI],
  ])
    bench(c, x, z, a);
  for (const [x, z] of [
    [-7.712, -3.687],
    [-2.989, -2.942],
    [1.627, -2.313],
    [2.482, 4.373],
    [-1.91, 4.194],
    [6.631, 3.04],
  ])
    pathLight(c, x, z, 1.782);
  // 独立实例用薄椭圆花瓣，倾斜角随相位变化，水面花瓣与岸边落花互不穿插。
  const petals = new T.InstancedMesh(
    new T.SphereGeometry(1, 8, 5),
    new T.MeshBasicMaterial({ color: '#ffbfcd' }),
    192,
  );
  petals.frustumCulled = false;
  c.live.add(petals);
  const transform = new T.Object3D();
  // 沿岸飘落和顺水漂流的花瓣使用不同的高度。
  c.animate((t) => {
    for (let i = 0; i < 192; i++) {
      const phase = (i * 0.618 + t * (0.122 + (i % 5) * 0.012)) % 1;
      const shore = i % 3 === 0;
      let x, y, z, sz;
      if (shore) {
        x = (i % 2 === 0 ? -7.96 : 1.663) + phase * 5.316;
        y = 0.069;
        z = edge(x) + 1.075 * Math.sin(i * 17 + t * 0.314);
        sz = 0.072 * Math.sin(phase * Math.PI);
      } else {
        const [u, v, h, root] = trees[(i * 13) % trees.length];
        x = u + 0.882 * Math.sin(i * 7 + t * 0.781) + 0.172 * phase;
        z = v + 0.832 * Math.cos(i + t * 0.452);
        y = 0.038 + (1 - phase) * (h - 0.61);
        sz = root.visible ? 0.064 * Math.sin(phase * Math.PI) : 0.00001;
      }
      transform.position.set(x, y, z);
      transform.rotation.set(shore ? 0 : t + i, i + t * 0.731, shore ? 0 : Math.cos(t + i));
      transform.scale.set(sz, 0.004, sz * 0.577);
      transform.updateMatrix();
      petals.setMatrixAt(i, transform.matrix);
    }
    petals.instanceMatrix.needsUpdate = true;
  });
  c.lightAt(-4.3, 2.832, 1.648, '#ffbdad', 16.341, 6.753);
  c.lightAt(1.1, 2.694, 4.74, '#f8b6a0', 11.42, 5.491);
}

// 两园区的入口以实际园名与刻字立石区分。
export function decorate(c) {
  const central = c.id === 'central';
  if (central) lake(c);
  else cherry(c);
  const x = central ? -2.83 : -0.76,
    z = c.F - 0.477;
  c.box(c.fixed, x, 0.358, z, 2.007, 0.743, 0.381, c.marble, 0.112);
  plaque(c, c.fixed, x, 0.444, z + 0.208, 1.583, 0.372, c.venue.names[0], c.venue.color);
  bed(c, x - 0.94, z + 0.155, 0.487, 0.249, '#efae9b');
  for (const s of [-1, 1]) pathLight(c, s * (c.R - 0.44), c.F - 0.311, 2.814);
}
