import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { DEFAULT_CHARACTER_ASSET, MARO_ASSET, KANNA_ASSET, KOKKORO_ASSET } from '../../src/shared/characters.js';
import { t } from '../../src/shared/i18n.js';

// 保留真实菜单生成和回调，只替换 Electron 的原生菜单外壳。
const stub = 'data:text/javascript,' + encodeURIComponent(
  'export const Menu={buildFromTemplate:items=>items},screen={},app={};');
const hooks = registerHooks({
  // 仅在此无界面用例中用内存菜单替代原生模块。
  resolve(specifier,context,next) {
    return specifier === 'electron' ? {shortCircuit:true,url:stub} : next(specifier,context);
  },
});
const { withMenus } = await import('../../src/main/companion/menus.js');
const { withInteraction } = await import('../../src/main/companion/interaction.js');
hooks.deregister();

// 模拟实际显示的角色和插件自带的动作列表。
function build(asset,pack,expressionsEnabled = true) {
  const Host = withMenus(class {});
  const messages = [];
  const pet = Object.assign(new Host(), {
    appearance:{asset,pack,settings:{expressionsEnabled}}, state:{scale:1},
    // 记录菜单选择，不创建系统窗口。
    show() {}, showExpression(name,options) { messages.push({name,...options}); },
    // 分开记录祈祷式编程与普通合掌。
    prayForCode() { messages.push('祈祷式编程'); },
  });
  const items = pet.buildMenu();
  return {messages, find:key=>items.find(item=>item.label===t(key))};
}

test('内置龙娘分开五种表情和九个动作，普通祈祷不触发祷文',()=>{
  const {messages,find}=build(DEFAULT_CHARACTER_ASSET);
  const faces=find('companion.expressions'), actions=find('companion.actions');
  assert.deepEqual(faces.submenu.map(item=>item.label),['发光','哭泣','爱心','呆住','晕晕']);
  assert.deepEqual(actions.submenu.map(item=>item.label),['蛋包饭','魔法书','打瞌睡','祈祷','降智','托腮思考','敲键盘','举起信封','举手庆祝']);
  for(const item of actions.submenu)item.click();
  assert.deepEqual(messages,['omurice','read','sleep','prayer','bonk','thinking','typing','waiting','celebrate'].map(name=>({name,preview:true})));
  find('companion.prayer-coding').click();
  assert.equal(messages.at(-1),'祈祷式编程');
  for(const key of ['companion.expressions','companion.actions'])
    assert.equal(build(DEFAULT_CHARACTER_ASSET,null,false).find(key).enabled,false);
});

test('其他内置角色保留原菜单，社区包只执行自己的同名动作，自定义图片没有可用动作',()=>{
  for(const asset of [MARO_ASSET,KANNA_ASSET,KOKKORO_ASSET]) {
    const {find}=build(asset);
    assert.equal(find('companion.expressions'),undefined);
    assert.equal(find('companion.prayer-coding').enabled,false);
    assert.equal(find('companion.actions').submenu.length,asset===MARO_ASSET?3:2);
  }
  const {messages,find}=build('dragon://app/plugin-assets/other.webp',{
    portrait:{motions:[{id:'read',name:'自带阅读'}]},
  });
  assert.equal(find('companion.expressions'),undefined);
  assert.equal(find('companion.prayer-coding'),undefined);
  const tools=find('companion.actions').submenu;
  assert.deepEqual(tools.map(item=>item.label),['自带阅读']);
  tools[0].click();
  assert.deepEqual(messages,[{name:'pack.read',preview:true}]);
  assert.equal(build('dragon://app/user-assets/custom.png').find('companion.actions').enabled,false);
});

test('关闭内置角色点击反馈后，第三方角色仍接收原始点击回调，插件气泡优先',()=>{
  const Host = withInteraction(class {});
  for(const [asset,characterId] of [[DEFAULT_CHARACTER_ASSET,'dragon'],[KOKKORO_ASSET,'kokkoro'],
    [KANNA_ASSET,'kanna'],[MARO_ASSET,'maro'],['dragon://app/plugin-assets/other.png','example.pixel-bot']]) {
    const played=[];
    const pet=Object.assign(new Host(), {
      appearance:{asset, settings:{characterId,statusTap:false}},
      gesture:{end:()=>({kind:'tap'})},
      // 仅保留消息接口，防止向真实窗口发送事件。
      windows:new Map([['character',{webContents:{send(){}}}]]),
      // 模拟点击后的气泡切换，不触发系统通知。
      toggleBubble(){},pollCursor(){},showExpression(name){played.push(name);},
    });
    pet.endGesture({});
    pet.pluginBubbleVisible=true;
    pet.endGesture({});
    assert.deepEqual(played,characterId==='example.pixel-bot'?['happy']:[],characterId);
  }
});
