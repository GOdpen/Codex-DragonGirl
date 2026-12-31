import { ease, tau, drawMagic, tone, glyph, orb, sparkle, MAGIC_ORIGIN } from './status-magic.js';

// 角色坐标为 1330 × 1182。调色板固定在左手，魔法画笔独立悬浮。
const {PI,sin,cos}=Math;
const dabs=[
  [-159,-8,'#dfbcff','#ac70f4','#6f3ab5'],
  [-115,-76,'#a8efff','#53b7fa','#347bdc'],
  [-29,-104,'#dcff99','#79e5a8','#34a789'],
  [62,-92,'#fff4a2','#ffd452','#e28e34'],
  [139,-43,'#ffc2bc','#ff7f8d','#d44d80']
];
// 左手由板后朝前托住木板，指尖略朝画面内侧，袖口藏在板缘后方。
function support(c,b,depth) {
  const {shape,ink}=b;
  c.save();
  c.translate(66,103*depth+35);
  c.rotate(-.08);
  shape('M19 -36Q46 -44 72 -31Q90 -2 77 35Q62 47 31 41Z','#ebe5ff',ink,9);
  shape('M60 -31Q71 0 58 38',null,'#b2a4d9',5);
  b.hand();
  c.restore();
}
// 近端木边独立于板面，颜料随平面定位，保留凸起的体积和高光。
function palette(c,b,depth) {
  const {ink,shape,oval,gradient}=b;
  support(c,b,depth);
  const panel='M-212 -14C-210 -97 -111 -164 -18 -160C96 -158 210 -101 213 -7 Q213 60 166 89 C137 103 121 64 87 74 C51 85 58 127 12 141 C-93 176 -211 90 -212 -14Z';
  c.save(); c.scale(1,depth);
  const h=25/depth;
  const rim='M-212 -14C-211 90 -93 176 12 141C58 127 51 85 87 74C121 64 137 103 166 89Q213 60 213 -7';
  const edge=rim+'v'+h+'q0 67 -47 96c-29 14 -45 -25 -79 -15c-36 11 -29 53 -75 67c-105 35 -223 -51 -224 -155Z';
  const wood=c.createLinearGradient(-212,0,213,0);
  for(const [k,s] of [[0,'#ae613b'],[.24,'#e39b57'],[.51,'#cc7b45'],[.69,'#88432d'],[.88,'#d48a4a'],[1,'#97522e']])wood.addColorStop(k,s);
  shape(edge,wood,ink,11);
  shape(panel,gradient(-160,149,'#ffe5ac','#fac989','#eba060'),ink,11);
  shape('M-188 18Q-148 132 -19 128M-159 -86Q-96 -147 -31 -143M120 -108Q162 -85 188 -44',null,'#fff1c2',7);
  shape('M-139 57Q-83 99 -13 79 M-96 94Q-53 111 -25 98M-76 7Q-23 16 28 -10M-1 14Q43 6 80 -21M124 39Q163 23 175 3',null,'#d18a53',5);
  oval(85,22,35,30,'#774035','#724532',8);
  shape('M52 23Q86 -23 118 21Q101 1 65 30Z','#a65d34',null);
  shape('M52 39Q83 77 119 37',null,'#ffebba',7);
  shape('M-99 38 Q-61 -9 -4 -16 Q-46 0 -52 19 Q-10 -8 20 -3 Q-19 10 -24 27 Q-56 52 -99 38Z','#fff0d3',null);
  c.restore();
  for(const [i,[x,y,hi,base,shadow]] of dabs.entries()){
    c.save();c.translate(x,y*depth);c.rotate(-.12+i*.045);
    oval(4,7,37,16,'#8b482953');
    shape('M-34 0C-33 -12 -21 -21 -6 -22Q5 -22 15 -32Q12 -21 24 -15C39 -9 42 9 22 15Q2 22 -21 15Q-37 11 -34 0Z',
      gradient(-27,17,hi,base,shadow),ink,6);
    shape('M-20 -6Q-14 -13 -4 -13 M9 -13L11 -14',null,'#fffae7',5);
    c.restore();
  }
}
// 绘制画笔的笔杆、笔箍与笔尖。
function brush(c,b){
  const {shape,ink,gradient,oval}=b;
  shape('M-17 -165L-11 95Q0 129 11 95L17 -165Z',gradient(-150,93,'#9152a6','#67498a','#402e74'),ink,9);
  shape('M-6 -135L-5 -55M-3 61V83',null,'#cfacff',6);
  shape('M-25 -211H25L18 -141Q0 -130 -18 -141Z',gradient(-211,-135,'#fff0ad','#d48b49','#fff0a2'),ink,8);
  shape('M-15 -193H15M-13 -153H13',null,'#9b5648',5);
  shape('M-9 -184L-8 -165',null,'#fffce6',7);
  shape('M-23 -207C-59 -240 -16 -273 -19 -309 Q64 -269 23 -207Q-1 -200 -23 -207Z',
    gradient(-297,-207,'#ffeab8','#cc8455','#804158'),ink,9);
  shape('M-34 -242C-33 -263 -14 -283 -19 -309 Q28 -286 35 -248Q23 -252 16 -236Q7 -219 -3 -236Q-14 -254 -23 -241Z',gradient(-306,-231,'#feeaff','#ca85ff','#8b48e9'),ink,6);
  shape('M-13 -263Q-8 -272 -9 -283',null,'#fffdec',7);
  oval(9,-249,4,5,'#fff4fe');
}
// 悬浮画笔的飞行轨迹。以笔尖为锚点接触颜料，改变角度时仍然能对准同一处。
function flyingPen(t) {
  const v=t*tau/6.4;
  const dip=ease((t-2)/.98)*(1-ease((t-3.27)/.94));
  const tap=ease((t-2.86)/.19)*(1-ease((t-3.14)/.23));
  const x=850+4*sin(2*v),y=1062+4*cos(2*v)+6*tap,a=-.092+.018*sin(v);
  const depth=.46+.017*cos(v)-.012*tap;
  // 根据蘸色动作的进度计算笔尖位置。
  const pt=(u,w)=>[x+u*cos(a)-w*sin(a),y+u*sin(a)+w*cos(a)];
  const [tx,ty]=pt(dabs[0][0],depth*dabs[0][1]-9);
  const angle=-.54+.18*sin(4*v)+.12*sin(7*v+.2);
  const r=angle+(1.95-angle)*dip;
  const bx=(175+64*sin(3*v-.5)+23*cos(7*v))*(1-dip)+tx*dip;
  const rawY=(641+66*cos(4*v)+22*sin(7*v))*(1-dip)+(ty-36*(1-tap))*dip+42*sin(PI*dip);
  const limit=1126-419*cos(r)-19*sin(r);
  const by=(rawY+limit-Math.hypot(rawY-limit,31))/2;
  return {x,y,a,r,bx,by,depth,dip,tap};
}
// 前后半环分开绘制，星点沿椭圆绕过笔杆，让笔看起来悬在空中。
function orbitPen(c,v,color,gold,front) {
  c.save();c.translate(0,-30);c.rotate(-.21);
  const from=front?0:PI;
  c.beginPath(); c.ellipse(0,0,76,21,0,from,from+PI);
  c.lineWidth=13;c.strokeStyle='#8851d181';c.stroke();
  c.lineWidth=6;c.strokeStyle='#fff2bc';c.stroke();
  for(let i=0;i<3;i++){
    const a=v*4+i*tau/3;
    if((sin(a)>0)!==front)continue;
    glint(c,76*cos(a),21*sin(a),i===0?17:11,color,gold);
  }
  c.restore();
}
// 按动作阶段绘制调色板、画笔与笔触。
export function paint(c,b,t,idx) {
  const [color,gold]=tone[idx],v=t*tau/6.4;
  const {x,y,a,r,bx,by,depth,dip,tap}=flyingPen(t);
  c.save();c.translate(x,y);c.rotate(a);palette(c,b,depth);c.restore();
  // 星屑沿此前的笔尖路径逐渐散去，不在角色身上留下笔触。
  for(let i=0;i<11;i++){
    const age=(t*2+i/11)%1,prior=flyingPen(t-age*.54);
    const u=i*2.4+age*2;
    const size=(i%3?10:17)*sin(age*PI)*(1-dip*.75);
    glint(c,prior.bx+age*76*cos(u),prior.by+age*75*sin(u)-31*age,size,color,gold);
  }
  c.save();c.translate(bx,by);c.rotate(r);c.translate(19,309);
  orb(c,0,-27,101,color);
  orbitPen(c,v,color,gold,false);
  brush(c,b);
  orbitPen(c,v,color,gold,true);
  glint(c,21,-259,11+5*cos(v*8),color,gold);
  glint(c,-34,-187,7+7*sin(v*6),color,gold);
  glint(c,0,107,9+5*sin(v*5),color,gold);
  c.restore();
  if(tap>.01)glint(c,bx,by,31*tap,color,gold);
}

// 星屑和法阵共享召唤动作的画笔、符文、光束和六组材质色。
function glint(c,x,y,r,tint,gold){
  if(r<.15)return;
  orb(c,x,y,r*2.6,tint);
  sparkle(c,x,y,r*1.36,tint);
  sparkle(c,x,y,r,gold);
  sparkle(c,x,y,r*.54,'#ffffff');
}
// 沿收拢路径绘制一张上下文纸页。
function page(c,b,k){
  const {shape,ink,gradient}=b;
  shape('M-43 -57Q-15 -63 15 -57L44 -26Q37 -4 40 54Q-4 47 -43 58Q-52 12 -43 -57Z',gradient(-56,58,'#fff8d8','#fff3d7','#eec695'),ink,7);
  shape('M15 -57L11 -29L44 -26Z','#ebc182',ink,5);
  shape('M-26 -23H-8 M-26 -5H25 M-26 13H19 M-26 30H3',null,'#8a6389',6);
  if(k%2)b.star(22,31,13,'#b56888');
}
// 绘制水晶切面与高光。
function gem(c,b,t){
  const {shape,gradient,ink}=b;
  c.save();c.scale(.96+.06*sin(t*5),1);
  const d='M0 -109L68 -36L58 41L0 111L-58 41L-68 -36Z';
  shape(d,gradient(-110,110,'#c9fcff','#bd9dff','#6228ca','#fa99ee'),'#f8eaff',18);
  shape(d,null,'#5d408a',9);
  shape('M0 -104L-62 -35L-25 -23Z','#fcfaff',null);
  shape('M0 -104L-25 -23L25 -23Z','#99e8ff',null);
  shape('M0 -104L25 -23L63 -35Z','#7d69ed',null);
  shape('M-63 -33L-25 -23L-22 27L-54 40Z','#7f67ed',null);
  shape('M63 -33L25 -23L22 27L54 40Z','#b364e4',null);
  shape('M-25 -23H25L21 27H-21Z',gradient(-23,27,'#f5edff','#c68bff','#925bfc'),null);
  shape('M-54 40L-21 27L0 104Z','#d48afb',null);
  shape('M54 40L21 27L0 104Z','#7537c9',null);
  shape('M-21 27H21L0 104Z','#f3a3ff',null);
  shape('M-61 -34L-25 -23H25L61 -34M0 -101L-25 -23L-21 27L0 101L21 27L25 -23L0 -101M-53 40L-21 27H21L53 40',null,'#f7edffb9',3);
  b.star(-22,-23,20+6*sin(t*7),'#fff');
  c.restore()
}
// 让纸页随法阵收拢，按可用高度定位水晶与双手。
export function compact(c,b,t,idx,hands,width,room,remaining,drop=0) {
  const [color,gold]=tone[idx],base=ease(remaining/.64);
  const prayer=ease(t/.48)*base;
  // 退场只放下双手，魔法阵和水晶保持各自的运动轨迹。
  c.save();c.globalAlpha*=prayer;if(hands)c.drawImage(hands,0,95*(1-prayer)+drop,1330,1182);c.restore();
  // 展开速度与召唤相同，延长阵面停留，直到纸片开始汇聚。
  const clock = t < .7 ? t : t < 3.85 ? .7+(t-.7)*1.78/3.15 : 2.48+(t-3.85)*.82;
  c.save();
  // 靠近屏幕上沿时只下移法阵，水晶始终对准双眼之间。
  c.scale(1.33,1.33); c.translate(0,MAGIC_ORIGIN-room);
  drawMagic(c,{i:idx},clock,width);
  c.restore();
  const X=666,Y=772,focus=ease((t-2.32)/1.92),flash=Math.exp(-Math.pow((t-4.28)/.165,2));
  const travel=ease((t-.4)/.8)*(1-ease((t-4.04)/.37));
  // 纸页来自轮廓外侧，前半段留出双眼，后半段沿弧线向中心压缩。
  const places=[[-517,-213],[443,-328],[-330,-406],[503,111],[-440,162],[246,-464],
    [-554,-16],[533,-152],[-239,245],[314,216],[-120,-473],[98,-338],[411,-506],[-487,-492]];
  for(let i=0;i<places.length;i++){
    const k=i*2.4,delay=(i*7%11)*.066;
    const rise=ease((t-.32-delay)/.58),p=ease((t-2.10-delay*1.4)/(2.10-delay*1.22));
    if(!rise||p>=1)continue;
    const [u,v]=places[i];
    // 根据局部进度计算当前路径位置。
    function at(f){
      const d=1-f**2.6, ang=.17*sin(t*1.55+k)+f*1.84;
      const dy=d*(v*cos(ang)+u*sin(ang)+21*cos(t*2+k)+58*(1-rise));
      return [X+d*(u*cos(ang)-v*sin(ang)+22*sin(t*3+k)),Y+(dy>280?280+51*Math.tanh((dy-280)/51):dy)];
    }
    const [x,y]=at(p),size=rise*(1-p**6);
    c.save();c.globalAlpha*=size;
    if(p>.05){
      c.beginPath();
      for(let j=0;j<=8;j++)c.lineTo(...at(Math.max(0,p-j*.014)));
      c.strokeStyle=color+'66';c.lineWidth=9;c.stroke();
      c.strokeStyle='#fff3bbad';c.lineWidth=3;c.stroke();
    }
    c.translate(x,y);c.rotate(.5*sin(k+t*1.92)+p*4.2);
    c.scale(size*(.86+.14*cos(k+t*3)),size);
    if(i<6)page(c,b,i);
    else {
      orb(c,0,0,72,color);
      c.scale(2.05,2.05);c.strokeStyle='#6346ac';c.lineWidth=8.4;c.stroke(glyph(i));
      c.strokeStyle=i%2?gold:'#f3ecff';c.lineWidth=4;c.stroke(glyph(i));
    }
    c.restore();
  }
  for(let i=0;i<27;i++){
    const a=i*2.4+t*.52+focus*1.6,rad=(1-focus)*(.62+.35*sin(i*37+t*.81));
    const x=X+610*cos(a)*rad,y=Y-123*(1-focus)+530*sin(a)*rad;
    const r=travel*(.5+.5*sin(i*15+t*5))*(i%4?12:21);
    glint(c,x,y,r,color,gold);
  }
  const form=ease((t-4.07)/.42),crystal=form*base;
  const cy=Y-form*(16+11*sin((t-4.3)*4));
  if(focus>0 && base>0) {
    c.save();c.globalAlpha*=base;
    orb(c,X,cy,focus*(173+flash*108+15*sin(6*t)),color);
    orb(c,X,cy,focus*(100+flash*94),'#f6daff');
    if(flash>.005) {
      c.globalAlpha*=flash;
      c.strokeStyle='#fffadd';c.lineWidth=7;c.beginPath();c.arc(X,cy,65+ease((t-4.05)/.57)*174,0,tau);c.stroke();
      glint(c,X,cy,142*flash,color,gold);
    }
    c.restore();
  }
  if(crystal>0){
    const s=crystal*(1+.14*Math.exp(-Math.pow((t-4.49)/.14,2)));
    c.save();c.translate(X,cy);c.scale(s,s);gem(c,b,t);c.restore();
    for(let i=0;i<9;i++){
      const a=i*tau/9+.44*t,scale=.78+.2*sin(4*t+i);
      const radius=(106+24*(i%3)+22*sin(i*4+t*3))*form;
      glint(c,X+cos(a)*radius,cy+sin(a)*radius,crystal*scale*(i%3?12:21),color,gold);
    }
  }
}
