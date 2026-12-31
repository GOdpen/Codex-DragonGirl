import { profileStage } from './profile-stage.js';
// 使用电脑本地时间。自定义时段只影响光照，与生活模拟的实际时间无关。
export function localLight(date = new Date()) {
  const hour = date.getHours() + date.getMinutes() / 60;
  return hour < 5.5 || hour >= 19.5 ? 'night' : hour < 7 || hour >= 17 ? 'golden' : 'day';
}

// 只接收本插件认识的时段。旧档没有时间设置时默认跟随电脑。
export function readClock(value) {
  return {
    mode: value?.mode === 'custom' ? 'custom' : 'auto',
    period: ['day', 'golden', 'night'].includes(value?.period) ? value.period : localLight(),
  };
}

// 预览、问答和设置共用场景暂停与恢复逻辑，不重建三维场景。
export function panels($, copy, locale, settings, actions) {
  const profile = $('profiles');
  const stage = profileStage($, copy, locale);
  const lights = document.querySelectorAll('[data-light]');
  let currentPage = null;
  let light = '',
    timer,
    visible = true;
  // 本地时间以分钟边界为准。恢复和切换到自动模式时立即重新计算。
  function refresh() {
    clearTimeout(timer);
    const next = settings.mode === 'auto' ? localLight() : settings.period;
    $('lighting').hidden = $('period').hidden = settings.mode !== 'custom';
    for (const b of lights) b.setAttribute('aria-pressed', String(b.dataset.light === next));
    for (const b of $('clock-mode').children)
      b.setAttribute('aria-pressed', String(b.dataset.clock === settings.mode));
    if (next !== light) {
      light = next;
      actions.light(light);
    }
    if (visible && settings.mode === 'auto') timer = setTimeout(refresh, 60050 - (Date.now() % 60000));
  }
  // 模式与时段一起写入快照，不单独覆盖房屋存档。
  for (const b of $('clock-mode').children)
    // 切换自动模式不覆盖上次的自定义时段。
    b.onclick = () => {
      if (settings.mode === b.dataset.clock) return;
      settings.mode = b.dataset.clock;
      refresh();
      actions.save();
    };
  for (const button of lights)
    // 顶栏和设置页的时段选择同步生效。
    button.onclick = () => {
      settings.period = button.dataset.light;
      refresh();
      actions.save();
    };
  // 返回只恢复原场景与入口焦点，不触发地图返回、取消跟随或关闭插件。
  function closePage() {
    if (!currentPage) return;
    const { page, trigger } = currentPage;
    currentPage = null;
    // 从问答页回到游戏后，不留下群号或上一段文字的选区。
    if (page === $('qa-page')) document.getSelection()?.removeAllRanges();
    page.hidden = true;
    $('scene-bar').hidden = $('scene').hidden = false;
    document.title = $('title').textContent;
    actions.pageChanged();
    trigger.focus({ preventScroll: true });
  }
  // 问答与设置各自占满插件视图。收起场景时同时移除其键盘焦点和指针交互。
  for (const trigger of [$('qa'), $('prefs')]) {
    const page = $(trigger.getAttribute('aria-controls'));
    const back = page.querySelector('.page-bar button');
    back.onclick = closePage;
    // 每次从页首开始阅读，长文滚动不影响返回按钮。
    trigger.onclick = () => {
      currentPage = { page, trigger };
      $('scene-bar').hidden = $('scene').hidden = true;
      page.hidden = false;
      // 页签名称取自页面标题，与入口的无障碍名称和悬停行为相互独立。
      document.title = page.querySelector('h1').textContent;
      actions.pageChanged();
      page.querySelector('.page-scroll').scrollTop = 0;
      back.focus({ preventScroll: true });
    };
  }
  // 先打开对话框，再让住宅读取预览状态，避免两个 WebGL 场景同时绘制。
  $('people').onclick = () => {
    stage.open();
    actions.pageChanged();
  };
  // 详情返回由预览台处理。仅退出整个轮盘时释放模型并恢复原场景。
  profile.addEventListener('close', () => {
    if (profile.open) return;
    stage.clear();
    actions.pageChanged();
  });
  refresh();
  return {
    closePage,
    // 离开场景后暂停绘制和快捷键，角色预览仍由浏览器处理 Esc。
    get open() {
      return profile.open || !!currentPage;
    },
    // 当前照明供画面恢复使用。
    get time() {
      return light;
    },
    // 隐藏时不保留时钟定时器。
    visible(value) {
      visible = value;
      stage.visible(value);
      refresh();
    },
    // 退出后移除预览和所有计时器。
    dispose() {
      clearTimeout(timer);
      stage.dispose();
    },
  };
}
