import * as T from './vendor/three.module.min.js';
import { drawPrint } from './prints.js';

// 装修材质固定种子，切换视角和恢复存档时不会随机换纹理。
export function random(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

// 用本地画布生成可平铺的纹理，不读取外部资源。
export function texture(width, height, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d'), width, height);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = 4;
  return map;
}

// 在整块木板内叠加不同深浅的年轮、细纹与板缝。
export function timber(deck = false, solid = false) {
  const rand = random(89);
  return texture(1024, 1024, (c, w, h) => {
    const n = solid ? 1 : deck ? 19 : 14,
      step = h / n;
    for (let row = 0; row < n; row++) {
      const y = row * step;
      c.fillStyle = solid ? '#945f42' : deck ? '#664631' : '#644031';
      c.fillRect(0, y, w, step + 1);
      const plank = solid || deck ? w : 512;
      const start = solid || deck ? 0 : -((row * 197) % plank);
      for (let x = start; x < w; x += plank) {
        c.fillStyle = 'rgba(246,193,135,' + (0.138 + rand() * 0.228) + ')';
        c.fillRect(x, y, plank, step);
        for (let i = 0; i < step * 1.55; i++) {
          const v = rand() * step;
          c.strokeStyle = rand() < 0.45 ? 'rgba(255,233,178,.081)' : 'rgba(54,30,27,.099)';
          c.beginPath();
          c.moveTo(x, y + v);
          c.bezierCurveTo(x + 160, y + v + rand() * 7, x + plank - 180, y + v - rand() * 6, x + plank, y + v);
          c.lineWidth = 0.2 + rand() * 1.6;
          c.stroke();
        }
        if (!solid) {
          c.strokeStyle = deck ? 'rgba(43,26,24,.66)' : 'rgba(59,32,22,.32)';
          c.lineWidth = deck ? 4 : 2;
          c.strokeRect(x, y, plank, step);
          c.fillStyle = 'rgba(255,234,190,.34)';
          c.fillRect(x, y + 2, plank, 1);
        }
      }
    }
  });
}

// 地毯留出滚边，并用细密织物纹路区分木地板和软装。
function textile() {
  const rand = random(11);
  return texture(768, 512, (c, w, h) => {
    c.fillStyle = '#e6d2ba';
    c.fillRect(0, 0, w, h);
    for (const [x, y, r, color] of [
      [-50, 420, 336, '#c7b39f'],
      [310, 286, 224, '#eeddc7'],
      [630, 52, 186, '#c9beb8'],
      [540, 470, 160, '#d6b192'],
    ]) {
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fillStyle = color;
      c.fill();
    }
    for (let i = 0; i < 10; i++) {
      c.beginPath();
      c.arc(614, 164, 146 + 8 * i, 0, Math.PI * 2);
      c.lineWidth = 1.6;
      c.strokeStyle = '#aa8d727a';
      c.stroke();
    }
    for (let i = 0; i < 53000; i++) {
      c.fillStyle = rand() > 0.5 ? '#fffcde45' : '#84665336';
      c.fillRect(rand() * w, rand() * h, 1, 2.5);
    }
    c.lineWidth = 5;
    c.strokeStyle = '#9c8068';
    c.strokeRect(12, 12, w - 24, h - 24);
    c.lineWidth = 3;
    c.strokeStyle = '#fff2db';
    c.strokeRect(19, 19, w - 38, h - 38);
  });
}

// 书桌屏幕、墙画和地平线都由程序绘制，画作使用独立的低饱和色组。
export function artwork(type) {
  const rand = random(17);
  return texture(512, 360, (c, w, h) => {
    c.fillStyle = type === 'screen' ? '#302e4d' : '#f8e8ce';
    c.fillRect(0, 0, w, h);
    if (type === 'screen') {
      c.fillStyle = '#23253a';
      c.fillRect(0, 0, 74, h);
      c.fillRect(0, 0, w, 24);
      for (let i = 0; i < 19; i++) {
        const x = 94 + Math.floor(rand() * 4) * 16;
        c.fillStyle = ['#93d6cc', '#cf9bf5', '#e2dcff', '#fec586'][i % 4];
        c.fillRect(x, 42 + i * 15, 40 + rand() * 210, 6);
        c.fillRect(8, 40 + i * 16, 44 * rand() + 10, 4);
      }
      return;
    }
    drawPrint(c, w, h, type, rand);
  });
}

// 几何体和材质以尺寸或颜色共享，避免每本书和每片叶子都创建一份缓冲区。
export function workshop() {
  const cache = new Map(),
    paints = new Map();
  const oak = timber(false, true);
  const wood = surface('#fff2df', { map: oak, roughness: 0.49, bumpMap: oak, bumpScale: 0.003 });
  const darkWood = surface('#956c5d', { map: oak, roughness: 0.45, bumpMap: oak, bumpScale: 0.004 });
  const stoneMap = stone();
  const marble = surface('#fff9ef', { map: stoneMap, roughness: 0.34, bumpMap: stoneMap, bumpScale: 0.0024 });
  const rug = surface('#ffffff', { map: textile() });
  const glass = surface('#acc9d6', {
    transparent: true,
    opacity: 0.108,
    depthWrite: false,
    side: T.DoubleSide,
    roughness: 0.17,
    metalness: 0.18,
  });
  // 低角度的玻璃比正视时更明显，窗边随观察方向出现天空色的高光。
  glass.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      float grazing=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
      diffuseColor.a=clamp(diffuseColor.a+grazing*.244,0.,.34);
      outgoingLight+=vec3(.133,.178,.241)*grazing;
      #include <opaque_fragment>
    `,
    );
  };
  const brass = surface('#efb96d', { metalness: 0.72, roughness: 0.26 });
  const bulb = new T.MeshBasicMaterial({ color: new T.Color('#fff0bf').multiplyScalar(2.2) });
  const ink = '#34303a',
    cream = '#f8ead3',
    walnut = '#865038';
  // 亮部光晕与镜面由场景在每个视角中更新。
  const mist = texture(96, 96, (c, w, h) => {
    const g = c.createRadialGradient(48, 48, 0, 48, 48, 48);
    for (const [p, a] of [
      [0, 0.9],
      [0.19, 0.58],
      [0.52, 0.124],
      [1, 0],
    ])
      g.addColorStop(p, 'rgba(255,207,133,' + a + ')');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });
  const halo = new T.SpriteMaterial({
    map: mist,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    opacity: 0.1,
  });
  const mirror = new T.MeshBasicMaterial({ color: '#c6ced1' });
  const axis = new T.Vector3(0, 1, 0);
  // 柔软的接触阴影会跟随家具一起移动，夜间不依赖直射光。
  const soft = texture(128, 128, (c, w, h) => {
    const g = c.createRadialGradient(64, 64, 2, 64, 64, 64);
    g.addColorStop(0, 'rgba(40,20,22,.68)');
    g.addColorStop(0.63, 'rgba(40,20,22,.33)');
    g.addColorStop(1, 'rgba(40,20,22,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });
  // 材质默认以哑光为主，少数玻璃、黄铜、灯具单独设置。
  function surface(color, options = {}) {
    return new T.MeshStandardMaterial({ color, roughness: 0.82, ...options });
  }
  // 相同色号共用材质，传入专门创建的贴图材质则直接使用。
  function paint(color) {
    if (color.isMaterial) return color;
    if (!paints.has(color)) paints.set(color, surface(color));
    return paints.get(color);
  }
  // 重复造型只计算一次，所有几何均为本地模型。
  function geometry(key, build) {
    if (!cache.has(key)) cache.set(key, build());
    return cache.get(key);
  }
  // 局部坐标组让门窗、成套家具和桌面物件跟随父节点。
  function group(parent, x = 0, y = 0, z = 0, angle = 0) {
    const g = new T.Group();
    g.position.set(x, y, z);
    g.rotation.y = angle;
    parent.add(g);
    return g;
  }
  // 透明玻璃和自发光面不投影，避免出现整面窗框黑影。
  function mesh(parent, geo, color, x, y, z) {
    const m = new T.Mesh(geo, paint(color));
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = !m.material.transparent && !m.material.isMeshBasicMaterial;
    parent.add(m);
    return m;
  }
  // 对方体棱边做圆角，保留大平面，家具近景有连续的转角高光。
  function block(parent, x, y, z, w, h, d, color, r = 0) {
    const geo = geometry([w, h, d, r].join('/'), () => {
      const n = r ? 5 : 1;
      const geom = new T.BoxGeometry(w, h, d, n, n, n);
      if (!r) return geom;
      const radius = Math.min(w * 0.495, h * 0.495, d * 0.495, r);
      const p = geom.attributes.position,
        normal = geom.attributes.normal;
      const bound = new T.Vector3(w, h, d).multiplyScalar(0.5).subScalar(radius);
      const v = new T.Vector3(),
        base = new T.Vector3();
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        // 每条棱只让最外两段过渡，保持小圆角也有足够采样点。
        for (const a of ['x', 'y', 'z']) {
          const ratio = Math.round((5 * v[a]) / (bound[a] + radius));
          const s = Math.sign(ratio);
          base[a] = bound[a] * s;
          v[a] = s * (Math.abs(ratio) === 5 ? 1 : Math.abs(ratio) === 3 ? 0.47 : 0);
        }
        v.normalize();
        normal.setXYZ(i, v.x, v.y, v.z);
        base.addScaledVector(v, radius);
        p.setXYZ(i, base.x, base.y, base.z);
        // 斜面收边后仍按所在面的物理宽度采样，避免织物和木纹挤在圆角里。
        const side = Math.floor(i / ((n + 1) * (n + 1)));
        const uv = geom.attributes.uv;
        const a = side < 2 ? base.z / d : base.x / w;
        const b = side === 2 || side === 3 ? base.z / d : base.y / h;
        uv.setXY(i, 0.5 + (side === 0 || side === 5 ? -a : a), 0.5 + (side === 2 ? -b : b));
      }
      return geom;
    });
    return mesh(parent, geo, color, x, y, z);
  }
  // 圆柱也可做成锥台，用于花盆、吊灯和椅脚。
  function tube(parent, x, y, z, rt, h, color, rb = rt, n = 24) {
    return mesh(
      parent,
      geometry('tube' + [rt, h, rb, n], () => new T.CylinderGeometry(rt, rb, h, n)),
      color,
      x,
      y,
      z,
    );
  }
  // 可缩放的椭球用于靠垫、叶片和角色造型。
  function oval(parent, x, y, z, w, h, d, color) {
    const m = mesh(
      parent,
      geometry('sphere', () => new T.SphereGeometry(1, 16, 12)),
      color,
      x,
      y,
      z,
    );
    m.scale.set(w, h, d);
    return m;
  }
  // 以两个端点定义斜撑、枝条、灯具支架。
  function rod(parent, a, b, r, color, tip = r) {
    const v = new T.Vector3(...a),
      end = new T.Vector3(...b),
      dir = end.clone().sub(v),
      mid = v.lerp(end, 0.5);
    const m = tube(parent, mid.x, mid.y, mid.z, tip, dir.length(), color, r, 9);
    m.quaternion.setFromUnitVectors(axis, dir.normalize());
    return m;
  }
  // 圆环用于镜框、托盘和藤椅边沿。
  function ring(parent, x, y, z, r, line, color, flat = true) {
    const meshRing = mesh(
      parent,
      geometry('ring' + [r, line], () => new T.TorusGeometry(r, line, 8, 40)),
      color,
      x,
      y,
      z,
    );
    if (flat) meshRing.rotation.x = Math.PI / 2;
    return meshRing;
  }
  // 用透明平面表现家具下沿的环境遮蔽。
  function shade(parent, x, y, z, w, d, opacity = 0.61) {
    const mat = new T.MeshBasicMaterial({ map: soft, transparent: true, opacity, depthWrite: false });
    const floor = mesh(
      parent,
      geometry('shadow', () => new T.PlaneGeometry(1, 1)),
      mat,
      x,
      y,
      z,
    );
    floor.rotation.x = -Math.PI / 2;
    floor.scale.set(w, d, 1);
    return floor;
  }
  return {
    wood,
    darkWood,
    marble,
    halo,
    mirror,
    rug,
    glass,
    brass,
    bulb,
    ink,
    cream,
    walnut,
    surface,
    paint,
    group,
    mesh,
    block,
    tube,
    oval,
    rod,
    ring,
    shade,
  };
}

// 细布、陶土和天鹅绒都用低对比的织纹，在近景留下材质差别。
export function fabric(color, grain = 0.18) {
  const rand = random(3);
  const map = texture(256, 256, (c, w, h) => {
    c.fillStyle = '#fcfaf6';
    c.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 2)
      for (let x = 0; x < w; x += 2) {
        c.fillStyle = 'rgba(73,60,63,' + rand() * grain + ')';
        c.fillRect(x, y, 1.25, 2.75);
      }
  });
  map.repeat.set(3, 3);
  return new T.MeshStandardMaterial({ color, map, bumpMap: map, bumpScale: 0.0026, roughness: 0.94 });
}

// 浅色洞石的斜纹、发丝裂理和微小气孔使用可重复的材质，不从网络取样。
export function stone() {
  const rand = random(92);
  return texture(768, 512, (c, w, h) => {
    c.fillStyle = '#efe4d6';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 420; i++) {
      let x = rand() * w * 1.65 - w * 0.45,
        y = -1,
        theta = (rand() - 0.47) * 0.86;
      c.beginPath();
      c.moveTo(x, y);
      for (let j = 0; j < 125; j++) {
        theta = theta * 0.81 + (rand() - 0.5) * 0.36;
        x += Math.sin(theta) * 5 + 1.9;
        y += 4.36;
        c.lineTo(x, y);
      }
      c.strokeStyle = i % 4 === 0 ? 'rgba(140,112,100,.11)' : 'rgba(255,253,248,.17)';
      c.lineWidth = i % 9 === 0 ? rand() * 9 + 0.8 : rand() * 1.55 + 0.33;
      c.stroke();
    }
    for (let i = 0; i < 23000; i++) {
      c.fillStyle = rand() > 0.47 ? 'rgba(99,73,48,.074)' : 'rgba(255,255,255,.34)';
      c.fillRect(rand() * w, rand() * h, 0.37 + rand() * 1.65, 0.77 + rand());
    }
  });
}

// 同一视图的材质共享时间段与光照参数，开关灯不触发重新编译。
export function interiorLight() {
  const night = { value: 0 },
    golden = { value: 0 },
    sun = { value: new T.Vector2(0.63, 0.75) };
  const seen = new WeakSet();
  // 在标准物理材质的高光与阴影之后添加玻璃采光、踢脚线及灯具的局部反射。
  function extend(root) {
    root.traverse((obj) => {
      const mat = obj.material;
      if (!mat?.isMeshStandardMaterial || mat.transparent || seen.has(mat)) return;
      seen.add(mat);
      // 按世界高度选择楼层，移动家具或上下切层都能共享同一份着色程序。
      mat.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, { uNight: night, uGold: golden, uSun: sun });
        shader.vertexShader =
          'varying vec3 roomPosition;\n' +
          shader.vertexShader.replace(
            '#include <worldpos_vertex>',
            '#include <worldpos_vertex>\nroomPosition=(modelMatrix*vec4(transformed,1.0)).xyz;',
          );
        shader.fragmentShader =
          'varying vec3 roomPosition;uniform float uNight;uniform float uGold;uniform vec2 uSun;\n' +
          shader.fragmentShader.replace(
            '#include <opaque_fragment>',
            `
        vec3 p=roomPosition;
        float level=clamp(floor((p.y+.14)/3.36),0.,2.);
        p.y-=level*3.36;
        float wallZ=level>1.5?-.29:3.65;
        float edge=level<.5?7.65:3.65;
        float wallDistance=min(abs(8.55-abs(p.x-.65)),abs(p.z+5.65));
        float floorGlow=(1.-smoothstep(0.,.45,max(p.y,0.)))*smoothstep(-.071,.005,p.y);
        float inside=1.-smoothstep(wallZ-.12,wallZ+.08,p.z);
        float ao=1.-floorGlow*(.074+.311*exp(-wallDistance*3.19))-.103*exp(-wallDistance*2.15);
        float farWall=exp(-abs(p.z+5.65)*2.7);
        float upperTrim=exp(-abs(p.y-2.789)*5.412);
        float hallway=level<.5?abs(p.z+1.17):abs(p.z+.91);
        ao*=1.-.097*exp(-hallway*5.)*inside*floorGlow;
        // 窗外投影随太阳角度移动，保留宽门洞的日照。
        float travel=max(0.,wallZ-p.z);
        vec2 win=vec2(p.x+uSun.x*travel,p.y+uSun.y*travel);
        float cell=abs(fract((win.x-.65)/1.452+.5)-.5);
        float frame=mix(.22,1.,smoothstep(.006,.052+travel*.002,cell));
        float opening=smoothstep(.92,1.32,abs(win.x-.5));
        float paneLight=(1.-smoothstep(2.84,3.22,win.y))*mix(1.,frame,opening);
        float sunbeam=mix(1.,paneLight,inside);
        vec3 bounce=mix(vec3(.752,.789,.882),vec3(.779,.751,.857),uGold);
        vec3 sunlight=mix(vec3(.51,.385,.21),vec3(.854,.537,.279),uGold);
        outgoingLight*=ao*mix(bounce+sunlight*sunbeam,vec3(.98,.94,1.),uNight);
        float trim=exp(-abs(p.y-2.91)*4.)*exp(-wallDistance*2.3);
        float feet=exp(-abs(p.z-wallZ)*5.)+exp(-abs(p.z-edge)*6.);
        float lit=.18+uGold*.43+uNight*.88;
        outgoingLight+=diffuseColor.rgb*vec3(1.,.52,.225)*(trim*.55+feet*.32*floorGlow)*lit;
        float glow=exp(-abs(edge-.167-p.z)*3.36)*pow(.51+.49*cos((p.x-.65)*4.777),4.);
        float garden=level>1.5?1.:0.;
        float nearRail=abs(p.z-edge);
        float lampPost=exp(-wallDistance*2.784)*exp(-abs(p.y-1.042)*2.54);
        float backlight=upperTrim*farWall;
        // 踢脚线和露台嵌灯把亮度留在地板与灯座附近，向下的包边不透光。
        outgoingLight+=diffuseColor.rgb*vec3(.521,.252,.081)*(backlight+.26*lampPost)*lit;
        outgoingLight+=vec3(.158,.068,.016)*exp(-nearRail*1.65)*floorGlow*lit*(.6+.42*garden);
        glow*=smoothstep(-.015,.032,p.y+nearRail*.233);
        outgoingLight+=vec3(1.,.53,.223)*glow*.417*floorGlow*(uNight+.31*uGold);
        #include <opaque_fragment>
      `,
          );
      };
    });
  }
  // 庭院和室内材质始终跟随同一束平行光。
  function set(time, direction) {
    night.value = time === 'night' ? 1 : 0;
    golden.value = time === 'golden' ? 1 : 0;
    sun.value.set(direction.x / direction.z, direction.y / direction.z);
  }
  return { extend, set };
}

// 按物件、墙段与材质合并静态网格，保留贴图、金属度和线性顶点颜色。
// 透明面单独排序，场景中可移动的家具不会被并入地板。
export function batchDetails(root) {
  const groups = new Map();
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert();
  root.traverse((item) => {
    const m = item.material;
    if (
      !item.isMesh ||
      item.isInstancedMesh ||
      !m ||
      m.transparent ||
      m.vertexColors ||
      Array.isArray(m) ||
      !item.geometry.attributes.normal ||
      item.userData.independent
    )
      return;
    const solid =
      m.isMeshStandardMaterial &&
      !m.map &&
      !m.metalness &&
      !m.emissive.getHex() &&
      m.side === T.FrontSide &&
      m.roughness === 0.82;
    const key = [solid ? 'solid' : m.id, item.castShadow, item.receiveShadow].join('/');
    if (!groups.has(key)) groups.set(key, { items: [], solid });
    groups.get(key).items.push(item);
  });
  for (const { items, solid } of groups.values()) {
    if (items.length < 2) continue;
    const count = items.reduce((sum, item) => sum + item.geometry.attributes.position.count, 0);
    const indexCount = items.reduce(
      (sum, item) => sum + (item.geometry.index?.count ?? item.geometry.attributes.position.count),
      0,
    );
    const pos = new Float32Array(count * 3),
      normal = new Float32Array(count * 3);
    const color = solid ? new Float32Array(count * 3) : null,
      uv = solid ? null : new Float32Array(count * 2);
    const idx = count > 65535 ? new Uint32Array(indexCount) : new Uint16Array(indexCount);
    const v = new T.Vector3();
    let base = 0,
      offset = 0;
    for (const item of items) {
      const transform = new T.Matrix4().multiplyMatrices(inverse, item.matrixWorld);
      const direction = new T.Matrix3().getNormalMatrix(transform);
      const { position, normal: src, uv: coords } = item.geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        const at = (base + i) * 3;
        v.fromBufferAttribute(position, i).applyMatrix4(transform).toArray(pos, at);
        v.fromBufferAttribute(src, i).applyNormalMatrix(direction).toArray(normal, at);
        if (color) item.material.color.toArray(color, at);
        if (uv && coords) {
          uv[(base + i) * 2] = coords.getX(i);
          uv[(base + i) * 2 + 1] = coords.getY(i);
        }
      }
      const index = item.geometry.index;
      for (let i = 0; i < (index?.count ?? position.count); i++) idx[offset++] = base + (index ? index.getX(i) : i);
      base += position.count;
      item.removeFromParent();
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.BufferAttribute(pos, 3));
    geometry.setAttribute('normal', new T.BufferAttribute(normal, 3));
    if (color) geometry.setAttribute('color', new T.BufferAttribute(color, 3));
    if (uv) geometry.setAttribute('uv', new T.BufferAttribute(uv, 2));
    geometry.setIndex(new T.BufferAttribute(idx, 1));
    const details = new T.Mesh(
      geometry,
      solid ? new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }) : items[0].material,
    );
    details.castShadow = items[0].castShadow;
    details.receiveShadow = items[0].receiveShadow;
    root.add(details);
  }
}
