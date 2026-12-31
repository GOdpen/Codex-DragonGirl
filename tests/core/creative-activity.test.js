import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Worker } from 'node:worker_threads';
import { once } from 'node:events';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ToolActivity, predictActions } from '../../src/core/status-tools.js';
import { normalizeSettings } from '../../src/core/settings.js';
import { selectTool } from '../../src/shared/status-cycle.js';
import { activityMode, enabledToolActions, STATUS_DEFAULTS } from '../../src/shared/status-expressions.js';

// 生成带明确类型的本地事件。
const msg = (type, data) => ({type:'event_msg',payload:{type,...data}});
// 构造工具响应记录，省略真实会话数据。
const response = (type, data) => ({type:'response_item',payload:{type,...data}});
// 生成同一工具的开始或结束记录。
const item = (type, id, phase='item_completed') => msg(phase,{item:{type,id}});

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
    {type:'compacted',payload:{replacement_history:[response('function_call',{name:'exec_command',arguments:big})]}},
    response('image_generation_call',{id:'secret-image',status:'completed',result:big}),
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
