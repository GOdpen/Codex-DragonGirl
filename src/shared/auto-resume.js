// 首次使用保持关闭。启用时间只由设置存储器填写，防止处理打开开关之前的失败。
export const RESUME_DEFAULTS = Object.freeze({
  autoResumeEnabled: false,
  autoResumeLimit: 1,
  autoResumeDelay: 30,
  autoResumeMessage: '继续',
  autoResumeSince: 0,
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

// 用户只需打开开关。等待时间、连续上限与文案均可选。
export function normalizeResume(value) {
  const result = { ...RESUME_DEFAULTS };
  if (Number.isInteger(value.autoResumeLimit) && value.autoResumeLimit >= 1 && value.autoResumeLimit <= 10)
    result.autoResumeLimit = value.autoResumeLimit;
  if (Number.isInteger(value.autoResumeDelay) && value.autoResumeDelay >= 1 && value.autoResumeDelay <= 3600)
    result.autoResumeDelay = value.autoResumeDelay;
  if (validResumeMessage(value.autoResumeMessage)) result.autoResumeMessage = value.autoResumeMessage;
  else if (value.autoResumeMessage !== undefined) return result;
  // 旧试用版曾限定手动选择的对话，升级不能擅自将其授权扩大到所有新任务。
  result.autoResumeEnabled = value.autoResumeEnabled === true && !Object.hasOwn(value, 'autoResumeTargets');
  if (result.autoResumeEnabled && Number.isSafeInteger(value.autoResumeSince) && value.autoResumeSince > 0)
    result.autoResumeSince = value.autoResumeSince;
  return result;
}

// 备份与导入只保留频率设置，不转移授权、绑定信息或自定义提示词。
export function portableSettings(settings) {
  return { ...settings, autoResumeEnabled: false, autoResumeSince: 0, autoResumeMessage: RESUME_DEFAULTS.autoResumeMessage };
}
