import assert from 'node:assert/strict';
import test from 'node:test';
import { BONK_HIT, BONK_DURATION } from '../../src/shared/expression.js';
import { bonkFrame, droolFrame } from '../../src/renderer/dragon-bonk.js';
import { IdleActionCycle, IDLE_ACTIONS, IDLE_FACES, acceptsFace } from '../../src/renderer/idle-action-cycle.js';
import { normalizeSettings } from '../../src/core/settings.js';
import { leafPoint, titles, readDuration } from '../../src/renderer/dragon-book.js';
import { menuFrame, menuLanguage, menuText } from '../../src/renderer/skill-menu.js';
import { DURATIONS } from '../../src/shared/status-cycle.js';

test('旧循环迁移一次，两组开关和眨眼频率独立保存',()=>{
  const old=normalizeSettings({idleActionCycle:true,idleActionBlinks:5});
  assert.ok(old.idleFaceCycle && old.idleActionCycle);
  assert.equal(old.idleFaceBlinks,5);
  const s=normalizeSettings({...old,idleFaceCycle:false,idleActionRandom:true,idleFaceBlinks:'4'});
  assert.equal(s.idleFaceCycle,false);
  assert.equal(s.idleFaceBlinks,4);
  assert.equal(s.idleActionBlinks,5);
  assert.ok(!s.idleFaceRandom && s.idleActionRandom && s.idleActionCycle);
  assert.deepEqual(normalizeSettings(s),s);
});

test('两种循环分开计数，跳过道具不影响表情，随机不推进顺序',t=>{
  const face=new IdleActionCycle(), prop=new IdleActionCycle(IDLE_ACTIONS);
  assert.deepEqual(IDLE_ACTIONS,['omurice','read','sleep','prayer','bonk']);
  assert.deepEqual(IDLE_FACES,['sad','heart','white-eyes','spiral-eyes','happy']);
  // 在任务状态和时间变化时更新当前姿态与冷却。
  const tick=(cycle,...args)=>Array.from({length:3},()=>cycle.afterBlink(...args)).at(-1);
  assert.equal(tick(prop,true),null);
  assert.equal(tick(face),'sad');
  assert.equal(tick(prop),'omurice');
  for(const action of IDLE_ACTIONS) {
    for(const random of [false,true])
      assert.equal(tick(face,false,random,n=>acceptsFace(n,null,action)),null,action);
  }
  assert.equal(tick(face,false,false,n=>acceptsFace(n,{name:'skill'})),'heart');
  t.mock.method(Math,'random',()=>.01);
  assert.equal(tick(prop,false,true),'omurice');
  assert.equal(tick(face,false,true),'sad');
  assert.equal(tick(prop),'read');
  assert.equal(tick(face),'white-eyes');
});

test('循环表情可叠加睁眼工作状态，所有循环动作都保留自己的眼神',()=>{
  for(const name of ['think','command','computer','search','summon','skill','read','write','idea']) {
    assert.ok(acceptsFace('heart',{name}));
    assert.ok(!acceptsFace('prayer',{name}));
  }
  for(const pose of [{name:'wink'},{name:'think',closed:true},{name:'sleep'},{name:'stopped'}])
    assert.equal(acceptsFace('heart',pose),false);
  for(const face of IDLE_FACES) {
    assert.ok(acceptsFace(face,null));
    for (const name of ['skill','compact','paint']) assert.ok(acceptsFace(face,{name}));
    assert.equal(acceptsFace(face,{name:'compact',closed:true}),false);
    for(const action of IDLE_ACTIONS)
      assert.equal(acceptsFace(face,{name:'skill'},action),false,action);
  }
});

test('书名、翻页方向和技能菜单的时长独立',()=>{
  assert.equal(new Set(titles.map(lines=>lines.join(''))).size,20);
  assert.equal(readDuration,Math.max(...Object.values(DURATIONS)));
  assert.equal(leafPoint(0,1,0)[0],351);
  assert.equal(leafPoint(1,1,0)[0],-351);
  for(const v of [0,.5,1]) {
    for(let i=1;i<=20;i++)
      assert.ok(leafPoint(i/20,1,v)[0] < leafPoint((i-1)/20,1,v)[0]);
  }
  assert.equal(menuLanguage('zh-HK'),'zh');
  assert.equal(menuLanguage('ja-JP'),'en');
  assert.deepEqual(menuText.en[1],['Coding','Writing','Design','More']);
  assert.deepEqual([.6,1.5,2.3].map(t=>menuFrame(t).row),[0,1,2]);
  assert.equal(menuFrame(3.3).submenu,true);
  assert.equal(menuFrame(DURATIONS.skill/1000).alpha,0);
});

test('技能续时后保持展开，按剩余时间收起', () => {
  assert.equal(menuFrame(9, 4).alpha, 1);
  assert.equal(menuFrame(9, 4).submenu, true);
  assert.ok(Math.abs(menuFrame(12.8, .2).alpha - .5) < 1e-6);
  assert.equal(menuFrame(13, 0).alpha, 0);
});

test('降智只用摸鱼小龙，盘旋一周后触额、退场，再恢复眼睛',()=>{
  const first=bonkFrame(0), last=bonkFrame(6800);
  assert.ok(Math.hypot(first.x-last.x,first.y-last.y)<.001);
  assert.equal(first.alpha,0);
  let changes=0, previous=first;
  for(let t=10;t<=BONK_HIT;t+=10) {
    const frame=bonkFrame(t);
    assert.equal(frame.i,2);
    assert.equal(frame.impact,t===BONK_HIT);
    assert.equal(frame.drool,0);
    assert.ok(Math.hypot(frame.x-previous.x,frame.y-previous.y)<6);
    if (frame.hiddenByHead!==previous.hiddenByHead) changes++;
    previous=frame;
  }
  assert.equal(changes,2);
  assert.ok(bonkFrame(BONK_HIT+210).burst>.95);
  assert.equal(bonkFrame(BONK_HIT+600).alpha,0);
  assert.equal(bonkFrame(BONK_HIT+1100).drool,1);
  assert.equal(bonkFrame(BONK_DURATION).drool,0);
});

test('水痕拉细后回缩，分离的水滴继续加速下落，恢复眼神前消失',()=>{
  // 按指定时间取样，核对姿态和交接顺序。
  const at=t=>droolFrame(BONK_HIT+t);
  const early=at(400), hanging=at(950), pinch=at(1520), falling=at(1620), late=at(1720);
  assert.ok(early.length<hanging.length && hanging.length<pinch.length);
  assert.ok(hanging.neck>pinch.neck && pinch.neck>0);
  assert.equal(pinch.released,false);
  assert.equal(falling.released,true);
  assert.ok(falling.length<pinch.length && late.length<falling.length);
  assert.ok(late.dropY-falling.dropY>falling.dropY-pinch.dropY);
  assert.equal(at(2000).radius,0);
  assert.equal(bonkFrame(BONK_DURATION).drool,0);
});
