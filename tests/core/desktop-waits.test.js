import assert from 'node:assert/strict';
import { once } from 'node:events';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { DesktopWaitReader, waitResolutions, desktopWait, desktopLogRoots } from '../../src/core/desktop-waits.js';
import { normalizeSettings } from '../../src/core/settings.js';
import { Monitor } from '../../src/main/monitor.js';

const thread = '11111111-1111-7111-8111-111111111111';
const turn = '22222222-2222-7222-8222-222222222222';
const request = 'call_a';
const card = { home: 'one', name: '整理项目', event: 'question', thread, turn, request };
const done = { home: 'one', source: '主任务', thread, turn, status: 'complete', terminal: true };

// 按真实本机通知的数组和嵌套 JSON 格式构造多题卡，完全使用虚构标识。
function question(time, call = request, index = 0, host = 'local') {
  const item = JSON.stringify(['request_user_input_async', call, index]);
  const id = JSON.stringify(['profile', 'user', host, thread, turn, item]);
  return new Date(time).toISOString() + ' info [notifications-service] [desktop-notifications] forward show kind=question notificationId=async-question-' + id;
}

// 只有具备唯一请求编号的真实派发阶段可触发直接提醒。
function direct(time, kind = 'permission', id = '42') {
  return new Date(time).toISOString() + ' info [electron-message-handler] [desktop-notifications] show notification ' +
    `conversationId=${thread} kind=${kind} rendererWindowFocused=false requestId=${id}`;
}

// 回答消息含有用户正文，传给主进程的内容必须只有处理时间和卡片标识。
function answer(time, call = request) {
  const field = { questionItemId: JSON.stringify(['request_user_input_async', call, 0]), answer: '不可转发的私密内容' };
  const text = `<send_user_message_question_reply>\n${JSON.stringify([field])}\n</send_user_message_question_reply>`;
  return JSON.stringify({ type: 'response_item', timestamp: new Date(time).toISOString(),
    payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text }] } });
}

// 状态库同时提供首条消息和名称，禁止回退到首条私密消息。
async function fixture(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'dg-waits-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const logs = path.join(root, 'test-desktop-logs');
  const home = path.join(root, 'home');
  await fs.mkdir(logs);
  await fs.mkdir(path.join(home, 'sessions'), { recursive: true });
  const store = path.join(home, 'state_5.sqlite');
  const db = new DatabaseSync(store);
  db.exec("CREATE TABLE threads(id TEXT, name TEXT, title TEXT, source TEXT, thread_source TEXT, archived INTEGER, attached_thread_parent_id TEXT, agent_role TEXT)");
  db.prepare("INSERT INTO threads VALUES(?, '整理项目', '不可转发的私密内容', 'vscode', 'user', 0, NULL, NULL)").run(thread);
  db.close();
  return { root, logs, home, store, file: path.join(logs, 'codex-desktop-fixture.log'), sources: [{ id: 'one', home }] };
}

// 验证各平台目录可独立注入，非桌面工具和通知的第二阶段不能误报。
test('只识别明确的本机等待通知，跳过未知编号、远程会话和消息引用', () => {
  const now = Date.now();
  assert.equal(desktopWait(direct(now)).event, 'approval');
  assert.equal(desktopWait(direct(now, 'question')).event, 'question');
  for (const line of [direct(now, 'question', 'undefined'), direct(now, 'permission', 'null'), direct(now, 'turn-complete'),
    direct(now).replace('show notification', 'suppressed notification'), question(now, request, 0, 'remote'),
    question(now).replace('forward show', 'show notification actionCount=0'), question(now).slice(0, -1),
    '命令行进程输出 ' + direct(now), '{"name":"exec_command","sandbox_permissions":"require_escalated"}'])
    assert.equal(desktopWait(line), undefined);
  assert.equal(desktopWait(question(now)).request, desktopWait(question(now, request, 3)).request);
  assert.equal(desktopWait(question(now).replace('forward show kind=question', 'notification click open')), undefined);
  assert.equal(waitResolutions(Buffer.from(answer(now)))[0].request, request);
  assert.deepEqual(waitResolutions(Buffer.from(answer(now).replace('"user"', '"assistant"'))), []);
  assert.deepEqual(desktopLogRoots('win32', {}), []);
  assert.equal(desktopLogRoots('win32', { LOCALAPPDATA: 'local' })[0], path.join('local', 'Codex', 'Logs'));
  assert.ok(desktopLogRoots('darwin', {}, 'user')[0].endsWith('com.openai.codex'));
  assert.ok(desktopLogRoots('linux', { XDG_CONFIG_HOME: 'config' }).every(dir => dir.startsWith('config')));
});

// 独立模拟商店版 Windows 桌面端，只有包目录下存在当天的通知日志。
test('Windows 商店版提问和审批从 LocalCache 进入等待列表', async t => {
  const { root, sources } = await fixture(t);
  const now = Date.now();
  const logs = path.join(root, 'Packages', 'OpenAI.Codex_2p2nqsd0c76g0', 'LocalCache', 'Local', 'Codex', 'Logs',
    ...new Date(now).toISOString().slice(0, 10).split('-'));
  await fs.mkdir(logs, { recursive: true });
  await fs.writeFile(path.join(logs, 'codex-desktop-fixture.log'), question(now) + '\r\n' + direct(now) + '\r\n');
  const reader = new DesktopWaitReader(now - 1000, desktopLogRoots('win32', { LOCALAPPDATA: root }));
  assert.deepEqual((await reader.scan(sources, now)).map(wait => wait.event), ['question', 'approval']);
  assert.deepEqual(await reader.scan(sources, now), []);
});

// 真文件追加、截断、跨日与多实例均走相同扫描器，启动前和超过有效期的行不得补发。
test('桌面日志保留半行、跟踪轮转并只向唯一匹配的主对话派送', async (t) => {
  const { file, sources, home, logs, store } = await fixture(t);
  const now = Date.now();
  const reader = new DesktopWaitReader(now - 1000, [logs]);
  await fs.writeFile(file, direct(now - 1200) + '\n' + question(now).slice(0, -8));
  assert.deepEqual(await reader.scan(sources, now), []);
  await fs.appendFile(file, question(now).slice(-8) + '\n');
  assert.deepEqual(await reader.scan(sources, now), [{ ...card, time: now }]);
  assert.deepEqual(await reader.scan(sources, now), []);
  await fs.writeFile(file, direct(now) + '\n');
  assert.equal((await reader.scan(sources, now))[0].event, 'approval');
  const day = path.join(logs, ...new Date(now - 86400000).toISOString().slice(0, 10).split('-'));
  await fs.mkdir(day, { recursive: true });
  await fs.rename(file, path.join(day, 'codex-desktop-midnight.log'));
  await fs.writeFile(file, direct(now - 90000) + '\n');
  assert.equal((await reader.scan(sources, now)).length, 1);
  const other = path.join(home, '..', 'other');
  await fs.mkdir(other);
  await fs.copyFile(store, path.join(other, 'state_5.sqlite'));
  await fs.appendFile(file, direct(now) + '\n');
  assert.deepEqual(await reader.scan([...sources, { id: 'two', home: other }], now), []);
  for (const condition of ["source='cli'", "thread_source='subagent'", 'archived=1', "attached_thread_parent_id='other'", "name=''"]) {
    const db = new DatabaseSync(store);
    db.exec("UPDATE threads SET source='vscode', thread_source='user', archived=0, attached_thread_parent_id=NULL, name='整理项目'");
    db.exec('UPDATE threads SET ' + condition);
    db.close();
    await fs.appendFile(file, direct(now) + '\n');
    assert.deepEqual(await reader.scan(sources, now), []);
  }
});

// 固定时钟验证去重、等待时长、声音与任务完成互不干扰。
test('信封即时计数并跨过旧气泡和日志超时，同卡多题只响一次，静音不会挤占完成提示', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.parse('2026-01-01T12:00:00Z') });
  const monitor = new Monitor(os.tmpdir(), { testMode: true });
  monitor.instances = [{ id: 'one', name: '实例一' }];
  monitor.settings = normalizeSettings({ timezone: 'UTC' });
  const notices = [], sounds = [], counts = [];
  monitor.on('notice', notice => notices.push(notice));
  monitor.on('wait-sound', (home, event) => sounds.push([home, event]));
  monitor.on('waits-changed', () => counts.push(monitor.pendingWaits.size));
  // 同一批的结果按卡片而非题号或轮次去重。打开列表无需等声音播完。
  const send = (...items) => monitor.receiveTaskEvents([], [], items.map(item => ({ time: Date.now(), ...card, ...item })));
  send({}, {}, { request: 'call_b' }, { request: 'call_c' });
  assert.deepEqual(counts, [3]);
  assert.deepEqual([notices, sounds, monitor.mainTaskNotices], [[], [], []]);
  t.mock.timers.tick(180000);
  send({}, { request: 'call_b', resolved: true });
  assert.deepEqual(counts, [3, 2]);
  assert.deepEqual([...monitor.pendingWaits.values()].map(wait => wait.request), [request, 'call_c']);
  monitor.settings.questionSound = true;
  send({ request: 'call_d' }, { request: 'call_d' }, { request: 'call_e' });
  assert.deepEqual(sounds, [['one', 'question']]);
  assert.equal(monitor.pendingWaits.size, 4);
  monitor.dismissWait([...monitor.pendingWaits.keys()].at(-1));
  send({ request: 'call_e' });
  t.mock.timers.tick(2000);
  assert.equal(sounds.length, 1);
  assert.equal(monitor.pendingWaits.size, 3);
  send({ event: 'approval', request: '42' });
  assert.equal(sounds.length, 1);
  monitor.settings.approvalSound = true;
  send({ event: 'approval', request: '43' });
  assert.deepEqual(sounds.at(-1), ['one', 'approval']);
  send({ request: 'queued' });
  monitor.receiveTaskEvents([{ ...done, time: Date.now() }]);
  send({ request: 'replayed' });
  t.mock.timers.tick(4000);
  assert.deepEqual(notices.map(n => n.event), ['complete']);
  assert.equal(sounds.length, 2);
  assert.equal(monitor.pendingWaits.size, 0);
  assert.equal(notices.at(-1).system, true);
  monitor.settings.quietStart = '11:00';
  monitor.settings.quietEnd = '13:00';
  send({ turn: 'next', request: 'quiet' });
  monitor.settings.quietEnd = '';
  send({ turn: 'next', request: 'quiet' }, { turn: 'next', request: 'old', time: Date.now() - 70000 });
  t.mock.timers.tick(3000);
  assert.equal(monitor.pendingWaits.size, 0);
  monitor.settings.soundEnabled = false;
  send({ turn: 'next', request: 'fresh' });
  assert.equal(monitor.pendingWaits.size, 1);
  assert.equal(sounds.length, 2);
});

// 相同编号不能串实例、串类型或串对话，迟到的完成不能删除新轮待办。
test('待办按实例、会话和卡片分开撤销，操作完成只接受明确对应的请求编号', () => {
  const monitor = new Monitor(os.tmpdir(), { testMode: true });
  monitor.settings = normalizeSettings();
  monitor.instances = [{ id: 'one' }, { id: 'two' }];
  const time = Date.now();
  const wait = { ...card, time };
  const approval = { ...wait, event: 'approval', turn: undefined };
  monitor.receiveTaskEvents([], [], [wait, { ...wait, home: 'two' }, { ...wait, thread: 'other' }, approval,
    { ...wait, resolved: true }]);
  assert.equal(monitor.pendingWaits.size, 3);
  const item = { type:'CommandExecution', id:request, status:'completed', aggregated_output:'不可转发' };
  // 操作只有在编号、来源和终态都匹配时才传递给监控器。
  const finish = (changes, source = thread) => waitResolutions(Buffer.from(JSON.stringify({
    type:'event_msg', timestamp:new Date(time + 1), payload:{ type:'item_completed', thread_id:source, item:{ ...item, ...changes } },
  })), thread, new Set([request]));
  for (const entry of [finish({id:'other'}), finish({status:'working'}), finish({type:'other'}), finish({},'other')])
    assert.deepEqual(entry, []);
  const [result] = finish({});
  assert.doesNotMatch(JSON.stringify(result), /不可转发/);
  monitor.receiveTaskEvents([], [], [{ ...result, home:'one', thread, resolved:true }]);
  assert.equal(monitor.pendingWaits.size, 2);
  monitor.receiveTaskEvents([], [{ ...done, home:'two', start:true, turn:'new', time:time+1 }]);
  assert.deepEqual([...monitor.pendingWaits.values()].map(wait => wait.thread), ['other']);
  monitor.receiveWaitEvents([], [], new Set(['two']));
  assert.equal(monitor.pendingWaits.size, 0);
});

// 从真实 Worker 读入桌面日志与会话日志，回答后即使任务还在执行也要立即撤销等待。
test('任务线程关联桌面通知和真实格式答复，不能泄漏正文或把受理回执当作回答', async (t) => {
  const { root, file, home, sources } = await fixture(t);
  const monitor = new Monitor(root, { testMode: true });
  monitor.instances = sources;
  monitor.settings = normalizeSettings({ taskCheckSeconds: 60, statusThink: true });
  // 两张提问卡和一张授权卡共用一轮，状态快照应与信封同步，全部解除才恢复。
  const activeCounts = [];
  monitor.on('status-activity', snapshot => activeCounts.push(snapshot?.rows.length));
  const now = Date.now();
  monitor.taskStartedAt = now - 2000;
  const session = path.join(home, 'sessions', 'demo.jsonl');
  const initial = [
    { type: 'session_meta', payload: { source: 'vscode', id: thread } },
    { type: 'event_msg', payload: { type: 'task_started', turn_id: turn } },
    { type: 'response_item', payload: { type: 'function_call_output', call_id: request, output: '{"accepted":true}' } },
  ];
  await fs.writeFile(session, initial.map(row => JSON.stringify({ timestamp: new Date(now - 500), ...row }) + '\n').join(''));
  await fs.writeFile(file, [question(now), question(now, request, 1), question(now, 'call_b'), direct(now)].join('\n') + '\n');
  const signal = AbortSignal.timeout(8000);
  const opened = once(monitor, 'waits-changed', { signal });
  monitor.startTaskWorker();
  try {
    await opened;
    assert.deepEqual(activeCounts, [0]);
    assert.deepEqual([...monitor.pendingWaits.values()].map(wait => wait.name), ['整理项目', '整理项目', '整理项目']);
    assert.equal(monitor.mainTaskNotices.length, 0);
    const closed = once(monitor, 'waits-changed', { signal });
    const scanned = once(monitor.taskWorker, 'message', { signal });
    // 其它命令先完成不能清空审批或泄漏命令结果。
    const completed = id => JSON.stringify({ timestamp:new Date(), type:'event_msg', payload:{ type:'item_completed',
      thread_id:thread, item:{ id, type:'CommandExecution', status:'completed', aggregated_output:'不可转发' } } });
    await fs.appendFile(session, [completed('unrelated'), answer(Date.now()), answer(Date.now(), 'call_b')].join('\n') + '\n');
    monitor.reconcileTaskLogs();
    await closed;
    assert.deepEqual(activeCounts, [0]);
    assert.deepEqual([...monitor.pendingWaits.values()].map(wait => wait.event), ['approval']);
    assert.doesNotMatch(JSON.stringify(await scanned), /不可转发|unrelated/);
    const approved = once(monitor, 'waits-changed', { signal });
    await fs.appendFile(session, completed('42') + '\n');
    monitor.reconcileTaskLogs();
    await approved;
    assert.deepEqual(activeCounts, [0, 1]);
    assert.equal(monitor.pendingWaits.size, 0);
    assert.equal(monitor.mainTaskNotices.length, 0);

    // 手动移除只影响信封。即使主进程不再订阅这张卡，表情也要等到对应操作真正结束。
    const reopened = once(monitor, 'waits-changed', { signal });
    await fs.appendFile(file, direct(Date.now(), 'permission', 'next') + '\n');
    monitor.reconcileTaskLogs();
    await reopened;
    monitor.dismissWait([...monitor.pendingWaits.keys()][0]);
    assert.deepEqual(activeCounts, [0, 1, 0]);
    assert.equal(monitor.pendingWaits.size, 0);

    // 同批附一条无关答复作为扫描结束的标记，避免依靠固定延时判断是否恢复。
    const processed = once(monitor.taskWorker, 'message', { signal });
    await fs.appendFile(session, [completed('next'), answer(Date.now(), 'other')].join('\n') + '\n');
    monitor.reconcileTaskLogs();
    const [message] = await processed;
    assert.doesNotMatch(JSON.stringify(message), /不可转发/);
    assert.deepEqual(activeCounts, [0, 1, 0, 1]);
    assert.equal(monitor.pendingWaits.size, 0);
  } finally {
    await monitor.stop();
  }
});

// 在内存中切换插件角色与龙娘，验证重建采集状态后仍按当前卡片暂停，且不补播旧动作。
test('等待提问和审批时从角色包切回龙娘，后台调用不能提前唤醒表情', async t => {
  const { root, file, home, sources } = await fixture(t);
  const monitor = new Monitor(root, { testMode: true });
  t.after(() => monitor.stop());
  monitor.instances = sources;
  const settings = normalizeSettings({ statusCommand: true, taskCheckSeconds: 60 });
  monitor.settings = { ...settings, characterId: 'official.dafeiyu' };
  const session = path.join(home, 'sessions', 'switch.jsonl');
  const now = Date.now();
  monitor.taskStartedAt = now - 3000;
  // 仅使用虚构的对话、审批和命令名称，不执行日志内容。
  const line = (type, payload, time = Date.now()) => JSON.stringify({ timestamp: new Date(time), type, payload });
  await fs.writeFile(session, [line('session_meta', { source: 'vscode', id: thread }, now - 1000),
    line('event_msg', { type: 'task_started', turn_id: turn }, now - 500)].join('\n') + '\n');
  await fs.writeFile(file, [question(now), direct(now)].join('\n') + '\n');
  const signal = AbortSignal.timeout(8000);
  const opened = once(monitor, 'waits-changed', { signal });
  monitor.startTaskWorker();
  await opened;
  assert.equal(monitor.pendingWaits.size, 2);
  const snapshots = [];
  monitor.on('status-activity', snapshot => snapshots.push(snapshot));
  monitor.settings = settings;
  monitor.configureTaskWorker();
  // 在同一轮中模拟后台命令和一次真实答复，通过信封事件确认该批已经扫描。
  const answered = once(monitor, 'waits-changed', { signal });
  await fs.appendFile(session, [line('response_item', { type: 'custom_tool_call', name: 'exec',
    input: 'await tools.exec_command({cmd:"test"})' }), answer(Date.now())].join('\n') + '\n');
  monitor.reconcileTaskLogs();
  await answered;
  assert.equal(monitor.pendingWaits.size, 1);
  assert.deepEqual(snapshots.at(-1)?.rows, []);
  const approved = once(monitor, 'waits-changed', { signal });
  await fs.appendFile(session, line('event_msg', { type: 'item_completed', thread_id: thread,
    item: { type: 'CommandExecution', status: 'completed', id: '42' } }) + '\n');
  monitor.reconcileTaskLogs();
  await approved;
  assert.equal(snapshots.at(-1).rows.length, 1);
  assert.equal(snapshots.at(-1).rows[0].started, false);
  assert.equal(snapshots.at(-1).rows[0].tool, null);
});
