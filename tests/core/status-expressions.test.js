import test from 'node:test';
import assert from 'node:assert/strict';
import { Worker } from 'node:worker_threads';
import { once } from 'node:events';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { releaseFiles } from '../../scripts/release/release-payload.mjs';
import { normalizeSettings } from '../../src/core/settings.js';
import { Monitor } from '../../src/main/monitor.js';
import { StatusActivity, SpawnActivity, petStatus } from '../../src/core/status-activity.js';
import { ToolActivity, predictActions, confirmedAction } from '../../src/core/status-tools.js';
import { activityMode, basicExpressionEnabled, enabledToolActions, coversNaturalBlink, masksQuotaShade, quotaDarkness, shadeEnabled, statusEnabled, statusQuota, loadLevel, STATUS_DEFAULTS } from '../../src/shared/status-expressions.js';
import { StatusCycle } from '../../src/shared/status-cycle.js';
import { statusClosure } from '../../src/renderer/status-art.js';

const settings = normalizeSettings(Object.fromEntries(Object.keys(STATUS_DEFAULTS).map(key=>[key,true])));
const work = { level: 0, turns: [{ id:1, since:0, output:30 }] };
const empty = { level: 0, turns: [] };
const busy = { ...work, level:2, quota:{remaining:5} };

// 无界面用例通过显式关闭其余动作，单独检验各项采集边界。
const noneEnabled = Object.fromEntries(Object.keys(STATUS_DEFAULTS).map(key => [key, false]));
test('跨会话优先级默认关闭，独立保存，不会单独开启任务采集',()=>{
  assert.equal(normalizeSettings().statusSessionPriority,false);
  const enabled=normalizeSettings({...noneEnabled,statusSessionPriority:true,statusCooldown:false});
  assert.equal(normalizeSettings(enabled).statusSessionPriority,true);
  assert.equal(activityMode(enabled),false);
});

test('多个会话同批调用的选择独立于冷却，保留获选任务且不追播落选动作',()=>{
  const homes=new Set(['a']);
  const first={home:'a',thread:'A',turn:'turn-a',activity:true,time:10,actions:['computer']};
  const second={...first,thread:'B',turn:'turn-b',time:20,actions:['command']};
  for(const statusCooldown of [true,false]){
    const tracker=new StatusActivity(),cycle=new StatusCycle(0);
    const opts={...settings,statusWink:false,statusSessionPriority:true,statusCooldown};
    const data=tracker.update([second,first],homes,25);
    const latest=petStatus(data,{id:'a'},true,25,{...opts,statusSessionPriority:false});
    const preferred=petStatus(data,{id:'a'},true,25,opts);
    assert.equal(latest.level,1);
    assert.equal(preferred.level,1);
    assert.equal(cycle.toolChoice(25,latest,opts),'command');
    assert.equal(cycle.canInterruptIdle(25,preferred,opts),true);
    const pose=cycle.tick(25,preferred,opts).pose;
    assert.equal(pose.name,'computer');
    assert.equal(pose.turn,data.rows[0].id);
    assert.equal(cycle.toolChoice(26,latest,opts),undefined);
    const end=tracker.update([{...first,terminal:true,time:30}],homes,30);
    assert.equal(cycle.tick(30,petStatus(end,{id:'a'},true,30,opts),opts).pose,null);
    const next=tracker.update([{...second,time:40}],homes,40);
    const later=petStatus(next,{id:'a'},true,40,opts);
    assert.equal(cycle.toolChoice(40,later,opts),'command');
    assert.equal(cycle.tick(40,later,opts).pose?.name,statusCooldown?undefined:'command');
  }
});

test('跨会话只比较新批次，同级取最新，禁用项按实际候选回退，不越过实例边界',()=>{
  const homes=new Set(['a','b']),tracker=new StatusActivity();
  const a={home:'a',thread:'A',turn:'1',activity:true};
  const b={home:'b',thread:'B',turn:'2',activity:true};
  const opts={...settings,statusSessionPriority:true,statusSkill:false};
  // 在同一时刻按实例及分项开关选出可播放的工具。
  const choose=(snapshot,overrides={},separate=false)=>new StatusCycle(0).toolChoice(100,
    petStatus(snapshot,{id:'a'},separate,100,{...opts,...overrides}),{...opts,...overrides});
  const skill=tracker.update([{...a,time:1,actions:['skill','read','command']},
    {...b,time:2,actions:['write']}],homes,2);
  assert.equal(choose(skill),'write');
  assert.equal(choose(skill,{statusSkill:true}),'skill');
  assert.equal(choose(skill,{},true),'read');
  const older=tracker.update([{...b,time:5,actions:['paint']}],homes,5);
  assert.equal(choose(older),'paint');
  const fresh=tracker.update([{...a,time:10,actions:['command']}],homes,10);
  assert.equal(choose(fresh),'command');
  const mixed=tracker.update([{...a,time:15,actions:['computer']},{...a,time:20,actions:['command']},
    {...b,time:25,actions:['search']}],homes,25);
  assert.equal(choose(mixed),'computer');
  assert.equal(choose(mixed,{statusCooldown:false}),'search');
  assert.equal(choose(mixed,{statusComputer:false}),'search');
});

// 默认动作不覆盖用户已保存的开关。

test('常用工作动作默认开启，禁用原表情、换角色或自定义图片都不接管', () => {
  assert.equal(statusEnabled(normalizeSettings()),true);
  const fresh = normalizeSettings();
  assert.deepEqual(Object.keys(STATUS_DEFAULTS).filter(key => fresh[key]).sort(),
    ['statusWink','statusThink','statusSearch','statusCommand','statusRead','statusWrite','statusPaint','statusComputer'].sort());
  assert.equal(statusEnabled(normalizeSettings(noneEnabled)),false);
  for (const key of ['statusTap','statusSuccess','statusFailure']) {
    assert.equal(normalizeSettings()[key],true);
    assert.equal(normalizeSettings({[key]:false})[key],false);
  }
  assert.equal(Object.keys(STATUS_DEFAULTS).length,14);
  assert.equal(normalizeSettings().statusWink,true);
  assert.equal(statusEnabled(normalizeSettings({ ...noneEnabled, statusSleep:true })),false);
  assert.equal(statusEnabled(normalizeSettings({ statusSleep:true, expressionsEnabled:false })),false);
  assert.ok(statusEnabled(settings));
  for (const change of [{characterId:'kanna'},{characterAsset:'custom.png'},{expressionsEnabled:false}])
    assert.equal(statusEnabled({...settings,...change}),false);
  for (const key of Object.keys(STATUS_DEFAULTS)) assert.equal(normalizeSettings({ [key]: false })[key], false);
});

// 只关闭表情时仍应发送气泡和声音事件。
test('关闭完成或失败表情不取消任务通知和原音效类型', t => {
  t.mock.timers.enable({apis:['Date','setTimeout']});
  const m = new Monitor(os.tmpdir(), {testMode:true});
  m.instances = [{id:'test',name:'测试'}];
  const records=[];
  m.on('notice',n=>records.push([n.event,n.dialogueKind,n.expression]));
  for(const disabled of [false,true]){
    m.settings=normalizeSettings({statusSuccess:!disabled,statusFailure:!disabled});
    for(const status of ['complete','error']){
      m.receiveTaskEvents([{home:'test',thread:'t',turn:status+disabled,source:'主任务',status}]);
      t.mock.timers.tick(2000);
    }
  }
  assert.deepEqual(records,[['complete','complete','happy'],['error','error','sad'],
    ['complete','complete',null],['error','error',null]]);
});

// 使用真实周窗口判断，不从五小时窗口推算。
test('其余内置角色沿用基础开关，角色包和自定义图不受龙娘专属动作影响',t=>{
  t.mock.timers.enable({apis:['Date','setTimeout']});
  const m = new Monitor(os.tmpdir(), {testMode:true});
  m.instances=[{id:'test',name:'测试'}];
  const records=[];
  m.on('notice',n=>records.push(n.expression));
  for(const id of ['maro','kanna','kokkoro','example.pixel-bot','custom']){
    m.settings={...normalizeSettings(),characterId:id==='custom'?'dragon':id,
      characterAsset:id==='custom'?'custom.png':'',statusSuccess:false,statusFailure:false,statusStopped:true};
    for(const status of ['complete','error','cancelled']){
      m.receiveTaskEvents([{home:'test',thread:id,turn:status+id,source:'主任务',status,interrupted:status==='cancelled'}]);
      t.mock.timers.tick(2000);
    }
    // 其余内置角色保留原有三个独立分项，导入角色使用包自身反馈。
    assert.deepEqual(records.splice(0), ['custom','example.pixel-bot'].includes(id)
      ? ['happy','sad',null] : [null,null,null],id);
  }
});

test('各套餐只读取 Codex 周额度，失效与缺项不当作耗尽', () => {
  const instance = { account:{planType:'plus'}, quota:{buckets:[
    {id:'extra',windows:[{minutes:300,remaining:4}]},
    {id:'codex',windows:[{minutes:300,remaining:43,resetsAt:9000},{minutes:10080,remaining:6,resetsAt:8000}]}
  ]} };
  for(const planType of ['plus','pro','prolite','promax','free','team','unknown',undefined])
    assert.deepEqual(statusQuota({...instance,account:{planType}},1000),{remaining:6,expires:8000});
  for(const v of [{stale:true},{quotaUnavailable:true},{account:{type:'apiKey'}}])
    assert.equal(statusQuota({...instance,...v},1000),null);
  instance.quota.buckets[1].windows[0].remaining=0;
  assert.equal(statusQuota(instance,1000).remaining,6);
  instance.quota.buckets[1].windows[1].remaining=0;
  assert.deepEqual(statusQuota(instance,1000),{remaining:0,expires:8000});
  assert.equal(statusQuota(instance,8000),null);
  instance.quota.buckets[1].windows.pop();
  assert.equal(statusQuota(instance,1000),null);
});

// 分别核对并行数和非缓存用量的负载阈值。
test('四轮并行或多次增量可触发高强度，单次巨量上下文只能冒汗', () => {
  assert.deepEqual([0,1,2,3,4].map(n=>loadLevel(n,[])),[0,0,1,1,2]);
  assert.equal(loadLevel(1,[{amount:7999}]),0);
  assert.equal(loadLevel(1,[{amount:8000}]),1);
  assert.equal(loadLevel(1,[{amount:700353}]),1);
  assert.equal(loadLevel(1,[{amount:50000},{amount:7999}]),1);
  assert.equal(loadLevel(1,[{amount:50000},{amount:8000}]),2);
  assert.equal(loadLevel(1,[{amount:12000},{amount:7999}]),1);
  assert.equal(loadLevel(1,[{amount:12000},{amount:8000}]),2);
  assert.equal(loadLevel(0,[{amount:12000},{amount:8000}]),0);
});

test('按最近六十秒的非缓存增量分档，等待期间不把历史用量当成活跃任务', () => {
  const tracker = new StatusActivity(), homes = new Set(['a']);
  const turn = {home:'a',thread:'main',turn:'one'};
  // 将同一批次的测试记录交给状态汇总器。
  const batch = events => events.map(e=>({...turn,...e}));
  // 读取该批次的并行负载档位。
  const level = snapshot => petStatus(snapshot,{id:'a'},true).level;
  const usage = {input:22000,cached:16000,output:2000};
  const start = tracker.update(batch([{start:true,time:100},{activity:true,time:200,usage}]),homes,200);
  assert.equal(level(start),1);
  assert.equal(level(tracker.update(batch([{event:'question',time:300}]),homes,300)),0);
  assert.equal(level(tracker.update(batch([{event:'question',time:400,resolved:true}]),homes,400)),1);
  const high = tracker.update(batch([{activity:true,time:60199,usage:{...usage,output:14000}}]),homes,60199);
  assert.equal(level(high),2);
  assert.equal(level(tracker.update([],homes,60200)),1);
  assert.equal(level(tracker.update([],homes,120199)),0);
});

test('按实例去重、扣缓存、处理暂停与恢复、过滤子代理和过期计数', () => {
  const tracker = new StatusActivity(), homes = new Set(['a','b']);
  const a={home:'a',thread:'secretA',turn:'one',time:1000}, b={...a,home:'b'};
  const usage={...a,activity:true,usage:{input:20000,cached:16000,output:1000},time:1100};
  const snap=tracker.update([{...a,start:true},{...a,start:true},{...b,start:true},
    {...a,thread:'sub',source:'子代理',start:true},usage,usage],homes,1200);
  assert.equal(snap.rows.length,2);
  assert.deepEqual(snap.samples.map(s=>s.amount),[5000]);
  assert.equal(petStatus(snap,{id:'a'},true).level,0);
  assert.equal(petStatus(snap,{id:'a'},false).level,1);
  assert.ok(!JSON.stringify(snap).includes('secretA'));
  assert.equal(tracker.update([{...a,event:'approval',time:1250}],homes,1300).rows.length,1);
  assert.equal(tracker.update([{...a,event:'approval',time:1400,resolved:true}],homes,1450).rows.length,2);
  assert.equal(tracker.update([{...a,terminal:true,time:1500}],homes,1500).rows.length,1);
  assert.equal(tracker.update([],homes,62000).samples.length,0);
  assert.equal(tracker.update([],homes,620000).rows.length,0);
});

test('同一主任务逐张解除提问和授权，等待期间的用量与工具不能提前唤醒', () => {
  const tracker = new StatusActivity(), homes = new Set(['a']);
  const turn = {home:'a',thread:'first',turn:'one'};
  let time=1000, snapshot;
  // 按到达顺序推进模拟时间，未更新时沿用最后一份匿名快照。
  function update(...events) {
    const batch=events.map(e=>({...turn,time:++time,...e}));
    snapshot=tracker.update(batch,homes,time) ?? snapshot;
    return petStatus(snapshot,{id:'a'},true,time);
  }
  const a={event:'question',request:'private-a'}, b={event:'question',request:'private-b'};
  const approval={event:'approval',request:'private-a'};
  assert.equal(update({start:true},{start:true,thread:'other'}).level,1);
  assert.equal(update(a,b,b,approval).turns.length,1);
  assert.equal(update({...a,resolved:true}).level,0);
  assert.equal(update({...a,resolved:true},{...b,request:'unknown',resolved:true}).turns.length,1);
  assert.equal(update({activity:true,usage:{input:80,cached:60,output:10}},
    {activity:true,actions:['command']},{activity:true,summon:true}).turns.length,1);
  assert.equal(update({...b,turn:'previous',resolved:true},{...approval,resolved:true}).turns.length,1);
  const resumed=update({...b,turn:undefined,resolved:true});
  assert.equal(resumed.turns.length,2);
  assert.equal(resumed.turns[0].started,false);
  assert.equal(resumed.tool,null);
  assert.equal(resumed.summon,null);
  assert.equal(JSON.stringify(snapshot).includes('private-'),false);
});

test('同一张卡的迟到通知不重新暂停，换轮次后清空旧等待', () => {
  const tracker=new StatusActivity(), homes=new Set(['a']);
  const base={home:'a',thread:'thread',turn:'one'};
  const card={...base,event:'question',request:'q'};
  const snapshot=tracker.update([{...base,time:1,start:true},{...card,time:2,resolved:true},
    {...card,time:2}],homes,3);
  assert.equal(snapshot.rows.length,1);
  assert.equal(tracker.update([{...card,time:4,request:'next'}],homes,4).rows.length,0);
  const next=tracker.update([{...base,time:5,start:true,turn:'two'}],homes,5);
  assert.equal(next.rows[0].started,true);
});

// 审批桌面通知可能缺少轮次编号且和会话文件跨批抵达。
test('上一轮迟到的审批不能暂停新轮次，旧回执也不能清掉同编号的新审批', () => {
  const tracker = new StatusActivity(), homes = new Set(['a']);
  const base = { home: 'a', thread: 't' };
  const card = { ...base, event: 'approval', request: 'same' };
  tracker.update([{ ...base, turn: 'two', time: 100, start: true }], homes, 100);
  assert.equal(tracker.update([{ ...card, time: 80 }], homes, 110), null);
  assert.deepEqual(tracker.update([{ ...card, time: 120 }], homes, 120).rows, []);
  assert.equal(tracker.update([{ ...card, time: 90, resolved: true }], homes, 130), null);
  assert.equal(tracker.update([{ ...card, time: 105 }, { ...card, time: 110, resolved: true }], homes, 135), null);
  assert.equal(tracker.update([{ ...card, time: 140, resolved: true }], homes, 140).rows.length, 1);
  assert.equal(tracker.update([{ ...card, time: 125, resolved: true }, { ...card, time: 130 }], homes, 150), null);
});

// 长时间停在等待态时，不以普通任务的静默超时推断审批结果。
test('超出普通任务静默时限，仍需处理完所有等待卡片', () => {
  const tracker = new StatusActivity(), homes = new Set(['a']);
  const turn = {home:'a',thread:'thread',turn:'one'};
  const card = {...turn,event:'approval'};
  tracker.update([{...turn,time:1,start:true},{...card,time:2,request:'a'},
    {...card,time:3,request:'b'}],homes,3);
  tracker.update([],homes,601000);
  assert.equal(tracker.update([{...card,time:601001,request:'a',resolved:true},
    {...turn,time:601002,activity:true,actions:['command']}],homes,601002),null);
  const resumed = tracker.update([{...card,time:601003,request:'b',resolved:true}],homes,601003);
  assert.equal(resumed.rows.length,1);
  assert.equal(resumed.rows[0].tool,null);
  assert.equal(tracker.update([],homes,1202000).rows.length,0);
});

test('中途接入用首份快照建基线，旧轮次结束不会打断新任务', () => {
  const a=new StatusActivity(), h=new Set(['home']);
  const e={home:'home',thread:'t',turn:'now',time:5,activity:true,usage:{input:50000,cached:0,output:20}};
  const s=a.update([e,{...e,turn:'old',terminal:true,time:6}],h,10);
  assert.equal(s.rows.length,1);
  assert.equal(s.rows[0].started,false);
  assert.deepEqual(s.samples,[]);
});

// 同一批次先眨眼，再展示工具动作。
test('主任务开始只眨一次单眼，同批工具在眨眼结束后接手，等待恢复不重播', () => {
  const tracker = new StatusActivity(), homes = new Set(['a']);
  const start = { home:'a', thread:'t', turn:'first', source:'主任务', time:100, start:true };
  const tool = { ...start, start:false, activity:true, time:150, actions:['command'] };
  const data = petStatus(tracker.update([start,start,tool],homes,200),{id:'a'},true,200);
  const cycle = new StatusCycle(0);
  assert.equal(cycle.tick(200,data,settings).pose.name,'wink');
  assert.equal(cycle.tick(1799,data,settings).pose.start,200);
  assert.equal(cycle.tick(1800,data,settings).pose.name,'command');
  cycle.interrupt(1810,data.tool);
  assert.equal(cycle.tick(1820,data,settings).pose,null);
  const resume = tracker.update([{...start,start:false,time:1900,event:'approval',resolved:true}],homes,2000);
  assert.equal(resume.rows[0].started,false);
  const disabled = new StatusCycle(0);
  const plain = {...data,tool:null};
  assert.equal(disabled.tick(200,plain,{...settings,statusWink:false}).pose,null);
  assert.equal(disabled.tick(250,plain,settings).pose,null);
  const fresh = new StatusCycle(0);
  assert.equal(fresh.tick(5200,plain,{...settings,statusThink:false}).pose,null);
});

test('召唤只接受本轮主任务创建成功的回执，忽略失败、重放、追加任务和等待',()=>{
  assert.equal(activityMode(normalizeSettings({...noneEnabled,statusSummon:true})),'summon');
  assert.equal(activityMode(settings),'tools+summon');
  const log=new SpawnActivity();
  const call={type:'function_call',namespace:'collaboration',name:'spawn_agent',call_id:'one'};
  const done={type:'function_call_output',call_id:'one',output:'{"task_name":"example"}'};
  for(const name of ['followup_task','list_agents','send_message','wait_agent']) {
    assert.equal(log.read({...call,name},1),false);
    assert.equal(log.read(done,1),false);
  }
  for(const output of [JSON.stringify({ agent_id: 'x'.repeat(8200) }), 'bad','{}','{"error":"failed","task_name":"a"}','{"success":false,"task_name":"a"}']){
    log.read(call,1);
    assert.equal(log.read({...done,output},1),false);
  }
  log.read(call,1);
  assert.equal(log.read(done,2),false);
  assert.equal(log.read(done,1),true);
  assert.equal(log.read(done,1),false);
});

test('开工后召唤优先于工具和思考，汗珠独立叠加。连续创建合并，手动和中止可打断',()=>{
  const cycle=new StatusCycle(0,()=>0);
  const s={...busy,turns:[{id:1,started:true,since:100}],summon:{id:2,time:105,turn:1},
    tool:{id:3,time:106,turn:1,actions:['command']}};
  assert.equal(cycle.tick(200,s,settings).pose.name,'wink');
  assert.ok(cycle.protectsFeedback);
  const pose=cycle.tick(1800,{...s,summon:null},settings).pose;
  assert.equal(pose.name,'summon');
  const batch={...s,summon:{id:4,time:5000,turn:1},tool:{id:5,time:5000,turn:1,actions:['computer']}};
  assert.equal(cycle.tick(5000,batch,settings).pose,pose);
  const frame=cycle.tick(13799,busy,settings);
  assert.equal(frame.pose,pose);
  assert.equal(frame.sweat,13799);
  assert.equal(cycle.tick(13800,busy,settings).pose.name,'think');
  assert.equal(cycle.protectsFeedback,false);
  const later=new StatusCycle(0,()=>0);
  assert.equal(later.tick(4000,work,settings).pose.name,'think');
  assert.equal(later.tick(5000,{...work,tool:batch.tool},settings).pose.name,'computer');
  assert.equal(later.tick(5100,batch,settings).pose.name,'summon');
  later.interrupt(5200,batch.tool);
  assert.notEqual(later.tick(5300,batch,settings).pose?.name,'summon');
  later.stoppedAt=5400;
  assert.equal(later.tick(5500,{...batch,summon:{id:6,time:5480,turn:1}},settings).pose.name,'stopped');
  const off=new StatusCycle(0);
  assert.equal(off.tick(5100,batch,{...settings,statusSummon:false}).pose.name,'computer');
  assert.equal(off.tick(5200,batch,settings).pose.name,'computer');
  assert.equal(new StatusCycle(0).tick(5100,{...batch,turns:[]},settings).pose,null);
});

test('并行任务结束后，较早的工具快照不为当前动作续时，也不能抢回召唤', () => {
  const cycle = new StatusCycle(0);
  const older = { id: 2, turn: 1, time: 100, actions: ['command'] };
  const newer = { id: 4, turn: 3, time: 200, actions: ['command'] };
  const both = { ...work, turns: [...work.turns, { id: 3, since: 120 }] };
  cycle.tick(110, { ...work, tool: older }, settings);
  assert.equal(cycle.tick(220, { ...both, tool: newer }, settings).pose.end, 6220);
  assert.equal(cycle.tick(300, { ...both, tool: older }, settings).pose.end, 6220);
  const summon = { id: 5, turn: 3, time: 400 };
  assert.equal(cycle.tick(420, { ...both, summon }, settings).pose.name, 'summon');
  assert.equal(cycle.tick(500, { ...work, tool: older }, settings).pose, null);
  assert.equal(cycle.tick(600, { ...work, summon: { id: 3, turn: 1, time: 160 } }, settings).pose, null);
});

test('过期、跨轮、关闭和手动打断后的召唤不抢待机，等待中的开工反馈也不抢待机', () => {
  const cycle = new StatusCycle(0);
  const data = { ...work, summon: { id: 5, turn: 1, time: 100 } };
  assert.ok(cycle.hasNewFeedback(200, data, settings));
  assert.ok(!cycle.hasNewFeedback(5100, data, settings));
  assert.ok(!cycle.hasNewFeedback(200, { ...data, turns: [] }, settings));
  assert.ok(!cycle.hasNewFeedback(200, data, { ...settings, statusSummon: false }));
  assert.ok(!cycle.hasNewFeedback(200, { turns: [{ started: true, since: 90 }] }, settings, true));
  cycle.interrupt(250);
  assert.ok(!cycle.hasNewFeedback(300, data, settings));
  assert.equal(cycle.tick(300, data, settings).pose, null);
});

test('静态识别并行、重复及同会话辅助函数，忽略注释、字符串和未知分支', () => {
  const cache=new Map();
  const code='const note="tools.apply_patch()"; if(failed) await tools.web__run({}); await tools.exec_command({})';
  assert.deepEqual(predictActions(code,cache),['command']);
  assert.deepEqual(predictActions('await tools.exec_command({cmd:`echo ${name}`})',cache),['command']);
  assert.deepEqual(predictActions('const rx=/a/g; await tools.web__run({})',cache),['search']);
  assert.deepEqual(predictActions('await Promise.all([tools.exec_command(),tools.web__run(),tools.exec_command()])',cache),['command','search']);
  assert.deepEqual(predictActions('store("f","async () => tools.mcp__github__read()")',cache),[]);
  assert.deepEqual(predictActions('await eval(load("f"))()',cache),['read','command']);
  assert.deepEqual(predictActions('await eval(load("f"))()',new Map()),[]);
  assert.deepEqual(predictActions('await tools.image_gen__imagegen();await tools.view_image()',cache),['paint']);
  assert.deepEqual(predictActions('/* tools.web__run() */',cache),[]);
  assert.deepEqual(predictActions('this is not JS',cache),[]);
});

test('放大镜仅用于网页搜索，本地检索归为读文件', () => {
  assert.equal(confirmedAction({type:'CommandExecution',parsed_cmd:[{type:'search'}]}),'read');
  assert.equal(confirmedAction({type:'WebSearch'}),'search');
  assert.equal(confirmedAction({type:'Extension',kind:'web.search'}),'search');
  assert.equal(confirmedAction({type:'CommandExecution',parsed_cmd:{some:true}}),'command');
  assert.deepEqual(predictActions('await tools.mcp__cua_repl__js_reset()'),[]);
  assert.equal(confirmedAction({type:'McpToolCall',server:'git'}),'command');
  const tools=new ToolActivity();
  const js={type:'response_item',payload:{type:'function_call',namespace:'mcp__cua_repl',name:'js'}};
  assert.deepEqual(tools.read(js,10),['computer']);
  js.payload.name='js_reset';
  assert.deepEqual(tools.read(js,20),[]);
});

test('只开启网页搜索时，本地命令不显示也不抢占同批网页搜索的补播位置', () => {
  const tools=new ToolActivity(), enabled=new Set(['search']);
  // 构造本轮工具发起事件。
  const begin=input=>({type:'response_item',payload:{type:'custom_tool_call',name:'exec',input}});
  // 构造对应的完成回执。
  const end=item=>({type:'event_msg',payload:{type:'item_completed',started_at_ms:110,item}});
  const command={type:'CommandExecution',parsed_cmd:[{type:'search'}]};
  assert.deepEqual(tools.read(begin('await tools.exec_command({cmd:"rg needle ."})'),100,enabled),[]);
  assert.deepEqual(tools.read(end(command),200,enabled),[]);
  assert.deepEqual(tools.read(end({type:'WebSearch'}),300,enabled),['search']);
  assert.deepEqual(tools.read(end({type:'WebSearch'}),400,enabled),[]);
  assert.deepEqual(new ToolActivity().read(end(command),200,enabled),[]);
  assert.deepEqual(new ToolActivity().read(end(command),200),['read','command']);
  assert.deepEqual(tools.read(begin('await Promise.all([tools.exec_command(),tools.web__run()])'),500,enabled),['search']);
});

test('完成记录按开始时间归组，只给没有候选的调用补播一次，五秒后放弃', () => {
  const tools=new ToolActivity();
  // 构造带脚本输入的工具开始事件。
  const begin=input=>({type:'response_item',payload:{type:'custom_tool_call',name:'exec',input}});
  // 完成事件携带实际开始时刻。
  const end=started_at_ms=>({type:'event_msg',payload:{type:'item_completed',started_at_ms,item:{type:'CommandExecution'}}});
  tools.read(begin('await helper()'),100);
  tools.read(begin('await tools.web__run()'),200);
  assert.deepEqual(tools.read(end(180),500),['command']);
  assert.deepEqual(tools.read(end(180),550),[]);
  assert.deepEqual(tools.read(end(201),560),[]);
  tools.read(begin('await helper()'),1000);
  assert.deepEqual(tools.read(end(1200),7000),[]);
});

test('移除十分钟瞌睡计时，原开关不会激活任务线程或在空闲时自行播放', () => {
  const cycle=new StatusCycle(0);
  const legacy=normalizeSettings({...noneEnabled,statusSleep:true});
  assert.equal(activityMode(legacy),false);
  for(const time of [599999,600000,1200000,86400000])
    assert.equal(cycle.tick(time,empty,settings).pose,null);
});

// 用可重复的抽样结果验证每轮独立选择姿势。
test('思考开始时只选一次姿势，下一轮可以切换睁眼与闭眼', () => {
  for (const first of [.24,.25]) {
    const draws=[first,.49-first];
    const cycle=new StatusCycle(0,()=>draws.shift());
    const closed=first<.25;
    for (const time of [3000,4000,10999]) {
      const {pose}=cycle.tick(time,work,settings);
      assert.equal(pose.closed,closed);
      assert.equal(statusClosure(pose,time)>0,closed && time>3000);
    }
    assert.equal(cycle.tick(11000,work,settings).pose,null);
    assert.equal(cycle.tick(28000,work,settings).pose.closed,!closed);
    assert.equal(draws.length,0);
  }
});

// 仅同一轮思考后的新输出可以触发灵感。
test('灵感只取转圈结束后同一轮首次新增输出，不被别的会话、等待或输入触发', () => {
  const s=new StatusCycle(0,()=>.1);
  assert.equal(s.tick(3000,work,settings).pose.closed,true);
  // 任务开始三秒后转圈八秒，之后才观察同一轮的新输出。
  assert.equal(s.tick(10999,work,settings).pose.name,'think');
  assert.equal(s.tick(11000,work,settings).pose,null);
  assert.equal(s.tick(11100,{...work,turns:[...work.turns,{id:2,since:0,output:310}]},settings,true).pose,null);
  // 每次等待消息都有独立的截止时间。
  const next={...work,turns:[{id:1,since:0,output:31}]};
  assert.equal(s.tick(11500,next,settings).pose.name,'idea');
  assert.equal(s.tick(15499,next,settings).pose.name,'idea');
  assert.equal(s.tick(15500,next,settings).pose,null);
  assert.equal(s.tick(15800,{...work,turns:[{...next.turns[0],output:32}]},settings).pose,null);
});

test('仅在表情接管眼区时暂停自然眨眼，汗珠不参与待机计数', () => {
  for (const name of ['sleep','wink','stopped']) assert.equal(coversNaturalBlink({name}),true,name);
  assert.equal(coversNaturalBlink(null),false);
  for (const name of ['think','command','compact']) assert.equal(coversNaturalBlink({name,closed:true}),true);
  for (const name of ['think','command','compact','paint','idea','search','computer','summon'])
    assert.equal(coversNaturalBlink({name,closed:false}),false,name);
});

test('普通思考不流汗，忙碌五秒后出汗，高负载持续越久汗珠越密', () => {
  const light = new StatusCycle(0,()=>.5);
  assert.equal(light.tick(3000,work,settings).pose.name,'think');
  assert.equal(light.tick(9000,work,settings).sweat,null);
  const medium = new StatusCycle(0,()=>0), high = new StatusCycle(0,()=>0);
  const data = {...work,level:1};
  for (const [s,task] of [[medium,data],[high,busy]]) {
    s.tick(0,task,settings);
    assert.equal(s.tick(4999,task,settings).sweat,null);
    assert.equal(s.tick(5000,task,settings).sweat,5000);
    assert.ok(s.tick(5600,task,settings).sweatIntensity < s.tick(7200,task,settings).sweatIntensity);
  }
  assert.ok(high.tick(7500,busy,settings).sweatIntensity > medium.tick(7500,data,settings).sweatIntensity);
  assert.equal(high.tick(10000,busy,settings).sweat,null);
  assert.equal(medium.tick(14999,data,settings).sweat,null);
  assert.equal(medium.tick(15000,data,settings).sweat,15000);
  assert.equal(high.tick(14999,busy,settings).sweat,null);
  assert.equal(high.tick(15000,busy,settings).sweat,15000);
  assert.equal(high.tick(17200,busy,settings).sweatIntensity,1);
  assert.equal(high.tick(17300,busy,{...settings,statusSweat:false}).sweat,null);
  assert.equal(high.tick(18000,empty,settings).sweat,null);
});

test('负载回落、任务切换和手动打断都不缩短两轮汗珠之间的休息时间', () => {
  const cycle=new StatusCycle(0,()=>.5);
  cycle.tick(0,busy,settings);
  assert.equal(cycle.tick(5000,busy,settings).sweat,5000);
  cycle.interrupt(6000);
  cycle.tick(7000,empty,settings);
  cycle.tick(8000,work,settings);
  const next={...busy,turns:[{id:2,since:9000}]};
  cycle.tick(9000,next,settings);
  assert.equal(cycle.tick(14000,next,settings).sweat,null);
  assert.equal(cycle.tick(14999,next,settings).sweat,null);
  assert.equal(cycle.tick(15000,next,settings).sweat,15000);
});

test('汗珠与思考、灯泡、工具和召唤分身叠加，主动作切换不重置汗珠', () => {
  for (const name of ['compact','paint','search','read','write','skill','command','computer','summon','idea']) {
    const cycle=new StatusCycle(0,()=>0);
    cycle.tick(0,busy,settings);
    assert.equal(cycle.tick(3000,busy,settings).pose.name,'think');
    const thinking=cycle.tick(8000,busy,settings);
    assert.equal(thinking.sweat,8000);
    assert.equal(thinking.pose.closed,true);
    const event={turn:1,time:11010,id:1};
    cycle.tick(11000,busy,settings);
    const state = name==='summon' ? {summon:event} : name==='idea'
      ? {turns:[{...work.turns[0],output:40}]} : {tool:{...event,actions:[name]}};
    const frame=cycle.tick(11010,{...busy,...state},settings);
    assert.equal(frame.pose.name,name);
    assert.equal(frame.sweat,8000);
    assert.ok(frame.sweatIntensity>0);
    assert.equal(masksQuotaShade(frame.pose.name),false);
  }
});

// 只开额度阴影不应读取额外工具事件。
test('黑眼圈独立于临时表情，额度过期、恢复或无数据不显示', () => {
  for (const name of ['stopped','white-eyes','spiral-eyes','omurice'])
    assert.equal(masksQuotaShade(name),true);
  for (const name of [null,'blink','happy','sad','heart','sweat','compact','paint','search','read','write','skill','computer','think','sleep','prayer','command'])
    assert.equal(masksQuotaShade(name),false);
  assert.deepEqual([100,50,30,15,5,0].map(remaining=>quotaDarkness({remaining},1)),[0,0,.4,.7,.9,1]);
  assert.equal(quotaDarkness({remaining:5,expires:50},50),0);
  assert.equal(quotaDarkness(null,50),0);
  assert.equal(activityMode(normalizeSettings()),'tools');
  for (const expressionsEnabled of [true,false]) {
    const shadeOnly=normalizeSettings({...noneEnabled,expressionsEnabled,statusCircles:true});
    assert.equal(shadeEnabled(shadeOnly),true);
    assert.equal(statusEnabled(shadeOnly),false);
    assert.equal(activityMode(shadeOnly),false);
    assert.equal(shadeEnabled({...shadeOnly,characterId:'maro'}),false);
  }
  assert.equal(activityMode(normalizeSettings({...noneEnabled,idleActionCycle:true})),false);
  assert.equal(activityMode(normalizeSettings({statusComputer:true})),'tools');
});

test('同批动作按优先级选择，关闭的分项不参与，手动接管后不重放', () => {
  const s=new StatusCycle(0,()=>.6);
  const task={...work,tool:{time:100,id:1,actions:['command','command','search']}};
  assert.equal(s.tick(100,task,settings).pose.name,'search');
  s.interrupt(200,task.tool);
  assert.equal(s.tick(300,task,settings).pose,null);
  const one=new StatusCycle(0,()=>.6);
  assert.equal(one.tick(100,task,{...settings,statusSearch:false}).pose.name,'command');
});

// 新调用只延长结束时间，不重置开始时刻。
test('抱电脑十秒，命令行和搜索六秒。同类新调用续时，重复快照不续时', () => {
  const flags = {...settings,statusThink:false};
  for (const [name,duration] of Object.entries({compact:6400,paint:6400,computer:10000,command:6000,search:6000})) {
    const cycle = new StatusCycle(0,()=>0);
    const first = {...work,tool:{id:1,time:0,actions:[name]}};
    assert.equal(cycle.tick(0,first,flags).pose.end,duration);
    assert.equal(cycle.tick(2000,first,flags).pose.end,duration);
    const time = duration-1000;
    const next = {...work,tool:{id:2,time,actions:['command',name]}};
    const renewed = cycle.tick(time,next,flags).pose;
    assert.equal(renewed.name,name);
    assert.equal(renewed.start,0);
    assert.equal(renewed.end,time+duration);
    assert.equal(cycle.tick(time+duration-1,work,flags).pose.name,name);
    assert.equal(cycle.tick(time+duration,work,flags).pose,null);
  }
});

test('命令行和压缩上下文每段独立抽取眼神，同类调用续时不重抽', () => {
  for (const name of ['command','compact']) for (const draw of [.249,.25]) {
    const flags={...settings,statusThink:false};
    let value=draw;
    const cycle=new StatusCycle(0,()=>value);
    // 构造一个固定时刻的命令行事件。
    const command=time=>cycle.tick(time,{...work,tool:{id:time,time,actions:[name]}},flags).pose;
    const first=command(1);
    assert.equal(first.closed,draw<.25);
    assert.equal(statusClosure(first,1000)>0,first.closed);
    value=first.closed ? .9 : .1;
    assert.equal(command(3000).closed,first.closed);
    assert.equal(command(15000).closed,!first.closed);
  }
});

test('命令行淡出时续时保持眼睑连续，过期事件不续时，任务结束与手动打断立即收起', () => {
  const flags = {...settings,statusThink:false};
  const first = {...work,tool:{id:1,time:0,actions:['command']}};
  const next = {...work,tool:{id:2,time:5900,actions:['command']}};
  const cycle = new StatusCycle(0,()=>0);
  const start = cycle.tick(0,first,flags).pose;
  const renewed = cycle.tick(5900,next,flags).pose;
  assert.equal(statusClosure(start,5900),.3);
  assert.equal(statusClosure(renewed,5900),statusClosure(start,5900));
  assert.equal(statusClosure(renewed,6200),1);
  assert.equal(cycle.tick(6300,{...work,tool:{...first.tool,id:3}},flags).pose.end,11900);
  assert.equal(cycle.tick(6400,empty,flags).pose,null);
  const manual = new StatusCycle(0);
  manual.tick(0,first,flags);
  manual.tick(5900,next,flags);
  manual.interrupt(6000,next.tool);
  assert.equal(manual.tick(6100,next,flags).pose,null);
});

test('只关闭命令表情也会把新的工具选择发给任务线程', async () => {
  const monitor = new Monitor(os.tmpdir(), {testMode:true});
  monitor.settings = settings;
  const saved = {...settings,statusCommand:false};
  assert.equal(activityMode(saved),activityMode(settings));
  const messages = [];
  monitor.taskWorker = {postMessage: message => messages.push(message)};
  monitor.settingsStore = {save: async () => saved};
  monitor.publish = () => {};
  await monitor.saveSettings(saved,{refreshUsage:false});
  const configs = messages.filter(m => m.type === 'configure');
  assert.equal(configs.length,1);
  assert.deepEqual(configs[0].toolActions,['compact','paint','search','read','write','skill','computer']);
});

test('实际任务线程发出匿名状态快照，关闭时清空，任务结果照常派发', async t => {
  const home=await fs.mkdtemp(path.join(os.tmpdir(),'dg-status-'));
  const dir=path.join(home,'sessions'), file=path.join(dir,'fixture.jsonl');
  const worker=new Worker(new URL('../../src/workers/task-worker.js',import.meta.url),{
    workerData:{startedAt:Date.now()-1000,waitRoots:[]}});
  t.after(async()=>{await worker.terminate();await fs.rm(home,{recursive:true,force:true});});
  await fs.mkdir(dir);
  // 生成仅用于临时目录的带时间戳日志行。
  const line=(type,payload)=>JSON.stringify({type,payload,timestamp:new Date().toISOString()})+'\n';
  const conf={type:'configure',instances:[{id:'test',home}],interval:100,status:true};
  await fs.writeFile(file,line('session_meta',{id:'secret-thread'})+line('event_msg',{type:'task_started',turn_id:'secret-turn'})
    +line('token_usage_record',{turn_id:'secret-turn',turn_token_usage:{input_tokens:17000,cached_input_tokens:3000,output_tokens:200}})
    +line('response_item',{type:'custom_tool_call',name:'exec',input:'await tools.exec_command({cmd:"secret"})'}));
  // 等待下一个符合条件的工作线程结果。
  const next=()=>once(worker,'message',{signal:AbortSignal.timeout(6000)}).then(([m])=>m);
  const first=next();
  worker.postMessage(conf);
  const snapshot=await first;
  assert.equal(snapshot.type,'status-activity');
  assert.equal(snapshot.snapshot.rows[0].output,200);
  assert.deepEqual(snapshot.snapshot.rows[0].tool.actions,['command']);
  assert.equal(snapshot.snapshot.samples[0].amount,14200);
  assert.ok(!JSON.stringify(snapshot).includes('secret'));
  const messages=[];
  worker.on('message',m=>messages.push(m));
  // 同一批次有子代理自己发出的创建和命令，不能由它们触发表情或更改主任务计数。
  const spawn=line('response_item',{type:'function_call',namespace:'collaboration',name:'spawn_agent',call_id:'secret-call'});
  const result=line('response_item',{type:'function_call_output',call_id:'secret-call',output:'{"task_name":"secret-child"}'});
  await fs.writeFile(path.join(dir,'child.jsonl'),line('session_meta',{id:'child',source:{subagent:{thread_spawn:{}}}})
    +line('event_msg',{type:'task_started',turn_id:'child-turn'})+spawn+result);
  // 热切换为只显示网页搜索，同批的命令不能抢占已启用的网页动作。
  worker.postMessage({...conf,toolActions:['search']});
  await fs.appendFile(file,spawn+result+line('response_item',{type:'custom_tool_call',name:'exec',
    input:'await Promise.all([tools.exec_command(),tools.web__run({})])'}));
  worker.postMessage({type:'reconcile'});
  while(!messages.some(m=>m.snapshot?.rows[0]?.tool?.actions.includes('search'))) await next();
  const update=messages.find(m=>m.snapshot?.rows[0]?.tool?.actions.includes('search')).snapshot;
  assert.equal(update.rows.length,1);
  assert.deepEqual(update.rows[0].tool.actions,['search']);
  assert.equal(update.rows[0].summon.turn,update.rows[0].id);
  assert.ok(!JSON.stringify(update).includes('secret'));
  worker.postMessage({...conf,status:false});
  await fs.appendFile(file,line('event_msg',{type:'turn_aborted',turn_id:'secret-turn',
    reason:'interrupted',completed_at:Math.floor(Date.now()/1000)})
    +line('event_msg',{type:'turn_aborted',turn_id:'inherited',reason:'interrupted'}));
  worker.postMessage({type:'reconcile'});
  while(!messages.some(m=>m.type==='tasks')) await next();
  assert.ok(messages.some(m=>m.type==='status-activity' && m.snapshot===null));
  const [stopped, copied]=messages.find(m=>m.type==='tasks').tasks;
  assert.equal(stopped.status,'cancelled');
  assert.equal(stopped.interrupted,true);
  assert.equal(copied.interrupted,undefined);
});

// 迟到的快照不能重新激活已结束的轮次。
test('任务失败后迟到的计数和工具调用不能重新激活表情，后续轮次仍正常', async t => {
  const home = await fs.mkdtemp(path.join(os.tmpdir(),'dg-failed-'));
  const dir = path.join(home,'sessions');
  await fs.mkdir(dir);
  const worker = new Worker(new URL('../../src/workers/task-worker.js',import.meta.url), {
    workerData:{startedAt:Date.now()-1000,waitRoots:[]},
  });
  t.after(async () => { await worker.terminate(); await fs.rm(home,{recursive:true,force:true}); });
  // 构造失败与恢复轮次中的模拟事件。
  const line = (type,payload) => JSON.stringify({type,payload,timestamp:new Date().toISOString()});
  const lines = [
    line('session_meta',{id:'test-thread'}),
    line('event_msg',{type:'task_started',turn_id:'one'}),
    line('event_msg',{type:'task_failed',turn_id:'one'}),
    line('token_usage_record',{turn_id:'one',turn_token_usage:{input_tokens:99,output_tokens:15}}),
    line('response_item',{type:'custom_tool_call',name:'exec',input:'await tools.exec_command()'}),
  ];
  const file = path.join(dir,'test.jsonl');
  await fs.writeFile(file, lines.join('\n')+'\n');
  const messages = [];
  worker.on('message', m => messages.push(m));
  // 只等待匹配的工作线程消息。
  const until = async predicate => {
    const signal = AbortSignal.timeout(6000);
    while (!messages.some(predicate)) await once(worker,'message',{signal});
  };
  worker.postMessage({type:'configure',instances:[{id:'test',home}],interval:100,status:'tools'});
  await until(m => m.type==='tasks');
  assert.deepEqual(messages.find(m => m.type==='status-activity').snapshot.rows,[]);
  assert.equal(messages.find(m => m.type==='tasks').tasks[0].status,'error');
  await fs.appendFile(file,line('event_msg',{type:'task_started',turn_id:'two'})+'\n'+lines.at(-1)+'\n');
  worker.postMessage({type:'reconcile'});
  await until(m => m.snapshot?.rows[0]?.tool);
  assert.deepEqual(messages.find(m => m.snapshot?.rows[0]?.tool).snapshot.rows[0].tool.actions,['command']);
});

// 中止、失败和子代理事件沿用不同的通知规则。
test('主任务中止才显示叉眼，原失败表情与子代理过滤规则不变', t => {
  t.mock.timers.enable({apis:['Date','setTimeout']});
  const monitor = new Monitor(os.tmpdir(), {testMode:true});
  monitor.instances = [{id:'test',name:'测试'}];
  monitor.settings = settings;
  const notices = [];
  monitor.on('notice', event => notices.push(event.expression));
  const task={home:'test',thread:'t',source:'主任务',status:'cancelled',interrupted:true};
  monitor.receiveTaskEvents([{...task,turn:'sub',source:'子代理'},{...task,turn:'1'},
    {...task,turn:'2',interrupted:false},{...task,turn:'3',status:'error'}]);
  for (let i=0;i<3;i++) t.mock.timers.tick(2000);
  monitor.settings = {...settings,statusStopped:false};
  monitor.receiveTaskEvents([{...task,turn:'4'}]);
  assert.deepEqual(notices,['stopped',null,'sad',null]);
});

// 中止表情不依赖仍在活动的主任务。
test('中止表情可在任务清空后短播，手动操作立即中断', () => {
  const s = new StatusCycle(0);
  s.stoppedAt = 50;
  assert.equal(s.tick(100,empty,settings).pose.name,'stopped');
  assert.equal(s.tick(4049,empty,settings).pose.name,'stopped');
  assert.equal(s.tick(4050,empty,settings).pose,null);
  s.stoppedAt = 5000;
  s.interrupt(5050);
  assert.equal(s.tick(5100,empty,settings).pose,null);
});

// 同一轮可同时等待多个提问和审批，迟到的用量、工具结果及不匹配的回复都不能解除等待。
test('只解除对应卡片，全部答复后继续原轮次且不补播等待期间的动作', () => {
  const tracker = new StatusActivity(), homes = new Set(['a']);
  const turn = { home: 'a', thread: 't', turn: 'one', time: 100 };
  const approval = { ...turn, event: 'approval', request: 'same', time: 150 };
  const question = { ...turn, event: 'question', request: 'same', time: 155 };
  const second = { ...turn, event: 'question', request: 'other', time: 160 };
  const paused = tracker.update([{ ...turn, start: true }, approval, question, second], homes, 200);
  assert.deepEqual(paused.rows, []);
  assert.equal(tracker.update([{ ...question, resolved: true, time: 210 }], homes, 215), null);
  assert.equal(tracker.update([{ ...approval, resolved: true, time: 220 },
    { ...turn, activity: true, time: 230, actions: ['command'], usage: { input: 100, cached: 0, output: 20 } },
    { ...second, resolved: true, time: 240, turn: 'old' }], homes, 250), null);
  const resumed = tracker.update([{ ...second, resolved: true, time: 260 }], homes, 270);
  assert.equal(resumed.rows.length, 1);
  assert.equal(resumed.rows[0].started, false);
  assert.equal(resumed.rows[0].tool, null);
  assert.deepEqual(resumed.samples, []);
  // 已处理通知晚到或者同毫秒抵达都不能让本轮重新暂停。
  assert.equal(tracker.update([approval, second, { ...question, time: 210 }], homes, 290), null);
});

// 未开启的预测动作不能消耗补播机会。一个 exec 内的重复确认只认第一次启用的动作。
test('只开网页搜索时，命令预测不遮蔽五秒内确认的网页搜索', () => {
  const tools = new ToolActivity(), enabled = new Set(['search']);
  const begin = { type: 'response_item', payload: { type: 'custom_tool_call', name: 'exec',
    input: "await tools.exec_command({cmd: 'rg needle .'})" } };
  const end = { type: 'event_msg', payload: { type: 'item_completed', started_at_ms: 120,
    item: { type: 'WebSearch' } } };
  assert.deepEqual(tools.read(begin, 100, enabled), []);
  assert.deepEqual(tools.read(end, 200, enabled), ['search']);
  assert.deepEqual(tools.read(end, 300, enabled), []);
  assert.deepEqual(tools.read(begin, 400, enabled), []);
  assert.deepEqual(tools.read({ ...end, payload: { ...end.payload, started_at_ms: 410 } }, 5500, enabled), []);
});

// 单一其他产品、网关及已过期的周窗口不能代替 Codex 订阅额度。
test('非 Codex 额度或过期快照不显示黑眼圈', () => {
  const windows = [{ minutes: 10080, remaining: 5 }];
  const quota = { buckets: [{ id: 'codex', windows }], capturedAt: 1 };
  assert.equal(statusQuota({ quota: { ...quota, buckets: [{ id: 'additional', windows }] } }, 100), null);
  assert.equal(statusQuota({ quota: { ...quota, gatewayUsage: {} } }, 100), null);
  assert.equal(statusQuota({ quota }, 120001), null);
  assert.equal(statusQuota({ quota: { ...quota, capturedAt: 0 } }, 120000), null);
});

// 只拷贝构建清单列出的分类器及其依赖，防止开发目录里的完整 node_modules 掩盖发布包漏文件。
test('三端发行清单含离线工具分类器和许可证，可独立解析且不会执行日志', async t => {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'dg-status-runtime-'));
  t.after(() => fs.rm(folder, { recursive: true, force: true }));
  const module = path.join('src', 'core', 'status-tools.js');
  const files = new Set();
  for (const extension of [null, '', '.exe']) {
    const entries = await releaseFiles(root, extension);
    // 读取、写入和技能判断已经拆成独立模块，一起验证离线加载。
    const dependencies = [module, ...['file-action.js', 'skill-activity.js'].map(name => path.join('src','core',name))];
    const needed = entries.filter(file => dependencies.includes(file) || file.startsWith(path.join('node_modules', 'acorn') + path.sep));
    for (const file of dependencies) assert.ok(needed.includes(file),file);
    assert.ok(needed.includes(path.join('node_modules', 'acorn', 'LICENSE')));
    if (files.size) assert.deepEqual(new Set(needed), files);
    for (const file of needed) files.add(file);
  }
  for (const file of files) {
    await fs.mkdir(path.dirname(path.join(folder, file)), { recursive: true });
    await fs.copyFile(path.join(root, file), path.join(folder, file));
  }
  await fs.writeFile(path.join(folder, 'package.json'), JSON.stringify({ type: 'module' }));
  const offline = await import(pathToFileURL(path.join(folder, module)).href);
  assert.deepEqual(offline.predictActions('globalThis.__dgUnexpectedRun = true; await tools.web__run()'), ['search']);
  assert.equal(globalThis.__dgUnexpectedRun, undefined);
});

// 保存草稿只更改分项时，采集模式仍为 tools，但 Worker 必须收到新的动作范围。
test('工具分项热切换并隔离其他角色、自定义图片和第三方角色包', async t => {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), 'dg-status-role-'));
  const monitor = new Monitor(home, { testMode: true });
  t.after(async () => {
    await monitor.stop();
    await fs.rm(home, { recursive: true, force: true });
  });
  const messages = [];
  monitor.taskWorker = {
    // 只记录配置，不启动工作线程或查询真实实例。
    postMessage(message) { if (message.type === 'configure') messages.push(message); },
    // 配合监控器的正常退出流程。
    async terminate() {},
  };
  monitor.settings = normalizeSettings({ ...noneEnabled, statusCommand: true, statusTap: false });
  await monitor.saveSettings({ ...monitor.settings, statusCommand: false, statusSearch: true }, { refreshUsage: false });
  assert.deepEqual(messages.map(row => row.toolActions), [['search']]);
  assert.equal(basicExpressionEnabled(monitor.settings, 'tap'), false);
  for (const characterId of ['maro', 'kanna', 'kokkoro', 'example.hero']) {
    const other = { ...monitor.settings, characterId };
    assert.deepEqual(enabledToolActions(other), []);
    assert.equal(shadeEnabled({ ...other, statusCircles: true }), false);
    assert.equal(basicExpressionEnabled(other, 'tap'), characterId === 'example.hero');
  }
  await monitor.saveSettings({ ...monitor.settings, characterAsset: 'a'.repeat(32) + '.png' }, { refreshUsage: false });
  assert.equal(basicExpressionEnabled(monitor.settings, 'tap'), true);
  assert.equal(messages.at(-1).status, false);
  assert.deepEqual(messages.at(-1).toolActions, []);
  await monitor.saveSettings({ ...monitor.settings, characterAsset: '' }, { refreshUsage: false });
  assert.deepEqual(messages.at(-1).toolActions, ['search']);
});
