import { friendName } from './roster.js';

// 只在展开时读取候选人，不创建预览模型，也不改变生活时钟。
export function followMenu($, locale, life, select, resetInput) {
  const trigger = $('follow'), dialog = $('follow-menu'), list = dialog.querySelector('[role="menu"]');
  let previous;
  // 按触发按钮的屏幕位置布置菜单，给窄窗口两侧预留空间。
  function position() {
    const rect = trigger.getBoundingClientRect();
    dialog.style.setProperty('--menu-top', rect.bottom + 5 + 'px');
    dialog.style.setProperty('--menu-right', Math.max(8, Math.min(innerWidth - 194, innerWidth - rect.right)) + 'px');
  }
  // 关闭模态菜单并释放窗口监听，从头计算前台闲置时间。
  function close() {
    if (!dialog.open) return;
    dialog.close();
    trigger.setAttribute('aria-expanded', 'false');
    window.removeEventListener('resize', position);
    resetInput();
  }
  // 仅在名单或目标变化时重建按钮，原选项仍在时保留键盘焦点。
  function update() {
    const ids = life.followCandidates();
    const current = life.followTarget;
    const key = current + ':' + ids.join(',');
    if (key === previous) return;
    previous = key;
    const focus = document.activeElement?.dataset.followId;
    list.replaceChildren(...ids.map((id) => {
      const item = document.createElement('button');
      item.dataset.followId = id;
      item.setAttribute('role', 'menuitemradio');
      item.setAttribute('aria-checked', String(id === current));
      item.textContent = friendName(id, locale);
      // 点击时重新检查人物资格，避免选中刚刚离开的访客。
      item.onclick = () => {
        if (select(id)) close();
        else update();
      };
      return item;
    }));
    if (dialog.open) {
      const keep = Array.from(list.children).find((b) => b.dataset.followId === focus);
      (keep ?? list.querySelector('[aria-checked="true"]') ?? list.firstElementChild)?.focus();
    }
  }
  // 展开前刷新候选人并把焦点交给当前目标。
  trigger.onclick = () => {
    if (dialog.open) return close();
    resetInput();
    update();
    position();
    window.addEventListener('resize', position);
    trigger.setAttribute('aria-expanded', 'true');
    dialog.showModal();
    list.querySelector('[aria-checked="true"]')?.focus();
  };
  // 按 Esc 只收起菜单，保留当前场景。
  dialog.oncancel = (e) => {
    e.preventDefault();
    close();
  };
  // 原生模态层接住外部点击，收起时不能点中背后的家具、地图或工具。
  dialog.onclick = (e) => {
    if (e.target === dialog) close();
  };
  // 菜单方向键循环选择，阻止同一按键移动场景镜头。
  dialog.onkeydown = (e) => {
    e.stopPropagation();
    const options = Array.from(list.children);
    const i = options.indexOf(document.activeElement);
    const n = options.length;
    if (!n) return;
    const index = { ArrowDown: (i + 1) % n, ArrowUp: (i + n - 1) % n, Home: 0, End: n - 1 }[e.key];
    if (index === undefined) return;
    e.preventDefault();
    options[index].focus();
  };
  return { get open() { return dialog.open; }, update, close };
}
