import test from 'node:test';
import assert from 'node:assert/strict';
import { Worker } from 'node:worker_threads';
import { once } from 'node:events';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { normalizeSettings } from '../../src/core/settings.js';
import { Monitor } from '../../src/main/monitor.js';
import { StatusActivity, petStatus } from '../../src/core/status-activity.js';
import { ToolActivity, predictActions, confirmedAction } from '../../src/core/status-tools.js';
import { statusEnabled, statusQuota, loadLevel, STATUS_DEFAULTS } from '../../src/shared/status-expressions.js';
import { StatusCycle } from '../../src/shared/status-cycle.js';

const settings = normalizeSettings({ statusExpressions: true });
const work = { level: 0, turns: [{ id:1, since:0, output:30 }] };
const empty = { level: 0, turns: [] };
const busy = { ...work, level:2, quota:{remaining:5} };

test('升级后默认关闭，禁用原表情、换角色或自定义图片都不接管', () => {
  assert.equal(statusEnabled(normalizeSettings()),false);
  assert.ok(statusEnabled(settings));
  for (const change of [{characterId:'kanna'},{characterAsset:'custom.png'},{expressionsEnabled:false}])
    assert.equal(statusEnabled({...settings,...change}),false);
  for (const key of Object.keys(STATUS_DEFAULTS)) assert.equal(normalizeSettings({ [key]: false })[key], false);
});

test('按真实计量桶选 Plus 五小时或 Pro 周额度，失效与缺项不当作耗尽', () => {
  const instance = { account:{planType:'plus'}, quota:{buckets:[
    {id:'extra',windows:[{minutes:300,remaining:4}]},
    {id:'codex',windows:[{minutes:300,remaining:43,resetsAt:9000},{minutes:10080,remaining:6,resetsAt:8000}]}
  ]} };
  assert.deepEqual(statusQuota(instance,1000),{remaining:43,expires:9000});
  for(const planType of ['pro','prolite','promax'])
    assert.equal(statusQuota({...instance,account:{planType}},1000).remaining,6);
  for(const v of [{stale:true},{quotaUnavailable:true},{account:{type:'apiKey'}},{account:{planType:'unknown'}}])
    assert.equal(statusQuota({...instance,...v},1000),null);
  instance.quota.buckets[1].windows[1].remaining=0;
  assert.deepEqual(statusQuota(instance,1000),{remaining:0,expires:8000});
  assert.equal(statusQuota(instance,8000),null);
});

test('四轮并行或多次增量可触发高强度，单次巨量上下文只能冒汗', () => {
  assert.deepEqual([0,1,2,3,4].map(n=>loadLevel(n,[])),[0,0,1,1,2]);
  assert.equal(loadLevel(1,[{amount:700353}]),1);
  assert.equal(loadLevel(1,[{amount:12000},{amount:7999}]),1);
  assert.equal(loadLevel(1,[{amount:12000},{amount:8000}]),2);
  assert.equal(loadLevel(0,[{amount:12000},{amount:8000}]),0);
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

test('中途接入用首份快照建基线，旧轮次结束不会打断新任务', () => {
  const a=new StatusActivity(), h=new Set(['home']);
  const e={home:'home',thread:'t',turn:'now',time:5,activity:true,usage:{input:50000,cached:0,output:20}};
  const s=a.update([e,{...e,turn:'old',terminal:true,time:6}],h,10);
  assert.equal(s.rows.length,1);
  assert.deepEqual(s.samples,[]);
});

test('静态识别并行、重复及同会话辅助函数，忽略注释、字符串和未知分支', () => {
  const cache=new Map();
  const code='const note="tools.apply_patch()"; if(failed) await tools.web__run({}); await tools.exec_command({})';
  assert.deepEqual(predictActions(code,cache),['command']);
  assert.deepEqual(predictActions('await tools.exec_command({cmd:`echo ${name}`})',cache),['command']);
  assert.deepEqual(predictActions('const rx=/a/g; await tools.web__run({})',cache),['search']);
  assert.deepEqual(predictActions('await Promise.all([tools.exec_command(),tools.web__run(),tools.exec_command()])',cache),['command','search']);
  assert.deepEqual(predictActions('store("f","async () => tools.mcp__github__read()")',cache),[]);
  assert.deepEqual(predictActions('await eval(load("f"))()',cache),['command']);
  assert.deepEqual(predictActions('await eval(load("f"))()',new Map()),[]);
  assert.deepEqual(predictActions('await tools.image_gen__imagegen();await tools.view_image()',cache),[]);
  assert.deepEqual(predictActions('/* tools.web__run() */',cache),[]);
  assert.deepEqual(predictActions('this is not JS',cache),[]);
});

test('控制工具触发电脑，普通 MCP 与命令不触发电脑，已知检索使用放大镜', () => {
  assert.equal(confirmedAction({type:'CommandExecution',parsed_cmd:[{type:'search'}]}),'search');
  assert.equal(confirmedAction({type:'McpToolCall',server:'git'}),'command');
  const tools=new ToolActivity();
  const js={type:'response_item',payload:{type:'function_call',namespace:'mcp__cua_repl',name:'js'}};
  assert.deepEqual(tools.read(js,10),['computer']);
  js.payload.name='js_reset';
  assert.deepEqual(tools.read(js,20),[]);
});

test('完成记录按开始时间归组，只给没有候选的调用补播一次，五秒后放弃', () => {
  const tools=new ToolActivity();
  const begin=input=>({type:'response_item',payload:{type:'custom_tool_call',name:'exec',input}});
  const end=started_at_ms=>({type:'event_msg',payload:{type:'item_completed',started_at_ms,item:{type:'CommandExecution'}}});
  tools.read(begin('await helper()'),100);
  tools.read(begin('await tools.web__run()'),200);
  assert.deepEqual(tools.read(end(180),500),['command']);
  assert.deepEqual(tools.read(end(180),550),[]);
  assert.deepEqual(tools.read(end(201),560),[]);
  tools.read(begin('await helper()'),1000);
  assert.deepEqual(tools.read(end(1200),7000),[]);
});

test('睡眠可被任务、信封、手动打断，开关关闭后不补播', () => {
  const s=new StatusCycle(0);
  assert.equal(s.tick(599999,empty,settings).pose,null);
  assert.equal(s.tick(600000,empty,settings).pose.name,'sleep');
  assert.equal(s.tick(600100,empty,settings,true).pose,null);
  assert.equal(s.tick(1200100,empty,settings).pose.name,'sleep');
  assert.notEqual(s.tick(1200200,work,settings).pose?.name,'sleep');
  s.interrupt(1200300);
  assert.equal(s.tick(1800300,empty,{...settings,statusSleep:false}).pose,null);
});

test('灵感只取转圈结束后同一轮首次新增输出，不被别的会话、等待或输入触发', () => {
  const s=new StatusCycle(0,()=>.1);
  assert.equal(s.tick(3000,work,settings).pose.closed,true);
  assert.equal(s.tick(6000,work,settings).pose,null);
  assert.equal(s.tick(6100,{...work,turns:[...work.turns,{id:2,since:0,output:310}]},settings,true).pose,null);
  const next={...work,turns:[{id:1,since:0,output:31}]};
  assert.equal(s.tick(6500,next,settings).pose.name,'idea');
  assert.equal(s.tick(8600,next,settings).pose,null);
  assert.equal(s.tick(8800,{...work,turns:[{...next.turns[0],output:32}]},settings).pose,null);
});

test('低额度可叠加汗珠与火眼，火眼受到十秒门槛和一分钟冷却限制', () => {
  const s=new StatusCycle(0,()=>0), flags={...settings,statusThink:false};
  s.tick(0,busy,flags);
  assert.equal(s.tick(4999,busy,flags).sweat,null);
  const f=s.tick(10000,busy,flags);
  assert.equal(f.darkness,.9);
  assert.equal(f.fire,10000);
  assert.equal(f.sweat,10000);
  assert.equal(s.tick(11500,busy,flags).fire,null);
  assert.equal(s.tick(69999,busy,flags).fire,null);
  assert.equal(s.tick(70000,busy,flags).fire,70000);
  assert.equal(s.tick(70100,empty,flags).fire,null);
});

test('动作候选去重抽取，关闭的分项不参与，手动接管后不重放', () => {
  const s=new StatusCycle(0,()=>.6);
  const task={...work,tool:{time:100,id:1,actions:['command','command','search']}};
  assert.equal(s.tick(100,task,settings).pose.name,'search');
  s.interrupt(200,task.tool);
  assert.equal(s.tick(300,task,settings).pose,null);
  const one=new StatusCycle(0,()=>.6);
  assert.equal(one.tick(100,task,{...settings,statusSearch:false}).pose.name,'command');
});

test('实际任务线程发出匿名状态快照，关闭时清空，任务结果照常派发', async t => {
  const home=await fs.mkdtemp(path.join(os.tmpdir(),'dg-status-'));
  const dir=path.join(home,'sessions'), file=path.join(dir,'fixture.jsonl');
  const worker=new Worker(new URL('../../src/workers/task-worker.js',import.meta.url),{
    workerData:{startedAt:Date.now()-1000,waitRoots:[]}});
  t.after(async()=>{await worker.terminate();await fs.rm(home,{recursive:true,force:true});});
  await fs.mkdir(dir);
  const line=(type,payload)=>JSON.stringify({type,payload,timestamp:new Date().toISOString()})+'\n';
  const conf={type:'configure',instances:[{id:'test',home}],interval:100,status:true};
  await fs.writeFile(file,line('session_meta',{id:'secret-thread'})+line('event_msg',{type:'task_started',turn_id:'secret-turn'})
    +line('token_usage_record',{turn_id:'secret-turn',turn_token_usage:{input_tokens:17000,cached_input_tokens:3000,output_tokens:200}})
    +line('response_item',{type:'custom_tool_call',name:'exec',input:'await tools.exec_command({cmd:"secret"})'}));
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

test('中止表情可在任务清空后短播，手动操作立即中断', () => {
  const s = new StatusCycle(0);
  s.stoppedAt = 50;
  assert.equal(s.tick(100,empty,settings).pose.name,'stopped');
  assert.equal(s.tick(2350,empty,settings).pose,null);
  s.stoppedAt = 3000;
  s.interrupt(3050);
  assert.equal(s.tick(3100,empty,settings).pose,null);
});
