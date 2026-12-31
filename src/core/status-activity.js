import { WAIT_MAX_AGE } from './desktop-waits.js';
import { toolPriority } from '../shared/status-cycle.js';
import { loadLevel, statusQuota } from '../shared/status-expressions.js';

// 只配对当前主轮次的创建请求与成功回执。缓存不含参数、任务名或代理消息。
export class SpawnActivity {
  pending = new Map();

  // 只消费一次同编号回执，缺失轮次或未知结果不能视为创建成功。
  read(p, turn) {
    const id = p.call_id;
    if (turn == null || typeof id !== 'string' || !id || id.length > 256) return false;
    if (p.type === 'function_call' && p.namespace === 'collaboration' && p.name === 'spawn_agent') {
      if (this.pending.size >= 32) this.pending.delete(this.pending.keys().next().value);
      this.pending.set(id, turn);
    }
    if (p.type !== 'function_call_output' || this.pending.get(id) !== turn) return false;
    this.pending.delete(id);
    try {
      // 拒绝超大的回执，避免解析非创建结果的日志内容。
      if (typeof p.output === 'string' && p.output.length > 8192) return false;
      const result = typeof p.output === 'string' ? JSON.parse(p.output) : p.output;
      return !result?.error && result?.success !== false && result?.status !== 'failed'
        && [result?.task_name, result?.agent_id].some(value => typeof value==='string' && !!value.trim());
    } catch { return false; }
  }
}

// 任务线程私有。对外的短编号只在本次运行有效，不发送线程、轮次、路径或调用参数。
export class StatusActivity {
  threads = new Map();
  // 仅在工作线程内保留本批实际从工作转为空闲的完成事件。
  completed = new Map();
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
    // 同一时间可能收到大量重试回执。限定待配对数量，避免一次扫描无限增长。
    for (const start of starts) this.compactStarts.push(start);
    if (this.compactStarts.length > 256) this.compactStarts.splice(0, this.compactStarts.length - 256);
    this.compactStarts = this.compactStarts.filter(({ thread, time }) => {
      // 已经结束的短轮次不能把回执带到下一条排队消息。
      if (now - time >= 5000 || events.some(e => e.thread === thread && e.terminal && e.time >= time)) return false;
      const matches = [];
      for (const home of homes) {
        const row = this.threads.get(JSON.stringify([home, thread]));
        if (row?.startedAt != null && Math.abs(row.since - time) <= 1000) matches.push(row);
      }
      if (!matches.length) return true;
      const [row] = matches;
      if (matches.length !== 1 || row.manualCompact || row.waited || row.pending.size) return false;
      row.manualCompact = true;
      if (!row.tool?.actions.includes('compact')) {
        row.tool = { id: ++this.sequence, batch, turn: row.id, time: Math.max(time, row.since),
          actions: ['compact'], latest: ['compact'] };
      }
      return false;
    });
  }

  // 信封可以手动移除或被免打扰隐藏。仅在工作线程内保留仍须匹配的审批编号。
  *pendingApprovals() {
    for (const row of this.threads.values()) {
      for (const wait of row.pending.values()) if (wait.event === 'approval') yield wait;
    }
  }

  // 任务中途开启表情时，已有卡片和新通知都必须按实例、对话、轮次分别匹配。
  applyWait(row, e) {
    if (e.turn && row.turn !== e.turn) return;
    // 直接通知可能没有轮次编号。仅在确实读过开工事件时，才可排除上一轮迟到的卡片。
    if (!e.turn && row.startedAt != null && e.time < row.startedAt) return;
    // 桌面通知与会话答复来自不同日志，答复可能先到。按轮次、类型和编号去重。
    const request = JSON.stringify([e.event, e.request]);
    // 即使先收到答复，也能确定本轮已经开工，恢复时不再补播眨眼。
    row.waited = true;
    if (e.resolved) {
      // 多份回执跨批抵达时只推进已处理时间，避免旧记录重新打开卡片。
      row.resolved.set(request, Math.max(row.resolved.get(request) ?? e.time, e.time));
      if (e.event === 'question' || e.time >= row.pending.get(request)?.time) row.pending.delete(request);
    } else {
      // 通知和回复来自不同文件，已答复的卡片可能稍后才被扫描到。
      const resolvedAt = row.resolved.get(request);
      if (resolvedAt != null && (e.event === 'question' || resolvedAt >= e.time)) return;
      // 仅保留匹配需要的标识和时间。重复读取旧通知不能倒退新审批的时间边界。
      const time = Math.max(row.pending.get(request)?.time ?? e.time, e.time);
      row.pending.set(request, { home: e.home, thread: e.thread, request: e.request, event: e.event, time });
      row.tool = row.summon = null;
    }
    row.last = Math.max(row.last, e.time);
  }

  // 按事件时间处理同批的开始、快照、等待和结束。中途开启功能只建立用量基线。
  update(events, homes, now = Date.now(), visibleWaits = [], compactStarts) {
    // 同批扫描可能先读到答复、再读到本轮第一份活动。只在当前批次暂存这些边界。
    const beforeBatch = this.sequence;
    const earlier = [...visibleWaits];
    this.completed.clear();
    for (const e of events.sort((a, b) => a.time - b.time)) {
      if (!e.thread || (e.source && e.source !== '主任务')) continue;
      const key = JSON.stringify([e.home, e.thread]);
      let row = this.threads.get(key);
      if (e.terminal) {
        if (row && (!e.turn || row.turn === e.turn)) {
          this.threads.delete(key);
          if (row.startedAt != null && e.turn && e.status === 'complete') this.completed.set(e.home, e);
          else this.completed.delete(e.home);
        }
        continue;
      }
      const isWait = e.event === 'question' || e.event === 'approval';
      if (!row && isWait) {
        earlier.push(e);
        continue;
      }
      if (e.start || (!row && e.activity && e.turn)) {
        if (row?.turn !== e.turn || !row) {
          row = { id: ++this.sequence, home: e.home, turn: e.turn, since: e.time, last: e.time,
            startedAt: e.start ? e.time : null, pending: new Map(), resolved: new Map(),
            usage: e.start ? { input: 0, cached: 0, output: 0 } : null };
          // 只为中途接入的任务恢复等待。明确的新轮次不能继承上一轮的审批。
          if (!e.start) for (const wait of earlier) {
            if (wait.home === e.home && wait.thread === e.thread) this.applyWait(row, wait);
          }
          this.threads.set(key, row);
        }
      }
      if (!row || (e.turn && row.turn !== e.turn)) continue;
      if (isWait) this.applyWait(row, e);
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
          if (amount && !row.pending.size) this.samples.push({ home: row.home, amount, time: e.time });
        }
        row.usage = e.usage;
      }
      row.last = Math.max(row.last, e.time);
    }
    this.matchCompactStarts(compactStarts, homes, events, now, beforeBatch);
    // 等待中的轮次不能按普通空闲任务清理。旧答复只需覆盖桌面通知可能重放的时间段。
    for (const [key, row] of this.threads) {
      // 唤醒后的同一批次可能既有超时任务又有成功回执。先移除失效轮次，避免吞掉最后一次庆祝。
      if (!homes.has(row.home) || (!row.pending.size && now - row.last > 10 * 60000)) {
        this.threads.delete(key);
        continue;
      }
      // 只有仍在运行或等待审批的主任务才能阻止庆祝。
      this.completed.delete(row.home);
      for (const [key, time] of row.resolved) if (now - time > WAIT_MAX_AGE) row.resolved.delete(key);
    }
    this.samples = this.samples.filter(s => homes.has(s.home) && now - s.time < 60000);
    const rows = [...this.threads.values()].filter(r => !r.pending.size).map(r => ({
      home: r.home, id: r.id, since: r.since, output: r.usage?.output ?? null,
      // 只标记实际读到的主任务开始。中途接入和等待后恢复都不算新任务。
      started: r.startedAt != null && !r.waited && now - r.since < 5000,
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
    const batch = ranked && best ? (tool.batch ?? 0) - (best.batch ?? 0) : 0;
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
  // 中断或关闭采集时仍可显示额度。省略轮次表，让渲染端丢弃旧线程的事件编号和冷却时间。
  if (!snapshot) return { quota: statusQuota(instance, now) };
  // 分实例模式只统计当前目录；单角色模式汇总全部已发现的目录。
  const accepts = r => !separate || r.home === instance?.id;
  const rows = snapshot.rows.filter(accepts);
  const samples = snapshot.samples.filter(accepts);
  return {
    turns: rows.map(({ id, since, output, started, manualCompact }) =>
      ({ id, since, output, started, ...(manualCompact && { manualCompact }) })),
    level: loadLevel(rows.length, samples),
    tool: sessionTool(rows,settings),
    summon: rows.map(r => r.summon).filter(Boolean).sort((a,b)=>b.id-a.id)[0] ?? null,
    quota: statusQuota(instance, now),
  };
}
