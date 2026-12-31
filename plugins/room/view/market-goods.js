import * as T from './vendor/three.module.min.js';
import { texture } from './materials.js';

// 自绘每类商品的包装。共用一张带留白的印刷图集，近看有口味、图案、字标，远看保留货架色块。
const series = [
  [
    ['山泉水', '#c8e8ed', '#2479a4'],
    ['茉莉茶', '#d3dc91', '#385a36'],
    ['乌龙茶', '#eab377', '#724227'],
    ['柚子茶', '#f8e980', '#439784'],
    ['橘子汽水', '#66b8ce', '#f7fcfb'],
    ['咖啡', '#523328', '#fcd098'],
  ],
  [
    ['鲜牛奶', '#faf9eb', '#4265a1'],
    ['草莓奶', '#f5a4a5', '#9d323f'],
    ['橙汁', '#eb7739', '#fdf0b6'],
    ['豆浆', '#9eac5f', '#eef7d6'],
    ['酸梅汤', '#e0b48d', '#792d21'],
    ['白桃汁', '#eddadb', '#b6435d'],
  ],
  [
    ['海苔脆', '#346d59', '#fff2b7'],
    ['原味薯片', '#f4c33f', '#902d2b'],
    ['虾条', '#d25137', '#fff3d6'],
    ['爆米花', '#93c1c9', '#234968'],
    ['锅巴', '#dd7c35', '#fff5d3'],
    ['麻辣花生', '#a4353a', '#fef0c8'],
  ],
  [
    ['牛肉面', '#ecc85c', '#642832'],
    ['酸辣粉', '#faf0db', '#bb372b'],
    ['鸡汤面', '#badeee', '#304b79'],
    ['鲜虾面', '#b95133', '#ffeab2'],
    ['酸菜面', '#436e45', '#fff8d3'],
    ['担担面', '#db3a31', '#fff4d6'],
  ],
  [
    ['饼干', '#edcba3', '#89402e'],
    ['巧克力', '#763c37', '#fbe092'],
    ['山楂片', '#d5403b', '#fff5d4'],
    ['绿豆糕', '#8f596b', '#ffe8d0'],
    ['柠檬糖', '#f9d96c', '#38696a'],
    ['米饼', '#4d8198', '#fbf0cb'],
  ],
  [
    ['抽纸', '#80bebd', '#fffdd2'],
    ['洗衣液', '#f5e8ce', '#9b4632'],
    ['牙膏', '#31465b', '#fc9a77'],
    ['香皂', '#7cc2dd', '#fffdde'],
    ['湿巾', '#578566', '#fef1bc'],
    ['洗洁精', '#f5d597', '#954835'],
  ],
];

// 每一格绘制原创新品，不依赖网络字体、照片或外部商标。
function printLabel(c, row, column) {
  const [title, paper, ink] = series[row][column];
  c.fillStyle = paper;
  c.fillRect(0, 0, 224, 288);
  // 小麦、果实、水滴、食物和家用纸品由基础形状组成。
  function dot(x, y, r, shade) {
    c.fillStyle = shade;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }
  c.save();
  c.globalAlpha = 0.124;
  for (let j = -1; j < 14; j++) {
    c.fillStyle = j % 2 ? '#fffee9' : '#251a32';
    c.beginPath();
    c.moveTo(0, j * 26);
    c.lineTo(224, j * 26 - 83);
    c.lineTo(224, j * 26 - 76);
    c.lineTo(0, j * 26 + 7);
    c.fill();
  }
  c.restore();
  dot(112, 169, 76, '#ffffff49');
  dot(112, 169, 64, '#fffbdb95');
  if (row === 5 || (row === 0 && column === 0)) {
    dot(119, 146, 41, '#f48a5f');
    for (const [x, y, shade] of [
      [52, 136, '#9fb894'],
      [144, 123, '#699687'],
      [50, 175, '#315969'],
    ]) {
      c.fillStyle = shade;
      c.beginPath();
      c.moveTo(x - 126, 237);
      c.lineTo(x, y);
      c.lineTo(x + 136, 237);
      c.fill();
    }
  } else if (row === 2 || row === 4) {
    for (let j = 0; j < 4; j++) {
      c.save();
      c.translate(81 + (j % 2) * 57, 148 + (j >> 1) * 49);
      c.rotate(j * 0.86 - 0.51);
      c.fillStyle = row === 2 ? '#d69336' : '#9b592d';
      c.beginPath();
      c.ellipse(1, 6, 37, 24, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = row === 2 ? '#ffdf78' : '#eaae63';
      c.beginPath();
      c.ellipse(0, 0, 37, 24, 0, 0, Math.PI * 2);
      c.fill();
      for (let k = -2; k <= 2; k++)
        dot(k * 12, 9 * Math.sin(k * 3.89), row === 2 ? 1.8 : 4.6, row === 2 ? '#d38b33' : '#754028');
      c.restore();
    }
  } else if (row === 3) {
    dot(112, 164, 57, '#eacca8');
    dot(112, 164, 48, '#bb6b29');
    for (let j = 0; j < 5; j++) {
      c.strokeStyle = '#f8e091';
      c.lineWidth = 4;
      c.beginPath();
      c.arc(114, 164, 11 + j * 7, j * 0.28, Math.PI * 1.54 + j * 0.182);
      c.stroke();
    }
    dot(94, 143, 18, '#f9f2e1');
    dot(96, 144, 10, '#f6a833');
    dot(130, 151, 13, '#cf8461');
  } else {
    dot(104, 178, 43, column % 2 ? '#cf5d4d' : '#efad4c');
    dot(126, 189, 31, '#ffd684');
    c.fillStyle = '#537f44';
    c.beginPath();
    c.ellipse(130, 132, 27, 13, -0.669, 0, Math.PI * 2);
    c.fill();
    dot(84, 166, 7, '#ffefd4');
  }
  c.fillStyle = ink;
  c.textAlign = 'center';
  c.font = 'bold 28px sans-serif';
  c.fillText('朝夕优选', 112, 36);
  c.font = 'bold 53px "PingFang SC", "Microsoft YaHei", sans-serif';
  c.fillText(title, 112, 94, 199);
  c.fillRect(17, 248, 190, 3);
  c.font = 'bold 19px sans-serif';
  c.fillText(row === 5 ? '日用家清' : '新鲜好滋味', 112, 276);
}

// 同款商品只创建一次 UV 和几何，全部货架在同一个店内坐标批量合并。
export function productRange(ctx) {
  const { kit, mini } = ctx;
  const atlas = texture(6 * 240, 6 * 304, (c) => {
    for (let j = 0; j < 6; j++)
      for (let i = 0; i < 6; i++) {
        c.save();
        c.translate(i * 240 + 8, j * 304 + 8);
        printLabel(c, j, i);
        c.restore();
      }
  });
  atlas.wrapS = atlas.wrapT = T.ClampToEdgeWrapping;
  const stock = kit.surface('#fffefa', { map: atlas, roughness: 0.508 });
  const cache = new Map();
  // 饮料沿罐身弧线包标，枕式包装中心鼓起，封边保留压痕。
  function wrapper(g, x, y, z, w, h, row, col, form = 'flat', radius = 0) {
    const key = [row, col, form].join('/');
    if (!cache.has(key)) {
      const geo =
        form === 'round'
          ? new T.CylinderGeometry(1, row === 3 ? 0.912 : 1, 1, 14, 1, true, -1.33, 2.66)
          : new T.PlaneGeometry(1, 1, form === 'bag' ? 8 : 1, form === 'bag' ? 6 : 1);
      const { position, uv } = geo.attributes;
      for (let j = 0; j < uv.count; j++) {
        const s = uv.getX(j),
          t = uv.getY(j);
        uv.setXY(j, (col * 240 + 10 + s * 220) / 1440, 1 - (row * 304 + 10 + (1 - t) * 284) / 1824);
        if (form === 'bag') {
          const k = Math.sin(s * Math.PI) * Math.sin(t * Math.PI);
          position.setXYZ(
            j,
            (s - 0.5) * (1 + 0.061 * Math.cos(t * Math.PI * 2)),
            t - 0.5,
            0.009 * Math.sin(s * 15) + 0.264 * k,
          );
        }
      }
      if (form === 'bag') geo.computeVertexNormals();
      cache.set(key, geo);
    }
    const label = kit.mesh(g, cache.get(key), stock, x, y, z);
    label.scale.set(form === 'round' ? radius : w, h, form === 'round' ? radius : w);
    return label;
  }
  // 冷柜中的矿泉水、茶、汽水、咖啡罐与尖顶鲜牛奶盒分别建模。
  function beverage(g, m, x, y, z, col, carton, front) {
    const c = series[carton ? 1 : 0][col][1],
      ink = series[carton ? 1 : 0][col][2];
    if (carton) {
      m.box(x, y + 0.096, z, 0.109, 0.192, 0.115, c);
      for (const s of [-1, 1]) m.tilt(x, y + 0.212, z + s * 0.028, 0.109, 0.011, 0.077, c, s * 0.643);
      m.box(x, y + 0.242, z, 0.109, 0.026, 0.009, ink);
      if (front) wrapper(g, x, y + 0.101, z + 0.058, 0.106, 0.179, 1, col);
      return;
    }
    const juice = ['#9ac3d2', '#9faf5e', '#bb6a2a', '#edb942', '#579cb3', '#553427'][col];
    m.can(x, y + 0.094, z, 0.054, 0.187, juice, 1, mini.silk, true, 12);
    if (col === 5 || col === 4) {
      m.can(x, y + 0.194, z, 0.055, 0.017, '#bbc0bc', 0.916, mini.silk);
      m.can(x, y + 0.207, z + 0.013, 0.016, 0.007, '#505658');
    } else {
      m.can(x, y + 0.205, z, 0.054, 0.044, juice, 0.491, mini.silk);
      m.can(x, y + 0.242, z, 0.027, 0.032, ink);
    }
    if (front) wrapper(g, x, y + 0.095, z, 0.111, 0.151, 0, col, 'round', 0.055);
  }
  // 杯面保留压盖，袋装加锯齿状封口，饼干盒用实心盒体。
  function snack(g, m, x, y, z, row, col, front) {
    const [, c, ink] = series[row][col];
    if (row === 3) {
      m.can(x, y + 0.098, z, 0.078, 0.195, c, 1.174);
      m.can(x, y + 0.202, z, 0.095, 0.017, ink);
      m.can(x, y + 0.214, z, 0.084, 0.009, c);
      if (front) wrapper(g, x, y + 0.098, z, 0.159, 0.141, row, col, 'round', 0.092);
    } else if (row === 2) {
      m.box(x, y + 0.118, z, 0.152, 0.222, 0.096, c);
      if (front) wrapper(g, x, y + 0.123, z + 0.051, 0.168, 0.225, row, col, 'bag');
      for (const h of [0.018, 0.235]) m.box(x, y + h, z + 0.053, 0.178, 0.022, 0.012, ink);
    } else {
      m.box(x, y + 0.111, z, 0.157, 0.222, 0.138, c);
      m.box(x, y + 0.218, z, 0.159, 0.013, 0.14, ink);
      if (front) wrapper(g, x, y + 0.111, z + 0.07, 0.151, 0.207, row, col);
    }
  }
  // 国内社区门店的冷藏柜分为盒饭、低温乳品和熟食卤味。分别表现分格餐盒、杯盖和封膜纸腰。
  function prepared(m, x, y, z, type, col) {
    const color = ['#b4492b', '#5d984b', '#db9d48', '#40747b'][col % 4];
    if (type === 0) {
      m.box(x, y + 0.026, z, 0.233, 0.051, 0.157, '#253c37');
      m.box(x - 0.046, y + 0.051, z, 0.112, 0.039, 0.131, '#fff6e2');
      for (let j = -1; j <= 1; j++) {
        m.orb(x + 0.061, y + 0.056, z + j * 0.041, 0.046, 0.026, 0.023, j === -1 ? '#7fab51' : color);
        m.orb(x + 0.028, y + 0.071, z + j * 0.04, 0.013, 0.011, 0.013, '#eea14a');
      }
      m.box(x - 0.042, y + 0.053, z, 0.038, 0.109, 0.161, '#f4cb7c');
      m.box(x - 0.042, y + 0.111, z, 0.028, 0.008, 0.071, color);
    } else if (type === 1) {
      m.can(x, y + 0.071, z, 0.059, 0.139, '#f9efdd', 1.19);
      m.can(x, y + 0.065, z, 0.067, 0.061, col % 2 ? '#ca8193' : '#6c9bae');
      m.can(x, y + 0.146, z, 0.076, 0.015, color);
      m.box(x, y + 0.158, z, 0.059, 0.009, 0.059, '#faeed3');
    } else {
      m.box(x, y + 0.026, z, 0.175, 0.049, 0.142, '#69372b');
      for (let j = -1; j <= 1; j++)
        m.orb(x + j * 0.05, y + 0.061, z, 0.031, 0.031, 0.067, col % 3 ? '#8f3c21' : '#c67d3c');
      m.box(x, y + 0.055, z, 0.05, 0.104, 0.148, color);
      m.box(x, y + 0.111, z, 0.036, 0.008, 0.086, '#edd39c');
    }
  }
  // 洗护瓶有瓶肩和旋盖，露在货架外一边的中文标贴单独贴花。
  function household(g, m, x, y, z, col, front) {
    if (col !== 1 && col !== 5) {
      snack(g, m, x, y, z, 5, col, front);
      return;
    }
    const tone = series[5][col][1];
    m.box(x, y + 0.091, z, 0.151, 0.182, 0.112, tone);
    m.orb(x, y + 0.181, z, 0.076, 0.04, 0.055, tone);
    m.can(x + 0.022, y + 0.226, z, 0.037, 0.042, '#3c909a');
    if (front) wrapper(g, x, y + 0.092, z + 0.057, 0.14, 0.164, 5, col);
  }
  return { beverage, snack, prepared, household };
}
