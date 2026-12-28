import fs from 'node:fs/promises';
import path from 'node:path';
import { compareVersions } from '../shared/releases.js';
import { t } from '../shared/i18n.js';
import { CHARACTERS } from '../shared/characters.js';
import { MATCH3_ID } from '../shared/plugins.js';

// 每个安装实例独立排队；网络操作不阻塞停用、卸载和退出。
export class PluginUpdater {
  // 迁移标记与可导入的设置分离，用户主动卸载后不会被当作旧版再安装。
  constructor(manager) {
    this.manager = manager;
    this.store = manager.store;
    this.channel = this.store.channel;
    this.host = manager.host;
    this.jobs = new Map();
    this.errors = new Map();
    // 使用中的官方页面只缓存一个验签后的候选包，不提前读取或写入棋局。
    this.staged = new Map();
    this.lifetime = new AbortController();
    this.marker = path.join(this.host.monitor.directory, 'character-migration.json');
  }

  // 仅在首次升级时记录当前使用的旧角色，不对其他角色、自定义图或导入的偏好触发下载。
  async initialize() {
    const { characterId, characterAsset } = this.host.monitor.settings;
    try {
      const state = JSON.parse(await fs.readFile(this.marker, 'utf8'));
      this.pending = state.pending;
    } catch (error) {
      if (error.code === 'ENOENT' && !characterAsset && CHARACTERS.slice(1).some(role => role.id === characterId)) {
        const id = 'official.' + characterId;
        if (!this.store.items.has(id) && !this.store.retained.has(id)) this.pending = id;
      }
      await this.record();
    }
    this.syncChoice(this.host.monitor.settings);
    if (!this.channel.manual) void this.check();
  }

  // 仅写迁移意图，角色外观仍由原有设置保存。
  async record() {
    const temp = this.marker + '.tmp';
    await fs.writeFile(temp, JSON.stringify({ pending: this.pending ?? null }), { mode: 0o600 });
    await fs.rename(temp, this.marker);
  }

  // 用户切换或清除选择时使在途恢复失效，后续网络结果不抢回桌宠。
  syncChoice(settings) {
    if (this.pending && (settings.characterAsset || 'official.' + settings.characterId !== this.pending ||
      this.store.retained.has(this.pending) || this.store.items.has(this.pending))) {
      if (!this.store.items.has(this.pending)) this.cancel(this.pending);
      this.pending = null;
      void this.record().catch(error => console.warn('保存角色恢复状态失败：', error.message));
    }
  }

  // 单次同步只取发布目录和已安装且有新版本的插件。
  async check() {
    if (this.checking || this.lifetime.signal.aborted) return;
    this.checking = true;
    clearTimeout(this.timer);
    let offline = false;
    try {
      try {
        if (await this.channel.refresh(this.lifetime.signal)) this.store.updateListings();
        this.directoryError = false;
      } catch {
        this.directoryError = offline = true;
      }
      if (this.lifetime.signal.aborted) return;
      this.manager.refresh();
      const ids = new Set([this.pending, ...this.store.items.keys()]);
      for (const id of ids) {
        const item = this.store.items.get(id);
        const next = this.channel.entries.get(id);
        if (!next || this.lifetime.signal.aborted) {
          this.staged.delete(id);
          continue;
        }
        if (this.host.moduleHost?.active?.id === id && this.staged.get(id)?.entry.sha256 === next.sha256) continue;
        if (!item && id !== this.pending) continue;
        if (item && (!item.pkg.official || compareVersions(next.version, item.pkg.manifest.version) < (item.state.signed ? 1 : 0))) continue;
        try { await this.obtain(id, item); }
        catch { offline = true; }
      }
    } finally {
      this.checking = false;
      if (!this.lifetime.signal.aborted && !this.channel.manual) {
        this.delay = offline ? Math.min(3600000, (this.delay || 15000) * 2) : 0;
        this.timer = setTimeout(() => void this.check(), this.delay || 21600000);
        this.timer.unref();
      }
      if (!this.lifetime.signal.aborted) this.manager.refresh();
    }
  }

  // 取消下载同时废弃其提交资格。重复点击同一项只下载一次。
  cancel(id) {
    this.jobs.get(id)?.controller.abort();
    if (id === MATCH3_ID) this.recovery = null;
    this.staged.delete(id);
    this.errors.delete(id);
  }

  // 用户点击和后台检查进入同一条安装路径，校验旧实例和当前目录以防异步覆盖。
  obtain(id, previous = this.store.items.get(id), recover = false) {
    const entry = this.channel.entries.get(id);
    if (!entry || this.lifetime.signal.aborted) throw Error(t('plugins.offline'));
    if (this.jobs.has(id)) return this.jobs.get(id).promise;
    // 等待用户选择时复用已验证的安装包，后台任务不得自动接受重开棋局。
    const recovery = id === MATCH3_ID && this.recovery?.pkg.entry.sha256 === entry.sha256 ? this.recovery : null;
    if (recovery && !recover) return Promise.resolve(this.manager.list());
    if (id === MATCH3_ID) this.recovery = null;
    const job = { controller: new AbortController(), progress: 0, recovery };
    this.jobs.set(id, job);
    this.errors.delete(id);
    this.manager.refresh();
    job.promise = this.install(entry, previous, job).catch(error => {
      if (!job.controller.signal.aborted) this.errors.set(id, error.message);
      throw error;
    }).finally(() => {
      this.jobs.delete(id);
      if (!this.lifetime.signal.aborted) this.manager.refresh();
    });
    return job.promise;
  }

  // 下载后只在写入队列中提交最终结果，新版试运行不写入原存档。
  async install(entry, previous, job) {
    const { id } = entry;
    const signal = job.controller.signal;
    const candidate = job.recovery?.pkg ?? this.staged.get(id);
    this.staged.delete(id);
    const pkg = candidate?.entry.sha256 === entry.sha256 ? candidate : await this.channel.download(entry, signal, percent => {
      if (percent - job.progress < 5) return;
      job.progress = percent;
      this.manager.refresh();
    });
    await this.host.validatePlugin?.(pkg);
    return this.store.run(async () => {
      signal.throwIfAborted();
      if (this.store.items.get(id) !== previous || this.channel.entries.get(id)?.sha256 !== entry.sha256)
        throw Error(t('plugins.versionError'));
      // 对局未结束时只预下载。视图关闭后重用候选包，以最后一次保存的棋局试运行。
      if (this.host.moduleHost?.active?.id === id) {
        this.staged.set(id, pkg);
        return this.manager.list();
      }
      const existing = previous ?? this.store.retained.get(id);
      const migration = pkg.view ? await this.host.moduleHost.probe(pkg, existing, job.recovery?.source) : null;
      signal.throwIfAborted();
      if (this.host.moduleHost?.active?.id === id || this.channel.entries.get(id)?.sha256 !== entry.sha256)
        throw Error(t('plugins.versionError'));
      if (id === MATCH3_ID && migration?.confirmation) {
        this.recovery = { pkg, source: migration.confirmation };
        return this.manager.list();
      }
      const installed = await this.store.install(pkg, true, migration?.save);
      // 安装提交成功后才允许归档本次读取的旧棋局。
      if (id === MATCH3_ID && migration?.legacy) await this.host.moduleHost.archiveLegacyBoard(migration, installed);
      if (previous) this.manager.cancel(previous);
      this.manager.syncCharacters();
      this.manager.panels.schedule();
      this.manager.clock.schedule();
      this.syncChoice(this.host.monitor.settings);
      return this.manager.list();
    });
  }

  // 退出时中止所有网络请求，等待本轮任务释放资源。
  async stop() {
    clearTimeout(this.timer);
    this.lifetime.abort();
    this.recovery = null;
    this.staged.clear();
    for (const id of this.jobs.keys()) this.cancel(id);
    await Promise.allSettled([...this.jobs.values()].map(job => job.promise));
  }
}
