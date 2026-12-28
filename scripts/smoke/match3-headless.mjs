import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { buildFiles, envelope, signedPackage } from '../release/plugin-dist.mjs';
import { OfficialChannel } from '../../src/core/official-channel.js';
import { languageFor, languageOptions } from '../../src/core/locales.js';
import { AREA, COLUMN, DOUBLE_ICE, DRAGON, ROW, SINGLE_ICE, validGame } from '../../plugins/match3/shared/match3.js';
import { frozenMatch3, iceRefills, legacyMatch3 } from '../../tests/fixtures/match3.js';

// 禁用可能打开调试器的入口。机器上没有无头运行时则明确失败，不能改用普通浏览器或 Electron。
if (process.env.PWDEBUG) {
  throw Error('静默验收只支持无调试界面的 Chromium Headless Shell。');
}

// 在内存中签名和验签，只允许加载正式安装流程能交给隔离页面的文件。
const { privateKey, publicKey } = generateKeyPairSync('ed25519');
const pack = signedPackage(privateKey, await buildFiles('match3'), '1.10.7');
const catalog = envelope(privateKey, 'index', { revision: 1, entries: [pack.signed] });
const channel = new OfficialChannel({ publicKey: publicKey.export({ type: 'spki', format: 'pem' }), catalog },
  { hostVersion: '1.10.7', directory: '.' });
const { view: files } = await channel.open(pack.signed, pack.bytes);
const origin = 'https://match3.invalid/';
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html',
  '.webp': 'image/webp', '.json': 'application/json', '.wav': 'audio/wav' };
const original = { ...frozenMatch3(), level: 2, score: 3480, points: 980 };
const sizes = [[692, 628], [772, 728], [836, 658], [892, 786], [1092, 888]];

// 只截图无头、内存中的实际插件页面，不读取系统桌面或用户的游戏数据。
async function capture(page, name) {
  const directory = process.env.DRAGONGIRL_MATCH3_SCREENSHOTS;
  if (!directory) return;
  await mkdir(directory, { recursive: true });
  // 深浅主题切换后等按钮颜色稳定，碎冰截图则保留实际命中瞬间。
  if (name === 'ice-dark' || name === 'ice-opening') {
    await page.evaluate(() => Promise.all(document.getAnimations().filter(a => a instanceof CSSTransition)
      .map(a => a.finished.then(() => true, () => false))));
  }
  await page.screenshot({ path: path.join(directory, name + '.png'), scale: 'css' });
}

// 验证真实棋盘的点选与拖动路径。音效只接入离线渲染器，不接触音频设备。
async function checkIce(page) {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  // 从插件实际路径离线解码两段音效，不连接输出设备，也不触发播放。
  const decoded = await page.evaluate(async () => {
    const context = new OfflineAudioContext(2, 1, 44100);
    return Promise.all(['ice-crack', 'ice-break'].map(async cue => {
      const file = await fetch('./plugins/match3/assets/audio/' + cue + '.wav');
      const clip = await context.decodeAudioData(await file.arrayBuffer());
      return [clip.numberOfChannels, Math.round(clip.duration * 1000), clip.getChannelData(0).some(v => Math.abs(v) > .01)];
    }));
  });
  assert.deepEqual(decoded, [[2, 164, true], [2, 992, true]]);
  await page.evaluate(draws => {
    // 预定两轮的补充棋子，不改动页面以外的随机源。
    Math.random = () => {
      if (!draws.length) throw Error('补位次数超过两步固定棋局的预期');
      return draws.shift();
    };
    window.applyView({ dark: false, visible: true, volume: .5 });
  }, iceRefills);
  const board = page.locator('#match3-board');
  const tiles = board.locator('button');
  const frozen = tiles.nth(10);
  const neighbor = tiles.nth(9);
  const ready = page.locator('#match3-board[aria-busy=false]');
  await capture(page, 'ice-start');
  const saves = await page.evaluate(() => window.saves);
  await neighbor.click();
  await frozen.click();
  await frozen.dragTo(neighbor);
  await neighbor.dragTo(frozen);
  await tiles.nth(3).press('Enter');
  assert.equal(await frozen.getAttribute('data-ice'), '2');
  assert.equal(await board.locator('[aria-pressed=true],.match3-drag-target,.match3-dragging').count(), 0);
  assert.equal(await page.evaluate(() => window.saves), saves);
  assert.deepEqual(await page.evaluate(() => window.saved), original);
  assert.ok(await page.evaluate(() => !window.cues.some(([name]) => name === 'swap.wav')));

  // 两个普通棋子成三连，原位先变薄，随后同一颜色连同冰层下落两格。
  await tiles.nth(17).click();
  await tiles.nth(18).click();
  await board.locator('.match3-ice-burst').first().waitFor();
  await capture(page, 'ice-crack');
  await ready.waitFor();
  const first = await page.evaluate(() => window.saved);
  assert.ok(validGame(first));
  assert.equal(first.score, original.score + 6);
  assert.equal(first.board[26], SINGLE_ICE);
  assert.equal(first.board[2], ROW);
  assert.equal(first.board[10], SINGLE_ICE + 3);
  assert.equal(await tiles.nth(26).getAttribute('data-ice'), '1');
  assert.equal(await tiles.nth(26).locator('.match3-ice').count(), 2);
  assert.equal(await tiles.nth(2).locator('.match3-ice').count(), 0);
  await capture(page, 'ice-fall');

  // 第二次命中清掉单层冰和红心。检查碎片已回收、音效各一次且服从主音量。
  await tiles.nth(19).click();
  await tiles.nth(27).click();
  await board.locator('.match3-ice-burst').first().waitFor();
  await capture(page, 'ice-break');
  await ready.waitFor();
  const second = await page.evaluate(() => window.saved);
  assert.ok(validGame(second));
  assert.equal(second.score, original.score + 15);
  assert.equal(await tiles.nth(26).getAttribute('data-ice'), null);
  assert.equal(await board.locator('#match3-effects > *').count(), 0);
  assert.equal(await page.evaluate(() => window.saves), saves + 2);
  assert.deepEqual(await page.evaluate(() => window.cues.filter(([name]) => name.startsWith('ice-'))),
    [['ice-crack.wav', .21, 0], ['ice-break.wav', .265, 0]]);
  assert.deepEqual(await tiles.evaluateAll(nodes => nodes.map(tile => Number(tile.dataset.piece))), second.board);
}

// 每局使用独立的浏览器上下文，防止上一种语言、缓存或存档掩盖问题。
async function openBoard(browser, locale, save, volume = 0) {
  const page = await browser.newPage({ serviceWorkers: 'block', reducedMotion: volume ? 'no-preference' : 'reduce' });
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  // 由内存中的插件资源响应所有请求，任何缺失资源或外部请求都视为失败。
  await page.route('**/*', route => {
    const url = route.request().url();
    const name = url.startsWith(origin) && url.slice(origin.length);
    const body = name && files.get(name);
    if (!body) { errors.push(url); return route.abort(); }
    // 逐段媒体请求无法保证道具起播时已经解码完成。
    if (name.endsWith('.wav') && route.request().resourceType() !== 'fetch') errors.push('非整段读取 ' + name);
    return route.fulfill({ body, contentType: types[path.extname(name)] });
  });
  // 用宿主替身和离线上下文，保留正式播放器、音频时钟、增益节点和解码器。
  await page.addInitScript(({ save, locale, volume }) => {
    window.AudioContext = class extends OfflineAudioContext {
      // 三秒覆盖完整祝福和全部连锁延迟，不允许原生输出。
      constructor() { super(2, 44100 * 3, 44100); }
    };
    window.saved = save;
    window.saves = 0;
    window.officialPlugin = {
      // 每次加载仅提供当前页面的测试棋局。
      load: async () => ({ locale, dark: false, visible: true, volume, save, settings: { bossMode: true } }),
      // 存档与页面内的活动棋局不能共享可变对象。
      save: async value => { window.saved = structuredClone(value); window.saves++; },
      // 由外层等待棋盘可交互，无需唤起宿主窗口。
      ready: async () => {},
      // 保留主题变更通知入口。
      onState: callback => { window.applyView = callback; },
    };
  }, { save, locale, volume });
  await page.goto(origin + 'index.html');
  await page.locator('#match3-board[aria-busy=false]').waitFor();
  return { page, errors };
}

// 保留真正的起播调用。最后一种道具完成排期后立即离线混音，避开之后的下落和补位音效。
async function observeSounds(page, lastCue) {
  await page.evaluate(async lastCue => {
    const { SoundEngine } = await import('./src/renderer/audio.js');
    const start = SoundEngine.prototype.startBuffer;
    window.cues = [];
    // 只有已连到输出且成功排期的声音才计入结果。
    SoundEngine.prototype.startBuffer = function (...args) {
      const voice = start.apply(this, args);
      const cue = voice.id.slice('match3-'.length);
      window.cues.push([cue + '.wav', this.volume(voice.event) * voice.scale, voice.startsAt]);
      if (cue === lastCue && !window.mix) window.mix = voice.device.ctx.startRendering();
      return voice;
    };
  }, lastCue);
}

// 原声是 44.1 kHz 双声道、16 位 PCM。55 毫秒落在第 2425 和 2426 帧之间，按小数位置线性插值。
function sampleAt(data, frame, channel) {
  const index = Math.floor(frame);
  const offset = 44 + index * 4 + channel * 2;
  if (offset < 44 || offset >= data.length) return 0;
  const left = data.readInt16LE(offset);
  const right = offset + 4 < data.length ? data.readInt16LE(offset + 4) : 0;
  return (left + (right - left) * (frame - index)) / 32768;
}

// 点按或交换真实棋格，从两声道混音中抽样，与签名包的 PCM 原声、波次和预期音量逐点比对。
async function checkPowerSound(browser, pieces, move, expected) {
  const save = { ...original, board: Object.assign(legacyMatch3().board, pieces) };
  assert.ok(validGame(save));
  const { page, errors } = await openBoard(browser, 'zh-CN', save, .35);
  await observeSounds(page, expected.at(-1)[0]);
  const tiles = page.locator('#match3-board button');
  for (const index of move) await tiles.nth(index).click();
  await page.waitForFunction(() => !!window.mix);
  const { cues, samples } = await page.evaluate(async () => {
    const output = await window.mix;
    const samples = [];
    // 选中和交换音均短于 110 毫秒，从第 150 毫秒开始只应有道具原声。
    for (let i = 6615; i < output.length; i += 97)
      samples.push([i, output.getChannelData(0)[i], output.getChannelData(1)[i]]);
    return { cues: window.cues, samples };
  });
  assert.deepEqual(errors, []);
  assert.deepEqual(cues.filter(([name]) => ['breath.wav', 'blessing.wav', 'flame.wav'].includes(name)),
    expected.map(([cue, gain, ms]) => [cue + '.wav', .35 * gain, ms / 1000]));
  const sources = expected.map(([cue, gain, ms]) => ({
    data: files.get('plugins/match3/assets/audio/' + cue + '.wav'), gain, offset: 44.1 * ms,
  }));
  let peak = 0, error = 0;
  for (const [frame, left, right] of samples) {
    for (const [channel, sample] of [left, right].entries()) {
      let reference = 0;
      for (const { data, gain, offset } of sources)
        reference += sampleAt(data, frame - offset, channel) * gain * .35;
      peak = Math.max(peak, Math.abs(sample));
      error = Math.max(error, Math.abs(sample - reference));
    }
  }
  assert.ok(peak > .03 && error < .0001, JSON.stringify({ move, peak, error }));
  console.log('道具离线输出', { move, expected, peak, error });
  await page.close();
}

// 各语言的文字和布局共用固定的冰层棋盘。
async function checkLocale(browser, locale) {
  const { page, errors } = await openBoard(browser, locale, original);
  const board = page.locator('#match3-board[aria-busy=false]');
  await board.waitFor();
  assert.equal(await board.locator('button').count(), 64);
  // 冰面在原图上方，底部和顶部均无额外的锁或禁用标记。
  const ice = page.locator('#match3-board button').nth(10);
  assert.equal(await ice.locator('.match3-sprite > svg').count(), 2);
  assert.equal(await ice.locator('img + .match3-ice-lid').count(), 1);
  assert.ok((await ice.getAttribute('aria-label')).includes(languageFor(locale).catalog.messages['match3.doubleIce']));
  const restart = page.locator('#match3-restart');
  assert.equal(await page.locator('html').getAttribute('lang'), locale);
  assert.equal(await restart.innerText(), languageFor(locale).catalog.messages['match3.restart']);
  assert.equal(await restart.locator('svg,img').count(), 0);
  // 改变的是无头页面视口，不操作系统窗口和输入设备。
  for (const dark of [false, true]) {
    await page.evaluate(dark => window.applyView({ dark, visible: true, volume: 0 }), dark);
    assert.equal(await page.locator('html').getAttribute('data-dashboard-theme'), dark ? 'dark' : 'light');
    // 冰面不能继承通用按钮图标的描边，否则每一片反光都会出现黑边。
    assert.ok(await ice.locator('svg').evaluateAll(layers => layers.every(svg => getComputedStyle(svg).stroke === 'none')));
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      // 按钮应只含居中的文字，保持在视口内，翻译较长时也不能裁切。
      assert.ok(await restart.evaluate(button => {
        const box = button.getBoundingClientRect(), label = button.querySelector('span').getBoundingClientRect();
        return Math.abs(label.left + label.right - box.left - box.right) <= 1 &&
          label.width <= box.width && button.scrollWidth <= button.clientWidth + 1 &&
          box.bottom <= innerHeight && box.right <= innerWidth;
      }), '重玩按钮布局异常 ' + locale + ' ' + width + '×' + height);
    }
    if (dark && locale === 'zh-CN') await capture(page, 'ice-dark');
  }
  // 取消保持原棋局，确认只清空本关进度。
  const dialog = page.locator('#match3-confirm');
  await restart.click();
  await dialog.locator('[value=cancel]').click();
  assert.deepEqual(await page.evaluate(() => window.saved), original);
  await restart.click();
  await dialog.locator('[value=restart]').click();
  await page.waitForFunction(() => window.saved.points === 0);
  await board.waitFor();
  const saved = await page.evaluate(() => window.saved);
  assert.ok(validGame(saved) && saved.score === original.score && saved.level === original.level);
  assert.notDeepEqual(saved.board, original.board);
  // 单独重载测试存档后再跑正常动画，不影响前面的重开和多语言布局断言。
  if (locale === 'zh-CN') {
    await capture(page, 'ice-opening');
    await page.reload();
    await board.waitFor();
    await observeSounds(page);
    await checkIce(page);
  }
  assert.deepEqual(errors, []);
  await page.close();
}

// 整批检查只启动一次无头进程，异常时也要回收所有页面。
const browser = await chromium.launch({ headless: true, args: ['--mute-audio', '--disable-audio-output'] });
try {
  // 复现首行龙息与第六行祝福选中金币，另验竖向龙息、双飞梭去重和道具连锁。
  await checkPowerSound(browser, { 6: ROW, 10: DOUBLE_ICE + 2 }, [6], [['breath', .76, 0]]);
  await checkPowerSound(browser, { 42: DRAGON, 43: 1, 8: DOUBLE_ICE + 1 }, [42, 43], [['blessing', .82, 0]]);
  await checkPowerSound(browser, { 27: COLUMN }, [27], [['breath', .76, 0]]);
  await checkPowerSound(browser, { 26: ROW, 28: AREA, 29: COLUMN, 45: DRAGON }, [26],
    [['breath', .76, 0], ['flame', 1, 55], ['blessing', .82, 110]]);
  const languages = languageOptions();
  assert.ok(languages.length);
  for (const { locale } of languages) await checkLocale(browser, locale);
  console.log(`消消乐无头验收通过，覆盖 ${languages.length} 种语言、${languages.length * sizes.length * 2} 组布局、重玩、冰封交换限制、破冰补位与音效调度。`);
} finally {
  await browser.close();
}
