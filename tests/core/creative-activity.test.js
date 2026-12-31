import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Worker } from 'node:worker_threads';
import { once, on } from 'node:events';
import { digest } from '../../src/core/usage-parser.js';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ToolActivity, predictActions } from '../../src/core/status-tools.js';
import { normalizeSettings } from '../../src/core/settings.js';
import { selectTool, StatusCycle } from '../../src/shared/status-cycle.js';
import { desktopCompactStart } from '../../src/core/desktop-waits.js';
import { StatusActivity, petStatus } from '../../src/core/status-activity.js';
import { readLogLines, compactedEvent } from '../../src/core/log-lines.js';
import { activityMode, enabledToolActions, STATUS_DEFAULTS } from '../../src/shared/status-expressions.js';

// 生成带明确类型的本地事件。
const msg = (type, data) => ({type:'event_msg',payload:{type,...data}});
// 构造工具响应记录，省略真实会话数据。
const response = (type, data) => ({type:'response_item',payload:{type,...data}});
// 生成同一工具的开始或结束记录。
const item = (type, id, phase='item_completed') => msg(phase,{item:{type,id}});

test('跳过大工具输出时仍按换行推进，分块行首、半行和后续中文记录不串行',async()=>{
  const body=Buffer.from(JSON.stringify(response('custom_tool_call_output',{output:'字'.repeat(10000)})));
  const next=Buffer.from('{"text":"下一条"}');
  const input=[body.subarray(0,5),body.subarray(5,8192),body.subarray(8192),Buffer.from('\r'),
    Buffer.concat([Buffer.from('\n'),next,Buffer.from('\n'),body])];
  const rows=await Array.fromAsync(readLogLines(input,7,{largeLineReader:head=>
    head.includes('"custom_tool_call_output"') ? null : undefined}));
  assert.equal(rows.length,2);
  assert.equal(rows[0].line,undefined);
  assert.equal(rows[0].offset,7+body.length+2);
  assert.deepEqual(rows[1].line,next);
  assert.equal(rows[1].offset,rows[0].offset+next.length+1);
  const [full]=await Array.fromAsync(readLogLines(input,7));
  assert.deepEqual(full.line,body);
});

test('压缩历史中的转义引号和括号不提前关闭外层，损坏记录不触发动作',()=>{
  const data={type:'compacted',payload:{history:['a'.repeat(100000)+'"}]','\\','\\"','\\\\"']},ordinal:11};
  const line=Buffer.from(JSON.stringify(data));
  assert.deepEqual(compactedEvent(line),{type:'compacted',payload:{},ordinal:11});
  assert.equal(compactedEvent(line.subarray(0,-1)),null);
});

const thread = '11111111-1111-7111-8111-111111111111';
// 构造临时桌面日志中的成功回执，不接触用户会话。
const desktop = time => new Date(time).toISOString() + ' info [AppServerConnection] response_routed ' +
  'conversationId=' + thread + ' durationMs=2 errorCode=null method=thread/compact/start requestId=thread/compact/start:abc';

test('仅接受桌面端成功派发的手动压缩回执', () => {
  const line = desktop(1000);
  assert.deepEqual(desktopCompactStart(line), { time:1000, thread });
  for (const other of ['message ' + line, line.replace('=null','=400'), line.replace(thread,'null'),
    line.replace('start ','started '),line.replace('method=', 'example='), line.replace('response_routed','request')])
    assert.equal(desktopCompactStart(other),undefined);
});

test('手动压缩与主任务开始跨批到达，法阵只播一次，长压缩不转圈，下一轮正常思考', () => {
  const homes = new Set(['one']);
  const start = { thread, home:'one', turn:'first', time:1036, start:true, source:'主任务' };
  const hint = { thread, time:1000 };
  const settings = {statusWink:true,statusCompact:true,statusThink:true,statusCooldown:true};
  for (const first of ['desktop','session','both']) {
    const activity = new StatusActivity(), cycle = new StatusCycle(0);
    const snapshot = activity.update(first==='desktop'?[]:[start],homes,1100,[],first==='session'?[]:[hint]);
    const next = activity.update(first==='desktop'?[start]:[],homes,2100,[],first==='session'?[hint]:[]);
    const data = petStatus(next ?? snapshot);
    assert.deepEqual(data.tool.actions,['compact']);
    assert.equal(cycle.tick(2100,data,settings).pose.name,'wink');
    assert.equal(cycle.tick(3700,data,settings).pose.name,'compact');
    assert.equal(cycle.tick(10200,data,settings).pose,null);
    const done = { thread, home:'one', turn:'first', time:58500, activity:true, actions:['compact'] };
    const end = petStatus(activity.update([done],homes,58500,[],[]));
    assert.equal(end.tool,null);
    assert.equal(cycle.tick(58500,end,settings).pose,null);
    const queued = petStatus(activity.update([{...done,activity:false,terminal:true,time:58506},
      {...start,time:58547,turn:'next'}],homes,58600,[],[]));
    assert.equal(cycle.tick(58600,queued,settings).pose.name,'wink');
    assert.equal(cycle.tick(62000,queued,settings).pose.name,'think');
  }
});

test('桌面压缩回执不串到子代理、旧轮次、其他会话、多实例或已结束的任务', () => {
  const start = { thread, home:'one', turn:'a', time:3000, start:true };
  const hint = { thread, time:3000 };
  for (const events of [[{...start,source:'子代理'}],[{...start,time:1000}],[{...start,thread:'other'}],
    [start,{...start,home:'two'}],[start,{...start,start:false,time:3100,terminal:true},{...start,time:3200,turn:'b'}]]) {
    const snapshot = new StatusActivity().update(events,new Set(['one','two']),3300,[],[hint]);
    assert.equal(petStatus(snapshot).tool,null);
  }
});

test('任务线程复用桌面日志读取压缩开始，不生成等待通知，不传出会话标识', async t => {
  const home = await fs.mkdtemp(path.join(os.tmpdir(),'dg-compact-'));
  const dir = path.join(home,'sessions');
  await fs.mkdir(dir);
  const now = Date.now()-100;
  await fs.writeFile(path.join(home,'codex-desktop-fixture.log'),desktop(now)+'\n');
  const events = [{type:'session_meta',payload:{id:thread}},msg('task_started',{turn_id:'first'})];
  await fs.writeFile(path.join(dir,'events.jsonl'),events.map(e=>
    JSON.stringify({...e,timestamp:new Date(now+36).toISOString()})+'\n').join(''));
  const worker = new Worker(new URL('../../src/workers/task-worker.js',import.meta.url),{
    workerData:{startedAt:now-1000,waitRoots:[home]}});
  t.after(async()=>{await worker.terminate();await fs.rm(home,{recursive:true,force:true});});
  const first = once(worker,'message',{signal:AbortSignal.timeout(6000)});
  worker.postMessage({type:'configure',instances:[{id:'one',home}],interval:100,status:'tools',toolActions:['compact']});
  const [result] = await first;
  assert.deepEqual(petStatus(result.snapshot).tool?.actions,['compact']);
  assert.ok(!JSON.stringify(result).includes(thread));
  const [message] = await once(worker,'message',{signal:AbortSignal.timeout(6000)});
  assert.equal(message.type,'task-starts');
});

test('压缩与生图独立开启，无需开启召唤；同批先压缩再生图', () => {
  for (const [key,name] of [['statusCompact','compact'],['statusPaint','paint']]) {
    assert.equal(normalizeSettings()[key],name === 'paint');
    const settings = normalizeSettings({...Object.fromEntries(Object.keys(STATUS_DEFAULTS).map(k=>[k,false])),[key]:true});
    assert.equal(activityMode(settings),'tools');
    assert.deepEqual(enabledToolActions(settings),[name]);
  }
  const batch = ['computer','paint','compact'];
  assert.equal(selectTool(batch,()=>true),'compact');
  assert.equal(selectTool(batch,name=>name!=='compact'),'paint');
});

test('压缩开始、旧版摘要和结束只触发一次，区分主轮次和新一轮压缩', () => {
  const a = new ToolActivity();
  const start = item('ContextCompaction','c','item_started');
  assert.deepEqual(a.read(start,0,null,1),['compact']);
  assert.deepEqual(a.read({type:'compacted',payload:{}},21000,null,1),[]);
  assert.deepEqual(a.read(msg('context_compacted'),21200,null,1),[]);
  assert.deepEqual(a.read(item('ContextCompaction','c'),24000,null,1),[]);
  assert.deepEqual(a.read(start,25000,null,2),['compact']);
  assert.deepEqual(a.read(item('ContextCompaction','d','item_started'),25200,null,2),['compact']);
  for (const event of [msg('context_compacted'),item('ContextCompaction','c'),response('compaction'),
    response('compaction_summary'),response('context_compaction'),{type:'compacted',payload:{}}])
    assert.deepEqual(new ToolActivity().read(event,0),['compact']);
});

test('原生、扩展和嵌套生图调用按编号配对，保留仅有结果的记录', () => {
  const a = new ToolActivity();
  assert.deepEqual(a.read(msg('image_generation_begin',{call_id:'g'}),10),['paint']);
  for (const event of [item('ImageGeneration','g'),msg('image_generation_end',{call_id:'g'}),
    msg('item_completed',{item:{type:'Extension',kind:'image_gen.generation',id:'g'}}),
    response('image_generation_call',{id:'g',status:'completed'})]) {
    assert.deepEqual(a.read(event,19000),[]);
    assert.deepEqual(new ToolActivity().read(event,19000),['paint']);
  }
  for (const type of ['function_call','custom_tool_call']) {
    assert.deepEqual(a.read(response(type,{name:'imagegen',namespace:'image_gen'}),20),['paint']);
    assert.deepEqual(a.read(response(type,{name:'image_gen__imagegen'}),20),['paint']);
  }
  assert.deepEqual(predictActions('await tools.image_gen__imagegen({})'),['paint']);
  assert.deepEqual(a.read(item('ImageGeneration','other'),20,new Set(['command'])),[]);
});

test('查看图片、命令行打包、聊天示例和失败结果均不触发新动作', () => {
  const a = new ToolActivity();
  for (const event of [response('message',{content:'image_generation_call, context_compacted'}),
    response('compaction_trigger'),response('function_call',{name:'view_image'}),
    response('function_call',{name:'imagegen',namespace:'other'}),
    msg('image_generation_end',{status:'failed'}),msg('image_generation_end',{failure:{}}),
    msg('item_completed',{item:{type:'ImageGeneration',status:'cancelled'}}),
    response('custom_tool_call',{name:'exec',input:'await tools.view_image(); text("tools.image_gen__imagegen()")'})])
    assert.deepEqual(a.read(event,0),[]);
  assert.deepEqual(predictActions('await tools.exec_command({cmd:"zip latest.zip src"})'),['command']);
});

test('任务线程跳过压缩历史和大图正文，回执不覆盖此后抵达的新动作', async t => {
  const home = await fs.mkdtemp(path.join(os.tmpdir(),'dg-creative-'));
  const dir = path.join(home,'sessions');
  const worker = new Worker(new URL('../../src/workers/task-worker.js',import.meta.url),{
    workerData:{startedAt:Date.now()-1000,waitRoots:[]}});
  t.after(async()=>{await worker.terminate();await fs.rm(home,{recursive:true,force:true});});
  await fs.mkdir(dir);
  const big = 'a'.repeat(1100000);
  const records = [{type:'session_meta',payload:{id:'secret-thread'}},msg('task_started',{turn_id:'secret-turn'}),
    response('custom_tool_call_output',{output:big}),
    response('image_generation_call',{id:'failed-image',result:big,status:'failed'}),
    {type:'compacted',payload:{replacement_history:[response('function_call',{name:'exec_command',arguments:big})]}},
    response('image_generation_call',{id:'secret-image',result:big,status:'completed'}),
    msg('context_compacted'),msg('item_started',{turn_id:'elsewhere',item:{type:'ContextCompaction',id:'x'}}),
    msg('image_generation_end',{call_id:'secret-image'})];
  const now = Date.now()-100;
  await fs.writeFile(path.join(dir,'events.jsonl'),records.map((r,i)=>
    JSON.stringify({...r,timestamp:new Date(now+i).toISOString()})+'\n').join(''));
  const first = once(worker,'message',{signal:AbortSignal.timeout(6000)});
  worker.postMessage({type:'configure',instances:[{id:'test',home}],interval:100,status:'tools',
    toolActions:['command','compact','paint']});
  const [result] = await first;
  const tool = result.snapshot.rows[0].tool;
  assert.deepEqual(tool.actions,['compact','paint']);
  assert.deepEqual(tool.latest,['paint']);
  assert.equal(tool.id,3);
  assert.ok(!JSON.stringify(result).includes('secret'));
});

// 状态表情和官方自动续接共用任务线程。限额失败与用户中止不能串用标记，动画快照不携带账户信息。
test('启用工作状态时仍保留限额续接回执，用户中止只触发中止反馈',async t=>{
  const home=await fs.mkdtemp(path.join(os.tmpdir(),'dg-resume-status-'));
  const dir=path.join(home,'sessions');
  const now=Date.now()-100;
  const worker=new Worker(new URL('../../src/workers/task-worker.js',import.meta.url),{
    workerData:{startedAt:now-1000,waitRoots:[]}});
  t.after(async()=>{await worker.terminate();await fs.rm(home,{recursive:true,force:true});});
  await fs.mkdir(dir);
  const error={codex_error_info:'usage_limit_exceeded'};
  const rows=[
    {type:'session_meta',payload:{id:'main-thread',creator_account_id:'example-account'}},
    msg('task_started',{turn_id:'one'}),
    response('custom_tool_call_output',{output:'x'.repeat(20000)}),
    msg('task_complete',{turn_id:'one',error}),
    msg('task_started',{turn_id:'two'}),
    msg('turn_aborted',{turn_id:'two',reason:'interrupted',completed_at:now,error}),
    msg('task_started',{turn_id:'three'}),
    response('function_call',{name:'imagegen',call_id:'image'}),
  ];
  await fs.writeFile(path.join(dir,'events.jsonl'),rows.map((row,i)=>
    JSON.stringify({timestamp:new Date(now+i).toISOString(),...row})+'\n').join(''));
  const messages=on(worker,'message',{signal:AbortSignal.timeout(6000)});
  worker.postMessage({type:'configure',instances:[{id:'test',home}],interval:100,status:'tools',toolActions:['paint']});
  let tasks,snapshot;
  for await (const [event] of messages) {
    if (event.type==='status-activity') snapshot=event.snapshot;
    if (event.type==='tasks') tasks=event.tasks;
    if (snapshot && tasks) break;
  }
  assert.equal(tasks.length,2);
  const [limited,cancelled]=tasks;
  assert.equal(limited.status,'error');
  assert.equal(limited.usageLimited,true);
  assert.equal(limited.account,digest('example-account'));
  assert.equal(limited.interrupted,undefined);
  assert.equal(cancelled.status,'cancelled');
  assert.equal(cancelled.interrupted,true);
  assert.equal(cancelled.usageLimited,undefined);
  assert.equal(cancelled.account,undefined);
  assert.deepEqual(snapshot.rows[0].tool.actions,['paint']);
  assert.ok(!JSON.stringify(snapshot).includes(limited.account));
  assert.ok(!JSON.stringify([tasks,snapshot]).includes('example-account'));
});
