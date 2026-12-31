import { crossingExtent } from './urban-plan.js';

// 市区按距离更新。每条车道有独立的行驶方向，所有车辆和渡船只在地图远端环回。
const safeGap = 1.183,
  secondsPerSignal = 9;
const carLengths = [0.392, 0.421, 0.373, 0.404, 0.399, 0.436];

// 信号灯、行人让行和路口容量都从同一车头位置判断，避免刚停稳的车在绿灯时被当成已经过线。
function pastStop(car, stop) {
  return car.travel > stop - car.half + 0.001;
}

// 两种方向都按行驶里程找到近侧停车线，远侧过街点不单独截停路口中的车辆。
function pedestrianStop(lane, at) {
  return lane.crosswalks.find((k) => k.stop <= at && k.exit >= at)?.stop ?? at - 0.392;
}

// 二分定位折线里程。在相邻节点之间连续插值方向，转弯时车轮与船头不会一格一格跳动。
function trajectory(path) {
  const { edges } = path;
  const angles = edges.map((e) => Math.atan2(-e.v, e.u));
  // 用最短角度平分相邻路段的偏航，避免跨越正负 π 时反转。
  const mixAngle = (a, b) => a + 0.5 * Math.atan2(Math.sin(b - a), Math.cos(b - a));
  const turns = angles.map((a, i) => (i ? mixAngle(a, angles[i - 1]) : a));
  turns.push(angles.at(-1));
  const deltas = angles.map((_, i) =>
    Math.atan2(Math.sin(turns[i + 1] - turns[i]), Math.cos(turns[i + 1] - turns[i])),
  );
  const lengths = edges.map((e) => Math.sqrt(e.length2));
  // 输出复用车辆的姿态对象，车道偏移在连续法线方向上量取。
  return (pos, at, side, dir = 1) => {
    let lo = 0,
      hi = edges.length;
    while (lo + 1 < hi) {
      const m = (lo + hi) >> 1;
      if (edges[m].distance <= at) lo = m;
      else hi = m;
    }
    const e = edges[lo],
      t = (at - e.distance) / lengths[lo];
    const a = turns[lo] + t * deltas[lo];
    pos.x = e.x + e.u * t + Math.sin(a) * side;
    pos.z = e.z + e.v * t + Math.cos(a) * side;
    pos.yaw = a + (dir < 0 ? Math.PI : 0);
    pos.at = at;
    return pos;
  };
}

// 桥台从河岸向后延伸，留出平缓引坡。
export const approach = 0.716;

// 桥拱两头坡度自然归零，中部为船舱、舷灯和尾流留出通航净空。
export function archHeight(at, center, half) {
  const t = Math.abs(at - center) / (half + approach);
  if (t >= 1) return 0;
  return 0.772 * (1 - t * t * t) ** 2;
}

// 车道在跨河段的高度，桥栏和车身轴距共同使用这一条曲线。
export function elevation(network, path, at) {
  for (const { arms } of network.bridges) {
    const [road, center, half] = arms[0];
    if (road === path) return archHeight(at, center, half);
  }
  return 0;
}

// 交通信号分为直行、清空路口和交叉方向放行。对向车辆同时通行，横向车等到路口清空。
export function trafficFlow(network, plan) {
  const { roads, junctions, water } = network;
  const tracks = roads.map(trajectory),
    navigation = trajectory(water);
  const gates = junctions.map(({ arms }, i) => {
    const offset = (i * 4.713) % (secondsPerSignal * 2);
    return { arms, offset, axis: 0, amber: false, held: -1 };
  });
  const lanes = [],
    cars = [],
    boats = [];
  // 统一使用朝前递增的车道局部里程，掉头方向不必另写一套信号与跟车判断。
  for (const [id, path] of roads.entries())
    for (const dir of [-1, 1]) {
      // 窄巷直接止于街口，保留为商店步行支路。
      if (id === 4) continue;
      // 两侧斑马线共享路口外的停车线。步行街没有横向车流，也必须给行人留出整个路口。
      const crossings = [],
        crosswalks = [];
      for (const gate of gates) {
        const axis = gate.arms.findIndex(([road]) => road === path);
        if (axis < 0) continue;
        const u = gate.arms[axis][1],
          center = dir > 0 ? u : path.length - u;
        const line = crossingExtent(gate.arms, path) + 0.516;
        const crossing = { gate, axis, stop: center - line, exit: center + line };
        crosswalks.push(crossing);
        // 只有机动车相交的位置才参与信号相位和下游停车容量的计算。
        if (!gate.arms.some(([road]) => road === roads[4])) crossings.push(crossing);
      }
      crossings.sort((a, b) => a.stop - b.stop);
      // 为每辆驶入的车预留路口另一端的停车空间，防止短街区回堵到相邻斑马线。
      for (let j = 0; j + 1 < crossings.length; j++) {
        const gate = crossings[j],
          next = crossings[j + 1];
        gate.limit = next.stop;
        gate.slots = 1 + Math.floor((next.stop - gate.exit - 0.989) / safeGap);
      }
      const queue = [];
      const lane = { path, id, dir, crossings, crosswalks, queue, length: path.length };
      lanes.push(lane);
      // 保留已通过占地校验的初始车位，补齐远处来车，避免第一队车离开后地图变空。
      function addCar(at, index) {
        const travel = dir > 0 ? at : path.length - at;
        const type = index % carLengths.length,
          half = carLengths[type];
        const speed = 1.46 + ((index * 19 + id * 7) % 17) * 0.036;
        const car = {
          lane,
          type,
          half,
          speed,
          v: speed,
          travel,
          initial: travel,
          x: 0,
          z: 0,
          y: 0,
          yaw: 0,
          tilt: 0,
          braking: false,
        };
        queue.push(car);
        cars.push(car);
      }
      for (const row of plan.cars) if (row[4] === id && row[6] === dir) addCar(row[5], row[3]);
      for (let at = 4.224 + id * 0.391 + (dir > 0 ? 3.671 : 0); at < path.length; at += 10.178) {
        const u = dir > 0 ? at : path.length - at;
        if (queue.some((c) => Math.min(Math.abs(c.travel - u), path.length - Math.abs(c.travel - u)) < 6.42))
          continue;
        if (crossings.some((c) => u > c.stop - 1.241 && u < c.exit + 1.12)) continue;
        // 步行巷的两侧没有机动车信号，但静止车位仍须避开入口斑马线。
        if (
          junctions.some(({ arms }) =>
            arms.some(
              ([road, d]) =>
                road === path && Math.abs(Math.abs(at - d) - crossingExtent(arms, path) - 0.19) < 0.851,
            ),
          )
        )
          continue;
        addCar(at, cars.length + id);
      }
      queue.sort((a, b) => a.travel - b.travel);
      for (let i = 0; i < queue.length; i++) queue[i].leader = queue[(i + 1) % queue.length];
    }
  // 渡船按上下行错开，两侧的船道与拱桥中央可通航部分相交。
  for (const dir of [-1, 1])
    for (let i = 0; i < 6; i++) {
      const travel = ((i + 0.663 + (dir === 1 ? 0.239 : 0)) * water.length) / 6;
      boats.push({
        dir,
        travel,
        speed: dir > 0 ? 0.819 : 0.712,
        phase: i * 2.114,
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
        tilt: 0,
      });
    }
  let clock = 0;
  // 即使红灯切换时仍有慢车通过，也只在整辆车驶出后放开垂直车流。
  function signals() {
    for (const gate of gates) {
      const t = (clock + gate.offset) % (secondsPerSignal * 2);
      gate.axis = Math.floor(t / secondsPerSignal);
      gate.amber = t % secondsPerSignal > secondsPerSignal - 1.944;
      gate.held = -1;
    }
    for (const car of cars)
      for (const cross of car.lane.crossings)
        if (pastStop(car, cross.stop) && car.travel < cross.exit + car.half)
          cross.gate.held = cross.axis;
  }
  // 已获准驶入、仍在通过的车也会占用下游容量。按车列顺序检查，不受队首瞬时速度影响。
  function downstreamFull(car, crossing) {
    if (!crossing.slots) return false;
    let next = car;
    for (let i = 0; i < crossing.slots; i++) {
      next = next.leader;
      if (next === car || next.travel < car.travel || pastStop(next, crossing.limit))
        return false;
    }
    return true;
  }
  // 两阶段提交车速与位移，计算安全间距时整条队列使用同一时刻的位置。
  function step(dt, people) {
    clock += dt;
    signals();
    for (const c of cars) {
      const lane = c.lane;
      let headway = c.leader.travel - c.travel;
      if (headway <= 0) headway += lane.length;
      let left = Math.max(0, headway - safeGap);
      for (const crossing of lane.crossings) {
        const { stop, exit, axis, gate } = crossing;
        const distance = stop - c.half - c.travel;
        if (distance > 4.4 || pastStop(c, stop)) continue;
        const red = gate.axis !== axis || gate.held === 1 - axis;
        const mustStop = red || (gate.amber && distance > (c.v * c.v) / 6);
        // 出口堵塞时不驶进十字路口。
        if (mustStop || downstreamFull(c, crossing) || (headway < exit - c.travel + safeGap && c.leader.v < 0.42))
          left = Math.min(left, Math.max(0, distance));
      }
      // 人行道提前占用斑马线时，两侧车辆在行人外侧停下。已越过停止线的车先行驶出。
      for (const stripe of people)
        if (stripe.road === lane.id) {
          const at = lane.dir > 0 ? stripe.at : lane.length - stripe.at;
          // 行人要通过远侧斑马线时，来车在整个路口之外等候，放已驶入路口的车先清空。
          const stop = pedestrianStop(lane, at);
          const gap = stop - c.half - c.travel;
          if (gap < 4.41 && !pastStop(c, stop)) left = Math.min(left, Math.max(0, gap));
        }
      const desired = Math.min(c.speed, Math.sqrt(left * 4.268));
      const next = Math.max(c.v - 3.82 * dt, Math.min(c.v + 1.567 * dt, desired));
      c.delta = Math.min(left, (c.v + next) * 0.5 * dt);
      c.nextV = c.delta + 0.0001 < next * dt ? Math.min(c.delta / dt, next) : next;
      c.braking = c.nextV < c.v - 0.001 || c.nextV < 0.12;
    }
    for (const c of cars) {
      c.v = c.nextV;
      c.travel = (c.travel + c.delta) % c.lane.length;
    }
    for (const b of boats) b.travel = (b.travel + dt * b.speed) % water.length;
  }
  // 前后轴分别采样桥面高度，车头上桥抬起、过拱顶后再随前轮落下。
  function pose() {
    for (const car of cars) {
      const { dir, path, id } = car.lane;
      const at = dir === 1 ? car.travel : path.length - car.travel;
      tracks[id](car, at, dir * path.width * 0.244, dir);
      const a = elevation(network, path, at + dir * 0.257),
        b = elevation(network, path, at - dir * 0.257);
      car.y = (a + b) * 0.5 - 0.009;
      car.tilt = Math.atan2(a - b, 0.514);
    }
    for (const b of boats) {
      const at = b.dir === 1 ? b.travel : water.length - b.travel;
      navigation(b, at, b.dir * 0.522, b.dir);
      b.y = 0.013 + 0.011 * Math.sin(clock * 2.074 + b.phase);
      b.tilt = 0.014 * Math.sin(clock * 1.414 + b.phase);
    }
  }
  // 窗口卡顿时用小时间步过路口，不允许一次跨过整条停止线。
  function advance(dt, people = []) {
    const steps = Math.ceil(dt * 40);
    for (let j = 0; j < steps; j++) step(dt / steps, people);
    pose();
    // 等车尾完全驶离才让人起步。信号灯关闭或行人离开时不保留旧占用。
    for (const stripe of people)
      // 只要有已过停止线的车还未清空人行道，就让行人稍候。
      stripe.busy = cars.some((c) => {
        if (c.lane.id !== stripe.road) return false;
        const at = c.lane.dir > 0 ? stripe.at : c.lane.length - stripe.at;
        if (c.travel - at >= c.half + 0.291) return false;
        // 与刹停使用同一条边界，已过线的车辆先驶离，排在路口外的车不阻止行人起步。
        return pastStop(c, pedestrianStop(c.lane, at));
      });
  }
  // 在暂停装饰动画时回到初始安全车位，不让静止车辆占住过街通道。
  function park() {
    for (const car of cars) {
      car.travel = car.initial;
      car.v = car.speed;
      car.braking = false;
    }
    signals();
    pose();
  }
  park();
  return {
    cars,
    park,
    boats,
    gates,
    lanes,
    advance,
    // 交通装饰和车船共享同一累计时钟。
    get time() {
      return clock;
    },
  };
}
