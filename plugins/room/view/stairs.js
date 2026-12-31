import * as T from './vendor/three.module.min.js';
import { RISE, flights } from './layout.js';
import { batchDetails, texture } from './materials.js';

// 上层楼板按前一跑的长宽留洞，洞下能直接看见楼下的真实台阶。
export function aperture(level) {
  const route = flights.find((f) => f.to === level);
  if (!route) return null;
  return {
    left: route.x - route.width / 2 - 0.018,
    right: route.x + route.width / 2 + 0.018,
    rear: Math.min(route.start, route.end) - 0.008,
    front: Math.max(route.start, route.end) + 0.008,
  };
}

// 统一台阶顶面与落脚点，末级顶面严格等于下一层的标高。
export function steps(route) {
  const dz = (route.end - route.start) / route.count;
  return Array.from({ length: route.count }, (_, i) => ({
    y: ((i + 1) * RISE) / route.count,
    z: route.start + (i + 0.5) * dz,
    run: Math.abs(dz),
    rise: RISE / route.count,
  }));
}

// 以真实斜面构造夹胶玻璃，避免沿扶手方向的矩形透出地板。
function slopingGlass(parent, kit, x, z1, z2, y1, y2) {
  const geometry = new T.BufferGeometry();
  geometry.setAttribute(
    'position',
    new T.Float32BufferAttribute([x, y1, z1, x, y2, z2, x, y2 + 0.745, z2, x, y1 + 0.745, z1], 3),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.computeVertexNormals();
  kit.mesh(parent, geometry, kit.glass, 0, 0, 0);
}

// 两跑使用同一设计，一楼从客厅上行，二楼在靠窗平台折返到三楼。
export function staircase(scene, kit, route) {
  const { group, block, rod, wood, darkWood, brass, bulb, ink } = kit;
  const stair = group(scene, route.x, (route.from - 1) * RISE, 0);
  const tread = steps(route),
    dz = (route.end - route.start) / route.count;
  const sign = Math.sign(dz),
    w = route.width;
  // 复合踏板、包边和嵌入式踢步灯。
  for (const { z, y, run, rise } of tread) {
    block(stair, 0, y - 0.041, z, w - 0.034, 0.082, run + 0.012, wood, 0.013);
    block(stair, 0, y - 0.103, z - sign * (run / 2 - 0.033), w - 0.088, rise - 0.023, 0.045, darkWood, 0.006);
    block(stair, 0, y - 0.078, z - sign * (run / 2 - 0.012), w - 0.126, 0.019, 0.022, brass, 0.005);
    block(stair, 0, y - 0.097, z - sign * (run / 2 - 0.007), w - 0.164, 0.012, 0.016, bulb);
  }
  // 斜梁、连续扶手和藏在护栏底部的玻璃支点。
  for (const s of [-1, 1]) {
    const x = s * (w * 0.5 - 0.038),
      pitch = Math.atan2(RISE, Math.abs(route.end - route.start));
    const beam = block(
      stair,
      x * 0.87,
      RISE / 2 - 0.115,
      (route.start + route.end) / 2,
      0.075,
      0.196,
      Math.hypot(RISE, route.end - route.start),
      ink,
      0.013,
    );
    beam.rotation.x = -sign * pitch;
    for (let i = 0; i <= route.count; i += 3) {
      const z = route.start + i * dz,
        y = (RISE * i) / route.count;
      rod(stair, [x, y + 0.015, z], [x, y + 0.966, z], 0.016, ink);
      rod(stair, [x, y + 0.04, z], [x, y + 0.19, z], 0.029, brass);
      if (i < route.count)
        slopingGlass(
          stair,
          kit,
          x,
          z + sign * 0.012,
          z + 3 * dz - sign * 0.012,
          y + 0.194,
          y + (3 * RISE) / route.count + 0.194,
        );
    }
    rod(stair, [x, 0.973, route.start], [x, RISE + 0.973, route.end], 0.031, wood);
    rod(stair, [x, 0.923, route.start], [x, RISE + 0.923, route.end], 0.014, brass);
  }
  // 首段与上层之间的净空保持开放，灯带沿梁可见。
  block(stair, 0, 0.056, route.start - sign * 0.061, w, 0.11, 0.126, ink, 0.01);
  batchDetails(stair);
  // 上层被剖去时留下抵达平台与层号铭牌，避免最高一级悬在窗外。整栋或上层改用实际楼板。
  const landing = group(stair, 0, RISE, route.end, sign < 0 ? 0 : Math.PI);
  block(landing, 0, -0.104, -0.308, w + 0.037, 0.198, 0.615, ink, 0.017);
  block(landing, 0, -0.021, -0.308, w + 0.055, 0.043, 0.617, wood, 0.011);
  block(landing, 0, -0.067, 0.003, w + 0.031, 0.012, 0.016, brass);
  for (const s of [-1, 1]) {
    const x = s * (w * 0.5 - 0.038);
    rod(landing, [x, 0.017, -0.553], [x, 0.977, -0.553], 0.018, ink);
    rod(landing, [x, 0.966, -0.565], [x, 0.966, 0], 0.032, wood);
    block(landing, x, 0.463, -0.271, 0.014, 0.821, 0.54, kit.glass);
  }
  // 细钢柱贴合楼梯边界，剖面模式也能看清平台由何处支承。
  for (const x of [-w / 2 + 0.044, w / 2 - 0.044]) {
    block(landing, x, -RISE / 2 - 0.092, -0.527, 0.073, RISE - 0.19, 0.073, ink, 0.012);
    block(landing, x, -RISE + 0.111, -0.527, 0.081, 0.222, 0.081, brass, 0.008);
    rod(landing, [x, -0.812, -0.527], [x, -0.217, 0.033], 0.024, ink);
  }
  // 斜向楼层牌为三维实物，不增加画布上的固定导航。
  const face = texture(192, 128, (c, w, h) => {
    c.fillStyle = '#35333a';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#bb9364';
    c.lineWidth = 4;
    c.strokeRect(5, 5, w - 10, h - 10);
    c.textAlign = 'center';
    c.fillStyle = '#ffe2ab';
    c.font = '600 78px sans-serif';
    c.fillText(route.to + 'F', w / 2, 93);
  });
  const badge = group(landing, (sign < 0 ? -1 : 1) * 0.364, 0.465, -0.484, sign === 1 ? Math.PI : 0);
  block(badge, 0, 0, 0, 0.487, 0.317, 0.042, brass, 0.021);
  kit.mesh(badge, new T.PlaneGeometry(0.475, 0.306), new T.MeshBasicMaterial({ map: face }), 0, 0, 0.024);
  rod(
    landing,
    [(sign < 0 ? -1 : 1) * 0.364, 0.015, -0.484],
    [(sign < 0 ? -1 : 1) * 0.364, 0.392, -0.484],
    0.013,
    ink,
  );
  batchDetails(landing);
  const targets = [];
  stair.traverse((item) => {
    if (item.isMesh && !item.material.transparent) targets.push(item);
  });
  // 在上层俯看时以洞口作为命中界限，避免点到被楼板遮住的梯梁。
  function hit(ray, level, groundPoint) {
    if (!level || (level !== route.from && level !== route.to)) return null;
    if (level === route.to) {
      const slot = aperture(level);
      if (
        !groundPoint ||
        groundPoint.x < slot.left ||
        groundPoint.x > slot.right ||
        groundPoint.z < slot.rear ||
        groundPoint.z > slot.front
      )
        return null;
      return route.from;
    }
    return ray.intersectObjects(targets, false).length ? route.to : null;
  }
  return { root: stair, landing, route, hit };
}

// 楼梯间一侧靠外墙，另一侧设栏杆，只在坡底和坡顶各留一个完整出口。
export function stairGuards(parent, kit, level) {
  const { group, block, rod, ink, wood, glass, brass } = kit;
  const g = group(parent);
  // 竖直洞口只在非出入口边加围挡，平台两跑之间连续可通行。
  function guard(x1, z1, x2, z2) {
    const n = Math.ceil(Math.hypot(x1 - x2, z1 - z2) / 1.21);
    for (let i = 0; i <= n; i++) {
      const x = x1 + ((x2 - x1) * i) / n,
        z = z1 + ((z2 - z1) * i) / n;
      block(g, x, 0.47, z, 0.036, 0.94, 0.036, ink);
      block(g, x, 0.073, z, 0.058, 0.146, 0.058, brass);
    }
    rod(g, [x1, 0.946, z1], [x2, 0.946, z2], 0.031, wood);
    block(
      g,
      (x1 + x2) / 2,
      0.498,
      (z1 + z2) / 2,
      Math.abs(x1 - x2) || 0.016,
      0.85,
      Math.abs(z1 - z2) || 0.016,
      glass,
    );
  }
  if (level === 2) {
    guard(6.48, 0.338, 7.804, 0.338);
    guard(6.487, -4.344, 6.487, 0.34);
    guard(7.792, 0.34, 9.128, 0.34);
  } else if (level === 3) {
    guard(7.817, -4.421, 9.117, -4.421);
    guard(7.826, -4.42, 7.826, 0.268);
  }
  batchDetails(g);
}
