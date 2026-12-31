import { venues, newLots } from './places.js';

// 以同一套小尺寸线条绘制地点标记。图标轮廓与颜色同时传达类别。
const paths = {
  villa: 'M2 11 12 3l10 8M5 10v11h14V10M10 21v-7h4v7M16 6V3h3v6',
  park: 'M12 2 5 11h3l-5 7h18l-5-7h3zM12 18v4',
  wheel: 'M12 3a8 8 0 1 0 .01 0M6 22l6-11 6 11M12 3v8M4 11h16M6 5l12 12M18 5 6 17',
  bloom:
    'M12 6C8-3 3 6 7 9c-8-2-6 8 0 6-3 6 4 9 5 3 1 6 9 3 5-3 7 2 8-8 0-6 4-5-3-10-5-3zM12 10a2 2 0 1 0 .1 4 2 2 0 0 0-.1-4',
  fish: 'M2 12q7-11 15 0-8 11-15 0zm15 0 5-5v10zM7 11v1M11 7q3 5 0 10',
  coffee: 'M3 9h14v6q0 5-7 5t-7-5zM17 10h2a3 3 0 0 1 0 6h-2M7 3q-2 2 0 3m5-3q-2 2 0 3',
  tea: 'M4 7h16M5 7l2 14h10l2-14M12 7l2-5h3M8 12h9M10 16v.4m4 1v.4',
  bread: 'M5 12C-3 7 9 1 12 5c3-4 15 2 7 7v8H5zM9 12l2-4m2 4 2-4',
  bowl: 'M2 11h20q-1 9-10 9T2 11M8 21h8M8 3q-2 2 0 5M13 3q-2 2 0 5M17 3q-2 2 0 5',
  burger: 'M3 10a9 7 0 1 1 18 0H3zM2 14h20M3 17h18q0 4-4 4H7q-4 0-4-4',
  sofa: 'M5 11V6q0-2 2-2h10q2 0 2 2v5M6 14v-2a2 2 0 0 0-4 0v6h20v-6a2 2 0 0 0-4 0v2zM6 18v3m12-3v3',
  shirt: 'M8 3 2 7l3 5 2-1v10h10V11l2 1 3-5-6-4q-4 5-8 0',
  paw: 'M7 14q5-8 10 0c7 7-3 7-5 5-4 2-12 2-5-5M4 8a1.5 2 0 1 0 .1 0M9 3a1.5 2 0 1 0 .1 0M15 3a1.5 2 0 1 0 .1 0M20 8a1.5 2 0 1 0 .1 0',
  pc: 'M3 4h18v13H3zM8 21h8m-4-4v4',
  music: 'M9 17V6l11-3v12m-11 2a3 3 0 1 1-3-3h3m11 1a3 3 0 1 1-3-3h3M9 9l11-3',
  gym: 'M3 8v8m3-11v14m12-14v14m3-11v8M6 12h12',
  movie: 'M3 9h18v12H3zM3 9 2 5l18-3 1 4L3 9M9 4 7 8m9-5-2 4M11 13l4 2-4 2z',
  cart: 'M2 4h3l3 12h10l3-9H6M9 19a1 1 0 1 0 .1 0m8 0a1 1 0 1 0 .1 0',
  med: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
  bank: 'M2 9 12 3l10 6zM6 12v6m6-6v6m6-6v6M3 21h18',
};

// 原始三个地标继续沿用主视图图标，新增门店通过注册表补齐可聚焦的原生按钮。
export function registerPins(root, copy) {
  for (const [id, place] of Object.entries(venues)) {
    const button = document.createElement('button'),
      label = document.createElement('span');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const path = document.createElementNS(svg.namespaceURI, 'path');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    path.setAttribute('d', paths[place.icon]);
    svg.append(path);
    label.textContent = copy[id];
    button.append(svg, label);
    button.type = 'button';
    button.style.setProperty('--pin', place.color);
    button.dataset.destination = id;
    root.append(button);
  }
}

// 在相机投影后的实际屏幕空间去重。同一个地点在小范围推拉时保留上次状态，避免反复闪烁。
export function pinLayout(pins, width, height, tool) {
  const chosen = [];
  const avoid = tool ?? { left: width - 58, right: width, top: height / 2 - 107, bottom: height / 2 + 107 };
  for (const pin of pins.slice().sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0))) {
    const hw = pin.width / 2;
    const y = Math.min(height - 3, Math.max(pin.height + 12, pin.y)),
      top = y - pin.height - 7;
    let x = Math.max(hw + 5, Math.min(width - hw - 5, pin.x));
    if (y > avoid.top - 5 && top < avoid.bottom + 5 && x + hw > avoid.left - 5) x = avoid.left - hw - 6;
    if (x < hw + 4 || (!pin.focused && Math.abs(x - pin.x) > hw + 10)) continue;
    const space = pin.wasHidden ? 8 : 4;
    if (
      chosen.some(
        // 逐一检查高优先级地点已经占用的屏幕范围。
        (q) =>
          Math.abs(q.x - x) < q.width / 2 + hw + space &&
          y > q.y - q.height - 5 - space &&
          y - pin.height - 5 - space < q.y,
      )
    )
      continue;
    chosen.push({ ...pin, x, y });
  }
  return chosen;
}

// 标签隐藏时按钮仍可获得键盘焦点。聚焦屏幕外的建筑才将其滚入画面，不改变缩放或锁定相机。
export function markerLayer(pins, canvas, buttons, tools) {
  let hot = null,
    last,
    bringIntoView,
    space;
  const widths = new Map();
  // 在同一帧批量读取尺寸再写样式，拖动镜头时不重复触发布局。
  function project(anchors) {
    last = anchors;
    if (pins.hidden) return;
    const width = canvas.clientWidth,
      height = canvas.clientHeight;
    const viewport = canvas.getBoundingClientRect(),
      tool = tools.getBoundingClientRect();
    const measured = {
      left: tool.left - viewport.left,
      top: tool.top - viewport.top,
      bottom: tool.bottom - viewport.top,
    };
    const visible = [];
    for (const button of buttons) {
      const id = button.dataset.destination,
        point = anchors[id];
      if (!point || point.z < -1 || point.z > 1 || Math.abs(point.x) > 1.01 || Math.abs(point.y) > 1.04)
        continue;
      const focused = document.activeElement === button || id === hot;
      let dims = widths.get(button);
      if (!dims || dims.window !== width || !dims.width) {
        dims = { width: button.offsetWidth, height: button.offsetHeight, window: width };
        widths.set(button, dims);
      }
      const priority = focused
        ? 1000
        : button.getAttribute('aria-current') === 'step'
          ? 500
          : button.hasAttribute('data-origin')
            ? 200
            : id === 'home'
              ? 100
              : (newLots[id]?.priority ?? 10);
      visible.push({
        button,
        x: (point.x + 1) * width * 0.5,
        y: (1 - point.y) * height * 0.5,
        width: dims.width,
        height: dims.height,
        priority,
        focused,
        wasHidden: button.hasAttribute('data-covered'),
      });
    }
    // 给行人的姓名排版复用本帧测得的真实地名及工具条边界，避免每个居民反复读布局。
    const reserved = [{ ...measured, right: tool.right - viewport.left }];
    space = { width, height, reserved };
    const keep = new Set();
    for (const pin of pinLayout(visible, width, height, measured)) {
      const { button, x, y } = pin;
      keep.add(button);
      const center = Math.round(x),
        bottom = Math.round(y) - 7;
      reserved.push({
        left: center - pin.width / 2,
        right: center + pin.width / 2,
        top: bottom - pin.height,
        bottom: bottom + 4,
      });
      button.style.setProperty('--x', Math.round(x) + 'px');
      button.style.setProperty('--y', Math.round(y) + 'px');
    }
    for (const button of buttons) button.toggleAttribute('data-covered', !keep.has(button));
  }
  // 悬停与键盘焦点都可以暂时显示被挤掉的小牌。
  function highlight(id) {
    if (id === hot) return;
    hot = id;
    if (last) project(last);
  }
  // 键盘移出当前视野时只移动镜头，确认前保留原行程。
  pins.addEventListener('focusin', (event) => {
    const id = event.target.closest('button')?.dataset.destination,
      at = last?.[id];
    if (!at) return;
    if (Math.abs(at.x) > 0.9 || Math.abs(at.y) > 0.86) bringIntoView?.(id);
    highlight(id);
  });
  pins.addEventListener('focusout', () => highlight(null));
  // 保留调用方的镜头回调，标签层无需引用三维场景。
  return {
    project,
    highlight,
    // 姓名层只读这份投影，不能挪动可点击的地标。
    labelSpace: () => space,
    // 键盘聚焦的移动指令交由主画布处理。
    bindFocus: (fn) => {
      bringIntoView = fn;
    },
  };
}
