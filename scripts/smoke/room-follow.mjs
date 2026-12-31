import assert from 'node:assert/strict';
import { simulation } from '../../plugins/room/view/life/simulation.js';
import { excursions } from '../../plugins/room/view/life/excursions.js';
import { person } from '../../plugins/room/view/life/movement.js';
import { hero, neighbors, friendName } from '../../plugins/room/view/life/roster.js';
import { defaults, STORE_VERSION } from '../../plugins/room/view/layout.js';

// 生活时间只在交班时往前走，前台闲置通过测试页的单调时钟单独推进。
export async function checkFollow({ page, ready, saved }) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    const request = window.requestAnimationFrame.bind(window);
    const now = performance.now.bind(performance);
    window.elapsed = 0;
    window.requestAnimationFrame = (callback) => request((at) => callback(at + window.elapsed));
    performance.now = () => now() + window.elapsed;
  });
  // 只推进测试页的前台时钟，等待相机完成两次调度。
  async function jump(ms = 0) {
    await page.evaluate(async (ms) => {
      window.elapsed += ms;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    }, ms);
  }
  const layout = defaults(), now = new Date(2026, 5, 1, 15, 59, 35).getTime();
  const sim = simulation(layout, null, { now, seed: 42, excursions });
  const guest = neighbors[0], clerk = 'doubao-girl';
  sim.state.party.push(person(guest, { x: -1.91, y: 0, z: 1.65, level: 2 }));
  sim.state.nextVisit = 600;
  for (const p of sim.state.party) p.until = 600;
  await page.evaluate((snapshot) => {
    window.setState({ visible: false, dark: false, volume: 0 });
    sessionStorage.setItem('fixedTime', String(snapshot.life.updated));
    sessionStorage.setItem('save', JSON.stringify(snapshot));
    sessionStorage.setItem('settings', JSON.stringify({ interactionEnabled: false }));
  }, { version: STORE_VERSION, layout, clock: { mode: 'custom', period: 'day' }, life: sim.snapshot() });
  // 用无头页面实际按钮打开跟随列表。
  const open = () => page.click('#follow');
  const options = page.locator('#follow-menu [data-follow-id]');
  // 同时核对当前跟随者、手动模式和定位按钮状态。
  async function target(id, tracking = true) {
    await page.waitForSelector('#follow[data-target="' + id + '"][data-tracking="' + tracking + '"]');
    assert.equal(await page.getAttribute('#locate', 'aria-pressed'), String(id === hero && tracking));
  }
  // 选择指定角色并确认菜单关闭后相机接手。
  async function select(id) {
    await open();
    await page.click('[data-follow-id="' + id + '"]');
    await page.waitForSelector('#follow-menu', { state: 'hidden' });
    await target(id);
    await jump();
  }
  await page.setViewportSize({ width: 320, height: 524 });
  for (const locale of ['zh-TW', 'zh-HK', 'en-US', 'ja-JP', 'ko-KR', 'zh-CN']) {
    await page.evaluate((locale) => sessionStorage.setItem('locale', locale), locale);
    await page.reload();
    await ready();
    await target(hero, false);
    await open();
    const list = [hero, guest, clerk];
    assert.deepEqual(await options.allTextContents(), list.map((id) => friendName(id, locale)));
    assert.equal(await page.getAttribute('#follow-menu [aria-checked=true]', 'data-follow-id'), hero);
    const fit = await page.evaluate(() => {
      const tools = [...document.querySelectorAll('#scene-bar .tool')].map((b) => b.getBoundingClientRect());
      const menu = document.querySelector('#follow-menu').getBoundingClientRect();
      return tools.length === 5 && tools.every((r) => r.top === tools[0].top && r.left >= 0 && r.right <= innerWidth)
        && menu.top >= tools[0].bottom && menu.left >= 0 && menu.right <= innerWidth && menu.bottom <= innerHeight;
    });
    assert.ok(fit, locale + ' 工具栏和列表需完整可见');
    await page.keyboard.press('Escape');
    assert.equal(await page.isVisible('#follow-menu'), false);
    assert.equal(await page.evaluate(() => window.closedByUser), undefined);
  }
  await page.setViewportSize({ width: 1060, height: 765 });
  await ready();
  const before = await saved();
  await open();
  const map = await page.locator('#map').boundingBox();
  await page.mouse.click(map.x + map.width / 2, map.y + map.height / 2);
  await jump();
  assert.equal(await page.isVisible('#follow-menu'), false);
  assert.equal(await page.getAttribute('body', 'data-location'), 'home');
  assert.equal(await page.isVisible('#travel'), false, '列表外点击不能透传到地图按钮');
  await open();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await target(guest);
  await page.waitForSelector('body[data-floor="2"]');
  assert.equal(await page.getAttribute('#apartment', 'data-reaction'), null);
  await open();
  await jump(31000);
  await target(guest);
  await page.keyboard.press('Escape');
  await jump();
  await jump(31000);
  await target(hero);
  await page.waitForSelector('body[data-floor="1"]');
  await select(guest);
  await page.keyboard.press('ArrowLeft');
  await target(guest, false);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await jump(31000);
  await target(guest, false);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await jump();
  await jump(31000);
  await target(hero);
  await select(guest);
  await page.click('#locate');
  await target(hero);
  await page.waitForSelector('body[data-floor="1"]');
  assert.deepEqual(await saved(), before, '选人不能改写生活或队伍');

  // 镜头已跟店员，右键按住但尚未拖动时下班。放手后既要选回龙娘，也要实际跟回住宅。
  await select(clerk);
  await page.waitForSelector('body[data-location="market"]');
  await ready();
  await page.waitForSelector('#apartment[data-owner="' + clerk + '"][data-actor-place="home"]');
  await target(clerk);
  const box = await page.locator('#apartment').boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down({ button: 'right' });
  await page.evaluate(() => { window.roomTime += 26000; });
  await jump();
  await target(hero, false);
  assert.equal(await page.getAttribute('body', 'data-location'), 'market');
  await page.mouse.move(x + 28, y);
  await page.mouse.up({ button: 'right' });
  await page.waitForSelector('body[data-location="home"]');
  await ready();
  await target(hero);
  await open();
  assert.deepEqual(await options.allTextContents(), [hero, guest].map((id) => friendName(id, 'zh-CN')));
  await page.keyboard.press('Escape');

  await page.click('#map');
  await page.waitForSelector('body[data-location="map"]');
  await ready();
  const walker = await page.waitForSelector('#residents [data-person]:not([data-party])', { state: 'attached' });
  const id = await walker.getAttribute('data-person');
  await jump();
  const street = await saved();
  await select(id);
  await select(guest);
  assert.deepEqual(await saved(), street, '跟随行人和同行者不能改道');
  await jump(31000);
  await target(hero);
}
