// 极其猫 · 小屋用独立模块。由 source/build-room.mjs 按依赖顺序生成。

// 封装 shade 部件。
const JC_shade=(()=>{
// 只在创建网格时计算柔和的接触阴影。导出 GLB 后仍保留衣领、发束与皮肤之间的明暗关系。
const W=151,H=195,D=137,STEP=5;
const origin=[72,6,73],ratio=700/STEP;
const skip=new Set(['Eyes','Embroidery','Crystals']);

// 将毫米级曲面离散进稀疏的占用格。每个格子只记录可见面所属的编号，描边壳不参与投影。
function fill(cells,mesh,range) {
  const {first,last,key}=range;
  const idx=mesh.idx,p=mesh.p;
  for(let k=first;k<last;k+=3){
    const i=3*idx[k],j=3*idx[k+1],h=3*idx[k+2];
    const ox=p[i]*ratio+origin[0],oy=p[i+1]*ratio+origin[1],oz=p[i+2]*ratio+origin[2];
    const ax=(p[j]-p[i])*ratio,ay=(p[j+1]-p[i+1])*ratio,az=(p[j+2]-p[i+2])*ratio;
    const bx=(p[h]-p[i])*ratio,by=(p[h+1]-p[i+1])*ratio,bz=(p[h+2]-p[i+2])*ratio;
    const n=Math.max(1,Math.ceil(1.27*Math.max(Math.abs(ax),Math.abs(ay),Math.abs(az),Math.abs(bx),Math.abs(by),Math.abs(bz))));
    for(let r=0;r<=n;r++)for(let s=0;s<=n-r;s++){
      const x=(ox+(ax*r+bx*s)/n)|0,y=(oy+(ay*r+by*s)/n)|0,z=(oz+(az*r+bz*s)/n)|0;
      cells[x+W*(y+H*z)]=key;
    }
  }
}

// 用均匀球面方向构造顶点法向的可见半球，每条射线只看最近的一层遮挡。
function exposure(cells,mesh,range,rays) {
  const {start,count,key,w,h,wrap}=range,p=mesh.p,n=mesh.n;
  let out=new Float32Array(count),buffer=new Float32Array(count);
  for(let i=0;i<count;i++){
    const j=3*(start+i),nx=n[j],ny=n[j+1],nz=n[j+2];
    const x=p[j]*ratio+origin[0]+nx*.56,y=p[j+1]*ratio+origin[1]+ny*.56,z=p[j+2]*ratio+origin[2]+nz*.56;
    let sum=0,total=0;
    for(let k=0;k<rays.length;k+=3){
      const dx=rays[k],dy=rays[k+1],dz=rays[k+2],d=nx*dx+ny*dy+nz*dz;
      if(d<=.08)continue;
      total+=d;
      for(let r=.68;r<10;r+=.89){
        const ext=cells[((x+dx*r)|0)+W*(((y+dy*r)|0)+H*((z+dz*r)|0))];
        if(ext&&ext!==key){sum+=d*(1-r/10);break;}
      }
    }
    out[i]=sum/Math.max(total,1);
  }
  // 在同一连续曲面上平滑几次，不跨发片或材质边界扩散阴影。
  for(let pass=0;pass<3;pass++){
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      const index=i+w*j;
      const left=i?index-1:wrap?index+w-1:index,right=i<w-1?index+1:wrap?index-w+1:index;
      const top=j?index-w:index,down=j<h-1?index+w:index;
      buffer[index]=.40*out[index]+.15*(out[left]+out[right]+out[top]+out[down]);
    }
    const tmp=out;out=buffer;buffer=tmp;
  }
  return out;
}

// 采用有色环境遮蔽，内层头发和白色布料保持柔和的灰紫调。
function shade(parts) {
  const cells=new Uint16Array(W*H*D);
  const rays=new Float32Array(3*40);
  for(let i=0;i<40;i++){
    const y=(i+.5)/20-1,v=Math.sqrt(1-y*y),theta=i*2.3999632;
    rays.set([v*Math.cos(theta),y,v*Math.sin(theta)],3*i);
  }
  let ordinal=1;
  for(const piece of parts)for(const range of piece.ranges){
    range.key=ordinal++;
    if(skip.has(piece.name)||range.count<150)continue;
    fill(cells,piece,range);
  }
  for(const piece of parts){
    if(skip.has(piece.name))continue;
    const factor=({Face:.405,Hair_Crown:.14,Hair_Locks:.17,Hair_Front:.32,Hair_Flow:.34,Hair_Buns:.239,Pendant:.17,Shoes:.421,CatTail:.49})[piece.name]??.49;
    for(const range of piece.ranges){
      if(range.count<74)continue;
      const ao=exposure(cells,piece,range,rays);
      for(let i=0;i<range.count;i++){
        const j=(range.start+i)*3;
        // 后脑上多束发根彼此贴合。共用的暗部不在搭接处重复压暗。
        const y=905-700*piece.p[j+1],z=700*piece.p[j+2];
        const smooth=Math.max(0,Math.min(1,(y-433)/121));
        const weight=smooth*smooth*(3-2*smooth);
        const merge=piece.name==='Hair_Crown'||piece.name==='Hair_Flow';
        const h=merge&&z<-16?.025+.975*weight:1;
        const d=h*ao[i]*factor*(range.tone?(piece.name==='Face'?.095:.29):1);
        piece.c[j]*=1-d*.88;piece.c[j+1]*=1-d*1.025;piece.c[j+2]*=1-d*.74;
        // 沿着发束的 S 形走向铺冷紫色暗面。仅作用在朝前的披发，保留背后的通透渐变。
        if(piece.name==='Hair_Flow'&&y>426){
          const x=Math.abs(700*piece.p[j]),f=piece.n[j+2];
          const path=165+58*Math.sin((y-553)*.0201)+20*Math.sin((y-531)*.038);
          const diff=x-path;
          const ramp=Math.max(0,Math.min(1,Math.min((y-430)/82,(779-y)/66,(x-95)/38,f*2.1)));
          const shadow=ramp*(.277*Math.exp(-((diff/29)**2))+.142*Math.exp(-(((diff-30)/22)**2)));
          piece.c[j]*=1-shadow;piece.c[j+1]*=1-shadow*.94;piece.c[j+2]*=1-shadow*.34;
        }
      }
    }
  }
}

return {shade};
})();

// 封装 skin 部件。
const JC_skin=(()=>{
// 色卡是面部基准色。耳廓、腮红、眉色、手与腿各自保留原有的明暗差和线稿。
const skinPalette=[
  {name:'原画',hex:'#fde5db'},
  {name:'瓷白',hex:'#fff2e9'},
  {name:'冷白',hex:'#f2e5ec'},
  {name:'白桃',hex:'#ffd5d2'},
  {name:'杏仁',hex:'#f2c6a4'},
  {name:'小麦',hex:'#cf9575'},
  {name:'可可',hex:'#995f4d'}
];
const cache=new WeakMap();

// 校验颜色值，非法的本地记录自动回到原画颜色。
function safeTone(value){
  return typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value)?value.toLowerCase():skinPalette[0].hex;
}

// 三个通道均在 sRGB 中计算明暗，再写回 Three.js 要求的线性颜色。
function toSRGB(t){return t<=.0031308?12.92*t:1.055*t**(1/2.4)-.055;}
// 转换时限制亮部溢出。
function toLinear(t){const v=Math.max(0,Math.min(1,t));return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}
// 从十六进制标识提取线性浮点计算所需的三通道基准值。
function color(value){return [1,3,5].map(i=>parseInt(value.slice(i,i+2),16)/255);}

// 缓存不可变的初始色。不连续累乘，来回切换颜色不会改变原来的着色。
function setSkinTone(model,value) {
  let original=cache.get(model);
  if(!original){
    const pieces=[];
    model.traverse(o=>{
      const map=o.userData?.skinMap;
      if(!o.isMesh||!map?.length)return;
      const attr=o.geometry.attributes.color;
      pieces.push({attr,map,base:attr.array.slice()});
    });
    original={pieces,hex:safeTone(model.userData.skinTone)};cache.set(model,original);
  }
  const next=safeTone(value),target=color(next),old=color(original.hex);
  for(const {attr,map,base} of original.pieces){
    for(let k=0;k<map.length;k+=3){
      const first=map[k]*3,last=first+map[k+1]*3,zone=map[k+2];
      // 腮红和眉毛保留少量暖色，使深肤色下仍有清晰的面部神态。
      const mix=zone===2?.82:zone===3?.73:1;
      for(let j=first;j<last;j++){
        const c=j%3;
        const v=toSRGB(base[j]);
        const ratio=target[c]/Math.max(.0039,old[c]);
        attr.array[j]=next===original.hex?base[j]:toLinear(v*((1-mix)+mix*ratio));
      }
    }
    attr.needsUpdate=true;
  }
  model.userData.skinTone=next;
  return next;
}

return {safeTone,setSkinTone,skinPalette};
})();

// 封装 atelier 部件。
const JC_atelier=(()=>{
const {shade} = JC_shade;

// 坐标以用户的 1672 × 941 设定稿为准，横轴原点在正面中央，纵轴向下，深度朝前。
// 进入骨架与网格时统一换成以米为单位的右手坐标，足底在 Y=0。
const U = 1 / 700, FLOOR = 905, TAU = Math.PI * 2;
const {sin,cos,exp,abs,pow,sqrt,PI,min,max,hypot,sign} = Math;

// 把插值量限制在两个端点内。
function sat(x) { return Math.max(0, Math.min(1, x)); }
// 平滑过渡用于形体起伏、骨骼权重和阴影边缘。
function smooth(a,b,x) { const f=sat((x-a)/(b-a)); return f*f*(3-2*f); }
// 计算区间内的标量插值。
function mix(a,b,t) {return a+(b-a)*t;}
// 保留符号的幂用于圆角方形截面。
function sp(x,k) {return sign(x)*pow(abs(x),k);}
// 构造局部软光或凹凸。
function bell(x,s) {return exp(-x*x/(s*s));}
// 三维向量相加。
function add(a,b) {return [a[0]+b[0],a[1]+b[1],a[2]+b[2]];}
// 三维向量相减。
function sub(a,b) {return [a[0]-b[0],a[1]-b[1],a[2]-b[2]];}
// 三维向量缩放。
function mul(a,s) {return [a[0]*s,a[1]*s,a[2]*s];}
// 向量内积。
function dot(a,b) {return a[0]*b[0]+a[1]*b[1]+a[2]*b[2];}
// 叉乘用于建立沿发束移动的局部坐标系。
function cross(a,b) {return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];}
// 归一化，并为末端极小的截面提供备选方向。
function unit(a,fallback=[0,1,0]) {const h=hypot(...a);return h>1e-9?mul(a,1/h):fallback;}
// 在两个坐标或颜色之间过渡。
function blend(a,b,t) {return add(a,mul(sub(b,a),sat(t)));}
// 将设计图坐标变为模型局部位置。
function xyz(p) {return [p[0]*U,(FLOOR-p[1])*U,p[2]*U];}
// 将模型局部位置还原到设计稿坐标，便于形变与验收共用。
function paper(p) {return [p[0]/U,FLOOR-p[1]/U,p[2]/U];}

// 使用连续的三次样条控制发丝、布褶和体型截面；半径可单独指定为零收尖。
function curve(nodes,t,loop=false) {
  const len=nodes.length,f=loop?((t%1+1)%1)*len:sat(t)*(len-1);
  const i=Math.floor(f),s=f-i;
  // 开曲线在两端复制控制点，闭曲线首尾相连。
  const get=k=>nodes[loop?(k+len)%len:Math.max(0,Math.min(len-1,k))];
  const a=get(i-1),b=get(i),c=get(i+1),d=get(i+2);
  // 各维度共用同一段的切线，截面随路径连续变化。
  return b.map((q,j)=>q+0.5*s*((c[j]-a[j])+s*((2*a[j]-5*q+4*c[j]-d[j])+s*(3*(q-c[j])+d[j]-a[j]))));
}
// 通过高度索引非均匀的剖面控制点。用单调 Hermite 插值防止局部隆起。
function section(rows,y) {
  const end=rows.length-1;
  if(y<=rows[0][0])return rows[0];
  if(y>=rows[end][0])return rows[end];
  let i=1;
  while(y>rows[i][0])i++;
  const a=rows[i-1],b=rows[i],span=b[0]-a[0],t=(y-a[0])/span;
  // 相邻斜率异号时压平局部极值。
  function slope(k,j) {
    const l=rows[k-1],m=rows[k],r=rows[k+1];
    if(!l)return (r[j]-m[j])/(r[0]-m[0]);
    if(!r)return (m[j]-l[j])/(m[0]-l[0]);
    const p=(m[j]-l[j])/(m[0]-l[0]),q=(r[j]-m[j])/(r[0]-m[0]);
    return p*q<=0?0:2*p*q/(p+q);
  }
  // 计算独立的宽度、前深、后深等变量。
  return a.map((v,j)=>j?mix(v,b[j],t*t*(3-2*t))+span*t*(1-t)*((1-t)*slope(i-1,j)-t*slope(i,j)):y);
}

// 颜色采用画稿 sRGB 定义，写入顶点时再转线性空间。
function rgb(hex) {return [hex>>16&255,hex>>8&255,hex&255];}
// 明暗渐变采用受控的漫反射和小范围环境遮蔽，避免模型导入后随曝光漂白。
function paint(shadow,light,bias=0) {
  const lo=rgb(shadow),hi=rgb(light);
  // 灯光来自左上方，背面保留微弱的天光。
  return (p,n)=>blend(lo,hi,.42+bias-.21*n[0]+.48*n[1]+.29*n[2]);
}
// 混合相邻骨骼，返回稀疏权重表。
function between(a,b,t) {return t<=0?a:t>=1?b:{[a]:1-t,[b]:t};}
// 沿关节链插值权重。
function along(names,t) {
  const k=sat(t)*(names.length-1),idx=Math.min(names.length-2,Math.floor(k));
  return between(names[idx],names[idx+1],k-idx);
}
// 求截面局部坐标轴。固定参考向量保证首尾不产生翻转。
function frame(tangent,ref=[0,0,1]) {
  const dir=unit(tangent),u=unit(cross(dir,ref),[1,0,0]);
  return [u,unit(cross(u,dir),[0,0,1])];
}
// 按 sRGB 曲线转存线性顶点色。
function linear(value) {
  const v=sat(value/255);return v<=.04045?v/12.92:pow((v+.055)/1.055,2.4);
}
// 取常数或逐顶点定义的属性。
function attr(a,p,n,u,v) {return typeof a==='function'?a(p,n,u,v):a;}

// 组装器把零件按可编辑的部位合并，所有部件共用一套骨架。
class Atelier {
  // 创建空角色。detail 控制曲面采样密度，保持轮廓和骨骼定义不变。
  constructor(T,detail=1) {
    this.T=T;this.detail=detail;this.root=new T.Group();this.root.name='JiqiCat';
    this.bones=[];this.joints={};this.anchor={};this.pieces=[];this.lookup=new Map();
    this.ink=0x483448;
  }
  // 关节位置以静止站姿的全局设计坐标指定，导出时转换成局部父子变换。
  joint(id,parent,point) {
    if(id in this.joints)throw Error('关节重名 '+id);
    const b=new this.T.Bone();b.name=id;
    const pos=xyz(point);
    b.position.fromArray(parent?sub(pos,this.anchor[parent]):pos);
    b.userData.joint=id;
    (parent?this.joints[parent]:this.root).add(b);
    this.lookup.set(id,this.bones.length);this.bones.push(b);
    this.joints[id]=b;this.anchor[id]=pos;
    return b;
  }
  // 切换可独立查看和编辑的网格组。
  part(name,skin='Head') {
    this.mesh={name,skinMap:[],ranges:[],p:[],n:[],c:[],w:[],j:[],idx:[]};this.pieces.push(this.mesh);
    this.bind=skin;
  }
  // 将单个曲面合进当前的蒙皮网格。反向外壳仅在轮廓处显露出原画的墨线。
  surface(cols,rows,fn,style={}) {
    const {wrap=true,loop=false,reverse=false,color=0xffffff,skin=this.bind,edge=0,ink=this.ink}=style;
    const m=this.mesh;
    const nx=Math.max(3,Math.round(cols*this.detail)),ny=Math.max(loop?4:1,Math.round(rows*this.detail));
    const w=nx+(wrap?0:1),h=ny+(loop?0:1),count=w*h,start=m.p.length/3;
    const pos=[],norm=[],isEdge=!!edge;
    m.ranges.push({start,count,w,h,wrap,first:m.idx.length,last:m.idx.length+nx*ny*6,tone:style.tone??0});
    // 只登记皮肤正面的着色范围，所有描边、衣服和眼睛都不参与换色。
    if(style.tone)m.skinMap.push(start,count,style.tone);
    // 曲面网格坐标只采样一次，闭合边在索引里共用顶点。
    for(let j=0;j<h;j++)for(let i=0;i<w;i++)pos.push(fn(i/nx,j/ny));
    // 计算连续法向，设定稿中的 Y 轴与模型内的 Y 轴相反。
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      const id=j*w+i;
      const l=i?id-1:wrap?id+w-1:id,r=i<w-1?id+1:wrap?id+1-w:id;
      const t=j?id-w:loop?id+count-w:id,b=j<h-1?id+w:loop?id+w-count:id;
      const v=unit(cross(sub(pos[r],pos[l]),sub(pos[b],pos[t])),[0,j===0?-1:1,0]);
      norm.push(mul([v[0],-v[1],v[2]],reverse?-1:1));
    }
    // 在生成曲面时烘入手绘色块。轮廓层用相同的骨骼权重，动作时跟随形体。
    for(let out=0;out<=(isEdge?1:0);out++){
      for(let j=0;j<h;j++)for(let i=0;i<w;i++){
        const id=j*w+i,u=i/nx,v=j/ny,p=pos[id],n=norm[id];
        // 让收笔处也保留极细的壳间距，避免路径追踪器把正反两层当作重合面。
        const stroke=out?attr(edge,p,n,u,v):0;
        // 凹面可指定负笔宽，把辅助层藏入实体内部，杜绝凹面反向遮住表皮。
        const d=out?(stroke<0?-Math.max(.25,-stroke):Math.max(.25,stroke))*U:0;
        m.p.push(...add(xyz(p),mul(n,d)));
        m.n.push(...(out?mul(n,-1):n));
        const tint=attr(out?ink:color,p,n,u,v),c=typeof tint==='number'?rgb(tint):tint;
        m.c.push(linear(c[0]),linear(c[1]),linear(c[2]));
        const weights=attr(skin,p,n,u,v);
        let joints=[0,0,0,0],ws=[0,0,0,0],sum=0,k=0;
        // 限制单顶点最多四个非零权重，便于标准 glTF 加载器使用。
        for(const [name,weight] of typeof weights==='string'?[[weights,1]]:Object.entries(weights)){
          // 忽略扇区交界处的浮点尾差，防止浏览器和离线导出为同一顶点排出不同的关节顺序。
          if(weight<1e-12)continue;
          if(k>=4||!this.lookup.has(name))throw Error(m.name+' 权重错误 '+name);
          joints[k]=this.lookup.get(name);ws[k]=weight;k++;sum+=weight;
        }
        if(!sum)throw Error('缺少骨骼 '+m.name);
        m.j.push(...joints);for(const val of ws)m.w.push(val/sum);
      }
      // 向内的描边壳只画背面。每个三角形在两个层上绕序相反。
      const flip=Boolean(out)!==Boolean(reverse),o=start+out*count;
      for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
        const a=j*w+i+o,b=j*w+(i+1)%w+o,c=((j+1)%h)*w+i+o,d=((j+1)%h)*w+(i+1)%w+o;
        if(flip)m.idx.push(a,b,c,b,d,c);else m.idx.push(a,c,b,b,c,d);
      }
    }
  }
  // 给星石写入带独立法线的平切面，边缘与中心可以有不同的反射色，保持尖角不随精度丢失。
  facet(pts,colors,skin=this.bind,reverse=false) {
    const mesh=this.mesh,base=mesh.p.length/3;
    const a=xyz(pts[0]),b=xyz(pts[1]),c=xyz(pts[2]);
    const normal=unit(cross(sub(b,a),sub(c,a)));
    const face=reverse?normal:mul(normal,-1);
    const shades=Array.isArray(colors)?colors:[colors,colors,colors];
    for(let i=0;i<3;i++){
      const p=pts[i],paint=rgb(shades[i]);
      mesh.p.push(...xyz(p));mesh.c.push(...paint.map(linear));mesh.n.push(...face);
      const links=attr(skin,p,face,0,0);
      const items=typeof links==='string'?[[links,1]]:Object.entries(links).filter(q=>q[1]>1e-12);
      if(!items.length||items.length>4)throw Error('星石权重无效');
      const sum=items.reduce((k,q)=>k+q[1],0);
      for(let j=0;j<4;j++){
        const pair=items[j],id=pair?this.lookup.get(pair[0]):0;
        if(id==null)throw Error('找不到星石关节');
        mesh.j.push(id);mesh.w.push(pair?pair[1]/sum:0);
      }
    }
    if(reverse)mesh.idx.push(base,base+1,base+2);else mesh.idx.push(base,base+2,base+1);
  }
  // 按一系列圆形、椭圆形截面构成带褶或偏心的放样实体。
  loft(nodes,style={},cols=32,rows=24) {
    // 补齐省略的偏心量，防止样条切线含有空值。
    const sections=nodes.map(([y,w,d,z=0,x=0])=>[y,w,d,z,x]);
    // 截面按 Y、水平半径、深度半径、深度中心、水平中心排列。
    this.surface(cols,rows,(u,v)=>{
      const [y,w,d,z,x]=curve(sections,v);
      const a=u*TAU,e=style.exponent??1;
      const p=[x+max(.05,w)*sp(sin(a),e),y,z+max(.05,d)*sp(cos(a),e)];
      return style.warp?style.warp(p,a,v):p;
    },style);
  }
  // 椭球只承担圆弧收口，保持极点邻接，避免法线异常。
  oval(center,radii,style={},cols=20,rows=12) {
    // 纬度扣掉很小一段，避免极点退化。
    this.surface(cols,rows,(u,v)=>{
      const t=TAU*u,a=.001+v*(PI-.002),s=sin(a);
      const p=[center[0]+radii[0]*s*sin(t),center[1]-radii[1]*cos(a),center[2]+radii[2]*s*cos(t)];
      return style.warp?style.warp(p,t,v):p;
    },style);
  }
  // 在三维曲线路径上放样，用双半径控制长发、手臂、尾巴和鞋带的厚度。
  sweep(nodes,style={},cols=12,rows=20) {
    const loop=style.loop??false;
    // 为同一截面复用一组基向量，减少重复插值。
    let last=-1,c,a,b;
    this.surface(cols,rows,(u,v)=>{
      if(v!==last){
        c=curve(nodes,v,loop);
        const delta=sub(curve(nodes,v+.001,loop),curve(nodes,v-.001,loop));
        [a,b]=frame(delta,typeof style.axis==='function'?style.axis(v):style.axis);
        last=v;
      }
      const angle=TAU*u,R=max(.035,c[3]),D=max(.035,c[4]??R);
      const p=add(c,add(mul(a,R*sin(angle)),mul(b,D*cos(angle))));
      return style.warp?style.warp(p,angle,v,c,a,b):p;
    },style);
  }
  // 沿指定路径画圆截面细线，每个控制点可以单独调整粗细。
  line(path,radius,color,skin=this.bind,extra={}) {
    // 线段端点可指定半径来实现笔锋。
    const pts=path.map(p=>[p[0],p[1],p[2],p[3]??radius]);
    this.sweep(pts,{skin,color,...extra},extra.sides??7,extra.steps??max(4,(path.length-(extra.loop?0:1))*3));
  }
  // 获得同一静止坐标系下的骨架，绑定顶点、权重和着色。
  finish(ambient=true) {
    const T=this.T;
    this.root.updateMatrixWorld(true);
    if(ambient)shade(this.pieces);
    const rig=new T.Skeleton(this.bones);
    const mat=new T.MeshBasicMaterial({vertexColors:true,side:T.FrontSide,toneMapped:false});
    mat.name='Stellar_Ink';
    for(const m of this.pieces){
      if(!m.p.length)continue;
      if(!m.p.every(Number.isFinite)||!m.c.every(Number.isFinite))throw Error(m.name+" 的几何或颜色包含非数值");
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(m.p,3));
      g.setAttribute('normal',new T.Float32BufferAttribute(m.n,3));
      g.setAttribute('color',new T.Float32BufferAttribute(m.c,3));
      g.setAttribute('skinIndex',new T.Uint16BufferAttribute(m.j,4));
      g.setAttribute('skinWeight',new T.Float32BufferAttribute(m.w,4));
      g.setIndex(m.idx);g.computeBoundingSphere();
      const mesh=new T.SkinnedMesh(g,mat);
      if(m.skinMap.length)mesh.userData.skinMap=m.skinMap;
      mesh.name=m.name;mesh.bind(rig,new T.Matrix4());mesh.frustumCulled=false;
      mesh.castShadow=true;mesh.receiveShadow=false;
      this.root.add(mesh);
    }
    this.pieces.length=0;
    return this.root;
  }
}

return {Atelier,FLOOR,PI,TAU,U,abs,add,along,bell,between,blend,cos,cross,curve,dot,exp,frame,hypot,max,min,mix,mul,paint,paper,pow,rgb,sat,section,sign,sin,smooth,sp,sqrt,sub,unit,xyz};
})();

// 封装 rig 部件。
const JC_rig=(()=>{
const { TAU, sin,cos} = JC_atelier;

// 猫尾静止时斜向自身右方。前视和背视的左右方向应当相反。
const tailRoute=[
  [0,682,-43,10,10],[-5,732,-128,30,30],[-36,774,-141,32,33],
  [-80,820,-127,28.3,29.5],[-133,852,-134,25,25],[-190,869,-171,19.4,20.3],
  [-231,868,-208,16,16],[-259,853,-230,11,11],[-269,835,-242,3.3,3.3]
];

// 两侧的骨骼名遵循角色本人的左右方向。
// 站立时双脚轴线偏向画面右侧，鞋尖稍微朝内，脚掌与踝关节共享位移。
const legAxis=s=>s<0?17:-6;
const sides=[['L',1],['R',-1]];
const tailNames=['TailRoot','Tail01','Tail02','Tail03','Tail04','Tail05','Tail06','Tail07','TailTip'];

// 把关节放到实际的旋转中心，在相同的初始站姿下导出和预览。
function rig(a) {
  a.joint('Root',null,[0,905,0]);
  a.joint('Pelvis','Root',[0,674,-3]);
  a.joint('Spine','Pelvis',[0,613,0]);
  a.joint('Chest','Spine',[0,544,2]);
  a.joint('Neck','Chest',[0,493,1]);
  a.joint('Head','Neck',[0,450,-2]);
  a.joint('Sprout','Head',[-14,145,19]);
  a.joint('Fringe','Head',[-12,173,108]);
  a.joint('StarHook','Head',[151,281,90]);
  a.joint('Charm','StarHook',[162,331,103]);
  // 裙摆四周各有独立控制点，保证坐姿时能避开膝盖和凳面。
  for(let i=0;i<12;i++){
    const t=i*TAU/12;
    a.joint('Skirt'+i,'Pelvis',[59*sin(t),622,54*cos(t)]);
  }
  a.joint('Ribbon','Skirt1',[61,665,77]);
  // 将长发与肩膀分开，避免抬手时把头发拉向手腕。
  for(const [id,s] of sides) {
    a.joint('SideLock'+id,'Head',[s*124,406,80]);
    a.joint('Hair'+id,'Head',[s*136,402,-70]);
    a.joint('HairMid'+id,'Hair'+id,[s*147,523,-99]);
    a.joint('HairTip'+id,'HairMid'+id,[s*174,652,-111]);
    a.joint('Ear'+id,'Head',[s*123-12,219,-4]);
    a.joint('Arm'+id,'Chest',[s*79+6,524,0]);
    a.joint('Elbow'+id,'Arm'+id,[s*123+5,604,1]);
    a.joint('Hand'+id,'Elbow'+id,[s*161+5,688,12]);
    a.joint('Thigh'+id,'Pelvis',[s*48+legAxis(s),690,-1]);
    a.joint('Shin'+id,'Thigh'+id,[s*51+legAxis(s),784,2]);
    a.joint('Foot'+id,'Shin'+id,[s*53+legAxis(s),862,-6]);
    a.joint('Toe'+id,'Foot'+id,[s*53+legAxis(s)-s*5.1,887,29]);
  }
  // 逐节控制尾部的弯曲，尾尖不再作为独立悬浮物。
  tailRoute.forEach((p,i)=>a.joint(tailNames[i],i?tailNames[i-1]:'Pelvis',p));
}

return {legAxis,rig,sides,tailNames,tailRoute};
})();

// 封装 gem 部件。
const JC_gem=(()=>{
const {cos,sin,add,mul} = JC_atelier;

// 八个三角切面交替使用冷暖色，发卡、衣襟和腰间的宝石共用同样的切割比例。
const aurora=[
 [0xfcc5ff,0xffefff,0xffb4ec],[0xffc7f4,0xfd90dd,0xf7adff],
 [0xc196fa,0x9f79f0,0xaa8ff9],[0x94e9ff,0x84a5f9,0x77afed],
 [0x7487ec,0x86c6f5,0x6f70e6],[0x9170d4,0x8b57c6,0x9676db],
 [0xc4ffff,0xb3fbff,0x7ba5f3],[0x8cb0ff,0x8068ec,0x8e70e7]
];
const moon=[
 [0xfffafb,0xffd9fd,0xfff3ff],[0xffedf9,0xffc9e3,0xffdeed],
 [0xfff4ee,0xffefd6,0xfffefa],[0xedffff,0xc3b2fa,0xc1a0f3],
 [0xe2f1ff,0x8e96ed,0x9cb9ff],[0xd6efff,0xcae2ff,0xe0faff],
 [0xfffdf8,0xc9eaff,0xd7e1fc],[0xfffcfb,0xfff6e5,0xffe1ce]
];

// 局部横轴沿额头或衣片的弧面展开，丝带纽扣可以旋转，星石背面也封口。
function star(a,origin,w,h,opt={}){
 const {yaw=0,turn=0,skin=a.bind,depth=2.6,diamond=false,small=false,gem=true,lean=0}=opt;
 const u=[cos(yaw),0,-sin(yaw)],d=[-sin(yaw)*sin(lean),cos(lean),-cos(yaw)*sin(lean)],out=[sin(yaw)*cos(lean),sin(lean),cos(yaw)*cos(lean)];
 const corner=diamond?.5:(opt.corner??.334);
 const points=[[0,-1],[corner,-corner],[1,0],[corner,corner],[0,1],[-corner,corner],[-1,0],[-corner,-corner]];
 // 两个正交切向量确定星星的朝向，表面离底座的高度单独控制。
 function at(i,size,z){
   const [x,y]=points[i%8],px=x*w*size,py=y*h*size;
   return add(origin,add(add(mul(u,px*cos(turn)-py*sin(turn)),mul(d,py*cos(turn)+px*sin(turn))),mul(out,z)));
 }
 // 小吊星保留近似固定的线宽，缩到桌宠尺寸仍能看出金边。
 const charm=!small&&!gem&&w<19;
 const rim=small?.902:(charm?.813:w>50?.906:.911),core=small?.65:(charm?.582:w>50?.762:.775);
 const skinning=typeof skin==='function'?skin(origin):skin;
 const gold=[0xffcd65,0xffdb75,0xd78a31,0xf8c661,0xfece65,0xffe497,0xffcb5c,0xffde7c];
 const surface=gem?aurora:moon;
 // 从底托、深紫描边、金色镶座逐层过渡到中央彩色尖顶。
 for(let i=0;i<8;i++){
   const j=i+1,a0=at(i,.91,-depth*1.34),b0=at(j,.91,-depth*1.34);
   const a1=at(i,1,0),b1=at(j,1,0),a2=at(i,rim,.32*depth),b2=at(j,rim,.32*depth);
   const a3=at(i,core,.58*depth),b3=at(j,core,.58*depth);
   const line=small?0x9a633d:0x4b3143;
   a.facet([add(origin,mul(out,-1.36*depth)),b0,a0],0x704431,skinning);
   a.facet([a0,b0,b1],line,skinning);a.facet([a0,b1,a1],line,skinning);
   a.facet([a1,b1,b2],line,skinning);a.facet([a1,b2,a2],line,skinning);
   a.facet([a2,b2,b3],[gold[i],gold[i],0xffd693],skinning);
   a.facet([a2,b3,a3],[gold[i],0xffc153,0xffed9c],skinning);
   a.facet([add(origin,mul(out,1.89*depth)),a3,b3],surface[i],skinning);
 }
 // 主发卡的高光严格嵌在切面上，转到侧面不超出镶边。
 if(!small&&gem){
   const top=add(origin,mul(out,1.89*depth+.27));
   for(const k of [0,2,6,7]){
    const f=[.846,.7,.635,.5,.5,.5,.79,.72][k];
    const pa=at(k,core*f,depth*(1.89-1.31*f)+.22);
    const pb=at(k+1,core*.49,depth*1.2481+.21);
    const narrow=add(mul(pa,.84),mul(pb,.16));
    a.facet([top,pa,narrow],k===2?0xffe4ff:0xfcffff,skinning);
   }
 }
}

return {star};
})();

// 封装 face 部件。
const JC_face=(()=>{
const {sin,cos,PI,TAU,abs,max,min,sqrt,blend,rgb,bell,section,mix,smooth,curve,sub,xyz,paper} = JC_atelier;
const {sides} = JC_rig;

// 按新版三视图对齐眼眶、面颊与颏底。截面记录高度、半宽、面部最前端和后脑深度。
const jaw=[
 [155,.31,3,2],[176,68,65,-62],[215,110,117,-123],[256,139,141,-141],
 [295,156,145,-152],[319,161.7,146.3,-150],[343,163,145,-142],
 [357,162,148.2,-136],[365,161,154.6,-129],[374,160,165.8,-123],[384,159,168.3,-116],
 [395,158.7,168.84,-114],[413,156,165.1,-106],[428,151,159.26,-98],[440,144,149.12,-85],
 [450,134.11,138,-65],[459,120.12,123.9,-47],[468,99.6,104.75,-28],[475,73.5,86.8,-6],
 [479,52,74.6,13],[481.1,35,64.3,30],[482.27,19.2,61.9,41],[482.66,.33,52.18,51.8]
];
const chin=jaw.at(-1)[0];

// 眼窝附近略向内收。眼下的弧面连续过渡到鼓起的脸颊，保留侧面圆圆的轮廓。
function faceDepth(x,y){
 const [,w,f,b]=section(jaw,y);
 const l=abs(x),t=min(.999999,l/w);
 const base=(f+b)*.5+(f-b)*.5*sqrt(1-t*t);
 // 沿用龙娘和大肥鱼的浅眼窝。眼睑到脸颊的转折稍低，留出异瞳下缘的反光。
 const orbital=123.2-.407*(l-40)-.00085*(l-69)**2+.012*(y-350);
 const k=smooth(0,65,l)*smooth(.997,.807,t)*smooth(250,308,y)*smooth(452,396,y);
 const temple=smooth(91,137,l)*smooth(.998,.848,t)*smooth(254,303,y)*smooth(453,387,y);
 return mix(base,orbital,k)-4.87*temple;
}

// 面中取和龙娘相同的暖白。两颊边沿的桃色和下颌的柔和反光直接写入顶点。
function faceColor([x,y,z],n){
 const l=abs(x),jawShade=smooth(429,489,y),rim=smooth(104,173,l);
 const shade=.166*jawShade+.172*rim+.041*smooth(302,337,y)*smooth(386,345,y);
 const c=blend(rgb(0xfde5db),rgb(0xecab9e),shade);
 return blend(c,rgb(0xf6a497),.407*bell(l-101,43.9)*bell(y-414,24.8));
}

// 椭圆反光和腮红贴着真实脸面，随视角产生自然的侧向压缩。
function spot(a,s,x,y,rx,ry,angle,tint,z,tone=0,k=26){
 a.surface(k,6,(u,v)=>{
  const th=u*TAU,rad=.004+.996*v,dx=rx*cos(th)*rad,dy=ry*sin(th)*rad;
  const xx=s*(x+dx*cos(angle)-dy*sin(angle)),yy=y+dx*sin(angle)+dy*cos(angle);
  return [xx,yy,faceDepth(xx,yy)+z];
 },{reverse:s>0,color:tint,tone});
}

// 上睑的内端圆、外端微垂。两组曲线同时为眨眼形态键提供精确的睫毛中心。
const upperLeft=[[38.6,320,.22],[39.3,319.9,3.52],[42.1,319.8,6.61],[46.1,319.45,8.27],
 [59,319.66,8.55],[74.1,321.19,8.39],[92,324.6,8.11],[110.3,329.93,7.74],
 [126.7,336.38,7.44],[139.64,342.69,7.03],[145.46,345.98,6.17],[148.4,347.5,4.04],[149.65,347.98,.23]];
const upperRight=[[30.06,319.1,.15],[30.8,318.8,3.85],[33.3,318.71,6.6],[37.4,318.67,7.96],
 [50.5,318.99,8.42],[67.2,320.72,8.69],[83.5,324.1,8.48],[101.7,329.43,8.13],
 [118.76,336.5,7.9],[132.49,343.82,7.14],[138.2,347.24,6.33],[140.8,348.36,4.39],[141.96,348.44,.18]];
// 相对角色正面的左右异瞳各自保留轻微倾斜的弧度。
function upper(x,s){return section(s<0?upperLeft:upperRight,x)}

// 把虹膜设计成有厚度顺序的两层圆角曲面，弧形深色轮廓与内部色带共用控制线。
function eye(a,s){
 const honey=s>0,c=honey?76.7:83.82,cy=honey?356.8:358.42;
 const orbit=honey?
 [[38,323],[34,332],[32.35,343],[32.8,360],[35,371],[39,380],[45,386.5],[54,392],[65,395.6],
 [82,397.8],[94,396.35],[104,390],[110.26,382.5],[112.1,370],[111.52,357],[108,346],[103,340],[84,332],[61,325.7]]:
 [[45,323],[41,336],[39.87,348],[40.19,361],[42.3,371],[46.3,381],[53,387.9],[65,394.8],
 [79,397.75],[95.9,398.32],[107.4,395],[116,387],[120.18,378.57],[121,367],[119.52,355],[114.4,343.2],[103,337.1],[80,328],[57.2,323]];
 // 用非对称的下弧收口，避免画出竖长的正圆和硬纸片般的侧脸。
 function lens(rx,ry,layer,tint){
  a.surface(66,14,(u,v)=>{
   const [l,h]=curve(orbit,u,true),r=.002+.998*v;
   // 两眼外轮廓采用龙娘和大肥鱼的比例，两边略微错开高度。
   const x=s*(c+(l-(honey?72.9:80.3))*1.084*r*rx),y=cy+(h-(honey?360.5:361.3))*1.03*r*ry;
   return [x,y,faceDepth(x,y)+layer];
  },{reverse:s<0,color:tint});
 }
 lens(1,1,2.35,(p,n,u,v)=>blend(rgb(honey?0x744c45:0x5b4065),rgb(0x362636),.38*smooth(.91,1,v)));
 // 虹膜只留内渐变、上方一块奶白反光和下方的小色斑，遵循同系列的极简眼睛画法。
 lens(.858,.854,3.65,([x,y],n,u,v)=>{
    const h=y-cy+(honey?-.159:-.139)*(abs(x)-c);
    const base=blend(rgb(honey?0x8c5c50:0x5e487d),rgb(honey?0xe5a76c:0xb589cc),.07+.85*smooth(-29.5,32.7,h));
    return blend(base,rgb(honey?0x8a544f:0x563955),.144*smooth(.73,1,v)+.064*bell(abs(x)-c-21,15));
 });
 const pearl=(p,n,u,v)=>blend(rgb(0xfffefa),rgb(0xf4e8ef),.094+.521*v);
 const glow=(p,n,u,v)=>blend(rgb(honey?0xffdc9b:0xf2cce6),rgb(honey?0xf3bf89:0xdfb2dc),.28+.41*v);
 if(honey){
  spot(a,s,69.5,339.7,20.39,12.03,.273,pearl,4.87,0,42);
  spot(a,s,76.5,380.8,16.97,8.91,.119,glow,4.89,0,36);
 }else{
  spot(a,s,85.18,341.3,21.36,12.11,.29,pearl,4.87,0,42);
  spot(a,s,76.34,381.7,17.83,9.47,.17,glow,4.89,0,36);
 }
 // 上睑为有厚度的曲面细管，外梢抬离面颊少许，避免眼尾被鬓发切断。
 const pts=honey?upperRight:upperLeft;
 a.surface(12,64,(u,v)=>{
  const l=mix(pts[0][0],pts.at(-1)[0],.5-.5*cos(PI*v)),[,h,r]=upper(l,s);
  const y=h+r*cos(u*TAU),x=s*l;
  return [x,y,faceDepth(x,y)+7.45+1.08*sin(u*TAU)+18.2*smooth(108,143,l)];
 },{reverse:s<0,color:(p,n,u,v)=>blend(rgb(0x221b30),rgb(0x523c58),.285+.163*n[1]+.13*v)});
}

// 一体成型的无嘴脸只在皮肤上放置短眉与腮红，不叠加任何口鼻线条。
function buildFace(a){
 a.part('Face');
 a.surface(128,88,(u,v)=>{
   const y=155+(chin-155)*(1-cos(PI*v))*.5,[,w,f,b]=section(jaw,y),t=TAU*u;
   const x=w*sin(t),h=cos(t);
   return [x,y,h>0?faceDepth(x,y):(f+b)*.5+(f-b)*.5*h];
 },{color:faceColor,tone:1,edge:([x,y,z])=>4.18-5.1*smooth(94,115,z)*smooth(308,340,y)*smooth(438,409,y)*smooth(1.5,11,abs(x))*smooth(95,69,abs(x)),ink:0x493441});
 for(const [,s] of sides){
   spot(a,s,71.4,290.53,17.5,3.71,.18,0xeea093,2.43,3);
   for(let k=0;k<2;k++){
     const x=(s>0?91:95)+k*16.46,y=s>0?413.1:414.33;
     spot(a,s,x,y+(k===1?1.37:0),3.53,7.28+k%2*.81,s>0?.249:.389,0xf9b1a0,1.88,2,16);
   }
 }
 a.part('Eyes');
 for(const [,s] of sides)eye(a,s);
}

// 闭眼时内部色斑滑入上眼皮，所有顶点在同一颊面上运动。
function addBlink(T,root){
 const mesh=root.getObjectByName('Eyes'),g=mesh.geometry,at=g.attributes.position,delta=[];
 for(let i=0;i<at.count;i++){
  const pos=[at.getX(i),at.getY(i),at.getZ(i)],[x,y,z]=paper(pos),l=abs(x);
  const lift=z-faceDepth(x,y),lid=lift>5.56;
  const crease=363+6.2*cos((l-82)*.029)-.015*(l-82);
  const h=crease+(lid?.547*(y-upper(l,x>0?1:-1)[1]):.00172*(y-362));
  const height=faceDepth(x,h)+lift+(lid?.66:0);
  delta.push(...sub(xyz([x,h,height]),pos));
 }
 const d=new T.Float32BufferAttribute(delta,3);d.name='Blink';
 g.morphTargetsRelative=true;g.morphAttributes.position=[d];mesh.updateMorphTargets();
}

return {addBlink,buildFace,faceDepth};
})();

// 封装 crown 部件。
const JC_crown=(()=>{
const {PI,TAU,sin,cos,sqrt,pow,max,min,abs,add,mul,blend,rgb,smooth,bell,mix,paint,curve,between} = JC_atelier;
const {sides} = JC_rig;
const {star} = JC_gem;

// 用软三角形的轮廓做双面耳廓。外缘有厚度，内部向耳道下陷，左右耳尖稍错开。
function catEar(a,id,s){
 const skin='Ear'+id;
 const outline=[[183,112.5],[192.7,116.7],[200,146],[201,185],[193,221],[178,265],
   [155,274],[112,249],[66,196],[54,155],[98,134],[140,121],[167,114]];
 const pink=[[183,123],[190,141],[193,181],[187,221],[170,254],[147,247],[115,210],[103,187],[126,170],[153,146],[174,127]];
 const tuft=[[132,166],[150,161],[166,162],[158,170],[172,169],[176,174],[165,181],[177,184],[182,190],[169,191],
   [180,201],[180,207],[168,204],[174,218],[171,225],[156,221],[161,234],[154,240],[141,230],[135,238],[114,226],[106,203],[105,180],[124,173]];
 // 耳尖的深度差只分布在耳根上方，发髻和耳根都贴紧头颅。
 function base(x,y){return -32-.867*(x-145)-(s>0?24:-11)*smooth(192,111,y)+.055*(y-190)-31*smooth(177,242,y)-22*smooth(171,95,x)}
 // 在耳廓的前面投放内耳软骨和白色绒毛，两层都随耳骨轻摆。
 function point(x,y,z){return [s*x-12,y,base(x,y)+z]}
 a.surface(54,30,(u,v)=>{
  const [x,y]=curve(outline,u,true),r=.000075+.999925*sin(PI*v);
  const depth=cos(PI*v)*(v<.5?42+14*bell(r-.76,.21):70);
  return point(mix(144,x,r),mix(190,y,r),depth);
 },{skin,reverse:s>0,color:([x,y,z],n,u,v)=>blend(rgb(0x8979ae),rgb(0xcec4ec),.795+.11*n[1]-.092*n[0]+.039*n[2]-.126*bell(v-.7,.13)),
 // 耳面内侧逐渐收薄描边，避免轮廓壳在耳背汇聚成深色细裂纹。
 edge:(p,n,u,v)=>-.93+5.18*smooth(.025,.234,v)*smooth(.975,.766,v),ink:0x493449});
 // 根据外轮廓的局部极径计算前表面，防止内耳贴片穿出背面。
 const contour=Array.from({length:160},(_,i)=>curve(outline,i/160,true));
 // 利用耳廓外沿与耳心射线的交点求出表皮的实际深度。
 function front(x,y){
  const dx=x-144,dy=y-190;
  let r=0;
  for(let i=0;i<contour.length;i++){
    const p=contour[i],q=contour[(i+1)%contour.length],hx=q[0]-p[0],hy=q[1]-p[1];
    const cross=dx*hy-dy*hx,ratio=((p[0]-144)*hy-(p[1]-190)*hx)/cross;
    if(!(ratio>0))continue;
    const t=abs(hx)>abs(hy)?(144+dx*ratio-p[0])/hx:(190+dy*ratio-p[1])/hy;
    if(t>=-.0001&&t<=1.0001)r=max(r,1/ratio);
  }
  return sqrt(max(.001,1-r*r))*(42+14*bell(r-.76,.21));
 }
 // 软骨的轮廓略带粉紫暗边，耳内白绒比粉色内面高出约半厘米。
 function inside(path,cx,cy,fuzz){
  const outlineColor=fuzz?0xa56e8b:0xd58b9c;
  a.surface(fuzz?86:54,13,(u,v)=>{
    const [ox,oy]=curve(path,u,true),r=.003+.997*v;
    const x=mix(cx,ox,r),y=mix(cy,oy,r);
    return point(x,y,front(x,y)+(fuzz?6.3+5.7*(1-r*r):1.85));
  },{skin,reverse:s>0,color:(p,n,u,v)=>{
    const c=fuzz?blend(rgb(0xf6e1e8),rgb(0xfffcf8),.75-.24*v+.275*n[2]):blend(rgb(0xf8a3ae),rgb(0xffe1da),.14+.77*smooth(123,201,p[1])-.16*v);
    return blend(c,rgb(outlineColor),fuzz?.94*smooth(.848,.95,v):.71*smooth(.927,.997,v));
  }});
 }
 inside(pink,158,186,false);inside(tuft,144,195,true);
}

// 发髻是背后绾起的卷球，螺旋分缝向耳后收束，抽出的两圈发丝留出真实空隙。
function roll(a,id,s){
 const cx=s*186.5-12,cy=s>0?284:288,cz=-101;
 const skin='Head';
 // 绕外侧斜向建立发旋局部坐标。
 function at(r,theta,h){
  const x=r*cos(theta),y=r*sin(theta),b=sqrt(max(.0002,1-r*r))+h;
  return [cx+s*59*(.724*x+.69*b),cy+55*y,cz+64*(-.69*x+.724*b)];
 }
 a.oval([cx,cy,cz],[59,55,64],{skin,color:(p,n,u,v)=>{
  const t=.694-.082*n[0]*s+.183*n[1]+.045*n[2]+.072*bell(p[1]-275,21);
  return blend(rgb(0x806ca0),rgb(0xd8ccf1),t);
 },edge:4.36,ink:0x483244},45,28);
 const coil=[];
 for(let j=0;j<=45;j++){
  const v=j/45,r=.23+.74*pow(v,.9),angle=1.8+2.46*PI*v;
  const p=at(r,angle,.014);
  coil.push([...p,.16+1.66*pow(sin(v*PI),.58)]);
 }
 a.line(coil,2.5,0x876c9e,skin,{sides:8,steps:61,axis:[s*.69,0,.724]});
 const glint=[];
 for(let j=0;j<=11;j++)glint.push([...at(.71,4.43+.58*j/11,.016),.2+4.5*sin(PI*j/11)]);
 a.line(glint,3.1,0xe7dff4,skin,{sides:9,steps:18,axis:[s*.69,0,.724]});
 // 后面的髻心向颈侧回卷。笔触贴住球体，后视和侧视不再是平面圆形。
 const spiral=[];
 for(let j=0;j<=41;j++){
   const f=j/41,r=.19+.762*f,t=1.04+f*PI*2.29;
   const x=r*cos(t),y=r*sin(t);
   const d=sqrt(max(0,1-x*x-y*y));
   spiral.push([cx+s*59.55*x,cy+55.52*y,cz-64.91*d,.11+1.63*pow(sin(f*PI),.67)]);
 }
 a.line(spiral,1.93,0x836a9e,skin,{sides:7,steps:52});
 // 后侧边缘沿球面走一圈半明半暗的细线，发髻与后脑保持色差。
 const arc=[];
 for(let j=0;j<=22;j++){
   const f=j/22,t=mix(.41*PI,1.49*PI,f),x=.93*cos(t),y=.966*sin(t);
   arc.push([cx+s*59*x,cy+55*y,cz-65*sqrt(max(.001,1-x*x-y*y)),.24+1.95*pow(sin(f*PI),.48)]);
 }
 a.line(arc,1.89,0x705784,'Head',{steps:34,sides:7});
 // 两层向外翻的环形碎发，沿头部和后发的交界向下回转。
 const locks=[
  [[185,293,-78,4],[210,316,-88,8.3],[211,350,-97,7.2],[220,372,-119,8.2],[239,373,-121,8],[245,350,-114,6],[227,322,-93,2.2]],
  [[183,348,-63,6],[193,404,-76,11.2],[215,433,-104,7.2],[234,461,-117,6.9],[224,485,-112,8.7],[187,477,-101,10.9],[182,447,-86,10],[166,426,-74,5]]
 ];
 for(const path of locks){
   a.sweep(path.map(([x,y,z,r])=>[s*x-10,y+(s>0?0:3),z,r,r*1.04]),{skin,axis:[0,0,1],edge:3.54,ink:0x483347,
   color:([x,y,z],n,u,v)=>blend(rgb(0x74578c),rgb(0xd1c7ee),.52+.21*n[1]+.21*n[2]+.09*sin(TAU*v))},16,47);
 }
}

// 四芒星发卡固定在角色左侧，副星通过独立关节随头部转动。
function headJewel(a){
 a.part('Star_Pin','StarHook');
 // 连接件埋在侧发内，金色卡座的两端分别接触发面与宝石底板。
 a.oval([136,281,52],[25.1,32.9,29.4],{color:paint(0x957fae,0xc9bde3),edge:1.3,ink:0x70577e},24,17);
 a.sweep([[130,281,38,.76],[144,281,74,12.36],[151,281,83,13.67],[157,281,89,.46]],
  {axis:[0,1,0],color:paint(0x804b4f,0xffdb7e),edge:1.61,ink:0x4e3748},22,13);
 star(a,[151,281,90],73.6,64.72,{yaw:.708,turn:-.006,depth:4.76,corner:.348});
 a.part('Pendant','Charm');
 const gems=[[131.9,318.35,95.45,15.85,15.04],[186.3,322.4,47.6,15.6,18.2],[164.4,358.3,77.6,12.2,13.2]];
 for(const [x,y,z,w,h] of gems){
   const startY=y>340?335:289;
   a.line([[x-(y>340?9.6:3.4),startY,z+(y>340?12.3:6.89)],[x-2,y-h,z-.65],[x,y,z]],1.29,0xd89854,'Charm',{sides:7,steps:9});
   star(a,[x,y,z],w,h,{turn:-.004,yaw:.702,depth:2.39,gem:false});
 }
}

// 猫耳、发髻和头饰均为可拆分的蒙皮网格。
function buildHeadwear(a){
 a.part('Ears');
 for(const [id,s] of sides)catEar(a,id,s);
 a.part('Hair_Buns');
 for(const [id,s] of sides)roll(a,id,s);
 headJewel(a);
}

return {buildHeadwear};
})();

// 封装 hair 部件。
const JC_hair=(()=>{
const {PI,TAU,sin,cos,abs,max,min,pow,sqrt,bell,blend,rgb,smooth,section,curve,mix,between,paint,along,add,sub,unit,mul,cross} = JC_atelier;
const {sides} = JC_rig;

// 发冠的正、侧和背轮廓用同一组截面拟合，顶部分缝稍偏画面左侧。
const skull=[
 [134,.2,-9,-9.36,-13],[137,32,26,-44,-13],[149,69,66,-79,-13],
 [166,99,99,-109,-13],[188,121,129,-142,-12],[217,143,157,-171,-11],
 [247,162,174,-199,-11],[277,178,184,-214,-12],[305,189,187,-220,-12],
 [325,196,184,-221,-12],[351,202,172,-220,-12],[385,205,160,-216,-12],
 [416,197,144,-209,-10],[449,178,123,-196,-8],[480,147,91,-177,-5]
];
// 正面齐刘海的下缘分成三瓣。两侧的弧线分别绕过异瞳，再向后过渡到圆冠。
const fringe=[
 [0,318.4],[.083,318.6],[.152,317],[.168,310],[.188,318.1],[.213,317.6],
 [.25,310.4],[.294,297],[.331,282],[.354,254],[.37,256],[.43,271],[.512,293],
 [.61,314],[.686,333],[.769,357],[.872,384],[1.081,406],[1.32,421],
 [1.53,431],[1.84,426],[2.24,429],[2.7,423],[PI,422]
];

// 鬓角比脑后的冷紫色略暖，末端带有樱粉色的柔和渐变。
function ombre(y,n,extra=0,kind=0){
 const t=kind===1?.61*smooth(199,358,y):kind===2?smooth(452,685,y):smooth(446,777,y);
 const dark=blend(rgb(0x8170ab),rgb(0xad75a4),t);
 const light=blend(rgb(0xd3caef),rgb(0xf7c8ec),t);
 const k=.731+.157*n[1]-.069*n[0]+.127*abs(n[2])+.044*bell(y-227,43)+extra;
 return blend(dark,light,k);
}

// 左右刘海与同一个额发关节相连，眼眶上方的发尖随眨眼和呼吸轻摆。
function bangs([x,y,z]){
 return between('Head','Fringe',smooth(49,142,z)*smooth(172,313,y)*smooth(135,69,abs(x)));
}
// 贴近星石的一侧发缘更高，留出眼尾与吊坠之间的距离。
function fringeEnd(theta){
 const l=abs(theta);
 const bias=(theta<0?-6.22:-12.32)*bell(l-.728,.198);
 return section(fringe,l)[1]+bias;
}
// 控制发冠边缘翻进头部的厚度，眉心的刘海向下翘，两侧发束顺着面颊绕回耳后。
function cap(theta,v){
 const l=abs(theta),end=fringeEnd(theta);
 const f=min(1,v/.898),y=134+(end-134)*pow(f,1.72);
 const [,w,front,back,c]=section(skull,y),t=smooth(.894,1,v);
 const z0=(front+back)*.5;
 const atEdge=smooth(.2,.87,v);
 const bump=bell(l-.354,.037)+.5*bell(l-.97,.036);
 const shrink=1-.021*bump*atEdge;
 const tilt=bell(c+w*sin(theta)+16,24)*smooth(193,134,y);
 const inward=bell(l-.75,.22)*smooth(.47,.895,v);
 const behind=smooth(1.13,1.61,l);
 const x=c+w*sin(theta)*shrink*(1-t*(.011+.146*behind));
 // 刘海末端随眼线抬起，额顶和耳根仍留在原先高度。
 const y0=y+10.86*tilt-t*7;
 const z=z0+15*smooth(352,425,y)*smooth(1.53,2.54,l)+(front-back)*.5*cos(theta)*shrink*(1-(.43-.18*behind)*t)-15*inward
   -12*smooth(281,366,y)*bell(l,.24)-22*smooth(231,310,y)*bell(l-1,.39)-18*bell(l-1.04,.29)*bell(y-311,75)*smooth(72,124,x);
 return [x,y0,z+4.8*bell(theta+.019,.093)*smooth(341,371,y)];
}

// 高光、发缝直接落在曲面上。可用平面原画坐标在发冠上反求其深度。
function capZ(x,y){
 let l=0,r=1.47,q;
 const s=x<-12?-1:1;
 for(let j=0;j<13;j++){
  const m=.5*(l+r);
  const end=fringeEnd(s*m);
  const v=.898*pow(min(.9995,max(.0001,(y-134)/(end-134))),1/1.72);
  q=cap(m*s,v);
  if((x-q[0])*s>0)l=m;else r=m;
 }
 return q[2];
}

// 发冠光斑用局部弧形色块，由中心到边缘轻微转冷。
function sheen(a,x,y,rx,ry,slant,tint){
 a.surface(24,5,(u,v)=>{
  const t=u*TAU,r=.004+.996*v,dy=r*ry*sin(t),dx=r*rx*cos(t)+dy*slant;
  const px=x+dx,py=y+dy;
  return [px,py,capZ(px,py)+1.61];
 },{reverse:true,color:(p,n,u,v)=>blend(rgb(tint),rgb(0xd6c7e9),.3*v*v)});
}

// 靠近发缝的蓝紫暗线两边收尖，建立刘海的分束感。
function parting(a,knots){
 a.surface(32,4,(u,v)=>{
  const [x,y,w]=curve(knots,u),yy=y+max(.06,w)*(2*v-1);
  return [x,yy,capZ(x,yy)+1.42];
 },{wrap:false,color:(p,n,u,v)=>blend(rgb(0x87719f),rgb(0xc6b4df),.61*v+.15*u)});
}

// 用一根连续锥形发束构成头顶呆毛，侧面同样能看到弧度。
function sprout(a){
 a.part('Ahoge','Sprout');
 const path=[[-13,154,12,.22,.4],[-30,130,27,7.8,7.5],[-46,101,28,14.81,13.3],
 [-39,70,13,15.25,14],[-11,49,-7,12.5,11.3],[18,40,-34,7.8,8.1],
 [44,42,-60,4.78,4.9],[61,51,-79,1.36,1.4]];
 a.sweep(path,{edge:(p,n,u,v)=>2.08+1.87*sin(PI*v),color:(p,n,u,v)=>ombre(156,n,-.12+.06*sin(u*TAU)+.15*bell(v-.61,.1))},26,46);
 const run=[];
 for(let j=0;j<19;j++){
  const t=.292+j*.026,[x,y,z,r,d]=curve(path,t);
  run.push([x-r*.18,y-r*.37,z+d*.928,2.55*pow(sin(PI*j/18),.6)+.05]);
 }
 a.line(run,2,0xede9fa,undefined,{sides:7,steps:30});
 a.oval(path.at(-1).slice(0,3),[1.46,1.46,1.46],{color:0xbba3d6,edge:1.83},12,9);
}

// 以两条独立轮廓和厚度雕出一绺弯卷的发束。相同参数让高光与轮廓壳同时跟随变形。
function sculpt(a,s,rows,style={},cols=32,steps=42){
 let last=-1,c;
 // 控制点为外侧与内侧各自的三维坐标，再给出截面厚度和末端方向。
 function point(u,v){
  if(v!==last){last=v;c=curve(rows,v)}
  const [xo,yo,zo,xi,yi,zi,d,dx=0,dy=0]=c,ang=u*TAU,f=.5+.5*sin(ang),h=cos(ang);
  const p=[s*(mix(xi,xo,f)+h*dx),mix(yi,yo,f)+h*dy,mix(zi,zo,f)+max(.07,d)*h];
  return style.shape?style.shape(p,u,v,h):p;
 }
 a.surface(cols,steps,point,{...style,reverse:s<0});
 return point;
}

// 额前大刘海与脑后的圆冠连成一体，使用按弧度加密的网格取样。
function crown(a){
 a.part('Hair_Crown',bangs);
 // 在前额保留更多经线，侧面也有足够的顶点描述外轮廓。
 a.surface(224,55,(u,v)=>{
  const f=2*u-1,theta=f*(1.85+(PI-1.85)*f*f);
  return cap(theta,v);
 },{edge:([x,y,z],n,u,v)=>mix(4.6,.34,smooth(.715,.9,v)*smooth(44,131,z))*(1-.93*smooth(386,452,y)*smooth(21,-145,z)),
 ink:([x,y,z],n,u,v)=>blend(blend(rgb(0x443244),rgb(0x816491),smooth(.73,.88,v)*smooth(68,124,z)),rgb(0xc0b2dc),smooth(394,452,y)*smooth(21,-145,z)),
 color:([x,y,z],n,u,v)=>{
  const t=abs(2*u-1),l=t*(1.85+(PI-1.85)*t*t);
  const rim=.085*bell(l-.32,.054)+.18*bell(l-.35,.008)+.149*bell(l-.91,.049);
  const top=ombre(y,n,.004-rim*smooth(.22,.63,v),1);
  const back=blend(ombre(y,n,.005),rgb(0xc2b6e1),.83*smooth(229,336,y));
  return blend(top,back,smooth(116,-10,z));
 }});
 for(const p of [[-129,223,10.4,21,-.73,0xe7dcf4],[-91.5,234,8.2,12.62,-.33,0xe6d9f3],[-49,239.7,5.9,13,-.1,0xeadcf3],
   [28.6,241.8,5.84,10.4,.18,0xe6d7f0],[62,236.3,5.5,10.2,.27,0xe8ddf7],[102,218,6,13.2,.72,0xeadcf3]])sheen(a,...p);
 // 正中蝴蝶形小反光，与头顶两条分缝共同定位额发。
 const patch=[[-33,242,243],[-30,231,257],[-23,227,264],[-16,229,265],[-7,236,261],[-1,237,257],[7,234,259],[13,238,256],[15,248,249]];
 a.surface(32,10,(u,v)=>{
   const [x,top,bottom]=curve(patch,u),y=mix(top,bottom,v);
   return [x,y,capZ(x,y)+1.65];
 },{wrap:false,color:(p,n,u,v)=>blend(rgb(0xdecfee),rgb(0xf3e6f7),.39+.25*cos(v*PI))});
 parting(a,[[-97,196,.1],[-73,172,2],[-53,161,4.3],[-39,159,4.8],[-22,164,.14]]);
 parting(a,[[-10,162,.1],[5,157,4.5],[20,157,5],[38,165,3],[63,184,.1]]);
 // 依照经线放置三道长短不同的刘海分线。
 for(const [s,angle,start,end,w] of [[-1,.348,.28,.91,1.86],[1,.342,.29,.91,1.71],[-1,.167,.574,.91,1.42],[1,.168,.557,.91,1.67],[-1,.76,.31,.84,1.17],[1,.75,.32,.83,1.16]]){
  const nodes=[];
  for(let k=0;k<=20;k++){
   const f=k/20,q=angle+.044*sin(f*PI)-.017*smooth(.24,.144,angle)*smooth(.64,1,f),p=cap(s*q,mix(start,end,f));
   nodes.push([p[0]+sin(s*q),p[1]-.19,p[2]+.99*cos(q),w*pow(sin(PI*f),.58)+.07]);
  }
  a.line(nodes,w,0x977aad,bangs,{steps:29,sides:6});
 }
 // 发冠与耳朵交界处沿真实曲面补轮廓，近侧留深色发线，顶部和发梢渐隐。
 for(const s of [-1,1]){
  const line=[];
  for(let j=0;j<=31;j++){
   const f=j/31,t=1.383-.1*sin(f*PI),p=cap(s*t,mix(.141,.765,f));
   line.push([p[0]+s*1.46,p[1],p[2]+.87,.05+2.18*pow(sin(PI*f),.54)]);
  }
  a.line(line,2.09,(p,n,u,v)=>blend(rgb(0x483246),rgb(0x8772a0),.735*smooth(.49,.98,v)),'Head',{steps:44,sides:8});
 }
 // 后脑的主高光由几块断开的软形组成。直接反求经线，光斑不会穿过发冠。
 for(const [cx,cy,rx,ry,shear] of [[-117,205,14,8.6,.93],[-77,249,6.3,10,.17],[-44,263,8,11.47,.12],[-9,267,14.8,13.12,.19],[7,268,10.5,15.02,-.03],[48,256,6.25,8.7,-.05],[90,234,8,11.4,-.43]]){
  a.surface(22,5,(u,v)=>{
    const r=.002+.998*v,t=TAU*u;
    const y=cy+ry*r*sin(t),x=cx+rx*r*cos(t)+shear*(y-cy);
    const [,radius,f,b,center]=section(skull,y);
    const z=(f+b)*.5-(f-b)*.5*sqrt(max(.01,1-((x-center)/radius)**2));
    return [x,y,z-1.55];
  },{skin:'Head',color:(p,n,u,v)=>blend(rgb(0xe7dcf4),rgb(0xd2bfe4),.13+.21*v)});
 }
 // 直接沿实体刘海的收口补一笔。原画的眉心和两侧都有窄而清楚的紫色线。
 for(const [lo,hi] of [[-.88,-.351],[-.351,.35],[.35,.792]]){
  const path=[];
  for(let j=0;j<=58;j++){
   const t=j/58,arg=mix(lo,hi,t),p=cap(arg,.9);
   path.push([p[0],p[1],p[2]+.51,1.69+.15*cos(t*PI)]);
  }
  a.line(path,1.48,0x805c8e,bangs,{steps:83,sides:6});
 }
}

// 两侧鬓发分别随眼角、面颊和颏底放样，内轮廓与外轮廓在末梢合成同一个卷尖。
function cheek(a,s){
 const left=[
   [116,201,25,94,205,43,11],[168,249,30,121,252,66,30],
   [195,288,19,138,287,81,43],[209,321,8,140,319,82,47],
   [217,355,8,138,344,86,48],[219,383,9,134,362,86,47],
   [216,402,12,134.5,381,84,42],[211,421,15,140.6,392,80,40],
   [202,439,22,143.6,403,78,36],[188,454,26,143,420,81,30],
   [169,463,37,139,433,84,27],[151,466,48,132,445,86,21],
   [131,466,69,121,454,92,13],[114,461,88,112,458,94,4.4],[109,457.6,97,108.74,457.45,97.4,.25]
 ];
 const right=[
   [122,233,4,102,234,46,14],[166,276,-11,135,279,41,27],
   [188,327,-18,144,327,56,40],[198,367,-20,143,358,61,38],
   [195,407,-16,136,394,64,36],[184,430,-5,130,419,72,34],
   [164,449,12,122,436,82,32],[144,458,33,115,446,88,24],
   [120,462,54,105,454,93,13],[102,461,80,99,458,96,5.5],[95,458,99,94.65,457.6,99.31,.27]
 ];
 // 小卷尖从星饰后面绕到鬓角前方。侧视时，靠眼角的一段明显后退，卷尖才朝前翘起。
 const small=[
   [142,253,10,125,259,34,9],[171,291,2,140,292,62,24],
   [179,330,-2,140,327,69,34],[177,366,3,133.6,365,86,31.7],
   [172,394,14,130,390,87.2,29],[164,413,32,126,406,94,28],
   [146,428,52,120,418,106,24],[127,435,74,110,426,117,18.4],
   [110,436,107,103,430,124,9],[98,431.6,131,97.74,431.2,131.18,.28]
 ];
 // 用一条贴着发面的笔触勾出内缘。正侧面与低精度版共享截面和弧长。
 function form(rows,minor){
   const dark=minor?0x52394f:0x493349;
   const sample=sculpt(a,s,rows,{
     color:(p,n,u,v)=>ombre(p[1]-46,n,-.04+.085*cos(TAU*u)-.11*bell(u-.112,.049)-.08*bell(u-.44,.14)+(minor?.026:0),1),
     edge:(p,n,u,v)=>.21+3.91*smooth(.14,.46,v)*(1-.47*bell(u-.752,.124))*(1-.84*smooth(.906,.998,v)),
     ink:(p,n,u,v)=>blend(rgb(dark),rgb(0x704971),.26*smooth(.36,.92,v))
   },minor?30:40,minor?56:68);
   const path=[],begin=minor?.21:s<0?.19:.482;
   for(let j=0;j<=42;j++){
     const t=j/42,v=mix(begin,.999,t);
     const point=sample(-.235+.012*sin(t*PI),v);
     path.push([point[0],point[1],point[2]+1.48,.091+2.28*pow(sin(t*PI),.31)]);
   }
   a.line(path,2.18,dark,'Head',{steps:55,sides:8});
   // 底边向上弯的部分补一条渐尖的实体描线，发梢再细也不会漏出肤色缝隙。
   const bottom=[];
   for(let j=0;j<=22;j++){
      const f=j/22,p=sample(.226-.051*(1-f),mix(minor?.681:.766,.999,f));
      bottom.push([p[0],p[1]+.24,p[2]+1.15,.49+1.63*pow(sin(f*2.755),.71)]);
   }
   a.line(bottom,1.53,dark,'Head',{steps:32,sides:8});
   // 外侧浅色的分束线留在两层卷发的转折处。
   const seam=[];
   for(let j=0;j<=30;j++){
     const f=j/30,p=sample(.017-.114*f,.304+.64*f);
     seam.push([p[0],p[1],p[2]+.96,.064+1.38*pow(sin(f*PI),.6)]);
   }
   a.line(seam,1.51,minor?0x9775a3:0xa58abd,'Head',{steps:42,sides:7});
 }
 form(s<0?left:right,false);
 if(s>0)form(small,true);
}

// 发束与脑后上层骨骼同向，下半段再逐渐分给中段和发梢。
function flowSkin(id,y){
 if(y<475)return between('Head','Hair'+id,smooth(368,470,y));
 if(y<613)return between('Hair'+id,'HairMid'+id,smooth(475,613,y));
 return between('HairMid'+id,'HairTip'+id,smooth(613,764,y));
}

// 沿两侧独立弧线塑造渐粉的肩前长卷。发梢在手腕上方轻轻反卷。
function frontLock(a,id,s){
 const q=s===1?0:2;
 const rows=[
 [147,368,11,104,372,19,12],[138,427,-19,97,424,-22,12],
 [120,491,19,64,489,7,19],[94,550,92,55,547,95,25],
 [99,603,112,59,597,109,24],[128,647,132,87,635,131,20],
 [130,679,143,112,665,145,15],[118,700,144,112,687,143,8],
 [103,707,137,101.4,702,137,3.8],[100,708,131,99.72,707.68,130.92,.24]
 ].map(([o,y,z,i,j,d,r],k)=>[o+q,y,z,i+q,j,d,r]);
 // 发卷转向时保留迎光面和发梢的粉色过渡。
 const paintLock=(p,n,u,v)=>ombre(p[1],n,.02+.03*cos(u*TAU)-.11*bell(u-.155,.055)-.12*bell(v-.237,.13),2);
 // 额侧的发根随头转，肩线以下逐渐由专用骨骼驱动。
 const skin=([x,y,z])=>between('Head','SideLock'+id,smooth(404,538,y));
 const point=sculpt(a,s,rows,{color:paintLock,edge:(p,n,u,v)=>.22+2.78*smooth(.098,.3,v),ink:0x634267,skin},32,44);
 const highlights=[];
 for(let j=0;j<=18;j++){
  const f=j/18,p=point(-.079+.03*sin(f*PI),.29+.39*f);
  highlights.push([p[0],p[1],p[2]+.47,.1+1.36*sin(PI*f)]);
 }
 a.line(highlights,1,0xe3c4e8,skin,{steps:24,sides:6});
}

// 将发冠、短鬓、前卷和后发分开建组，便于在 Blender 里单独微调。
function buildHair(a){
 crown(a);
 sprout(a);
 a.part('Hair_Flow');
 for(const [id,s] of sides)rearLocks(a,id,s);
 a.part('Hair_Locks');
 for(const [,s] of sides)cheek(a,s);
 a.part('Hair_Front');
 for(const [id,s] of sides)frontLock(a,id,s);
}

// 无接缝的披发先在发冠内起形，过肩后沿 S 形向两侧展开，给猫尾留出中缝。
function rearLocks(a,id,s){
 // 每一束的几何和发丝线条使用完全相同的权重。
 const skin=p=>flowSkin(id,p[1]);
 // 颈后内层压暗，两腿之间的发尾以小卷收口。
 const lining=[
 [118,278,-54,-35,286,-85,20],[170,377,-49,-24,375,-109,47],
 [183,453,-48,-15,458,-108,54],[173,515,-44,-14,511,-98,54],
 [189,595,-79,-11,574,-109,57],[222,658,-113,33,616,-132,61],
 [216,726,-112,103,684,-93,55],[189,786,-79,114,757,-58,36],
 [168,812,-65,123,796,-49,26],[140,821,-61,129,812,-49,10],
 [128,812,-61,127.6,811.8,-60.6,.26]
 ];
 sculpt(a,s,lining,{skin,edge:(p,n,u,v)=>.23+3.45*smooth(.47,.78,v),ink:0x483043,
    color:(p,n,u,v)=>ombre(p[1],n,-.33-.098*bell(p[1]-479,54)-.22*smooth(148,43,abs(p[0]))+.154*bell(abs(p[0])-149-15*sin(p[1]*.039),23))},28,48);
 // 背面最长的两片大卷。前后厚度与左右宽度独立，控制后脑到腰部的连续弧形。
 const waves=[
 [140,268,-83,-7,271,-158,34],[166,307,-74,-21,305,-178,63],
 [171,356,-69,-36,345,-165,74],[177,398,-72,-24,395,-156,81],
 [171,460,-63,-6,448,-162,76],[178,513,-78,-.56,503,-173,79],
 [199,562,-102,5,562,-175,76],[220,611,-120,20,603,-168,70],
 [221,661,-133,54,646,-153,75],[207,701,-137,110,693,-146,66],
 [203,738,-151,129,711,-145,45],[187,747,-158,139,722,-143,30],
 [167,757,-163,138,736,-144,17],[143,760,-158,127,744,-141,10],
 [113,743,-139,113.24,742.58,-138.7,.23]
 ];
 // 脑后上半圈沿着颅骨的等高线展开，再过渡到两束独立的卷发。根部埋入圆冠内侧。
 function skullJoin(p,u,v,h){
   const [x,y,z]=p;
   const [,r,f,b,c]=section(skull,min(y,409));
   const k=smooth(496,363,y),center=mix(0,c,k);
   const front=(f+b)*.5,side=min(.998,abs(x)/r);
   const back=front+(b-front)*sqrt(1-side*side)+mix(13,-2.4,smooth(272,376,y));
   const weight=smooth(65,-.1,z)*smooth(.02,-.38,h)*smooth(513,389,y);
   return [x+center,y,mix(z,back,weight)];
 }
 const primary=sculpt(a,s,waves,{skin,shape:skullJoin,edge:(p,n,u,v)=>.16+3.97*smooth(.102,.228,v),
   ink:(p,n,u,v)=>blend(rgb(0x493246),rgb(0x9979b4),.31*smooth(.81,.41,v)),
   color:(p,n,u,v)=>{
    const h=p[1],x=abs(p[0]);
    const stripe=bell(u-.413,.04)*.119+bell(u-.63,.017)*.064;
    const offset=blend(rgb(0xc2b6e1),rgb(0xd0b9e5),smooth(410,585,h));
    const flow=ombre(h,n,.026-.074*smooth(79,25,x)-stripe*smooth(.21,.5,v)-.26*smooth(-.51,.63,n[2])+.091*bell(u-.433,.043));
    const c=blend(flow,offset,smooth(478,377,h)*smooth(.31,-.28,n[2])*.975);
    const tilt=u-.025*sin(PI*3.8*v-.67);
    const brush=smooth(.484,.531,tilt)*smooth(.604,.55,tilt)*smooth(.08,.43,v)*smooth(.771,.6,v);
    return blend(c,rgb(0x8f76a9),.22*brush);
   }},48,73);
 // 背面分束线按曲面位置计算，起笔和收笔都渐细，保留大片平整发色。
 for(const [u,from,to,w,color] of [[.522,.129,.787,2.21,0x9072a9],[.374,.192,.74,2.08,0x9c80b4],[.589,.392,.791,1.25,0xab8dbd]]){
  const path=[];
  for(let j=0;j<=32;j++){
   const f=j/32,v=mix(from,to,f),p=primary(u+.023*sin(PI*2.55*f-.97),v);
   path.push([p[0],p[1],p[2]-1.2,w*pow(sin(PI*f),.7)+.09]);
  }
  a.line(path,w,color,skin,{steps:46,sides:7});
 }
 // 侧面四个清楚的大卷：向上勾的中段、外侧细缕、蓬松下卷和向里收的发尾。
 const tufts=[
  [[156,336,-75,23,23],[158,407,-85,30,36],[156,464,-111,33.5,42],[171,511,-151,34,40],[194,555,-183,33,32],
   [224,578,-213,21,24],[254,581,-228,15.4,15],[270,568,-240,9.5,10.5],[270,548,-241,5.3,5.8],[254,535,-237,.74,.75]],
  [[180,523,-136,13,13],[204,580,-159,15,16],[244,615,-190,11.7,19],[274,650,-204,10,18],
   [281,681,-202,10.2,17.5],[273,708,-191,7,12],[264,719,-174,5.5,6.8],[253,726,-166,.43,.52]],
  [[165,514,-102,24,37],[180,558,-110,31,44],[204,602,-105,37,52],[218,642,-105,42,62],
   [220,691,-127,34,58],[210,724,-163,31,51],[221,756,-199,25.3,31],[249,766,-219,16.1,21],
   [267,759,-234,9.6,13],[271,739,-241,.9,.81]],
  [[177,596,-97,20,33],[193,648,-106,39,49],[190,706,-108,46,61],[178,753,-92,43,51],
   [182,784,-99,30,34],[174,806,-132,18,21],[154,813,-161,10,10],[138,799,-169,.44,.47]]
 ];
 for(const [index,rows] of tufts.entries()){
   const pts=rows.map(([x,y,z,r,d])=>[s*x-(s>0?3:1),y+(s===1?2:0),z,r,d]);
   a.sweep(pts,{skin,axis:[0,0,1],edge:([x,y],n,u,v)=>(.37+3.77*smooth(.138,.514,v))*(1-.45*smooth(.902,1,v)),
     ink:(p,n,u,v)=>blend(rgb(0x483041),rgb(0x7d5686),.27*smooth(1,.335,v)),
     color:(p,n,u,v)=>{
        const t=u-.027*sin(v*PI*2);
        const trace=.178*bell(t-.122,.054)+.106*bell(t-.855,.049)+.105*bell(u-.54,.061);
        return ombre(p[1],n,.024-trace-.13*bell(v-.08,.28)+.083*bell(v-.69,.14)-index*.008+.117*bell(t-.066,.042)-.084*bell(t-.908,.072)*sin(PI*v));
     }},index===1?21:34,59);
   // 小截面末端用同骨骼的圆帽封闭，让内外层在逆光下也有连续轮廓。
   const tip=pts.at(-1),r=tip[3]+.1;
   a.oval(tip.slice(0,3),[r,r,tip[4]+.12],{skin,color:(p,n)=>ombre(p[1],n),edge:2.33,ink:0x493247},11,7);
 }
}

return {buildHair};
})();

// 封装 outfit 部件。
const JC_outfit=(()=>{
const {PI,TAU,sin,cos,abs,min,max,sqrt,pow,sp,bell,mix,blend,rgb,curve,section,smooth,sat,paint,between,add,mul,sub,unit,frame} = JC_atelier;
const {sides} = JC_rig;
const {star} = JC_gem;

// 星礼裙以蓝紫和金色为主，两层乳白衬布在袖口和裙底露出。
const ink=0x392939,soft=0x70556f,skinLine=0x4d313d;
const skinLight=paint(0xe99689,0xffebe0,.155);
const midnight=paint(0x272342,0x62668d,.08),vanilla=paint(0xc498b2,0xfffbf7,.132);
const gold=paint(0xdb9642,0xffdc92,.11);

// 躯干上的衣片和贴身装饰使用相同的胸腰权重。
function trunk([x,y,z]){
 return y>570?between('Spine','Pelvis',smooth(592,659,y)):
    between('Chest','Spine',smooth(528,570,y));
}
// 截面以胸腔中心为圆心，深度单独留出衣襟和下摆的厚度。
const upper=[
 [456,22,23,1],[484,24,27,2],[495,27,30,2],[502,55,38,2],
 [517,74,48,2],[538,70,55,4],[566,62,53,4],[586,57,47,2],
 [612,55,45,1],[632,54,48,2],[656,64,53,1],[678,66,53,-1],[706,69,55,0],[715,28,37,1]
];
// 取相应高度的真实弧面，叠放菱形衬色与腰带。
function torso(x,y,r=0){
 const [,w,d,z]=section(upper,y);
 return [x+5.5,y,z+(d+r)*sqrt(max(.006,1-(x/(w+r))**2))];
}

// 将短领、露肩上衣、胸口的白色菱形衬布和裸露的腰部连成一体。
function bodice(a){
 a.part('Bodice','Chest');
 a.surface(46,45,(u,v)=>{
   const y=mix(456,715,v),[,w,d,z]=section(upper,y),t=u*TAU;
   return [5.5+sin(t)*w,y,z+cos(t)*d];
  },{skin:trunk,edge:3.15,ink:skinLine,tone:1,color:(p,n)=>blend(skinLight(p,n),rgb(0xd37e79),.25*bell(p[1]-486,19))});
 a.oval([9,649,55.41],[1.84,5.2,1.68],{skin:trunk,color:0xf5a49f,tone:2},12,8);
 // 深色的高领在前面开一条小口，V 字下缘盖住锁骨。
 a.loft([[502,26,24,1,5],[488,30,33,2,5],[487,31,37,2,5],[494,30,41,2,5],[505,39,47,2,5],
  [511,57,45,2,5],[514,62,45,2,5],[523,57,42,2,5]],
  {skin:trunk,color:midnight,edge:3.1,ink,warp:([x,y,z],t,v)=>[x,y+bell(abs(x-5),14)*8*max(0,cos(t))*smooth(.5,.22,v),z]},40,20);
 // 胸前是两侧内收、下端搭在腰带下的蓝色衣片。
 for(const s of [1,-1]){
   // 肩窝的轮廓在胸前和背后分别展开，肩带沿真实曲面走线。
   function bib(u,v){
    const y=498+126*v;
    const angle=mix(.498,PI*.504,smooth(500,565,y));
    const t=(u*2-1)*angle+(s<0?PI:0);
    const [,w,d,z]=section(upper,y);
    return [5.5+sin(t)*(w+5.3),y,z+(d+6)*cos(t)];
   }
   a.surface(40,42,bib,{wrap:false,skin:trunk,edge:3.12,ink,
    color:(p,n,u,v)=>blend(midnight(p,n),rgb(0x393650),.49*bell(v-.693,.192))});
   for(const side of [0,1]){
    const line=[];
    for(let i=0;i<=28;i++)line.push(bib(side,.608*i/28));
    a.line(line,1.868,ink,trunk,{sides:7,steps:35});
   }
 }
 // 镶在弧面上的白色菱形绸缎，正面与侧面都贴住胸口。
 const panel=[[513,.34],[524,13.5],[546,38.13],[567,19.2],[583,.38]];
 a.surface(23,26,(u,v)=>{
   const [y,w]=curve(panel,v),x=(2*u-1)*w;
   return torso(x,y,8.8);
 },{skin:trunk,wrap:false,color:(p,n,u,v)=>blend(rgb(0xe7d6de),rgb(0xfff9f5),.83+.135*cos(v*22)+.05*n[0])});
 for(const s of [-1,1]){
   const piping=Array.from({length:24},(_,i)=>{
     const [y,w]=curve(panel,i/23);
     return torso(s*w,y,9.2);
   });
   a.line(piping,1.96,ink,trunk,{steps:32,sides:7});
   const dart=[];
   for(let j=0;j<14;j++){
    const t=j/13,x=s*(37+12*sin(PI*t)),y=536+58*t;
    dart.push([...torso(x,y,6.41),.12+1.31*sin(PI*t)]);
   }
   a.line(dart,1,0x373048,trunk,{sides:6,steps:19});
 }
 a.part('Crystals','Chest');
 star(a,[5,502,50.3],5.52,6.1,{skin:trunk,small:true,diamond:true,depth:1.6,gem:false});
 star(a,[5.6,518,63.27],11.86,12.48,{skin:trunk,small:true,depth:2.67});
 star(a,[5.7,546,68.8],15.82,19.7,{skin:trunk,small:true,depth:3.64});
}

// 两段手臂在肘部平滑过渡。袖口布料和小拳头按不同关节转动。
function arms(a){
 a.part('Sleeves','Chest');
 for(const [id,s] of sides){
  const arm='Arm'+id,elbow='Elbow'+id,hand='Hand'+id;
  // 先在右侧定义袖筒轴线，再沿角色中线翻到对应的一侧。
  const center=[[80,517,0],[96,544,0],[114,585,2],[131,616,4],[155,660,10],[167,687,13],[169,710,13]];
  const axis=center.map(([x,y,z])=>[s*x+5,y,z]);
  // 让手腕处的衣袖跟随手掌，肘部则有连续的弯曲区。
  const weights=p=>p[1]<654?between(arm,elbow,smooth(567,634,p[1])):between(elbow,hand,smooth(673,702,p[1]));
  a.sweep([[36,522,0,9],[52,516,0,18.3],[66,517,0,18],[78,523,1,20.5],[95,539,1,20],[109,567,2,18.78],[127,607,4,18.3],
   [147,647,7,18.6],[163,681,12,17.4],[168,702,13,15],[168,712,14,4]].map(([x,y,z,r])=>[s*x+5,y,z,r]),
   {skin:weights,color:skinLight,edge:([x,y])=>.2+3.3*smooth(60,87,abs(x-5)),ink:skinLine,tone:1},25,34);
  // 手指只塑造小拇指外轮廓和拢在掌心的拇指，保持设定图的圆手比例。
  a.oval([5+s*165.3,705.3,15],[20.3,20.7,20.6],{skin:hand,edge:3.99,ink:skinLine,tone:1,color:(p,n)=>blend(skinLight(p,n),rgb(0xffb696),.2*bell(p[1]-716,9))},26,19);
  a.oval([5+s*152,708.47,22],[11.5,13.4,11.12],{skin:hand,edge:2,ink:0x8f4551,color:skinLight,tone:1},18,13);
  const fingers=[[160,716,32,.16],[162,721,29,1.6],[164.6,723,25,.1]].map(([x,y,z,r])=>[s*x+5,y,z,r]);
  a.line(fingers,1.55,0xfeada6,hand,{steps:8,sides:6});
  // 先计算袖筒的截面和平面朝向，再把滚边和星纹附着到同一圈袖面。
  function ring(t,v,extra=0){
    const r=.319+.439*v;
    const p=curve(axis,r),f=frame(sub(curve(axis,r+.001),curve(axis,r-.001)));
    const rad=24.9+16.77*pow(v,1.51)+extra+1.2*cos(4*t);
    return add(p,add(mul(f[0],rad*sin(t)),mul(f[1],rad*cos(t))));
  }
  a.surface(42,32,(u,v)=>{
    const t=u*TAU,f=min(v/.925,1);
    return ring(t,f,-26*smooth(.924,1,v));
  },{skin:weights,edge:3.43,ink,color:(p,n,u,v)=>{
    const c=blend(rgb(0x373052),rgb(0x676995),.61+.13*n[1]-.093*n[0]+.19*n[2]+.08*cos(u*TAU*4));
    return blend(c,rgb(0x211d34),.77*smooth(.923,1,v));
  }});
  for(const [v,w,c] of [[.893,2.13,gold],[.988,1.87,ink]]){
   const hem=Array.from({length:36},(_,j)=>ring(TAU*j/36,v,.63));
   a.line(hem,w,c,weights,{axis:[s*.48,1,0],loop:true,steps:48,sides:7});
  }
  // 袖口内衬和肩上的两重白花边都是真实的波浪截面。
  function frill(h,base,lip,count,extent){
    const root=curve(axis,h),direction=unit(sub(curve(axis,h+.004),curve(axis,h-.004)));
    const [side,out]=frame(direction);
    // 花边沿袖筒轴向翻折，每个褶随周向相位轻微起伏。
    function petal(t,v){
     const b=cos(count*t+.37),r=mix(base,lip,sin(PI*.72*v))+(2.1+2.3*v)*b;
     const g=extent*v+(1-b)*(extent*.207)*v;
     return add(root,add(mul(direction,g),add(mul(side,sin(t)*r),mul(out,cos(t)*r))));
    }
    a.surface(62,10,(u,v)=>petal(u*TAU,v),{skin:weights,edge:2.76,ink:0x4b3544,color:(p,n,u,v)=>{
     const t=u*TAU;
     return blend(rgb(0xc3a0b2),rgb(0xfffcf5),.75+.17*sin(t*count+.94)+.086*n[2]+.071*n[1]+.074*v);
    }});
    const edge=Array.from({length:56},(_,j)=>petal(j*TAU/56,1));
    a.line(edge,1.82,0x4c3745,weights,{axis:direction,steps:74,sides:6,loop:true});
  }
  frill(.736,32.5,43.2,7,24.3);
  frill(.183,18.6,36.4,7,24.8);
  frill(.29,21,35.8,7,14.82);
  // 花瓣之间有金色的星心，袖面下方一颗白金星压住细金线。
  star(a,[5+s*114,574,39],8.21,8.56,{small:true,skin:weights,depth:1.65,gem:false});
  const stripe=[];
  for(let j=0;j<17;j++){
   const v=.194+j*.027;
   stripe.push([...ring(.018,v,1.26),.05+1.22*sin(PI*j/16)]);
  }
  a.line(stripe,1,gold,weights,{steps:26,sides:6});
  star(a,ring(.087*s,.541,4.5),10.5,14.42,{turn:-s*.49,small:true,gem:false,depth:2.52,skin:weights});
 }
}

// 调整腰线和裙摆相对骨盆的权重。周向相邻的两根裙骨共享装饰与绸布。
function dressSkin([x,y,z]){
 const t=(Math.atan2(x-5,z)/TAU+1)*12%12,i=Math.floor(t),f=t-i,k=smooth(617,732,y);
 return {Pelvis:1-k,['Skirt'+i]:(1-f)*k,['Skirt'+((i+1)%12)]:f*k};
}

// 分片裙和内衬按高度共用同一件裙撑。侧走或坐下时各层之间维持相近的间距。
const skirtFrame=[[626,63,55],[644,73,60],[665,85,75],[690,108,96],[719,131,121],
 [738,149,138],[758,162,154],[782,167,164],[804,168,167],[821,168,166]];

// 下裙为两层波浪衬裙。后腰给尾根留槽，侧边仍有真实厚度。
function under(t,v,layer){
 const front=cos(t),side=sin(t),fold=sin(t*15+.44*v+.36),b=sin(8*t-.07+v*.15);
 const start=641+36*pow(max(0,front),3);
 const tip=(layer?765:808)+fold*(layer?5.6:5.34)+2.46*b-18.55*side*side;
 const y=mix(start,tip,v),[,w,d]=section(skirtFrame,y);
 const r=(layer?-10.2:-13.5)+(fold*4.78+b*2.35)*v+4.81*bell(v-.925,.10)-5.92*smooth(.875,1,v)-6.3*smooth(673,637,y);
 return [5+side*(w+r),y,(d+r)*front+3.6];
}

// 深色分片裙以各自的侧边弧线作分界，所有花纹直接取样同一片布面。
function cloth(piece,s,u,v,extra=0){
 let t=0,bottom=0;
 if(piece===0){
  const half=mix(.59,.323,v);
  t=(2*u-1)*half;
  bottom=781-13.5*abs(2*u-1)+1.51*sin(3*PI*u);
 }else if(piece===1){
  const open=s>0?1.04:.632;
  t=s*mix(mix(.56,open,v),mix(1.7,1.999,v),u);
  bottom=774-31*sin(u*PI*.84)+3.72*cos(3.1*PI*u);
 }else{
  t=s*mix(mix(1.514,1.93,v),mix(PI+.043,PI-.307,v),u);
  bottom=751+15.69*sin(PI*u)-14*u;
 }
 const side=sin(t),front=cos(t),start=634+34*pow(max(0,front),5);
 const y=mix(start,bottom,v)+v*1.6*cos(t*6);
 const [,w,d]=section(skirtFrame,y);
 const r=extra+(piece===0?1.2:piece===1?1.67:1.12)+2.1*v*cos(t*6+.4)+1.6*bell(v-.87,.12);
 return [5+side*(w+r),y,(d+r)*front+3.5];
}

// 白色荷叶衬裙沿完整圆周铺开，褶底颜色随布料法线与折痕浓淡变化。
function petticoat(a){
 for(const layer of [0,1]){
  a.surface(180,31,(u,v)=>{
    const t=TAU*u,p=under(t,min(1,v/.864),layer);
    const roll=smooth(.864,1,v);
    return [mix(p[0],4,.57*roll),p[1]-12*roll,p[2]*(1-.57*roll)];
  },{skin:dressSkin,edge:(p,n,u,v)=>(layer?2.45:3.66)*(1-.91*smooth(.791,.882,v)),ink:layer?0x765772:0x432f3f,
     color:(p,n,u,v)=>{
       const q=u*TAU,fold=cos(15*q+.58*v+.49);
       const shadow=smooth(.138,.59,cos(15*q+2.17*v+.5))*.201*bell(v-.719,.103);
       return blend(rgb(0xbf96aa),rgb(0xfffcf9),.87+.118*n[1]+.274*fold+.11*sin(q*8)+.07*abs(n[2])+.161*bell(v-.785,.107)-.38*smooth(.878,1,v)-shadow);
     }});
  const hem=Array.from({length:140},(_,j)=>under(TAU*j/140,1,layer));
  a.line(hem,layer?1.95:2.05,layer?0x825b75:ink,dressSkin,{axis:[0,1,0],sides:6,steps:161,loop:true});
 }
 // 裙内藏一层深色底衬，容许轻微仰视。
 a.loft([[702,78,72,0,5],[744,91,87,0,5],[779,105,104,0,5],[781,.13,.12,0,5]],
   {color:paint(0x8a6377,0xebd8e4),skin:dressSkin},40,9);
}

// 蓝色裙片的金边沿法线抬起少许。中央的浅蓝切角是缝入裙面的一块撞色绸缎。
function overSkirt(a){
 const pieces=[[0,1],[1,-1],[1,1],[2,-1],[2,1]];
 for(const [kind,s] of pieces){
   // 让本片的包边和刺绣共用同一个衣料坐标系。
   const at=(u,v,extra=0)=>cloth(kind,s,u,v,extra);
   const reverse=kind!==0&&s<0;
   a.surface(43,29,(u,v)=>at(u,v),{skin:dressSkin,wrap:false,reverse,
     color:(p,n,u,v)=>{
      const facet=kind===0?smooth(.507,.54,u-1.21*(1-v)):0;
      const c=blend(rgb(0x352d51),rgb(0x686b9b),.64-.115*n[0]+.113*n[1]+.156*abs(n[2])+.074*cos(7*u)-.29*bell(v,.15));
      return blend(c,rgb(0x9394c8),facet*.94);
     }});
   // 衣片内侧也封住，后摆随坐姿压缩时会露出内层暗色绸面。
   a.surface(26,15,(u,v)=>at(u,v,-1.65),{skin:dressSkin,wrap:false,reverse:!reverse,color:0x2e273e});
   for(const off of [0,1]){
     const pip=[];
     for(let j=0;j<=28;j++)pip.push(at(off,j/28,.24));
     a.line(pip,2.23,ink,dressSkin,{sides:7,steps:32});
   }
   for(const [v,w,c] of [[1,2.8,ink],[.919,2.31,gold]]){
    const edge=Array.from({length:34},(_,i)=>at(i/33,v,.89));
    a.line(edge,w,c,dressSkin,{sides:7,steps:42,axis:[0,1,0]});
   }
   if(!kind||kind===1&&s<0){
    for(const side of (kind===0?[.082,.92]:[.085])){
      const line=Array.from({length:16},(_,j)=>at(side,.174+.739*j/15,1.86));
      a.line(line,1.37,gold,dressSkin,{steps:26,sides:6});
      const p=at(side,.897,3.4);
      star(a,p,5.75,6.72,{gem:false,small:true,depth:1.15,skin:dressSkin,yaw:.37*Math.sign(p[0]-5)});
    }
   }
 }
}

// 两缕缎带在腰前交叉，向后腰收回。在裙摆切换坐姿时与裙片一起变形。
function drape(a){
 a.part('Waist_Drape','Pelvis');
 for(const s of [-1,1]){
  // 前半段用横向坐标控制成衣的倒 V 形，后半段自然环向臀部。
  const guide=[
   [-2,590,57,-2,628,58],[22,601,56,23,641,59],[48,613,43,50,658,65],
   [62,619,22,79,677,65],[65,620,0,116,699,37],[64,618,-21,123,689,-16],
   [56,611,-38,102,670,-63],[32,598,-52,54,645,-82],[0,590,-57,-1,629,-84]
  ];
  // 曲率变化时给折边一条近似圆角，保留中间的蓝紫反光。
  function point(u,v,h=0){
    const [x,y,z,X,Y,Z]=curve(guide,u),t=u*PI;
    return [5+s*(mix(x,X,v)+h*1.8*sin(t)),mix(y,Y,v),mix(z,Z,v)+cos(t)*(3.41*sin(PI*v)+h)+s*1.31];
  }
  a.surface(56,12,(u,v)=>point(u,v),{skin:dressSkin,wrap:false,reverse:s<0,
    color:(p,n,u,v)=>{
      const facet=smooth(.28,.29,u-v*.082)-smooth(.407,.42,u-.046*v);
      const b=blend(rgb(0x58345f),rgb(0xbc81df),.706+.1*n[1]-.115*sin(u*PI)+.084*cos(TAU*u*3)-.056*v);
      return blend(b,rgb(0x7e4c9d),.64*facet);
    }});
  a.surface(33,6,(u,v)=>point(u,v,-3.75),{skin:dressSkin,wrap:false,reverse:s>0,color:0x482c4b});
  for(const v of [0,1]){
   const edge=Array.from({length:49},(_,j)=>point(j/48,v,.1));
   a.line(edge,2.42,ink,dressSkin,{steps:63,sides:7,axis:[0,1,0]});
  }
 }
 // 主星、领口小星和紫色腰带中央的投影分别有实体深度。
 star(a,[6.3,594,63.1],15.38,17.56,{skin:dressSkin,depth:3.81,gem:false});
 star(a,[7.2,614,66.75],18.73,21.88,{skin:dressSkin,depth:4.17});
}

// 金链按照弧长逐节相扣，右裙的悬星由腰间细带牵引，沿立体裙面垂下。
function ornaments(a){
 a.part('Embroidery','Pelvis');
 // 每个链环自身保持刚性，相邻链环仍能沿裙骨分开运动。
 function front(x,y,h=0){
   const [,w,d]=section(skirtFrame,y);
   return [x,y,3.5+d*sqrt(max(.001,1-((x-5)/w)**2))+h];
 }
 // 沿腰线贴合的弧线，两端避开交叉紫带的滚边。
 const arc=f=>front(8+46*f,707.5-31.5*f*f,7.35);
 for(let j=0;j<=16;j++){
   const f=-1+2*j/16,p=arc(f),tangent=unit(sub(arc(f+.001),arc(f-.001)));
   const l=unit([-tangent[1],tangent[0],0]);
   const wide=2.43+1.24*f*f;
   const round=Array.from({length:12},(_,k)=>{
     const t=k*TAU/12;
     return add(p,add(mul(tangent,(4.09+4.75*f*f)*sin(t)),mul(l,wide*cos(t))));
   });
   a.line(round,1.105,gold,dressSkin(p),{loop:true,steps:19,sides:7,edge:.535,ink:0x763728});
 }
 for(const s of [-1,1]){
   star(a,front(7+s*48,671,9.3),12.82,14.26,{turn:s*.36,yaw:s*.48,lean:-.597,skin:dressSkin,small:true,depth:2.96});
 }
 star(a,front(9,682,6.2),8.3,12.41,{lean:-.587,gem:false,small:true,skin:dressSkin,depth:2.72});
 star(a,front(8,718,10.46),13.36,18.55,{lean:-.683,skin:dressSkin,small:true,gem:false,depth:3.09});
 const chain=[front(55,675,7.93),front(65,686,6.97),front(72,700,6.36),front(78,714,8.14)];
 a.line(chain,1.63,gold,dressSkin,{sides:8,steps:17,edge:.73,ink:0x754036});
 star(a,front(82,718,11.66),29.6,36.65,{yaw:.55,lean:-.59,turn:-.435,skin:'Ribbon',depth:4.16});
 star(a,front(-92,728,6.4),4.73,10.86,{turn:.45,lean:-.68,yaw:-.61,small:true,gem:false,skin:dressSkin,depth:1.67});
}

// 按编辑用途划分成躯干、袖套、两层裙摆、腰封与装饰。
function buildOutfit(a){
 bodice(a);arms(a);
 a.part('Dress','Pelvis');
 petticoat(a);overSkirt(a);
 drape(a);ornaments(a);
}

return {buildOutfit};
})();

// 封装 steps 部件。
const JC_steps=(()=>{
const {sin,cos,PI,TAU,pow,max,abs,sp,bell,mix,blend,rgb,smooth,paint,curve,between,along,add,sub,mul,unit,frame} = JC_atelier;
const {sides,legAxis,tailRoute,tailNames} = JC_rig;
const {star} = JC_gem;

// 腿部、打底裤和短袜沿同一条轴线弯曲，坐下时保留膝盖的体积。
function leg(a,id,s){
 const o=legAxis(s);
 // 踝骨与膝关节的影响范围错开，合并后保持两根骨骼的平滑过渡。
 const joint=p=>p[1]<818?between('Thigh'+id,'Shin'+id,smooth(752,815,p[1])):between('Shin'+id,'Foot'+id,smooth(842,867,p[1]));
 // 在角色中轴偏置的基础上放置左右腿。
 const shift=rows=>rows.map(([y,w,d,z,x])=>[y,w,d,z,s*x+o]);
 a.loft(shift([[655,19,22,-1,46],[688,43,42,0,48],[726,41,44,1,49],
  [762,37,39,2,50],[785,34.5,36,3,51],[812,32,33,1,51.7],[841,30.4,31.3,-.5,52.6],
  [868,26.1,26.3,-2,53],[880,21,21,3,53],[891,7,9,1,53]]),
  {skin:joint,tone:1,edge:3.76,ink:0x4b3038,color:([x,y],n)=>blend(rgb(0xec9e96),rgb(0xffebe0),.81-.397*bell(y-803,17)+n[2]*.092+n[1]*.051)},29,31);
 a.loft(shift([[649,19,21,-1,36],[681,45.1,43.2,-.31,43],[696,46,43.8,-.13,48],[735,43,45,1,49],[766,40,40,2,50],
  [776,39,40,2,51],[779,36,37,1,51]]),{skin:joint,color:paint(0x80697c,0xf7e6ef,.15),edge:1.35,ink:0x54374b},24,13);
 // 短袜有浅紫双线和一圈随小腿弧度下垂的罗口。
 const sock=[[824,30.4,31,0,52],[824.3,32.3,33,0,52.1],[830,32.6,33,0,52.3],[841,32.2,32.5,0,52.7],
  [860,30,30,-.5,53],[872,28.4,30.24,1.24,53],[880,24,28,4,53],[890,1,1,5,53]];
 a.loft(shift(sock),{skin:joint,color:(p,n,u,v)=>{
   const c=blend(rgb(0xdfc6d5),rgb(0xfffbfa),.54+.39*n[2]-.115*n[0]+.24*n[1]);
   return blend(c,rgb(0xad829c),.8*bell(v-.385,.044)+.48*bell(v-.137,.052));
 },edge:2.82,ink:0x523748,warp:([x,y,z],t,v)=>[x,y+3.75*cos(t)*(1-v),z]},33,36);
}

// 随脚掌实际曲面做圆头玛丽珍鞋。楦头的轴线偏内，跟部抬高包住脚踝。
function shoe(a,id,s){
 const cx=s*53+legAxis(s),ink=0x362738;
 // 在鞋尖区域分配趾骨权重，步行后脚跟抬起时保留弯折。
 const foot=p=>between('Foot'+id,'Toe'+id,smooth(20,52,p[2]));
 // 楦底和鞋口沿同一组水平方向作半径插值。
 function last(t,r,f,y){
  const l=cos(t),x=cx+(33+3.5*l)*sp(sin(t),.86)*r-s*2*smooth(-.5,1,l);
  return [x,y+f*(10.27*l+3.39+2.72*sin(t)**2),13+51.91*sp(l,.86)*r];
 }
 const profile=[[.014,0,901.5],[.681,0,901.2],[.925,.018,898],[1.002,.077,891.6],[1.032,.21,884],
  [1.019,.604,875],[.978,1,864.3],[.91,1.21,862],[.74,1.16,861],[.585,1.29,864],[.1,1.39,885]];
 a.surface(38,24,(u,v)=>last(u*TAU,...curve(profile,v)),{reverse:true,skin:foot,edge:p=>3.27-.96*smooth(893,902,p[1]),ink,
   color:(p,n,u,v)=>blend(rgb(0x333151),rgb(0x67699c),.43+.19*n[1]+.21*n[2]-.082*n[0]+.089*bell(v-.46,.084))});
 a.loft([[894,29.5,44,12,cx],[898,32,48,12,cx],[901.5,30,45,12,cx],[904.88,22,36,11,cx],[905,.21,.21,10,cx]],
  {skin:foot,exponent:.79,color:0x322c4a,warp:p=>[p[0],Math.min(904.923,p[1]),p[2]]},32,9);
 const edge=Array.from({length:34},(_,i)=>last(TAU*i/34,.933,1.09,862.9));
 a.line(edge,2.01,ink,foot,{axis:[0,1,0],loop:true,steps:41,sides:7});
 // 鞋带向上拱起，两端接到鞋口的两侧。
 const strap=[];
 for(let j=0;j<=16;j++){
   const t=PI*(j/16-.5);
   strap.push([cx+27.6*sin(t)-1.3*s,872.2-15.2*cos(t),31+7.18*cos(t),4.2,4.52]);
 }
 a.sweep(strap,{skin:foot,color:paint(0x3c3558,0x666a9d),edge:2.2,ink,axis:[0,1,0]},14,26);
 for(const j of [-1,1])a.line(strap.map(([x,y,z])=>[x,y+j*4.2,z+1.98]),1.38,ink,foot,{axis:[0,1,0],steps:23,sides:7});
 const center=[cx+s*24.4,872,40.7];
 a.oval(center,[6.1,7.92,3.12],{color:0x895236,skin:foot,edge:1.4,ink},14,8);
 star(a,[center[0],872,44.6],8.15,10.5,{diamond:true,skin:foot,yaw:s*.483,small:true,gem:false,depth:2.49});
}

// 尾骨方向不断变化，用固定上方向建立截面。高光沿尾尖走向连续，侧视仍有完整厚度。
function tail(a){
 a.part('CatTail','TailRoot');
 // 每个截面只求一次方向，邻近尾椎以平滑的权重共同弯曲。
 let last=-1,center,l,r;
 a.surface(36,73,(u,v)=>{
   if(v!==last){
     center=curve(tailRoute,v);
     const tangent=unit(sub(curve(tailRoute,v+.0003),curve(tailRoute,v-.0003)));
     [l,r]=frame(tangent,[-.914,-.18,.72]);last=v;
   }
   return add(center,add(mul(l,max(.26,center[3])*sin(TAU*u)),mul(r,max(.26,center[4])*cos(TAU*u))));
 },{skin:(p,n,u,v)=>along(tailNames,v),edge:(p,n,u,v)=>4.1-.84*smooth(.89,1,v),ink:0x433043,
 color:(p,n,u,v)=>{
   const t=smooth(.34,.965,v),base=blend(rgb(0x8170ab),rgb(0xae74a6),t);
   const white=blend(rgb(0xd1c6ef),rgb(0xfbcce9),t);
   return blend(base,white,.69+.131*n[1]-.075*n[0]+.083*abs(n[2])-.19*bell(v-.21,.18)+.098*bell(v-.499,.061));
 }});
 // 用同色的小圆帽封住尾端，消除从轴向看到的中心孔洞。
 a.oval(tailRoute[8].slice(0,3),[3.35,3.35,3.35],{skin:tailNames[8],color:0xe7b4da,edge:3.21,ink:0x433043},17,11);
}

// 将鞋和腿分为独立网格，便于后续编辑服装和足部触地。
function buildSteps(a){
 a.part('Legs','Pelvis');
 // 裙内的连续软衬包住骨盆，前伸双腿时也闭合，底部略贴合坐垫。
 a.loft([[677,49,41,-6],[701,74,54,-6],[721,74,54,-7],[733,57,47,-7],[736,35,34,-5],[737.32,.26,.26,-5]],
  {skin:'Pelvis',color:paint(0x5e5081,0xe7d6f1),edge:.56,ink:0x695279},31,13);
 for(const [id,s] of sides)leg(a,id,s);
 a.part('Shoes','Pelvis');
 for(const [id,s] of sides)shoe(a,id,s);
 tail(a);
}

return {buildSteps};
})();

// 封装 motion 部件。
const JC_motion=(()=>{
const {sin,cos,PI,TAU,abs,min,max,hypot,sat,smooth,sub,unit,xyz,paper,U} = JC_atelier;
const {sides,tailNames,tailRoute} = JC_rig;

// 站姿的角色中心、步幅和座面距地均使用米。一个步行循环内左右各落脚一次。
const walking={seconds:1.08,distance:172*U,steps:2};
const seatLevels={Bench:.4895,Sofa:.599,Floor:0};
const sittingMeshes=['Dress','Embroidery','Waist_Drape','Hair_Flow','Hair_Front'];
const seatedTail=[
 [0,682,-43],[-34,683,-124],[-101,685,-156],[-160,684,-171],[-216,688,-145],
 [-264,692,-102],[-289,696,-64],[-306,695,-38],[-311,677,-7]
];

// 坐下时褶皱向两边铺开，保留布面厚度和前襟的刺绣，不把裙摆当刚性壳。
function compress(name,[x,y,z],floor) {
  const rel=y-619;
  if(name==='Hair_Front') {
    // 前发在坐下时沿手背外侧轻轻滑开，避免手腕穿过发梢。
    const k=smooth(490,704,y);
    return [x*(1-.264*k),y-(floor?60:44)*k,z+(floor?31:18)*k];
  }
  if(name==='Hair_Flow') {
    const s=smooth(502,777,y);
    return [x*(1+s*(floor?.18:.111)),y-73*s-(floor?25.5:27.5)*smooth(608,797,y),z+s*(8-13*smooth(-120,-170,z))];
  }
  if(y<617)return [x,y,z];
  const center=smooth(8,93,z),v=sat(rel/200),side=smooth(0,90,abs(x));
  if(floor) {
    const lap=smooth(56,122,z)*smooth(150,68,abs(x));
    const lift=(.47+.32*lap)*rel;
    const k=smooth(619,680,y),fold=smooth(670,785,y);
    return [x*(1+.21*v),y-lift+v*side*5-center*25*k*(1-fold),
      z*(1+.14*v)+center*19*k];
  }
  const near=smooth(626,708,y);
  return [x*(1+.06*v), y-rel*(.48-.155*center)-center*22*near*(1-v),
    z*(1-.055*v)+center*40*near];
}

// 给同一组网格增加两个可导出、可叠加的坐姿形态键。
function fitGarments(T,model) {
  for(const name of sittingMeshes) {
    const mesh=model.getObjectByName(name),g=mesh.geometry,at=g.attributes.position;
    g.morphTargetsRelative=true;g.morphAttributes.position=[];
    for(const key of ['SeatFold','FloorFold']){
      const delta=new Float32Array(3*at.count);
      for(let i=0;i<at.count;i++){
        const p=[at.getX(i),at.getY(i),at.getZ(i)];
        const next=compress(name,paper(p),key==='FloorFold');
        delta.set(sub(xyz(next),p),3*i);
      }
      const attr=new T.BufferAttribute(delta,3);attr.name=key;g.morphAttributes.position.push(attr);
    }
    mesh.updateMorphTargets();g.computeBoundingSphere();
  }
}

// 在矢状面解二连杆的反向运动学，支撑相保持鞋底着地，摆动相抬脚。
function solveLeg(y,z){
  const l1=hypot(94,3),l2=hypot(78,8);
  const d=min(l1+l2-.0001,hypot(y,z));
  const theta=Math.atan2(z,y)+Math.acos(max(-1,min(1,(d*d+l1*l1-l2*l2)/(2*d*l1))));
  const beta=Math.atan2(z-l1*sin(theta),y-l1*cos(theta));
  const upper=Math.atan2(3,94)-theta,lower=Math.atan2(-8,78)-beta;
  return [upper,lower-upper,-lower];
}

// 求每节相对上级尾椎的旋转。摆尾、绕向身侧和平稳落座共用原始骨段长度。
function tailControl(T) {
  const turns=[],previous=new T.Quaternion();
  for(let i=0;i<tailRoute.length-1;i++){
    const v=new T.Vector3().fromArray(unit(sub(xyz(tailRoute[i+1]),xyz(tailRoute[i]))));
    const w=new T.Vector3().fromArray(unit(sub(xyz(seatedTail[i+1]),xyz(seatedTail[i]))));
    const q=new T.Quaternion().setFromUnitVectors(v,w);
    turns.push(previous.clone().invert().multiply(q));
    previous.copy(q);
  }
  return turns;
}

// 眨眼用较快的合眼和稍慢的睁眼，睁开后恢复定稿中的圆弧上睑。
function blink(t,stamps){
  let b=0;
  for(const s of stamps)b=max(b,smooth(s-.095,s-.014,t)*smooth(s+.142,s+.023,t));
  return b;
}

// 用真实鞋底顶点求脚尖抬起后的支撑高度，保证过渡动作贴地。
function soleHeight(model,angle){
  const at=model.getObjectByName('Shoes').geometry.attributes.position;
  let height=0;
  for(let i=0;i<at.count;i++){
    const relY=43-at.getY(i)/U,relZ=6+at.getZ(i)/U;
    height=Math.max(height,relY*cos(angle)+relZ*sin(angle));
  }
  // 给曲线插值留出不到半毫米的余量，鞋掌翻起时底边不切入地毯。
  return height+.266;
}

// 一条动作的完整时序。变换都以模型的绑定姿势为基准，允许小屋随时暂停并精确取样。
function clip(T,model,turns,name,duration,kind,level=0) {
  const idle=kind==='idle',walk=kind==='walk',floor=kind.startsWith('floor'),sit=floor||kind.startsWith('seat');
  const hold=kind.endsWith('Hold'),blinkOnly=kind==='blink',swayOnly=kind==='sway',breathOnly=kind==='breath';
  const times=[],tracks=new Map();
  // 支撑脚抬起的前几帧弯曲最快，给离地和重心切换留足采样密度。
  const steps=Math.round(duration*(sit&&!hold?60:walk?48:24));
  // 为骨骼旋转、位置、形态键建立连续采样序列。
  function write(path,value) {
    if(!tracks.has(path))tracks.set(path,[]);
    tracks.get(path).push(...value);
  }
  // 在欧拉角编辑姿势，用四元数发布，避免跨帧角度跳变。
  function turn(bone,x=0,y=0,z=0) {
    write(bone+'.quaternion',new T.Quaternion().setFromEuler(new T.Euler(x,y,z,'YXZ')).toArray());
  }
  // 只改变关节原点的偏移，静止位置来自装配骨架。
  function move(bone,x,y,z) {
    const b=model.getObjectByName(bone);
    write(bone+'.position',[b.position.x+x*U,b.position.y+y*U,b.position.z+z*U]);
  }
  // 对所有相关网格同时写入形态键，保证裙边、刺绣和垂带贴合。
  for(let frame=0;frame<=steps;frame++){
    const f=frame/steps,t=duration*f,phase=TAU*f;
    times.push(t);
    const b=sin((idle?2:1)*phase);
    const go=sit?(hold?1:smooth(.14,.91,f)):0;
    const lead=sit&&!hold?sin(PI*go):0;
    const relax=sit?(hold?1:smooth(.78,1,f)):0;
    const wave=walk?phase:idle?phase*2:phase;
    const swing=cos(phase);
    const breathe=walk?sin(phase*2):b;
    // 待机和坐姿都有自己的眨眼节拍，单动作可用于精确检查闭眼。
    if(!swayOnly&&!breathOnly){
      const stamps=blinkOnly?[.29]:idle?[1.12,3.93,4.27]:walk?[.69]:hold?[1.38]:[.55];
      write('Eyes.morphTargetInfluences',[blink(t,stamps)]);
    }
    if(blinkOnly)continue;
    // 尾椎的摆幅沿长度延迟，避免整条尾巴像一根棍子。
    if(!breathOnly){
      for(let i=0;i<turns.length;i++){
        const drift=wave-i*.43;
        const motion=walk?.068:sit?.018:.052;
        const waveWeight=sit?relax:1;
        const q=new T.Quaternion().slerp(turns[i],go);
        const swingQ=new T.Quaternion().setFromEuler(new T.Euler(
          .011*sin(drift+.18)*waveWeight,motion*sin(drift)*waveWeight,
          .011*cos(drift-.41)*waveWeight));
        q.multiply(swingQ);
        // 换脚时骨盆略低，起跳前也有预备下蹲。根部提前抬尾，把高度变化分散到整条尾巴。
        if(i===0&&(walk||(sit&&!floor&&!hold))){
          const lift=walk?.066+.015*swing*swing:.046*smooth(.015,.111,f)*smooth(.28,.145,f);
          q.premultiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),lift));
        }
        // 地坐落身时先摆向外侧，再让尾尖贴近地毯，保持起止帧连续。
        if(i===0&&floor&&lead>0){
          q.premultiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),-.048*lead));
        }
        write(tailNames[i]+'.quaternion',q.toArray());
      }
    }
    if(swayOnly)continue;
    // 骨盆在坐下的过程中走平缓弧线。椅面越高，向后轻跃的幅度越大。
    const contact=walk?12-6*sin(phase)*sin(phase):0;
    const crouch=hold||floor?0:11*smooth(0,.105,f)*smooth(.218,.105,f);
    const shift=floor?-166.4*go:(level/U-166.08)*go+(78+.26*level/U)*lead-crouch;
    const dz=floor?-36*go:-426*smooth(.38,.95,go);
    if(sit||walk)move('Pelvis',0,walk?-contact:shift,walk?0:dz);
    // 呼吸主要由胸、脊椎和肩颈带动，不缩放头部。
    move('Chest',0,breathe*(walk?1.25:2.35),breathe*.76);
    turn('Spine',-.009*breathe+lead*.14+(floor?.032*go:0),walk?-.045*sin(phase):0,walk?.026*sin(phase):0);
    turn('Chest',-.008*breathe+lead*.048,walk?.023*sin(phase):0,.006*sin(wave));
    if(breathOnly)continue;
    turn('Head',.014*breathe-.09*lead+.036*go,.028*sin(wave+.21),.023*sin(phase)+.017*sin(phase*2));
    turn('Sprout',.067*sin(wave-.38),0,.087*sin(wave-.58));
    turn('Fringe',-.017*sin(wave-.59)-.018*lead,0,.009*sin(wave-1.12));
    turn('StarHook',.046*sin(wave-.5),0,.039*sin(wave+.27));
    turn('Charm',.046*sin(wave-.73),0,.047*sin(wave-.31));
    for(const [id,s] of sides){
      // 猫耳隔一拍轻转向声源，两侧的耳尖错开回弹，待机循环在头尾归位。
      const flick=smooth(.20,.237,f)*smooth(.32,.237,f)-.55*smooth(.29,.33,f)*smooth(.39,.33,f);
      const earTurn=(idle||hold)?flick*(s>0?1:.41):0;
      turn('Ear'+id,.039*sin(wave+s*.4)-.13*earTurn,s*.057*earTurn,-s*(.026*sin(wave-s)+.155*earTurn));
      // 头发的波峰比头部动作晚到，末梢振幅略大。
      turn('Hair'+id,-.025*cos(wave-.43)-.049*lead,.017*sin(wave),s*.013*sin(wave));
      turn('HairMid'+id,-.025*cos(wave-.77),0,s*.027*sin(wave-.63));
      turn('HairTip'+id,-.036*cos(wave-1.15),0,s*.043*sin(wave-.99));
      turn('SideLock'+id,.025*sin(wave-.7),0,.023*sin(wave-.24));
      // 肩、肘和腕部略有相位差。坐下时手臂向前收，手掌置于膝盖两侧。
      turn('Arm'+id,(walk?s*.29*swing:.026*sin(wave))-(floor?.394:.339)*go-.19*lead,
        -.015*s*go,s*(.017+.027*sin(wave)+-.058*go+.105*lead));
      turn('Elbow'+id,-.034-(walk?.076*(1+s*swing):.015*b)-(floor?.388:.404)*go,0,-s*.106*go);
      turn('Hand'+id,.03*cos(wave)+.15*go,0,s*.035*cos(wave));
      // 左右脚相差半个周期。站立相速度与对外公布的每周期移动距离相符。
      if(walk) {
        const q=(f+(s>0?0:.5))%1;
        const air=q<.5?0:sin(PI*(q-.5)*2)**2;
        const reach=q<.5?43-172*q:-43+86*smooth(.5,1,q);
        const r=solveLeg(172-contact-31*air,reach-5);
        turn('Thigh'+id,r[0]);turn('Shin'+id,r[1]);turn('Foot'+id,r[2]+air*.16);
        turn('Toe'+id,-air*.076);
      }else if(sit){
        const swingLeg=.145*relax*s*sin(phase*2);
        // 地坐时屈膝前伸，悬坐时小腿垂在坐垫前方。
        if(floor){
          const angle=-1.09*smooth(.26,1,go);
          const end=solveLeg(215+shift-soleHeight(model,angle),-5+163*go);
          turn('Thigh'+id,end[0],s*.097*go,0);
          turn('Shin'+id,end[1]);
          turn('Foot'+id,end[2]+angle);
        }else{
          const bend=solveLeg(172-crouch,-5);
          turn('Thigh'+id,bend[0]-1.51*go-.14*lead);
          turn('Shin'+id,bend[1]+1.44*go+.048*lead+swingLeg);
          turn('Foot'+id,bend[2]+.21*go-.046*lead-swingLeg*.43);
        }
      }
    }
    // 十二根裙骨分区承接腿部运动。坐姿褶皱与骨骼动画可以叠加。
    for(let i=0;i<12;i++){
      const a=i*TAU/12,sw=walk?-.047*sin(phase-.37)*sin(a):.004*sin(wave-a);
      turn('Skirt'+i,sw,0,walk?.013*sin(phase):.003*cos(wave-.61));
    }
    turn('Ribbon',-.02+.02*cos(wave-.53),0,.026*sin(wave-.68));
    if(sit)for(const id of sittingMeshes)write(id+'.morphTargetInfluences',floor?[0,go]:[go,0]);
  }
  const items=[];
  // 整条剪辑只保留有用的运动轨迹，恒定的姿势只记首尾两帧。
  for(const [path,buffer] of tracks) {
    const width=buffer.length/times.length;
    const fixed=buffer.every((v,i)=>abs(v-buffer[i%width])<1e-8);
    const values=fixed?[...buffer.slice(0,width),...buffer.slice(-width)]:buffer;
    const ctor=path.endsWith('.quaternion')?T.QuaternionKeyframeTrack:path.endsWith('.position')?T.VectorKeyframeTrack:T.NumberKeyframeTrack;
    items.push(new ctor(path,fixed?[0,duration]:times,values));
  }
  return new T.AnimationClip(name,duration,items);
}

// 所有动作都是真正的 glTF 动作，可由 AnimationMixer 独立播放。
function buildMotion(T,model) {
  fitGarments(T,model);
  const turns=tailControl(T);
  const clips=[
    ['Idle',6.4,'idle'],['Blink',.65,'blink'],['Breathe',3.2,'breath'],['TailSway',3.6,'sway'],['Walk',walking.seconds,'walk'],
    ['SitBench',1.48,'seat',seatLevels.Bench],['BenchIdle',3.2,'seatHold',seatLevels.Bench],
    ['SitSofa',1.58,'seat',seatLevels.Sofa],['SofaIdle',3.2,'seatHold',seatLevels.Sofa],
    ['SitFloor',1.32,'floor'],['FloorIdle',3.2,'floorHold']
  ];
  model.animations=clips.map(args=>clip(T,model,turns,...args));
  model.userData={unit:'m',height:1.25,forward:'+Z',up:'+Y',pivot:'feet',walking,seatLevels,seatTravel:426*U};
}

return {buildMotion,seatLevels,walking};
})();

// 封装 cat 部件。
const JC_cat=(()=>{
const {Atelier} = JC_atelier;
const {buildHair} = JC_hair;
const {buildHeadwear} = JC_crown;
const {buildOutfit} = JC_outfit;
const {buildSteps} = JC_steps;
const {buildMotion} = JC_motion;
const {setSkinTone} = JC_skin;
const {rig} = JC_rig;
const {buildFace,addBlink} = JC_face;

// 宿主传入自己的 Three.js 实例，角色不创建窗口、计时器或渲染器。
function createJiqiCat(T,options={}) {
  const detail=options.detail??1;
  if(!Number.isFinite(detail)||detail<.42||detail>1.5)throw RangeError('模型精度范围为 0.42 至 1.5');
  const a=new Atelier(T,detail);
  rig(a);
  buildFace(a);
  buildHair(a);
  buildHeadwear(a);
  buildOutfit(a);
  buildSteps(a);
  const model=a.finish(options.ambient!==false);
  addBlink(T,model);
  buildMotion(T,model);
  setSkinTone(model,options.skinTone);
  return model;
}

return {createJiqiCat};
})();

// 封装 controller 部件。
const JC_controller=(()=>{
const {createJiqiCat} = JC_cat;
const {setSkinTone} = JC_skin;
const {walking,seatLevels} = JC_motion;

// 每个行为可以由多个标准剪辑组成，落座结束后只循环保持姿态的部分。
const actions={
  Stand:[],Idle:['Idle'],Walk:['Walk'],Bench:['SitBench','BenchIdle'],
  Sofa:['SitSofa','SofaIdle'],Floor:['SitFloor','FloorIdle'],
  Blink:['Blink'],Breathe:['Breathe'],TailSway:['TailSway']
};

// 给 Three.js 场景复用的控制器。时间只由宿主传入，隐藏或暂停时不消耗帧。
function createActor(T,{detail=.52,model=null,height=1.25,skinTone=null}={}) {
  model??=createJiqiCat(T,{detail});
  if(skinTone)setSkinTone(model,skinTone);
  const container=new T.Group();container.name='JiqiCatActor';
  container.add(model);container.scale.setScalar(height/1.25);
  const mixer=new T.AnimationMixer(model),clips=new Map(),cache=new Map();
  for(const clip of model.animations)clips.set(clip.name,clip);
  let state='Stand',time=0,length=0,intro=0,current=null,disposed=false;
  // 取样同一份动作，把进入坐姿的过渡与已坐下的循环分开。
  function sample(sec) {
    if(disposed)return;
    time=Math.min(length,Math.max(0,sec));
    const pair=actions[state],useHold=pair.length>1&&time>=intro;
    const id=pair[useHold?1:0];
    if(!id)return;
    if(!cache.has(id)){
      const action=mixer.clipAction(clips.get(id));
      action.setLoop(T.LoopOnce,1);action.clampWhenFinished=true;cache.set(id,action);
    }
    const next=cache.get(id);
    if(current!==next){
      current?.stop();current=next;current.reset().play();
    }
    current.enabled=true;current.paused=true;current.time=useHold?time-intro:time;
    mixer.update(0);container.updateMatrixWorld(true);
  }
  // 更换动作会还原未使用的关节，避免表情、裙摆和坐姿残留。
  function play(name,offset=0) {
    if(disposed)throw Error('角色已释放');
    if(!Object.hasOwn(actions,name))throw Error('未知动作 '+name);
    current?.stop();current=null;
    state=name;
    const pair=actions[name];
    intro=pair.length>1?clips.get(pair[0]).duration:0;
    length=pair.length?intro+clips.get(pair[pair.length-1]).duration:0;
    sample(offset);container.updateMatrixWorld(true);
  }
  // 原地步行时由调用者将返回的路程应用到角色的行走方向，角色不会自行寻路。
  function update(seconds) {
    if(disposed||!length||!Number.isFinite(seconds)||seconds<=0)return 0;
    let t=time+seconds;
    if(t>length)t=intro+(t-intro)%(length-intro);
    sample(t);
    return state==='Walk'?seconds*walking.distance/walking.seconds*container.scale.x:0;
  }
  // 局部更新皮肤顶点，保留当前动作进度。
  function setSkin(hex){return setSkinTone(model,hex);}
  // 小屋可在切换昼夜时同步调整角色的整体固有色。保留原画的阴影层次。
  function setNight(enabled){
    const color=enabled?0xdbd7f4:0xffffff;
    model.traverse(obj=>{
      if(obj.isMesh)for(const mat of Array.isArray(obj.material)?obj.material:[obj.material])mat.color.setHex(color);
    });
  }
  // 角色只释放自己持有的资源，保留小屋的相机、渲染器及其他物件。
  function dispose(){
    if(disposed)return;
    disposed=true;mixer.stopAllAction();mixer.uncacheRoot(model);
    const seen=new Set();
    // 共享的骨架和材质每个只释放一次。
    model.traverse(o=>{
      if(!o.isMesh)return;
      o.geometry.dispose();
      for(const r of [o.skeleton,...(Array.isArray(o.material)?o.material:[o.material])])if(r&&!seen.has(r)){
        seen.add(r);r.dispose();
      }
    });
    container.removeFromParent();
  }
  // 返回动作状态，外部调试面板可以用同一时钟进行拖动定位。
  function status(){return {state,time,length,intro,seat:seatLevels[state]??null};}
  return {object:container,model,play,seek:sample,update,status,setNight,setSkin,dispose};
}

return {actions,createActor};
})();

// 公开角色、动作参数和资源释放接口。
export const {createActor,actions}=JC_controller;
export const {walking,seatLevels}=JC_motion;
export const {skinPalette,setSkinTone}=JC_skin;
export const {createJiqiCat}=JC_cat;
