import { hero, roster } from './roster.js';
import { workplaces } from './shifts.js';

const shops = Object.keys(workplaces);

// 只从生活状态找人。模型缓存、当前楼层和投影可见性都不能证明一个人已经离场。
export function followTargets(state, shifts, lost) {
  let id = hero;
  // 依次核对同行者、街头行人和实际在岗的店员。
  function resolve(who) {
    const member = state.party.find((p) => p.id === who);
    if (member) return { place: state.place, p: member };
    if (state.place === 'map') {
      const walker = state.walkers.find((p) => p.id === who && p.mode !== 'away');
      if (walker) return { place: 'map', p: walker };
    }
    // expected 还包括班前预加载。只有交接完成的店员才拥有柜台位置。
    const place = shops.find((key) => shifts.attendant(key) === who);
    return place ? { place, p: null } : null;
  }
  // 按名册稳定排序，同一身份只列一次。
  function candidates() {
    return roster.filter((entry) => resolve(entry.id)).map((entry) => entry.id);
  }
  // 忽略已经失效的选择，保留当前跟随者。
  function select(next) {
    if (next !== hero && (!roster.some((entry) => entry.id === next) || !resolve(next))) return false;
    id = next;
    return true;
  }
  // 换班或离队后只通知一次，下一帧重新定位龙娘。
  function current() {
    const target = resolve(id);
    if (!target && id !== hero) {
      id = hero;
      lost?.();
    }
    return target;
  }
  return { candidates, select, current, get id() { return id; } };
}
