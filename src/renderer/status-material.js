import { normalizeArtStyle } from '../shared/art-styles.js';

// 用已解码立绘的画风，素材加载失败时与角色一起退回原画。色板依次为描边、手部、命令描边、代码、亮色。
const palettes = {
  original: ['#453957', '#fbf0e5', '#583984', '#ab78ff', '#fff2ac'],
  pencil:   ['#674f62', '#f8f2f0', '#75526d', '#b88bba', '#ffebaf'],
  papercut: ['#473650', '#f7e5dc', '#483362', '#ad83df', '#ffdc89'],
  wool:     ['#796073', '#eddbd0', '#674966', '#c298df', '#ffe5ac'],
  knit:     ['#66445f', '#eddbd0', '#654067', '#bf8edb', '#ffdda7'],
  enamel:   ['#97602b', '#f4dfd0', '#764c3d', '#bb8bff', '#ffe292'],
};

// 小块无缝纹理按画风生成一次。固定种子让纤维、笔触和亮点跟随道具移动，不在帧间闪烁。
const tiles = new Map();
export function texture(style) {
  if (tiles.has(style)) return tiles.get(style);
  const size = 192;
  const tile = new OffscreenCanvas(size,size);
  const c = tile.getContext('2d');
  let seed = 17;
  const random = () => (seed = (seed*16807)%2147483647)/2147483647;
  c.lineCap = 'round';
  if (style === 'knit') {
    // 交错的 V 形线圈用深色沟槽和浅色纱线形成起伏。
    for (let y=-16; y<=size; y+=16) for (let x=0; x<size; x+=16) {
      for (const side of [-1,1]) {
        c.beginPath();
        c.moveTo(x+8+side*6,y+1);
        c.quadraticCurveTo(x+8+side*5,y+10,x+8,y+15);
        c.strokeStyle='#4b22494a'; c.lineWidth=7; c.stroke();
        c.strokeStyle='#fff4f361'; c.lineWidth=3; c.stroke();
      }
    }
  } else if (style === 'pencil' || style === 'wool') {
    const soft = style === 'wool';
    for (let i=0; i<(soft ? 1050 : 350); i++) {
      const x=random()*size, y=random()*size;
      const angle = soft ? random()*Math.PI*2 : -1+random()*.4;
      const length = soft ? 6+random()*16 : 12+random()*43;
      const dx=Math.cos(angle)*length, dy=Math.sin(angle)*length;
      c.strokeStyle = random()<.5 ? '#fffaf962' : soft ? '#592d5224' : '#723f6630';
      c.lineWidth = 1+random()*2.3;
      // 越过边界的笔触在另一端接续。
      c.beginPath();
      for (const a of [x,x+(dx<0?size:-size)]) for (const b of [y,y+(dy<0?size:-size)]) {
        c.moveTo(a,b);
        c.quadraticCurveTo(a+dx/2+(soft?4:0),b+dy/2,a+dx,b+dy);
      }
      c.stroke();
    }
  } else {
    const enamel = style==='enamel';
    for (let i=0; i<(enamel?70:1350); i++) {
      const r=1+random()*(enamel?3:2);
      c.fillStyle=enamel?'#fff9daaf':random()<.5?'#512c5226':'#fff9ef62';
      c.fillRect(random()*size,random()*size,r,r);
    }
  }
  tiles.set(style,tile);
  return tile;
}

// 每个画布只保留当前画风的画笔。绘制路径使用原画坐标，大小和翻转由外层统一处理。
const brushes = new WeakMap();
export function statusBrush(c, portrait) {
  const style = normalizeArtStyle(portrait?.dataset?.artStyle);
  const previous = brushes.get(c);
  if (previous?.style===style) return previous;
  const [ink,cream,text,code,light] = palettes[style];
  const pattern = style==='original' ? null : c.createPattern(texture(style),'repeat');

  // 金属高光沿边框连续变化，保留镜片、汗珠和灯泡本身的颜色。
  function gradient(y,bottom,...colors) {
    const g = c.createLinearGradient(0,y,0,bottom);
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
    return g;
  }
  const gold = style==='enamel' ? gradient(-370,200,'#835323','#ffe5a6','#95562e','#ffe6a7','#b17b42','#ffefc1','#9d6530') : null;

  // 只处理道具路径。角色的眼睑、合掌素材和额度阴影各自保留原来的画法。
  function shape(d, fill, stroke=ink, width=9) {
    const path = typeof d==='string' ? new Path2D(d) : d;
    const detail = width<3 || (!fill && stroke!==ink && width<45);
    const glass = typeof fill==='string' && fill.length===9;
    const line = (color,w) => {
      c.strokeStyle=color;
      c.lineWidth=w;
      c.stroke(path);
    };
    if (pattern && stroke && !detail) {
      if (style==='papercut') {
        c.save();
        c.translate(5,9);
        line('#40294578',width+4);
        c.restore();
      } else if (style==='wool') {
        line('#78547524',width+18);
        line('#67456242',width+9);
      } else if (style==='pencil') {
        c.save();
        c.translate(3,-3);
        line('#79596766',width+2);
        c.restore();
      }
    }
    if (fill) {
      c.fillStyle=fill;
      c.fill(path);
      if (pattern && !detail && !glass) {
        c.save();
        const alpha = c.globalAlpha;
        // 手部已经按脸颊取色，只保留浅纹理，避免织物底色把皮肤染暗。
        if (fill!==cream && (style==='pencil' || style==='wool')) {
          c.fillStyle=style==='pencil'?'#ffe6b938':'#f0c7c640';
          c.fill(path);
        }
        c.globalAlpha *= fill===cream ? .16 : style==='wool' ? .32 : .52;
        c.fillStyle=pattern;
        c.fill(path);
        c.globalAlpha = alpha;
        if (stroke && (gold || style==='wool' || style==='papercut')) {
          c.clip(path);
          // 毡面边缘圆润，卡纸的切面较薄，珐琅保留明亮反光。
          if (style==='wool') {
            line('#56354d20',width+42);
            line('#65426130',width+20);
          }
          c.translate(0,style==='wool'?13:7);
          line(gold?'#fffce9ac':'#fff9f86a',width+3);
        }
        c.restore();
      }
    }
    if (!stroke) return;
    if (detail || !pattern) { line(stroke,width); return; }
    if (gold) {
      line('#754127',width+3);
      line(gold,width*.78);
    } else if (style==='wool') {
      line(stroke,width*.7);
      c.save();
      c.globalAlpha *= .28;
      line(pattern,width+10);
      c.restore();
    } else if (style==='knit') {
      line(stroke,width);
      c.save();
      c.globalAlpha *= .4;
      line(pattern,width);
      c.restore();
      c.save();
      c.setLineDash([7,7]);
      line('#ffefed88',Math.min(3,width*.3));
      c.restore();
    } else {
      line(stroke,style==='pencil'?width*.8:width);
      c.save();
      c.globalAlpha *= .38;
      line(pattern,width);
      c.restore();
    }
  }

  // 镜片、气泡和转圈光点共享画笔。
  function oval(x,y,rx,ry,fill,stroke=null,width) {
    const p = new Path2D();
    p.ellipse(x,y,rx,ry,0,0,Math.PI*2);
    shape(p,fill,stroke,width);
  }

  // 星芒用原画尺寸定位，内部细节不再平铺纹理。
  function star(x,y,size,color) {
    c.save();
    c.translate(x,y);
    c.scale(size,size);
    shape('M0 -1 Q.12 -.12 1 0 Q.12 .12 0 1 Q-.12 .12 -1 0 Q-.12 -.12 0 -1',color,null,0);
    c.restore();
  }

  // 指尖朝左，掌心为原点。握柄、捧书和敲键共用各画风的脸部肤色和指缝。
  function hand() {
    shape('M-55 -14 C-59 -36 -30 -48 -4 -46 C27 -45 53 -28 54 0 Q57 34 20 43 '+
      'Q-30 54 -43 31 Q-65 25 -55 7 Q-67 -4 -55 -14Z',cream,ink,10);
    shape('M-50 -14 Q-39 -21 -23 -17 M-50 7 Q-39 1 -24 5 M-39 29 Q-32 24 -21 26',
      null,'#ba7e7b',6);
  }

  const brush={style,ink,cream,text,code,light,shape,oval,gradient,star,hand};
  brushes.set(c,brush);
  return brush;
}

// 祈祷、祈祷式编程和敲命令共用合掌图层。只在素材切换时合成，沿用原袖口和抬手位置。
const prayerLayers = new WeakMap();
export function prayerHandLayer(source, style) {
  const cached = prayerLayers.get(source);
  if (cached) return cached;
  const layer = document.createElement('canvas');
  layer.width = source.naturalWidth;
  layer.height = source.naturalHeight;
  layer.dataset.source = source.src;
  const c = layer.getContext('2d');
  const { shape, ink, cream } = statusBrush(c, { dataset: { artStyle: style } });
  const cuff = 1108;
  c.drawImage(source,0,cuff,layer.width,layer.height-cuff,0,cuff,layer.width,layer.height-cuff);
  c.save();
  c.lineCap = c.lineJoin = 'round';
  // 限制羊毛等材质的外描边，避免盖住袖口。
  c.beginPath();
  c.rect(0,0,layer.width,1132);
  c.clip();
  // 中缝对齐原画，指尖依次降低，拇指收向掌心。
  c.translate(667.5,980);
  for (const side of [-1,1]) {
    c.save();
    c.scale(side,1);
    shape('M0 11 Q1 -2 12 0 Q23 1 23 20 Q37 16 41 42 Q55 40 58 66 '+
      'Q71 69 72 98 Q76 117 61 130 Q45 145 14 144 Q2 143 0 127Z',cream,ink,6);
    shape('M23 22 Q24 35 23 47 M41 44 Q43 55 42 65 M58 68 Q59 76 58 83 '+
      'M6 72 Q18 66 21 81 Q23 90 30 96',null,'#c38b84',4.5);
    c.restore();
  }
  c.restore();
  prayerLayers.set(source,layer);
  return layer;
}
