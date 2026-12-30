// 开关和授权范围分开保存。未选择对话时，即使打开开关也不会发送。
export const RESUME_DEFAULTS = Object.freeze({
  autoResumeEnabled: false,
  autoResumeLimit: 1,
  autoResumeDelay: 30,
  autoResumeMessage: '继续',
  autoResumeTargets: Object.freeze([]),
});

// 只接受 CLI 返回的完整线程、轮次或消息编号，禁止按标题或前缀查找目标。
export function isResumeId(id) {
  return typeof id === 'string' && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id);
}

// 禁止不可见的控制字符和多行输入，让保存时看到的内容与提交时一致。
export function validResumeMessage(value) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 120 &&
    !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(value);
}

// 账号、工作目录和对话的组合摘要只用来复核选择，不能从设置指定可执行文件或目录。
export function normalizeResume(value) {
  const result = { ...RESUME_DEFAULTS, autoResumeTargets: [] };
  if (Number.isInteger(value.autoResumeLimit) && value.autoResumeLimit >= 1 && value.autoResumeLimit <= 10)
    result.autoResumeLimit = value.autoResumeLimit;
  if (Number.isInteger(value.autoResumeDelay) && value.autoResumeDelay >= 1 && value.autoResumeDelay <= 3600)
    result.autoResumeDelay = value.autoResumeDelay;
  if (validResumeMessage(value.autoResumeMessage)) result.autoResumeMessage = value.autoResumeMessage;
  else if (value.autoResumeMessage !== undefined) return result;
  result.autoResumeEnabled = value.autoResumeEnabled === true;
  if (!result.autoResumeEnabled || !Array.isArray(value.autoResumeTargets)) return result;
  const seen = new Set();
  for (const row of value.autoResumeTargets) {
    if (!isResumeId(row?.threadId) || typeof row.homeId !== 'string' || !/^[a-f0-9]{20}$/.test(row.homeId) ||
        typeof row.scope !== 'string' || !/^[a-f0-9]{64}$/.test(row.scope) || seen.has(row.scope)) continue;
    seen.add(row.scope);
    result.autoResumeTargets.push({
      homeId: row.homeId, threadId: row.threadId, scope: row.scope,
      since: Number.isSafeInteger(row.since) && row.since > 0 ? row.since : 0,
    });
  }
  return result;
}

// 授权从保存时开始。修改次数、文案或其他偏好时不重置原对话的监测起点。
export function stampResumeTargets(settings, current, now) {
  const existing = new Map(current.autoResumeTargets?.map(row => [row.scope, row.since]));
  for (const row of settings.autoResumeTargets) row.since = existing.get(row.scope) || now;
}

// 备份与导入只保留频率设置，不转移授权、绑定信息或自定义提示词。
export function portableSettings(settings) {
  return { ...settings, autoResumeEnabled: false, autoResumeTargets: [], autoResumeMessage: RESUME_DEFAULTS.autoResumeMessage };
}
