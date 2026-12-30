import { defaultText } from '../shared/i18n.js';
import { execFile } from 'node:child_process';
import { AccountSessions } from './quota-session.js';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { accountEnvironment, cliCandidates } from './platform.js';

// 只缓存已通过版本探测的文件，大小和时间等标识变化后重新验证。
const verifiedWindowsClis = new Map();
const runFile = promisify(execFile);
export const CLI_UNAVAILABLE = 'CODEX_CLI_UNAVAILABLE';
export const CLI_UNAVAILABLE_MESSAGE = defaultText('diagnostic.cli');
export const GENERIC_RPC_ERROR = defaultText('diagnostic.query');
// 初始化错误可能已经脱敏；诊断层再次分类时保留这组固定提示。
const RPC_MESSAGES = {
  login: defaultText('diagnostic.login'),
  rateLimit: defaultText('diagnostic.rate-limit'),
  connection: defaultText('diagnostic.connection'),
  unsupported: defaultText('diagnostic.unsupported'),
};
const SAFE_RPC_MESSAGES = new Set([...Object.values(RPC_MESSAGES), CLI_UNAVAILABLE_MESSAGE, GENERIC_RPC_ERROR]);
const RPC_MESSAGES_BY_CODE = new Map([['401', RPC_MESSAGES.login], ['429', RPC_MESSAGES.rateLimit], ['-32601', RPC_MESSAGES.unsupported]]);
// 这些是订阅额度的认证前提。不能把包含 authentication 的其他错误一并忽略。
const QUOTA_AUTH_MESSAGES = new Set([
  'chatgpt authentication required to read rate limits',
  'codex account authentication required to read rate limits',
]);

// 先尝试现有路径，再按版本文件的修改时间检查桌面版缓存；目录名不代表版本顺序。
async function* windowsCliFiles(appPath, environment) {
  yield* cliCandidates(appPath, 'win32', environment);
  if (!environment.LOCALAPPDATA || !path.isAbsolute(environment.LOCALAPPDATA)) return;
  const cache = path.join(environment.LOCALAPPDATA, 'OpenAI', 'Codex', 'bin');
  const entries = await fs.readdir(cache, { withFileTypes: true }).catch(() => []);
  const versions = await Promise.all(entries.filter((entry) => entry.isDirectory()).map(async ({ name }) => {
    const file = path.join(cache, name, 'codex.exe');
    const info = await fs.stat(file).catch(() => null);
    return info?.isFile() ? { file, updatedAt: info.mtimeMs } : null;
  }));
  for (const { file } of versions.filter(Boolean).sort((a, b) => b.updatedAt - a.updatedAt)) yield file;
}

// 文件存在仍可能无法运行，只接受返回官方 CLI 版本格式的原生程序。
async function verifyWindowsCli(file, environment, signal) {
  const info = await fs.stat(file).catch(() => null);
  if (!info?.isFile()) return false;
  const signature = `${info.dev}:${info.ino}:${info.size}:${info.mtimeMs}:${info.ctimeMs}`;
  if (verifiedWindowsClis.get(file) === signature) return true;
  // PATH 也可能指向 Electron 桌面程序目录，探测版本前排除常见的 GUI 发行布局。
  const resources = path.join(path.dirname(file), 'resources');
  for (const marker of ['app.asar', path.join('app', 'package.json')]) {
    if ((await fs.stat(path.join(resources, marker)).catch(() => null))?.isFile()) return false;
  }
  try {
    const { stdout } = await runFile(file, ['--version'], {
      env: accountEnvironment(undefined, {}, environment, 'win32'), signal, windowsHide: true, timeout: 3000, maxBuffer: 16384,
    });
    if (!/^codex-cli\s+\d+\.\d+\.\d+(?:[-+][\w.+-]+)?$/i.test(stdout.trim())) return false;
    verifiedWindowsClis.set(file, signature);
    return true;
  } catch {
    signal?.throwIfAborted();
    return false;
  }
}

// 额度查询和账号测智共用查找；优先使用运行宿主的附带 CLI。
export async function locateCodex(appPath, { platform = process.platform, environment = process.env, signal } = {}) {
  if (platform === 'win32') {
    for await (const file of windowsCliFiles(appPath, environment)) {
      signal?.throwIfAborted();
      if (await verifyWindowsCli(file, environment, signal)) return file;
    }
  } else {
    for (const file of cliCandidates(appPath, platform, environment)) {
      signal?.throwIfAborted();
      try { await fs.access(file, 1); return file; } catch {}
    }
  }
  signal?.throwIfAborted();
  throw Object.assign(new Error(CLI_UNAVAILABLE_MESSAGE), { code: CLI_UNAVAILABLE });
}
// 错误只公开分类；不把服务响应、凭据、代理 URL 或账户标识带入诊断。
export function rpcError(error) {
  if (error?.code === CLI_UNAVAILABLE) return CLI_UNAVAILABLE_MESSAGE;
  const message = String(error?.message || error);
  if (SAFE_RPC_MESSAGES.has(message)) return message;
  const category = RPC_MESSAGES_BY_CODE.get(String(error?.code ?? ''));
  if (category) return category;
  if (/\b401\b|unauthorized|refresh.token|authentication/i.test(message)) return RPC_MESSAGES.login;
  if (/\b429\b|too many requests|rate.limit.(?:exceeded|reached)|rate_limited/i.test(message)) return RPC_MESSAGES.rateLimit;
  if (/sending request|connect|network|timeout|timed out|deadline/i.test(message)) return RPC_MESSAGES.connection;
  if (/method not found|-32601/i.test(message)) return RPC_MESSAGES.unsupported;
  return GENERIC_RPC_ERROR;
}
// 常规额度轮询沿用原有请求，不依赖账本页面或按日活动接口。
export function readAccount(home, options) {
  return queryAccount(home, options, false);
}

// 仅在打开官方活动或手动更新时单独查询，旧版 CLI 不支持时不影响额度轮询。
export function readAccountActivity(home, options) {
  return queryAccount(home, options, true);
}

// 只检查文件标识，登录、注销、切换供应商或替换 CLI 后重建连接。绝不读取凭据和配置内容。
async function fileStamp(file) {
  const info = await fs.stat(file, { bigint: true }).catch(() => null);
  return info && [info.dev, info.ino, info.size, info.mtimeNs, info.ctimeNs];
}

// 仅监控器传入可复用的会话，独立调用完成就释放子进程。
function queryAccount(home, options = {}, activity) {
  return queryCodex(home, options, (rpc, cli) => readSnapshot(rpc, cli, activity, options.details ?? false));
}

// 额度与续接各用独立的连接池，只共享 CLI 定位、环境及登录文件变更检测。
export function queryCodex(home, options, read) {
  const { sessions = new AccountSessions({ maxIdle: 0 }), appPath, networkEnv, executable, prefixArgs = [] } = options;
  // 每轮重新计算进程环境，代理和证书变化后不可沿用原连接。
  const prepare = async signal => {
    const cli = executable || await locateCodex(appPath, { signal });
    const stamps = await Promise.all([cli, path.join(home, 'auth.json'), path.join(home, 'config.toml')].map(fileStamp));
    return { cli, env: accountEnvironment(home, networkEnv), prefixArgs: [...prefixArgs], stamps };
  };
  return sessions.query(home, options, prepare, read);
}

// 只在首次查询时握手。每次仍从服务读取新数据，按日活动不查询账号邮箱。
async function readSnapshot(rpc, cli, activity, details) {
  if (!rpc.initialized) {
    const hello = await rpc.request('initialize', {
      clientInfo: { name: 'dragongirl', title: 'GPT龙娘', version: '1.2.0' },
      capabilities: { experimentalApi: false },
    });
    if (hello.error) throw new Error(rpcError(hello.error));
    rpc.send({ method: 'initialized', params: {} });
    rpc.initialized = true;
  }
  const [info, limits] = await Promise.all([
    activity ? rpc.request('account/usage/read') : rpc.request('account/read', { refreshToken: false }),
    readLimits(rpc, details),
  ]);
  const { reply, unavailable, requiresAccount } = limits;
  if (activity) {
    if (info.error || reply.error) throw new Error(rpcError(info.error || reply.error));
    return { accountId: reply.result?.accountId, buckets: info.result?.dailyUsageBuckets };
  }
  // 账号查询失败时保留诊断。自行认证的站点与未登录的官方账号可能收到相同的认证前提错误。
  if (info.error && !reply.result) throw new Error(rpcError(info.error));
  const account = info.result?.account || null;
  const quotaUnavailable = unavailable || (requiresAccount && (account?.type === 'apiKey' || info.result?.requiresOpenaiAuth === false));
  const error = !quotaUnavailable && reply.error ? rpcError(reply.error) : null;
  // 系统凭据存储的重新登录不一定修改 auth.json，登录失效后下一轮须重新载入。
  if (error === RPC_MESSAGES.login) rpc.close();
  return {
    account, userId: info.result?.userId, quota: reply.result || null, quotaUnavailable, cli,
    errors: { quota: error },
  };
}

// 旧服务只接受空参数，最多换新编号重试一次，认证错误不重试。
async function readLimits(rpc, details) {
  let params = { excludeResetCreditDetails: !details };
  for (;;) {
    const reply = await rpc.request('account/rateLimits/read', params);
    const error = reply.error;
    const unavailable = error?.code === -32600 && error.data?.reason === 'usageUnavailable';
    const requiresAccount = error?.code === -32600 && QUOTA_AUTH_MESSAGES.has(error.message);
    if (!params || unavailable || requiresAccount || ![-32600, -32602].includes(error?.code))
      return { reply, unavailable, requiresAccount };
    params = null;
  }
}
