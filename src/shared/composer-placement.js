// 留出圆环前的呼吸空间，并补偿真实模型文字与悬浮字形的视觉高度差。
export const COMPOSER_LEFT_SHIFT = 6;
export const COMPOSER_UP_SHIFT = 2;
export const COMPOSER_ANCHOR_GRACE = 2200;
// 短命视频轨道和无响应的采样进程共用有限重试预算，稳定工作十秒后才恢复额度。
export const COMPOSER_RETRY_DELAYS = [2000, 4000, 8000, 16000, 32000];
export const COMPOSER_STABLE_MS = 10000;

// 将视频帧中的归一化锚点转换为宿主实际逻辑坐标，Windows 跨 DPI 时以锚点所在屏幕为准。
export function composerPlacement(frame, anchor, screen, preferredWidth = null) {
  const physical = frame.physicalBounds;
  const source = physical || frame;
  const aspect = (anchor.width / anchor.height) / (source.width / source.height);
  // 宿主正在改变尺寸时，旧视频帧的长宽比例无法可靠定位输入栏。
  if (!Number.isFinite(aspect) || Math.abs(aspect - 1) > 0.09) return null;
  const raw = { x: source.x + source.width * anchor.right, y: source.y + source.height * anchor.y };
  const point = physical ? screen.screenToDipPoint({ x: Math.round(raw.x), y: Math.round(raw.y) }) : raw;
  const dpi = physical ? screen.getDisplayNearestPoint(point).scaleFactor : 1;
  const scale = anchor.scale * source.width / anchor.width / dpi;
  const right = point.x - COMPOSER_LEFT_SHIFT * scale;
  const center = point.y - COMPOSER_UP_SHIFT * scale;
  const available = (anchor.right - anchor.left) * source.width / dpi - COMPOSER_LEFT_SHIFT * scale;
  const desired = Number.isFinite(preferredWidth) && preferredWidth > 0 ? Math.max(65 * scale, preferredWidth) : Infinity;
  const width = Math.floor(Math.min(available, 440 * scale, desired));
  const height = Math.ceil(24 * scale + 4);
  if (!Number.isFinite(scale) || scale < 0.45 || scale > 3.5 || width < 65 * scale || height < 1) return null;
  const bounds = { x: Math.round(right - width), y: Math.round(center - height / 2), width, height };
  return { scale, bounds, centerOffset: center - (bounds.y + height / 2) };
}

// Windows 会把很小的透明工具窗撑到系统最小尺寸。保留实际尺寸并按字形中心、圆环右边距重新对齐。
export function placeComposerWindow(window, placement, previous) {
  const requested = placement.bounds;
  const before = window.getBounds();
  const right = requested.x + requested.width;
  const center = requested.y + requested.height / 2 + placement.centerOffset;
  // 只有目标尺寸和已接受尺寸都没有变化时才复用上次的结果，避免每帧向系统请求同一个无效尺寸。
  const sameSize = (a, b) => a.width === b.width && a.height === b.height;
  const reuse = previous && sameSize(previous.requested, requested) && sameSize(previous.bounds, before);
  const align = ({ width, height }) => ({ x: right - width, y: Math.round(center - height / 2), width, height });
  const target = align(reuse ? before : requested);
  let bounds = before;
  if (!sameSize(before, target) || before.x !== target.x || before.y !== target.y) {
    window.setBounds(target);
    bounds = window.getBounds();
    // 读回系统实际接受的尺寸，第一次遇到限制时立即纠正位置，不等下一帧。
    if (!sameSize(bounds, target)) {
      const aligned = align(bounds);
      if (bounds.x !== aligned.x || bounds.y !== aligned.y) {
        window.setBounds(aligned);
        bounds = window.getBounds();
      }
    }
  }
  // 仅真实的视口变化会触发渲染器重新测量，重复请求相同尺寸不能清除已有测量结果。
  return { requested, bounds, resized: !sameSize(before, bounds), centerOffset: center - (bounds.y + bounds.height / 2) };
}

// 视频切换分辨率时把旧比例折算到新帧，实际位置相同的工具栏仍可互相确认。
export function nearComposerAnchor(previous, candidate, distance = 2.5) {
  if (!previous || !candidate) return false;
  const scale = previous.scale * candidate.width / previous.width;
  const tolerance = Math.max(scale, candidate.scale) * distance;
  return Math.abs(previous.right - candidate.right) * candidate.width <= tolerance
    && Math.abs(previous.y - candidate.y) * candidate.height <= tolerance
    && Math.abs(scale - candidate.scale) <= Math.max(0.12, Math.max(scale, candidate.scale) * .1);
}

// 在同一宿主中容忍短暂漏帧，保持已确认的锚点并吸收细小抖动。持续失去定位时仍会收起。
export function stabilizeComposerAnchor(previous, candidate, hovering, lastConfirmedAt, now = Date.now()) {
  if (!candidate || candidate.obscured) {
    const retain = previous && lastConfirmedAt > 0 && (now - lastConfirmedAt <= COMPOSER_ANCHOR_GRACE || candidate?.obscured && hovering);
    return retain ? previous : null;
  }
  // 新帧必须使用自身的像素比例和可用宽度，不能继承另一分辨率的字号。
  if (!nearComposerAnchor(previous, candidate, hovering ? 4 : 2.5)
    || previous.width !== candidate.width || previous.height !== candidate.height) return candidate;
  const tolerance = Math.max(previous.scale, candidate.scale) * 3;
  const left = hovering ? Math.min(previous.left, candidate.left)
    : Math.abs(previous.left - candidate.left) * candidate.width <= tolerance ? previous.left : candidate.left;
  return { ...candidate, left: Math.min(left, previous.right - 1 / candidate.width), right: previous.right, y: previous.y, scale: previous.scale };
}
