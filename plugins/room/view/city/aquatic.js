import * as T from '../vendor/three.module.min.js';
import { curve } from '../craft.js';
import { batchDetails } from '../materials.js';

const reefColors = ['#e98751', '#ed6655', '#e2b457', '#7670ad', '#ff9c79'];
const fishColors = ['#fcb62d', '#5fe6e3', '#f6734c', '#9bddfc', '#f9dc63', '#6186cd'];

// 利用鱼体的长轴、侧扁截面与独立尾鳍生成游鱼。尾柄左右摆，眼睛和鳃留在头部两侧。
function swimmer(c, parent, length, tone, type) {
  const { group, orb, rod } = c,
    pivot = group(parent);
  pivot.scale.setScalar(length);
  const body = group(pivot),
    tail = group(pivot, -0.307, 0, 0);
  const shark = type === 3,
    height = shark ? 0.103 : type === 1 ? 0.194 : 0.14;
  const base = shark ? '#7099b3' : tone;
  orb(body, 0, 0, 0, 0.374, height, 0.088, base);
  orb(body, 0.009, -height * 0.444, 0, 0.333, height * 0.617, 0.079, '#e6f6ec');
  orb(body, -0.319, 0, 0, 0.108, height * 0.375, 0.044, base);
  // 尾鳍和背鳍由楔形曲面构成，鱼尾根部与身体重叠少量保证没有断缝。
  for (const side of [-1, 1]) {
    const fin = orb(
      tail,
      -0.101,
      (side > 0 && shark ? 0.119 : 0.086) * side,
      0,
      shark ? 0.053 : 0.069,
      shark ? 0.183 : 0.137,
      0.022,
      base,
    );
    fin.rotation.z = side * (shark ? 0.76 : 0.643);
    const eye = [0.221, height * 0.243, side * 0.07];
    orb(body, ...eye, 0.026, 0.025, 0.016, '#122140');
    orb(body, 0.228, height * 0.284, side * 0.082, 0.008, 0.008, 0.006, '#f7ffff');
    const flipper = orb(
      body,
      0.061,
      -height * 0.267,
      side * (shark ? 0.147 : 0.089),
      0.078,
      0.024,
      shark ? 0.189 : 0.063,
      base,
    );
    flipper.rotation.y = -side * 0.632;
    if (type === 0 || type === 1)
      for (let i = -1; i <= 1; i++) {
        const band = orb(
          body,
          -0.021 + i * 0.149,
          0.005,
          side * (0.088 - 0.009 * Math.abs(i)),
          0.029,
          height * (0.86 - 0.19 * Math.abs(i)),
          0.007,
          type === 0 ? '#fff0d5' : '#215f87',
        );
        band.rotation.z = i * 0.078;
      }
    if (shark)
      for (let k = 0; k < 3; k++) orb(body, 0.133 - k * 0.029, 0, side * 0.084, 0.008, 0.034, 0.004, '#3e6274');
  }
  orb(body, -0.093, height * 0.869, 0, shark ? 0.063 : 0.113, shark ? 0.104 : 0.064, 0.018, base).rotation.z =
    0.453;
  batchDetails(body);
  batchDetails(tail);
  return { pivot, tail };
}

// 各层鱼群沿椭圆弧巡游。外沿先扣除尾鳍和转弯半径，底层鱼避开礁石和水草。
export function shoal(c, parent, x, y, z, w, h, d, count, scale = 1) {
  const actors = [];
  for (let i = 0; i < count; i++) {
    const type = scale > 0.81 && i === 0 ? 3 : i % 3;
    const size = (type === 3 ? 2.153 : 0.418 + 0.353 * c.rng()) * scale;
    const a = swimmer(c, parent, size, fishColors[i % 6], type);
    const band = type === 3 ? 0.76 : (((i * 7) % 11) + 0.55) / 11;
    const radiusX = (w * 0.5 - size * 0.632) * (0.678 + 0.317 * c.rng()),
      radiusZ = (d * 0.5 - size * 0.37) * (0.625 + 0.339 * c.rng());
    actors.push({
      ...a,
      band,
      radiusX,
      radiusZ,
      phase: i * 2.396,
      speed: (0.207 + c.rng() * 0.198) * (i % 3 === 1 ? -1 : 1),
    });
    a.pivot.name = 'reef-fish-' + i;
  }
  // 按椭圆切线调整身体朝向，尾鳍摆动与前进相位分开计算。
  c.animate((time) => {
    for (const { pivot, tail, band, radiusX, radiusZ, phase, speed } of actors) {
      const angle = phase + speed * time;
      const u = Math.cos(angle),
        v = Math.sin(angle);
      pivot.position.set(
        x + radiusX * u,
        y + h * (band + 0.033 * Math.sin(phase + time * 0.711)),
        z + radiusZ * v,
      );
      pivot.rotation.order = 'YXZ';
      pivot.rotation.y = Math.atan2(-radiusZ * u * speed, -radiusX * v * speed);
      pivot.rotation.z = 0.056 * Math.cos(angle * 2);
      tail.rotation.y = Math.sin(time * 6.57 + phase) * 0.479;
    }
  });
}

// 海扇珊瑚按分枝生长，海草叶片以连续样条弯向水流。底部石块和沙纹封闭缸底。
export function reef(c, parent, x, y, z, size, style = 0) {
  const g = c.group(parent, x, y, z, style * 0.13),
    tint = reefColors[style % 5];
  g.scale.setScalar(size);
  const r = c.rng;
  for (let j = 0; j < 6; j++) {
    const rock = c.orb(
      g,
      (r() - 0.5) * 0.879,
      r() * 0.095,
      (r() - 0.5) * 0.428,
      0.143 + r() * 0.292,
      0.199 + r() * 0.19,
      0.194 + r() * 0.233,
      ['#506b76', '#5d8687', '#354d65', '#84a4a0'][j % 4],
    );
    rock.rotation.z = (r() - 0.5) * 0.881;
  }
  for (let j = 0; j < 4; j++) {
    const p = c.group(g, -0.37 + j * 0.237, 0.115, -0.111, r() * 1.571);
    for (let s = -1; s <= 1; s++) {
      const h = 0.391 + r() * 0.241;
      c.rod(p, [0, 0, 0], [s * 0.114, h, 0], 0.047, tint, 0.033);
      for (const v of [-1, 1]) {
        const X = s * 0.114 + v * 0.094,
          Y = h + 0.111 + r() * 0.169;
        c.rod(p, [s * 0.074, h * 0.623, 0], [X, Y * 0.886, 0.014 * v], 0.034, tint, 0.028);
        c.rod(p, [X, Y * 0.873, 0.014 * v], [X + 0.028 * v, Y, 0.021 * v], 0.029, tint, 0.017);
        c.orb(p, X + 0.028 * v, Y, 0.021 * v, 0.033, 0.043, 0.026, '#ffc795');
      }
    }
  }
  for (let j = 0; j < 5; j++) {
    const u = j * 0.065,
      v = 0.552 + r() * 0.622;
    curve(
      c.kit,
      g,
      [
        [u, 0.11, 0.131],
        [u + 0.064, 0.284, 0.112],
        [u - 0.017, v * 0.679, 0.089],
        [u + 0.063, v, 0.03],
      ],
      0.032,
      j % 2 ? '#21876e' : '#50af87',
    );
  }
}

// 每串小气泡由实例共用球壳，在水面消失后才从滤头重新长出。
export function bubbles(c, x, y, z, h, n, scale = 1) {
  const m = new T.InstancedMesh(
    new T.SphereGeometry(1, 9, 6),
    new T.MeshBasicMaterial({ color: '#cbfffe', transparent: true, opacity: 0.577, depthWrite: false }),
    n,
  );
  const node = new T.Object3D();
  m.frustumCulled = false;
  c.live.add(m);
  // 泡径在水面缩到零，循环起点隐藏在滤嘴内。
  c.animate((t) => {
    for (let j = 0; j < n; j++) {
      const r = (t * (0.256 + (j % 3) * 0.037) + j * 0.72811) % 1;
      node.position.set(
        x + 0.064 * scale * Math.sin(j + t * 2.1),
        y + r * h,
        z + 0.082 * scale * Math.cos(j + t),
      );
      node.scale.setScalar((0.012 + 0.021 * r) * scale * Math.sin(Math.PI * r));
      node.updateMatrix();
      m.setMatrixAt(j, node.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
}

// 由三个方向的水波叠加产生细窄亮纹，限定在指定表面，静止镜头也能看到缓慢游移的波光。
export function caustics(c, x, y, z, w, h, vertical = false) {
  const uniforms = { tick: { value: 0 } };
  const haze = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader:
      'varying vec2 p; void main(){p=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 p; uniform float tick;
    void main(){
      vec2 q=p*vec2(40.,16.);
      q+=vec2(sin(q.y*.87+tick),cos(q.x*.63-tick))*.81;
      float a=sin(q.x+tick*.6)+cos(q.y-tick*.39)+sin(q.x*.66+q.y*.72+tick*.83);
      float b=pow(max(1.-abs(a)*1.22,0.),2.)*.4+.13;
      float edge=smoothstep(0.,.211,min(p.x,1.-p.x))*smoothstep(0.,.279,min(p.y,1.-p.y));
      gl_FragColor=vec4(vec3(.16,.77,.97)*b,edge*.81);
    }`,
  });
  const m = c.kit.mesh(c.live, new T.PlaneGeometry(w, h), haze, x, y, z);
  if (!vertical) m.rotation.x = -Math.PI / 2;
  // 只在前台按场景时钟推进水面焦散。
  c.animate((t) => {
    uniforms.tick.value = t * 0.791;
  });
}
