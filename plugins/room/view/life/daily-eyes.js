import * as T from '../vendor/three.module.min.js';
import { smooth } from './movement.js';

// 原模型的动画混合器可能已经绑定了 Blink 数组，只在末尾追加局部相对形变。
export function addShape(mesh, name, form) {
  const g = mesh.geometry;
  form.name = name;
  g.morphTargetsRelative = true;
  (g.morphAttributes.position ??= []).push(form);
  if (!mesh.morphTargetDictionary) mesh.updateMorphTargets();
  else mesh.morphTargetDictionary[name] = mesh.morphTargetInfluences.push(0) - 1;
  return mesh.morphTargetDictionary[name];
}

// 为每个原始顶点分配一组三维相对位移。
function shape(pos) {
  return new T.BufferAttribute(new Float32Array(pos.count * 3), 3);
}

// 笔锋处的上下沿取中点，分别估计每一侧原本的落差。横向由鼻梁指向太阳穴。
function measure(pos, start, end, sign) {
  let inner = Infinity, outer = 0, bottom = Infinity, top = -Infinity;
  for (let i = start; i < end; i++) {
    const x = sign * pos.getX(i);
    if (x <= 0) continue;
    inner = Math.min(inner, x);
    outer = Math.max(outer, x);
    bottom = Math.min(bottom, pos.getY(i));
    top = Math.max(top, pos.getY(i));
  }
  if (!(outer > inner && top > bottom)) return;
  const width = outer - inner, height = top - bottom;
  // 用笔锋附近上下边界的中点估计端点高度。
  function endpoint(x) {
    let low = top, high = bottom;
    for (let i = start; i < end; i++) {
      if (Math.abs(sign * pos.getX(i) - x) > 0.012 * width) continue;
      low = Math.min(low, pos.getY(i));
      high = Math.max(high, pos.getY(i));
    }
    return (low + high) * 0.5;
  }
  return { inner, width, bottom, height, drop: endpoint(inner) - endpoint(outer) };
}

// 眼眶、虹膜、高光和眼线各自是一片独立曲面。根据索引连接范围分组，避免把
// 比睫毛更靠近鼻梁的虹膜内缘当成眼线笔锋。不同细节级别的顶点数并不相同。
export function eyeSurfaces(g) {
  if (!g.index) return [];
  const adjacent = new Uint32Array(g.attributes.position.count), index = g.index.array;
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i], b = index[i + 1], c = index[i + 2];
    const low = Math.min(a, b, c);
    adjacent[low] = Math.max(adjacent[low], a, b, c);
  }
  const parts = [];
  for (let start = 0; start < adjacent.length;) {
    let end = start + 1;
    for (let i = start; i < end; i++) end = Math.max(end, adjacent[i] + 1);
    const sign = Math.sign(g.attributes.position.getX(start));
    const bounds = measure(g.attributes.position, start, end, sign);
    if (bounds) parts.push({ start, end, sign, ...bounds });
    start = end;
  }
  return parts;
}

// 眼线细管的首个三角形连接同一截面的头两点和下一截面的起点。
// 千问的脸部贴合会轻微改变同截面的 x，用索引取截面，绕原闭眼中线加厚。
function closedLashes(g, blink, { start, end }) {
  const pos = g.attributes.position, index = g.index.array, k = index.indexOf(start);
  const step = Math.max(index[k + 1], index[k + 2]) - start;
  if (k < 0 || step < 3 || (end - start) % step !== 0) return;
  for (let first = start; first < end; first += step) {
    let low = Infinity, high = -Infinity, shutLow = Infinity, shutHigh = -Infinity;
    for (let i = first; i < first + step; i++) {
      const y = pos.getY(i), shut = y + blink.getY(i);
      low = Math.min(low, y);
      high = Math.max(high, y);
      shutLow = Math.min(shutLow, shut);
      shutHigh = Math.max(shutHigh, shut);
    }
    const open = high - low, closed = shutHigh - shutLow;
    if (open < 0.002 || closed < 0.35 * open || closed >= 0.82 * open) continue;
    const center = (shutHigh + shutLow) / 2, gain = 0.82 * open / closed - 1;
    for (let i = first; i < first + step; i++) {
      const dy = blink.getY(i);
      blink.setY(i, dy + (pos.getY(i) + dy - center) * gain);
    }
  }
}

// Face 的 skinMap 三元组只有区域 3 是眉笔。找不到可靠的单侧眉片就不改动这张脸。
function brows(face, sides) {
  const data = face?.userData?.skinMap;
  if (!data?.length) return;
  const pos = face.geometry.attributes.position;
  let form;
  for (let i = 0; i < data.length; i += 3) {
    const start = data[i], end = start + data[i + 1];
    if (data[i + 2] !== 3 || start < 0 || end > pos.count || end <= start) continue;
    const sign = Math.sign(pos.getX(start));
    const row = measure(pos, start, end, sign);
    const eye = sides[sign];
    if (!row || !eye || row.width > eye.width || row.height > row.width * 0.55 ||
        row.bottom < eye.bottom + 0.82 * eye.height) continue;
    form ??= shape(pos);
    const lift = Math.min(eye.height * 0.079, Math.max(0, row.drop * 0.71));
    for (let j = start; j < end; j++) {
      const u = (sign * pos.getX(j) - row.inner) / row.width;
      form.setY(j, lift * smooth(u) + 0.013 * eye.height * Math.sin(u * Math.PI));
    }
  }
  if (form) return addShape(face, 'Relax', form);
}

// 图鉴、生活和工作线程还原的角色都从同一个静止网格计算。只按眼睛各自的落差校正外侧。
export function dailyEyes(actor) {
  const mesh = actor.model.getObjectByName('Eyes'), face = actor.model.getObjectByName('Face');
  const g = mesh?.geometry, blink = g?.morphAttributes.position?.[mesh.morphTargetDictionary?.Blink];
  if (!blink || !g.morphTargetsRelative) return;
  let daily = mesh.morphTargetDictionary.Daily;
  let relax = face?.morphTargetDictionary?.Relax;
  if (daily == null) {
    const pos = g.attributes.position, form = shape(pos);
    const sides = {}, parts = eyeSurfaces(g);
    for (const sign of [-1, 1]) {
      const eye = measure(pos, 0, pos.count, sign);
      const lash = parts.filter((p) => p.sign === sign).sort((a, b) => b.width - a.width)[0];
      if (!eye || !lash) return;
      sides[sign] = eye;
      const { bottom, height } = eye;
      const { inner, width, drop } = lash;
      const wingSide = actor.model.name === 'GrokGirl' && sign > 0;
      const knotSide = actor.model.name === 'DragonGirl' && sign > 0;
      const fringe = actor.model.name === 'GLMGirl' && sign < 0;
      const lift = Math.max(0, Math.min(height * 0.3, drop * (fringe ? 0.58 : 0.73)));
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i) * sign;
        if (x <= 0) continue;
        const u = Math.max(0, (x - inner) / width), v = (pos.getY(i) - bottom) / height;
        const rise = lift * (0.84 * u + 0.16 * u * u) + 0.018 * height * Math.sin(Math.PI * u);
        const line = i >= lash.start && i < lash.end;
        const edge = line ? 1 : smooth((v - 0.43) / 0.3);
        const dy = rise * (edge + (1 - edge) * 0.49 * u);
        // 原闭眼通道沿脸颊移动，借它的纵向切线保留每层颜色的深度顺序。
        const slope = Math.abs(blink.getY(i)) > 0.013 ? blink.getZ(i) / blink.getY(i) : 0;
        const tuck = line ? smooth((u - 0.78) / 0.22) : 0;
        // 斜刘海处把原先为微垂眼线额外前凸的笔锋收回到发束内侧。
        const inset = !line ? 0 : wingSide ? 0.023 * smooth((u - 0.5) / 0.32)
          : knotSide ? 0.014 * smooth((u - 0.69) / 0.28) : 0;
        form.setXYZ(i, -sign * width * 0.055 * tuck, dy,
          dy * Math.max(-0.14, Math.min(0.14, slope)) - 0.0047 * tuck - inset);
      }
      closedLashes(g, blink, lash);
    }
    daily = addShape(mesh, 'Daily', form);
    relax = brows(face, sides);
  }
  if (relax != null) face.morphTargetInfluences[relax] = 1;
  return (awake) => { mesh.morphTargetInfluences[daily] = awake; };
}
