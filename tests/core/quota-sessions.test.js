import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { readAccount, readAccountActivity } from '../../src/core/rpc.js';
import { Monitor } from '../../src/main/monitor.js';
import { normalizeSettings } from '../../src/core/settings.js';

const server = fileURLToPath(new URL('../fixtures/quota-server.mjs', import.meta.url));

// 所有请求定向到测试替身，沿用监控器的实际调度、缓存与查询选项。
async function fixture(t) {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), 'dg-quota-实例 '));
  const options = { executable: process.execPath, prefixArgs: [server, 'normal'] };
  const monitor = new Monitor(home, {
    testMode: true,
    accountReader: (directory, config) => readAccount(directory, { ...config, ...options }),
    activityReader: (directory, config) => readAccountActivity(directory, { ...config, ...options }),
  });
  monitor.settings = normalizeSettings();
  monitor.instances = [{ id: 'test', home, processes: [], name: '临时账号' }];
  t.after(async () => {
    await monitor.stop();
    await fs.rm(home, { recursive: true, force: true });
  });
  return { home, monitor, options };
}

// 从进程外部核对启动次数与请求编号，避免仅凭内存缓存判断是否有新查询。
async function history(home) {
  return (await fs.readFile(path.join(home, 'requests.jsonl'), 'utf8')).trim().split('\n').map(JSON.parse);
}

// 对应 #44 的四次到期查询，再查一次官方日用量，最后用户手动刷新一次。
test('同一目录四轮额度、官方活动和手动刷新只启动一次服务，每次仍实时取数', async t => {
  const { home, monitor } = await fixture(t);
  assert.equal(monitor.settings.refreshSeconds, 45);
  for (let i = 0; i < 4; i++) {
    if (i) monitor.readings.get('test').attemptedAt -= 46000;
    assert.equal((await monitor.refresh()).success, 1);
  }
  const { identity } = monitor.readings.get('test');
  assert.deepEqual((await monitor.readDailyActivity({ id: 'test', identity })).daily, { '2026-01-01': 5 });
  assert.equal((await monitor.refresh(true)).success, 1);
  const calls = await history(home);
  const starts = calls.filter(row => row.args);
  assert.equal(starts.length, 1);
  assert.ok(starts[0].args.includes('features.plugins=false'));
  assert.equal(calls.filter(row => row.method === 'initialize').length, 1);
  assert.equal(calls.filter(row => row.method === 'account/rateLimits/read').length, 6);
  assert.equal(monitor.readings.get('test').quota.buckets[0].windows[0].usedPercent, 6);
  assert.equal(new Set(calls.map(row => row.id)).size, calls.length);
});

// 两条真实管道并行返回不同目录的标识，同目录活动和额度则串行，旧 CLI 各轮独立重试。
test('额度连接隔离目录，兼容并发日用量、乱序回复与旧 CLI', async t => {
  const { home, monitor, options } = await fixture(t);
  const other = path.join(home, '별도 アカウント');
  await fs.mkdir(other);
  const config = { ...options, sessions: monitor.accountSessions, prefixArgs: [server, 'legacy'] };
  const [first, second, daily, third] = await Promise.all([
    readAccount(home, config), readAccount(other, config), readAccountActivity(home, config), readAccount(home, config),
  ]);
  assert.equal(first.quota.accountId, home);
  assert.equal(second.quota.accountId, other);
  assert.equal(daily.accountId, home);
  assert.equal(third.quota.rateLimits.primary.usedPercent, 3);
  assert.notEqual((await history(home))[0].pid, (await history(other))[0].pid);
  const calls = await history(home);
  assert.deepEqual(calls.filter(row => row.method === 'account/rateLimits/read').map(row => row.params),
    [{ excludeResetCreditDetails: true }, null, { excludeResetCreditDetails: true }, null, { excludeResetCreditDetails: true }, null]);
  assert.equal(calls.filter(row => row.args).length, 1);
});

// 详情参数不影响复用，真实运行环境或账号改变必须重新握手。
test('同实例的登录、配置及代理变更会重建会话，移除和停止后不再复用', async t => {
  const { home, monitor, options } = await fixture(t);
  const config = { ...options, sessions: monitor.accountSessions, networkEnv: { HTTPS_PROXY: 'http://one.invalid' } };
  assert.equal((await readAccount(home, config)).quota.proxy, 'http://one.invalid');
  await readAccount(home, { ...config, details: true });
  config.networkEnv.HTTPS_PROXY = 'http://two.invalid';
  assert.equal((await readAccount(home, config)).quota.proxy, 'http://two.invalid');
  for (const name of ['auth.json', 'config.toml']) {
    await fs.writeFile(path.join(home, name), '');
    await readAccount(home, config);
  }
  await fs.unlink(path.join(home, 'auth.json'));
  await readAccount(home, config);
  monitor.accountSessions.remove(home);
  await readAccount(home, config);
  monitor.accountSessions.stop();
  await assert.rejects(readAccount(home, config), /已取消/);
  const calls = await history(home);
  assert.equal(calls.filter(row => row.args).length, 6);
  assert.deepEqual(calls.filter(row => row.method === 'account/rateLimits/read').slice(0, 2).map(row => row.params),
    [{ excludeResetCreditDetails: true }, { excludeResetCreditDetails: false }]);
});

// 只取消队列中的一项不能打断正在执行的请求。断线后仅下一项负责重建。
test('排队取消、服务提前退出、超时后可恢复，停止时清空正在查询与排队的任务', async t => {
  const { home, monitor, options } = await fixture(t);
  const config = { ...options, sessions: monitor.accountSessions };
  const hang = { ...config, prefixArgs: [server, 'hang'] };
  const cancel = new AbortController();
  const active = readAccount(home, config);
  const queued = readAccountActivity(home, { ...config, signal: cancel.signal });
  cancel.abort();
  await assert.rejects(queued, /已取消/);
  assert.equal((await active).quota.accountId, home);
  await assert.rejects(readAccount(home, { ...config, prefixArgs: [server, 'exit'] }), /提前退出/);
  await assert.rejects(readAccount(home, { ...hang, timeout: 300 }), /timeout/);
  assert.equal((await readAccount(home, config)).quota.accountId, home);
  const before = (await history(home)).length;
  const running = readAccount(home, hang);
  const waiting = readAccount(home, config);
  await t.waitFor(async () => assert.ok((await history(home)).slice(before).some(row => row.method === 'account/read')));
  monitor.accountSessions.stop();
  await Promise.all([running, waiting].map(request => assert.rejects(request, /已取消/)));
  assert.equal(monitor.accountSessions.entries.size, 0);
});

// 用独立的短空闲周期验收回收，长刷新周期仍应留出调度余量。
test('空闲或超出保留数量的进程及时回收', async t => {
  const { home, monitor, options } = await fixture(t);
  monitor.settings.refreshSeconds = 3600;
  assert.ok(monitor.accountOptions().idleMs > 3600000);
  const sessions = monitor.accountSessions;
  const config = { ...options, sessions, idleMs: 40 };
  await readAccount(home, config);
  await t.waitFor(() => assert.equal(sessions.entries.size, 0));
  sessions.maxIdle = 1;
  const other = path.join(home, 'second');
  await fs.mkdir(other);
  await readAccount(home, { ...config, idleMs: 60000 });
  await readAccount(other, config);
  await t.waitFor(() => assert.equal(sessions.entries.has(other), false));
  assert.ok(sessions.entries.has(home));
  assert.equal((await history(home)).filter(row => row.args).length, 2);
});

// 两个消费者先取前两个目录，第三个若已被隐藏，不得在空出名额时重新启动查询。
test('隐藏排队中的目录后保持关闭，已启动的其他目录继续刷新', async t => {
  const { home, monitor } = await fixture(t);
  const requests = [];
  const gate = Promise.withResolvers();
  monitor.instances = ['one', 'two', 'hidden'].map(id => ({ id, home: path.join(home, id), processes: [] }));
  // 纯内存应答只模拟排队顺序。
  monitor.accountReader = async directory => {
    requests.push(path.basename(directory));
    await gate.promise;
    return { account: { type: 'apiKey' }, quotaUnavailable: true, errors: { quota: null } };
  };
  const reading = monitor.refresh();
  assert.deepEqual(requests, ['one', 'two']);
  monitor.instances = monitor.instances.slice(0, 2);
  gate.resolve();
  assert.deepEqual(await reading, { total: 3, success: 2, failed: 0, skipped: 1 });
  assert.deepEqual(requests, ['one', 'two']);
});
