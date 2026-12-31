import { StatusActivity, SpawnActivity } from '../core/status-activity.js';
import { createReadStream, watch } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { parentPort, workerData } from 'node:worker_threads';
import { isInheritedEvent, parserState, parseUsageEvent, TASK_END_EVENTS, tokens } from '../core/usage-parser.js';
import { readLogLines, compactedEvent, CompactedEnvelope } from '../core/log-lines.js';
import { waitResolutions, DesktopWaitReader } from '../core/desktop-waits.js';

// 定期检查近期日志，目录监听跟踪旧会话的追加，低频核对补齐漏掉的系统事件。
const RECONCILE_MS = 60000;
const RECENT_LOG_MS = 10 * 60000;
const CONTEXT_BYTES = 128 * 1024;
const LOG_TYPES = ['session_meta', 'turn_context', 'token_usage_record'];
const EVENT_TYPES = ['task_started', ...TASK_END_EVENTS, 'token_count'];
const LOG_MARKERS = LOG_TYPES.map((type) => `"${type}"`);
const EVENT_MARKERS = EVENT_TYPES.map((type) => `"${type}"`);
const EMPTY_USAGE = Object.freeze(tokens());
const sources = new Map();
// 多实例共用桌面通知日志，测试工作线程只能查看传入的隔离目录。
const desktopWaits = new DesktopWaitReader(workerData.startedAt, workerData.waitRoots);
let interval, timer, scanning = false;
let activity, enabledTools, ToolActivity, trackTools = false, trackSummon = false;
// 切回内置角色时恢复信封中仍在等待的提问和审批，不为已隐藏的通知重建信封。
let visibleWaits = [];

// 分项关闭时不采集桌面压缩回执，仍保留原有的通知读取。
function trackCompact() {
  return trackTools && (!enabledTools || enabledTools.has('compact'));
}

const TOOL_TYPES = new Set(['custom_tool_call','function_call','item_started','item_completed','context_compacted',
  'compacted','compaction','compaction_summary','context_compaction','image_generation_begin',
  'image_generation_end','image_generation_call']);
const TOOL_MARKERS = [...TOOL_TYPES].map(type => '"' + type + '"');

// 只对标准外层字段顺序走快速路径。不同版本、未知字段及用户答复仍交给完整解析器。
const LOG_HEADER = /^\{(?:"timestamp":"[0-9T:Z.+-]+",)?(?:"ordinal":\d+,)?"type":"(response_item|event_msg|compacted)","payload":\{(?:"type":"(\w+)"(?:,"role":"(\w+)")?)?/;
// 先读定长的日志头，遇到未知顺序时回退到完整事件解析。
function logHeader(line) {
  return LOG_HEADER.exec(line.toString('utf8', 0, 512));
}

// 压缩记录只留下外层元数据。损坏的记录在任务线程中跳过，账本仍执行自己的严格校验。
function compactReader() {
  const envelope = new CompactedEnvelope();
  let invalid = false;
  return {
    // 分块读入压缩摘要，一旦外层无效便停止解析这一行。
    write(bytes) {
      if (invalid) return;
      try { envelope.write(bytes); } catch { invalid = true; }
    },
    // 使用简短的有效事件继续原有的去重与轮次处理。
    finish() {
      if (invalid) return;
      try { return Buffer.from(JSON.stringify(envelope.event())); } catch { return; }
    },
  };
}

// 生图结果的 Base64 不含引号。流式略过图像，保留前后的编号、状态及错误字段，最后仍由 JSON 解析器验证。
function imageReader(prefix) {
  const parts = [Buffer.from(prefix)];
  let remaining = prefix.length, ended = false, tail = 0, length = 0;
  return {
    // 保留结果字段以外的元数据，跨数据块跳过图像正文。
    write(bytes) {
      length += bytes.length;
      if (remaining) {
        const n = Math.min(remaining, bytes.length);
        remaining -= n;
        bytes = bytes.subarray(n);
      }
      if (!ended) {
        const end = bytes.indexOf(34);
        if (end < 0) return;
        bytes = bytes.subarray(end);
        ended = true;
      }
      tail += bytes.length;
      if (tail <= 1024 * 1024) parts.push(bytes);
    },
    // 收到完整的结果结尾后，再交给上层解析元数据。
    finish() {
      // 沿用完整解析的大小上限。小记录允许带较长的修订提示，超大结果只保留短回执。
      if (ended && (length <= 1024 * 1024 || tail <= 65536)) return Buffer.concat(parts);
    },
  };
}

// 创建子代理只匹配小于 8 KiB 的回执；用户消息可能携带等待卡片的答复，不能一并跳过。
function largeLineReader(head) {
  const header = logHeader(head);
  if (header?.[1] === 'compacted') return trackCompact() ? compactReader() : null;
  if (header?.[1] !== 'response_item') return;
  const kind = header[2];
  if (kind === 'custom_tool_call_output' || kind === 'function_call_output' || kind === 'reasoning'
    || (kind === 'message' && ['assistant','developer','system'].includes(header[3]))) return null;
  if (kind === 'image_generation_call') {
    const match = /"result"\s*:\s*"/.exec(head.toString('latin1'));
    if (match) return imageReader(head.subarray(0,match.index + match[0].length));
  }
}

// 结果记录中的大图只保留元数据，其他超长工具输出仍然跳过。
function parseActivity(line) {
  if (line.subarray(0,1024).includes('"compacted"')) {
    const summary = compactedEvent(line);
    if (summary) return summary;
  }
  if (line.length > 1024 * 1024) {
    const head = line.subarray(0,65536).toString('utf8');
    if (!/"(image_generation_call|image_generation_end|ImageGeneration|image_gen\.generation)"/.test(head)) return;
    const match = /"result"\s*:\s*"/.exec(head);
    if (!match) return;
    const start = Buffer.byteLength(head.slice(0,match.index + match[0].length));
    const end = line.indexOf(34,start);
    if (end < 0 || line.length - end > 65536) return;
    line = Buffer.concat([line.subarray(0,start),line.subarray(end)]);
  }
  try { return JSON.parse(line.toString('utf8')); } catch { return null; }
}

// 仅在有待确认的创建请求时读取对应的小型回执，不解析普通对话和其它工具输出。
function activityEvent(line, state, event, home, kind) {
  if (!state.thread || state.source !== '主任务' || !state.turn || state.turnFinished) return;
  if (!event) {
    if (!line) return;
    const spawn = trackSummon && (!kind || kind === 'function_call' || kind === 'function_call_output')
      && line.length <= 1024 * 1024 && (line.includes('"spawn_agent"') && line.includes('"function_call"')
      || (line.length < 8192 && line.includes('"function_call_output"') && state.spawn?.pending.size
        && [...state.spawn.pending.keys()].some(id=>line.includes(id))));
    if (!spawn) {
      if (!trackTools || !ToolActivity) return;
      if (kind) {
        if (!TOOL_TYPES.has(kind)) return;
      } else {
        const header = line.subarray(0,65536);
        if (!TOOL_MARKERS.some(mark => header.includes(mark))) return;
      }
    }
    event = parseActivity(line);
    if (!event) return;
  }
  const time = Date.parse(event.timestamp), p = event.payload;
  if (!p || !(time > workerData.startedAt) || isInheritedEvent(event, state, time)
    || (p.thread_id && p.thread_id !== state.thread) || (p.turn_id && p.turn_id !== state.turn)) return;
  const record = { home, thread: state.thread, turn: state.turn, time, activity: true };
  if (trackSummon && event.type === 'response_item' && (p.name === 'spawn_agent' || p.type === 'function_call_output')) {
    // 普通工具回执不创建缓存，也不会被当作子代理创建成功。
    if (p.type === 'function_call_output' && !state.spawn?.pending.has(p.call_id)) return;
    if ((state.spawn ??= new SpawnActivity()).read(p, state.turn)) return { ...record, summon: true };
    return;
  }
  if (event.type === 'token_usage_record' || p.type === 'token_count') {
    const usage = completedTurnUsage(state);
    if (usage) return { ...record, usage };
  } else if (trackTools && ToolActivity && ['response_item','event_msg','compacted'].includes(event.type)) {
    const actions = (state.statusTools ??= new ToolActivity()).read(event, time, enabledTools, state.turn);
    if (actions.length) return { ...record, actions };
  }
}

// 与账本一样用文件编号和创建时间识别更换，支持 Windows 和 macOS。
function identity(stat) {
  return `${stat.dev}:${stat.ino}:${stat.birthtimeMs}`;
}

// 只解析会话、轮次和计数记录，跳过对话正文与工具输出。
function taskEvent(line) {
  // 替换历史可能含有旧的任务边界，先检查外层，避免解码整份历史。
  if (line?.length > 1024 * 1024 && line.subarray(0,1024).includes('"compacted"')) return null;
  if (!line || !(LOG_MARKERS.some((marker) => line.includes(marker))
    || (line.includes('"event_msg"') && EVENT_MARKERS.some((marker) => line.includes(marker))))) return null;
  try {
    const event = JSON.parse(line.toString('utf8'));
    return LOG_TYPES.includes(event?.type)
      || (event?.type === 'event_msg' && EVENT_TYPES.includes(event.payload?.type)) ? event : null;
  } catch {
    return null;
  }
}

// 按本次检查的文件长度读取完整行，半行保留原偏移，超长行也不会无限累积内存。
function logLines(file, offset, size) {
  if (offset >= size) return [];
  const stream = createReadStream(file, { start: offset, end: size - 1, highWaterMark: CONTEXT_BYTES });
  return readLogLines(stream, offset, { largeLineReader });
}

// 校验完整的轮次计数，只把显示需要的输入、输出和缓存分项交给主进程。
function usageDifference(total, baseline) {
  if (!total || !baseline) return null;
  const input = total.input_tokens - baseline.input_tokens;
  const output = total.output_tokens - baseline.output_tokens;
  const cached = total.cached_input_tokens - baseline.cached_input_tokens;
  if (!Number.isSafeInteger(input + output) || input < 0 || output < 0
    || cached < 0 || cached > input || input + output === 0) return null;
  return { input, output, cached };
}

// 优先使用 Codex 报出的本轮累计。旧日志可用会话累计差值，或去重后的独立请求记录。
function completedTurnUsage(state) {
  const cumulative = state.nativeTurnUsage ?? usageDifference(state.total, state.turnBaseline);
  if (cumulative || !state.turnRequests?.size) return cumulative;
  const total = tokens();
  for (const request of state.turnRequests.values()) {
    total.input_tokens += request.input_tokens;
    total.output_tokens += request.output_tokens;
    total.cached_input_tokens += request.cached_input_tokens;
  }
  return usageDifference(total, EMPTY_USAGE);
}

// 只有读到开始边界才把之前的会话累计作为基线；日志从中间接入时仍可使用本轮原生快照。
function beginTurnUsage(state, previousTurn, atStart) {
  delete state.spawn;
  const firstTurn = !previousTurn && state.fromBeginning && !state.parent && state.boundary === null;
  state.turnBaseline = atStart ? state.total ?? (firstTurn ? EMPTY_USAGE : null) : null;
  state.collectTurnRequests = atStart || state.fromBeginning;
  state.turnFinished = false;
  // 会话辅助函数可以复用，上一轮 exec 的补播标记不能带入新轮次。
  if (state.statusTools) state.statusTools.calls.length = 0;
  state.nativeTurnUsage = null;
  state.turnRequests = null;
}

// 实时提醒只需要计数，直接读取快照，省去账本用的配额解析、请求摘要与费用字段。
function applyTurnUsage(event, state, timestamp, inherited) {
  if (state.source !== '主任务' || !Number.isFinite(timestamp)) return;
  const payload = event.payload;
  if (event.type === 'event_msg') {
    const raw = payload.info?.total_token_usage;
    if (!raw) return;
    const next = tokens(raw);
    if (!inherited && state.total && next.total_tokens < state.total.total_tokens) state.turnBaseline = null;
    state.total = next;
    return;
  }
  if (inherited || (payload?.thread_id && state.thread && payload.thread_id !== state.thread)) return;
  if (payload?.turn_id && payload.turn_id !== state.turn) {
    // 迟到的其他轮记录不能切换正在工作的轮次；缺少开始事件的原生记录仍能用自身轮次定位。
    if (state.turn && !state.turnFinished) return;
    const previousTurn = state.turn;
    state.turn = payload.turn_id;
    beginTurnUsage(state, previousTurn, false);
  }
  if (!state.turn) return;
  const native = payload?.turn_token_usage && usageDifference(tokens(payload.turn_token_usage), EMPTY_USAGE);
  if (native) {
    const previous = state.nativeTurnUsage;
    if (!previous || native.input + native.output >= previous.input + previous.output)
      state.nativeTurnUsage = native;
    // 可信的完整快照到达后，请求级备份不再需要，也无需随每次追加复制。
    state.turnRequests = null;
  } else if (state.collectTurnRequests && !state.nativeTurnUsage && payload?.usage) {
    const request = tokens(payload.usage);
    if (!usageDifference(request, EMPTY_USAGE)) return;
    const key = payload.response_id ? `response:${payload.response_id}` : `record:${event.ordinal ?? timestamp}`;
    (state.turnRequests ??= new Map()).set(key, request);
  }
}

// 文件身份由首条有效会话元数据确定，继承的累计只用于确认旧格式的基线。
function applyTaskEvent(event, state, home) {
  if (!event) return;
  if (event.type === 'session_meta') {
    if (state.thread) return;
    parseUsageEvent(event, state, home);
    return;
  }
  const timestamp = Date.parse(event.timestamp);
  const inherited = isInheritedEvent(event, state, timestamp);
  if (event.type === 'token_usage_record' || event.payload?.type === 'token_count') {
    applyTurnUsage(event, state, timestamp, inherited);
    return;
  }
  if (inherited) return;

  const previousTurn = state.turn;
  const { task } = parseUsageEvent(event, state, home);
  if (state.turn && state.turn !== previousTurn && state.source === '主任务') beginTurnUsage(state, previousTurn, true);
  // 只有实际的开始事件能锁定中转站用量，轮次配置和回读计数都不能替代它。
  if (event.type === 'event_msg' && event.payload.type === 'task_started' && state.source === '主任务')
    return { start: true, thread: state.thread, turn: state.turn, time: timestamp, source: state.source };
  // 结束事件可以补上未知轮次，重复的旧结束记录不能改写已有的轮次归属。
  if (task?.turn && !state.turn) state.turn = task.turn;
  if (task?.turn && task.turn === state.turn) {
    if (task.status === 'complete' && task.source === '主任务') task.turnUsage = completedTurnUsage(state);
    // 明确失败后迟到的计数或工具结果不能让任务重新进入运行态。
    if (event.payload.type !== 'error') state.turnFinished = true;
  }
  // 通用错误仍可提醒，可能随后重试，不能当成明确的轮次结束边界。
  if (task && event.payload.type !== 'error') task.terminal = true;
  // 仅采用带结束边界的真实中断，过滤会话分支复制的父轮次标记。
  if (task?.status === 'cancelled' && event.payload.reason === 'interrupted'
    && Number.isFinite(event.payload.completed_at)) task.interrupted = true;
  return task;
}

// 旧会话首次追加时跳过空行或无效记录，找到文件自身的身份和继承边界即可停止。
async function readMetadata(file, offset, state, home) {
  for await (const { line } of logLines(file, 0, offset)) {
    const event = taskEvent(line);
    if (event?.type !== 'session_meta') continue;
    applyTaskEvent(event, state, home);
    if (state.thread) break;
  }
}

// 老会话首次追加时回读近期上下文，恢复轮次和已落盘的计数，无需重扫全部历史。
async function restoreRecentContext(file, offset, state, home) {
  const start = Math.max(0, offset - CONTEXT_BYTES);
  state.fromBeginning = start === 0;
  for await (const { line } of logLines(file, start, offset)) {
    applyTaskEvent(taskEvent(line), state, home);
  }
}

// 文件无变化只做元数据检查，追加时从上次完整行继续，替换或截断时重新验证事件时间。
async function checkFile(source, file, changedByWatch) {
  const stat = await fs.lstat(file).catch((error) => {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return null;
    throw error;
  });
  if (!stat?.isFile()) {
    source.files.delete(file);
    source.recent.delete(file);
    return [];
  }
  // 按偏好间隔核对近期有写入的日志，包括恢复后仍在追加的旧会话。
  const expires = stat.mtimeMs + RECENT_LOG_MS;
  if (expires > Date.now()) source.recent.set(file, expires);
  else source.recent.delete(file);
  const previous = source.files.get(file);
  const key = identity(stat);
  const sameFile = previous?.key === key;
  if (sameFile && previous.size === stat.size && previous.mtime === stat.mtimeMs) return [];
  const continuing = sameFile && stat.size > previous.size;
  // 启动前未变化的文件只记长度。首次发现的短会话也检查启动后的实际事件。
  let offset = continuing ? previous.offset : !changedByWatch && stat.mtimeMs <= workerData.startedAt ? stat.size : 0;
  const prior = continuing ? previous.state : null;
  let state = prior ? { ...prior, turnRequests: prior.turnRequests && new Map(prior.turnRequests) } : null;
  const tasks = [];
  if (offset < stat.size) {
    const start = offset;
    if (!state) {
      state = { ...parserState(), fromBeginning: !start };
      if (start) {
        if (start > CONTEXT_BYTES) await readMetadata(file, start, state, source.id);
        await restoreRecentContext(file, start, state, source.id);
      }
    }
    for await (const entry of logLines(file, start, stat.size)) {
      offset = entry.offset;
      if (!entry.line?.length) continue;
      const header = logHeader(entry.line);
      const response = header?.[1] === 'response_item';
      const compressed = header?.[1] === 'compacted';
      const kind = compressed ? 'compacted' : header?.[2];
      // 工具返回值和模型推理内容不产生任务边界。已知压缩记录只读取外层，避免扫描替换历史里的旧通知。
      if (response && (kind === 'custom_tool_call_output' || kind === 'reasoning'
        || (kind === 'function_call_output' && !state.spawn?.pending.size))) continue;
      if (compressed && !trackCompact()) continue;
      // 任务继续执行时也可撤销已处理的卡片。没有对应审批时跳过操作结果，避免反序列化工具输出。
      if (state.source === '主任务' && state.thread && (!kind || kind === 'message'
        || (kind === 'item_completed' && source.approvals.size))) {
        const approvals = source.approvals.get(state.thread);
        for (const answer of waitResolutions(entry.line, state.thread, approvals)) {
          if (answer.time > workerData.startedAt && !isInheritedEvent(answer, state, answer.time))
            tasks.push({ home: source.id, thread: state.thread, request: answer.request, time: answer.time, event: answer.event, resolved: true });
        }
      }
      if (response && kind === 'message') continue;
      const event = !kind || (header[1] === 'event_msg' && EVENT_TYPES.includes(kind)) ? taskEvent(entry.line) : null;
      const task = applyTaskEvent(event, state, source.id);
      if (activity && !task) {
        const signal = activityEvent(entry.line, state, event, source.id, kind);
        if (signal) tasks.push(signal);
      }
      if (!task) continue;
      if (!(task.time > workerData.startedAt)) continue;
      // 同一日志的边界和用量一起发送，实时提醒和计费观测均独立于账本。
      tasks.push({ home: source.id, thread: task.thread || path.basename(file, '.jsonl'),
        turn: task.turn, time: task.time, status: task.status, source: task.source, turnUsage: task.turnUsage,
        // 仅把限额事件的编号与账号摘要交给主进程，实际失败原因与队列仍须逐轮复查。
        ...(task.usageLimited ? { usageLimited: true, account: state.account } : {}),
        ...(task.start ? { start: true } : {}), ...(task.terminal ? { terminal: true } : {}),
        ...(task.interrupted ? { interrupted: true } : {}) });
    }
  }
  source.files.set(file, { key, size: stat.size, mtime: stat.mtimeMs, offset, state });
  return tasks;
}

// 仅枚举明文会话日志，跳过归档与子目录中的符号链接。
async function listLogs(directory, files, recursive = true) {
  const entries = await fs.readdir(directory, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    const file = path.join(directory, entry.name);
    if (recursive && entry.isDirectory()) await listLogs(file, files);
    else if (entry.isFile() && entry.name.endsWith('.jsonl')) files.add(file);
  }
}

// 日志目录尚未创建时监听它的父目录，首次短会话无需等到下一次定期核对。
async function watchSource(source) {
  const stat = await fs.stat(source.root).catch(() => null);
  if (sources.get(source.id) !== source) return;
  const exists = !!stat?.isDirectory();
  const location = exists ? source.root : source.home;
  const key = exists ? identity(stat) : null;
  if (source.watcher && source.watchKey === key) return;
  source.watcher?.close();
  source.watcher = null;
  try {
    const watcher = watch(location, { recursive: exists }, (event, name) => {
      if (source.watcher !== watcher) return;
      if (!exists || !name) {
        if (!name || exists || name === 'sessions') source.reconcile = true;
        return;
      }
      const file = path.resolve(source.root, name);
      if (file !== source.root && !file.startsWith(source.root + path.sep)) return;
      if (file.endsWith('.jsonl')) source.changed.add(file);
      else if (event === 'rename') source.folders.add(file);
    });
    source.watcher = watcher;
    source.watchKey = key;
    // 目录删除、休眠或文件系统监听失效后，下次目录核对会恢复监听。
    watcher.on('error', () => {
      if (source.watcher !== watcher) return;
      watcher.close();
      source.watcher = null;
    });
  } catch {
    // 某些文件系统不提供变更事件，定时核对仍能读取该实例。
  }
}

// 系统可能合并或漏掉建档通知，近期文件与日期目录始终按设置间隔核对。
async function pollRecentLogs(source, files) {
  const now = Date.now();
  for (const [file, expires] of source.recent) {
    if (expires > now) files.add(file);
    else source.recent.delete(file);
  }
  const directories = new Map();
  const folders = [source.root];
  for (const offset of [-1, 0, 1]) {
    const date = new Date(now);
    date.setDate(date.getDate() + offset);
    folders.push(path.join(source.root, String(date.getFullYear()),
      String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')));
  }
  for (const folder of folders) {
    const stat = await fs.stat(folder).catch(() => null);
    if (!stat?.isDirectory()) continue;
    const key = `${identity(stat)}:${stat.mtimeMs}`;
    directories.set(folder, key);
    if (source.polledFolders.get(folder) === key) continue;
    // 新日志只有目录条目变化时才重新枚举当前目录，不递归访问全年历史。
    await listLogs(folder, files, false);
  }
  source.polledFolders = directories;
}

// 读取一批变更。遇到目录事件时只检查该目录，根目录核对同时回收已移除的偏移。
async function checkSource(source) {
  const { changed, folders, retries, reconcile } = source;
  source.changed = new Set();
  source.folders = new Set();
  source.retries = new Set();
  source.reconcile = false;
  const files = new Set();
  if (reconcile || folders.has(source.root)) {
    await watchSource(source);
    await listLogs(source.root, files);
    for (const file of source.files.keys()) if (!files.has(file)) {
      source.files.delete(file);
      source.recent.delete(file);
    }
  } else {
    await pollRecentLogs(source, files);
    for (const folder of folders)
      if ((await fs.lstat(folder).catch(() => null))?.isDirectory()) await listLogs(folder, files);
  }
  for (const file of changed) files.add(file);
  for (const file of retries) files.add(file);
  const tasks = [];
  for (const file of files) {
    if (sources.get(source.id) !== source) return [];
    try {
      for (const task of await checkFile(source, file, changed.has(file) || retries.has(file))) tasks.push(task);
    } catch {
      // 写入或换文件时的短暂读取错误再试一轮，长期不可读的文件交给低频核对。
      if (!retries.has(file)) source.retries.add(file);
    }
  }
  return sources.get(source.id) === source ? tasks : [];
}

// 只为主进程尚未移除的审批保留匹配编号，避免将无关命令的标识送到主进程。
function trackApprovals(waits) {
  for (const { home, thread, request, event } of waits) {
    const map = sources.get(home)?.approvals;
    if (!map || event !== 'approval') continue;
    if (!map.has(thread)) map.set(thread, new Set());
    map.get(thread).add(request);
  }
}

// 同一批发送开始和结束边界；只有开始时用独立消息，保持原有完成任务消息的契约。
async function scan() {
  timer = null;
  scanning = true;
  try {
    // 用户开启工具表情后才加载语法分析器。安装文件损坏也不能中断原有任务及审批提醒。
    if (trackTools && ToolActivity === undefined) {
      try { ({ ToolActivity } = await import('../core/status-tools.js')); }
      catch { ToolActivity = null; }
    }
    // 先读通知，再查同一批会话的答复和结束边界，已经处理的卡片无需进入展示队列。
    const compactStarts = trackCompact() ? [] : undefined;
    const waits = await desktopWaits.scan(sources, Date.now(), compactStarts).catch(() => []);
    // 整批扫描使用同一组编号。中途移除信封不能丢掉本批回执，也不能代替真实审批。
    for (const source of sources.values()) source.approvals.clear();
    const pending = visibleWaits;
    trackApprovals(pending);
    if (activity) trackApprovals(activity.pendingApprovals());
    trackApprovals(waits);
    const batches = await Promise.allSettled([...sources.values()].map(checkSource));
    const events = batches.flatMap((batch) => batch.status === 'fulfilled' ? batch.value : []);
    const starts = events.filter((task) => task.start);
    const tasks = events.filter((task) => !task.start && !task.resolved && !task.activity);
    if (activity) {
      const snapshot = activity.update([...events, ...waits], new Set(sources.keys()), Date.now(), pending,
        trackCompact() ? compactStarts : undefined);
      // 复用任务和待办记录，不另外启动检测或向角色页发送编号。
      for (const task of activity.completed.values()) task.workComplete = true;
      if (snapshot) parentPort.postMessage({ type: 'status-activity', snapshot });
    }
    waits.push(...events.filter(task => task.resolved));
    if (tasks.length || waits.length)
      parentPort.postMessage({ type: 'tasks', tasks, ...(starts.length ? { starts } : {}), ...(waits.length ? { waits } : {}) });
    else if (starts.length) parentPort.postMessage({ type: 'task-starts', starts });
  } finally {
    scanning = false;
    schedule();
  }
}

// 有实例时只安排一轮轻量检查，连续写入或检查尚未结束时不会堆积定时任务。
function schedule(delay = interval) {
  if (!timer && !scanning && sources.size) timer = setTimeout(scan, delay);
}

// 目录核对用于启动后的兜底和系统唤醒，可合并到当前批次。
function reconcileSources() {
  for (const source of sources.values()) source.reconcile = true;
  clearTimeout(timer);
  timer = null;
  schedule(0);
}

// 重配时只增删变化的实例，间隔调整不会重置已有会话的读取位置。
function configure({ instances, interval: nextInterval, status = false, toolActions }) {
  if (status && !activity) activity = new StatusActivity();
  const tools = status === 'tools' || status === 'tools+summon' || status === true;
  const summon = status === 'summon' || status === 'tools+summon' || status === true;
  if (trackSummon && !summon) {
    for (const source of sources.values())
      for (const file of source.files.values()) if (file.state) delete file.state.spawn;
    for (const row of activity.threads.values()) delete row.summon;
  }
  trackSummon = summon;
  if (trackTools && !tools) {
    for (const source of sources.values())
      for (const file of source.files.values()) if (file.state) delete file.state.statusTools;
    for (const row of activity.threads.values()) delete row.tool;
  }
  trackTools = tools;
  enabledTools = tools && toolActions ? new Set(toolActions) : undefined;
  if (!status && activity) {
    activity = null;
    parentPort.postMessage({ type: 'status-activity', snapshot: null });
  }
  const ids = new Set(instances.map(({ id }) => id));
  let removed = false;
  for (const [id, source] of sources) {
    if (ids.has(id)) continue;
    removed = true;
    source.watcher?.close();
    sources.delete(id);
  }
  // 最后一个实例移除后不会再定时扫描，主动清除已移除实例的动作和用量。
  if (activity && removed) {
    const snapshot = activity.update([], ids);
    if (snapshot) parentPort.postMessage({ type: 'status-activity', snapshot });
  }
  let added = false;
  for (const { id, home } of instances) {
    if (sources.has(id)) continue;
    sources.set(id, { id, home, root: path.join(home, 'sessions'), files: new Map(), approvals: new Map(),
      recent: new Map(), polledFolders: new Map(), changed: new Set(), folders: new Set(), retries: new Set(), reconcile: true });
    added = true;
  }
  if (added || interval !== nextInterval) {
    interval = nextInterval;
    clearTimeout(timer);
    timer = null;
    schedule(added ? 0 : interval);
  }
}

// 一个 Worker 负责所有实例，核对过程与账本的查询和重建队列独立。
parentPort.on('message', (message) => {
  if (message.type === 'configure') configure(message);
  if (message.type === 'task-waits') visibleWaits = message.waits;
  if (message.type === 'reconcile') reconcileSources();
});
setInterval(reconcileSources, RECONCILE_MS).unref();
