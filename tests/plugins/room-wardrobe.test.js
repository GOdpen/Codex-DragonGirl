import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { lineup } from '../../plugins/room/view/life/lineup.js';
import { fittingPose, fitLineup, bagSize } from '../../plugins/room/view/life/wardrobe.js';
import { labels } from '../../plugins/room/view/labels.js';
import { hero, modelFor } from '../../plugins/room/view/life/roster.js';
import * as T from '../../plugins/room/view/vendor/three.module.min.js';

const html = await fs.readFile(new URL('../../plugins/room/view/index.html', import.meta.url), 'utf8');

// 只取图鉴对话框，避开它之前的跟随菜单。
function profileDialog() {
  const start = html.indexOf('<dialog id="profiles"');
  assert.ok(start >= 0, '缺少人物图鉴对话框');
  const end = html.indexOf('</dialog>', start);
  assert.ok(end > start, '缺少人物图鉴对话框的结束标签');
  return html.slice(start, end);
}

// 纯 Node 核对初始 HTML 的可见范围、服装名和无障碍名称，不启动浏览器或真实窗口。
test('轮盘不显示状态和货币，独立详情区提供四件穿搭、五项状态和空背包', () => {
  const dialog = profileDialog();
  const [carousel, sheet] = dialog.split('<section id="profile-sheet"');
  assert.match(carousel, /id="view-profile"[^>]*aria-controls="profile-sheet"/);
  assert.doesNotMatch(carousel, /id="wallet"|id="player-stats"|<progress|data-garment/);
  assert.match(sheet, /^[^>]*\bhidden\b/);
  assert.match(sheet, /id="wallet"/);
  assert.match(sheet, /id="bag-grid"/);
  assert.equal(bagSize, 20);
  assert.equal(sheet.match(/<progress /g)?.length, 5);
  assert.doesNotMatch(html, /\stitle\s*=/i);
  const names = Array.from(sheet.matchAll(/data-garment="([^"]+)"/g), (m) => m[1]);
  assert.deepEqual(names, ['cloudKnot', 'violetGem', 'moonDress', 'ivoryShoes']);
  for (const language of ['zh-CN', 'zh-TW', 'zh-HK', 'en-US', 'ja-JP', 'ko-KR']) {
    const copy = labels(language);
    assert.equal(new Set(names.map((key) => copy[key])).size, 4);
    for (const name of ['viewHero', 'wardrobe', 'bag', 'equipped', 'condition', ...names])
      assert.ok(copy[name]?.trim(), language + ' ' + name);
  }
});

// 纯 Node 按文档顺序检查，避免只靠样式翻转分区导致读屏和窄窗的阅读顺序不同。
test('详情先读五项状态，再读背包容量、龙娘币与物品格', () => {
  const dialog = profileDialog();
  const sheet = dialog.slice(dialog.indexOf('<section id="profile-sheet"'));
  const regions = Array.from(sheet.matchAll(/<section [^>]*aria-labelledby="([^"]+)"/g), (m) => m[1]);
  // 外层详情用角色名标注，内部的两个区域依次为状态和背包。
  assert.deepEqual(regions, ['profile-title', 'stats-heading', 'bag-heading']);
  const [stats, bag] = sheet.split('aria-labelledby="bag-heading"');
  assert.equal(stats.match(/<progress /g)?.length, 5);
  assert.doesNotMatch(stats, /id="wallet"|id="bag-grid"/);
  assert.match(bag, /id="bag-count"[\s\S]*id="wallet"[\s\S]*id="bag-grid"/);
});

// 服装图标与模型上的实际配件对应，保证预览包仍含有整套服装和装饰。
test('龙娘本体具有发结流苏、胸针、绣裙与搭带鞋的独立几何', async () => {
  const lib = await modelFor(hero);
  const actor = lib.createActor(T, { height: 1.25, detail: 0.6 });
  try {
    for (const key of ['Temple_Knot', 'Pendant', 'Amethyst', 'Bodice', 'Dress', 'Embroidery', 'Shoes']) {
      const mesh = actor.model.getObjectByName(key);
      assert.ok(mesh?.isMesh && mesh.geometry.attributes.position.count > 3, key);
    }
  } finally {
    actor.dispose();
  }
});

// 任意进度都能原路返回。过渡参数独立于衣物名、模型朝向和生活时钟。
test('轮盘和穿搭页的同画布过渡可逆，旋转时龙角和龙尾都在展示区以内', () => {
  for (const [width, height, left, top, w, h] of [
    [929, 721, 121, 19, 412, 567],
    [1440, 846, 227, 48, 620, 680],
    [320, 481, 66, 12, 240, 292],
    [684, 420, 80, 6, 298, 346],
  ]) {
    const target = fittingPose({ left, top, width: w, height: h });
    const initial = lineup(width, height, 0).slots[0];
    const seen = [];
    for (let i = 0; i <= 60; i++) {
      const at = fitLineup(lineup(width, height, 0), target, i / 60).slots;
      const selected = at[0];
      assert.equal(selected.visible, true);
      if (i === 0) assert.deepEqual(selected, initial);
      if (i === 60) {
        assert.equal(at.filter((slot) => slot.visible).length, 1);
        assert.ok(Math.abs(selected.x - target.x) < 1e-8);
        assert.ok(selected.x - selected.size * 0.628 > left && selected.x + selected.size * 0.628 < left + w);
        assert.ok(selected.y - selected.size * 1.267 >= top && selected.y < top + h);
      }
      if (i > 0) {
        assert.ok(Math.abs(selected.x - seen[i - 1].x) < width * 0.013);
        assert.ok(Math.abs(selected.size - seen[i - 1].size) < width * 0.015);
      }
      seen.push(selected);
    }
    for (let i = 60; i >= 0; i--) {
      const selected = fitLineup(lineup(width, height, 0), target, i / 60).slots[0];
      assert.deepEqual(selected, seen[i]);
    }
  }
});
