import { quotaAvailableWindows } from './presentation.js';

// 保留原有动态表情开关，状态表情需用户主动开启。
export const STATUS_GROUPS = [
  ['rhythm', 'sleep', 'think', 'stopped'],
  ['load', 'sweat', 'fire', 'circles'],
  ['tools', 'search', 'command', 'computer'],
];
export const statusKey = name => 'status' + name[0].toUpperCase() + name.slice(1);
export const STATUS_DEFAULTS = Object.freeze({
  statusExpressions: false,
  ...Object.fromEntries(STATUS_GROUPS.flatMap(([, ...names]) => names.map(name => [statusKey(name), true]))),
});

export function statusEnabled(settings) {
  return settings?.statusExpressions === true && settings.expressionsEnabled !== false
    && settings.characterId === 'dragon' && !settings.characterAsset;
}

// 只接受当前实例的真实计量窗口，Pro 的展示用五小时行不参与计算。
export function statusQuota(instance, now = Date.now()) {
  if (!instance || instance.stale || instance.quotaUnavailable || instance.account?.type === 'apiKey') return null;
  const buckets = instance.quota?.buckets ?? [];
  const bucket = buckets.find(b => b.id === 'codex') ?? (buckets.length === 1 ? buckets[0] : null);
  if (!bucket) return null;
  const plan = (instance.account?.planType || bucket.plan || '').toLowerCase();
  const minutes = plan === 'plus' ? 300 : ['pro', 'prolite', 'promax'].includes(plan) ? 10080 : null;
  if (!minutes) return null;
  const win = quotaAvailableWindows(bucket.windows).find(w => w.minutes === minutes);
  if (!Number.isFinite(win?.remaining) || win.resetsAt && win.resetsAt <= now) return null;
  const week = win.isBlockedByWeeklyLimit && bucket.windows.find(w => w.minutes === 10080);
  const freshUntil = instance.quota.capturedAt ? instance.quota.capturedAt + 120000 : Infinity;
  const expires = Math.min(win.resetsAt || Infinity, week?.resetsAt || Infinity, freshUntil);
  return expires <= now ? null : { remaining: win.remaining, expires: Number.isFinite(expires) ? expires : null };
}

// 两秒一次的日志检查也可能一次收到数条快照。按每次新增用量累积，扣除缓存。
// 每笔给高负载判定最多贡献 12000，避免单次大上下文直接触发火眼。
export function loadLevel(count, samples) {
  if (!count) return 0;
  if (count >= 4 || samples.reduce((sum, s) => sum + Math.min(s.amount, 12000), 0) >= 20000) return 2;
  return count >= 2 || samples.reduce((sum, s) => sum + s.amount, 0) >= 8000 ? 1 : 0;
}
