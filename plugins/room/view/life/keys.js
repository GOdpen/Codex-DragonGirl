import { smooth } from './movement.js';

// 尺寸为家具局部米制坐标。键行、指尖、椅架和屏幕共用同一组数据。
export const office = {
  seat: 0.186,
  roll: 0.136,
  center: -0.1,
  chair: 1.18,
  z: 0.704,
  layer: 0.704,
  cap: 0.054,
  drop: 0.008,
};
export const grand = { seat: 0.145, roll: 0.218, chair: 1.72, white: 0.8715, z: 1.179, drop: 0.0258 };
export const writing = {
  seat: 0.18,
  roll: 0.127,
  chair: 1.01,
  offset: 0.09,
  top: 0.886,
  book: { x: 0.065, y: 0.936, z: 0.331, tilt: 0.095, paper: 0.051 },
  tip: [0.013, -0.073, 0.108],
  lines: 5,
  samples: 84,
};
// 右页上从左到右留下长短不一的连笔，落在纸上的位置与绘制墨迹的采样完全相同。
export function scriptPoint(line, progress) {
  const x = 0.061 + progress * (0.139 + 0.013 * Math.sin(line * 1.8));
  const z =
    0.08 + line * 0.017 + 0.0041 * Math.sin(progress * 56 + line) + 0.0025 * Math.cos(progress * 85 + line);
  return { x, z };
}
// 换行时抬笔，沿实际纸张的中心缝和倾角把笔尖坐标换回坐姿的局部空间。
export function journalStroke(t) {
  const { book, tip, seat, chair, lines, offset, top, samples } = writing;
  const tick = t * 0.92,
    step = Math.floor(tick),
    row = step % lines,
    fraction = tick - step;
  const ink = smooth(fraction / 0.787),
    shift = smooth((fraction - 0.787) / 0.213);
  const a = scriptPoint(row, ink),
    b = scriptPoint((row + 1) % lines, 0);
  const x = a.x + (b.x - a.x) * shift,
    z = a.z + (b.z - a.z) * shift;
  const c = Math.cos(book.tilt),
    s = Math.sin(book.tilt);
  return {
    x: offset - book.x - x * c + book.paper * s - tip[0],
    y: (book.y + x * s + book.paper * c) * top - tip[1] + 0.026 * Math.sin(shift * Math.PI),
    z: chair - seat - book.z - z - tip[2],
    count: Math.floor(Math.min(step + ink, lines) * samples),
  };
}
export const interval = 0.181;
const firstBeat = 0.117;
const order = [
  [3, 1],
  [4, 2],
  [5, 1],
  [4, 1],
  [3, 2],
  [5, 2],
  [4, 2],
  [3, 1],
  [5, 1],
  [4, 2],
  [5, 2],
  [3, 1],
];

// 按键先触底再弹回，左右手交替击键；键盘、手掌和字符计数不会各走各的时间。
export function strokeCount(time) {
  return Math.max(0, Math.floor((time - firstBeat) / interval + 1e-9) + 1);
}
// 办公椅随落座滑动，键盘先向外抽出，越过桌沿后再降低到肘部高度。
export function workspace(phase) {
  const seated = smooth((phase - 0.493) / 0.384);
  const pull = smooth((phase - 0.448) / 0.273);
  const drop = smooth((phase - 0.72) / 0.129);
  return { seated, z: 0.239 + (office.z - 0.239) * pull, y: 0.841 + (office.layer - 0.841) * drop };
}
// 键盘以办公椅的横向中心为基准，空格只占一条长键的位置。
export function keyboardKey(column, row) {
  return { x: (column - 6.5) * 0.0305 - 0.028, z: (row - 1.5) * 0.032, id: row * 14 + column };
}
// 钢琴各键的坐标也用于琴键支点，不生成音频。
export function pianoKey(column) {
  return { x: (column - 25.5) * 0.032, z: 0, id: column };
}
// 循环中相邻两次落指之间留出平滑换键时间。前一个按键抬起后才开始横移。
export function keystroke(sign, time, piano = false) {
  const rate = piano ? 0.245 : interval;
  const beat = (time - firstBeat) / rate;
  const fraction = (beat - (sign < 0 ? 1 : 0)) * 0.5;
  const i = Math.floor(fraction),
    phase = fraction - i;
  const tap = Math.min(phase, 1 - phase);
  const slide = smooth((phase - 0.18) / 0.64);
  const down = 1 - smooth(tap / 0.171);
  const lift = (piano ? 0.039 : 0.042) * smooth((tap - 0.05) / 0.363);
  // 左手对应角色局部正 X 和桌面负 X，右手相反。
  function key(n) {
    const k = (n + 120 + (sign < 0 ? 3 : 0)) % order.length;
    if (piano) {
      const button = [22, 21, 23, 24, 22, 21, 22, 23, 21, 22, 24, 23][k];
      return pianoKey(sign > 0 ? button : 51 - button);
    }
    const [col, row] = order[k];
    return keyboardKey(sign > 0 ? col : 15 - col, row);
  }
  const a = key(i),
    b = key(i + 1);
  return {
    id: phase < 0.5 ? a.id : b.id,
    x: a.x + (b.x - a.x) * slide,
    z: a.z + (b.z - a.z) * slide,
    down,
    lift,
  };
}
// 写代码、浏览周记、观看短片连续转换，滑动鼠标同时带动右手和屏幕指针。
export function computerHands(t) {
  const time = t % 21;
  const look = smooth((time - 6.526) / 0.788);
  const video = smooth((time - 13.52) / 0.824) * (1 - smooth((time - 20.189) / 0.793));
  const mouse = look * (1 - smooth((time - 13.603) / 0.603));
  return {
    left: keystroke(1, Math.min(time, 6.754)),
    right: keystroke(-1, Math.min(time, 6.754)),
    tap: 1 - look,
    mouse,
    video,
    mx: 0.237 + 0.012 * Math.sin(time * 2.138) * mouse,
    mz: 0.029 + 0.012 * Math.cos(time * 1.994) * mouse,
  };
}
// 指腹从抬起到键面，再随键程下沉，手指真正按到相应键帽。
export function keyContact(sign, time, piano = false) {
  if (piano) {
    const hit = keystroke(sign, time, true);
    return {
      x: -hit.x,
      y: grand.white + hit.lift - grand.drop * hit.down,
      z: grand.chair - grand.seat - grand.roll - grand.z,
    };
  }
  const { left, right, tap, mouse, mx, mz, video } = computerHands(time);
  const hit = sign > 0 ? left : right;
  const reach = sign < 0 ? mouse : 0;
  const z = office.chair - office.roll - office.seat - office.z;
  const lift = hit.lift * tap + (0.014 + 0.009 * Math.cos(time * 2.7)) * (1 - tap);
  return {
    x: -hit.x * (1 - reach) - (mx - 0.02) * reach,
    y:
      office.layer +
      office.cap +
      lift -
      office.drop * hit.down * tap +
      0.077 * reach * (1 - reach) +
      0.018 * video,
    z: z - hit.z * (1 - reach) - mz * reach,
  };
}
