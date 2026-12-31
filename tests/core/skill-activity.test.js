import assert from 'node:assert/strict';
import test from 'node:test';
import { StatusActivity, petStatus } from '../../src/core/status-activity.js';
import { ToolActivity } from '../../src/core/status-tools.js';
import { readsSkill, skillSignal } from '../../src/core/skill-activity.js';
import { StatusCycle, selectTool } from '../../src/shared/status-cycle.js';
import { enabledToolActions, activityMode, STATUS_DEFAULTS } from '../../src/shared/status-expressions.js';

const guide={type:'CommandExecution',command:'pwd; Get-Content -LiteralPath "C:/demo/skills/my skill/SKILL.md" | Out-String',exit_code:0};
const plugin={type:'McpToolCall',server:'example',tool:'use',pluginId:'sample'};
const connector={type:'McpToolCall',server:'codex_apps',tool:'gmail.search'};
// 构造本轮工具发起事件。
const begin=input=>({type:'response_item',payload:{type:'custom_tool_call',name:'exec',input}});
// 构造对应的完成回执。
const end=item=>({type:'event_msg',payload:{type:'item_completed',started_at_ms:110,item}});

test('只认成功读取入口的操作，排除示例、目录、普通文件、失败和内部调用',()=>{
  assert.ok(skillSignal(guide));
  assert.ok(readsSkill(['bash','-lc','pwd && cat /skills/x/SKILL.md']));
  assert.ok(!skillSignal({...guide,exit_code:1}));
  assert.ok(!skillSignal({...guide,status:'running'}));
  for(const cmd of [null,[null],'rg SKILL.md','echo "cat /skills/a/SKILL.md"','cat /tmp/SKILL.md','cat $p/skills/a/SKILL.md'])
    assert.equal(readsSkill(cmd),false);
  for(const server of ['codex_app','node_repl','cua_repl']) assert.ok(!skillSignal({...plugin,server}));
});

test('三类信号的四种开关组合均保留可用通道',()=>{
  for(const item of [guide,connector,plugin,{...connector,tool:'other',connectorId:'mail'}]) {
    for(const [skill,command,want] of [[true,true,'skill'],[true,false,'skill'],[false,true,'command'],[false,false,undefined]]) {
      const settings={characterId:'dragon',statusSkill:skill,statusCommand:command};
      const enabled=new Set(enabledToolActions(settings));
      const options=new ToolActivity().read(end(item),300,enabled);
      assert.equal(selectTool(options,n=>enabled.has(n)),want);
      assert.equal(activityMode(settings),want?'tools':false);
      assert.equal(activityMode({...settings,characterId:'pack-1'}),false);
      assert.equal(activityMode({...settings,characterAsset:'custom.png'}),false);
    }
  }
});

test('同批普通命令可升级一次，重复回执、过期回执和专属动作不被技能覆盖',()=>{
  const tools=new ToolActivity();
  assert.deepEqual(tools.read(begin('await tools.exec_command({cmd:"git status"})'),100),['command']);
  assert.deepEqual(tools.read(end(guide),200),['skill','read','command']);
  assert.deepEqual(tools.read(end(guide),300),[]);
  const batch=new ToolActivity();
  const options=batch.read(begin('await Promise.all([tools.exec_command(),tools.mcp__codex_apps__github_get_pr_info(),tools.web__run()])'),100);
  assert.equal(selectTool(options,()=>true),'search');
  assert.equal(selectTool(options,n=>n!=='search'),'skill');
  assert.equal(selectTool(['computer',...options],()=>true),'computer');
  assert.deepEqual(batch.read(end(plugin),250),[]);
  assert.deepEqual(new ToolActivity().read(end(plugin),6500),[]);
});

test('技能可接替命令，同类续时后使用统一的五秒冷却',()=>{
  const settings={...STATUS_DEFAULTS,statusThink:false,statusSkill:true,statusCommand:true,statusComputer:true};
  const cycle=new StatusCycle(0);
  // 按指定时间取样，核对姿态和交接顺序。
  const at=(time,actions)=>cycle.tick(time,{turns:[{id:1,since:0}],level:0,tool:{id:time+1,time,actions}},settings).pose;
  assert.equal(at(0,['command']).name,'command');
  assert.equal(at(100,['command','skill']).name,'skill');
  assert.equal(at(5000,['skill','command']).end,13000);
  assert.equal(at(13000,['command']),null);
  assert.equal(at(17999,['skill']),null);
  assert.equal(at(18000,['skill']).name,'skill');
  assert.equal(at(18200,['computer']).name,'computer');
});

test('同一轮在一次扫描中收到多条工具记录时按优先级选择，不把旧候选带到下一批',()=>{
  const tracker = new StatusActivity();
  const turn = {home:'a',thread:'main',turn:'one',activity:true};
  // 在临时目录中读取本轮测试日志。
  const scan = (now, events) => {
    const snapshot = tracker.update(events.map(([time,...actions])=>({...turn,time,actions})),new Set(['a']),now);
    return petStatus(snapshot,{id:'a'},true,now).tool;
  };
  const tool = scan(400,[[100,'computer'],[200,'search'],[300,'skill','command'],[400,'command']]);
  assert.equal(selectTool(tool.actions,()=>true),'computer');
  assert.equal(selectTool(tool.actions,name=>name!=='computer'),'search');
  assert.equal(selectTool(tool.actions,name=>['skill','command'].includes(name)),'skill');
  assert.equal(selectTool(tool.actions,name=>name==='command'),'command');
  assert.deepEqual(scan(450,[[450,'command']]).actions,['command']);
  assert.deepEqual(scan(6000,[[600,'computer'],[5950,'skill']]).actions,['skill']);
});
