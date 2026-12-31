import { spawn } from 'node:child_process';
import { isDeepStrictEqual } from 'node:util';

// 只管理本应用创建的 stdio 连接。关闭当前查询进程的插件功能，不写入用户配置。
class QuotaConnection {
  // 握手与各轮查询共用递增序号，绝不重用上轮回复。
  constructor(launch) {
    this.launch = launch;
    this.sequence = 0;
    this.pending = new Map();
    this.buffer = '';
    const { cli, prefixArgs, env } = launch;
    const child = this.child = spawn(cli, [...prefixArgs, 'app-server', '--stdio', '-c', 'features.plugins=false'], {
      env, windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'],
    });
    // 进程退出、管道断开或写入失败都使当前连接失效，下次查询再按需建立。
    const disconnected = () => this.close(new Error('Codex 查询服务提前退出'));
    child.on('error', disconnected);
    child.once('exit', disconnected);
    child.stdin.on('error', disconnected);
    child.stdout.on('error', disconnected);
    child.stdout.once('end', disconnected);
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', chunk => this.receive(chunk));
  }

  // 忽略通知、重复或未知编号。流式解码保留跨块文字，半行也受大小限制。
  receive(chunk) {
    if (this.closed) return;
    this.buffer += chunk;
    if (this.buffer.length > 4 * 1024 * 1024) return this.close(new Error('异常响应过大'));
    let end;
    while ((end = this.buffer.indexOf('\n')) >= 0) {
      const line = this.buffer.slice(0, end);
      this.buffer = this.buffer.slice(end + 1);
      let reply;
      try { reply = JSON.parse(line); } catch { continue; }
      if (!reply || reply.method || !this.pending.has(reply.id)) continue;
      this.pending.get(reply.id).resolve(reply);
      this.pending.delete(reply.id);
    }
  }

  // 仅接收主进程内构造的协议消息，关闭后不再排队。
  send(message) {
    if (this.closed || !this.child.stdin.writable) throw new Error('Codex 查询服务提前退出');
    this.child.stdin.write(JSON.stringify(message) + '\n');
  }

  // 返回原协议应答，由调用方判断旧版空参数兼容、未登录与限流。
  async request(method, params) {
    const id = ++this.sequence;
    const pending = Promise.withResolvers();
    this.send({ id, method, params });
    this.pending.set(id, pending);
    return pending.promise;
  }

  // 仅清理本连接的进程及未完成请求，不向外转发子进程错误和环境信息。
  close(error = new Error('查询已取消')) {
    if (this.closed) return;
    this.closed = true;
    this.buffer = '';
    for (const pending of this.pending.values()) pending.reject(error);
    this.pending.clear();
    const child = this.child;
    if (child.exitCode !== null || child.signalCode !== null) return;
    child.stdin.end();
    child.kill();
    const killer = setTimeout(() => {
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    }, 1500);
    killer.unref();
    child.once('close', () => clearTimeout(killer));
  }
}

// 一个监控器拥有自己的会话。不同目录独立工作，同目录的活动与额度按顺序核对身份。
export class AccountSessions {
  entries = new Map();
  // 额度和官方日用量共用启动名额。已发出终止信号的进程仍计入，直到管道关闭。
  live = 0;
  nextExit = Promise.withResolvers();

  // 限制多开时常驻的 CLI 数量，额外目录仍照常使用关闭插件的短连接。
  constructor({ maxIdle = 2 } = {}) {
    this.maxIdle = maxIdle;
  }

  // 排队中取消只撤销这一项。移除目录时连同排队任务一起失效。
  query(home, { signal, timeout = 15000, idleMs = 120000 }, prepare, read) {
    if (this.stopped || signal?.aborted) return Promise.reject(new Error('查询已取消'));
    // 优先保留先建立的连接，额外并发不能把正在轮询的常用目录挤出。
    const entry = this.entries.get(home) || {
      tail: Promise.resolve(), lifetime: new AbortController(), keep: this.entries.size < this.maxIdle,
    };
    this.entries.set(home, entry);
    clearTimeout(entry.timer);
    const active = signal ? AbortSignal.any([signal, entry.lifetime.signal]) : entry.lifetime.signal;
    const result = Promise.withResolvers();
    // 等待中的调用立即收到取消结果，轮到它时再由队列跳过。
    const cancel = () => result.reject(new Error('查询已取消'));
    active.addEventListener('abort', cancel, { once: true });
    // 轮到此项才定位 CLI、检查登录和配置文件的元数据，避免沿用排队前的旧环境。
    const run = async () => {
      active.throwIfAborted();
      const launch = await prepare(active);
      active.throwIfAborted();
      if (entry.connection?.closed || !isDeepStrictEqual(entry.connection?.launch, launch)) {
        entry.connection?.close();
        // 为临时查询保留两个名额，与额度刷新批次的并行度一致。
        while (this.live >= this.maxIdle + 2) {
          await this.nextExit.promise;
          active.throwIfAborted();
        }
        entry.connection = new QuotaConnection(launch);
        this.live++;
        entry.connection.child.once('close', () => {
          this.live--;
          this.nextExit.resolve();
          this.nextExit = Promise.withResolvers();
        });
      }
      const connection = entry.connection;
      // 已发送查询被取消时，后续任务改用新的会话。
      const abort = () => connection.close();
      const timer = setTimeout(() => connection.close(new Error('Codex query timeout')), timeout);
      active.addEventListener('abort', abort, { once: true });
      try {
        return await read(connection, launch.cli);
      } catch (error) {
        connection.close();
        throw error;
      } finally {
        clearTimeout(timer);
        active.removeEventListener('abort', abort);
      }
    };
    // 链尾始终可继续执行，超时或进程退出不会使后续查询永久失败。
    const tail = entry.tail = entry.tail.then(run).finally(() => {
      active.removeEventListener('abort', cancel);
      if (entry.tail !== tail || this.entries.get(home) !== entry) return;
      if (!idleMs || !entry.connection || entry.connection.closed || !entry.keep) {
        this.remove(home);
        return;
      }
      entry.timer = setTimeout(() => this.remove(home), idleMs);
      entry.timer.unref();
    }).then(result.resolve, result.reject);
    return result.promise;
  }

  // 目录隐藏或失效时立即释放资源，旧请求不能在同名目录恢复后继续。
  remove(home) {
    const entry = this.entries.get(home);
    if (!entry) return;
    this.entries.delete(home);
    clearTimeout(entry.timer);
    entry.lifetime.abort();
    entry.connection?.close();
  }

  // 退出后禁止建立新的连接。
  stop() {
    this.stopped = true;
    for (const home of this.entries.keys()) this.remove(home);
  }
}
