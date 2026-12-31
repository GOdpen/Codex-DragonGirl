import * as T from './vendor/three.module.min.js';
import { scenery } from './scenery.js';
import { texture } from './materials.js';
import { trafficFlow } from './traffic.js';
import { streetLayout, localTraffic } from './street-layout.js';

// 运动模型只在相应的场景存在。局部坐标原点位于轮胎或船底，正 X 是前进方向。
function pivot(parent, x = 0, y = 0, z = 0) {
  const part = new T.Object3D();
  part.position.set(x, y, z);
  parent.add(part);
  return part;
}

// 夜间头灯和红色刹车灯以局部光斑贴近道路，避免每辆车增加一组点光源。
function pools() {
  const map = texture(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 1, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,.91)');
    g.addColorStop(0.54, 'rgba(255,255,255,.43)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });
  const contact = new T.MeshBasicMaterial({ map, transparent: true, opacity: 0.749, depthWrite: false });
  const cone = texture(96, 64, (c, w, h) => {
    for (let i = 0; i < w; i++) {
      const k = i / w;
      const gradient = c.createLinearGradient(0, 0, 0, h);
      for (const t of [0, 0.29, 0.5, 0.71, 1]) {
        const strength = Math.pow(1 - Math.abs(t * 2 - 1), 0.674) * (1 - k) ** 1.48 * Math.min(1, k * 12);
        gradient.addColorStop(t, 'rgba(255,255,255,' + strength + ')');
      }
      c.fillStyle = gradient;
      c.fillRect(i, h * (1 - k) * 0.32, 1, h * (0.36 + k * 0.64));
    }
  });
  const beam = new T.MeshBasicMaterial({
    map: cone,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  return { contact, beam };
}

// 动态模型与郊外底图的渐隐范围相接。道路融入远景之前收起车辆和船尾水纹。
function horizonSize({ x, z }) {
  const t = Math.max(0, Math.min(1, (Math.max(Math.abs(x), Math.abs(z)) - 65) / 14));
  return Math.max(0.0001, 1 - t * t * (3 - 2 * t));
}

// 六种车身共用一套转向与制动逻辑。区分厢式货车、出租车、掀背车和轿车。
function motor(root, mini, car, mats) {
  const cab = pivot(root),
    brake = pivot(cab);
  const color = ['#efa239', '#f3eedd', '#cb5140', '#48a199', '#f2e3bc', '#708bc1'][car.type];
  const h = car.half,
    glass = '#364d65',
    rim = '#b3bcc0';
  const van = car.type === 1 || car.type === 5;
  mini.bind(cab, (m) => {
    m.box(0, 0.012, 0, h * 2.83, 0.002, 0.598, '#19202d', mats.contact);
    m.box(0, 0.121, 0, h * 1.97, 0.133, 0.349, color);
    m.box(0, 0.074, 0, h * 1.991, 0.047, 0.338, '#424958');
    m.box(0.284, 0.185, 0, 0.135, 0.025, 0.311, color, m.silk);
    if (van) {
      m.box(-0.108, 0.269, 0, h * 1.364, 0.222, 0.341, car.type === 1 ? '#eee6d4' : '#4c72a8');
      m.box(0.222, 0.238, 0, 0.187, 0.146, 0.334, glass, m.silk);
      m.box(0.19, 0.324, 0, 0.218, 0.034, 0.342, color);
      m.box(-0.107, 0.384, 0, h * 1.292, 0.022, 0.347, color);
      for (const s of [-1, 1]) {
        m.box(-0.142, 0.265, s * 0.173, 0.403, 0.061, 0.006, car.type === 1 ? '#248675' : '#ffdda5');
        m.box(-0.113, 0.404, s * 0.121, 0.434, 0.017, 0.015, rim);
      }
    } else {
      m.box(-0.029, 0.229, 0, 0.459, 0.112, 0.317, glass, m.silk);
      m.tilt(0.207, 0.232, 0, 0.024, 0.173, 0.304, glass, 0, 0.807, m.silk);
      m.tilt(-0.254, 0.231, 0, 0.027, 0.154, 0.299, glass, 0, -0.693, m.silk);
      m.box(-0.032, 0.302, 0, 0.397, 0.039, 0.309, color, m.silk);
      if (car.type === 0) m.box(-0.046, 0.341, 0, 0.087, 0.049, 0.162, '#c7fff3', m.lamp);
    }
    for (const s of [-1, 1]) {
      if (!van) m.box(-0.023, 0.244, s * 0.161, 0.033, 0.101, 0.014, color);
      m.box(h - 0.014, 0.142, s * 0.112, 0.034, 0.052, 0.084, '#fff2c4', m.lamp);
      m.beam([s * 0.25, 0.087, -0.178], [s * 0.25, 0.087, 0.178], 0.084, '#28303a', m.neutral, false, 12);
      m.box(-h + 0.006, 0.125, s * 0.118, 0.032, 0.055, 0.053, '#a02925');
      for (const side of [-1, 1])
        m.beam([s * 0.25, 0.087, side * 0.177], [s * 0.25, 0.087, side * 0.185], 0.044, rim, m.silk);
    }
    m.box(h - 0.001, 0.094, 0, 0.015, 0.043, 0.128, '#335985');
    for (const s of [-1, 1]) m.box(0.775, 0.017, s * 0.137, 0.864, 0.005, 0.466, '#ffeba1', mats.beam);
  });
  mini.bind(brake, (m) => {
    for (const s of [-1, 1]) m.box(-h - 0.002, 0.126, s * 0.118, 0.037, 0.061, 0.063, '#ff3827', m.lamp);
    m.box(-h - 0.045, 0.019, 0, 0.438, 0.006, 0.537, '#ff4735', mats.beam);
  });
  // 绕地面法线转向后再根据前后轮连线调整车身坡度。
  return () => {
    cab.position.set(car.x, car.y, car.z);
    cab.scale.setScalar(horizonSize(car));
    cab.rotation.set(0, car.yaw, car.tilt, 'YXZ');
    brake.scale.setScalar(car.braking ? 1 : 0.0001);
  };
}

// 小客轮保留有弧度的外壳、驾驶室、两侧舷窗、烟囱和航行灯。尾迹从船尾向后展开。
function ferry(root, mini, boat, index) {
  const deck = pivot(root),
    trail = pivot(root);
  const tone = ['#2a7e8f', '#b14a33', '#525e89', '#2b866a'][index % 4];
  mini.bind(deck, (m) => {
    m.orb(0, 0.048, 0, 0.678, 0.106, 0.231, tone);
    m.orb(0.029, 0.119, 0, 0.644, 0.064, 0.232, '#f7e4bf');
    m.box(-0.027, 0.229, 0, 0.876, 0.143, 0.348, '#f1e4c7');
    m.box(0.412, 0.242, 0, 0.038, 0.091, 0.307, '#406473', m.silk);
    m.box(-0.028, 0.327, 0, 0.975, 0.051, 0.397, tone);
    m.box(0.092, 0.35, 0, 0.411, 0.041, 0.243, '#ede1be');
    m.can(-0.274, 0.389, 0, 0.053, 0.116, '#9f4635');
    m.can(-0.274, 0.452, 0, 0.061, 0.023, '#313943');
    for (const s of [-1, 1]) {
      for (let j = -2; j <= 2; j++) m.box(j * 0.156, 0.237, s * 0.178, 0.117, 0.079, 0.021, '#80afbd', m.panes);
      m.orb(0.428, 0.33, s * 0.175, 0.019, 0.024, 0.021, s > 0 ? '#77e99b' : '#ff5a45', m.lamp);
      m.beam([-0.57, 0.128, s * 0.192], [0.505, 0.128, s * 0.192], 0.021, '#e8d0ac');
    }
  });
  mini.bind(trail, (m) => {
    for (const s of [-1, 1]) {
      for (let j = 0; j < 6; j++) {
        const x = -0.402 - j * 0.254;
        const a = s * (0.151 + Math.sqrt(j) * 0.149),
          b = s * (0.151 + Math.sqrt(j + 1) * 0.149);
        m.beam([x, 0.012, a], [x - 0.214, 0.012, b], 0.021 - j * 0.002, '#c2eae6');
        if (j < 4) m.beam([x - 0.167, 0.009, a * 0.573], [x - 0.361, 0.009, b * 0.573], 0.012, '#8ed2d4');
      }
    }
  });
  // 水线与船底分离，船身随波起伏时尾迹保持在水面上。
  return (time) => {
    const extent = horizonSize(boat);
    deck.position.set(boat.x, boat.y, boat.z);
    deck.scale.setScalar(extent);
    deck.rotation.set(0, boat.yaw, boat.tilt, 'YXZ');
    trail.position.set(boat.x, 0, boat.z);
    trail.rotation.y = boat.yaw;
    trail.scale
      .set(1 + 0.064 * Math.sin(4 * time + boat.phase), 1, 1 + 0.087 * Math.cos(4 * time + boat.phase))
      .multiplyScalar(extent);
  };
}

// 路口地面保留静态灯杆，每个方向只有当前放行、即将变灯或等待的灯珠发光。
function signal(root, mini, fixed, gate, slot) {
  const { x, z, yaw, axis } = slot;
  const pole = fixed.at(x, 0, z, yaw);
  pole.can(0, 0.394, 0, 0.025, 0.838, '#435159');
  pole.box(0, 0.871, 0, 0.139, 0.418, 0.166, '#2c353d');
  const bulbs = ['#f24136', '#ffd75f', '#3cf2ad'].map((color, i) => {
    const light = pivot(root, x, 0.984 - i * 0.119, z);
    light.rotation.y = yaw;
    mini.bind(light, (m) => {
      m.orb(-0.074, 0, 0, 0.034, 0.048, 0.049, color, m.lamp);
      m.orb(0, 0.015, 0, 0.074, 0.04, 0.091, color, m.lamp);
    });
    return light;
  });
  return () => {
    const blocked = gate.axis !== axis || gate.held === 1 - axis;
    const on = blocked ? 0 : gate.amber ? 1 : 2;
    for (let i = 0; i < bulbs.length; i++) bulbs[i].scale.setScalar(i === on ? 1 : 0.0001);
  };
}

// 轮毂和辐条随轴旋转。每个座舱悬挂在自己的轮缘坐标，并以相反角速度保持水平。
function ferris(root, mini, fixed, [x, z, yaw]) {
  const y = 3.04,
    r = 2.54;
  const support = fixed.at(x, 0, z, yaw);
  const axle = pivot(root, x, y, z);
  axle.rotation.y = yaw;
  const wheel = pivot(axle);
  for (const s of [-1, 1])
    for (const side of [-1, 1]) support.beam([side * 1.104, 0, s * 0.54], [0, y, s * 0.192], 0.091, '#bc7153');
  support.beam([0, y, -0.27], [0, y, 0.27], 0.243, '#ec9652');
  const cabins = [];
  mini.bind(wheel, (m) => {
    for (let j = 0; j < 48; j++) {
      const a = (j * Math.PI) / 24,
        b = ((j + 1) * Math.PI) / 24;
      const dx = r * Math.sin(a),
        dy = r * Math.cos(a);
      for (const v of [-0.137, 0.137]) {
        m.beam([dx, dy, v], [r * Math.sin(b), r * Math.cos(b), v], 0.034, '#ffe09a', m.lamp);
        if (j % 2 === 0) m.beam([0, 0, v], [dx, dy, v], 0.016, '#f5e7cc');
      }
      if (j % 3 === 0) cabins.push(pivot(wheel, dx, dy, 0));
    }
  });
  for (const [i, seat] of cabins.entries())
    mini.bind(seat, (m) => {
      const tint = ['#d96146', '#489497', '#e5a354', '#6882ae'][i % 4];
      m.box(0, -0.138, 0, 0.33, 0.259, 0.41, tint);
      m.box(0, -0.104, 0, 0.352, 0.117, 0.449, '#bde1d9', m.panes);
      m.box(0, 0.014, 0, 0.361, 0.061, 0.456, tint);
      for (const s of [-1, 1]) m.box(0, -0.079, s * 0.216, 0.019, 0.208, 0.046, tint);
    });
  return (time) => {
    wheel.rotation.z = time * 0.112;
    for (const seat of cabins) seat.rotation.z = -wheel.rotation.z;
  };
}

// 水珠按抛物线落回喷泉，错开的起点避免同时起落。
function fountain(root, mini, [x, z]) {
  const drops = [];
  for (let i = 0; i < 24; i++) {
    const drop = pivot(root);
    mini.bind(drop, (m) => m.orb(0, 0, 0, 0.028, 0.039, 0.028, '#cdfdfc', m.silk));
    drops.push(drop);
  }
  return (time) => {
    for (const [j, drop] of drops.entries()) {
      const t = (time * 1.245 + j * 0.047) % 1,
        a = (j * Math.PI) / 6,
        r = 0.179 + 0.324 * t;
      drop.position.set(x + Math.cos(a) * r, 0.694 + 0.694 * t - 1.179 * t * t, z + Math.sin(a) * r);
    }
  };
}

// 动态层单独使用更轻的方向光，关掉重复的全场景阴影渲染。
function kineticLayer() {
  const world = new T.Scene(),
    mini = scenery(world),
    root = new T.Group();
  const sky = new T.HemisphereLight('#fff8e4', '#d3b49c', 1.474),
    sun = new T.DirectionalLight('#fff6e3', 1.935);
  sun.position.set(12, 21, 9);
  world.add(sky, sun);
  const mats = pools();
  // 路灯与车灯在黄昏和夜间逐步增强，不需要重新生成交通路线。
  function light(mode) {
    const night = mode === 'night',
      gold = mode === 'golden';
    sky.intensity = night ? 0.79 : 1.612;
    sky.color.set(night ? '#afbfff' : '#fff8ef');
    sun.intensity = night ? 0.842 : gold ? 1.926 : 2.01;
    sun.color.set(night ? '#aec8ff' : gold ? '#ffbb74' : '#ffedd0');
    sun.position.set(...(night ? [-21, 36, 24] : gold ? [-39, 24, 31] : [22, 43, 23]));
    mats.beam.opacity = night ? 0.608 : gold ? 0.237 : 0;
    mini.setTime(mode);
  }
  return { world, mini, root, mats, light };
}

// 使用独立的动态绘制层。静态地标和建筑保留深度，车船驶入桥下、楼后时均按三维位置遮挡。
export function movingDistrict(network, plan, fixed) {
  const { world, mini, root, mats, light } = kineticLayer(),
    flow = trafficFlow(network, plan);
  const apply = [
    ...flow.cars.map((car) => motor(root, mini, car, mats)),
    ...flow.boats.map((boat, i) => ferry(root, mini, boat, i)),
    ...plan.signals.map((slot) => signal(root, mini, fixed, flow.gates[slot.index], slot)),
    ferris(root, mini, fixed, plan.wheel),
    fountain(root, mini, plan.fountain),
  ];
  mini.complete();
  // 共享同一时钟。相机移动时位置仍按经过的真实秒数前进。
  function advance(delta, people) {
    if (delta > 0) flow.advance(delta, people);
    for (const set of apply) set(flow.time);
    root.updateMatrixWorld(true);
  }
  // 减弱动态时保持静止的安全车位，人物仍可过街。
  function park() {
    flow.park();
    advance(0);
  }
  advance(0);
  return { world, advance, light, park, frame: mini.sync };
}

// 蒸汽粒子从两只高汤锅和煮面槽内上升，接近抽油烟罩时消散。生成过程与镜头方向分离。
function steam(world) {
  const sources = [
    [-2.509, 1.495, -3.017],
    [-1.647, 1.397, -3.017],
    [-0.381, 1.054, -3.02],
  ];
  const points = [],
    seed = [];
  for (const p of sources)
    for (let i = 0; i < 18; i++) {
      points.push(...p);
      seed.push(i / 18 + Math.sin(i * 5.1 + p[0]) * 0.011);
    }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  geometry.setAttribute('phase', new T.Float32BufferAttribute(seed, 1));
  const uniforms = { seconds: { value: 0 }, height: { value: 720 } };
  const material = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `attribute float phase;uniform float seconds;uniform float height;varying float alpha;
    void main(){
      float u=fract(phase+seconds*.48);
      float p=phase*52.+position.x*6.;
      vec3 drift=position;
      drift.y+=u*(2.092-position.y);
      drift.x+=.104*sin(p)+.055*sin(p+u*9.)+.036*sin(seconds*2.7+position.x);
      drift.z+=.085*cos(p*1.61)+u*.046;
      vec4 at=modelViewMatrix*vec4(drift,1.);
      gl_Position=projectionMatrix*at;
      gl_PointSize=clamp((.113+.183*u)*projectionMatrix[1][1]*.5*height/max(.2,-at.z),1.,118.);
      alpha=.106*sin(3.14159265*u);
    }`,
    fragmentShader: `varying float alpha;
    void main(){
      float k=max(0.,1.-length(gl_PointCoord*2.-1.));
      gl_FragColor=vec4(1.,.905,.755,alpha*k*k);
      #include <colorspace_fragment>
    }`,
  });
  const plume = new T.Points(geometry, material);
  plume.frustumCulled = false;
  // 使用实际绘制缓冲的高度，兼容高像素密度屏幕。
  plume.onBeforeRender = (renderer) => {
    uniforms.height.value = renderer.domElement.height;
  };
  world.add(plume);
  return (t) => {
    uniforms.seconds.value = t;
  };
}

// 店前按真实街道比例绘制近景车辆。车漆使用店铺的环境光，车灯和接地阴影各自独立着色。
export function movingShop(ctx, ramen, roadVehicle, environment) {
  const { world, mats, light: setLight } = kineticLayer();
  world.environment = environment;
  world.fog = ctx.world.fog;
  world.environmentIntensity = 0.25;
  mats.contact.color.set('#182334');
  mats.beam.color.set('#ffde91');
  const route = localTraffic(streetLayout(ctx.w, ctx.d));
  const vehicles = route.vehicles.map((car) => roadVehicle(ctx, world, car, mats));
  const mist = ramen ? steam(world) : null;
  // 同一片街区的车辆队列保持安全间距，到店看到的车型和方向由地点决定。
  const phase = ctx.seed ? (ctx.seed % 3000) / 100 : 0;
  let seconds = 0;
  // 暂停、退回地图或在后台都不会继续累加街区时间。
  function advance(delta) {
    seconds += delta;
    route.move(seconds + phase);
    for (const vehicle of vehicles) vehicle.move();
    mist?.(seconds);
  }
  // 夜色加深时点亮车灯，材质亮度只随时段改变。
  function light(time) {
    setLight(time);
    for (const vehicle of vehicles) vehicle.light(time);
  }
  advance(0);
  return { world, advance, light };
}
