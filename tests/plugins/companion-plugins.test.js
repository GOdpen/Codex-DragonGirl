import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { buildFiles, envelope, signedPackage } from '../../scripts/release/plugin-dist.mjs';
import { exportCharacterPlugin } from '../../scripts/tools/export-character-plugins.mjs';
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
