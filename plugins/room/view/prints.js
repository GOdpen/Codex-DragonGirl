// 家中画作独立绘制在贴图上，不使用外部素材。均按统一的 512 × 360 设计坐标排版。
export function drawPrint(c, w, h, type, random) {
  const paper = '#f4e5cd',
    brown = '#975e42',
    sage = '#677961',
    navy = '#24444b',
    red = '#c85636';
  // 纯色画块。
  function rect(x, y, w, h, fill) {
    c.fillStyle = fill;
    c.fillRect(x, y, w, h);
  }
  // 绘制有独立倾斜角度的图形。
  function ellipse(x, y, a, b, fill, angle = 0) {
    c.fillStyle = fill;
    c.beginPath();
    c.ellipse(x, y, a, b, angle, 0, Math.PI * 2);
    c.fill();
  }
  // 国画中的细枝、羽毛或波纹使用不同笔宽。
  function stroke(coords, color, width) {
    c.beginPath();
    c.moveTo(...coords[0]);
    for (const p of coords.slice(1))
      if (p.length === 6) c.bezierCurveTo(...p);
      else c.lineTo(...p);
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
  }
  // 曲线封闭后形成分层剪影。
  function shape(points, color) {
    c.beginPath();
    c.moveTo(...points[0]);
    for (const p of points.slice(1))
      if (p.length === 6) c.bezierCurveTo(...p);
      else c.lineTo(...p);
    c.closePath();
    c.fillStyle = color;
    c.fill();
  }
  // 纸面上用微小的颜料颗粒打破平涂区域。
  function grain() {
    for (let j = 0; j < 11500; j++)
      rect(random() * w, random() * h, random() * 1.37 + 0.52, 0.63 + random(), j % 2 ? '#4331181f' : '#fff7dc40');
  }
  rect(0, 0, w, h, paper);
  if (type === 'fern') {
    ellipse(166, 117, 124, 83, '#e3a669');
    shape(
      [
        [0, 360],
        [0, 238],
        [233, 135, 303, 306, 512, 213],
        [512, 360],
      ],
      '#bc795c',
    );
    for (let k = 0; k < 5; k++) {
      const x = 76 + k * 83,
        y = 59 + (k % 3) * 49;
      const bx = 240 + (k - 2) * 22;
      stroke(
        [
          [bx, h],
          [bx, 292, x, 201, x, y],
        ],
        navy,
        4,
      );
      for (let j = 0; j < 8; j++) {
        const n = j / 8,
          m = n * n * (3 - 2 * n);
        const a = x + (bx - x) * m,
          b = y + (h - y) * n;
        for (const s of [-1, 1]) ellipse(a + s * 29, b - 3, 38, 11, [navy, sage, '#45563e'][k % 3], s * 0.458);
      }
    }
  } else if (type === 'crane') {
    ellipse(338, 102, 101, 69, '#cf5931');
    for (let i = 0; i < 7; i++)
      stroke(
        [
          [0, 254 + i * 16],
          [146, 246 + i * 16, 358, 218 + i * 16, 527, 244 + i * 16],
        ],
        i % 2 ? sage : navy,
        1.71,
      );
    for (const [x, y, scale] of [
      [169, 104, 1],
      [287, 211, 0.69],
    ]) {
      c.save();
      c.translate(x, y);
      c.scale(scale, scale);
      shape(
        [
          [-74, 15],
          [-95, -31, -90, -47, -152, -69],
          [-72, -81, -7, -18, 21, -6],
          [62, -36, 124, -33, 172, -21],
          [85, -12, 86, 19, 4, 20],
        ],
        navy,
      );
      shape(
        [
          [-128, -64],
          [-32, -54, -33, 17, 30, -1],
          [67, -13, 109, -21, 143, -22],
          [87, 4, 60, 36, 7, 34],
          [-41, 28, -51, -18, -128, -64],
        ],
        '#fbf5ea',
      );
      stroke(
        [
          [-27, 13],
          [51, -28, 72, 45, 115, 17],
          [145, 5],
        ],
        navy,
        4,
      );
      ellipse(114, 16, 9, 5, red, -0.31);
      for (let i = 0; i < 3; i++)
        stroke(
          [
            [-35, 10 + i * 5],
            [-124, 43 + i * 4],
          ],
          navy,
          1.8,
        );
      c.restore();
    }
    for (let i = 0; i < 22; i++)
      stroke(
        [
          [395 + i * 7, 369],
          [367 + i * 5, 312 - (i % 6) * 11],
        ],
        sage,
        3,
      );
  } else if (type === 'still') {
    rect(0, 0, w, h, '#e7bc94');
    rect(0, 245, w, 115, '#b07956');
    ellipse(172, 282, 152, 21, '#7d5340');
    ellipse(191, 204, 95, 81, navy);
    rect(144, 91, 93, 97, navy);
    ellipse(190, 90, 46, 11, '#64746d');
    for (let i = 0; i < 7; i++) {
      const x = 65 + i * 44,
        y = 9 + random() * 49;
      stroke(
        [
          [188, 91],
          [x, y],
        ],
        sage,
        3,
      );
      ellipse(x, y, 42, 13, i % 2 ? sage : '#435046', i * 0.73);
    }
    for (let i = 0; i < 4; i++) ellipse(303 + i * 41, 242 - (i % 2) * 24, 39, 27, i % 2 ? red : '#db9638');
    shape(
      [
        [259, 245],
        [293, 318, 431, 313, 479, 245],
      ],
      paper,
    );
    rect(350, 291, 55, 13, paper);
  } else if (type === 'terrace') {
    rect(0, 0, w, h, '#d97c58');
    ellipse(278, 158, 161, 112, paper);
    rect(117, 152, 322, 172, paper);
    ellipse(304, 134, 55, 41, '#e99945');
    shape(
      [
        [117, 211],
        [208, 168, 255, 224, 439, 129],
        [439, 270],
        [117, 270],
      ],
      sage,
    );
    rect(117, 227, 322, 52, '#417272');
    for (let i = 0; i < 5; i++) {
      rect(39 + i * 43, 334 - i * 18, 365 - i * 31, 30, i % 2 ? '#c79363' : '#e2ad7c');
    }
    for (let i = 0; i < 6; i++) ellipse(67 + i * 16, 75 + i * 14, 98, 16, navy, 0.54 + i * 0.17);
  } else if (type === 'poster') {
    rect(0, 0, w, h, '#153f3a');
    for (let i = 0; i < 8; i++)
      stroke(
        [
          [0, i * 28 + 47],
          [202, 392 - i * 12, 337, 47, 515, i * 12 + 56],
        ],
        '#d8b373',
        2,
      );
    for (const [x, y, r, color] of [
      [122, 105, 38, '#c1553a'],
      [217, 231, 86, '#e3b15b'],
      [324, 156, 75, '#1d2827'],
      [401, 222, 51, '#eddbc0'],
    ])
      ellipse(x, y, r, r, color);
    ellipse(325, 133, 34, 34, paper);
    c.fillStyle = '#1c2a2b';
    c.font = 'bold 48px serif';
    c.fillText('8', 313, 150);
  } else {
    const purple = type === 'hills';
    const sky = c.createLinearGradient(0, 0, 0, 205);
    sky.addColorStop(0, purple ? '#514e89' : '#4b838f');
    sky.addColorStop(1, purple ? '#eaa794' : '#ffd495');
    rect(0, 0, w, h, sky);
    ellipse(341, 113, 49, 49, purple ? '#ffeeaf' : '#da6234');
    for (let k = 0; k < 4; k++) {
      const path = [[0, 360]];
      for (let i = 0; i <= w; i += 3)
        path.push([
          i,
          138 + 27 * k + 38 * Math.sin(i * 0.011 + k * 1.951) + 7 * Math.sin(i * 0.055 + k) + random() * 5,
        ]);
      path.push([w, 360]);
      shape(
        path,
        (purple ? ['#c896aa', '#986f96', '#565481', '#313350'] : ['#c78662', '#9c785c', '#527875', '#33565b'])[k],
      );
    }
    rect(0, 223, w, 137, purple ? '#52577e' : '#387f87');
    for (let i = 0; i < 1100; i++) {
      const x = w * random(),
        y = 223 + random() * 137;
      rect(
        x,
        y,
        3 + random() * 21,
        0.5 + random(),
        Math.abs(x - 343) < random() * 94 ? '#f7b27d99' : i % 2 ? '#f1daba60' : '#141d4e3b',
      );
    }
    for (const [x, y, scale] of [
      [202, 281, 1],
      [371, 244, 0.48],
      [43, 251, 0.32],
    ]) {
      c.save();
      c.translate(x, y);
      c.scale(scale, scale);
      shape(
        [
          [-56, 0],
          [61, 0],
          [46, 12],
          [-39, 13],
        ],
        navy,
      );
      shape(
        [
          [-42, -6],
          [-1, -95],
          [-1, -6],
        ],
        paper,
      );
      shape(
        [
          [7, -6],
          [7, -76],
          [54, -6],
        ],
        type === 'port' ? red : paper,
      );
      c.restore();
    }
    for (let i = 0; i < 9; i++) {
      const x = random() * 194,
        y = random() * 88 + 47;
      stroke(
        [
          [x - 9, y - 3],
          [x, y],
          [x + 8, y - 5],
        ],
        navy,
        2,
      );
    }
  }
  grain();
}
