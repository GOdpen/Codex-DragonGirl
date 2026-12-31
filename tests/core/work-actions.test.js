import assert from 'node:assert/strict';
import test from 'node:test';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs/promises';
import { once } from 'node:events';
import { Worker } from 'node:worker_threads';
import { SettingsStore, normalizeSettings } from '../../src/core/settings.js';
import { StatusCycle } from '../../src/shared/status-cycle.js';
import { activityMode, enabledToolActions } from '../../src/shared/status-expressions.js';
import { ACTION_CHOICES, actionKey, chooseAction } from '../../src/shared/work-actions.js';
import { StatusActivity, petStatus } from '../../src/core/status-activity.js';
import { Monitor } from '../../src/main/monitor.js';
import { releaseFiles } from '../../scripts/release/release-payload.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const active = { level: 0, turns: [{ id: 1, started: true, output: 0, since: 10 }] };
const none = { level: 0, turns: [] };
const flags = { statusWink: true, statusThink: true, statusSearch: true, statusComputer: true, statusCommand: true };
const gestures = normalizeSettings({ ...flags, actionPreset: 'gestures' });

// 无界面设置迁移。旧版默认值和用户保存的独立开关都不能因增加预设而改变。
test('经典动作兼容旧设置，手势和自定义映射只接受对应场景的合法选项', async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'dg-actions-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  await fs.writeFile(path.join(directory, 'settings.json'), JSON.stringify({ statusSearch:true, statusSuccess:false }));
  const store = new SettingsStore(directory);
  const old = await store.load();
  assert.equal(old.actionPreset, 'classic');
  assert.equal(old.statusSuccess, false);
  assert.deepEqual(enabledToolActions(old), ['paint', 'search', 'read', 'write', 'command', 'computer']);
  for (const [key, choices] of Object.entries(ACTION_CHOICES)) {
    assert.equal(old[actionKey(key)], choices[0]);
    assert.equal(gestures[actionKey(key)], choices[1]);
  }
  const mixed = await store.save({ ...gestures, actionPreset: 'custom', actionSearch: 'search',
    actionComputer: 'celebrate', actionThink: 'random', actionWaiting: 'external' });
  assert.equal(mixed.actionCommand, 'typing');
  assert.equal(mixed.actionSearch, 'search');
  assert.equal(mixed.actionComputer, 'computer');
  assert.equal(mixed.actionWaiting, 'badge');
  assert.equal(mixed.actionThink, 'random');
  assert.deepEqual((await store.load()), mixed);
  assert.equal(activityMode(normalizeSettings()), 'tools');
  for (const change of [{ expressionsEnabled:false }, { characterId:'maro' }, { characterAsset:'custom.png' }])
    assert.equal(activityMode({ ...gestures, ...change }), false);
});

// 同一时间轴下经典动作和普通开关保持原有门槛，手势预设才有简略日志兜底。
test('经典眨眼、转圈与手势托腮、键盘按各自的时间出现，等待中断后不重放工具', () => {
  const classic = normalizeSettings(flags);
  const a = new StatusCycle(0), b = new StatusCycle(0);
  assert.equal(a.tick(10,active,classic).pose.name,'wink');
  assert.equal(b.tick(10,active,gestures).pose.name,'thinking');
  assert.equal(a.tick(2510,active,classic).pose,null);
  assert.equal(b.tick(2510,active,gestures).pose.name,'typing');
  assert.equal(a.tick(3100,active,classic).pose.name,'think');
  assert.equal(b.tick(3100,active,gestures).pose.name,'typing');
  const command = { ...active, tool:{ id:2, turn:1, time:3500, actions:['command'] } };
  assert.equal(b.tick(3500,command,gestures,true).pose.name,'waiting');
  assert.equal(b.tick(3600,command,gestures,true).pose.start,3500);
  assert.equal(b.tick(3700,command,gestures).pose.name,'thinking');
  assert.equal(b.tick(3800,none,gestures).pose,null);
  assert.equal(a.tick(3800,none,classic,true).pose,null);
});

// 托腮、工具和召唤只改变各自动作的呈现方式，不能把其他分项的开关一并绕开。
test('手势保留召唤与工具优先级，停用命令后不触发键盘兜底', () => {
  const cycle = new StatusCycle(0);
  const settings = { ...gestures, statusCommand:false, statusSummon:true };
  cycle.tick(10,active,settings);
  assert.equal(cycle.tick(2510,active,settings).pose,null);
  const tool = { id:1,time:2600,turn:1,actions:['search'] };
  assert.equal(cycle.tick(2600,{ ...active, tool },settings).pose.name,'typing');
  const summon = { id:3, time:2800, turn:1 };
  assert.equal(cycle.tick(2800,{ ...active, summon },settings).pose.name,'summon');
  cycle.interrupt(2900, tool);
  assert.equal(cycle.tick(3000,{ ...active, tool, summon },settings).pose,null);
  // 任务在第 10 毫秒开始，满 3 秒应进入正常思考，不能重播之前的工具或召唤。
  assert.equal(cycle.tick(3010,{ ...active, tool, summon },settings).pose.name,'thinking');
  const opening = new StatusCycle(0);
  opening.tick(10, active, settings);
  opening.tick(100, { ...active, summon:{ ...summon,time:90 } },settings);
  assert.equal(opening.tick(1700,active,settings).pose.name,'summon');
});

// 关闭动画后只在实际动作边界重绘，手势有独立时长，等待确认和持续敲键不需要轮询。
test('手势预设在静态模式按时接替，等待不轮询，关闭键盘后仍唤醒思考', () => {
  const options = { ...gestures, motion:false };
  const cycle = new StatusCycle(0);
  const opening = cycle.tick(10, active, options).pose;
  assert.equal(opening.name, 'thinking');
  assert.equal(cycle.nextDelay(10, active, options, opening), 2500);
  const keyboard = cycle.tick(2510, active, options).pose;
  assert.equal(keyboard.name, 'typing');
  assert.equal(cycle.nextDelay(2510, active, options, keyboard), Infinity);
  const wait = cycle.tick(2600, active, options, true).pose;
  assert.equal(wait.name, 'waiting');
  assert.equal(cycle.nextDelay(2600, active, options, wait), Infinity);
  for (const statusCommand of [false, true]) {
    const fresh = new StatusCycle(0);
    const flags = { ...options, statusWink:false, statusCommand };
    assert.equal(fresh.tick(10, active, flags).pose, null);
    const delay = fresh.nextDelay(10, active, flags, null);
    assert.equal(delay, statusCommand ? 2500 : 3000);
    assert.equal(fresh.tick(10 + delay, active, flags).pose.name, statusCommand ? 'typing' : 'thinking');
  }
});

// 手动压缩回执与待办快照使用独立参数，压缩和等待不能互相覆盖，最后一轮完成才庆祝。
test('手动压缩、审批等待与手势庆祝跨批次互不串用', () => {
  const tracker = new StatusActivity(), homes = new Set(['home']);
  const first = { home:'home', thread:'a', turn:'one', start:true, time:100 };
  const second = { ...first, thread:'b', turn:'two' };
  const wait = { home:'home', thread:'a', turn:'one', time:110, event:'approval', request:'request' };
  const row = tracker.update([first,second,wait],homes,120,[],[{thread:'b',time:102}]);
  const status = petStatus(row, {id:'home'}, true, 120, { ...gestures, statusCompact:true });
  assert.equal(status.turns.length,1);
  assert.equal(status.turns[0].manualCompact,true);
  assert.deepEqual(status.tool.actions,['compact']);
  assert.equal([...tracker.pendingApprovals()].length,1);
  const done = {...second, start:false, terminal:true, time:200, status:'complete'};
  tracker.update([done],homes,200,[],[]);
  assert.equal(tracker.completed.size,0);
  const after = tracker.update([{...wait,time:210,resolved:true}],homes,220,[],[{thread:'a',time:101}]);
  assert.equal(after.rows.length,1);
  assert.equal(after.rows[0].manualCompact,undefined);
  assert.equal(after.rows[0].tool,null);
  const last = {...first, start:false, terminal:true, time:240, status:'complete'};
  tracker.update([last],homes,240,[],[]);
  assert.equal(tracker.completed.get('home'),last);
});

// 工具续时不重复抽取；禁用某个场景时不会用另一个场景替代。
test('自定义组合区分工具，连续命令只抽取一次手势，结束后不残留', () => {
  const mixed = normalizeSettings({ ...gestures, actionPreset:'custom', actionCommand:'random', actionSearch:'search' });
  assert.equal(chooseAction('success', { actionSuccess:'random' }, () => .1),'success');
  assert.equal(chooseAction('success', { actionSuccess:'random' }, () => .9),'celebrate');
  // 新调度按优先级选择工具，仅在闭眼与手势选择时各抽一次。
  const rolls = [.3, .8];
  const cycle = new StatusCycle(0, () => rolls.shift() ?? .1);
  const task = { turns: [{ id:1, since:0 }], level:0 };
  // 命令续时只更新结束时间，不应重抽键盘或代码雨。
  const run = (id,time) => cycle.tick(time,{ ...task, tool:{ id, time, turn:1, actions:['command'] } },mixed).pose;
  const first = run(1,500);
  const second = run(2,1500);
  assert.equal(first.name,'typing');
  assert.equal(second.name,first.name);
  assert.equal(second.start,first.start);
  assert.equal(second.end,7500);
  assert.equal(rolls.length,0);
  assert.equal(cycle.tick(1700,none,mixed).pose,null);
  assert.equal(new StatusCycle(0).tick(500,{ ...task,
    tool:{ id:3,time:500,turn:1,actions:['search'] } },mixed).pose.name,'search');
});

// 并行任务最后成功才能庆祝，取消、失败、子代理和等待审批都不能提前触发。
test('成功庆祝以同一实例最后一个真实主任务为准，经典完成仍逐项反馈', () => {
  const tracker = new StatusActivity(), homes = new Set(['a','b']);
  // 以相同的实例与时间批次构造不同主任务边界。
  const event = (thread, extra) => ({ home:'a',thread,turn:thread,source:'主任务',time:1,...extra });
  // 主任务必须被实际观测到开始。
  const start = thread => event(thread,{start:true});
  // 只有明确成功的终态可以触发庆祝。
  const finish = (thread,status='complete') => event(thread,{terminal:true,status,time:2});
  tracker.update([start('a'),start('b'),finish('a')], homes, 2);
  assert.equal(tracker.completed.size,0);
  tracker.update([finish('b')], homes, 3);
  assert.equal(tracker.completed.get('a').turn,'b');
  for (const status of ['error','cancelled']) {
    tracker.update([start('x'),finish('x',status)],homes,3);
    assert.equal(tracker.completed.size,0);
  }
  tracker.update([start('x'), event('x',{event:'approval',request:'r'}), start('y'),finish('y')],homes,3);
  assert.equal(tracker.completed.size,0);
  tracker.update([finish('x','cancelled'),finish('z'),{...finish('child'),source:'子代理'}],homes,3);
  assert.equal(tracker.completed.size,0);
  const m = new Monitor(os.tmpdir(),{testMode:true});
  m.settings=gestures;
  assert.equal(m.successExpression({workComplete:true}),'celebrate');
  assert.equal(m.successExpression({workComplete:false}),null);
  m.settings=normalizeSettings();
  assert.equal(m.successExpression({workComplete:false}),'happy');
  m.settings=normalizeSettings({statusSuccess:false});
  assert.equal(m.successExpression({workComplete:true}),null);
});

// 无界面重放系统休眠后的第一批日志。过期任务和仍在等确认的任务有不同的完成边界。
test('静默超时与最后一次成功同批发生时只庆祝一次，待审批的轮次仍会阻止庆祝', () => {
  const homes = new Set(['a']);
  const now = 11 * 60000;
  for (const waiting of [false, true]) {
    const tracker = new StatusActivity();
    const previous = { home:'a', thread:'old', turn:'old' };
    const active = { home:'a', thread:'new', turn:'new' };
    const events = [{ ...previous, time:1, start:true }, { ...active, time:2, start:true }];
    if (waiting) events.push({ ...previous, time:3, event:'approval', request:'ask' });
    tracker.update(events, homes, 3);
    tracker.update([{ ...active, time:now, terminal:true, status:'complete' }], homes, now);
    assert.equal(tracker.completed.get('a')?.turn, waiting ? undefined : 'new');
    assert.equal(tracker.threads.size, waiting ? 1 : 0);
    tracker.update([], homes, now + 1);
    assert.equal(tracker.completed.size, 0);
  }
});

// 在临时实例跑实际采集线程和提醒队列。仅订阅内存事件，不打开窗口、发送系统通知或播放声音。
test('并行日志只对最后一份成功结果庆祝，排队期间新开工则取消这次庆祝', async t => {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), 'dg-gesture-events-'));
  const sessions = path.join(home, 'sessions');
  const worker = new Worker(new URL('../../src/workers/task-worker.js', import.meta.url), {
    workerData: { startedAt: Date.now() - 1000, waitRoots: [] },
  });
  // 退出前关闭采集线程，随后仅删除这次创建的日志。
  t.after(async () => {
    await worker.terminate();
    await fs.rm(home, { recursive:true, force:true });
  });
  await fs.mkdir(sessions);
  // 用和 Codex 日志一致的结构写入两个独立主对话。
  const line = (type, payload) => JSON.stringify({ timestamp:new Date().toISOString(), type, payload }) + '\n';
  const files = ['first', 'last'];
  for (const turn of files) {
    await fs.writeFile(path.join(sessions, turn + '.jsonl'), line('session_meta', { id:turn }) +
      line('event_msg', { type:'task_started', turn_id:turn }));
  }
  const messages = [];
  worker.on('message', message => messages.push(message));
  // 只等当前任务对应的批次，避免把其它线程的消息误当成完成。
  async function waitFor(predicate) {
    const signal = AbortSignal.timeout(6000);
    while (!messages.some(predicate)) await once(worker, 'message', { signal });
    return messages.find(predicate);
  }
  worker.postMessage({ type:'configure', instances:[{ id:'local', home }], interval:100, status:'tasks' });
  await waitFor(m => m.snapshot?.rows.length === 2);
  const results = [];
  for (const turn of files) {
    await fs.appendFile(path.join(sessions, turn + '.jsonl'), line('event_msg', { type:'task_complete', turn_id:turn }));
    worker.postMessage({ type:'reconcile' });
    const batch = await waitFor(m => m.tasks?.some(task => task.turn === turn));
    results.push(batch.tasks.find(task => task.turn === turn));
  }
  assert.deepEqual(results.map(task => !!task.workComplete), [false, true]);
  assert.deepEqual(messages.filter(m => m.snapshot).map(m => m.snapshot.rows.length), [2, 1, 0]);
  // 留出真实队列的提醒间隔。若新轮次先到，原来的两条完成提醒保留，只取消旧庆祝。
  t.mock.timers.enable({ apis:['Date', 'setTimeout'], now:Date.now() });
  for (const restart of [false, true]) {
    const monitor = new Monitor(home, { testMode:true });
    monitor.instances = [{ id:'local', name:'临时实例' }];
    monitor.settings = gestures;
    const notices = [];
    monitor.on('notice', notice => notices.push(notice.expression));
    for (const task of results) monitor.receiveTaskEvents([task]);
    assert.deepEqual(notices, [null]);
    if (restart) monitor.receiveTaskEvents([], [{ home:'local', source:'主任务', thread:'first',
      turn:'next', start:true, time:Date.now() }]);
    t.mock.timers.tick(2000);
    assert.deepEqual(notices, [null, restart ? null : 'celebrate']);
  }
});

// 生成三端实际清单，防止源码能加载但发行包漏掉手臂贴图或手势模块。
test('三端运行清单均包含独立双臂和四种手势画笔', async () => {
  for (const extension of [null, '', '.exe']) {
    const files = new Set(await releaseFiles(root,extension));
    for (const side of ['left', 'right'])
      assert.ok(files.has(path.join('assets','characters','dragon-gear','outfits','arm-'+side+'.png')));
    for (const name of ['work', 'arms', 'paint', 'typing'])
      assert.ok(files.has(path.join('src','renderer','dragon-'+name+'.js')));
    assert.ok(files.has(path.join('src','shared','work-actions.js')));
  }
});

// 无界面回归，冷却归零不能打断刚由自然眨眼触发的表情。
test('思考等眼区空闲再重新开始，实际读文件仍可立即呈现', () => {
  const cycle = new StatusCycle(0, () => 0);
  const task = { turns: [{id: 1, since: 0}], level: 0 };
  const s = normalizeSettings();
  assert.equal(cycle.tick(3000,task,s).pose.name,'think');
  assert.equal(cycle.tick(11000,task,s).pose,null);
  assert.equal(cycle.tick(16000,task,s,false,false,true).pose,null);
  assert.equal(cycle.tick(16400,task,s).pose.name,'think');
  const tool = {id: 1, time: 16500, turn: 1, actions: ['read']};
  assert.equal(cycle.tick(16500,{...task, tool},s,false,false,true).pose.name,'read');
});
