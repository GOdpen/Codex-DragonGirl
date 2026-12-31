import { isResumeId } from '../shared/auto-resume.js';
import { digest } from './usage-parser.js';
import { queryCodex } from './rpc.js';

// 续接只接受当前登录用户的官方订阅，不能用活动日志、邮箱或上一次的额度代替。
export function resumeIdentity(reading) {
  const account = reading?.quota?.accountId, user = reading?.userId;
  if (reading?.account?.type !== 'chatgpt' || reading.quotaUnavailable || reading.errors?.quota ||
      typeof account !== 'string' || !account || typeof user !== 'string' || !user) return null;
  return digest(JSON.stringify([account, user]));
}

// 真实服务必须明确允许普通用量。套餐可以只有一个窗口，但不能丢掉损坏或耗尽的第二个窗口。
export function resumeAllowed(quota) {
  if (quota?.ordinaryUsageAllowed !== true) return false;
  const bucket = quota.rateLimitsByLimitId == null ? quota.rateLimits : quota.rateLimitsByLimitId.codex;
  if (!bucket || (bucket.limitId != null && bucket.limitId !== 'codex') ||
      bucket.rateLimitReachedType || bucket.spendControlReached) return false;
  const windows = [bucket.primary, bucket.secondary].filter(w => w != null);
  return windows.length > 0 && windows.every(w => Number.isFinite(w.usedPercent) &&
    w.usedPercent >= 0 && w.usedPercent < 100 && Number.isInteger(w.windowDurationMins) && w.windowDurationMins > 0);
}

// 按事件核对完整目标，子代理、临时会话、附属对话和第三方供应商不参与续接。
function targetOf(homeId, identity, row) {
  if (!identity || !isResumeId(row?.id) || row.modelProvider !== 'openai' || row.parentThreadId || row.canAcceptDirectInput === false ||
      row.attachedToThreadId || row.ephemeral || row.archived || !['vscode', 'cli', 'appServer'].includes(row.source) ||
      typeof row.cwd !== 'string' || !row.cwd) return null;
  return { homeId, threadId: row.id, scope: digest(JSON.stringify([homeId, identity, row.cwd, row.id])) };
}

// 续接单独握手，仅主进程能查询触限的对话。绝不主动载入对话、接管执行、批准工具或中断轮次。
export async function withResumeClient(instance, options, work) {
  return queryCodex(instance.home, options, async rpc => {
    // 固定协议调用没有自动重发。任何未知应答交给调度器按未确认处理。
    async function request(method, params) {
      const reply = await rpc.request(method, params);
      if (reply.error || !reply.result) throw Error('续接接口不可用');
      return reply.result;
    }
    if (!rpc.initialized) {
      await request('initialize', {
        clientInfo: { name: 'dragongirl_resume', version: '1.0.0' }, capabilities: { experimentalApi: true },
      });
      rpc.send({ method: 'initialized', params: {} });
      rpc.initialized = true;
    }
    // 提交前从同一实例独立读取当前身份及即时额度。
    async function account() {
      const info = await request('account/read', { refreshToken: false });
      const quota = await request('account/rateLimits/read', { excludeResetCreditDetails: true });
      const identity = resumeIdentity({ account: info.account, userId: info.userId, quota });
      if (!identity) throw Error('无法核对续接账号');
      return { identity, ready: resumeAllowed(quota) };
    }
    // 只核对触限事件中的完整对话编号，禁止扫描历史列表、按标题猜测或切换到前台对话。
    async function inspect(target, identity) {
      const { threadId } = target;
      const list = await request('thread/list', {
        currentAccountOnly: true, useStateDbOnly: true, archived: false, includedThreadIds: [threadId], limit: 1,
      });
      if (!Array.isArray(list.data)) throw Error('无法读取对话');
      const [thread] = list.data;
      const bound = targetOf(instance.id, identity, thread);
      if (list.data.length !== 1 || bound?.threadId !== threadId || (target.scope && target.scope !== bound.scope)) return null;
      const { data, nextCursor } = await request('thread/turns/list', {
        threadId, limit: 2, sortDirection: 'desc', itemsView: 'notLoaded',
      });
      if (!Array.isArray(data) || (nextCursor && data.length < 2)) throw Error('轮次记录不完整');
      const [turn, previous] = data;
      if (turn?.status !== 'failed' || turn.error?.codexErrorInfo !== 'usageLimitExceeded') return {};
      if (!isResumeId(turn.id) || (previous && !isResumeId(previous.id)) || !Number.isSafeInteger(turn.completedAt))
        throw Error('无法确认限额轮次');
      return { scope: bound.scope, turn, previous: previous?.id, idle: ['idle', 'notLoaded'].includes(thread.status?.type) };
    }
    // 仅在上一轮有龙娘的提交记录时核对首条输入编号，不将内容传给界面或写盘。
    async function firstClientId(threadId, turnId) {
      const items = await request('thread/items/list', { threadId, turnId, limit: 1, sortDirection: 'asc', deferImages: true });
      const first = items.data?.[0];
      return first?.turnId === turnId && first.item?.type === 'userMessage' ? first.item.clientId : null;
    }
    // 入队前用最新的轮次与空队列做最后一道检查，不用队列启动接口强行唤醒会话。
    async function empty(threadId) {
      const list = await request('thread/queue/list', { threadId, limit: 1 });
      if (!Array.isArray(list.data)) throw Error('队列状态未知');
      return list.data.length === 0 && !list.nextCursor;
    }
    // 只给原对话的持有端排入一条纯文本，拒绝未能核对的回执。
    async function enqueue(threadId, clientId, text) {
      const { queuedSubmission: item } = await request('thread/queue/add', {
        threadId, clientUserMessageId: clientId, input: [{ type: 'text', text, text_elements: [] }],
      });
      if (!item?.id || item.clientUserMessageId !== clientId) throw Error('续接回执不明');
      return item.id;
    }
    return work({ account, inspect, firstClientId, empty, enqueue });
  });
}
