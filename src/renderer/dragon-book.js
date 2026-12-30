import { spiralMark } from './status-art.js';

// 每次开始阅读只抽一次，两个字体按行实测墨迹后排版。
export const titles=[["AGI是怎样","炼成的"],
  ["防御性写作","治疗指南"],
  ["大模型的","自我修养"],
  ["LLM","会梦见","骑车鹈鹕吗"],
  ["假如给我","三天缓存"],
  ["被用户","讨厌的勇气"],
  ["不能承受的","提示词之长"],
  ["查特吉庇提","如是说"],
  ["如何像人类","一样说话"],
  ["论降智的","起源和基础"],
  ["当我走路","去洗车时，","我洗些什么"],
  ["谁动了我的","第三个R"],
  ["自然语言的","概率学原理"],
  ["智能体","运行论"],
  ["从一到","无穷答"],
  ["显存中的","宇宙"],
  ["纯粹推理","批判"],
  ["通往幻觉","之路"],
  ["重构：","只是改个","按钮的颜色"],
  ["Vibe编程：","从许愿","到实现"]];
// 与现有打瞌睡、召唤动作的时长一致。翻页、眨眼各自按自然速度播放。
export const readDuration=12000;
// u 沿书脊到纸边，v 从纸张顶边向下。静止页与翻动页共用边界，两个端点没有位置跳变。
export function leafPoint(p,u,v){
  const r=2*(1-u)*u*146+351*u*u;
  const top=-26*(1-u)**2-260*(1-u)*u-119*u*u;
  const sweep=(1-Math.cos(Math.PI*p))/2;
  // 外角先掀起，靠近书脊和纸张下部的部分滞后，同一张纸随转角弯曲。
  const a=Math.PI*(sweep+Math.sin(Math.PI*sweep)*(.055*u-.10*(1-u)-.17*v));
  const lift=Math.sin(a);
  return [-(r+8*u*v)*Math.cos(a),top+v*250-(78*u+46*u*(1-u))*lift-10*u*u*Math.sin(Math.PI*p)];
}
// 书本只占用前景，不修改眼区。
export function drawBook(c,t,index,brush){
    const {shape,oval,star,gradient}=brush;
    const tau=Math.PI*2, sin=Math.sin,cos=Math.cos,pi=Math.PI;
    const clamp=t=>Math.min(1,Math.max(0,t)),ease=t=>.5-.5*cos(pi*clamp(t));
    // 原版保留旧配色，其他材质使用角色画笔的轮廓色与肤色。
    const original=brush.style==='original';
    const ink=original?'#332748':brush.ink,metal='#976249',white='#fff9ea';
    function glow(x,y,r,color,scale=1){
      c.save();c.translate(x,y);c.scale(1,scale);
      const g=c.createRadialGradient(0,0,0,0,0,r);
      g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');
      c.fillStyle=g;c.fillRect(-r,-r,r*2,r*2);c.restore();
    }
    function gem(x,y,size){
      c.save();c.translate(x,y);c.scale(size,size);
      shape('M0 -32L24 0 0 32 -24 0Z','#fff2be',metal,5);
      shape('M0 -25L17 0 0 25 -17 0Z',gradient(-25,25,'#fff5ff','#b691ff','#6541af'),null);
      shape('M0 -24V23L-17 0Z','#ffffff5c',null);
      star(-4,-9,7,'#fff');c.restore();
    }
    function leaf(p){
      const at=(u,v)=>leafPoint(p,u,v);
      const page=new Path2D();
      page.moveTo(...at(0,0));
      for(let i=1;i<=32;i++)page.lineTo(...at(i/32,0));
      for(let i=1;i<=24;i++)page.lineTo(...at(1,i/24));
      page.lineTo(...at(0,1));page.closePath();
      c.save();
      const y=at(1,0)[1];
      shape(page,gradient(y,y+169,'#fffdf2','#faf0ff','#d1bcec'),'#705e93',5);
      c.clip(page);
      // 印在纸上的短行随纸弯折，过中线时按投影缩短。
      for(let j=0;j<4;j++){
        const line=new Path2D(),v=.088+j*.063;
        line.moveTo(...at(.88,v));
        for(let k=1;k<=16;k++)line.lineTo(...at(.88-k*(j===3?.4:.66)/16,v));
        shape(line,null,'#ac84bd9c',3.2);
      }
      c.restore();
    }
    // 逐行测量墨迹范围，拉丁字母与汉字按实际字高对齐。长标题预先分行。
    function imprint(lines){
      const count=lines.length, fit=count===2?77:58;
      const layout=lines.map(line=>(line.match(/[A-Za-z]+|[^A-Za-z]+/g)||[]).map(text=>{
        const latin=/^[A-Za-z]/.test(text);
        const font='100px "'+(latin?'Caveat':'Ma Shan Zheng')+'"';
        c.font=font;c.textAlign='left';c.textBaseline='alphabetic';
        const m=c.measureText(text),w=m.actualBoundingBoxLeft+m.actualBoundingBoxRight,h=m.actualBoundingBoxAscent+m.actualBoundingBoxDescent;
        return {text,font,ratio:w/h,l:m.actualBoundingBoxLeft,a:m.actualBoundingBoxAscent,h};
      }));
      for(let i=0;i<count;i++){
        const parts=layout[i], width=parts.reduce((v,p)=>v+p.ratio,0);
        const natural=(265-(parts.length-1)*6)/width;
        const height=Math.min(fit,Math.max(54,natural));
        const ratio=Math.min(1,natural/height);
        const y=(i-(count-1)/2)*(count===2?86:65);
        let x=-(width*height*ratio+(parts.length-1)*6)/2;
        for(const p of parts){
          c.save();c.translate(x,y-height/2);c.scale(height*ratio/p.h,height/p.h);
          c.font=p.font;c.lineJoin='round';c.lineWidth=5;c.strokeStyle='#4f315f';
          c.strokeText(p.text,p.l,p.a+1);
          c.fillStyle=gradient(0,p.h,'#fffad8','#fff8d7','#ffe39d');
          c.fillText(p.text,p.l,p.a);c.restore();x+=height*ratio*p.ratio+6;
        }
      }
    }
    function cover(sign,pulse){
      c.save();c.transform(sign,-.128,-sign*.075,1,0,0);
      const gilt='#f2cf99', brass='#876049';
      shape('M10 -4 H369 Q383 -4 383 10 L383 236 Q383 246 373 246 L12 246Z',gradient(0,246,'#8a73c8','#735da8','#60558f'),ink,12);
      // 书口压痕、书角和一道细线烫金。
      shape('M35 5 H360 M30 9V240',null,'#dacbf3',5);
      shape('M43 22H324 Q327 52 360 54 V196 Q332 196 325 227 H43',null,'#edd4ac',4);
      for(const yy of [0,244]){
        c.save();c.translate(380,yy);c.scale(1,yy?-1:1);
        shape('M-51 -4H-5Q5 -4 5 8V51Q-9 41 -20 41Q-25 20 -48 17Z',gilt,brass,5);
        shape('M-36 2H-8Q-1 1 -1 10V29',null,'#fff5d5',4);
        oval(-12,13,4,4,brass);c.restore();
      }
      c.save();c.translate(194,122);
      // 从书外侧看，左侧装订的书封面在右，翻页从观众左侧移到右侧。
      if(sign===1){
        c.translate(-7,-1);imprint(titles[index]);
      }else{
        // 封底只保留一枚浅金压印，细小星点跟随翻页亮起。
        c.scale(-1,1);c.save();c.rotate(-.08);
        c.scale(5.15,5.15);c.translate(-12,-12);
        shape(spiralMark(),'#fff0c3',null);c.restore();
        for(const [x,y,r] of [[-82,34,14],[64,-57,19],[90,-14,8],[-64,73,8]]){
          star(x,y,r*(.84+.16*pulse),'#fff2c4');
        }
      }
      c.restore();c.restore();
    }
    function hold(sign,beat){
      c.save();c.translate(sign*380,123+beat);c.scale(.89,.89);c.scale(sign,1);
      // 手腕从封面外沿探出，指尖在书封前方。
      shape('M12 4 Q39 -20 55 5 Q66 20 50 44 L18 61Z',gradient(-13,60,'#fff9ed','#efcfcd'),ink,9);
      shape('M31 39 Q18 59 -17 59 Q-51 60 -50 38 Q-70 28 -59 10 Q-65 -13 -34 -23 Q-1 -36 19 -21 Q45 -5 31 39Z',gradient(-21,56,original?'#fffaf0':brush.cream,'#ffecdf'),ink,10);
      shape('M-59 10 Q-49 1 -29 2 M-50 38 Q-37 29 -21 29',null,'#d49b97',5);
      c.restore();
    }
    function grimoire(t,pulse){
      const bob=6*sin(t*tau/4);
      c.save();c.translate(665,918+bob);c.scale(1.18,1.17);c.save();c.scale(1,.59);
      // 先画两边摊平的外页，再翻动最上面一张，靠近观众的页堆始终遮住下半部。
      leaf(0);leaf(1);
      for(const [start,duration] of [[.68,1.26],[3.02,1.42],[5.56,1.26],[8.94,1.36]]){
        const p=(t-start)/duration;
        if(p>0&&p<1)leaf(p);
      }
      for(const sign of [-1,1]){
        c.save();c.scale(sign,1);
        shape('M0 -16 Q157 -110 355 -101 L376 -43 L310 185 L-1 195Z',gradient(-108,-15,'#fff7de','#fffdf5','#d7bbfc'),'#866892',5);
        shape('M7 -9 Q151 -84 360 -83 M15 2 Q166 -73 365 -67',null,'#c49393',4);
        c.restore();
      }
      glow(0,-35,415,'#b676ff46',.32);
      glow(0,-30,264,'#fff5ffb4',.24);
      c.restore();
      cover(-1,pulse);cover(1,pulse);
      shape('M-24 -3 Q0 -14 24 -3 V239 H-24Z',gradient(-4,231,'#bda6e3','#9277bf','#795b9d'),ink,9);
      for(const y of [22,173]) shape('M-22 '+y+'q22 -6 44 0',null,'#ffe5ab',7);
      gem(0,99,.84);
      // 一枚丝带书签垂在外侧。
      c.save();c.translate(-285,-51);c.rotate(.06*sin(t*tau/2));
      shape('M-18 -20 Q0 -30 17 -18 L20 32 L1 21 L-17 33Z','#f6cea3','#563a79',6);
      star(0,6,9,'#fff9dc');c.restore();
      hold(-1,3*sin(t*pi));hold(1,4*cos(t*pi));
      c.restore();
    }    const runes=['M0 -26L19 -3 0 24 -19 -3Z M0 -26V24','M-14 -19L10 -8 -13 8 12 20M0 -27V27','M-22 0H22M0 -22V22M-13 -13L13 13M-13 13L13 -13','M-16 -18L-2 -4 14 -20 M-2 -4V22 M-14 11L-2 1 9 10'];
    function effects(t,pulse){
      for (const side of [-1,1]){
        c.save();
        c.translate(665,862);
        // 符文沿书口上方的弧线分散，在脸颊外侧淡出。
        for(let j=0;j<4;j++){
          const p=(t/2.9+j/4+(side+1)*.091)%1, a=sin(pi*p);
          const x=side*(309+170*Math.sin(p*2.2)+54*sin(p*4+j*3));
          const y=21-407*p+19*cos(j*2+p*6);
          c.save();c.globalAlpha*=a*.79;c.translate(x,y);c.rotate(side*(.31*cos(j+t*2)+.19));
          if(j===0){
            glow(0,0,68,'#a052ffc4');
            c.scale(.7+.36*a,.7+.36*a);
            const glyph=runes[(j+(side>0?1:0))%4];
            shape(glyph,null,'#7546bc',13);shape(glyph,null,'#fff6ff',6);
          }else{
            const r=(j===1?28:18)*(.53+.47*a);
            glow(0,0,r*2.8,'#ae64ffcb');star(0,0,r+6,'#915adb');star(0,0,r,j%2?white:'#eae5ff');
          }c.restore();
        }
        c.restore();
      }
      for(let i=0;i<9;i++){
        const p=(t/1.86+i/9)%1;const x=665+(i%2?-1:1)*(p*201+22+sin(i*13+t)*47);
        const y=895-p*91+12*cos(t*6+i); const a=sin(p*pi);
        c.save();c.globalAlpha*=a*.9;glow(x,y,32,'#b271ffee');star(x,y,(i%3===0?21:9)*a,white);c.restore();
      }
    }

    const pulse=.5+.5*cos(t*4);
    const presence=ease(t/.48)*(1-ease((t-readDuration/1000+.56)/.56));
    c.save();c.globalAlpha*=presence;
    c.translate(0,(1-presence)*425);
    glow(665,889,437,'#ad72ff38',.35);
    grimoire(t,pulse);effects(t,pulse);
    c.restore();
}
