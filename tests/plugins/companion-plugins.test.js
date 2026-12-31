import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { buildFiles, buildCatalogEntry, envelope, signedPackage } from '../../scripts/release/plugin-dist.mjs';
import { exportCharacterPlugin } from '../../scripts/tools/export-character-plugins.mjs';
import { optionalCharacterFiles } from '../../scripts/release/release-payload.mjs';
import { optionalCharacter, OPTIONAL_ID, CATALOG_ID } from '../../src/core/optional-character.js';
import { languageFor, languageOptions } from '../../src/core/locales.js';
import { OfficialChannel, pluginDigest } from '../../src/core/official-channel.js';
import { readPluginZip, validateMedia } from '../../src/core/plugin-package.js';
import { SettingsStore } from '../../src/core/settings.js';
import { PluginManager } from '../../src/main/plugins.js';
import { PackMotion } from '../../src/renderer/pack-portrait.js';
import { ART_STYLES } from '../../src/shared/art-styles.js';
import { packOutfit } from '../../src/shared/character-packs.js';

const names = { dafeiyu: '大肥鱼', jiqimao: '极其猫' };

// 只运行真实的表情控制器和虚拟时钟，不创建窗口。眨眼、成功和失败结束均回到待机。
test('角色插件 · 六种画风响应眨眼、任务结果和表情开关', async t => {
  const roles = await Promise.all(Object.keys(names).map(async folder =>
    JSON.parse(await fs.readFile('plugins/' + folder + '/package/manifest.json')).character));
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(Math, 'random', () => 0);
  const previous = globalThis.document;
  globalThis.document = { hidden: false };
  t.after(() => {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  });
  for (const role of roles) for (const style of ART_STYLES) {
    const pack = packOutfit(role, { style });
    const motion = new PackMotion();
    const settings = {};
    const model = { appearance: { pack, settings } };
    let picture;
    const canvas = {
      // 只记录控制器交给画布的文件，解码与视线像素另在无头脚本中检查。
      async changePose(file) { picture = file ?? pack.portrait.idle; },
    };
    motion.configure(canvas, model, false);
    t.mock.timers.tick(2900);
    await Promise.resolve();
    assert.equal(picture, pack.portrait.blink);
    t.mock.timers.tick(145);
    await Promise.resolve();
    assert.equal(picture, pack.portrait.idle);
    for (const [pose, ms] of [['happy', 2000], ['sad', 4500]]) {
      motion.play(pose);
      await Promise.resolve();
      t.mock.timers.tick(ms - 1);
      assert.equal(picture, pack.portrait[pose]);
      t.mock.timers.tick(1);
      await Promise.resolve();
      assert.equal(picture, pack.portrait.idle);
    }
    // 动态表情关闭时不响应成功或失败，眨眼偏好可以独立保留。
    settings.expressionsEnabled = false;
    motion.configure(canvas, model, false);
    motion.play('happy');
    motion.play('sad');
    assert.equal(picture, pack.portrait.idle);
    t.mock.timers.tick(2900);
    assert.equal(picture, pack.portrait.blink);
    motion.reset();
  }
});

// 无界面检查。插件卡、画风按钮、四种状态和视线必须都能从当前包独立读取。
function checkCharacter(pkg, folder) {
  const { name, description, icon, character: role } = pkg.manifest;
  assert.equal(pkg.manifest.schemaVersion, 3);
  assert.equal(name['zh-CN'], names[folder]);
  assert.ok(pkg.files.has(icon));
  assert.deepEqual(pkg.spec.rules, []);
  assert.deepEqual(role.slots.style.choices.map(choice => choice.id), ART_STYLES);
  assert.deepEqual(packOutfit(role).selected, { style: 'original' });
  // 导入页只显示整张预览，实际使用的原版通过独立视线层合成。
  assert.ok(pkg.files.has(role.portrait.idle));
  assert.notEqual(packOutfit(role).portrait.idle, role.portrait.idle);
  assert.deepEqual(packOutfit(role, { style: 'obsolete' }).portrait, role.slots.style.choices[0].portrait);
  // 独立画风不能指向同一张待机图，也不能把睁眼、闭眼和任务结果混用。
  const digests = new Set();
  for (const choice of role.slots.style.choices) {
    assert.ok(pkg.files.has(choice.icon));
    const { portrait, selected } = packOutfit(role, { style: choice.id });
    assert.equal(selected.style, choice.id);
    assert.ok(portrait.gaze.x > 0 && portrait.gaze.y > 0);
    for (const file of [portrait.idle, portrait.blink, portrait.happy, portrait.sad, portrait.gaze.pupils]) {
      assert.ok(pkg.files.has(file), choice.id + ' ' + file);
      const bytes = pkg.files.get(file);
      assert.deepEqual(validateMedia(file, bytes), pkg.size);
      const digest = pluginDigest(bytes);
      assert.ok(!digests.has(digest), file);
      digests.add(digest);
    }
  }
  // 检查实际本地化字段，防止依靠英文回退掩盖缺项。
  for (const { locale } of languageOptions()) {
    const { messages } = languageFor(locale).catalog;
    assert.ok(name[locale]?.trim() && description[locale]?.trim());
    assert.equal(role.slots.style.label[locale], messages['white-art.label']);
    for (const choice of role.slots.style.choices)
      assert.equal(choice.name[locale], messages['white-art.' + choice.id]);
    for (const kind of ['chat', 'complete', 'cancelled', 'error']) {
      const lines = role.dialogue[kind];
      assert.ok(lines.length && lines.every(line => line[locale]?.trim()), kind + ' ' + locale);
    }
  }
}

// 临时配置和临时签名只用于本次进程，不接触桌面、已安装应用或发布密钥。
async function fixture(t) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'dg-character-plugins-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const settings = new SettingsStore(directory);
  const monitor = {
    directory, settings: await settings.load(),
    // 和应用一样在独立目录串行保存，只在写入完成后刷新当前设置。
    async saveSettings(change) {
      this.settings = await settings.save(change);
      return this.settings;
    },
  };
  const host = { monitor, pets: new Map(),
    // 静默环境不实例化原生菜单。
    primary: { updateMenu() {} },
    // 停用或卸载当前角色后记录宿主要求的回退角色。
    async selectCharacter(characterId) { await monitor.saveSettings(value => ({ ...value, characterId })); },
  };
  return { directory, monitor, host, settings };
}

// 无界面模拟正式包、无网络和独立数据目录。首次启动只提供卡片，安装动作才可以解包。
test('随附初音未来离线按需安装，损坏时拒绝并保留原有角色，重开后不会重复列出', async t => {
  const { directory, host, monitor } = await fixture(t);
  const config = JSON.parse(await fs.readFile('scripts/release/official-channel.json'));
  const { version: hostVersion } = JSON.parse(await fs.readFile('package.json'));
  const files = await optionalCharacterFiles('.');
  const archive = path.join('assets', 'optional', 'miku.zip');
  const file = path.join(directory, archive);
  await fs.mkdir(path.dirname(file), { recursive:true });
  for (const [name, data] of files) if (name !== archive) await fs.writeFile(path.join(directory, name), data);
  // 线上目录仍使用正式的签名和编号。本例只验证随附版本，后续上架也保留这条升级用例。
  async function open() {
    const channel = new OfficialChannel(config, { directory, hostVersion, fetcher:async () => assert.fail('不应联网') });
    channel.manual = true;
    channel.entries.delete(CATALOG_ID);
    channel.optional = await optionalCharacter(directory);
    const manager = new PluginManager(host, null, channel);
    await manager.start();
    assert.deepEqual(manager.store.warnings, []);
    return manager;
  }
  // 两种来源共用一个可见卡片，安装随包角色不会替用户切换桌宠。
  function check(manager, installed) {
    const rows = manager.list().items.filter(item => [OPTIONAL_ID, CATALOG_ID].includes(item.manifest.id));
    assert.equal(rows.length, 1);
    const [row] = rows;
    assert.equal(row.installed, installed);
    assert.equal(row.manifest.id, OPTIONAL_ID);
    assert.equal(row.official, false);
    assert.equal(row.origin, 'community');
    assert.equal(row.category, 'role');
    assert.equal(row.manifest.author, 'wuchenovo');
    assert.ok(manager.resource(row.icon)?.length);
    assert.equal(monitor.settings.characterId, 'dragon');
  }
  let manager = await open();
  t.after(() => manager.stop());
  check(manager, false);
  const bytes = files.get(archive);
  const broken = Buffer.from(bytes);
  broken[0] ^= 1;
  await fs.writeFile(file, broken);
  await assert.rejects(manager.command('install', { id:OPTIONAL_ID }));
  assert.equal(manager.store.items.size, 0);
  await fs.writeFile(file, bytes);
  const results = await Promise.allSettled([1, 2].map(() => manager.command('install', { id:OPTIONAL_ID })));
  assert.deepEqual(results.map(r => r.status), ['fulfilled', 'rejected']);
  check(manager, true);
  await manager.stop();
  manager = await open();
  check(manager, true);
  // 仿照未来的目录刷新，仅添加一张同角色的目录卡片，不能替换用户已安装的普通包。
  manager.store.official.set(CATALOG_ID, { manifest:{ id:CATALOG_ID } });
  check(manager, true);
  manager.store.updateListings();
  await manager.command('remove', { id:OPTIONAL_ID, keepData:false });
  check(manager, false);
});

// 签名目录要可按需安装并在断网后独立重启。原有龙娘以及两个包的画风偏好彼此隔离。
test('角色插件 · 开发目录验签、双角色共存、独立换画风、离线重载及卸载回退', async t => {
  const { directory, host, monitor, settings } = await fixture(t);
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const entries = [], thumbnails = {};
  for (const folder of Object.keys(names)) {
    const source = await buildFiles(folder);
    assert.equal(source.kind, 'character');
    const pkg = signedPackage(privateKey, source);
    entries.push(pkg.signed);
    const thumbnail = await fs.readFile('plugins/' + folder + '/thumbnail.webp');
    thumbnails[pkg.info.id] = thumbnail.toString('base64');
    assert.deepEqual(thumbnail, source.files.get(source.manifest.icon));
    await fs.writeFile(path.join(directory, pkg.info.sha256 + '.zip'), pkg.bytes);
  }
  const config = { publicKey: publicKey.export({ type: 'spki', format: 'pem' }),
    catalog: envelope(privateKey, 'index', { revision: 1, entries, thumbnails }) };
  // 断网阶段使用不存在的镜像目录，证明重新启动没有依赖构建产物。
  async function start(mirror) {
    const channel = new OfficialChannel(config, { directory, hostVersion: '1.10.7', mirror });
    channel.manual = true;
    const manager = new PluginManager(host, null, channel);
    await manager.start();
    assert.deepEqual(manager.store.warnings, []);
    return manager;
  }
  let manager = await start(directory);
  try {
    assert.deepEqual(manager.characters.map(role => role.id), ['dragon']);
    for (const folder of Object.keys(names)) {
      const id = 'official.' + folder;
      await manager.command('install', { id });
      const item = manager.store.items.get(id);
      assert.equal(item.state.signed, true);
      checkCharacter(item.pkg, folder);
      await host.selectCharacter(id);
      for (const style of ART_STYLES) {
        await manager.equip({ characterId: id, slotId: 'style', itemId: style });
        const role = manager.characters.find(character => character.id === id);
        const { portrait } = packOutfit(role, monitor.settings.packGear[id]);
        for (const key of ['idle', 'happy', 'sad', 'blink']) {
          const bytes = manager.resource('dragon://app/' + portrait[key]);
          assert.deepEqual(bytes, item.pkg.files.get('assets/' + style + '-' + key + '.webp'));
        }
      }
      if (folder === 'dafeiyu') await manager.equip({ characterId: id, slotId: 'style', itemId: 'wool' });
    }
    await manager.stop();
    monitor.settings = await settings.load();
    manager = await start(path.join(directory, 'offline'));
    assert.equal(monitor.settings.characterId, 'official.jiqimao');
    assert.deepEqual(manager.characters.map(role => role.id).sort(), ['dragon', 'official.dafeiyu', 'official.jiqimao']);
    assert.deepEqual(monitor.settings.packGear, { 'official.dafeiyu': { style: 'wool' }, 'official.jiqimao': { style: 'enamel' } });
    assert.equal(monitor.settings.whiteArtStyle, 'original');
    const id = 'official.jiqimao';
    await manager.command('toggle', { id, enabled: false });
    assert.equal(monitor.settings.characterId, 'dragon');
    await manager.command('toggle', { id, enabled: true });
    assert.equal(monitor.settings.packGear[id].style, 'enamel');
    await host.selectCharacter(id);
    await manager.command('remove', { id, keepData: false });
    assert.equal(monitor.settings.characterId, 'dragon');
    assert.deepEqual(monitor.settings.packGear, { 'official.dafeiyu': { style: 'wool' } });
  } finally {
    await manager.stop();
  }
});

// 本地包只换编号，安装前后的素材、状态、文案均与签名包一致。拒绝把功能插件导出为角色。
test('角色插件 · 本地 ZIP 预览、安装、保留数据重装、清除及越权导出拦截', async t => {
  const { directory, host, monitor } = await fixture(t);
  const manager = new PluginManager(host, 'plugins');
  await manager.start();
  try {
    await assert.rejects(exportCharacterPlugin('water', directory), /格式 3/);
    await assert.rejects(exportCharacterPlugin('../', directory), /目录名/);
    for (const folder of Object.keys(names)) {
      const { destination, id, sha256 } = await exportCharacterPlugin(folder, directory);
      assert.equal(id, 'dragongirl.' + folder);
      assert.equal(pluginDigest(await fs.readFile(destination)), sha256);
      const pkg = await readPluginZip(destination);
      const source = await buildFiles(folder);
      assert.equal(pkg.official, false);
      assert.deepEqual(pkg.manifest, { ...source.manifest, id });
      for (const file of pkg.assets) assert.deepEqual(pkg.files.get(file), source.files.get(file));
      checkCharacter(pkg, folder);
      // 走用户预览并确认的同一条路径，绝不直接向用户配置目录写入文件。
      async function install() {
        const result = await manager.previewZip(destination);
        assert.ok(result.newer && result.manifest.character);
        await manager.command('accept', { id, token: result.token, previous: result.previous, enabled: true });
        assert.ok(manager.characters.some(role => role.id === id && role.pack));
      }
      await install();
      await host.selectCharacter(id);
      await manager.equip({ characterId: id, slotId: 'style', itemId: 'knit' });
      const oldImage = manager.characters.find(role => role.id === id).image;
      await manager.command('remove', { id, keepData: true });
      assert.equal(manager.resource('dragon://app/' + oldImage), null);
      await install();
      assert.equal(monitor.settings.packGear[id].style, 'knit');
      await manager.command('remove', { id, keepData: false });
      // 最后一个角色删除后，设置规范化应连空的装备表也一起清掉。
      assert.equal(monitor.settings.packGear, undefined);
    }
  } finally {
    await manager.stop();
  }
});

// 复用真实换装和内部资源路径，所有状态只写入测试进程的独立目录。不会创建窗口或触发系统提醒。
test('初音未来 · 签名目录与本地包保留第三方署名、五个系列、十四套形象、台词和离线选择', async t => {
  const { directory, host, monitor, settings } = await fixture(t);
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const { pkg, thumbnail } = await buildCatalogEntry(privateKey, 'miku');
  const id = 'official.miku';
  assert.equal(pkg.info.id, id);
  assert.equal(pkg.info.maintainer, 'community');
  assert.equal(pkg.info.author, 'wuchenovo');
  assert.equal(pkg.info.kind, 'character');
  assert.equal(pkg.info.minimum, '1.11.0');
  await fs.writeFile(path.join(directory, pkg.info.sha256 + '.zip'), pkg.bytes);
  const config = { publicKey:publicKey.export({type:'spki',format:'pem'}),
    catalog:envelope(privateKey, 'index', {revision:1,entries:[pkg.signed],thumbnails:{[id]:thumbnail.toString('base64')}}) };
  assert.equal(new OfficialChannel(config, {directory,hostVersion:'1.10.7'}).entries.has(id),false);

  // 重启时故意使用不存在的镜像。角色和已选形象只能来自安装时保留的副本。
  async function start(mirror) {
    const channel = new OfficialChannel(config, {directory,hostVersion:'1.11.0',mirror});
    channel.manual = true;
    const manager = new PluginManager(host,null,channel);
    await manager.start();
    assert.deepEqual(manager.store.warnings,[]);
    return manager;
  }

  // 目录中的签名来源、实际维护方和插件用途互相独立。
  function checkCard(manager, installed) {
    const card = manager.list().items.find(item=>item.manifest.id===id);
    assert.equal(card.installed,installed);
    assert.equal(card.official,true);
    assert.equal(card.origin,'community');
    assert.equal(card.category,'role');
    assert.equal(card.manifest.author,'wuchenovo');
    assert.ok(card.icon);
  }

  let manager = await start(directory);
  try {
    checkCard(manager,false);
    await manager.command('install',{id});
    checkCard(manager,true);
    await host.selectCharacter(id);
    const source = manager.store.items.get(id).pkg;
    const role = manager.characters.find(row=>row.id===id);
    assert.deepEqual(source.size,{width:260,height:231});
    assert.equal(role.slots.preset.choices.length,5);
    assert.equal(role.slots.style.choices.length,14);
    const files = new Set(), visited = new Set();
    let last;
    for (const group of role.slots.preset.choices) {
      await manager.equip({characterId:id,slotId:'preset',itemId:group.id});
      const { slots, selected } = packOutfit(role,monitor.settings.packGear[id]);
      const choices = slots.find(slot=>slot.id==='style').choices;
      assert.ok(choices.length>0 && choices.some(choice=>choice.id===selected.style));
      for (const choice of choices) {
        assert.ok(!visited.has(choice.id));
        visited.add(choice.id);
        await manager.equip({characterId:id,slotId:'style',itemId:choice.id});
        last = {preset:group.id,style:choice.id};
        assert.deepEqual(monitor.settings.packGear[id],last);
        const actual = packOutfit(role,last).portrait;
        const original = source.manifest.character.slots.style.choices.find(item=>item.id===choice.id);
        assert.equal(original.when.preset,group.id);
        for (const key of ['idle','blink','happy','sad']) {
          const file = original.portrait[key];
          const bytes = manager.resource('dragon://app/'+actual[key]);
          assert.deepEqual(bytes,source.files.get(file));
          assert.deepEqual(validateMedia(file,bytes),source.size);
          files.add(file);
        }
      }
    }
    assert.equal(visited.size,14);
    assert.equal(files.size,56);
    await assert.rejects(manager.equip({characterId:id,slotId:'style',itemId:'classic'}));
    assert.deepEqual(monitor.settings.packGear[id],last);

    assert.deepEqual(role.dialogue,source.manifest.character.dialogue);
    await manager.stop();
    monitor.settings = await settings.load();
    manager = await start(path.join(directory,'offline'));
    checkCard(manager,true);
    assert.equal(monitor.settings.characterId,id);
    assert.deepEqual(monitor.settings.packGear[id],last);
    await manager.command('remove',{id,keepData:false});
    assert.equal(monitor.settings.characterId,'dragon');
    // 试用 ZIP 走普通用户导入流程，换成非保留编号，不能继承目录签名权限。
    const local = await exportCharacterPlugin('miku',directory);
    assert.equal(local.id,'dragongirl.miku');
    const result = await manager.previewZip(local.destination);
    await manager.command('accept',{id:local.id,token:result.token,previous:result.previous,enabled:true});
    const imported = manager.list().items.find(item=>item.manifest.id===local.id);
    assert.equal(imported.official,false);
    assert.equal(imported.origin,'community');
    assert.equal(imported.category,'role');
    assert.deepEqual(imported.manifest.character,source.manifest.character);
    for (const file of files) assert.deepEqual(manager.store.items.get(local.id).pkg.files.get(file),source.files.get(file));
  } finally {
    await manager.stop();
  }
});
