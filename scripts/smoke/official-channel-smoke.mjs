import '../require-test-desktop.mjs';
import { _electron as electron } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findMove, GAME_VERSION, migrateGame, validGame } from '../../plugins/match3/shared/match3.js';
import { legacyMatch3 } from '../../tests/fixtures/match3.js';
import { out } from '../release/plugin-dist.mjs';
import { OfficialChannel } from '../../src/core/official-channel.js';
import { ART_STYLES } from '../../src/shared/art-styles.js';
import { packOutfit } from '../../src/shared/character-packs.js';
import { legacyInstall } from './legacy-plugins.mjs';

// 去掉末尾反斜杠，避免 Windows 启动器把路径后的引号当作转义字符。
const root = path.resolve(fileURLToPath(new URL('../../', import.meta.url)));
const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'dg-official-'));
const data = path.join(temp, 'user');
const executablePath = process.env.DRAGONGIRL_TEST_EXECUTABLE || process.env.DRAGONGIRL_TEST_BINARY;
const mirror = path.join(out, 'public');
const env = { ...process.env, DRAGONGIRL_TEST: '1', DRAGONGIRL_MONITOR_TEST: '1',
  DRAGONGIRL_DATA_DIR: data, DRAGONGIRL_FIXTURE_HOME: path.join(temp, 'fake-home'),
  DG_PLUGIN_MIRROR: mirror, DG_PLUGIN_DEV_DIRECTORY: out };
// 解包成品首次安装必须走应用内固定的公网源，禁止用开发目录代替用户实际的网络请求。
if (executablePath) {
  delete env.DG_PLUGIN_MIRROR;
  delete env.DG_PLUGIN_DEV_DIRECTORY;
  env.DRAGONGIRL_PLUGIN_NETWORK_TEST = '1';
}
delete env.ELECTRON_RUN_AS_NODE;
let application, page, pet;
const errors = [];
// 源码验证本地全部插件，成品按本次固定的生产签名目录核对，不能混用未发布角色。
const officialIds = await expectedPlugins();
// 源码目录走临时签名样本，未上架时成品单独提供普通 ZIP，二者不能重复显示。
const bundledMiku = !!executablePath && !officialIds.includes('official.miku');
const expectedInstalled = bundledMiku ? [...officialIds, 'dragongirl.miku'].sort() : officialIds;

// 独立读取预期编号，避免用界面返回的卡片数量验证界面自身。
async function expectedPlugins() {
  if (!executablePath) return (await fs.readdir(path.join(root, 'plugins'), { withFileTypes: true }))
    .filter(entry => entry.isDirectory()).map(entry => 'official.' + entry.name).sort();
  const config = JSON.parse(await fs.readFile(path.join(root, 'scripts/release/official-channel.json')));
  const { version: hostVersion } = JSON.parse(await fs.readFile(path.join(root, 'package.json')));
  return [...new OfficialChannel(config, { directory: data, hostVersion }).entries.keys()].sort();
}

// 使用隔离用户数据启动正式安装包或源码，记录每个页面的运行错误。
async function launch() {
  application = await electron.launch({ ...(executablePath ? { executablePath, args: [] } : { args: [root], cwd: root }), env, timeout: 60000 });
  application.process().stderr?.on('data', bytes => {
    if (/Error|failed|拒绝|异常|无法|错误/.test(String(bytes))) console.warn(String(bytes).slice(0, 500));
  });
  application.on('window', win => win.on('pageerror', error => errors.push(error.message)));
  for (let i = 0; i < 350; i++) {
    page = application.windows().find(win => win.url().endsWith('/dashboard.html'));
    pet = application.windows().find(win => win.url().endsWith('/character.html'));
    if (page && pet) break;
    await new Promise(resolve => setTimeout(resolve, 70));
  }
  assert.ok(page && pet, '管理页或桌宠未启动 ' + errors.join(' / '));
  // Windows 冷启动时还要创建解码沙箱，超时应覆盖大角色包的解码时间。
  page.setDefaultTimeout(executablePath ? 120000 : 50000);
  // 旧档升级也要等待大角色包下载并完成解码，成品使用与管理页相同的联网验收时限。
  pet.setDefaultTimeout(executablePath ? 120000 : 30000);
  await page.locator('[data-tab="plugins"]').click();
  await page.locator('.plug-refresh').waitFor();
}

// 对比真实界面与主进程中的安装列表，确保没有预装或重复下载。
async function installed() {
  return application.evaluate(() => [...globalThis.__dragonGirlApp.dashboard.plugins.store.items.keys()].sort());
}

// 未安装、安装和离线重启后都检查图片的解码尺寸，不能把首字占位符当作真实头像。
async function checkIcons(stage) {
  await page.waitForFunction(ids => {
    const cards = [...document.querySelectorAll('#plugin-list [data-plugin^="official."]')];
    return cards.length === ids.length && ids.every(id => cards.some(card => card.dataset.plugin === id)) && cards.every(card => {
      const image = card.querySelector('.plug-icon img');
      return card.querySelector('.plug-title > .plug-badge:first-child + h2 + .plug-version') &&
        image && image.complete && image.naturalWidth > 0 && image.naturalHeight > 0 &&
        image.getBoundingClientRect().width > 0;
    });
  }, officialIds, { timeout: 12000 });
  if (process.env.DRAGONGIRL_PLUGIN_SHOTS) {
    const directory = process.env.DRAGONGIRL_PLUGIN_SHOTS;
    await fs.mkdir(directory, { recursive: true });
    await application.evaluate(() => globalThis.__dragonGirlApp.dashboard.window.setSize(1230, 960));
    await page.evaluate(() => { document.getElementById('content-scroll').scrollTop = 0; });
    await page.locator('#plugin-list').screenshot({ path: path.join(directory, 'icons-' + stage + '.png'), scale: 'css' });
  }
  console.log('全部官方插件卡片的标记和图片均已核验', stage, officialIds.length);
}

// 通过真实按钮触发完整下载、验签和安装。
async function install(id) {
  const card = page.locator('[data-plugin="official.' + id + '"]');
  await card.locator('.plug-install').click();
  try { await card.locator('.plug-enable').waitFor(); }
  catch (error) { console.error(await card.innerText()); throw error; }
  return card;
}

// 仅在独立测试桌面上点选角色。逐一核对预览和桌宠使用的实际资源，切换不靠固定延时。
async function checkCharacterPlugin(folder) {
  const id = 'official.' + folder;
  const card = await install(folder);
  await card.locator('.plug-use').click();
  await page.locator('[data-tab=dragon-config]').click();
  const role = await application.evaluate((_, id) =>
    globalThis.__dragonGirlApp.dashboard.plugins.characters.find(character => character.id === id), id);
  assert.deepEqual(role.slots.style.choices.map(choice => choice.id), ART_STYLES);
  const slot = page.locator('#dragon-config[data-character="' + id + '"] [data-slot="style"]');
  await slot.waitFor();
  // 每个形象都以原版开始，依次切换五种材质后再切回原版。
  await slot.click();
  for (const style of [...ART_STYLES, 'original']) {
    const choices = page.locator('#dragon-gear-options button');
    assert.equal(await choices.count(), ART_STYLES.length);
    const choice = choices.nth(ART_STYLES.indexOf(style));
    if (await choice.getAttribute('aria-pressed') !== 'true') await choice.click();
    const { portrait } = packOutfit(role, { style });
    const asset = 'dragon://app/' + portrait.idle;
    await page.locator('#dragon-config-portrait[data-asset="' + asset + '"]').waitFor();
    await pet.locator('canvas#portrait[data-asset="' + asset + '"]').waitFor();
    await page.locator('#dragon-gear-options:not([aria-busy])').waitFor({ state: 'attached' });
    assert.equal(await slot.getAttribute('aria-expanded'), 'true');
    assert.equal(await choice.getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('#dragon-config-portrait').getAttribute('data-art-style'), style);
  }
  await page.locator('[data-tab=plugins]').click();
  console.log('签名角色的六种画风与双窗口资源通过', id);
}

// 通过隔离页面自己的浏览上下文检测棋局，不借用管理页的接口。
async function gameState() {
  return application.evaluate(async () => {
    const host = globalThis.__dragonGirlApp.dashboard.moduleHost;
    if (!host.active) return null;
    return host.active.wc.executeJavaScript(`({
      tiles: document.querySelectorAll('#match3-board button').length,
      ready: document.querySelector('#match3-board')?.getAttribute('aria-busy') === 'false',
      isolated: !window.require && !window.dragonGirl && !window.process,
      status: document.querySelector('#match3-status')?.dataset.state
    })`);
  });
}

// 验收首次安装、旧档恢复、隔离页面、断网重启与主动卸载。
try {
  await fs.mkdir(data);
  await fs.mkdir(path.join(env.DRAGONGIRL_FIXTURE_HOME, '.codex/sessions'), { recursive: true });
  await fs.writeFile(path.join(data, 'settings.json'), JSON.stringify({ locale: 'zh-CN', mode: 'desktop' }));
  const original = legacyMatch3();
  await fs.writeFile(path.join(data, 'match3.json'), JSON.stringify(original));
  await launch();
  if (executablePath) {
    await page.locator('.plug-refresh:enabled').waitFor();
    const online = await application.evaluate(() => {
      const { store, updater } = globalThis.__dragonGirlApp.dashboard.plugins;
      return { url: store.channel.source?.href, local: !!store.channel.mirror, failed: updater.directoryError };
    });
    assert.deepEqual(online, { url: 'https://raw.githubusercontent.com/InhamiRei/Codex-DragonGirl/refs/heads/official-plugins/', local: false, failed: false });
    console.log('成品已匿名读取正式插件目录，未使用本机镜像');
  }
  assert.deepEqual(await installed(), []);
  assert.equal(await page.locator('#companion-chooser button').count(), 1);
  assert.equal(await page.locator('.plug-install').count(), expectedInstalled.length);
  assert.deepEqual(await page.locator('.plug-list-card').evaluateAll(cards => cards.slice(0, 3).map(c => c.dataset.plugin)),
    ['official.room', 'official.match3', 'official.water']);
  await checkIcons('available');
  // 托管桌面用真实安装点击记录初始高度，按插件编号追踪重绘后的卡片。
  await page.evaluate(() => {
    const list = document.getElementById('plugin-list');
    const heights = new Map();
    window.iconChecks = { progress: 0, missing: 0, shifts: [], samples: {} };
    // 在按钮禁用和首个进度通知之前记录可安装卡片。
    list.addEventListener('click', event => {
      const card = event.target.closest('.plug-install')?.closest('[data-plugin]');
      if (card) heights.set(card.dataset.plugin, card.getBoundingClientRect().height);
    }, true);
    // 只比较同一可安装卡片，保留完成后移入已安装分组的正常排序。
    new MutationObserver(() => {
      for (const progress of list.querySelectorAll('.plug-transfer')) {
        window.iconChecks.progress++;
        const card = progress.closest('[data-plugin]');
        if (!card?.querySelector('.plug-icon img')?.src) window.iconChecks.missing++;
        if (!card?.querySelector('.plug-install') || !card.getClientRects().length) continue;
        const id = card.dataset.plugin, before = heights.get(id), current = card.getBoundingClientRect().height;
        window.iconChecks.samples[id] = (window.iconChecks.samples[id] ?? 0) + 1;
        if (before !== current) window.iconChecks.shifts.push({ id, before, current, progress: progress.value });
      }
    }).observe(list, { childList: true, subtree: true });
  });
  await install('water');
  // 先验收格式 3 角色，最后仍选中麻吕以保持后续离线重启检查的前置条件。
  if (bundledMiku || officialIds.includes('official.miku')) {
    const id = bundledMiku ? 'dragongirl.miku' : 'official.miku';
    const card = page.locator('[data-plugin="' + id + '"]');
    await card.locator('.plug-icon img').evaluate(image => image.decode());
    await card.locator('.plug-install').click();
    await card.locator('.plug-enable').waitFor();
    // 独立桌面以实际安装状态确认随附 ZIP 没有取得目录签名身份。
    assert.equal(await application.evaluate((_, key) =>
      globalThis.__dragonGirlApp.dashboard.plugins.store.items.get(key).pkg.official, id), !bundledMiku);
    assert.equal(await card.locator('.plug-badge').first().getAttribute('data-origin'),'community');
    assert.match(await card.textContent(),/wuchenovo/);
    await card.locator('.plug-use').click();
    await page.locator('[data-tab=dragon-config]').click();
    const panel = page.locator('#dragon-config[data-character="' + id + '"]');
    await panel.locator('[data-slot="preset"]').waitFor();
    await panel.locator('[data-slot="style"]').waitFor();
    await page.locator('[data-tab=plugins]').click();
  }
  for (const folder of ['dafeiyu', 'jiqimao']) {
    if (officialIds.includes('official.' + folder)) await checkCharacterPlugin(folder);
  }
  for (const id of ['kanna', 'kokkoro', 'maro']) {
    const card = await install(id);
    if (id === 'kokkoro') await checkIcons('mixed');
    await card.locator('.plug-use').click();
    await pet.locator('#portrait[data-asset*="/' + id + '/idle.png"]').waitFor({ state: 'attached' });
    if (id === 'maro') await pet.locator('.character-sprites').waitFor();
    await page.locator('[data-tab=dragon-config]').click();
    await page.locator('#dragon-config-portrait[data-asset*="/' + id + '/idle.png"]').waitFor();
    await page.locator('[data-tab=plugins]').click();
    console.log('切换与预览通过', id);
  }
  // 小屋仅在安装启用后进入侧栏，点击插件列表可关闭整个隔离页面。
  const shortcut = page.locator('.main-nav [data-tab="room"]');
  assert.equal(await shortcut.count(), 0);
  const room = await install('room');
  await shortcut.waitFor();
  assert.deepEqual(await shortcut.evaluate(b => [b.previousElementSibling.previousElementSibling.dataset.tab, b.nextElementSibling.dataset.tab]),
    ['plugins', 'changelog']);
  await shortcut.click();
  await page.locator('[data-tab="room"][aria-current="page"]').waitFor();
  // 侧栏在点击时立即高亮，原生视图的实际挂载需单独确认。
  await page.locator('#room[data-mounted="true"]').waitFor({ state: 'attached', timeout: 32000 });
  assert.equal(await application.evaluate(() => globalThis.__dragonGirlApp.dashboard.moduleHost.active.id), 'official.room');
  await page.locator('[data-tab="plugins"]').click();
  await room.locator('.plug-enable input').click();
  await shortcut.waitFor({ state:'detached' });
  await room.locator('.plug-enable input').click();
  await shortcut.waitFor();
  const game = await install('match3');
  await checkIcons('installed');
  const checks = await page.evaluate(() => window.iconChecks);
  assert.equal(checks.missing, 0);
  assert.deepEqual(checks.shifts, [], '安装进度改变了插件卡片高度');
  console.log('安装期间卡片高度及图标核对通过，进度采样数', checks.progress, JSON.stringify(checks.samples));
  if (executablePath) {
    assert.ok(checks.progress > 0, '没有观察到下载进度卡片');
    assert.ok(Object.keys(checks.samples).length > 0, '未采样到正在安装的可见卡片');
  }
  await game.locator('.plug-play').click();
  let state;
  for (let i = 0; i < 125; i++) {
    state = await gameState();
    if (state?.ready) break;
    await new Promise(resolve => setTimeout(resolve, 90));
  }
  assert.deepEqual(state, { tiles: 64, ready: true, isolated: true, status: 'saved' });
  // 在签名页面完成一次有效交换，验证宿主持久化真实变化。
  const move = findMove(original.board);
  const before = await application.evaluate(() => globalThis.__dragonGirlApp.dashboard.plugins.store.items.get('official.match3').state.save);
  // 正式通道也必须安装可识别冰层的规则，不能用上一版的成功启动代替新版迁移。
  assert.deepEqual(before, migrateGame(original));
  const pair = Array.isArray(move) ? move : [move.first, move.second];
  await application.evaluate(async (_, pair) => {
    await globalThis.__dragonGirlApp.dashboard.moduleHost.active.wc.executeJavaScript(
      `{const t=document.querySelectorAll('#match3-board button');t[${pair[0]}].click();t[${pair[1]}].click()}`);
  }, pair);
  let saved;
  for (let i = 0; i < 80; i++) {
    saved = await application.evaluate(() => globalThis.__dragonGirlApp.dashboard.plugins.store.items.get('official.match3').state.save);
    if (saved.score > before.score) break;
    await new Promise(resolve => setTimeout(resolve, 80));
  }
  assert.ok(validGame(saved) && saved.score > before.score, '棋局未正确落盘');
  console.log('隔离界面、64 个棋格、旧档续玩、保存通过');
  await application.close();
  application = null;
  env.DG_PLUGIN_MIRROR = path.join(temp, 'offline');
  await launch();
  assert.deepEqual(await installed(), expectedInstalled);
  await checkIcons('offline');
  // 逐帧动画接管显示后原始底图会被隐藏，验证实际可见的动作画布。
  await pet.locator('#portrait[data-asset*="/maro/idle.png"]').waitFor({ state: 'attached' });
  await pet.locator('.character-sprites').waitFor();
  assert.deepEqual(await application.evaluate(() => globalThis.__dragonGirlApp.dashboard.plugins.store.items.get('official.match3').state.save), saved);
  await page.locator('[data-plugin="official.maro"] .plug-remove').click();
  await page.locator('.plug-keep-data').click();
  await pet.locator('#portrait[data-asset*="codex-dragon-girl"]').waitFor();
  assert.deepEqual(await installed(), expectedInstalled.filter(id => id !== 'official.maro'));
  assert.deepEqual(errors, []);
  console.log('离线启动、设置和棋局恢复、卸载及回退通过');
  await application.close();
  application = null;

  // 用独立旧数据先断网启动。不能覆盖用户选择，不能丢掉缺少原应用代码的游戏实例。
  const legacy = path.join(temp, 'previous');
  await fs.mkdir(legacy);
  const expected = await legacyInstall(legacy);
  env.DRAGONGIRL_DATA_DIR = legacy;
  await launch();
  await pet.locator('#portrait[data-asset*="codex-dragon-girl"]').waitFor();
  await page.locator('[data-plugin="official.match3"] .plug-retry').waitFor();
  assert.deepEqual(await installed(), ['official.match3', 'official.water']);
  assert.equal(await application.evaluate(() => globalThis.__dragonGirlApp.monitor.settings.characterId), 'maro');
  await application.close();
  application = null;
  if (executablePath) delete env.DG_PLUGIN_MIRROR;
  else env.DG_PLUGIN_MIRROR = mirror;
  await launch();
  await pet.locator('#portrait[data-asset*="/maro/idle.png"]').waitFor({ state: 'attached' });
  await page.locator('[data-plugin="official.match3"] .plug-play').waitFor();
  await page.locator('.plug-refresh:enabled').waitFor();
  const restored = await application.evaluate(() => {
    const { monitor, dashboard } = globalThis.__dragonGirlApp;
    const items = dashboard.plugins.store.items;
    const game = items.get('official.match3'), water = items.get('official.water');
    return {
      character: monitor.settings.characterId, outfit: monitor.settings.maroOutfitId,
      signed: [...items.values()].every(item => item.state.signed), game: game.state.save,
      folder: game.folder, boss: game.state.settings.bossMode, water: water.records[0].amount,
      enabled: water.state.enabled, cup: water.state.settings.cup,
    };
  });
  assert.deepEqual(await installed(), ['official.maro', 'official.match3', 'official.water']);
  // 升级到冰层版只允许存档版本变化，棋盘、道具、关卡和分数必须与旧版逐项一致。
  assert.ok(validGame(restored.game));
  assert.deepEqual(restored, { character: 'maro', outfit: 'cardigan-redraw', signed: true,
    game: { ...expected.game, version: GAME_VERSION },
    folder: expected.folder, boss: false, water: 325, enabled: false, cup: 425 });
  assert.deepEqual(errors, []);
  console.log(expected.legacy ? '1.10.5' : '兼容夹具', '旧档离线启动、仅恢复焦糖开衫麻吕、损坏副本补齐、喝水与棋局保留通过');
  await application.close();
  application = null;

  // 用同一份验签包复现无法迁移的旧棋盘。安装完成后核对原件字节、警告和新棋盘，不能只检查安装按钮。
  env.DG_PLUGIN_MIRROR = mirror;
  const damaged = path.join(temp, 'damaged-board');
  env.DRAGONGIRL_DATA_DIR = damaged;
  await fs.mkdir(damaged);
  await fs.writeFile(path.join(damaged, 'settings.json'), JSON.stringify({ locale: 'zh-CN', mode: 'desktop' }));
  const legacyFile = path.join(damaged, 'match3.json');
  const newer = JSON.stringify({ ...original, version: GAME_VERSION + 1 });
  await fs.writeFile(legacyFile, newer);
  await launch();
  const recovered = page.locator('[data-plugin="official.match3"]');
  // 新版规则才认识的棋局不能被判作坏档，也不能提供重开按钮。
  const incompatible = await application.evaluate(async () => {
    const manager = globalThis.__dragonGirlApp.dashboard.plugins;
    try { await manager.command('install', { id: 'official.match3' }); }
    catch (error) { return error.message; }
  });
  assert.match(incompatible, /棋局来自更新版本/);
  assert.equal(await fs.readFile(legacyFile, 'utf8'), newer);
  assert.equal(await recovered.locator('.plug-recover-board').count(), 0);
  assert.deepEqual(await installed(), []);
  const partial = JSON.stringify({ ...original, board: original.board.slice(0, 17) });
  await fs.writeFile(legacyFile, partial);
  await recovered.locator('.plug-install').click();
  const confirmation = recovered.locator('.plug-recover-board');
  await confirmation.waitFor();
  assert.equal(await fs.readFile(legacyFile, 'utf8'), partial);
  assert.deepEqual(await installed(), []);
  // 目录复查不等于用户同意重开。确认时切断下载，必须复用当前签名包。
  await application.evaluate(async () => {
    const { plugins } = globalThis.__dragonGirlApp.dashboard;
    await plugins.updater.check();
    plugins.store.channel.download = async () => { throw Error('不应重新下载'); };
  });
  assert.deepEqual(await installed(), []);
  // 两份内容不同的坏档不能共用确认。替换成写到一半的文件后，必须再次征得同意。
  const raw = partial.slice(0, -4);
  await fs.writeFile(legacyFile, raw);
  await application.evaluate(async () => {
    await globalThis.__dragonGirlApp.dashboard.plugins.command('recover-board', { id: 'official.match3' });
  });
  assert.equal(await fs.readFile(legacyFile, 'utf8'), raw);
  assert.deepEqual(await installed(), []);
  await confirmation.click();
  await recovered.locator('.plug-enable').waitFor();
  const result = await application.evaluate(() => {
    const store = globalThis.__dragonGirlApp.dashboard.plugins.store;
    const item = store.items.get('official.match3');
    return { signed: item.state.signed, save: item.state.save, folder: item.folder, warnings: store.warnings };
  });
  assert.ok(result.signed && validGame(result.save));
  assert.ok(result.warnings.some(warning => warning.includes('已保留原文件')));
  const backups = (await fs.readdir(result.folder)).filter(name => name.startsWith('match3-recovered-'));
  assert.equal(backups.length, 1);
  assert.equal(await fs.readFile(path.join(result.folder, backups[0]), 'utf8'), raw);
  await recovered.locator('.plug-play').click();
  for (let i = 0; i < 125 && !(await gameState())?.ready; i++) await new Promise(resolve => setTimeout(resolve, 90));
  assert.deepEqual(await gameState(), { tiles: 64, ready: true, isolated: true, status: 'saved' });
  console.log('损坏棋局保留原件，签名游戏可安装并进入新棋盘');
} finally {
  if (errors.length) console.warn(errors);
  await application?.close();
  await fs.rm(temp, { recursive: true, force: true, maxRetries: 5 });
}
