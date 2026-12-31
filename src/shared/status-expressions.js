// 共用「表情与动作」总开关。首次开启常用工作反馈，升级时明确保存的开关优先。
export const BASIC_EXPRESSIONS = ['tap', 'success', 'failure'];
export const IDLE_FREQUENCIES = [3, 4, 5, 6];
export const DEFAULT_IDLE_BLINKS = 3;
// 配置键与控件、动画名称共享同一命名规则。
export const statusKey = name => 'status' + name[0].toUpperCase() + name.slice(1);
export const BASIC_DEFAULTS = Object.freeze(Object.fromEntries(BASIC_EXPRESSIONS.map(name => [statusKey(name), true])));
// 工具动作列表也用于向 Worker 发送当前开启的类别。
export const TOOL_ACTIONS = ['compact', 'paint', 'search', 'read', 'write', 'command', 'skill', 'computer'];
export const STATUS_GROUPS = [
  ['idle'],
  ['rhythm', 'wink', 'think', 'stopped'],
  ['load', 'sweat'],
  ['tools', ...TOOL_ACTIONS, 'summon'],
];
// 仅对从未配置过的常用场景补默认值，负载、额度和循环效果仍需用户选择。
const COMMON_ACTIONS = new Set(['wink', 'think', 'search', 'command', 'read', 'write', 'paint', 'computer']);
export const STATUS_DEFAULTS = Object.freeze({
  statusCircles: false,
  ...Object.fromEntries(STATUS_GROUPS.flatMap(([, ...names]) => names.map(name => [statusKey(name), COMMON_ACTIONS.has(name)]))),
});

// 角色包和自定义图片不显示基础分项，保持它们原有的点击和任务反馈。
export function basicExpressionEnabled(settings, name) {
  return !supportsBasicSettings(settings?.characterId, settings?.characterAsset) || settings[statusKey(name)] !== false;
}

// 仅内置角色提供三项基础表情的独立开关，预览和状态动作另限于龙娘。
export function supportsBasicSettings(role, custom) {
  return !custom && ['dragon', 'maro', 'kanna', 'kokkoro'].includes(role);
}

// 只有内置龙娘共享这套事件分项。其他角色继续接收原来的点击与任务回调。
export function dragonSettings(settings) {
  return settings?.characterId === 'dragon' && !settings.characterAsset;
}

// 额度只使用已有的账户快照，不依赖动画、眨眼和任务日志开关。
export function shadeEnabled(settings) {
  return settings?.statusCircles === true && dragonSettings(settings);
}
const actionKeys = Object.keys(STATUS_DEFAULTS).filter(key => key !== 'statusCircles');
// 只有内置龙娘可使用新增动作，黑眼圈与原有的基础表情单独判断。
export function statusEnabled(settings) {
  return settings?.expressionsEnabled !== false && settings?.characterId === 'dragon'
    && !settings.characterAsset && (actionKeys.some(key => settings[key] === true)
      || settings.actionWaiting === 'waiting'
      || (settings.statusSuccess === true && ['celebrate', 'random'].includes(settings.actionSuccess)));
}

// 黑眼圈是独立的常驻图层，不进入动作时间轴。50% 以下线性加深。
export function quotaDarkness(quota, now) {
  if (!Number.isFinite(quota?.remaining) || quota.expires != null && now >= quota.expires) return 0;
  return Math.min(1, Math.max(0, 1 - quota.remaining / 50));
}

// 符号眼没有自然的下眼线。祈祷、瞌睡等正常闭眼改用闭合轮廓，额度仍照常刷新。
const MASK_SHADE = new Set(['stopped', 'white-eyes', 'spiral-eyes', 'omurice']);
// 桌宠和设置预览共用同一套眼部遮挡规则。
export function masksQuotaShade(name) {
  return MASK_SHADE.has(name);
}

// 动作自带闭眼过程。绘制眼睑和自然眨眼共用同一判断。
export function closesEyes(pose) {
  return pose?.closed === true || pose?.name === 'sleep';
}

// 单眼眨眼和替换双眼的动作也占用眼区，避免遮挡期间计入自然眨眼。
export function coversNaturalBlink(pose) {
  return closesEyes(pose) || pose?.name === 'wink' || pose?.name === 'stopped';
}

// 仅向任务线程传递已启用的工具类别，召唤回执单独跟踪。
export function enabledToolActions(settings) {
  if (settings?.expressionsEnabled === false || settings?.characterId !== 'dragon' || settings.characterAsset) return [];
  return TOOL_ACTIONS.filter(name => settings[statusKey(name)]);
}

// 仅启用待机循环时只数本地眨眼，不需要采集任务状态。
export function activityMode(settings) {
  if (settings?.expressionsEnabled === false || !dragonSettings(settings)) return false;
  const tools = enabledToolActions(settings).length > 0;
  if (settings.statusSummon) return tools ? 'tools+summon' : 'summon';
  if (tools) return 'tools';
  return statusEnabled(settings) ? 'tasks' : false;
}

// 各套餐统一读取当前实例的周额度。缺少周窗口时隐藏，不用短期额度代替。
export function statusQuota(instance, now = Date.now()) {
  // 目录刚恢复时可先读到上次会话的日志，账号尚未匹配前不能把它画在当前角色上。
  if (!instance || instance.stale || instance.quotaUnavailable || instance.quota?.accountVerified === false ||
      instance.quota?.gatewayUsage || instance.account?.type === 'apiKey') return null;
  const buckets = instance.quota?.buckets ?? [];
  const bucket = buckets.find(b => b.id === 'codex');
  const win = bucket?.windows?.find(w => w.minutes === 10080);
  if (!Number.isFinite(win?.remaining) || win.resetsAt && win.resetsAt <= now) return null;
  const freshUntil = Number.isFinite(instance.quota.capturedAt) ? instance.quota.capturedAt + 120000 : Infinity;
  const expires = Math.min(win.resetsAt || Infinity, freshUntil);
  return expires <= now ? null : { remaining: win.remaining, expires: Number.isFinite(expires) ? expires : null };
}

// 两秒一次的日志检查也可能一次收到数条快照。按每次新增用量累积，扣除缓存。
// 每笔给高负载判定最多贡献 12000，避免单次大上下文直接触发大量汗珠。
export function loadLevel(count, samples) {
  if (!count) return 0;
  if (count >= 4 || samples.reduce((sum, s) => sum + Math.min(s.amount, 12000), 0) >= 20000) return 2;
  return count >= 2 || samples.reduce((sum, s) => sum + s.amount, 0) >= 8000 ? 1 : 0;
}
