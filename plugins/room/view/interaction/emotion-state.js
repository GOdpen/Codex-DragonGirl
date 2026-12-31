// 独立会话，输入时间一律为单调毫秒。读取按原事件时间衰减，重绘不推进记忆。
const neutral = { pleasure: 0.5, energy: 0.5, irritation: 0 };
const clamp = (x) => Math.max(0, Math.min(1, x));

// 为每位居民保留独立的短期记忆，退出时随会话释放。
export function createEmotionState({ halfLife = 60000, memory = 30000 } = {}) {
  const people = new Map();

  // 从最后一次事件计算情绪衰减，读取时不改变原记录。
  function read(id, now) {
    const last = people.get(id);
    if (!last) return { ...neutral };
    const elapsed = Math.max(0, now - last.at);
    const weight = 2 ** (-elapsed / Math.max(1, halfLife));
    const state = { ...last };
    for (const key of Object.keys(neutral))
      state[key] = neutral[key] + (last[key] - neutral[key]) * weight;
    if (now - last.contactAt > memory) {
      delete state.lastInteraction;
      delete state.lastReaction;
      delete state.contactAt;
    }
    return state;
  }

  // 按生活事件或手势调整情绪，限制各项取值范围。
  function apply(id, event, now, context = {}) {
    const state = read(id, now);
    const at = Math.max(now, state.at ?? now);
    switch (event) {
      case 'drink':
      case 'rest':
        state.pleasure += event === 'drink' ? 0.08 : 0.12;
        break;
      case 'welcome':
        state.energy += 0.17;
        break;
      case 'exercise':
        state.energy -= 0.22;
        break;
      case 'tap':
      case 'hold':
      case 'stroke': {
        const repeated = context.count > 1;
        state.lastInteraction = event;
        state.contactAt = at;
        if (event === 'stroke') state.pleasure += 0.07;
        else if (repeated) state.irritation += context.focused ? 0.24 : 0.09;
        else state.energy += 0.025;
        break;
      }
      default:
        return state;
    }
    for (const key of Object.keys(neutral)) state[key] = clamp(state[key]);
    state.at = at;
    people.set(id, state);
    return { ...state };
  }

  // 只给刚处理过的那次输入做标注。不能把选动作再当成一次打扰。
  function remember(id, motion, at) {
    const state = people.get(id);
    if (state?.contactAt === at) state.lastReaction = motion;
  }

  return { apply, read, remember, clear: () => people.clear() };
}
