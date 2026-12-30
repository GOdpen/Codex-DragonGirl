import { classify } from './file-action.js';
import { skillSignal } from './skill-activity.js';
import { parse } from 'acorn';

// 只配对当前主轮次的创建请求与成功回执。缓存不含参数、任务名或代理消息。
export class SpawnActivity {
  pending = new Map();

  // 只消费一次同编号回执，缺失轮次或未知结果不能视为创建成功。
  read(p,turn) {
    const id = p.call_id;
    if (turn == null || typeof id !== 'string' || !id || id.length > 256) return false;
    if (p.type === 'function_call' && p.namespace === 'collaboration' && p.name === 'spawn_agent') {
      if (this.pending.size >= 32) this.pending.delete(this.pending.keys().next().value);
      this.pending.set(id,turn);
    }
    if (p.type !== 'function_call_output' || this.pending.get(id) !== turn) return false;
    this.pending.delete(id);
    try {
      const result = typeof p.output === 'string' ? JSON.parse(p.output) : p.output;
      return !result?.error && result?.success !== false && result?.status !== 'failed'
        && [result?.task_name,result?.agent_id].some(value=>typeof value==='string' && !!value.trim());
    } catch { return false; }
  }
}

// 只保留动作类别。忽略工具参数、字符串中的示例以及未知条件分支。
function toolAction(name) {
  if (typeof name !== 'string') return;
  if (name === 'image_gen__imagegen' || name === 'imagegen') return 'paint';
  if (name === 'web__run') return 'search';
  if (name?.startsWith('mcp__cua_repl__')) return name === 'mcp__cua_repl__js' ? 'computer' : null;
  if (name === 'exec_command' || name?.startsWith('mcp__')) return 'command';
}

const literal = n => n?.type === 'Literal' && typeof n.value === 'string' ? n.value
  : n?.type === 'TemplateLiteral' && !n.expressions.length ? n.quasis[0].value.cooked : undefined;
const named = (node, name) => node?.type === 'Identifier' && node.name === name;
const property = node => node.computed ? literal(node.property) : node.property?.name;

// 在工作线程内静态分析。绝不执行日志代码。限制每次分析的长度、深度和节点访问次数。
export function predictActions(source, helpers = new Map(), nested = false) {
  if (typeof source !== 'string' || source.length > 65536) return [];
  const actions = new Set(), locals = new Map(), visited = new Set();
  let budget = 24000;
  function invoke(node, args) {
    if (!node || visited.has(node)) return;
    visited.add(node);
    if (node.type === 'Identifier') invoke(locals.get(node.name));
    else if (node.type === 'MemberExpression' && named(node.object, 'tools')) {
      const name = property(node);
      const action = toolAction(name);
      let file;
      if (name === 'exec_command') {
        const arg=args?.[0];
        const cmd=arg?.type==='ObjectExpression' && arg.properties.find(p=>p.type==='Property' && (p.key?.name==='cmd' || literal(p.key)==='cmd'));
        file=classify(literal(cmd?.value));
      } else if (name === 'apply_patch') file='write';
      else if (name?.startsWith('mcp__') && action==='command') file=classify(name.split('__').at(-1));
      if (file==='read' || file==='write') actions.add(file);
      // 已知连接器可在调用时识别。保留普通 MCP 通道，让禁用技能时仍可退回。
      if (/^mcp__codex_apps__(github|gmail)[_.]/.test(name)) actions.add('skill');
      if (action) actions.add(action);
    } else if (node.type === 'CallExpression' && named(node.callee, 'eval')) {
      const arg = node.arguments[0];
      if (arg?.type === 'CallExpression' && named(arg.callee, 'load'))
        for (const action of helpers.get(literal(arg.arguments[0])) ?? []) actions.add(action);
    } else if (node.type.endsWith('FunctionExpression') || node.type === 'FunctionDeclaration') walk(node.body);
  }
  function walk(node) {
    if (!node || typeof node !== 'object' || --budget < 0) return;
    if (Array.isArray(node)) { node.forEach(walk); return; }
    // 模板片段的 raw/cooked、正则等字面量元数据不是语法节点。
    if (typeof node.type !== 'string') return;
    if (node.type === 'VariableDeclarator' && node.id.type === 'Identifier') locals.set(node.id.name, node.init);
    if (node.type === 'FunctionDeclaration') locals.set(node.id.name, node);
    if (node.type.includes('Function')) return;
    if (node.type === 'IfStatement' || node.type === 'ConditionalExpression') {
      walk(node.test);
      if (node.test.type === 'Literal') walk(node.test.value ? node.consequent : node.alternate);
      return;
    }
    if (node.type === 'LogicalExpression') {
      walk(node.left);
      if (node.left.type === 'Literal' && (node.operator === '&&' ? node.left.value
        : node.operator === '||' ? !node.left.value : node.left.value == null)) walk(node.right);
      return;
    }
    if (node.type === 'CallExpression') {
      const callee = node.callee;
      // 同一会话可通过 store/load 复用函数。缓存只含短标识和类别，不保存源码。
      if (!nested && named(callee, 'store')) {
        const key = literal(node.arguments[0]), code = literal(node.arguments[1]);
        if (key && key.length <= 96) {
          helpers.delete(key);
          if (code && /=>|function\b/.test(code)) {
            const kinds = predictActions('(' + code + ')()', helpers, true);
            if (helpers.size >= 32) helpers.delete(helpers.keys().next().value);
            if (kinds.length) helpers.set(key, kinds);
          }
        }
      }
      invoke(callee,node.arguments);
      if (callee.type === 'MemberExpression' && ['map','flatMap','forEach','then','reduce'].includes(property(callee)))
        invoke(node.arguments[0]);
    }
    for (const child of Object.values(node)) walk(child);
  }
  try { walk(parse(source, { ecmaVersion: 'latest', allowAwaitOutsideFunction: true })); }
  catch { return []; }
  return [...actions];
}

// 直接调用和完成事件只按结构化字段分类，网页工具与浏览器控制分开。
export function confirmedAction(item) {
  if (item?.type==='FileChange') return 'write';
  if (item?.type==='CommandExecution') {
    const kind=classify(item.command);
    if (kind!=='command') return kind;
    if (Array.isArray(item.parsed_cmd) && item.parsed_cmd.some(x=>['read','search','list_files'].includes(x?.type))) return 'read';
    return 'command';
  }
  if (item?.type === 'McpToolCall')
    return item.server === 'cua_repl' ? (item.tool === 'js' ? 'computer' : null) : classify(item.tool);
  if (item?.type === 'WebSearch' || (item?.type === 'Extension' && item.kind === 'web.search')) return 'search';
  return null;
}

// 只看协议里的事件类型和工具名。compacted 里的历史消息、提示词和图片内容都不参与判定。
function creativeEvent({type, payload:p}) {
  if (type === 'compacted') return { name:'compact' };
  if (type === 'response_item') {
    if (['compaction','compaction_summary','context_compaction'].includes(p.type)) return { name:'compact', id:p.id };
    if (p.type === 'image_generation_call') return { name:'paint', id:p.id };
    if (['function_call','custom_tool_call'].includes(p.type) && (!p.namespace || p.namespace === 'image_gen')
        && toolAction(p.name) === 'paint') return { name:'paint', id:p.call_id, start:true };
  }
  if (type !== 'event_msg') return;
  if (p.type === 'context_compacted') return { name:'compact' };
  if (p.type === 'image_generation_begin' || p.type === 'image_generation_end')
    return { name:'paint', id:p.call_id, start:p.type === 'image_generation_begin' };
  if (!['item_started','item_completed'].includes(p.type)) return;
  const item = p.item, start = p.type === 'item_started';
  if (item?.type === 'ContextCompaction') return { name:'compact', id:item.id, start };
  if (item?.type === 'ImageGeneration' || (item?.type === 'Extension' && item.kind === 'image_gen.generation'))
    return { name:'paint', id:item.id, start };
}

// 一次 exec 只展示一个动作。开始没有候选时，允许在五秒内按完成事件补一次。
export class ToolActivity {
  helpers = new Map();
  calls = [];

  creativeIds = new Set();

  // 同一次操作可能同时写入原生事件、兼容事件和结果。跨轮次不保留调用编号。
  creative({name,id,start}, time, turn, enabled) {
    if (turn !== this.turn) {
      this.turn = turn;
      this.creativeIds.clear();
      this.compacting = false;
      this.compactedAt = undefined;
    }
    const key = typeof id === 'string' && id.length > 0 && id.length <= 256 ? name + ':' + id : null;
    let duplicate = key && this.creativeIds.has(key);
    if (key && !duplicate) {
      if (this.creativeIds.size >= 64) this.creativeIds.delete(this.creativeIds.values().next().value);
      this.creativeIds.add(key);
    }
    // 压缩摘要和旧版回执没有共同的调用编号，用本轮开始标记和相邻回执配对。
    if (name === 'compact') {
      if (start && !duplicate) this.compacting = true;
      if (!start) {
        duplicate ||= this.compacting || Math.abs(time - this.compactedAt) < 2000;
        this.compacting = false;
        this.compactedAt = time;
      }
    }
    return duplicate || (enabled && !enabled.has(name)) ? [] : [name];
  }

  read(event, time, enabled, turn) {
    const p = event.payload;
    if (!p || typeof p !== 'object') return [];
    const creative = creativeEvent(event);
    if (creative) {
      const item = p.item ?? p;
      if (item.failure || ['failed','cancelled','canceled','incomplete'].includes(item.status)) return [];
      return this.creative(creative,time,turn,enabled);
    }
    if (event.type === 'response_item') {
      if (p.type === 'function_call' && p.namespace === 'mcp__cua_repl')
        return p.name === 'js' && (!enabled || enabled.has('computer')) ? ['computer'] : [];
      if (p.type === 'function_call' && p.namespace?.startsWith?.('mcp__')) {
        const item = { ...p, type:'McpToolCall', server:p.namespace.slice(5), tool:p.name };
        return this.confirm(item,enabled);
      }
      // 直接调用和嵌套 exec 共用去重记录。参数只在当前调用内解析。
      let candidates;
      if (p.type === 'function_call' && ['exec_command','shell','shell_command'].includes(p.name)) {
        let args = p.arguments;
        if (typeof args === 'string' && args.length <= 65536) {
          try { args = JSON.parse(args); } catch { args = null; }
        }
        const kind = classify(args?.cmd ?? args?.command);
        candidates = kind === 'command' ? [kind] : [kind, 'command'];
      } else if (['custom_tool_call','function_call'].includes(p.type) && p.name === 'apply_patch') {
        candidates = ['write'];
      } else if (p.type === 'custom_tool_call' && p.name === 'exec') {
        candidates = predictActions(p.input, this.helpers);
      } else return [];
      const actions = candidates.filter(action => !enabled || enabled.has(action));
      this.calls.push({ time, played: actions });
      if (this.calls.length > 32) this.calls.shift();
      return actions;
    }
    if (p.type !== 'item_completed' || p.item?.server === 'cua_repl') return [];
    const actions = this.confirm(p.item,enabled);
    if (!actions.length) return [];
    const call = this.calls.findLast(c => c.time <= (p.started_at_ms ?? time));
    if (time - (call?.time ?? p.started_at_ms ?? time) > 5000) return [];
    if (call) {
      // 允许成功读取技能、确认插件的回执将普通命令升级一次；不抢浏览器和网页搜索。
      const upgrade=actions.includes('skill') && call.played.every(a=>['read','write','command'].includes(a))
        || actions.some(a=>a==='read'||a==='write') && call.played.every(a=>a==='command');
      if (call.played.length && !upgrade) return [];
      call.played = actions;
    }
    return actions;
  }

  // 调用参数不离开工作线程。技能和命令行分别过滤，避免上层关闭技能后丢失原动作。
  confirm(item,enabled) {
    const base = confirmedAction(item);
    if (!base) return [];
    const actions = [base];
    if ((base==='read'||base==='write') && item.type!=='FileChange') actions.push('command');
    if (actions.includes('command') && skillSignal(item)) actions.unshift('skill');
    return actions.filter(name => !enabled || enabled.has(name));
  }
}
