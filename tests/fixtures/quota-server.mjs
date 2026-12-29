import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

// 无界面假服务只访问测试目录，记录每个进程的启动参数，不接触真实 CLI、凭据或网络。
const home = process.env.CODEX_HOME;
const calls = path.join(home, 'requests.jsonl');
const mode = process.argv[2];
const proxy = process.env.HTTPS_PROXY;
let count = 0, previous;
fs.appendFileSync(calls, JSON.stringify({ args: process.argv.slice(3), pid: process.pid }) + '\n');

// 故意反序应答，并重复上次结果，检验新批次不会接收旧消息。
readline.createInterface({ input: process.stdin }).on('line', line => {
  const { id, method, params } = JSON.parse(line);
  if (!id) return;
  fs.appendFileSync(calls, JSON.stringify({ id, method, params, pid: process.pid }) + '\n');
  if (method === 'initialize') return console.log(JSON.stringify({ id, result: {} }));
  if (mode === 'exit') process.exit(1);
  if (mode === 'hang') return;
  if (method !== 'account/rateLimits/read') {
    const result = method === 'account/read' ? { account: { type: 'chatgpt', planType: 'plus' } }
      : { dailyUsageBuckets: [{ startDate: '2026-01-01', tokens: 5 }] };
    previous = { id, result };
    return;
  }
  if (mode === 'legacy' && params !== null) return console.log(JSON.stringify({ id, error: { code: -32602 } }));
  const result = { accountId: home, proxy, rateLimits: { primary: { usedPercent: ++count, windowDurationMins: 300 } } };
  console.log(JSON.stringify({ id, result }));
  console.log(JSON.stringify(previous));
  console.log(JSON.stringify({ id, result: { accountId: 'stale' } }));
});
