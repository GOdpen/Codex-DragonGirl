import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { generateKeyPairSync } from 'node:crypto';
import { buildCatalogEntry, envelope } from '../release/plugin-dist.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { languageFor, languageOptions } from '../../src/core/locales.js';
import { normalizeSettings } from '../../src/core/settings.js';
import { pluginPresentation } from '../../src/core/official-plugins.js';
import { OfficialChannel, listing } from '../../src/core/official-channel.js';
import { CHARACTERS } from '../../src/shared/characters.js';
import { frozenMatch3 } from '../../tests/fixtures/match3.js';

// 仅使用静音、离线的无头内核。测试桥没有原生窗口、文件选择器、操作系统输入或账户访问能力。
if (process.env.PWDEBUG) throw Error('仅支持无界面检查');
const root = fileURLToPath(new URL('../../', import.meta.url));
const shots = process.env.DG_GALLERY_SHOTS;
if (shots) await fs.mkdir(shots, { recursive:true });
// 只读项目内的公开清单，图标由已验签的内置目录提供。
const readJSON = async file => JSON.parse(await fs.readFile(path.join(root,file),'utf8'));
const { version } = await readJSON('package.json');
const channel = new OfficialChannel(await readJSON('scripts/release/official-channel.json'),
  {hostVersion:version, directory:root});
const order = ['room','dafeiyu','jiqimao','match3','water','kanna','kokkoro','maro'];
// 示例安装小屋，其余卡片按真实目录的轻量元数据显示。
const items = order.map(folder => {
  const entry = channel.entries.get('official.' + folder);
  const pkg = listing(entry);
  return { manifest:pkg.manifest, official:true, installed:folder === 'room', view:entry.kind === 'view',
    enabled:folder === 'room', downloadSize:entry.size, ...pluginPresentation(pkg),
    icon:'data:image/webp;base64,' + entry.thumbnail.toString('base64') };
});
// 正式目录仍按已发布的版本校验。把本次投稿单独放入临时签名目录，使用真实缩略图和维护方。
const { publicKey, privateKey } = generateKeyPairSync('ed25519');
const { pkg: submission, thumbnail } = await buildCatalogEntry(privateKey, 'miku');
const preview = new OfficialChannel({
  publicKey:publicKey.export({format:'pem', type:'spki'}),
  catalog:envelope(privateKey, 'index', { revision:1, entries:[submission.signed],
    thumbnails:{ [submission.info.id]:thumbnail.toString('base64') } }),
}, {hostVersion:version, directory:root});
const roleEntry = preview.entries.get('official.miku');
const rolePackage = listing(roleEntry);
const illustration = { manifest:rolePackage.manifest, official:true, installed:false,
  ...pluginPresentation(rolePackage), downloadSize:roleEntry.size,
  icon:'data:image/webp;base64,'+roleEntry.thumbnail.toString('base64') };
const browser = await chromium.launch({ headless:true, args:['--mute-audio','--disable-audio-output','--disable-notifications','--disable-gpu'] });
try {
  const page = await browser.newPage({ viewport:{width:1100,height:775}, offline:true, serviceWorkers:'block' });
  page.setDefaultTimeout(7000);
  const errors = [];
  page.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
  // 将内部素材协议映射到拦截的虚拟来源。读取范围固定在项目界面、翻译和样例资源下。
  await page.route('**/*', async route => {
    const {origin,pathname} = new URL(route.request().url());
    const file = path.resolve(root,'.' + pathname);
    if (origin !== 'https://app.invalid' || !file.startsWith(root) ||
        !/^\/(src|assets|locales|plugins\/match3|examples\/plugins\/character-full)\//.test(pathname)) return route.abort();
    const bytes = await fs.readFile(file).catch(() => null);
    if (!bytes) return route.abort();
    if (file.endsWith('.js'))
      return route.fulfill({contentType:'text/javascript',body:bytes.toString().replaceAll('dragon://app',origin)});
    return route.fulfill({path:file});
  });
  // 真实页面使用内存快照，所有数字都是演示数据，禁止从用户的配置及账本回填。
  await page.addInitScript(({items, version, settings, language, languages, characters, game}) => {
    const room = { id:items[0].manifest.id, name:items[0].manifest.name, open:false };
    const now = Date.now();
    const instances = ['Plus', 'Pro'].map((plan,index) => ({
      id:String(index),name:'Demo ' + (index+1),origin:'默认目录',home:'demo-'+index,
      running:true,pids:[index+1],account:{planType:plan.toLowerCase()},
      quota:{capturedAt:now,buckets:[{id:'codex',windows:[
        {minutes:300, remaining:index ? 68 : 87, resetsAt:now+7200000},
        {minutes:10080, remaining:index ? 91 : 42, resetsAt:now+264000000},
      ]}]},
    }));
    const snapshot = {appVersion:version,language,languages,instances,projects:[],appearance:{},settings,
      summary:{},characters,today:{homes:{0:234512,1:136475}},dashboardVisible:true,
      systemZone:'Asia/Shanghai',startupSupported:false,resetReminders:false};
    window.catalog = {items, warnings:[],online:true,checking:false,offline:false};
    window.checks = 0;
    window.dragonGirl = new Proxy({
      bundledPlugins:true,
      // 只保留目录和语言变化的测试回调。
      onPlugins(cb) {window.refreshPlugins = () => cb({});},
      // 仅切换当前内存页面。
      onLocale(cb) {window.setLanguage = cb;},
      // 不连接 IPC 或下载插件，返回与管理页约定一致的快照副本。
      async command(cmd, data) {
        if (cmd === 'snapshot') return structuredClone(snapshot);
        if (cmd !== 'plugins') return;
        if (data.action === 'room-shortcut') return room;
        if (data.action === 'match3-open') return { game, revision:1, bossMode:true };
        if (data.action === 'list') return structuredClone(window.catalog);
        if (data.action === 'check') window.checks++;
      },
    },{get:(obj,key) => obj[key] ?? (()=>()=>{})});
  }, {items,version,settings:normalizeSettings({snowEnabled:false,soundEnabled:false,dashboardTheme:'light'}),
    language:languageFor('zh-CN'),languages:languageOptions(),characters:CHARACTERS,game:frozenMatch3()});
  await page.goto('https://app.invalid/src/renderer/dashboard.html');
  const row = page.locator('.plug-group').last();
  // 通过页面元素的激活方法完成无头检查，避免向真实桌面发送键鼠事件。
  const press = selector => page.locator(selector).first().evaluate(el => el.click());
  // 使用明确的可见数量判定异步刷新已完成。
  const filter = value => press('[data-filter="'+value+'"]');
  // 只截取页面原有组件。没有指定输出目录时不生成图像。
  async function capture(name, selector) {
    if (!shots) return;
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].filter(i=>i.offsetWidth).map(i=>i.decode()));
    });
    await page.locator(selector).first().screenshot({path:path.join(shots,name+'.png'),animations:'disabled'});
  }
  // 复用同一页面核对两种首页语言的真实设置、角色及账号入口。
  async function gallery(code) {
    await press('[data-tab="overview"]');
    await page.locator('.account').first().waitFor();
    await capture('quota-'+code,'#accounts');
    await capture('account-'+code,'#accounts .account');
    await press('[data-tab="settings"]');
    // 外观页保留动作反馈、刷新率、眼神和眨眼，循环开关已迁到动作页。
    await press('[data-settings-tab="appearance"]');
    await page.locator('[data-settings-pane="appearance"]').waitFor();
    // 截取动画、跟随和眨眼选项，不依赖原生窗口专属控件。
    if (shots) {
      const motion = page.locator('label[for="character-motion"]');
      await motion.waitFor();
      await motion.evaluate(label => label.closest('.setting-row').scrollIntoView({block:'start',behavior:'instant'}));
      await page.locator('#natural-blink').waitFor();
      assert.ok(await page.locator('#content-scroll').evaluate(el=>el.scrollTop > 0));
      // 按最后一行的实际高度收边，避免下一行的选择框被底部保存栏截断。
      const bottom = await page.locator('#natural-blink').evaluate(el=>el.closest('.setting-row').getBoundingClientRect().bottom);
      const footer = await page.locator('#settings-save-bar').boundingBox();
      await page.setViewportSize({ width:1100, height:Math.ceil(bottom + footer.height) });
      const clip = await page.locator('.workspace').boundingBox();
      await page.screenshot({ clip, path:path.join(shots,'appearance-'+code+'.png'), animations:'disabled' });
      await page.setViewportSize({width:1100,height:775});
    }
    // 通过完整管理页切到动作页。聚焦命令行开关后应立即看到右侧预览，无须点击播放。
    await press('[data-settings-tab="actions"]');
    await page.locator('#dynamic-expressions').waitFor();
    await page.locator('#idle-action-cycle').waitFor();
    await page.locator('#statusCommand').evaluate(input => input.focus({preventScroll:true}));
    await page.locator('#action-preview[data-action="command"]').waitFor();
    await page.waitForFunction(() => {
      const canvas = document.querySelector('#action-preview canvas');
      return canvas?.width > 0 && canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data
        .some((v,i) => i%4 === 3 && v > 192);
    });
    await capture('actions-'+code,'.workspace');
    await press('[data-tab="dragon-config"]');
    await page.locator('#dragon-config-portrait[data-asset]').waitFor();
    const styles = '.dragon-slot[data-slot="white-art"]';
    if (await page.locator(styles).getAttribute('aria-expanded') !== 'true') await press(styles);
    await page.locator('[data-art-styles] .dragon-gear-option').first().waitFor();
    await capture('wardrobe-'+code,'.workspace');
    await press('[data-tab="plugins"]');
    await page.locator('.plug-filter').first().waitFor();
    // 以可见卡片的边缘为界，避免首页截图下面残留半张卡片。
    const bottom = await page.locator('[data-plugin="official.dafeiyu"]').evaluate(el => el.getBoundingClientRect().bottom);
    await page.setViewportSize({ width:1100, height:Math.ceil(bottom + 9) });
    await capture('plugins-'+code,'.workspace');
    await page.setViewportSize({ width:1100, height:775 });
  }
  await page.locator('#accounts .account').first().waitFor();
  await gallery('zh-CN');
  await page.evaluate(l=>window.setLanguage(l),languageFor('en-US'));
  await gallery('en-US');
  await page.evaluate(l=>window.setLanguage(l),languageFor('zh-CN'));
  await page.locator('.plug-filter').first().waitFor();
  assert.equal(await page.locator('.page-header .plug-refresh:visible').count(),1);
  assert.equal(await page.locator('#plugin-check + #plugin-import').count(),1);
  await press('#plugin-check');
  assert.equal(await page.evaluate(()=>window.checks),1);
  // 无头回归：从真实列表回调推进安装和更新，逐帧核对卡片及相邻内容不被进度条推开。
  async function checkTransferLayout(locale, width) {
    await page.setViewportSize({width, height:775});
    const rows = await page.evaluate(async () => {
      await document.fonts.ready;
      const id = 'official.match3';
      // 记录相对于列表的布局，排除切换插件页时外层滚动位置的影响。
      function geometry() {
        const list = document.getElementById('plugin-list').getBoundingClientRect();
        return [...document.querySelectorAll('.plug-list-card:not([hidden])')].map(card => {
          // 卡片内的文本、按钮和图标也要留在原位。
          const box = node => {
            const r = node.getBoundingClientRect();
            return [r.left - list.left, r.top - list.top, r.width, r.height];
          };
          return [card.dataset.plugin, box(card),
            ...[...card.querySelectorAll('.plug-icon,.plug-title,.plug-copy p,.plug-meta,.plug-list-actions')].map(box)];
        });
      }
      const frames = [];
      for (const value of [undefined, 0, 35, 100, undefined]) {
        for (const item of window.catalog.items) item.progress = value;
        window.refreshPlugins();
        await new Promise(resolve => requestAnimationFrame(resolve));
        const bars = [...document.querySelectorAll('.plug-list-card .plug-transfer')];
        // 确保真正测到了当前进度，进度条必须在卡片内且不能遮挡文字或按钮。
        const valid = bars.every(bar => {
          const card = bar.closest('.plug-list-card');
          const r = bar.getBoundingClientRect(), bounds = card.getBoundingClientRect();
          const bottom = Math.max(...[...card.children].map(child => child.getBoundingClientRect().bottom));
          return bar.value === value && bar.max === 100 && bar.getAttribute('aria-label') &&
            r.width > 0 && r.height > 0 && r.left >= bounds.left && r.right <= bounds.right &&
            r.top >= bottom && r.bottom <= bounds.bottom;
        });
        const cards = geometry();
        const game = document.querySelector('[data-plugin="'+id+'"]');
        frames.push({cards, valid, bars:bars.length, disabled:game.querySelector('.plug-install')?.disabled});
      }
      return frames;
    });
    const sizes = rows.map(frame => frame.cards.find(([id]) => id === 'official.match3')[1][3]);
    console.log('消消乐卡片高度',locale,width,sizes);
    for (const [i, frame] of rows.entries()) {
      const downloading = i > 0 && i < rows.length - 1;
      assert.equal(frame.bars, downloading ? frame.cards.length : 0);
      if (frame.disabled !== undefined) assert.equal(frame.disabled, downloading);
      assert.deepEqual(frame.cards,rows[0].cards,locale+' '+width+' 进度变化时卡片或内部内容发生位移');
      assert.ok(frame.valid,locale+' '+width+' 下载进度条不可见或遮挡内容');
    }
    return sizes[0];
  }
  const installHeight = await checkTransferLayout('zh-CN',1100);
  // 先核对原有目录的空结果，再加入真实的第三方角色，验证更新后筛选保留。
  await filter('community');
  await row.locator('.plug-empty').waitFor();
  assert.equal(await row.locator('.plug-count').textContent(),'0');
  await page.evaluate(item=>{window.catalog.items.unshift(item);window.refreshPlugins();},illustration);
  await row.locator('.plug-card:visible').first().waitFor();
  await filter('role');
  assert.equal(await row.locator('.plug-card:visible').count(),1);
  assert.equal(await row.locator('.plug-card:visible .plug-title > :first-child').textContent(),'第三方');
  const miku = row.locator('[data-plugin="official.miku"]:visible');
  assert.equal(await miku.count(),1);
  assert.match(await miku.textContent(),/初音未来/);
  assert.match(await miku.textContent(),/wuchenovo/);
  await miku.locator('.plug-icon img').evaluate(image=>image.decode());
  await capture('community-miku','.workspace');
  await filter('game');
  assert.equal(await row.locator('.plug-empty').isVisible(),true);
  await filter('official');
  assert.equal(await row.locator('.plug-card:visible').getAttribute('data-plugin'),'official.match3');
  await filter('game');
  assert.equal(await row.locator('.plug-card:visible').count(),7);
  await filter('role');
  assert.equal(await row.locator('.plug-card:visible').count(),5);
  await filter('all');
  assert.equal(await row.locator('.plug-card:visible').count(),8);
  assert.equal(await page.locator('.plug-group').first().locator('.plug-card:visible').count(),1);
  // 模拟小屋尚未安装、目录返回顺序不固定的情形。常用三项置顶，其余六个角色保持原顺序。
  const pinned = ['official.room', 'official.match3', 'official.water'];
  const roles = ['miku', 'dafeiyu', 'jiqimao', 'kanna', 'kokkoro', 'maro'];
  const descriptions = [
    '初音未来桌宠，在「陪伴配置」中切换 5 个系列、14 套形象。Hatsune Miku, © Crypton Future Media, Inc. 2007',
    'Deepseek大肥鱼桌宠，安装后在「陪伴配置」中切换',
    'Gemini极其猫，安装后在「陪伴配置」中切换',
    ...['康娜','可可萝','麻吕'].map(name => name + '桌宠，安装后在「陪伴配置」中切换'),
  ];
  await page.evaluate(() => {
    const items = window.catalog.items;
    const [room] = items.splice(items.findIndex(item => item.manifest.id === 'official.room'), 1);
    items.push({ ...room, installed:false, enabled:false });
    window.refreshPlugins();
  });
  await row.locator('[data-plugin="official.room"] .plug-install').waitFor();
  const ids = await row.locator('.plug-card').evaluateAll(cards => cards.map(card => card.dataset.plugin));
  assert.deepEqual(ids, [...pinned, ...roles.map(id => 'official.' + id)]);
  for (const [index, role] of roles.entries()) {
    const card = row.locator('[data-plugin="official.' + role + '"]');
    assert.equal(await card.locator('.plug-copy p').textContent(), descriptions[index]);
    const meta = await card.locator('.plug-meta').textContent();
    assert.match(meta, role === 'miku' ? /^wuchenovo · \d+\.\d MiB$/ : /^\d+\.\d MiB$/);
  }
  // 在内存中切换为本机预览包编号，核对安装前后的文案与第三方身份均不变。
  await page.evaluate(() => {
    const local = window.catalog.items.find(item => item.manifest.id === 'official.miku');
    local.manifest.id = 'dragongirl.miku';
    local.official = false;
    window.refreshPlugins();
  });
  const local = row.locator('[data-plugin="dragongirl.miku"]');
  await local.waitFor();
  assert.equal(await local.locator('.plug-copy p').textContent(), descriptions[0]);
  assert.match(await local.locator('.plug-meta').textContent(), /^wuchenovo · /);
  if (shots) {
    await page.setViewportSize({width:1200, height:1600});
    await capture('plugin-cards-zh-CN', '#plugin-list');
    await filter('role');
    await capture('plugin-roles-zh-CN', '#plugin-list');
    await filter('all');
    await page.setViewportSize({width:1100,height:775});
  }
  // 安装后的列表单独排序，官方卡片既不显示联名，也不留下空白的大小行。
  await page.evaluate(ids => {
    for (const item of window.catalog.items) item.installed = ids.includes(item.manifest.id);
    window.refreshPlugins();
  }, [...pinned, 'official.dafeiyu']);
  const installed = page.locator('.plug-group').first();
  await installed.locator('[data-plugin="official.dafeiyu"] .plug-remove').waitFor();
  assert.deepEqual(await installed.locator('.plug-card').evaluateAll(cards => cards.map(c => c.dataset.plugin)),
    [...pinned, 'official.dafeiyu']);
  assert.equal(await installed.locator('.plug-meta').count(), 0);
  // 从可安装分组移入已安装分组后，单行简介卡片不因移除文件大小而变矮。
  const gameCard = installed.locator('[data-plugin="official.match3"]');
  assert.equal((await gameCard.boundingBox()).height,installHeight);
  assert.equal(await installed.locator('[data-plugin="official.dafeiyu"] .plug-copy p').textContent(), descriptions[1]);
  // 检查更新中的按钮禁止重复操作，失败提示能随语言刷新且不清除筛选。
  await filter('community');
  await page.evaluate(()=>{Object.assign(window.catalog,{checking:true,offline:true});window.refreshPlugins();});
  await page.locator('#plugin-check:disabled').waitFor();
  for (const {locale} of languageOptions()) {
    const language=languageFor(locale);
    await page.evaluate(l=>window.setLanguage(l),language);
    await page.locator('.plug-filter').first().waitFor();
    assert.equal(await page.textContent('#plugin-update-status'),language.catalog.messages['plugins.offline']);
    assert.equal(await row.locator('.plug-count').textContent(),'1');
    for (const width of [880,1160]) {
      await page.setViewportSize({width,height:720});
      assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('.page-header,.plug-bar,.plug-title,.plug-filters,.plug-card')]
        .filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className)),[],locale+' 宽度 '+width);
    }
    // 在全部卡片可见时检查官方、第三方、已安装与待安装四种状态，再恢复原来的筛选。
    await filter('all');
    for (const width of [880,1160]) await checkTransferLayout(locale,width);
    await filter('community');
  }
  // 旧版内置棋盘把控件挂到导入按钮旁。真实切换列表、游戏和返回，防止共用容器误藏返回按钮。
  await page.evaluate(() => {
    const match = window.catalog.items.find(item => item.manifest.id === 'official.match3');
    Object.assign(match, { installed:true, enabled:true, view:false, match3:{ session:'test' } });
    Object.assign(window.catalog, { checking:false, offline:false });
    window.refreshPlugins();
  });
  await page.locator('#plugin-check:enabled').waitFor();
  await press('[data-plugin="official.match3"] .plug-play');
  await page.locator('#match3-board button').first().waitFor();
  for (const selector of ['#plugin-check','#plugin-import','#plugin-update-status'])
    assert.equal(await page.locator(selector).isVisible(),false,selector);
  for (const selector of ['#match3-back','#match3-header-total','#match3-boss-mode','#match3-dance img'])
    assert.equal(await page.locator(selector).isVisible(),true,selector);
  await press('#match3-back');
  await page.locator('#plugin-import').waitFor();
  assert.equal(await page.locator('#match3-actions').isVisible(),false);
  await press('[data-tab="overview"]');
  assert.equal(await page.locator('#plugin-check').isVisible(),false);
  assert.equal(await page.locator('#plugin-update-status').isVisible(),false);
  assert.deepEqual(errors,[]);
  console.log('无头管理页通过，六语、窄屏、组合筛选、切换、离线和更新状态一致。');
} finally {
  await browser.close();
}
