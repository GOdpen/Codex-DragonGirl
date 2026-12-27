import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// 使用旧版本自己的读写器生成真实的角色、偏好、棋局和喝水记录。独立开发时允许使用兼容读写器。
export async function legacyInstall(directory) {
  const root = path.resolve(fileURLToPath(new URL('../../', import.meta.url)));
  const reference = path.join(root, '.artifacts/refactor/v1.10.5');
  const legacy = await fs.stat(path.join(reference, 'src/main/plugins.js')).then(() => true, () => false);
  const base = legacy ? reference : root;
  const { PluginManager } = await import(pathToFileURL(path.join(base, 'src/main/plugins.js')).href);
  const { SettingsStore } = await import(pathToFileURL(path.join(base, 'src/core/settings.js')).href);
  const settings = new SettingsStore(directory);
  await settings.load();
  const prefs = await settings.save({ mode: 'desktop', locale: 'zh-CN', characterId: 'maro', maroOutfitId: 'cardigan-redraw' });
  const host = { primary: { updateMenu() {} }, pets: new Map(), monitor: { directory, settings: prefs } };
  const manager = new PluginManager(host, path.join(base, legacy ? 'assets/plugins' : 'plugins'));
  await manager.start();
  try {
    const water = 'official.water', id = 'official.match3';
    await manager.command('install', { id: water });
    await manager.command('settings', { id: water, settings: { cup: 425 }, volume: 38, sound: true });
    await manager.command('backfill', { id: water, amount: 325, time: Date.UTC(2025, 1, 1) });
    await manager.command('toggle', { id: water, enabled: false });
    await manager.command('install', { id });
    const item = manager.store.items.get(id);
    const session = manager.describe(item.pkg, item).match3.session;
    const opened = await manager.command('match3-open', { id, session });
    await manager.command('match3-boss-mode', { id, session, enabled: false });
    const { findMove } = await import(pathToFileURL(path.join(base,
      legacy ? 'src/shared/match3.js' : 'plugins/match3/shared/match3.js')).href);
    const [first, second] = findMove(opened.game.board);
    const { game } = await manager.command('match3-move', { id, session, first, second, revision: opened.revision });
    assert.ok(game.score > 0);
    // 仅损坏本测试夹具中的旧版清单，模拟更新中断留下的缺件副本。
    await fs.rename(path.join(item.folder, item.state.release, 'manifest.json'), path.join(item.folder, 'interrupted.json'));
    return { game, folder: item.folder, legacy };
  } finally {
    await manager.stop();
  }
}
