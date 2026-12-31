// GLM 娘 · 小屋用独立模块。由 source/build-room.mjs 按依赖顺序生成。

// 封装 shade 部件。
const GLM_shade=(()=>{
// 只在创建网格时计算柔和的接触阴影。导出 GLB 后仍保留衣领、发束与皮肤之间的明暗关系。
const W=151,H=195,D=137,STEP=5;
const origin=[72,6,73],ratio=700/STEP;
const skip=new Set(['Eyes','Embroidery','Sapphire','Lace_Trim']);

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
    const factor=({Face:.44,Hair_Crown:.413,Hair_Flow:.589,Temple_Bow:.32,Pendant:.22,Shoes:.391,Plume:.326,Sleep_Mask:.28})[piece.name]??.49;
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
      }
    }
  }
}

return {shade};
})();

// 封装 skin 部件。
const GLM_skin=(()=>{
// 色卡是面部基准色。颈部、腮红、眉色、手与腿各自保留原有的明暗差和线稿。
const skinPalette=[
  {name:'原画',hex:'#fee4d9'},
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
const GLM_atelier=(()=>{
const {shade} = GLM_shade;

// 坐标以用户的 1671 × 941 设定稿为准，横轴原点在正面中央，纵轴向下，深度朝前。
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
    this.T=T;this.detail=detail;this.root=new T.Group();this.root.name='GLMGirl';
    this.bones=[];this.joints={};this.anchor={};this.pieces=[];this.lookup=new Map();
    this.ink=0x201526;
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
  // 给宝石写入带独立法线的平切面，降低采样精度时也保留切面棱角。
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
      if(!items.length||items.length>4)throw Error('宝石权重无效');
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
    mat.name='Midnight_Ink';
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
const GLM_rig=(()=>{
const {TAU,sin,cos} = GLM_atelier;

// 尾骨从腰后向角色左侧卷起，末两列为各段对应的毛束半径。
const tailRoute=[
 [0,646,-74,28,21],[4,684,-116,68,54],[56,715,-137,72,79],
 [113,720,-137,72,93],[165,701,-138,83,101],[192,649,-129,81,95],
 [191,599,-129,62,88],[192,558,-136,36,66],[237,543,-194,.3,.3]
];

// 关节名按角色本人的左右方向；双脚间距来自画稿里的鞋口中心。
const legAxis=s=>-11*s;
const sides=[['L',1],['R',-1]];
const tailNames=['TailRoot','Tail01','Tail02','Tail03','Tail04','Tail05','Tail06','Tail07','TailTip'];

// 把关节放到实际的旋转中心，在相同的初始站姿下导出和预览。
function rig(a) {
  a.joint('Root',null,[0,905,0]);
  a.joint('Pelvis','Root',[0,674,-3]);
  a.joint('Spine','Pelvis',[0,613,0]);
  a.joint('Chest','Spine',[0,544,2]);
  a.joint('Neck','Chest',[0,493,1]);
  a.joint('Head','Neck',[0,464,-2]);
  a.joint('Bow','Head',[153,203,67]);
  a.joint('Fringe','Head',[-12,185,133]);
  a.joint('Earring','Bow',[174,224,57]);
  a.joint('Tassel','Earring',[181,352,7]);
  // 裙摆四周各有独立控制点，保证坐姿时能避开膝盖和凳面。
  for(let i=0;i<12;i++){
    const t=i*TAU/12;
    a.joint('Skirt'+i,'Pelvis',[59*sin(t),622,54*cos(t)]);
  }
  a.joint('Ribbon','Skirt1',[43,605,59]);
  // 将长发与肩膀分开，避免抬手时把头发拉向手腕。
  for(const [id,s] of sides) {
    a.joint('SideLock'+id,'Head',[s*138,281,70]);
    a.joint('Hair'+id,'Head',[s*136,402,-70]);
    a.joint('HairMid'+id,'Hair'+id,[s*147,523,-99]);
    a.joint('HairTip'+id,'HairMid'+id,[s*174,652,-111]);
    a.joint('Ear'+id,'Head',[s*122,142,-24]);
    a.joint('Arm'+id,'Chest',[s*76,523,0]);
    a.joint('Elbow'+id,'Arm'+id,[s*114,597,0]);
    a.joint('Hand'+id,'Elbow'+id,[s*139,661,20]);
    a.joint('Thigh'+id,'Pelvis',[s*48+legAxis(s),690,-1]);
    a.joint('Shin'+id,'Thigh'+id,[s*51+legAxis(s),784,2]);
    a.joint('Foot'+id,'Shin'+id,[s*53+legAxis(s),862,-6]);
    a.joint('Toe'+id,'Foot'+id,[s*53+legAxis(s)-s*0.8,887,29]);
  }
  // 用连续的骨链带动整条蓬尾，白色尾绒与底毛同步。
  tailRoute.forEach((p,i)=>a.joint(tailNames[i],i?tailNames[i-1]:'Pelvis',p));
}

return {legAxis,rig,sides,tailNames,tailRoute};
})();

// 封装 face 部件。
const GLM_face=(()=>{
const {sin,cos,PI,TAU,abs,max,min,sqrt,pow,blend,rgb,bell,section,mix,smooth,curve,sub,xyz,paper} = GLM_atelier;
const {sides} = GLM_rig;

// 按正面量横向半径，按左视图量前后深度。脸下半部保留微鼓的面颊和圆下巴。
const jaw=[
  [130,.28,2,1],[162,83,80,-70],[213,145,128,-136],[255,161,139,-150],
  [290,164,137,-150],[322,165,136,-146],[341,165,136,-142],
  [350,164,142,-137],[362,162,156,-132],[375,161,159,-128],[390,160,158,-118],
  [406,155,154,-108],[419,150,149,-102],[432,136,139,-87],[443,124,122,-72],
  [453,106,102,-55],[461,79,82,-34],[466,39,58,5],[467.67,.25,42,41.63]
];

// 眼窝保留一段平缓的坡面，转到正侧视图时，虹膜上缘仍能完整读出。
function faceDepth(x,y) {
  const [,w,f,b]=section(jaw,y),l=abs(x);
  const t=min(.999999,l/w);
  const base=(f+b)/2+(f-b)/2*sqrt(1-t*t);
  const orbital=114.82-.497*(l-47)-.0009*pow(l-74,2)+.031*(y-334);
  const influence=smooth(2,45,l)*smooth(.997,.862,t)*smooth(231,293,y)*smooth(436,396,y);
  return mix(base,orbital,influence);
}

// 主色取自画稿脸中央。眼下用两团暖色薄晕，在下颌和发际线附近放少量反射色。
function faceColor([x,y,z],n){
  const rim=smooth(435,479,y)*.26+smooth(101,163,abs(x))*.35;
  let c=blend(rgb(0xfee4d9),rgb(0xf8cfc4),rim);
  c=blend(c,rgb(0xf5bdaf),.178*bell(y-287,48));
  const blush=bell(abs(x)-103,43)*bell(y-407,25);
  return blend(c,rgb(0xff9384),.374*blush);
}

// 在皮肤的曲面上绘制有厚度顺序的椭圆色块，透视镜头下侧边仍然贴脸。
function irisDisc(a,s,cx,cy,rx,ry,color,layer,angle=0,nx=36,ny=4){
  // 曲面圆盘沿中心向外采样，背面绕序按脸的朝向修正。
  a.surface(nx,ny,(u,v)=>{
    const t=u*TAU,r=.001+.999*v,l=rx*sin(t)*r,h=-ry*cos(t)*r;
    const x=s*(cx+l*cos(angle)-h*sin(angle)),y=cy+l*sin(angle)+h*cos(angle);
    return [x,y,faceDepth(x,y)+layer];
  },{color,reverse:s>0,tone:a.mesh.name==='Face'?2:0});
}

// 贴着脸颊放样眼线和眉毛。外眼角顺着原图微垂，宽度渐收。
function eyelid(a,s,path,color,layer){
  // 用局部垂直笔宽描绘眼线，转到侧面时不会悬出眼球。
  a.surface(10,32,(u,v)=>{
    const [x,y,r]=curve(path,v),ang=u*TAU;
    const h=y+Math.max(.1,r)*cos(ang);
    return [s*x,h,faceDepth(s*x,h)+layer+1.18*sin(ang)];
  },{reverse:s<0,color,tone:a.mesh.name==='Face'?3:0});
}

// 与大肥鱼和龙娘共用微垂的上眼线形状，内眼角压住瞳孔上方的小片高光。
function lashes(s){
  return s>0?
    [[32.8,318.1,.2],[35.33,317.2,4.97],[41,317.5,7.12],[56,318.46,7.79],[76,321.35,7.9],[97,325.83,7.77],[115,331.63,7.2],[130.3,338,5.54],[135.64,341.11,.28]]:
    [[33.57,320.41,.21],[37.2,319.65,5.6],[43,319.52,7.48],[59,320.33,7.97],[80,323.11,8.23],[103,328.57,8.04],[121,335.25,7.42],[134.3,342.01,4.9],[137.7,344.21,.3]];
}

// 贴合双颊绘制五官；脸下部完整留白，所有角度都保持无嘴。
function buildFace(a) {
  a.part('Face');
  a.surface(118,79,(u,v)=>{
    const y=130+337.67*(1-cos(PI*v))*.5, [,w,f,b]=section(jaw,y);
    const t=u*TAU,x=w*sin(t),h=cos(t);
    const z=h>=0?faceDepth(x,y):(f+b)/2+(f-b)/2*h;
    // 两侧发夹下面的头骨自然收窄，避免皮肤穿过鬓发。眼睑处保持原来的曲率。
    const temple=smooth(67,24,z)*smooth(126,154,x)*smooth(444,408,y);
    return [x-19.31*temple,y,z];
  },{color:faceColor,tone:1,
    // 脸内侧的凹面收窄描边厚度，斜视时不穿过鼻梁。
    edge:([x,y,z])=>4.24-4.61*smooth(18,46,z)*smooth(250,292,y)*smooth(433,394,y)*smooth(2,13,abs(x))*smooth(159,132,abs(x)),
    ink:([x,y,z],n)=>blend(rgb(0x452b3b),rgb(0xaf747b),.6*smooth(265,306,y)*smooth(429,399,y)*smooth(44,76,z)*smooth(5,30,abs(x)))});
  for(const [id,s] of sides){
    const shift=s>0?-1:0;
    eyelid(a,s,[[46,273+shift,.1],[59,270+shift,1.6],[71,269+shift,2.07],[84,272+shift,1.4],[92,277+shift,.14]],0x876674,2.3);
    eyelid(a,s,[[45,303+shift,.17],[52,301+shift,2.12],[64,300+shift,3.06],[75,301+shift,2.34],[84,304+shift,.17]],0xf0a095,1.9);
    // 两道水滴形颊红与其余桌宠的落笔粗细和方向相呼应。
    for(const [dist,y,w,h] of [[94,408,3.23,8.24],[111.6,406,3.37,9.18]]){
      irisDisc(a,s,dist,y+shift,w,h,s<0?0xf9afa4:0xffbfb1,1.86,-.367,18,4);
    }
  }
  a.part('Eyes');
  for(const [id,s] of sides){
    const right=s>0;
    const cx=right?79.6:80.1,cy=right?351.47:353.41;
    // 瞳孔底部圆润略扁，上边沿眼睑的斜度只藏入一点，侧面仍有完整轮廓。
    const outline=[[.05,-29.3],[19,-26.12],[34,-21.2],[40,-14],[41.54,.83],[37.87,16.7],[28.81,27.64],[16,33.68],[0,35.21],[-17,32.69],[-30.44,25.28],[-39.86,12.42],[-42,-1],[-41.06,-17],[-38,-33],[-27,-34.1],[-12,-31.9]];
    // 暗紫外圈与内层软高光沿同一个闭合截面分别采样。
    function iris(scaleX,scaleY,raise,tint,layer){
      a.surface(56,12,(u,v)=>{
        const [wide,high]=curve(outline,u,true);
        const t=.002+.998*v;
        const x=s*(cx+wide*t*scaleX),y=cy+(high+.068*wide)*t*scaleY+raise;
        return [x,y,faceDepth(x,y)+layer];
      },{reverse:s>0,color:tint});
    }
    iris(1,1,0,([x,y],n,u,v)=>blend(rgb(0x39293e),rgb(0x604563),smooth(343,378,y)),2.51);
    iris(.841,.842,.26,([x,y],n,u,v)=>{
      const l=abs(x)-cx,h=y-cy;
      const base=blend(rgb(0x5c457a),rgb(0x9e7cb5),.07+.94*smooth(-19,29,h));
      return blend(base,rgb(0x574469),.138*smooth(.73,1,v)+.066*bell(l-18,14));
    },3.77);
    // 大反光点位置保持左上光源，虹膜下缘的紫粉反光在两侧错开。
    const warm=(p,n,u,v)=>blend(rgb(0xfffefd),rgb(0xf1edf3),.26*v);
    // 虹膜下弧的反光从暖紫过渡到深一些的灰紫。
    const pale=(p,n,u,v)=>blend(rgb(0xddc0dc),rgb(0xc3a1d5),.54+.42*v);
    irisDisc(a,s,right?73.01:84.75,right?333.28:336.41,18.83,12.38,warm,4.99,right?.157:.222,36,6);
    irisDisc(a,s,right?82.2:77.13,right?372.91:375.17,16.52,8.16,pale,4.99,.115,34,6);
    eyelid(a,s,lashes(s),(p,n,u,v)=>blend(rgb(0x1a1421),rgb(0x3b283e),.43+.21*n[1]-.15*v),7.37);
  }
}

// 闭眼时让上眼线滑到微弯的合眼弧，所有虹膜折入眼线内部。
function addBlink(T,root) {
  const mesh=root.getObjectByName('Eyes'),g=mesh.geometry,at=g.getAttribute('position'),delta=[];
  for(let i=0;i<at.count;i++){
    const pos=[at.getX(i),at.getY(i),at.getZ(i)];
    const [x,y,z]=paper(pos),lift=z-faceDepth(x,y);
    const l=abs(x),s=x>0?1:-1,mid=s>0?352:356;
    const crease=mid+8.21*cos((l-76)*.037)+.015*(l-76);
    const isLash=lift>5.86;
    const rest=section(lashes(s),l)[1];
    const ey=isLash?crease+.63*(y-rest):crease+.0017*(y-mid);
    const ez=faceDepth(x,ey)+lift+(isLash?.97:0);
    delta.push(...sub(xyz([x,ey,ez]),pos));
  }
  const d=new T.Float32BufferAttribute(delta,3);d.name='Blink';
  g.morphTargetsRelative=true;g.morphAttributes.position=[d];
  mesh.updateMorphTargets();
}

return {addBlink,buildFace,faceDepth};
})();

// 封装 charms 部件。
const GLM_charms=(()=>{
const {TAU,PI,sin,cos,abs,max,add,mul,mix,blend,rgb,bell,curve} = GLM_atelier;

// 建立随佩戴面转动的小坐标架。领结、头侧牌和裙边饰品都使用真实空间朝向。
function mount(origin,yaw,turn=0,lean=0){
 const u=[cos(yaw),0,-sin(yaw)],d=[-sin(yaw)*sin(lean),cos(lean),-cos(yaw)*sin(lean)];
 const normal=[sin(yaw)*cos(lean),sin(lean),cos(yaw)*cos(lean)];
 // 先在徽章平面内旋转，再转到衣料的切线方向。
 function at(x,y,z){
  return add(origin,add(add(mul(u,x*cos(turn)-y*sin(turn)),mul(d,y*cos(turn)+x*sin(turn))),mul(normal,z)));
 }
 return {at,normal};
}

// 黑釉铭牌，内圈为银白嵌线，白字由三条封口的立体笔画组成。
function zPin(a,origin,w,h,options={}){
 const {yaw=0,turn=-.13,lean=0,skin=a.bind,rim=2.9,small=false}=options;
 const {at,normal}=mount(origin,yaw,turn,lean);
 const z=h*.193;
 // 圆角的四个直边交替采样，原点用非常小的中心环收口。
 function roundRect(t,r){
  const phase=t*4,i=Math.min(3,Math.floor(phase)),p=phase-i;
  const angle=PI*.5*i;
  let x,y;
  if(p<.276){
    const k=(p/.276)*PI*.5;
    x=.823+.177*sin(k);y=-.823-.177*cos(k);
  }else{x=1;y=mix(-.823,.823,(p-.276)/.724)}
  return [(x*cos(angle)-y*sin(angle))*w*r,(y*cos(angle)+x*sin(angle))*h*r];
 }
 const profile=[[.001,1.04],[.544,1.01],[.809,.985],[.907,.958],[.966,.81],[1,.306],[.994,-.74],[.93,-1],[.001,-1.13]];
 a.surface(small?28:52,18,(u,v)=>{
  const [r,d]=curve(profile,v),p=roundRect(u,Math.max(.002,r));
  return at(p[0],p[1],d*z);
 },{skin,reverse:true,edge:rim,ink:0x180f1d,
   color:(p,n,u,v)=>blend(rgb(0x160f20),rgb(0x756479),.158+.072*n[2]+.067*n[1]+.303*bell(v-.527,.057))});
 // 徽章外沿一圈细窄的浅色描线绕过四个转角。
 a.surface(48,4,(u,v)=>{
  const [x,y]=roundRect(u,mix(.78,small?.88:.851,v));
  return at(x,y,z+.774);
 },{skin,reverse:true,color:(p,n,u,v)=>blend(rgb(0xf8edef),rgb(0x9d889d),.13+.264*v+.145*sin(u*TAU))});
 const dx=.442*w,dy=.469*h,r=.106*h;
 // 用几何笔画保留 Z 的笔锋，预览和导出均不依赖字体或贴图。
 for(const [[x0,y0],[x1,y1]] of [
  [[-dx,-dy],[dx,-dy]],[[dx-.02*w,-dy],[-dx+.02*w,dy]],[[-dx,dy],[dx,dy]]
 ]){
  const p=at(x0,y0,z+1.36),q=at(x1,y1,z+1.36);
  a.line([p,q],r,0xfff9f7,skin,{axis:normal,sides:9,steps:3});
  for(const t of [p,q])a.oval(t,[r,r,r],{skin,color:0xfff9f7},9,6);
 }
}

// 银器底色，利用局部高度和法向叠加天光、腰线和下方衣物的反光。
function silver(n,h){
 const t=1-.17*abs(n[0])-.11*abs(n[2])-.07*n[0];
 const c=blend(rgb(0x70566e),rgb(0xfff8f4),.51-.225*h+.24*bell(h+.43,.23)-.255*bell(h-.23,.126)+.265*bell(h-.69,.146));
 return blend(rgb(0x523f5c),c,t);
}

// 用独立三角面构造蓝色水晶的双锥切面，绕着四角各镶一段银托。
function sapphire(a,p,w,h,options={}){
 const {skin=a.bind,yaw=0,turn=0,lean=0}=options;
 const {at,normal}=mount(p,yaw,turn,lean);
 const corners=[[0,-h],[w,0],[0,h],[-w,0]];
 const tint=[[0xeafaff,0xc4ecff,0x90c7f4],[0x4c87d1,0x83beff,0x3262a7],[0x245aaa,0x4388e4,0x24528d],[0x7aace0,0x2d61a2,0x78a8e8]];
 // 每一层用四个相同转角的截面衔接，背部也封闭。
 function point(i,f,z){
  const [x,y]=corners[i%4];return at(x*f,y*f,z);
 }
 const levels=[[.002,-2.1],[1,-1.89],[1,.57],[.83,2.08],[.681,2.12],[.62,1.04]];
 const palette=[0x25182e,0x463251,0xfffbf8,0xc2aebd,0x3d3051];
 for(let i=0;i<4;i++){
  for(let j=0;j<levels.length-1;j++){
   const q=point(i,...levels[j]),r=point(i+1,...levels[j]),s=point(i,...levels[j+1]),t=point(i+1,...levels[j+1]);
   a.facet([q,r,s],palette[j],skin);
   a.facet([s,r,t],palette[j],skin);
  }
  const q=point(i,.62,1.04),r=point(i+1,.62,1.04);
  a.facet([q,r,at(-.094*w,.036*h,.36*w+1.54)],tint[i],skin);
  a.line([point(i,1,.54),point(i+1,1,.54)],1.46,0x251c30,skin,{axis:normal,steps:3,sides:6});
 }
 a.oval(at(-.135*w,-.235*h,.303*w+1.63),[w*.092,h*.078,1.09],{skin,color:0xd5f1ff},9,6);
}

return {mount,sapphire,silver,zPin};
})();

// 封装 crown 部件。
const GLM_crown=(()=>{
const {PI,TAU,sin,cos,sqrt,pow,max,abs,sp,add,sub,mul,unit,frame,blend,rgb,smooth,bell,mix,section,paint,curve} = GLM_atelier;
const {sides} = GLM_rig;
const {mount,zPin,silver} = GLM_charms;

// 下垂兽耳的横截面。沿耳根到耳尖依次为上缘、下缘、中心深度和厚度。
const flap=[
 [86,150,203,11,14],[121,105,244,-22,29],[145,103,258,-55,37],
 [168,111,256,-87,36],[188,123,251,-110,35],[204,135,256,-129,32],
 [212,141,247,-141,31],[234,158,247,-164,27],[237,161,244,-168,26],
 [259,177,237,-193,23],[262,179,232,-197,21],[283,194,224,-220,14],
 [298,205,217,-236,7],[302,210.8,211.3,-241,.34]
];

// 双面耳廓下缘的灰紫渐变和奶白簇毛在正面、侧面和背面都能看到。
function ear(a,id,s){
 const skin='Ear'+id,ox=-4.4;
 // 从真实的横截面计算簇毛贴合的位置，耳廓随耳骨摆动时保持间隙。
 function point(x,y,z){
  const [,top,bottom,center,d]=section(flap,x);
  const h=(y-top)/(bottom-top);
  return [s*x+ox,y,center+z*d+9*(h-.5)];
 }
 // 把白色绒毛的根部固定到椭圆耳截面，再将尖端沿深度方向抬高。
 function face(x,y,side,rise){
   const [,top,bottom]=section(flap,x),se=2*(y-top)/(bottom-top)-1;
   const p=point(x,y,side*sqrt(max(.003,1-se*se)));
   return [p[0],p[1],p[2]+side*rise];
 }
 a.surface(46,56,(u,v)=>{
  const x=86+216*v,[,top,bottom]=section(flap,x),t=u*TAU;
  return point(x,mix(top,bottom,.5-.5*cos(t)),sin(t));
 },{skin,reverse:s>0,edge:3.72,ink:0x211628,color:(p,n,u,v)=>{
    const h=.5-.5*cos(TAU*u),q=.61+.17*n[1]-.12*v+.058*cos(8*TAU*u+13*v);
    const top=blend(rgb(0x24192c),rgb(0x58435f),q);
    const border=.67+.225*smooth(.57,.959,v)+.041*cos(30*v);
    return blend(top,rgb(0x927f9f),smooth(border-.04,border+.123,h)*.946);
 }});
 for(const side of [1,-1]){
  // 每片绒毛有单独的尖端和凸面，下层白毛用暗色轮廓与外耳区分。
  const row=[[140,206,240],[167,179,253],[182,179,249],[194,184,252],[206,188,244],[222,193,236],[237,198,215],[239.8,199,200]];
  a.surface(55,20,(u,v)=>{
   const [x,t,b]=curve(row,u),y=mix(t,b,v);
   return face(x,y,side,3+3.1*sin(PI*v));
  },{skin,wrap:false,reverse:s*side<0,color:(p,n,u,v)=>blend(rgb(0xad98b0),rgb(0xfff5f3),.46+.45*sin(v*PI)-.21*bell(v-.13,.12))});
  // 贴着耳内缘推出不同长度的白绒，落笔沿真实耳尖方向。
  const tufts=[
   [[159,158],[169,211],[172,233],[186,250]],
   [[184,166],[185,201],[187,234],[202,254]],
   [[193,177],[194,204],[199,228],[220,241]],
   [[202,179],[215,204],[220,215],[240,221]],
   [[211,183],[218,193],[229,199],[243,199]]
  ];
  for(const [i,nodes] of tufts.entries()){
   const coords=nodes.map(([x,y],j)=>[...face(x,y,side,2.54+i*.79),[1.5,17-i,13-i,.21][j],[2.3,5.37,4.06,.19][j]]);
   a.sweep(coords,{skin,axis:[0,0,side],edge:(p,n,u,v)=>.17+1.93*smooth(.426,.96,v),ink:0x594660,
      color:(p,n,u,v)=>blend(rgb(0x9d88a5),rgb(0xfff9f7),.153+.76*smooth(.16,.77,v)+.15*n[2]*side-.24*bell(v-.345,.13))},18,23);
  }
  // 三束耳背深色长毛尖盖住白色根部，留出自然的参差。
  for(const [i,pts] of [
    [[137,122,4],[155,141,21],[166,170,21],[184,197,12],[193,212,.28]],
    [[158,127,4],[174,151,15],[191,173,15],[203,191,10],[218,201,.23]],
    [[176,139,5],[192,157,12],[210,177,10],[228,191,7],[252,194,.24]]
   ].entries()){
    const path=pts.map(([x,y,w],k)=>[...face(x,y,side,2+9*smooth(0,3,k)),w,.41*w]);
    a.sweep(path,{skin,axis:[0,0,side],edge:(p,n,u,v)=>.26+1.84*smooth(.53,.93,v),ink:0x25182d,
     color:(p,n,u,v)=>blend(rgb(0x24182c),rgb(0x513e57),.52+.15*n[2]*side-.29*smooth(.44,.902,v)+.079*sin(TAU*u))},15,24);
  }
 }
}

// 发箍的前后边缘绕过头顶，白色绉边从发顶向外展开并弯回耳后。
function bonnet(a){
 a.part('Headband');
 const line=[[-174,201,5,1,4],[-163,151,11,7,23],[-138,115,16,8,28],
   [-100,88,18,8,34],[-57,73,16,8,37],[-5,67,13,8,39],[47,73,16,8,37],
   [90,88,18,8,34],[128,115,16,8,28],[153,151,11,7,23],[164,201,5,1,4]];
 a.sweep(line,{edge:3.26,ink:0x1a1022,color:paint(0x191022,0x40304b,.02)},30,76);
 const count=12;
 // 通过曲线导数确定布褶外展的局部法向，褶谷收窄，褶顶向两面张开。
 function ruffle(u,v){
  const t=TAU*u,phase=count*v+.09*sin(t),q=pow(abs(sin(PI*phase)),.716);
  const c=curve(line,v),dir=sub(curve(line,v+.001),curve(line,v-.001)),[x,z]=frame(dir);
  const end=smooth(0,.066,v)*smooth(1,.934,v);
  const h=(10.36+5.52*q)*(.08+.92*end);
  const d=(max(1,c[4]-6.18)+5.43*q)*(.048+.952*end);
  return add(c,add(mul(x,h*sin(t)+11.25*end),mul(z,d*cos(t))));
 }
 a.surface(28,132,ruffle,{edge:(p,n,u,v)=>.27+3.42*smooth(0,.08,v)*smooth(1,.932,v),ink:0x332137,
  color:(p,n,u,v)=>{
   const q=abs(sin(PI*(count*v+.09*sin(TAU*u))));
   const light=.562+.193*n[1]+.145*abs(n[2])-.072*n[0]+.183*q-.358*bell(q,.269);
   return blend(rgb(0xa28c9f),rgb(0xfff9f6),light);
  }});
 // 用另一条深色缎带压住褶边的根部，侧视时也能看到发箍的厚度。
 for(const s of [-1,1]){
  const path=line.map(([x,y,z,r,d])=>[x,y+11,z+s*(d+3),r*1.47,8]);
  a.sweep(path,{edge:2.01,ink:0x211427,color:paint(0x150d20,0x43324e,.12)},18,54);
 }
}

// 头饰各自绑定到佩戴或悬挂的骨骼。
function buildHeadwear(a){
 a.part('Ears');
 for(const [id,s] of sides)ear(a,id,s);
 bonnet(a);
 mask(a);
 temple(a);
}

// 软垫眼罩的上、下边线与厚度。中间向上拱起的凹口给额发留出空间。
const maskSection=[
 [0,99.5,150.5],[21,100.4,154.4],[37,103,163.5],[54,107,173],
 [71,113.5,180.6],[87,122.6,184.4],[98,131.8,183.3],[105,141.1,179.3],
 [110.4,152.2,174.8],[112,160.3,168],[112.35,164,164.4]
];
// 渐变曲率使眼罩贴合前额，中央缝线在转到侧面时仍贴在绸面。
function maskDepth(x,y){
 const l=abs(x-9);
 return 138.2+.62*(y-130)-.00259*l*l-.000000078*pow(l,4);
}
// 绒面正面的深度用于把弧形刺绣压进软垫。
function damask(x,y){
 const [,top,bottom]=section(maskSection,abs(x)),h=2*(y-top)/(bottom-top)-1;
 return maskDepth(x,y)+14.8*pow(max(.0001,1-h*h),.304)*pow(max(.009,1-(x/112.5)**2),.22);
}

// 眼罩为双面闭合的软垫，花边走完整一圈，并在波峰处自然蓬开。
function mask(a){
 a.part('Sleep_Mask');
 const cx=-21.5;
 a.surface(36,91,(u,v)=>{
  const t=u*TAU,x=112.35*sin(PI*(v-.5)),[,top,bottom]=section(maskSection,abs(x));
  const y=mix(top,bottom,.5-.5*cos(t));
  const z=maskDepth(x,y)+14.8*sp(sin(t),.608)*pow(max(.009,1-(x/112.5)**2),.22);
  return [cx+x,y,z];
 },{reverse:true,edge:3.23,ink:0x1d1221,color:(p,n,u,v)=>{
   const k=.418+.21*n[1]+.16*n[2]-.11*n[0]+.152*bell(u-.25,.113)-.177*bell(u-.483,.062);
   return blend(rgb(0x21182c),rgb(0x514058),k);
 }});
 const line=[[0,91.5],[23,92.1],[46,96.4],[67,103],[87,112.1],[106,125.8],[120,144],[123,165],
  [118,183],[103,193],[85,195],[66,191],[48,184],[33,174],[18,164.8],[0,162.1]];
 const rim=[...line,...line.slice(1,-1).reverse().map(([x,y])=>[-x,y])];
 // 轴线切向用于确定每一片布褶向外展开的方向。
 function ruffle(u,v){
  const t=TAU*u,[x,y]=curve(rim,v,true);
  const l=curve(rim,v-.001,true),r=curve(rim,v+.001,true),n=unit([r[1]-l[1],l[0]-r[0],0]);
  const q=TAU*(v*27+.038*sin(t)),f=pow(.5-.5*cos(q),.379);
  const px=x+n[0]*(8.16+4.57*f)*sin(t);
  const py=y+n[1]*(7.81+4.36*f)*sin(t);
  const z=maskDepth(px,py)-5.57+cos(t)*(8.53+3.67*f)+2.93*sin(q);
  return [cx+px,py,z];
 }
 a.surface(22,216,ruffle,{loop:true,edge:2.53,ink:0x291a30,color:(p,n,u,v)=>{
   const phase=TAU*(v*27+.038*sin(TAU*u));
   const k=.69+.194*n[1]-.073*n[0]+.129*n[2]-.298*cos(phase)+.125*sin(phase);
   return blend(rgb(0xbb9fab),rgb(0xfffaf7),k);
 }});
 // 两边的缎带从枕边接到后面的发箍，留出耳根。
 for(const [,s] of sides){
   const coords=[[97,154,72,8,6],[121,151,56,13,7],[140,150,45,13,8],[155,159,30,12,6],[159,171,-3,7,4]];
   const p=coords.map(([x,y,z,w,d])=>[s*x-9,y,z,w,d]);
   a.sweep(p,{axis:[s,0,.59],color:paint(0x1c1126,0x4c3651),edge:2.19},16,25);
 }
 a.part('Lace_Trim');
 for(const [,s] of sides){
   const lid=[[37,125.6],[41,135.4],[52,146],[68,153.4],[81,154.8],[88.5,153.1],[91.1,151.3]];
   // 沿眼罩曲率画出白线闭眼图案与五根睫毛。
   function embroider(path,w){
    const points=path.map(([x,y,r=w])=>[cx+s*x,y,damask(s*x,y)+1.64,r]);
    a.line(points,w,0xfffbf9,'Head',{steps:max(7,points.length*4),sides:8});
    for(const p of [points[0],points.at(-1)])a.oval(p,[p[3],p[3],p[3]],{color:0xfffbf9},8,5);
   }
   embroider(lid,1.74);
   for(const [x,y,tx,ty] of [[41,135,36,137],[51,145,46,150],[63,151,60,158],[74,155,74.7,162.4],[84,154,88,162]]){
    embroider([[x,y,1.44],[tx,ty,1.03]],1.42);
   }
 }
}

// 蝴蝶结的四个软袢和窄飘带向外翻折，正面以深色白字牌固定。
function temple(a){
 a.part('Temple_Bow','Bow');
 const {at,normal}=mount([156,205,82],.93,-.1);
 // 翻折面保留一条靛青的亮褶和一条深折痕。
 function silk(p,n,u,v){
  const t=u-.031*sin(v*PI*1.6);
  const f=.43+.184*n[1]-.085*n[0]+.122*n[2]+.26*bell(t-.091,.072)-.27*bell(t-.154,.042)-.14*bell(v-.1,.32);
  return blend(rgb(0x171122),rgb(0x453a64),f);
 }
 for(const s of [-1,1]){
   const top=[[2,-2,3,4,4],[12,-17,4,10,8],[22,-31,2,16,9],
    [25,-38,2,15,7],[23,-42,-5,10,6],[16,-28,-12,10,5],[3,-7,-7,4,4]];
   const wing=[[4,9,7,5,3],[18,24,10,10,9],[38,39,13,20,12],[46,49,11,26,10],
    [50,54,6,25,8],[53,55,-2,22,9],[43,43,-8,16,7],[20,24,-4,11,6],[6,14,4,5,4]];
   const streamer=[[6,12,-3,9,4],[14,42,6,12,4],[31,67,5,17,4],[39,86,1,16,3],[39.6,87.1,1,15.7,.27],[39,87.5,.3,.25,.2]];
   for(const rows of [top,wing,streamer]){
    const path=rows.map(([x,y,z,r,d])=>[...at(s*x,y,z),r,d]);
    a.sweep(path,{axis:normal,edge:3.13,ink:0x171022,color:silk},22,29);
   }
 }
 zPin(a,at(-13,-1,19),41.27,30.86,{yaw:.88,turn:-.205,rim:3.43});
 a.part('Pendant','Earring');
 for(const j of [0,1])chime(a,j);
}

// 银铃身用弧形反光、腰部双圈和下侧开槽表现材质，亮部不随实时光照漂白。
function chime(a,j){
 const x=j?199:173,y=j?326:330,z=j?-3:34,r=j?21.31:22.5;
 const base='Earring',tip='Tassel';
 const origin=[x,y,z],yaw=.695;
 const {at,normal}=mount(origin,yaw,j?-.074:.016);
 const start=j?[176,223,56]:[171,220,82];
 // 包着银色芯线的双股挂绳，上端固定在夹子背面。
 const cord=[start,[x+(j?1:3.3),260,mix(z,start[2],.45)],[x,y-r-8,z]];
 a.line(cord,2.14,0xf0e3ea,base,{steps:14,sides:8,edge:1.58,ink:0x211523});
 const hook=[];
 for(let k=0;k<12;k++){
   const t=k*TAU/12;
   hook.push(at(3.73*cos(t),-r-4+4.1*sin(t),0));
 }
 a.line(hook,1.58,0xeee4e6,base,{loop:true,sides:8,steps:22,axis:normal,edge:1.06,ink:0x372437});
 a.oval(origin,[r,r,r],{skin:base,edge:3.07,ink:0x27192a,color:(p,n,u,v)=>{
   const h=(p[1]-y)/r,k=bell(n[0]+.233,.33)*bell(n[1]-.493,.24)*smooth(.1,.6,n[2]);
   return blend(silver(n,h),rgb(0xfffbee),k);
 }},34,20);
 // 腰部宽银箍与上下窄线在转到背面后仍然连续。
 for(const [yy,rr,w,col] of [[-.9,r+.13,2.86,0x563c52],[-1.3,r+2.22,1.59,0xfff1ef]]){
  const ring=[];
  for(let k=0;k<23;k++){
   const t=k*TAU/23;
   ring.push([x+rr*cos(t),y+yy+1.77*cos(t),z+rr*sin(t)]);
  }
  a.line(ring,w,col,base,{loop:true,axis:[0,1,0],steps:39,sides:7});
 }
 a.oval([x-r*.242,y-r*.52,z+r*.814],[r*.242,r*.221,1.74],{skin:base,color:0xfffcf7},17,10);
 for(const dir of [-1,1]){
  const mouth=[];
  for(let k=0;k<=15;k++){
   const t=.34+k/15*1.217;mouth.push(at(-3, r*sin(t), dir*r*cos(t)));
  }
  a.oval(mouth[0],[4.13,4.11,4.08],{skin:base,color:0x1a1023},12,8);
  a.line(mouth,1.85,0x1a1023,base,{sides:7,steps:22});
 }
 // 下沿的小珠与冰蓝流苏用第二段骨骼形成延迟摆动。
 const tx=x+(j?-1:2),tz=z+1;
 a.line([[x,y+r,z],[tx,y+30,tz]],1.91,0x5e445e,base,{steps:5});
 a.oval([tx,y+30,tz],[3.29,3.91,3.29],{skin:tip,color:paint(0x9f7284,0xffe8cb),edge:1.54},13,9);
 a.loft([[y+32,1.21,1.21,tz,tx],[y+35,3.13,3.06,tz,tx],[y+56,6.08,5.55,tz+1,tx+1.2],
  [y+75,7.74,6.88,tz+2,tx+1.62],[y+77,6.56,6.36,tz+2,tx+1.4],[y+77.24,.23,.31,tz+2,tx+1.8]],{
    skin:tip,edge:2.09,ink:0x1e152b,warp:([x,y,z],t,v)=>[x+.55*cos(t*5),y,z+.45*sin(t*5)],
    color:(p,n,u,v)=>{
      const color=blend(rgb(0x1e3d81),rgb(0xd6f4ff),smooth(0,.694,v));
      return blend(color,rgb(0x5285cb),.59*pow(.5+.5*cos(u*TAU*6),1.91));
    }},25,16);
}

return {buildHeadwear};
})();

// 封装 hair 部件。
const GLM_hair=(()=>{
const {PI,TAU,sin,cos,abs,max,min,pow,sqrt,bell,blend,rgb,smooth,section,curve,mix,between} = GLM_atelier;
const {sides} = GLM_rig;

// 正交设定的颅顶和披发共用连续截面。最后两列分别为后缘深度和额发微偏的中线。
const skull=[
 [64,.38,-10,-10.46,-10],[69,39,27,-49,-10],[81,79,61,-83,-11],
 [101,110,94,-119,-11],[133,144,128,-152,-11],[177,174,157,-180,-11],
 [216,186,173,-197,-10],[254,192,180,-204,-9],[283,194,180,-207,-7],
 [306,194,176,-208,-6],[329,195,162,-208,-5],[357,194,145,-208,-4],
 [391,191,114,-209,-2],[420,188,92,-209,0],[454,193,46,-208,0],
 [491,201,20,-204,0],[540,216,2,-199,0],[601,231,-20,-182,0],
 [658,222,-26,-169,0],[717,191,-42,-143,0]
];

// 额前每个轮廓转折作为独立的采样经线，使轻量版也保留眉上的小分叉。
const brim=[
 [-PI,581],[-3,603],[-2.81,649],[-2.65,670],[-2.39,678],[-2.11,693],[-1.9,678],[-1.69,638],
 [-1.51,591],[-1.425,515],[-1.32,455],[-1.24,417],[-1.15,395],[-1.045,377],[-.927,356],
 [-.815,346],[-.699,331],[-.624,327],[-.556,312],[-.472,291],[-.401,272],[-.35,249],[-.30,223],
 [-.286,261],[-.269,277],[-.235,306],[-.178,309],[-.129,322,-1],[-.093,322,1.1],
 [-.072,326],[-.041,326],[.006,326],[.054,326],[.098,325],[.143,323],
 [.15,330,-7],[.178,317,-6],[.212,296,-6],[.233,268,-3],[.245,226],
 [.287,253],[.336,272],[.413,292],[.49,309],[.557,321],[.63,330],[.72,340],[.831,352],[.935,363],
 [1.05,387],[1.189,412],[1.314,456],[1.41,503],[1.51,566],[1.69,628],[1.88,656],
 [2.03,669],[2.31,672],[2.55,664],[2.78,634],[2.92,605],[3.07,584],[PI,581]
].map(([t,y,x=0])=>[t,y,x]);

// 贴近后脑的发丝先随头部运动，再过渡到两侧独立的三段发骨。
function flowSkin(id,y){
 if(y<476)return between('Head','Hair'+id,smooth(371,466,y));
 if(y<603)return between('Hair'+id,'HairMid'+id,smooth(476,601,y));
 return between('HairMid'+id,'HairTip'+id,smooth(603,732,y));
}
// 跨过背部中线时在两侧骨骼间渐变，转头时不撕裂整片披发。
function hairBind([x,y,z]){
 if(y<366)return between('Head','Fringe',smooth(67,140,z)*smooth(196,320,y)*smooth(112,56,abs(x)));
 const l=flowSkin('L',y),r=flowSkin('R',y),t=smooth(-57,57,x);
 if(t===0)return r;
 if(t===1)return l;
 const out={};
 for(const [skin,weight] of [[l,t],[r,1-t]]){
   for(const [name,w] of Object.entries(typeof skin==='string'?{[skin]:1}:skin))out[name]=(out[name]||0)+w*weight;
 }
 return out;
}

// 主发色温和偏紫，发梢逐渐变为墨蓝和靛蓝。按发片的走向控制明暗带。
function inkHair(y,n,light=0,fringe=0){
 const t=smooth(458,685,y);
 let low=blend(rgb(0x1c1429),rgb(0x161633),t);
 let high=blend(rgb(0x59465f),rgb(0x475ea9),t);
 const bright=.543+.163*n[1]-.081*n[0]+.112*abs(n[2])+.066*bell(y-235,66)+light;
 const tone=blend(low,high,bright);
 return blend(tone,rgb(0x806379),fringe*.836*smooth(252,338,y));
}

// 披发在背面的外壳和内层沿头骨闭合；额前单独收出有厚度的弧形发尖。
function scalp(t,v){
 const q=abs(t),[,end,drift]=section(brim,t),f=min(1,v/.904);
 const y=64+(end-64)*pow(f,1.655);
 const [,r,front,back,c]=section(skull,y);
 const low=smooth(363,527,y),rear=smooth(1.14,1.71,q);
 const roll=smooth(.904,1,v),angle=t+.036*sin((y-376)*.018+t*3)*low*rear;
 const b1=bell(t+.30,.034)+bell(t-.245,.04);
 const b2=bell(q-.87,.064)+.63*bell(q-1.61,.084);
 const line=bell(q-2.45+.077*sin(.011*y),.092)+.75*bell(q-2.98+.098*sin(.012*y),.079);
 const mod=1-.019*b1*smooth(.3,.87,v)-.027*b2*smooth(.27,.95,v)-.034*line*smooth(181,432,y);
 const x=c+r*sin(angle)*mod*(1-roll*(.015+.227*rear))+drift*smooth(.758,.904,v);
 const y1=y-roll*(5+26*rear);
 let z=(front+back)*.5+(front-back)*.5*cos(angle)*mod;
 z-=smooth(270,336,y)*(14*bell(q-.012,.39)+46*bell(q-.56,.22)+28*bell(q-.91,.362));
 // 整周十组波峰首尾相接，背面的中缝不产生深度台阶。
 z+=low*7.41*cos(10*angle+.013*y)*rear;
 z=mix(z,rear>.7?-88:(front+back)*.5+8,roll*(.171+.747*rear));
 return [x,y1,z];
}

// 由原画横纵坐标反求毛发表面的三维位置，发缝和高光都跟随姿势。
function hairDepth(x,y,rear=false){
 let a=0,b=1.492,p;
 const s=x<section(skull,y)[4]?-1:1;
 for(let i=0;i<15;i++){
  const m=(a+b)*.5,theta=s*(rear?PI-m:m);
  const [,end]=section(brim,theta);
  const v=.904*pow(min(1,max(.000001,(y-64)/(end-64))),1/1.655);
  p=scalp(theta,v);
  if((x-p[0])*s>0)a=m;else b=m;
 }
 return p[2];
}

// 连续发面的灰紫色柔光斑，正背各有不同的形状。
function hairShine(a,rear=false){
 const specs=rear?[[73,196,10.93,22.39,.427],[-43,224,6.74,12.84,-.202],[-67,226,5.81,11.6,-.174]]:
 [[-138.5,232.5,8.55,16.9,-.55],[-117.7,233,3.56,8.02,-.397],[11,226.5,3.88,8.79,.233],[-83,230,3.19,9,-.28],[52,226,3.04,8.18,.31]];
 const raise=rear?-1.77:1.78;
 for(const [cx,cy,w,h,k] of specs){
   a.surface(24,5,(u,v)=>{
    const r=v*.997+.003,y=cy+r*h*sin(u*TAU),x=cx+r*w*cos(u*TAU)+(y-cy)*k;
    return [x,y,hairDepth(x,y,rear)+raise];
   },{reverse:!rear,color:(p,n,u,v)=>blend(rgb(0x76657d),rgb(rear||w>7?0x685575:0x44364d),.28+.46*v*v+(w<3.6?.28:0))});
 }
 const patch=rear?
 [[-28,230,231],[-26,206,242],[-19,198,242],[-10,205,237],[-3,204,233],[8,198,235],[19,197,238],[25,207,231],[27,219,220]]:
 [[-49,230,231],[-47,219,240],[-40,212,238],[-35,213,241],[-26,217,244],[-14,211,236],[-6,212,239],[-1,220,238],[.4,230,231]];
 a.surface(35,10,(u,v)=>{
   const [x,t,b]=curve(patch,u),y=mix(t,b,v);
   return [x,y,hairDepth(x,y,rear)+raise];
 },{wrap:false,reverse:rear,color:(p,n,u,v)=>blend(rgb(0x605069),rgb(0x766078),.3+.13*sin(v*PI))});
}

// 把发冠与披发合成一张外壳，并在发际线内侧补出笔锋与厚度。
function crown(a){
 a.part('Hair_Crown',hairBind);
 const count=brim.length-1,per=max(2,Math.round(a.detail*3));
 // 在设定稿中两处发缝最深的位置准确落一列控制点。
 function tilt(u){
   const x=u*count,j=min(count-1,Math.floor(x));
   return mix(brim[j][0],brim[j+1][0],x-j);
 }
 a.surface(count*per/a.detail,64,(u,v)=>scalp(tilt(u),v),{
   edge:([x,y,z],n,u,v)=>mix(3.94,1.81,smooth(.724,.904,v)*smooth(30,115,z)),
   ink:(p,n,u,v)=>blend(rgb(0x190f22),rgb(0x483449),.86*smooth(246,350,p[1])*smooth(76,127,p[2])),
   color:([x,y,z],n,u,v)=>{
    const t=tilt(u),l=abs(t);
    const part=.19*bell(t+.302,.035)+.22*bell(t-.24,.031)+.19*bell(l-.87,.045)+.18*bell(l-1.42,.095);
    const rear=smooth(1.23,1.78,l),q=l+.055*sin(y*.014+l);
    const locks=(.102*cos(q*13.42+.05)+.052*cos(q*22.31+.11)-.165*bell(q-2.47,.079))*smooth(182,516,y);
    const base=inkHair(y,n,-part*smooth(.22,.77,v)+rear*(locks-.035)+.037*bell(l-.06,.18),bell(t-.014,.28));
    return blend(base,rgb(0x211427),.415*smooth(.911,1,v));
   }});
 hairShine(a);hairShine(a,true);
 // 扫过两边额发的短发丝，转折在自由端收成细尖。
 for(const [theta,start,end,radius,ink] of [[-.302,.35,.916,1.88,0x291929],[.245,.33,.928,1.64,0x2a1a29],[-.847,.33,.73,1.5,0x28192d],[.77,.42,.83,1.35,0x2d2136],
  [-2.917,.31,.81,2.58,0x312239],[2.573,.311,.796,2.43,0x302138],[-2.247,.19,.83,2.03,0x312338],[2.29,.32,.763,2.81,0x2c1f36],[-1.937,.223,.662,2.11,0x34223c]]){
  const pts=[];
  for(let k=0;k<=24;k++){
   const f=k/24,t=theta+(abs(theta)>1?.082:.014)*sin(f*PI*1.76);
   const p=scalp(t,mix(start,end,f));
   pts.push([p[0]+1.26*sin(t),p[1],p[2]+1.51*cos(t),.04+radius*pow(sin(f*PI),.76)]);
  }
  a.line(pts,radius,ink,hairBind,{steps:38,sides:7});
 }
 for(const [l,r] of [[-.882,-.302],[.246,.897]]){
  const pts=[];
  for(let j=0;j<=76;j++){
   const t=mix(l,r,j/76),p=scalp(t,.904);
   pts.push([p[0],p[1],p[2]+.45,.32+1.04*pow(sin(PI*j/76),.39)]);
  }
  a.line(pts,1.3,0x392537,hairBind,{steps:90,sides:6});
 }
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


// 以可变宽曲线在指定发片上放置渐细的发束分界线。
function seam(a,point,u0,u1,v0,v1,radius,ink,skin='Head',rear=false,swirl=0){
 const path=[];
 for(let i=0;i<=32;i++){
   const f=i/32,u=mix(u0,u1,f)+swirl*sin(PI*f),p=point(u,mix(v0,v1,f));
   path.push([p[0],p[1],p[2]+(rear?-1.12:1.11),.076+radius*pow(sin(f*PI),.684)]);
 }
 a.line(path,radius,ink,skin,{steps:48,sides:6});
}

// 两侧耳前短发内扣，收笔处弧度不同。内层略高，能看见分叉内的皮肤。
function cheek(a,s){
 const k=s>0?1:0;
 const rows=[
 [135,191,23,104,200,62,6],[164,238,32,126,232,79,29],
 [185,283,22,131,270,78,42],[190,317,12,124,305,65,49],
 [188,349,2,122,336,61,47],[181,370,6,122,357,64,45],
 [169,388,21,123,375,56,41],[153,402,34,121,385,68,35],
 [136,411,44,115,395,75,28],[119,416,59,108,405,76,18],
 [106,416,72,102,411,78,7],[98,414,81,98.17,413.65,81.32,.24]
 ].map(([x,y,z,i,j,t,h],m)=>{
  const f=smooth(1,11,m);
  return [x-k*(6+3*f),y+6*k*f,z,i-k*(6+4*f),j+5*k*f,t,h];
 });
 const major=sculpt(a,s,rows,{
  color:(p,n,u,v)=>inkHair(p[1],n,-.034+.108*cos(TAU*u)-.19*bell(u-.144,.049)+.082*bell(v-.676,.13),.818*smooth(.436,.896,v)),
  edge:(p,n,u,v)=>.12+3.19*smooth(.263,.54,v)-1.31*smooth(.84,1,v),ink:0x1d1327},36,42);
 const small=[
 [151,211,18,114,226,41,14],[164,257,13,118,261,52,16],
 [167,307,6,120,294,62,29],[164,341,15,123,326,66,41],
 [152,367,26,123,351,62,39],[141,383,43,118,369,66,33],
 [122,392,65,112,385,74,19],[104,392,88,104.14,391.62,88.23,.24]
 ].map(([x,y,z,i,j,t,h],m)=>{
  const f=smooth(1,6,m);
  return [x-k*(5+3*f),y+7*k*f,z-5*k,i-k*(5+3*f),j+7*k*f,t-5*k,h];
 });
 const minor=sculpt(a,s,small,{
  color:(p,n,u,v)=>inkHair(p[1],n,-.018+.102*cos(TAU*u)-.151*bell(u-.119,.059)+.137*bell(v-.739,.157),.551*smooth(.456,.913,v)),
  edge:(p,n,u,v)=>.19+2.495*smooth(.287,.655,v),ink:0x362237},32,38);
 seam(a,major,.053,-.11,.212,.971,1.85,0x2d1e33);
 seam(a,minor,.749,.764,.234,.982,1.66,0x371e32);
 seam(a,major,.764,.805,.563,.981,1.83,0x261329);
 // 左边额发单独绕过眉梢，画稿里有一根落到眼线上的尖发。
 if(s<0){
  const tuft=[[99,170,91,81,173,111,14],[91,218,128,64,216,129,24],
   [89,256,137,73,257,139,17],[83,291,128,74,289,122,12],[74,314,111,73.74,314,111,.3]];
  sculpt(a,s,tuft,{edge:(p,n,u,v)=>.24+2.01*smooth(.27,.71,v),ink:0x271326,color:(p,n,u,v)=>inkHair(p[1],n,-.148+.139*v)},18,32);
 }
}

// 额前短碎发从主体下缘长出，两笔收尖，打破对称的齐刘海。
function fringeTips(a){
 // 宽刘海下端的两绺碎发各有不同的弧线，交叠处留一笔柔和的阴影。
 const inner=[
 [37,222,138,-23,224,138,11],[37,276,144,-11,272,146,23],
 [31,307,136,-1,304,132,27],[23,324,131,-5,318,143,24],
 [11,332,139,-9,327,148,13],[-5,337,147,-13,333,151,6],
 [-17,337,151,-16.91,336.68,151.2,.22]
 ];
 const main=[
 [24,226,135,-53,225,124,12],[24,260,137,-54,262,129,20],
 [22,286,144,-49,287,140,26],[18,306,144,-39,303,141,29],
 [13,320,142,-27,319,145,23],[15,330,144,-8,329,151,15],
 [19,335.4,150,5,335.7,151,8],[21.7,336.1,152,21.45,336.33,152.1,.23]
 ];
 for(const [i,rows] of [inner,main].entries()){
   const point=sculpt(a,1,rows,{skin:hairBind,ink:0x413043,edge:(p,n,u,v)=>.17+1.92*smooth(.343,.78,v),
    color:(p,n,u,v)=>inkHair(p[1],n,-.077+.082*cos(TAU*u),i?.94:.691)},24,32);
   seam(a,point,i?.117:.167,i?.191:.08,.46,.982,1.03,0x53384f,hairBind);
 }
}

// 肩线前方的小弯钩。靠前的发束单独绑定，不随转头穿进胸口。
function frontLock(a,id,s){
 const rows=[
  [151,350,0,111,357,11,10],[154,404,-2,99,407,12,24],[132,432,5,96,419,23,29],
  [117,464,15,92,448,41,21],[111,480,26,86,465,44,22],[111,506,36,86,491,50,15],
  [100,516,39,82,512,52,13],[90,525,33,77,519,45,7],[79,521,22,79.4,520.71,22.21,.24]
 ];
 // 上端随头部转动，及肩部分由鬓发骨接管。
 const skin=p=>between('Head','SideLock'+id,smooth(402,513,p[1]));
 const lock=sculpt(a,s,rows,{skin,edge:(p,n,u,v)=>.32+3.38*smooth(.06,.45,v)-1.14*smooth(.84,1,v),ink:0x191224,
  color:(p,n,u,v)=>inkHair(p[1],n,-.103+.099*cos(TAU*u)-.128*bell(u-.132,.055)-.14*bell(v-.139,.21)+.066*bell(v-.553,.092))},27,46);
 seam(a,lock,.086,-.077,.208,.858,1.28,0x2d213b,skin,false,-.084);
}

// 组装发冠、短鬓、肩前卷和披发，保留独立编辑的网格组。
function buildHair(a) {
 crown(a);
 a.part('Hair_Locks');
 for(const [,s] of sides)cheek(a,s);
 fringeTips(a);
 a.part('Hair_Front');
 frontLock(a,'L',1);
 a.part('Hair_Flow');
 for(const [id,s] of sides)rearLocks(a,id,s);
 tuck(a);
 overlayLocks(a);
 drapeRear(a);
 backStrokes(a);
}

// 披发中层和外侧发卷。主束控制剪影，细卷留出能透过背景的空隙。
function rearLocks(a,id,s){
 // 下垂的底层和外卷共享同一组分段权重。
 const skin=p=>flowSkin(id,p[1]);
 // 靠近颈部的底层头发封住发冠内侧，两绺在腰背自然分开。
 const base=[
 [136,299,-54,-22,290,-94,21],[181,363,-28,-15,350,-80,45],
 [178,410,-34,-30,413,-84,60],[189,461,-42,-19,453,-93,65],
 [190,506,-55,-16,496,-102,66],[210,551,-59,16,545,-96,64],
 [224,612,-76,49,596,-109,69],[224,671,-88,71,642,-99,65],
 [205,709,-87,112,683,-108,55],[181,733,-85,146,694,-110,30],
 [155,731,-81,150,712,-91,15],[146,717,-76,146.27,716.7,-76,.36]
 ];
 const inner=sculpt(a,s,base,{skin,edge:(p,n,u,v)=>.22+3.81*smooth(.24,.65,v),ink:0x191426,
   color:(p,n,u,v)=>inkHair(p[1],n,-.31-.11*bell(p[1]-480,59)-.19*smooth(163,51,abs(p[0]))+.137*bell(abs(p[0])-161-21*sin(p[1]*.035),21))},32,58);
 seam(a,inner,.006,.085,.254,.84,1.61,0x161128,skin,false,.049);
 // 后脑两束大卷沿颅顶切线贴合，肩部以下的发片在背面也有清楚的内外分束。
 const rear=[
 [126,281,-91,8,283,-109,24],[158,328,-66,-10,343,-127,38],
 [156,374,-64,1,381,-119,43],[165,422,-57,1,416,-129,56],
 [168,471,-56,1,469,-147,75],[171,523,-69,12,524,-134,83],
 [203,563,-98,34,556,-132,83],[223,606,-121,73,594,-133,73],
 [218,645,-134,111,613,-132,61],[194,669,-146,136,638,-116,52],
 [152,675,-141,131,654,-121,22],[123,660,-126,123.36,659.6,-126,.36]
 ];
 // 发根在头内起形，发冠分缝的末端和长卷交叠。
 function join([x,y,z],u,v,h){
  const [,w,f,b,c]=section(skull,min(y,524));
  const q=(x-c)/w;
  const zz=(f+b)*.5-(f-b)*.5*sqrt(max(.002,1-q*q));
  const t=smooth(542,448,y)*smooth(.48,-.2,h);
  return [x,y,mix(z,zz+mix(28,-1.98,smooth(409,521,y)),t)];
 }
 const lobe=sculpt(a,s,rear,{skin,shape:join,edge:(p,n,u,v)=>.25+3.67*smooth(.187,.458,v),ink:0x1e142b,
   color:(p,n,u,v)=>inkHair(p[1],n,-.034-.21*smooth(-.52,.72,n[2])+.084*bell(u-.466,.041)-.144*bell(u-.416,.041)-.11*bell(u-.618,.063)+.043*bell(p[1]-444,42))},39,60);
 seam(a,lobe,.462,.41,.232,.947,1.47,0x241a34,skin,true,.036);
 seam(a,lobe,.516,.638,.253,.911,2.18,0x281e38,skin,true,.049);
 // 外侧轮廓的四条飞发与三缕厚卷，各自具有圆润的截面和收尖的笔触。
 const paths=[
 [[162,204,-17,6,7],[189,249,-29,9,12],[214,301,-45,5,10],[228,352,-46,3.77,7.6],[222,389,-61,6.55,11],[202,406,-61,6.1,10],[171,413,-59,3.6,8.1],[145,405,-47,.18,.23]],
 [[172,305,-36,6,11],[200,353,-44,4.98,9.8],[199,390,-39,4.38,9.1],[190,417,-41,5.04,8.5],[173,425,-44,.15,.16]],
 [[168,365,-64,9,15],[181,421,-80,14.1,22],[209,457,-119,5.9,9],[237,489,-177,5.78,9],[242,522,-217,9.8,12],[227,546,-222,11,14],[201,564,-189,13,16],[171,556,-126,.4,.65]],
 [[139,357,-64,22,32],[169,413,-68,18,34],[179,472,-89,26,41],[204,522,-115,32,46],[226,579,-142,26.5,43],[214,642,-138,27,32],[208,695,-118,18,34],[191,723,-85,10.23,19],[169,733,-71,.43,.77]],
 [[180,463,-85,11,14],[193,511,-90,21.5,25],[233,557,-89,9.4,17.7],[262,592,-81,11.5,18.3],[268,625,-88,7.2,15],[260,648,-92,5.31,12.59],[237,660,-98,3.3,6],[211,648,-106,.27,.56]],
 [[199,581,-114,7,11],[218,625,-128,11.22,16.3],[236,669,-136,7.04,14.3],[244,699,-129,5.68,11.5],[231,722,-128,3.94,9.85],[209,725,-119,2.48,6],[194,710,-107,.28,.57]],
 [[137,386,-14,14,18],[160,444,-22,25,28],[168,497,-43,26,26],[191,543,-47,31,34],[210,601,-53,26,37],[209,646,-53,23,32],[190,679,-63,17,23],[164,689,-53,9.21,14],[147,678,-38,.3,.34]],
 [[157,356,-11,6,9],[168,407,1,11,15],[160,446,-5,15,19],[159,482,-22,16,21],[151,515,-41,16,22],[136,547,-44,12,14],[118,563,-41,8.8,10],[115,585,-49,5.94,9],[135,593,-52,2.15,4.1],[155,585,-49,.22,.32]]
 ];
 for(const [index,nodes] of paths.entries()){
  const thin=[0,1,2,4,5].includes(index);
  const pts=nodes.map(([x,y,z,r,d],j)=>[s*x+(s>0?0:-1),y+(s>0?4:0),z,r,d]);
  a.sweep(pts,{skin,edge:(p,n,u,v)=>min(1,.42+2.7*smooth(.032,.357,v))*(thin?2.41:3.38)*(1-.56*smooth(.83,.998,v)),ink:(p,n,u,v)=>blend(rgb(0x181024),rgb(0x181537),smooth(523,686,p[1])),
   color:(p,n,u,v)=>{
    const t=u-.026*sin(PI*3.13*v);
    const stripe=.16*bell(t-.132,.049)+.121*bell(t-.844,.058)+.126*bell(u-.547,.063);
    return inkHair(p[1],n,.017-stripe-.091*bell(v-.135,.24)+.136*bell(v-.566,.081)+.08*bell(t-.045,.066)-.074*bell(t-.83,.09)*sin(PI*v));
   }},thin?16:28,thin?35:51);
  const tip=pts.at(-1);
  a.oval(tip,[tip[3]+.14,tip[3]+.14,tip[4]+.1],{skin,color:(p,n)=>inkHair(p[1],n),edge:1.65,ink:0x211931},9,5);
 }
}

// 在别有发夹的一侧留出耳坠通道，让铃铛贴着太阳穴后侧垂下，不挡侧面的眼睛。
// 整个发束和轮廓层使用同一个连续形变，避免发丝和发面分离。
function tuck(a){
 for(const m of a.pieces.filter(p=>p.name.startsWith('Hair_'))){
  for(let i=0;i<m.p.length;i+=3){
    const x=m.p[i]*700,y=905-m.p[i+1]*700,z=m.p[i+2]*700;
    const h=smooth(118,181,x)*smooth(123,258,y)*smooth(466,368,y);
    const q=h*(.22+.78*smooth(-92,20,z));
    // 向一侧梳开靠近尾根的长发，把上翘的大尾留在裙摆和发梢之间。
    const tail=smooth(7,145,x)*smooth(455,610,y);
    const inward=smooth(430,644,y)*smooth(25,180,x);
    // 两颊向外展开，刘海内侧在外眼角收笔，长发承接微鼓的脸型。
    const jaw=smooth(160,336,y)*smooth(536,435,y);
    const side=Math.sign(x)*smooth(40,110,abs(x));
    const widen=jaw*side*(7.4+12.6*bell(abs(x)-122,38));
    m.p[i]+=(widen-q*21-inward*(x*.412+7*smooth(-140,26,z)))/700;
    m.p[i+1]-=(jaw*smooth(346,423,y)*16.47)/700;
    m.p[i+1]+=tail*20/700;
    m.p[i+2]-=tail*(84+z*.71)/700;
    m.p[i+2]-=(h*smooth(128,167,x)*smooth(-42,89,z)*24+smooth(116,131,x)*smooth(16,74,z)*bell(y-345,35)*18)/700;
  }
 }
}

// 额前下垂的细卷、颈后的外翻长卷各有一条略亮的发丝反射带。
function overlayLocks(a){
 const curves=[
  ['R',[[142,374,21,15,13],[136,424,35,22,19],[114,458,45,22,22],[101,489,49,18,22],
    [110,518,54,16,21],[139,544,41,14,19],[158,569,26,8.36,16],[149,588,17,5.28,12],
    [132,591,14,3.29,7],[117,581,10,.34,.41]]],
  ['R',[[157,359,-4,10,11],[172,422,0,15,17],[164,483,9,20,18],[184,551,1,22,25],
    [215,607,-7,21,24],[221,652,-15,16.83,22],[204,680,-24,14,19],[188,690,-31,8,13],[158,687,-38,.47,.52]]],
  ['L',[[141,364,-27,13,14],[158,422,-43,20.1,25],[161,463,-75,22,24],[175,497,-105,20.7,26.6],
    [194,520,-124,18,28],[193,540,-151,14.86,21],[169,552,-159,9.34,16],[122,545,-160,8.2,14],[92,529,-170,.39,.56]]],
  ['R',[[184,433,-12,3,4],[182,471,-3,7,9],[200,507,1,11,14],[224,548,-14,6,9],
    [236,603,-29,9,12],[247,635,-56,6,9],[239,656,-83,4.38,5],[211,670,-82,.32,.36]]]
 ];
 for(const [i,[id,rows]] of curves.entries()){
  const s=id==='R'?-1:1;
  // 额前短发绑定鬓发骨，后方的长卷沿三段发骨过渡。
  const skin=p=>i?flowSkin(id,p[1]):between('Head','SideLock'+id,smooth(405,521,p[1]));
  const paths=rows.map(([x,y,z,w,r])=>[s*x,y,z,w,r]);
  a.sweep(paths,{skin,ink:0x1e142b,edge:(p,n,u,v)=>.19+(i===3?2.09:3.11)*smooth(.081,.355,v)-1.14*smooth(.887,1,v),
    color:(p,n,u,v)=>{
     const q=cos(TAU*(u-.037*sin(PI*v*2.36)));
     const c=inkHair(p[1]-(i===0?56:0),n,.063*q+.118*bell(v-.518,.153)-.101*bell(v-.077,.138)-.158*bell(u-.143,.054));
     const h=bell(u-.071,.048)*sin(PI*v);
     return blend(c,rgb(i?0x5168b4:0x8b7192),.266*h);
    }},23,47);
 }
}

// 从头顶的分缝沿后脑过渡到肩胛的三缕披发，外缘向两边舒展，中央留出尾根。
function drapeRear(a){
 for(const [id,s] of sides){
  const bend=s>0?1:0;
  // 披发内外层使用相同的高度函数，避免头部移动时撕开分缝。
  const skin=p=>flowSkin(id,p[1]);
  const back=[
   [118,249,-78,8,249,-118,13],[132,318,-101,8,314,-130,28],
   [142,379,-105,11,371,-126,38],[148,443,-94,18,441,-124,52],
   [154,491,-109,21,480,-152,71],[174,537,-119,23,523,-156,67],
   [192,566,-137,53,555,-143,67],[198,603,-146,83,581,-134,66],
   [176,646,-134,120,610,-126,48],[151,658,-142,122,632,-131,26],
   [133,655,-136,124,643,-133,16],[118,644,-133,118.41,643.56,-133.1,.38]
  ].map(([x,y,z,i,j,k,d],t)=>{
   const h=bend*smooth(3,8,t);
   return [x-51*h,y-62*h,z-14*h,i-44*h,j-57*h,k-4*h,d];
  });
  // 上半片与发冠的曲率一致。不让发根端盖浮在外面。
  function join([x,y,z],u,v,h){
   const [,w,f,b,c]=section(skull,y);
   const q=(x-c)/w,r=(f+b)*.5-(f-b)*.5*sqrt(max(.005,1-q*q));
   const t=smooth(519,409,y)*smooth(.4,-.04,h);
   const depth=mix(22,-3.5,smooth(363,486,y));
   return [x,y,mix(z,r+depth,t)];
  }
  const lock=sculpt(a,s,back,{skin,shape:join,edge:(p,n,u,v)=>.16+3.13*smooth(.297,.562,v),ink:0x21132d,
   color:(p,n,u,v)=>{
     const q=u+.016*sin(v*PI*4.4);
     const d=.126*bell(q-.507,.041)-.117*bell(q-.393,.034)-.159*bell(q-.626,.053);
     const c=inkHair(p[1],n,.034+(d+.025*cos(17*u*TAU))*smooth(.132,.527,v)-.16*smooth(-.63,.11,n[2]));
     const t=smooth(506,436,p[1]);
     return blend(c,rgb(0x42354d),t*.86);
   }},44,59);
  seam(a,lock,.556,.436,.164,.946,1.94,0x2b203c,skin,true,.031);
  seam(a,lock,.427,.523,.192,.818,1.26,0x34213f,skin,true,-.035);
  // 与第一束弧线错开，短卷略微向内收。
  const center=[[s*16,327,-127,5,7],[s*34,378,-122,21,25],[s*47,433,-144,35,38],
    [s*51,491,-158,47,55],[s*44,532,-163,42,52],[s*24,574,-168,34,47],
    [s*28,598-6*bend,-169,24,37],[s*41,619-8*bend,-161,15,25],[s*73,628-11*bend,-137,.51,.71]].map(([x,y,z,w,d],j)=>[x+23-42*smooth(3,8,j),y-5*bend,z+9*bend,w,d]);
  a.sweep(center,{skin,edge:(p,n,u,v)=>.16+2.59*smooth(.17,.537,v),ink:0x281a35,
   color:(p,n,u,v)=>inkHair(p[1],n,.012+.09*bell(u-.458,.038)-.166*bell(u-.617,.052))},29,44);
 }
}

// 在两组发面之间寻找真实的外表面。只在建模时做局部三角形投影，运行时不需要描边后处理。
function backStrokes(a){
 const groups=a.pieces.filter(m=>m.name==='Hair_Crown'||m.name==='Hair_Flow');
 const size=17,cells=new Map();
 // 划分小网格，让一条画笔只查询经过它的曲面。
 const key=(x,y)=>Math.floor(y/size)*128+Math.floor(x/size);
 for(const m of groups){
  const points=m.p,index=m.idx;
  // 嵌套描边的反面不参与深度查询。
  for(const range of m.ranges){
   if(range.count<162)continue;
   for(let i=range.first;i<range.last;i+=3){
    const o=index[i]*3,p=index[i+1]*3,q=index[i+2]*3;
    const x=points[o]*700,y=905-points[o+1]*700,z=points[o+2]*700;
    if(z>-74||y<168||y>667||abs(x)>215)continue;
    const dx=points[p]*700-x,dy=905-points[p+1]*700-y,dz=points[p+2]*700-z;
    const ex=points[q]*700-x,ey=905-points[q+1]*700-y,ez=points[q+2]*700-z;
    const det=dx*ey-ex*dy;
    if(abs(det)<1e-6)continue;
    const tri=[x,y,z,dx,dy,dz,ex,ey,ez,1/det];
    const w=Math.floor((x+max(0,dx,ex))/size),h=Math.floor((y+max(0,dy,ey))/size);
    for(let j=Math.floor((y+min(0,dy,ey))/size);j<=h;j++)for(let k=Math.floor((x+min(0,dx,ex))/size);k<=w;k++){
     const id=j*128+k;
     if(!cells.has(id))cells.set(id,[]);
     cells.get(id).push(tri);
    }
   }
  }
 }
 // 重心坐标反求落笔点的深度，发片搭接处取最外侧。
 function depth(x,y){
  let z=0;
  for(const [cx,cy,cz,dx,dy,dz,ex,ey,ez,k] of cells.get(key(x,y))||[]){
   const u=((x-cx)*ey-(y-cy)*ex)*k,v=(dx*(y-cy)-dy*(x-cx))*k;
   if(u>=-.0001&&v>=-.0001&&u+v<=1.0001)z=min(z,cz+u*dz+v*ez);
  }
  return z;
 }
 const marks=[
  [[-134,226,.11],[-142,321,1.46],[-150,411,2.4],[-162,491,3.4],[-188,549,.19]],
  [[-78,279,.11],[-81,366,1.86],[-83,428,2.35],[-116,521,2.85],[-119,561,1.94],[-103,593,.1]],
  [[-26,305,.1],[-41,371,1.24],[-44,446,2.68],[-36,495,2.84],[-14,553,2.04],[-19,582,.1]],
  [[12,278,.08],[8,341,1.53],[16,407,2.15],[24,469,2.69],[22,513,2.24],[9,566,.05]],
  [[65,263,.1],[59,334,1.16],[68,403,2.03],[84,475,2.47],[105,528,2.58],[123,567,.14]],
  [[116,258,.11],[128,336,1.84],[126,411,2.13],[136,482,2.1],[165,523,.14]]
 ];
 for(const [i,path] of marks.entries()){
  a.surface(6,66,(u,v)=>{
   const [x,y,r]=curve(path,v);
   const px=x+max(.07,r)*(u*2-1);
   return [px,y,depth(px,y)-1.79];
  },{reverse:true,wrap:false,skin:hairBind,color:(p,n,u,v)=>{
    const dark=blend(rgb(0x302139),rgb(0x1e1832),smooth(337,585,p[1]));
    return blend(dark,rgb(0x554367),.081+.123*u+.12*cos(PI*v));
  }});
 }
}

return {buildHair};
})();

// 封装 outfit 部件。
const GLM_outfit=(()=>{
const {sin,cos,abs,max,min,pow,sqrt,PI,TAU,mix,smooth,bell,blend,rgb,paint,curve,section,between,add,mul,sub,unit,frame} = GLM_atelier;
const {sides} = GLM_rig;
const {zPin,silver,sapphire} = GLM_charms;

const ink=0x211527,skinLine=0x422736,lining=0x402d45;
const cream=paint(0xb09aaa,0xfff8f5,.093);
const bodice=[
 [463,19,19,-1],[470,38,30,-1],[481,61,39,0],[500,70,45,2],
 [522,67,51,4],[541,61,53,3],[552,57,53,1],[567,49,49,0],
 [590,49,50,0],[607,51,49,0],[671,61,54,-2],[700,49,47,-1],[716,.6,.4,0]
];
// 上衣自胸向腰逐渐转移到腰椎和骨盆。
function trunk(p){
 const y=p[1];
 return y<556?between('Chest','Spine',smooth(496,556,y)):between('Spine','Pelvis',smooth(556,595,y));
}
// 计算贴在胸前的纽扣与压线位置，保证透视下装饰和衣料紧密重合。
function chest(x,y,lift=0){
 const [,w,d,c]=section(bodice,y);
 return [x,y,c+sqrt(max(.002,1-x*x/(w*w)))*d+lift];
}
// 暗色缎面靠浅紫窄亮边区分层次，避开纯黑。
function velvet(n,extra=0){
 return blend(rgb(0x181120),rgb(0x57435c),.442+.23*n[1]+.124*n[2]-.085*n[0]+extra);
}

// 短立领，泡肩上方的白色荷叶边和三颗黑色圆扣。
function upper(a){
 a.part('Bodice','Chest');
 a.loft([[416,18,18,-1],[445,24,24,5],[458,19,22,-3],[476,21,24],[488,6,11]],{
   skin:p=>between('Neck','Chest',smooth(442,485,p[1])),tone:1,edge:3.1,ink:skinLine,
   color:(p,n)=>blend(paint(0xf1aa9c,0xffe4d8,.13)(p,n),rgb(0xad5e5a),.413*bell(p[1]-456,16))},28,16);
 a.loft(bodice,{skin:trunk,edge:3.11,ink,color:(p,n)=>velvet(n,-.048)},56,39);
 // 浅色胸襟做出微鼓的棉布和三组压褶，底边藏在腰带后。
 a.surface(62,23,(u,v)=>{
  const f=2*u-1,y=mix(474+16*abs(f),572,v),w=section(bodice,y)[1];
  return chest(f*(w-2.83),y,3.1+.775*cos(f*PI*4)+.91*cos(f*PI*6)*v);
 },{wrap:false,skin:trunk,edge:2.32,ink:lining,
   color:(p,n,u,v)=>{
    const k=.701+.086*cos(10*PI*u)+.089*n[1]-.06*n[0]+.093*n[2]-.15*bell(v-.904,.08);
    return blend(rgb(0xc0aebd),rgb(0xfff9f5),k);
   }});
 a.loft([[462,20,23],[465,24,27],[476,33,37,1],[490,37,39,4]],{
   color:cream,edge:2.63,ink:lining,warp:([x,y,z],t)=>[x,y+7*bell(x,11)*smooth(13,20,z),z]},32,10);
 for(const [,s] of sides){
  const neck=[[23,462,1,2.3],[21,465,22,4.2],[14,469,35,5.7],[6,473,43,5.5],[0,479,57,2.8]];
  a.sweep(neck.map(([x,y,z,r])=>[x*s,y,z,r]),{color:cream,edge:1.94,ink:lining},12,20);
  // 蕾丝从背部绕过肩头，沿着胸襟的两边向腰部收拢。
  const edges=[[48,548,-38],[50,513,-50],[49,488,-37],[46,477,-12],[44,476,12],[44,483,31],[42,507,44],[48,532,40],[50,545,34]];
  // 外缘抬高、向外张开，褶心略收。
  function puff(u,v){
    const [x,y,z]=curve(edges,v);
    const t=TAU*(7.24*v+.028*u),w=pow(.5+.5*cos(t),.39),h=pow(sin(PI*v),.431),side=smooth(.25,.54,v);
    const radius=u*h*(24.2+7.54*w);
    return [s*(x+radius),y-(6.72+4.35*w)*u*bell(v-.481,.257),z+(2*side-1)*(7.26+6.24*w*u+8.44*sin(PI*u))];
  }
  a.surface(12,74,puff,{wrap:false,skin:trunk,reverse:s<0,edge:2.56,ink:lining,
   color:(p,n,u,v)=>{
    const q=abs(cos(PI*(7.24*v+.028*u)));
    return blend(rgb(0xb9a2b2),rgb(0xfffcf8),.453+.367*q+.164*u-.326*bell(q,.222)+.028*n[2]);
   }});
  const hem=[];
  for(let j=0;j<=70;j++)hem.push(puff(1,j/70));
  a.line(hem,1.19,0x382339,trunk,{sides:6,steps:75});
  // 前襟开合处保留灰紫的窄压线，衣扣落在两条线的中间。
  for(const k of [10.5,37.5]){
   const line=[];
   for(let j=0;j<18;j++){
    const t=j/17,x=s*(k+.056*k*sin(t*PI)),y=493+t*68;
    line.push(chest(x,y,5.64));
   }
   a.line(line,k<20?.96:1.12,k<20?0xb79ead:0xcebeca,trunk,{steps:19,sides:6});
  }
 }
 for(const y of [513,531,549]){
  a.oval(chest(0,y,5.56),[3.75,3.91,3.11],{skin:trunk,edge:.91,ink:0x150d1b,color:paint(0x160f21,0x553e54)},13,9);
  a.oval(chest(-.74,y-1.13,8.42),[.91,.85,.65],{skin:trunk,color:0xb197aa},8,5);
 }
 // 双层腰封的上下边沿和两个银色扣钉。
 a.loft([[558,47,48],[560,55,55],[565,55,55.3],[588,54,56.1],[591,55,56],[593,49,53]],{
  skin:trunk,edge:3.04,ink,color:(p,n,u,v)=>velvet(n,.024*cos(u*TAU*7)-.117*bell(v-.42,.17)),
  warp:([x,y,z],t)=>[x,y+1.67*cos(t),z]},54,15);
 for(const h of [561,591]){
  const ring=[];
  for(let i=0;i<44;i++){
    const t=TAU*i/44;
    ring.push([55.28*sin(t),h+1.67*cos(t),56.4*cos(t)]);
  }
  a.line(ring,1.81,ink,trunk,{loop:true,steps:53,sides:6,axis:[0,1,0]});
 }
 for(const x of [-26.4,20]){
  a.oval([x,576.2,51.6],[5.33,5.63,4.13],{skin:trunk,edge:1.38,ink,color:(p,n,u,v)=>silver(n,2*v-1)},15,10);
  a.oval([x-1.1,574.8,55.52],[1.21,1.29,.75],{skin:trunk,color:0xfff8f5},8,5);
 }
}

// 领结的两片折翼中间有轻微内收，两条垂带沿胸前弧面摊开。
function tie(a){
 a.part('Collar_Bow','Chest');
 for(const [,s] of sides){
   const shape=[[1,484,56,4,4],[11,484,58,9,8.22],[22,484,56,14.43,9.51],
    [32,484,53,17.11,11.5],[37,482,49,15.55,9.21],[39,480,48,8,5],[40,478,47,.31,.4]];
   a.surface(26,24,(u,v)=>{
     const [x,y,z,h,d]=curve(shape,v),k=TAU*u;
     return [s*(x-2.64*sin(k)*v),y+h*sin(k),z+d*cos(k)*(1-.516*bell(sin(k),.21)*(1-v))];
   },{reverse:s>0,edge:2.87,ink:0x170d1b,color:(p,n,u,v)=>velvet(n,-.113+.058*cos(TAU*u*3)-.146*bell(sin(TAU*u),.221))});
   const nodes=[[3,488,55,4,3],[11,496,61,8.33,3.88],[21,511,60,10.2,4.33],
     [29,522,57,12.2,3.44],[30,523,56,11.73,2],[30.1,523.45,55,.21,.23]];
   a.sweep(nodes.map(([x,y,z,w,d])=>[s*x,y,z,w,d]),{edge:2.47,ink,color:(p,n,u,v)=>velvet(n,-.092+.092*cos(TAU*u*2))},16,19);
 }
 zPin(a,[0,483,68],10.3,10.5,{turn:-.035,rim:2.31,small:true});
}

// 泡袖、腕口两道棉布褶和圆润的小手在同一条手臂轴线上。
function arms(a){
 a.part('Sleeves');
 for(const [id,s] of sides){
  const b='Arm'+id,e='Elbow'+id,h='Hand'+id;
  // 袖笼在肩骨和胸骨间过渡，肘部以下逐渐由前臂带动。
  const skin=p=>p[1]<539?between('Chest',b,smooth(477,520,p[1])):between(b,e,smooth(555,614,p[1]));
  const sleeve=[[49,478,-1,6,8],[65,493,0,22.7,30],[70,519,2,29,38],[75,539,1,31.1,39],
   [80,550,3,30.4,37],[82,558,4,23.3,30],[85,563,5,19,27],[92,570,7,23.6,32],
   [105,588,11,28.35,34.46],[115,606,14,28.2,34],[120,621,17,23,27],[125,632,19,19,26]];
  // 截面顺着肩膀和手腕的倾角变化，正面可见一排柔和的布褶。
  function shell(t,v){
   const [x,y,z,r,d]=curve(sleeve,v),tilt=.27+.263*smooth(.514,.82,v);
   const q=sin(t),fold=(1.19*cos(6*t+v*3)+1.28*cos(9*t-.7*v))*(.62+.76*bell(v-.264,.18));
   return [s*(x+q*(r+fold)*cos(tilt)),y-q*(r+fold)*sin(tilt),z+cos(t)*(d+fold)];
  }
  a.surface(42,48,(u,v)=>shell(u*TAU,v),{skin,reverse:s<0,edge:3.49,ink,color:(p,n,u,v)=>{
    const line=bell(v-.525-.023*cos(u*TAU*3),.056)*.217+bell(v-.87+.029*cos(u*TAU),.038)*.093;
    return velvet(n,.046*cos(u*TAU*7)+.05*cos(u*TAU*5)-line);
  }});
  const seam=[];
  for(let j=0;j<36;j++)seam.push(shell(TAU*j/36,.522));
  a.line(seam,1.6,ink,skin,{axis:[s*.4,1,0],steps:52,sides:7,loop:true});
  // 白色袖口向上下两个方向张开，中间由黑带收拢。
  const wrist=[[112.2,603,16,19,23,0],[116.1,615,18,28,32,2.11],[120,626,19,29,36,3.53],
    [125,633,20,23,30,1.94],[128,640,21,21,27,.47],[132.2,648,22,26,32,2.83],[135,653,23,25,31,3.24],[133,652,22,11,15,1.21],[132,651,22,.3,.4,.11]];
  // 沿袖口的局部斜截面起褶，偏移量用于抬高黑色包边。
  function cuff(t,v,bias=0){
    const [x,y,z,r,d,w]=curve(wrist,v),fold=w*cos(10*t+.7),f=r+bias+fold;
    return [s*(x+.877*sin(t)*f),y-.481*sin(t)*f+.731*fold,z+cos(t)*(d+bias+fold)];
  }
  a.surface(64,28,(u,v)=>cuff(u*TAU,v),{skin:e,edge:2.82,ink:lining,reverse:s<0,
   color:(p,n,u,v)=>blend(rgb(0xb098ab),rgb(0xfff9f6),.62+.151*cos(10*u*TAU)+.145*n[1]+.114*n[2]+.057*n[0])});
  a.surface(47,6,(u,v)=>cuff(u*TAU,mix(.395,.481,v),1.73),{skin:e,edge:1.74,ink,reverse:s<0,color:paint(0x17101e,0x443155)});
  for(const v of [.396,.482,.746]){
    const edge=[];
    for(let k=0;k<56;k++)edge.push(cuff(TAU*k/56,v,v<.6?1.83:.54));
    a.line(edge,1.43,v<.6?ink:lining,e,{loop:true,steps:68,sides:6,axis:[.48*s,1,0]});
  }
  // 指尖内收，拇指朝向裙子。手背和手腕随肤色一起变化。
  a.loft([[638,9,11,20,131*s],[652,14.59,16.1,22,136*s],[661,16.5,16.54,23,139*s],
    [670,15.67,15,24,139.75*s],[677.61,11.25,11.4,23,140*s],[680,5.81,5.5,22,140*s],[680.4,.31,.34,22,140*s]],{
    skin:h,tone:1,color:paint(0xe89d91,0xffdecf,.14),ink:skinLine,edge:3.09,
    warp:(p,t,v)=>[p[0],p[1]-.79*sin(t+.38)*sin(PI*v),p[2]]},24,19);
  a.sweep([[130*s,653,29,5],[126*s,662,33,7.62],[125*s,669,33,6.62],[128*s,673,31,4.22],[131*s,674,28,.32]],
   {skin:h,tone:1,color:paint(0xefaf9e,0xffe2d3,.102),edge:(p,n,u,v)=>1.89*smooth(1,.52,v),ink:skinLine},15,12);
 }
}

// 上衣、袖子、裙摆和装饰分块组织，便于原生工程内独立修改。
function buildOutfit(a){
 const first=a.pieces.length;
 upper(a);tie(a);arms(a);gown(a);apron(a);jewelry(a);
 // 衣领随脸颊下缘下移，腰头向上略收，统一三位桌宠的头身比例。
 for(const m of a.pieces.slice(first))for(let i=0;i<m.p.length;i+=3){
   const y=905-m.p[i+1]*700;
   m.p[i+1]-=(13.6*smooth(782,434,y))/700;
   m.p[i]*=1+.039*smooth(386,548,y)+.016*bell(y-762,52);
 }
}

// 下摆在相邻两根裙骨之间平滑过渡，靠近腰头的顶点跟随骨盆。
function dressSkin([x,y,z]){
 const u=(Math.atan2(x,z)/TAU+1)%1*12,i=Math.floor(u);
 const f=smooth(601,706,y);
 return {Pelvis:1-f,['Skirt'+i]:f*(1-u+i),['Skirt'+(i+1)%12]:f*(u-i)};
}

// 环绕裙摆的滚边和波浪褶共用封闭采样，避免开口有明暗断点。
function hemLine(a,point,radius,color,steps){
 const pts=[];
 for(let k=0;k<steps;k++)pts.push(point(TAU*k/steps));
 a.line(pts,radius,color,dressSkin,{axis:[0,1,0],loop:true,sides:6,steps});
}

// 外裙的中心线和折脊，侧边在两侧轻提，形成与两位伙伴相同的钟形轮廓。
function skirt(t,v,extra=0){
 const h=t+.016*sin(PI*v),fold=cos(16*h+.27*sin(3*h));
 const dx=53.3+115.6*v+2.1*sin(PI*v)+v*(3.43*fold+.76*cos(6*t))+extra;
 const dz=49.6+114.6*v+12.8*sin(PI*v)+v*(3.61*fold+1.61*cos(7*t))+extra;
 const y=589.6+v*(174.7-16.4*sin(t)**2-1.9*fold-4.2*(1-cos(t)));
 return [dx*sin(t),y,dz*cos(t)+3.4];
}

// 每道衬裙单独控制褶子的相位和小幅度的上下起伏，反面有翻折的包边。
function tier(a,count,radius,target,depth,side,phase,style){
 const dark=style!=='milk',width=style==='base'?104:dark?78:92;
 // 正面和背面的纵向层次连续，不在背面拼接图案。
 function pleat(t,v){
  const q=count*t+phase+.16*sin(v*PI),f=cos(q),k=cos(2*q);
  const taper=(1-v)*(width+(dark?19:48)*v*v);
  const r=radius-taper-v*(2.63*f+.451*k);
  const y=686+v*(target-686-side*sin(t)**2-3.99*(1-cos(t)))+v*v*(-3.53*f-.85*k+.66*cos(7*t));
  return [r*sin(t),y,(depth-taper-v*(2.91*f+.72*k))*cos(t)+3.91];
 }
 // 沿着每一道裙褶的筋线加深颜色，把亮部留在折面的中央。
 a.surface(count*9,18,(u,v)=>pleat(u*TAU,v),{edge:2.56,ink:dark?ink:lining,color:(p,n,u,v)=>{
   const q=count*u*TAU+phase+.16*sin(v*PI);
   const f=cos(q),crease=pow(.5+.5*f,6.32),shadow=.23*bell(v-.739+.042*f,.104);
   const h=.135*n[2]-.113*n[0]+.12*n[1]+.082*cos(q-.775)-.39*crease-shadow+.433*smooth(.557,.976,v);
   return dark?blend(rgb(0x150f20),rgb(style==='base'?0x443956:0x503954),.156+h):
      blend(rgb(0x8f748b),rgb(0xfff9f6),.423+h);
 }});
 a.surface(count*8,6,(u,v)=>{
   const t=TAU*u,outer=pleat(t,1),inner=[115*sin(t),765-12*sin(t)**2,110*cos(t)];
   const p=blend(outer,inner,v);
   p[1]+=3.36*sin(PI*v);
   return p;
 },{color:dark?paint(0x201528,0x42334c):paint(0x8e798f,0xe1cbd9),edge:1.46,ink});
 hemLine(a,t=>pleat(t,1),dark?2.17:2.05,dark?0x1b1125:0x3a2338,count*9);
 // 细长的褶谷线在裙面变平时收笔。
 if(style!=='base')for(let j=0;j<count;j++){
   const angle=(TAU*j-phase)/count,pts=[];
   for(let k=0;k<=8;k++){
     const v=.837+.16*k/8,t=angle-.16*sin(PI*v)/count;
     const p=pleat(t,v);pts.push([p[0]+.7*sin(t),p[1],p[2]+.7*cos(t),.08+1.19*k/8]);
   }
   a.line(pts,1.24,dark?0x21132c:0x96788e,dressSkin,{steps:11,sides:5});
 }
}

// 深色外裙、同色薄衬、白色花边和底层安全内衬。
function gown(a){
 a.part('Dress',dressSkin);
 a.loft([[597,41,44],[650,65,70],[714,96,94],[756,128,117],[774,124,109],[780,84,83],[783,.1,.1]],{
  color:paint(0x211527,0x43344e,.04),warp:([x,y,z],t,v)=>[x,y-16*sin(t)*sin(t)*v,z]},38,18);
 tier(a,23,177,828.95,155,42.6,.47,'base');
 tier(a,24,184.6,817.71,177.2,38.95,.17,'milk');
 tier(a,22,168,791.33,168,31.1,.34,'underskirt');
 a.surface(180,26,(u,v)=>skirt(u*TAU,v),{edge:2.84,ink,color:(p,n,u,v)=>{
   const t=u*TAU+.016*sin(PI*v),fold=cos(16*t+.27*sin(3*t));
   return velvet(n,.094*fold-.039*v-.142*bell(v,.124)-.093*pow(.5-.5*fold,8));
 }});
 hemLine(a,t=>skirt(t,1),2.24,ink,191);
 a.surface(132,5,(u,v)=>{
   const t=u*TAU,p=skirt(t,1);
   return blend(p,[133*sin(t),745,126*cos(t)],v);
 },{color:paint(0x190f21,0x34243d),edge:1.81,ink});
 // 外裙纵向的硬褶单独压出细窄的阴影，接近腰线渐隐。
 for(let i=0;i<16;i++){
  const t=TAU*(i+.525)/16;
  a.surface(6,16,(u,v)=>{
    const f=.06+.926*v;
    return skirt(t+.047*(u-.5)-.018*sin(f*PI),f,1.13);
  },{wrap:false,color:(p,n,u,v)=>velvet(n,-.25+.146*abs(2*u-1)-.041*v)});
 }
}

// 在指定的正投影坐标反解裙面位置，额外深度给围裙、绣线和腰链分层。
function skirtFace(x,y,lift=0){
 let v=Math.max(0,(y-589.6)/175),t=0;
 for(let i=0;i<5;i++){
  const p=skirt(t,v);
  const w=abs(t)<.001?53.3+115.6*v+4.75:abs(p[0]/sin(t));
  t=Math.asin(max(-.987,min(.987,x/w)));
  v=max(0,min(1.06,(y-589.6)/(skirt(t,1)[1]-589.6)));
 }
 const front=skirt(t,v)[2];
 return [x,y,front+lift];
}

// 斜围裙一角落在左边，另一角向下延长。滚边和刺绣随裙面一起弯折。
function panel(u,v,lift=0){
 const l=-50.69-88.24*v-6.91*sin(v*PI),r=21.32+14.99*v+2.45*sin(PI*v);
 const x=mix(l,r,u);
 const base=591.9+4.36*sin(PI*u);
 const end=715.42+45.34*(1-pow(1-u,1.83));
 const y=mix(base,end,v);
 const f=.92*cos(4*TAU*u+.13*v)+.719*cos(7*TAU*u-.43*v);
 return skirtFace(x,y,9.3+f+3.34*sin(v*PI)+lift);
}

// 白棉围裙的双道边、右角三点和左下小十字分别有自己的笔宽。
function apron(a){
 a.part('Embroidery',dressSkin);
 a.surface(70,47,(u,v)=>panel(u,v),{wrap:false,ink,edge:2.89,color:(p,n,u,v)=>{
  const ridge=.076*cos(5*TAU*u+.18*v)+.062*cos(4*TAU*u+.13*v);
  const k=.827+ridge+.089*n[1]+.053*n[2]-.03*n[0]-.239*bell(v-.04,.074)-.132*bell(u-.948,.044);
  return blend(rgb(0xc3afc0),rgb(0xfff9f6),k);
 }});
 // 镶边共用反解点，使用显式取样避免缩小时角落断线。
 for(const [gap,h,radius,tint] of [[0,0,2.37,0x241628],[.069,.072,1.66,0x755974],[.101,.109,1.28,0x927991]]){
   const left=[],right=[],bottom=[];
   for(let k=0;k<=44;k++){
     const v=(1-h)*k/44;
     left.push(panel(gap,v,1.22));right.push(panel(1-gap,v,1.22));
   }
   for(let k=0;k<=52;k++)bottom.push(panel(mix(gap,1-gap,k/52),1-h,1.55));
   for(const pts of [left,bottom,right])a.line(pts,radius,tint,dressSkin,{steps:pts.length+2,sides:7});
 }
 // 刺绣采用一个个独立的斜方针脚，缩放后仍保留间隙。
 for(const s of [-1,1])for(let i=-3;i<=3;i++){
  if(i===0&&s<0)continue;
  const x=-65+4.55*i,y=700.2+s*4.39*i+.93*i;
  a.surface(5,4,(u,v)=>{
   const dx=(u-.5)*4.7,dy=(v-.5)*4.55;
   return skirtFace(x+dx-dy*.3,y+dy+dx*.27,17.06);
  },{wrap:false,color:0x21162c,edge:.43,ink:0x25182e});
 }
 for(const [x,y] of [[5,731],[12,725],[15,733],[-112,705],[-108,700]]){
  a.oval(skirtFace(x,y,15.32),[1.99,2.15,1.46],{color:0x51334f},10,6);
 }
}

// 给小坠链逐节生成交替朝向的空心银环。相邻链环共用端点，重力方向落在裙面上。
function silverChain(a,path,count,wide,skin){
 const route=[];
 for(let i=0;i<=count;i++)route.push(curve(path,i/count));
 for(let i=0;i<count;i++){
  const p=route[i],q=route[i+1],dir=unit(sub(q,p)),[across,out]=frame(dir);
  const width=add(mul(across,i%2?.25:.99),mul(out,i%2?.98:.18));
  const points=[];
  for(let k=0;k<9;k++){
   const t=TAU*k/9;
   points.push(add(add(mul(p,.5-.617*cos(t)),mul(q,.5+.617*cos(t))),mul(width,wide*sin(t))));
  }
  a.line(points,.96,(p,n,u,v)=>blend(rgb(0x77627e),rgb(0xfff5f0),.741+.218*n[1]-.149*n[0]),skin,
   {loop:true,axis:i%2?across:out,steps:11,sides:5,edge:.29,ink:0x271929});
 }
}

// 腰牌、弯链、两条水晶垂带和末端短穗均为实体零件。
function jewelry(a){
 a.part('Waist_Clasp','Pelvis');
 // 偏置腰结的带子沿侧腰贴在裙摆上，前端有第三个白字小黑牌。
 for(const s of [1,-1]){
  const rows=[[46,593,60,6,4],[46+11*s,593-4*s,57-6*s,13,5],[46+15*s,596-5*s,57-11*s,15,5],[46+19*s,596-5*s,56-13*s,12,4],[46+18*s,595-5*s,55-12*s,.3,.2]];
  a.sweep(rows,{edge:2.13,color:(p,n,u,v)=>velvet(n,-.172+.101*cos(TAU*u*2)),ink},15,18);
 }
 zPin(a,[46.75,594.94,65],19.63,20.35,{turn:-.125,yaw:.489,rim:2.64,lean:-.085});
 a.part('Waist_Ribbons',dressSkin);
 // 吊饰根部跟随腰带，下半段由独立的垂带骨控制。
 const strapSkin=p=>between('Pelvis','Ribbon',smooth(596,638,p[1]));
 // 靠近白围裙一侧的细蓝缎带。
 const narrow=[[15,595],[14.1,604],[15.7,621],[16,633],[17.1,648],[17.4,670],[17.3,683]];
 const little=narrow.map(([x,y],i)=>[...skirtFace(x,y,18.4),i===1?4.02:3,2.51]);
 a.sweep(little,{edge:1.94,ink:0x39223d,skin:strapSkin,color:paint(0x2e366f,0x83cdfb,.087)},12,28);
 const pts=[[49,612,64],[50,618,72],[53,631,91],[56,646,113],[58.8,657,138]];
 silverChain(a,pts,15,2.13,strapSkin);
 const around=[[55,601,52],[72,624,49],[91,644,44],[111,657,36],[124,660,25],[126,657,4],[123,649,-9]];
 silverChain(a,around,24,1.69,dressSkin);
 // 水晶和穗的背衬保持暗色，形成一圈沿轮廓的深色笔触。
 const dark=[[57,651,127,2.3,2],[59,674,141,4.52,3.7],[61,701,158,4.31,3.6],[63,730,165,3.65,2.8]];
 a.sweep(dark,{skin:strapSkin,edge:1.9,ink,color:paint(0x170d20,0x3b2a44)},12,19);
 const tail=[[64,728,169,2.21,2.42],[64,735,172,4.06,3.84],[65,757,178,6.1,4.07],
   [65.7,765,179,6.65,4.42],[65.9,766,178,5.67,2.83],[65.8,766.1,177.9,.14,.1]];
 a.sweep(tail,{skin:strapSkin,edge:1.88,ink,color:(p,n,u,v)=>blend(rgb(0xb695a9),rgb(0xfff7f2),.684+.201*cos(u*TAU*5)+.19*n[2])},21,16);
 a.part('Sapphire',strapSkin);
 for(const [orig,r] of [[[63.4,727,170],3.25],[[61,689,154],2.38],[skirtFace(16,631,21),2.21],[skirtFace(17,662,22),2.91]]){
   a.oval(orig,[r,r+.49,r],{edge:1.23,ink,color:(p,n,u,v)=>silver(n,2*v-1)},12,8);
 }
 sapphire(a,[59,670.4,143],14.65,16.72,{yaw:.314,lean:-.456});
 sapphire(a,[61.5,708.46,162.3],11.93,14.42,{yaw:.33,lean:-.361});
 sapphire(a,skirtFace(16.8,645.1,26.1),11.91,15.61,{yaw:.102,turn:-.06,lean:-.526});
 // 短缎带底端为蓝色水滴形晶坠。
 const drop=[[17.18,661,1.51],[17.21,669,2.65],[17.3,681,4.56],[16.98,685,3.2],[16.9,686.8,.18]];
 a.sweep(drop.map(([x,y,r])=>[...skirtFace(x,y,23.5),r,r]),{
  color:(p,n,u,v)=>blend(rgb(0x28366b),rgb(0xc4f6ff),.212+.54*bell(v-.451,.247)+.209*n[2]-.119*n[0]),edge:1.94,ink},14,15);
}

return {buildOutfit};
})();

// 封装 steps 部件。
const GLM_steps=(()=>{
const {sin,cos,PI,TAU,pow,max,min,abs,sp,bell,mix,blend,rgb,smooth,paint,curve,between,along,unit} = GLM_atelier;
const {sides,legAxis,tailNames} = GLM_rig;

// 双腿、衬裤与棉袜共用膝部的弯曲区，坐下时膝盖和袜口各自保持体积。
function leg(a,id,s){
 const offset=legAxis(s);
 // 从膝盖到脚踝依次在相邻关节间过渡，保留袜口的弧度。
 const skin=p=>p[1]<813?between('Thigh'+id,'Shin'+id,smooth(753,811,p[1])):between('Shin'+id,'Foot'+id,smooth(837,867,p[1]));
 // 沿左右腿相反的偏移方向放置水平截面。
 const shift=rows=>rows.map(([y,w,d,z,x])=>[y,w,d,z,s*x+offset]);
 a.loft(shift([[661,17,17,0,47],[685,36.3,37.51,0,48],[720,35.54,37.32,1,49],[757,34.5,37,1,50],
   [780,31.5,34.74,2,51],[814,29.21,30.83,1.3,51.89],[833,27.92,28.57,0,52.51],[858,24,26,-2,53],[879,21,22,1,53],[890,6,8,1,53]]),
   {skin,edge:3.21,tone:1,ink:0x432735,color:([x,y],n)=>blend(rgb(0xcd7568),rgb(0xffe5dc),.782+.117*n[2]-.413*bell(y-822,14)+.122*n[1])},28,31);
 // 连腰安全内衬，前后均有独立厚度，跟随腿骨弯曲。
 a.loft(shift([[650,18,19,-1,34],[676,42.13,44.8,-.9,42],[701,43.52,45.32,-.3,47],[739,39.74,41,1.7,49],
   [765,38.7,39.38,2,50],[775,37.8,39.7,1,50.5],[782,34.83,37.82,2,51]]),
  {skin,edge:1.54,ink:0x241829,color:paint(0x1c1322,0x44364e,.083)},29,18);
 const sock=[[833,28.81,30,0,52.27],[834.3,30.72,31.7,0,52.42],[842,30.13,32,0,52.57],[858,27.45,29,0,53],
   [873,24.78,28,3.1,53],[883,24,27,4.3,53],[890,1,1.22,5.1,53]];
 a.loft(shift(sock),{skin,color:paint(0xb69da9,0xfff9f5,.135),edge:2.77,ink:0x352234},31,19);
 const cx=s*53+offset;
 // 奶白色花口在罗纹中央收起，外缘向两侧微张。
 const cuff=[[833,26.19,27.31],[833.34,31.42,31.13],[835.7,33.79,34.33],[840,33.43,34.06],
  [843.51,31.83,33.53],[844.29,28.63,31.03],[844.51,25.7,26.3]].map(([y,w,d])=>[y,w,d,0,cx]);
 a.loft(cuff,{skin,edge:2.66,ink:0x382435,
  warp:([x,y,z],t,v)=>[x+1.23*cos(13*t)*sin(t),y+1.66*cos(12*t+.21)-.41*cos(6*t),z+1.31*cos(13*t)*cos(t)],
  color:(p,n,u,v)=>blend(rgb(0xa98fa3),rgb(0xfff8f5),.627+.161*cos(u*TAU*12)+.19*n[1]-.094*n[0]+.11*n[2])},68,13);
}

// 圆头皮鞋沿鞋楦从平底向上分层采样。黑色鞋带绕过脚背交叉，在短袜前打结。
function shoe(a,id,s){
 const cx=s*53+legAxis(s),ink=0x1d1222;
 // 靠近脚尖时增加趾骨权重，让鞋底自然随落脚弯折。
 const foot=p=>between('Foot'+id,'Toe'+id,smooth(20,58,p[2]));
 // 同一条鞋口在脚趾处降低，后跟顺着踝骨向上弯。
 function form(t,r,f,y){
  const l=cos(t),x=cx+(29.28+3.21*l)*sp(sin(t),.86)*r-.8*s*smooth(-.5,1,l);
  return [x,y+f*(7.78*l+1.24+1.43*sin(t)**2),16+52.62*sp(l,.874)*r];
 }
 const formPath=[[.011,0,900.3],[.694,0,900.1],[.934,.07,899.8],[1.012,.089,892.07],[1.029,.261,884.67],
   [1.031,.615,874.8],[.986,.92,866.4],[.911,1.043,862.32],[.743,1.056,861.23],[.597,1.124,865.13],[.104,1.24,885]];
 a.surface(39,28,(u,v)=>form(u*TAU,...curve(formPath,v)),{reverse:true,skin:foot,edge:3.32,ink,
   color:(p,n,u,v)=>blend(rgb(0x160e1c),rgb(0x4e3d55),.33+.152*n[1]+.116*n[2]-.07*n[0]+.103*bell(v-.492,.074)+.15*bell(u-.491,.033))});
 // 鞋底以世界坐标的零高作为接触面，足跟与前掌都保留着地点。
 a.loft([[891.16,28.6,49,16,cx],[894.7,30.35,51.39,16,cx],[900,28.61,49.81,16,cx],
  [904.79,21.03,41.32,16,cx],[905,.13,.11,16,cx]],{
   skin:foot,exponent:.838,warp:([x,y,z])=>[x,min(904.864,y-3.07*bell(z-1,9.61)*smooth(897,905,y)),z],
   color:(p,n,u,v)=>blend(rgb(0x160e1d),rgb(0x58465c),.097+.163*n[2]-.067*n[0]+.428*bell(v-.427,.121))},36,16);
 // 鞋面保留一道浅亮的皮革反光和一圈窄滚边。
 const rim=[];
 for(let i=0;i<36;i++)rim.push(form(TAU*i/36,.93,1.12,862.51));
 a.line(rim,1.79,ink,foot,{axis:[0,1,0],loop:true,steps:44,sides:7});
 const sheen=form(-.191,.981,.595,874.23);
 a.oval([sheen[0],880.64,sheen[2]+2.71],[6.28,2.63,1.71],{skin:foot,color:0x897188},13,8);
 // 两条交叉鞋带和两个有镂空的结耳分别放样。
 for(const q of [-1,1]){
  const path=[[cx+17.9*q,873,47,2.86],[cx+14.3*q,866,42,2.42],[cx+3.6*q,859.3,38.34,2.82],
   [cx-4.69*q,854.27,35.78,2.63],[cx-13.84*q,849.27,30.97,2.84]];
  a.sweep(path,{skin:foot,color:paint(0x120d1b,0x3a2842,.068),edge:1.43,ink},10,18);
  const bow=[[cx,852.4,35.1],[cx+6.44*q,846.75,34.33],[cx+11.67*q,846.54,33.94],
    [cx+13.09*q,850.47,33.61],[cx+10.04*q,853.19,34.47],[cx+5.07*q,853.58,34.56]];
  a.line(bow,2.35,0x32233b,foot,{loop:true,steps:19,sides:8,edge:1.49,ink});
 }
 a.oval([cx,852.13,36.56],[4.03,3.91,3.36],{skin:foot,color:paint(0x1e1527,0x493450,.07),ink,edge:1.24},12,8);
}

// 腿、鞋和蓬尾独立命名，既可在同一骨架下播放，也可分别编辑。
function buildSteps(a){
 a.part('Legs');
 for(const [id,s] of sides)leg(a,id,s);
 a.part('Shoes');
 for(const [id,s] of sides)shoe(a,id,s);
 plumeTail(a);
}

// 沿蓬尾的外弧和向内卷回的内弧分别造型，解决粗尾巴在弯曲半径较小时挤在一起的问题。
// 每行是一处骨骼截面的外侧点、内侧点和前后厚度。最后的尖毛向外翘起。
const plume = [
 [-39,670,-78,29,629,-68,20],[-48,739,-130,55,628,-103,54],
 [19,782,-161,92,641,-114,79],[119,791,-166,108,646,-109,93],
 [214,765,-165,116,636,-111,101],[264,682,-153,119,616,-105,95],
 [254,618,-141,128,581,-118,88],[225,573,-151,161,545,-122,64],
 [234,545,-192,233.66,544.74,-192,.27]
];
// 切面跟随主轮廓弯折，并向外给毛束留出一层厚度。
function plumePoint(u,v,layer=0){
 const [xo,yo,zo,xi,yi,zi,d]=curve(plume,v),a=TAU*u;
 const axis=unit([xo-xi,yo-yi,zo-zi]),f=.5-.5*sin(a),h=cos(a);
 const line=.031*sin(4.23*PI*v-.6);
 const fur=sin((u+line)*TAU*9)*smooth(.325,.844,v)*smooth(1,.875,v);
 const k=layer+.27*fur;
 const p=[mix(xi,xo,f)-sin(a)*axis[0]*k,mix(yi,yo,f)-sin(a)*axis[1]*k,mix(zi,zo,f)+(max(.17,d)+k)*h];
 // 抬起背侧的毛流，让整个尾尖形成向上的圆弧。
 p[1]-=(5.81*bell(v-.717,.118)+9.11*bell(v-.849,.099))*smooth(.02,-.91,h);
 p[1]-=6.88*bell(v-.938,.047);
 p[2]+=10.4*bell(v-.27,.162)*smooth(-.14,-.957,h);
 return p;
}
// 深色毛尖的暖反光和白绒的冷色阴影都依据发流计算。
function plumeColor(p,n,u,v,light=false){
 const t=u-.215*v+.023*sin(2.71*PI*v-.61),l=cos(t*TAU*9+.87),f=cos(t*TAU*4-.32);
 const bright=.503+.117*n[1]-.095*n[0]+.044*abs(n[2])+.096*l+.044*f+.042*cos(t*TAU*11);
 return light?blend(rgb(0xa58ea6),rgb(0xfff9f8),bright+.31*smooth(.55,.986,v)-.171*bell(v-.69,.041)):
    blend(rgb(0x24182e),rgb(0x5f4b63),bright-.134*bell(v-.201,.189)+.097*bell(v-.591,.068));
}
// 白绒与深色毛之间的交界形成斜向的尖簇，弯折直接写入毛面，杜绝绒片之间露底。
function capEdge(u){
 const a=TAU*u,p=16*u+.171*sin(3*a)+.064*cos(6*a);
 const f=p-Math.floor(p);
 const feather=f<.625?pow(1-f/.625,1.234):pow((f-.625)/.375,1.327);
 return .708+.026*sin(a+.555)-(.105+.021*cos(4*a))*pow(feather,.942)+.013*sin(5*a);
}

// 毛束从底端梳向翘尖，交界处共用一圈截面和骨骼权重。
function plumeTail(a){
 a.part('Plume','TailRoot');
 // 描边使用等距纬线单独求法向，浅色毛尖的高曲率处不会挤出黑线。
 a.surface(64,71,(u,v)=>plumePoint(u,v,2.91*smooth(.001,.061,v)*smooth(1,.968,v)),{
   reverse:true,skin:(p,n,u,v)=>along(tailNames,v),
   color:(p,n,u,v)=>blend(rgb(0x211429),rgb(0x38263d),smooth(.49,.759,v))});
 for(const white of [false,true]){
  const cols=16*max(8,Math.round(a.detail*12));
  // 毛尖在首段先向外拱起再向下弯，侧面形成圆形饱满的高光。
  function map(u,v){
    const cut=capEdge(u),f=white?mix(cut,1,v):v*cut;
    const angle=u+.021*smooth(.718,.572,f)-.013*smooth(.736,.969,f);
    return [angle,f];
  }
  a.surface(cols/a.detail,white?36:46,(u,v)=>{
    const [ang,f]=map(u,v);
    const lift=.439*cos(TAU*16*ang)*smooth(.551,.722,f)*smooth(.921,.792,f);
    return plumePoint(ang,f,lift);
  },{skin:(p,n,u,v)=>along(tailNames,map(u,v)[1]),
   color:(p,n,u,v)=>{
    const [x,t]=map(u,v);
    const base=plumeColor(p,n,x,t,white);
    if(!white)return base;
    const shade=.268*pow(.5-.5*cos(TAU*16*u),1.97)*bell(t-.739,.1);
    return blend(base,rgb(0xfff5f3),.259+.219*n[1]-shade+.084*cos(TAU*7*x));
   }});
 }
 // 沿尾巴的骨链梳出暗部和毛尖亮面。每一道色带贴合真实曲面，转向侧后也会自然收尖。
 for(let i=0;i<16;i++){
  // 下层的暗色毛束沿上卷方向延伸，尖端渐隐到亮色白毛下方。
  for(const lit of [false,true]){
   const p=(i+.38)/16;
   const begin=lit?.603+.029*sin(i*3.7):.17+.092*cos(2.28*i);
   const end=lit?.885+.08*sin(i):.604+.019*cos(2*i);
   // 同一个路径同时控制骨骼权重和立体笔锋。
   function brush(u,v){
    const axial=mix(begin,end,v);
    const reach=lit?.037*pow(1-v,1.37):-.087*pow(1-v,1.4);
    const width=(lit?.015:.016)*pow(max(.003,sin(PI*v)),.78);
    const t=p+reach+.014*sin(v*PI*1.21+1.86*i)+(u-.5)*2*width;
    return [t,axial];
   }
   a.surface(7,26,(u,v)=>{
    const [x,f]=brush(u,v);
    return plumePoint(x,f,(lit?1.16:.97)+.82*sin(PI*u)*sin(PI*v));
   },{wrap:false,skin:(p,n,u,v)=>along(tailNames,brush(u,v)[1]),
     color:(p,n,u,v)=>{
      const [x,f]=brush(u,v);
      const l=plumeColor(p,n,x,f,lit);
      const r=lit?blend(rgb(0xc3acbf),rgb(0xfff8f4),.693+.224*n[1]+.152*abs(n[2])):
        blend(rgb(0x25162e),rgb(0x53405b),.64-.171*u+.219*n[1]);
      return blend(l,r,lit?.79:.632);
     }});
  }
 }
 // 与主尾尖交叠的小簇有独立的上翘轮廓。
 const wisps=[
  [[134,604,-146,8,11],[149,572,-153,13,31],[166,556,-162,11.7,28],[187,541,-174,7,15],[204,526,-182,.27,.34]]
 ];
 for(const path of wisps)a.sweep(path,{edge:(p,n,u,v)=>.24+2.86*smooth(.27,.85,v),ink:0x302036,
   skin:(p,n,u,v)=>along(tailNames,.74+.247*v),color:(p,n,u,v)=>plumeColor(p,n,u,.74+.247*v,true)},26,28);
}

return {buildSteps};
})();

// 封装 motion 部件。
const GLM_motion=(()=>{
const {sin,cos,PI,TAU,abs,min,max,hypot,sat,smooth,sub,unit,xyz,paper,U} = GLM_atelier;
const {sides,tailNames} = GLM_rig;

// 站姿的角色中心、步幅和座面距地均使用米。一个步行循环内左右各落脚一次。
const walking={seconds:1.08,distance:172*U,steps:2};
const seatLevels={Bench:.4895,Sofa:.599,Floor:0};
const sittingMeshes=['Dress','Embroidery','Waist_Clasp','Waist_Ribbons','Sapphire','Hair_Flow','Hair_Crown'];

// 坐下时褶皱向两边铺开，保留布面厚度和前襟的刺绣，不把裙摆当刚性壳。
function compress(name,[x,y,z],floor) {
  const rel=y-619;
  if(name==='Hair_Flow'||name==='Hair_Crown') {
    const s=smooth(502,777,y);
    return [x*(1+s*(floor?.18:.111)),y-73*s,z+s*(8-13*smooth(-120,-170,z))];
  }
  // 腰牌是硬件。坐地时沿腰带上翻，保留 Z 字牌和银框的厚度。
  if(name==='Waist_Clasp'){
    const t=floor?.563:.158,a=y-604,b=z-65;
    return [x,(floor?587.9:602)+a*cos(t)-b*sin(t),(floor?77:69)+b*cos(t)+a*sin(t)];
  }
  if(y<(floor?597:619))return [x,y,z];
  const center=smooth(8,93,z),v=sat(rel/200),side=smooth(0,90,abs(x));
  // 让后摆随坐垫自然落下。过渡只发生在靠近后下摆的位置，胸腰和膝盖保留活动余量。
  const settle=smooth(670,807,y)*smooth(5,-61,z)*(floor?7.63:12.12);
  if(floor) {
    // 正前方在膝盖上形成一条连续缓坡。裙面随高度单调展开，避免褶面翻转遮住围裙。
    const lap=smooth(-24,46,z)*smooth(176,81,abs(x));
    const top=max(0,y-597),k=smooth(0,55,top);
    const rest=y-.47*max(0,rel)+v*side*5+settle;
    const pad=name==='Embroidery'?3.1:name==='Sapphire'?8.53:name==='Waist_Ribbons'?6.3:0;
    const slope=597+.18*top+.091*max(0,top-119)-pad*k;
    const front=z*(1-.066*v)+5.41*k;
    return [x*(1+.204*v),rest+(slope-rest)*lap,z*(1+.133*v)*(1-lap)+front*lap];
  }
  const near=smooth(626,708,y);
  return [x*(1+.06*v), y-rel*(.48-.155*center)-center*22*near*(1-v)+settle,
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

// 从腰背处抬起蓬尾，再让中段外展。遵循尾骨的原始长度，避免把蓬松的毛尖压扁。
function tailControl(T) {
  const angles=[[.109,.028,.137],[.027,.025,.031],[-.031,-.033,-.053],[-.02,-.011,-.059],
    [-.021,.013,-.045],[.032,.051,-.031],[.05,.013,-.021],[.048,-.062,-.031],[.001,.022,.017]];
  return angles.map(([x,y,z])=>new T.Quaternion().setFromEuler(new T.Euler(x,y,z,'YXZ')));
}

// 从侧腰卷向背后的展示摆尾。靠近尾根先启动，尾尖随后回勾，转身观察时不替换网格。
function sweepPlume(T,i,f){
  const delay=i*.0095;
  const t=smooth(.013+delay,.452+delay,f)*smooth(.982,.573+delay,f);
  // 每段角度为局部增量，骨链弧长和体积保持不变。
  const yaw=[.804,.615,.026,-.376,-.278,-.341,-.294,-.23,-.042][i];
  const roll=[.004,.012,.044,-.152,-.204,-.02,.473,.433,.16][i];
  const bend=[-.028,-.018,.019,.019,.041,.066,.071,.08,.051][i];
  return new T.Quaternion().setFromEuler(new T.Euler(t*bend,t*yaw,t*roll,'YXZ'));
}

// 眨眼时合眼快、睁眼略慢，结束时回到设定稿的半睁眼。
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
        const motion=walk?.031:sit?.009:.023;
        const waveWeight=sit?relax:1;
        const q=swayOnly?sweepPlume(T,i,f):new T.Quaternion().slerp(turns[i],go);
        const swingQ=new T.Quaternion().setFromEuler(new T.Euler(
          .016*sin(drift+.18)*waveWeight,motion*sin(drift)*waveWeight,
          (walk?.016:.012)*cos(drift-.41)*waveWeight));
        q.multiply(swingQ);
        write(tailNames[i]+'.quaternion',q.toArray());
      }
    }
    if(swayOnly){
      const curving=smooth(.027,.486,f)*smooth(.979,.576,f);
      move('TailRoot',-7*curving,-3*curving,-22*curving);
      continue;
    }
    // 骨盆在坐下的过程中走平缓弧线。椅面越高，向后轻跃的幅度越大。
    const contact=walk?12-6*sin(phase)*sin(phase):0;
    const crouch=hold||floor?0:11*smooth(0,.105,f)*smooth(.218,.105,f);
    const shift=floor?-166.4*go:(level/U-166.08)*go+(78+.26*level/U)*lead-crouch;
    const dz=floor?-36*go:-426*smooth(.38,.95,go);
    if(sit)move('TailRoot',6*go,49*go,-19*go);
    if(sit||walk)move('Pelvis',0,walk?-contact:shift,walk?0:dz);
    // 呼吸主要由胸、脊椎和肩颈带动，不缩放头部。
    move('Chest',0,breathe*(walk?1.25:2.35),breathe*.76);
    turn('Spine',-.009*breathe+lead*.14+(floor?.032*go:0),walk?-.045*sin(phase):0,walk?.026*sin(phase):0);
    turn('Chest',-.008*breathe+lead*.048,walk?.023*sin(phase):0,.006*sin(wave));
    if(breathOnly)continue;
    turn('Head',.014*breathe-.09*lead+.036*go,.028*sin(wave+.21),.023*sin(phase)+.017*sin(phase*2));
    turn('Bow',.012*sin(wave-.38),.004*sin(wave-.62),.019*sin(wave-.58));
    turn('Fringe',-.017*sin(wave-.59)-.018*lead,0,.009*sin(wave-1.12));
    turn('Earring',.044*sin(wave-.5),.027*sin(wave-.19),.031*sin(wave+.27));
    turn('Tassel',.061*sin(wave-.83),0,.045*sin(wave-.31));
    for(const [id,s] of sides){
      // 耳根先轻抬再放松，两耳略微错开，每一轮都回到原来的姿态。
      const pulse=idle?smooth(1.51,1.58,t-s*.034)*smooth(1.87,1.58,t-s*.034):0;
      turn('Ear'+id,.009*breathe+.024*pulse,.014*s*sin(wave-.4),s*((walk?.029:.016)*sin(wave+.16*s)+.048*pulse));
      // 头发的波峰比头部动作晚到，末梢振幅略大。
      turn('Hair'+id,-.025*cos(wave-.43)-.049*lead,.017*sin(wave),s*.013*sin(wave));
      turn('HairMid'+id,-.025*cos(wave-.77),0,s*.027*sin(wave-.63));
      turn('HairTip'+id,-.036*cos(wave-1.15),0,s*.043*sin(wave-.99));
      turn('SideLock'+id,.025*sin(wave-.7),0,.023*sin(wave-.24));
      // 肩、肘和腕部略有相位差。坐下时手臂向前收，掌心落在膝上。
      turn('Arm'+id,(walk?s*.29*swing:.026*sin(wave))-(floor?.735:.53)*go-.22*lead,
        -.056*s*go,s*(.017+.03*sin(wave)-.19*go+.13*lead));
      turn('Elbow'+id,-.034-(walk?.076*(1+s*swing):.015*b)-(floor?.54:.47)*go,0,-s*.23*go);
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
    turn('Ribbon',-.017+.018*cos(wave-.53),0,.018*sin(wave-.68));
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

// 封装 glm 部件。
const GLM_glm=(()=>{
const {Atelier} = GLM_atelier;
const {buildHair} = GLM_hair;
const {buildHeadwear} = GLM_crown;
const {buildOutfit} = GLM_outfit;
const {buildSteps} = GLM_steps;
const {buildMotion} = GLM_motion;
const {setSkinTone} = GLM_skin;
const {rig} = GLM_rig;
const {buildFace,addBlink} = GLM_face;

// 宿主传入自己的 Three.js 实例，角色不创建窗口、计时器或渲染器。
function createGLMGirl(T,options={}) {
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

return {createGLMGirl};
})();

// 封装 controller 部件。
const GLM_controller=(()=>{
const {createGLMGirl} = GLM_glm;
const {setSkinTone} = GLM_skin;
const {walking,seatLevels} = GLM_motion;

// 每个行为可以由多个标准剪辑组成，落座结束后只循环保持姿态的部分。
const actions={
  Stand:[],Idle:['Idle'],Walk:['Walk'],Bench:['SitBench','BenchIdle'],
  Sofa:['SitSofa','SofaIdle'],Floor:['SitFloor','FloorIdle'],
  Blink:['Blink'],Breathe:['Breathe'],TailSway:['TailSway']
};

// 给 Three.js 场景复用的控制器。时间只由宿主传入，隐藏或暂停时不消耗帧。
function createActor(T,{detail=.52,model=null,height=1.25,skinTone=null}={}) {
  model??=createGLMGirl(T,{detail});
  // 文件导入会重置瞬时包围球。落座和特写切换时按整个角色显示，避免用上一帧的范围删掉移动后的部件。
  model.traverse(o=>{if(o.isSkinnedMesh)o.frustumCulled=false;});
  if(skinTone)setSkinTone(model,skinTone);
  const container=new T.Group();container.name='GLMGirlActor';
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
export const {createActor,actions}=GLM_controller;
export const {walking,seatLevels}=GLM_motion;
export const {skinPalette,setSkinTone}=GLM_skin;
export const {createGLMGirl}=GLM_glm;
