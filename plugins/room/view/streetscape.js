import * as T from './vendor/three.module.min.js';
import { random, texture } from './materials.js';
import { scenery } from './scenery.js';
import { beyondCounter, streetBands, streetLayout, farStreet } from './street-layout.js';
import { parade, skylineDistrict } from './street-buildings.js';

const steel = '#464f57',
  stone = '#b7b4a7',
  line = '#d8d4bb';

// 地面从店门前一直延伸到街道尽头。井盖、转向箭头、排水口与过街线在路面同一标高。
function junctions(ctx, plan) {
  const { mini, world, kit } = ctx;
  const rng = random(88196);
  const road = texture(768, 768, (c, w, h) => {
    c.fillStyle = '#575d64';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 30200; i++) {
      c.fillStyle = i % 2 ? '#b4b28722' : '#211e361f';
      c.fillRect(rng() * w, rng() * h, 1 + rng() * 3, 1 + rng() * 2);
    }
    for (let j = 0; j < 3; j++) {
      const y = 97 + j * 286;
      c.fillStyle = '#25263118';
      c.fillRect(0, y, w, 17);
      c.fillRect(0, y + 59, w, 17);
    }
  });
  road.repeat.set(24, 24);
  const ground = kit.mesh(
    world,
    new T.PlaneGeometry(294, 294),
    kit.surface('#eef2ff', { map: road, roughness: 0.762 }),
    0,
    -0.232,
    0,
  );
  ground.rotation.x = -Math.PI / 2;
  ground.castShadow = false;
  for (const [u, v, start, end, angle] of streetBands(plan)) {
    const axis = mini.at(0, -0.226, 0, angle);
    for (const side of [-1, 1]) {
      const mid = (start + end) * 0.5 * side;
      for (const [a, b] of [
        [-farStreet, -v - 0.069],
        [-u + 0.069, u - 0.069],
        [v + 0.069, farStreet],
      ]) {
        for (const edge of [start + 0.294, end - 0.292])
          axis.box((a + b) * 0.5, 0, side * edge, b - a, 0.007, 0.063, line, mini.neutral, false);
        // 中线在斑马线之前结束，两侧的停止线与迎面车道对应。
        const from = a === -farStreet ? a : a + 1.758,
          to = b === farStreet ? b : b - 1.758;
        for (const s of [-1, 1])
          axis.box(
            (from + to) * 0.5,
            0,
            mid + s * 0.077,
            to - from,
            0.007,
            0.046,
            '#dcc278',
            mini.neutral,
            false,
          );
      }
      for (const s of [-1, 1]) {
        for (const at of [u - 1.02, v + 1.02]) {
          // 斑马线跨越整个车道，避开转角两侧的盲道口和等候区。
          for (let k = 0; k < 12; k++)
            axis.box(
              s * at,
              0.009,
              side * (start + 0.453 + k * 0.439),
              1.352,
              0.008,
              0.249,
              '#e1ddcf',
              mini.neutral,
              false,
            );
          const sign = at < u ? -1 : 1;
          axis.box(
            s * (at + sign * 0.976),
            0.01,
            mid - sign * s * 1.334,
            0.137,
            0.007,
            2.2,
            line,
            mini.neutral,
            false,
          );
        }
        const z = mid + 1.324 * s;
        const tip = axis.at(s * (u - 3.1), 0.009, z, s < 0 ? Math.PI : 0);
        tip.box(-0.24, 0, 0, 1.041, 0.006, 0.147, line, mini.neutral, false);
        for (const t of [-1, 1])
          tip.box(0.19, 0, t * 0.137, 0.561, 0.006, 0.116, line, mini.neutral, false, t * 0.617);
        // 商业街延伸至远景，两边人行道与首排店面基座相接。街灯跟着路缘布置。
        const from = v + 15.306,
          run = farStreet - from;
        for (const sideOfRoad of [-1, 1]) {
          const edge = mid + sideOfRoad * (plan.road / 2 + 0.527);
          axis.box(s * (from + run * 0.5), 0.07, edge, run, 0.157, 1.047, stone, mini.neutral, false);
          for (let k = from + 4.873; k < farStreet; k += 9.455) {
            axis.can(s * k, 1.73, edge, 0.049, 3.217, steel, 1, mini.neutral, false);
            axis.box(s * k, 3.359, edge - sideOfRoad * 0.153, 0.13, 0.104, 0.451, steel, mini.neutral, false);
            axis.box(s * k, 3.261, edge - sideOfRoad * 0.312, 0.27, 0.107, 0.356, '#ffdf91', mini.lamp, false);
          }
        }
      }
      for (const u0 of [-0.381, 0.307]) {
        const cover = axis.at(u * u0, 0.008, mid + side * (u0 < 0 ? -1.935 : 1.973));
        cover.can(0, 0, 0, 0.297, 0.009, '#323e47', 1, mini.neutral, false, 24);
        cover.can(0, 0.006, 0, 0.258, 0.006, '#495158', 1, mini.neutral, false, 24);
        for (let j = -2; j <= 2; j++)
          cover.box(0, 0.011, j * 0.068, 0.412 - j * j * 0.022, 0.006, 0.016, '#3c4348', mini.neutral, false);
      }
    }
  }
}

// 远处的空气自然淡入天际线。散射色只由时段决定，环绕时不改变室内曝光。
function atmosphere(world) {
  const fog = new T.Fog('#ccdae1', 44, 100);
  world.fog = fog;
  const material = new T.ShaderMaterial({
    uniforms: { low: { value: new T.Color() }, high: { value: new T.Color() } },
    depthWrite: false,
    side: T.BackSide,
    vertexShader:
      'varying vec3 ray; void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader: `varying vec3 ray;
   uniform vec3 high;
   uniform vec3 low;
   void main(){
     float t=smoothstep(-.042,.19,normalize(ray).y);
     gl_FragColor=vec4(mix(low,high,t),1.);
     #include <colorspace_fragment>
   }`,
  });
  const sky = new T.Mesh(new T.SphereGeometry(211, 40, 20), material);
  sky.renderOrder = -7;
  world.add(sky);
  // 雾从小屋对面的街铺之后开始，高处和低处都保留三维街景的层次。
  function follow(camera) {
    sky.position.copy(camera.position);
    fog.near = camera.position.length() + 9.552;
    fog.far = fog.near + 62.747;
  }
  // 天光和远雾共享地平线颜色，不在尽头露出平面边界。
  function set(time) {
    const night = time === 'night',
      dusk = time === 'golden';
    fog.color.set(night ? '#263451' : dusk ? '#e7bba8' : '#bccfdb');
    material.uniforms.low.value.copy(fog.color);
    material.uniforms.high.value.set(night ? '#0c172e' : dusk ? '#897ab4' : '#618ec7');
  }
  return { follow, set };
}

// 装饰灯的光斑只照亮局部铺装，不额外增加每个物体需要处理的动态光源。
function pavementLight(world) {
  const soft = texture(96, 96, (c) => {
    const grad = c.createRadialGradient(48, 48, 3, 48, 48, 48);
    grad.addColorStop(0, 'rgba(255,216,139,.9)');
    grad.addColorStop(0.56, 'rgba(244,169,85,.291)');
    grad.addColorStop(1, 'rgba(244,169,85,0)');
    c.fillStyle = grad;
    c.fillRect(0, 0, 96, 96);
  });
  const mat = new T.MeshBasicMaterial({
    map: soft,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
  });
  const geo = new T.PlaneGeometry();
  // 地砖上的柔和反光，光源下方保持最亮。
  function add(parent, x, y, z, w, d) {
    const face = new T.Mesh(geo, mat);
    face.position.set(x, y, z);
    face.rotation.x = -Math.PI / 2;
    face.scale.set(w, d, 1);
    parent.add(face);
  }
  // 同一条街所有路灯一起点亮。
  function set(time) {
    mat.opacity = time === 'day' ? 0.033 : time === 'night' ? 0.736 : 0.344;
  }
  return { add, set };
}

// 近处的路缘、店铺陈列和路灯配合远处的城市围合街道，剖面只收起可能挡住店内的前景。
export function neighbourhood(ctx, ramen) {
  const { world, kit, w, d, mini } = ctx;
  const plan = streetLayout(w, d),
    air = atmosphere(world),
    warm = pavementLight(world);
  const rows = [];
  junctions(ctx, plan);
  const paving = ctx.craft.tiles(['#a09c95', '#a3a39a', '#999d9b', '#bcb3a0'], 21, 24, '#85827b', 0.814, 64);
  for (const [i, block] of plan.blocks.entries()) {
    const { x, z, yaw, width, depth } = block;
    // 基座永远保留，只有临街高构件参与剖切。沿实际路缘退让。
    const base = kit.group(world, x, -0.071, z, yaw);
    kit.block(base, 0, -0.091, 0, width, 0.174, depth, paving, 0.078).castShadow = false;
    for (const sign of [-1, 1]) {
      mini
        .at(x, 0, z, yaw)
        .box(sign * (width * 0.5 - 0.094), -0.094, 0, 0.173, 0.202, depth - 0.264, stone, mini.neutral, false);
      mini
        .at(x, 0, z, yaw)
        .box(0, -0.094, sign * (depth * 0.5 - 0.094), width - 0.309, 0.204, 0.167, stone, mini.neutral, false);
    }
    const row = kit.group(world, x, -0.072, z, yaw);
    const parts = scenery(row);
    parade(ctx, block, row, parts, i, ramen, warm);
    parts.complete();
    row.traverse((node) => {
      node.castShadow = false;
    });
    rows.push({ row, parts, block });
  }
  // 沿远处的横街与方向间隙补全楼群，不依赖固定相机角度或一张背景图片。
  const horizon = skylineDistrict(ctx, plan);
  warm.add(
    world,
    ctx.spec?.entry ?? (ramen ? -1.976 : 3.017),
    -0.073,
    d / 2 - (ctx.spec?.water ?? 0) + 0.94,
    5.61,
    2.51,
  );
  // 反方向观察时，先收起挡住店面的同侧楼群。两侧及远处始终有建筑可见。
  function update(camera, target) {
    air.follow(camera);
    for (const { block, row } of rows) row.visible = beyondCounter(camera.position, target, block);
    horizon.update(camera, target);
  }
  // 远景窗光、门面光斑和地平线颜色与店内时段绑定。
  function set(time) {
    warm.set(time);
    air.set(time);
    horizon.set(time);
    for (const { parts } of rows) parts.setTime(time);
  }
  return { update, set };
}
