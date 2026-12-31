import * as T from '../vendor/three.module.min.js';
import { scenery } from '../scenery.js';
import { texture } from '../materials.js';
import { curve } from '../craft.js';

// 用世界坐标绘制的草地、石屑和步道。地物、行经路线和贴图由同一条曲线确定。
export function terrain(c, paint, tone = '#8fad65') {
  const { w, d, rng, box, fixed } = c;
  // 按真实宽深缩放地表，保证石板拼缝宽度相同。
  const map = texture(2048, 1536, (g, W, H) => {
    g.scale(W / w, H / d);
    g.translate(w / 2, d / 2);
    g.fillStyle = tone;
    g.fillRect(-w / 2, -d / 2, w, d);
    g.lineCap = g.lineJoin = 'round';
    // 地表不同半径的浅色草斑。
    for (let i = 0; i < 390; i++) {
      g.fillStyle = i % 2 ? '#4575512e' : '#f5e28524';
      g.beginPath();
      g.ellipse(
        (rng() - 0.5) * w,
        (rng() - 0.5) * d,
        0.24 + rng() * 1.043,
        0.13 + rng() * 0.747,
        rng() * 6.28,
        0,
        Math.PI * 2,
      );
      g.fill();
    }
    // 步道保留双边缝线与细密拼缝。
    function path(points, width, base = '#ead6ae', border = '#b7a17c') {
      const spline = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(p[0], 0, p[1])));
      const steps = Math.ceil(spline.getLength() * 3.28);
      g.beginPath();
      for (const p of spline.getPoints(steps * 4)) g.lineTo(p.x, p.z);
      for (const [size, color] of [
        [width + 0.136, border],
        [width + 0.091, '#f7e5c6'],
        [width, base],
      ]) {
        g.lineWidth = size;
        g.strokeStyle = color;
        g.stroke();
      }
      g.strokeStyle = '#785f4c41';
      g.lineWidth = 0.011;
      for (let i = 1; i < steps; i++) {
        const p = spline.getPointAt(i / steps),
          t = spline.getTangentAt(i / steps),
          a = t.z * width * 0.5,
          b = -t.x * width * 0.5;
        g.beginPath();
        g.moveTo(p.x + a, p.z + b);
        g.lineTo(p.x - a, p.z - b);
        g.stroke();
      }
    }
    paint(g, path);
    for (let i = 0; i < 46000; i++) {
      g.fillStyle = i % 3 ? '#feffce32' : '#27402630';
      g.fillRect((rng() - 0.5) * w, (rng() - 0.5) * d, 0.009 + rng() * 0.034, 0.013 + rng() * 0.017);
    }
  });
  map.anisotropy = 8;
  box(
    fixed,
    0,
    -0.084,
    0,
    w,
    0.164,
    d,
    c.kit.surface('#ffffff', { map, bumpMap: map, bumpScale: 0.004, roughness: 0.921 }),
    0.029,
  );
}

// 低花坛、石材收边和交叠叶簇，随路径变化的种子产生不同形态的花。
export function bed(c, x, z, rx, rz, tint = '#ffc981') {
  const { mini, rng } = c,
    g = mini.at(x, 0, z);
  g.orb(0, 0.074, 0, rx, 0.133, rz, '#759054');
  for (let i = 0; i < Math.max(6, Math.floor(rx * rz * 52)); i++) {
    const a = i * 2.399,
      t = 0.892 * Math.sqrt(rng()),
      u = rx * t * Math.cos(a),
      v = rz * t * Math.sin(a);
    const h = 0.128 + 0.171 * rng();
    g.orb(u, h, v, 0.162, h, 0.165, i % 3 ? '#487c48' : '#6b9c52');
    if (i % 2 === 0)
      for (let j = 0; j < 4; j++)
        g.orb(
          u + 0.047 * Math.sin(j * 1.57),
          2 * h - 0.006,
          v + 0.047 * Math.cos(j * 1.57),
          0.048,
          0.047,
          0.048,
          i % 3 ? tint : '#fff7cb',
          g.neutral,
          false,
        );
  }
}

// 枝梢覆盖镂空叶簇，花瓣、花药与叶脉采用同一套局部笔触。颜色在每束叶片上有细微变化。
function leafPrint(c, pink) {
  const key = pink ? 'sakuraPetals' : 'freshLeaves';
  if (c[key]) return c[key];
  const palette = pink
    ? ['#fee0d6', '#fff3e9', '#f9a7b0', '#ef8197', '#f6b6bc']
    : ['#366647', '#699944', '#84a746', '#b7c254', '#42845a'];
  // 用细枝、花蕊和叶脉补充近看时的层次。
  const map = texture(256, 256, (g) => {
    const rand = c.rng;
    // 沿着螺旋向外生长，叶片和花苞之间留出天光孔隙。
    for (let j = 0; j < 65; j++) {
      const angle = j * 2.401,
        rad = 96 * Math.sqrt(j / 65),
        x = 128 + rad * Math.sin(angle),
        y = 128 + rad * Math.cos(angle);
      g.save();
      g.translate(x, y);
      g.rotate(-angle - 0.82 + rand() * 1.67);
      const hue = palette[Math.floor(rand() * 5)];
      if (pink) {
        const size = 8 + rand() * 16;
        g.fillStyle = hue;
        for (let k = 0; k < 5; k++) {
          g.rotate(1.2566);
          g.beginPath();
          g.ellipse(0, size * 0.48, size * 0.39, size * 0.511, 0.016, 0, 6.284);
          g.fill();
        }
        g.fillStyle = '#efa85a';
        g.beginPath();
        g.arc(0, 0, size * 0.18, 0, 6.284);
        g.fill();
      } else {
        g.fillStyle = hue;
        g.beginPath();
        g.moveTo(0, -19);
        g.bezierCurveTo(12, -8, 14, 7, 0, 24);
        g.bezierCurveTo(-15, 8, -12, -9, 0, -19);
        g.fill();
        g.strokeStyle = '#fcf8c051';
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(0, -13);
        g.lineTo(0, 21);
        g.stroke();
      }
      g.restore();
    }
  });
  map.anisotropy = 4;
  const material = c.kit.surface('#fffefa', { map, alphaTest: 0.46, side: T.DoubleSide, roughness: 0.861 });
  c[key] = material;
  return material;
}

// 主干向上分叉，花序和叶簇围绕枝梢分组。镜头靠近时只收起正前方遮挡中心的树冠。
export function tree(c, x, z, height, cherry = false) {
  const root = c.group(c.world, x, 0, z),
    m = scenery(root),
    r = c.rng;
  const bark = cherry ? '#604443' : '#68513c';
  const foliage = cherry
    ? ['#e497a9', '#f5aeb4', '#fcd0c9', '#ffdad0', '#ed98a5']
    : ['#528858', '#619849', '#82ad5a', '#7e9f45', '#366950'];
  const tilt = 0.145 * (r() - 0.5);
  const cards = new T.InstancedMesh(new T.PlaneGeometry(1, 1), leafPrint(c, cherry), 7 * 3 * 14);
  const branch = new T.Object3D(),
    normal = new T.Vector3(),
    axis = new T.Vector3(0, 0, 1);
  root.add(cards);
  let idx = 0;
  root.scale.setScalar(height / 3.85);
  m.beam([0, 0, 0], [tilt, 1.137, 0], 0.164, bark);
  m.beam([tilt, 1.137, 0], [0.183, 2.74, 0.186], 0.117, bark);
  for (let j = 0; j < 7; j++) {
    const yaw = 2.39996 * j + (x + z),
      dx = Math.sin(yaw),
      dz = Math.cos(yaw),
      size = 0.611 + r() * 0.614;
    m.beam([tilt, 1.042 + j * 0.193, 0], [dx * size * 0.54, 1.691 + j * 0.194, dz * size * 0.54], 0.084, bark);
    m.beam(
      [dx * size * 0.54, 1.691 + j * 0.194, dz * size * 0.54],
      [dx * size, 2.061 + j * 0.194, dz * size],
      0.058,
      bark,
    );
    for (let k = 0; k < 3; k++) {
      const a = yaw + k * 2.091,
        u = dx * size + 0.316 * Math.cos(a),
        v = dz * size + 0.336 * Math.sin(a),
        h = 2.239 + j * 0.198 + k * 0.159;
      const width = 0.483 + r() * 0.288;
      m.orb(u, h, v, width * 0.754, width * 0.694, width * 0.767, foliage[(j + k) % 5]);
      for (let q = 0; q < 14; q++) {
        const t = q * 2.436,
          pitch = -0.83 + q * 0.174;
        normal.set(Math.cos(t) * Math.cos(pitch), Math.sin(pitch), Math.sin(t) * Math.cos(pitch)).normalize();
        const len = width * (0.72 + r() * 0.367);
        branch.position.set(u + normal.x * len, h + normal.y * len * 0.805, v + normal.z * len);
        branch.quaternion.setFromUnitVectors(axis, normal);
        branch.rotateZ(r() * Math.PI * 2);
        branch.scale.setScalar(0.595 + r() * 0.454);
        branch.updateMatrix();
        cards.setMatrixAt(idx++, branch.matrix);
      }
    }
  }
  m.complete();
  // 额外的末梢在动效层绕附着点轻摆，不重绘整片园区。
  const tip = c.group(c.live, x, 0, z),
    spray = new T.InstancedMesh(cards.geometry, cards.material, 42);
  tip.scale.copy(root.scale);
  const mat = new T.Matrix4();
  for (let j = 0; j < 42; j++) {
    cards.getMatrixAt(j * 7 + 5, mat);
    mat.elements[13] += 0.211;
    spray.setMatrixAt(j, mat);
  }
  tip.add(spray);
  // 树梢跟随树体显隐，并在枝端轻微摆动。
  c.animate((t) => {
    tip.visible = root.visible;
    tip.rotation.z = 0.024 * Math.sin(t * 1.681 + x);
    tip.rotation.x = 0.015 * Math.cos(t + z);
  });
  // 仅收起镜头正前方遮住游览视线的近树。
  c.onView((cam, target) => {
    const dx = cam.position.x - target.x,
      dz = cam.position.z - target.z,
      dist = Math.hypot(dx, dz);
    const align = ((x - target.x) * dx + (z - target.z) * dz) / Math.max(0.01, dist);
    const side = Math.abs((x - target.x) * dz - (z - target.z) * dx) / Math.max(0.01, dist);
    root.visible = align < 1.15 || side > 4.43 || align * (cam.position.y - target.y) > height * dist * 1.653;
    tip.visible = root.visible;
  });
  return root;
}

// 河岸长椅有弧形钢架、分条背板与黄铜螺钉。
export function bench(c, x, z, yaw = 0) {
  const { group, box, rod, brass, ink, wood } = c,
    g = group(c.fixed, x, 0, z, yaw);
  for (const s of [-1, 1]) {
    for (const k of [-1, 1]) rod(g, [s * 0.733, 0.029, k * 0.291], [s * 0.681, 0.443, k * 0.193], 0.031, ink);
    rod(g, [s * 0.692, 0.402, -0.19], [s * 0.692, 0.946, -0.334], 0.027, ink);
    curve(
      c.kit,
      g,
      [
        [s * 0.76, 0.432, 0.223],
        [s * 0.76, 0.656, 0.224],
        [s * 0.76, 0.65, -0.131],
        [s * 0.76, 0.518, -0.244],
      ],
      0.026,
      ink,
    );
  }
  for (let i = 0; i < 5; i++) {
    box(g, 0, 0.463, i * 0.112 - 0.207, 1.718, 0.058, 0.1, wood, 0.011);
    box(g, 0, 0.517 + i * 0.09, -0.22 - 0.023 * i, 1.705, 0.081, 0.046, wood, 0.008).rotation.x = -0.194;
    for (const s of [-1, 1])
      c.frontDisk(g, s * 0.692, 0.521 + i * 0.09, -0.191 - 0.023 * i, 0.012, 0.018, brass, 8);
  }
  c.shade(g, 0, 0.005, 0, 2.1, 1.2, 0.43);
}

// 步道灯具和窗边阅读灯在夜间共用暖色发光材质。
export function pathLight(c, x, z, h = 1.68) {
  const { tube, box, bulb, ink, brass, fixed } = c;
  tube(fixed, x, 0.074, z, 0.119, 0.153, ink, 0.159);
  tube(fixed, x, h * 0.48, z, 0.029, h * 0.92, ink, 0.049);
  tube(fixed, x, h - 0.236, z, 0.113, 0.082, brass);
  tube(fixed, x, h - 0.05, z, 0.122, 0.293, bulb, 0.087, 8);
  tube(fixed, x, h + 0.143, z, 0.049, 0.103, ink, 0.181, 8);
  for (const s of [-1, 1])
    for (const k of [-1, 1]) box(fixed, x + s * 0.076, h - 0.053, z + k * 0.076, 0.014, 0.311, 0.014, ink);
}

// 贴合水面的短波纹按生命周期收放，避免环绕时纹理翻转。
export function ripples(c, x, y, z, radius = 0.41) {
  const pale = new T.MeshBasicMaterial({ color: '#cefaff', transparent: true, opacity: 0.51, depthWrite: false });
  for (let j = 0; j < 4; j++) {
    const ripple = c.ring(c.live, x, y + j * 0.0007, z, radius, 0.009, pale);
    // 波纹逐圈向外扩散，在收尾前淡出。
    c.animate((t) => {
      const phase = (t * 0.526 + j * 0.25) % 1;
      const size = 0.012 + phase;
      ripple.scale.set(size, size, 0.463 * Math.sin(Math.PI * phase) + 0.012);
    });
  }
}
