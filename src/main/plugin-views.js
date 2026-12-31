import * as electron from 'electron';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { t, locale } from '../shared/i18n.js';
import { resolveDashboardTheme } from '../shared/dashboard-theme.js';
import { MATCH3_ID } from '../shared/plugins.js';
import { ROOM_ID } from '../core/official-plugins.js';
import { pluginDigest } from '../core/official-channel.js';

const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp',
  '.wav': 'audio/wav', '.mp3': 'audio/mpeg' };
const policy = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self'; media-src 'self'; connect-src 'self'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

// 不复用管理窗口的预加载脚本、资源协议或会话。每次只读取刚验证过的包内字节。
function isolatedView(files) {
  const token = randomUUID();
  const origin = 'dg-module://' + token + '/';
  const scope = electron.session.fromPartition('dg-module-' + token, { cache: false });
  scope.setPermissionRequestHandler((_, __, respond) => respond(false));
  scope.setPermissionCheckHandler(() => false);
  scope.on('will-download', event => event.preventDefault());
  scope.webRequest.onBeforeRequest((details, next) => next({ cancel: !details.url.startsWith(origin) }));
  scope.protocol.handle('dg-module', request => {
    const file = request.url.slice(origin.length);
    const type = types[path.extname(file)];
    const bytes = files.get(file);
    if (request.method !== 'GET' || !request.url.startsWith(origin) || !bytes || !type) return new Response(null, { status: 404 });
    return new Response(bytes, { headers: { 'Content-Type': type, 'Content-Security-Policy': policy,
      'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' } });
  });
  const view = new electron.WebContentsView({ webPreferences: { sandbox: true, nodeIntegration: false,
    contextIsolation: true, session: scope, webSecurity: true, webviewTag: false,
    preload: fileURLToPath(new URL('./plugin-preload.cjs', import.meta.url)) } });
  const wc = view.webContents;
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  wc.on('will-navigate', event => event.preventDefault());
  wc.on('will-attach-webview', event => event.preventDefault());
  wc.once('destroyed', () => {
    scope.protocol.unhandle('dg-module');
    scope.webRequest.onBeforeRequest(null);
  });
  return { view, wc, url: origin + 'index.html' };
}

// 仅把图片交给临时会话，使用与桌宠一致的 Chromium 解码器逐张核验，避免一张坏图替换掉可用版本。
export async function validatePortrait(pkg) {
  if (!pkg.role && !pkg.manifest.character) return;
  const source = pkg.artwork ?? pkg.files;
  const files = new Map();
  for (const [name, bytes] of source) {
    if (/\.(webp|png)$/i.test(name)) files.set(files.size + path.extname(name).toLowerCase(), bytes);
  }
  // 图片只使用生成的序号，清单中的名称和路径不会进入脚本、HTML 或 IPC 命令。
  files.set('images.json', Buffer.from(JSON.stringify([...files.keys()])));
  files.set('index.html', Buffer.from('<!doctype html><title>Image check</title>'));
  const { wc, url } = isolatedView(files);
  let timer;
  try {
    await wc.loadURL(url);
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(Error(t('plugins.badPackage'))), 45000);
    });
    // 代码固定且不插入任何包内输入。解码后立即释放位图，避免长动作占满内存。
    const decode = wc.executeJavaScript(`(async () => {
      for (const name of await (await fetch('./images.json')).json()) {
        const bitmap = await createImageBitmap(await (await fetch(name)).blob());
        bitmap.close();
      }
      return true;
    })()`);
    await Promise.race([decode, timeout]);
  } catch {
    throw Error(t('plugins.badPackage'));
  } finally {
    clearTimeout(timer);
    if (!wc.isDestroyed()) wc.close();
  }
}

// 不信任页面提交的对象原型和尺寸，仅保存有界 JSON。
function safeData(value) {
  const text = JSON.stringify(value);
  if (!text || text.length > 524288) throw Error(t('plugins.badPackage'));
  return JSON.parse(text);
}

// 只读取有界的普通文件。权限、大小和读盘异常不会进入损坏棋局的恢复流程。
async function readLegacyBoard(file) {
  const stat = await fs.lstat(file);
  if (!stat.isFile() || stat.size > 524288) throw Error(t('plugins.boardReadFailed'));
  const bytes = await fs.readFile(file);
  if (bytes.length !== stat.size) throw Error(t('plugins.boardReadFailed'));
  return bytes;
}

// 已核对的消消乐版本提供相同的棋局校验接口，用包内已验签的规则在独立沙箱内先验证旧文件。
async function validateLegacyBoard(pkg, bytes) {
  const rules = pkg.view.get('plugins/match3/shared/match3.js');
  if (!rules) throw Error(t('plugins.badPackage'));
  const { wc, url } = isolatedView(new Map([
    ['index.html', Buffer.from('<!doctype html><title>Save check</title>')],
    ['rules.js', rules], ['board.json', bytes],
  ]));
  let timer;
  try {
    // 只传固定脚本，文件内容由沙箱本地读取。未知的新版存档和运行错误都不能触发新开局。
    const check = wc.loadURL(url).then(() => wc.executeJavaScript(`(async () => {
      const { validGame, migrateGame, GAME_VERSION } = await import('./rules.js');
      const response = await fetch('./board.json');
      if (!response.ok) throw Error();
      const text = await response.text();
      let board;
      try { board = JSON.parse(text); } catch { return { invalid: true }; }
      if (board?.version > GAME_VERSION) return { newer: true };
      if (validGame(board)) return { save: board };
      const migrated = migrateGame(board);
      return validGame(migrated) ? { save: migrated } : { invalid: true };
    })()`));
    const timeout = new Promise((_, reject) => { timer = setTimeout(reject, 12000); });
    return await Promise.race([check, timeout]);
  } catch {
    throw Error(t('plugins.launchFailed'));
  } finally {
    clearTimeout(timer);
    if (!wc.isDestroyed()) wc.close();
  }
}

// 管理窗口里的官方模块视图，主程序不导入插件的任何脚本。
export class PluginViews {
  // 主程序只持有当前可见页面及安装试运行所需的短期实例。
  constructor(dashboard) {
    this.dashboard = dashboard;
    this.store = dashboard.plugins.store;
  }

  // 只下发面板展示所需的通用偏好，不传账户或全局配置。
  state() {
    const win = this.dashboard.window, settings = this.dashboard.monitor.settings;
    return { visible: !!win && !win.isDestroyed() && win.isVisible() && !win.isMinimized(),
      dark: resolveDashboardTheme(settings.dashboardTheme, electron.nativeTheme.shouldUseDarkColors).id === 'dark',
      volume: settings.soundEnabled ? Math.max(0, Math.min(1, settings.volume ?? 0.35)) : 0 };
  }

  // 已签名实例使用自己的存档，旧版消消乐才查找外部文件。记录来源以便安装成功后保留原件。
  async saved(pkg, item) {
    if (item?.state?.save !== undefined || item?.state?.signed || pkg.manifest.id !== MATCH3_ID)
      return { save: item?.state?.save ?? null };
    const locations = [item?.folder, this.dashboard.monitor.directory].filter(Boolean);
    for (const directory of locations) {
      const file = path.join(directory, 'match3.json');
      let bytes;
      try {
        bytes = await readLegacyBoard(file);
      } catch (error) {
        if (error.code === 'ENOENT') continue;
        throw Error(t('plugins.boardReadFailed'));
      }
      const legacy = { file, instance: directory === item?.folder, digest: pluginDigest(bytes) };
      // 独立更新的其他版本由各自入口迁移，不能对未经核对的插件假定相同的棋盘格式。
      if (!['1.0.9', '1.0.10', '1.0.11', '1.1.0', '1.1.1'].includes(pkg.entry.version)) {
        try { return { save: JSON.parse(bytes), legacy }; }
        catch { throw Error(t('plugins.boardReadFailed')); }
      }
      const result = await validateLegacyBoard(pkg, bytes);
      if (result?.newer) throw Error(t('plugins.newerBoard'));
      if (result?.invalid === true) return { save: null, legacy, invalid: true };
      if (!result?.save) throw Error(t('plugins.launchFailed'));
      return { save: safeData(result.save), legacy };
    }
    return { save: null };
  }

  // 验签后的候选版本先在隐藏沙箱迁移副本，成功后才由安装器提交。
  async probe(pkg, existing, approval) {
    const item = existing && !existing.state ? await this.store.readItem(existing.folder) : existing;
    const { legacy, save, invalid } = await this.saved(pkg, item);
    // 用户确认只对同一份损坏文件有效。期间若换回正常存档，优先继续原棋局。
    if (invalid && (approval?.file !== legacy.file || approval.digest !== legacy.digest)) return { confirmation: legacy };
    const handle = await this.launch(pkg, item, true, save);
    try {
      if (legacy) {
        if (!handle.didSave || !handle.save) throw Error(t('plugins.launchFailed'));
        // 试运行期间旧版可能继续落盘，不能用已过时的副本提交新棋局。
        const current = await readLegacyBoard(legacy.file).catch(() => null);
        if (!current || pluginDigest(current) !== legacy.digest) throw Error(t('plugins.boardReadFailed'));
      }
      return { legacy, recovered: !!invalid, save: legacy || save !== null ? handle.save : undefined };
    } finally { this.dispose(handle); }
  }

  // 重装时保留目录可能已移回安装目录。只归档本次读取的原件，不移动安装期间被换入的新文件。
  async archiveLegacyBoard({ legacy, recovered }, installed) {
    const file = legacy.instance ? path.join(installed.folder, 'match3.json') : legacy.file;
    const backup = 'match3-' + (recovered ? 'recovered-' : 'previous-') + randomUUID() + '.json';
    try {
      if (pluginDigest(await readLegacyBoard(file)) !== legacy.digest) throw Error(t('plugins.boardReadFailed'));
      await fs.rename(file, path.join(installed.folder, backup));
      if (recovered) this.store.warnings.push(t('plugins.match3Recovered'));
    } catch { this.store.warnings.push(t('plugins.boardReadFailed')); }
  }

  // 实例身份由绑定的 WebContents 决定，调用方没有指定其他编号或路径的能力。
  async launch(pkg, item, probe, save = item?.state?.save ?? null, initialBounds) {
    if (!pkg.view || !pkg.entry) throw Error(t('plugins.badSignature'));
    const handle = { ...isolatedView(pkg.view), id: pkg.manifest.id, save, item, probe };
    const { wc, url, id } = handle;
    const ready = Promise.withResolvers();
    // 安装试运行的生命周期独立于导航。只有用户实际打开的视图允许被切页取消。
    if (!probe) {
      handle.cancel = () => ready.reject(Error(t('plugins.launchFailed')));
      this.pending = handle;
    }
    // 主文档异常可能不会传给隔离的预加载脚本。只报告启动失败，不根据报错正文决定存档处理。
    const failed = () => ready.reject(Error(t('plugins.launchFailed') + ' ' + id));
    const initializationError = ({ level, message, frame }) => {
      if (frame === wc.mainFrame && level === 'error' && message.startsWith('Uncaught ')) failed();
    };
    wc.on('console-message', initializationError);
    // 初始化超时和崩溃不能作为安装包损坏的证据，给首次解码素材的设备留出时间。
    const timer = setTimeout(failed, 30000);
    wc.ipc.on('dg:isolated-failure', failed);
    wc.ipc.on('dg:isolated-close', () => { if (handle === this.active) this.close(); });
    wc.once('render-process-gone', () => {
      failed();
      if (this.active === handle) this.close();
    });
    wc.ipc.handle('dg:isolated', async (event, action, data) => {
      if (handle.closed || event.senderFrame !== wc.mainFrame || event.senderFrame.url !== url)
        throw Error(t('plugins.badSignature'));
      if (action === 'ready') { ready.resolve(); return; }
      if (action === 'load') return { ...this.state(), probe, locale, save: handle.save, settings: item?.state.settings ?? pkg.defaults };
      if (action === 'save' && probe) { handle.save = safeData(data); handle.didSave = true; return; }
      if (probe) throw Error(t('plugins.badPackage'));
      return this.store.run(async () => {
        if (handle.closed || this.store.items.get(id) !== item || !item.state.enabled) throw Error(t('plugins.versionError'));
        if (action === 'save') {
          const snapshot = safeData(data);
          await this.store.saveView(item, snapshot);
          handle.save = snapshot;
          return;
        }
        if (action === 'preference' && Object.hasOwn(pkg.manifest.settings ?? {}, data.key)) {
          const settings = { ...item.state.settings, [data.key]: safeData(data.value) };
          return this.store.save(item, { settings });
        }
        throw Error(t('plugins.badPackage'));
      });
    });
    // 试运行和首次打开都要在挂入窗口前等待页面就绪。隐藏页节流会挂起图片解码，
    // 导致页面永远等不到解码完成。只在这段有超时限制的初始化期间允许渲染。
    const throttled = wc.getBackgroundThrottling();
    // 导航会创建新的渲染帧，须等到该帧的 DOM 就绪再设置。
    const startRendering = () => wc.setBackgroundThrottling(false);
    wc.once('dom-ready', startRendering);
    try {
      // 预先设置真实尺寸，避免在零尺寸下先创建一次离屏纹理和错误比例的相机。
      if (initialBounds) handle.view.setBounds(initialBounds);
      await Promise.all([wc.loadURL(url), ready.promise]);
      return handle;
    } catch (error) {
      this.dispose(handle);
      throw error;
    } finally {
      if (this.pending === handle) this.pending = null;
      delete handle.cancel;
      clearTimeout(timer);
      wc.off('dom-ready', startRendering);
      // 挂到管理窗口之前恢复原策略，最小化和切换桌面后仍由系统正常节流。
      if (!wc.isDestroyed()) wc.setBackgroundThrottling(throttled);
      wc.off('console-message', initializationError);
    }
  }

  // 视图填充管理窗口内容区，保留侧栏与系统标题栏。
  async open(id, bounds) {
    const item = this.store.items.get(id), win = this.dashboard.window;
    if (!win || !item?.pkg.view || !item.state.enabled) throw Error(t('plugins.badPackage'));
    this.close();
    const serial = this.serial;
    const x = Math.max(0, Math.round(bounds?.x) || 0);
    const y = Math.max(0, Math.round(bounds?.y) || 0);
    // 首帧和窗口大小变化共用同一套逻辑像素边界。
    const contentBounds = () => {
      const [width, height] = win.getContentSize();
      return { x, y, width: Math.max(1, width - x), height: Math.max(1, height - y) };
    };
    let current;
    try {
      current = await this.launch(item.pkg, item, false, undefined, contentBounds());
    } catch (error) {
      // 主动取消不是启动失败，不向用户后来打开的页面发送过时的错误。
      if (serial !== this.serial || win.isDestroyed()) return false;
      throw error;
    }
    if (serial !== this.serial || win.isDestroyed() || this.store.items.get(id) !== item || !item.state.enabled) {
      this.dispose(current);
      return false;
    }
    this.active = current;
    // 管理页和原生视图都按窗口内容区域的逻辑像素布局。
    current.fit = () => {
      if (win.isDestroyed()) return;
      current.view.setBounds(contentBounds());
    };
    current.parent = win;
    win.contentView.addChildView(current.view);
    win.on('resize', current.fit);
    current.fit();
    current.wc.focus();
    this.sync();
    // 挂载后通知加载页。侧栏已在点击时切换，随后由关闭事件恢复列表。
    if (id === ROOM_ID) this.dashboard.plugins.refresh();
    return true;
  }

  // 最小化、静音和恢复只更新本轮页面状态。
  sync() {
    const wc = this.active?.wc;
    if (wc && !wc.isDestroyed()) wc.send('dg:isolated-state', this.state());
  }

  // 关闭视图时撤销会话，独立清理页面与所有旧监听。
  dispose(handle) {
    handle.closed = true;
    const win = handle.parent;
    if (win && !win.isDestroyed()) {
      win.off('resize', handle.fit);
      win.contentView.removeChildView(handle.view);
    }
    if (!handle.wc.isDestroyed()) handle.wc.close();
  }

  // 对局期间推迟的更新在当前视图关闭后重新检查。
  close() {
    this.serial = (this.serial ?? 0) + 1;
    // 取消初始化会进入 launch 的统一释放路径，无需等图形加载或超时。
    this.pending?.cancel();
    const current = this.active;
    if (!current) return;
    this.active = null;
    this.dispose(current);
    const manager = this.dashboard.plugins;
    if (!manager.stopping) {
      manager.refresh();
      if (manager.updater && !this.store.channel.manual) void manager.updater.check();
    }
  }
}
