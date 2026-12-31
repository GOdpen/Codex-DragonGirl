import assert from 'node:assert/strict';

// 只在无头页面内核对实际加载区。头像、眼睑和横条都必须来自当前页面允许的资源。
export async function checkLoader(page, selector, expected) {
  const loader = page.locator(selector);
  await loader.waitFor({ state: 'visible' });
  assert.equal((await loader.innerText()).trim(), expected);
  const state = await loader.evaluate(async (element) => {
    const head = element.querySelector('.room-peek-portrait i');
    const rail = element.querySelector('.room-peek-track');
    // 真实解码 CSS 中使用的图片，防止打包遗漏或隔离策略拒绝后只剩横条。
    const styles = [getComputedStyle(head), getComputedStyle(head, '::after')];
    const sources = styles.flatMap((style) =>
      Array.from(style.backgroundImage.matchAll(/url\("([^"]+)"\)/g), (match) => match[1]),
    );
    for (const url of sources) {
      if (new URL(url).origin !== location.origin) throw Error('非本地加载页资源');
      const picture = new Image();
      picture.src = url;
      await picture.decode();
      if (!picture.naturalWidth) throw Error('加载页头像未能解码');
    }
    const box = rail.getBoundingClientRect();
    const area = element.getBoundingClientRect();
    const running = element.getAnimations({ subtree: true }).map((a) => a.animationName);
    return {
      images: sources.length,
      geometry: [head.offsetWidth, box.width, box.height],
      centered: Math.abs(box.x + box.width / 2 - area.x - area.width / 2) < 1.1,
      motion: running.sort(),
      reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
    };
  });
  assert.ok(state.images >= 2);
  assert.deepEqual(state.geometry, [78, 156, 5]);
  assert.ok(state.centered);
  assert.deepEqual(
    state.motion,
    state.reduced ? [] : ['room-blink', 'room-peep', 'room-sweep', 'room-twinkle', 'room-twinkle'],
  );
}

// 仅暂缓测试内核读取三个签名包内模块。生产代码不设固定等待时间，已缓存地点仍可直接进入。
export async function checkTransitions(page, origin, arrived, capture, march) {
  const loader = page.locator('#travel');
  const titles = { home: '龙娘小屋', map: '城市地图', market: '便利店', ramen: '拉面店' };
  // 按真实地图上的标签进店。
  const target = (id) => '[data-destination="' + id + '"]';
  // 窄窗保留离店时的街区镜头。用键盘找回收起的小牌，再让实际鼠标点击验证可操作性。
  async function reveal(id) {
    const pin = page.locator(target(id));
    if ((await pin.getAttribute('data-covered')) !== null) await pin.focus();
    await page.waitForSelector(target(id) + ':not([data-covered])');
    assert.equal(await pin.getAttribute('data-covered'), null);
  }
  // 首次资源尚未返回时，原场景不能启动新的操作，用户仍能随时通过返回键离开。
  async function firstVisit(id, module, label, cancel = false) {
    const route = origin + module;
    const release = Promise.withResolvers();
    await page.route(
      route,
      async (request) => {
        await release.promise;
        await request.fallback();
      },
      { times: 1 },
    );
    const trigger = id === 'map' ? '#map' : target(id);
    if (id !== 'map') await reveal(id);
    assert.ok(await page.locator(trigger).isVisible(), id + ' 在视口里应可选择');
    const request = page.waitForRequest(route);
    request.catch(() => {});
    try {
      await page.click(trigger);
      if (id !== 'map') await march(id);
      await request;
      await checkLoader(page, '#travel', label);
      assert.equal(await page.getAttribute('#apartment', 'aria-busy'), 'true');
      assert.equal(await page.locator('#map').evaluate((el) => el.inert), true);
      // 加载期间不能通过工具栏进入新页面。
      for (const id of ['#qa', '#prefs']) {
        assert.equal(await page.locator(id).evaluate((el) => el.inert), true);
        assert.equal(await page.isVisible(id), false);
      }
      assert.equal(await page.locator('#back').isEnabled(), true);
      assert.equal(await page.locator('#back').isVisible(), true);
      assert.equal(await page.getAttribute('#back', 'aria-label'), '返回上一页');
      assert.equal(await page.locator('#map').isVisible(), false);
      assert.equal(await page.textContent('#title'), titles[id]);
      // 覆盖旧场景的区域应为实色。不会残留地图地标或上一处店铺的画面。
      assert.equal(
        await loader.evaluate((el) => {
          const box = el.getBoundingClientRect();
          return (
            document.elementFromPoint(box.x + 8, box.y + 8) === el &&
            getComputedStyle(el).backgroundColor.startsWith('rgb(')
          );
        }),
        true,
      );
      await capture('waiting-' + id);
      if (cancel) {
        await page.keyboard.press('Escape');
        await arrived('map');
        assert.equal(await page.getAttribute('#apartment', 'aria-busy'), 'false');
        assert.equal(await page.locator('#map').evaluate((el) => el.inert), false);
        assert.equal(await page.locator('#map').isVisible(), false);
        assert.equal(await page.textContent('#title'), titles.map);
        // 原模块仍在等待时立刻重入，给第二次跳转两帧，让它实际走到准备场景的步骤。
        await reveal(id);
        await page.click(target(id));
        await march(id);
        await page.evaluate(
          () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
        );
        await checkLoader(page, '#travel', label);
        assert.equal(await page.getAttribute('#apartment', 'aria-busy'), 'true');
      }
    } finally {
      release.resolve();
    }
    await arrived(id);
    assert.equal(await page.textContent('#title'), titles[id]);
    assert.equal(await page.locator('#map').isVisible(), id !== 'map');
    assert.equal(await page.getAttribute('#apartment', 'aria-busy'), 'false');
  }
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await firstVisit('map', 'district.js', '正在打开地图…');
  await firstVisit('market', 'market.js', '正在进入便利店…', true);
  await page.click('#map');
  await arrived('map');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() => window.setState({ visible: true, dark: true }));
  await page.setViewportSize({ width: 405, height: 515 });
  await firstVisit('ramen', 'ramen.js', '正在进入拉面店…');
  await page.click('#map');
  await arrived('map');
  // 住宅命中后仍须走过街道。在加载层真正出现的那个合成周期取消，行程已经结束但视图留在地图。
  await page.evaluate(() => {
    const overlay = document.querySelector('#travel');
    const observed = new MutationObserver(() => {
      if (overlay.hidden) return;
      observed.disconnect();
      const label = overlay.innerText.trim();
      document.querySelector('#back').click();
      window.backResult = [label, overlay.hidden, document.body.dataset.location];
    });
    observed.observe(overlay, { attributes: true, attributeFilter: ['hidden'] });
  });
  await reveal('home');
  await page.click(target('home'));
  await march('home');
  await page.waitForFunction(() => window.backResult);
  assert.deepEqual(await page.evaluate(() => window.backResult), ['正在准备小屋…', true, 'map']);
  await page.click('#locate');
  await arrived('home');
  assert.equal(await page.getAttribute('#back', 'aria-label'), '返回插件');
  const snap = await page.evaluate(() => JSON.parse(sessionStorage.getItem('save')));
  assert.equal(snap.life.place, 'home');
  assert.equal(snap.life.party.length, 1);
  assert.equal(Object.keys(snap.layout).length, 92);
}
