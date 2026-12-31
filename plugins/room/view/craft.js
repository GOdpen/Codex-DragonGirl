import * as T from './vendor/three.module.min.js';

// 连续弯曲的金属管、靠垫滚边和藤编骨架使用真正的空间曲线。
export function curve(kit, parent, points, radius, color, closed = false, n = 6) {
  const spline = new T.CatmullRomCurve3(
    points.map((p) => new T.Vector3(...p)),
    closed,
    'centripetal',
  );
  return kit.mesh(
    parent,
    new T.TubeGeometry(spline, Math.max(10, points.length * 3), radius, n, closed),
    color,
    0,
    0,
    0,
  );
}

// 沿参数网格生成有 UV 的曲面，支持垂布、伞面、弧形椅背等不规则造型。
export function sheet(kit, parent, uCount, vCount, point, material, reverse = false) {
  const geometry = new T.PlaneGeometry(1, 1, uCount, vCount);
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const u = (i % (uCount + 1)) / uCount,
      v = Math.floor(i / (uCount + 1)) / vCount;
    pos.setXYZ(i, ...point(reverse ? 1 - u : u, v));
  }
  geometry.computeVertexNormals();
  return kit.mesh(parent, geometry, material, 0, 0, 0);
}

// 旋转体截面给陶器留下口沿、束颈与真实的内侧收口。
export function pottery(kit, g, x, y, z, profile, color, n = 32) {
  const geom = new T.LatheGeometry(
    profile.map((p) => new T.Vector2(...p)),
    n,
  );
  return kit.mesh(g, geom, color, x, y, z);
}

// 压线、鼓面和略有松弛的角构成方形抱枕，正面和背面均有轮廓。
export function cushion(kit, parent, x, y, z, w, h, depth, color, turn = 0, yaw = 0) {
  const p = kit.group(parent, x, y, z, yaw);
  p.rotation.order = 'YXZ';
  p.rotation.x = -0.22;
  p.rotation.z = turn;
  // 填充物靠近中心时鼓起，边沿以窄缝收束。
  function point(u, v, side = 1) {
    const a = u * 2 - 1,
      b = 1 - v * 2;
    const s = (1 - a * a) * (1 - b * b);
    const fold = 0.055 * Math.sin(16 * a + 2 * b) * Math.sin(6 * b) * Math.pow(Math.abs(b), 4);
    return [
      w * 0.5 * a * (0.934 + 0.066 * b * b),
      h * 0.5 * b * (0.921 + 0.079 * a * a),
      side * depth * (0.041 + 0.96 * Math.pow(Math.max(0, s), 0.53) + fold),
    ];
  }
  for (const dir of [-1, 1]) sheet(kit, p, 16, 16, (u, v) => point(u, v, dir), color, dir === -1);
  const perimeter = [];
  for (const edge of [0, 1, 2, 3])
    for (let j = 0; j < 7; j++) {
      const t = j / 7;
      const [a, b] = [point(t, 0), point(1, t), point(1 - t, 1), point(0, 1 - t)][edge];
      perimeter.push([a, b, 0]);
    }
  curve(kit, p, perimeter, 0.009, color, true);
  return p;
}

// 可垂下桌边或沙发的柔性织物，边缘具有不同长度的自然褶皱和流苏。
export function throwCloth(kit, g, x, y, z, w, run, drop, material, edge) {
  const wrap = kit.group(g, x, y, z);
  // 两段布料由四分之一圆弧过渡，避免在转折处重叠。
  function profile(u, v) {
    const fold = 0.017 * Math.cos(u * 26 + v * 1.1) + 0.009 * Math.sin(u * 18 + v * 0.34);
    const offset = 0.022 * Math.sin(v * 5.5);
    const side = (u - 0.5) * w + offset;
    const path = (run + drop + 0.085) * v;
    if (path < run) return [side, fold, path];
    const t = Math.min(Math.PI / 2, (path - run) / 0.055);
    return [
      side,
      fold - 0.055 * (1 - Math.cos(t)) - Math.max(0, path - run - 0.086),
      run + 0.055 * Math.sin(t) + fold,
    ];
  }
  const cloth = sheet(kit, wrap, 30, 28, profile, material);
  cloth.material.side = T.DoubleSide;
  for (const v of [0.882, 0.919, 0.978]) {
    const band = Array.from({ length: 24 }, (_, i) => {
      const [x, y, z] = profile(i / 23, v);
      return [x, y, z + 0.004];
    });
    curve(kit, wrap, band, 0.0045, edge);
  }
  for (let i = 0; i < 28; i++) {
    const [a, b, c] = profile(i / 27, 1);
    kit.rod(
      wrap,
      [a, b, c],
      [a + 0.008 * Math.sin(i * 3.2), b - 0.046 - 0.012 * Math.cos(i), c + 0.003],
      0.005,
      edge,
      0.003,
    );
  }
  return wrap;
}

// 体积光用径向渐隐的小光晕模拟，仅叠加灯泡附近的亮度，遮挡由深度测试决定。
export function glimmer(kit, g, x, y, z, size, intensity = 1) {
  const halo = new T.Sprite(kit.halo);
  halo.position.set(x, y, z);
  halo.scale.set(size * intensity, size * intensity, 1);
  halo.raycast = () => {};
  halo.renderOrder = 7;
  g.add(halo);
  return halo;
}
