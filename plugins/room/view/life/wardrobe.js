// 详情页与轮盘共用同一份模型和画布。没有背包玩法时只显示空的容量格，不改写存档。
export const bagSize = 20;

// 保持视口中心和模型的比例关系，1.25 个模型单位正好容纳从鞋底到龙角的高度。
export function fittingPose(box) {
  // 旋转到侧面时长尾的水平投影最远约为 0.62 个单位，左右都留出完整的回转空间。
  const size = Math.min(box.width * 0.79, box.height * 0.716);
  // 高窗口把多余空白均匀留在展示区两端，避免穿搭名称掉到人物下方很远。
  const gap = Math.max(0, (box.height - size * 1.25) / 2 - 38);
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 + size * 0.625 + gap * 0.4, size, gap };
}

// 两翼先让出位置，再把龙娘带到服装栏旁边。反向过渡沿原路径回到轮盘。
export function fitLineup(info, destination, progress) {
  const u = progress * progress * (3 - 2 * progress);
  const lead = info.slots[0];
  for (const key of ['x', 'y', 'size']) lead[key] += (destination[key] - lead[key]) * u;
  for (let i = 1; i < info.slots.length; i++) {
    const s = info.slots[i];
    s.x += Math.sign(s.x - info.width / 2) * info.width * 0.64 * u;
    s.visible = s.visible && s.x + s.size * 0.62 > 0 && s.x - s.size * 0.62 < info.width;
  }
  return info;
}

// 服装部位和已穿戴物品分别来自按钮标签与物品名。选择只更新说明，不更改衣着。
export function wardrobe($, copy) {
  const dialog = $('profiles'),
    sheet = $('profile-sheet'),
    controls = $('carousel-controls');
  const scroll = $('profile-scroll'),
    halo = $('profile-halo'),
    frame = $('model-frame');
  const items = Array.from(sheet.querySelectorAll('[data-garment]'));
  const initial = items.find((b) => b.getAttribute('aria-pressed') === 'true');
  const bag = $('bag-grid');
  for (let i = 0; i < bagSize; i++) bag.append(document.createElement('i'));
  $('bag-count').textContent = '0 / ' + bagSize;
  let open = false,
    phase = 0,
    destination = null;
  // 固定显示选中的穿搭，键盘与点击共用同一条路径，衣物名称不跟随指针。
  function describe(item) {
    for (const button of items) button.setAttribute('aria-pressed', String(item === button));
    $('garment-name').textContent = copy[item.dataset.garment];
  }
  for (const item of items) {
    item.setAttribute('aria-label', item.textContent.trim() + ' · ' + copy[item.dataset.garment]);
    // 按钮保留键盘激活行为，不触发画布的拖动。
    item.onclick = () => describe(item);
  }
  // 不可见的层不参与键盘导航。换页时保持画布宽高不变。
  function layers() {
    sheet.hidden = phase === 0 && !open;
    controls.hidden = phase === 1 && open;
    sheet.inert = !open;
    controls.inert = open;
    dialog.toggleAttribute('data-inspect', !sheet.hidden);
    halo.toggleAttribute('hidden', sheet.hidden);
    controls.style.opacity = String(Math.max(0, 1 - phase * 3));
    $('portrait').parentElement.style.setProperty(
      '--reveal',
      String(Math.min(1, Math.max(0, (phase - 0.32) / 0.68))),
    );
  }
  // 只在布局变化时测量。两个元素随同一滚动容器移动，窄窗滚动背包不会使角色漂移。
  function measure() {
    if (sheet.hidden) return;
    const box = frame.getBoundingClientRect(),
      canvas = $('portrait').getBoundingClientRect();
    destination = fittingPose({
      left: box.left - canvas.left,
      top: box.top - canvas.top,
      width: box.width,
      height: box.height,
    });
    sheet.style.setProperty('--caption-rise', destination.gap * -0.6 + 'px');
    halo.style.setProperty('--center', destination.x + 'px');
    halo.style.setProperty('--mid', destination.y - destination.size * 0.65 + 'px');
    halo.style.setProperty('--span', Math.min(box.width, destination.size * 1.3) + 'px');
  }
  return {
    frame,
    measure,
    // 换页过程中只接收返回，不把同一按键交给轮盘和服装栏。
    get active() {
      return open;
    },
    // 渲染器和无障碍忙碌状态共用相同的结束条件。
    get moving() {
      return phase !== Number(open);
    },
    // 重新打开预览时清除旧选中项和滚动位置。
    reset() {
      open = false;
      phase = 0;
      scroll.scrollTop = 0;
      destination = null;
      describe(initial);
      layers();
    },
    // 返回时恢复查看按钮的焦点，外层对话框保持打开。
    show(value) {
      open = value;
      scroll.scrollTop = 0;
      layers();
      (open ? $('close-profiles') : $('view-profile')).focus({ preventScroll: true });
    },
    // 同一帧中更新面板透明度与模型位置，支持减弱动态效果和中途返回。
    advance(dt, still) {
      if (phase === Number(open)) return false;
      phase = still ? Number(open) : Math.max(0, Math.min(1, phase + (open ? dt : -dt) / 0.36));
      layers();
      return true;
    },
    // 轮盘本身的站位计算保持不变，只有进入详情时才做第二次投影。
    arrange(info) {
      return phase && destination ? fitLineup(info, destination, phase) : info;
    },
  };
}
