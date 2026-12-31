import { loadLayer } from './white-art.js';
import { texture } from './status-material.js';
import { clamp, ease, tau, drawMagic, MAGIC_ORIGIN, SUMMON_TOP, SUMMON_WIDTH } from './status-magic.js';
import { ART_STYLES, normalizeArtStyle } from '../shared/art-styles.js';
import { DURATIONS } from '../shared/status-cycle.js';

export { SUMMON_TOP, SUMMON_WIDTH };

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
// 正常飞离仍由轨道控制。被打断时在当前层轻落、缩小，避免强跳到轨道终点。
export function drawAgent(c, a, e, exitProgress=0) {
  const { x, y, facing, i } = e;
  const s = e.s * (1 - .24*exitProgress);
  c.save();
  c.globalAlpha *= e.alpha;
  c.translate(x, y + 32*exitProgress);
  if (e.tilt) c.rotate(e.tilt);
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
  { back, portrait, width = 260, room = SUMMON_TOP, still = false, strength = 1, exitProgress = 0 } = {},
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
    ctx.setTransform(factor, 0, 0, factor, (SUMMON_WIDTH - 1000) / 2 * factor, MAGIC_ORIGIN * factor);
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
    if (compact === 1) return drawAgent(ctx, art, e, exitProgress);
    drawAgent(ctx, art, { ...e, y: e.y * (0.76 + 0.24 * compact), s: e.s * (0.83 + 0.17 * compact) }, exitProgress);
  }
  for (const e of agents) if (e.hiddenByHead) agent(rear, e);
  if (portrait) c.drawImage(portrait, 0, SUMMON_TOP - MAGIC_ORIGIN, 1000, 889);
  c.save();
  c.translate(0,32*exitProgress);
  drawMagic(c, art, t, width);
  c.restore();
  for (const e of agents) if (!e.hiddenByHead) agent(c, e);
  if (back) rear.restore();
  c.restore();
}
