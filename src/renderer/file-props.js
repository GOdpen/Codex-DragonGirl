// 1330 × 1182 坐标，传入 statusBrush(ctx,portrait) 和动作开始后的秒数。
// 不绘制眼睛，不接管表情计时器。常驻状态只展开一次，重放由预览层控制。
const {sin,cos,PI}=Math, tau=2*PI;
// 平滑过渡起止帧，避免速度突变。
const ease=x=>x<=0?0:x>=1?1:x*x*(3-2*x);
// 生成卷轴的金属色渐变。
function gold(b){return b.gradient(-20,28,'#fff2b3','#edbd65','#b8744e')}
// 将左右手对齐到道具握点。
function grip(c,b,x,y,a,side=1) {
  c.save();c.translate(x,y);c.scale(side,1);c.rotate(a);
  b.shape('M26 -32 Q69 -45 76 -12 L82 14 Q79 38 41 38 L22 20Z','#eae3ff',b.ink,10);
  b.shape('M48 -30 Q63 -4 59 31',null,'#afa0d6',6);
  b.hand();c.restore();
}
// 按展开进度绘制轴杆与卷边。
function spindle(c,b,x,side,r,phase){
  const {shape,oval,ink}=b;
  c.save();c.translate(x,0);c.scale(side,1);
  for (const s of [1,-1]){
    c.save();c.scale(1,s);c.translate(0,-117);
    shape('M-19 9V-13 Q-19 -26 0 -26Q19 -26 19 -13V9Z',gold(b),ink,8);
    shape('M-14 -13H7',null,'#ffefab',5);c.restore();
  }
  c.scale(r/39,1);
  const silk=c.createLinearGradient(-39,0,39,0);
  ['#c38a58','#f0bd79','#fff2bd','#ffe7a7','#d5955e'].forEach((v,i)=>silk.addColorStop(i/4,v));
  shape('M-39 -116Q-38 -128 0 -127Q36 -127 39 -115V114 Q32 126 0 126Q-35 126 -39 115Z',silk,ink,10);
  for(const s of [-1,1]){
    c.save();c.scale(1,s);
    shape('M-38 83Q0 94 38 83V105Q0 116 -38 105Z','#8160a7',ink,6);
    shape('M-33 88Q-3 97 33 88',null,'#d2b2ff',4);
    c.restore();
  }
  const dx=sin(phase)*22;
  shape('M'+dx+' -68v88m0 19v18',null,'#fffee49e',9);
  oval(0,-117,36,10,'#ffe79e',ink,6);
  oval(0,-117,14,4,'#a56955');
  c.restore();
}
// 绘制读取文件时从中间展开的卷轴。
export function fileRead(c,t,b){
  c.save();
  const {shape,ink,star}=b;
  const u=ease((t-.08)/.77), pull=u+.018*sin(PI*ease((t-.58)/.55));
  const width=102+480*pull, half=width/2;
  const drift=ease((t-1)/.23)*sin((t-1)*tau/1.6);
  const center=655-7*pull+drift*7;
  const mid=1096+13*(1-u)+3*sin(t*tau/1.6)-6*sin(PI*u);
  const tilt=.054+.006*drift;
  c.save();c.lineCap=c.lineJoin='round';
  c.translate(center,mid);
  c.transform(1,tilt,.20,.87,0,0);
  const bow=8*u+13*sin(PI*u)+3*drift;
  const sheet=new Path2D('M-'+half+' -106Q0 '+(-106+bow*2)+' '+half+' -106V106Q0 '+(106+bow*2)+' -'+half+' 106Z');
  const g=c.createLinearGradient(-half,0,half,0);
  for(const [p,v] of [[0,'#c48250'],[.11,'#f1c486'],[.32,'#ffe9b0'],[.68,'#fff4ce'],[.9,'#ffdc98'],[1,'#ce8d55']])g.addColorStop(p,v);
  shape(sheet,g,ink,11);
  c.save();c.clip(sheet);
  for(const y of [-84,84]){
    shape('M-'+half+' '+y+' Q0 '+(y+bow*2)+' '+half+' '+y,null,'#b8804d',6);
    shape('M-'+half+' '+(y+7)+' Q0 '+(y+7+bow*2)+' '+half+' '+(y+7),null,'#fff3bf',4);
  }
  // 卷轴背面纹章随纸面展开，外侧的轴杆和手始终不拉伸。
  c.translate((1-pull)*232,bow);
  for(const side of [-1,1]){
    c.save();c.scale(side,1);
    shape('M65 0Q97 -22 141 -11 Q184 -2 226 -23 Q212 -1 174 3 Q141 7 111 1Q90 -3 65 0M83 9 Q107 10 147 23Q110 32 83 9','#b77948',null);
    star(241,6,14,'#b77844');star(174,-34,9,'#c58a51');c.restore();
  }
  b.oval(0,0,48,48,null,'#c58754',6);
  shape('M0 -68Q9 -10 62 0Q9 10 0 68Q-9 10 -62 0Q-9 -10 0 -68Z','#9465b3','#75425c',6);
  star(0,0,34,'#fff6b3');
  c.restore();
  spindle(c,b,-half,-1,43-7*u,u*12+drift*.5);
  spindle(c,b,half,1,43-6*u,u*10+drift*.25);
  c.restore();
  // 双手分别抓住左右轴，随展开行程同步移动。两只手保持原画尺寸。
  for(const side of [-1,1]){
    const y=mid+side*half*tilt+31;
    grip(c,b,center+side*(half+23)+6,y,-.14+.03*side*drift,side);
  }
  c.restore();
}
// 执笔右手在背面。先画笔，再用完整木背遮掉笔尖和握笔点。
function quill(c,t,b,x,y) {
  const {shape,ink,gradient,star}=b;
  const p=(t%1.6)/1.6;
  const lift=sin(PI*ease((p-.76)/.24));
  const travel=ease(p/.8)-ease((p-.8)/.2);
  const f=p*6*tau;
  const press=sin(f)*.78+sin(2*f+.6)*.22;
  const dx=61*travel+11*cos(f),dy=-20*lift+10*press;
  c.save();c.translate(x+dx,y+dy);
  c.rotate(-.91-.15*travel-.106*cos(f-.7)+.08*lift);
  shape('M-12 15V-174H11L10 15Z','#f7c067',ink,8);
  shape('M-4 -55V-156',null,'#fff6c8',5);
  c.translate(0,-158);c.scale(.83,.84);c.translate(0,108);
  shape('M0 -109 C-53 -142 -62 -189 -42 -245L-28 -224Q-37 -268 1 -325Q15 -267 43 -231L24 -237L48 -214 Q55 -189 48 -172L31 -177L44 -159 Q33 -128 0 -109Z',
    gradient(-319,-111,'#fffbff','#d3bcff','#9062c9'),ink,10);
  shape('M0 -113 Q10 -180 1 -295Q20 -248 33 -240L20 -241L39 -214Q48 -192 44 -180L24 -187L38 -157Q25 -130 0 -113','#9664c94d',null);
  shape('M0 -104 Q11 -185 1 -277M6 -191L-19 -221M4 -149L-19 -171M5 -170L29 -200',null,'#674993',6);
  shape('M-27 -201Q-32 -178 -19 -158',null,'#fff9ff',9);
  shape('M-17 -117H17V-92H-17Z',gradient(-117,-92,'#fffbc3','#e7a43c'),ink,7);
  star(-13,-247,12,'#fff');c.restore();
}
// 绘制书写时的木板、夹子和移动的羽毛笔。
export function fileWrite(c,t,b){
  const {ink,shape,gradient,oval,star}=b;
  c.save();c.lineCap=c.lineJoin='round';
  const v=t*tau/1.6, h=3*sin(2*v)+1.5*sin(6*v);
  // 木板以原中心等比放大，托板手和羽毛笔跟随接触点，保持原有尺寸。
  const scale=1.16, cx=620, cy=1047+h;
  quill(c,t,b,cx-114*scale,cy-43*scale);
  // 立式木板。上短下长的直纹木背和窄侧边，铜夹与羽毛纹章不随板面变形。
  c.translate(cx,cy);
  c.scale(scale,scale);
  c.transform(1,.075+.008*sin(v),.19,1,0,0);
  shape('M-126 -132Q-126 -155 -102 -155H101Q128 -155 128 -131V137Q128 162 103 162H-101Q-126 162 -126 137Z','#874541',ink,11);
  shape('M-126 -138Q-126 -158 -106 -158H96Q116 -158 116 -138V126Q116 146 96 146H-106Q-126 146 -126 126Z',
    gradient(-158,146,'#ffcf8d','#e19a62','#c0744d'),ink,9);
  shape('M-112 118V-128Q-112 -144 -96 -144H90',null,'#ffe5ad',7);
  shape('M-81 -127 Q-94 -67 -80 5T-85 119 M-43 -120 Q-37 -84 -44 -63 M64 -123 Q52 -88 64 -57 T73 26 Q63 96 80 125 M-47 66Q-43 83 -50 115 M27 76Q14 100 21 126',null,'#98473977',6);
  shape('M-63 -82 Q-69 -42 -59 -17 M83 -87 Q77 -57 85 -36 M-64 73Q-62 97 -69 122',null,'#ffdf9a9b',5);
  c.save();c.translate(-5,-33);c.scale(.87,.87);
  // 背面的黄铜弹簧夹，右侧就是托板手
  shape('M-87 -133V-155Q-86 -166 -74 -166H-37C-29 -210 29 -210 37 -166H74Q87 -166 87 -155V-133Z',gradient(-193,-130,'#fff1b5','#cd8740'),ink,9);
  oval(0,-172,11,10,'#664859');
  shape('M-83 -132H83L76 -100Q74 -89 58 -89H-58Q-74 -89 -76 -100Z','#9c6247',ink,7);
  shape('M-90 -149H90Q105 -149 105 -133Q105 -117 90 -117H-90Q-105 -117 -105 -133Q-105 -149 -90 -149Z',gradient(-149,-117,'#fff8b6','#edb454','#d7853e'),ink,8);
  shape('M-81 -140H69',null,'#fffbd1',6);
  for(const x of [-51,51])oval(x,-104,5,5,'#ffe5a0');
  c.restore();
  for(const side of [-1,1]){
    c.save();c.translate(-5,0);c.scale(side,1);
    shape('M60 -130H94V-94 M60 124H94V88',null,'#794344',6);
    shape('M60 -133H94V-97 M60 120H94V84',null,'#ffe1a3',5);
    star(73,-111,10,'#fff0b7');star(73,99,10,'#ffe6a7');
    c.restore();
  }
  // 简化的羽笔烙印
  c.save();c.translate(-4,9);c.rotate(-.17);c.scale(1.08,1.08);
  shape('M-49 50 Q-30 17 -13 4 M-28 21 Q-51 -53 53 -59Q47 -38 35 -25L16 -19L32 -16Q17 25 -28 21Z','#97503f','#83453c',7);
  shape('M-37 35 Q-8 -7 23 -36',null,'#fcce8d',7);star(48,26,18,'#ffe0a6');star(-53,-31,12,'#ffe0a6');
  c.restore();c.restore();
  grip(c,b,cx+142*scale,cy+37*scale,-.18+.02*sin(v));
}
