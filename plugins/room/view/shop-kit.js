import * as T from './vendor/three.module.min.js';
import { scenery } from './scenery.js';
import { texture, random } from './materials.js';

// 牌匾与货架标识使用字面尺寸绘制，缓存相同的设计。近景保留印刷细节与金属包边。
export function shopKit(kit, ramen = true) {
  const labels = new Map();
  const steel = kit.surface('#c2c9cb', { metalness: 0.682, roughness: 0.302 });
  const stainless = kit.surface('#98a5a8', { metalness: 0.613, roughness: 0.436 });
  const ceramic = kit.surface('#fcf1dc', { roughness: 0.264 });
  const maple = kit.surface('#f6ca95', {
    roughness: 0.532,
    map: kit.wood.map,
    bumpMap: kit.wood.map,
    bumpScale: 0.002,
  });
  const panel = kit.surface('#cbebea', {
    transparent: true,
    opacity: 0.147,
    depthWrite: false,
    side: T.DoubleSide,
    metalness: 0.14,
    roughness: 0.186,
  });
  // 同款标牌共享一张画布。竖排菜单使用实际字形而非旋转整段横排文字。
  function lettering(name, w, h, fg, bg, vertical, paint, lit) {
    const key = [name, w, h, fg, bg, vertical, lit].join('/');
    if (!labels.has(key)) {
      const width = Math.max(100, Math.ceil(480 * Math.min(1, w / h)));
      const height = Math.max(64, Math.ceil(480 * Math.min(1, h / w)));
      const map = texture(width, height, (c, x, y) => {
        c.fillStyle = bg;
        c.fillRect(0, 0, x, y);
        if (paint) {
          paint(c, x, y);
          return;
        }
        c.fillStyle = fg;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.font =
          '700 ' +
          Math.floor(
            vertical
              ? Math.min(x * 0.766, y / (name.length + 0.72))
              : Math.min(y * 0.737, (x / Math.max(1, name.length)) * 1.1),
          ) +
          (ramen
            ? 'px "Hiragino Mincho ProN", "Yu Mincho", serif'
            : 'px "PingFang SC", "Microsoft YaHei", sans-serif');
        if (vertical)
          Array.from(name).forEach((ch, i) =>
            c.fillText(ch, x / 2, ((i + 0.88) * y) / (name.length + 0.734), x * 0.914),
          );
        else c.fillText(name, x * 0.5, y * 0.527, x * 0.945);
      });
      map.wrapS = map.wrapT = T.ClampToEdgeWrapping;
      labels.set(key, lit ? new T.MeshBasicMaterial({ map }) : kit.surface('#fffefa', { map, roughness: 0.619 }));
    }
    return labels.get(key);
  }
  // 字面朝向局部正 Z，正反两面需要分别指定读字方向。
  function sign(
    g,
    x,
    y,
    z,
    w,
    h,
    name,
    fg = '#43342e',
    bg = '#f9edd6',
    vertical = false,
    paint = null,
    lit = false,
  ) {
    const mat = lettering(name, w, h, fg, bg, vertical, paint, lit);
    const face = kit.mesh(g, new T.PlaneGeometry(w, h), mat, x, y, z);
    face.castShadow = false;
    return face;
  }
  // 瓷砖边缝、亮釉和窑烧斑点以真实的砖宽高度进入贴图。
  function tiles(colors, columns, rows, grout, gloss = 0.431, seed = 203) {
    const rng = random(seed);
    const map = texture(768, 768, (c, w, h) => {
      const dx = w / columns,
        dy = h / rows;
      c.fillStyle = grout;
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < columns; i++)
        for (let j = 0; j < rows; j++) {
          const x = i * dx,
            y = j * dy;
          c.fillStyle = colors[Math.floor(rng() * colors.length)];
          c.fillRect(x + 0.86, y + 0.86, dx - 1.72, dy - 1.72);
          c.fillStyle = '#fff8ce4c';
          c.fillRect(x + 2, y + 1, dx - 5, 1.798);
          c.fillStyle = '#44352719';
          c.fillRect(x + 1, y + dy - 2.9, dx - 2, 1.893);
        }
      for (let i = 0; i < 35000; i++) {
        c.fillStyle = i % 2 ? '#22191212' : '#fcf8de33';
        c.fillRect(rng() * w, rng() * h, 1.3 + rng(), 1.4);
      }
    });
    return kit.surface('#ffffff', { map, bumpMap: map, bumpScale: 0.003, roughness: gloss });
  }
  // 五金水龙头或器皿均可使用的横放圆柱。
  function frontDisk(g, x, y, z, r, len, material, n = 24) {
    const circle = kit.tube(g, x, y, z, r, len, material, r, n);
    circle.rotation.x = Math.PI / 2;
    return circle;
  }
  return { sign, tiles, frontDisk, steel, stainless, ceramic, maple, panel };
}

// 从店外进入仍能看到一小段人行道。远处街角故意降低明度，不盖过店内陈列。
export function pavement(world, kit, mini, w, d, isRamen) {
  const { box, orb } = mini;
  const crowns = [];
  const rng = random(isRamen ? 762 : 465);
  const edge = '#9ba5a3',
    iron = '#383f47';
  box(0, -0.212, 0, w + 4.074, 0.256, d + 4.38, '#a3a9a4', mini.neutral, false);
  // 门前的砖面、盲道和排水篦子。
  const road = kit.group(world);
  const pavement = texture(768, 768, (c, s) => {
    c.fillStyle = '#7c8183';
    c.fillRect(0, 0, s, s);
    for (let j = 0; j < 12; j++)
      for (let i = -1; i <= 6; i++) {
        const x = i * 128 + (j % 2) * 64,
          y = j * 64;
        c.fillStyle = ['#b6aea0', '#a7a7a4', '#c0b8aa', '#b7b4a7'][Math.floor(rng() * 4)];
        c.fillRect(x + 1, y + 1, 126, 62);
        c.fillStyle = '#fcf5da55';
        c.fillRect(x + 2, y + 1, 124, 1);
      }
  });
  pavement.repeat.set(6, 6);
  const p = kit.mesh(
    road,
    new T.PlaneGeometry(w + 4.01, d + 4.317),
    kit.surface('#e7e5e2', { map: pavement }),
    0,
    -0.078,
    0,
  );
  p.rotation.x = -Math.PI / 2;
  p.castShadow = false;
  for (const s of [-1, 1]) {
    box(0, -0.081, s * (d / 2 + 2.196), w + 4.12, 0.118, 0.153, edge);
    box(s * (w / 2 + 2.097), -0.081, 0, 0.116, 0.094, d + 4.323, edge);
    const x = s * (w * 0.5 - 0.729);
    box(x, -0.061, d / 2 + 1.986, 0.829, 0.028, 0.26, iron);
    for (let j = -8; j <= 8; j++) box(x + 0.045 * j, -0.042, d / 2 + 1.986, 0.016, 0.013, 0.247, edge);
  }
  const count = Math.floor((w + 3.48) / 1.072);
  for (let i = -count; i <= count; i++)
    box(i * 0.536, -0.066, d / 2 + 1.56, 0.514, 0.021, 0.288, '#dcb861', mini.neutral, false);
  for (let k = -1; k <= 1; k++)
    box(
      0,
      -0.051,
      d / 2 + 1.561 + k * 0.076,
      (2 * count + 1) * 0.536,
      0.014,
      0.021,
      '#ecd593',
      mini.neutral,
      false,
    );
  // 相邻街巷的投影、沿街花池与低矮围挡。
  for (const s of [-1, 1]) {
    const root = kit.group(world),
      trees = scenery(root);
    crowns.push({ root, s });
    // 路边树沿两侧种植，店前留出足够的剖面视野。
    for (let j = 0; j < 6; j++) {
      const x = s * (w * 0.5 + 1.146),
        z = -d * 0.5 - 1.01 + j * 1.817;
      if (z > d * 0.5 - 1.64 && !isRamen) continue;
      if (z > d * 0.5 - 0.81) continue;
      // 花池配石材压边、木片包面、两层低灌木和错落的时令花，均收在路缘内。
      box(x, 0.102, z, 0.903, 0.354, 1.641, '#736b5d');
      box(x, 0.291, z, 0.943, 0.079, 1.677, '#c2b6a2');
      box(x, 0.329, z, 0.836, 0.029, 1.573, '#584c41');
      for (let k = 0; k < 13; k++) box(x + s * 0.454, 0.107, z - 0.742 + k * 0.123, 0.036, 0.281, 0.106, '#aa7a55');
      for (let k = 0; k < 26; k++) {
        const dx = (k % 2 ? 1 : -1) * (0.103 + 0.105 * rng()),
          dz = -0.688 + Math.floor(k / 2) * 0.116;
        const h = 0.096 + rng() * 0.141;
        orb(
          x + dx,
          0.343 + h * 0.393,
          z + dz,
          0.155,
          h,
          0.127,
          ['#456b46', '#6f8842', '#6e9548', '#3c744d'][Math.floor(rng() * 4)],
        );
        if (k % 3 === 0)
          orb(
            x + dx,
            0.361 + h * 1.304,
            z + dz,
            0.045,
            0.036,
            0.044,
            [isRamen ? '#fac08f' : '#d495b7', '#fff4c1', '#fb9668'][(k % 5) % 3],
          );
      }
      if (j !== 0 && j !== 3) continue;
      trees.can(x, 1.114, z, 0.096, 1.97, '#685241', 0.673);
      for (let k = 0; k < 6; k++) {
        const a = k * 2.399,
          height = 2.02 + rng() * 0.751,
          dx = 0.341 * Math.cos(a),
          dz = 0.41 * Math.sin(a);
        trees.beam([x, 1.16, z], [x + dx, height, z + dz], 0.047, '#624f44');
        trees.orb(x + dx, height, z + dz, 0.437, 0.524, 0.434, ['#4a7347', '#6f9553', '#87a25a'][k % 3]);
        for (let a = 0; a < 5; a++) {
          const b = 2.4 * a + k,
            xx = x + dx + 0.324 * Math.cos(b),
            zz = z + dz + 0.29 * Math.sin(b);
          trees.orb(
            xx,
            height - 0.305 + rng() * 0.743,
            zz,
            0.183,
            0.246,
            0.207,
            ['#4c8244', '#6c995b', '#649050', '#8db860'][a % 4],
          );
        }
      }
    }
    trees.complete();
    root.traverse((node) => {
      node.castShadow = false;
    });
  }
  // 摄像机从近侧看向吧台时，只剖开相机这一侧的高树，保留下方整列花池。
  return (camera, target) => {
    const x = camera.position.x - target.x,
      y = camera.position.y - target.y;
    for (const { s, root } of crowns) root.visible = s * x < 0.478 * y;
  };
}
