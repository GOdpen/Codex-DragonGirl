import { EYE_ARTWORK } from '../shared/gaze.js';
import { SAD_EYES } from '../shared/sad.js';
import { blinkColumn } from '../shared/blink.js';
import { normalizeArtStyle } from '../shared/art-styles.js';
import { texture } from './status-material.js';
import { lidPose } from './white-sad.js';
import { eyelidAt, irisVisibilityAt, prayerContour } from './white-blink.js';

// 轮廓只随素材变化。每个采样点保存睁眼、闭眼及含泪位移，不为额度档位复制贴图。
const cache = new WeakMap();
// 在两个眼睑位置之间线性插值。
const mix = (a,b,t) => a + (b-a)*t;
const fallback = EYE_ARTWORK.eyes;

// 按发型和画风缓存左右眼轮廓，缺图时使用原版图集。
export function shadeProfile(shapes) {
  const key = shapes ?? fallback;
  if (cache.has(key)) return cache.get(key);
  const profile = EYE_ARTWORK.eyes.map((eye,index) => {
    const { iris } = eye;
    const contour = shapes?.[index];
    const sample = contour && prayerContour(contour.open,contour.closed);
    return Array.from({ length:41 }, (_,i) => {
      const x = (i-20)/20;
      const openX = iris.cx + x * iris.rx * 1.03;
      const depth = 44 * (1-x*x);
      if (contour) {
        // 眨眼按整段睫毛映射横坐标。两眼外侧都有超出虹膜的睫毛，不能直接对齐两端。
        const { open, closed } = contour;
        const { bottom, lowerShift } = lidPose(open,openX,index);
        const u = (openX-open[0][0])/(open.at(-1)[0]-open[0][0]);
        const blinkX = mix(closed[0][0],closed.at(-1)[0],u);
        const blinkY = eyelidAt(closed,blinkX)[2]-1;
        const closedX = mix(closed[0][0],closed.at(-1)[0],.5+.48*x);
        const closedY = eyelidAt(closed,closedX)[2];
        return { openX, openY:bottom-5, lowerShift, blinkX, blinkY, closedX, closedY:closedY-1, sample,
          depth, closedDepth:depth*(1+.85*x*x) };
      }
      // 独立眼睑解码失败时，沿用原眨眼列、泪池及整张闭眼图集。
      const column = blinkColumn(openX,eye);
      const openY = column.bottom-12;
      const water = SAD_EYES[index];
      const lowerShift = water.waterY + (openX-water.irisX)*water.waterSlope + 10 - iris.cy - iris.ry;
      const closedX = eye.blink.cx + x * eye.blink.rx * .96;
      const lid = blinkColumn(closedX,eye);
      const closedY = lid.lashBottom + .45*(lid.bottom-lid.lashBottom);
      return { openX, openY, lowerShift, closedX, closedY, depth, closedDepth:depth*(1+.85*x*x),
        atlasX:(index ? 848 : 473)+x*96, atlasY:(index ? 768+18*x : 739-5*x)-29*x*x };
    });
  });
  cache.set(key,profile);
  return profile;
}

// 先计算当前下眼线，再随眼睛平移。眨眼结束与表情切换都从同一套坐标还原。
export function shadePoint(p, closure, sad, slowClosure = false) {
  if (p.blinkX != null && closure > 0 && closure < 1) {
    if (slowClosure) {
      const iris = irisVisibilityAt(closure);
      const x = mix(p.closedX,p.openX,iris);
      const { lid, bottom, visibleIris } = p.sample(x,closure);
      const edge = visibleIris ? mix(lid,bottom,iris) : lid;
      return [x,edge - (5-4*closure)];
    }
    // 自然眨眼跟随同一列虹膜，虹膜隐去后才铺满闭眼睫毛。
    const x = mix(p.openX,p.blinkX,closure);
    const y = mix(p.openY+p.lowerShift*sad,p.blinkY,closure);
    const t = Math.max(0,(closure-.7)/.3);
    const spread = t*t*(3-2*t);
    return [mix(x,p.closedX,spread),mix(y,p.closedY,spread)];
  }
  const x = slowClosure ? p.atlasX ?? p.closedX : p.closedX;
  const y = slowClosure ? p.atlasY ?? p.closedY : p.closedY;
  return [mix(p.openX,x,closure), mix(p.openY+p.lowerShift*sad,y,closure)];
}

// 桌面与预览共用眼区边界，保留最大视线偏移、睫毛和渐变尾部。
export const SHADE_RECT = Object.freeze({ x: 300, y: 600, width: 740, height: 360 });

// 每种材质只调色相和纹理强度，沿用原画的透明度曲线，保留额度与深浅的对应关系。
const materials = {
  original: ['#3f295b', '#503460', '#805579', 0],
  pencil:   ['#654457', '#68465f', '#ac7781', .58],
  papercut: ['#34273f', '#533754', '#ab7686', .72],
  wool:     ['#59425a', '#705268', '#a97583', .48],
  knit:     ['#55324f', '#613e62', '#a07082', .58],
  enamel:   ['#482850', '#593777', '#c68581', .62],
};
const patterns = new Map();

// 纹理固定在脸部坐标上。只给阴影已有的像素着色，不让笔触、纤维或反光越过眼睑。
function drawShade(c, shapes, { closure = 0, sad = 0, slowClosure = false, wink = 0, dx = 0, dy = 0, style }) {
  const material = normalizeArtStyle(style);
  const [top, middle, bottom, grain] = materials[material];
  for (const [index,points] of shadeProfile(shapes).entries()) {
    // 单眼眨眼时，另一只眼仍按正常视线移动。
    const single = index === 0 ? wink : 0;
    const progress = Math.max(single,closure);
    const path = new Path2D();
    const edge = points.map(p=>shadePoint(p,progress,sad,slowClosure || single>0));
    for (const [x,y] of edge) path.lineTo(x,y);
    for (let i=edge.length-1;i>=0;i--) {
      const depth = mix(points[i].depth,points[i].closedDepth,progress);
      path.lineTo(edge[i][0],edge[i][1]+depth);
    }
    path.closePath();
    const center = edge[20][1];
    c.save();
    // 单眼动作从正视原画采样，另一只眼才需要叠加视线位移。
    if (!single) c.translate(dx,dy);
    const fill = c.createLinearGradient(0,center-24,0,center+45);
    fill.addColorStop(0,top+'6a');
    fill.addColorStop(.4,middle+'b5');
    fill.addColorStop(1,bottom+'00');
    c.fillStyle=fill;
    c.fill(path);
    // 卡纸的切面和珐琅的釉光沿下眼线弯曲，只在现有阴影内部做明暗变化。
    if (material === 'papercut' || material === 'enamel') {
      const paper = material === 'papercut';
      const band = new Path2D();
      for (const [x,y] of edge) band.lineTo(x,y+(paper ? 9 : 14));
      c.globalCompositeOperation = 'source-atop';
      c.lineWidth = paper ? 12 : 5;
      c.strokeStyle = paper ? '#3215394a' : '#ffe3b96b';
      c.stroke(band);
    }
    c.restore();
  }
  if (!grain) return;
  if (!patterns.has(material)) patterns.set(material,c.createPattern(texture(material),'repeat'));
  c.save();
  c.globalCompositeOperation = 'source-atop';
  c.globalAlpha = grain;
  c.fillStyle = patterns.get(material);
  const { x, y, width, height } = SHADE_RECT;
  c.fillRect(x, y, width, height);
  c.restore();
}

// 画布只分配眼区。每次重设绝对坐标，避免预览和换装重复累积位移。
export function paintQuotaShade(canvas, shapes, pose) {
  const c = canvas.getContext('2d');
  const { x, y, width, height } = SHADE_RECT;
  c.setTransform(1, 0, 0, 1, -x, -y);
  c.clearRect(x, y, width, height);
  drawShade(c, shapes, pose);
}

// 预览画布上已有道具。复用独立的眼区缓冲，防止材质混入放大镜或其他前景图层。
let preview;
// 用预览本身的透明度叠加已着色的阴影，保持眼区以外的像素不变。
export function paintQuotaPreview(c, amount, shapes, pose) {
  const { x, y, width, height } = SHADE_RECT;
  preview ??= new OffscreenCanvas(width, height);
  paintQuotaShade(preview, shapes, pose);
  c.save();
  c.globalAlpha *= amount;
  c.drawImage(preview,x,y);
  c.restore();
}
