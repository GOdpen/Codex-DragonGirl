// Grok 娘 · 小屋用独立模块。由 source/build-room.mjs 按依赖顺序生成。

// 封装 shade 部件。
const GG_shade=(()=>{
// 只在创建网格时计算柔和的接触阴影。导出 GLB 后仍保留衣领、发束与皮肤之间的明暗关系。
const W=151,H=195,D=137,STEP=5;
const origin=[72,6,73],ratio=700/STEP;
const skip=new Set(['Eyes','Embroidery','Jewels','Chains']);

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
    const factor=({Face:.44,Hair_Crown:.216,Hair_Locks:.137,Hair_Flow:.384,Diadem:.17,Hair_Bows:.24,Collar:.23,Shoes:.34,Jewels:.12,Skirt_Trim:.17})[piece.name]??.49;
    for(const range of piece.ranges){
      if(range.count<74)continue;
      const ao=exposure(cells,piece,range,rays);
      for(let i=0;i<range.count;i++){
        const j=(range.start+i)*3;
        // 后脑上多束发根彼此贴合。共用的暗部不在搭接处重复压暗。
        const y=905-700*piece.p[j+1],z=700*piece.p[j+2];
        const smooth=Math.max(0,Math.min(1,(y-433)/121));
        const weight=smooth*smooth*(3-2*smooth);
        const merge=piece.name==='Hair_Crown'||piece.name==='Hair_Flow'||piece.name==='Hair_Locks';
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
const GG_skin=(()=>{
// 色卡是面部基准色。耳廓、腮红、眉色与手各自保留原有的明暗差和线稿，深色袜子不参与换肤。
const skinPalette=[
  {name:'原画',hex:'#fce5da'},
  {name:'瓷白',hex:'#fff7ef'},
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
const GG_atelier=(()=>{
const {shade} = GG_shade;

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
    this.T=T;this.detail=detail;this.root=new T.Group();this.root.name='GrokGirl';
    this.bones=[];this.joints={};this.anchor={};this.pieces=[];this.lookup=new Map();
    this.ink=0x2f242c;
    this.scale=[1,1,1];
  }
  // 在布置阶段统一头部比例。轮廓笔画按系列的绝对线宽保留，细节随实体一起变化。
  shape(scale=[1,1,1]){
    this.scale=scale;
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
    m.ranges.push({start,count,w,h,wrap,first:m.idx.length,last:m.idx.length+nx*ny*6,tone:style.tone??0,groom:Boolean(style.groom)});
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
        const [sx,sy,sz]=this.scale;
        const skinned=sx===1&&sy===1&&sz===1?p:[p[0]*sx,354+(p[1]-354)*sy,p[2]*sz];
        const normal=sx===1&&sy===1&&sz===1?n:unit([n[0]/sx,n[1]/sy,n[2]/sz]);
        m.p.push(...add(xyz(skinned),mul(normal,d)));
        m.n.push(...(out?mul(normal,-1):normal));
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
  // 在三维曲线路径上放样，用双半径控制长发、手臂、王冠和鞋带的厚度。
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
    mat.name='Amber_Ink';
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
const GG_rig=(()=>{
const {TAU,sin,cos,smooth,between,mix} = GG_atelier;

// 观察者视野右边是角色自己的左侧。身轴在前视图第 322 像素，发顶略往角色右侧偏。
const sides=[['L',1],['R',-1]];
const hairAxis=-10;
// 与大肥鱼、龙娘的脸宽、下颌高度和眼线位置对齐。宽度与纵深仍可独立微调。
const headSize=[1.085,1.066,1.147];

// 外套与下摆用同一套扇区骨架，骨骼间的相邻插值也用于沿裙摆走线的金饰。
function skirtWeights(t,v) {
  const f=(t/TAU+4)*12,k=Math.floor(f),r=f-k;
  const q=smooth(.008,.54,v);
  return {Pelvis:1-q,['Skirt'+(k%12)]:q*(1-r),['Skirt'+((k+1)%12)]:q*r};
}

// 发圈固定在脑后，两段弹性发尾将大卷与小卷带到同一侧。
function hairWeights(id,y) {
  if(y<350)return between('Head','Hair'+id,smooth(205,350,y));
  if(y<545)return between('Hair'+id,'HairMid'+id,smooth(371,541,y));
  return between('HairMid'+id,'HairTip'+id,smooth(556,707,y));
}

// 肩、袖、袖口与手背采用同一条中心线，屈肘时不会在上臂产生空隙。
function armWeights(id,y){
  if(y<554)return between('Chest','Arm'+id,smooth(495,526,y));
  if(y<623)return between('Arm'+id,'Elbow'+id,smooth(553,617,y));
  return between('Elbow'+id,'Hand'+id,smooth(640,671,y));
}

// 使用真实的比例和关节原点。以脚底为根，座椅适配时移动骨盆，不平移脚底节点。
function rig(a) {
  a.joint('Root',null,[0,905,0]);
  a.joint('Pelvis','Root',[0,674,-3]);
  a.joint('Spine','Pelvis',[0,606,0]);
  a.joint('Chest','Spine',[0,544,2]);
  a.joint('Neck','Chest',[0,493,1]);
  a.joint('Head','Neck',[0,450,-2]);
  a.joint('Sprout','Head',[-20,120,-10]);
  a.joint('Fringe','Head',[-12,150,134]);
  a.joint('Ribbon','Chest',[0,499,67]);
  // 前摆与后摆的长度差由服装曲面决定。铰点共同围绕腰线。
  for(let i=0;i<12;i++){
    const t=i*TAU/12;
    a.joint('Skirt'+i,'Pelvis',[54*sin(t),601,48*cos(t)]);
  }
  for(const [id,s] of sides){
    a.joint('SideLock'+id,'Head',[s*151-9,319,67]);
    a.joint('Ear'+id,'Head',[s*164-4,377,-28]);
    a.joint('Hair'+id,'Head',[s*165+hairAxis,204,-104]);
    a.joint('HairMid'+id,'Hair'+id,[s*213+hairAxis,429,-151]);
    a.joint('HairTip'+id,'HairMid'+id,[s*223+hairAxis,593,-173]);
    a.joint('Bow'+id,'Head',[s*127+hairAxis,190,-69]);
    a.joint('Wing'+id,'Bow'+id,[s*165+hairAxis,251,-107]);
    a.joint('Pendant'+id,'Skirt'+(s>0?1:11),[s*55,637,72]);
    a.joint('Arm'+id,'Chest',[s*72,526,0]);
    a.joint('Elbow'+id,'Arm'+id,[s*100,586,0]);
    a.joint('Hand'+id,'Elbow'+id,[s*124,655,8]);
    a.joint('Thigh'+id,'Pelvis',[s*37,690,-1]);
    a.joint('Shin'+id,'Thigh'+id,[s*40,784,2]);
    a.joint('Foot'+id,'Shin'+id,[s*40,862,-6]);
    a.joint('Toe'+id,'Foot'+id,[s*38,887,29]);
  }
}

return {armWeights,hairAxis,hairWeights,headSize,rig,sides,skirtWeights};
})();

// 封装 face 部件。
const GG_face=(()=>{
const {sin,cos,PI,TAU,abs,max,min,sqrt,pow,blend,rgb,bell,section,mix,smooth,curve,sub,xyz,paper} = GG_atelier;
const {sides,headSize} = GG_rig;

// 按正面量横向半径，按左视图量前后深度。脸下半部保留微鼓的面颊和圆下巴。
const jaw=[
  [145,.3,2,1],[175,82,77,-85],[221,131,117,-132],[269,146,120,-152],
  [310,150,119,-147],[341,148,115,-141],[352,148,117,-139],[357,147,121,-137],
  [362,147,131,-134],[370,146,133.9,-129],[387,145,134.8,-120],[401,130,132.3,-109],
  [412,121.6,130,-101],[420,118,126,-91],[431,111,119,-78],[441,101,109,-65],
  [448,91.7,96,-51],[454,79.1,82,-39],[461,55,63,-19],[465,27.6,49,8],[466.51,1,34,33]
];

// 让眼窝处的曲率更平缓，鼻尖过渡到稍鼓的脸蛋，两侧视角都保留眼睛。
function faceDepth(x,y) {
  const [,w,f,b]=section(jaw,y);
  const t=min(.999999,abs(x)/w),s=sqrt(1-t*t);
  const base=(f+b)/2+(f-b)/2*s;
  const orbital=100.4-.437*(abs(x)-40)-.00104*pow(abs(x)-71,2)-8.4*smooth(93,126,abs(x))+.009*(y-341);
  const influence=(1-bell(x,40))*smooth(.999,.884,t)*smooth(243,299,y)*smooth(450,383,y);
  return mix(base,orbital,influence)-6*smooth(96,124,abs(x))*smooth(.99,.84,t)*smooth(260,298,y)*smooth(451,393,y);
}

// 面部皮肤的额头压暗、自然红晕和耳侧反光烘入顶点色，夜景也能保留表情。
function faceColor([x,y,z],n){
  // 取原画面中与下巴的暖白底色，避免几何法线在脸中央形成横向阴影。
  const rim=smooth(424,473,y)*.31+smooth(102,148,abs(x))*.165;
  let c=blend(rgb(0xfce5da),rgb(0xf1c9bd),rim);
  c=blend(c,rgb(0xf7b39d),.15*bell(y-285,31)+.30*bell(y-468,8));
  const blush=x<0?bell(x+94,36)*bell(y-400,26):bell(x-91,37)*bell(y-398,25);
  c=blend(c,rgb(0xffad98),.516*blush);
  return c;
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
    return [s*x,h,faceDepth(s*x,h)+layer+1.4*sin(ang)+(layer>5?8*smooth(118,141,x):0)];
  },{reverse:s<0,color,tone:a.mesh.name==='Face'?3:0});
}

// 面部的每一笔都有三维位置和正常的深度遮挡。
function buildFace(a) {
  a.part('Face');
  // 头部下缘加密，确保下巴的轮廓不会变成折线。
  a.surface(106,77,(u,v)=>{
    const y=145+321.51*(1-cos(PI*v))*.5, [,w,f,b]=section(jaw,y);
    const t=u*TAU,x=w*sin(t),h=cos(t);
    const z=h>=0?faceDepth(x,y):(f+b)/2+(f-b)/2*h;
    return [x,y,z];
  },{color:faceColor,tone:1,
    // 在眼窝深处逐渐收薄描边壳，避免斜视时从眼皮内侧透出竖向暗线。下巴与侧脸的轮廓保留原笔宽。
    edge:([x,y,z])=>4.27-5.12*smooth(72,90,z)*smooth(296,337,y)*smooth(435,394,y)*smooth(2,12,abs(x))*smooth(84,59,abs(x)),
    ink:0x4b3035});
  // 暖杏色的短眉、脸颊上各两枚细笔触。表情保持定稿的半垂眼和闭口。
  eyelid(a,-1,[[42,303,.4],[49,303.1,2.4],[59,303.4,2.9],[70,306.2,2.0],[74,307.3,.2]],0xf3b199,2);
  eyelid(a,1,[[44,298.9,.2],[49,298.8,2.8],[57,298.7,2.76],[67,300.4,1.85],[71,301.6,.25]],0xe99a85,2);
  irisDisc(a,-1,91.2,405,2.91,8.92,0xf7aa99,1.8,-.37,14,3);
  irisDisc(a,-1,77.4,407,2.81,8.05,0xf8b3a3,1.8,-.306,14,3);
  irisDisc(a,1,79.6,398.5,1.94,7.47,0xf9b9aa,1.8,.36,14,3);
  irisDisc(a,1,90.6,398.8,2.28,7.2,0xf7aa99,1.8,.254,14,3);
  a.part('Eyes');
  // 两眼各自的轮廓沿画稿上的转折点排布。控制点横轴从鼻梁中线向外，纵轴朝下。
  for(const [id,s] of sides){
    const right=s>0;
    const outline=right?
      [[48,317],[43,328],[41.8,340],[43.9,352],[49.4,363.6],[58,372.6],[70,378.7],[84,381.9],[97.8,381.5],[107.5,377.6],[115.6,370.6],[119.7,360],[120.5,348],[117.4,336.8],[108,329],[87,321],[68,317]]:
      [[40,320],[34.6,330],[31.7,340],[31.1,351.2],[34.7,364.3],[42.6,374.4],[53.6,382.1],[67.1,386],[80.6,386.9],[93,384],[102,377.6],[107.7,368.3],[110.2,356.7],[108.8,346.5],[102,337],[88,330],[67,324],[53,321]];
    const cx=right?81.6:70.9,cy=right?348.6:353.8;
    // 同一个闭合轮廓控制外圈、虹膜和眼底的暗部。虹膜下边微微向上收，留出加宽的下眼线。
    function iris(scaleX,scaleY,raise,tint,layer){
      a.surface(60,11,(u,v)=>{
        const [wide,high]=curve(outline,u,true);
        const t=.002+.998*v;
        const x=s*(cx+(wide-cx)*t*scaleX*1.018),y=cy+2.55+(high-cy)*t*scaleY*1.061+raise;
        return [x,y,faceDepth(x,y)+layer];
      },{reverse:s<0,color:tint});
    }
    iris(1,1,0,(p,n,u,v)=>blend(rgb(0x494c64),rgb(0x353245),.81*smooth(.921,1,v)),2.38);
    // 眼睑投影下的深靛色渐变到蓝灰眼底，外缘留薄薄的一圈光。
    iris(.876,.847,.22,([x,y],n,u,v)=>{
      const l=abs(x)-cx,h=y-cy-.17*l;
      const base=blend(rgb(0x31476a),rgb(0x85b0ce),.057+.866*smooth(-23,28,h));
      return blend(base,rgb(0x39527e),.19*smooth(.68,1,v)+.075*bell(l-22,17));
    },3.86);
    // 眼白的倒影紧靠睫毛，底下保留蓝色小月牙。
    const warm=(p,n,u,v)=>blend(rgb(0xfffefa),rgb(0xe9e5e7),.14+.47*v);
    // 下缘的蓝光比主反光更暗，保留半睁眼的神情。
    const pale=(p,n,u,v)=>blend(rgb(0xafd0de),rgb(0x86a7c3),.32+.37*v);
    if(right){
      irisDisc(a,s,73.9,337.9,19.47,12.3,warm,5,.175,36,7);
      irisDisc(a,s,79.5,375.4,14.69,7.52,pale,5,.121,32,6);
    }else{
      irisDisc(a,s,69.9,341.26,19.27,12.23,warm,5,.236,36,7);
      irisDisc(a,s,66.9,379.98,15.44,8.23,pale,5,.15,32,6);
    }
    const lashes=right?
      [[33,316.3,.45],[35.6,316.1,5.06],[43,316.1,7.6],[58,317.1,8.4],[78,319.9,8.75],[99,325.1,8.6],[119,331.7,8.5],[129,336.5,7.83],[132.7,339.1,5.5],[133.6,340.4,.39]]:
      [[30,319,.33],[34,318.6,5.9],[43,319,7.99],[62,321.5,8.41],[81,325.2,8.8],[104,332.3,8.86],[121,339.5,8.17],[127,343,7.04],[129.3,344.6,4.94],[130,345.2,.37]];
    eyelid(a,s,lashes,(p,n,u,v)=>blend(rgb(0x1a1624),rgb(0x3b3449),.34+.225*n[1]-.153*v),7.62);
  }
}

// 在同一张脸上构造闭眼形态。顶点沿脸颊曲率滑动，不把睫毛简单压平到空中。
function addBlink(T,root) {
  const mesh=root.getObjectByName('Eyes'),g=mesh.geometry,at=g.getAttribute('position'),delta=[];
  for(let i=0;i<at.count;i++){
    const pos=[at.getX(i),at.getY(i),at.getZ(i)];
    const [px,py,pz]=paper(pos),[sx,sy,sz]=headSize;
    const x=px/sx,y=354+(py-354)/sy,z=pz/sz,lift=z-faceDepth(x,y);
    const l=abs(x),s=x>0?1:-1,mid=s>0?349:354;
    const crease=mid+5.3*cos((l-75)*.031)+.072*(l-75);
    const isLash=lift>5.35;
    const rest=(s>0?315.6:318.7)+.0199*pow(max(0,l-32),1.54);
    // 让高光、瞳孔与外圈在合眼过程中始终遵守原始深度顺序。合眼时它们藏在睫毛的宽度内。
    const ey=isLash?crease+.58*(y-rest):crease+.0018*(y-mid);
    const ez=faceDepth(x,ey)+lift+(isLash?.85:0);
    delta.push(...sub(xyz([x*sx,354+(ey-354)*sy,ez*sz]),pos));
  }
  const d=new T.Float32BufferAttribute(delta,3);d.name='Blink';
  g.morphTargetsRelative=true;g.morphAttributes.position=[d];
  mesh.updateMorphTargets();
}

return {addBlink,buildFace,faceDepth};
})();

// 封装 hair 部件。
const GG_hair=(()=>{
const {TAU,PI,abs,sin,cos,sqrt,min,max,pow,mix,blend,rgb,section,curve,smooth,bell,paint,between,along,add,unit,sub,mul,cross,sign} = GG_atelier;
const {sides,hairAxis,hairWeights,headSize} = GG_rig;
const {faceDepth} = GG_face;

// 沿额头到后颈测出的横向半径、前缘与后缘。后颈收束，露出两束辫子间的高领。
const volume=[
  [132,.24,1.16,.75],[134,32,21,-24],[139,54,49,-51],[149,78,77,-76],
  [164,101,101,-103],[186,123,123,-129],[209,142,138,-146],[234,157,150,-162],
  [259,166,158,-169],[284,174,161,-172],[311,179,157,-173],[340,179,152,-172],
  [367,176,146,-166],[392,171,143,-155],[419,159,141,-139],[438,146,125,-111],
  [453,118,97,-76],[462,86,65,-46],[467.42,40,37,-15],[468,.5,14,13.6]
];
// 额角在两侧的 V 形发缝高度稍有差异，中间留一枚不对称的小尖角。
const leftTip=[
  [0,323],[.047,318],[.061,328],[.123,320],[.199,307],[.253,292],[.301,271],[.326,248],
  [.34,244],[.39,265],[.43,278],[.483,292],[.528,303],[.61,319],[.699,337],[.835,354],
  [1.08,369],[1.224,453],[1.50,466],[2.01,467],[2.37,467.85],[PI,467.95]
];
const rightTip=[
  [0,323],[.057,329],[.123,332],[.127,324],[.206,329],[.216,321],[.259,302],[.304,274],
  [.339,242],[.357,235],[.382,254],[.458,279],[.536,297],[.647,318],[.819,343],
  [1.10,366],[1.224,453],[1.50,466],[2.01,467],[2.37,467.85],[PI,467.95]
];

// 让分缝略偏向一边，后脑与颈部逐渐收回中线。
function axis(y,t) {return hairAxis-1.4+7*smooth(290,472,y)+11.4*smooth(-.18,-.89,cos(t))*(1-.57*smooth(292,473,y));}

// 在发冠横截面上取得一个点。低垂的前发向后包，后发沿两鬓卷向耳上。
function cap(t,y,fold=0,lift=0){
  const [,w,f,b]=section(volume,y),k=abs(t),c=cos(t),s=sin(t);
  // 弧度很小的分缝真实凹进外表面，保留逆光处的细微阴影。
  const groove=bell(k-.348,.058)*smooth(135,205,y)*smooth(306,245,y)
    +.59*bell(k-.767,.112)*smooth(168,215,y)+.48*bell(PI-k,.036);
  const g=1-.013*groove;
  const mid=(f+b)*.5;
  const split=smooth(1.46,.99,k),h=1-fold*(.25-.247*split);
  const tuck=smooth(266,333,y)*smooth(.29,.015,k)*29;
  const liftSides=8.1*bell(k-.233,.099)*smooth(198,271,y);
  const behindEyes=46.8*smooth(.38,.69,k)*smooth(233,329,y)*smooth(1.50,1.11,k);
  const z=mid+.5*(f-b)*c*(g-.23*fold*split)*h-tuck+liftSides-behindEyes;
  return [axis(y,t)+(w*g*h+lift)*s,y-6*fold+2.5*bell(s,.12)*smooth(156,132,y),z+lift*c];
}

// 把刘海末端藏进发束内部，形成真的厚度与连续阴影。
function crown(t,v){
  const end=section(t<0?leftTip:rightTip,abs(t))[1];
  const y=132+(end-132)*pow(min(1,v/.923),1.84);
  return cap(t,y,smooth(.921,1,v));
}

// 蜜桃金的亮面、阴面和发束接触色统一在原画色域内。
function goldHair(l,light=0){
  const base=blend(rgb(0xb67d70),rgb(0xffdec3),l*1.12);
  return blend(base,rgb(0xfff2db),light+.72*smooth(.92,1.35,l));
}

// 后脑勺的 V 形汇束直接随曲面走向，转到背面不会露出贴片。
function capTint([x,y,z],n,u,v){
  const rear=smooth(-14,-94,z);
  const side=smooth(81,183,abs(x+8));
  const dark=bell(y-286,57)*side*.074;
  const front=.779+.148*n[1]+.091*n[2]-.098*side+.08*bell(y-214,34)-dark-.063*smooth(300,372,y);
  const unified=smooth(172,262,y)*smooth(384,330,y)*smooth(106,148,abs(x));
  const back=.917-.41*smooth(279,473,y)-.152*side+.026*bell(x,12)-.018*bell(x,2.4);
  return goldHair(mix(mix(front,.791,unified*.85),back,rear)-.068*smooth(.866,.991,v));
}

// 在头发固定的高度和方位上放样有笔锋的细线。
function arch(a,path,r0,r1){
  const points=[];
  for(let j=0;j<=29;j++){
    const [t,y,r]=curve(path,j/29);
    points.push([...cap(t,y,0,.73),max(.1,r)]);
  }
  a.line(points,1,(p,n,u,v)=>blend(rgb(r0),rgb(r1),smooth(.32,1,v)),a.bind,{sides:7,steps:37});
}

// 沿发面形成不规则的透亮反光。金色辫子没有任何平面广告牌。
function lightPool(a,control){
  a.surface(20,6,(u,v)=>{
    const [t,y,h]=curve(control,u);
    const p=cap(t,y+v*max(.1,h),0,1.05);
    return [p[0],p[1]-.65,p[2]];
  },{wrap:false,color:0xfff0df});
}

// 头发的分区线有主次。由发缝到耳后的弧线都落在同一个连续表面上。
function dome(a){
  a.part('Hair_Crown',p=>between('Head','Fringe',smooth(179,298,p[1])*smooth(98,49,abs(p[0]+9))*smooth(90,135,p[2])));
  a.surface(274,60,(u,v)=>{
    const x=2*u-1,t=PI*x*(.29+.71*abs(x));
    return crown(t,v);
  },{groom:true,color:capTint,edge:([x,y,z],n,u,v)=>4.52*smooth(.001,.072,v)*(1-.33*smooth(42,107,z)*smooth(.65,.855,v)),
    ink:([x,y,z])=>blend(rgb(0x48323a),rgb(0x925d50),smooth(49,117,z))});
  // 发帘下缘的细线与发面共用相同的三维弧线和蒙皮。
  for(const [sign,table] of [[-1,leftTip],[1,rightTip]]){
    const count=64,path=[];
    for(let j=0;j<=count;j++){
      const q=j/count,t=sign*q*.822,y=section(table,abs(t))[1];
      path.push([...cap(t,y,0,.59),1.89-.17*smooth(.56,.82,q)]);
    }
    a.line(path,1.4,(p,n,u,v)=>blend(rgb(0xb4715f),rgb(0x68413c),smooth(.205,.443,v)),a.bind,{steps:80,sides:7});
  }
  for(const [,s] of sides){
    arch(a,[[s*.105,154,.11],[s*.21,166,1.48],[s*.287,193,1.91],[s*.331,219,1.92],[s*(s<0?.34:.356),s<0?244:235,2.1]],0xeec0a6,0xd69e85);
    // 脑后纵向的发路相聚成心形。
    arch(a,[[s*3.03,150,.13],[s*2.87,158,1.83],[s*2.75,194,1.96],[s*2.747,251,2.14],[s*2.807,313,2.2],[s*2.95,364,1.8],[s*3.14,394,.19]],0xf0bda2,0xd49e89);
    arch(a,[[s*2.959,153,.1],[s*2.609,154,2.32],[s*2.468,182,2.19],[s*2.386,232,2.2],[s*2.369,282,2.33],[s*2.447,340,2.17],[s*2.658,395,2],[s*3.135,436,.14]],0xe9b296,0xd19b87);
    arch(a,[[s*2.024,225,.1],[s*2.05,327,2],[s*2.223,386,2.29],[s*2.488,431,1.72],[s*3.136,461,.11]],0xdfa78f,0xc69181);
    arch(a,[[s*3.129,153,.18],[s*3.137,232,1.12],[s*3.134,328,1.12],[s*3.137,417,1.13],[s*3.13,460,.12]],0xf8cfb3,0xe2b39b);
    lightPool(a,[[s*.194,213,.1],[s*.212,201.5,22],[s*.247,204,21],[s*.267,217,2]].sort((p,q)=>p[0]-q[0]));
    lightPool(a,[[s*.462,206,.8],[s*.407,203,19],[s*.35,204,23],[s*.312,213,1]].sort((p,q)=>p[0]-q[0]));
    lightPool(a,[[s*.655,197,.5],[s*.565,198,19],[s*.538,207,14],[s*.493,212,.3]].sort((p,q)=>p[0]-q[0]));
    lightPool(a,[[s*2.803,216,.22],[s*2.844,205,23],[s*2.904,208,23],[s*2.927,215,.15]].sort((p,q)=>p[0]-q[0]));
    lightPool(a,[[s*2.998,214,.2],[s*3.027,204,24],[s*3.097,208,26],[s*3.13,216,.2]].sort((p,q)=>p[0]-q[0]));
  }
  lightPool(a,[[-.154,214,.2],[-.109,198,33],[-.039,206,28],[.019,207,25],[.083,201,35],[.141,205,25],[.151,218,.12]]);
}

// 均匀三次 B 样条在每个控制段之间连续到二阶，发尾变向时不会留下折痕。
function lockSpline(knots,t){
  const n=knots.length-1,f=max(0,min(.99999999,t))*n;
  const i=Math.floor(f),v=f-i,q=1-v;
  const b=knots[i],c=knots[i+1],a=knots[max(0,i-1)],d=knots[min(n,i+2)];
  // 端点使用切线延拓，保证收尖的位置精确命中控制点。
  return b.map((y,j)=>((i===0?2*y-c[j]:a[j])*q*q*q
    +(3*v*v*v-6*v*v+4)*y+(-3*v*v*v+3*v*v+3*v+1)*c[j]
    +v*v*v*(i+1===n?2*c[j]-y:d[j]))/6);
}

// 发束的截面由画师指定横向外形和沿深度方向的厚度。局部宽度可以旋转穿过竖直方向。
function lockShape(knots,s){
  const cache=new Map();
  // 以实际切线与笔画宽度构造法截面，外翻卷发不会在曲率较大处翻面。
  function slice(v){
    if(cache.has(v))return cache.get(v);
    const q=lockSpline(knots,v),w=q.slice(3,6);
    const t=sub(lockSpline(knots,v+.001),lockSpline(knots,v-.001));
    const b=unit(cross(w,t),[0,0,1]);
    const bend=smooth(.575,.966,v)*.52;
    const thick=mul(unit([b[0]*bend,b[1]*bend,1-bend+b[2]*bend]),max(.055,q[6]));
    const val={c:q.slice(0,3),w,d:thick};cache.set(v,val);return val;
  }
  // 中间脊线与凹面也跟随整体曲率，让正反面都有实体感。
  return (u,v,push=0)=>{
    const {c,w,d}=slice(v),theta=u*TAU;
    const sine=sin(theta),cosine=cos(theta);
    const lip=1+.024*sin(3*theta+.85*sin(PI*v))*smooth(.12,.45,v);
    const point=add(c,add(mul(w,sine),mul(d,cosine*lip)));
    const normal=unit(add(mul(unit(w),sine),mul(unit(d),cosine)));
    const p=add(point,mul(normal,push));
    return [s*p[0],p[1],p[2]];
  };
}


// 在整条头发上保持顺滑的曲率。刻画外翻的尖、厚的主束及负形边上一缕游丝。
function lock(a,id,s,nodes,kind,cols,rows){
  const base=lockShape(nodes,s);
  const side=kind==='silk';
  const fly=kind==='fly'||kind==='silk';
  // 侧脸的耳发略向脸中央靠拢，发尾做很小的高度差。
  function point(u,v,lift=0){
    const p=base(u,v,lift);
    p[0]+=hairAxis+smooth(339,479,p[1])*(side?9:4);
    if(!side){
      // 在发尾引入少量不对称，避免双辫像镜像复制。收紧后脑以外的发丝覆盖范围。
      const low=smooth(407,634,p[1]),b=smooth(.48,.73,v);
      if(s>0){
        p[1]+=low*(2.3+9.7*sin(v*PI*3)+(kind==='main'?27*smooth(.752,.955,v)-2:kind==='under'?-16.21*smooth(.66,1,v):4));
        p[0]-=1.6+8*smooth(644,753,p[1]);
        if(kind==='main')p[0]+=5.42*bell(v-.572,.074)+11.37*bell(v-.927,.132)-10*bell(v-.677,.038);
      }
      p[0]+=s*5.5*bell(p[1]-245,124);
      if(kind==='main'&&s<0)p[0]+=7.7*bell(v-.672,.047)-6*bell(v-.955,.04);
      p[2]-=low*(s>0?8:2)+5*b;
      const bud=bell(p[1]-381,78);
      // 耳尖经过时整束向后再向外偏，让侧面看见完整的耳廓与发绳厚度。
      p[2]-=bud*(20+40*smooth(151,259,abs(p[0])))+16*bell(p[1]-477,43)*smooth(75,139,-p[2]);
      p[0]+=s*10.7*bud*smooth(148,233,abs(p[0]));
      if(kind==='fly')p[2]-=12*bud;
    }
    if(side){
      p[1]-=s>0?6*smooth(432,528,p[1]):0;
      p[0]+=(s>0?-5:1)*smooth(362,422,p[1]);
      p[2]-=7.08*bell(p[1]-245,70);
    }
    return p;
  }
  // 在向光处用杏白色刻出发脊。相邻的小束在转弯处加深接触影。
  function tint(p,n,u,v){
    const t=u*TAU,h=sin(t),front=cos(t);
    const gloss=.081*cos(2*t+.8-1.1*v)+.089*bell(h-.32-.11*sin(7*v),.25)-.039*cos(5*t+3*v);
    const base=.74+.128*n[1]+.042*n[2]+.018*front-.085*bell(p[1]-415,80);
    if(side){
      const top=smooth(266,342,p[1]),shade=.146*bell(p[1]-441,69);
      return goldHair(mix(.806,base+gloss+.093-shade,top));
    }
    const lower=kind==='under'||kind==='inside';
    const tone=base+gloss+.076*smooth(529,670,p[1])+(lower?-.216:fly?.035:.066);
    return goldHair(tone+(lower?-.028:.059)*cos(t*2-2*v));
  }
  // 仅在外侧留深棕轮廓。面侧小绺与主发面衔接处收笔。
  const ink=([x,y,z],n,u,v)=>side?
    blend(rgb(0x855449),rgb(0x50323a),smooth(66,17,z)*smooth(.28,.54,v)):blend(rgb(0x95604f),rgb(0x4e343b),.19+.81*smooth(.15,.96,abs(sin(TAU*u))));
  // 游丝的外缘略细，主束的线条在发根和发尾收笔。
  const edge=(p,n,u,v)=>side?2.7*smooth(.18,.78,v)*(1-.55*smooth(.943,1,v)):
    (fly?3.7:4.55)*smooth(.02,.16,v)*(1-.65*smooth(.947,1,v));
  const skin=side?p=>between('Head','SideLock'+id,smooth(342,468,p[1])):p=>hairWeights(id,p[1]);
  a.surface(cols,rows,point,{ink,edge,color:tint,reverse:s<0,skin});
  // 在发束上做一笔贴面的亮部或沟槽，曲面转到侧面时照样可见。
  return (from,to,nodes,r,color)=>{
    const path=[];
    for(let i=0;i<=27;i++){
      const k=i/27,v=mix(from,to,k),u=lockSpline(nodes,k)[0];
      path.push([...point(u,v,.54),.055+pow(sin(k*PI),.66)*r]);
    }
    a.line(path,r,color,skin,{sides:6,steps:35});
  };
}

// 指定鬓发的内外两条边，横截面在收尖处旋转，向内包起脸颊。
function cheekLock(a,id,s){
  const rows=[
    [115,202,94,205,21,44,9],[127,240,99,260,16,60,14],
    [148,277,110,297,6,48,19],[161,304,121,318,8,44,19],
    [169,327,126,333,7,36,19],[174,348,125.8,343,7,34,20],
    [166,372,125,356,11,35,21],[154,392,121.8,372,15,40,21],
    [144,404,117,388,23,49,25],[129,411,113,399,42,66,15],
    [116,413,106,406,65,73,10],[105,413,100,409,78,79,4.8],
    [98,412,97.9,411.85,82,82,.15]
  ];
  // 内缘在眼尾向外留余量，保持半垂眼的完整弧度。
  function surface(u,v,d=0) {
    const [xo,yo,xi,yi,zo,zi,r]=curve(rows,v);
    const t=TAU*u,k=.5+.5*sin(t);
    const x=mix(xi,xo,k)+d*sin(t),y=mix(yi,yo,k);
    const z=mix(max(zi,faceDepth(xi,yi)+4.83+8.52*bell(yi-377,47)),zo,k)+(r+d)*cos(t)-10.34*bell(y-279,35);
    return [s*x+(s<0?-3:0)*smooth(277,318,y)*smooth(433,379,y)*k,y,z];
  }
  // 与面部的相接处保留同系列的深棕线，外面跟主发面合成柔光。
  const weights=p=>between('Head','SideLock'+id,smooth(342,468,p[1]));
  a.surface(36,53,(u,v)=>surface(u,v),{groom:true,skin:weights,reverse:s<0,ink:0x573739,
    edge:(p,n,u,v)=>3.38*smooth(.22,.52,v)*(1-.69*bell(u-.75,.104))*(1-.65*smooth(.968,1,v)),
    color:(p,n,u,v)=>goldHair(.808+.037*n[1]+.055*bell(sin(u*TAU)-.25,.45)-.107*smooth(.587,1,v)-.034*abs(sin(TAU*u)))});
  // 自额角收笔到面颊的弧线会随表情和鬓发保持接触。
  for(const [side,from,to,width,color] of [[-.232,.248,.993,2.12,0x553539],[.106,.542,.991,.94,0xe1a48b]]){
    const path=[];
    for(let i=0;i<=30;i++){
      const f=i/30,v=mix(from,to,f),p=surface(side,v,.75);
      p[2]+=side<0?1.8:.6;
      path.push([...p,width*pow(sin(f*PI),.26)+.14]);
    }
    a.line(path,width,color,weights,{steps:43,sides:7});
  }
}

// 从耳前顺着下颌垂至肩部。正面看是短金丝，侧面保留饱满的两层弧度。
function temples(a,id,s){
  // 面颊的外沿按高度直接指定，把眼下短发和肩前小卷连成一条连续柔滑的 S 形。
  const strips=[
    [198,123,94,198,12,55,4],[242,145,104,240,7,56,17],[299,155,117,296,7,46,23],
    [328,165,124,327,-6,33,16],[361,164,124,357,1,29,19],[393,160,116,388,5,39,24],
    [412,154,112.63,403,12,57.9,30],[427,146,110.9,415,13,62,29],
    [441,133,106.76,426,11,64,29],[451,118,100.3,436,9,60,27],
    [463,105,92.56,444,6,55,22],[474,96,84.91,450,6,52,18],
    [486,90,80.21,456,9,47,16],[496,88,74.8,464,13,41,14],
    [504,88,71.84,475,17,36,12],[511,91,70.21,488,19,34,12],
    [515,95,69.01,501,20,33,11],[518,101,73,513,17,29,10],
    [519.6,106,80,522,13,20,7],[518,108,94,525,9,14,5],[517,108,105,521,7,10,2.5],[516.6,108.5,108.58,516.72,6,6,.1]
  ];
  // 先在纵向样条上求内外边，再以椭圆横截面连接两边。内侧的法线与脸的轮廓相切。
  function inner(u,v,d=0){
    const [yo,xo,xi,yi,zo,zi,r]=curve(strips,v);
    const t=TAU*u,k=.5+.5*sin(t),x=mix(xi,xo,k)+d*sin(t);
    const y=mix(yi,yo,k);
    return [s*x-(s<0?1:0),y-(s>0?5*smooth(460,516,y):0),mix(zi,zo,k)+(r+d)*cos(t)];
  }
  // 将靠近肩膀的发卷交给鬓发关节，其余发根跟随头骨。
  const weights=p=>between('Head','SideLock'+id,smooth(350,470,p[1]));
  a.surface(30,72,(u,v)=>inner(u,v),{groom:true,skin:weights,reverse:s<0,
    edge:(p,n,u,v)=>4.18*smooth(.116,.301,v)*(1-.59*bell(u-.75,.082)*smooth(.738,.4,v))*(1-.55*smooth(.931,1,v)),
    ink:0x553739,color:([x,y,z],n,u,v)=>goldHair(.748+.09*cos(2*TAU*u+.38)+.069*n[1]+.075*smooth(388,502,y)-.076*bell(y-452,21))});
  // 描线从鬓发下面开始，沿着颌线来到肩前的内卷，不单独悬在脸上。
  for(const [t,from,to,r,ink] of [[-.236,.291,.824,2.08,0x553237],[.076,.382,.815,1.28,0xebb99e],[.471,.316,.786,1.56,0xca8c74]]){
    const path=[];
    for(let j=0;j<=46;j++){
      const f=j/46,v=mix(from,to,f),p=inner(t,v,.85);
      p[2]+=t<0?1.21:.57;
      path.push([...p,.09+r*pow(sin(PI*f),.24)]);
    }
    a.line(path,r,ink,weights,{steps:54,sides:7});
  }
  cheekLock(a,id,s);
  // 耳边的短鬓角，根部埋在发冠，末端贴着耳廓向外翘起。
  lock(a,id,s,[
    [140,215,-25,.2,0,0,.25],[152,258,-34,10,0,-2,13],[166,292,-42,10,0,-2,15],
    [168,313,-52,7,0,-2,11],[175,337,-66,4,0,-2,6],[171,352,-76,.22,.01,0,.3]
  ],'silk',17,27);
}

// 长辫的设计坐标对应正视图中的内缘和外缘。发根先反折，再垂过肩膀，形成前后都有体积的 S 形。
function twin(a,id,s){
  const main=[
    [112,199,-105,-2,-1,0,3],[132,168,-111,-21,-21,-2,19],
    [164,155,-130,3,-19,-3,27],[193,166,-154,26,-19,-6,41],
    [210,211,-156,27,-9,-7,54],[209,258,-155,32,-2,-14,59],
    [194,342,-147,54,0,-12,69],[194,398,-144,56,0,-12,68],
    [184,456,-133,51,9,-12,56],[206,497,-152,40,-12,-9,48],
    [256,533,-188,27,-20,-5,41],[270,569,-196,28,0,-5,40],
    [254,599,-181,33,18,-6,46],[220,628,-150,32,14,-4,37],
    [197,651,-131,33,4,-3,32],[211,679,-143,30,-10,-5,27],
    [242,700,-180,9,-18,1,24],[272,694,-204,-8,-13,1,17],
    [286,674,-219,-11,-1,1,12],[280,651,-210,-7,5,1,10],
    [266,645,-194,.2,3.4,0,6],[258,651,-184,.05,.1,0,.09]
  ];
  const back=[
    [122,193,-116,1,.05,0,.4],[154,203,-149,17,-5,12,22],
    [170,258,-175,31,-2,11,34],[197,325,-173,44,6,15,38],
    [204,405,-177,42,-4,10,41],[189,458,-168,47,4,12,43],
    [176,511,-158,41,9,3,42],[225,563,-154,47,-13,6,48],
    [205,610,-129,43,19,-4,40],[182,636,-121,40,9,-2,37],
    [180,670,-129,37,-4,6,34],[196,704,-151,31,-20,0,33],
    [234,726,-180,19,-21,1,29],[249,746,-190,24,0,2,22],
    [233,766,-188,12,16,-1,18],[213,770,-171,-4,7,-3,8],
    [200,764,-162,-3,3,-2,4],[197,757,-159,-.28,.06,0,.11]
  ];
  // 位于外侧的细弧，两侧分别露出镂空，随镜头自然穿插。
  const wisp=[
    [161,217,-150,.3,.1,0,.3],[209,263,-166,15,-4,3,19],
    [237,323,-175,13,-2,3,17],[240,381,-175,10,-2,5,13],
    [265,424,-194,9,-3,-4,11],[276,454,-212,8,0,-3,11],
    [271,481,-203,9,6,-4,12],[244,506,-180,10,8,-3,14],
    [234,543,-164,14,2,-3,15],[260,584,-179,18,0,3,19],
    [259,601,-171,6,0,3,13],[233,619,-168,.4,.1,.15,.3]
  ];
  const inside=[
    [185,245,-146,.2,0,0,.2],[165,304,-134,27,0,10,37],[156,381,-116,22,2,4,34],
    [154,427,-104,19,0,1,25],[163,465,-87,19,0,3,23],
    [153,499,-91,13,6,3,21],[135,546,-82,8,0,1,14],
    [149,579,-88,11,-2,-1,15],[182,607,-117,12,-6,-3,16],
    [186,645,-126,9,0,-1,12],[187,665,-127,.12,.2,0,.15]
  ];
  const small=lock(a,id,s,inside,'inside',18,53);
  small(.22,.76,[[.025],[.064],[.04],[.02]],1.63,0xd9a08b);
  const under=lock(a,id,s,back,'under',28,94);
  under(.194,.937,[[.53],[.48],[.61],[.50],[.521],[.486],[.52]],2.06,0xc08272);
  under(.30,.881,[[-.041],[-.123],[-.052],[-.083],[-.025]],1.75,0xc78773);
  const wispLine=lock(a,id,s,wisp,'fly',17,64);
  wispLine(.089,.81,[[.10],[.05],[.073],[.01]],1.11,0xe4b195);
  const body=lock(a,id,s,main,'main',34,123);
  body(.011,.361,[[.087],[.034],[.077],[.108],[.169]],2.59,0xe4ab8f);
  body(.164,.718,[[-.114],[-.05],[-.044],[-.12],[-.011],[-.096],[-.205]],2.29,0xd69d85);
  body(.29,.731,[[.053],[.076],[.003],[.062],[.055]],1.36,0xffecd4);
  body(.268,.876,[[.501],[.45],[.469],[.432],[.495],[.413],[.461]],2.18,0xd89c85);
  body(.118,.476,[[.65],[.576],[.525],[.572]],1.68,0xf6c6a8);
  body(.507,.856,[[.558],[.524],[.56],[.521]],1.02,0xffdfbf);
}

// 发冠后方伸出的一绺弯发。横向和纵深同时向外弯，在侧面也能读出弧形。
function antenna(a){
  a.part('Ahoge','Sprout');
  a.sweep([[-39,138,-4,3.3,4],[-47,107,3,10,9],[-60,89,12,13,10],
    [-58,68,10,14,11],[-35,46,-5,12,10],[-2,39,-31,9.6,9],
    [33,42,-60,6.3,6.6],[55,55,-77,3.6,4],[58,65,-81,1.49,1.5],[57.8,66.54,-81.3,.2,.25]],
    {color:(p,n)=>goldHair(.754+.267*n[1]+.118*n[2]),edge:(p,n,u,v)=>4.47-2.05*smooth(.876,1,v),ink:0x543538},20,48);
}

// 对发冠与耳发的已建三角形求交。每个控制点使用当前精度下的最高发面，发路不会在两束交界处中断。
function comb(a){
  const [sx,sy,sz]=headSize,rows=Array.from({length:61},()=>[]);
  // 以高度分桶，只在建模阶段收集参与分缝的主发面三角形。不采样反向描边。
  for(const m of a.pieces){
    for(const r of m.ranges){
      if(!r.groom)continue;
      for(let i=r.first;i<r.last;i+=3){
        // 逆变换回设计稿坐标，近似误差不放大到发丝宽度。
        const pt=j=>[700*m.p[j*3]/sx,354+(551-700*m.p[j*3+1])/sy,700*m.p[j*3+2]/sz];
        const p=pt(m.idx[i]),q=pt(m.idx[i+1]),k=pt(m.idx[i+2]);
        const lo=Math.floor(min(p[1],q[1],k[1])/10),hi=Math.floor(max(p[1],q[1],k[1])/10);
        const da=sub(q,p),db=sub(k,p),den=da[0]*db[1]-db[0]*da[1];
        if(abs(den)<1e-7)continue;
        const tri=[p,da,db,den];
        for(let j=max(0,lo);j<=min(rows.length-1,hi);j++)rows[j].push(tri);
      }
    }
  }
  // 重心坐标在三角形内部时计算该点的真实深度。
  function outer(x,y){
    let z=-450;
    for(const [p,da,db,den] of rows[Math.floor(y/10)]){
      const u=((x-p[0])*db[1]-(y-p[1])*db[0])/den;
      const v=(da[0]*(y-p[1])-da[1]*(x-p[0]))/den;
      if(u>=0&&v>=0&&u+v<=1)z=max(z,p[2]+da[2]*u+db[2]*v);
    }
    return z;
  }
  // 额角与面颊由同一笔交代，次要亮线始终更细。两侧的分发点沿头轴错开。
  for(const [id,s] of sides){
    const strokes=[
      [[7,153,.14],[23,148,2.26],[47,155,2.37],[78,182,1.92],[104,222,1.88],[123,267,1.88],[135,318,2.1],[137,356,2.07],[128,387,1.91],[116,404,1.92],[104,411,1.46]],
      [[109,201,.1],[134,241,1.08],[150,288,1.42],[159,343,1.22],[154,394,1.72],[142,423,1.42],[121,444,.15]]
    ];
    for(const [index,nodes] of strokes.entries()){
      const path=[];
      for(let j=0;j<=63;j++){
        const [d,y,r]=curve(nodes,j/63),x=s*d-(11.2-10.2*smooth(201,324,y));
        const z=outer(x,y);
        if(z>-12)path.push([x,y,z+1.26,max(.16,r)]);
      }
      // 保持与发绺相同的权重，抬头时金丝不会离开鬓角。
      const skin=([x,y,z])=>y<342?between('Head','Fringe',smooth(179,298,y)*smooth(98,49,abs(x+9))*smooth(90,135,z)):between('Head','SideLock'+id,smooth(343,469,y));
      // 主纹在发尾处转为棕色，旁边的细线更浅。
      const tint=(p,n,u,v)=>index===0?blend(rgb(0xe5ac90),rgb(0x975d4e),smooth(.71,1,v)):blend(rgb(0xf3bf9e),rgb(0xb57663),smooth(.36,.99,v));
      a.line(path,1.82,tint,skin,{sides:7,steps:86});
    }
  }
}

// 发冠、大卷、面侧小卷分别蒙皮，让旋转头部时的轮廓与光泽一致。
function buildHair(a){
  dome(a);
  a.part('Hair_Locks');
  for(const [id,s] of sides)temples(a,id,s);
  comb(a);
  a.shape();
  a.part('Hair_Flow');
  for(const [id,s] of sides)twin(a,id,s);
  antenna(a);
  a.shape(headSize);
}

return {buildHair};
})();

// 封装 regalia 部件。
const GG_regalia=(()=>{
const {sin,cos,PI,TAU,abs,min,max,mix,pow,blend,rgb,bell,sat,paint,smooth,curve,section,add,sub,mul,frame,unit,cross} = GG_atelier;
const {sides,hairAxis} = GG_rig;

// 耳廓真正向后伸出，内侧向前收成浅浅的耳窝。
function pointedEar(a,id,s) {
  const nodes=[[133,374,-17,18,13],[153,378,-33,29,19],[180,379,-53,28,18],
    [211,374,-84,19.2,12.7],[224,369,-106,11,7],[230,367,-115,6,4],[233.7,366,-119.8,.3,.32]];
  // 用切线与前后横截面定位耳廓，尖端保持完整。
  function point(t,f) {
    const [x,y,z,r,d]=curve(nodes,f);
    const h=sin(t),j=cos(t);
    const cavity=smooth(0,.2,f)*smooth(.86,.46,f)*pow(max(0,j),3);
    const reach=-s*4.68;
    return [s*(x+d*j*.84-7*cavity+reach),y+h*r+(s<0?2:0),z+d*j*.71-6*cavity];
  }
  a.surface(28,26,(u,v)=>point(u*TAU,v),{reverse:s>0,tone:1,edge:(p,n,u,v)=>4.25*(1-.42*smooth(.847,1,v)),ink:0x523339,skin:'Ear'+id,
    color:([x,y,z],n,u,v)=>blend(rgb(0xffeadc),rgb(0xf7b39f),smooth(.32,1,cos(TAU*u))*.86+.16*(1-n[1]))});
  // 暖色的内耳折线在末梢收细。
  const pts=[];
  for(let i=0;i<=14;i++){
    const f=i/14,p=point(-.052-.24*sin(f*PI),.212+f*.59);
    pts.push([p[0]+s*1,p[1]-3,p[2]+2,1.91*sin(PI*f)+.51]);
  }
  a.line(pts,1.55,0xb26761,'Ear'+id,{steps:20});
}

// 黄铜边缘有暗色倒角和小片高光。同一套金色用于王冠、颈扣、衣扣与鞋面。
function brass(p,n,u,v){
  const k=.55+.348*n[1]-.16*n[0]+.132*n[2]+.057*sin(2*TAU*u);
  return blend(blend(rgb(0x805438),rgb(0xd3a273),k*1.28),rgb(0xffdfad),smooth(.68,1.04,k)*.94);
}
// 黑缎的高光偏烟紫，阴影带一点暖红，靠折线压暗。
function satin(p,n,u,v){
  const t=.34+.196*n[1]+.134*abs(n[2])-.11*n[0]+.12*cos(TAU*u*2.1+v*2);
  return blend(rgb(0x201920),rgb(0x5b5058),t);
}

// 椭圆金属包边、乌金底托和凸起的圆宝石。所有方向用同一套局部基向量。
function brooch(a,center,normal,r,skin,pearl=true,quality=1){
  const n=unit(normal),x=unit(cross([0,1,0],n)),y=unit(cross(n,x));
  // 以珠宝大小为单位表达内部坐标，可直接复用在小挂件上。
  function pt(i,j,k){return add(center,add(mul(x,i*r),add(mul(y,j*r),mul(n,k*r))));}
  // 每一层圆弧独立成形，内外边缘在斜看时也有厚度。
  function dome(i,j,k,w,h,d,color,edge=0,detail=1){
    a.surface(28*quality*detail,11*quality*detail,(u,v)=>{
      const t=TAU*u,f=.004+(PI-.008)*v;
      return pt(i+w*sin(t)*sin(f),j-h*cos(f),k+d*cos(t)*sin(f));
    },{color,edge,ink:0x20151c,skin});
  }
  dome(0,0,0,1,1,.372,paint(0x1e171c,0x514044),max(1.28,r*.133));
  // 以环面做内圈的圆形包边，正向和逆光都能出现金属边。
  a.surface(10*quality,39*quality,(u,v)=>{
    const t=TAU*u,f=TAU*v,d=.818+.126*cos(t);
    return pt(sin(f)*d,cos(f)*d,.275+.149*sin(t));
  },{loop:true,color:brass,skin});
  dome(0,0,.298,.649,.649,.177,paint(0x141118,0x46323a),0,.82);
  if(pearl){
    dome(-.016,-.032,.434,.374,.374,.222,brass,r*.043,.73);
    dome(-.143,-.128,.629,.187,.111,.032,0xffecd1,0,.52);
  }else dome(-.105,-.239,.461,.148,.084,.036,0xbc947e,0,.5);
}

// 冠带从头顶包到后面，正反两面由同一条镶金丝绒带连起来。
function diadem(a){
  a.part('Diadem');
  // 正面中心的下沿在发缝处，侧面沿头型下落。越高的分枝向外张得越开。
  function point(t,y,push=0){
    const d=push+(121-y)*.269;
    return [-11+(71+d)*sin(t),y+14*sin(t)*sin(t)+.196*max(0,121-y),-6+(51+d)*cos(t)];
  }
  a.surface(100,14,(u,v)=>{
    const t=u*TAU,g=v*TAU;
    const rise=18*pow(abs(cos(t)),8)+6*pow(sin(5*t),2);
    return point(t,120+10*cos(g)-rise*(1-cos(g))*.47,4.76*sin(g));
  },{loop:true,reverse:true,color:satin,edge:3.14,ink:0x24191d});
  // 围绕冠底形成一圈压边，顶端以两个铜色滚边固定。
  for(const level of [108.4,123.5]){
    let pts=[];
    for(let i=0;i<56;i++)pts.push(point(TAU*i/56,level,5.89));
    a.line(pts,level>118?1.94:1.27,brass,'Head',{steps:76,axis:[0,1,0],loop:true,sides:8});
  }
  // 背面镶在冠带上的圆扣与侧边纹章低于主冠尖。
  brooch(a,point(PI,98,6.72),[0,-.104,-1],15.94,'Head',true,.83);
  for(const s of [-1,1]){
    const ribbon=[[.14,104],[.32,94],[.42,90],[.51,95],[.478,101],[.42,98],[.53,106],[.87,92],[1.034,88],[1.13,95],[1.06,109]];
    a.line(ribbon.map(([t,y])=>point(PI+s*t,y,4)),4.65,0x281a21,'Head',{steps:38,sides:8});
    a.line(ribbon.map(([t,y])=>point(PI+s*t,y,8)),1.31,brass,'Head',{steps:38,sides:7});
  }
  {
    const t0=0;
    // 卷叶的深色底托与略微高起的镶金线构成立体浮雕。
    function vine(nodes,s=1,width=1.5){
      const trace=[];
      for(let i=0;i<=20;i++){
        const [u,y,d]=curve(nodes,i/20);
        trace.push([...point(t0+s*u,y,5.23),max(.24,d??width)]);
      }
      a.line(trace.map(p=>[p[0],p[1],p[2],p[3]+2.92]),1.4,0x2b1b20,'Head',{steps:29,sides:8});
      const rim=trace.map((p,i)=>{
        const t=t0+s*curve(nodes,i/20)[0];
        return [p[0]+5.09*sin(t),p[1]-1.07,p[2]+5.09*cos(t),p[3]*.8];
      });
      a.line(rim,width,brass,'Head',{steps:26,sides:6});
    }
    vine([[-.07,84,3.1],[-.066,68,2.5],[0,56,3.4],[.063,68,2.5],[.069,84,3.1]]);
    for(const s of [-1,1]){
      vine([[.026,85,1.9],[.084,70,2.6],[.163,65,1.7],[.204,71,2.4],[.152,77,.43]],s);
      vine([[.124,83,2.2],[.196,74,2.1],[.265,76,1.8],[.307,83,2.2],[.223,91,.45]],s);
      vine([[.246,102,2.06],[.338,86,3.1],[.445,83,2.6],[.526,91,2.3],[.47,97,.55]],s);
      vine([[.296,109,2],[.445,95,2.49],[.54,91,2.52],[.672,94,2.2],[.69,100,2.2],[.614,102,1.24],[.573,96,.48]],s);
      vine([[.61,106,2.18],[.77,101,2.36],[.893,89,2.55],[.99,83,2.35],[1.044,89,2.44],[1.066,109,1.81]],s);
      vine([[.94,112,2.25],[.88,101,2.3],[.93,97,2.24],[1.126,95,.72]],s);
      for(const [theta,y,r] of [[.401,88,3.55],[.763,100,3.32],[1.023,85,3.27]]){
        a.oval(point(t0+theta*s,y,8),[r,r,r],{edge:1.53,ink:0x21171b,color:brass},12,7);
      }
    }
    // 前后共用同一片冠心。背面的包边就在正面徽章后方，不另立一排冠尖。
    brooch(a,point(t0,96,10.7),[0,-.34,1],22.95,'Head',true,1.22);
    brooch(a,point(t0,96,2.6),[0,.253,-1],21.92,'Head',true,1.05);
  }
}

// 黑缎把两束发根束起；上、下两片有各自的翻卷方向，蝴蝶结背面也有体积。
function bow(a,id,s){
  const skin='Bow'+id;
  // 两边发结以偏心的发冠为轴，位置随角色左右镜像。
  const x=d=>hairAxis+s*d;
  // 丝绒袢在打结处缩窄并卷进内部，折缝两侧有少量反光。
  function loop(stops,tilt){
    a.surface(29,33,(u,v)=>{
      const [y,cx,cz,r,d]=curve(stops,v);
      const t=TAU*u,h=sin(t),k=cos(t),fold=bell(h-.09,.27)*sin(PI*v);
      return [x(cx+max(.18,r)*h),y+tilt*h*pow(sin(PI*v),.75),
        cz+max(.15,d)*k*(1-.312*fold)+h*(tilt*.34)];
    },{skin,reverse:s<0,edge:4.22,ink:0x21191e,color:(p,n,u,v)=>{
      const t=TAU*u,j=sin(t);
      const fold=bell(j-.09,.32)*sin(PI*v);
      const light=.533+.173*n[1]-.065*n[0]-.198*fold+.072*cos(t*3+.26)-.201*bell(v-(tilt<0?.1:.9),.22);
      return blend(rgb(0x211a20),rgb(0x554954),light);
    }});
  }
  loop([[107,116,-95,.4,1],[115,117,-104,13,18],[139,123,-109,31.6,32],[162,130,-114,32.9,33],[178,132,-110,24,28],[191,139,-114,10,16],[195,141,-111,1,1]],4);
  // 外侧的下袢与垂带从发圈两边露出，既能看到正面也能看到背面。
  for(const rear of [false,true]){
    const z=rear?-202:-43;
    loop([[167,173,z,2,2],[172,178,z,25,15],[186,177,z-4,36,32],
      [212,174,z-9,35,35],[232,174,z-12,21,22],[244,170,z-13,1,2]],-11);
    // 斜裁的缎带以稍扁的圆角截面收边，双尖处捏出折痕。
    function ribbon(cx,y0,y1,dx,half,slant,deep){
      a.surface(24,17,(u,v)=>{
        const t=TAU*u,w=sin(t),e=cos(t),roll=.52+.58*smooth(.06,.7,v);
        const tip=1-smooth(.84,1,v);
        const h=y1-11*(1-abs(w))+slant*w;
        return [x(cx+v*dx+half*w*roll),mix(y0,h,smooth(0,1,v))+5*sin(PI*v)*w,
          deep+e*(1+4.8*tip)+w*9+7*sin(PI*v)-3.5*cos(w*PI)];
      },{skin,edge:3.94,reverse:s<0,ink:0x23191e,color:satin});
    }
    // 前片顺着发束朝后垂落，避开侧面发冠的切线，背片沿发圈展开。
    if(rear){
      ribbon(147,222,322,28,25,3,-228);
      ribbon(151,216,292,40,25,-12,-226);
    }else{
      ribbon(168,212,319,21,20.2,4,-76);
      ribbon(165,212,288,27,23,-9.3,-53.7);
    }
    a.oval([x(142),189,rear?-170:-68],[19,21,30],{skin,edge:3.03,color:satin,ink:0x261b20},19,12);
  }
  a.oval([x(139),186,-120],[22,16,62],{skin,edge:2.94,color:satin},17,11);
}

// 翼夹上下两条边界沿画稿扫描。下边三段弧线在骨架撑脚处形成清楚的短尖。
const wingRim=[
  [158,237,274],[176,243,282],[194,242,282],[205,241,284],
  [208,237,291],[214,231,284],[223,232,279],[235,237,283],
  [239,239,287],[246,244,280],[255,249,277],[266,258,279],
  [278,270,286],[286,282,294],[291,296,299],[291.8,299,299.27]
];

// 黑翼围住发束并在末端合拢。骨条沿弧面隆起，翼膜内部略微内凹。
function wing(a,id,s){
  const skin='Wing'+id;
  // 前叶顺着发束绕向后方；后叶收得略窄，藏在发辫后方。两片在最后一道骨条外会合。
  const depth=[[158,-42,-226],[184,-51,-232],[209,-67,-233],[225,-88,-224],[237,-117,-211],
    [247,-148,-191],[257,-176,-177],[269,-202,-202],[283,-235,-235],[292,-249,-249]];
  // 把翼膜的上边、下边和不同的前后深度合成为实际三维点。
  function pin(x,h,front,push=0){
    const [,top,bottom]=section(wingRim,x);
    const [,f,b]=section(depth,x);
    const bend=6.6*sin(PI*h)*(.225+cos((x-209)*.164));
    const z=front?f:b;
    const y=mix(top,bottom,h)+smooth(243,291,x)*6.2;
    const xx=x+smooth(238,281,x)*push*.72;
    return [hairAxis+s*xx,y,z+(front?1:-1)*(bend+push)+h*5.12];
  }
  for(const front of [true,false]){
    a.surface(22,64,(u,v)=>{
      const t=u*TAU,x=mix(158,front?291.72:257.8,v);
      const d=(front?6.72:5.8)*(1-.911*smooth(.82,1,v));
      return pin(x,.5-.5*sin(t),front,d*cos(t));
    },{reverse:front?s<0:s>0,edge:(p,n,u,v)=>3.46*(1-.73*smooth(.93,1,v)),ink:0x231b23,skin,
      color:(p,n,u,v)=>{
        const lit=.463+.161*n[1]+.072*cos(TAU*v*4.22)-.107*sin(2*PI*u);
        return blend(rgb(0x241d26),rgb(0x61565f),lit);
      }});
  }
  // 翼骨从弯折位置向下分开。笔宽在末梢收细。
  for(const front of [true,false])for(const end of [175,208,239]){
    const path=[];
    for(let j=0;j<=18;j++){
      const t=j/18,x=mix(213.5,end,t)+2.21*sin(PI*t);
      path.push([...pin(x,.045+.927*t,front,6.15*sin(PI*(.045+.927*t))),.52+1.69*sin(PI*t)]);
    }
    a.line(path,1.42,0x302630,skin,{sides:6,steps:24});
  }
}

// 在同一个头骨上组装两侧耳朵与头饰。
function buildHeadwear(a){
  a.part('Ears');
  for(const [id,s] of sides)pointedEar(a,id,s);
  a.shape();
  diadem(a);
  a.part('Hair_Bows');
  for(const [id,s] of sides)bow(a,id,s);
  a.part('Wing_Pins');
  for(const [id,s] of sides)wing(a,id,s);
}

return {brass,brooch,buildHeadwear,satin};
})();

// 封装 gown 部件。
const GG_gown=(()=>{
const {TAU,PI,sin,cos,abs,min,max,sqrt,pow,sat,mix,smooth,sp,bell,curve,section,add,sub,mul,unit,frame,blend,rgb,paint,between} = GG_atelier;
const {sides,skirtWeights,armWeights} = GG_rig;
const {brass,satin,brooch} = GG_regalia;

const ink=0x23191e,skinInk=0x523338;
const ivory=paint(0xada0aa,0xfff7ee,.119),skinGold=paint(0xeaa999,0xffeade,.135);
const velvet=[[0x221a23,0x53464c],[0x35121e,0xa33040],[0x191621,0x484653]];

// 缎面受光集中在折线和褶峰，暗处保留紫棕色，配合另外两只桌宠的软阴影。
function fabric(layer,lit){
  return blend(rgb(velvet[layer][0]),rgb(velvet[layer][1]),lit);
}
// 手工滚金用较沉的金棕色，金属零件才有白亮的高光。
function braid(p,n,u,v){
  return blend(rgb(0x855f4d),rgb(0xe1b382),.54+.18*n[1]-.06*n[0]+.099*cos(v*TAU));
}
// 在布面上采样连续的细滚边，起止点都取自真实绣片的曲面。
function piping(a,count,point,radius,color,skin,closed=true,segments=6,axis=[0,1,0]){
  const pts=[];
  for(let j=0;j<(closed?count:count+1);j++)pts.push(point(j/count));
  a.line(pts,radius,color,skin,{steps:count+2,sides:segments,loop:closed,axis});
}
// 胸前随呼吸起伏，腰带逐渐收回骨盆，不把胸前装饰绑定到手臂。
function trunk([x,y,z]){
  return y<567?between('Chest','Spine',smooth(536,567,y)):between('Spine','Pelvis',smooth(567,597,y));
}
// 束身衣与高腰腰封使用同一组尺寸，正面略鼓，背部保留平整的竖缝。
const tailoring=[[473,21,18,-6],[489,33,27,2],[511,53,44,6],[532,59,59,8],
  [545,60,65,9],[553,58.8,62.5,9],[564,54,55.8,8],[582,51.5,51,7],
  [596,55,50.5,4],[615,62,57,0],[644,75,73,-1],[656,77,70,-1]];
// 通过高度和围度直接取得衣身或滚边的表面。
function torso(t,y,raise=0){
  const [,w,d,z]=section(tailoring,y),fold=.71*cos(10*t)*bell(y-562,34);
  return [(w+raise+fold)*sin(t),y,z+(d+raise+fold)*cos(t)];
}
// 上衣的主布片、领口与收尖腰封分别保留厚度。
function bodice(a){
  a.part('Bodice','Chest');
  a.loft([[432,17.5,16,-3],[469,20,20,0],[486,23,23,1],[497,38,25,2],[512,64,34,1],
    [527,78,35,2],[537,59,31,1],[542,22,20]],
    {skin:p=>between('Neck','Chest',smooth(459,509,p[1])),tone:1,edge:3.26,ink:skinInk,color:(p,n)=>blend(skinGold(p,n),rgb(0xc77d73),.477*bell(p[1]-478,22))},36,16);
  a.surface(56,28,(u,v)=>{
    const t=TAU*u,y=mix(487+15*pow(abs(sin(t)),2),641,v);
    return torso(t,y);
  },{skin:trunk,edge:3.71,ink,color:(p,n,u,v)=>fabric(0,.575+.182*n[1]+.041*n[2]-.08*n[0]+.097*cos(u*TAU*8)-.216*bell(v-.69,.061))});
  // 缎面上襟下缘和腰封的上缘各自向内翻折。
  function bodicePanel(t,v,push=0){
    const d=abs(sin(t));
    const y= mix(532+21*pow(max(0,cos(t)),7)-7.4*d,566-5*pow(cos(t),2),v);
    return torso(t,y,push+2.66+1.1*sin(PI*v));
  }
  a.surface(76,13,(u,v)=>bodicePanel(u*TAU,v),{
    skin:trunk,color:(p,n,u,v)=>fabric(0,.675+.153*n[1]+.093*cos(u*8*TAU)-.185*smooth(.63,.99,v)),edge:2.72,ink});
  // 在胸前加入两道贴合布面的古金色细线。
  for(const v of [0,.146])piping(a,52,k=>bodicePanel(mix(-1.22,1.22,k),v,3.68),v===0?1.9:.86,v===0?ink:braid,trunk,false);
  // 前面呈 V 形，背面收平。裁片缝线在两侧过渡。
  function belt(t,v,d=0){
    const h=abs(Math.atan2(sin(t),cos(t))),tip=max(0,1-h/1.18);
    const top=563-5.1*pow(cos(t),2),bottom=592.8+18.7*tip;
    return torso(t,mix(top,bottom,v),3.43+d+5.33*v+12.85*tip*v);
  }
  a.surface(77,12,(u,v)=>belt(TAU*u,v),{skin:trunk,color:(p,n,u,v)=>fabric(0,.66+.069*n[2]+.08*cos(6*TAU*u)-.14*bell(v-.1,.14)-.17*smooth(.72,1,v)),edge:3.04,ink});
  for(const v of [0,1]){
    piping(a,81,k=>belt(TAU*k,v,2.15),2.09,ink,trunk);
    piping(a,55,k=>belt(mix(-1.018,1.018,k),v===0?.077:.916,1.37),.81,0x86675a,trunk,false);
  }
  for(const [,s] of sides){
    // 衣身的公主缝与后背的分割线。
    for(const t of [.568,1.1,2.46,3.13]){
      if(t>3&&s<0)continue;
      piping(a,17,k=>belt(s*(t+.032*sin(PI*k)),k,1.05),1.19,0x281e25,trunk,false,6,[0,0,1]);
      piping(a,14,k=>torso(t*s,mix(t>2?510:528,564,k),1.14),1.41,0x2d2329,trunk,false,6,[0,0,1]);
    }
    // 腰封两侧以及上襟的对称藤纹。
    for(const [t,v] of [[.38,.526],[.59,.28],[.58,.738]]){
      const c=belt(s*t,v,2.1);
      a.oval(c,[2,2.6,1.31],{skin:trunk,color:brass},10,6);
    }
    const flower=[[.29,.245],[.332,.399],[.388,.483],[.45,.36],[.406,.33],[.438,.443],
      [.544,.279],[.617,.274],[.574,.397],[.686,.318],[.755,.203]];
    a.line(flower.map(([t,v])=>bodicePanel(t*s,v,2.47)),.98,braid,trunk,{sides:6,steps:24});
    a.line([[0,-4],[4.05,0],[0,4],[-4.05,0]].map(([x,y])=>add(belt(.372*s,.533,2.22),[x,y,-s*x*.39])),.85,braid,trunk,{loop:true,sides:5,steps:9});
  }
}
// 酒红立领有内外两层。领后的布片呈月牙形，物理上绕过颈部。
function collar(a){
  a.part('Collar','Chest');
  // 正面收口留出弧形的白色衬衣。
  function open(t,v,d=0){
    const f=pow(abs(sin(t)),2.32);
    const top=481.85-12.5*f-6.5*smooth(-.4,-1,cos(t));
    const z=mix(-4,0,v);
    return [sin(t)*(mix(78+8*f,48,v)+d),mix(top,520,v),z+cos(t)*(mix(57,45,v)+d)];
  }
  for(const outer of [true,false])a.surface(70,12,(u,v)=>open(mix(.219,TAU-.219,u),v,outer?1.8:-2.7),{
    reverse:!outer,wrap:false,edge:outer?3.16:0,ink,color:(p,n,u,v)=>fabric(1,.807+.23*n[1]-.147*abs(sin(3*TAU*u))-.31*v)});
  for(const v of [0,1])piping(a,68,t=>open(mix(.219,TAU-.219,t),v),2.76,ink,'Chest',false);
  // 白色领巾的圆齿延伸到两侧的肩带下。
  a.surface(80,20,(u,v)=>{
    const k=2*u-1,t=1.29*k,h=532+21*pow(max(0,cos(t)),7)-7.4*abs(sin(t))+.5*cos(22*t);
    return torso(t,mix(494,h,v),4.43+(2.03-.84*v)*cos(t*14)+.81*sin(PI*v));
  },{wrap:false,color:(p,n,u,v)=>blend(rgb(0xbcaeb3),rgb(0xfff9f3),.683+.246*cos(37.2*(2*u-1))-.13*bell(v-.22,.28)),edge:1.98,ink:0x51414a});
  for(const [,s] of sides){
    a.sweep([[s*42,495,14,4,3],[s*47,500,22,7.72,5],[s*52,516,27,7.6,5.1],
      [s*57,531,32,5,3.94],[s*53,541,34,2.2,1.3]],{color:satin,ink,edge:2.48},14,16);
  }
  // 领结两边保留软褶，结心另装一枚圆形胸针。
  for(const [id,s] of sides){
    a.loft([[478,1,2,53,28*s],[482,12,6,54,24*s],[493,18.35,12,56,21*s],
      [507,16,11,59,22*s],[513,14.78,9,60,23*s],[518,2,1,57,29*s]],{
        skin:'Ribbon',edge:3.19,ink,color:satin,warp:(p,t,v)=>[p[0],p[1]+s*(p[0]-20*s)*(.73*v-.42),p[2]-5*bell(v-.544,.116)*cos(t)]},25,15);
    a.sweep([[s*5.6,503,61,4.2,3],[s*11,514,68,9,5],[s*19,526,77,8.1,4.9],[s*24.67,533,79,7.1,3.57]],
      {skin:'Ribbon',color:satin,edge:2.29,ink},14,12);
  }
  a.part('Jewels',trunk);
  brooch(a,[0,501,69],[0,-.14,1],12.97,'Ribbon',true,.92);
  brooch(a,[0,584,77],[0,.08,1],16.94,trunk,true,.99);
  a.oval([0,566,76],[2.5,3,1.68],{color:brass,edge:.76},12,8);
}

// 沿一段绣带摆放叶片、尖芽与卷藤。小弧线统一折算到实际的三维布面。
function filigree(a,at,skin,full=true){
  // 控制点在宽 48、高 19 的图案单元内。曲线的半径与端点同时收笔。
  function draw(path,w=1){
    const nodes=path.map(([x,y,r])=>[...at(x,y),r??w]);
    a.line(nodes,w,braid,skin,{steps:Math.ceil((nodes.length-1)*2.18),sides:5});
  }
  draw([[-24,0,.39],[-18,-1.2],[-11,-5.2],[-6,-6.72],[-2,-5],[0,-1.14],[2,-5],[6,-6.72],[11,-5.2],[18,-1.2],[24,0,.39]],.84);
  for(const s of [-1,1]){
    draw([[s*8,-6,.34],[s*9,-9,.85],[s*7.8,-13.2,.92],[s*4.4,-11.06,.72],[s*4.9,-6.23,.52]]);
    if(full)draw([[s*14.7,-3.2,.25],[s*16.8,-6.4,.83],[s*19.9,-6.74,.92],[s*21.4,-4.82,.73],[s*19.17,-4.45,.19]]);
  }
  draw([[-1.36,-9.1,.32],[-2.8,-12,.93],[0,-17.9,1.1],[2.8,-12,.93],[1.26,-9.1,.32]]);
}

// 肩部、手掌和三段式喇叭袖。褶裥的下沿沿倾斜的袖口转一圈。
function sleeve(a,id,s){
  // 用同一套肩肘权重驱动袖面、袖口和金边。
  const skin=p=>armWeights(id,p[1]);
  const wrist='Hand'+id;
  // 一条连续的上臂藏在袖筒内，活动时保持肩部连接。
  a.sweep([[s*49,510,1,5.11,4.23],[s*65.7,518,1,14,16],[s*71,530,2,17.73,17.8],
    [s*78,552,2,12.41,12.41],[s*92,586,4,12,12],
    [s*111,622,7,12.5,12.3],[s*125,650,8,12.3,12.1],[s*126,656,9,7,7]],
    {skin,tone:1,color:skinGold,edge:3.41,ink:skinInk},21,28);
  // 袖子采用成组横截面，下摆略向外翘。
  function bellSleeve(t,v,d=0){
    const r=18+24.65*v*v+4*bell(v-.119,.14)+1.66*sin(t*5+.71*v);
    const k=sin(t),c=cos(t);
    const x=s*(69+43.9*v)+k*(r+d)*.898;
    const y=537+101*v-k*s*(r+d)*(.333+.1*v)+1.43*cos(t*3);
    return [x,y,1+v*8.7+c*(r+d)];
  }
  a.surface(43,23,(u,v)=>bellSleeve(TAU*u,v),{skin,edge:3.7,ink,color:(p,n,u,v)=>{
    const t=u*TAU;
    return fabric(0,.662+.116*n[1]-.116*n[0]+.047*n[2]+.07*sin(t*5+2*v)-.154*bell(v-.1,.15)+.049*cos(2*t-v));
  }});
  // 黑色袖口的内层收边，手抬到镜头时没有空洞。
  a.surface(42,7,(u,v)=>{
    const p=bellSleeve(u*TAU,1),h=[115*s,639,10];
    return blend(p,h,.999*v);
  },{skin,color:0x30232c});
  // 上臂一小圈褶边，只在肩与袖之间露出轻薄的一段。
  a.surface(58,9,(u,v)=>{
    const p=bellSleeve(u*TAU,.012,2.47+1.32*cos(u*TAU*10));
    p[1]-=v*(7+1.02*cos(11*u*TAU));
    return p;
  },{reverse:true,skin,color:ivory,ink:0x473744,edge:1.91});
  piping(a,32,t=>bellSleeve(t*TAU,.018,3.57),3.16,0x31242d,skin);
  for(const [v,d,r,color] of [[.989,1.1,2.16,ink],[.921,1.18,.99,braid]]){
    piping(a,43,t=>bellSleeve(t*TAU,v,d),r,color,skin);
  }
  // 从手腕放射出的两层扇贝形白褶。
  function cuff(t,v){
    const mark=cos(12*t+.14);
    const p=bellSleeve(t,1,-5.22+9.95*v+3.1*mark);
    const n=17.4+2.23*mark;
    return [p[0]+s*v*8.6,p[1]+mix(-4,n,v),p[2]+1.53*v];
  }
  a.surface(88,10,(u,v)=>cuff(TAU*u,v),{
    skin,ink:0x493842,edge:2.66,color:(p,n,u,v)=>blend(rgb(0x9d909a),rgb(0xfff9f2),.677+.213*cos(u*12*TAU+.24)+.09*v)});
  // 内侧也缝有白边，抬手和坐下时能分清手背、袖筒与蕾丝。
  a.surface(72,6,(u,v)=>{
    const t=u*TAU,p=cuff(t,v);
    return [p[0]-1.84*sin(t),p[1]-.16,p[2]-1.84*cos(t)];
  },{reverse:true,skin,color:ivory});
  piping(a,76,u=>cuff(TAU*u,1),1.4,0x5a4853,skin);
  for(const k of [-1,0,1])filigree(a,(x,y)=>bellSleeve(k*1.16+x/38.7,.883+y/106,1.61),skin,k===0);
  // 指尖用一个掌体加小拇指的起伏刻出轮廓，避免变成机械的圆球。
  a.sweep([[s*121,642,8,10,9],[s*124,656,8,14,14],[s*127,667,9,17,16.5],
    [s*129,676,10,13.4,13.6],[s*131,681,10,8.8,8.1],[s*131,682,10,1,1]],
    {skin:wrist,tone:1,edge:3.04,ink:skinInk,color:(p,n,u,v)=>blend(rgb(0xd4877d),rgb(0xffdfd2),.65+.128*n[1]+.132*n[2]-.25*bell(p[1]-658,10)),
      warp:(p,t,v)=>[p[0],p[1]+1.96*sin(4*t)*smooth(.57,.925,v)*smooth(1,.825,v),p[2]]},22,15);
  a.oval([s*114.5,666,18],[7.1,9.33,8.8],{skin:wrist,tone:1,edge:1.92,ink:0x885351,color:skinGold},16,10);
}

// 前短后长的实际裁片高度。前襟露出短靴，后摆落到脚踝，左右两面自然相接。
const hemProfile=[
  [0,705],[.22,715],[.47,729],[.748,743],[1.03,753],[1.35,761],[1.571,766],
  [1.86,779],[2.218,802],[2.475,820],[2.797,833],[PI,838.3]
];
// 三层裙摆共享一个周向参数，浅的折线先从腰间向下展开，靠近下摆时翻出波浪。
function hem(t,layer){
  const h=abs(Math.atan2(sin(t),cos(t)));
  const edge=section(hemProfile,h)[1],front=smooth(2.56,1.19,h);
  const pleat=cos(16*t+.12*sin(t));
  if(layer===1)return edge+11.2+10.32*front+21*bell(h-1.28,.656)-3.39*cos(15*t+.36)-2.77*cos(8*t+.19);
  if(layer===2)return edge+24.63+20.4*front-3.09*cos(28*t+.5)-2.03*cos(15*t);
  return edge-(2.17+2.61*front)*pleat+1.27*front*cos(32*t)+2.88*sin(6*t+.37)*front;
}
// 同一位置可向布面内侧或外侧偏移，便于贴合金边，压住衬裙与里层。
function flare(t,v,layer=0,lift=0){
  const k=abs(Math.atan2(sin(t),cos(t))),front=smooth(2.52,.962,k);
  const y=mix(587,hem(t,layer),v);
  const folds=layer===0?16:layer===1?15:28;
  const stripe=t*folds+(layer===2?.51:layer===1?.12:.12*sin(t))*v;
  const ruffle=smooth(.55,1,v);
  const rise=smooth(0,.28,v),soft=layer===2?.54:layer===1?.46:.86;
  const p=(3.6*v+(layer===0?11.73:9.75)*ruffle)*cos(stripe)+2.53*cos(2*stripe)*ruffle;
  const shapeArea=layer===0?126.2:layer===1?114-23*front:112.7;
  const inset=layer===0?0:layer===1?5.6:7;
  const w=50.25-inset+shapeArea*pow(v,.979)+4.3*bell(v-.21,.23);
  const depth=48.5-inset+(layer===0?102.6:layer===1?88.2-9*front:93.2)*pow(v,.948);
  const radius=rise*soft*p+lift+2.58*bell(v-.216,.151);
  const swing=(layer===2?.018:.032)*sin(stripe)*ruffle*front+.018*(1-v)*sin(3*t)+.026*front*ruffle*sin(5*t+.7);
  const under=layer===0?11.7*front*smooth(.877,1,v)*pow(.5-.5*cos(stripe),1.55):0;
  return [(w+radius-under)*sin(t+swing),y+under*.412,3.62-11.86*v+(depth+radius-under)*cos(t+swing)];
}
// 裙边与刺绣在座椅形态键之外，仍会随同一圈裙骨运动。
function skirtSkin([x,y,z]){
  return skirtWeights(Math.atan2(x,1.15*(z+3)),(y-588)/134);
}
// 在指定高度穿过布面，便于刺绣和宝石都靠在真实的斜面上。
function project(t,y,layer=0,d=0){return flare(t,(y-587)/(hem(t,layer)-587),layer,d);}
// 外层礼服、酒红内衬、里层烟黑色细褶。
function train(a){
  a.part('Dress',skirtSkin);
  // 正面折线亮、侧面略暗，背面的宽褶也保留领口相同的烟紫色。
  function outer([x,y,z],n,u,v){
    const k=16*TAU*u+.09*sin(TAU*u),fold=cos(k);
    const contrast=(.105+.054*v)*fold-.076*cos(k*2)-.086*bell(abs(fold+1),.15);
    const light=.715+.074*n[1]-.052*n[0]+.048*n[2]+contrast-.222*bell(v-.07,.2)-.053*v;
    return fabric(0,light);
  }
  a.surface(208,33,(u,v)=>flare(u*TAU,v),{edge:(p,n,u,v)=>3.64*smooth(.05,.2,v),ink,color:outer});
  // 向内翻入的裙脚，避免抬高镜头看到反向描边的端面。
  a.surface(208,4,(u,v)=>flare(u*TAU,1-.022*v,0,-4.14*v),{color:0x291c23});
  a.part('Lining',skirtSkin);
  for(const layer of [1,2]){
    const black=layer===2,cols=black?188:163;
    const start=black?.934:0;
    // 烟黑内褶在腿部前方留出开口。两侧前缘翻到酒红内衬下。
    function skirtPanel(u,v,d=0){
      const t=mix(start,TAU-start,u);
      if(!black)return flare(t,mix(.302,1,v),1,d);
      const k=smooth(0,.093,min(u,1-u)),h=abs(Math.atan2(sin(t),cos(t)));
      const side=bell(h-1.62,.592);
      // 底部黑褶只接在红边下方，后摆交界处连续贴合，侧边的黑褶藏在最外裙摆与红衬之间。
      const f=smooth(.69,.94,h)*smooth(2.26,1.72,h);
      const startY=hem(t,1)-3.15-f*74;
      const y=mix(startY,mix(startY+2,hem(t,2)+3.6,k),v);
      const q=flare(t,1,1,0);
      const low=smooth(startY,hem(t,0)+6,y);
      const w=(4.11+3.26*cos(28*t+.51))*v+f*23.4*low-34*f*(1-low)+d;
      return [q[0]+w*sin(t),y,q[2]+(w*.72+2.34*side)*cos(t)];
    }
    for(const out of [true,false]){
      a.surface(cols,black?10:15,(u,v)=>skirtPanel(u,v,out?0:-1.56),{wrap:!black,reverse:!out,
        edge:out?2.13:0,ink:0x201620,color:([x,y,z],n,u,v)=>{
          const t=mix(start,TAU-start,u);
          const k=cos(t*(black?28:15)+(black?.51:.12));
          const light=(black?.53:.593)+.167*k+.102*n[1]+.098*n[2]-.22*(1-v)-.086*abs(sin(2*t))-.064*cos(t*31);
          return fabric(layer,light);
        }});
    }
    // 描边只沿实际的三维下沿走线，前后都能看见面料的厚度。
    piping(a,cols,u=>skirtPanel(u,1,-.58),2.57,0x251a22,skirtSkin,!black);
  }
  a.part('Embroidery',skirtSkin);
  piping(a,194,u=>flare(TAU*u,1,0,-.23),2.15,ink,skirtSkin);
  piping(a,186,u=>project(TAU*u,hem(TAU*u,0)-6.11,0,1.38),1.83,braid,skirtSkin);
  piping(a,178,u=>project(TAU*u,hem(TAU*u,0)-9,0,1.54),.754,0x825d49,skirtSkin);
  // 每个褶峰各有一枝叶冠，和灯笼袖上使用同样的图样。靠两侧的花纹稍往上收。
  for(let k=0;k<16;k++){
    const t=TAU*k/16;
    filigree(a,(x,y)=>{
      const u=t+x*.00757,h=hem(u,0);
      return project(u,h-13.42+y*.861,0,1.72);
    },skirtSkin,true);
  }
}

// 小链节沿垂下的弧线依次转动，扁口与立口交替。外形与挂坠受同样的裙骨影响。
function linked(a,at,count,skin){
  // 环链下方的细暗线落在织物上，保留各个环间的空隙。
  const shade=[];
  for(let j=0;j<=count;j++){
    const p=at(j/count);shade.push([p[0],p[1]+.81,p[2]-1.18]);
  }
  a.line(shade,1.28,0x241a1e,skin,{steps:count*2,sides:5});
  for(let i=0;i<count;i++){
    const k=(i+.5)/count,p=at(k),d=sub(at((i+1)/count),at(i/count));
    const wide=unit([d[1],-d[0],.18*d[0]]),z=unit([p[0]*.54,23,p[2]]);
    const cross=i%2?add(mul(wide,.6),mul(z,.78)):wide;
    const q=[];
    for(let j=0;j<9;j++){
      const t=j*TAU/9;
      q.push(add(p,add(mul(d,.647*cos(t)),mul(cross,2.18*sin(t)))));
    }
    a.line(q,.868,brass,skin,{sides:5,steps:11,loop:true,axis:i%2?wide:z});
  }
}
// 两股金链分开垂在衣摆上。圆形黑曜石与菱形吊坠单独挂在链尾。
function jewelry(a){
  a.part('Chains',skirtSkin);
  for(const [id,s] of sides){
    // 两组环链由腰封的铆钉向外辐射，到胸腹侧边逐渐贴回布面。
    function point(k,short){
      const t=short?mix(.194,.513,k):mix(.36,1.127,k);
      const y=short?607.25+41.3*k+1.36*sin(PI*k):602+34*k+7.5*sin(PI*k);
      const p=project(s*t,y,0,short?5.47:4.95);
      p[2]+=(short?4.92:2.15)+1.77*bell(k,.25);
      return p;
    }
    linked(a,k=>point(k,false),12,skirtSkin);
    linked(a,k=>point(k,true),8,skirtSkin);
    const pin='Pendant'+id;
    const p=point(1,true);p[1]+=7.1;p[2]+=5.02;
    // 末端固定在小铆钉上，低角度也能看见连接关系。
    const stud=point(1,false);
    a.oval(stud,[2.67,3.06,2.83],{skin:skirtSkin,color:brass,edge:1,ink},12,7);
    brooch(a,p,[s*.286,.366,.866],15.15,pin,false,.953);
    // 菱形坠子有四个分明的切面，反光随翻转变化。
    const cord=add(p,[s*8.2,12,2.2]);
    const end=add(cord,[s*4.2,8.85,3.28]);
    a.line([cord,end],1.54,brass,pin,{steps:5,sides:6});
    a.loft([[end[1]-1,.38,.34,end[2],end[0]],[end[1]+6,5.46,4.72,end[2]+2,end[0]+s*2.91],
      [end[1]+19,.24,.22,end[2]+6.4,end[0]+s*9.5]],
      {skin:pin,ink:0x39232a,edge:1.51,color:brass},4/a.detail,3/a.detail);
    // 挂饰以下的小链条继续伸向侧边，靠近袖口处自然收束。
    const anchor=add(p,[s*10.93,4.91,1.79]);
    // 链条起点穿过扣座的内环，末端嵌入裙侧。
    function chain(k){
      const q=project(s*mix(.604,1.178,k),661.4+16.67*k+1.78*sin(k*PI),0,4.29);
      return blend(anchor,q,1-pow(1-k,5));
    }
    linked(a,chain,9,skirtSkin);
    a.oval(chain(1),[2.7,3.36,3.53],{skin:skirtSkin,color:brass,edge:1.15,ink},11,6);
  }
}

// 先做贴身结构，再放样摆幅和装饰。所有切片共享同一组骨点。
function buildOutfit(a){
  bodice(a);
  collar(a);
  a.part('Sleeves');
  for(const [id,s] of sides)sleeve(a,id,s);
  train(a);
  jewelry(a);
}

return {buildOutfit};
})();

// 封装 boots 部件。
const GG_boots=(()=>{
const {PI,TAU,abs,max,min,sin,cos,smooth,sp,bell,mix,paint,blend,rgb,curve,between} = GG_atelier;
const {sides} = GG_rig;
const {brass} = GG_regalia;

// 深可可色连裤袜从腰部连续包到靴筒里，腿部与面部的换肤逻辑独立。
function leg(a,id,s){
  const thigh='Thigh'+id,knee='Shin'+id,foot='Foot'+id;
  // 膝盖处交替分配大腿与小腿的权重，靴口附近平滑过渡到脚踝。
  const skin=p=>p[1]<821?between(thigh,knee,smooth(755,809,p[1])):between(knee,foot,smooth(834,871,p[1]));
  a.loft([[646,11,12,0,31*s],[675,34,37,0,34.5*s],[701,35,37,1,35.5*s],
    [731,31.5,36.2,2.01,36.8*s],[763,30.71,34.11,3.14,37.1*s],
    [786,29.1,32.8,3.45,39*s],[811,28.8,33.32,.5,40.1*s],
    [837,24.5,27.53,-4,40.6*s],[856,21.99,24.73,-5,40*s],
    [875,21,24,-4,40*s],[887,14.62,23,2,40*s],[889,.43,.46,1,40*s]],{
      skin,edge:3.52,ink:0x271b22,
      color:([x,y,z],n,u,v)=>blend(rgb(0x41242c),rgb(0x8c6861),.532+.21*n[2]-.089*n[0]+.041*cos(TAU*u*3)-.415*smooth(771,714,y)-.237*smooth(822,852,y))},29,31);
  // 裙内另有不透光的黑色短衬裤，坐下和走动时跟随大腿弯曲。
  a.loft([[646,19,26,0,33*s],[673,36,39,-1,34*s],[697,36.8,40.24,1,34.7*s],
    [714,35.65,39,1.8,35.5*s],[722,34.9,39,2,36*s],[725,32.1,36.6,2.2,36*s]],
    {skin,edge:1.35,ink:0x251b23,color:paint(0x241a24,0x483944)},24,14);
}

// 短靴的鞋楦围绕踝关节，足弓略抬起，前掌与鞋跟贴合地面。
function shoe(a,id,s){
  const ankle='Foot'+id,toe='Toe'+id;
  // 前掌靠近脚尖的一段跟随趾骨轻弯。
  const foot=p=>between(ankle,toe,smooth(20,49,p[2]));
  const dark=0x25191e,sole=0x2a1e24;
  // 鞋头比后跟更宽，脚面上的皮革反光以椭圆形分布。
  function last(t,w,d,y,z,bend){
    const h=cos(t),x=s*(40-1.41*h)+sp(sin(t),.877)*w*(1+.093*h);
    return [x,y+bend*(.92*h+.3*sin(t)**2),z+sp(h,.916)*d];
  }
  const form=[[.02,.03,844,-6,.1],[23,24,845,-6,0],[25.1,26.7,850,-6,.3],
    [25.53,28,859,-6,2],[25.02,34.4,864,-1.5,4.7],[26.5,39.35,871,3.7,7.47],
    [27.9,43.42,879,6,6.07],[27.48,44.41,888,6.67,4.61],[25.4,43.85,895.31,7.32,1.05],
    [20.4,40.77,898,7,.3],[.2,.23,898,7,.3]];
  a.surface(36,27,(u,v)=>last(TAU*u,...curve(form,v)),{skin:foot,edge:3.46,ink:dark,
    color:([x,y,z],n,u,v)=>{
      const gloss=bell(x-s*40+4,13)*bell(y-887.6,5.1)*smooth(32,49,z);
      return blend(rgb(0x33242b),rgb(0x674f4b),.464+.182*n[1]+.12*n[2]-.052*n[0]+.505*gloss-.146*bell(y-861,9));
    }});
  // 平底靴的鞋跟、前掌和底边三段相接。鞋底最后一圈留少量落地余量。
  const bottom=[[894.2,25.41,43,6.4],[896.4,29.55,45.54,6.4],[900.45,27.26,43.87,6.23],
    [903.9,22.3,40.8,6.14],[904.72,16.2,35,6.02],[904.72,.2,.3,4.76]];
  a.surface(37,14,(u,v)=>{
    const [y,w,d,z]=curve(bottom,v),q=last(TAU*u,w,d,min(904.78,y),z,0);
    q[1]-=3.26*bell(q[2]+10,7)*smooth(896,904,q[1]);
    return q;
  },{skin:foot,color:([x,y,z],n)=>blend(rgb(0x1e151c),rgb(0x5e413b),.152+.4*bell(y-899.48,1.82)+.098*n[2])});
  // 靴筒和暗色搭带，搭带两道边线分开成形。
  a.loft([[840,22.43,24.38,-4.8,s*40],[843,27,29,-5.21,s*40],[851.27,27.1,29.32,-5,s*40],
    [859.29,26.1,29.6,-3,s*40],[861.2,24.82,27.5,-3,s*40]],
    {skin:ankle,edge:2.94,ink:dark,color:paint(0x342128,0x59463f)},30,12);
  for(const y of [844.02,859.2]){
    const p=[];
    for(let j=0;j<24;j++){
      const t=TAU*j/24;
      p.push([s*40+27.5*sin(t),y-1.2*cos(t),-3.93+29.84*cos(t)]);
    }
    a.line(p,1.26,sole,ankle,{steps:34,axis:[0,1,0],loop:true});
  }
  // 脚背带扣的铜环绕在黑色压片外，侧边另有一枚较小的扣眼。
  // 皮扣带顺脚背表面弯下，鞋头有一圈低对比度的缝线。
  const strapArc=[[-26,863,8,2,2],[-22,865,25,4.05,2.6],[-15,870,36,4.48,2.47],
    [0,873.9,41.5,5.42,2.12],[16,871,35,4.85,2.5],[23.37,863,22,3.75,2.5],[26,854,7,1.67,1.33]];
  a.sweep(strapArc.map(([x,y,z,r,d])=>[s*40+x,y,z,r,d]),{skin:foot,color:paint(0x2d1e26,0x493337),edge:1.27,ink:dark},11,27);
  const seam=[];
  for(let j=0;j<=22;j++){
    const t=-1.41+2.82*j/22;
    const pt=last(t,28.32,44.7,887.73,6.39,4.6);
    seam.push([...pt,1.08-.52*abs(sin(t))]);
  }
  a.line(seam,.79,0x442e2d,foot,{sides:6,steps:26,axis:[0,1,0]});
  const buckle=[s*38.11,873.86,44.37];
  a.oval(buckle,[10.66,7.41,3.18],{skin:foot,color:0x302229,edge:2.1,ink:dark},18,9);
  const loop=[],strap=[];
  for(let j=0;j<20;j++){
    const k=TAU*j/20;
    loop.push([buckle[0]+9.84*sin(k),buckle[1]+6.15*cos(k),48.33+3.8*cos(k)]);
    strap.push([s*67.36,852+6.85*sin(k),-2+5.55*cos(k)]);
  }
  a.line(loop,1.924,brass,foot,{steps:26,loop:true,sides:8,edge:.871,ink:dark});
  a.line(strap,1.73,brass,ankle,{steps:24,loop:true,sides:7,axis:[1,0,0],edge:.886,ink:dark});
  a.oval([s*39,851.1,25.57],[2.72,3.68,1.6],{skin:ankle,color:brass,edge:.74},12,8);
}

// 臀部与腿部在同一件暗色衬裤内收口，鞋跟归各自的足骨。
function buildSteps(a){
  a.part('Legs','Pelvis');
  a.loft([[617,51,47,-2],[645,64,49,-3],[679,69,44,-3],[705,66,45,-6],[724,59,38,-11],[733.4,49,32,-13],[737.14,39,24,-14],[738.32,23,18,-15],[738.38,.61,.8,-15]],
    {color:paint(0x1f171f,0x483b42)},32,24);
  for(const [id,s] of sides)leg(a,id,s);
  a.part('Shoes');
  for(const [id,s] of sides)shoe(a,id,s);
}

return {buildSteps};
})();

// 封装 motion 部件。
const GG_motion=(()=>{
const {sin,cos,PI,TAU,abs,min,max,hypot,smooth,sub,xyz,paper,U} = GG_atelier;
const {sides} = GG_rig;

// 站姿的角色中心、步幅和座面距地均使用米。一个步行循环内左右各落脚一次。
const walking={seconds:1.08,distance:172*U,steps:2};
const seatLevels={Bench:.4895,Sofa:.599,Floor:0};
const sittingMeshes=['Dress','Embroidery','Lining','Chains','Hair_Flow'];

// 根据前襟、侧边与后摆距膝盖的实际位置折叠。前摆铺在腿上，后摆和马尾顺着坐垫向两侧展开。
function compress(name,[x,y,z],floor){
  if(name==='Hair_Flow'){
    const end=smooth(307,661,y);
    return [x*(1+end*(floor?.16:.119)),y-77.1*end,z+end*(floor?8.5:31.8)];
  }
  if(y<596)return [x,y,z];
  const dy=y-596,front=smooth(20,81,z)*smooth(153,69,abs(x));
  const spread=smooth(604,803,y),lap=smooth(599,680,y),fall=smooth(105,151,z);
  const high=front*(floor?44:17)*lap;
  const bend=front*(floor?19:43)*fall;
  return [
    x*(1+(floor?.232:.129)*spread),
    596+dy*(floor?.494:.496)-high+bend+3.6*spread*front+4.14*smooth(782,855,y),
    z*(1+(floor?.127:.014)*spread)+front*(floor?29:26.5)*lap
  ];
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

// 眨眼用较快的合眼和稍慢的睁眼，完全睁开时返回定稿中的半睁眼。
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
function clip(T,model,name,duration,kind,level=0) {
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
  // 对所有相关网格同时写入形态键，保证裙边、刺绣、腰链和衬裙贴合。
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
    // 两条长辫先从发圈处启动，再依次带动中段和发尾，保留落座后的安全余量。
    if(!breathOnly){
      for(const [id,s] of sides){
        const drift=wave+.26*s;
        const depth=(swayOnly?1.67:walk?1.14:1)*(1-.4*go);
        turn('Hair'+id,depth*(-.022*cos(drift-.43)-.033*lead),.013*sin(drift),depth*(.009*sin(drift)+s*.012*sin(drift-.72)));
        turn('HairMid'+id,-.026*depth*cos(drift-.77),.024*sin(drift-.61),depth*s*.029*sin(drift-.65));
        turn('HairTip'+id,-.041*depth*cos(drift-1.15),.03*s*cos(drift-.9),depth*(s*.045*sin(drift-.96)+.013*sin(2*drift)));
        turn('SideLock'+id,.017*sin(wave-.7),0,.014*sin(drift-.24));
        turn('Ear'+id,.004*cos(wave+s),.023*s*sin(drift-.5),s*.012*sin(wave-.12));
        turn('Bow'+id,.024*sin(drift-.44),.012*sin(drift),s*.015*cos(wave-.3));
        turn('Wing'+id,.031*sin(drift-.77),s*.018*sin(drift-.45),s*.021*cos(drift-.15));
      }
      turn('Sprout',.057*sin(wave-.38),0,.067*sin(wave-.58));
      turn('Fringe',-.012*sin(wave-.59)-.013*lead,0,.007*sin(wave-1.12));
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
    for(const [id,s] of sides){
      // 吊坠和裙摆有少量相位差，手臂前伸时不跟手摆动。
      turn('Pendant'+id,.033*sin(wave-.22),.035*sin(wave-.6),s*(walk?.097:.044)*sin(wave-.51));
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
  const clips=[
    ['Idle',6.4,'idle'],['Blink',.65,'blink'],['Breathe',3.2,'breath'],['HairSway',3.6,'sway'],['Walk',walking.seconds,'walk'],
    ['SitBench',1.48,'seat',seatLevels.Bench],['BenchIdle',3.2,'seatHold',seatLevels.Bench],
    ['SitSofa',1.58,'seat',seatLevels.Sofa],['SofaIdle',3.2,'seatHold',seatLevels.Sofa],
    ['SitFloor',1.32,'floor'],['FloorIdle',3.2,'floorHold']
  ];
  model.animations=clips.map(args=>clip(T,model,...args));
  // 交付原点和朝向约定，避免宿主重复缩放或将角色放到坐垫下方。
  model.userData={unit:'m',height:1.26,forward:'+Z',up:'+Y',pivot:'feet',walking,seatLevels,seatTravel:426*U};
}

return {buildMotion,seatLevels,walking};
})();

// 封装 grok 部件。
const GG_grok=(()=>{
const {buildHeadwear} = GG_regalia;
const {buildHair} = GG_hair;
const {buildOutfit} = GG_gown;
const {buildSteps} = GG_boots;
const {buildMotion} = GG_motion;
const {Atelier} = GG_atelier;
const {setSkinTone} = GG_skin;
const {rig,headSize} = GG_rig;
const {buildFace,addBlink} = GG_face;

// 由宿主传入 Three.js 实例，在同一份骨架上装配面部、双马尾、珠宝、礼裙和短靴。
function createGrokGirl(T,options={}) {
  const detail=options.detail??1;
  if(!Number.isFinite(detail)||detail<.42||detail>1.5)throw RangeError('模型精度范围为 0.42 至 1.5');
  const a=new Atelier(T,detail);
  a.ink=0x302329;
  rig(a);
  a.shape(headSize);
  buildFace(a);
  buildHair(a);
  buildHeadwear(a);
  a.shape();
  buildOutfit(a);
  buildSteps(a);
  const model=a.finish(options.ambient!==false);
  addBlink(T,model);
  buildMotion(T,model);
  setSkinTone(model,options.skinTone);
  return model;
}

return {createGrokGirl};
})();

// 封装 controller 部件。
const GG_controller=(()=>{
const {createGrokGirl} = GG_grok;
const {setSkinTone} = GG_skin;
const {walking,seatLevels} = GG_motion;

// 每个行为可以由多个标准剪辑组成，落座结束后只循环保持姿态的部分。
const actions={
  Stand:[],Idle:['Idle'],Walk:['Walk'],Bench:['SitBench','BenchIdle'],
  Sofa:['SitSofa','SofaIdle'],Floor:['SitFloor','FloorIdle'],
  Blink:['Blink'],Breathe:['Breathe'],HairSway:['HairSway']
};

// 给 Three.js 场景复用的控制器。时间只由宿主传入，隐藏或暂停时不消耗帧。
function createActor(T,{detail=.52,model=null,height=1.26,skinTone=null}={}) {
  model??=createGrokGirl(T,{detail});
  if(skinTone)setSkinTone(model,skinTone);
  const container=new T.Group();container.name='GrokGirlActor';
  container.add(model);container.scale.setScalar(height/1.26);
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
export const {createActor,actions}=GG_controller;
export const {walking,seatLevels}=GG_motion;
export const {skinPalette,setSkinTone}=GG_skin;
export const {createGrokGirl}=GG_grok;
