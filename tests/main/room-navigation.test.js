import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { registerHooks } from 'node:module';

// 无界面用例把窗口、协议注册和 IPC 全部留在内存，不载入 Electron、读取账号或接触桌面。
const electron =
  'data:text/javascript,' +
  encodeURIComponent(`
  export const nativeTheme={}, session={};
  // 只记录视图的大小和初始化阶段，禁止创建任何真实窗口。
  export class WebContentsView{
    // 构造函数由每个用例提供独立的内存通信对象。
    constructor({webPreferences}){this.webContents=session.create(webPreferences);}
    // 记录请求给首帧的内容范围。
    setBounds(rect){this.webContents.bounds=rect;}
  }
`);
const hook = registerHooks({
  // 仅替代 Electron，实际打开、取消、清理和挂载逻辑均取自主进程。
  resolve(specifier, context, next) {
    return specifier === 'electron' ? { url: electron, shortCircuit: true } : next(specifier, context);
  },
});
let PluginViews;
try {
  ({ PluginViews } = await import('../../src/main/plugin-views.js'));
} finally {
  hook.deregister();
}
const { session } = await import(electron);
const id = 'official.room';

// 把插件返回准备就绪、页面加载和关闭设置成可以分别推进的操作。
function setup() {
  const contents = [],
    children = new Set();
  const item = { pkg: { manifest: { id }, view: new Map(), entry: {} }, state: { enabled: true, settings: {} } };
  const store = { items: new Map([[id, item]]) };
  const win = Object.assign(new EventEmitter(), {
    isDestroyed: () => false,
    isVisible: () => true,
    isMinimized: () => false,
    getContentSize: () => [1200, 812],
    contentView: { addChildView: (view) => children.add(view), removeChildView: (view) => children.delete(view) },
  });
  const plugins = { store, refresh() {} };
  const views = new PluginViews({ plugins, window: win, monitor: { settings: {} } });
  // 每次打开只有一个短期协议，关闭后必须注销。
  session.fromPartition = () => ({
    setPermissionCheckHandler() {},
    setPermissionRequestHandler() {},
    on() {},
    webRequest: { onBeforeRequest() {} },
    protocol: {
      handle() {},
      unhandle() {
        this.removed = true;
      },
    },
  });
  session.create = (options) => {
    const ipc = new EventEmitter(),
      loading = Promise.withResolvers();
    ipc.handle = (name, callback) => {
      ipc.request = callback;
    };
    const wc = Object.assign(new EventEmitter(), {
      ipc,
      loading,
      options,
      mainFrame: {},
      throttled: true,
      // 模拟独立页面发出的完成回执和主进程的挂载通知。
      ready() {
        return ipc.request({ senderFrame: this.mainFrame }, 'ready');
      },
      send(name, data) {
        this.sent = { name, data };
      },
      setWindowOpenHandler() {},
      getBackgroundThrottling() {
        return this.throttled;
      },
      setBackgroundThrottling(value) {
        this.throttled = value;
      },
      loadURL(url) {
        this.initial = this.bounds;
        this.mainFrame.url = url;
        this.emit('dom-ready');
        return loading.promise;
      },
      isDestroyed() {
        return Boolean(this.closed);
      },
      close() {
        this.closed = true;
        this.emit('destroyed');
      },
      focus() {
        this.focused = true;
      },
    });
    contents.push(wc);
    return wc;
  };
  return { views, win, children, contents, item };
}

// 避免缓慢的本地模块加载把已经取消的页面覆盖回管理界面。
test('小屋加载可以立即取消，快速重入只挂载最新实例，退出后没有悬空协议和监听', async () => {
  const { views, children, win, contents } = setup();
  const first = views.open(id, { x: 204.3, y: 0 });
  const a = contents[0];
  assert.deepEqual(a.initial, { x: 204, y: 0, width: 996, height: 812 });
  assert.equal(a.throttled, false);
  views.close();
  const second = views.open(id, { x: 209, y: 4 });
  assert.equal(await first, false);
  assert.equal(a.closed, true);
  assert.equal(a.options.session.protocol.removed, true);
  assert.equal(a.focused, undefined);
  const b = contents[1];
  b.loading.resolve();
  await Promise.resolve();
  assert.equal(children.size, 0);
  await b.ready();
  assert.equal(await second, true);
  assert.equal(children.size, 1);
  assert.equal(views.active.wc, b);
  assert.equal(b.throttled, true);
  assert.equal(b.sent.data.visible, true);
  assert.equal(b.focused, true);
  win.getContentSize = () => [970, 657];
  win.emit('resize');
  assert.deepEqual(b.bounds, { x: 209, y: 4, width: 761, height: 653 });
  a.loading.resolve();
  await assert.rejects(a.ready());
  b.ipc.emit('dg:isolated-close');
  assert.equal(children.size, 0);
  assert.equal(win.listenerCount('resize'), 0);
  assert.equal(b.options.session.protocol.removed, true);
  assert.equal(views.pending, null);
});

// 试运行和可见视图并行时，切页只能取消用户这一次打开，不得破坏安装探测。
test('独立安装试运行、初始化失败、加载中停用不留下原生视图', async () => {
  const { views, item, children, contents } = setup();
  const user = views.open(id, {}),
    check = views.probe(item.pkg, item);
  views.close();
  assert.equal(await user, false);
  const probe = contents[1];
  assert.equal(probe.closed, undefined);
  probe.loading.resolve();
  await probe.ready();
  assert.equal((await check).save, undefined);
  assert.equal(probe.closed, true);
  const failed = views.open(id, {});
  contents[2].loading.reject(Error('模拟加载报错'));
  await assert.rejects(failed, /模拟加载报错/);
  assert.equal(contents[2].closed, true);
  const removed = views.open(id, {});
  item.state.enabled = false;
  contents[3].loading.resolve();
  await contents[3].ready();
  assert.equal(await removed, false);
  assert.equal(contents[3].closed, true);
  assert.equal(children.size, 0);
  assert.equal(views.pending, null);
});
