import * as T from './vendor/three.module.min.js';
import { sample } from './urban-plan.js';
import { approach, archHeight } from './traffic.js';

// 每一条桥面、驳岸或河面都使用连续的横截面，斜向和弯道也能贴合实际道路。
function strip(kit, world, material, steps, point, extent) {
  const coords = [],
    uv = [],
    tri = [];
  for (let i = 0; i <= steps; i++) {
    for (const side of [-1, 1]) {
      const [x, y, z] = point(i / steps, side);
      coords.push(x, y, z);
      uv.push(0.5 + x / extent, 0.5 - z / extent);
    }
    const a = i * 2;
    if (i < steps) tri.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(coords, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(tri);
  geo.computeVertexNormals();
  const part = kit.mesh(world, geo, material, 0, 0, 0);
  part.castShadow = false;
  return part;
}

// 车轮沿实际坡面着地，桥下保留连续河道，船舱和尾波由桥面深度自然遮挡。
export function riverCrossings(world, kit, mini, network, ground) {
  const stone = '#cdbfa6',
    iron = '#394d56';
  for (const { arms } of network.bridges) {
    const [road, at, half] = arms[0],
      [water, channel, cross] = arms[1];
    const span = half + approach;
    // 重新铺上被地表道路遮住的水面，河两侧保持浅水色。
    for (const [halfWidth, h, tint] of [
      [1.986, -0.007, '#83cecb'],
      [1.795, -0.004, '#55b3be'],
      [1.472, -0.001, '#49a3b5'],
    ]) {
      strip(
        kit,
        world,
        tint,
        32,
        (t, side) => {
          const [x, z] = sample(water, channel + (t * 2 - 1) * (cross + 1.399), side * halfWidth);
          return [x, h, z];
        },
        ground.extent,
      );
    }
    // 直接按世界坐标取原路面纹理，让分车线和过街线延续到拱顶。
    strip(
      kit,
      world,
      ground.material,
      56,
      (t, side) => {
        const d = at + span * (t * 2 - 1);
        const [x, z] = sample(road, d, side * (road.width * 0.5 + 0.556));
        return [x, archHeight(d, at, half) - 0.009, z];
      },
      ground.extent,
    );
    for (const side of [-1, 1]) {
      let previous;
      for (let i = 0; i <= 32; i++) {
        const d = at + span * (i / 16 - 1);
        const [x, z, yaw] = sample(road, d, side * (road.width / 2 + 0.454));
        const y = archHeight(d, at, half),
          b = mini.at(x, y, z, yaw);
        if (previous) {
          const [ox, oy, oz] = previous;
          for (const [offset, r, tint] of [
            [0.043, 0.094, stone],
            [0.414, 0.032, iron],
            [0.206, 0.019, iron],
          ])
            mini.beam([ox, oy + offset, oz], [x, y + offset, z], r, tint);
          if (i > 8 && i < 25)
            mini.beam([ox, oy - 0.027, oz], [x, y - 0.027, z], 0.019, '#ffc37a', mini.lamp, false);
        }
        if (i % 2 === 0) b.box(0, 0.227, 0, 0.041, 0.39, 0.063, iron);
        if (i % 8 === 0) {
          b.box(0, 0.284, 0, 0.138, 0.583, 0.145, stone);
          b.box(0, 0.581, 0, 0.165, 0.047, 0.167, iron);
          b.orb(0, 0.704, 0, 0.091, 0.107, 0.09, '#ffe4a2', mini.lamp, false);
        }
        previous = [x, y, z];
      }
    }
  }
}
