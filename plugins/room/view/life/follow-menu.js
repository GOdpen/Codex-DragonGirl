import { friendName } from './roster.js';

// 只在展开时读取候选人，不创建预览模型，也不改变生活时钟。
export function followMenu($, locale, life, select, resetInput) {
  const trigger = $('follow'), dialog = $('follow-menu'), list = dialog.querySelector('[role="menu"]');
  let previous;
  function position() {
    const rect = trigger.getBoundingClientRect();
    dialog.style.setProperty('--menu-top', rect.bottom + 5 + 'px');
    dialog.style.setProperty('--menu-right', Math.max(8, Math.min(innerWidth - 194, innerWidth - rect.right)) + 'px');
  }
  function close() {
    if (!dialog.open) return;
    dialog.close();
    trigger.setAttribute('aria-expanded', 'false');
    window.removeEventListener('resize', position);
    resetInput();
  }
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
  dialog.oncancel = (e) => {
    e.preventDefault();
    close();
  };
  // 原生模态层接住外部点击，收起时不能点中背后的家具、地图或工具。
  dialog.onclick = (e) => {
    if (e.target === dialog) close();
  };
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
