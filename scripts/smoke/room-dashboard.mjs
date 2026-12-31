import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import { normalizeSettings } from '../../src/core/settings.js';
import { languageOptions, languageFor } from '../../src/core/locales.js';
import { checkLoader } from './room-loading.mjs';
import { CHARACTERS } from '../../src/shared/characters.js';

// 用已经创建的断网无头内核验证管理页的切换时序。只有临时内存桥，绝不连接真实账户或原生视图。
export async function checkRoomNavigation(browser, base, manifest, directory) {
  const version = JSON.parse(await fs.readFile(path.join(base, 'package.json'))).version;
  const errors = [];
  const page = await browser.newPage({
    viewport: { width: 1000, height: 720 },
    deviceScaleFactor: process.env.DG_ROOM_RETINA ? 2 : 1,
    offline: true,
    serviceWorkers: 'block',
  });
  try {
    page.setDefaultTimeout(7500);
    page.on('pageerror', (error) => {
      errors.push(error.message);
      console.error(error.message);
    });
    // 只读取受测应用内的普通静态资源，禁止通过网络补充任何文件。
    await page.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      const file = path.resolve(base, '.' + url.pathname);
      if (url.origin !== 'https://app.invalid' || !file.startsWith(base + path.sep)) return route.abort();
      const types = {
        '.js': 'text/javascript',
        '.html': 'text/html',
        '.css': 'text/css',
        '.json': 'application/json',
        '.png': 'image/png',
        '.webp': 'image/webp',
      };
      const body = await fs.readFile(file).catch(() => null);
      return body ? route.fulfill({ body, contentType: types[path.extname(file)] }) : route.abort();
    });
    // 手动推进打开请求，让返回、连点、慢加载和旧响应重排都可稳定复现。
    await page.addInitScript(
      ({ settings, language, languages, manifest, version, character }) => {
        let room = { id: manifest.id, name: manifest.name, open: false };
        const snapshot = {
          appVersion: version,
          language,
          languages,
          instances: [],
          summary: {},
          projects: [],
          appearance: {},
          characters: [character],
          settings,
          dashboardVisible: true,
          systemZone: 'Asia/Shanghai',
          startupSupported: false,
          resetReminders: false,
        };
        window.pending = [];
        window.closedViews = 0;
        window.loadCount = 0;
        window.setRoom = (open) => {
          room = open == null ? null : { id: manifest.id, name: manifest.name, open };
          window.updatePlugin({ room });
        };
        window.dragonGirl = new Proxy(
          {
            bundledPlugins: false,
            // 记录视图状态与翻译事件。
            onPlugins(cb) {
              window.updatePlugin = cb;
            },
            onLocale(cb) {
              window.switchLocale = cb;
            },
            // 每个打开请求只有测试明确允许后才能结束。
            async command(cmd, data) {
              if (cmd === 'snapshot') return snapshot;
              if (cmd !== 'plugins') return;
              if (data.action === 'room-shortcut') return room;
              if (data.action === 'list') {
                window.loadCount++;
                const item = { manifest, view: true, official: true, installed: true, enabled: true };
                return { items: room ? [item] : [], warnings: [], online: true };
              }
              if (data.action === 'open-view') {
                const request = Promise.withResolvers();
                window.pending.push({ ...request, data });
                return request.promise;
              }
              if (data.action === 'close-view') {
                window.closedViews++;
                if (room?.open) window.setRoom(false);
              }
            },
          },
          { get: (object, key) => object[key] ?? (() => () => {}) },
        );
      },
      {
        settings: normalizeSettings({ snowEnabled: false, soundEnabled: false }),
        language: languageFor('zh-CN'),
        languages: languageOptions(),
        manifest,
        version,
        character: CHARACTERS[0],
      },
    );
    await page.goto('https://app.invalid/src/renderer/dashboard.html');
    const nav = page.locator('.main-nav [data-tab="room"]'),
      overlay = page.locator('#room .room-opening');
    await nav.waitFor();
    // 同一个事件循环就要能读到选中的侧栏和占位页，不能等待主进程回执。
    const first = await nav.evaluate((button) => {
      button.click();
      button.click();
      return [
        button.getAttribute('aria-current'),
        document.querySelector('#room').hidden,
        document.querySelector('#room').getAttribute('aria-busy'),
        window.pending.length,
        window.loadCount,
      ];
    });
    assert.deepEqual(first, ['page', false, 'true', 1, 0]);
    assert.ok(await overlay.isVisible());
    assert.equal(await page.locator('#plugins').isVisible(), false);
    await checkLoader(page, '#room .room-wait', '正在准备小屋…');
    assert.equal(await page.locator('#room-name').textContent(), manifest.name['zh-CN']);
    assert.ok(await page.evaluate(() => window.pending[0].data.bounds.x > 170));
    // 截图等待按钮原有的配色过渡，状态与响应速度在点击当轮已经单独断言。
    await nav.evaluate(async (button) => {
      await Promise.all(button.getAnimations().map((animation) => animation.finished));
    });
    assert.equal(await page.locator('.main-nav button.selected').getAttribute('data-tab'), 'room');
    if (directory) await page.screenshot({ path: path.join(directory, 'opening.png') });
    // 开启时后台广播不能倒退选中状态。用户取消后再次开启，首次的结果须失效。
    await page.evaluate(() => window.setRoom(false));
    assert.ok(await overlay.isVisible());
    await page.click('#room-back');
    await page.locator('.plug-play').waitFor();
    assert.equal(await page.evaluate(() => window.closedViews), 1);
    assert.ok(await page.locator('.plug-title > .plug-badge:first-child + h2').isVisible());
    await page.click('.plug-play');
    await page.evaluate(() => window.pending[0].resolve(false));
    assert.ok(await overlay.isVisible());
    assert.equal(await page.evaluate(() => window.pending.length), 2);
    await page.click('[data-tab="overview"]');
    await page.evaluate(() => window.pending[1].resolve(false));
    assert.equal(await page.locator('[data-tab="overview"]').getAttribute('aria-current'), 'page');
    assert.equal(await overlay.isVisible(), false);
    // 主进程失败后可重试，挂载后停止动画，插件主动关闭时返回列表。
    await nav.click();
    await page.evaluate(() => window.pending.at(-1).reject(Error('临时启动失败')));
    await page.locator('.plug-play').waitFor();
    assert.equal(await page.textContent('#toast'), '临时启动失败');
    await nav.click();
    await page.evaluate(() => {
      window.setRoom(true);
      window.pending.at(-1).resolve(true);
    });
    await page.locator('#room[data-mounted]').waitFor({ state: 'attached' });
    assert.equal(await overlay.isVisible(), false);
    await page.evaluate(() => window.setRoom(false));
    await page.locator('.plug-play').waitFor();
    await nav.click();
    // 各语言使用实际安装名称，等待区不遮挡导航。
    for (const { locale } of languageOptions()) {
      await page.evaluate((l) => window.switchLocale(l), languageFor(locale));
      assert.equal(await page.textContent('#room-name'), manifest.name[locale]);
      assert.equal(await page.textContent('#room .room-wait span'), languageFor(locale).catalog.messages['plugins.roomLoading']);
      assert.equal(await nav.locator('span').textContent(), manifest.name[locale]);
      assert.ok(await overlay.isVisible());
      assert.ok(
        await page.evaluate(
          () =>
            document.querySelector('.main-nav').scrollWidth <= document.querySelector('.main-nav').clientWidth + 1,
        ),
      );
    }
    await page.evaluate(() => {
      window.setRoom(null);
      window.pending.at(-1).resolve(false);
    });
    assert.equal(await nav.count(), 0);
    assert.equal(await overlay.isVisible(), false);
    assert.deepEqual(errors, []);
    console.log('管理页即时切换、等待、取消、重入、失败重试、完成和六语检查通过', version);
  } finally {
    await page.close();
  }
}
