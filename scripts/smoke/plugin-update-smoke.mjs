import '../require-test-desktop.mjs';
import { _electron as electron } from 'playwright';
import electronPath from 'electron';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { generateKeyPairSync } from 'node:crypto';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildFiles, signedPackage, envelope } from '../release/plugin-dist.mjs';
import { newGame } from '../../plugins/match3/shared/match3.js';

// 去掉末尾反斜杠，避免 Windows 启动器把路径后的引号当作转义字符。
const root = path.resolve(fileURLToPath(new URL('../../', import.meta.url)));
const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'dg-update-plugin-'));
const mirror = path.join(temp, 'public');
const directory = path.join(temp, 'user');
const home = path.join(temp, 'home');
const id = 'official.match3';
const { privateKey, publicKey } = generateKeyPairSync('ed25519');
let app;

// 为同一应用依次发布多个真实代码版本，签名密钥随本次测试进程销毁。
async function publish(revision, broken = false) {
  const input = await buildFiles('match3');
  input.manifest.version = '2.0.' + revision;
  input.files.set('manifest.json', Buffer.from(JSON.stringify(input.manifest)));
  const script = broken
    ? "await api.save({ invalid: true }); throw Error('预期的迁移失败');"
    : "document.body.dataset.build = '" + revision + "'; await api.ready();";
  input.files.set('view/main.js', Buffer.from(String(input.files.get('view/main.js')).replace('await api.ready();', script)));
  // 不重启应用，随候选代码改变第一关目标分数，核对实际棋盘中显示的过关规则。
  const ruleFile = 'view/plugins/match3/shared/match3.js';
  const target = revision === 1 ? 2500 : revision === 2 ? 3100 : 3700;
  input.files.set(ruleFile, Buffer.from(String(input.files.get(ruleFile)).replace('8000, 2500 +', '8000, ' + target + ' +')));
  const pkg = signedPackage(privateKey, input);
  const catalog = envelope(privateKey, 'index', { revision, entries: [pkg.signed] });
  await fs.writeFile(path.join(mirror, pkg.info.sha256 + '.zip'), pkg.bytes);
  await fs.writeFile(path.join(mirror, 'catalog.json'), JSON.stringify(catalog));
  if (revision === 1) await fs.writeFile(path.join(temp, 'plugin-channel.json'), JSON.stringify({
    publicKey: publicKey.export({ format: 'pem', type: 'spki' }), baseURL: '', catalog,
  }));
}

// 检查真正加载的页面代码和安装实例，不以目录中显示的版本作为成功条件。
async function inspect() {
  return app.evaluate(async (_, id) => {
    const { plugins, moduleHost } = globalThis.__dragonGirlApp.dashboard;
    const current = plugins.store.items.get(id);
    return {
      version: current.pkg.manifest.version,
      folder: current.folder, release: current.state.release, save: current.state.save,
      failed: plugins.updater.errors.has(id),
      build: await moduleHost.active?.wc.executeJavaScript('document.body.dataset.build'),
    };
  }, id);
}

// 同时读取关卡目标与旧存档中的总分，等待可操作的棋盘就绪。
async function verifyGoal(goal) {
  for (let n = 0; n < 100; n++) {
    const state = await app.evaluate(async () => {
      const { wc } = globalThis.__dragonGirlApp.dashboard.moduleHost.active;
      return wc.executeJavaScript(`({
        points:document.querySelector('#match3-points').textContent,
        score:document.querySelector('#match3-score').textContent
      })`);
    });
    if (Number(state.points.split('/').at(-1).replace(/[^0-9]/g, '')) === goal) {
      console.log('当前规则与分数', state);
      assert.equal(Number(state.score.replace(/[^0-9]/g, '')), 970);
      return;
    }
    await new Promise(resolve=>setTimeout(resolve, 80));
  }
  throw Error('游戏页面没有采用新版关卡目标 ' + goal);
}

// 在签名包的独立页面验证控件和图片，避免管理窗口中的全局样式掩盖漏打包问题。
async function verifyGameControls() {
  const throttled = await app.evaluate(() =>
    globalThis.__dragonGirlApp.dashboard.moduleHost.active.wc.getBackgroundThrottling());
  assert.equal(throttled, true, '游戏就绪后应恢复后台节流');
  const layout = await app.evaluate(() => {
    const { wc } = globalThis.__dragonGirlApp.dashboard.moduleHost.active;
    return wc.executeJavaScript(`(async () => {
      const button = document.querySelector('#match3-restart');
      // 重玩按钮只显示居中的本地化文字，不能留下图标或为图标预留的空位。
      const text = button.querySelector('span');
      const label = text.getBoundingClientRect();
      const box = button.getBoundingClientRect();
      const toggle = document.querySelector('#match3-boss-mode').getBoundingClientRect();
      const horn = new Image();
      horn.src = getComputedStyle(document.querySelector('.match3-horn')).backgroundImage.slice(5, -2);
      await Promise.all([horn, ...document.images].map(image => image.decode()));
      button.click();
      const dialog = document.querySelector('#match3-confirm');
      const cancel = dialog.querySelector('[value="cancel"]');
      const cancelFocused = dialog.open && document.activeElement === cancel;
      cancel.click();
      return {
        toggle: [toggle.width, toggle.height],
        textOnly: button.childElementCount === 1 && !text.childElementCount && !!text.textContent.trim(),
        centered: Math.abs((label.left - box.left) - (box.right - label.right)) <= 1,
        fits: box.left <= label.left && label.right <= box.right &&
          box.top <= label.top && label.bottom <= box.bottom && box.bottom <= innerHeight,
        cancel: cancelFocused && !dialog.open,
        theme: document.documentElement.dataset.dashboardTheme,
      };
    })()`);
  });
  assert.deepEqual(layout.toggle, [40, 24]);
  assert.ok(layout.textOnly && layout.centered && layout.fits && layout.cancel, JSON.stringify(layout));
  assert.ok(['light', 'dark'].includes(layout.theme));
}

// 仅在独立桌面通过真实的 dg-module 协议读签名包。两个道具分时写入离线缓冲，不接扬声器。
async function verifyGameAudio() {
  const output = await app.evaluate(() => {
    const { wc } = globalThis.__dragonGirlApp.dashboard.moduleHost.active;
    return wc.executeJavaScript(`(async () => {
      const { SoundEngine } = await import('./src/renderer/audio.js');
      const { MATCH3_EFFECTS } = await import('./plugins/match3/shared/match3-audio.js');
      const context = new OfflineAudioContext(2, 44100 * 4, 44100);
      const sound = new SoundEngine({ pluginEffects: MATCH3_EFFECTS, createContext: () => context });
      const ready = await sound.configure({ soundEnabled: true, volume: .35 });
      const breath = await sound.playEffect('match3', 'breath');
      const blessing = await sound.playEffect('match3', 'blessing', 1000);
      const mix = await context.startRendering();
      // 龙息不超过一秒，后面三秒只能来自祝福，左右声道分别验证。
      const audible = [0, 1].every(index => {
        const samples = mix.getChannelData(index);
        return samples.subarray(0, 44100).some(v => Math.abs(v) > .01) &&
          samples.subarray(44100).some(v => Math.abs(v) > .01);
      });
      return { ready, audible, clips: [breath?.id, blessing?.id] };
    })()`);
  });
  assert.deepEqual(output, { ready: true, audible: true, clips: ['match3-breath', 'match3-blessing'] });
}

// 调试器会改变隐藏页面的渲染调度。直接启动 Electron，等实际安装记录更新后再核对存档。
async function verifyUnattendedUpdate(env, previous) {
  // Ubuntu 托管机上的 npm 开发壳没有系统安装的沙箱助手。仅此临时镜像沿用 Playwright 的 Linux
  // 启动选项，不开启调试端口。已安装的 Debian 成品仍单独按正常沙箱和启动命令验收。
  const hostedLinux = process.platform === 'linux' && env.GITHUB_ACTIONS === 'true' && env.RUNNER_ENVIRONMENT === 'github-hosted';
  const args = hostedLinux ? ['--no-sandbox', root] : [root];
  const child = spawn(electronPath, args, { cwd: root, env, stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
  let stderr = '';
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', chunk => { stderr = (stderr + chunk).slice(-3000); });
  const closed = once(child, 'close');
  try {
    const stateFile = path.join(previous.folder, 'state.json');
    const deadline = Date.now() + 45000;
    while (Date.now() < deadline && child.exitCode === null && child.signalCode === null) {
      const state = JSON.parse(await fs.readFile(stateFile, 'utf8'));
      if (state.release !== previous.release) {
        const signed = JSON.parse(await fs.readFile(path.join(previous.folder, state.release, 'signature.json'), 'utf8'));
        assert.equal(JSON.parse(signed.payload).version, '2.0.5');
        assert.deepEqual(state.save, previous.save);
        console.log('未连接调试工具时，隐藏页面能完成图片解码和自动升级');
        return;
      }
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw Error(`独立启动时未完成消消乐更新（${child.signalCode ?? child.exitCode ?? '超时'}）\n${stderr}`);
  } finally {
    // 此处只结束本次测试创建的临时实例，等待释放数据目录后再清理。
    if (child.exitCode === null && child.signalCode === null) child.kill();
    await closed;
  }
}

// 使用生产命令入口检查目录、启动或关闭视图。关闭视图会自动重新检查之前推迟的更新。
async function command(action) {
  await app.evaluate(async (_, { id, action }) => {
    const manager = globalThis.__dragonGirlApp.dashboard.plugins;
    await manager.command(action, { id, bounds: { x: 180, y: 30 } });
  }, { id, action });
}

// 等待自动检查及试运行全部结束，失败也应释放任务和候选页面。
async function settle() {
  for (let i = 0; i < 400; i++) {
    if (await app.evaluate(() => {
      const manager = globalThis.__dragonGirlApp?.dashboard?.plugins;
      return !!globalThis.__dragonGirlApp?.dashboard?.window && manager?.ready && !manager.updater.checking && !manager.updater.jobs.size;
    })) return;
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  throw Error('官方插件未完成更新');
}

try {
  await fs.mkdir(mirror);
  await fs.mkdir(directory);
  await fs.mkdir(path.join(home, '.codex/sessions'), { recursive: true });
  await fs.writeFile(path.join(directory, 'settings.json'), JSON.stringify({ locale: 'zh-CN', mode: 'desktop' }));
  const original = newGame();
  original.score = 970;
  await fs.writeFile(path.join(directory, 'match3.json'), JSON.stringify(original));
  await publish(1);
  const env = { ...process.env, DRAGONGIRL_TEST: '1', DRAGONGIRL_MONITOR_TEST: '1',
    DRAGONGIRL_DATA_DIR: directory, DRAGONGIRL_FIXTURE_HOME: home, DG_PLUGIN_DEV_DIRECTORY: temp, DG_PLUGIN_MIRROR: mirror };
  delete env.ELECTRON_RUN_AS_NODE;
  app = await electron.launch({ args: [root], cwd: root, env, timeout: 60000 });
  await settle();
  await command('install');
  await command('open-view');
  const first = await inspect();
  assert.equal(first.build, '1');
  await verifyGoal(2500);
  await verifyGameControls();
  await verifyGameAudio();
  assert.deepEqual((await inspect()).save, original, '取消重玩改变了已保存的棋局');
  await publish(2);
  await command('check');
  assert.deepEqual(await inspect(), first, '打开的界面被后台更新替换');
  assert.equal(await app.evaluate((_, id) =>
    globalThis.__dragonGirlApp.dashboard.plugins.updater.staged.get(id)?.entry.version, id), '2.0.2');
  await command('close-view');
  await settle();
  const second = await inspect();
  assert.equal(second.version, '2.0.2');
  assert.equal(second.folder, first.folder);
  assert.notEqual(second.release, first.release);
  assert.deepEqual(second.save, original);
  await publish(3, true);
  await command('check');
  assert.deepEqual(await inspect(), { ...second, failed: true }, '试运行失败后破坏了可用版本或存档');
  await command('open-view');
  assert.equal((await inspect()).build, '2');
  await verifyGoal(3100);
  await publish(4);
  await command('close-view');
  await settle();
  await command('open-view');
  const final = await inspect();
  assert.equal(final.build, '4');
  await verifyGoal(3700);
  assert.equal(final.failed, false);
  assert.deepEqual(final.save, original);
  // 网络请求和弹窗不能离开独立页面的来源。确认崩溃只销毁本次会话，最后存档仍可继续。
  const isolated = await app.evaluate(async () => {
    const host = globalThis.__dragonGirlApp.dashboard.moduleHost;
    return host.active.wc.executeJavaScript(`(async () => {
      const urls = ['https://example.invalid/', 'file:///blocked', 'dragon://app/src/renderer/dashboard.html'];
      const denied = await Promise.all(urls.map(url => fetch(url).then(() => false, () => true)));
      return denied.every(Boolean) && !window.dragonGirl && !window.require && !window.open('about:blank');
    })()`);
  });
  assert.equal(isolated, true);
  await app.evaluate(async () => {
    const host = globalThis.__dragonGirlApp.dashboard.moduleHost;
    const { wc } = host.active;
    const gone = new Promise(resolve => wc.once('render-process-gone', () => resolve()));
    wc.forcefullyCrashRenderer();
    await gone;
  });
  await settle();
  assert.equal(await app.evaluate(() => !globalThis.__dragonGirlApp.dashboard.moduleHost.active &&
    !globalThis.__dragonGirlApp.companion.stopping), true);
  await command('open-view');
  assert.deepEqual(await inspect(), final);
  await app.close();
  app = null;
  await publish(5);
  await verifyUnattendedUpdate(env, final);
  console.log('独立代码更新、使用中暂缓、失败后旧版可用、迁移副本隔离和后续自动恢复通过');
} finally {
  await app?.close();
  await fs.rm(temp, { recursive: true, force: true, maxRetries: 5 });
}
