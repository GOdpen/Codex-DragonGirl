import { detectComposerAnchor, expiredComposerAnchor, normalizedComposerAnchor } from '../shared/composer-anchor.js';
import { COMPOSER_ANCHOR_GRACE, COMPOSER_LEFT_SHIFT, COMPOSER_UP_SHIFT, COMPOSER_RETRY_DELAYS, COMPOSER_STABLE_MS } from '../shared/composer-placement.js';

const bridge = window.composerUsage;
const metrics = document.getElementById('metrics');
const label = document.getElementById('metrics-label');
const displayCanvas = document.getElementById('metrics-canvas');
const display = displayCanvas.getContext('2d');
const video = document.createElement('video');
video.muted = true;
video.playsInline = true;
const canvas = document.createElement('canvas');
const graphics = canvas.getContext('2d', { willReadFrequently: true });
const labelMask = document.createElement('canvas');
const maskGraphics = labelMask.getContext('2d', { willReadFrequently: true });
let capture = null, timer = null, retry = null, serial = 0, previous = null, previousAt = 0;
let requested = null, opening = false, trackEvents;
let imageSize = '', content = null, lastMeasurement = '', paintedDpr = 0;

// 窗口切换或关闭立即释放指定窗口的视频流，无截图文件或跨窗口采集。
function stopCapture() {
  clearInterval(timer);
  clearTimeout(retry);
  timer = retry = null;
  trackEvents?.abort();
  trackEvents = null;
  capture?.getTracks().forEach(track => track.stop());
  capture = null;
  video.srcObject = null;
  // 离开会话时释放上次捕获的像素，窗口复用时再按新视频尺寸分配。
  canvas.width = labelMask.width = 0;
  previous = null;
  previousAt = 0;
  imageSize = '';
}

// 只回传归一化几何、缩放比例和底色，视频画面与对话内容始终留在本地渲染器内存。
function sendAnchor(target, anchor, paused = false) {
  bridge.anchor({ generation: target.generation, anchor, paused });
}

// 将当前已经绘制的透明字形换算成视频像素，用来识别捕获画面中自己的悬浮文字。
function capturedLabel() {
  if (!previous?.microphone || !content?.captureRatio || metrics.style.visibility !== 'visible') return null;
  const ratio = content.captureRatio;
  const width = Math.round(displayCanvas.clientWidth * ratio), height = Math.round(displayCanvas.clientHeight * ratio);
  if (width < 1 || height < 1) return null;
  if (labelMask.width !== width) labelMask.width = width;
  if (labelMask.height !== height) labelMask.height = height;
  maskGraphics.clearRect(0, 0, width, height);
  maskGraphics.drawImage(displayCanvas, 0, 0, width, height);
  const x = Math.round(previous.right - COMPOSER_LEFT_SHIFT * previous.scale - width);
  const y = Math.round(previous.y - COMPOSER_UP_SHIFT * previous.scale - height / 2);
  return { x, y, width, height, data: maskGraphics.getImageData(0, 0, width, height).data };
}

// 从指定宿主的视频帧截取底部窄条，检查圆环实际位置与明暗颜色。
function analyze(target) {
  if (!capture || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) { sendAnchor(target, null); return; }
  try {
    if (paintedDpr !== window.devicePixelRatio) fitMetrics();
    const width = video.videoWidth, height = video.videoHeight;
    if (!width || !height) return;
    const band = Math.min(height, Math.max(180, Math.round(height * 0.23)));
    const size = `${width}:${height}`;
    if (imageSize !== size) { previous = null; previousAt = 0; imageSize = size; }
    // 超时先丢弃可见位置，仅在同一尺寸的采样中保留分栏排除信息。
    if (Date.now() - previousAt > COMPOSER_ANCHOR_GRACE) previous = expiredComposerAnchor(previous);
    if (canvas.width !== width || canvas.height !== band) { canvas.width = width; canvas.height = band; }
    graphics.drawImage(video, 0, height - band, width, band, 0, 0, width, band);
    const found = detectComposerAnchor(graphics.getImageData(0, 0, width, band), previous, capturedLabel());
    if (found && !found.obscured) { previous = found; previousAt = Date.now(); }
    sendAnchor(target, normalizedComposerAnchor(found, width, height, band));
  } catch {
    // 重排期间的一次失败交给主进程的短时容错处理，下一帧继续沿已确认位置查找。
    sendAnchor(target, null);
  }
}

// 正在打开的 getUserMedia 无法取消，连续切换时只保留最后一个目标，迟到的流立即释放。
function setTarget(target) {
  if (target && target.generation === requested?.generation) return;
  requested = target;
  serial++;
  stopCapture();
  if (target && !opening) void startCapture(target);
}

// 视频播放失败与轨道结束共用一次退避，重复失败后等用户重新打开对话或切换开关。
async function startCapture(target, failures = 0) {
  const current = ++serial;
  let started;
  // 先撤销本次尝试，再清理轨道，避免 ended 和 play 拒绝同时安排重试。
  function failed() {
    if (current !== serial) return;
    serial++;
    stopCapture();
    if (started !== undefined && Date.now() - started >= COMPOSER_STABLE_MS) failures = 0;
    const delay = COMPOSER_RETRY_DELAYS[failures];
    sendAnchor(target, null, delay === undefined);
    if (delay !== undefined) retry = setTimeout(() => void startCapture(target, failures + 1), delay);
  }
  let stream;
  opening = true;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { cursor: 'never', mandatory: {
      chromeMediaSource: 'desktop', chromeMediaSourceId: target.sourceId,
      maxWidth: target.width, maxHeight: target.height, maxFrameRate: 3,
    } } });
  } catch { /* 窗口已切换时忽略旧请求的错误，其余失败统一退避。 */ }
  opening = false;
  if (current !== serial) {
    stream?.getTracks().forEach(track => track.stop());
    if (requested) void startCapture(requested);
    return;
  }
  if (!stream) { failed(); return; }
  try {
    capture = stream;
    trackEvents = new AbortController();
    const tracks = stream.getVideoTracks();
    if (!tracks.length || tracks.some(track => track.readyState === 'ended')) { failed(); return; }
    for (const track of tracks) track.addEventListener('ended', failed, { once: true, signal: trackEvents.signal });
    video.srcObject = stream;
    await video.play();
    if (current !== serial) return;
    started = Date.now();
    analyze(target);
    timer = setInterval(() => analyze(target), 500);
  } catch { failed(); }
}

// 测量实际字形外接框，同时考虑末尾字形可能超出文本的常规前进宽度。
function measureText(size, padding) {
  const font = `400 ${size}px ${getComputedStyle(metrics).fontFamily}`;
  display.font = font;
  display.textAlign = 'left';
  display.textBaseline = 'alphabetic';
  const glyphs = display.measureText(content.text);
  const left = Math.max(0, glyphs.actualBoundingBoxLeft);
  const right = Math.max(glyphs.width, glyphs.actualBoundingBoxRight);
  return { font, glyphs, right, width: left + right + padding * 2 };
}

// 画布以实际像素字形为中心对齐模型文字，并在左右两边留足抗锯齿和末尾符号的边距。
function fitMetrics() {
  if (!content?.text) { metrics.style.visibility = 'hidden'; return; }
  const width = document.documentElement.clientWidth, height = document.documentElement.clientHeight;
  if (!width || !height) return;
  const padding = Math.max(3, Math.ceil(3.5 * content.scale));
  const ideal = 12 * content.scale;
  let measured = measureText(ideal, padding);
  const preferred = Math.ceil(measured.width + 1);
  if (measured.width > width) {
    const size = Math.max(9 * content.scale, ideal * Math.max(0, width - padding * 2) / (measured.width - padding * 2));
    measured = measureText(size, padding);
  }
  const { glyphs } = measured;
  const fits = measured.width <= width && glyphs.actualBoundingBoxAscent + glyphs.actualBoundingBoxDescent + 2 <= height;
  // 先完成新的测量，再一次性绘制。调整窗口宽度期间保留已经绘制的文字，避免频繁清空画布。
  if (fits) {
    paintedDpr = window.devicePixelRatio || 1;
    const pixelWidth = Math.ceil(width * paintedDpr), pixelHeight = Math.ceil(height * paintedDpr);
    if (displayCanvas.width !== pixelWidth || displayCanvas.height !== pixelHeight) {
      displayCanvas.width = pixelWidth; displayCanvas.height = pixelHeight;
    }
    display.setTransform(pixelWidth / width, 0, 0, pixelHeight / height, 0, 0);
    display.font = measured.font;
    display.textAlign = 'left';
    display.textBaseline = 'alphabetic';
    display.clearRect(0, 0, width, height);
    display.fillStyle = content.dark ? '#bdbdc4' : '#67676d';
    const offset = Number.isFinite(content.centerOffset) ? content.centerOffset : 0;
    const baseline = height / 2 + offset + (glyphs.actualBoundingBoxAscent - glyphs.actualBoundingBoxDescent) / 2;
    display.fillText(content.text, width - padding - measured.right, baseline);
    metrics.style.visibility = 'visible';
  }
  // 主进程按文字真实宽度收紧透明窗，鼠标经过旁边无关区域不会影响其遮挡判断。
  const measurement = { revision: content.revision, width: preferred, fits, viewportWidth: width, viewportHeight: height };
  const key = JSON.stringify(measurement);
  if (key !== lastMeasurement) { lastMeasurement = key; bridge.measured(measurement); }
}

// 数值和语言由主进程格式化，主题匹配当前输入工具栏的实际颜色。
bridge.onContent(value => {
  content = value;
  label.textContent = content?.text || '';
  fitMetrics();
});
bridge.onTarget(setTarget);
window.addEventListener('resize', fitMetrics);
window.addEventListener('unload', () => setTarget(null));
