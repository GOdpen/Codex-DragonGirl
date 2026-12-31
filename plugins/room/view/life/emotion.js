import * as T from '../vendor/three.module.min.js';
import { smooth } from './movement.js';
import { applyMotion } from '../interaction/motion.js';

// 只对生活场景里的实例添加两个相对表情。保留原始 Blink 和九位角色各自的眼型、瞳色与睫毛。
export function expressionLayer(actor) {
  const mesh = actor.model.getObjectByName('Eyes'),
    g = mesh?.geometry;
  const blinkId = mesh?.morphTargetDictionary?.Blink;
  if (blinkId == null || !g.morphTargetsRelative) return null;
  const pos = g.attributes.position,
    blink = g.morphAttributes.position[blinkId];
  if (!blink) return null;
  if (mesh.morphTargetDictionary.Crescent == null) {
    // 每侧单独取眼角，表情不依赖某位角色的脸宽。沿闭眼时贴脸的曲面弯起笑眼。
    const bounds = [new T.Box3(), new T.Box3()],
      v = new T.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      bounds[v.x > 0 ? 1 : 0].expandByPoint(v);
    }
    const bright = new T.BufferAttribute(new Float32Array(pos.count * 3), 3);
    const happy = bright.clone();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const { min, max } = bounds[v.x > 0 ? 1 : 0];
      const u = (v.x - min.x) / (max.x - min.x),
        mid = (min.y + max.y) / 2;
      const rise = 0.023 * Math.sin(u * Math.PI) - 0.0067;
      happy.setXYZ(i, blink.getX(i), blink.getY(i) + rise, blink.getZ(i) + 0.001);
      bright.setXYZ(i, 0, (v.y - mid) * 0.127 + 0.003, 0.001);
    }
    happy.name = 'Crescent';
    bright.name = 'Wonder';
    g.morphAttributes.position.push(happy, bright);
    // 动作混合器已经持有眼部数组的引用，直接扩展，不重建原有的闭眼通道。
    for (const morph of [happy, bright]) {
      mesh.morphTargetDictionary[morph.name] = mesh.morphTargetInfluences.length;
      mesh.morphTargetInfluences.push(0);
    }
  }
  const values = mesh.morphTargetInfluences,
    { Crescent, Wonder } = mesh.morphTargetDictionary;
  return (emotion) => {
    const { strength = 0, age = 0, icon } = emotion ?? {};
    const neutral = 1 - values[blinkId];
    // 睁眼、弯眼与原始眨眼的形变权重之和不超过 1，睡觉不能被一次回应打断。
    const joy = ['yum', 'love', 'happy', 'music', 'calm', 'heart'].includes(icon);
    values[Crescent] = joy ? neutral * strength * smooth(age / 0.42) * (1 - smooth((age - 0.77) / 0.55)) : 0;
    values[Wonder] =
      !joy && icon && icon !== 'sleep' ? neutral * strength * (icon === 'think' ? 0.39 : 0.98) : 0;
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
