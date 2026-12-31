import * as T from '../vendor/three.module.min.js';
import { eyeSurfaces } from './daily-eyes.js';
import { smooth } from './movement.js';

// 以日常瞳心为原点，和原蒙皮一起投影。第三分量区分虹膜、上反光、下反光和面颊。
// 同一片曲面的各点使用相同标记，眼线、眼眶、眉毛及描边壳保持 0。
function coordinates(eyes, face) {
  const g = eyes.geometry, daily = g.morphAttributes.position?.[eyes.morphTargetDictionary?.Daily];
  const skin = face.geometry.attributes.position, ranges = face.userData.skinMap;
  if (!daily || !ranges) return false;
  const pos = g.attributes.position, parts = eyeSurfaces(g);
  const uv = new T.BufferAttribute(new Float32Array(pos.count * 3), 3);
  const inset = new T.BufferAttribute(new Float32Array(pos.count * 3), 3);
  const span = new T.Vector4();
  const cheeks = new T.BufferAttribute(new Float32Array(skin.count * 3), 3);
  for (const sign of [-1, 1]) {
    const side = parts.filter((p) => p.sign === sign);
    if (side.length !== 5) return false;
    const { start, width, height } = side[1];
    if (sign < 0) { span.x = width; span.y = height; }
    else { span.z = width; span.w = height; }
    const x = pos.getX(start) + daily.getX(start), y = pos.getY(start) + daily.getY(start);
    for (let part = 1; part <= 3; part++) {
      for (let i = side[part].start; i < side[part].end; i++) {
        uv.setXYZ(i, (pos.getX(i) + daily.getX(i) - x) / width,
          (pos.getY(i) + daily.getY(i) - y) / height, part);
      }
      // 心形出现时将两处反光各自向远离瞳心的边缘收一点，给凹口留出紫色间隙。
      if (part === 1) continue;
      const { start: first, end } = side[part];
      let anchor = first;
      // 按反光所在的位置选择朝外收拢的固定点。
      const score = (i) => part === 2 ? uv.getY(i) - uv.getX(i) : -uv.getY(i);
      for (let i = first; i < end; i++) if (score(i) > score(anchor)) anchor = i;
      const z = pos.getZ(anchor) + daily.getZ(anchor);
      for (let i = first; i < end; i++) {
        inset.setXYZ(i, uv.getX(anchor) - uv.getX(i), uv.getY(anchor) - uv.getY(i),
          z - pos.getZ(i) - daily.getZ(i));
      }
    }
    for (let j = 0; j < ranges.length; j += 3) {
      if (ranges[j + 2] !== 1) continue;
      for (let i = ranges[j]; i < ranges[j] + ranges[j + 1]; i++) {
        if ((skin.getX(i) < 0 ? -1 : 1) !== sign) continue;
        cheeks.setXYZ(i, skin.getX(i) / width, (skin.getY(i) - y) / height + 0.78, 4);
      }
    }
  }
  g.setAttribute('expressionUV', uv);
  g.setAttribute('reflectionDelta', inset);
  face.geometry.setAttribute('expressionUV', cheeks);
  return span;
}

// 在原材质的线性色空间混合，颜色再跟随昼夜和雾效。用像素导数软化轮廓，缩小时保留星芒。
const ink = `
varying vec3 vExpressionUV;
uniform vec3 expression;
uniform float heartAge;

float fillMark(float d) {
  float edge = max(0.001, 0.55 * fwidth(d));
  return 1.0 - smoothstep(-edge, edge, d);
}

float sparkle(vec2 p, vec2 size) {
  vec2 q = abs(p) / size;
  return q.x + q.y + 3.6 * q.x * q.y - 1.0;
}

vec3 paintEyes(vec3 base) {
  float star = expression.x, heart = expression.y, age = expression.z;
  vec2 p = vExpressionUV.xy;
  float layer = vExpressionUV.z;
  if (layer < 0.5 || star + heart <= 0.0) return base;
  if (layer > 3.5) {
    vec2 cheek = vec2((abs(p.x) - 1.28) * 1.45, p.y * 2.5);
    float blush = 1.0 - smoothstep(0.0, 1.0, length(cheek));
    float warmth = smoothstep(0.075, 0.39, heartAge);
    return base * (1.0 + vec3(0.02, -0.32, -0.19) * heart * blush * warmth);
  }

  vec3 color = base;
  if (star > 0.0) {
    vec2 center = p - vec2(0.113, 0.016);
    float pulse = sin(age * 8.5);
    float large = sparkle(center, vec2(0.255, 0.35) * (1.0 + 0.042 * sin(age * 5.8)));
    float left = sparkle(p - vec2(-0.254, -0.064), vec2(0.106, 0.145) * (1.0 + 0.15 * pulse));
    float right = sparkle(p - vec2(0.30, -0.197), vec2(0.076, 0.105) * (1.0 - 0.18 * pulse));
    float sparks = max(fillMark(left) * (0.80 + 0.20 * pulse), fillMark(right) * (0.78 - 0.22 * pulse));
    vec3 gold = mix(vec3(1.0, 0.56, 0.11), vec3(1.0, 0.99, 0.89), smoothstep(-0.33, 0.08, center.y));
    float halo = 1.0 - smoothstep(0.0, 0.39, length(center));
    color = mix(color, diffuse * vec3(0.72, 0.40, 1.0), star * halo * 0.26);
    color = mix(color, diffuse * vec3(0.29, 0.11, 0.44), star * fillMark(large - 0.19) * 0.74);
    color = mix(color, diffuse * gold, star * fillMark(large));
    color = mix(color, diffuse * vec3(1.0, 0.97, 0.79), star * sparks);
  }
  if (heart > 0.0) {
    // 第一拍弹起、回收，第二拍略轻，再慢慢落稳，留一小段呼吸间隙。
    float t = mod(heartAge, 1.28);
    float rise = smoothstep(0.07, 0.21, t) - smoothstep(0.21, 0.33, t);
    float recoil = smoothstep(0.21, 0.33, t) - smoothstep(0.33, 0.44, t);
    float rebound = smoothstep(0.33, 0.44, t) - smoothstep(0.44, 0.76, t);
    float beat = rise - 1.26 * recoil + 0.64 * rebound;
    float size = 1.0 + 0.053 * beat - 0.16 * (1.0 - smoothstep(0.055, 0.21, heartAge));
    vec2 q = (p - vec2(0.035, 0.019 + 0.009 * beat)) / (vec2(0.224, 0.25) * size);
    float sweep = mix(-1.55, 1.55, smoothstep(0.11, 0.57, t));
    float sheen = 1.0 - smoothstep(0.05, 0.47, abs(q.x - sweep));
    q.x = abs(q.x);
    float lobe = length(q - vec2(0.5, 0.45)) - 0.53;
    float point = 0.806 * q.x - 0.592 * (q.y + 1.12);
    float d = max(point, min(lobe, max(q.x - 0.927, q.y - 0.45)));
    vec3 pink = mix(vec3(1.0, 0.16, 0.38), vec3(1.0, 0.70, 0.84), smoothstep(-1.0, 1.12, q.y));
    // 只在心形上弧内侧掠过一线反光，保留两个圆瓣之间的凹口。
    float rim = (1.0 - smoothstep(0.02, 0.20, abs(lobe + 0.16))) * smoothstep(0.35, 0.60, q.y);
    pink = mix(pink, vec3(1.0, 0.98, 0.95), 0.94 * rim * sheen);
    color = mix(color, diffuse * vec3(0.55, 0.10, 0.28), heart * fillMark(d - 0.072) * 0.80);
    color = mix(color, diffuse * pink, heart * fillMark(d));
  }
  return mix(color, base, layer > 1.5 ? 0.22 : 0.0);
}
`;

// 眼、脸共享这份局部材质。复用角色原有的深度、遮挡、换肤和释放流程，无新增绘制或纹理。
function layer(eyes, face) {
  if (eyes.material.userData.expression) return eyes.material.userData.expression;
  const span = coordinates(eyes, face);
  if (!span) return;
  const material = eyes.material.clone(), value = new T.Vector3();
  material.userData.expression = value;
  material.userData.heartAge = { value: 0 };
  material.defaultAttributeValues = { reflectionDelta: [0, 0, 0] };
  // 保留原有材质流程，在顶点和颜色阶段叠加互动眼神。
  material.onBeforeCompile = (shader) => {
    shader.uniforms.expression = { value };
    shader.uniforms.heartAge = material.userData.heartAge;
    shader.uniforms.eyeSpan = { value: span };
    shader.vertexShader = `
      attribute vec3 expressionUV, reflectionDelta;
      varying vec3 vExpressionUV;
      uniform vec3 expression;
      uniform vec4 eyeSpan;
    ` + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vExpressionUV = expressionUV;
      if (expressionUV.z == 2.0 || expressionUV.z == 3.0) {
        vec3 delta = reflectionDelta * expression.y * (expressionUV.z == 2.0 ? 0.32 : 0.21);
        vExpressionUV.xy += delta.xy;
        transformed += delta * vec3(position.x < 0.0 ? eyeSpan.xy : eyeSpan.zw, 1.0);
      }
    `);
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', ink + '\nvoid main() {')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = paintEyes(diffuseColor.rgb);');
  };
  eyes.material = face.material = material;
  return value;
}

// 只为龙娘绑定星光和爱心，眨眼时按睁眼程度淡出。
export function specialEyes(actor) {
  if (actor.object?.name !== 'DragonGirlActor') return;
  const eyes = actor.model.getObjectByName('Eyes'), face = actor.model.getObjectByName('Face');
  const value = eyes && face && layer(eyes, face);
  if (!value) return;
  const heartAge = eyes.material.userData.heartAge;
  return (emotion, awake) => {
    const signal = emotion?.specialEyes;
    const visible = signal ? awake * smooth((awake - 0.46) / 0.48) : 0;
    if (!visible) {
      value.set(0, 0, 0);
      heartAge.value = 0;
      return 0;
    }
    const star = signal.star ?? (signal.kind === 'star' ? signal.weight : 0);
    const heart = signal.heart ?? (signal.kind === 'heart' ? signal.weight : 0);
    value.set(star * visible, heart * visible, signal.age ?? emotion.age ?? 0);
    heartAge.value = heart ? signal.heartAge ?? value.z : 0;
    return Math.min(1, star + heart) * visible;
  };
}
