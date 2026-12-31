import * as T from '../vendor/three.module.min.js';
import { sheet } from '../craft.js';
import { mechanism } from './mechanisms.js';
import { batchDetails } from '../materials.js';
import { bedSide } from './movement.js';
import { beddingPhase, quiltPoint } from './quilt.js';

// 翻折的一圈缎边和车线贴着真实被头，沿相同的曲面展开，近处也看得到白色布边的厚度。
function hem(u, t, side, form) {
  const angle = t * Math.PI * 1.16 - 0.27;
  const v = 0.035 - 0.037 * Math.cos(angle);
  const [x, y, z] = quiltPoint(u, v, side, form);
  return [x, y + 0.008 + 0.037 * Math.sin(angle), z - 0.006];
}

// 只在建床时计算左右各三套折叠后的局部顶点和法线。实际播放时只更新小量权重，由显卡插值。
function panel(kit, parent, rows, material, surface) {
  const mesh = sheet(kit, parent, 80, rows, (u, v) => surface(u, v, 0, false), material);
  mesh.material = mesh.material.clone();
  mesh.material.side = T.DoubleSide;
  mesh.material.color.multiplyScalar(rows === 9 ? 0.749 : 0.953);
  const g = mesh.geometry;
  g.morphAttributes.position = [];
  g.morphAttributes.normal = [];
  for (const side of [1, -1])
    for (const form of ['open', 'lap', 'rest']) {
      const shape = new T.PlaneGeometry(1, 1, 80, rows);
      const a = shape.attributes.position;
      for (let i = 0; i < a.count; i++)
        a.setXYZ(i, ...surface((i % 81) / 80, Math.floor(i / 81) / rows, side, form));
      shape.computeVertexNormals();
      g.morphAttributes.position.push(a);
      g.morphAttributes.normal.push(shape.attributes.normal);
      shape.dispose();
    }
  mesh.updateMorphTargets();
  return mesh;
}

// 被面附属于床架，不作为人物的随身物件。离床时将该床所有顶点与受力的枕头恢复原样。
export function bedding(kit, g, cover, percale, pillow, spare) {
  const quilt = kit.group(g);
  const body = panel(kit, quilt, 64, cover, quiltPoint);
  body.name = 'bed-quilt';
  const cuff = panel(kit, quilt, 9, percale, hem);
  const piping = panel(kit, quilt, 1, spare ? '#c99075' : '#cba36c', (u, v, side, form) => {
    const p = hem(u, 0.664 + 0.042 * v, side, form);
    p[1] += 0.004;
    return p;
  });
  // 记录每个软枕的原始支撑角度，逐渐让出头部和肩侧的空间。
  const cushions = [];
  for (const dir of [-1, 1]) {
    const back = pillow(quilt, dir * 0.499, 0.888, -0.877, 0.949, 0.624, percale, 0.025 * dir);
    const accent = pillow(
      quilt,
      dir * 0.418,
      0.849,
      -0.583,
      0.654,
      0.486,
      spare ? '#5e7771' : '#c68d79',
      -0.056 * dir,
    );
    cushions.push({ dir, back, accent });
  }
  const small = pillow(quilt, 0, 0.869, -0.391, 0.58, 0.28, spare ? '#d4af78' : '#e3c6a6');
  // 合并每只靠垫内部的部件，仍以各自中心转动。
  for (const { back, accent } of cushions) {
    batchDetails(back);
    batchDetails(accent);
  }
  batchDetails(small);
  mechanism(
    g,
    quilt,
    (_object, { t }, p) => {
      const side = p ? bedSide(p, { x: g.position.x, z: g.position.z, yaw: g.rotation.y }) : 1;
      const { uncover, lap, cover: weight, pillow: pressure } = beddingPhase(p?.phase ?? 0, t);
      for (const mesh of [body, cuff, piping]) {
        const q = mesh.morphTargetInfluences;
        q.fill(0);
        const i = side === 1 ? 0 : 3;
        q[i] = uncover;
        q[i + 1] = lap;
        q[i + 2] = weight;
      }
      for (const { dir, back, accent } of cushions) {
        const k = dir === side ? pressure : 0;
        back.position.set(dir * (0.499 - 0.048 * k), 0.888 - 0.221 * k, -0.877 + 0.171 * k);
        back.rotation.x = -0.22 - 1.207 * k;
        back.scale.z = 1 - 0.179 * k;
        accent.position.set(dir * (0.418 + 0.457 * k), 0.849 - 0.015 * k, -0.583 - 0.206 * k);
        accent.rotation.y = -dir * k * 0.936;
        accent.rotation.z = dir * (-0.056 + 0.074 * k);
      }
      small.position.set(-side * 0.377 * pressure, 0.869 + 0.009 * pressure, -0.391 + 0.124 * pressure);
    },
    false,
  );
}
