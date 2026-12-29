import { parse } from 'acorn';

// 只保留动作类别。忽略工具参数、字符串中的示例以及未知条件分支。
function toolAction(name) {
  if (name === 'web__run') return 'search';
  if (name?.startsWith('mcp__cua_repl__')) return name === 'mcp__cua_repl__js' ? 'computer' : null;
  if (name === 'exec_command' || name?.startsWith('mcp__')) return 'command';
}

// 只识别静态字符串，不展开含插值的模板。
const literal = n => n?.type === 'Literal' && typeof n.value === 'string' ? n.value
  : n?.type === 'TemplateLiteral' && !n.expressions.length ? n.quasis[0].value.cooked : undefined;
// 按语法节点区分变量名与字符串。
const named = (node, name) => node?.type === 'Identifier' && node.name === name;
// 兼容点号访问和静态下标。
const property = node => node.computed ? literal(node.property) : node.property?.name;

// 在工作线程内静态分析。绝不执行日志代码。限制每次分析的长度、深度和节点访问次数。
export function predictActions(source, helpers = new Map(), nested = false) {
  if (typeof source !== 'string' || source.length > 65536) return [];
  const actions = new Set(), locals = new Map(), visited = new Set();
  let budget = 24000;
  // 只跟踪实际被调用的局部函数和工具引用。
  function invoke(node) {
    if (!node || visited.has(node)) return;
    visited.add(node);
    if (node.type === 'Identifier') invoke(locals.get(node.name));
    else if (node.type === 'MemberExpression' && named(node.object, 'tools')) {
      const action = toolAction(property(node));
      if (action) actions.add(action);
    } else if (node.type === 'CallExpression' && named(node.callee, 'eval')) {
      const arg = node.arguments[0];
      if (arg?.type === 'CallExpression' && named(arg.callee, 'load'))
        for (const action of helpers.get(literal(arg.arguments[0])) ?? []) actions.add(action);
    } else if (node.type.endsWith('FunctionExpression') || node.type === 'FunctionDeclaration') walk(node.body);
  }
  // 遍历可达的语法节点，跳过未被调用的函数和未知分支。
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
      invoke(callee);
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
  if (item?.type === 'CommandExecution') {
    // 兼容旧日志和缺损记录，工具分类不能中断同一批次的任务通知。
    const commands = item.parsed_cmd;
    return Array.isArray(commands) && commands.some(cmd => cmd?.type === 'search') ? 'search' : 'command';
  }
  if (item?.type === 'McpToolCall')
    return item.server === 'cua_repl' ? (item.tool === 'js' ? 'computer' : null) : 'command';
  if (item?.type === 'WebSearch' || (item?.type === 'Extension' && item.kind === 'web.search')) return 'search';
  return null;
}

// 一次 exec 只展示一个动作。开始没有候选时，允许在五秒内按完成事件补一次。
export class ToolActivity {
  helpers = new Map();
  calls = [];

  // 关闭的预测动作不占用播放机会，完成事件仍可能确认另一种启用的动作。
  read(event, time, enabled) {
    // 只接受本次采集配置中实际启用的手势。
    const accepts = action => !enabled || enabled.has(action);
    const p = event.payload;
    if (event.type === 'response_item') {
      if (p.type === 'function_call' && p.namespace === 'mcp__cua_repl') return p.name === 'js' && accepts('computer') ? ['computer'] : [];
      if (p.type !== 'custom_tool_call' || p.name !== 'exec') return [];
      const actions = predictActions(p.input, this.helpers).filter(accepts);
      this.calls.push({ time, played: !!actions.length });
      if (this.calls.length > 32) this.calls.shift();
      return actions;
    }
    if (p.type !== 'item_completed' || p.item?.server === 'cua_repl') return [];
    const action = confirmedAction(p.item);
    if (!action || !accepts(action)) return [];
    const call = this.calls.findLast(c => c.time <= (p.started_at_ms ?? time));
    if (call) {
      if (call.played || time - call.time > 5000) return [];
      call.played = true;
    } else if (time - (p.started_at_ms ?? time) > 5000) return [];
    return [action];
  }
}
