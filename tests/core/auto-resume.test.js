import assert from 'node:assert/strict';
import test from 'node:test';
import os from 'node:os';
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { setImmediate } from 'node:timers/promises';
import { SettingsStore, normalizeSettings } from '../../src/core/settings.js';
import { portableSettings } from '../../src/shared/auto-resume.js';
import { AutoResume } from '../../src/core/auto-resume.js';
import { resumeAllowed, resumeIdentity, withResumeClient } from '../../src/core/resume-rpc.js';
import { readAccount } from '../../src/core/rpc.js';
import { homeId } from '../../src/core/instances.js';
import { fileURLToPath } from 'node:url';
import { Monitor } from '../../src/main/monitor.js';

const instance = { id: 'a'.repeat(20), processes: [] };
const target = { homeId: instance.id, scope: 'b'.repeat(64), threadId: randomUUID(), since: 1000 };
const settings = normalizeSettings({ autoResumeEnabled: true, autoResumeTargets: [target], autoResumeMessage: '接着做' });
const reading = {
  account: { type: 'chatgpt' }, userId: 'user',
  quota: { accountId: 'account', ordinaryUsageAllowed: true, rateLimits: { primary: { windowDurationMins: 300, usedPercent: 2 } } },
};
const identity = resumeIdentity(reading);

// 全部用例无界面。仅在临时目录中检查持久记录，不读写任何用户账号或真实消息。
async function temp(t) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'dg-resume-'));
  t.after(() => fs.rm(directory, { force: true, recursive: true }));
  return directory;
}

// 可控的原对话模拟端，独立调整额度、输入和回执状态。
async function fixture(t, overrides = {}) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const root = await temp(t), sent = [];
  const config = { ...settings, ...overrides };
  const state = { turn: { id: randomUUID(), completedAt: 2 }, clientId: randomUUID(), idle: true };
  const client = {
    // 模拟最终额度复核。
    account: async () => ({ identity, ready: true }),
    // 模拟仅查询当前会话，不执行恢复。
    inspect: async () => structuredClone(state),
    // 只对比首条消息编号，不在夹具中保留正文。
    firstClientId: async () => state.clientId,
    // 模拟没有其他待发消息。
    empty: async () => true,
    // 记录合成消息，不调用任何外部服务。
    enqueue: async (...args) => sent.push(args),
  };
  // 新监控器共享落盘记录，覆盖重启和多次调度。
  function create() {
    const service = new AutoResume(root, async (home, work) => {
      assert.equal(home, instance.id);
      return work(client);
    }, () => {});
    service.configure(config, [instance]);
    t.after(() => service.configure(null, []));
    return service;
  }
  const service = create();
  // 前进模拟时钟并等待已经启动的文件操作，避免依赖实际睡眠时长。
  async function tick(ms = 30000, owner = service) {
    t.mock.timers.tick(ms);
    const end = Date.now() + 3000;
    while ([...owner.jobs.values()].some(job => job.checking)) {
      assert.ok(Date.now() < end);
      await setImmediate();
    }
  }
  return { service, client, state, sent, tick, create };
}

// 默认禁用且不迁移任何授权，启用时间由存储器填写，导入导出不转移发送能力。
test('自动续接默认关闭，保存时绑定勾选范围，旧设置、备份和无效输入不越权', async t => {
  const store = new SettingsStore(await temp(t));
  const initial = await store.load();
  assert.equal(initial.autoResumeEnabled, false);
  assert.deepEqual(initial.autoResumeTargets, []);
  assert.equal(initial.autoResumeLimit, 1);
  assert.equal(initial.autoResumeDelay, 30);
  assert.equal(initial.autoResumeMessage, '继续');
  const start = Date.now();
  const active = await store.save({ ...settings, autoResumeLimit: 3, autoResumeTargets: [target, target, {}] });
  assert.equal(active.autoResumeTargets.length, 1);
  assert.ok(active.autoResumeTargets[0].since >= start);
  assert.equal((await store.save({ ...active, autoResumeDelay: 180 })).autoResumeTargets[0].since, active.autoResumeTargets[0].since);
  assert.equal((await store.load()).autoResumeLimit, 3);
  assert.deepEqual(portableSettings(active).autoResumeTargets, []);
  assert.equal(portableSettings(active).autoResumeEnabled, false);
  assert.equal(portableSettings(active).autoResumeMessage, '继续');
  const folder = path.resolve('synthetic');
  assert.deepEqual(normalizeSettings({ ...active, hiddenHomes: [folder],
    autoResumeTargets: [{ ...target, homeId: homeId(folder) }] }).autoResumeTargets, []);
  for (const n of [0, 1.5, 11, NaN, '2']) assert.equal(normalizeSettings({ autoResumeLimit: n }).autoResumeLimit, 1);
  for (const message of [' ', 'x\n', '\u202ehello', 'a'.repeat(121)])
    assert.equal(normalizeSettings({ ...settings, autoResumeMessage: message }).autoResumeEnabled, false);
  assert.deepEqual((await store.save({ ...active, autoResumeEnabled: false })).autoResumeTargets, []);
});

// 不能用重置倒计时、百分比、错误的额度桶或残缺窗口推断恢复。
test('只有同一已登录账号、明确允许且有效的套餐额度可以续接', () => {
  assert.equal(resumeAllowed(reading.quota), true);
  assert.equal(resumeIdentity({ ...reading, userId: null }), null);
  assert.equal(resumeIdentity({ ...reading, account: { type: 'apiKey' } }), null);
  for (const patch of [{ ordinaryUsageAllowed: null }, { ordinaryUsageAllowed: false }, { rateLimits: {} }, { rateLimitsByLimitId: {} },
    ...[{ spendControlReached: true }, { rateLimitReachedType: 'weekly' }, { secondary: { usedPercent: 100 } },
      { secondary: { usedPercent: 100, windowDurationMins: 10080 } }, { limitId: 'review' }].map(delta =>
      ({ rateLimits: { ...reading.quota.rateLimits, ...delta } }))])
    assert.equal(resumeAllowed({ ...reading.quota, ...patch }), false);
});

// 模拟真正的限额恢复和连续刷新，第一次倒计时到期前不允许提前发送。
test('同一次失败只发一次，重启与连续刷新不会重发，用户的新轮次重置上限', async t => {
  const { service, sent, tick, state, create } = await fixture(t);
  await service.observe(instance, { ...reading, quota: { ...reading.quota, ordinaryUsageAllowed: false } });
  assert.equal(service.snapshot()[target.scope].status, 'waiting');
  await tick();
  assert.deepEqual(sent, []);
  await service.observe(instance, reading);
  await tick(29999);
  await service.observe(instance, reading);
  assert.deepEqual(sent, []);
  await tick(1);
  assert.equal(sent.length, 1);
  assert.equal(sent[0][0], target.threadId);
  assert.equal(sent[0][2], '接着做');
  const next = create();
  await next.observe(instance, reading);
  await tick(30000, next);
  assert.equal(sent.length, 1);
  state.previous = state.turn.id;
  state.turn.id = randomUUID();
  state.clientId = sent[0][1];
  await next.observe(instance, reading);
  assert.equal(next.snapshot()[target.scope].status, 'limit');
  state.previous = state.turn.id;
  state.turn.id = randomUUID();
  state.clientId = randomUUID();
  await next.observe(instance, reading);
  await tick(30000, next);
  assert.equal(sent.length, 2);
});

// 值为三表示三次独立中断。第四次仍在同一自动链则停止。
test('连续上限跨重启按相邻失败轮次及首条消息编号计算', async t => {
  const { sent, state, tick, create } = await fixture(t, { autoResumeLimit: 3, autoResumeDelay: 5 });
  for (let i = 1; i <= 4; i++) {
    const next = create();
    await next.observe(instance, reading);
    await tick(5000, next);
    assert.equal(sent.length, Math.min(i, 3));
    state.previous = state.turn.id;
    state.turn.id = randomUUID();
    state.clientId = sent.at(-1)[1];
  }
});

// 覆盖倒计时中途的状态变化，用户正在执行的任务没有中断入口。
test('用户接手、队列已有输入、额度撤回、停用和切换账号时都不发', async t => {
  const { service, client, state, sent, tick } = await fixture(t);
  const original = { ...client };
  for (const change of [
    () => { state.turn.id = randomUUID(); },
    () => { client.empty = async () => false; },
    () => { client.inspect = async () => ({}); },
    () => { client.account = async () => ({ identity, ready: false }); },
    () => { service.configure(null, []); },
    () => { service.configure(settings, []); },
    () => { client.account = async () => ({ identity: 'other', ready: true }); },
  ]) {
    service.configure(null, []);
    service.configure(settings, [instance]);
    Object.assign(client, original);
    state.turn.id = randomUUID();
    await service.observe(instance, reading);
    assert.equal(service.snapshot()[target.scope].status, 'delay');
    change();
    await tick();
    assert.equal(sent.length, 0);
  }
});

// 人为把一次状态变化放在落盘与提交之间，检查最后一次复核。
test('启动前已有的失败、复核期间新增的输入和撤销授权都不会触发发送', async t => {
  const { service, state, sent, client, tick } = await fixture(t);
  state.turn.completedAt = 1;
  await service.observe(instance, reading);
  assert.equal(service.snapshot()[target.scope].status, 'watching');
  state.turn.completedAt = 2;
  await service.observe(instance, reading);
  let n = 0;
  // 第二次复核看到手动任务，不能沿用刚写入的预留。
  client.inspect = async () => ++n === 1 ? state : {};
  await tick();
  assert.equal(n, 2);
  assert.equal(sent.length, 0);
  state.turn.id = randomUUID();
  client.inspect = async () => state;
  await service.observe(instance, reading);
  // 最后一次读队列时关闭功能，不能再调入队。
  client.empty = async () => { service.configure(null, []); return true; };
  await tick();
  assert.equal(sent.length, 0);
});

// 回执丢失也必须视为已尝试，不能重启后再次入队。
test('回执不明只核对不重发，多个调度器共享独占记录', async t => {
  const { service, sent, client, tick, create } = await fixture(t);
  const second = create();
  client.enqueue = async (...args) => { sent.push(args); throw Error('没有回执'); };
  await Promise.all([service.observe(instance, reading), second.observe(instance, reading)]);
  await tick();
  await tick(0, second);
  assert.equal(sent.length, 1);
  const third = create();
  await third.observe(instance, reading);
  await tick(30000, third);
  assert.equal(sent.length, 1);
  assert.equal(third.snapshot()[target.scope].status, 'attempted');
});

// 两个对话共享账号，各自计算续接次数。移除一个目标不能停掉另一个目标。
test('多对话范围按实例隔离，保存新范围后只有保留的对话能入队', async t => {
  const other = { ...target, threadId: randomUUID(), scope: 'c'.repeat(64) };
  const { service, sent, tick } = await fixture(t, { autoResumeTargets: [target, other] });
  await service.observe({ id: 'd'.repeat(20) }, reading);
  assert.equal(service.snapshot()[target.scope].status, 'watching');
  await service.observe(instance, reading);
  assert.equal(service.snapshot()[other.scope].status, 'delay');
  service.configure({ ...settings, autoResumeTargets: [other] }, [instance]);
  await tick();
  assert.deepEqual(sent.map(args => args[0]), [other.threadId]);
});

// 用户占用队列后即使随后清空也不补发。切往其他账号再切回，原授权保持暂停。
test('队列占用记为跳过，切换账号后暂停旧授权', async t => {
  const { service, client, sent, state, tick } = await fixture(t);
  client.empty = async () => false;
  await service.observe(instance, reading);
  client.empty = async () => true;
  await service.observe(instance, reading);
  assert.equal(service.snapshot()[target.scope].status, 'skipped');
  state.turn.id = randomUUID();
  await service.observe(instance, reading);
  await service.observe(instance, { ...reading, userId: 'changed' });
  await service.observe(instance, reading);
  await tick();
  assert.deepEqual(sent, []);
  assert.equal(service.snapshot()[target.scope].status, 'changed');
});

// 从监控器保存开关到独立 stdio 会话实际入队，验证真实字段、登录绑定、会话隔离和停用。
test('监控器只给选中的主对话入队，普通额度查询无写权限，不载入也不中断任何轮次', async t => {
  const home = await temp(t);
  const file = path.join(home, 'resume-input.json');
  const server = fileURLToPath(new URL('../fixtures/resume-server.mjs', import.meta.url));
  const cli = { executable: process.execPath, prefixArgs: [server] };
  const local = { ...instance, home };
  const monitor = new Monitor(home, {
    testMode: true,
    accountReader: (directory, config) => readAccount(directory, { ...config, ...cli }),
  });
  t.after(() => monitor.stop());
  monitor.instances = [local];
  monitor.settings = await monitor.settingsStore.load();
  // 测试模式默认禁止真实 CLI。为该监控器显式注入无界面替身。
  await assert.rejects(monitor.resumeChoices(local.id));
  monitor.resumeClient = (homeId, work) => {
    assert.equal(homeId, local.id);
    return withResumeClient(local, { ...cli, sessions: monitor.resumeSessions }, work);
  };
  const row = { id: target.threadId, name: '临时任务', modelProvider: 'openai', source: 'vscode',
    status: { type: 'notLoaded' }, cwd: '/synthetic/test', preview: '首条输入不能传到管理页' };
  const turn = { id: randomUUID(), status: 'failed', completedAt: Math.ceil(Date.now() / 1000) + 2,
    error: { codexErrorInfo: 'usageLimitExceeded' } };
  const fake = { ...reading, row, turn };
  await fs.writeFile(file, JSON.stringify(fake));
  await monitor.refreshOne(local);
  assert.equal(monitor.resumeSessions.live, 0);
  const choices = await monitor.resumeChoices(local.id);
  assert.equal(choices.length, 1);
  assert.deepEqual(Object.keys(choices[0]).sort(), ['homeId', 'scope', 'threadId', 'title']);
  const item = choices[0];
  const config = await monitor.saveSettings({ ...settings, autoResumeDelay: 1, autoResumeTargets: choices });
  assert.equal(config.autoResumeTargets[0].title, undefined);
  assert.ok(config.autoResumeTargets[0].since > 0);
  assert.equal(monitor.readings.get(local.id).userId, undefined);
  // 普通 429、其他错误、中断、成功均不属于额度失败。
  for (const [status, code] of [['failed', 'rateLimitExceeded'], ['failed', 429], ['interrupted', 'usageLimitExceeded'],
    ['completed', null], ['inProgress', null]]) {
    await fs.writeFile(file, JSON.stringify({ ...fake, turn: { ...turn, status, error: { codexErrorInfo: code } } }));
    await monitor.autoResume.observe(local, fake);
    assert.equal(monitor.autoResume.snapshot()[item.scope].status, 'watching');
  }
  await fs.writeFile(file, JSON.stringify(fake));
  await monitor.refreshOne(local);
  const end = Date.now() + 7000;
  while (monitor.autoResume.snapshot()[item.scope].status !== 'queued') {
    assert.ok(Date.now() < end, JSON.stringify(monitor.autoResume.snapshot()));
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  const calls = (await fs.readFile(path.join(home, 'resume-calls.jsonl'), 'utf8')).trim().split('\n').map(JSON.parse);
  const handshakes = calls.filter(i => i.method === 'initialize');
  assert.deepEqual(handshakes.map(i => i.params.capabilities.experimentalApi), [false, true]);
  const writes = calls.filter(i => !['initialize', 'account/read', 'account/rateLimits/read', 'thread/list',
    'thread/turns/list', 'thread/items/list', 'thread/queue/list'].includes(i.method));
  assert.equal(writes.length, 1);
  assert.equal(writes[0].pid, handshakes[1].pid);
  assert.equal(writes[0].method, 'thread/queue/add');
  assert.equal(writes[0].params.threadId, item.threadId);
  assert.equal(writes[0].params.input[0].text, settings.autoResumeMessage);
  await fs.writeFile(file, JSON.stringify({ ...fake, row: { ...row, cwd: '/other' } }));
  await monitor.autoResume.observe(local, fake);
  assert.equal(monitor.autoResume.snapshot()[item.scope].status, 'changed');
  await monitor.saveSettings({ ...config, autoResumeEnabled: false });
  assert.deepEqual(monitor.autoResume.snapshot(), {});
  assert.equal(monitor.resumeSessions.entries.size, 0);
});
