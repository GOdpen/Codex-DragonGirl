import { chromium } from 'playwright';
import { languageOptions, languageFor } from '../../src/core/locales.js';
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
// 只运行静音的无头内核，不接受会选用用户桌面浏览器的通道覆盖。
const browser = await chromium.launch({ headless: true, args: ['--mute-audio', '--disable-audio-output'] });
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 960 } });
  page.setDefaultTimeout(8000);
  page.on('pageerror', error => errors.push(error.message));
  // 每完成一套画风就报告进度，定位失败的组合。
  page.on('console', message => { if (message.text().startsWith('画风完成 ')) console.log(message.text()); });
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
    const master = form.elements.expressionsEnabled;
    const panel = master.closest('article');
    document.body.replaceChildren(panel);
    const fresh = document.createElement('form');
    fresh.append(panel);
    document.body.append(fresh);
    for (const child of [...panel.children]) {
      if (!child.querySelector('#dynamic-expressions, #status-toggle, #statusCircles') && child.id !== 'status-options') child.remove();
    }
    document.body.style.cssText = 'display:block;padding:24px;overflow:auto';
    panel.style.cssText = 'width:840px;--control-width:160px';
    const selection = { characterId:'dragon',characterAsset:'' };
    const sync = bindStatusSettings(fresh, () => selection);
    window.selectRole = (id,custom = '') => {
      selection.characterId = id;
      selection.characterAsset = custom;
      sync();
    };
    const { BASIC_DEFAULTS } = await import('../shared/status-expressions.js');
    for (const key of Object.keys(BASIC_DEFAULTS)) fresh.elements[key].checked = BASIC_DEFAULTS[key];
    fresh.elements.expressionsEnabled.checked = true;
    sync();
    (await import('./i18n-dom.js')).translateDocument();
    // 沿用实际管理页的组合框，避免原生下拉框掩盖长翻译的裁剪。
    (await import('./select.js')).enhanceSelects(fresh);
  });
  const circles = page.locator('#statusCircles');
  assert.equal(await page.locator('#quota-circles-row button').count(),0);
  assert.equal(await page.locator('article [role=switch]:visible').count(),2);
  await circles.check();
  if (target) await page.locator('article').screenshot({path:path.join(target,'collapsed.png')});
  await page.locator('#status-toggle').click();
  const basic = page.locator('#status-basic [role=switch]');
  const switches = page.locator('#status-dragon > .status-option [role=switch]');
  assert.equal(await basic.count(),3);
  assert.equal(await page.locator('#status-basic :checked').count(),3);
  assert.equal(await switches.count(),9);
  assert.equal(await page.locator('.status-heading button').count(),0);
  assert.equal(await page.locator('#idle-options').isHidden(),true);
  await page.locator('#idle-action-cycle').check();
  assert.equal(await page.locator('#idle-frequency').inputValue(),'3');
  assert.deepEqual(await page.locator('#idle-frequency option').evaluateAll(rows=>rows.map(r=>r.value)),['3','4','5','6']);
  assert.equal(await page.locator('#idle-overrides-status').isChecked(),false);
  // 主开关与独立额度开关使用同一控制列。
  const columns = await page.locator('article .setting-control').evaluateAll(nodes =>
    nodes.map(node => node.getBoundingClientRect().x));
  assert.ok(columns.length >= 3 && columns.every(x => Math.abs(x - columns[0]) < 1));
  await page.locator('#idle-overrides-status').check();
  await basic.first().uncheck();
  assert.equal(await page.locator('#status-dragon > .status-option :checked').count(),0);
  for (const input of await switches.all()) await input.check();
  assert.equal(await page.locator('#status-dragon > .status-option :checked').count(),9);
  assert.equal(await basic.first().isChecked(),false);
  for (const id of ['maro','kokkoro','kanna']) {
    await page.evaluate(id=>window.selectRole(id),id);
    assert.equal(await page.locator('#status-dragon').isHidden(),true);
    assert.equal(await circles.isHidden(),true);
    assert.equal(await circles.isDisabled(),true);
    assert.equal(await switches.first().isDisabled(),true);
    assert.equal(await page.locator('#idle-action-cycle').isDisabled(),true);
    assert.equal(await page.locator('#status-basic button:visible').count(),0);
    assert.equal(await basic.first().isEnabled(),true);
    assert.equal(await page.locator('#status-help').getAttribute('data-i18n'), 'status.basic-help');
  }
  if (target) await page.locator('article').screenshot({path:path.join(target,'other-role.png')});
  // 第三方角色包与自定义图片均不应展示无法执行的龙娘预览。
  await page.evaluate(() => window.selectRole('example.hero'));
  assert.equal(await page.locator('#status-options').isHidden(), true);
  assert.equal(await page.locator('#status-help').isHidden(), true);
  await page.evaluate(()=>window.selectRole('dragon','custom.png'));
  assert.equal(await page.locator('#status-toggle').isDisabled(),true);
  await page.evaluate(()=>window.selectRole('dragon'));
  await page.locator('#status-toggle').click();
  assert.equal(await page.locator('#idle-action-cycle').isChecked(),true);
  assert.equal(await page.locator('#idle-overrides-status').isChecked(),true);
  assert.equal(await page.locator('#status-dragon > .status-option :checked').count(),9);
  assert.equal(await circles.isChecked(),true);
  assert.equal(await page.locator('#status-basic :checked').count(),2);
  await basic.first().check();
  assert.equal(await page.locator('#dynamic-expressions').isChecked(),true);
  await switches.last().uncheck();
  await page.locator('#status-toggle').click();
  await page.locator('#status-toggle').click();
  assert.equal(await switches.last().isChecked(),false);
  await switches.last().check();
  // 逐语切换真实词条。以窄面板核对换行和开关位置，避免只在简体中文大窗口通过。
  const languages = languageOptions().map(({ locale }) => languageFor(locale));
  for (const language of languages) {
    await page.evaluate(async language => {
      const { useLanguage } = await import('../shared/i18n.js');
      const { translateDocument } = await import('./i18n-dom.js');
      useLanguage(language);
      translateDocument();
      (await import('./select.js')).syncSelects();
      const panel = document.querySelector('article');
      for (const node of panel.querySelectorAll('[data-i18n]')) {
        const key = node.dataset.i18n;
        if (!language.catalog.messages[key] || node.textContent !== language.catalog.messages[key])
          throw Error(language.locale + ' 设置译文缺失 ' + key);
      }
      const choice = panel.querySelector('[data-select="idle-frequency"] .select-value');
      if (choice.textContent !== language.catalog.messages['status.blinks3'])
        throw Error(language.locale + ' 频率下拉框没有更新');
      for (const width of [480, 840]) {
        panel.style.width = width + 'px';
        for (const row of panel.querySelectorAll('.status-option, .setting-copy, .setting-row')) {
          if (row.scrollWidth > row.clientWidth + 1)
            throw Error(language.locale + ' ' + width + 'px 文字或控件溢出 ' + row.textContent.trim().slice(0, 60));
        }
      }
    }, language);
  }
  console.log('设置语言与排版', languages.map(row => row.locale));
  await page.evaluate(async () => {
    (await import('../shared/i18n.js')).useLanguage();
    (await import('./i18n-dom.js')).translateDocument();
    (await import('./select.js')).syncSelects();
  });
  if (target) await page.locator('article').screenshot({path:path.join(target,'settings.png')});
  await page.locator('#dynamic-expressions').uncheck();
  assert.equal(await circles.isEnabled(),true);
  assert.equal(await circles.isChecked(),true);
  await circles.uncheck();
  assert.equal(await switches.first().isDisabled(),true);
  assert.equal(await basic.first().isDisabled(),true);
  await page.locator('#dynamic-expressions').check();
  assert.equal(await circles.isChecked(),false);
  assert.equal(await switches.first().isChecked(),true);
  // 模拟一次素材解码失败，确认可重试，关闭后立即打开其他动作也不会被旧回调打断。
  await page.evaluate(() => {
    const decode = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = function () {
      if (!this.src.endsWith('codex-dragon-girl-prayer-hands.png')) return decode.call(this);
      HTMLImageElement.prototype.decode = decode;
      return Promise.reject(new Error('测试首次解码失败'));
    };
  });
  await page.locator('#status-dragon > .status-option button').first().click();
  await page.locator('.status-preview[open] .status-stage[hidden]').waitFor({state:'attached'});
  await page.locator('.status-preview button').first().click();
  await page.locator('.status-preview[open] .status-stage').waitFor({state:'visible'});
  await page.locator('.status-preview button').last().click();
  for (let i=0; i<3; i++) {
    await page.locator('#status-basic button').nth(i).click();
    await page.locator('.status-stage[data-expression=' + (i === 2 ? 'sad' : 'happy') + ']').waitFor();
    await page.keyboard.press('Escape');
    await page.locator('.status-preview[open]').waitFor({state:'hidden'});
  }
  await page.locator('#status-dragon > .status-option button').first().click();
  await page.locator('.status-preview[open]').waitFor();
  await page.keyboard.press('Escape');

  // 固定姿势与时间，只比较道具层。即使角色本身已换画风，六份相同道具也不能蒙混过关。
  await page.evaluate(async () => {
    const { ART_STYLES } = await import('../shared/art-styles.js');
    const { previewArt } = await import('./dashboard/status-settings.js');
    const { paintStatus, paintCodeRain } = await import('./status-art.js');
    const canvas = document.createElement('canvas');
    canvas.width=332; canvas.height=295;
    const samples = new Map();
    // 保存同一时刻的道具像素，切回原版时检查有无残留。
    function record(name,style) {
      if (!samples.has(name)) samples.set(name,new Map());
      const frames = samples.get(name);
      const pixels = canvas.toDataURL();
      if (frames.has(style) && frames.get(style)!==pixels) throw Error(name+' 切回原画后材质残留');
      frames.set(style,pixels);
    }
    for (const style of [...ART_STYLES,'original']) {
      const {portrait} = await previewArt({whiteArtStyle:style,dragonEyeId:'custom',dragonEyeColor:'#648fb3'});
      if (portrait.dataset.artStyle!==style) throw Error(style+' 换瞳色后丢失画风');
      for (const name of ['wink','idea','think','stopped','sleep','search','computer','command','sweat','fire']) {
        const frame = ['sweat','fire'].includes(name) ? {[name]:0} : {pose:{name,start:0}};
        paintStatus(canvas,frame,name==='sweat'?2250:750,{portrait});
        record(name,style);
      }
      paintCodeRain(canvas,{name:'command',start:0},1250,{portrait});
      record('code-rain',style);
    }
    for (const [name,frames] of samples)
      if (new Set(frames.values()).size!==ART_STYLES.length) throw Error(name+' 未跟随全部画风');
  });

  // 完整矩阵逐一解码真实服饰，不允许缺图后静默回退到原版。
  if (process.argv.includes('--styles')) {
    const coverage = await page.evaluate(async () => {
      const { DRAGON_HAIRSTYLES, DRAGON_OUTFITS } = await import('../shared/dragon-gear.js');
      const { ART_STYLES } = await import('../shared/art-styles.js');
      const { previewArt, previewFrame } = await import('./dashboard/status-settings.js');
      const { paintStatus, paintCodeRain } = await import('./status-art.js');
      const { DragonFaces } = await import('./dragon-expressions.js');
      const { EyeTracker } = await import('./eyes.js');
      const { DRAGON_FACE_EXPRESSIONS, dragonFaceFrame } = await import('../shared/expression.js');
      const { EYE_ARTWORK } = await import('../shared/gaze.js');
      const { quotaDarkness } = await import('../shared/status-expressions.js');
      const { createPrayerPortrait } = await import('./white-blink.js');
      const small = document.createElement('canvas');
      small.width=240; small.height=213;
      const ctx=small.getContext('2d',{willReadFrequently:true});
      const sample = document.createElement('canvas');
      sample.id='styles';
      sample.width=6*212; sample.height=6*206;
      const grid=sample.getContext('2d');
      grid.fillStyle='#242230';
      grid.fillRect(0,0,sample.width,sample.height);
      grid.fillStyle='#ede6ff';
      grid.font='14px sans-serif';
      grid.textAlign='center';
      // 同一轮绘制另取六种画风下的十套穿搭，便于检查帽饰、眼睑和道具遮挡。
      const outfits = document.createElement('canvas');
      outfits.id = 'outfits';
      outfits.width = DRAGON_OUTFITS.length * 174;
      outfits.height = ART_STYLES.length * 166;
      const wardrobe = outfits.getContext('2d');
      wardrobe.fillStyle = '#272435';
      wardrobe.fillRect(0, 0, outfits.width, outfits.height);
      document.body.replaceChildren(sample, outfits);
      // 对照同一动作的两个时刻，避免只有底图、静止贴图或上一个动作残留也被算作通过。
      const checked = {};
      function checkPair(id, name, render, first, next) {
        render(first);
        const before = ctx.getImageData(0, 0, small.width, small.height).data;
        render(next);
        const after = ctx.getImageData(0, 0, small.width, small.height).data;
        if (!before.some((v,i) => i % 4 === 3 && v > 20) || !after.some((v,i) => i % 4 === 3 && v > 20)
          || !before.some((v,i) => Math.abs(v - after[i]) > 2)) throw Error(id + '/' + name + ' 缺图或帧未变化');
        checked[name] = (checked[name] ?? 0) + 1;
      }

      // 原有七项菜单动作直接调用桌宠所用的眼部、合掌和表情合成器，六项待机动作也在其中。
      const tracker = new EyeTracker(document.createElement('div'));
      const rect = { x:0, y:0, width:small.width, height:small.height };
      const posed = document.createElement('canvas');
      const motion = { canvas: { hidden: true } };
      const prayer = new OffscreenCanvas(small.width, small.height);
      let count=0, frames=0;
      const examples=['sleep','command','wink','fire','computer','search'];
      const { DURATIONS } = await import('../shared/status-cycle.js');
      const moments={sleep:2000,think:6300,idea:DURATIONS.think+800,command:1450,stopped:700,fire:750,sweat:2250,
        circles:2500,computer:1550,search:1500,wink:650};
      for (const [row,style] of ART_STYLES.entries()) {
        let faces;
        for (const [col,hair] of DRAGON_HAIRSTYLES.entries()) {
          for (const [index, outfit] of DRAGON_OUTFITS.entries()) {
            const art=await previewArt({whiteArtStyle:style,dragonHairstyleId:hair.id,dragonOutfitId:outfit.id});
            const id=[style,hair.id,outfit.id].join('/');
            if ((art.portrait.dataset.artStyle || 'original') !== style || !art.hands || !art.closed) throw Error(id);
            if (!art.clean || art.eyeShapes?.length!==2) throw Error(id+' 缺少连续眼睑');
            count++;
            if (!faces) {
              faces = new DragonFaces(posed, art.portrait.actions);
              if (!faces.canPlay('omurice')) await faces.prepare('omurice');
              if (!faces.omurice.sprite || !faces.omurice.bottle) throw Error(id + ' 缺少蛋包饭道具');
            }
            tracker.configure(art.portrait, { rect, asset:art.asset, appearance:{settings:{blinkEnabled:false,eyeTracking:false}} },
              {scaleX:1, scaleY:1, angle:0, translateX:0, translateY:0});
            for (const name of ['happy','sad']) {
              if (!tracker.showExpression(name, {source:'preview'})) throw Error(id + '/' + name);
              checkPair(id, name, time => {
                tracker.expressionTime = time;
                tracker.expression = tracker.expressionFrame();
                tracker.paint();
                ctx.clearRect(0,0,small.width,small.height);
                for (const {canvas,eye} of tracker.patches) {
                  if (canvas.hidden) throw Error(id + '/' + name + ' 眼区未显示');
                  ctx.drawImage(canvas, eye.x * rect.width / EYE_ARTWORK.width, eye.y * rect.height / EYE_ARTWORK.height,
                    eye.width * rect.width / EYE_ARTWORK.width, eye.height * rect.height / EYE_ARTWORK.height);
                }
              }, name === 'happy' ? 90 : 680, name === 'happy' ? 800 : 2500);
              tracker.cancelExpression();
            }
            tracker.reset();
            const closeEyes = createPrayerPortrait(art.portrait, prayer, EYE_ARTWORK.eyes);
            checkPair(id, 'prayer', progress => {
              closeEyes(Math.min(1, progress / .42));
              ctx.clearRect(0,0,small.width,small.height);
              ctx.drawImage(prayer,0,0);
              ctx.drawImage(art.hands,0,small.height * .19 * (1-progress) / .88,small.width,small.height);
            }, .2, 1);
            for (const [,name] of DRAGON_FACE_EXPRESSIONS) {
              if (!faces.canPlay(name)) throw Error(id + '/' + name + ' 缺少动作图集');
              checkPair(id, name, time => {
                const {amount} = dragonFaceFrame(name, time, {amount:0});
                faces.paint(art.portrait,motion,name,amount,time,rect);
                ctx.clearRect(0,0,small.width,small.height);
                ctx.drawImage(posed,0,0,small.width,small.height);
              }, 70, name === 'omurice' ? 1750 : 700);
              faces.reset();
            }
            // 思考可睁眼或闭眼，代码雨绘制在角色后面，必须分别检查。
            checkPair(id, 'think-open', time => paintStatus(small,previewFrame('think',time,false),time,art), 600, 1900);
            checkPair(id, 'code-rain', time => paintCodeRain(small,previewFrame('command',time).pose,time,art), 700, 1100);
            for (const [name,time] of Object.entries(moments)) {
              const frame=name==='circles'?{darkness:.9}:previewFrame(name==='idea'?'think':name,time);
              checkPair(id, name, tick => {
                // 阴影由额度驱动，两个采样点对应剩余 25% 与 5%，和动作时间无关。
                const current = name === 'circles' ? { darkness: quotaDarkness({ remaining:tick === time ? 5 : 25 }, tick) }
                  : previewFrame(name==='idea'?'think':name,tick);
                paintStatus(small,current,tick,art);
              }, name === 'idea' ? DURATIONS.think + 140 : name === 'sweat' ? 850 : 140, time);
              frames++;
              if (col === index % DRAGON_HAIRSTYLES.length && name === ['sleep','command','wink','fire','computer','search','idea','think','stopped','sweat'][index]) {
                const x = index * 174 + 4, y = row * 166 + 4;
                wardrobe.drawImage(art.portrait, x, y, 166, 148);
                wardrobe.drawImage(small, x, y, 166, 148);
              }
              if (outfit.id==='white' && name===examples[col]) {
                const x=col*212+9,y=row*206+5;
                paintStatus(small,{...frame,darkness:.9},time,art);
                grid.drawImage(art.portrait,x,y,194,172);
                grid.drawImage(small,x,y,194,172);
                grid.fillText(style+' · '+hair.id,x+97,y+190);
              }
            }
          }
        }
        console.log('画风完成 ' + style + '，累计 ' + count + ' 组');
      }
      return {count,frames,checked};
    });
    assert.equal(coverage.count,360);
    assert.equal(coverage.frames, 3960);
    assert.equal(Object.keys(coverage.checked).length, 20);
    for (const [name, n] of Object.entries(coverage.checked)) assert.equal(n, coverage.count, name);
    console.log('画风、发型及服装覆盖', coverage);
    console.log('双帧比对总数', Object.values(coverage.checked).reduce((sum, n) => sum + n, 0));
    if (target) {
      await page.locator('#styles').screenshot({path:path.join(target,'styles.png')});
      await page.locator('#outfits').screenshot({path:path.join(target,'outfits.png')});
    }
  }

  // 用松绿格纹复现换装后眼睑交叉淡化的问题。直接读取睫毛和阴影像素，检查闭合和睁开两段。
  await page.evaluate(async()=>{
    const {previewArt,previewFrame}=await import('./dashboard/status-settings.js');
    const {paintStatus}=await import('./status-art.js');
    const art=await previewArt({dragonHairstyleId:'side-braid',dragonOutfitId:'pine-plaid',
      dragonEyeId:'custom',dragonEyeColor:'#9060c0'});
    const layer=document.createElement('canvas');
    layer.width=1330;
    layer.height=1182;
    const c=layer.getContext('2d',{willReadFrequently:true});
    // 从两眼中央取样，返回当前睫毛首次出现的高度。
    function sample(name,time,closed=true) {
      const frame=previewFrame(name,time,closed);
      paintStatus(layer,frame,time,art);
      const eyes=[491,833].map(x=>{
        const data=c.getImageData(x,620,1,220).data;
        for(let i=0;i<data.length;i+=4) if(data[i+3]>235 && data[i+1]<65) return i/4+620;
        return null;
      });
      return eyes;
    }
    if (sample('think',1000,false).some(y=>y!==null)) throw Error('睁眼思考覆盖了眼睛');
    for (const [name,times] of [['think',[80,160,340,7840,7920]],['wink',[80,152,340,1200,1300]]]) {
      const frames=times.map(time=>sample(name,time));
      if (name==='wink' && frames.some(pair=>pair[1]!==null)) throw Error('单眼动作覆盖右眼');
      for (let i=0;i<(name==='wink'?1:2);i++) {
        const ys=frames.map(pair=>pair[i]);
        const [a,b,c,d,e]=ys;
        if (ys.includes(null) || !(a<b && b<c && c>d && d>e)) throw Error(name+' 睫毛没有连续移动 '+ys);
      }
    }
    // 虹膜消失前后，阴影上缘应与实际睫毛下缘相接，未眨动的一侧保持原样。
    for(const time of [240,270,340,1010,1050]) {
      const frame=previewFrame('wink',time);
      paintStatus(layer,frame,time,art);
      const raw=c.getImageData(491,715,1,120).data;
      paintStatus(layer,{...frame,darkness:1},time,art);
      const shaded=c.getImageData(491,715,1,120).data;
      let last=-1,first=120;
      for(let y=0;y<120;y++) {
        if(raw[4*y+1]<65 && raw[4*y+3]>230) last=y;
        if(raw[4*y+1]-shaded[4*y+1]>15) first=Math.min(first,y);
      }
      if(last<0 || Math.abs(first-last)>4) throw Error('单眼闭合时阴影脱离眼睑 '+[time,last,first]);
    }
  });
  // 用同一套画布绘制函数生成可供审阅的示例，对每一种动作检查非透明像素。
  await page.evaluate(async () => {
    const { previewArt, previewFrame } = await import('./dashboard/status-settings.js');
    const { paintStatus, paintCodeRain } = await import('./status-art.js');
    const { t } = await import('../shared/i18n.js');
    const art = await previewArt();
    // 在首段结束前续时，核对原结束点两侧仍有道具，动作保持连续，续时届满后清空。
    const { StatusCycle, DURATIONS } = await import('../shared/status-cycle.js');
    const overlay = document.createElement('canvas');
    overlay.width=400; overlay.height=355;
    const ctx=overlay.getContext('2d',{willReadFrequently:true});
    for (const name of ['computer','command','search']) {
      const duration = DURATIONS[name];
      const cycle=new StatusCycle(0);
      const task={level:0,turns:[{id:1,since:0}]};
      // 使用可控事件时间验证连续调用和淡出。
      function render(time,id) {
        const tool=id ? {id,time,actions:[name]} : null;
        const frame=cycle.tick(time,{...task,tool},{statusThink:false});
        paintStatus(overlay,frame,time,art);
        return ctx.getImageData(0,0,overlay.width,overlay.height).data;
      }
      render(0,1);
      const before=render(duration-1000);
      const after=render(duration-1000,2);
      if (before.some((v,i)=>v!==after[i])) throw Error(name+' 续时跳帧');
      const middle=render(duration);
      const later=render(duration+300);
      if (!middle.some(v=>v) || !later.some(v=>v) || !middle.some((v,i)=>v!==later[i]))
        throw Error(name+' 续时后消失或停住');
      if (render(2*duration-1000).some(v=>v)) throw Error(name+' 到期后残留');
    }
    // 单眼动作不能遮住另一只眼。独立背景只在命令期间滚动，关闭动画时取固定帧。
    paintStatus(overlay,previewFrame('wink',600),600,art);
    if (ctx.getImageData(201,0,199,355).data.some(v=>v)) throw Error('眨眼遮住另一只眼');
    // 只读取背景层，区分滚动、静止和清空三种状态。
    function rain(time,still=false,name='command') {
      paintCodeRain(overlay,previewFrame(name,time).pose,time,{still});
      return ctx.getImageData(0,0,400,355).data;
    }
    const head=rain(900), tail=rain(1300), paused=rain(900,true), fixed=rain(1300,true);
    if (!head.some(v=>v) || !head.some((v,i)=>v!==tail[i])) throw Error('代码雨没有滚动');
    if (!paused.some(v=>v) || paused.some((v,i)=>v!==fixed[i])) throw Error('关闭动画后背景未静止');
    if (rain(900,false,'search').some(v=>v)) throw Error('切换后残留代码雨');
    const sheet = document.createElement('section');
    sheet.style.cssText = 'display:grid;grid-template-columns:repeat(3,300px);gap:12px;background:#16151e;padding:18px;width:960px';
    document.body.style.padding = '0';
    document.body.replaceChildren(sheet);
    for (const [name,time] of Object.entries({sleep:2000,think:6600,idea:DURATIONS.think+600,sweat:2200,fire:760,circles:2500,search:1300,command:1250,computer:1950,stopped:750,wink:650})) {
      const frame = name==='circles'?{darkness:.9}:previewFrame(name === 'idea' ? 'think' : name,time);
      if (name==='idea' && frame.pose?.name!=='idea') throw Error('思考预览未切换到灯泡');
      const box=document.createElement('div');
      box.style.cssText='background:#262331;border-radius:16px;text-align:center;padding:16px;color:#eeeaf8;font-size:17px';
      const canvas=document.createElement('canvas'), layer=document.createElement('canvas');
      canvas.width=layer.width=532;
      canvas.height=layer.height=473;
      canvas.style.cssText='display:block;margin:0 auto 12px;width:240px';
      paintStatus(layer,frame,time,art);
      if(!layer.getContext('2d').getImageData(0,0,532,473).data.some(x=>x))throw Error(name);
      const c=canvas.getContext('2d');
      if (name==='command') paintCodeRain(canvas,frame.pose,time,art);
      c.drawImage(art.portrait,0,0,532,473);
      c.drawImage(layer,0,0);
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
  },{...Object.fromEntries(Object.keys(STATUS_DEFAULTS).map(key=>[key,true])), characterId:'dragon', motion:true});
  await page.goto(origin+'/src/renderer/character.html');
  await page.waitForFunction(()=>window.ready);
  await page.waitForFunction(()=>!document.querySelector('#status-art').hidden);
  const shade = page.locator('#quota-shade');
  await page.waitForFunction(()=>Number(getComputedStyle(document.querySelector('#quota-shade')).opacity)>.89);
  // 主任务开始时只闭一只眼，黑眼圈也只抬起一侧，之后切入同批命令的背景。
  await page.evaluate(()=>{
    const now=Date.now();
    window.model.statusActivity={level:0,turns:[{id:2,since:now,started:true,output:0}],
      tool:{id:3,time:now,actions:['command'],turn:2},quota:{remaining:5}};
    window.layout(window.model);
  });
  await page.waitForFunction(()=>{
    const c=document.querySelector('#quota-shade').getContext('2d');
    const { e, f } = c.getTransform();
    return c.getImageData(491+e,780+f,1,1).data[3]>0 && !c.getImageData(833+e,810+f,1,1).data[3];
  },null,{timeout:2300});
  if (target) await page.locator('#character').screenshot({path:path.join(target,'wink.png')});
  await page.locator('#code-rain').waitFor({state:'visible'});
  await page.waitForTimeout(550);
  if (target) await page.locator('#character').screenshot({path:path.join(target,'command.png')});
  await page.evaluate(async()=>{
    window.model.statusActivity={turns:[],level:0,quota:{remaining:0}};
    window.layout(window.model);
    await window.expression('stopped');
    if (getComputedStyle(document.querySelector('#quota-shade')).opacity !== '0') throw Error('中止首帧残留黑眼圈');
  });
  await page.waitForTimeout(400);
  assert.equal(await page.locator('#code-rain').isHidden(),true);
  assert.equal(await shade.evaluate(el=>getComputedStyle(el).opacity),'0');
  assert.equal(await page.locator('#status-art').isVisible(),true);
  if (target) await page.locator('#character').screenshot({path:path.join(target,'stopped-live.png')});
  await page.waitForFunction(()=>document.querySelector('#status-art').hidden);
  await page.waitForFunction(()=>Number(getComputedStyle(document.querySelector('#quota-shade')).opacity)>.89);
  await page.evaluate(()=>window.expression('stopped'));
  await page.waitForFunction(()=>getComputedStyle(document.querySelector('#quota-shade')).opacity==='0');
  await page.evaluate(()=>window.expression('prayer'));
  assert.equal(await page.locator('#status-art').isHidden(),true);
  await page.waitForFunction(()=>!document.querySelector('#prayer-hands').hidden);
  // 检查原表情抢占时的遮罩以及每次结束后恢复的真实透明度。
  const expectShade = value => page.waitForFunction(expected =>
    Number(getComputedStyle(document.querySelector('#quota-shade')).opacity) === expected, value);
  await expectShade(1);
  // 逐列查找达到显示阈值的第一个阴影像素。
  const shadeEdge = () => shade.evaluate(canvas => [491,833].map(x => {
    const c = canvas.getContext('2d'), { e, f } = c.getTransform();
    const pixels = c.getImageData(x+e,660+f,1,250).data;
    return Math.floor(pixels.findIndex((v,i)=>i%4===3 && v>40)/4)+660;
  }));
  let openEdges;
  for (const name of ['happy', 'sad', 'heart', 'white-eyes', 'spiral-eyes', 'omurice', 'prayer']) {
    await page.evaluate(name=>window.expression({name,source:'preview'}),name);
    await page.waitForFunction(name=>document.querySelector('#character').dataset.expression===name,name);
    await page.waitForTimeout(name==='sad' ? 2200 : name==='omurice' ? 1750 : 480);
    await expectShade(['happy','sad','heart','prayer'].includes(name) ? 1 : 0);
    assert.equal(await page.locator('#character').getAttribute('data-expression'),name);
    if (name === 'happy') openEdges = await shadeEdge();
    if (name === 'sad') {
      const sadEdges = await shadeEdge();
      console.log('含泪时左右眼阴影上缘',openEdges,sadEdges);
      assert.ok(sadEdges.every((y,i)=>openEdges[i]-y>=10));
    }
    if (target) await page.locator('#character').screenshot({path:path.join(target,'shade-'+name+'.png')});
  }
  await page.waitForFunction(()=>document.querySelector('#prayer-hands').hidden);
  await expectShade(1);

  // 取真实自然眨眼期间两眼中央的阴影上缘。要求同时随闭眼上移，恢复原位且没有透明度闪烁。
  const blink = await page.evaluate(async () => {
    const shade = document.querySelector('#quota-shade');
    const c = shade.getContext('2d');
    // 在真实眨眼帧中测量阴影上缘。
    function edge(x) {
      const { e, f } = c.getTransform();
      const column = c.getImageData(x+e,660+f,1,250).data;
      for(let y=0;y<250;y++) if(column[4*y+3]>40) return y+660;
      throw new Error('黑眼圈图层意外清空');
    }
    // 记录无头页面内的立绘与眼区图层，不读取工作桌面。
    function copyFrame() {
      const frame = document.createElement('canvas');
      frame.width=266;
      frame.height=236;
      const f=frame.getContext('2d');
      const portrait=document.querySelector('#portrait');
      f.drawImage(portrait,0,0,266,236);
      for(const layer of document.querySelectorAll('.eye-layer:not([hidden])')) {
        const r=layer.style;
        f.drawImage(layer,parseFloat(r.left)*2.66,parseFloat(r.top)*2.36,
          parseFloat(r.width)*2.66,parseFloat(r.height)*2.36);
      }
      f.globalAlpha=1;
      const r=shade.style;
      f.drawImage(shade,parseFloat(r.left)*2.66,parseFloat(r.top)*2.36,
        parseFloat(r.width)*2.66,parseFloat(r.height)*2.36);
      return frame;
    }
    const open=[edge(491),edge(833)], start=performance.now();
    const frames=[{edges:open,frame:copyFrame()}];
    while(performance.now()-start<11000) {
      await new Promise(requestAnimationFrame);
      if (getComputedStyle(shade).opacity!=='1') throw Error('自然眨眼时阴影闪烁');
      const edges=[edge(491),edge(833)];
      if (edges[0]===open[0] && frames.length===1) continue;
      frames.push({edges,frame:copyFrame()});
      if(edges[0]===open[0] && edges[1]===open[1]) break;
    }
    const closed = frames.reduce((a,b)=>a.edges[0]<b.edges[0]?a:b);
    const mid = (open[0]+closed.edges[0])/2;
    const half = frames.reduce((a,b)=>Math.abs(a.edges[0]-mid)<Math.abs(b.edges[0]-mid)?a:b);
    const strip=document.createElement('canvas');
    strip.width=1064;strip.height=236;
    const s=strip.getContext('2d');
    s.fillStyle='#242230';
    s.fillRect(0,0,strip.width,strip.height);
    [frames[0],half,closed,frames.at(-1)].forEach((item,i)=>s.drawImage(item.frame,i*266,0));
    return { open, closed:closed.edges, end:frames.at(-1).edges, count:frames.length,
      image:strip.toDataURL().split(',')[1] };
  });
  assert.deepEqual(blink.end,blink.open);
  assert.ok(blink.open.every((v,i)=>v-blink.closed[i]>20));
  console.log('眨眼上下缘复核',blink.open,blink.closed,blink.end,blink.count);
  if (target) await fs.writeFile(path.join(target,'blink.png'), Buffer.from(blink.image,'base64'));
  await page.evaluate(()=>window.layout({...window.model,statusActivity:{turns:[],level:0,quota:{remaining:80}}}));
  await page.waitForFunction(()=>getComputedStyle(document.querySelector('#quota-shade')).opacity==='0');
  await page.evaluate(()=>{
    window.model.appearance.settings.expressionsEnabled=false;
    window.layout({...window.model,statusActivity:{turns:[],level:0,quota:{remaining:10}}});
  });
  await expectShade(.8);
  await page.evaluate(()=>{
    window.model.appearance.settings.statusCircles=false;
    window.layout(window.model);
  });
  await expectShade(0);
  await page.evaluate(()=>window.layout({...window.model,visible:false}));
  assert.equal(await page.locator('#status-art').isHidden(),true);

  // 用虚拟时钟驱动真实眨眼。固定每次间隔为 3.2 秒，让命令行跨过第三次睁眼。
  const clockStart = new Date('2026-01-01T00:00:00Z');
  await page.clock.install({time:clockStart});
  await page.clock.pauseAt(new Date(+clockStart+1000));
  // 角色页在播放中连续切换画风，新立绘和笔记本必须同帧换材质，不能丢失或重启动作。
  await page.goto(origin+'/src/renderer/character.html');
  await page.waitForFunction(()=>window.ready,null,{polling:50});
  await page.evaluate(defaults=>{
    const m=window.model, now=Date.now();
    m.appearance.settings={...defaults,characterId:'dragon',statusComputer:true,blinkEnabled:false};
    m.statusActivity={level:0,turns:[{id:2,since:now}],tool:{id:3,time:now,turn:2,actions:['computer']}};
    window.layout(m);
  },STATUS_DEFAULTS);
  await page.clock.runFor(1200);
  for (const style of ['pencil','papercut','wool','knit','enamel','original']) {
    await page.evaluate(style=>{
      window.model.appearance.settings.whiteArtStyle=style;
      window.layout(window.model);
    },style);
    await page.waitForFunction(style=>document.querySelector('#portrait').dataset.artStyle===style,style,{polling:50});
    const closest=await page.evaluate(async()=>{
      const {paintStatus}=await import('./status-art.js');
      const {ART_STYLES}=await import('../shared/art-styles.js');
      const live=document.querySelector('#status-art'), control=document.createElement('canvas');
      if (live.hidden) throw Error('切换画风时中断了抱电脑动作');
      control.width=live.width; control.height=live.height;
      // 浏览器读回像素时可能切换软硬件绘制。比较笔记本区域，允许描边处的抗锯齿误差。
      const pixels=el=>el.getContext('2d').getImageData(0,Math.floor(el.height*.68),el.width,Math.floor(el.height*.32)).data;
      const actual=pixels(live);
      let best, distance=Infinity;
      for (const artStyle of ART_STYLES) {
        paintStatus(control,{pose:{name:'computer',start:0}},1200,{portrait:{dataset:{artStyle}}});
        const expected=pixels(control);
        let diff=0;
        for (let i=0;i<expected.length;i++) diff+=Math.abs(actual[i]-expected[i]);
        if (diff<distance) { distance=diff; best=artStyle; }
      }
      return best;
    });
    assert.equal(closest,style,'同帧切换道具');
  }
  await page.clock.runFor(8900);
  assert.equal(await page.locator('#status-art').isHidden(),true);
  // 读取渲染器实际提交的表情名称。
  const expression = () => page.locator('#character').getAttribute('data-expression');
  // 松绿格纹与白衣对照。任务一直运行，分别让思考在第三次眨眼前结束，或让工具跨过该时刻。
  for (const [outfit,override,thinking] of [
    ['pine-plaid',false,true], ['pine-plaid',true,true],
    ['pine-plaid',false,false], ['pine-plaid',true,false], ['white',false,false], ['white',true,false],
  ]) {
    await page.goto(origin+'/src/renderer/character.html');
    await page.waitForFunction(()=>window.ready,null,{polling:50});
    await page.evaluate(async({outfit,override,thinking,defaults})=>{
      const {dragonHairstyle}=await import('../shared/dragon-gear.js');
      Math.random=()=>0;
      const model=window.model;
      const hair=outfit==='white'?'loose':'side-braid';
      model.asset=location.origin+'/'+dragonHairstyle(hair).image;
      model.appearance.settings={ ...defaults, characterId:'dragon', dragonHairstyleId:hair, dragonOutfitId:outfit,
        motion:true, expressionsEnabled:true, idleActionCycle:true, blinkEnabled:false,
        idleOverridesStatus:override, statusCommand:true, statusThink:thinking };
      model.statusActivity={level:0,turns:[]};
      window.layout(model);
    },{outfit,override,thinking,defaults:STATUS_DEFAULTS});
    await page.waitForFunction(id=>document.querySelector('#portrait').dataset.outfit===id,outfit,{polling:50});
    await page.evaluate(thinking=>{
      const model=window.model;
      model.statusActivity.turns=[{id:1,since:Date.now()-(thinking?4000:0),output:0}];
      model.appearance.settings.blinkEnabled=true;
      window.layout(model);
    },thinking);
    if (thinking) {
      await page.clock.runFor(7500);
      assert.equal(await page.locator('#status-art').isVisible(),true);
      await page.clock.runFor(3300);
      assert.equal(await page.locator('#status-art').isHidden(),true);
      assert.equal(await expression(),null);
      await page.clock.runFor(1500);
      assert.equal(await expression(),'sad',outfit+' 思考结束后任务仍在运行，第三次眨眼应触发待机动作');
      continue;
    }
    await page.clock.runFor(8300);
    assert.equal(await expression(),null);
    await page.evaluate(()=>{
      window.model.statusActivity.tool={id:2,turn:1,time:Date.now(),actions:['command']};
      window.layout(window.model);
    });
    await page.clock.runFor(2500);
    // 从画布像素而非定时器推断道具是否完成淡出。
    const opacity = () => page.locator('#code-rain').evaluate(el=>{
      if(el.hidden) return 0;
      const pixels=el.getContext('2d').getImageData(0,0,el.width,el.height).data;
      let alpha=0;
      for(let i=3;i<pixels.length;i+=4) alpha=Math.max(alpha,pixels[i]);
      return alpha;
    });
    assert.ok(await opacity()>200);
    await page.clock.runFor(340);
    const mid = await opacity();
    await page.clock.runFor(500);
    if (override) {
      assert.ok(mid>5 && mid<245,'状态表情应在待机接管前逐渐淡出');
      assert.equal(await opacity(),0);
    } else {
      assert.ok(mid>200);
      assert.equal(await expression(),null);
      assert.ok(await opacity()>200);
      await page.clock.runFor(8500);
      assert.equal(await expression(),null,'跳过后必须重新数满三次，不能在道具消失后补播');
      await page.clock.runFor(2000);
    }
    // 原版哭泣有 450 毫秒的起势，眼睑真正下垂后才会标记 data-expression。
    await page.clock.runFor(650);
    assert.equal(await expression(),'sad','播放顺序应从哭泣开始');
  }
  // 只改变本次无头页面的显示密度，核对双倍屏最大尺寸、静止保持及关闭后回收。
  const metrics = await page.context().newCDPSession(page);
  await metrics.send('Emulation.setDeviceMetricsOverride', { width: 960, height: 960, deviceScaleFactor: 2, mobile: false });
  await page.goto(origin + '/src/renderer/character.html');
  await page.waitForFunction(() => window.ready, null, { polling: 50 });
  await page.evaluate(defaults => {
    const m = window.model;
    window.layout({ ...m, visible:false });
    const now = Date.now();
    m.rect = { x:20, y:20, width:390, height:347 };
    m.appearance.settings = { ...defaults, characterId:'dragon', motion:false, blinkEnabled:false,
      statusCommand:true, statusCircles:true };
    m.statusActivity = { level:0, turns:[{id:7,since:now}], tool:{id:8,turn:7,time:now,actions:['command']},
      quota:{remaining:15} };
    // 静态动作只应首次绘制，重复布局和计时检查不应重绘。
    window.paintCounts = {};
    for (const id of ['status-art', 'code-rain', 'quota-shade']) {
      const ctx = document.getElementById(id).getContext('2d');
      const clear = ctx.clearRect.bind(ctx);
      window.paintCounts[id] = 0;
      ctx.clearRect = (...args) => { window.paintCounts[id]++; clear(...args); };
    }
    for (let i = 0; i < 10; i++) window.layout(m);
  }, STATUS_DEFAULTS);
  await page.clock.runFor(1500);
  // 只检查实际分配的画布尺寸，不依赖平台回收缓存的时机。
  const sizes = () => page.evaluate(() => ['status-art','code-rain','quota-shade'].map(id => {
    const c = document.getElementById(id);
    return [c.width,c.height,c.hidden];
  }));
  assert.deepEqual(await sizes(), [[780,694,false],[780,694,false],[740,360,false]]);
  assert.deepEqual(await page.evaluate(() => window.paintCounts), { 'status-art':1, 'code-rain':1, 'quota-shade':1 });
  await page.clock.runFor(4800);
  assert.deepEqual(await sizes(), [[0,0,true],[0,0,true],[740,360,false]]);
  await page.evaluate(() => {
    window.model.appearance.settings.statusCircles = false;
    window.layout(window.model);
  });
  assert.deepEqual(await sizes(), [[0,0,true],[0,0,true],[0,0,true]]);
  await metrics.detach();
  assert.deepEqual(errors,[]);
  console.log('状态表情无头验收通过');
} finally {
  await browser.close();
  if (errors.length) console.error(errors);
}
