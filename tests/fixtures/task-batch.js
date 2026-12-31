import { on } from 'node:events';

// 工作动作也会通过同一线程发快照。仅跳过这种独立消息，五秒内必须收到真实任务边界。
export async function nextTaskBatch(worker) {
  for await (const [message] of on(worker, 'message', { signal: AbortSignal.timeout(5000) })) {
    if (message.type !== 'status-activity') return message;
  }
  throw Error('任务线程已结束，未收到任务边界');
}
