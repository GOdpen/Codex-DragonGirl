import { toolPriority } from '../shared/status-cycle.js';
import { loadLevel, statusQuota } from '../shared/status-expressions.js';

// 任务线程私有。对外的短编号只在本次运行有效，不发送线程、轮次、路径或调用参数。
export class StatusActivity {
  threads = new Map();
  samples = [];
  sequence = 0;
  previous = '';
  compactStarts = [];

  // 两份日志可能先后落盘。桌面回执没有轮次号，只匹配同一会话、时间相近且归属唯一的主任务。
  matchCompactStarts(starts, homes, events, now, batch) {
    if (!starts) {
      this.compactStarts = [];
      return;
    }
    this.compactStarts.push(...starts);
    this.compactStarts = this.compactStarts.filter(({ thread, time }) => {
      // 已经结束的短轮次不能把回执带到下一条排队消息。
      if (now - time >= 5000 || events.some(e => e.thread === thread && e.terminal && e.time >= time)) return false;
      const matches = [];
      for (const home of homes) {
        const row = this.threads.get(JSON.stringify([home, thread]));
        if (row?.started && Math.abs(row.since - time) <= 1000) matches.push(row);
      }
      if (!matches.length) return true;
      const [row] = matches;
      if (matches.length !== 1 || row.manualCompact || row.pending.size) return false;
      row.manualCompact = true;
      if (!row.tool?.actions.includes('compact')) {
        row.tool = { id: ++this.sequence, batch, turn: row.id, time: Math.max(time, row.since),
          actions: ['compact'], latest: ['compact'] };
      }
      return false;
    });
  }

  // 按事件时间处理同批的开始、快照、等待和结束。中途开启功能只建立用量基线。
  update(events, homes, now = Date.now(), compactStarts) {
    const beforeBatch = this.sequence;
    for (const e of events.sort((a, b) => a.time - b.time)) {
      if (!e.thread || (e.source && e.source !== '主任务')) continue;
      const key = JSON.stringify([e.home, e.thread]);
      let row = this.threads.get(key);
      if (e.terminal) {
        if (row && (!e.turn || row.turn === e.turn)) this.threads.delete(key);
        continue;
      }
      if (e.start || (!row && e.activity && e.turn)) {
        if (row?.turn !== e.turn || !row) {
          row = { id: ++this.sequence, home: e.home, turn: e.turn, since: e.time, last: e.time,
            pending: new Set(), resolved: new Set(),
            started: !!e.start, usage: e.start ? { input: 0, cached: 0, output: 0 } : null };
          this.threads.set(key, row);
        }
      }
      if (!row || (e.turn && row.turn !== e.turn)) continue;
      if (e.event === 'question' || e.event === 'approval') {
        // 桌面通知与会话答复来自不同日志，答复可能先到。按轮次、类型和编号去重。
        const request = JSON.stringify([e.event, e.request]);
        row.started = false;
        if (e.resolved) {
          row.pending.delete(request);
          if (e.request) row.resolved.add(request);
        } else if (!row.resolved.has(request)) {
          row.pending.add(request);
          row.tool = row.summon = null;
        }
        row.last = Math.max(row.last, e.time);
      }
      if (!e.activity) continue;
      // 待答期间照常更新用量基线，但不让并行工具解除等待或在恢复时补播。
      if (!row.pending.size) {
        if (e.summon) row.summon = { id: ++this.sequence, turn: row.id, time: e.time };
        // 手动压缩独占一个轮次。开始已展示后，摘要和完成回执不再重播。
        const incoming = row.manualCompact ? e.actions?.filter(name => name !== 'compact') : e.actions;
        if (incoming?.length && now - e.time < 5000) {
          // 同一主轮次在一次扫描中可能有多条工具记录。合并本批候选，交给桌宠按开关和冷却选择。
          const actions = row.tool?.id > beforeBatch
            ? [...new Set([...row.tool.actions, ...incoming])] : incoming;
          row.tool = { id: ++this.sequence, batch: beforeBatch, turn: row.id, time: e.time, actions, latest:incoming };
        }
      }
      if (e.usage) {
        const old = row.usage, { input, cached, output } = e.usage;
        if (old) {
          if (output < old.output || input < old.input || cached < old.cached) continue;
          const amount = Math.max(0, input - old.input - (cached - old.cached)) + output - old.output;
          if (!amount && input === old.input) continue;
          if (amount) this.samples.push({ home: row.home, amount, time: e.time });
        }
        row.usage = e.usage;
      }
      row.last = e.time;
    }
    this.matchCompactStarts(compactStarts, homes, events, now, beforeBatch);
    // 静默超时清除缺失结束记录的活跃轮次。用户可能很久才答复，等待中的卡片沿用信封的生命周期。
    for (const [key, row] of this.threads)
      if (!homes.has(row.home) || (!row.pending.size && now - row.last > 10 * 60000)) this.threads.delete(key);
    this.samples = this.samples.filter(s => homes.has(s.home) && now - s.time < 60000);
    const rows = [...this.threads.values()].filter(r => !r.pending.size).map(r => ({
      home: r.home, id: r.id, since: r.since, output: r.usage?.output ?? null,
      // 只标记实际读到的主任务开始。中途接入和等待后恢复都不算新任务。
      started: r.started && now - r.since < 5000,
      ...(r.manualCompact && { manualCompact: true }),
      tool: r.tool && now - r.tool.time < 5000 ? r.tool : null,
      summon: r.summon && now - r.summon.time < 5000 ? r.summon : null,
    }));
    const snapshot = { rows, samples: this.samples };
    const key = JSON.stringify(snapshot);
    if (key === this.previous) return null;
    this.previous = key;
    return snapshot;
  }
}

// 默认只按时间选择。开启跨会话优先级后，仅比较同一轮扫描中的调用，不让上次的高优先级动作压住新事件。
function sessionTool(rows,settings) {
  const ranked = settings?.statusSessionPriority && rows.length > 1;
  let best = null, bestRank = 0, lastId = 0;
  for (const {tool} of rows) {
    if (!tool) continue;
    lastId = Math.max(lastId,tool.id);
    const rank = ranked ? toolPriority(tool,settings) : 0;
    const batch = ranked && best ? tool.batch - best.batch : 0;
    if (!best || (batch || rank - bestRank || tool.time - best.time || tool.id - best.id) > 0) {
      best = tool;
      bestRank = rank;
    }
  }
  // 画面归属仍取获选的主任务，消费编号覆盖整批。该任务先结束时，不补播同批落选的调用。
  return ranked && best && lastId > best.id ? {...best,id:lastId} : best;
}

// 同一桌宠汇总所代表的主任务；额度始终只看当前选中的实例。
export function petStatus(snapshot, instance, separate, now = Date.now(), settings) {
  const accepts = r => !separate || r.home === instance?.id;
  const rows = snapshot?.rows.filter(accepts) ?? [];
  const samples = snapshot?.samples.filter(accepts) ?? [];
  return {
    turns: rows.map(({ id, since, output, started, manualCompact }) =>
      ({ id, since, output, started, ...(manualCompact && { manualCompact }) })),
    level: loadLevel(rows.length, samples),
    tool: sessionTool(rows,settings),
    summon: rows.map(r => r.summon).filter(Boolean).sort((a,b)=>b.id-a.id)[0] ?? null,
    quota: statusQuota(instance, now),
  };
}
