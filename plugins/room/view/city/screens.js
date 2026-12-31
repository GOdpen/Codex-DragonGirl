import * as T from '../vendor/three.module.min.js';
import { texture } from '../materials.js';

// 无声的原创短片。远山、港口、水面与航船有各自的速度，画面只上传给当前正在播放的场景。
export function panorama(c) {
  if (c.film) return c.film;
  const map = texture(c.id === 'cinema' ? 1024 : 512, c.id === 'cinema' ? 576 : 288, () => {});
  map.minFilter = T.LinearFilter;
  map.generateMipmaps = false;
  const material = new T.MeshBasicMaterial({ map });
  const g = map.image.getContext('2d'),
    u = map.image.width / 512;
  g.scale(u, u);
  let frame = -1;
  // 每轮从画面外驶入，细小高光按水波周期漂动。
  c.animate((t) => {
    const time = Math.floor(t * 15);
    if (time === frame) return;
    frame = time;
    const k = t * 0.432 + 1.63;
    const gradient = g.createLinearGradient(0, 0, 0, 288);
    gradient.addColorStop(0, '#313463');
    gradient.addColorStop(0.38, '#c7677e');
    gradient.addColorStop(0.661, '#ffc17b');
    gradient.addColorStop(0.664, '#416586');
    gradient.addColorStop(1, '#102b4c');
    g.fillStyle = gradient;
    g.fillRect(0, 0, 512, 288);
    g.fillStyle = '#ffdf9c';
    g.beginPath();
    g.arc(319, 135 + 11 * Math.sin(k * 0.24), 48, 0, Math.PI * 2);
    g.fill();
    for (let j = 0; j < 17; j++) {
      const x = ((j * 511.37 + 3.439 * t) % 659) - 107;
      g.fillStyle = '#f6bbaf52';
      g.beginPath();
      g.ellipse(x, 22 + j * 7.546, 41 + 20 * Math.cos(j), 2.16 + 0.669 * Math.sin(j), -0.027, 0, 6.29);
      g.fill();
    }
    for (let i = 0; i < 3; i++) {
      g.fillStyle = ['#935675', '#643d61', '#30335a'][i];
      g.beginPath();
      g.moveTo(0, 192);
      for (let x = 0; x <= 518; x += 3) {
        const s = x * 0.013 + i * 22 + t * (i + 1) * 0.007;
        g.lineTo(
          x,
          180 -
            36 * Math.sin(s + 2) -
            26 * Math.cos(1.37 * s) -
            6 * Math.sin(s * 6) -
            4 * Math.cos(s * 9) +
            i * 6,
        );
      }
      g.lineTo(518, 192);
      g.fill();
    }
    g.fillStyle = '#1e2b4c';
    g.fillRect(0, 175, 81, 19);
    g.fillRect(43, 113, 17, 76);
    g.fillRect(38, 116, 26, 6);
    g.fillStyle = '#ffcb83';
    g.fillRect(48, 124, 7, 6);
    for (let j = 0; j < 190; j++) {
      const x = (j * 34.41 + 8.07 * Math.sin(k * 2 + j)) % 512;
      g.fillStyle = Math.abs(x - 315) < 58 ? '#facc89a2' : '#80b4d962';
      g.fillRect(x, 193 + ((j * 37.61) % 94), 9 + 7 * Math.sin(k * 3 + j), 1.59);
    }
    // 纸帆的两面使用不同颜色，三角帆和船体共同随水面起伏。
    g.save();
    g.translate(((t * 22.374 + 292) % 684) - 84, 241 + 2.567 * Math.sin(k * 6));
    g.rotate(0.047 * Math.sin(k * 4));
    g.fillStyle = '#fbf1dc';
    g.beginPath();
    g.moveTo(0, -83);
    g.lineTo(-34, -8);
    g.lineTo(0, -9);
    g.fill();
    g.fillStyle = '#ffd3ab';
    g.beginPath();
    g.moveTo(5, -68);
    g.lineTo(38, -8);
    g.lineTo(5, -9);
    g.fill();
    g.fillStyle = '#1c2846';
    g.beginPath();
    g.moveTo(-49, -6);
    g.lineTo(51, -6);
    g.lineTo(35, 4);
    g.lineTo(-38, 4);
    g.fill();
    g.restore();
    g.strokeStyle = '#fcead0';
    g.lineWidth = 2;
    for (let i = 0; i < 7; i++) {
      const x = 465 - ((t * 7.72 + i * 21.41) % 555),
        y = 54 + 11 * Math.sin(i * 2.137 + k * 0.68);
      const d = 3.469 * Math.sin(k * 6 + i);
      g.beginPath();
      g.moveTo(x - 7, y + d);
      g.lineTo(x, y);
      g.lineTo(x + 7, y + d);
      g.stroke();
    }
    map.needsUpdate = true;
  });
  return (c.film = material);
}

// 设备屏的运动轨迹与进度环在同一帧变化，状态只用于展示。
export function trainingMap(c) {
  if (c.coach) return c.coach;
  const map = texture(480, 270, () => {});
  map.minFilter = T.LinearFilter;
  map.generateMipmaps = false;
  const g = map.image.getContext('2d');
  // 沿封闭跑道投影当前进度坐标。
  const pos = (t) => [
    233 + 149 * Math.cos(t) + 39 * Math.sin(2 * t),
    156 + 66 * Math.sin(t) - 15 * Math.cos(4 * t),
  ];
  let last = -1;
  // 限制训练屏的更新频率，不影响真实场景绘制。
  c.animate((seconds) => {
    if (Math.floor(seconds * 9) === last) return;
    last = Math.floor(seconds * 9);
    g.fillStyle = '#102937';
    g.fillRect(0, 0, 480, 270);
    g.strokeStyle = '#274654';
    g.lineWidth = 1;
    for (let i = 0; i < 24; i++) {
      g.strokeRect(i * 21, 0, 21, 270);
      g.strokeRect(0, i * 21, 480, 21);
    }
    g.font = '700 28px sans-serif';
    g.fillStyle = '#eafffd';
    g.fillText('滨河跑道', 21, 44);
    const t = (seconds * 0.544) % 6.283185;
    g.fillStyle = '#ffd17e';
    g.fillText((t * 1.183).toFixed(2) + ' KM', 328, 44);
    for (const k of [6.284, t]) {
      g.lineWidth = 9;
      g.strokeStyle = k === t ? '#41e7c7' : '#497479';
      g.beginPath();
      for (let i = 0; i <= 128; i++) g.lineTo(...pos((k * i) / 128));
      g.stroke();
    }
    g.fillStyle = '#ffd477';
    g.beginPath();
    g.arc(...pos(t), 12, 0, 6.284);
    g.fill();
    map.needsUpdate = true;
  });
  return (c.coach = new T.MeshBasicMaterial({ map }));
}
