import fs from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline';

// 无界面测试替身。只接受测试临时目录里的合成数据，不访问网络或 Codex。
const home = process.env.CODEX_HOME;
const log = path.join(home, 'resume-calls.jsonl');
const input = path.join(home, 'resume-input.json');
let experimental = false;

// 按方法模拟实际协议，额度连接不能使用任何对话或发送方法。
function handle(method, params, fixture) {
  const { row, turn, account, userId, quota, queue = [] } = fixture;
  if (method === 'initialize') {
    experimental = params.capabilities.experimentalApi;
    return {};
  }
  if (method === 'account/read') return { account, userId };
  if (method === 'account/rateLimits/read') return quota;
  if (!experimental) return;
  if (method === 'thread/list') {
    if (!params.currentAccountOnly || !params.useStateDbOnly || params.archived) return;
    return { data: [row, { ...row, parentThreadId: row.id }, { ...row, source: 'exec' },
      { ...row, modelProvider: 'other' }, { ...row, ephemeral: true }] };
  }
  if (params.threadId !== row.id) return;
  if (method === 'thread/turns/list') return { data: [turn] };
  if (method === 'thread/items/list') return { data: [{ turnId: turn.id, item: { type: 'userMessage', clientId: 'manual' } }] };
  if (method === 'thread/queue/list') return { data: queue };
  if (method === 'thread/queue/add') return { queuedSubmission: { id: 'queue-1', clientUserMessageId: params.clientUserMessageId } };
}

// 只记录本地合成请求，未实现的方法返回明确的协议错误。
createInterface({ input: process.stdin }).on('line', line => {
  const { id, method, params } = JSON.parse(line);
  if (!id) return;
  fs.appendFileSync(log, JSON.stringify({ id, pid: process.pid, method, params }) + '\n');
  const result = handle(method, params, JSON.parse(fs.readFileSync(input, 'utf8')));
  console.log(JSON.stringify(result ? { id, result } : { id, error: { code: -32601 } }));
});
