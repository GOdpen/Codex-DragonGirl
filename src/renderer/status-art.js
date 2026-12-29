import { DURATIONS } from '../shared/status-cycle.js';
import { EYE_ARTWORK } from '../shared/gaze.js';

const ink = '#453957', cream = '#fff8f2';
const clamp = n => Math.max(0, Math.min(1, n));
const envelope = t => clamp(Math.min(t, 1 - t) * 9);

// 所有道具均以原立绘的 1330 × 1182 坐标绘制。轮廓跟随镜像，字符保持正读。
function shape(c, d, fill, stroke = ink, width = 9) {
  const path = typeof d === 'string' ? new Path2D(d) : d;
  if (fill) { c.fillStyle = fill; c.fill(path); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(path); }
}
function oval(c, x, y, rx, ry, fill, stroke = null, width) {
  const p = new Path2D();
  p.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  shape(c, p, fill, stroke, width);
}
function gradient(c, y, bottom, ...colors) {
  const g = c.createLinearGradient(0, y, 0, bottom);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}
function star(c, x, y, size, color) {
  c.save();
  c.translate(x,y);
  c.scale(size,size);
  shape(c,'M0 -1 Q.12 -.12 1 0 Q.12 .12 0 1 Q-.12 .12 -1 0 Q-.12 -.12 0 -1',color,null);
  c.restore();
}

// 阴影紧贴眼下，渐变末端透明，避免盖住腮红和头发。
function fatigue(c, amount) {
  for (const [x,y,a] of [[491,788,-.04],[833,818,.19]]) {
    c.save();
    c.translate(x,y);
    c.rotate(a);
    c.globalAlpha *= amount;
    shape(c,'M-92 -25 Q0 53 92 -23 C66 80 -71 83 -92 -25Z',
      gradient(c,-10,62,'#271740bd','#60436f9c','#88608700'),null);
    shape(c,'M-78 -5 Q-11 52 65 8',null,'#5f466881',6);
    c.restore();
  }
}

function flame(c, t) {
  for (const { iris } of EYE_ARTWORK.eyes) {
    c.save();
    c.translate(iris.cx,iris.cy + 8);
    c.scale(1 + .05 * Math.cos(t * 35),1 + .08 * Math.sin(t * 32));
    const flick = 26 * Math.sin(t * 25);
    shape(c,`M-6 68 C-85 60 -91 -22 -62 -91 Q-61 -44 -35 -42 C-43 -95 12 -109 ${flick} -190 Q62 -147 41 -63 Q66 -85 66 -112 C111 -2 79 72 -6 68Z`,
      gradient(c,-152,68,'#ff9860','#f24336','#a51945'),'#872743',8);
    shape(c,'M-12 58 Q-68 34 -37 -24 Q-36 4 -21 2 Q-27 -32 11 -80 Q6 -25 38 -14 Q62 49 -12 58',
      gradient(c,-70,58,'#ffae30','#fff59c'),null);
    star(c,9,20,28,'#fff');
    oval(c,-49,-32,9,14,'#fff9df');
    c.restore();
  }
}

function dots(c, t) {
  c.translate(1160,197);
  c.rotate(6 * Math.PI * t);
  for (let i = 0; i < 10; i++) {
    c.rotate(Math.PI / 5);
    oval(c,0,-84,10+i*1.4,10+i*1.4,'#fffaff','#54418d',5);
    oval(c,0,-84,6+i*1.1,6+i*1.1,`hsl(${205+i*6} 85% ${83-i*3}%)`);
  }
}

function bulb(c, t) {
  c.translate(1152,198 - 16*Math.sin(t*12));
  c.rotate(.18);
  const scale = 1+.09*Math.sin(t*14);
  c.scale(scale,scale);
  for (let i=-2;i<=2;i++) {
    c.save();
    c.rotate(i*.83);
    shape(c,'M0 -124V-153',null,'#895526',22);
    shape(c,'M0 -124V-153',null,'#ffdf64',12);
    c.restore();
  }
  shape(c,'M-40 70 C-40 30 -91 28 -91 -18 A91 91 0 1 1 91 -18 C91 32 40 33 40 70Z',
    gradient(c,-110,70,'#ffffa3','#ffce39'),'#8c531e',11);
  shape(c,'M-15 72L-33 -3L0 22L33 -3L15 72',null,'#fff9d5',11);
  shape(c,'M-45 65 H45 V100 Q0 149 -45 100Z','#bfabec',ink,11);
  shape(c,'M-41 95L40 85',null,ink,7);
  oval(c,-43,-53,14,21,'#fff');
}

function bubble(c,t) {
  const r = 34 + 54 * (.5-.5*Math.cos(t*4*Math.PI));
  const x=635-r*.7, y=842+r*.52;
  shape(c,`M635 842 Q${x+6} 861 ${x} ${y}`,null,'#6682a9',11);
  oval(c,x,y,r,r,gradient(c,y-r,y+r,'#f6ffffee','#89ddffbd','#dad1ffed'),'#55709a',8);
  oval(c,x-r*.4,y-r*.45,r*.19,r*.14,'#fff');
  oval(c,x+r*.46,y+r*.42,r*.11,r*.1,'#fff');
}

// 汗珠在额头依次凝结，沿刘海弧度加速下滑，到眉线前消散。
// 不同起点和速度形成两波，避免整排同时坠落。
const drops = [
  // 横坐标、起点、终点、侧向偏移、大小、延迟、持续时间
  [466,348,563,-36,.68, .01,.65],
  [685,305,598, 18,.82, .12,.73],
  [849,383,605, 39,.58, .23,.55],
  [568,399,585,-15,.45, .32,.48],
  [775,335,566, 20,.52, .46,.53],
  [463,394,594,-23,.44, .64,.35],
];

function sweat(c,t) {
  for (const [x,top,bottom,dx,size,delay,duration] of drops) {
    const phase = (t-delay)/duration;
    if (phase <= 0 || phase >= 1) continue;
    const growth = clamp(phase/.24), slide = Math.pow(clamp((phase-.15)/.85),1.7);
    const stretch = 1 + .26 * slide;
    c.save();
    c.globalAlpha *= clamp(phase*8) * clamp((1-phase)*5);
    c.translate(x+dx*slide,top+(bottom-top)*slide);
    c.rotate(-dx/190);
    const radius = size*(.35 + .65*growth);
    c.scale(radius,radius*stretch);
    // 下滑时留一道渐隐的水痕，底端保留深蓝轮廓和高光。
    if (slide>.06) {
      const length = 84 + 132*slide;
      shape(c,`M0 -48 Q-10 -88 0 ${-length}`,null,
        gradient(c,-length,-48,'#81cbff00','#63bbefaa'),12);
    }
    shape(c,'M0 -81 C-12 -43 -48 -14 -47 19 A47 47 0 0 0 47 19 C48 -12 13 -44 0 -81Z',
      gradient(c,-76,64,'#edffff','#8de7ff','#588fed'),'#46578c',10);
    oval(c,-15,5,10,19,'#fff');
    oval(c,11,40,8,5,'#c2f9ff');
    c.restore();
  }
}

function lens(c,t) {
  c.translate(491+42*Math.sin(t*7),723+22*Math.cos(t*10));
  c.rotate(.15*Math.sin(t*6));
  shape(c,'M-75 99L-203 264',null,ink,63);
  shape(c,'M-75 99L-203 264',null,'#ae8ada',43);
  oval(c,0,0,138,138,'#83d6ff44',ink,34);
  oval(c,0,0,138,138,null,'#f4ce87',16);
  shape(c,'M-95 -48 Q-80 -88 -37 -98',null,'#fff',14);
  star(c,96,88,35,'#fff');
  oval(c,-179,240,46,40,cream,ink,8);
}

function command(c,t,flipped) {
  c.translate(655,1001);
  if (flipped) c.scale(-1,1);
  c.font='bold 78px Consolas, monospace';
  c.textAlign='center';
  for (let i=0;i<3;i++) {
    const x = [-279,274,0][i], y=[35,47,-46][i] - Math.sin(t*9+i)*12;
    const label=['> git','$ ls','MCP ▸'][i];
    c.lineWidth=14;
    c.strokeStyle='#583984';
    c.strokeText(label,x,y);
    c.fillStyle=i===2?'#fff2ac':'#f6f1ff';
    c.fillText(label,x,y);
  }
}

// ChatGPT 螺旋标志取自 Simple Icons 13.0.0 的 openai.svg，商标归 OpenAI 所有。
// https://github.com/simple-icons/simple-icons/blob/13.0.0/icons/openai.svg
let blossom;

// 屏幕朝向龙娘，后盖遮住大部分键盘。右侧露出窄窄一排键帽和敲击的手。
function laptop(c,t,flipped) {
  // 底座延伸到画布下沿，遮住原画的胸前装饰，袖口藏在键盘后方。
  c.translate(665,1220);
  shape(c,'M238 -142 Q346 -219 408 -188 Q467 -156 478 -14 L334 0Z',
    gradient(c,-195,-40,'#fffaff','#c4b3ea'),ink,10);
  shape(c,'M-367 -75 L-207 -139 L424 -117 L258 -16Z','#eee7ff',ink,11);
  for (let row=0;row<3;row++) {
    for (let col=0;col<4;col++) {
      const x = 196 + col*47 - row*37, y = -111 + row*18 + col*2;
      shape(c,`M${x} ${y}l36 2 -19 10 -36 -2Z`,'#746691',null);
    }
  }
  c.save();
  c.translate(289,-147+11*Math.cos(t*28));
  shape(c,'M20 -38 Q63 -80 107 -54 L123 8 Q104 24 43 9Z','#e8e0fc',ink,11);
  shape(c,'M56 -13 Q41 -62 -16 -47 Q-56 -38 -67 -15 Q-82 19 -52 20 Q-37 38 -11 29 Q50 43 56 -13Z',cream,ink,10);
  shape(c,'M-53 17L-45 3 M-17 26L-10 9',null,'#c59097',6);
  c.restore();
  shape(c,'M-317 -88 L228 -45 L425 -116 L425 -80 Q412 -54 252 1 L-308 -43Z','#b29edc',ink,12);
  shape(c,'M279 -38L319 -52 M350 -60L374 -69',null,ink,8);
  shape(c,'M-325 -53 L-424 -352 Q-432 -381 -398 -378 L102 -316 Q126 -314 134 -289 L236 -17Z',
    gradient(c,-367,-30,'#f9f7ff','#d7cafa','#ad9bdc'),ink,13);
  shape(c,'M-392 -353 L102 -292',null,'#fff',9);
  shape(c,'M124 -300L222 -29',null,'#9484bd',7);
  c.translate(-94,-193);
  c.transform(flipped ? -1 : 1, flipped ? -.12 : .12, .30, 1, 0, 0);
  c.scale(7.25,7.25);
  c.translate(-12,-12);
  blossom ??= new Path2D('M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z');
  // 淡色金属压边和紫罗兰珐琅沿用瞳色，细部在小尺寸仍能分辨。
  shape(c,blossom,'#fffaff','#fffaff',1.45);
  shape(c,blossom,gradient(c,0,24,'#9665c7','#7651b9','#513988'),'#60429a',.18);
  star(c,25,1,3.5,'#fff9dd');
  star(c,-2,19,2.2,'#fffaff');
}

// 中止时先擦去两只原眼。原画使用晕晕眼的空白底，其他画风使用各自的眼睑底图。
function stopped(c,t) {
  const pop = 1 + .2*Math.sin(26*t)*Math.exp(-7*t);
  for (const {iris} of EYE_ARTWORK.eyes) {
    c.save();
    c.translate(iris.cx, iris.cy+7);
    c.rotate(iris.slope*.4);
    c.scale(pop,pop);
    shape(c,'M-57 -55L57 55 M-57 55L57 -55',null,'#201930',34);
    c.restore();
  }
}

const draw = { stopped, sleep:bubble, think:dots, idea:bulb, command, computer:laptop, search:lens, fire:flame, sweat };

// 动作与原有祈祷共用眼睑和双手，但不会触发祷文、声音或窗口波纹。
export function paintStatus(canvas, frame, now, art = {}) {
  const c = canvas.getContext('2d');
  c.setTransform(canvas.width/1330,0,0,canvas.height/1182,0,0);
  c.clearRect(0,0,1330,1182);
  c.lineCap = c.lineJoin = 'round';
  const { pose, darkness } = frame;
  function layer(name,start) {
    if (start == null) return;
    const t = art.still ? .45 : clamp((now-start)/DURATIONS[name]);
    c.save();
    c.globalAlpha = envelope(t);
    if (art.closed && name === pose?.name && (pose.closed || name === 'sleep' || name === 'command')) {
      if (art.atlas) c.drawImage(art.closed,0,0,718,273,319,602,718,273);
      else c.drawImage(art.closed,0,0,1330,1182);
    }
    if (name === 'stopped') {
      if (art.clean) c.drawImage(art.clean,0,0,1330,1182);
      else if (art.eyeAtlas) {
        const [left,right] = EYE_ARTWORK.eyes;
        for (const eye of [left,right]) c.drawImage(art.eyeAtlas,eye === left ? 0 : left.width,
          right.height*2,eye.width,eye.height,eye.x,eye.y,eye.width,eye.height);
      }
    }
    if (name === 'command' && art.hands) c.drawImage(art.hands,0,0,1330,1182);
    draw[name](c,t,art.flipped);
    c.restore();
  }
  if (pose) layer(pose.name,pose.start);
  if (darkness > 0) fatigue(c,darkness);
  layer('sweat',frame.sweat);
  layer('fire',frame.fire);
}
