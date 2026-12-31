import { strokeCount, computerHands } from './keys.js';
import * as T from '../vendor/three.module.min.js';
import { texture } from '../materials.js';
import { mechanism } from './mechanisms.js';

// 龙娘自己的工作区。两张屏幕只接收屋内动作时钟，无联网、录屏或输入监听。
const W = 704,
  H = 392;
const words = [
  'const terrace = new Garden()',
  'terrace.add( jasmine )',
  'terrace.add( lemonTree )',
  'function welcome( friend ) {',
  '  openDoor()',
  '  setTable( tea, fruit )',
  '  waveTo( friend )',
  '}',
  'const sky = nearTheSea()',
  'sky.wind = "breeze"',
  'let wish = makePaperBoat()',
  'wish.sail( sky )',
];
// 复用小尺寸圆角图块和清晰字体，拉近屏幕后仍有边距和字重区分。
function graphics(c) {
  // 绘制窗口、浮卡及进度轨，坐标都在屏幕局部。
  function rect(x, y, w, h, color, r = 0) {
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  }
  // 同一画布上使用等宽代码和普通标签。
  function text(value, x, y, size, color = '#ffffff', mono = false) {
    c.fillStyle = color;
    c.font = '600 ' + size + 'px ' + (mono ? 'monospace' : 'sans-serif');
    c.fillText(value, x, y);
  }
  // 纯色圆盘和三角形可在视频与桌面壁纸之间共用。
  function circle(x, y, r, color) {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = color;
    c.fill();
  }
  // 依次连接顶点并填充剪影。
  function shape(color, pts) {
    c.beginPath();
    for (const [x, y] of pts) c.lineTo(x, y);
    c.closePath();
    c.fillStyle = color;
    c.fill();
  }
  // 沿海列车短片，海浪、帆船、云和列车具有不同运动速度。
  function coast(t, playing) {
    const grad = c.createLinearGradient(0, 0, 0, 264);
    grad.addColorStop(0, playing ? '#70bbdb' : '#7865b8');
    grad.addColorStop(1, playing ? '#fdefc8' : '#f6aaa1');
    rect(0, 0, W, H, grad);
    circle(486, 103, 49, '#fff0aa');
    for (let i = 0; i < 6; i++) {
      const x = ((i * 187 + t * 11) % 872) - 104;
      rect(x, 37 + (i % 3) * 34, 68, 13, '#ffffff7d', 8);
      rect(x + 19, 29 + (i % 3) * 34, 31, 12, '#ffffff7d', 6);
    }
    for (let i = 0; i < 3; i++) {
      const pts = [[0, 244]];
      for (let j = 0; j < 19; j++)
        pts.push([j * 40, 144 + i * 31 + Math.sin(j * 0.83 + i) * 22 + Math.cos(0.375 * j + i) * 28]);
      shape(['#c38190', '#775d8e', '#3b446a'][i], pts.concat([[W, 260]]));
    }
    rect(0, 232, W, 160, playing ? '#3287a1' : '#52538b');
    for (let i = 0; i < 37; i++) {
      const x = (i * 81 + t * 13) % 788;
      rect(x, 240 + ((i * 37) % 116), 16 + (i % 5) * 8, 3, '#fceba662');
    }
    for (const i of [0, 1]) {
      const x = ((114 + 246 * i + t * 24) % 804) - 52,
        y = 274 + i * 21 + Math.sin(t * 4 + i) * 4;
      shape('#fff8de', [
        [x, y],
        [x + 37, y],
        [x + 33, y - 49],
      ]);
      shape('#f6bc79', [
        [x + 40, y],
        [x + 40, y - 48],
        [x + 54, y],
      ]);
      shape('#382b44', [
        [x - 5, y + 3],
        [x + 61, y + 3],
        [x + 54, y + 11],
        [x + 4, y + 11],
      ]);
    }
    if (playing) {
      rect(0, 339, W, 53, '#21414e');
      for (let i = 0; i < 3; i++) {
        const x = ((t * 161) % 1322) - 595 + i * 193;
        rect(x, 269, 190, 68, '#fff2d1', 10);
        rect(x, 314, 190, 11, '#d05a52');
        for (let j = 0; j < 7; j++) rect(x + 10 + j * 25, 278, 18, 24, '#42536d', 3);
        circle(x + 32, 337, 8, '#36343d');
        circle(x + 156, 337, 8, '#36343d');
      }
      rect(0, 342, W, 50, '#201c30bf');
      rect(24, 355, 5, 17, 'white');
      rect(33, 355, 5, 17, 'white');
      rect(62, 363, 610, 4, '#ffffff77');
      rect(62, 363, (610 * t) / 7, 4, '#ec9267');
      circle(62 + (610 * t) / 7, 365, 6, 'white');
    }
  }
  // 桌面便笺和图标，不显示本机文件名或系统内容。
  function desktop(t) {
    coast(0, false);
    rect(0, 0, W, 26, '#1714308f');
    text('DRAGON     Home     Notes     Gallery', 15, 19, 15);
    rect(505, 50, 174, 147, '#ffefdfef', 14);
    text('TODAY', 520, 77, 19, '#824055');
    for (let i = 0; i < 3; i++) {
      rect(522, 95 + 32 * i, 16, 16, i < Math.floor(t / 2) ? '#69ad92' : '#e8c3b3', 6);
      text(['Water plants', 'Piano', 'Go for a walk'][i], 549, 108 + i * 32, 15, '#473450');
    }
    rect(187, 329, 330, 54, '#fbecfa73', 18);
    ['#efa054', '#81b9cb', '#b9a5ff', '#ee839a', '#6ac3af', '#8371c2'].forEach((color, i) => {
      rect(200 + i * 53, 336, 39, 39, color, 10);
      rect(209 + i * 53, 347, 22, 15, '#fff3eb', 3);
      rect(213 + i * 53, 351, 13, 3, color);
    });
  }
  // 右屏文字随打字推进，并同步光标和行号。
  function editor(t) {
    rect(0, 0, W, H, '#24223c');
    rect(0, 0, 141, H, '#191932');
    rect(0, 0, W, 36, '#383353');
    for (let i = 0; i < 3; i++) circle(18 + i * 19, 18, 5, ['#fc8876', '#f3bc6a', '#88d699'][i]);
    text('Garden.js', 161, 24, 17);
    text('HOME', 13, 73, 18, '#a796d7');
    for (const [i, label] of ['Garden.js', 'Room.js', 'Friends', 'Diary', 'Sky.png'].entries()) {
      rect(13, 92 + i * 30, 12, 12, i === 0 ? '#f6d474' : '#92b9df', 3);
      text(label, 36, 103 + i * 30, 16, '#cbc8e2');
    }
    // 每次落指才补入一个字符，换行与光标随同一次击键推进。
    let chars = strokeCount(Math.min(t, 6.53)),
      n = 3;
    while (n + 1 < words.length && chars > words[n].length) {
      chars -= words[n].length + 1;
      n++;
    }
    rect(143, 45 + n * 26, 561, 26, '#3e395f');
    // 编辑器右边缘保留代码缩略条，底部用终端显示虚拟项目的最近运行状态。
    for (let i = 0; i < 16; i++) rect(642, 54 + i * 5, 17 + ((i * 37) % 32), 2, i % 2 ? '#a398cb' : '#7dbdaa');
    rect(628, 46, 68, 54, '#b6aeff22');
    rect(141, 277, 563, 91, '#191a30');
    text('TERMINAL', 166, 301, 15, '#cac1ed');
    text('❯  garden  ·  dev', 166, 326, 16, '#cabaf7', true);
    text('✓  Ready     3 modules', 166, 350, 16, '#94e2c1', true);
    for (let i = 0; i <= n && i < words.length; i++) {
      const y = 66 + i * 26;
      const line = i === n ? words[i].slice(0, chars) : words[i];
      text(String(i + 1), 152, y, 15, '#807b9e', true);
      text(line, 197, y, 19, ['#e4c9ff', '#c2eaaf', '#ffce8e', '#94d6f0'][i % 4], true);
      if (i === n) rect(199 + line.length * 11.45, y - 16, 3, 20, '#ffe2a7');
    }
    rect(0, 368, W, 24, '#61528c');
    text('main     Garden', 12, 386, 15);
    text('Ln ' + (n + 1) + '    UTF-8', 565, 386, 15);
  }
  // 本地周记滚动时插画、段落和滚动条都随浏览进度更新。
  function journal(t) {
    rect(0, 0, W, H, '#fff4e7');
    rect(0, 0, 142, H, '#dad2f5');
    text('Journal', 16, 64, 25, '#53437c');
    for (const [i, str] of ['Home', 'Travels', 'Recipes', 'Bookmarks'].entries())
      text(str, 17, 113 + i * 38, 16, '#685886');
    c.save();
    c.translate(165, 58 - t * 35);
    for (let j = 0; j < 3; j++) {
      const y = j * 216;
      text(['A walk by the sea', 'Ferry across the bay', 'Evening lights'][j], 0, y, 24, '#332745');
      c.save();
      c.translate(0, y + 17);
      c.scale(0.376, 0.376);
      coast(j * 3, false);
      c.restore();
      for (let k = 0; k < 7; k++)
        rect(282, y + 24 + k * 20, 193 - ((k * 27) % 81), 6, k % 4 === 0 ? '#b58d77' : '#c8b8ac', 3);
    }
    c.restore();
    rect(0, 0, W, 27, '#473958');
    text('Notes     /     Travel diary', 160, 19, 16);
    rect(689, 36 + t * 36, 6, 84, '#c9aff1', 3);
    const hand = computerHands(t + 7);
    c.save();
    c.translate((hand.mx - 0.237) * 1815, (hand.mz - 0.029) * 1417);
    shape('#4d3c64', [
      [495, 144],
      [508, 171],
      [512, 156],
      [524, 153],
    ]);
    c.restore();
  }
  return { desktop, coast, editor, journal };
}
// 编辑器只在输入时刷新，其他动画按每秒十二帧更新。离开时回到桌面后停止上传纹理。
export function virtualDisplay(kit, owner, screen, side) {
  let draw,
    previous = -2;
  const map = texture(W, H, (c) => {
    draw = graphics(c);
    draw.desktop(0);
  });
  map.wrapT = map.wrapS = T.ClampToEdgeWrapping;
  map.anisotropy = 2;
  const panel = kit.mesh(
    screen,
    new T.PlaneGeometry(0.876, 0.487),
    new T.MeshBasicMaterial({ map }),
    0,
    0.51,
    0.032,
  );
  const g = kit.group(screen);
  g.add(panel);
  mechanism(owner, g, (part, { t, weight }) => {
    const at = t % 21;
    const edit = weight > 0.68 && side > 0 && at < 7;
    const frame = weight <= 0.68 ? -1 : edit ? 300 + strokeCount(Math.min(at, 6.53)) : Math.floor(at * 12);
    if (previous === frame) return;
    previous = frame;
    const time = edit ? at : Math.max(0, frame / 12);
    if (side < 0) {
      if (time < 7) draw.desktop(time);
      else if (time < 14) draw.journal(time - 7);
      else draw.coast(time - 14, true);
    } else if (time < 7) draw.editor(time);
    else if (time < 14) draw.coast(time - 7, true);
    else draw.journal(time - 14);
    map.needsUpdate = true;
  });
}
