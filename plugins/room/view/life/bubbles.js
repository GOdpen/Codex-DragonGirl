import * as T from '../vendor/three.module.min.js';
import { hero } from './roster.js';

// 使用同一笔宽的本地矢量图标，不随系统表情字体变化，也不生成悬停文字。
const ink = {
  chat: [
    '#8662c4',
    'M5 4h14a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-7l-6 3v-3H5a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3ZM7 11h.2M12 11h.2M17 11h.2',
  ],
  happy: [
    '#de8b39',
    'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM6.8 10q1.6-3 3.2 0m4 0q1.6-3 3.2 0M8 14q4 5.1 8 0',
  ],
  love: [
    '#e56091',
    'M12 21C9.5 19 2 13.8 2 8.6c0-6.3 7.7-7.1 10-2.4 2.3-4.7 10-3.9 10 2.4C22 13.8 14.5 19 12 21ZM6.2 8.9Q6.4 7 8 7',
  ],
  heart: ['#36a787', 'M3 11C-.6 4.6 8 1 12 7c4-6 12.6-2.4 9 4M5 15l7 6 6-5M2 13h6l2-4 3 7 2-4 1 1h6'],
  yum: [
    '#ed824a',
    'M3 12h18a9.2 8 0 0 1-18 0ZM9 21h6M8 3q-1.8 1.7 0 3t0 3M13 2q-2 1.8 0 3t0 3M18 4q-1 1 0 2t0 2',
  ],
  music: [
    '#b16cba',
    'M9 17V6l11-3v12M9 10l11-3M9 17a3.4 2.8-15 1 1-6.6 1.6A3.4 2.8-15 1 1 9 17ZM20 15a3.5 2.8-15 1 1-6.8 1.5A3.5 2.8-15 1 1 20 15Z',
  ],
  think: ['#7e70c9', 'M9 17c0-4-4-4.3-4-9a7 7 0 0 1 14 0c0 4.7-4 5-4 9Zm1 4h4M9 8q.5-2.1 3-2.6'],
  excited: [
    '#e7a037',
    'm10 3 2.4 6.6L19 12l-6.6 2.4L10 21l-2.4-6.6L1 12l6.6-2.4zM19 1v6m-3-3h6m-2 12v5m-2.5-2.5h5',
  ],
  calm: ['#339e95', 'M4 16Q1 5 20 3q0 18-14 15m-3 3L15 9m-5 5v-4m0 4h4'],
  sleep: ['#7982cf', 'M18 16A9 9 0 0 1 8 4a9 9 0 1 0 10 12Zm-4-12h7l-7 7h7'],
  bell: ['#d39639', 'M4 17h16l-2-4V9A6 6 0 0 0 6 9v4Zm6 3q2 2 4 0M12 1v2M4 4l-2 3m18-3 2 3'],
  strong: ['#588acd', 'M3 9v6m3-9v12m12-12v12m3-9v6M6 12h12M1 12h2m18 0h2'],
};

// 历史只储存相对于本帧头顶的偏移。原位留两像素滞回，连续两帧让开后沿安全直线回位。
// 侧面的两点伸向头部，方向变化也要给它们留出空间。
function bubbleSpot(options, width, height, reserved, previous, map, age) {
  const [x, y] = options[0];
  // 尝试气泡偏移位置，排除越界和遮挡区域。
  function trySpot(dx, dy, padding) {
    const u = Math.round(x + dx), v = Math.round(y + dy);
    const extent = map && dx ? Math.max(22, Math.ceil(31 * Math.abs(dx) / Math.hypot(dx, 33 - dy))) : 22;
    const left = u - extent - padding, right = u + extent + padding;
    const top = v - 21 - padding, bottom = v + 30 + padding;
    if (left < 0 || right > width || top < 0 || bottom > height) return;
    if (reserved.some((r) => right > r.left && left < r.right && bottom > r.top && top < r.bottom))
      return;
    return { u, v, dx, dy, left, right, top, bottom };
  }
  if (previous) {
    const { dx, dy } = previous;
    const old = trySpot(dx, dy, 0);
    if (old) {
      if ((!dx && !dy) || !trySpot(0, 0, 2)) return old;
      if (!previous.clear) return { ...old, clear: true };
      const dt = age > previous.age ? Math.min(0.05, age - previous.age) : 1 / 60;
      const f = Math.max(0, 1 - 225 * dt / Math.hypot(dx, dy));
      // 直线被姓名或地标隔开时，宁可直接落回空位，也不让提示点穿过标签。
      return { ...(trySpot(dx * f, dy * f, 0) ?? trySpot(0, 0, 2)), clear: true };
    }
  }
  const shifts = map ? [0, 6, 12, 18] : [0];
  let best;
  for (let side = 0; side < options.length; side++) {
    const [a, b] = options[side];
    for (const d of shifts) {
      for (const [sx, sy] of d ? [[0, -d], [d, 0], [-d, 0], [0, d]] : [[0, 0]]) {
        const dx = a - x + sx, dy = b - y + sy;
        if (map && Math.abs(dx) > Math.max(62, Math.abs(options[4][0] - x))) continue;
        const spot = trySpot(dx, dy, 2);
        if (!spot) continue;
        if (!map || (!dx && !dy)) return spot;
        const cost = previous ? Math.hypot(dx - previous.dx, dy - previous.dy) : side * 9 + d;
        if (!best || cost < best.cost) best = { ...spot, cost };
      }
    }
  }
  return best;
}

// 提示点与气泡本体一起缩放，两点连线始终朝向当前人物，不沿用上一人的方向。
function pointer(el, dx, dy) {
  const length = Math.hypot(dx, dy) || 1;
  const x = dx / length, y = dy / length;
  const edge = 1 / Math.hypot(x / 19.5, y / 17);
  for (const [name, d] of [['near', edge + 3], ['far', edge + 9]]) {
    el.style.setProperty('--' + name + '-x', (x * d).toFixed(2) + 'px');
    el.style.setProperty('--' + name + '-y', (y * d).toFixed(2) + 'px');
  }
}

// 复用两个气泡，场景移除时一次释放。先摆放姓名与地标，找不到空位就不遮挡。
export function moodBubbles(parent) {
  const vector = new T.Vector3();
  const doc = parent.ownerDocument;
  let history = new Map();
  const pool = Array.from({ length: 2 }, () => {
    const el = doc.createElement('div'),
      svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const path = doc.createElementNS(svg.namespaceURI, 'path');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.append(path);
    el.className = 'mood';
    el.append(svg);
    el.hidden = true;
    parent.append(el);
    return { el, path };
  });
  // 清理过期的气泡位置，避免跨场景沿用旧锚点。
  function clear() {
    history.clear();
    for (const { el } of pool) if (!el.hidden) el.hidden = true;
  }
  // 按互动优先级排列气泡，与姓名使用同一帧投影。
  function show(items, camera, scale, pins, space, priorityId) {
    if (!items.length) return clear();
    const width = parent.clientWidth, height = parent.clientHeight;
    const reserved = space?.reserved?.slice() ?? [];
    if (!space) reserved.push({ left: width - 61, top: height - 240, right: width, bottom: height });
    for (const { label, body } of pins) {
      if (body) reserved.push(body);
      if (label.hidden || !label.lastPosition) continue;
      const { x, y } = label.lastPosition, w = label.pinWidth / 2;
      reserved.push({ left: x - w, right: x + w, top: y - 12, bottom: y + 12 });
    }
    // 被点击者优先。交换排序不能把上一名角色的方位带给下一名。
    const rank = ({ id }) => (id === priorityId ? 2 : id === hero ? 1 : 0);
    const next = new Map(), available = new Set(pool);
    for (const { emotion, rig, id } of items.sort((a, b) => rank(b) - rank(a))) {
      if (!available.size) break;
      const { icon, age, strength } = emotion;
      if (!Object.hasOwn(ink, icon) || strength <= 0.01) continue;
      let anchor = space && pins.find((p) => p.id === id)?.anchor;
      if (!anchor) {
        rig.bones.Head.getWorldPosition(vector);
        vector.y += 0.173 * scale;
        vector.applyMatrix4(camera.matrixWorldInverse);
        if (-vector.z < camera.near || -vector.z > camera.far) continue;
        const radius = (0.49 * scale * height * 0.5 * camera.projectionMatrix.elements[5]) / -vector.z;
        vector.applyMatrix4(camera.projectionMatrix);
        anchor = { x: ((1 + vector.x) * width) / 2, y: ((1 - vector.y) * height) / 2, radius };
      }
      const { x, y, radius } = anchor;
      if (x < 0 || x > width || y < 0 || y > height) continue;
      const up = space ? Math.floor(y - radius) - 33 : y - radius - 26;
      const dx = Math.max(28, 0.89 * radius);
      const options = space ? [
        [x, up], [x, up - 31],
        [x + 48, up], [x - 48, up],
        [x + radius + 35, y - 9], [x - radius - 35, y - 9],
        [x + 54, up - 40], [x - 54, up - 40],
      ] : [
        [x, up],
        [x + dx, y - radius * 0.83 - 19],
        [x - dx, y - radius * 0.83 - 19],
        [x, up - 32],
        [x + radius + 25, y - 9],
        [x - radius - 25, y - 9],
      ];
      const previous = space && history.get(id);
      const spot = bubbleSpot(options, width, height, reserved, previous, !!space, age);
      if (!spot) {
        // 彻底被挡住时不显示旧坐标，仅跨越两帧保留相对方位。
        if (previous && (previous.misses ?? 0) < 2)
          next.set(id, { ...previous, misses: (previous.misses ?? 0) + 1 });
        continue;
      }
      const { u, v } = spot;
      if (space) next.set(id, { dx: spot.dx, dy: spot.dy, clear: spot.clear, age });
      const slot = pool.find((p) => available.has(p) && p.el.dataset.actor === id)
        ?? available.values().next().value;
      available.delete(slot);
      const { el, path } = slot;
      if (el.dataset.mood !== icon) {
        el.dataset.mood = icon;
        el.style.color = ink[icon][0];
        path.setAttribute('d', ink[icon][1]);
      }
      if (el.dataset.actor !== id) el.dataset.actor = id;
      const size = 0.76 + 0.24 * strength;
      el.style.opacity = strength.toFixed(2);
      const center = Math.round(v - 1.9 * Math.sin(age * 2.38));
      pointer(el, x - u, y - center);
      el.style.transform = 'translate(' + u + 'px,' + center +
        'px) translate(-50%,-50%) scale(' + size.toFixed(3) + ')';
      if (el.hidden) el.hidden = false;
      reserved.push(spot);
    }
    history = next;
    for (const { el } of available) if (!el.hidden) el.hidden = true;
  }
  function dispose() {
    clear();
    for (const { el } of pool) el.remove();
  }
  return { show, clear, dispose };
}
