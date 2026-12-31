// 班次按电脑的本地时间结算。结束时刻不算在内，班前五分钟留给告别和通勤。
export const workplaces = {
  ramen: {
    id: 'grok-girl',
    periods: [
      [11, 14],
      [17, 21],
    ],
  },
  market: { id: 'doubao-girl', periods: [[8, 16]] },
};
const staff = Object.entries(workplaces);
const noticeMinutes = 5;

// 与光照选项和经过的游戏秒数无关。每份生活模拟独立保留当前分钟和当班身份，不写入存档。
export function shiftPlan() {
  let minute;
  const working = new Map();
  const commuting = new Map();
  const firstOut = new Set();
  // 支持跨日、后台恢复和系统时间回拨。只有跨分钟时才查询电脑时区。
  function sync(now) {
    const tick = Math.floor(now / 60000);
    if (tick === minute) return false;
    const date = new Date(now);
    const local = date.getHours() * 60 + date.getMinutes();
    let changed = minute == null;
    minute = tick;
    for (const [place, { id, periods }] of staff) {
      const on = periods.some(([a, b]) => local >= 60 * a && local < 60 * b);
      const preparing = periods.some(([a]) => local >= 60 * a - noticeMinutes && local < 60 * a);
      if (working.has(id) !== on || commuting.has(id) !== preparing) changed = true;
      // 第一次入店时，下一场活动结束前可能离席的人排在门边。此时尚可做客，不提前告别。
      if (periods.some(([a]) => local >= 60 * a - noticeMinutes - 2 && local < 60 * a)) firstOut.add(id);
      else firstOut.delete(id);
      if (on) working.set(id, place);
      else working.delete(id);
      if (preparing) commuting.set(id, place);
      else commuting.delete(id);
    }
    return changed;
  }
  return {
    sync,
    // 仅下班且未进入下一次准备期时，才能接受新的邀请或随机散步。
    free: (id) => !working.has(id) && !commuting.has(id),
    // 把即将离场的同伴安排在入口侧，不抢先改变她的班次或身份。
    nearExit: (id) => firstOut.has(id),
    // 需要赶往哪家店，或无需通勤。
    commute: (id) => commuting.get(id),
    // 锁定正在工作的人，防止旧档和开店同时生成同名角色。
    busy: (id) => working.has(id),
    // 仅在正在浏览的店内预备即将上班的那一位。准备时仍显示自助牌。
    expected(place) {
      const id = workplaces[place]?.id;
      return working.get(id) === place || commuting.get(id) === place ? id : null;
    },
    // 没有当班员工的店面继续自助营业。
    attendant(place) {
      const id = workplaces[place]?.id;
      return working.get(id) === place ? id : null;
    },
  };
}
