import * as T from '../vendor/three.module.min.js';
import { addShape, eyeSurfaces } from './daily-eyes.js';
import { smooth } from './movement.js';

// 白裙龙娘的两片高光都是由内向外的同心环。沿用原有索引、蒙皮、眼线遮挡和色层。
// 只在构建时把目标轮廓沿局部 Z 轴投到日常虹膜上，帧循环不再遍历顶点。
function build(mesh) {
  const g = mesh.geometry, { position, color } = g.attributes, index = g.index.array;
  const daily = g.morphAttributes.position[mesh.morphTargetDictionary.Daily];
  if (!daily || !color || g.morphAttributes.color) return false;
  const open = Array.from({ length: position.count }, (_, i) =>
    new T.Vector3().fromBufferAttribute(position, i).add(new T.Vector3().fromBufferAttribute(daily, i)));
  const blank = new T.BufferAttribute(new Float32Array(position.count * 3), 3);
  const star = blank.clone(), heart = blank.clone(), gold = blank.clone(), pink = blank.clone();
  const parts = eyeSurfaces(g), ray = new T.Ray(), hit = new T.Vector3();
  const tint = new T.Color(), rose = new T.Color(0xff91b9), cream = new T.Color(0xfff1f6);
  const warm = new T.Color(0xffdf82), light = new T.Color(0xfffee7);
  for (const sign of [-1, 1]) {
    const side = parts.filter((p) => p.sign === sign);
    if (side.length !== 5) return false;
    const [, iris, primary, secondary] = side;
    const center = open[iris.start], triangles = [];
    for (let i = 0; i < index.length; i += 3) {
      if (index[i] >= iris.start && index[i] < iris.end)
        triangles.push([open[index[i]], open[index[i + 1]], open[index[i + 2]]]);
    }
    function project(i, dx, dy, small, form, colors) {
      ray.origin.set(center.x + sign * dx * iris.width, center.y + dy * iris.height, 1);
      // 原虹膜最内环留有半径约 0.001 倍眼宽的小孔，中心点取内环深度。
      if (Math.abs(dx) + Math.abs(dy) < 0.002) hit.set(ray.origin.x, ray.origin.y, center.z);
      else if (!triangles.some(([a, b, c]) => ray.intersectTriangle(a, b, c, false, hit))) return false;
      hit.sub(open[i]);
      form.setXYZ(i, hit.x, hit.y, hit.z + (small ? 0.0022 : 0.0017));
      colors.setXYZ(i, tint.r - color.getX(i), tint.g - color.getY(i), tint.b - color.getZ(i));
      return true;
    }
    for (const patch of [primary, secondary]) {
      const { start, end } = patch, small = patch === secondary;
      const first = index.indexOf(start);
      const n = Math.max(index[first + 1], index[first + 2]) - start;
      if (n < 8 || (end - start) % n) return false;
      const rings = (end - start) / n - 1;
      for (let i = start; i < end; i++) {
        const t = (i - start) % n / n * Math.PI * 2;
        const x = Math.sin(t), y = Math.cos(t);
        const r = 0.001 + 0.999 * Math.floor((i - start) / n) / rings;
        // 四角主星与右下的小星保留大小差。次高光在爱心上改作一颗白色反光。
        const u = x * (0.21 + 0.79 * x * x) * r, v = y * (0.21 + 0.79 * y * y) * r;
        tint.copy(warm).lerp(light, small ? 1 : 0.67 + v * 0.32);
        if (!project(i, small ? 0.26 + u * 0.092 : u * 0.32,
          small ? -0.176 + v * 0.11 : v * 0.37, small, star, gold)) return false;
        const h = (13 * y - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t) + 2) / 15 * r;
        tint.copy(rose).lerp(cream, small ? 1 : 0.44 + h * 0.42);
        if (!project(i, small ? -0.235 + x * r * 0.05 : x ** 3 * r * 0.31,
          small ? 0.224 + y * r * 0.05 : h * 0.345, small, heart, pink)) return false;
      }
    }
  }
  // 颜色也是相对增量。给全部原有表情补零差值，权重归零时精确恢复原色。
  g.morphAttributes.color = g.morphAttributes.position.map(() => blank);
  addShape(mesh, 'Star', star);
  addShape(mesh, 'Heart', heart);
  g.morphAttributes.color.push(gold, pink);
  return true;
}

export function specialEyes(actor) {
  if (actor.object?.name !== 'DragonGirlActor') return;
  const mesh = actor.model.getObjectByName('Eyes'), dict = mesh?.morphTargetDictionary;
  if (!dict || (dict.Star == null && !build(mesh))) return;
  const values = mesh.morphTargetInfluences;
  return (emotion, awake) => {
    const signal = emotion?.specialEyes;
    const weight = signal ? signal.weight * awake * smooth((awake - 0.46) / 0.48) : 0;
    values[dict.Star] = signal?.kind === 'star' ? weight : 0;
    values[dict.Heart] = signal?.kind === 'heart' ? weight : 0;
    return weight;
  };
}
