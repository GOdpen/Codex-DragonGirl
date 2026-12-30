import { loadLayer } from './white-art.js';
import { texture } from './status-material.js';
import { spiralMark } from './status-art.js';
import { ART_STYLES, normalizeArtStyle } from '../shared/art-styles.js';
import { DURATIONS } from '../shared/status-cycle.js';

// 以 1000 为角色宽度，额外的透明边缘容纳光环和分身转向。
export const SUMMON_TOP = 141;
export const SUMMON_WIDTH = 1120;
const tau = Math.PI * 2;
// 将入场与退场的时间比例限制在有效区间。
const clamp = value => Math.min(1, Math.max(0, value));
// 在动作两端平滑加减速，避免转向、退场突然跳变。
function ease(x) {
  const u = clamp(x);
  return u * u * (3 - 2 * u);
}

// 只在需要召唤时解码，预览与桌宠分别保留最近一种画风的处理结果。
let sheet, cached;
// 相同画风共用加载请求，失败后允许下一次召唤重新解码。
export function summonArt(requested) {
  const style = normalizeArtStyle(requested);
  if (cached?.style === style) return cached.promise;
  sheet ??= loadLayer(
    new URL('../../assets/characters/codex-dragon-girl-summon.png', import.meta.url),
    2172,
    724,
  ).catch(error => {
    sheet = null;
    throw error;
  });
  const i = ART_STYLES.indexOf(style);
  const promise = sheet
    .then(image => ({ sheet: sprites(image, style, i), i }))
    .catch(error => {
      if (cached?.promise === promise) cached = null;
      throw error;
    });
  cached = { style, promise };
  return promise;
}

// 六种笔触分别控制光环和星屑色。
const tone = [
  ['#a48aff', '#fff2ce'],
  ['#cd99c3', '#fff6dd'],
  ['#b788da', '#fff5df'],
  ['#d7a3e9', '#ffeae3'],
  ['#c998d1', '#fff3e3'],
  ['#ffcb85', '#fff8bc'],
];
// 复用四角星的轮廓，每帧仅调整位置与大小。
const star = new Path2D('M0 -1 Q.12 -.14 1 0 Q.12 .14 0 1 Q-.12 .14 -1 0 Q-.12 -.14 0 -1');
// 以星心为原点缩放，绘制后恢复法阵的坐标系。
function sparkle(c, x, y, r, col) {
  if (r <= 0.1) return;
  c.save();
  c.translate(x, y);
  c.scale(r, r);
  c.fillStyle = col;
  c.fill(star);
  c.restore();
}
// 复用笔记本螺旋结，星环由独立矢量弧段和符文组成，中心留空。
const glyphs = [
  'M-10 -12L0 12L10 -12M0 -2V-16',
  'M0 -16V16 M-10 2L0 -10L10 2',
  'M-9 -9L9 9M-9 9L9 -9M0 -16V16',
  'M0 14V-14L11 -4L0 4L-10 -5',
  'M-9 -12V11L9 -11V12',
  'M-11 2L0 -13L11 2L0 13Z',
].map(d => new Path2D(d));
// 在法阵平面中排列，再投影到屏幕。笔画始终按显示像素计宽，避免顶部符文压成细雾。
function magic(c, a, t, opacity, width) {
  const [color, gold] = tone[a.i];
  const open = ease(t / 0.68),
    close = ease((t - 2.48) / 0.62);
  const tilt = 0.247;
  const k = 1.56 * (0.1 + 0.9 * open) * (1 - 0.94 * close);
  const cx = 500,
    cy = 108;
  const scale = Math.min(1, k / 1.35);
  const unit = 1000 / (width || 260);
  const flare = 0.52 + 0.48 * Math.sin(t * 6);
  c.save();
  c.globalAlpha *= opacity;
  c.translate(cx, cy);
  // 将平面坐标映射到压扁的椭圆环上。
  const point = (x, y) => [k * x, k * y * tilt];
  // 外圈补暗色底线，在浅色发丝上也能辨认。
  function line(p, w, fill, outline = false) {
    if (outline) {
      c.strokeStyle = '#472b88';
      c.lineWidth = w + 2.6 * scale;
      c.stroke(p);
    }
    c.strokeStyle = fill;
    c.lineWidth = w;
    c.stroke(p);
  }
  // 星点局部发光，不对整张法阵做模糊处理。
  function orb(x, y, r, style) {
    c.save();
    c.translate(x, y);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, style + 'a0');
    g.addColorStop(0.42, style + '43');
    g.addColorStop(1, style + '00');
    c.fillStyle = g;
    c.fillRect(-r, -r, r * 2, r * 2);
    c.restore();
  }
  // 投影后的圆弧仍然在同一阵面内。
  function ellipse(r, start = 0, end = tau) {
    const p = new Path2D();
    p.ellipse(0, 0, k * r, k * r * tilt, 0, start, end);
    return p;
  }
  // 正多边形先旋转再投影，保持各顶点与圆环对齐。
  function poly(n, r, rot) {
    const p = new Path2D();
    for (let i = 0; i < n; i++) {
      const u = (i * tau) / n + rot;
      p.lineTo(...point(r * Math.cos(u), r * Math.sin(u)));
    }
    p.closePath();
    return p;
  }
  const major = Math.min(6, Math.max(3.3, unit * 1.2)) * scale;
  const fine = Math.min(5, Math.max(2.35, unit * 0.83)) * scale;
  c.save();
  c.scale(1, tilt);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, k * 364);
  g.addColorStop(0, '#432584ad');
  g.addColorStop(0.67, '#4e35a267');
  g.addColorStop(0.71, '#49297eb4');
  g.addColorStop(0.89, '#51309bbf');
  g.addColorStop(0.93, '#7948f947');
  g.addColorStop(1, '#7842f000');
  c.fillStyle = g;
  c.fillRect(-k * 369, -k * 369, k * 738, k * 738);
  c.restore();
  const sweep = Math.min(tau, tau * ease(t / 0.63));
  // 主环从对面的两个光点同时展开，虚环和符文逆向流动。
  for (const sign of [0, Math.PI]) {
    const a0 = t * 0.39 + sign;
    line(ellipse(318, a0, a0 + sweep / 2), major, '#f7ecff', true);
    if (open < 1 || close > 0)
      sparkle(c, ...point(318 * Math.cos(a0 + sweep / 2), 318 * Math.sin(a0 + sweep / 2)), 26 * scale, '#ffffff');
  }
  line(ellipse(240), fine, '#cfb3ff');
  for (let i = 0; i < 6; i++) {
    const u = (i * tau) / 6 + t * 0.36;
    line(ellipse(340, u + 0.08, u + 0.94), fine, '#c39aff', true);
    line(ellipse(340, u + 0.08, u + 0.31), major, '#fffaff');
  }
  const turn = t * 0.49;
  for (const d of [0, Math.PI]) line(poly(3, 231, turn + d), fine, '#decdff');
  const disk = ellipse(131);
  c.fillStyle = '#5433a9';
  c.fill(disk);
  line(disk, fine, '#d8c5ff');
  // 外圈采用少量较大的独立符号，在小窗口也能区分笔画。
  const glyphCount = width < 190 ? 12 : 24;
  for (let i = 0; i < glyphCount; i++) {
    const u = (tau * i) / glyphCount - t * 0.3;
    const p = new Path2D(),
      v = Math.sin(u),
      h = Math.cos(u);
    const [x, y] = point(279 * h, 279 * v);
    const m = new DOMMatrix([-k * v * 1.45, k * h * tilt * 1.45, -k * h * 1.72, -k * v * tilt * 1.72, x, y]);
    p.addPath(glyphs[i % 6], m);
    line(p, fine, i % 3 === 0 ? gold : '#f7ecff');
  }
  // 徽记与圆环用完全相同的投影比，留出深色负空间。
  c.save();
  c.scale(9.35 * k, 9.35 * k * tilt);
  c.translate(-12, -12);
  c.fillStyle = '#fffaff';
  c.fill(spiralMark());
  c.restore();
  for (let i = 0; i < 6; i++) {
    const u = (i * tau) / 6 + t * 0.36,
      x = Math.cos(u) * 317 * k,
      y = Math.sin(u) * 317 * k * tilt,
      r = (13 + 5 * Math.sin(i * 5 + 4 * t)) * scale;
    orb(x, y, 33 * scale, color);
    sparkle(c, x, y, r * 1.52, color);
    sparkle(c, x, y, r, gold);
  }
  // 光轨局限在阵面下方，三束各自跟随一个落下的分身。
  for (let i = 0; i < 3; i++) {
    const age = t - 0.68 - i * 0.35;
    if (age < 0 || age > 1.08) continue;
    const x = (i - 1) * 201,
      pulse = Math.sin((Math.PI * age) / 1.08);
    c.save();
    c.globalAlpha *= pulse;
    const rays = c.createLinearGradient(0, 14, 0, 195);
    rays.addColorStop(0, color + 'aa');
    rays.addColorStop(1, color + '00');
    c.fillStyle = rays;
    c.beginPath();
    c.moveTo(x - 10, 28);
    c.lineTo(x + 10, 28);
    c.lineTo(x + 76, 191);
    c.lineTo(x - 76, 191);
    c.closePath();
    c.fill();
    sparkle(c, x, 38, 26 * flare, '#ffffff');
    c.restore();
  }
  c.restore();
}
// 对同一套透明立绘复用项目的材质纹理，避免切换时动作和对位漂移。
function sprites(sheet, style, i) {
  if (!i) return sheet;
  const work = document.createElement('canvas');
  work.width = sheet.width;
  work.height = sheet.height;
  const c = work.getContext('2d');
  c.filter = [
    'none',
    'sepia(.21) saturate(.72)',
    'sepia(.15) saturate(.74)',
    'saturate(.56) blur(2.7px)',
    'sepia(.18) saturate(.59)',
    'saturate(1.2)',
  ][i];
  c.drawImage(sheet, 0, 0);
  c.filter = 'none';
  c.globalCompositeOperation = 'source-atop';
  c.globalAlpha = [0, 0.6, 0.35, 0.64, 0.56, 0.48][i];
  c.fillStyle = c.createPattern(texture(style), 'repeat');
  c.fillRect(0, 0, work.width, work.height);
  c.globalCompositeOperation = 'lighten';
  const line = c.createLinearGradient(0, 0, 0, 700);
  if (style === 'enamel') {
    const metal = ['#845124', '#ffe9a6', '#8e542a', '#f2bb60', '#935628', '#ffdc8a', '#794316'];
    metal.forEach((v, k) => line.addColorStop(k / (metal.length - 1), v));
  } else {
    for (const k of [0, 1]) line.addColorStop(k, ['', '#674960', '#573e50', '#89647f', '#725774'][i]);
  }
  c.globalAlpha = i === 5 ? 0.82 : 0.65;
  c.fillStyle = line;
  c.fillRect(0, 0, work.width, work.height);
  c.globalAlpha = 1;
  c.globalCompositeOperation = 'destination-in';
  c.drawImage(sheet, 0, 0);
  return work;
}

// 延长盘旋段，入场、收阵和逐只退场仍保持原来的速度。
const duration = DURATIONS.summon,
  orbitStart = 2.86,
  exitStart = duration / 1000 - 1.62;
// 分别计算三只分身的位置、前后层次和进出场透明度。
function orbit(i, t) {
  const start = 0.68 + i * 0.35,
    age = t - start;
  const enter = clamp(age / 1.08),
    exit = clamp((t - (exitStart + i * 0.4)) / 0.82);
  const p = clamp((t - orbitStart) / (exitStart - orbitStart)),
    phase = tau * (p - (0.12 * Math.sin(p * tau)) / tau);
  // 记笔记的分身在最后一个左侧弯道直接离场，避免刚转入后排又立刻折返。
  const peel = i === 0 ? ease((phase - 1.52 * Math.PI) / (0.3 * Math.PI)) : 0;
  const angle = [(-5 * Math.PI) / 6, Math.PI / 2, -Math.PI / 6][i] + phase;
  const depth = Math.sin(angle) * (1 - peel) + 0.26 * peel;
  const drift = 10 * Math.sin(age * 3.1 + i * 2);
  const h = 1 - Math.pow(1 - enter, 2.4);
  const side = i - 1;
  const around = ease((t - 3.07) / 0.7);
  const edge = Math.cos(angle);
  // 中段只略微放宽，在两端多留出半个分身的位置，侧身翻转时避开龙角。
  const radius = 305 + 86 * edge ** 4;
  const release = i === 2 ? ease((t - 9.46) / 1.18) : peel;
  const outside = 1 - around * (1 - release);
  const orbitX = edge * radius * (1 - outside) + side * 425 * outside;
  const x = 500 + side * 187 * (1 - h) + orbitX * h + (side ? side * 71 * ease(exit) : -104 * ease(exit ** 3));
  const lift = side ? ease((t - 2.6) / 0.45) * (1 - around) * 54 : 0;
  const orbitY =
    237 +
    depth * 90 +
    18 * ease((-depth - 0.83) / 0.16) +
    around * (10 * (1 - depth) - 32 * (1 - depth * depth) - 65 * edge ** 6) -
    lift;
  const y = 89 * (1 - h) + h * (orbitY * (1 - release) + 151 * release + drift) - ease(exit) * (side ? 62 : 280);
  // 前后层只在轨道最外侧切换。后排退场一直从角后飞出，不提前揭开遮挡。
  const hiddenByHead = t >= 3.05 && depth < 0 ? 1 : 0;
  const facing = depth < 0 ? 1 : -1;
  return {
    i,
    x,
    y,
    facing,
    depth,
    hiddenByHead,
    s: (0.36 + 0.038 * depth) * (0.28 + 0.72 * ease(enter)) * (1 - 0.62 * ease(exit)),
    alpha: ease(enter * 2) * (1 - ease(exit)),
  };
}
// 三只分身的间距不等。取图边界落在透明间隙中，裁掉的留白不改变飞行锚点。
const spriteBounds = [
  [12, 674],
  [692, 1398],
  [1407, 2113],
];
// 仅取当前分身在图集中的部分，避免把相邻角色一起画出。
function drawHelper(c, sheet, i) {
  const [left, right] = spriteBounds[i];
  c.drawImage(sheet, left, 0, right - left, sheet.height, -353, -362, right - left, 724);
}
// 远处先画、近处后画。转向发生在本体之外，不用额外的裁剪蒙版。
function drawAgent(c, a, e) {
  const { x, y, facing, i, s } = e;
  c.save();
  c.globalAlpha *= e.alpha;
  c.translate(x, y);
  c.scale(facing * s * (0.48 + 0.52 * ease(Math.abs(e.depth) * 4)), s);
  c.shadowColor = ['#47365ca8', '#844d7899', '#493554aa', '#684373cc', '#764775cc', '#82511fa6'][a.i];
  c.shadowBlur = c.canvas.width * 0.005;
  c.shadowOffsetY = c.canvas.width * 0.002;
  drawHelper(c, a.sheet, i);
  c.restore();
}
// 原生窗口使用前后两张透明画布，中间保持真实龙娘的眨眼、换装与额度阴影。
// 设置预览则在两组分身之间直接合成当前立绘。贴近屏幕上沿时只压低特效。
export function paintSummon(
  canvas,
  art,
  elapsed,
  { back, portrait, width = 260, room = SUMMON_TOP, still = false, strength = 1 } = {},
) {
  const t = still ? 2.46 : (clamp(elapsed / duration) * duration) / 1000;
  const agents = [0, 1, 2]
    .map(i => orbit(i, t))
    .filter(e => e.alpha > 0)
    .sort((a, b) => a.depth - b.depth);
  const factor = canvas.width / SUMMON_WIDTH;
  // 保存原画布状态，复用预览画布时不要让采样质量和透明度影响下一项。
  function prepare(target) {
    const ctx = target.getContext('2d');
    ctx.save();
    ctx.resetTransform();
    ctx.clearRect(0, 0, target.width, target.height);
    ctx.setTransform(factor, 0, 0, factor, 60 * factor, 50 * factor);
    ctx.imageSmoothingQuality = 'high';
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.globalAlpha = strength;
    return ctx;
  }
  const c = prepare(canvas);
  const rear = back ? prepare(back) : c;
  const compact = clamp(room / SUMMON_TOP);
  // 靠近屏幕上沿时压缩飞行范围，让分身避开眼睛。
  function agent(ctx, e) {
    if (compact === 1) return drawAgent(ctx, art, e);
    drawAgent(ctx, art, { ...e, y: e.y * (0.76 + 0.24 * compact), s: e.s * (0.83 + 0.17 * compact) });
  }
  for (const e of agents) if (e.hiddenByHead) agent(rear, e);
  if (portrait) c.drawImage(portrait, 0, 91, 1000, 889);
  const opacity = ease(t / 0.39) * (1 - ease((t - 2.6) / 0.5));
  if (opacity > 0) magic(c, art, t, opacity, width);
  const [color, gold] = tone[art.i];
  if (t < 3.36)
    for (let i = 0; i < 20; i++) {
      const k = (t * 0.64 + 0.618 * i) % 1;
      const r = (7 + 4 * (i % 3)) * Math.sin(k * Math.PI) * ease(t / 0.59) * (1 - ease((t - 1.88) / 1.48));
      const x = 43 + ((i * 211) % 920),
        y = 62 + ((i * 157) % 356) - 45 * k;
      sparkle(c, x, y, r, color);
      sparkle(c, x, y, r * 0.57, gold);
    }
  for (const e of agents) if (!e.hiddenByHead) agent(c, e);
  if (back) rear.restore();
  c.restore();
}
