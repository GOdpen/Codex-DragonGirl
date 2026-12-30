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

// 开关生效后只追踪真实主任务的限额中断。没有触限事件时，不列举会话也不创建额外 CLI。
export class AutoResume {
  jobs = new Map();
  identities = new Map();

  // 实例来自监控器，网页既不能指定目标也不能直接发送消息。
  constructor(directory, connect, publish) {
    this.directory = path.join(directory, 'auto-resume');
    this.connect = connect;
    this.publish = publish;
  }

  // 删除或隐藏实例、关闭开关会撤销等待。编辑高级选项时保留中断编号，重新核对后才发送。
  configure(settings, instances) {
    const since = settings?.autoResumeEnabled ? settings.autoResumeSince : 0;
    const homes = new Set(instances.map(i => i.id));
    const changed = since !== this.since || settings?.autoResumeDelay !== this.delay ||
      settings?.autoResumeLimit !== this.limit || settings?.autoResumeMessage !== this.message;
    for (const [key, job] of this.jobs) {
      if (changed || !homes.has(job.target.homeId)) this.cancel(job);
      if (!since || since !== this.since || !homes.has(job.target.homeId)) this.jobs.delete(key);
      else if (changed) job.status = 'waiting';
    }
    if (since !== this.since) this.last = null;
    for (const id of this.identities.keys()) if (!since || !homes.has(id)) this.identities.delete(id);
    this.homes = homes;
    this.since = since;
    this.delay = settings?.autoResumeDelay;
    this.limit = settings?.autoResumeLimit;
    this.message = settings?.autoResumeMessage;
  }

  // 一条对话只保留最后的中断。新一轮开始或明确完成后，旧任务立即失效。
  track(tasks, starts = []) {
    if (!this.since) return;
    const events = [...starts, ...tasks].sort((a, b) => a.time - b.time);
    for (const event of events) {
      const { home, thread, turn, time } = event;
      if (event.source !== '主任务' || !this.homes.has(home) || !isResumeId(thread) || !isResumeId(turn) ||
          !Number.isSafeInteger(time) || time <= this.since) continue;
      const key = home + ':' + thread;
      const old = this.jobs.get(key);
      if (old && old.target.time > time) continue;
      if (old && (old.target.turnId !== turn || event.status === 'complete' || event.status === 'cancelled'))
        this.finish(old, 'skipped');
      if (event.status !== 'error' || event.usageLimited !== true || this.jobs.has(key)) continue;
      const target = { homeId: home, threadId: thread, turnId: turn, time, account: event.account || '' };
      this.jobs.set(key, { key, target, identity: this.identities.get(home), revision: 0, status: 'waiting' });
      this.publish();
    }
  }

  // 随本地快照只保留等待中的轮次和身份摘要。关闭再开启会产生新的授权时间。
  pending() {
    return [...this.jobs.values()].map(({ target, identity }) => ({ ...target, identity, since: this.since }));
  }

  // 恢复时仍须通过实时身份、原轮次和空队列检查，不重放任何已提交的消息。
  restore(records) {
    if (!this.since || !Array.isArray(records)) return;
    for (const row of records) {
      if (row?.since !== this.since || !this.homes.has(row.homeId) || !isResumeId(row.threadId) ||
          !isResumeId(row.turnId) || !Number.isSafeInteger(row.time) || row.time <= this.since) continue;
      const { homeId, threadId, turnId, time, account, scope, identity } = row;
      const key = homeId + ':' + threadId;
      if (this.jobs.has(key)) continue;
      this.jobs.set(key, { key, target: { homeId, threadId, turnId, time, account, scope },
        identity, revision: 0, status: 'waiting' });
    }
  }

  // 停止后不干预 Codex 正在执行或已经接收的工作。
  cancel(job) {
    clearTimeout(job.timer);
    job.timer = null;
    job.revision++;
  }

  // 退出时保留未处理的轮次供监控器保存，同时使全部在途请求失效。
  stop() {
    for (const job of this.jobs.values()) this.cancel(job);
  }

  // 管理页只显示当前进度，不暴露账号、线程编号或用户输入。
  snapshot() {
    const current = this.jobs.values().next().value;
    return current ? { status: current.status, pending: this.jobs.size } : this.last;
  }

  // 完成或跳过后从待办中移除，不反复读取已处理对话。
  finish(job, status, count = 0) {
    if (this.jobs.get(job.key) !== job) return;
    this.cancel(job);
    this.jobs.delete(job.key);
    this.last = { status, count };
    this.publish();
  }

  // 一个实例的额度不能唤醒另一实例的对话。用真实账号摘要绑定，刷新失败时暂停倒计时。
  async observe(instance, reading) {
    if (!this.since || !this.homes.has(instance.id)) return;
    const identity = resumeIdentity(reading), ready = resumeAllowed(reading?.quota);
    if (identity) this.identities.set(instance.id, identity);
    const checks = [];
    for (const job of this.jobs.values()) {
      if (job.target.homeId !== instance.id) continue;
      if ((reading?.account?.type && reading.account.type !== 'chatgpt') ||
          (identity && job.identity && job.identity !== identity) ||
          (identity && job.target.account && job.target.account !== digest(reading.quota.accountId))) {
        this.finish(job, 'changed');
        continue;
      }
      if (!identity) {
        this.cancel(job);
        job.status = 'unavailable';
        continue;
      }
      job.identity = identity;
      if (!ready && (job.timer || job.checking)) this.cancel(job);
      if (!job.timer && !job.checking) checks.push(this.check(job, ready, false));
    }
    await Promise.all(checks);
  }

  // 先核实错误及任务归属。延时到期后必须重新取得服务端的实时额度与最新轮次。
  async check(job, ready, submit) {
    const { target, revision, identity } = job;
    // 旧响应不能影响同一对话的新任务。
    const current = () => revision === job.revision && this.jobs.get(job.key) === job;
    job.checking = true;
    let claimed = false;
    try {
      await this.connect(target.homeId, async client => {
        if (!current()) return;
        if (submit) {
          const fresh = await client.account();
          if (!current()) return;
          if (fresh.identity !== identity) return this.finish(job, 'changed');
          ready = fresh.ready;
        }
        const state = await client.inspect(target, identity);
        if (!current()) return;
        if (!state) return this.finish(job, 'changed');
        const { turn, previous, idle, scope } = state;
        if (turn?.id !== target.turnId || !scope || turn.completedAt < Math.floor(this.since / 1000))
          return this.finish(job, 'skipped');
        target.scope = scope;
        const seen = await receipt(this.directory, target, turn.id);
        if (!current()) return;
        if (seen) return this.finish(job, seen.skipped ? 'skipped' : 'attempted', seen.count);
        // 连续次数仅跟随上一轮入队的消息。用户亲自开启新轮次时从零重新计数。
        const last = await receipt(this.directory, target, previous);
        const clientId = last?.clientId ? await client.firstClientId(target.threadId, turn.id) : null;
        if (!current()) return;
        const count = last?.clientId && last.clientId === clientId ? last.count : 0;
        if (count >= this.limit) return this.finish(job, 'limit', count);
        if (!idle || (last?.clientId && !clientId) || !(await client.empty(target.threadId))) {
          if (!current()) return;
          await reserve(this.directory, target, turn.id, { skipped: true });
          if (current()) this.finish(job, 'skipped');
          return;
        }
        if (!current()) return;
        if (!ready) {
          job.status = 'waiting';
          return;
        }
        if (!submit) {
          job.status = 'delay';
          job.timer = setTimeout(() => {
            job.timer = null;
            if (current()) void this.check(job, true, true);
          }, this.delay * 1000);
          job.timer.unref();
          return;
        }
        // 先独占登记，最后再次确认同一失败轮次和空队列，绝不直接启动或中断轮次。
        const attempt = { clientId: randomUUID(), count: count + 1 };
        const reserved = await reserve(this.directory, target, turn.id, attempt);
        if (!current()) return;
        if (!reserved) return this.finish(job, 'attempted');
        claimed = true;
        const final = await client.inspect(target, identity);
        if (!current()) return;
        if (final?.turn?.id !== turn.id || !final.idle || !await client.empty(target.threadId)) {
          if (current()) this.finish(job, 'skipped');
          return;
        }
        if (!current()) return;
        await client.enqueue(target.threadId, attempt.clientId, this.message);
        if (current()) this.finish(job, 'queued', attempt.count);
      });
    } catch {
      if (current() && claimed) this.finish(job, 'attempted');
      else if (current()) job.status = 'unavailable';
    } finally {
      job.checking = false;
      if (current()) this.publish();
    }
  }
}
