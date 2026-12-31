// ChatGPT 螺旋标志取自 Simple Icons 13.0.0 的 openai.svg，商标归 OpenAI 所有。
// https://github.com/simple-icons/simple-icons/blob/13.0.0/icons/openai.svg
let blossom;
// 首次访问时创建共享螺旋标志路径。
export function spiralMark() {
  return blossom ??= new Path2D('M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z');
}

// 以 1000 为角色宽度，额外的透明边缘容纳光环和分身转向。
export const SUMMON_TOP = 141;
export const SUMMON_WIDTH = 1120;
export const MAGIC_ORIGIN = 50;
export const tau = Math.PI * 2;
// 把动作进度限制在有效区间。
export const clamp = value => Math.min(1, Math.max(0, value));
// 在动作两端平滑加减速，避免转向、退场突然跳变。
export function ease(x) {
  const u = clamp(x);
  return u * u * (3 - 2 * u);
}

// 星点局部发光，不对整张法阵做模糊处理。
export function orb(c, x, y, r, style) {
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
// 六种笔触分别控制光环和星屑色。
export const tone = [
  ['#a48aff', '#fff2ce'],
  ['#cd99c3', '#fff6dd'],
  ['#b788da', '#fff5df'],
  ['#d7a3e9', '#ffeae3'],
  ['#c998d1', '#fff3e3'],
  ['#ffcb85', '#fff8bc'],
];
// 复用四角星的轮廓，每帧仅调整位置与大小。
let star;
// 缓存星芒轮廓，避免绘制时反复创建路径。
const starPath = () => star ??= new Path2D('M0 -1 Q.12 -.14 1 0 Q.12 .14 0 1 Q-.12 .14 -1 0 Q-.12 -.14 0 -1');
// 围绕星心缩放并旋转四角星。
export function sparkle(c, x, y, r, col) {
  if (r <= 0.1) return;
  c.save();
  c.translate(x, y);
  c.scale(r, r);
  c.fillStyle = col;
  c.fill(starPath());
  c.restore();
}
// 复用笔记本螺旋结，星环由独立矢量弧段和符文组成，中心留空。
let glyphs;
// 为指定序号生成并复用符文轮廓。
export function glyph(index) {
  glyphs ??= [
  'M-10 -12L0 12L10 -12M0 -2V-16',
  'M0 -16V16 M-10 2L0 -10L10 2',
  'M-9 -9L9 9M-9 9L9 -9M0 -16V16',
  'M0 14V-14L11 -4L0 4L-10 -5',
  'M-9 -12V11L9 -11V12',
  'M-11 2L0 -13L11 2L0 13Z',
  ].map(d => new Path2D(d));
  return glyphs[index % glyphs.length];
}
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
  // 把平面坐标投影到法阵椭圆上。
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
    p.addPath(glyph(i), m);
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
    orb(c, x, y, 33 * scale, color);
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

// 召唤与上下文压缩共用投影、亮点、光束和浮动星屑。
export function drawMagic(c, art, t, width) {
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
}
