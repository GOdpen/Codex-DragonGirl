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
import { StatusActivity, petStatus } from '../../src/core/status-activity.js';
import { ToolActivity, predictActions, confirmedAction } from '../../src/core/status-tools.js';
import { activityMode, basicExpressionEnabled, enabledToolActions, masksQuotaShade, quotaDarkness, shadeEnabled, statusEnabled, statusQuota, loadLevel, STATUS_DEFAULTS } from '../../src/shared/status-expressions.js';
import { StatusCycle } from '../../src/shared/status-cycle.js';
import { statusClosure } from '../../src/renderer/status-art.js';

const settings = normalizeSettings(Object.fromEntries(Object.keys(STATUS_DEFAULTS).map(key=>[key,true])));
const work = { level: 0, turns: [{ id:1, since:0, output:30 }] };
const empty = { level: 0, turns: [] };
const busy = { ...work, level:2, quota:{remaining:5} };

// 旧偏好只保留原有反馈，新表情均需手动开启。
test('升级后默认关闭，禁用原表情、换角色或自定义图片都不接管', () => {
  assert.equal(statusEnabled(normalizeSettings()),false);
  for (const key of ['statusTap','statusSuccess','statusFailure']) {
    assert.equal(normalizeSettings()[key],true);
    assert.equal(normalizeSettings({[key]:false})[key],false);
  }
  assert.equal(Object.keys(STATUS_DEFAULTS).length,10);
  assert.equal(normalizeSettings().statusWink,false);
  assert.ok(statusEnabled(normalizeSettings({ statusSleep:true })));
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
  assert.equal(loadLevel(1,[{amount:700353}]),1);
  assert.equal(loadLevel(1,[{amount:12000},{amount:7999}]),1);
  assert.equal(loadLevel(1,[{amount:12000},{amount:8000}]),2);
  assert.equal(loadLevel(0,[{amount:12000},{amount:8000}]),0);
});

// 跨实例的同名对话要独立计数，子代理不参与。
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

// 接入已有日志时首个读数只作基线。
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

// 只分析静态可达的调用，不执行日志里的源码。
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

// 区分电脑控制、文件检索和普通命令。
test('控制工具触发电脑，普通 MCP 与命令不触发电脑，已知检索使用放大镜', () => {
  assert.equal(confirmedAction({type:'CommandExecution',parsed_cmd:[{type:'search'}]}),'search');
  assert.equal(confirmedAction({type:'CommandExecution',parsed_cmd:{some:true}}),'command');
  assert.deepEqual(predictActions('await tools.mcp__cua_repl__js_reset()'),[]);
  assert.equal(confirmedAction({type:'McpToolCall',server:'git'}),'command');
  const tools=new ToolActivity();
  const js={type:'response_item',payload:{type:'function_call',namespace:'mcp__cua_repl',name:'js'}};
  assert.deepEqual(tools.read(js,10),['computer']);
  js.payload.name='js_reset';
  assert.deepEqual(tools.read(js,20),[]);
});

// 按调用的开始时间归组，不依赖完成顺序。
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

// 用虚拟时间核对瞌睡、唤醒和中断。
test('睡眠可被任务、信封、手动打断，开关关闭后不补播', () => {
  const s=new StatusCycle(0);
  assert.equal(s.tick(599999,empty,settings).pose,null);
  assert.equal(s.tick(600000,empty,settings).pose.name,'sleep');
  assert.equal(s.tick(600100,empty,settings,true).pose,null);
  assert.equal(s.tick(1200100,empty,settings).pose.name,'sleep');
  assert.notEqual(s.tick(1200200,work,settings).pose?.name,'sleep');
  s.interrupt(1200300);
  assert.equal(s.tick(1800300,empty,{...settings,statusSleep:false}).pose,null);
  const rest=new StatusCycle(0);
  rest.tick(600000,empty,settings);
  assert.equal(rest.tick(611999,empty,settings).pose.name,'sleep');
  assert.equal(rest.tick(612000,empty,settings).pose,null);
});

// 用可重复的抽样结果验证每轮独立选择姿势。
test('思考开始时只选一次姿势，下一轮可以切换睁眼与闭眼', () => {
  for (const first of [.24,.25]) {
    const draws=[first,0,.49-first,0];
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

// 负载动作可与阴影叠加，但需遵守冷却时间。
test('低额度可叠加汗珠与火眼，火眼受到十秒门槛和一分钟冷却限制', () => {
  const s=new StatusCycle(0,()=>0), flags={...settings,statusThink:false};
  s.tick(0,busy,flags);
  assert.equal(s.tick(4999,busy,flags).sweat,null);
  const f=s.tick(10000,busy,flags);
  assert.equal(quotaDarkness(busy.quota,10000),.9);
  assert.equal(f.fire,10000);
  assert.equal(f.sweat,10000);
  assert.equal(s.tick(12999,busy,flags).fire,10000);
  assert.equal(s.tick(13000,busy,flags).fire,null);
  assert.equal(s.tick(14999,busy,flags).sweat,10000);
  assert.equal(s.tick(15000,busy,flags).sweat,null);
  assert.equal(s.tick(69999,busy,flags).fire,null);
  assert.equal(s.tick(70000,busy,flags).fire,70000);
  assert.equal(s.tick(70100,empty,flags).fire,null);
});

// 只开额度阴影不应读取额外工具事件。
test('黑眼圈独立于临时表情，额度过期、恢复或无数据不显示', () => {
  for (const name of ['stopped','white-eyes','spiral-eyes','omurice'])
    assert.equal(masksQuotaShade(name),true);
  for (const name of [null,'blink','happy','sad','heart','sweat','fire','search','computer','think','sleep','prayer','command'])
    assert.equal(masksQuotaShade(name),false);
  assert.deepEqual([100,50,30,15,5,0].map(remaining=>quotaDarkness({remaining},1)),[0,0,.4,.7,.9,1]);
  assert.equal(quotaDarkness({remaining:5,expires:50},50),0);
  assert.equal(quotaDarkness(null,50),0);
  assert.equal(activityMode(normalizeSettings()),false);
  for (const expressionsEnabled of [true,false]) {
    const shadeOnly=normalizeSettings({expressionsEnabled,statusCircles:true});
    assert.equal(shadeEnabled(shadeOnly),true);
    assert.equal(statusEnabled(shadeOnly),false);
    assert.equal(activityMode(shadeOnly),false);
    assert.equal(shadeEnabled({...shadeOnly,characterId:'maro'}),false);
  }
  assert.equal(activityMode(normalizeSettings({idleActionCycle:true})),false);
  assert.equal(activityMode(normalizeSettings({statusComputer:true})),'tools');
});

// 关闭的候选不参与随机选取。
test('动作候选去重抽取，关闭的分项不参与，手动接管后不重放', () => {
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
  for (const [name,duration] of Object.entries({computer:10000,command:6000,search:6000})) {
    const cycle = new StatusCycle(0,()=>0);
    const first = {...work,tool:{id:1,time:0,actions:[name]}};
    assert.equal(cycle.tick(0,first,flags).pose.end,duration);
    assert.equal(cycle.tick(2000,first,flags).pose.end,duration);
    const time = duration-1000;
    const next = {...work,tool:{id:2,time,actions:['search',name]}};
    const renewed = cycle.tick(time,next,flags).pose;
    assert.equal(renewed.name,name);
    assert.equal(renewed.start,0);
    assert.equal(renewed.end,time+duration);
    assert.equal(cycle.tick(time+duration-1,work,flags).pose.name,name);
    assert.equal(cycle.tick(time+duration,work,flags).pose,null);
  }
});

// 验证闭眼动作在续时边界连续。
test('命令行淡出时续时保持眼睑连续，过期事件不续时，任务结束与手动打断立即收起', () => {
  const flags = {...settings,statusThink:false};
  const first = {...work,tool:{id:1,time:0,actions:['command']}};
  const next = {...work,tool:{id:2,time:5900,actions:['command']}};
  const cycle = new StatusCycle(0);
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

// 在临时目录中验证真实 Worker 的消息边界和隐私。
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
test('只开搜索时，命令预测不遮蔽五秒内确认的文件搜索', () => {
  const tools = new ToolActivity(), enabled = new Set(['search']);
  const begin = { type: 'response_item', payload: { type: 'custom_tool_call', name: 'exec',
    input: "await tools.exec_command({cmd: 'rg needle .'})" } };
  const end = { type: 'event_msg', payload: { type: 'item_completed', started_at_ms: 120,
    item: { type: 'CommandExecution', parsed_cmd: [{ type: 'search' }] } } };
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
    const needed = entries.filter(file => file === module || file.startsWith(path.join('node_modules', 'acorn') + path.sep));
    assert.ok(needed.includes(module));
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
  monitor.settings = normalizeSettings({ statusCommand: true, statusTap: false });
  await monitor.saveSettings({ ...monitor.settings, statusCommand: false, statusSearch: true }, { refreshUsage: false });
  assert.deepEqual(messages.map(row => row.tools), [['search']]);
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
  assert.deepEqual(messages.at(-1).tools, []);
  await monitor.saveSettings({ ...monitor.settings, characterAsset: '' }, { refreshUsage: false });
  assert.deepEqual(messages.at(-1).tools, ['search']);
});
