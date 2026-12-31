import assert from 'node:assert/strict';

// 只访问测试页内的实际 WebGL 画布。给每帧采样，若换页重置缓冲，即使末帧恢复也会失败。
async function transition(page, entry) {
  const report = await page.evaluate(async (forward) => {
    const canvas = document.querySelector('#portrait'),
      shadow = document.querySelector('.group-stage i');
    const button = document.getElementById(forward ? 'view-profile' : 'close-profiles');
    const ctx = new OffscreenCanvas(160, 110).getContext('2d', { willReadFrequently: true });
    const frames = [];
    let clears = 0;
    const observer = new MutationObserver((records) => {
      clears += records.length;
    });
    observer.observe(canvas, { attributes: true, attributeFilter: ['width', 'height'] });
    await new Promise((resolve) => {
      // 角色、控制按钮和主界面的交接必须在同一个可见帧内完成。
      function read() {
        ctx.clearRect(0, 0, 160, 110);
        ctx.drawImage(canvas, 0, 0, 160, 110);
        const data = ctx.getImageData(0, 0, 160, 110).data;
        let pixels = 0;
        for (let i = 3; i < data.length; i += 4) if (data[i] > 167) pixels++;
        frames.push({
          pixels,
          x: parseFloat(shadow.style.getPropertyValue('--x')),
          same:
            canvas === document.querySelector('#portrait') &&
            canvas.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
          loading: !document.getElementById('profile-spinner').hidden,
        });
        if (frames.length === 1) button.click();
        if (frames.length > 180 || (frames.length > 1 && canvas.getAttribute('aria-busy') === 'false'))
          resolve();
        else requestAnimationFrame(read);
      }
      requestAnimationFrame(read);
    });
    observer.disconnect();
    return { clears, frames };
  }, entry);
  const { frames } = report;
  const deltas = frames.slice(1).map((item, i) => item.x - frames[i].x);
  assert.equal(report.clears, 0);
  assert.ok(frames.length >= 6 && frames.length <= 180);
  assert.ok(
    frames.every((f) => f.same && !f.loading && f.pixels > 800),
    '详情切换发生空帧、模型消失或重复加载',
  );
  assert.ok(deltas.every((d) => (entry ? d <= 0 : d >= 0)));
  assert.ok(Math.abs(frames.at(-1).x - frames[0].x) > 105 && Math.max(...deltas.map(Math.abs)) < 50);
  console.log(
    '详情过渡',
    JSON.stringify({
      entry,
      frames: frames.length,
      minPixels: Math.min(...frames.map((f) => f.pixels)),
      clears: report.clears,
    }),
  );
}

// 三件事同时检查：人物确实处于左栏，装备和背包没有横向溢出，状态条与空格子没有重叠。
async function checkLayout(page, width, height) {
  const r = await page.evaluate(() => {
    const shell = document.getElementById('profile-scroll');
    const model = document.querySelector('.group-stage i');
    // 按实际投影还原人物脚底和身体边界，不能只统计 DOM 数量。
    const rect = (selector) => document.querySelector(selector).getBoundingClientRect().toJSON();
    const frame = rect('#model-frame'),
      paper = rect('.paper-doll'),
      bag = rect('.possessions');
    const shadow = rect('.group-stage i'),
      size = parseFloat(model.style.getPropertyValue('--size'));
    const x = shadow.x + shadow.width / 2,
      y = shadow.y + shadow.height / 2;
    const slots = Array.from(document.querySelectorAll('#bag-grid i'), (n) =>
      n.getBoundingClientRect().toJSON(),
    );
    const bad = Array.from(shell.querySelectorAll('.wardrobe button,.meter,.purse,.worn,.bag-heading')).filter(
      (n) => n.scrollWidth > n.clientWidth + 1 || n.getBoundingClientRect().width < 1,
    );
    return {
      model:
        x - size * 0.62 >= frame.left - 1 &&
        x + size * 0.62 <= frame.right + 1 &&
        y - 1.267 * size >= frame.top - 1 &&
        y <= frame.bottom + 1,
      // DOM 阅读顺序和实际视觉顺序都应先看到状态，再看到背包容量及币值。
      ordered:
        document.querySelector('.possessions').firstElementChild.id === 'player-stats' &&
        rect('#player-stats').bottom < rect('.bag-heading').top &&
        rect('.backpack').top > rect('#health').bottom &&
        rect('#wallet').top < rect('#bag-heading').bottom &&
        rect('#wallet').bottom > rect('#bag-heading').top &&
        rect('#wallet').left > rect('#bag-count').right &&
        rect('#bag-grid').top > rect('#wallet').bottom,
      sides: bag.left > paper.right,
      stacked: bag.top > paper.bottom,
      width: shell.scrollWidth,
      overflow: shell.scrollHeight - shell.clientHeight,
      bad: bad.map((node) => [node.dataset.garment ?? node.className, node.clientWidth, node.scrollWidth]),
      cells:
        slots.length === 20 &&
        slots.every(
          (a, i) =>
            a.width >= 32 &&
            a.height >= 31 &&
            a.left >= bag.left &&
            a.right <= bag.right &&
            slots
              .slice(i + 1)
              .every((b) => a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom),
        ),
      halo: rect('#profile-halo').left >= rect('.wardrobe').right - 1,
    };
  });
  console.log('详情布局', width, height, r);
  assert.equal(r.width, width);
  assert.deepEqual(r.bad, []);
  assert.ok(r.model && r.cells && r.halo);
  assert.ok(r.ordered, '详情应先显示五项状态，再显示背包和龙娘币');
  if (width <= 680) assert.ok(r.stacked);
  else assert.ok(r.sides && r.overflow <= 1);
}

// 检查龙娘的只读穿搭、空背包和原有状态，确保入口不会暴露给邻居。
export async function verifyWardrobe({ page, capture, ready, saved }) {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 929, height: 775 });
  await page.click('#people');
  await page.waitForSelector('#portrait[aria-busy=false]');
  const starting = await saved();
  const built = await page.evaluate(() => window.modelReport.length);
  assert.ok(built >= 10);
  assert.equal(await page.locator('#profiles button:visible').count(), 4);
  assert.equal(await page.locator('#wallet:visible,.meter:visible,#profile-sheet:visible').count(), 0);
  assert.equal(await page.locator('#view-profile').innerText(), '查看');
  await capture('roster');
  await transition(page, true);
  assert.equal(await page.locator('#close-profiles:focus').count(), 1);
  assert.equal(
    await page.locator('#profiles .stepper:visible,#view-profile:visible,#position-mark:visible').count(),
    0,
  );
  assert.equal(await page.locator('.group-stage i:not([hidden])').count(), 1);
  assert.equal(await page.locator('#bag-count').innerText(), '0 / 20');
  assert.equal(await page.locator('#bag-grid i:empty').count(), 20);
  assert.equal(await page.locator('#bag-grid button,#bag-grid [tabindex],#bag-grid img').count(), 0);
  assert.equal(await page.locator('#wallet strong:visible').innerText(), '100');
  assert.deepEqual(
    await page.locator('#profile-sheet progress:visible').evaluateAll((ns) => ns.map((n) => n.value)),
    [26, 92, 86, 78, 98],
  );
  assert.equal(await page.locator('#garment-name').innerText(), '月白绣花裙');
  await checkLayout(page, 929, 775);
  await capture('details');
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.locator('#profile-title').innerText(), '龙娘');
  // 每个图标能点选，也能从键盘激活。选中服装只查看名称，不改动真实衣物和存档。
  const parts = ['云结流苏', '紫晶菱花胸针', '月白绣花裙', '珍珠搭带鞋'];
  for (const [i, part] of parts.entries()) {
    const slot = page.locator('.wardrobe button').nth(i);
    if (i === 0) {
      await slot.tap();
      // 记录选中发饰的同尺寸画面，便于按已确认的排版复核整张卡片。
      await capture('hair');
    } else if (i === 1) {
      await slot.focus();
      await page.keyboard.press('Enter');
    } else await slot.click();
    assert.equal(await page.locator('.wardrobe button[aria-pressed=true]').count(), 1);
    assert.equal(await slot.getAttribute('aria-pressed'), 'true');
    assert.ok((await slot.getAttribute('aria-label')).endsWith(part));
    assert.equal(await page.locator('#garment-name').innerText(), part);
    assert.equal(await page.locator('#bag-grid i:empty').count(), 20);
  }
  // 沿用原模型拖动手势。无头内核只给临时页面注入事件，绝不操作工作桌面。
  const before = await capture('shoes');
  const box = await page.locator('#model-frame').boundingBox();
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 105, y, { steps: 8 });
  await page.mouse.up();
  const after = await capture('turned');
  assert.ok(!before.equals(after));
  assert.equal(await page.locator('#profile-title').innerText(), '龙娘');
  await transition(page, false);
  assert.equal(await page.locator('#view-profile:focus').count(), 1);
  assert.equal(await page.isVisible('#wallet'), false);
  await page.click('#next-actor');
  await page.waitForSelector('#portrait[aria-busy=false]');
  assert.equal(await page.locator('#profile-title').innerText(), '大肥鱼');
  assert.equal(await page.isVisible('#view-profile'), false);
  await page.locator('#view-profile').evaluate((node) => node.click());
  assert.equal(await page.isVisible('#profile-sheet'), false);
  await capture('neighbor');
  await page.click('#prev-actor');
  await page.waitForSelector('#portrait[aria-busy=false]');
  // 以极快的返回操作中断入场，再经历隐藏与重显。不得黑屏、重建模型或重复持久化。
  await page.evaluate(() => {
    document.getElementById('view-profile').click();
    document.getElementById('close-profiles').click();
  });
  await page.waitForSelector('#profile-sheet', { state: 'hidden' });
  await page.click('#view-profile');
  await page.evaluate(() => window.setState({ visible: false, dark: true }));
  await page.evaluate(() => window.setState({ visible: true, dark: true }));
  await page.waitForSelector('#portrait[aria-busy=false]');
  await capture('dark');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#profile-sheet', { state: 'hidden' });
  assert.equal(await page.locator('#profiles[open] #view-profile:focus').count(), 1);
  await page.evaluate(() => window.setState({ visible: true, dark: false }));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.keyboard.press('Enter');
  await page.waitForSelector('#profile-sheet:visible');
  await page.waitForSelector('#portrait[aria-busy=false]');
  for (const [width, height] of [
    [1060, 765],
    [1440, 900],
    [780, 612],
    [688, 484],
    [470, 605],
    [330, 530],
    [320, 450],
  ]) {
    await page.setViewportSize({ width, height });
    await capture('details-' + width);
    await checkLayout(page, width, height);
    if (width <= 680) {
      await page.locator('#profile-scroll').evaluate((el) => (el.scrollTop = el.scrollHeight));
      await capture('bag-' + width);
      // 滚到底时状态标题不能被固定顶栏遮住，最后一排背包格也要露全。
      const bounds = await page.locator('#player-stats').boundingBox();
      const grid = await page.locator('#bag-grid').boundingBox();
      const top = await page.locator('#profile-scroll').boundingBox();
      assert.ok(bounds.y >= top.y && bounds.y > 0 && bounds.y + bounds.height <= height);
      assert.ok(grid.y > bounds.y + bounds.height && grid.y + grid.height <= height);
      await page.locator('#profile-scroll').evaluate((el) => (el.scrollTop = 0));
    }
  }
  assert.deepEqual(await saved(), starting);
  assert.equal(await page.evaluate(() => window.modelReport.length), built);
  await page.click('#close-profiles');
  await page.waitForSelector('#profile-sheet', { state: 'hidden' });
  await page.keyboard.press('Escape');
  await page.waitForSelector('#profiles', { state: 'hidden' });
  await ready();
  assert.equal(await page.evaluate(() => !!window.closedByUser), false);
  assert.equal(await page.locator('[title],svg title').count(), 0);
  console.log('四件穿搭、20 空位、五项状态、保留存档及模型复用均通过');
}
