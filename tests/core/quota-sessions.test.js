import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { readAccount, readAccountActivity } from '../../src/core/rpc.js';
import { Monitor } from '../../src/main/monitor.js';
import { normalizeSettings } from '../../src/core/settings.js';
import { statusQuota } from '../../src/shared/status-expressions.js';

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

// 两个常用目录同时保留，多个额外目录的日用量和额度查询也不能各自占满一套进程。
test('多开时额度和官方活动共用四个进程名额，空闲最多两个，排队取消不拉起进程', async t => {
  const { home, monitor, options } = await fixture(t);
  const sessions = monitor.accountSessions;
  const config = { ...options, sessions };
  const homes = Array.from({ length: 8 }, (_, index) => path.join(home, 'home-' + index));
  await Promise.all(homes.map(directory => fs.mkdir(directory)));
  for (const directory of homes.slice(0, 2)) await readAccount(directory, config);
  const hang = { ...config, prefixArgs: [server, 'hang'] };
  const running = [readAccount(homes[2], hang), readAccountActivity(homes[3], hang)];
  await t.waitFor(() => assert.equal(sessions.live, 4));
  const cancel = new AbortController();
  const dropped = readAccountActivity(homes[4], { ...config, signal: cancel.signal });
  const next = homes.slice(5).map((directory, i) => i === 0
    ? readAccountActivity(directory, config) : readAccount(directory, config));
  // 大于上限的调用仍在队列中，已经连接的目录可继续读取。
  await readAccount(homes[0], config);
  assert.equal(sessions.live, 4);
  cancel.abort();
  await assert.rejects(dropped, /已取消/);
  const stopped = running.map(request => assert.rejects(request, /已取消/));
  sessions.remove(homes[2]);
  sessions.remove(homes[3]);
  await Promise.all(stopped);
  const results = await Promise.all(next);
  assert.deepEqual(results.map(item => item.quota?.accountId ?? item.accountId), homes.slice(5));
  await assert.rejects(history(homes[4]), { code: 'ENOENT' });
  await t.waitFor(() => assert.equal(sessions.live, 2));
  assert.deepEqual([...sessions.entries.keys()], homes.slice(0, 2));
  sessions.stop();
  await t.waitFor(() => assert.equal(sessions.live, 0));
});

// 重新发现时，界面可以标注未核对的旧日志，角色没有文字提示，不能把它当成当前登录的周额度。
test('重新登录前不按未经核对的会话快照绘制黑眼圈，同一账号确认后才启用', async t => {
  const { monitor } = await fixture(t);
  const quota = { capturedAt: Date.now(), source: '会话快照',
    buckets: [{ id: 'codex', windows: [{ minutes: 10080, remaining: 1 }] }] };
  monitor.logs.set('test', { account: 'previous', quota });
  const initial = monitor.snapshot().instances[0];
  assert.ok(initial.quota);
  assert.equal(statusQuota(initial), null);
  monitor.readings.set('test', { identity: 'new' });
  assert.equal(statusQuota(monitor.snapshot().instances[0]), null);
  monitor.readings.set('test', { identity: 'previous' });
  assert.equal(statusQuota(monitor.snapshot().instances[0]).remaining, 1);
});

// 只发现临时目录，隔离账本和通知线程，保留查询队列与目录增删逻辑。
async function discoverFixture(monitor, home) {
  monitor.configureLedger = () => {};
  monitor.startTaskWorker = () => {};
  monitor.settings = normalizeSettings({ manualHomes: [home], refreshSeconds: 3600 });
  await monitor.discover();
  assert.equal(monitor.instances.length, 1);
  return monitor.instances[0];
}

// 已取消的请求不能让恢复的账号长时间显示刷新中。
test('额度请求中隐藏再恢复目录，下一轮可立即读取', async t => {
  const { home, monitor, options } = await fixture(t);
  const instance = await discoverFixture(monitor, home);
  const original = monitor.accountReader;
  // 让假服务保持挂起，直到实例发现流程主动回收它。
  monitor.accountReader = (directory, config) =>
    readAccount(directory, { ...config, ...options, prefixArgs: [server, 'hang'] });
  const running = monitor.refresh();
  await t.waitFor(async () => assert.ok((await history(home)).some(row => row.method === 'account/read')));
  monitor.settings = { ...monitor.settings, hiddenHomes: [instance.home] };
  await monitor.discover();
  assert.equal(monitor.instances.length, 0);
  await running;
  monitor.accountReader = original;
  monitor.settings = { ...monitor.settings, hiddenHomes: [] };
  await monitor.discover();
  assert.equal(Boolean(monitor.snapshot().instances[0].loading), false);
  assert.equal((await monitor.refresh()).success, 1);
  assert.equal((await history(home)).filter(row => row.args).length, 2);
});

// 已移除的目录重新出现时，仍在返回途中的旧结果不能写进新一轮。
test('重新发现同名目录后忽略迟到的额度和每日活动', async t => {
  const { home, monitor } = await fixture(t);
  const instance = await discoverFixture(monitor, home);
  await monitor.refresh();
  const { identity } = monitor.readings.get(instance.id);
  const delayed = Promise.withResolvers();
  // 替身忽略取消信号，每日活动返回上次的账号，额度返回一份将耗尽的旧周额度。
  monitor.accountReader = async () => {
    await delayed.promise;
    return { account: { type: 'chatgpt' }, errors: {}, quota: { accountId: 'old',
      rateLimits: { secondary: { usedPercent: 99, windowDurationMins: 10080 } } } };
  };
  monitor.activityReader = async () => {
    await delayed.promise;
    return { accountId: instance.home, buckets: [{ startDate: '2026-01-01', tokens: 99 }] };
  };
  const active = monitor.readDailyActivity({ id: instance.id, identity });
  const running = monitor.refresh(true);
  monitor.settings = { ...monitor.settings, hiddenHomes: [instance.home] };
  await monitor.discover();
  monitor.settings = { ...monitor.settings, hiddenHomes: [] };
  await monitor.discover();
  delayed.resolve();
  const [activity, result] = await Promise.all([active, running]);
  assert.deepEqual([activity.error, result.success], ['activity.changed', 0]);
  assert.equal(Boolean(monitor.readings.get(instance.id)?.loading), false);
  assert.notEqual(monitor.readings.get(instance.id)?.quota?.buckets[0].windows[0].remaining, 1);
});
