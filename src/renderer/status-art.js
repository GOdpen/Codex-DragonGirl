import { fileRead, fileWrite } from './file-props.js';
import { drawMenu } from './skill-menu.js';
import { locale } from '../shared/i18n.js';
import { statusBrush } from './status-material.js';
import { DURATIONS } from '../shared/status-cycle.js';
import { EYE_ARTWORK } from '../shared/gaze.js';
import { closesEyes, masksQuotaShade } from '../shared/status-expressions.js';
import { paintQuotaPreview } from './quota-shade.js';
import { createPrayerBlink } from './white-blink.js';

const clamp = n => Math.max(0, Math.min(1, n));

// 将运动速度与停留时长分开。气泡、转圈和敲键等沿用原节奏，汗珠按整段时间分批滑落。
const MOTION_MS = { sleep:8000, wink:DURATIONS.wink, think:3000, idea:2000, stopped:2300,
  read:1000, write:1000, skill:1000, search:3000, command:3000, computer:4000, sweat:DURATIONS.sweat };

// 道具续时只推迟淡出，运动相位仍从最初的起点连续计算。静态预览保留完整姿势。
function opacity(name, start, now, pose, still) {
  if (still) return 1;
  const elapsed = now - (pose?.fadeStart ?? start);
  const remaining = (pose?.end ?? start + DURATIONS[name]) - now;
  return clamp(Math.min(elapsed, remaining) * 9 / MOTION_MS[name]);
}

// 闭眼动作的阴影与画面淡入淡出共用进度。
export function statusClosure(pose, now, still = false) {
  if (!closesEyes(pose)) return 0;
  return opacity(pose.name,pose.start,now,pose,still);
}

// 单眼眨眼仅闭合原画左侧的眼睛。睁眼、闭眼分别用平滑曲线过渡。
export function winkClosure(pose, now, still = false) {
  if (pose?.name !== 'wink') return 0;
  const t = still ? .45 : (now-pose.start)/DURATIONS.wink;
  const value = clamp(Math.min(t/.19,(.87-t)/.24));
  return value*value*(3-2*value);
}

// 小星光沿眼角向外弹出。眼睑本身由原画闭眼图层绘制。
function wink(c,t,{star,ink,light,style}) {
  const shine = Math.sin(Math.PI * clamp(t));
  const x = 328-78*t, y = 685-100*t;
  star(x,y,76*shine,style==='original'?'#9c5db7':ink);
  star(x,y,54*shine,style==='original'?'#ffe786':light);
  star(x-59,y+62,34*shine,'#ab76e6');
  star(x-59,y+62,22*shine,'#fffaff');
}

// 半闭时使用与祈祷相同的眼睑变形，避免两张眼睛交叉淡化。闭合后直接复用静态贴图。
const eyeTransitions = new WeakMap();
export function drawClosure(c,art,fraction) {
  if (art.portrait?.whiteBlinkShape && fraction < 1) {
    if (!eyeTransitions.has(art.portrait))
      eyeTransitions.set(art.portrait,createPrayerBlink(art.portrait,EYE_ARTWORK.eyes,.66));
    c.globalAlpha = 1;
    eyeTransitions.get(art.portrait)(c,fraction);
    c.globalAlpha = fraction;
  } else if (art.atlas) c.drawImage(art.closed,0,273*(art.eyeRow || 0),718,273,319,602,718,273);
  else c.drawImage(art.closed,0,0,1330,1182);
}

function dots(c,t,{oval,text,style}) {
  c.translate(1160,197);
  c.rotate(6 * Math.PI * t);
  for (let i = 0; i < 10; i++) {
    c.rotate(Math.PI / 5);
    oval(0,-84,10+i*1.4,10+i*1.4,'#fffaff',style==='original'?'#54418d':text,5);
    oval(0,-84,6+i*1.1,6+i*1.1,`hsl(${205+i*6} 85% ${83-i*3}%)`);
  }
}

function bulb(c,t,{shape,gradient,oval,ink}) {
  c.translate(1152,198 - 16*Math.sin(t*12));
  c.rotate(.18);
  const scale = 1+.09*Math.sin(t*14);
  c.scale(scale,scale);
  for (let i=-2;i<=2;i++) {
    c.save();
    c.rotate(i*.83);
    shape('M0 -124V-153',null,'#895526',22);
    shape('M0 -124V-153',null,'#ffdf64',12);
    c.restore();
  }
  shape('M-40 70 C-40 30 -91 28 -91 -18 A91 91 0 1 1 91 -18 C91 32 40 33 40 70Z',
    gradient(-110,70,'#ffffa3','#ffce39'),'#8c531e',11);
  shape('M-15 72L-33 -3L0 22L33 -3L15 72',null,'#fff9d5',11);
  shape('M-45 65 H45 V100 Q0 149 -45 100Z','#bfabec',ink,11);
  shape('M-41 95L40 85',null,ink,7);
  oval(-43,-53,14,21,'#fff');
}

function bubble(c,t,{shape,gradient,oval}) {
  const r = 34 + 54 * (.5-.5*Math.cos(t*4*Math.PI));
  const x=635-r*.7, y=842+r*.52;
  shape(`M635 842 Q${x+6} 861 ${x} ${y}`,null,'#6682a9',11);
  oval(x,y,r,r,gradient(y-r,y+r,'#f6ffffee','#89ddffbd','#dad1ffed'),'#55709a',8);
  oval(x-r*.4,y-r*.45,r*.19,r*.14,'#fff');
  oval(x+r*.46,y+r*.42,r*.11,r*.1,'#fff');
}

// 汗珠在额头依次凝结，沿刘海弧度加速下滑，到眉线前消散。
// 不同起点和速度形成两波，避免整排同时坠落。
const drops = [
  // 横坐标、起点、终点、侧向偏移、大小、延迟、持续时间、出现强度
  [466,348,563,-36,.68, .01,.65,-.2],
  [685,305,598, 18,.82, .12,.73,0],
  [849,383,605, 39,.58, .23,.55,.2],
  [568,399,585,-15,.45, .32,.48,.4],
  [775,335,566, 20,.52, .46,.53,.58],
  [463,394,594,-23,.44, .64,.35,.74],
];

function sweat(c,t,{shape,gradient,oval},intensity) {
  for (const [x,top,bottom,dx,size,delay,duration,threshold] of drops) {
    const opacity = clamp((intensity-threshold)/.2);
    if (!opacity) continue;
    const phase = (t-delay)/duration;
    if (phase <= 0 || phase >= 1) continue;
    const growth = clamp(phase/.24), slide = Math.pow(clamp((phase-.15)/.85),1.7);
    const stretch = 1 + .26 * slide;
    c.save();
    c.globalAlpha *= opacity * clamp(phase*8) * clamp((1-phase)*5);
    c.translate(x+dx*slide,top+(bottom-top)*slide);
    c.rotate(-dx/190);
    const radius = size*(.72+.28*intensity)*(.35 + .65*growth);
    c.scale(radius,radius*stretch);
    // 下滑时留一道渐隐的水痕，底端保留深蓝轮廓和高光。
    if (slide>.06) {
      const length = 84 + 132*slide;
      shape(`M0 -48 Q-10 -88 0 ${-length}`,null,
        gradient(-length,-48,'#81cbff00','#63bbefaa'),12);
    }
    shape('M0 -81 C-12 -43 -48 -14 -47 19 A47 47 0 0 0 47 19 C48 -12 13 -44 0 -81Z',
      gradient(-76,64,'#edffff','#8de7ff','#588fed'),'#46578c',10);
    oval(-15,5,10,19,'#fff');
    oval(11,40,8,5,'#c2f9ff');
    c.restore();
  }
}

function lens(c,t,{shape,oval,star,ink,hand}) {
  c.translate(491+42*Math.sin(t*7),723+22*Math.cos(t*10));
  c.rotate(.15*Math.sin(t*6));
  shape('M-75 99L-203 264',null,ink,63);
  shape('M-75 99L-203 264',null,'#ae8ada',43);
  oval(0,0,138,138,'#83d6ff44',ink,34);
  oval(0,0,138,138,null,'#f4ce87',16);
  shape('M-95 -48 Q-80 -88 -37 -98',null,'#fff',14);
  star(96,88,35,'#fff');
  // 指尖绕过手柄，随镜片一起摆动。
  c.translate(-175,228);
  c.rotate(.66);
  c.scale(-1,1);
  hand();
}

// 代码雨只使用固定字符。各列以不同速度下落，亮色头部后方留下逐渐变淡的紫色尾迹。
const codeGlyphs = '01{}10[]01<>10$#01+=01/;01_';
export function paintCodeRain(canvas,pose,now,art = {}) {
  const c = canvas.getContext('2d');
  c.save();
  c.setTransform(canvas.width/1330,0,0,canvas.height/1182,0,0);
  c.clearRect(0,0,1330,1182);
  if (pose?.name === 'command') {
    const time = art.still ? 1.5 : (now-pose.start)/1000;
    const alpha = opacity(pose.name,pose.start,now,pose,art.still)*(art.strength ?? 1);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    const { style,text,code } = statusBrush(c,art.portrait);
    c.strokeStyle = style==='original' ? '#59308c' : text;
    c.lineWidth = 8;
    // 每列独立循环。首尾渐隐，不在窗口边缘截断字符。
    for (let col=0; col<14; col++) {
      const x = 54 + col*94;
      const size = [78,62,72,56][col%4];
      const step = size*1.08;
      const head = time*(3.6+(col*7%9)*.44)+col*4.87+4;
      c.font = 'bold '+size+'px Consolas, monospace';
      for (let i=0; i<12; i++) {
        const y = ((head-i+24)%12)*step;
        const edge = clamp(Math.min((y-23)/65,(810-y)/152));
        if (!edge) continue;
        const glyph = codeGlyphs[(col*17+i*5+Math.floor(head))%codeGlyphs.length];
        c.globalAlpha = alpha*edge*(1-i/12)**.85*(col%3===1 ? .8 : 1);
        c.fillStyle = i===0 ? '#fffaff' : i<3 ? '#e2c8ff' : code;
        if (i<4) c.strokeText(glyph,x,y);
        c.fillText(glyph,x,y);
      }
    }
  }
  c.restore();
}

// 手中的命令独立于背景绘制，角色镜像时文字仍可正读。
function command(c,t,{text,light},flipped) {
  c.translate(655,1001);
  if (flipped) c.scale(-1,1);
  c.font='bold 78px Consolas, monospace';
  c.textAlign='center';
  for (let i=0;i<3;i++) {
    const x = [-279,274,0][i], y=[35,47,-46][i] - Math.sin(t*9+i)*12;
    const label=['> git','$ npm','MCP ▸'][i];
    c.lineWidth=14;
    c.strokeStyle=text;
    c.strokeText(label,x,y);
    c.fillStyle=i===2?light:'#f6f1ff';
    c.fillText(label,x,y);
  }
}

// ChatGPT 螺旋标志取自 Simple Icons 13.0.0 的 openai.svg，商标归 OpenAI 所有。
// https://github.com/simple-icons/simple-icons/blob/13.0.0/icons/openai.svg
let blossom;
export function spiralMark() {
  return blossom ??= new Path2D('M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z');
}

// 屏盖、转轴和键盘共用横向倾角。只投影一次轮廓，材质纹理和敲击的手仍按原画坐标绘制。
const LAPTOP_TILT = .08;
let laptopPaths;
function createLaptopPaths() {
  function panel(d) {
    const path = new Path2D();
    path.addPath(new Path2D(d), { b:LAPTOP_TILT });
    return path;
  }
  let keys = '';
  for (let row=0;row<3;row++) {
    for (let col=0;col<4;col++) {
      const x = 196 + col*47 - row*38, y = -137 + row*18;
      keys += `M${x} ${y}h36l-21 10h-36Z`;
    }
  }
  // 键盘左角与底座共用起点，藏在屏盖内侧，避免描边从左下方探出。
  return {
    deck: panel('M-317 -55 L-118 -150 H425 L226 -55Z'),
    keys: panel(keys),
    base: panel('M-317 -55 H226 L425 -150 V-116 Q420 -107 234 -21 H-308Z'),
    ports: panel('M279 -63L319 -82 M350 -97L374 -108'),
    lid: panel('M-325 -27 L-424 -318 Q-432 -344 -398 -344 H102 Q126 -344 134 -319 L236 -27Z'),
    highlight: panel('M-392 -320 H102'),
    rim: panel('M124 -307L216 -44'),
  };
}

// 屏幕朝向龙娘，后盖遮住大部分键盘。右侧露出窄窄一排键帽和敲击的手。
function laptop(c,t,{shape,gradient,star,ink,hand},flipped) {
  const paths = laptopPaths ??= createLaptopPaths();
  c.translate(665,1220);
  shape(paths.deck,'#eee7ff',ink,11);
  shape(paths.keys,'#746691',null);
  c.save();
  c.translate(289,-147+11*Math.cos(t*28));
  // 袖口随手一起敲击，收在键盘右沿以内，避免露出一截悬空的手臂。
  shape('M18 -39 Q41 -65 74 -55 Q91 -35 88 -7 Q75 7 44 6Z','#e8e0fc',ink,10);
  c.translate(-4,-9);
  c.rotate(-.92);
  c.scale(1,1.12);
  hand();
  c.restore();
  shape(paths.base,'#b29edc',ink,12);
  shape(paths.ports,null,ink,8);
  shape(paths.lid,gradient(-367,-30,'#f9f7ff','#d7cafa','#ad9bdc'),ink,13);
  shape(paths.highlight,null,'#fff',9);
  shape(paths.rim,null,'#9484bd',7);
  // 屏盖右下角被画布裁掉，标志和星光按可见部分的水平中心对齐。
  c.translate(-106,-193);
  const facing = flipped ? -1 : 1;
  c.transform(facing,LAPTOP_TILT*facing,.33,1,0,0);
  c.scale(5.8,5.8);
  c.translate(-12,-12);
  const mark = spiralMark();
  // 淡色金属压边和紫罗兰珐琅沿用瞳色，细部在小尺寸仍能分辨。
  shape(mark,'#fffaff','#fffaff',1.45);
  shape(mark,gradient(0,24,'#9665c7','#7651b9','#513988'),'#60429a',.18);
  star(25,1,3.5,'#fff9dd');
  star(-2,19,2.2,'#fffaff');
}

// 中止时先擦去两只原眼。原画使用晕晕眼的空白底，其他画风使用各自的眼睑底图。
function stopped(c,t,{shape,style,ink}) {
  const pop = 1 + .2*Math.sin(26*t)*Math.exp(-7*t);
  for (const {iris} of EYE_ARTWORK.eyes) {
    c.save();
    c.translate(iris.cx, iris.cy+7);
    c.rotate(iris.slope*.4);
    c.scale(pop,pop);
    shape('M-57 -55L57 55 M-57 55L57 -55',null,style==='original'?'#201930':ink,34);
    c.restore();
  }
}

const draw = { read:fileRead, write:fileWrite, wink, stopped, sleep:bubble, think:dots, idea:bulb, command, computer:laptop, search:lens };

// 动作与原有祈祷共用眼睑和双手，但不会触发祷文、声音或窗口波纹。
export function paintStatus(canvas, frame, now, art = {}) {
  const c = canvas.getContext('2d');
  c.setTransform(canvas.width/1330,0,0,canvas.height/1182,0,0);
  c.clearRect(0,0,1330,1182);
  c.lineCap = c.lineJoin = 'round';
  const { pose, darkness } = frame;
  function layer(name,start,action) {
    if (start == null) return;
    const t = art.still ? (name === 'read' ? 1.1 : .45) : (now-start)/MOTION_MS[name];
    // 召唤接替道具时只淡出原姿势，负载特效保留自己的透明度。
    const strength = (action && art.poseStrength != null) ? art.poseStrength : (art.strength ?? 1);
    const alpha = opacity(name,start,now,action,art.still)*strength;
    if (!alpha) return;
    c.save();
    c.globalAlpha = alpha;
    if (name === 'wink' && art.closed) {
      const fraction = winkClosure(action, now, art.still)*strength;
      if (fraction > 0) {
        c.save();
        c.beginPath();
        c.rect(0,0,665,1182);
        c.clip();
        c.globalAlpha = fraction;
        drawClosure(c,art,fraction);
        c.restore();
      }
    }
    if (art.closed && name === pose?.name && closesEyes(pose)) {
      drawClosure(c,art,alpha);
    }
    if (name === 'stopped') {
      if (art.clean) c.drawImage(art.clean,0,0,1330,1182);
      else if (art.eyeAtlas) {
        const [left,right] = EYE_ARTWORK.eyes;
        for (const eye of [left,right]) c.drawImage(art.eyeAtlas,eye === left ? 0 : left.width,
          right.height*2,eye.width,eye.height,eye.x,eye.y,eye.width,eye.height);
      }
    }
    if (art.drop && ['command','read','write','computer','search','skill'].includes(name)) c.translate(0,art.drop);
    if (name === 'command' && art.hands) c.drawImage(art.hands,0,0,1330,1182);
    const brush = statusBrush(c,art.portrait);
    if (name === 'skill') {
      // 菜单和书名永远正向显示；角色翻转时仍固定在画面右上角。
      if (art.flipped) { c.translate(1330,0); c.scale(-1,1); }
      // 续时只延长已展开的子菜单，最后 400 毫秒随实际结束时间淡出。
      const remaining = art.still || action.end == null ? undefined
        : Math.min(action.end-now, action.fadeStart == null ? Infinity : now-action.fadeStart)/1000;
      drawMenu(c,art.still ? 3.5 : t,brush,locale,remaining);
    } else if (name === 'sweat') sweat(c,t,brush,frame.sweatIntensity ?? 1);
    else draw[name](c,t,brush,art.flipped);
    c.restore();
  }
  // 读写道具在眼区前方，预览顺序与桌宠的独立画布一致。
  const fileProp = pose?.name === 'read' || pose?.name === 'write';
  if (pose && !fileProp) layer(pose.name,pose.start,pose);
  if (darkness > 0 && !masksQuotaShade(pose?.name)) {
    paintQuotaPreview(c,darkness,art.eyeShapes,{
      style:art.portrait?.dataset?.artStyle, closure:statusClosure(pose,now,art.still),
      slowClosure:true, wink:winkClosure(pose,now,art.still),
    });
  }
  if (fileProp) layer(pose.name,pose.start,pose);
  layer('sweat',frame.sweat);
}
