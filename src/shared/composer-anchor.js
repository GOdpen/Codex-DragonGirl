// 输入栏的麦克风轮廓用于粗定位，再用左侧的进度圆环及模型文字间距验证。
const MIC = [
  '                 ', '                 ', '                 ',
  '      *##:       ', '     :*.:**      ', '     #.  .#.     ',
  '    .#    #.     ', '    .#    #.     ', '    .#    #.     ',
  '    .#.   #.     ', '     #:  :# .    ', '  .#..####. #:   ',
  '   :*  :.  *:    ', '    *#:..***     ', '     ::##*.      ',
  '       ::        ', '       ::        ', '                 ', '                 ',
];
const STRENGTH = ' .:+*#@';
const samples = MIC.flatMap((row, y) => Array.from(row, (mark, x) => ({ x: x - 8, y: y - 9, value: STRENGTH.indexOf(mark) })));
const mean = samples.reduce((sum, point) => sum + point.value, 0) / samples.length;
for (const point of samples) point.value -= mean;
const templateEnergy = samples.reduce((sum, point) => sum + point.value ** 2, 0);
const SCALES = [1, 0.9, 1.1, 0.8, 1.25, 0.7, 1.4, 1.6, 1.8, 2, 2.25, 2.5, 0.85, 0.75, 0.65, 0.6, 0.95, 1.15, 2.8, 3];
// 发送按钮中心相对麦克风的最远距离，同时用于区分左右工具栏。
const MAX_ACTION_OFFSET = 48;

// 转成亮度后只分析输入栏形状，明暗主题的反相图案使用同一个检测模板。
function luminance({ data, width, height }) {
  const pixels = new Uint8Array(width * height);
  for (let i = 0, j = 0; i < pixels.length; i++, j += 4)
    pixels[i] = (data[j] * 54 + data[j + 1] * 183 + data[j + 2] * 19) >> 8;
  return pixels;
}

// 形状判断统一使用窗口图像坐标，后续由调用端换算屏幕逻辑坐标。
function pixel(image, x, y) {
  x = Math.round(x); y = Math.round(y);
  return x >= 0 && x < image.width && y >= 0 && y < image.height ? image.pixels[y * image.width + x] : -1000;
}

// 先检查麦克风上方和底座的笔画，排除大部分空白，再进行归一化模板匹配。
function microphoneAt(image, x, y, scale) {
  const background = pixel(image, x + 8 * scale, y - 7 * scale);
  if (Math.max(Math.abs(pixel(image, x, y - 6 * scale) - background), Math.abs(pixel(image, x, y - 7 * scale) - background)) < 34
    || Math.max(Math.abs(pixel(image, x, y + 4 * scale) - background), Math.abs(pixel(image, x, y + 5 * scale) - background)) < 24
    || Math.abs(pixel(image, x, y - 1 * scale) - background) > 42) return null;
  let sum = 0, squares = 0, cross = 0;
  for (const point of samples) {
    const value = pixel(image, x + point.x * scale, y + point.y * scale);
    if (value < 0) return null;
    sum += value; squares += value * value; cross += value * point.value;
  }
  const energy = squares - sum * sum / samples.length;
  if (energy <= 0) return null;
  const score = Math.abs(cross) / Math.sqrt(energy * templateEnergy);
  // 缩小时几何笔画可能只占一个抗锯齿像素，后续圆环与文字仍会独立核验。
  const minimum = scale < 0.8 ? 0.59 : 0.64;
  return score >= minimum ? { x, y, scale, score, background } : null;
}

// 在窄条中计算指定范围的笔画强度，用于确认圆环旁的留白和模型文字。
function inkCount(image, x1, x2, y, halfHeight, background, threshold) {
  let count = 0;
  for (let x = Math.max(0, Math.ceil(x1)); x <= Math.min(image.width - 1, Math.floor(x2)); x++)
    for (let row = Math.max(0, Math.ceil(y - halfHeight)); row <= Math.min(image.height - 1, Math.floor(y + halfHeight)); row++)
      if (Math.abs(pixel(image, x, row) - background) > threshold) count++;
  return count;
}

// 模型名与麦克风之间必须是同一段连续文字；问答面板和侧栏的独立圆环不能跨过大片空白成为锚点。
function modelBetween(image, x, y, microphone) {
  const { scale, background } = microphone;
  const end = Math.floor(microphone.x - 9 * scale);
  let first = null, last = null, columns = 0;
  for (let column = Math.ceil(x + 15 * scale); column <= end; column++) {
    if (inkCount(image, column, column, y, 7 * scale, background, 35) < Math.max(1, Math.round(scale / 2))) continue;
    if (last !== null && column - last > 42 * scale) return false;
    first ??= column;
    last = column;
    columns++;
  }
  return first !== null && first - x <= 39 * scale && microphone.x - last <= 52 * scale && columns >= 7 * scale;
}

// 圆环亮度会随上下文占用变化，识别其完整细环、空心和两侧间距即可定位。
function ringAt(image, x, y, microphone) {
  const { scale, background } = microphone;
  if (Math.abs(pixel(image, x, y) - background) > 15) return null;
  let hits = 0, outside = 0, contrast = 0;
  for (let i = 0; i < 16; i++) {
    const angle = i * Math.PI / 8, dx = Math.cos(angle) * scale, dy = Math.sin(angle) * scale;
    const strength = Math.max(...[4.6, 5.4, 6.1].map(radius => Math.abs(pixel(image, x + dx * radius, y + dy * radius) - background)));
    if (strength >= 6) hits++;
    contrast += Math.min(35, strength);
    if (Math.abs(pixel(image, x + dx * 8, y + dy * 8) - background) > 17) outside++;
    if (Math.abs(pixel(image, x + dx * 2.1, y + dy * 2.1) - background) > 20) return null;
  }
  if (hits < 12 || contrast < 120 || outside > 3) return null;
  const allowance = Math.max(1, Math.round(scale * scale * 2));
  if (inkCount(image, x - 11 * scale, x - 8 * scale, y, 5 * scale, background, 20) > allowance
    || inkCount(image, x + 8 * scale, x + 13 * scale, y, 5 * scale, background, 20) > allowance) return null;
  if (!modelBetween(image, x, y, microphone)) return null;
  return { x, y, score: contrast + hits * 8 - outside * 12 };
}

// 只沿指定麦克风所在的工具栏查找圆环，在给定区间内选择轮廓最清晰的位置。
function strongestRing(image, microphone, left, right) {
  const { y, scale } = microphone;
  let best = null;
  for (let column = Math.floor(right); column >= left; column--) {
    for (let row = Math.round(y - 2 * scale); row <= y + 2 * scale; row++) {
      const ring = ringAt(image, column, row, microphone);
      if (ring && (!best || ring.score > best.score)) best = ring;
    }
  }
  return best;
}

// 两栏分别优先复核上次圆环附近的像素，稳定帧无需为每栏扫描所有模型名长度。
function locateRing(image, microphone, previous) {
  const { x, scale } = microphone;
  const left = Math.max(9 * scale, x - 520 * scale), right = Math.round(x - 36 * scale);
  const prior = sameMicrophone(previous, microphone) ? previous
    : previous?.split?.sides.find(anchor => sameMicrophone(anchor, microphone));
  if (prior) {
    const expected = prior.right + 11 * prior.microphone.scale;
    const near = strongestRing(image, microphone, Math.max(left, expected - 6 * scale), Math.min(right, expected + 6 * scale));
    if (near) return near;
  }
  return strongestRing(image, microphone, left, right);
}

// 直接测量模型名的可见文字高度，用字形中心对齐文字而不是用圆环的外框中心猜测。
function modelTextCenter(image, ring, microphone) {
  const { scale, background } = microphone;
  const left = Math.ceil(ring.x + 15 * scale), right = Math.floor(microphone.x - 9 * scale);
  const minimum = Math.max(2, Math.min(8, Math.round((right - left) * 0.018)));
  let top = null, bottom = null;
  for (let y = Math.max(0, Math.floor(ring.y - 10 * scale)); y <= Math.min(image.height - 1, Math.ceil(ring.y + 10 * scale)); y++) {
    if (inkCount(image, left, right, y, 0, background, 35) < minimum) continue;
    top ??= y;
    bottom = y;
  }
  if (top != null && bottom - top + 1 >= 4 * scale && bottom - top + 1 <= 18 * scale)
    return (top + bottom + 1) / 2;
  return ring.y;
}

// 低分辨率下麦克风可能变成几条细笔画，右侧圆形发送/语音按钮提供额外的工具栏证据。
function hasActionButton(image, microphone) {
  const { x, y, scale, background } = microphone;
  for (let center = Math.round(x + 25 * scale); center <= x + MAX_ACTION_OFFSET * scale; center++) {
    for (let row = Math.round(y - 2 * scale); row <= y + 2 * scale; row++) {
      let inside = 0, outside = 0;
      for (let i = 0; i < 12; i++) {
        const angle = i * Math.PI / 6, dx = Math.cos(angle) * scale, dy = Math.sin(angle) * scale;
        if (Math.abs(pixel(image, center + dx * 9, row + dy * 9) - background) > 12) inside++;
        if (Math.abs(pixel(image, center + dx * 17, row + dy * 17) - background) > 20) outside++;
      }
      if (inside >= 9 && outside <= 4) return true;
    }
  }
  return false;
}

// 麦克风位置与上次匹配时才允许复用证据，防止问答框上的编辑图标被当作新工具栏。
function sameMicrophone(previous, microphone) {
  const prior = previous?.microphone;
  return prior && Math.abs(prior.x - microphone.x) <= 5 * microphone.scale
    && Math.abs(prior.y - microphone.y) <= 5 * microphone.scale && Math.abs(prior.scale - microphone.scale) <= 0.12;
}

// 只有旧圆环确实还有部分笔画，并且模型文字仍在原处，才能将本帧认作暂时遮挡。
function partiallyVisibleRing(image, previous, microphone) {
  const x = previous.right + 11 * previous.scale, y = microphone.y;
  let hits = 0;
  for (let i = 0; i < 16; i++) {
    const angle = i * Math.PI / 8;
    if (Math.abs(pixel(image, x + Math.cos(angle) * 5.5 * microphone.scale,
      y + Math.sin(angle) * 5.5 * microphone.scale) - microphone.background) >= 6) hits++;
  }
  return hits >= 5 && modelBetween(image, x, y, microphone);
}

// 从圆环左侧往前找实际的空白区，保留其他工具栏控件所需的间距。
function availableSpace(image, ring, microphone) {
  const { scale, background } = microphone;
  // 窗口内侧另外保留文字绘制边距，让最后一个字符完整显示。
  const right = Math.floor(ring.x - 11 * scale);
  if (right <= 1) return null;
  let left = Math.max(0, Math.floor(right - 440 * scale));
  for (let x = right - 2; x > left; x--) {
    if (inkCount(image, x, x, ring.y, 7 * scale, background, 22) >= Math.max(1, Math.round(scale))) {
      left = Math.ceil(x + 9 * scale);
      break;
    }
  }
  // 即使指针或新工具临时缩小了空白区，也保留已验证的圆环位置供悬浮窗判断。
  left = Math.max(0, Math.min(left, right - 1));
  return { left, right, y: modelTextCenter(image, ring, microphone), scale, dark: background < 128, microphone };
}

// 记录少量不同位置的高分候选，避免同一个图标相邻的像素占满候选列表。
function addCandidate(candidates, match) {
  const same = candidates.findIndex(item => Math.abs(item.x - match.x) <= 4 && Math.abs(item.y - match.y) <= 4);
  if (same >= 0) {
    if (candidates[same].score >= match.score) return;
    candidates.splice(same, 1);
  }
  candidates.push(match);
  candidates.sort((a, b) => b.score - a.score);
  if (candidates.length > 6) candidates.pop();
}

// 分栏只保留控件位置，不串联历史帧、画面或文字。
function toolbarPosition({ microphone, right }) {
  const { x, y, scale } = microphone;
  return { microphone: { x, y, scale }, right };
}

// 超时后丢弃可见位置。保留的分栏几何只用于排除侧栏，不能用于显示或悬停续期。
export function expiredComposerAnchor(previous) {
  return previous?.split ? { split: previous.split } : null;
}

// 麦克风或发送按钮被遮挡时，在旧主栏附近重新核验另外一个控件、圆环和模型文字。
function primaryStillVisible(image, position) {
  const { x, y, scale } = position.microphone;
  const microphone = { x, y, scale, background: pixel(image, x + 8 * scale, y - 7 * scale) };
  if (!microphoneAt(image, x, y, scale) && !hasActionButton(image, microphone)) return false;
  const expected = position.right + 11 * scale;
  return !!strongestRing(image, microphone, expected - 6 * scale, expected + 6 * scale);
}

// 主对话位于子代理左边，只有圆环在最左侧发送按钮之前的工具栏才可能是主栏。
function primaryComposer(image, anchors, actionLimit, previous) {
  anchors.sort((a, b) => b.microphone.score - a.microphone.score);
  const main = anchors.find(anchor => anchor.right <= actionLimit);
  if (!main) return null;
  const split = previous?.split;
  const side = split?.sides.find(item => sameMicrophone(item, main.microphone));
  if (side) {
    // 子代理换模型时圆环会移动，不能据此改认成主栏。明确处在另一个位置的原单栏优先。
    if (split.single && !sameMicrophone(split.single, main.microphone)) return null;
    if (primaryStillVisible(image, split.main)) return null;
    // 右栏恰好占据原单栏时，优先接受可区分的原圆环。完全重合时等遮挡宽限结束再识别。
    const restored = split.single && Math.abs(split.single.right - main.right) <= 6 * main.scale
      && Math.abs(side.right - main.right) > 6 * main.scale;
    if (previous.microphone && !restored) return null;
  }

  // 同一控件可能在多个比例下命中。保留每个独立右栏的最佳结果，侧栏短暂加载时沿用已知分栏。
  const sides = [];
  for (const anchor of anchors) {
    if (anchor.right > actionLimit && !sides.some(side => sameMicrophone(side, anchor.microphone)))
      sides.push(toolbarPosition(anchor));
  }
  if (sides.length) {
    const single = split ? split.single
      : previous?.microphone && !sameMicrophone(previous, main.microphone) ? toolbarPosition(previous) : null;
    main.split = { single, main: toolbarPosition(main), sides };
  } else if (split && sameMicrophone(previous, main.microphone)) main.split = split;
  return main;
}

// 部分窗口捕获方式还会包含鼠标穿透的悬浮窗。只在捕获的形状和自己绘制的字形吻合时忽略这些像素。
function removeCapturedLabel(image, previous, overlay) {
  if (!previous?.microphone || !overlay || overlay.data.length !== overlay.width * overlay.height * 4) return;
  const { x, y, width, height, data } = overlay;
  const background = previous.microphone.background, foreground = previous.dark ? 189 : 104;
  const stride = Math.max(1, Math.round(previous.scale));
  const ink = [], blank = [];
  for (let row = 0; row < height; row += stride) for (let column = 0; column < width; column += stride) {
    const alpha = data[(row * width + column) * 4 + 3];
    if (alpha >= 160) ink.push([column, row, background + (foreground - background) * alpha / 255]);
    else if (alpha < 8) blank.push([column, row]);
  }
  if (ink.length < 15 || blank.length < 15) return;
  const limit = Math.max(2, Math.round(previous.scale * 2));
  let best = null;
  for (let dy = -limit; dy <= limit; dy++) for (let dx = -limit; dx <= limit; dx++) {
    let matches = 0, empty = 0;
    for (const [column, row, expected] of ink)
      if (Math.abs(pixel(image, x + dx + column, y + dy + row) - expected) <= 42) matches++;
    if (matches < ink.length * 0.7) continue;
    for (const [column, row] of blank)
      if (Math.abs(pixel(image, x + dx + column, y + dy + row) - background) < 28) empty++;
    if (empty < blank.length * 0.85) continue;
    const score = matches / ink.length + empty / blank.length;
    if (!best || score > best.score) best = { dx, dy, score };
  }
  if (!best) return;
  for (let row = 0; row < height; row++) for (let column = 0; column < width; column++) {
    if (data[(row * width + column) * 4 + 3] < 8) continue;
    // 只清理检测画面中的匹配字形及抗锯齿边缘，不修改宿主画面或排除其他控件。
    const left = x + best.dx + column, top = y + best.dy + row;
    for (let py = top - 1; py <= top + 1; py++) for (let px = left - 1; px <= left + 1; px++) {
      if (px >= 0 && px < image.width && py >= 0 && py < image.height) image.pixels[py * image.width + px] = background;
    }
  }
}

// 视频和 Windows 原生窄条都以完整窗口为基准，传给主进程的结果不含像素。
export function normalizedComposerAnchor(found, width, height, band) {
  return found ? { left: found.left / width, right: found.right / width,
    y: (height - band + found.y) / height, scale: found.scale, dark: found.dark, width, height, obscured: !!found.obscured } : null;
}

// 视频帧提供 RGBA，Windows 兼容采样直接提供同一权重的灰度窄条。
export function detectComposerAnchor(frame, previous = null, overlay = null) {
  const { width, height, data, pixels } = frame;
  if (width < 240 || height < 40 || (pixels ? pixels.length !== width * height : data?.length !== width * height * 4)) return null;
  const image = { width, height, pixels: pixels || luminance(frame) };
  removeCapturedLabel(image, previous, overlay);
  // 子代理展开时可能恰好占据旧麦克风的位置。先用上次的比例检查整条工具栏，不能只看旧坐标。
  const scales = previous?.scale ? [...new Set([previous.scale, ...SCALES])] : SCALES;
  const anchors = [];
  let obscured = null, actionLimit = Infinity;
  for (const scale of scales) {
    const candidates = [];
    const firstY = Math.max(Math.ceil(10 * scale), Math.floor(height - 105 * scale));
    const lastY = Math.min(height - Math.ceil(11 * scale), Math.floor(height - 10 * scale));
    // 超宽屏拖窄主对话后，主栏也可能完全落在窗口左侧四分之一内。
    const firstX = Math.ceil(10 * scale);
    const lastX = width - Math.ceil(10 * scale);
    for (let y = firstY; y <= lastY; y++)
      for (let x = firstX; x <= lastX; x++) {
        const match = microphoneAt(image, x, y, scale);
        if (match) addCandidate(candidates, match);
      }
    for (const microphone of candidates) {
      const tracked = sameMicrophone(previous, microphone);
      const action = hasActionButton(image, microphone);
      if (!action && !(tracked && microphone.score >= 0.82)) continue;
      const ring = locateRing(image, microphone, previous);
      // 发送按钮或已跟踪的圆环仍能界定主栏。只有麦克风时不参与分栏，缺少圆环时不更新位置。
      if (action || ring) actionLimit = Math.min(actionLimit, microphone.x + MAX_ACTION_OFFSET * scale);
      if (ring) {
        const found = availableSpace(image, ring, microphone);
        if (found) anchors.push(found);
      } else if (tracked && action && partiallyVisibleRing(image, previous, microphone)) {
        // 保留原来的悬停容错，遮挡不能让主栏跳到子代理，也不能无限延长普通漏帧。
        obscured = { ...previous, microphone, obscured: true };
      }
    }
    // 同一比例的各栏都已检查，稳定帧只需扫描一个比例。
    if (anchors.some(anchor => anchor.right <= actionLimit &&
      (sameMicrophone(previous, anchor.microphone) || anchor.microphone.score >= 0.94))) break;
  }
  // 旧位置若已落在新主栏右侧，悬停容错也不能把它继续当作主栏。
  return primaryComposer(image, anchors, actionLimit, previous) || (obscured?.right <= actionLimit ? obscured : null);
}
