import * as T from '../vendor/three.module.min.js';
import { distance } from './routes.js';
import { cityWalking } from './town.js';

// 只读取角色已选好的折线，包含正在走的半段。倒着量到终点的距离，走过拐点时不必重建网格。
export function traceStreet(lead, height) {
  const path = lead.leg ? [lead, lead.leg.target, ...lead.route] : [lead, ...lead.route];
  const remaining = new Map();
  const samples = [];
  let length = 0;
  // 每隔一小段重新采样真实桥高，防止长直线穿进桥面或浮在引桥上方。
  function sample(x, z, meters) {
    samples.push({ x, y: height(x, z) + 0.039, z, meters });
  }
  const last = path.at(-1);
  sample(last.x, last.z, 0);
  for (let i = path.length - 1; i > 0; i--) {
    const end = path[i],
      start = path[i - 1];
    remaining.set(end, length);
    const size = distance(start, end);
    if (size < 0.00001) continue;
    const n = Math.ceil(size / 0.153);
    // 存档只允许有限个路点。异常超长的折返不会申请无界的顶点缓冲。
    if (samples.length + n > 8192) return null;
    for (let k = 1; k <= n; k++) {
      const u = k / n;
      sample(end.x + (start.x - end.x) * u, end.z + (start.z - end.z) * u, length + size * u);
    }
    length += size;
  }
  if (samples.length === 1) return null;
  // 同一份路线在模拟中会逐个移除路点，脚下距离由剩余的首段精确给出。
  function left(p) {
    const next = p.leg?.target ?? p.route[0];
    return next && remaining.has(next) ? remaining.get(next) + distance(p, next) : 0;
  }
  return { samples, left };
}

// 端点圆环与路线共用一份缓冲和一次绘制；边缘宽度在着色器里按屏幕像素适配。
function ribbon(points) {
  const positions = [],
    before = [],
    after = [],
    lane = [],
    indices = [];
  // 记录相邻点，旋转和推拉镜头时在投影平面内拼接转角。
  function vertex(p, a, b, side, along) {
    positions.push(p.x, p.y, p.z);
    before.push(a.x, a.y, a.z);
    after.push(b.x, b.y, b.z);
    lane.push(side, along);
  }
  // 同一对三角形覆盖一段连续的路面。
  function quad(i) {
    indices.push(i, i + 1, i + 2, i + 2, i + 1, i + 3);
  }
  for (let i = 0; i < points.length; i++) {
    const p = points[i],
      a = points[i - 1] ?? p,
      b = points[i + 1] ?? p;
    vertex(p, a, b, -1, p.meters);
    vertex(p, a, b, 1, p.meters);
    if (i) quad(i * 2 - 2);
  }
  const end = points[0];
  for (const y of [-1, 1]) for (const x of [-2, 2]) vertex(end, end, end, x, y);
  quad(points.length * 2);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('previousPoint', new T.Float32BufferAttribute(before, 3));
  geometry.setAttribute('nextPoint', new T.Float32BufferAttribute(after, 3));
  geometry.setAttribute('lane', new T.Float32BufferAttribute(lane, 2));
  geometry.setIndex(indices);
  return geometry;
}

// 街景合成已经保留了路面、建筑和树木的深度。用真实世界坐标画线，车辆与行人仍能遮住脚下的路。
export function walkingTrail(world) {
  const screenSize = new T.Vector2();
  const material = new T.ShaderMaterial({
    uniforms: { screenSize: { value: screenSize }, remaining: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    vertexShader: `
      uniform vec2 screenSize;
      attribute vec3 previousPoint, nextPoint;
      attribute vec2 lane;
      varying vec2 uvLine;
      varying float ring;
      // 在屏幕坐标中取垂直方向，修正横向和纵向投影比例。
      vec2 normalOf(vec2 delta) {
        return vec2(-delta.y, delta.x) / max(length(delta), 0.00001);
      }
      // 地图越远线越细，但俯视全城时仍保留可辨的淡紫色线芯。
      void main() {
        mat4 m = projectionMatrix * modelViewMatrix;
        vec4 p = m * vec4(position, 1.);
        float width = clamp(0.032 * screenSize.y * projectionMatrix[1][1] / max(0.1, p.w), 2.55, 4.65);
        ring = step(1.5, abs(lane.x));
        uvLine = lane;
        vec2 offset;
        if (ring > .5) {
          uvLine.x *= .5;
          offset = uvLine * (width + 3.1);
        } else {
          vec4 a = m * vec4(previousPoint, 1.);
          vec4 b = m * vec4(nextPoint, 1.);
          vec2 u = normalOf((p.xy / p.w - a.xy / a.w) * screenSize);
          vec2 v = normalOf((b.xy / b.w - p.xy / p.w) * screenSize);
          if (length(u) < .5) u = v;
          if (length(v) < .5) v = u;
          vec2 bisector = length(u + v) < .01 ? u : normalize(u + v);
          offset = bisector * lane.x * width / max(.63, dot(u, bisector));
        }
        // 在地面上反投影描边厚度，避免倾斜视角时靠近镜头的一半圆环陷入路面。
        vec2 delta = 2. * offset / screenSize;
        float plane = min(-.01, position.y - cameraPosition.y);
        p.z += delta.y * p.w * projectionMatrix[3][2] * viewMatrix[1][1] / (projectionMatrix[1][1] * plane);
        p.xy += delta * p.w;
        gl_Position = p;
      }`,
    fragmentShader: `
      uniform float remaining;
      varying vec2 uvLine;
      varying float ring;
      // 淡紫色线芯、细边和间隔高光，沿途淡出已走完的部分。终点只保留一个小圆环。
      void main() {
        vec3 violet = vec3(.52,.35,.97);
        vec3 light = vec3(.82,.735,1.);
        float alpha;
        vec3 ink;
        if (ring > .5) {
          float r = length(uvLine);
          alpha = (1. - smoothstep(.78, 1., r)) * (.44 + .51 * smoothstep(.28, .55, r));
          ink = mix(violet, light, 1. - smoothstep(.06, .21, abs(r - .62)));
        } else {
          float d = abs(uvLine.x);
          float edge = 1. - smoothstep(.42, .72, d);
          float pulse = smoothstep(.73, .998, cos(uvLine.y * 12.56637)) * (1. - smoothstep(.08, .46, d));
          ink = mix(vec3(.25,.115,.59), violet, edge);
          ink = mix(ink, light, pulse);
          alpha = (.46 + .36 * edge) * (1. - smoothstep(.58, 1., d));
          alpha *= smoothstep(.0, .18, remaining - uvLine.y);
        }
        if (alpha < .008) discard;
        gl_FragColor = vec4(ink, alpha);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new T.Mesh(new T.BufferGeometry(), material);
  mesh.visible = mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  world.add(mesh);
  let route = null,
    path = null;
  // 改道或让路会替换路线数组，普通行走和镜头运动只更新两个 uniform。
  return function update(lead, viewport) {
    mesh.visible = false;
    if (!lead || lead.hidden || lead.mode !== 'walk' || !viewport) {
      route = path = null;
      return false;
    }
    if (route !== lead.route) {
      route = lead.route;
      path = traceStreet(lead, cityWalking().height);
      if (path) {
        mesh.geometry.dispose();
        mesh.geometry = ribbon(path.samples);
      }
    }
    if (!path) return false;
    const left = path.left(lead);
    screenSize.set(viewport.width, viewport.height);
    material.uniforms.remaining.value = left;
    mesh.visible = left > 0.002;
    return mesh.visible;
  };
}
