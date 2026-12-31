// 最远行驶点超过街区雾化距离，车辆只在不可见处循环。
export const farStreet = 86;

// 店铺四周共用一组路缘线。人行道、车道、过街区和临街建筑均按这份布局生成。
export function streetLayout(w, d) {
  const ix = w / 2 + 2.161,
    iz = d / 2 + 2.274,
    road = 5.764,
    ox = ix + road,
    oz = iz + road;
  const blocks = [];
  for (const sx of [-1, 0, 1])
    for (const sz of [-1, 0, 1]) {
      if (!sx && !sz) continue;
      const corner = Boolean(sx && sz);
      const x = sx * (ox + 7.653),
        z = sz * (oz + 7.653);
      const yaw = sz ? (sz > 0 ? Math.PI : 0) : (-sx * Math.PI) / 2;
      const width = corner ? 15.306 : 2 * (sz ? ix : iz);
      const depth = 15.306;
      blocks.push({ x, z, sx, sz, corner, yaw, width, depth, span: width - 4.152 });
    }
  return { ix, iz, ox, oz, road, blocks };
}

// 远排建筑沿两条延伸道路之间和外侧排布。每排都为两侧人行道和垂直相邻的楼排留出空间。
export function skylineLots(plan, side, ring) {
  const vertical = side % 2 === 0,
    inner = vertical ? plan.ix : plan.iz,
    outer = inner + plan.road;
  const distance = 36.991 + ring * 14.018,
    limit = distance - 7.358,
    lots = [];
  const edge = outer + 1.104,
    middle = inner - 1.104;
  for (const [a, b] of [
    [-limit, -edge],
    [-middle, middle],
    [edge, limit],
  ]) {
    const n = Math.max(1, Math.round((b - a) / (ring === 0 ? 7.151 : 8.831))),
      width = (b - a) / n;
    for (let i = 0; i < n; i++) lots.push({ center: a + (i + 0.5) * width, width: width - 0.614, distance });
  }
  return lots;
}

// 沿视线前方的高楼要像店内前墙一样剖开，从高处看则保留左右两侧的完整街区。
export function beyondCounter(camera, target, block) {
  const dx = camera.x - target.x,
    dz = camera.z - target.z,
    dy = camera.y - target.y;
  const dist = Math.hypot(dx, dz);
  if (dist < dy * 0.455) return true;
  const facing = (block.x * dx + block.z * dz) / dist;
  return facing < Math.min(5.2, Math.max(1.6, (dy / dist) * 5.1));
}

// 相邻道路交叉口外缘。内圈是横向主路，南北两侧保持等宽机动车道。
export function streetBands({ ix, iz, ox, oz }) {
  return [
    [ix, ox, iz, oz, 0],
    [iz, oz, ix, ox, Math.PI / 2],
  ];
}

// 双向车道错开放行。相邻两轮东西、南北车流之间有足够时间穿过最后一个十字路口。
export function localTraffic(layout) {
  const vehicles = [];
  for (const [axis, [, , start, end, yaw]] of streetBands(layout).entries()) {
    for (const side of [-1, 1])
      for (const dir of [-1, 1]) {
        const track = (end + start) * 0.5 * side + (end - start) * 0.244 * dir;
        const index = axis * 4 + (side > 0 ? 2 : 0) + (dir === 1 ? 1 : 0);
        const center = axis * 15 + [0.731, 3.357, 6.391, 8.236][index % 4];
        vehicles.push({
          index,
          axis,
          yaw: yaw + (dir < 0 ? Math.PI : 0),
          angle: yaw,
          dir,
          track,
          center,
          velocity: 6.493 + 0.127 * (index % 5),
          x: 0,
          y: -0.231,
          z: 0,
          visible: false,
          type: [0, 3, 1, 2, 5, 4, 3, 1][index],
        });
      }
  }
  // 远端车道尽头在镜头外切换车次，进入街区前已完整出现。
  function move(time) {
    for (const c of vehicles) {
      const t = ((time - c.center + 45) % 30) - 15;
      const u = c.dir * t * c.velocity,
        v = c.track;
      c.x = Math.cos(c.angle) * u + Math.sin(c.angle) * v;
      c.z = -Math.sin(c.angle) * u + Math.cos(c.angle) * v;
      c.visible = Math.abs(u) < farStreet;
    }
  }
  move(0);
  return { vehicles, move };
}
