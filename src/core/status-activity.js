import { loadLevel, statusQuota } from '../shared/status-expressions.js';

// 任务线程私有。对外的短编号只在本次运行有效，不发送线程、轮次、路径或调用参数。
export class StatusActivity {
  threads = new Map();
  samples = [];
  sequence = 0;
  previous = '';

  // 按事件时间处理同批的开始、快照、等待和结束。中途开启功能只建立用量基线。
  update(events, homes, now = Date.now()) {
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
            started: !!e.start, usage: e.start ? { input: 0, cached: 0, output: 0 } : null };
          this.threads.set(key, row);
        }
      }
      if (!row || (e.turn && row.turn !== e.turn)) continue;
      if (e.event === 'question' || e.event === 'approval') {
        row.started = false;
        row.wait = !e.resolved;
        if (e.resolved) row.last = e.time;
      }
      if (!e.activity) continue;
      // 召唤与普通工具独立保存，同一轮扫描里的后续命令不会覆盖创建回执。
      if (e.summon) row.summon = { id: ++this.sequence, turn: row.id, time: e.time };
      if (e.actions?.length) {
        row.tool = { id: ++this.sequence, turn: row.id, time: e.time, actions: e.actions };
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
      row.wait = false;
    }
    // 崩溃或截断时可能缺失结束记录，静默超时后停止显示，后续新活动可重新接入。
    for (const [key, row] of this.threads)
      if (!homes.has(row.home) || now - row.last > 10 * 60000) this.threads.delete(key);
    this.samples = this.samples.filter(s => homes.has(s.home) && now - s.time < 60000);
    const rows = [...this.threads.values()].filter(r => !r.wait).map(r => ({
      home: r.home, id: r.id, since: r.since, output: r.usage?.output ?? null,
      // 只标记实际读到的主任务开始。中途接入和等待后恢复都不算新任务。
      started: r.started && now - r.since < 5000,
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

// 同一桌宠汇总所代表的主任务；额度始终只看当前选中的实例。
export function petStatus(snapshot, instance, separate, now = Date.now()) {
  const accepts = r => !separate || r.home === instance?.id;
  const rows = snapshot?.rows.filter(accepts) ?? [];
  const samples = snapshot?.samples.filter(accepts) ?? [];
  return {
    turns: rows.map(({ id, since, output, started }) => ({ id, since, output, started })),
    level: loadLevel(rows.length, samples),
    tool: rows.map(r => r.tool).filter(Boolean).sort((a, b) => b.time - a.time)[0] ?? null,
    summon: rows.map(r => r.summon).filter(Boolean).sort((a,b)=>b.id-a.id)[0] ?? null,
    quota: statusQuota(instance, now),
  };
}
