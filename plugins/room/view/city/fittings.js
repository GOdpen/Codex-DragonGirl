import * as T from '../vendor/three.module.min.js';
import { texture, batchDetails } from '../materials.js';
import { pottery, curve } from '../craft.js';

// 背墙导览、菜单和设备说明板按自己的版面排印，近看有分类、分隔线与价签。
export function board(c, parent, x, y, z, w, h, title, rows, bg = '#203831', fg = '#f9eccf', yaw = 0, mark = '') {
  const g = c.group(parent, x, y, z, yaw);
  c.box(g, 0, 0, 0, w + 0.097, h + 0.094, 0.089, c.darkWood, 0.027);
  c.box(g, 0, 0, 0.024, w + 0.048, h + 0.042, 0.053, c.brass, 0.012);
  // 灯箱表面按木框内沿预留边距。
  c.sign(
    g,
    0,
    0,
    0.053,
    w,
    h,
    title,
    fg,
    bg,
    false,
    // 在面板的可用区域绘制各行文字与边饰。
    (p, W, H) => {
      p.fillStyle = bg;
      p.fillRect(0, 0, W, H);
      p.strokeStyle = fg + '79';
      p.lineWidth = 1.787;
      p.strokeRect(7, 7, W - 14, H - 14);
      p.fillStyle = fg;
      p.textBaseline = 'middle';
      p.textAlign = 'left';
      p.font = '700 ' + Math.floor(H * 0.149) + 'px sans-serif';
      p.fillText(title, W * 0.071, H * 0.178, W * 0.67);
      p.font = '500 ' + Math.floor(H * 0.066) + 'px sans-serif';
      p.textAlign = 'right';
      p.fillText(mark, W * 0.931, H * 0.197, W * 0.22);
      p.fillRect(W * 0.064, H * 0.302, W * 0.868, 1.6);
      const dy = (H * 0.588) / rows.length;
      for (const [i, line] of rows.entries()) {
        const [name, price] = line.split('/'),
          yy = H * 0.334 + dy * (i + 0.5);
        p.font = '600 ' + Math.round(dy * 0.676) + 'px sans-serif';
        p.textAlign = 'left';
        p.fillText(name, W * 0.075, yy, W * 0.637);
        if (!price) continue;
        p.textAlign = 'right';
        p.fillText(price, W * 0.927, yy, W * 0.214);
        const start = Math.min(W * 0.689, p.measureText(name).width + W * 0.113);
        for (let k = start; k < W * 0.707; k += 6) p.fillRect(k, yy + dy * 0.14, 2, 1.5);
      }
    },
    true,
  );
  return g;
}

// 小屏幕只在内容变化时上传贴图，保持关闭场景后没有后台定时器。
export function ticker(c, x, y, z, w, h, frames, bg = '#193548', fg = '#ffcd6a', yaw = 0, seconds = 2.33) {
  const g = c.group(c.live, x, y, z, yaw);
  const map = texture(512, Math.round((512 * h) / w), () => {});
  map.generateMipmaps = false;
  map.minFilter = T.LinearFilter;
  const p = map.image.getContext('2d');
  const tex = new T.MeshBasicMaterial({ map });
  const screen = c.kit.mesh(g, new T.PlaneGeometry(w, h), tex, 0, 0, 0.063);
  c.box(c.group(c.fixed, x, y, z, yaw), 0, 0, 0, w + 0.09, h + 0.078, 0.101, c.ink, 0.026);
  let last = -1;
  // 只在轮到下一条时重新绘制画面。
  c.animate((t) => {
    const k = Math.floor(t / seconds) % frames.length;
    if (last === k) return;
    const { width, height } = map.image;
    p.fillStyle = bg;
    p.fillRect(0, 0, width, height);
    p.textAlign = 'center';
    p.textBaseline = 'middle';
    p.fillStyle = fg;
    p.font = '600 ' + Math.floor(height * 0.645) + 'px monospace';
    p.fillText(frames[k], width * 0.5, height * 0.521, width - 0.1 * width);
    map.needsUpdate = true;
    last = k;
  });
  return screen;
}

// 收银机的客显、钱箱、读码器、小票纸和键盘都固定在柜面高度。
export function till(c, parent, x, y, z, accent = c.venue.color, yaw = 0) {
  const { box, group, sign, steel, ink, cream } = c,
    g = group(parent, x, y, z, yaw);
  box(g, 0, 0.056, 0, 0.48, 0.112, 0.312, ink, 0.016);
  box(g, 0, 0.057, 0.157, 0.409, 0.039, 0.012, steel);
  box(g, 0, 0.226, 0, 0.096, 0.273, 0.104, ink);
  const screen = group(g, 0, 0.391, 0);
  screen.rotation.x = -0.213;
  box(screen, 0, 0, 0, 0.447, 0.302, 0.054, ink, 0.018);
  sign(screen, 0, 0, 0.03, 0.408, 0.258, '欢迎光临', '#fff9df', accent, false, null, true);
  const pos = group(screen, 0, 0, -0.03, Math.PI);
  sign(pos, 0, 0, 0, 0.409, 0.248, '收银台', cream, '#254759', false, null, true);
  box(g, 0.372, 0.096, 0, 0.179, 0.191, 0.271, ink, 0.028);
  box(g, 0.372, 0.184, 0.051, 0.133, 0.071, 0.009, cream).rotation.x = 0.341;
  for (let j = 0; j < 3; j++)
    for (let k = 0; k < 8; k++)
      box(g, (k - 3.5) * 0.044, 0.131, -0.12 + j * 0.038, 0.038, 0.019, 0.033, k === 7 ? accent : steel, 0.003);
  return g;
}

// 束腰瓷杯使用带内壁的旋转截面，液面低于杯沿，曲线杯耳与杯壁两端相接。
export function cup(c, parent, x, y, z, color = c.ceramic, coffee = true, size = 1) {
  const { group, tube, ring, brass } = c,
    g = group(parent, x, y, z);
  g.scale.setScalar(size);
  tube(g, 0, 0.016, 0, 0.148, 0.03, c.ceramic, 0.116, 36);
  pottery(
    c.kit,
    g,
    0,
    0.029,
    0,
    [
      [0.001, 0],
      [0.061, 0],
      [0.078, 0.016],
      [0.102, 0.124],
      [0.099, 0.137],
      [0.089, 0.136],
      [0.073, 0.039],
      [0.001, 0.036],
    ],
    color,
    24,
  );
  curve(
    c.kit,
    g,
    [
      [0.083, 0.153, 0],
      [0.149, 0.157, 0],
      [0.153, 0.087, 0],
      [0.076, 0.067, 0],
    ],
    0.011,
    color,
  );
  tube(g, 0, 0.15, 0, 0.088, 0.004, coffee ? '#69341e' : '#c18431');
  if (coffee) {
    for (let i = -2; i <= 2; i++)
      c.orb(g, 0.018 * i, 0.154, 0, 0.011, 0.002, 0.05 - 0.008 * Math.abs(i), '#f5d4a1');
    ring(g, 0, 0.153, 0, 0.075, 0.004, '#d1a167');
  }
  return g;
}

// 杯口上方的热气和喷嘴水雾分层上升或下落。每张雾片在生命周期两端淡出。
export function mist(c, x, y, z, size = 1, down = false) {
  // 雾滴共用透明边缘，避免方形光斑。
  c.vapor ??= texture(64, 64, (g) => {
    const grad = g.createRadialGradient(32, 32, 1, 32, 32, 32);
    grad.addColorStop(0, '#ffffffff');
    grad.addColorStop(0.43, '#f7fcffd6');
    grad.addColorStop(1, '#ffffff00');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  });
  for (let j = 0; j < 12; j++) {
    const mat = new T.SpriteMaterial({ map: c.vapor, transparent: true, depthWrite: false });
    const cloud = new T.Sprite(mat);
    c.live.add(cloud);
    // 每一缕错开起始时间，喷雾向下，热汽向上。
    c.animate((t) => {
      const u = (t * (0.423 + (j % 3) * 0.084) + j * 0.241) % 1;
      const radius = (0.066 + 0.258 * u) * size;
      const spread = (down ? 0.476 : 0.109) * size;
      cloud.scale.set(radius, radius * (down ? 0.774 : 1.634), 1);
      cloud.position.set(
        x + Math.cos(j * 5.7 + t) * u * spread,
        y + (down ? -1 : 1) * u * size * 0.722,
        z + Math.sin(j * 2.3 + t) * u * spread,
      );
      mat.opacity = Math.sin(u * Math.PI) * 0.267 * (down ? Math.max(0, Math.sin(t * 1.166)) : 1);
    });
  }
}

// 旋转扇叶与固定的外圈、电机轴、通风网独立，避免透过罩壳。
export function blower(c, x, y, z, r, angle = 0, tint = '#8bcdda', horizontal = false) {
  const frame = c.group(c.fixed, x, y, z, angle),
    turn = c.group(c.live, x, y, z, angle);
  if (horizontal) {
    frame.rotation.x = turn.rotation.x = Math.PI / 2;
  }
  const blades = c.group(turn);
  c.ring(frame, 0, 0, 0, r, r * 0.064, c.steel, false);
  c.frontDisk(frame, 0, 0, -0.039, r * 0.98, 0.032, c.ink);
  c.frontDisk(frame, 0, 0, 0.055, r * 0.178, 0.109, c.steel);
  for (let j = 0; j < 7; j++) {
    const g = c.group(blades);
    g.rotation.z = (j * Math.PI * 2) / 7;
    c.orb(g, 0, r * 0.534, 0.017, r * 0.154, r * 0.369, r * 0.033, tint).rotation.z = 0.354;
  }
  if (!horizontal)
    for (let i = 0; i < 6; i++) {
      const hoop = c.group(frame);
      hoop.rotation.z = (i * Math.PI) / 6;
      c.box(hoop, 0, 0, 0.071, 0.009, 2 * r, 0.011, c.stainless);
    }
  batchDetails(blades);
  // 按装置用途分别控制散热叶片与顶扇速度。
  c.animate((t) => {
    blades.rotation.z = t * (horizontal ? 1.718 : 4.36);
  });
  return frame;
}

// 一排木椅、皮面圆凳或带靠背的咖啡座椅。
export function stool(c, parent, x, z, yaw = 0, shade = c.venue.color, high = false, back = false) {
  const y = high ? 0.746 : 0.448,
    g = c.group(parent, x, 0, z, yaw);
  const { tube, rod, ring, wood, brass, box } = c;
  tube(g, 0, y, 0, 0.239, 0.099, shade, 0.25, 32);
  ring(g, 0, y - 0.036, 0, 0.245, 0.009, brass);
  for (const s of [-1, 1])
    for (const k of [-1, 1])
      rod(g, [s * 0.188, 0.017, k * 0.185], [s * 0.138, y - 0.048, k * 0.133], 0.021, wood, 0.028);
  if (high) ring(g, 0, 0.263, 0, 0.227, 0.014, brass);
  if (back) {
    for (const s of [-1, 1]) rod(g, [s * 0.131, y - 0.049, -0.156], [s * 0.183, y + 0.364, -0.242], 0.016, wood);
    box(g, 0, y + 0.32, -0.22, 0.471, 0.183, 0.065, shade, 0.033).rotation.x = -0.174;
  }
  c.shade(g, 0, 0.007, 0, 0.722, 0.673, 0.41);
}

// 靠窗小桌与叉匙，用独立造型保留桌面摆件比例。
export function bistro(c, x, z, r = 0.58, mat = c.wood) {
  const g = c.group(c.fixed, x, 0, z);
  c.tube(g, 0, 0.047, 0, 0.301, 0.073, c.ink, 0.331, 40);
  c.tube(g, 0, 0.389, 0, 0.066, 0.718, c.brass, 0.069);
  c.tube(g, 0, 0.744, 0, r, 0.067, mat, r - 0.008, 48);
  c.ring(g, 0, 0.752, 0, r, 0.009, c.brass);
  c.shade(g, 0, 0.006, 0, 1.473, 1.473, 0.481);
  return g;
}
