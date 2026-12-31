import * as T from '../vendor/three.module.min.js';
import { smooth } from './movement.js';
import { hero } from './roster.js';
import { applyMotion } from '../interaction/motion.js';
import { addShape, eyeSurfaces } from './daily-eyes.js';
import { specialEyes } from './special-eyes.js';

// 原有上方高光沿虹膜表面短暂展开，既不改瞳色，也不改变整个材质的亮度。
function glints(g, form) {
  const pos = g.attributes.position, surfaces = eyeSurfaces(g);
  for (const side of [-1, 1]) {
    const parts = surfaces.filter((p) => p.sign === side);
    if (parts.length !== 5) continue;
    const [, iris, light] = parts;
    if (light.width >= iris.width || light.bottom < iris.bottom + 0.42 * iris.height) continue;
    const cx = side * (light.inner + light.width / 2), cy = light.bottom + light.height / 2;
    let a = light.start, b = a;
    for (let i = a; i < light.end; i++) {
      if (pos.getX(i) < pos.getX(a)) a = i;
      if (pos.getX(i) > pos.getX(b)) b = i;
    }
    const slope = (pos.getZ(b) - pos.getZ(a)) / light.width;
    for (let i = light.start; i < light.end; i++) {
      const dx = (pos.getX(i) - cx) * 0.17, dy = (pos.getY(i) - cy) * 0.13 - 0.003;
      form.setXYZ(i, form.getX(i) + dx, form.getY(i) + dy, form.getZ(i) + slope * dx);
    }
  }
}

// 自然表情和特殊眼神共用同一张日常脸。闭眼、笑眼和睁圆的权重都从本帧重新计算。
export function expressionLayer(actor) {
  const mesh = actor.model.getObjectByName('Eyes'), g = mesh?.geometry;
  const dict = mesh?.morphTargetDictionary;
  if (dict?.Blink == null || !g.morphTargetsRelative) return null;
  const blink = g.morphAttributes.position[dict.Blink];
  const daily = g.morphAttributes.position[dict.Daily];
  if (!blink || !daily) return null;
  if (dict.Crescent == null) {
    const pos = g.attributes.position;
    const bounds = [new T.Box3(), new T.Box3()], v = new T.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      bounds[v.x > 0 ? 1 : 0].expandByPoint(v);
    }
    const happy = blink.clone(), round = daily.clone(), shine = daily.clone();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const { min, max } = bounds[v.x > 0 ? 1 : 0];
      const u = (v.x - min.x) / (max.x - min.x);
      happy.setY(i, blink.getY(i) + 0.024 * Math.sin(u * Math.PI) - 0.0067);
      round.setY(i, daily.getY(i) + (v.y - (min.y + max.y) * 0.5) * 0.155);
    }
    glints(g, shine);
    addShape(mesh, 'Crescent', happy);
    addShape(mesh, 'Wonder', round);
    addShape(mesh, 'Shine', shine);
  }
  const values = mesh.morphTargetInfluences, special = specialEyes(actor);
  return (emotion) => {
    const { strength = 0, age = 0 } = emotion ?? {};
    const { icon, motion } = emotion?.priorEyes ?? emotion ?? {};
    const awake = 1 - values[dict.Blink];
    const signal = emotion?.specialEyes;
    const symbol = special?.(emotion, awake) ?? 0;
    const sum = (signal?.star ?? 0) + (signal?.heart ?? 0);
    const heart = symbol * (sum ? (signal.heart ?? 0) / sum : Number(signal?.kind === 'heart'));
    const star = symbol - heart;
    const w = (awake - symbol) * strength;
    const joy = ['yum', 'love', 'happy', 'music', 'calm', 'heart'].includes(icon);
    // 只有龙娘头部抚摸用下方的微弯。快速松手后也不补播遮住虹膜的完整笑眼。
    const pet = special && motion === 'stroke' && emotion.id === hero && emotion.part === 'head' && !emotion.brief;
    const smile = joy && !pet ? smooth((age - 0.26) / 0.32) * smooth((1.34 - age) / 0.52) : 0;
    const wonder = !joy && icon && icon !== 'sleep'
      ? smooth(age / 0.22) * smooth((1.32 - age) / 0.58) * (icon === 'think' ? 0.39 : 1) : 0;
    const light = motion && motion !== 'stroke' && motion !== 'rest'
      ? smooth(age / 0.16) * smooth((0.48 - age) / 0.25) : 0;
    values[dict.Crescent] = w * smile + heart * 0.14;
    values[dict.Wonder] = w * wonder + star * 0.55;
    values[dict.Shine] = w * light * (1 - smile - wonder);
    values[dict.Daily] = Math.max(0, awake - values[dict.Crescent] - values[dict.Wonder] - values[dict.Shine]);
  };
}

// 回应时向同伴侧身和点头，空手休息可以挥手，吃饭、弹琴和握器械时保留双手的接触点。
export function express(rig, scene, emotion) {
  if (!emotion || scene?.action === 'sleep') return;
  if (emotion.pose) return applyMotion(rig, emotion);
  const { strength: w, look = 0, age: t, icon, reply, listen } = emotion;
  const lively = ['excited', 'happy', 'strong', 'music', 'chat', 'love', 'yum'].includes(icon);
  const nod = Math.sin(t * (reply ? 7.9 : 5.4)) * (listen || lively ? 0.057 : 0.018);
  const tilt = icon === 'think' ? 0.121 : lively ? -0.074 : 0;
  rig.bend('Head', (nod + (icon === 'excited' ? -0.061 : 0)) * w, look * w, tilt * w);
  if (!listen && (look || reply) && ['sit', 'sunbathe', 'relax'].includes(scene?.action)) {
    const side = look < 0 ? -1 : 1;
    const chest = rig.joint('Chest');
    rig.hand(side, side * (0.202 + 0.041 * Math.sin(9 * t)), chest.y + 0.081, chest.z + 0.121, w);
  }
}
