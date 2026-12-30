import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { archiveFiles, parsePlugin, readPluginFolder } from '../../src/core/plugin-package.js';
import { normalizeSettings } from '../../src/core/settings.js';
import { packOutfit } from '../../src/shared/character-packs.js';
import { PluginManager } from '../../src/main/plugins.js';
import { pluginZip } from '../fixtures/plugin-zip.js';

const sample = await readPluginFolder('examples/plugins/character');
const idle = 'assets/idle.webp';

// 从真实示例生成独立副本，每次测试只修改正在验证的字段。
function makeFiles(change) {
  const files = new Map(sample.files);
  const manifest = JSON.parse(files.get('manifest.json'));
  change(manifest, files);
  files.set('manifest.json', Buffer.from(JSON.stringify(manifest)));
  return files;
}

// 对照单图角色和已安装角色，确保重启后旧气泡兼容逻辑不会移除立绘。
test('角色插件只需清单和一张图，角色编号随偏好保存', async () => {
  const files = await archiveFiles(pluginZip(sample.files, '小龙/'));
  const pkg = parsePlugin(files, undefined, true);
  assert.equal(pkg.manifest.icon, idle);
  assert.deepEqual(pkg.assets, [idle]);
  assert.deepEqual(pkg.spec.rules, []);
  assert.equal(normalizeSettings({ characterId: pkg.manifest.id }).characterId, 'example.portrait');
  assert.equal(normalizeSettings({ characterId: '../../x' }).characterId, 'dragon');
  assert.deepEqual(packOutfit(pkg.manifest.character).slots, []);
});

// 同一包的每套立绘独立选择身体跟随，单图角色也能使用。
test('角色包可按立绘声明身体跟随，使用原图内的双眼中点', () => {
  const files = makeFiles(m => {
    const { character } = m;
    character.portrait.bodyMotion = { x: 0, y: 0 };
    character.slots = { preset: { label: '造型', choices: [
      { id: 'default', name: '默认' },
      { id: 'still', name: '静态', portrait: { idle } },
    ] } };
  });
  const pkg = parsePlugin(files);
  const role = pkg.manifest.character;
  assert.deepEqual(packOutfit(role).portrait.bodyMotion, { x: 0, y: 0 });
  assert.equal(packOutfit(role, { preset: 'still' }).portrait.bodyMotion, undefined);
  for (const bodyMotion of [true, null, {}, { x: 0 }, { x: -1, y: 0 }, { x: 0.5, y: 0 },
    { x: pkg.size.width, y: 0 }, { x: 0, y: pkg.size.height }, { x: 1, y: 1, extra: true }]) {
    assert.throws(() => parsePlugin(makeFiles(m => { m.character.portrait.bodyMotion = bodyMotion; })));
  }
  assert.throws(() => parsePlugin(makeFiles(m => {
    m.character.slots = { style: { label: '画风', choices: [
      { id: 'bad', name: '越界', portrait: { idle, bodyMotion: { x: 0, y: pkg.size.height } } },
    ] } };
  })));
});

// 官方包和社区包共用同一套角色数据校验，不以作者身份决定是否可跟随。
test('已核验的官方角色使用同样的身体跟随字段和边界', () => {
  const id = 'official.example';
  const files = makeFiles(m => {
    m.id = id;
    m.character.portrait.bodyMotion = { x: 1, y: 1 };
  });
  const pkg = parsePlugin(files, id, false, true);
  assert.deepEqual(pkg.manifest.character.portrait.bodyMotion, { x: 1, y: 1 });
  assert.throws(() => parsePlugin(makeFiles(m => {
    m.id = id;
    m.character.portrait.bodyMotion = { x: pkg.size.width, y: 1 };
  }), id, false, true));
});

// 代码、外部地址、伪造身份和未声明的文件不能进入角色包。
test('角色包拒绝越权输入和无效素材', () => {
  for (const change of [
    m => { m.id = 'official.portrait'; },
    m => { m.entry = 'start.js'; },
    m => { m.character.portrait.idle = 'https://example.org/idle.png'; },
    m => { m.character.portrait.happy = 'assets/missing.png'; },
    m => { m.character.portrait.gaze = { x: 1000, y: 1, pupils: idle }; },
    m => { m.character.portrait.motions = [{ id: 'wave', name: '招手', frames: [{ image: idle, ms: 0 }] }]; },
    m => { m.character.dialogue = { chat: [] }; },
    (_, files) => files.set('assets/extra.js', Buffer.from('0')),
    (_, files) => files.set('rules.json', Buffer.from('{"rules":[]}')),
    (_, files) => files.set(idle, Buffer.alloc(64)),
  ]) assert.throws(() => parsePlugin(makeFiles(change)));
});

// 后续部件只能依赖前面的造型，换一套衣服时不能误用原角色的表情。
test('角色可按需声明整套立绘、部件、眼睛、动作和语录', () => {
  const files = makeFiles((m, assets) => {
    assets.set('assets/coat.webp', assets.get(idle));
    Object.assign(m.character.portrait, { happy: idle, sad: idle, blink: idle,
      gaze: { pupils: idle, x: 2, y: 1 }, motions: [{ id: 'wave', name: '招手', frames: [{ image: idle, ms: 120 }] }] });
    m.character.dialogue = { chat: ['你好'], complete: [{ 'zh-CN': '完成', 'en-US': 'Done' }] };
    m.character.slots = {
      preset: { label: '造型', choices: [{ id: 'normal', name: '原版' },
        { id: 'coat', name: '外套', portrait: { idle: 'assets/coat.webp' } }] },
      hair: { label: '头发', choices: [{ id: 'braids', name: '双辫', layer: idle, when: { preset: 'normal' } }] },
    };
  });
  const pkg = parsePlugin(files, undefined, true);
  assert.equal(pkg.assets.length, 2);
  const role = pkg.manifest.character;
  assert.deepEqual(packOutfit(role).layers, [idle]);
  const outfit = packOutfit(role, { preset: 'coat', hair: 'braids' });
  assert.deepEqual(outfit.selected, { preset: 'coat' });
  assert.equal(outfit.portrait.happy, undefined);
  assert.equal(outfit.portrait.idle, 'assets/coat.webp');
  assert.deepEqual(packOutfit(role, { preset: 'missing' }).selected, { preset: 'normal', hair: 'braids' });
});

// 使用真实磁盘安装副本，测试停用、卸载与旧版本资源失效。
test('角色安装与更新后只开放当前安装实例的素材', async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'dg-role-'));
  const host = { primary: { updateMenu() {} }, pets: new Map(), monitor: { directory, settings: {} } };
  const manager = new PluginManager(host, 'plugins');
  t.after(async () => {
    await manager.stop();
    await fs.rm(directory, { recursive: true, force: true });
  });
  const id = sample.manifest.id;
  const file = path.join(directory, 'test.zip');
  await manager.start();
  let previousUrl;
  for (const version of ['1.0.0', '1.0.1']) {
    await fs.writeFile(file, pluginZip(makeFiles(m => { m.version = version; })));
    const { token, previous } = await manager.previewZip(file);
    await manager.command('accept', { token, previous, id, enabled: true });
    const role = manager.characters.find(role => role.id === id);
    const url = 'dragon://app/' + role.image;
    assert.deepEqual(manager.resource(url), sample.files.get(idle));
    if (previousUrl) assert.equal(manager.resource(previousUrl), null);
    previousUrl = url;
  }
  await manager.command('toggle', { id, enabled: false });
  assert.equal(manager.characters.some(role => role.id === id), false);
  await manager.command('remove', { id, keepData: false });
  assert.equal(manager.resource(previousUrl), null);
});
