import { BONK_HIT, BONK_DURATION } from '../shared/expression.js';

// 把动作进度限制在有效区间。
const clamp = n => Math.max(0,Math.min(1,n));
// 平滑过渡起止帧，避免速度突变。
const ease = n => { const x = clamp(n); return x*x*(3-2*x); };
const tau = 2*Math.PI;

// 沿用召唤的千分宽坐标。入场和绕行共用轨道，整圈结束才向额头俯冲。
export function bonkFrame(ms) {
  const lap = clamp(ms/6800);
  const angle = .56 + tau*(lap-.08*Math.sin(tau*lap)/tau);
  const depth = Math.sin(angle), side = Math.cos(angle);
  const dive = clamp((ms-6800)/(BONK_HIT-6800));
  const age = ms-BONK_HIT;
  const bounce = 1-(1-clamp(age/460))**2;
  const x = 500 + 378*side;
  const y = 208 + 82*depth - 52*side**6 + 14*Math.sin(3*angle);
  const roll = -.12*Math.cos(3*angle);
  return {
    i:2,
    x:x+(596-x)*dive**1.2+68*bounce,
    y:y+(332-y)*dive**2-68*bounce,
    s:(.325+.043*depth)*(1-.22*bounce),
    facing:depth<0?1:-1,
    depth,
    hiddenByHead:depth<0,
    tilt:roll+(-.68-roll)*dive+1.05*bounce,
    alpha:ease(ms/460)*(1-ease(age/490)),
    impact:age>=0,
    burst:Math.sin(Math.PI*clamp(age/430)),
    drool:ease((age-160)/450)*(1-ease((ms-BONK_DURATION+390)/300)),
  };
}

// 碰撞位置在刘海中央。短促的星芒随反弹散开，不绘制法阵或其他分身。
export function paintImpact(c,frame,brush) {
  const {burst}=frame;
  if (burst<=.001) return;
  const {star,ink,light}=brush;
  c.save();
  c.translate(506,384);
  for (const [x,y,r] of [[0,0,52],[-58,-21,18],[40,32,16],[-12,-60,14]]) {
    const scale=.65+.5*burst;
    star(x*scale,y*scale,(r+6)*burst,ink);
    star(x*scale,y*scale,r*burst,light);
    star(x*scale,y*scale,r*.55*burst,'#fffef5');
  }
  c.restore();
}

// 水痕沿脸颊下滑，末端变细后断开。断开的水滴继续下落，留在脸上的细丝回缩。
export function droolFrame(ms) {
  const t = ms-BONK_HIT-160;
  const flow = ease(t/780);
  const stretch = ease((t-800)/560);
  const release = Math.max(0,t-1360);
  const snap = ease(release/195);
  const fall = clamp(release/410);
  const regrow = ease((release-190)/510);
  return {
    length: 9 + flow*25 + stretch*24 - snap*43 + regrow*16,
    neck: 7.5 - 5.8*stretch + 5*snap,
    x: 12*flow + 4*Math.sin(t/265) - 5*snap,
    dropY: 18 + flow*36 + 30*stretch + 28*fall + 96*fall*fall,
    radius: (6 + 11*flow + 3*stretch)*(1-ease((fall-.55)/.45)),
    released: release>0,
    snap,
  };
}

// 只画透明水痕和高光，不画嘴。水痕向右偏一点，尖端始终朝下。
export function paintDrool(c,ms,amount,brush) {
  if (amount<=0) return;
  const {shape,oval,gradient,style}=brush;
  const {length,neck,x,dropY,radius,released,snap}=droolFrame(ms);
  const ink=style==='original'?'#378ca9':style==='enamel'?brush.ink:'#53849d';
  c.save();
  c.translate(708,911);
  c.globalAlpha*=amount;
  const water=gradient(0,length+20,'#bbfaffbc','#72e2eac9','#44c8e0e0');
  // 贴肤的一端微微铺开，以不对称的圆弧过渡到细流。
  const p=new Path2D();
  p.moveTo(-14,1);
  p.bezierCurveTo(-11,-5,0,-8,9,-5);
  p.bezierCurveTo(16,-3,18,4,17,10);
  p.bezierCurveTo(16,14,x+neck-3,length*.67,x+neck,length);
  if (released) {
    p.bezierCurveTo(x+neck+5,length+15,x-neck-6,length+14,x-neck,length);
  } else {
    // 下端还未脱落时，共用一条外轮廓，避免丝线与水滴间出现横线。
    p.bezierCurveTo(x+neck,length+6,x+radius,dropY-radius*.55,x+radius,dropY);
    p.bezierCurveTo(x+radius,dropY+radius*1.36,x-radius,dropY+radius*1.36,x-radius,dropY);
    p.bezierCurveTo(x-radius,dropY-radius*.55,x-neck,length+6,x-neck,length);
  }
  p.bezierCurveTo(x-neck+2,length*.61,-3,12,-9,11);
  p.quadraticCurveTo(-18,10,-14,1);
  shape(p,water,ink,4.6);
  shape('M-7 3 Q-3 0 2 1',null,'#f3ffff',4.6);
  if (length>30) {
    const glint=new Path2D();
    glint.moveTo(6,13);
    glint.quadraticCurveTo(7,20,x-2,length*.65);
    shape(glint,null,'#e6ffffda',3.6);
  }
  if (radius>0) {
    // 滴落后颈部逐渐变圆，掠过衣领时淡出。
    const dx=released ? 12+4*Math.sin(1360/265) : x;
    c.translate(dx,dropY);
    if (released) {
      c.globalAlpha*=radius/20;
      const drip=new Path2D();
      drip.moveTo(0,-radius*(1.44-.44*snap));
      drip.bezierCurveTo(radius*.26,-radius*.85,radius,-radius*.7,radius,0);
      drip.bezierCurveTo(radius,radius*1.36,-radius,radius*1.36,-radius,0);
      drip.bezierCurveTo(-radius,-radius*.7,-radius*.26,-radius*.85,0,-radius*(1.44-.44*snap));
      shape(drip,gradient(-radius,radius,'#98f4ffdb','#47cbe2e6'),ink,4.6);
    }
    oval(-radius*.37,0,radius*.20,radius*.37,'#f4ffff',null,0);
    oval(radius*.22,radius*.58,radius*.29,radius*.11,'#bfffff',null,0);
  }
  c.restore();
}
