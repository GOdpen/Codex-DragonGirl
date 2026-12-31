import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSettings } from '../../src/core/settings.js';
import { StatusActivity, petStatus } from '../../src/core/status-activity.js';
import { StatusCycle } from '../../src/shared/status-cycle.js';
import { WorkTransition } from '../../src/shared/work-transition.js';
import { coversNaturalBlink, masksQuotaShade, quotaDarkness, statusKey } from '../../src/shared/status-expressions.js';
import { IDLE_ACTIONS, IdleActionCycle, acceptsFace, statusFade } from '../../src/renderer/idle-action-cycle.js';

const tools = ['read','write','search','command','computer','skill','compact','paint'];
const settings = normalizeSettings({
  ...Object.fromEntries(tools.map(name => [statusKey(name),true])),
  statusCooldown:false, statusSweat:true, statusCircles:true,
  idleFaceCycle:true, idleFaceRandom:true, idleActionCycle:true, idleActionBlinks:4, idleActionRandom:true, idleOverridesStatus:true,
});
// 构造带有实例和轮次标识的主任务。
const task = (thread, time) => ({home:'fixture',thread,turn:'turn-'+thread,time});
const homes = new Set(['fixture']);

// 走任务快照与账户周窗口。短期窗口故意给出相反的数值，防止把小时额度读成周额度。
function simulation(count,remaining) {
  const activity = new StatusActivity();
  const week = {minutes:10080,remaining,resetsAt:40000};
  const instance = {id:'fixture',quota:{buckets:[{id:'codex',windows:[{minutes:300,remaining:100-remaining},week]}]}};
  let snapshot;
  // 使用指定的模拟时间更新状态并读取快照。
  function update(time,events) {
    snapshot = activity.update(events,homes,time) ?? snapshot;
    return petStatus(snapshot,instance,true,time);
  }
  const batch = Array.from({length:count},(_,i)=>({...task('t'+i,0),start:true}));
  update(0,batch);
  return {
    // 推进测试时钟并提交当前批次的动作。
    step(time,...names) {
      return update(time,names.map(name=>({...task('t0',time),activity:true,actions:[name]})));
    },
    // 发送任务结束事件，检查是否还会补播。
    finish(time) {
      return update(time,batch.map(event=>({...event,time,start:false,terminal:true})));
    },
  };
}

test('无冷却并发压力：汗珠、周额度、随机表情、待机打断和最新工具交接', t => {
  // 固定抽样，保证每次都能复现爱心眼和蛋包饭。
  const random = t.mock.method(Math,'random',()=>.25);
  for (const count of [1,2,4]) for (const remaining of [50,25,5,0]) {
    const sim = simulation(count,remaining);
    const cycle = new StatusCycle(0,()=>.8), transition = new WorkTransition();
    const faces = new IdleActionCycle(), idle = new IdleActionCycle(IDLE_ACTIONS);
    idle.setFrequency(settings.idleActionBlinks);
    const expected = [1,2,4].indexOf(count);
    const seen = new Set();
    let face;
    // 每 20 毫秒一个事件，先让八种道具逐项出现，再连续改变目标。
    for (let time=0; time<20000; time+=20) {
      const name = tools[Math.floor(time/(time<16000 ? 1000 : 20))%tools.length];
      const data = sim.step(time,name);
      const frame = cycle.tick(time,data,settings);
      const {pose,weight} = transition.frame(frame.pose,time);
      assert.equal(frame.pose.name,name);
      assert.ok(weight>=0 && weight<=1);
      assert.equal(data.level,expected);
      assert.equal(quotaDarkness(data.quota,time),1-remaining/50);
      assert.equal(frame.sweat,expected && time>=5000 ? time-time%5000 : null);
      if (time===12800) assert.equal(frame.sweatIntensity,[0,.35,1][expected]);
      if (weight===1) seen.add(pose.name);
      if ([3500,7100,10700].includes(time)) {
        assert.ok(!coversNaturalBlink(pose));
        assert.equal(idle.afterBlink(),null);
        if (faces.dueOnNextBlink) assert.ok(acceptsFace('heart',pose));
        else faces.afterBlink();
      }
      if (time===11600) {
        random.mock.mockImplementation(()=>.25);
        face = faces.afterBlink(false,settings.idleFaceRandom,n=>acceptsFace(n,pose));
        assert.equal(face,'heart');
      }
      if (time>=11600 && time<15100) {
        assert.ok(acceptsFace(face,pose));
        assert.equal(masksQuotaShade(face),false);
      }
    }
    assert.deepEqual(seen,new Set(tools));
    assert.ok(idle.dueOnNextBlink && settings.idleOverridesStatus && !cycle.protectsFeedback);
    const prior = cycle.pose;
    for (let time=20000; time<20900; time+=20) {
      const frame = cycle.tick(time,sim.step(time,'read'),settings,false,true);
      assert.equal(frame.pose,prior);
      if (time===20720) assert.equal(statusFade(20900-time),.5);
    }
    random.mock.mockImplementation(()=>.1);
    const prop = idle.afterBlink(false,settings.idleActionRandom);
    assert.equal(prop,'omurice');
    assert.ok(!acceptsFace(face,null,prop) && masksQuotaShade(prop));
    transition.reset();
    for (let time=20900; time<24500; time+=20) {
      const data = sim.step(time,tools[(time/20)%tools.length]);
      cycle.interrupt(time,data.tool,true,settings,data.level);
      assert.equal(cycle.pose,null);
    }
    const last = sim.step(24500,'compact','write','paint');
    const resume = cycle.tick(24500,last,settings);
    assert.equal(transition.frame(resume.pose,24500).pose.name,'paint');
    assert.equal(cycle.tick(24600,last,settings).pose.end,resume.pose.end);
    assert.equal(resume.sweat,expected ? 20000 : null);
    assert.equal(cycle.tick(25000,sim.step(25000),settings).sweat,expected ? 25000 : null);
    assert.equal(cycle.tick(27300,sim.step(27300),settings).sweatIntensity,[0,.35,1][expected]);
    const done = sim.finish(27500);
    const clear = cycle.tick(27500,done,settings);
    assert.equal(clear.sweat,null);
    assert.equal(transition.frame(clear.pose,27500).pose,null);
    assert.equal(quotaDarkness(done.quota,27500),1-remaining/50);
    assert.equal(quotaDarkness(done.quota,40000),0);
  }
});

test('待机期间负载下降或归零，恢复工作时不继承旧的高负载时长', () => {
  for (const level of [0,1]) {
    const cycle = new StatusCycle(0);
    const busy = {level:2,turns:[{id:1,since:0}]};
    cycle.tick(0,busy,settings);
    cycle.tick(10000,busy,settings);
    assert.equal(cycle.tick(12500,busy,settings).sweatIntensity,1);
    cycle.interrupt(13000,null,true,settings,2);
    cycle.interrupt(14000,null,true,settings,level);
    const next = {level:2,turns:[{id:2,since:16000}]};
    const resumed = cycle.tick(16000,next,settings);
    if (level===0) {
      assert.equal(resumed.sweat,null);
      assert.equal(cycle.tick(20999,next,settings).sweat,null);
      assert.equal(cycle.tick(21000,next,settings).sweat,21000);
    } else {
      assert.equal(cycle.tick(18300,next,settings).sweatIntensity,.35);
    }
  }
});

test('自动待机只接管道具，出汗的进度、强度和冷却与未打断时一致', () => {
  for (const statusCooldown of [true,false]) {
    const config = {...settings,statusCooldown};
    const busy = {level:2,turns:[{id:1,since:0}]};
    const normal = new StatusCycle(0), idle = new StatusCycle(0);
    for (let now=0; now<22000; now+=100) {
      const {sweat,sweatIntensity} = normal.tick(now,busy,config);
      const frame = now>=3400 && now<17300
        ? idle.interrupt(now,null,true,config,busy.level)
        : idle.tick(now,busy,config);
      assert.equal(frame.sweat,sweat);
      assert.equal(frame.sweatIntensity,sweatIntensity);
    }
    const off = idle.interrupt(22000,null,true,{...config,statusSweat:false},busy.level);
    assert.equal(off.sweat,null);
    assert.equal(idle.tick(22100,busy,config).sweat,null);
  }
});

test('单任务用量突增时独立刷新周额度，缓存、额度重置、等待和用量过期互不串扰', () => {
  const activity = new StatusActivity(), cycle = new StatusCycle(0);
  const week = {minutes:10080,remaining:5,resetsAt:9000};
  const instance = {id:'fixture',quota:{buckets:[{id:'codex',windows:[week]}]}};
  let snapshot;
  // 记录当前时刻的事件和负载变化。
  function sample(time,event) {
    const events = event ? [{...task('t0',time),...event}] : [];
    snapshot = activity.update(events,homes,time) ?? snapshot;
    const data = petStatus(snapshot,instance,true,time);
    const {sweat} = cycle.tick(time,data,settings);
    return [data.level,sweat,quotaDarkness(data.quota,time)];
  }
  // 构造累计输入量，按增量计算实际负载。
  const usage = input => ({activity:true,usage:{input,cached:30000,output:0}});
  assert.deepEqual(sample(0,{start:true,...usage(30000)}),[0,null,.9]);
  assert.deepEqual(sample(1000,usage(42000)),[1,null,.9]);
  assert.deepEqual(sample(2000,usage(50000)),[2,null,.9]);
  assert.deepEqual(sample(6000),[2,6000,.9]);
  assert.deepEqual(sample(9000),[2,6000,0]);
  week.remaining = 100;
  week.resetsAt = 100000;
  assert.deepEqual(sample(10000),[2,6000,0]);
  const approval = {event:'approval',request:'test'};
  assert.deepEqual(sample(10500,approval),[0,null,0]);
  assert.deepEqual(sample(11000,{...approval,resolved:true}),[2,null,0]);
  assert.deepEqual(sample(16000),[2,16000,0]);
  week.remaining = 25;
  assert.deepEqual(sample(61000),[1,61000,.5]);
  assert.deepEqual(sample(62000),[0,null,.5]);
});
