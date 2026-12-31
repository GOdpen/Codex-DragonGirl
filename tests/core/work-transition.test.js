import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeSettings} from '../../src/core/settings.js';
import {COOLDOWN_MS,DURATIONS,StatusCycle,selectTool} from '../../src/shared/status-cycle.js';
import {WorkTransition,ENTER_MS,LEAVE_MS,leaveWeight,propDrop} from '../../src/shared/work-transition.js';
import {classify} from '../../src/core/file-action.js';
import {ToolActivity,predictActions} from '../../src/core/status-tools.js';
import {activityMode, STATUS_DEFAULTS} from '../../src/shared/status-expressions.js';
const work={turns:[{id:1,since:0}],level:0};
const flags={statusThink:false,statusSweat:false,statusWink:false,statusSummon:true};
const live={...flags,statusCooldown:false};
// 按指定时间取样，核对姿态和交接顺序。
const at=(c,t,name,s=live,id=t+1)=>c.tick(t,{...work,tool:{id,time:t,turn:1,actions:[name]}},s).pose;
test('双向打断的停顿期间，新调用接管一次，过期和重复调用不拦住循环',()=>{
  for (const statusCooldown of [true,false]) {
    const cycle=new StatusCycle(0);
    const s={...flags,statusCooldown,idleOverridesStatus:true,statusOverridesIdle:true};
    const status={...work,tool:{id:1,time:350,turn:1,actions:['command']}};
    assert.equal(cycle.canInterruptIdle(400,status,s),true);
    assert.equal(cycle.tick(400,status,s,false,true).pose.name,'command');
    assert.equal(cycle.canInterruptIdle(450,status,s),false);
    assert.equal(cycle.tick(6500,status,s).pose,null);
    assert.equal(cycle.canInterruptIdle(6500,{...status,tool:{...status.tool,id:2}},s),false);
  }
});

test('待机动作不轮询任务，汗珠按负载开始与冷却时间唤醒',()=>{
  const cycle=new StatusCycle(0);
  const s={...flags,statusSweat:true,statusThink:true};
  cycle.interrupt(10,null,true,s,0);
  assert.equal(cycle.nextSweatAt(s),Infinity);
  cycle.interrupt(100,null,true,s,2);
  assert.equal(cycle.nextSweatAt(s),5100);
  assert.equal(cycle.interrupt(5100,null,true,s,2).sweat,5100);
  assert.equal(cycle.interrupt(10100,null,true,s,2).sweat,null);
  assert.equal(cycle.nextSweatAt(s),15100);
  cycle.interrupt(10150,null,true,s,0);
  assert.equal(cycle.nextSweatAt(s),Infinity);
});

test('静态和空闲状态只在动作结束、思考或汗珠到期时唤醒',()=>{
  const cycle=new StatusCycle(0);
  const busy={...work,level:2};
  assert.equal(cycle.nextDelay(100,work,flags),Infinity);
  assert.equal(cycle.nextDelay(100,work,{...flags,statusThink:true}),2900);
  const s={...flags,statusSweat:true};
  const frame=cycle.tick(100,{...busy,tool:{id:1,time:100,turn:1,actions:['command']}},s);
  assert.equal(cycle.nextDelay(100,busy,s,frame.pose),5000);
  assert.equal(cycle.tick(5100,busy,s).sweat,5100);
  const idle=cycle.tick(10100,busy,s);
  assert.equal(idle.sweat,null);
  assert.equal(cycle.nextDelay(10100,busy,s),5000);
  cycle.tick(11000,{turns:[],level:0},s);
  assert.equal(cycle.nextDelay(11000,{turns:[]},s),Infinity);
});
test('旧设置沿用原打断方向，独立设置保存后四种组合互不改写',()=>{
  assert.equal(normalizeSettings().statusOverridesIdle,true);
  for (const idleOverridesStatus of [true,false]) {
    assert.equal(normalizeSettings({idleOverridesStatus}).statusOverridesIdle,!idleOverridesStatus);
    for (const statusOverridesIdle of [true,false]) {
      const s=normalizeSettings(normalizeSettings({idleOverridesStatus,statusOverridesIdle,statusPaint:true}));
      assert.equal(s.idleOverridesStatus,idleOverridesStatus);
      assert.equal(s.statusOverridesIdle,statusOverridesIdle);
      const status={...work,tool:{id:2,time:100,turn:1,actions:['paint']}};
      const cycle=new StatusCycle(0);
      assert.equal(cycle.canInterruptIdle(150,status,s),statusOverridesIdle);
      assert.equal(cycle.canInterruptIdle(150,status,{...s,statusCooldown:false}),statusOverridesIdle);
    }
  }
});

test('冷却、禁用、跨轮、过期与重复的调用不会先清空待机道具',()=>{
  const cycle=new StatusCycle(0);
  const s={...flags,statusOverridesIdle:true,statusPaint:true};
  const tool={id:2,time:150,turn:1,actions:['paint']};
  const status={...work,tool};
  assert.equal(cycle.canInterruptIdle(200,status,{...s,statusPaint:false}),false);
  assert.equal(cycle.canInterruptIdle(200,{...status,turns:[]},s),false);
  assert.equal(cycle.canInterruptIdle(5150,status,s),false);
  at(cycle,0,'read',s,1);
  cycle.interrupt(100,null,true,s);
  assert.equal(cycle.canInterruptIdle(200,status,s),false);
  assert.equal(cycle.canInterruptIdle(200,status,{...s,statusCooldown:false}),true);
  cycle.consumeTool(tool);
  assert.equal(cycle.canInterruptIdle(200,status,{...s,statusCooldown:false}),false);
});

test('已有表情时思考、命令和压缩选择睁眼版本，同一动作续时不换眼神',()=>{
  for (const name of ['think','command','compact']) {
    const cycle=new StatusCycle(0,()=>0);
    const status={...work,tool:name==='think'?null:{id:1,time:3000,turn:1,actions:[name]}};
    const pose=cycle.tick(3000,status,{...live,statusThink:true},false,false,true).pose;
    assert.equal(pose.name,name);
    assert.equal(pose.closed,false);
    if (status.tool) assert.equal(at(cycle,3100,name,live,2).closed,false);
  }
});
test('新开关默认开启，不会单独启用任务线程，关闭后可保存',()=>{
 assert.equal(normalizeSettings().statusCooldown,true);
 const disabled = Object.fromEntries(Object.keys(STATUS_DEFAULTS).map(key => [key, false]));
 assert.equal(activityMode(normalizeSettings({...disabled,statusCooldown:true})),false);
 assert.equal(activityMode(normalizeSettings()),'tools');
 assert.equal(normalizeSettings({statusCooldown:false}).statusCooldown,false);
});
test('冷却从播放结束起算，所有工具同一间隔，关闭不残留时间门槛',()=>{
 for(const a of ['compact','paint','read','write','command','computer','skill','search']){
   const c=new StatusCycle(0);
   assert.equal(at(c,0,a,flags).name,a);
   const next=DURATIONS[a]+COOLDOWN_MS;
   assert.equal(at(c,next-1,a,flags),null);
   assert.equal(at(c,next,a,flags).name,a);
   assert.equal(at(c,next+DURATIONS[a]+1,'command',live).name,'command');
 }
});
test('实时模式下低优先级也可接手，连续读取保留原相位，重复快照不续时',()=>{
 const c=new StatusCycle(0);
 for(const [i,name] of ['compact','paint','computer','read','write','command','read'].entries())
   assert.equal(at(c,i*200,name).name,name);
 assert.equal(at(c,1450,'read').start,1200);
 assert.equal(at(c,1600,'read',live,1451).end,1450+DURATIONS.read);
 assert.equal(at(c,1700,'write').name,'write');
});
test('实时模式按最新事件，同一个事件仍按工具优先级选择',()=>{
 const tool={id:4,turn:1,time:150,actions:['computer','command','read'],latest:['command','read']};
 assert.equal(new StatusCycle(0).tick(200,{...work,tool},live).pose.name,'read');
 assert.equal(new StatusCycle(0).tick(200,{...work,tool},flags).pose.name,'computer');
 assert.equal(selectTool(['command','write','read'],()=>true),'write');
 assert.equal(selectTool(['read','skill','command'],()=>true),'skill');
});
test('任务结果从当前强度退场，眼睑、道具与工作切换共用同一条曲线',()=>{
 const s=new WorkTransition();
 s.frame({name:'command',start:0},0);
 const target={name:'computer',start:500};
 assert.equal(leaveWeight(-1),1);
 assert.equal(leaveWeight(LEAVE_MS/2),.5);
 assert.deepEqual([0,85,170].map(ms=>propDrop(leaveWeight(ms))),[0,33,66]);
 // 退到一半又收到结果通知时，从当前高度继续收起。
 assert.equal(propDrop(leaveWeight(85)*leaveWeight(85)),49.5);
 assert.equal(leaveWeight(LEAVE_MS+1),0);
 for (const ms of [0,33,66,99,132,165,LEAVE_MS])
   assert.equal(s.frame(target,500+ms).weight,leaveWeight(ms));
});
test('分身与悬浮提示只在打断时下沉，正常结束、新动作入场和静态模式不额外下沉',()=>{
 for(const name of ['summon','idea','think','skill']){
   const s=new WorkTransition(),pose={name,start:0},next={name:'computer',start:500};
   assert.equal(s.frame(pose,0).exitProgress,0);
   assert.equal(s.frame(null,400).exitProgress,0);
   s.frame(pose,410);
   s.frame(next,500);
   assert.equal(s.frame(next,585).exitProgress,.5);
   assert.equal(s.frame(next,670).exitProgress,0);
   assert.equal(s.frame(next,760).exitProgress,0);
   assert.equal(s.frame(pose,770,true).exitProgress,0);
 }
});

test('退场时多次插入只进场最后的动作，动画曲线连续，不保留过期目标',()=>{
 const s=new WorkTransition(),read={name:'read',start:0},write={name:'write',start:500},last={name:'command',start:580};
 s.frame(read,0);
 assert.equal(s.frame(write,500).weight,1);
 const mid=s.frame(last,585);
 assert.equal(mid.pose,read);assert.equal(mid.weight,.5);
 assert.equal(s.frame(last,500+LEAVE_MS).weight,0);
 const end=s.frame(last,500+LEAVE_MS+ENTER_MS);
 assert.equal(end.pose,last);assert.equal(end.weight,1);
 assert.equal(s.frame(null,930).pose,null);
 assert.equal(s.frame(read,1000,true).weight,1);
});
test('快速返回读动作，保留卷轴展开位置，透明度不跳变',()=>{
 const s=new WorkTransition();
 s.frame({name:'read',start:0},0);
 s.frame({name:'write',start:800},800);
 const back=s.frame({name:'read',start:885},885);
 assert.equal(back.pose.start,0);
 assert.ok(Math.abs(back.weight-.5)<.001);
});
test('命令开始与回执只播一次，动态参数可通过完成回执升级',()=>{
 const t=new ToolActivity();
 // 构造用于分类的工具调用，不执行命令。
 const call=cmd=>({type:'response_item',payload:{type:'custom_tool_call',name:'exec',input:'await tools.exec_command({cmd:'+cmd+'})'}});
 const end={type:'event_msg',payload:{type:'item_completed',item:{type:'CommandExecution',command:['bash','-lc','ls -la']}}};
 assert.deepEqual(t.read(call('"ls -la"'),10),['read','command']);
 assert.deepEqual(t.read(end,20),[]);
 assert.deepEqual(t.read(call('someVariable'),30),['command']);
 assert.deepEqual(t.read(end,40),['read','command']);
 assert.deepEqual(t.read(end,50),[]);
 assert.deepEqual(predictActions('tools.apply_patch("...")'),['write']);
 assert.equal(classify('echo "ls"'),'command');
 assert.equal(classify('ls > x.txt'),'write');
});
test('高负载与思考关闭冷却仍须满足原触发条件；不逐帧重置',()=>{
 const s=new StatusCycle(0),settings={...live,statusSweat:true,statusThink:true};
 // 在任务状态和时间变化时更新当前姿态与冷却。
 const tick=t=>s.tick(t,{...work,level:2},settings);
 assert.equal(tick(0).pose,null);
 assert.equal(tick(3000).pose.start,3000);
 assert.equal(tick(5000).sweat,5000);
 assert.equal(tick(9999).sweat,5000);
 assert.equal(tick(10000).sweat,10000);
 assert.equal(tick(11000).pose.start,11000);
});
test('实时模式中眨眼不拖住召唤，更晚的工具接手后不回放旧召唤',()=>{
 const c=new StatusCycle(0);
 const s={...live,statusWink:true};
 const state={turns:[{id:1,since:50,started:true}],summon:{id:2,turn:1,time:60},tool:{id:3,turn:1,time:60,actions:['command']}};
 assert.equal(c.tick(70,state,s).pose.name,'summon');
 const newer={...state,tool:{id:4,turn:1,time:90,actions:['read']}};
 assert.equal(c.tick(100,newer,s).pose.name,'read');
 assert.equal(c.tick(1800,newer,s).pose.name,'read');
});
test('快速来回切换不会连续闪现多种道具，入场的动作有完整抬手时间',()=>{
 const x=new WorkTransition(),read={name:'read',start:0},write={name:'write',start:510};
 x.frame(read,0);x.frame(write,510);
 assert.equal(x.frame(write,680).weight,0);
 for(let i=1;i<ENTER_MS;i+=12){
   const f=x.frame({name:i%3?'command':'computer',start:680+i},680+i);
   assert.equal(f.pose.name,'write');
   assert.ok(f.weight>0 && f.weight<1);
 }
 assert.equal(x.frame(read,910).weight,1);
 assert.equal(x.frame(read,1080).pose.name,'read');
 x.reset();
 assert.equal(x.frame(write,1090).weight,1);
});

test('读写按实际命令分类，不把参数里的示例或错误输出误判为写文件', () => {
  for (const cmd of ['ls -la', 'rg foo . 2>/dev/null', 'dir /b', 'cat abc 2>&1',
    ['bash','-lc','ls -l'], ['pwsh.exe','-NoProfile','-Command','Get-Content notes.md'],
    'cd src && /usr/bin/ls', 'ls # example > path']) assert.equal(classify(cmd), 'read', String(cmd));
  for (const cmd of ['ls > files.txt', 'sed -i s/a/b/ file', 'Set-Content x y', 'apply_patch',
    'cat a | Out-File b', ['touch','new file']]) assert.equal(classify(cmd), 'write', String(cmd));
  for (const cmd of ['echo "ls > file"', 'npm test', ['echo','x; ls'], ['echo','>','a'],
    ['other','-c','ls'], 'echo hello # ; ls', 'echo $(ls)', [], null]) {
    assert.equal(classify(cmd), 'command', String(cmd));
  }
});

test('直接工具调用、完成回执和分项关闭时的回退', () => {
  const tools = new ToolActivity();
  // 构造用于分类的工具调用，不执行命令。
  const call = (name, args) => ({type:'response_item', payload:{type:'function_call',name,arguments:args}});
  // 生成相应工具的完成回执。
  const done = item => ({type:'event_msg',payload:{type:'item_completed',item}});
  assert.deepEqual(tools.read(call('exec_command','{"cmd":"ls -a"}'),10), ['read','command']);
  assert.deepEqual(tools.read(done({type:'CommandExecution',command:'ls -a'}),20), []);
  assert.deepEqual(tools.read(call('shell',{command:['bash','-lc','cat README.md']}),30,new Set(['command'])), ['command']);
  assert.deepEqual(tools.read(call('exec_command','{'),40), ['command']);
  assert.deepEqual(tools.read(call('apply_patch',''),50), ['write']);
  assert.deepEqual(tools.read(done({type:'FileChange'}),60), []);
  assert.deepEqual(tools.read(call('apply_patch',''),70,new Set(['command'])), []);
});

test('实时读写切换不打断同一波汗珠，结束任务后及时清理', () => {
  const cycle = new StatusCycle(0);
  const settings = {...live, statusSweat:true};
  // 推进测试时钟并提交当前批次的动作。
  const step = (time,name) => cycle.tick(time,{...work, level:2,
    tool:{turn:1,id:time+1,time,actions:[name]}},settings);
  step(0,'read');
  assert.equal(step(5000,'read').sweat,5000);
  const a = step(5800,'write'), b = step(6900,'read');
  assert.equal(a.pose.name,'write');
  assert.equal(b.pose.name,'read');
  assert.equal(a.sweat,5000);
  assert.equal(b.sweat,5000);
  assert.ok(b.sweatIntensity > a.sweatIntensity);
  assert.equal(cycle.tick(7000,{turns:[]},settings).sweat,null);
});

test('实时待机接管从停顿开始冻结工具，结束时只接最新有效动作，随机和顺序一致', () => {
  for (const idleActionRandom of [false,true]) {
    const s = {...live,idleActionCycle:true,idleActionRandom,idleOverridesStatus:true};
    const cycle = new StatusCycle(0);
    // 构造本轮的带时间戳动作。
    const event = (time,name) => ({time,id:time,turn:1,actions:[name]});
    assert.equal(at(cycle,100,'read',s,100).name,'read');
    const early = event(550,'write');
    assert.equal(cycle.tick(600,{...work,tool:early},s,false,true).pose.name,'read');
    cycle.interrupt(950,early,true,s);
    for (let time=1000;time<=5000;time+=20) {
      cycle.interrupt(time,event(time,time%40 ? 'compact':'command'),true,s);
      assert.equal(cycle.pose,null);
    }
    const last = {...event(5050,'compact'),latest:['paint']};
    cycle.interrupt(5100,last,true,s);
    const result = cycle.tick(5200,{...work,tool:last},s).pose;
    assert.equal(result.name,'paint');
    assert.equal(result.start,5200);
    cycle.interrupt(5500,last,true,s);
    assert.equal(cycle.tick(5600,{...work,tool:last},s).pose,null);
  }
});

test('待机结束跳过过期或跨轮调用，手动接管、冷却模式和禁用打断均不补播', () => {
  const s = {...live,idleActionCycle:true,idleOverridesStatus:true};
  const tool = {id:2,time:100,actions:['paint'],turn:1};
  for (const [settings,automatic,time,turn] of [[s,true,5100,1],[s,true,200,2],[s,false,200,1],
    [{...s,statusCooldown:true},true,200,1],[{...s,idleOverridesStatus:false},true,200,1]]) {
    const cycle = new StatusCycle(0);
    cycle.interrupt(110,tool,automatic,settings);
    assert.equal(cycle.tick(time,{...work,tool:{...tool,turn}},settings).pose,null);
  }
  const cycle = new StatusCycle(0);
  cycle.interrupt(110,tool,true,s);
  assert.equal(cycle.tick(120,{...work,tool}, {...s,statusPaint:false}).pose,null);
  assert.equal(cycle.tick(140,{...work,tool},s).pose,null);
  const summon={id:3,time:150,turn:1};
  assert.equal(cycle.hasNewFeedback(160,{...work,summon},s),true);
  assert.equal(cycle.tick(160,{...work,summon},s,false,true).pose.name,'summon');
});
