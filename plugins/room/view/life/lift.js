import { smooth } from './movement.js';
import { point } from './routes.js';

// 小屋内部的 1F、2F、3F 与公寓门口的楼号完全分离。轿厢后壁在 -7.48，乘客进门后站定。
export const apartmentFloor = 30;
export const lobbyFloor = 1;
export const cabin = point(10.63, -6.29, 1, 0.052);

// 由前向后分两排。上楼时前排先出，下楼时后排先进，两人并排时都能看见轿门。
export function cabinSpot(index, count) {
  if (count < 2) return cabin;
  const back = count >= 3 && index >= count - 2;
  const pair = back ? index - count + 2 : index;
  const dx = count === 3 && !back ? 0 : pair ? 0.412 : -0.412;
  return point(cabin.x + dx, count === 2 ? -6.379 : back ? -6.867 : -6.035, 1, cabin.y);
}

// 离开走廊队列后仍站在轿厢内，门片完全合拢才停绘。换到二、三楼继续遵从房间的楼层选择。
export function inOpenCabin(p, reading) {
  return !!(
    reading?.gap > 0 &&
    p.level === 1 &&
    p.z < -5.65 &&
    p.x > 9.6 &&
    (p.job?.fromLift || (p.mode === 'away' && p.job?.kind === 'liftOut'))
  );
}
const travelTime = 3.48,
  slide = 0.537,
  settle = 0.208;
const stops = new Set([lobbyFloor, apartmentFloor]);
const phases = new Set([
  'park',
  'pickup',
  'in',
  'unload',
  'seal',
  'summon',
  'board',
  'close',
  'down',
  'lobby',
]);

// 兼容旧档。载客、接客及开关门使用同一份时钟，截屏、切楼和离线不会改变所处楼层。
export function validLift(s) {
  const a = s.lift;
  return (
    (s.doorReady == null || Number.isFinite(s.doorReady)) &&
    (a == null || (phases.has(a.phase) && stops.has(a.from) && stops.has(a.to) && Number.isFinite(a.at)))
  );
}

// 所有状态保留起终楼层。停靠、开门和关门时两端楼号相同。
function ride(s, phase, from, to = from) {
  s.lift = { phase, from, to, at: s.clock };
}

// 地图快捷入口或旧档已在街区时，轿厢留在公寓大堂。
export function parkLift(s, floor = 1) {
  ride(s, 'park', floor);
}

// 朋友来访时先到大堂接人。回家时已经在大堂，等待上行完成后才逐个走出轿厢。
export function comeUp(s, fromStreet) {
  const from = s.lift?.to ?? apartmentFloor;
  if (!fromStreet && from !== lobbyFloor) ride(s, 'pickup', from, lobbyFloor);
  else ride(s, 'in', lobbyFloor, apartmentFloor);
}

// 走近电梯才呼梯，在楼下的轿厢需要先空载上行。
export function requestLift(s) {
  if (s.lift && s.lift.phase !== 'park') return;
  if (s.lift?.to === lobbyFloor) ride(s, 'summon', lobbyFloor, apartmentFloor);
  else ride(s, 'board', apartmentFloor);
}

// 最后一人站进轿厢后再合上门扇。队伍未到齐时不提前开始下行。
export function toLobby(s) {
  if (!s.lift || s.lift.phase === 'board' || s.lift.phase === 'park') ride(s, 'close', apartmentFloor);
}

// 显示层只读楼号、方向和行程，不根据打开的页面或手动光照猜测位置。
export function liftReading(s) {
  const a = s.lift;
  if (!a) return { floor: apartmentFloor, direction: 0, gap: 0 };
  const t = Math.max(0, s.clock - a.at);
  const f = Math.min(1, t / travelTime);
  const opening = a.phase === 'unload' || a.phase === 'board';
  const closing = a.phase === 'seal' || a.phase === 'close';
  return {
    floor: Math.round(a.from + (a.to - a.from) * f),
    direction: f === 1 ? 0 : Math.sign(a.to - a.from),
    gap: opening ? smooth(t / slide) : closing ? 1 - smooth(t / slide) : 0,
  };
}

// 先露出前一人的落脚点再放行下一人，最后一人离开门扇扫过的区域后才能合门。
function releasePassengers(s, t) {
  if (t < slide) return;
  const next = s.party.find((p) => p.job?.fromLift);
  if (next) {
    if (s.party.some((p) => !p.hidden && p.level === 1 && p.x > 9.3 && p.z < cabin.z + 1.082)) return;
    delete next.job.fromLift;
    next.hidden = false;
  } else if (!s.party.some((p) => !p.hidden && p.level === 1 && p.x > 9.3 && p.z < -4.957))
    ride(s, 'seal', apartmentFloor);
}

// 等候和模拟的每一个子步都推进楼层。抵达大堂再停一小会儿，让最低层楼号确实呈现出来。
export function advanceLift(s) {
  const a = s.lift;
  if (!a || a.phase === 'park') return;
  const t = s.clock - a.at;
  switch (a.phase) {
    case 'pickup':
      if (t >= travelTime + 2 * slide) ride(s, 'in', lobbyFloor, apartmentFloor);
      break;
    case 'in':
    case 'summon':
      if (t >= travelTime + settle) ride(s, a.phase === 'in' ? 'unload' : 'board', apartmentFloor);
      break;
    case 'unload':
      releasePassengers(s, t);
      break;
    case 'seal':
      if (t >= slide) parkLift(s, apartmentFloor);
      break;
    case 'board':
      // 来客临时离队或整点必须到岗时也要收回无人使用的轿厢。
      if (t > slide && !s.leaving && !s.party.some((p) => p.job?.kind === 'liftOut'))
        ride(s, 'seal', apartmentFloor);
      break;
    case 'close':
      if (t >= slide + settle) ride(s, 'down', apartmentFloor, lobbyFloor);
      break;
    case 'down':
      if (t >= travelTime + settle) ride(s, 'lobby', lobbyFloor);
      break;
    case 'lobby':
      if (t >= slide) parkLift(s, lobbyFloor);
      break;
  }
}

// 脚还在走廊时不能被带到地图，电梯门必须已经完全打开。
export function canBoard(s) {
  return s.lift?.phase === 'board' && s.clock - s.lift.at >= slide;
}
