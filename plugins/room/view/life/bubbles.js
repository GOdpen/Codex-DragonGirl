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

// 复用两个气泡，场景移除时一次释放。先摆放姓名与地标，气泡找不到空位就不遮挡。
export function moodBubbles(parent) {
  const vector = new T.Vector3();
  const pool = Array.from({ length: 2 }, () => {
    const el = document.createElement('div'),
      svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const path = document.createElementNS(svg.namespaceURI, 'path');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.append(path);
    el.className = 'mood';
    el.append(svg);
    el.hidden = true;
    parent.append(el);
    return { el, path };
  });
  // 相对真实头部投影留出头发高度，靠边或俯视时避让同伴与操作栏。
  function show(items, camera, scale, pins, space) {
    let count = 0;
    if (items.length) {
      const width = parent.clientWidth,
        height = parent.clientHeight;
      const reserved = space?.reserved?.slice() ?? [];
      if (!space) reserved.push({ left: width - 61, top: height - 240, right: width, bottom: height });
      for (const { label } of pins) {
        if (label.hidden || !label.lastPosition) continue;
        const { x, y } = label.lastPosition,
          w = label.pinWidth / 2;
        reserved.push({ left: x - w, right: x + w, top: y - 12, bottom: y + 12 });
      }
      // 主人的气泡在同一时刻先显示，转移焦点后不沿用上一人的残影。
      for (const { emotion, rig, id } of items.sort(
        (a, b) => Number(b.id === hero) - Number(a.id === hero),
      )) {
        if (count === pool.length) break;
        const { icon, age, strength } = emotion;
        if (!Object.hasOwn(ink, icon) || strength <= 0.01) continue;
        rig.bones.Head.getWorldPosition(vector);
        vector.y += 0.173 * scale;
        const radius =
          (0.49 * scale * height * 0.5 * camera.projectionMatrix.elements[5]) /
          Math.max(0.01, camera.position.distanceTo(vector));
        vector.project(camera);
        const x = ((1 + vector.x) * width) / 2,
          y = ((1 - vector.y) * height) / 2;
        if (vector.z <= -1 || vector.z >= 1 || x < 0 || x > width || y < 0 || y > height) continue;
        const up = y - radius - 26;
        const dx = Math.max(28, 0.89 * radius);
        const candidates = [
          [x, up],
          [x + dx, y - radius * 0.83 - 19],
          [x - dx, y - radius * 0.83 - 19],
          [x, up - 32],
          [x + radius + 25, y - 9],
          [x - radius - 25, y - 9],
        ];
        for (const [u, v] of candidates) {
          if (u < 24 || u > width - 24 || v < 24 || v > height - 30) continue;
          if (
            reserved.some((r) => u + 24 > r.left && u - 24 < r.right && v + 26 > r.top && v - 24 < r.bottom)
          )
            continue;
          const { el, path } = pool[count++];
          if (el.dataset.mood !== icon) {
            el.dataset.mood = icon;
            el.style.color = ink[icon][0];
            path.setAttribute('d', ink[icon][1]);
          }
          if (el.dataset.actor !== id) el.dataset.actor = id;
          const size = 0.76 + 0.24 * strength;
          el.style.opacity = strength.toFixed(2);
          el.style.transform =
            'translate(' +
            Math.round(u) +
            'px,' +
            Math.round(v - 1.9 * Math.sin(age * 2.38)) +
            'px) translate(-50%,-50%) scale(' +
            size.toFixed(3) +
            ')';
          if (el.hidden) el.hidden = false;
          reserved.push({ left: u - 23, right: u + 23, top: v - 24, bottom: v + 27 });
          break;
        }
      }
    }
    for (let i = count; i < pool.length; i++) if (!pool[i].el.hidden) pool[i].el.hidden = true;
  }
  // 预览与卸载不保留上一场景的图标。
  function dispose() {
    for (const { el } of pool) el.remove();
  }
  return { show, dispose };
}
