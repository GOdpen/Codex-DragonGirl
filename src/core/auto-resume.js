import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { isResumeId } from '../shared/auto-resume.js';
import { digest } from './usage-parser.js';
import { resumeAllowed, resumeIdentity } from './resume-rpc.js';

// 一次限额只允许一次决策。文件名不包含账号、目录或会话，内容不含对话正文。
function receiptPath(directory, target, turn) {
  return path.join(directory, digest(JSON.stringify([target.scope, turn])) + '.json');
}

// 已存在但内容损坏时停止自动发送，不能把崩溃时的半份记录视作从未提交。
async function receipt(directory, target, turn) {
  if (!turn) return null;
  try {
    const saved = JSON.parse(await fs.readFile(receiptPath(directory, target, turn), 'utf8'));
    if (saved?.skipped === true || (isResumeId(saved?.clientId) && Number.isInteger(saved.count) && saved.count > 0))
      return saved;
    throw Error('续接记录无效');
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

// 先独占创建并落盘，再提交消息。进程崩溃、并行检查或回执丢失均不重发。
async function reserve(directory, target, turn, value) {
  await fs.mkdir(directory, { recursive: true });
  try {
    await fs.writeFile(receiptPath(directory, target, turn), JSON.stringify(value),
      { flag: 'wx', mode: 0o600, flush: true });
    return true;
  } catch (error) {
    if (error.code === 'EEXIST') return false;
    throw error;
  }
}

// 只跟随用户勾选的对话。到账的实时额度读数触发检查，缓存、日志和重置时间都不触发。
export class AutoResume {
  jobs = new Map();

  // 连接由监控器按已发现实例提供，状态只用于设置页显示。
  constructor(directory, connect, publish) {
    this.directory = path.join(directory, 'auto-resume');
    this.connect = connect;
    this.publish = publish;
  }

  // 保存、隐藏实例或退出时立即使旧定时器和正在返回的查询失效。
  configure(settings, instances) {
    const targets = settings?.autoResumeEnabled ? settings.autoResumeTargets : [];
    const homes = new Set(instances.map(i => i.id));
    const active = new Set();
    for (const target of targets) {
      if (!target.since || !homes.has(target.homeId)) continue;
      active.add(target.scope);
      const old = this.jobs.get(target.scope);
      const { autoResumeDelay: delay, autoResumeLimit: limit, autoResumeMessage: message } = settings;
      if (old && old.delay === delay && old.limit === limit && old.message === message && old.target.since === target.since)
        continue;
      if (old) this.cancel(old);
      this.jobs.set(target.scope, { target, delay, limit, message, status: 'watching', revision: 0 });
    }
    for (const [scope, job] of this.jobs) {
      if (active.has(scope)) continue;
      this.cancel(job);
      this.jobs.delete(scope);
    }
  }

  // 禁用不会向 Codex 发出中断，也不会取消用户自己提交的消息。
  cancel(job) {
    clearTimeout(job.timer);
    job.timer = null;
    job.revision++;
  }

  // 只提供状态与次数，不公开身份、消息编号或路径。
  snapshot() {
    return Object.fromEntries([...this.jobs].map(([key, { status, count }]) => [key, { status, count }]));
  }

  // 旧的异步结果不能覆盖新设置或另一轮的状态。
  status(job, status, count = 0) {
    if (this.jobs.get(job.target.scope) !== job || (job.status === status && job.count === count)) return;
    job.status = status;
    job.count = count;
    this.publish();
  }

  // 每个对话最多一个计时器。失效的读数撤销倒计时，连续刷新不能把截止时间一直向后推。
  async observe(instance, reading) {
    const identity = resumeIdentity(reading), ready = resumeAllowed(reading?.quota);
    const checks = [];
    for (const job of this.jobs.values()) {
      if (job.target.homeId !== instance.id || job.status === 'changed') continue;
      const changed = (reading?.account?.type && reading.account.type !== 'chatgpt') ||
        (identity && job.identity && job.identity !== identity);
      if (!identity || changed) {
        this.cancel(job);
        this.status(job, changed ? 'changed' : 'unavailable');
        continue;
      }
      job.identity = identity;
      if (!ready && (job.timer || job.checking)) this.cancel(job);
      if (!job.timer && !job.checking) checks.push(this.check(job, identity, ready));
    }
    await Promise.all(checks);
  }

  // 延时到期后重新取账号和额度。同一会话有手动输入、排队、归档或身份变化就放弃这次续接。
  async check(job, identity, ready, expectedTurn) {
    const { target, revision } = job;
    // 只要暂停、移除或更改设置，已经在途的检查就不能再次提交。
    const current = () => revision === job.revision && this.jobs.get(target.scope) === job;
    job.checking = true;
    let claimed = false;
    try {
      await this.connect(target.homeId, async client => {
        if (!current()) return;
        if (expectedTurn) {
          const fresh = await client.account();
          if (!current()) return;
          if (fresh.identity !== identity) return this.status(job, 'changed');
          ready = fresh.ready;
        }
        const state = await client.inspect(target, identity);
        if (!current()) return;
        if (!state) return this.status(job, 'changed');
        const { turn, previous, idle } = state;
        if (!turn || turn.completedAt * 1000 <= target.since || (expectedTurn && turn.id !== expectedTurn))
          return this.status(job, 'watching');

        // 即使用户重启程序或改了上限，本轮已经提交或明确跳过就不再处理。
        const seen = await receipt(this.directory, target, turn.id);
        if (!current()) return;
        if (seen) {
          if (job.lastTurn !== turn.id) this.status(job, seen.skipped ? 'skipped' : 'attempted', seen.count);
          return;
        }
        // 只有紧邻的上一轮确由龙娘续接且首条编号匹配时才累加。用户自己开的新任务从零计。
        const last = await receipt(this.directory, target, previous);
        const clientId = last?.clientId ? await client.firstClientId(target.threadId, turn.id) : null;
        if (!current()) return;
        const count = last?.clientId && last.clientId === clientId ? last.count : 0;
        if (count >= job.limit) return this.status(job, 'limit', count);
        if (!idle || (last?.clientId && !clientId) || !(await client.empty(target.threadId))) {
          if (!current()) return;
          await reserve(this.directory, target, turn.id, { skipped: true });
          if (current()) this.status(job, 'skipped');
          return;
        }
        if (!current()) return;
        if (!ready) return this.status(job, 'waiting', count);
        if (!expectedTurn) {
          this.status(job, 'delay', count);
          job.timer = setTimeout(() => {
            job.timer = null;
            if (current()) void this.check(job, identity, true, turn.id);
          }, job.delay * 1000);
          job.timer.unref();
          return;
        }
        // 独占登记后只读复查，再立刻入队。不调用 turn/start，避免把输入直接追加到另一轮。
        const attempt = { clientId: randomUUID(), count: count + 1 };
        if (!await reserve(this.directory, target, turn.id, attempt) || !current()) return;
        claimed = true;
        job.lastTurn = turn.id;
        const final = await client.inspect(target, identity);
        if (!current()) return;
        if (final?.turn?.id !== turn.id || !final.idle || !await client.empty(target.threadId)) {
          if (current()) this.status(job, 'skipped');
          return;
        }
        if (!current()) return;
        await client.enqueue(target.threadId, attempt.clientId, job.message);
        if (current()) this.status(job, 'queued', attempt.count);
      });
    } catch {
      if (current()) this.status(job, claimed ? 'attempted' : 'unavailable');
    } finally {
      job.checking = false;
    }
  }
}
