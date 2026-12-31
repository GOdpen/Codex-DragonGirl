// 独立的示意菜单，不解析或显示调用参数。使用屏幕方向绘制，人物翻转时文字不镜像。
export function menuFrame(t, remaining = 8 - t){
  // 把动作进度限制在有效区间。
  const clamp=n=>Math.max(0,Math.min(1,n)), smooth=n=>.5-.5*Math.cos(Math.PI*clamp(n));
  const row=smooth((t-1.03)/.22)+smooth((t-1.83)/.22);
  return {row,submenu:t>=2.90,alpha:smooth(t/.28)*(smooth(remaining/.4)),
    enter:smooth((t-2.72)/.36),pulse:1+.03*Math.sin(Math.PI*clamp((t-2.44)/.3))};
}
// 接入时传入应用语言。中文变体共用中文，其余界面使用英文。
export function menuLanguage(locale='zh-CN'){
  return /^zh(?:[-_]|$)/i.test(locale)?'zh':'en';
}
export const menuText={
  zh:[['输出','思考','技能','防御'],['编程开发','写作研究','设计创作','更多']],
  en:[['Output','Think','Skills','Defend'],['Coding','Writing','Design','More']]
};
// 采用本地示例绘制技能菜单，不显示用户调用参数。
export function drawMenu(c,t,brush,locale='zh-CN',remaining){
  const {row,submenu,alpha,enter,pulse}=menuFrame(t,remaining);
  if(!alpha)return;
  const width=588,height=503, x=696,y=58;
  // 取已加载的角色画笔，画风切换时道具与角色同帧更新。
  const {style,shape,gradient}=brush;
  const original=style==='original',enamel=style==='enamel';
  const ink={pencil:'#38213a',papercut:'#291d36',wool:'#372539',knit:'#331f37',enamel:'#291d42'}[style]||'#241c40';
  const rim=enamel?gradient(0,height,'#fff3bf','#c68534','#fff4b4','#e7ae57','#ffefbc'):'#e2d9ff';
  c.save();c.translate(x+width/2,y+height/2+24*(1-alpha));c.scale(pulse,pulse);c.translate(-width/2,-height/2);
  c.lineJoin='round';c.lineCap='round';const opacity=c.globalAlpha*alpha;
  c.globalAlpha=opacity;
  // 绘制圆角菜单底板与选中区域。
  function rect(xx,yy,w,h,r,color,edge,l=3){
    const path=new Path2D();
    path.roundRect(xx,yy,w,h,r);
    shape(path,color,edge??null,l);
  }
  // 按路径绘制技能图形，分别处理填充和轮廓。
  function paint(d,fill,stroke,sw=5){
    const p=new Path2D(d);if(fill){c.fillStyle=fill;c.fill(p)}if(stroke){c.lineWidth=sw;c.strokeStyle=stroke;c.stroke(p)}
  }
  // 按行号绘制技能图标。
  function icon(i,col){
    c.save();c.scale(1.06,1.06);
    // 使用统一描边绘制图标线段。
    const line=(d,w=6)=>paint(d,null,col,w);
    if(i===0){line('M-24 24L-10 10 M-22 -2L2 22 M-15 5L10 -21L26 -26L21 -10L-6 16',6)}
    if(i===1){line('M-9 9C-9 -1 -21 -3 -21 -13A21 20 0 0 1 21 -13C21 -2 9 -2 9 9Z M-8 18H8 M-4 26H4');line('M0 8V-5L-6 -12M0 -5L6 -12',4)}
    if(i===2){paint('M-3 -29Q0 -5 22 -3Q0 3 -3 25Q-8 4 -28 -3Q-8 -6 -3 -29Z',col);line('M16 -27V-15M10 -21H22M18 9V23M11 16H25',4)}
    if(i===3){line('M0 -28Q9 -20 23 -18V-2Q22 16 0 27Q-22 16 -23 -2V-18Q-9 -20 0 -28Z M0 -16V14')}
    if(i===4)line('M-15 -14L-30 0L-15 14M15 -14L30 0L15 14M8 -23L-8 23');
    if(i===5)line('M-25 24L-20 6L10 -24L24 -10L-6 20Z M0 -14L14 0M-19 6L-6 19');
    if(i===6){line('M6 3L24 -21Q26 -27 20 -25L-6 -9Q-14 -4 -5 5Q-1 10 6 3Z M-6 6Q-18 2 -20 14Q-20 21 -26 23Q-5 29 -3 13Z')}
    if(i===7)for(const a of [-19,0,19]){c.fillStyle=col;c.beginPath();c.arc(a,0,5.8,0,Math.PI*2);c.fill()}
    c.restore();
  }
  rect(-4,1,width+8,height+9,37,'#291e4238');
  const bg=c.createLinearGradient(0,0,0,height);bg.addColorStop(0,'#473473d1');bg.addColorStop(1,ink+'cd');
  // 底板、边框和高亮条共用角色材质。保留半透明度，文字图标单独绘制。
  rect(0,0,width,height,34,bg,original?'#241b39':brush.ink,11);
  rect(4,4,width-8,height-8,31,null,rim,enamel?7:6);
  c.save();
  if(style==='knit')c.setLineDash([10,8]);
  rect(17,17,width-34,height-34,21,null,enamel?'#ffe09d':style==='knit'?'#f8d9ef':'#ba9eda',style==='knit'?4:2.7);
  c.restore();
  for(const sx of [0,1])for(const sy of [0,1]){
    c.save();c.translate(sx?width-22:22,sy?height-22:22);c.scale(sx?-1:1,sy?-1:1);
    shape('M-16 0L0 -16L16 0L0 16Z',original?'#ffdda1':brush.light,original?'#554269':brush.ink,3);
    paint('M0 26V50 M26 0H50',null,'#ffdda1',4);c.restore();
  }
  const lang=menuLanguage(locale),en=lang==='en';
  const items=menuText[lang][submenu?1:0];
  const fade=submenu?enter:1-enter;
  c.globalAlpha=opacity*fade;
  c.translate((submenu?1:-1)*(1-fade)*40,0);
  const dy=111,cy=86;
  if(!submenu){
    const line=cy+dy*row;
    const hi=c.createLinearGradient(40,0,550,0);
    hi.addColorStop(0,'#ffe5a8');hi.addColorStop(1,'#fff4db');
    rect(38,line-51,512,102,19,hi,'#ffe9b8',4);
    c.save();c.translate(69+6*Math.sin(t*9),line);
    paint('M-15 -21L14 0L-15 21Z','#724372');c.restore();
  }
  for(let i=0;i<4;i++){
    const selected=!submenu&&Math.round(row)===i;
    const color=selected?'#392451':'#fff4e2';
    c.save();c.translate(0,cy+dy*i);
    c.save();c.translate(submenu?86:149,0);icon(i+(submenu?4:0),selected?'#775284':original?'#ffe1a7':brush.light);c.restore();
    c.fillStyle=color;
    // 短标签只占一行，居中对齐图标。
    c.font=en?'bold '+(submenu?70:72)+'px Georgia,serif':(submenu?'83':'88')+'px "Ma Shan Zheng"';
    c.textBaseline='alphabetic';c.textAlign='left';
    const metrics=c.measureText(items[i]);
    const xx=submenu?146:en?208:230, yy=(metrics.actualBoundingBoxAscent-metrics.actualBoundingBoxDescent)/2;
    if(!selected&&!original){
      c.strokeStyle='#26163496';c.lineWidth=4;
      c.strokeText(items[i],xx,yy,submenu?366:243);
    }
    c.fillText(items[i],xx,yy,submenu?366:243);
    if(!submenu && i===2)paint('M463 -16L482 0L463 16',null,selected?'#70508b':'#cdb5f5',8);
    if(submenu && i===3)paint('M457 -13L472 0L457 13M478 -13L493 0L478 13',null,'#ffdfac',6);
    c.restore();
  }
  c.restore();
}
