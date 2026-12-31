import { tours, visitRoute, visitorHeight } from '../city/visit-paths.js';
import { point } from './routes.js';
import { outings, rememberVisit, leisureDirection } from './outings.js';
import { activityPoint, person, phase, walk, advanceWalk, occupied, turn, mountTime } from './movement.js';

// 与柜台的实际六只圆凳共用间距。按由远至近的次序入座，留出换向通道。
export function counterSeat(index) {
  return -0.52 + (index - 2.5) * 0.857;
}
// 先到最远的通道，后到的朋友不会需要穿过前面的客人。
const aisles = [
  [-2.958, 0.931, -Math.PI / 2],
  [-0.709, -0.912, Math.PI / 2],
  [1.533, 0.548, -Math.PI / 2],
  [3.977, -1.257, Math.PI / 2],
];
const seats = [4, 3, 2, 1];
// 门外地毯、门槛和店内顾客动线。测试在实际组装后的模型上检查整段通道。
export function storeRoute(place, index, back = false) {
  if (Object.hasOwn(tours, place)) return visitRoute(place, index, back);
  const ramen = place === 'ramen';
  let points;
  if (ramen) {
    const x = counterSeat(seats[index]);
    points = [
      [-1.976, 4.527],
      [-1.976, 3.701],
      [-1.976, 2.403],
      [x, 2.403],
      [x, 1.673],
    ];
  } else {
    const [x, z] = aisles[index];
    points = [
      [3.017, 5.545],
      [3.017, 4.668],
      [3.017, 2.612],
      [x, 2.612],
      [x, z],
    ];
  }
  if (back) points.reverse();
  return points.map(([x, z]) => point(x, z));
}
// 拉面店换用高吧凳的实际坐高。便利店的四个交互点分散在不同货架和结账区。
export function storeStation(place, index) {
  const ramen = place === 'ramen';
  const access = storeRoute(place, index).at(-1);
  if (Object.hasOwn(tours, place)) {
    // 公共场所有专属活动，私人别墅仍为参观。每个人沿独立通道走到对应位置。
    return {
      id: place + index,
      slot: place + index,
      action: outings[place]?.[0] ?? 'watch',
      outing: outings[place]?.[1],
      access,
      goal: access,
      yaw: tours[place].stops[index][2],
      clip: 'Idle',
      height: 0,
      level: 1,
      kind: place,
    };
  }
  const goal = ramen ? point(access.x, 0.916) : access;
  return {
    id: place + index,
    slot: place + index,
    action: ramen ? 'noodles' : 'browse',
    access,
    goal,
    yaw: ramen ? Math.PI : aisles[index][2],
    clip: ramen ? 'Bench' : 'Idle',
    height: ramen ? 0.798 : 0,
    level: 1,
    kind: place,
  };
}
// 每位到店角色都有单独的出发时间和座位，店主拥有自己的工作通道。
export function shopLife(state, { event, random, outside, shifts, held }) {
  // 角色按门外排队次序入场，尚未出现的角色不在入门位置叠加绘制。
  function enter(place) {
    state.place = place;
    rememberVisit(state, place);
    state.journey = null;
    state.walkers = [];
    state.store = { time: 0, leaving: false, leaveAfter: 39 + random() * 25 };
    // 临近上班的同伴最后进入、最先离开。只变更本店的站位和入场次序，存档里的同行顺序不变。
    const seats = state.party.map((p) => p.id);
    const firstOut = shifts ? seats.findIndex((id) => shifts.nearExit(id)) : -1;
    if (firstOut > 0) seats.push(...seats.splice(firstOut, 1));
    state.party = state.party.map(({ id }) => {
      const i = seats.indexOf(id);
      const path = storeRoute(place, i);
      const p = person(id, path.shift(), Math.PI);
      p.hidden = i > 0;
      walk(p, path, { kind: 'shop', index: i }, i * 0.923);
      return p;
    });
    event('enterStore', place);
  }
  // 只有已经使用位置的角色才播放就餐或挑选商品动作。
  function site(p) {
    if (!p.site || !p.job || p.job.kind !== 'shop') return null;
    return storeStation(state.place, p.job.index);
  }
  // 离开时先让靠门的人站起来，其余成员保留当前坐姿。
  function advance(dt) {
    const s = state.store;
    s.time += dt;
    if (s.time > s.leaveAfter && !s.leaving) {
      s.leaving = true;
      // 同伴可能单独退席，实际的门口位置以入场时的编号为准。
      const last = Math.max(...state.party.map((p) => p.job.index));
      state.party.forEach((p) => {
        if (p.job.kind === 'departShop') return;
        p.delay =
          (last - p.job.index) * (state.place === 'market' ? 3.03 : state.place === 'ramen' ? 1.31 : 1.68);
      });
    }
    const order = s.leaving ? [...state.party].sort((a, b) => b.job.index - a.job.index) : state.party;
    for (const p of order) {
      if (p.mode === 'away') continue;
      if (held?.(p, dt)) continue;
      p.time += dt;
      if (p.delay > 0) {
        p.delay = Math.max(0, p.delay - dt);
        continue;
      }
      p.hidden = false;
      const n = p.job.index;
      if (p.mode === 'walk') {
        const ground = Object.hasOwn(tours, state.place) ? (x, z) => visitorHeight(state.place, x, z) : null;
        const complete = advanceWalk(p, dt, {
          speed: 1.034,
          ground,
          // 店内通行宽度按人物实际比例计算。
          space: (p, x, z, h) => occupied(p, state.party, x, z, h, 0.645),
        });
        if (complete) {
          if (p.job.kind === 'departShop') {
            phase(p, 'away');
            p.hidden = true;
          } else {
            p.site = state.place + n;
            p.phase = 0;
            phase(p, 'enter');
          }
        }
      } else if (p.mode === 'enter') {
        const s = site(p);
        if (turn(p, s.yaw, dt) < 0.85) {
          p.phase = Math.min(1, p.phase + dt / mountTime(s));
          if (p.phase >= 1) {
            phase(p, 'use');
            event('served', p);
          }
        }
      } else if (p.mode === 'use') {
        // 进门后分开的四条支路要反向汇合。上一个人转过合流点再出发，快慢帧都不会迎面相撞。
        const common = tours[state.place]?.common;
        if (
          s.leaving &&
          common &&
          state.party.some(
            (q) =>
              q.job.index > n &&
              !q.hidden &&
              (q.job.kind !== 'departShop' || q.route.length + (q.leg ? 1 : 0) >= common.length),
          )
        )
          continue;
        const commuting = shifts?.commute(p.id);
        // 读入已入座的旧档时不换位。必须等后来者走完整条共用通道，不能在桥面和窄门上相向走。
        if (
          commuting &&
          !s.leaving &&
          state.party.some(
            (q) => q !== p && q.job.kind === 'shop' && (q.mode === 'walk' || (common && q.job.index > n)),
          )
        )
          continue;
        if (s.leaving || commuting) {
          p.heldFor = p.time;
          phase(p, 'exit');
        } else {
          // 在原地平稳转向同伴，路线与座位保持原样，柜台前先完成一次拿取动作。
          const angle = leisureDirection(state.place, n);
          if (angle != null && p.time > 0.49 + n * 0.216) turn(p, angle, dt, 2.53);
        }
      } else if (p.mode === 'exit') {
        p.phase = Math.max(0, p.phase - dt / mountTime(site(p)));
        if (p.phase === 0)
          walk(p, storeRoute(state.place, n, true).slice(1), { kind: 'departShop', index: n });
      }
      p.pose = p.site ? activityPoint(p, site(p)) : null;
    }
    // 单独告别的伙伴沿原来的席位通道离店，不重排其他顾客的座位或提前结束全队行程。
    for (let i = state.party.length - 1; i > 0; i--) {
      const p = state.party[i];
      if (p.mode === 'away' && shifts?.commute(p.id)) state.party.splice(i, 1);
    }
    if (state.party.every((p) => p.mode === 'away')) outside(true);
  }
  return { enter, advance, site };
}
