import * as T from '../vendor/three.module.min.js';
import { hero } from './roster.js';

// 浮签统一按 CSS 像素计算，地名、角色和右侧镜头工具使用同一坐标系。
const gap = 4,
  half = 10;
// 以当前视口的安全边距为限，避免姓名和连接线跑出画面。
const limit = (x, a, b) => Math.min(b, Math.max(a, x));

// 在一排可用位置中找离头顶最近的空隙。只检查本行相交的矩形，保持行走时的位置连续。
function emptySpot(row, center, extent, width, rects) {
  const left = extent + gap,
    right = width - left;
  if (right < left) return null;
  let a = limit(center, left, right),
    b = a;
  const blocks = [];
  for (const r of rects) {
    if (row - half >= r.bottom + gap || row + half <= r.top - gap) continue;
    blocks.push([Math.floor(r.left - extent - gap), Math.ceil(r.right + extent + gap)]);
  }
  blocks.sort((p, q) => p[0] - q[0]);
  for (const [x, y] of blocks) if (b > x && b < y) b = y;
  for (let i = blocks.length - 1; i >= 0; i--) {
    const [x, y] = blocks[i];
    if (a > x && a < y) a = x;
  }
  if (a < left) return b <= right ? b : null;
  if (b > right) return a;
  return center - a <= b - center ? a : b;
}

// 同行者和独自散步的邻居都保留原名，拥挤时排到角色两侧或脚下，再向外寻找空行。
export function placeNames(people, { width, height, reserved }, priorityId) {
  const blocked = reserved.slice();
  for (const p of people)
    blocked.push({ left: p.x - p.radius, right: p.x + p.radius, top: p.head, bottom: p.foot });
  const placements = [];
  const min = half + gap,
    max = height - min;
  // 先预留互动气泡的正上方。姓名优先排到脚下，避开搭在角色头顶的提示点和姓名连接线。
  const rank = (p) => p.id === priorityId ? 2 : p.id === hero ? 1 : 0;
  for (const p of people) if (p.mood && p.id === priorityId)
    blocked.push({ left: p.x - 25, right: p.x + 25, top: p.head - 57, bottom: p.head });
  for (const p of people.slice().sort((a, b) => rank(b) - rank(a))) {
    const w = Math.ceil(p.width / 2);
    let best = null;
    // 常规位置尽量留在头顶，位移较大时让到下排，并给前一帧的方向少量优先级。
    function offer(row, edge) {
      const y = limit(Math.round(row), min, max);
      const x = emptySpot(y, p.x, w, width, blocked);
      if (x == null) return;
      const dy = edge === 'top' ? p.head - y : y - p.foot;
      const dx = x - p.x;
      const cost =
        Math.abs(dx) * 0.93 +
        Math.abs(dy - half - gap) * 1.34 +
        (edge === 'top' ? (p.mood ? 48 : 0) : 16) +
        (p.edge && p.edge !== edge ? 8 : 0);
      if (!best || cost < best.cost) best = { p, x, y, edge, cost };
    }
    for (let row = 0; row <= Math.ceil(height / 24); row++) {
      const distance = half + gap + 1 + row * (2 * half + gap + 1);
      offer(p.head - distance, 'top');
      offer(p.foot + distance, 'bottom');
      if (best && best.cost < (row + 1) * 30) break;
      if (p.foot + distance >= max && p.head - distance <= min) break;
    }
    // 兼容特别矮的视口及靠近按钮的特大近景。
    if (!best)
      for (const box of blocked) {
        offer(box.top - gap - half - 1, 'top');
        offer(box.bottom + gap + half + 1, 'bottom');
      }
    if (!best) continue;
    const { x, y } = best;
    blocked.push({ left: x - w, right: x + w, top: y - half, bottom: y + half });
    placements.push(best);
  }
  return placements;
}

// 复用原来的姓名节点和三维向量。缩放时分别投影头和脚，俯视时也为头发和角留出余量。
export function nameplates() {
  const screen = new T.Vector3();
  // 仅在值发生变化时更新文字坐标，静止人物不会每帧使布局失效。
  function mark(label, x, y, dx, dy) {
    const prev = label.lastPosition;
    if (prev && prev.x === x && prev.y === y && prev.dx === dx && prev.dy === dy) return;
    label.lastPosition = { x, y, dx, dy };
    label.style.transform = 'translate(' + x + 'px,' + y + 'px) translate(-50%,-50%)';
    const from = limit(dx, -label.pinWidth / 2 + 6, label.pinWidth / 2 - 6);
    const rise = dy >= 0 ? 8 : -8;
    const vx = dx - from,
      vy = dy - rise;
    label.style.setProperty('--start', from + 'px');
    label.style.setProperty('--rise', rise + 'px');
    label.style.setProperty('--length', Math.max(0, Math.hypot(vx, vy) - 1).toFixed(1) + 'px');
    label.style.setProperty('--turn', Math.atan2(vy, vx).toFixed(3) + 'rad');
  }
  // 只对投影进入可见区域的角色显示名称，离开画面即清掉旧坐标上的浮签。
  function draw(pins, camera, space, scale, priorityId) {
    if (!space) return;
    const { width, height } = space;
    const visible = [];
    for (const p of pins) {
      const { label, pos, base } = p;
      p.body = p.anchor = null;
      screen.set(pos.x, base, pos.z).project(camera);
      const foot = (1 - screen.y) * 0.5 * height;
      if (p.rig) {
        p.rig.bones.Head.getWorldPosition(screen);
        screen.y += 0.173 * scale;
      } else screen.set(pos.x, base + 1.36 * scale, pos.z);
      screen.applyMatrix4(camera.matrixWorldInverse);
      const pixels = (height * 0.5 * camera.projectionMatrix.elements[5] * scale) / Math.max(0.01, -screen.z);
      screen.applyMatrix4(camera.projectionMatrix);
      const head = (1 - screen.y) * 0.5 * height,
        x = (1 + screen.x) * 0.5 * width;
      if (screen.z < -1 || screen.z > 1 || x < 0 || x > width || foot < 0 || head > height) {
        if (!label.hidden) label.hidden = true;
        label.lastEdge = label.lastPosition = null;
        continue;
      }
      if (p.rig) p.anchor = { x, y: head, radius: pixels * 0.49 };
      if (!label.pinWidth) label.hidden = false;
      const actor = {
        ...p,
        x: Math.round(x),
        head: Math.floor(head - (p.anchor?.radius ?? 0.2 * pixels)),
        foot: Math.ceil(Math.max(head + 0.35 * pixels, foot + 0.07 * pixels)),
        radius: Math.ceil(0.42 * pixels),
        edge: label.lastEdge,
      };
      // 气泡与姓名使用同一帧的人物占位，避免把气泡放在经过者的脸上。
      p.body = { left: actor.x - actor.radius, right: actor.x + actor.radius, top: actor.head, bottom: actor.foot };
      visible.push(actor);
    }
    // 新模型只测量一次文字宽度，汇总完读取再写位置。
    for (const p of visible) p.width = p.label.pinWidth ||= p.label.offsetWidth;
    const arranged = placeNames(visible, space, priorityId);
    for (const { p, x, y, edge } of arranged) {
      const label = p.label;
      label.lastEdge = edge;
      if (label.hidden) label.hidden = false;
      mark(label, x, y, p.x - x, (edge === 'top' ? p.head : p.foot) - y);
      p.shown = true;
    }
    for (const p of visible) if (!p.shown && !p.label.hidden) p.label.hidden = true;
  }
  return draw;
}
