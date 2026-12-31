import { RISE, flights } from '../layout.js';
import { distance, point, offset } from './routes.js';
import { altitude } from './home.js';

// 部分站姿按生活时钟取 Idle 剪辑。只扣除当前任务真正跳过的秒数，绝不写进存档。
const clipOffsets = new WeakMap();
// 累计暂停的片段时间，避免恢复时动作跳帧。
export function holdClip(p, dt) {
  const last = clipOffsets.get(p);
  if (last && last.job === p.job) last.seconds += dt;
  else clipOffsets.set(p, { job: p.job, seconds: dt });
}
// 扣除暂停时长，保持角色动作时钟连续。
export function clipClock(p, clock) {
  const offset = clipOffsets.get(p);
  return offset && offset.job === p.job ? clock - offset.seconds : clock;
}

// 角色的空间位置始终取自生活状态。相机和切换楼层只读取，不写入这些坐标。
export function person(id, at, yaw = 0) {
  return {
    id,
    ...point(at.x, at.z, at.level, at.y),
    yaw,
    mode: 'idle',
    time: 0,
    delay: 0,
    until: 0,
    gait: 0,
    walking: false,
    route: [],
    leg: null,
    step: null,
    job: null,
    next: null,
    site: null,
    phase: 0,
    blocked: 0,
  };
}
// 平滑地对准目标，转过正负 π 边界时走最短圆弧。
export function turn(p, angle, dt, speed = 8) {
  const a = Math.atan2(Math.sin(angle - p.yaw), Math.cos(angle - p.yaw));
  p.yaw += Math.sign(a) * Math.min(Math.abs(a), speed * dt);
  p.yaw = Math.atan2(Math.sin(p.yaw), Math.cos(p.yaw));
  return Math.abs(a);
}
// 原地动作占用状态独立于行程，坐下与起身可沿原片段双向播放。
export function phase(p, mode, until = 0) {
  p.mode = mode;
  p.time = 0;
  p.until = until;
  p.walking = false;
  p.blocked = 0;
}
// 安排一段行走，起始位置留在原地，直到真正消耗一个时钟步。
export function walk(p, route, job, delay = 0) {
  p.leg = p.step = p.site = null;
  p.phase = 0;
  p.job = job;
  p.route = route;
  p.delay = delay;
  phase(p, 'walk');
}
// 每次只预留下一步的净空。相向进楼梯先到先行，已经站在梯上的人可以先走完本跑。
export function occupied(p, others, x, z, y, radius) {
  const f = p.leg?.target.stair;
  for (const q of others) {
    if (p === q || q.hidden || q.mode === 'away') continue;
    if (
      f &&
      q.step?.flight === f &&
      p.leg.target.up !== q.step.up &&
      p.leg.target.tread === (p.leg.target.up ? 0 : flights[f - 1].count + 1)
    )
      return q;
    const pos = q.pose ?? q;
    if (Math.abs(altitude(pos) - y) > 0.93) continue;
    // 落座期间保留起身位置，尤其是沙发和茶几之间的单人过道。
    if (
      q.site &&
      q.job?.kind === 'activity' &&
      Math.hypot(x - q.x, z - q.z) < radius &&
      Math.hypot(x - q.x, z - q.z) + 1e-5 < distance(p, q)
    )
      return q;
    const d = Math.hypot(x - pos.x, z - pos.z);
    if (d < radius && d + 1e-5 < distance(p, pos)) return q;
  }
  return null;
}
// 脚步跟随真实踏步中心。镜头跨层时先抵达最高踏步，避免人在剖切楼板上方突然悬空。
function stepAt(a, b, u) {
  const f = flights[b.stair - 1];
  const k = b.tread;
  const first = b.up ? k === 0 : k === f.count + 1;
  if (first) return null;
  const from = b.up ? k - 1 : k + 1;
  return {
    flight: f.from,
    up: b.up,
    index: k,
    from,
    fraction: u,
    start: point(a.x, a.z, a.level, a.y),
    end: b,
  };
}
// 用累计位移驱动步频。用完一个路点后仍把剩余时间交给下一段，和刷新率无关。
export function advanceWalk(
  p,
  dt,
  { speed = 1.05, space, ground, backwards = false, stride = 0.455, turnSpeed = 8, stairTime = 0.347 } = {},
) {
  p.walking = false;
  if (p.delay > 0) {
    const wait = Math.min(dt, p.delay);
    dt -= wait;
    p.delay -= wait;
  }
  while (dt > 0.0000001) {
    if (!p.leg) {
      const target = p.route.shift();
      if (!target) {
        p.step = null;
        return true;
      }
      const start = point(p.x, p.z, p.level, p.y);
      const len = distance(start, target);
      const stair =
        target.stair &&
        !(target.up ? target.tread === 0 : target.tread === flights[target.stair - 1].count + 1);
      const span = stair ? Math.max(stairTime, len / speed) : len / speed;
      p.leg = { start, target, len, span, t: 0 };
    }
    const { start: a, target: b, len, span, t } = p.leg;
    const yaw = Math.atan2(b.x - a.x, b.z - a.z) + (backwards ? Math.PI : 0);
    if (len > 0.025) {
      const angle = turn(p, yaw, dt, turnSpeed);
      if (t === 0 && angle > (b.stair ? 0.066 : 1.13)) return false;
      if (b.stair) p.yaw = yaw;
    }
    const use = Math.min(dt, span - t);
    const u = span > 1e-7 ? Math.min(1, (t + use) / span) : 1;
    const x = a.x + (b.x - a.x) * u,
      z = a.z + (b.z - a.z) * u;
    const step = b.stair ? stepAt(a, b, u) : null;
    const h = step
      ? altitude(a) + (altitude(b) - altitude(a)) * u
      : (b.level - 1) * RISE + (ground ? ground(x, z, b.level) : b.y);
    const obstacle = space?.(p, x, z, h);
    if (obstacle) {
      p.blocked += dt;
      p.blocker = obstacle.id;
      return false;
    }
    p.blocked = 0;
    p.blocker = null;
    p.x = x;
    p.z = z;
    p.level = step ? step.flight : b.level;
    p.y = h - (p.level - 1) * RISE;
    p.step = step;
    p.walking = len > 0.0001;
    // 面向门锁退步时保持脚掌支撑方向和位移一致。
    const beat = (span ? (use * len) / span : len) / stride;
    p.gait = (p.gait + (backwards ? -beat : beat) + 1) % 1;
    dt -= use;
    if (u >= 0.999999) {
      p.leg = null;
      p.level = b.level;
      p.y = h - (b.level - 1) * RISE;
      if (step && (b.tread === 0 || b.tread > flights[step.flight - 1].count)) p.step = null;
    } else {
      p.leg.t += use;
      break;
    }
  }
  return false;
}
// 输入中途改道时只保留脚下尚未走完的一跑楼梯。到达平台立刻改走新目的地。
export function finishFlight(p) {
  if (!p.step && !(p.leg?.target.stair && distance(p, p.leg.target) < 0.18)) return false;
  const flight = p.step?.flight ?? p.leg.target.stair;
  const index = p.route.findIndex((t) => t.stair !== flight);
  if (index >= 0) p.route.length = index;
  return true;
}
// 入座和站立速度由姿势决定，共用同一条可逆轨迹。
export function mountTime(site) {
  if (site.action === 'sleep') return 3.16;
  if (site.cup) return site.cup.stand ? 2.68 : 1.52;
  if (site.kind === 'easel') return 1.384;
  if (site.clip === 'Lie') return 1.76;
  if (site.clip === 'Walk') return 1.19;
  if (site.clip === 'Bike') return 1.42;
  if (site.clip === 'Sofa') return 1.58;
  if (site.clip === 'Bench') return 1.48;
  if (site.clip === 'Floor') return 1.32;
  return site.via ? 1.48 : 0.54;
}
// 缓动函数也用于门、手持工具和脚踏的起停。
export function smooth(x) {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}
// 床上支撑点、寝具曲面和人物共享同一套床架局部坐标。
export const sleeper = { x: 0.417, z: -0.122, height: 0.647 };
// 入口在床架横轴上的投影确定落座方向，旧布局旋转过的床也能正确掀开被角。
export function bedSide(p, center) {
  const dx = p.x - center.x,
    dz = p.z - center.z;
  return dx * Math.cos(center.yaw) - dz * Math.sin(center.yaw) < 0 ? -1 : 1;
}
// 伸手到床边后才揭被。行走落脚点和床品使用同一份进度，离床时可以反向还原。
export function peel(phase) {
  return smooth((phase - 0.111) / 0.173);
}
// 人先侧身接近床沿，随手推动被角，再挪入床中央。坐下的位置沿床的真实横轴计算。
function bedsidePoint(p, s, t) {
  const step = smooth(t / 0.115);
  const push = peel(t);
  const side = bedSide(p, s.center);
  const edge = offset(s.center, side * 1.222, -0.077 + 0.394 * push);
  const climb = smooth((t - 0.269) / 0.371);
  const x = p.x + (edge.x - p.x) * step;
  const z = p.z + (edge.z - p.z) * step;
  return point(x + (s.goal.x - x) * climb, z + (s.goal.z - z) * climb, p.level, p.y + (s.goal.y - p.y) * climb);
}
// 中心位置由实际动作产生，供多人避让和镜头追踪，不把整段跳跃投向家具后侧。
export function activityPoint(p, s) {
  const t = p.phase;
  if (!s || !t) return point(p.x, p.z, p.level, p.y);
  if (s.action === 'sleep') return bedsidePoint(p, s, t);
  const progress =
    s.cup || s.kind === 'easel'
      ? smooth((t - 0.107) / 0.487)
      : s.clip === 'Idle' || s.clip === 'Walk'
        ? smooth(t)
        : smooth((t - 0.28) / 0.5);
  const a = s.via && progress > 0.5 ? s.via : p,
    b = s.via && progress <= 0.5 ? s.via : s.goal;
  const f = s.via ? (progress > 0.5 ? 2 * progress - 1 : 2 * progress) : progress;
  return point(a.x + (b.x - a.x) * f, a.z + (b.z - a.z) * f, p.level, p.y + (s.goal.y - p.y) * progress);
}
