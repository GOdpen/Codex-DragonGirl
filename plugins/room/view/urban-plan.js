import * as T from './vendor/three.module.min.js';
import { random, texture } from './materials.js';

import { newLots } from './city/places.js';

// 大厦和原有店铺保持原坐标，外围沿滨河大道自然展开。
export const destinations = {
  home: { x: 0, z: -0.537, yaw: 0.038, w: 4.15, d: 3.366, h: 7.926 },
  market: { x: -10.46, z: 1.446, yaw: -0.214, w: 5.214, d: 3.138, h: 2.248 },
  ramen: { x: 9.681, z: 1.336, yaw: -0.089, w: 4.766, d: 3.42, h: 2.984 },
  ...newLots,
};
export const avenues = [
  [
    [-97, 13],
    [-70, 12],
    [-48, 9],
    [-33, 6.1],
    [-23, 4.91],
    [-17, 4.36],
    [-12, 5.812],
    [-8.8, 6.184],
    [-4, 5.721],
    [1, 4.491],
    [5.12, 4.855],
    [8.71, 6.377],
    [13.22, 6.465],
    [18.694, 3.966],
    [26, 1.871],
    [42, -4],
    [55, -7],
    [77, -8.4],
    [97, -5],
  ],
  [
    [-97, -5],
    [-68, -2],
    [-48, -0.171],
    [-32, -1.24],
    [-23, -3.566],
    [-16.44, -5.557],
    [-11.543, -6.105],
    [-7.585, -5.435],
    [-2.69, -3.886],
    [3.537, -4.29],
    [7.619, -4.791],
    [11.818, -3.91],
    [14.27, -1.283],
    [15.209, 2.143],
    [14.362, 5.59],
    [15.74, 9.912],
    [20.44, 19],
    [34, 42],
    [36, 53],
    [33, 83],
  ],
  [
    [-16, -87],
    [-14, -64],
    [-9, -44],
    [-7.87, -24],
    [-10.438, -14.662],
    [-8.91, -9.18],
    [-7.578, -5.392],
    [-5.355, -1.883],
    [-4.968, 2.117],
    [-5.34, 5.798],
    [-4.857, 9.008],
    [-2.085, 15.044],
    [2.6, 23],
    [3, 48],
    [-5, 85],
  ],
  [
    [16, -84],
    [18, -61],
    [16.19, -45],
    [9.47, -25],
    [7.368, -15.896],
    [6.545, -8.217],
    [5.972, -4.579],
    [5.013, -1.41],
    [4.366, 2.031],
    [5.37, 4.922],
    [7.414, 9.919],
    [8.43, 14.171],
    [12.5, 36],
    [12, 52],
    [16, 90],
  ],
  [
    [-17.35, -5.57],
    [-16.34, -3.454],
    [-15.533, -0.489],
    [-15.368, 2.617],
    [-16.314, 4.496],
    [-16.637, 6.415],
    [-16.001, 11.086],
    [-13.74, 22],
    [-14.3, 30.67],
  ],
  [
    [-97, -17],
    [-65, -23.1],
    [-40, -21.8],
    [-21.445, -18.977],
    [-10.353, -18.064],
    [-4.118, -17.366],
    [8, -17.228],
    [18.325, -13.956],
    [25.625, -5.499],
    [39.521, 1.58],
    [52, 2.15],
    [66, 4.78],
    [97, 9],
  ],
  [
    [-97, 26],
    [-67, 25],
    [-43, 19.396],
    [-21.703, 14.781],
    [-15.817, 13.314],
    [-5.74, 13.108],
    [4.62, 14.124],
    [13.25, 14.471],
    [20.95, 16.731],
    [32, 21.32],
    [41.43, 22.137],
    [63, 19.7],
    [80, 22.7],
    [97, 26],
  ],
  // 西侧沿河商街、东侧花园大道和北南两条弧形干路。外端驶出可逛区域后才环回。
  [
    [-50, -85],
    [-48, -48],
    [-42, -28],
    [-42, -12],
    [-43, 5],
    [-40, 19],
    [-36, 35],
    [-39, 53],
    [-50, 86],
  ],
  [
    [-32, -85],
    [-27, -46],
    [-26, -26],
    [-28, -9],
    [-28.7, 8],
    [-28.45, 19],
    [-25, 34],
    [-19, 52],
    [-20, 85],
  ],
  [
    [60, -85],
    [51, -48],
    [42, -25],
    [45, -5],
    [43, 9],
    [41, 22],
    [46, 36],
    [53, 53],
    [61, 85],
  ],
  [
    [-96, -33],
    [-61, -37],
    [-36, -34],
    [-22, -29],
    [-5, -27],
    [11, -30],
    [32, -27.5],
    [52, -21],
    [76, -24],
    [96, -30],
  ],
  [
    [-96, 44],
    [-60, 35],
    [-32, 28],
    [-13, 31],
    [0, 29],
    [15, 32],
    [29, 31],
    [46, 27],
    [72, 29],
    [96, 35],
  ],
  [
    [-75, -85],
    [-61, -41],
    [-58, -18],
    [-57, 4],
    [-54, 25],
    [-59, 49],
    [-65, 85],
  ],
  [
    [70, -85],
    [66, -48],
    [61, -21],
    [60, 3],
    [62, 22],
    [64, 43],
    [75, 85],
  ],
];
export const river = [
  [-96, -9],
  [-66, -11],
  [-48, -12],
  [-35, -11],
  [-28, -8.347],
  [-20, -8.055],
  [-15, -9.643],
  [-10.781, -9.721],
  [-4.633, -8.063],
  [0.262, -7.502],
  [6.677, -8.215],
  [11.048, -7.592],
  [14.874, -5.625],
  [17.398, -2.904],
  [19.046, 3.73],
  [23, 9.989],
  [38, 12.37],
  [48, 13.851],
  [66, 12.5],
  [82, 14],
  [97, 17],
];

// 路灯、行道树、车辆和地面铺装共用按弧长采样的道路，避免转弯时地物脱离路面。
export function streetCurve(nodes) {
  return new T.CatmullRomCurve3(
    nodes.map(([x, z]) => new T.Vector3(x, 0, z)),
    false,
    'centripetal',
  );
}

// 从路中心线得到偏移后的位置与水平朝向。
export function along(road, t, side = 0) {
  const p = road.getPointAt(t),
    f = road.getTangentAt(t);
  return [p.x - side * f.z, p.z + side * f.x, Math.atan2(-f.z, f.x)];
}

// 采样一次，同时用作地面描线、路口、桥栏和用地检查的依据。
function route(nodes, width) {
  const curve = streetCurve(nodes),
    points = curve.getPoints(nodes.length > 10 ? 640 : 424);
  const edges = [];
  let distance = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i];
    const u = b.x - a.x,
      v = b.z - a.z,
      length2 = u * u + v * v;
    if (length2 < 1e-12) continue;
    edges.push({
      x: a.x,
      z: a.z,
      u,
      v,
      length2,
      distance,
      minX: Math.min(a.x, b.x),
      maxX: Math.max(a.x, b.x),
      minZ: Math.min(a.z, b.z),
      maxZ: Math.max(a.z, b.z),
    });
    distance += Math.sqrt(length2);
  }
  return { curve, points, edges, width, length: distance };
}

// 沿道路真实弧长定位，解决以固定中心点绘制弯道斑马线和桥面时的偏移。
export function sample(path, at, side = 0) {
  const e = path.edges.findLast((row) => row.distance <= at) ?? path.edges[0];
  const len = Math.sqrt(e.length2),
    u = e.u / len,
    v = e.v / len;
  const t = at - e.distance;
  return [e.x + t * u - side * v, e.z + t * v + side * u, Math.atan2(-v, u)];
}

// 求真实交点，分别保存相交双方沿路面的里程。粗筛后仅少量相邻线段需要解交点。
function findCrossings(a, b) {
  const result = [];
  for (const e of a.edges)
    for (const f of b.edges) {
      if (e.minX > f.maxX || e.maxX < f.minX || e.minZ > f.maxZ || e.maxZ < f.minZ) continue;
      const denom = e.u * f.v - e.v * f.u;
      if (Math.abs(denom) < 1e-10) continue;
      const dx = f.x - e.x,
        dz = f.z - e.z;
      const t = (dx * f.v - dz * f.u) / denom,
        k = (dx * e.v - dz * e.u) / denom;
      if (t < 0 || t >= 1 || k < 0 || k >= 1) continue;
      const x = e.x + t * e.u,
        z = e.z + t * e.v;
      const sin = Math.abs(denom) / Math.sqrt(e.length2 * f.length2);
      const arms = [
        [a, e.distance + t * Math.sqrt(e.length2), b.width / (2 * sin)],
        [b, f.distance + k * Math.sqrt(f.length2), a.width / (2 * sin)],
      ];
      result.push({ x, z, arms });
    }
  return result;
}

// 过街区域的边缘按两条路的真实夹角计算。车流使用相同长度在停止线之前刹停。
export function crossingExtent(arms, road) {
  const cross = arms.find((arm) => arm[0] === road)[2],
    other = arms.find((arm) => arm[0] !== road);
  const sin = Math.min(1, other[0].width / (cross * 2));
  return cross + (road.width * 0.5 * Math.sqrt(1 - sin * sin)) / sin + 0.127;
}

// 路网和河流都由同一份中心线定义，桥与道路宽度连续。
export function streetNetwork() {
  const roads = avenues.map((nodes, i) => route(nodes, i === 0 ? 1.638 : i === 4 ? 1.09 : 1.416));
  const water = route(river, 4.417);
  const junctions = roads.flatMap((road, i) => roads.slice(i + 1).flatMap((other) => findCrossings(road, other)));
  const bridges = roads.flatMap((road) => findCrossings(road, water));
  return { roads, water, junctions, bridges };
}

// 地图地表保留一张连续画布，桥梁、房子、车辆、灯和树木均为可环绕的实体。
export function landscape(world, kit, network, plan) {
  const { roads, water, junctions } = network,
    rng = random(749);
  const extent = 166;
  // 画布覆盖全部路网和郊外渐隐带，近景道路仍保留中心线和斑马线。
  const map = texture(4096, 4096, (c, w, h) => {
    c.translate(w / 2, h / 2);
    c.scale(w / extent, h / extent);
    c.fillStyle = '#96b282';
    c.fillRect(-extent / 2, -extent / 2, extent, extent);
    c.lineJoin = 'round';
    c.lineCap = 'round';
    // 局部铺装和植被使用椭圆边界，曲线交会处没有方块状地皮。
    function ellipse(x, z, rx, rz, tint, angle = 0) {
      c.beginPath();
      c.ellipse(x, z, rx, rz, angle, 0, Math.PI * 2);
      c.fillStyle = tint;
      c.fill();
    }
    // 同一条曲线分层绘制边沟、路缘、沥青和分道线。
    function line(road, size, color, dash = []) {
      c.beginPath();
      c.setLineDash(dash);
      const p = road.points ?? road.getPoints(225);
      for (const v of p) c.lineTo(v.x, v.z);
      c.lineWidth = size;
      c.strokeStyle = color;
      c.stroke();
      c.setLineDash([]);
    }
    for (let i = 0; i < 1790; i++) {
      const x = (rng() - 0.5) * extent,
        z = (rng() - 0.5) * extent;
      ellipse(x, z, rng() * 3 + 0.21, rng() * 3 + 0.22, i % 2 ? '#7a9e773e' : '#d5cf874f');
    }
    ellipse(-11.46, -0.51, 6.16, 6.28, '#d6c8b0', 0.336);
    ellipse(9.974, 0.024, 5.705, 5.701, '#cbbca1', -0.228);
    ellipse(0, -0.597, 5.08, 5.525, '#a7bb81');
    ellipse(0.006, -0.451, 4.019, 4.575, '#dfcfb6', -0.128);
    ellipse(11.674, -11.593, 6.14, 3.751, '#c7c6a0', 0.292);
    ellipse(-10.499, 11.04, 6.93, 4.309, '#c5b7a2');
    ellipse(13.155, 11.48, 5.861, 4.23, '#a4ba8e');
    ellipse(0, 9.117, 7.3, 4.24, '#9bbd80');
    ellipse(1.042, 9.288, 3.841, 2.722, '#e1d2b8', 0.071);
    ellipse(1.042, 9.288, 3.424, 2.303, '#8cb27c', 0.071);
    ellipse(1.042, 9.288, 2.255, 1.537, '#ecdabc', 0.068);
    ellipse(1.042, 9.288, 2.126, 1.412, '#71b5c4', 0.068);
    // 四个入口接上环湖步道，桥两端通向南北出口。
    for (const route of [
      [
        [-4.19, 8.312],
        [-3.369, 8.766],
        [-2.625, 8.895],
      ],
      [
        [4.61, 9.539],
        [5.318, 9.67],
        [6.568, 9.413],
      ],
      [
        [1.977, 5.617],
        [1.639, 6.142],
        [1.439, 7.47],
      ],
      [
        [0.667, 11.054],
        [0.471, 12.272],
        [0.344, 12.812],
      ],
    ])
      line(streetCurve(route), 0.393, '#e1d2b8');
    line(
      streetCurve([
        [-3.3, 4.9],
        [-2.9, 2.55],
        [-3.5, 0.359],
        [-4.4, -1.58],
      ]),
      0.593,
      '#e9dcbd',
    );
    line(
      streetCurve([
        [2.951, 4.677],
        [2.438, 3.003],
        [3.633, 1.244],
        [3.572, -3.677],
      ]),
      0.497,
      '#f4e0c5',
    );
    // 广场拼石或小砖沿店面铺贴，画到地表同一层，路缘不用堆叠共面网格。
    function paving(x, z, a, w, d, tones) {
      c.save();
      c.translate(x, z);
      c.rotate(-a);
      c.beginPath();
      c.roundRect(-w / 2, -d / 2, w, d, 0.717);
      c.clip();
      for (let row = 0; row * 0.264 < d; row++)
        for (let col = -1; col * 0.473 < w; col++) {
          c.fillStyle = tones[Math.floor(rng() * tones.length)];
          c.fillRect(-w / 2 + col * 0.473 + (row % 2) * 0.2365, -d / 2 + row * 0.264, 0.456, 0.248);
        }
      c.restore();
    }
    for (const [id, p] of Object.entries(destinations)) {
      if (id === 'central') continue;
      // 以地标为中心晕染草坡和街角铺装，园区按自身轮廓收边。
      if (id === 'sakura' || id === 'funfair') {
        ellipse(p.x, p.z, p.w * 0.61, p.d * 0.69, '#dbceae', -p.yaw);
        ellipse(p.x, p.z, p.w * 0.53, p.d * 0.61, id === 'sakura' ? '#abc781' : '#e4b88b', -p.yaw);
        continue;
      }
      const palette =
        id === 'ramen' ? ['#eac99a67', '#a5897137', '#d4b49950'] : ['#fbedd482', '#e0c4a24d', '#aa9d8d29'];
      paving(p.x, p.z + 0.183, p.yaw, p.w + 2.518, p.d + 3.986, palette);
    }
    for (const [x, z, a, w, d] of plan.houses) {
      if (Math.abs(x) > 58 || Math.abs(z) > 44) continue;
      paving(x, z + 0.135, a, w + 0.711, d + 0.955, ['#e4ceacbb', '#decdafbf', '#cec6b1a1']);
    }
    // 花园小径和门口台阶之间铺上浅色石板，底层的铺装从不覆盖道路标线。
    for (const [u, v, a, d] of plan.walkways) {
      c.save();
      c.translate(u, v);
      c.rotate(-a);
      c.fillStyle = '#e8d8bc';
      c.fillRect(-0.406, -0.086, 0.812, d + 0.186);
      for (let i = 0.03; i < d; i += 0.267) {
        c.fillStyle = i > 0.84 ? '#cbbda3' : '#b8a789';
        c.fillRect(-0.381, i, 0.762, 0.028);
      }
      c.restore();
    }
    // 道路铺装前画树池与阴影，给斜视和正上方的街角都保留空间参照。
    for (const [x, z, h, pink] of plan.trees) {
      const r = h * (pink ? 0.316 : 0.275);
      ellipse(x, z, r * 1.241, r * 1.241, '#615d3c34');
      ellipse(x, z, r, r, '#a4b078');
      ellipse(x, z, r * 0.773, r * 0.773, '#668451');
    }
    // 河岸沿中心线铺设石驳岸、木栈道、浅水和较深的主航道。
    line(water, 6.278, '#b7c891');
    line(water, 5.714, '#e6d4b6');
    line(water, 4.708, '#8c9482');
    line(water, 4.417, '#6f9690');
    line(water, 4.196, '#88d1cd');
    line(water, 3.575, '#56b2bf');
    line(water, 2.912, '#4ba2b3');
    for (let j = 0; j < 1852; j++) {
      const [x, z, yaw] = along(water.curve, rng(), rng() * 4.03 - 2.015);
      ellipse(x, z, 0.019 + rng() * 0.162, 0.012 + rng() * 0.017, j % 4 ? '#d4f5e57b' : '#256d922b', -yaw);
    }
    for (let i = 0; i < roads.length; i++) {
      const road = roads[i],
        width = road.width;
      line(road, width + 1.112, '#c8bbab');
      line(road, width + 0.928, '#ddd4c4');
      line(road, width + 0.169, '#969592');
      line(road, width + 0.077, '#f5eed9');
      line(road, width, '#69757d');
    }
    for (let i = 0; i < roads.length; i++) {
      const road = roads[i],
        width = road.width;
      line(road, width - 0.016, '#69757d');
      line(road, 0.052, i === 0 ? '#ffde89' : '#f4efd5', [0.391, 0.35]);
    }
    // 各方向按真实相交角画斑马线，挡停线留在来车一侧，弯道与窄道不再出现路外白条。
    for (const { arms } of junctions) {
      for (const [road, at] of arms)
        for (const s of [-1, 1]) {
          const length = crossingExtent(arms, road),
            side = road.width * 0.438;
          const start = sample(road, at),
            count = road.width < 1.2 ? 5 : 7;
          if (at + s * length < 0 || at + s * length > road.length) continue;
          const [x, z, yaw] = sample(road, at + s * (length + 0.19));
          c.beginPath();
          c.moveTo(start[0], start[1]);
          c.lineTo(x, z);
          c.lineWidth = 0.14;
          c.strokeStyle = '#69757d';
          c.stroke();
          c.save();
          c.translate(x, z);
          c.rotate(-yaw);
          c.fillStyle = '#f0ebdb';
          for (let k = 0; k < count; k++)
            c.fillRect(-0.195, side * ((2 * (k + 0.2)) / count - 1), 0.39, (side * 1.2) / count);
          c.fillRect(0.312 * s - 0.027, s > 0 ? -side : 0.06, 0.054, side - 0.06);
          c.restore();
        }
    }
    for (let i = 0; i < 49000; i++) {
      c.fillStyle = i % 2 ? '#17272411' : '#fffde02a';
      c.fillRect(rng() * 122 - 61, rng() * 92 - 46, 0.021 + rng() * 0.037, 0.024 + rng() * 0.041);
    }
    // 远郊逐渐融入更远的地面，四边均保留缓变带，路面不会在同一条直线上中断。
    for (const sign of [-1, 1])
      for (const side of [0, 1]) {
        const x = side ? sign : 0,
          z = side ? 0 : sign;
        const haze = c.createLinearGradient(x * 65, z * 65, x * 82.6, z * 82.6);
        haze.addColorStop(0, '#819d7600');
        haze.addColorStop(0.46, '#819d7655');
        haze.addColorStop(1, '#819d76');
        c.fillStyle = haze;
        c.fillRect(-extent / 2, -extent / 2, extent, extent);
      }
  });
  map.wrapT = map.wrapS = T.ClampToEdgeWrapping;
  map.anisotropy = 8;
  const ground = kit.mesh(
    world,
    new T.PlaneGeometry(extent, extent),
    kit.surface('#ffffff', { map }),
    0,
    -0.012,
    0,
  );
  ground.rotation.x = -Math.PI / 2;
  ground.castShadow = false;
  const far = kit.mesh(world, new T.PlaneGeometry(460, 460), '#819d76', 0, -0.085, 0);
  far.rotation.x = -Math.PI / 2;
  far.castShadow = false;
  return { material: ground.material, extent };
}
