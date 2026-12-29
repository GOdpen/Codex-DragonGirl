import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { STATUS_DEFAULTS } from '../../src/shared/status-expressions.js';

// 只载入工作区内的静态资源。用内存里的任务与额度驱动真实角色页，不启动桌宠、不读用户数据。
const root = fileURLToPath(new URL('../../', import.meta.url));
const origin = 'https://dragon.invalid';
const target = process.env.DRAGONGIRL_STATUS_SCREENSHOTS;
if (process.env.PWDEBUG) throw Error('仅支持无头验收');
if (target) await fs.mkdir(target, { recursive: true });
const browser = await chromium.launch({ headless: true, channel: process.env.DRAGONGIRL_HEADLESS_CHANNEL || undefined });
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 960 } });
  page.setDefaultTimeout(8000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    const file = url.pathname.slice(1);
    if (url.origin !== origin || !/^(src|locales|assets|plugins)\//.test(file)) return route.abort();
    const absolute = path.join(root,file);
    if (!absolute.startsWith(root)) return route.abort();
    // 用拦截的本地地址替代 Electron 自定义协议。管理页只初始化待测表单。
    if (['src/shared/characters.js','src/shared/sad.js'].includes(file)) return route.fulfill({ contentType:'text/javascript',
      body:(await fs.readFile(absolute,'utf8')).replaceAll('dragon://app',origin) });
    if (file === 'src/renderer/dashboard.html') return route.fulfill({ contentType:'text/html; charset=utf-8',
      body:(await fs.readFile(absolute,'utf8')).replace('<script type="module" src="dashboard.js"></script>','') });
    return route.fulfill({ path: absolute });
  });

  await page.goto(origin + '/src/renderer/dashboard.html');
  await page.evaluate(async () => {
    const { bindStatusSettings } = await import('./dashboard/status-settings.js');
    document.documentElement.dataset.dashboardTheme = 'dark';
    const form = document.querySelector('#settings-form');
    const master = form.elements.statusExpressions;
    const panel = master.closest('article');
    document.body.replaceChildren(panel);
    const fresh = document.createElement('form');
    fresh.append(panel);
    document.body.append(fresh);
    for (const child of [...panel.children]) {
      if (!child.querySelector('#dynamic-expressions, #status-toggle') && child.id !== 'status-options') child.remove();
    }
    document.body.style.cssText = 'display:block;padding:24px;overflow:auto';
    panel.style.cssText = 'width:840px;--control-width:160px';
    const sync = bindStatusSettings(fresh);
    fresh.elements.expressionsEnabled.checked = true;
    sync();
    (await import('./i18n-dom.js')).translateDocument();
  });
  await page.locator('[name=statusExpressions]').check();
  const switches = page.locator('#status-options [role=switch]');
  assert.equal(await switches.count(),9);
  for (let i=0; i<9; i++) await switches.nth(i).check();
  if (target) await page.locator('article').screenshot({path:path.join(target,'settings.png')});
  await page.locator('#dynamic-expressions').uncheck();
  assert.equal(await switches.first().isDisabled(),true);
  await page.locator('#dynamic-expressions').check();
  assert.equal(await switches.first().isChecked(),true);
  await page.locator('.status-option button').first().click();
  await page.locator('.status-preview[open]').waitFor();
  await page.keyboard.press('Escape');

  // 用同一套画布绘制函数生成可供审阅的示例，对每一种动作检查非透明像素。
  await page.evaluate(async () => {
    const { previewArt, previewFrame } = await import('./dashboard/status-settings.js');
    const { paintStatus } = await import('./status-art.js');
    const { t } = await import('../shared/i18n.js');
    const art = await previewArt();
    const sheet = document.createElement('section');
    sheet.style.cssText = 'display:grid;grid-template-columns:repeat(3,300px);gap:12px;background:#16151e;padding:18px;width:960px';
    document.body.style.padding = '0';
    document.body.replaceChildren(sheet);
    for (const [name,time] of Object.entries({sleep:2000,think:1600,idea:3600,sweat:1300,fire:760,circles:2500,search:1300,command:1250,computer:1950,stopped:750,combo:1420})) {
      const frame = previewFrame(name === 'idea' ? 'think' : name,time);
      const box=document.createElement('div');
      box.style.cssText='background:#262331;border-radius:16px;text-align:center;padding:16px;color:#eeeaf8;font-size:17px';
      const canvas=document.createElement('canvas'), layer=document.createElement('canvas');
      canvas.width=layer.width=532;
      canvas.height=layer.height=473;
      canvas.style.cssText='display:block;margin:0 auto 12px;width:240px';
      paintStatus(layer,frame,time,art);
      if(!layer.getContext('2d').getImageData(0,0,532,473).data.some(x=>x))throw Error(name);
      const c=canvas.getContext('2d');
      c.drawImage(art.portrait,0,0,532,473);
      c.drawImage(layer,0,0);
      if (name==='combo') box.style.gridColumn='span 2';
      box.append(canvas,document.createTextNode(name==='idea'?'灵光一闪':t('status.'+name)));
      sheet.append(box);
    }
  });
  if (target) {
    await page.locator('section').screenshot({path:path.join(target,'expressions.png')});
    const laptop = page.locator('section canvas').nth(8);
    await laptop.evaluate(c => { c.style.width = '150px'; });
    await laptop.screenshot({path:path.join(target,'laptop.png')});
    await page.locator('section canvas').nth(9).screenshot({path:path.join(target,'stopped.png')});
    const sweat = page.locator('section canvas').nth(3);
    await sweat.evaluate(c => { c.style.width = '180px'; });
    await sweat.screenshot({path:path.join(target,'sweat.png')});
  }

  await page.addInitScript(settings => {
    window.model = { visible:true, rect:{x:20,y:20,width:300,height:267},
      appearance:{settings,status:'working'}, asset:location.origin+'/assets/characters/codex-dragon-girl.png',
      statusActivity:{level:1,turns:[{id:1,since:Date.now()-5000,output:17}],quota:{remaining:5}} };
    window.dragonGirl = new Proxy({
      bootstrap:async()=>window.model, onLayout:cb=>window.layout=cb, onExpression:cb=>window.expression=cb,
      ready:()=>window.ready=true, assetError:()=>console.error('asset-error'),
    },{get:(obj,name)=>obj[name]??(()=>{})});
  },{...STATUS_DEFAULTS, characterId:'dragon', statusExpressions:true, motion:true});
  await page.goto(origin+'/src/renderer/character.html');
  await page.waitForFunction(()=>window.ready);
  await page.waitForFunction(()=>!document.querySelector('#status-art').hidden);
  await page.evaluate(async()=>{
    window.model.statusActivity={turns:[],level:0};
    window.layout(window.model);
    await window.expression('stopped');
  });
  await page.waitForTimeout(400);
  assert.equal(await page.locator('#status-art').isVisible(),true);
  if (target) await page.locator('#character').screenshot({path:path.join(target,'stopped-live.png')});
  await page.evaluate(()=>window.expression('prayer'));
  assert.equal(await page.locator('#status-art').isHidden(),true);
  await page.waitForFunction(()=>!document.querySelector('#prayer-hands').hidden);
  await page.evaluate(()=>window.layout({...window.model,visible:false}));
  assert.equal(await page.locator('#status-art').isHidden(),true);
  assert.deepEqual(errors,[]);
  console.log('状态表情无头验收通过');
} finally {
  await browser.close();
  if (errors.length) console.error(errors);
}
