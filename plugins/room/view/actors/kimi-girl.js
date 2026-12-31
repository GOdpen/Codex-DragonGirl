// Kimi 娘 · 小屋用独立模块。由 source/build-room.mjs 按依赖顺序生成。

// 封装 shade 部件。
const KG_shade=(()=>{
// 只在创建网格时计算柔和的接触阴影。导出 GLB 后仍保留衣领、发束与皮肤之间的明暗关系。
const W=151,H=195,D=137,STEP=5;
const origin=[72,6,73],ratio=700/STEP;
const skip=new Set(['Eyes','Embroidery','Cape_Stars','Golden_Notes','Prism','K_Badge']);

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
    const factor=({Face:.44,Hair_Crown:.27,Hair_Flow:.61,Maid_Bonnet:.25,Bonnet_Band:.27,Crescent_Bow:.19,Pendant:.15,Shoes:.38,Bodice:.29,Cape:.31,Hair_Locks:.36})[piece.name]??.49;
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
const KG_skin=(()=>{
// 色卡是面部基准色。腮红、眉色、手与腿各自保留原有的明暗差和线稿。
const skinPalette=[
  {name:'原画',hex:'#ffe2d8'},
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
const KG_atelier=(()=>{
const {shade} = KG_shade;

// 坐标以用户的 1670 × 942 设定稿为准，横轴原点在正面中央，纵轴向下，深度朝前。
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
    this.T=T;this.detail=detail;this.root=new T.Group();this.root.name='KimiGirl';
    this.bones=[];this.joints={};this.anchor={};this.pieces=[];this.lookup=new Map();
    this.ink=0x332944;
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
  // 在三维曲线路径上放样，用双半径控制长发、手臂、发饰和鞋带的厚度。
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
    mat.name='Pearl_Ink';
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
const KG_rig=(()=>{
const {TAU,sin,cos,smooth} = KG_atelier;

// 名称中的 L、R 均相对于角色本身。鞋尖轻微内收，足踝轴落在腿的正下方。
const sides=[['L',1],['R',-1]];
const legAxis=s=>-s*1.4;
// 膝盖和里衬使用同一段曲线，保证弯腿时裤脚始终跟随胫骨。
function kneeBend(y){return smooth(725,788,y);}

// 与同系列的头颈、躯干和四肢接口共用米制骨架，发链、头巾及披肩使用独立控制点。
function rig(a) {
  a.joint('Root',null,[0,905,0]);
  a.joint('Pelvis','Root',[0,674,-3]);
  a.joint('Spine','Pelvis',[0,613,0]);
  a.joint('Chest','Spine',[0,544,2]);
  a.joint('Neck','Chest',[0,493,1]);
  a.joint('Head','Neck',[0,450,-2]);
  a.joint('Headband','Head',[0,139,-4]);
  a.joint('Fringe','Head',[5,168,117]);
  a.joint('HairBow','Head',[142,276,111]);
  a.joint('Chain','HairBow',[158,294,115]);
  a.joint('ChimeTip','Chain',[179,342,76]);
  a.joint('CollarBow','Chest',[0,510,71]);
  // 腰围不受扭转影响，十二个裙片各自调节步态里的摆幅。
  for(let i=0;i<12;i++){
    const t=i*TAU/12;
    a.joint('Skirt'+i,'Pelvis',[59*sin(t),622,54*cos(t)]);
  }
  // 卷发细分为四段，披肩从肩线向下自然张开，肘部在灯笼袖中转动。
  for(const [id,s] of sides){
    a.joint('SideLock'+id,'Head',[s*138,281,70]);
    a.joint('Hair'+id,'Head',[s*136,402,-70]);
    a.joint('HairMid'+id,'Hair'+id,[s*147,523,-99]);
    a.joint('HairTip'+id,'HairMid'+id,[s*174,628,-111]);
    a.joint('Curl'+id,'HairTip'+id,[s*201,699,-117]);
    a.joint('Cape'+id,'Chest',[s*65,504,0]);
    a.joint('Arm'+id,'Chest',[s*72,529,0]);
    a.joint('Elbow'+id,'Arm'+id,[s*105,601,-5]);
    a.joint('Hand'+id,'Elbow'+id,[s*144,669,2]);
    a.joint('Thigh'+id,'Pelvis',[s*48+legAxis(s),690,-1]);
    a.joint('Shin'+id,'Thigh'+id,[s*51+legAxis(s),784,2]);
    a.joint('Foot'+id,'Shin'+id,[s*53+legAxis(s),862,-6]);
    a.joint('Toe'+id,'Foot'+id,[s*53+legAxis(s)-s*5.1,887,29]);
  }
}

return {kneeBend,legAxis,rig,sides};
})();

// 封装 face 部件。
const KG_face=(()=>{
const {sin,cos,PI,TAU,abs,max,min,sqrt,pow,blend,rgb,bell,section,mix,smooth,curve,sub,xyz,paper} = KG_atelier;
const {sides} = KG_rig;

// 按正面量横向半径，按左视图量前后深度。脸下半部保留微鼓的面颊和圆下巴。
const jaw=[
  [148,.4,2,1],[178,95,85,-94],[232,151,132,-152],[282,169,146,-163],
  [318,168,142,-157],[339,166,144,-149],[352,163,151,-145],[363,161,164,-139],
  [380,161,167,-132],[398,160,165,-123],[408,159,162,-116],[420,154,157,-109],[437,144,143,-86],
  [450,129,125,-64],[456,116,110,-53],[465,85,86,-33],[472,46,70,1],[475.5,.4,49,48.5]
];

// 让眼窝处的曲率更平缓，鼻尖过渡到稍鼓的脸蛋，两侧视角都保留眼睛。
function faceDepth(x,y) {
  const [,w,f,b]=section(jaw,y);
  const t=min(.999999,abs(x)/w),s=sqrt(1-t*t);
  const base=(f+b)/2+(f-b)/2*s;
  const orbital=124.5-.398*(abs(x)-40)-.00082*pow(abs(x)-69,2)+.012*(y-344);
  const influence=smooth(0,61,abs(x))*smooth(.997,.797,t)*smooth(247,304,y)*smooth(446,393,y);
  return mix(base,orbital,influence);
}

// 面部皮肤的额头压暗、自然红晕和耳侧反光烘入顶点色，夜景也能保留表情。
function faceColor([x,y,z],n){
  // 取原画面中与下巴的暖白底色，避免几何法线在脸中央形成横向阴影。
  const rim=smooth(427,485,y)*.23+smooth(100,173,abs(x))*.245;
  let c=blend(rgb(0xffe2d8),rgb(0xf7cfc9),rim);
  c=blend(c,rgb(0xf4cabb),.095*bell(y-296,28));
  const blush=x<0?bell(x+113,42)*bell(y-411,27):bell(x-115,43)*bell(y-399,26);
  c=blend(c,rgb(0xff968e),.348*blush);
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
  a.surface(102,67,(u,v)=>{
    const y=148+327.5*(1-cos(PI*v))*.5, [,w,f,b]=section(jaw,y);
    const t=u*TAU,x=w*sin(t),h=cos(t);
    const z=h>=0?faceDepth(x,y):(f+b)/2+(f-b)/2*h;
    return [x,y,z];
  },{color:faceColor,tone:1,
    // 在眼窝深处逐渐收薄描边壳，避免斜视时从眼皮内侧透出竖向暗线。下巴与侧脸的轮廓保留原笔宽。
    edge:([x,y,z])=>4.12-5.1*smooth(92,112,z)*smooth(304,337,y)*smooth(437,409,y)*smooth(1.5,11,abs(x))*smooth(92,68,abs(x)),
    ink:0x49333a});
  // 保留原稿中一边浅、一边偏桃色的眉梢，裸露长度由刘海决定。
  eyelid(a,-1,[[52,290,.4],[56,290.3,2.8],[79,293.7,3.3],[94,297,.3]],0xdaaba7,2);
  eyelid(a,1,[[55,294,.25],[59,294.2,3.52],[70,296,3.86],[80,299.1,2.73],[83,300,.2]],0xe5948a,2);
  // 保留定稿中只在右脸明显的两道短腮红。
  irisDisc(a,-1,123.5,410,3.94,9.97,0xf9ad9e,1.8,-.375,14,3);
  irisDisc(a,-1,104.5,412.4,3.74,9.3,0xf6b3a7,1.8,-.286,14,3);
  irisDisc(a,1,115,402,1.15,4.9,0xf8bfb7,1.2,.22,12,2);
  a.part('Eyes');
  // 两眼各自的轮廓沿画稿上的转折点排布。控制点横轴从鼻梁中线向外，纵轴朝下。
  for(const [id,s] of sides){
    const right=s>0;
    const outline=right?
      [[49,316],[44,326],[42.6,340],[44.6,351],[50,363],[57.4,372.6],[68,380],[82,385],[97,386],[112,383.4],[122.2,376.4],[128.4,364.6],[129.5,350],[126.3,338.4],[116,330],[92,322],[67,317]]:
      [[48,318],[41,327],[35.85,339],[34,352],[36.5,365],[43,376],[52,385],[65.5,392.6],[80.1,395.85],[97,395.6],[111.6,390.8],[120.6,381.5],[124.6,368.7],[123,355],[116,343],[102,333],[80,326],[62,321]];
    const cx=right?86.5:79,cy=right?352:360;
    // 同一个闭合轮廓控制外圈、虹膜和眼底的暗部。虹膜下边微微向上收，留出加宽的下眼线。
    function iris(scaleX,scaleY,raise,tint,layer){
      a.surface(60,11,(u,v)=>{
        const [wide,high]=curve(outline,u,true);
        const t=.002+.998*v;
        const x=s*(cx+(wide-cx)*t*scaleX),y=cy+(high-cy)*t*scaleY+raise;
        return [x,y,faceDepth(x,y)+layer];
      },{reverse:s<0,color:tint});
    }
    iris(1,1,0,(p,n,u,v)=>blend(rgb(0x554e78),rgb(0x312845),.84*smooth(.928,1,v)),2.38);
    // 虹膜上缘保留靛蓝，眼底透出一点冰蓝色，颜色不会随镜头变化。
    iris(.825,.827,.15,([x,y],n,u,v)=>{
      const l=abs(x)-cx,h=y-cy-.16*l;
      const base=blend(rgb(0x464072),rgb(0x90a6db),.069+.862*smooth(-29,30,h));
      return blend(base,rgb(0x535188),.094*smooth(.68,1,v)+.071*bell(l-24,18));
    },3.86);
    // 高光相对于瞳心有明显偏移，彩色反光落在虹膜下部。
    const warm=(p,n,u,v)=>blend(rgb(0xfffdf8),rgb(0xf1efff),.28+.45*v);
    const pale=(p,n,u,v)=>blend(rgb(0xe3f1ff),rgb(0xbbd8f7),.29+.44*v);
    if(right){
      irisDisc(a,s,70.8,332.4,18.95,12.82,warm,5,.21,36,7);
      irisDisc(a,s,87.1,374.18,13.67,7.28,pale,5,.11,32,6);
    }else{
      irisDisc(a,s,85.8,341.05,18.93,13.44,warm,5,.188,36,7);
      irisDisc(a,s,78.2,381.25,17.7,9.34,pale,5,.149,32,6);
    }
    const lashes=right?
      [[40,313.5,.4],[42.5,313.5,5.25],[49,314,7],[65,316,7.64],[84,320,7.9],[107,326,7.8],[126,333,7.15],[139,338,5.1],[143,340,.3]]:
      [[35.1,316.5,.33],[38.2,316.75,5.57],[47,317.6,8.1],[68,320.7,8.64],[90,326.4,8.06],[110,333.1,8.03],[124,338.4,7.41],[137,343,5.37],[141,345,.25]];
    eyelid(a,s,lashes,(p,n,u,v)=>blend(rgb(0x191624),rgb(0x433950),.366+.21*n[1]-.128*v),6.94);
  }
}

// 在同一张脸上构造闭眼形态。顶点沿脸颊曲率滑动，不把睫毛简单压平到空中。
function addBlink(T,root) {
  const mesh=root.getObjectByName('Eyes'),g=mesh.geometry,at=g.getAttribute('position'),delta=[];
  for(let i=0;i<at.count;i++){
    const pos=[at.getX(i),at.getY(i),at.getZ(i)];
    const [x,y,z]=paper(pos),lift=z-faceDepth(x,y);
    const l=abs(x),s=x>0?1:-1,mid=s>0?356:362;
    const crease=mid+5.6*cos((l-85)*.031)+.062*(l-85);
    const isLash=lift>5.16;
    const rest=(s>0?314:318)+.027*pow(max(0,l-36),1.49);
    // 让高光、瞳孔与外圈在合眼过程中始终遵守原始深度顺序。合眼时它们藏在睫毛的宽度内。
    const ey=isLash?crease+.58*(y-rest):crease+.0018*(y-mid);
    const ez=faceDepth(x,ey)+lift+(isLash?.85:0);
    delta.push(...sub(xyz([x,ey,ez]),pos));
  }
  const d=new T.Float32BufferAttribute(delta,3);d.name='Blink';
  g.morphTargetsRelative=true;g.morphAttributes.position=[d];
  mesh.updateMorphTargets();
}

return {addBlink,buildFace,faceDepth};
})();

// 封装 motif 部件。
const KG_motif=(()=>{
const {sin,cos,PI,TAU,pow,max,abs,smooth,paint,blend,rgb,curve,mix,U} = KG_atelier;

// 奶油色与靛蓝色沿用同系列的暖阴影和微紫墨边，金线只在朝光面提亮。
const ink=0x251d35, piping=0x453047, gold=0xffce78;
const metal=paint(0xb06939,0xffe3a2,.10);
const cream=paint(0xc4a09e,0xfffaf1,.08);

// 在小配件自己的局部坐标中建模，随后一次性转动实体、描边和法线。
// 这样正面的字母与斜戴的发夹不会在侧面退化成一条线。
function mount(a,origin,theta,build){
  const first=a.pieces.length;
  build();
  const c=cos(theta),s=sin(theta);
  for(const mesh of a.pieces.slice(first)){
    const {p,n}=mesh;
    for(let j=0;j<p.length;j+=3){
      const x=p[j],z=p[j+2],dx=n[j],dz=n[j+2];
      p[j]=origin[0]*U+c*x+s*z;
      p[j+1]-=origin[1]*U;
      p[j+2]=origin[2]*U-s*x+c*z;
      n[j]=c*dx+s*dz;
      n[j+2]=-s*dx+c*dz;
    }
  }
}

// K 字由圆头的竖笔、挑笔和斜脚组成。金属外沿在天鹅绒前保留一线深色。
function monogram(a,[x,y,z],k,skin){
  const lines=[[[-7,-12],[-7,0],[-7,12]],[[7.5,-12],[-.5,-4],[-7,2.1]],[[-2,-3.2],[2,3.1],[8.1,12]]];
  for(const [i,path] of lines.entries()){
    const route=path.map(([h,v])=>[x+k*h*(k>1?1.29:1.048),y+k*v,z+i*.29*k,2.57*k,2.36*k]);
    a.sweep(route,{skin,color:metal,edge:1.34*k,ink:0x392239},12,9);
    for(const pt of [route[0],route.at(-1)]){
      a.oval(pt,[2.68*k,2.68*k,2.39*k],{skin,color:metal,edge:1.16*k,ink:0x492c36},10,7);
    }
  }
}

// 蝴蝶结每个耳片独立放样，从小结到最外侧渐宽，在折返处向内压一道丝绒暗褶。
function bow(a,center,wide,h,skin,tails=false){
  const [x,y,z]=center;
  const shadow=rgb(0x201d40),silk=rgb(0x555181);
  for(const side of [-1,1]){
    const lobe=[[.04,.01,.27,5],[.23,.02,.51,9],[.58,.015,.79,13],[.81,0,.89,11],[.955,-.05,.74,7],[1,-.07,.22,3],[.987,-.04,.02,.11]];
    // 绉纹合入明暗与厚度，边缘的小高光保持缎面质感。
    a.surface(30,25,(u,v)=>{
      const [t,drop,spread,depth]=curve(lobe,v),q=u*TAU,f=sin(q);
      const pinch=(.39-.22*v)*cos(2.15*PI*f+.43)*sin(v*PI);
      return [x+side*(wide*t+1.33*f),y+(drop+f*spread)*h,z+cos(q)*depth*(1+pinch)-4*t*t];
    },{reverse:side>0,edge:2.97,ink,skin,color:(p,n,u,v)=>{
      const f=sin(TAU*u);
      return blend(shadow,silk,.54+.23*n[1]+.13*n[2]-.26*cos(f*PI*1.8)*sin(PI*v)-.39*smooth(.53,.08,v));
    }});
    if(tails){
      const path=[[5,4,0,1],[11,13,-3,8],[15,24,-9,11],[21,34,-8,11],[22,36,-7,9],[23,38,-6,.24]];
      a.sweep(path.map(([px,py,pz,r])=>[x+px*side,y+py,z+pz,r,3.5]),{skin,color:paint(0x1e1937,0x4c4872,.04),edge:2.16,ink},14,23);
    }
  }
  a.oval([x,y,z+6],[wide*.238,h*.64,9.6],{color:paint(0x191633,0x464167,.09),skin,edge:2.4,ink},23,16);
}

// 弯月的两端收尖，内凹的月牙边沿同一条曲线回旋，首尾没有直线封片。
function crescent(a,place,r,color,skin,stroke=0){
  const route=[];
  for(let i=0;i<=24;i++){
    const u=i/24,q=PI*(.02+1.48*u),w=pow(max(.003,sin(PI*u)),.93);
    const p=place(-sin(q)*r*(.973-.21*w),-cos(q)*r*(.973-.21*w));
    route.push([...p,.115+r*.297*w,.095+r*.225*w]);
  }
  a.sweep(route,{skin,color,ink:piping,edge:stroke?((p,n,u,v)=>stroke*smooth(0,.11,v)*smooth(1,.91,v)):0},15,34);
}

// 四芒星是一圈向内收的弧边，尖端保持轻微圆钝。
function sparkle(a,place,size,skin){
  a.surface(32,5,(u,v)=>{
    const q=TAU*u,k=.004+.996*v,r=size*k/(1+1.57*pow(abs(sin(q*2)),.93));
    return place(r*sin(q),-r*cos(q),.63*(1-v));
  },{reverse:true,skin,color:(p,n,u,v)=>blend(rgb(0xffc066),rgb(0xffefaf),.68-.25*cos(2*TAU*u)+.17*(1-v))});
}

// 大音符用实体圆头和粗金属包边，小音符则随披肩和裙摆的曲面放样。
function notes(a,place,skin,kind='pair',k=1,pendant=false){
  const pair=kind==='pair',filled=pendant?metal:0xffd481,edge=pendant?2.26:0;
  // 曲线两端分别落在符头与符梁中间，避免出现悬空的接头。
  function trace(points,r,off=0){
    const pts=points.map(([x,y])=>[...place(x*k,y*k,off),r*k]);
    a.sweep(pts,{color:filled,skin,edge,ink:0x563143},pendant?12:7,Math.max(7,points.length*3));
  }
  // 符头为倾斜椭圆，按照面料的经纬坐标贴合曲面。
  function dot(x,y){
    a.surface(pendant?22:12,pendant?12:7,(u,v)=>{
      const angle=u*TAU,b=.004+v*(PI-.008),l=sin(angle)*sin(b)*5,h=cos(angle)*sin(b)*3.61;
      return place(k*(x+l+.25*h),k*(y-.27*l+h),(.06+(pendant?3.3:1.11)*cos(b))*k);
    },{reverse:false,color:filled,edge,ink:0x512b3e,skin});
  }
  if(pair){
    trace([[-6,7],[-6,-2],[-6,-10]],pendant?1.86:1.1);
    trace([[8,5.3],[8,-3],[8,-12]],pendant?1.86:1.1);
    trace([[-6,-10],[1,-11],[8,-12]],pendant?2.29:1.65,.28);
    dot(-9.39,7);dot(4.59,5.3);
  }else{
    trace([[.24,6],[.4,-2],[.53,-11]],1.04);
    trace([[.5,-10.71],[3.82,-7.78],[5.31,-4.7],[5,-2.23]],1.21);
    dot(-2.9,6.84);
  }
}

return {bow,cream,crescent,gold,ink,metal,monogram,mount,notes,piping,sparkle};
})();

// 封装 crown 部件。
const KG_crown=(()=>{
const {add,sub,mul,unit,cross,TAU,PI,sin,cos,abs,max,sqrt,pow,mix,curve,blend,rgb,smooth,bell,paint,section} = KG_atelier;
const {ink,piping,metal,monogram,mount,bow,crescent,notes} = KG_motif;

// 头巾在头顶有一片最大的中心褶，从左右端点向中心严格镜像。
// 按相等的弧段采样每个波峰，中心片比两旁更宽。外轮廓两侧由同一根曲线镜像。
const edging=[
 [0,24],[19,26],[35,32],[48,42],[54,57],[62,56],[73,52],[84,51],
 [95,54],[105,59],[114,68],[120,78],[122,93],[136,96],[148,101],[157,109],
 [165,118],[171,129],[174,138],[173,147],[170,157],[178,161],[187,165],[193,174],
 [198,185],[200,195],[199,206],[196,212],[190,218],[194,225],[196,231],[196,237],
 [194,243],[190,250],[183,254],[176,257],[172,260]
];
// 顶部镜像处理切线，让最高一片的正中央与拱顶同轴。
function petal(t){
  const f=abs(t),side=t<0?-1:1;
  const b=sin(.326*t)*173-18*side*smooth(2.77,4.5,f),c=108+183*(1-cos(.326*t)),z=-4+53*smooth(.67,4.26,f);
  const [x,y]=curve(edging,f/4.5),fold=pow(.5-.5*cos(TAU*t),3.6);
  return [side*x,y,b,c,z,fold];
}

// 发带有连续的内衬和外缘，紧贴发顶，末端收在两侧发束里。
function headband(a){
  a.part('Bonnet_Band','Headband');
  // 宽发箍沿头颅弧面弯曲，滚边位于褶布前后两侧。
  for(const front of [-1,1]){
    const pts=[],inset=[];
    for(let j=0;j<=88;j++){
      const t=(j/88-.5)*8.8,[,,x,y,z]=petal(t);
      const f=smooth(4.41,3.46,abs(t));
      const depth=z+front*(51.34-19.2*smooth(1.23,4.31,abs(t)));
      // 后侧滚边沿枕骨略放宽，与蓬松的发帽在两边等高处咬合。
      const xBand=front>0?x:x*(1+.104*smooth(.8,2.63,abs(t)));
      pts.push([xBand,y,depth,8.01*f+.21,5.72*f+.16]);
      inset.push([xBand*.961,y+3,depth-front*13,10*f+.13,17*f+.29]);
    }
    a.sweep(pts,{edge:2.51,ink:0x463145,axis:[0,0,1],
      color:(p,n,u,v)=>blend(rgb(0xb697a1),rgb(0xfffaf1),.796+.162*n[1]+.08*abs(n[2])+.05*cos(v*TAU))},24,119);
    a.sweep(inset,{axis:[0,0,1],color:paint(0xb8969b,0xfff5e7,.03)},17,83);
    for(const row of [-1,1]){
      const rim=[];
      for(let j=0;j<pts.length;j++){
        const [x,y,z,w]=pts[j],k=.326*(j/88-.5)*8.8,r=row*w*.856;
        rim.push([x-r*sin(k),y+r*cos(k),z+front*4.16,1.97*w/8+.14]);
      }
      a.line(rim,2.03,0x4e394c,'Headband',{steps:90,sides:7});
    }
  }
  a.part('Maid_Bonnet','Headband');
  // 用闭合截面将褶布从缝边翻向顶端，再向后收回。前后两面均有真实厚度。
  function shape(t,u){
    const [x,y,b,c,z,fold]=petal(t),q=TAU*u;
    const phase=.5+.5*sin(q),f=phase;
    const outward=cos(q);
    const pull=pow(.5+.5*cos(TAU*t),3.9)*bell(f-.53,.25);
    const end=smooth(4.56,3.84,abs(t)),r=(47+12*cos(t*.51))*end;
    const depth=outward*(r*(.913-.16*f)-end*(fold*5+pull*2.32));
    const wrap=depth*depth*.00265;
    return [mix(b*.974,x,f)*(1-.000016*depth*depth),mix(c+5.73,y,f)+wrap,z+depth-1.9*f];
  }
  // 每一褶正反两面都保留偏粉的暖灰折痕，峰顶只加少量米白高光。
  function fabric(p,n,u,v){
    const t=9*(v-.5),k=.5+.5*sin(u*TAU);
    const valley=pow(.5-.5*cos(TAU*t),4.1),tuck=pow(.5+.5*cos(TAU*t),3.6)*bell(k-.52,.192);
    const tint=.88+.088*n[1]+.046*abs(n[2])-.054*n[0]-.295*valley-.36*tuck-.27*smooth(.46,.01,k);
    return blend(rgb(0xc08987),rgb(0xfff8f4),tint);
  }
  a.surface(56,216,(u,v)=>shape(9*(v-.5),u),{edge:4.02,ink:0x3b2b41,color:fabric});
  // 细压褶绕到布面背后，转到侧面仍是一片完整的扇贝边。
  for(const side of [-1,1])for(const j of [.5,1.5,2.5,3.5]){
    const line=[];
    for(let i=0;i<=29;i++){
      const v=i/29,u=.024+.452*v,p=shape(j*side,u);
      const k=side*(.26+.36*j);
      line.push([p[0]+.51*sin(k),p[1]-.59*cos(k),p[2],.12+1.78*pow(sin(PI*v),.69)]);
    }
    a.line(line,1.4,0xb88e94,'Headband',{axis:[1,0,0],sides:7,steps:36});
  }
  // 每一道外缘缺口向窄带延伸一条压褶，在收口处逐渐消失。
  for(const side of [-1,1])for(const front of [-1,1]){
    for(const j of [.5,1.5,2.5,3.5]){
      const seam=[];
      for(let i=0;i<=16;i++){
        const v=i/16,f=.103+v*.874,q=Math.asin(2*f-1);
        const p=shape(side*(j-.017*sin(PI*v)),front>0?q/TAU:(PI-q)/TAU);
        seam.push([p[0],p[1],p[2]+front*1.09,.24+1.86*pow(sin(PI*v),.41)]);
      }
      a.line(seam,1.62,0xb89096,'Headband',{steps:22,sides:7});
    }
  }
}

// 镶银三棱镜采用三个硬边三角面，光带沿发夹方向向后弯曲。
function prism(a){
  a.part('Prism','HairBow');
  const frame=[[-24,-24,14],[-2,-61,14],[22,-24,14]];
  const center=[-1,-36,21];
  for(let i=0;i<3;i++){
    const left=frame[i],right=frame[(i+1)%3];
    // 镜片的三个方向各自保留高光，前后面用深银灰的厚边连接。
    a.surface(10,5,(u,v)=>blend(blend(left,right,u),center,.998*v),{
      color:[0x494556,0x6c6977,0x373445][i],wrap:false});
    a.surface(7,5,(u,v)=>blend(blend(left,right,u),[-1,-36,-6],.999*v),{
      color:0x44384b,wrap:false,reverse:true});
    a.line([left,right],2.7,0xfff7dc,'HairBow',{steps:10,sides:10,edge:1.76,ink:0x342939});
    a.oval(left,[2.72,2.72,2.72],{color:0xfff5dc,edge:1.56,ink:0x352840},10,7);
  }
  // 六色棱镜带是弯曲且可从背面看到的独立缎带，不使用透贴。
  const rainbow=[0xff8693,0xffc681,0xffed98,0x83dfc2,0x8dbce9,0xc28edd];
  for(let i=0;i<rainbow.length;i++){
    a.surface(12,16,(u,v)=>{
      const t=TAU*u,k=(i-2.5)*3.19;
      return [8+79*v,-35+7.3*v+11*v*v+k+1.68*sin(t),12+7*v-13*v*v+1.63*cos(t)];
    },{color:rainbow[i],reverse:true});
  }
}

// 头饰随额侧的发束倾斜，月牙、绸结、链环和双音符分别保留厚度与关节。
function ornament(a){
  mount(a,[142,276,111],.817,()=>{
    a.part('Crescent_Bow','HairBow');
    a.oval([8,2,-17],[35,17,14],{color:0x29243f,skin:'HairBow',edge:1.65,ink},22,15);
    bow(a,[0,6,0],69,25.1,'HairBow');
    crescent(a,(x,y)=>[x-50,-43+y,1],31,paint(0x9a858e,0xfffbef,.06),'HairBow',3.05);
    monogram(a,[-7,2,18],1.09,'HairBow');
    prism(a);
  });
  a.part('Pendant','Chain');
  // 以吊链的真实切线建立小环坐标，隔一环转九十度，垂坠时各环始终互相穿扣。
  const top=[158,294,115],bottom=[179,342,76];
  const axis=unit(sub(bottom,top)),wide=unit(cross(axis,[0,0,1])),other=unit(cross(axis,wide));
  const links=6;
  for(let i=0;i<links;i++){
    const link=[],c=blend(top,bottom,(i+.5)/links);
    const k=i%2?.16:1.7,side=add(mul(wide,cos(k)),mul(other,sin(k)));
    for(let j=0;j<20;j++){
      const t=j*TAU/20;
      link.push(add(c,add(mul(axis,7.88*cos(t)),mul(side,4.55*sin(t)))));
    }
    a.line(link,1.61,metal,'Chain',{axis:unit(cross(axis,side)),loop:true,steps:22,sides:8,edge:.96,ink:0x4a2b30});
  }
  a.oval(top,[3.97,4.66,4.11],{color:metal,edge:1.41,ink:piping},15,10);
  a.oval(bottom,[3.32,3.78,3.37],{color:metal,edge:1.16,ink:piping},13,10);
  mount(a,[179,357,76],0.818,()=>{
    a.part('Golden_Notes','ChimeTip');
    notes(a,(x,y,z)=>[x,y,z],'ChimeTip','pair',1.45,true);
  });
}

// 发箍和配件共用头部旋转，摆动只作用在各自的小关节上。
function buildHeadwear(a){
  headband(a);
  ornament(a);
}

return {buildHeadwear};
})();

// 封装 hair 部件。
const KG_hair=(()=>{
const {TAU,PI,abs,sin,cos,min,max,pow,mix,blend,rgb,section,curve,smooth,bell,paint,between,along,add,unit,sub,mul,cross} = KG_atelier;
const {sides} = KG_rig;
const {faceDepth} = KG_face;

// 头顶的横截面依次为高度、画面左半径、前后深度和画面右半径。头发的分量略向左偏。
const volume=[
 [112,.16,-8,-8.5,.15],[116,68,37,-54,48],[126,95,65,-98,71],[142,120,92,-132,90],
 [172,149,128,-159,112],[204,176,152,-178,136],[228,192,168,-192,156],
 [275,204,180,-206,178],[319,213,177,-212,187],[370,215,169,-212,188],
 [430,209,145,-210,191],[510,192,137,-209,181],[560,186,129,-202,180]
];
// 以弧线参数、距面部中线的宽度和高度定位每一绺刘海。中间为齐刘海，两侧从发缝自然翻落。
const fringeLeft=[
  [0,0,312.86],[.123,26,312.3],[.241,51,313.3],[.307,68,313.2],
  [.345,75,309],[.377,80,297],[.403,81.7,279],[.425,82.75,253],[.438,83.7,240],
  [.466,85.5,258],[.51,94,275],[.598,107,293],[.666,117,309],[.74,126,324],
  [.794,132,339],[.918,155,361],[1.10,180,388]
];
const fringeRight=[
  [0,0,312.7],[.11,23,312.4],[.193,41,312.4],[.226,49,313.1],
  [.264,52,305],[.297,54.6,267],[.328,58,235],[.355,63,253],
  [.437,73,267],[.512,86,284],[.608,101,302],[.668,113,311],
  [.747,126,323],[.8,132,338],[.94,150,363],[1.10,171,388]
];
// 校正分缝处密集的转折点，保证由里向外的方位单调，避免背面壳透出黑线。
for(const [keys,sign] of [[fringeLeft,-1],[fringeRight,1]]){
  let last=-1;
  for(const item of keys){
    const [,r,,,narrow]=section(volume,item[2]);
    const side=mix(r,narrow,smooth(-.23,.42,sign*sin(item[0])));
    last=max(last+.012,item[1]/side);
    item.push(last);
  }
}
const backLine=[[1.10,388],[1.46,442],[1.78,461],[2.23,482],[2.62,468],[2.96,437],[PI,426]];

// 头发外层颜色按高度和光向分布，暗部带灰紫色，发尾保持通透。
function pearl(p,n,wave=0) {
  const [x,y,z]=p;
  const t=.513+.194*n[1]-.071*n[0]+.088*n[2]+.068*n[2]*n[2]+.014*bell(y-219,48)
    -.157*smooth(232,595,y)+.077*bell(y-688,93)+wave;
  return blend(rgb(0x9080b5),rgb(0xfff6ff),t);
}
// 后脑勺和下层披发在重合区域共用一组明暗。避免转到背面时出现一条水平接缝。
function backTint(p,n,offset){
  const [x,y,z]=p;
  const fade=smooth(-42,-101,z)*smooth(247,323,y)*smooth(588,433,y);
  const color=pearl(p,n,offset);
  const weight=.806-.224*smooth(301,563,y)-.177*pow(abs(x)/201,2)+.024*sin(x*.032);
  return blend(color,blend(rgb(0x9078ab),rgb(0xfff7ff),weight),fade);
}

// 同一条发束从头顶连到刘海、耳侧或脑后，用内翻的小圆弧形成厚度。
function crown(theta,v) {
  const p=abs(theta),left=theta<0;
  const tip=section(left?fringeLeft:fringeRight,p);
  const end=p<1.10?tip[2]:section(backLine,p)[1];
  const y=112+(end-112)*pow(min(1,v/.90),1.64);
  const [,wide,f,back,narrow]=section(volume,y);
  const fold=smooth(.895,1,v),rad=1-.22*fold;
  const fringe=smooth(1.23,.81,p);
  const h=cos(theta),s=sin(theta);
  // 刘海有偏分，发带下的枕骨仍然对称，令两边的丝绒滚带在背面同时收口。
  const fullness=smooth(.42,-.11,h)*smooth(347,242,y);
  const r=mix(mix(wide,narrow,smooth(-.23,.42,s)),(wide+narrow)*.505,fullness);
  const mid=(f+back)/2;
  const groove=bell(p-(left?.438:.328),.046)+.5*bell(p-.166,.017)+.6*bell(p-.97,.04);
  const pin=.022*bell(theta-1.14,.25)*bell(y-266,53);
  // 刘海边缘贴合定稿，中段由头颅椭球导向，内层绕回发根形成实际厚度。
  const depth=1-.012*groove*smooth(.2,.65,v)-pin;
  const rim=smooth(.68,.92,v);
  // 先求末端的方位，再沿等高线插值，避免两条相邻经线在额头交错。
  const thetaX=mix(s*depth,(left?-1:1)*tip[3],smooth(147,225,y)*smooth(1.116,.925,p));
  const x=r*thetaX;
  const out=p<1.1?Math.sqrt(max(.01,1-thetaX*thetaX)):h;
  const z=mix(h,out,smooth(1.10,.93,p));
  const lock=bell(p-.82,.31)*smooth(.36,.70,p);
  const sweep=smooth(.15,.59,v)*smooth(1.36,.75,p);
  const center=bell(p,.33)*smooth(.82,.96,v);
  // 靠睫毛处向内卷起一小截，露出原画里两头圆润的上眼线。
  const arched=(3.8*bell(x+52,16)+6.83*bell(x-47,14))*smooth(275,311,y)*smooth(.63,.81,v)*smooth(.56,.33,p);
  const height=y-7*fold+6.9*bell(x+5,19)*smooth(148,114,y)-arched;
  // 棱镜和珠链下方的发冠稍稍凹入，随头摆动时给描边留出深度。
  const underPin=18.4*smooth(144,163,x)*bell(y-319,43)*smooth(.035,.34,h);
  return [x*mix(rad,1-.008*fold,fringe),height,mid+.5*(f-back)*z*depth*(rad-.2*fold*fringe)-41*lock*rim-8*center-underPin+6*sweep-17*smooth(250,317,y)*smooth(.55,.19,p)];
}

// 在弧面上沿着经线绘制有限的发丝，线条的两端变细。
function locks(a,theta,vFrom,vTo,w,color,sway=0) {
  const p=[];
  for(let j=0;j<=16;j++){
    const t=j/16,rad=theta+sway*sin(PI*t);
    const q=crown(rad,mix(vFrom,vTo,t));
    p.push([q[0]+.58*sin(rad),q[1]-.5*(1-t),q[2]+.58*cos(rad),w*pow(sin(t*PI),.6)+.05]);
  }
  a.line(p,w,color,a.bind,{sides:6,steps:26});
}

// 珠白碎光是沿头发曲率的窄带，用两条手画边界控制宽度。
function shine(a,control,color) {
  // 保持光斑的里外两道手绘曲线与发面一致。
  a.surface(20,4,(u,v)=>{
    const [theta,top,bottom]=curve(control,u);
    const p=crown(theta,mix(top,bottom,v));
    return [p[0]+1.45*sin(theta),p[1]-1.4,p[2]+1.45*cos(theta)];
  },{color,wrap:false});
}

// 依据实际发冠外表面定位分线和碎光。发缝两侧弧线各有起伏，根部在发带下方会合。
function combLine(a,points,s){
  // 用二分法取得对应投影的曲面位置，限制在发冠朝前的一侧。
  function findPoint(x,y){
    let l=0,r=PI*.5,pos;
    for(let i=0;i<15;i++){
      const t=(l+r)*.5;
      const end=t<1.1?section(s<0?fringeLeft:fringeRight,t)[2]:section(backLine,t)[1];
      pos=crown(s*t,.9*pow((y-112)/(end-112),1/1.64));
      if(abs(pos[0])<abs(x))l=t;
      else r=t;
    }
    return [x,y-.61,pos[2]+1.32];
  }
  // 窄带的上下界分别随发根摆动，横向收细到两个尖端。
  a.surface(32,4,(u,v)=>{
    const [x,y,w]=curve(points,u);
    return findPoint(x,y+w*(2*v-1));
  },{wrap:false,reverse:s<0,color:(p,n,u,v)=>blend(rgb(0x9d87b6),rgb(0xe9daef),.136+.55*v+.28*u)});
}

// 发尾对中段和末段关节用柔和的连续蒙皮过渡。
function hairWeights(id,y) {
  if(y<455)return between('Head','Hair'+id,smooth(329,455,y));
  if(y<608)return between('Hair'+id,'HairMid'+id,smooth(455,603,y));
  if(y<688)return between('HairMid'+id,'HairTip'+id,smooth(608,687,y));
  return between('HairTip'+id,'Curl'+id,smooth(688,755,y));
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
    const bend=smooth(.58,.95,v)*.69;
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

// 在发束自身的参数面上画弧形发丝，根部和末端都收细。亮线和深色线随同一束头发运动。
function hairLine(a,point,id,s,knots,from,to,width,color) {
  const path=[];
  for(let j=0;j<=35;j++){
    const f=j/35,t=mix(from,to,f),u=lockSpline(knots,f)[0];
    const p=point(u,t,.42);
    const r=width*pow(sin(f*PI),.65)+.045;
    path.push([...p,r]);
  }
  a.line(path,width,color,p=>hairWeights(id,p[1]),{steps:49,sides:6});
}

// 以一笔主色和两段暗色过渡雕刻每一缕头发，外边缘留出柔和的轮廓光。
function strand(a,id,s,knots,kind,cols,rows) {
  const base=lockShape(knots,s),fly=kind==='fly',main=kind==='main';
  // 下层收在可见的发束里面，发尾错开高度，给外面的游丝留出负形。
  function point(u,v,lift=0){
    const p=base(u,v,lift);
    // 外侧卷发按控制点独立走向，后层长发的波峰比表层错开约半个弯。
    if(kind==='front'||fly){
      // 肩外的长卷在侧面沿颈部曲线向后流，尾端先向外扫再回扣。
      if(kind==='front'){
        p[2]+=(14*sin((p[1]-412)*.034)-14)*smooth(398,502,p[1])+13*bell(p[1]-686,42)-32*smooth(698,754,p[1]);
        p[0]+=s*(5.3*bell(p[1]-508,38)+3*bell(p[1]-730,38));
      }
      if(fly){
        // 绕到耳后的游丝在深度方向也跟随大卷运动，使侧视保留两次波峰。
        const shift=lockSpline([[0],[7],[17],[33],[61],[97],[124],[145],[161],[160],[149],[134],[112],[99],[89],[81]],v)[0];
        p[2]-=shift;
        p[0]*=1-.14*smooth(510,380,p[1]);
        p[0]-=s*5.3*bell(p[1]-623,48);
      }
      return p;
    }
    const high=smooth(372,475,p[1]),low=smooth(715,637,p[1]);
    const ripple=sin((p[1]-470)*.033+(s<0?.05:.41));
    p[0]+=s*(main?6.2:7.6)*high*low*ripple;
    if(main){
      const taper=smooth(481,333,p[1]);
      p[0]*=1-.158*taper;p[2]*=1-.14*taper;
    }
    p[0]-=s*11*bell(p[1]-489,64)*smooth(86,2,abs(p[0]));
    p[2]-=14*bell(p[1]-486,50)*smooth(130,31,abs(p[0]));
    p[2]+=(kind==='side'?15:11)*high*low*cos(.029*(p[1]-473)+s*.5);
    p[1]-=(s<0?17:12)*smooth(610,762,p[1]);
    if(s>0&&(main||kind==='side')){
      const bias=smooth(526,654,p[1]);
      p[0]-=bias*smooth(122,226,p[0])*(main?8+12*smooth(668,768,p[1]):20);
    }
    if(kind==='rear'){
      const rise=smooth(497,690,p[1]);
      p[1]+=rise*32;
      p[0]+=s*(6*bell(p[1]-656,47)-9*bell(p[1]-528,42));
    }
    // 在背发的中下段先外翻后向内收，近肩和贴背两层错开半个波峰。
    const y=p[1]+(kind==='rear'?0:11)+s*6;
    const side=smooth(9,92,abs(p[0]));
    const rearWeight=smooth(-74,-151,p[2]);
    const fold=-15.2*bell(y-535,54)+22.7*bell(y-604,38)-22.3*bell(y-670,48)+4.1*bell(y-721,32);
    p[0]+=s*.678*fold*side*rearWeight;
    p[2]+=rearWeight*(13*bell(y-558,46)-7*bell(y-630,46)+5*bell(y-720,33));
    return p;
  }
  // 颜色直接在曲面上插值，不用会受视角限制的平面头发贴图。
  function color(p,n,u,v){
    const k=u*TAU,across=sin(k),along=sin(PI*v);
    const turn=.032*sin(4*k+3.3*v)+.035*cos(k*2-.91)-.032*cos(6*k-2.3*v);
    const ridge=.105*bell(across+.28+.24*sin(v*6),.40);
    const under=-.22*bell(p[1]-455,75)*smooth(-93,26,p[2]);
    const root=main?.043:kind==='rear'?.092:kind==='front'?.037:.089;
    const addition=root+under+turn*along+.046*smooth(.64,1,v)+ridge-(fly?.01:0);
    let col=backTint(p,n,addition);
    // 贴背一层压暗，肩前大束朝光的外缘更透亮。发丝暗部顺着曲线转弯。
    if(main){
      const low=.558-.344*smooth(514,675,p[1])+.093*sin(9*k+v*4);
      col=blend(col,rgb(0x705b92),smooth(-.1,.86,cos(k))*low);
    }
    if(fly&&cos(k)>0)col=blend(col,rgb(s<0?0xdacde2:0xc4b3d4),.48*cos(k));
    if(kind==='front'){
      const core=s<0?.587:.565;
      const shade=core+.16*across+.032*n[1]+.039*cos(k*3+8*v)-.155*bell(p[1]-456,52);
      col=blend(col,blend(rgb(0x8671a8),rgb(0xfff8ff),shade),.88*smooth(-.38,.04,cos(k)));
    }
    return col;
  }
  a.surface(cols,rows,point,{color,skin:p=>hairWeights(id,p[1]+(fly?25:0)),
    edge:(p,n,u,v)=>(fly?3.74:4.16)*smooth(fly?.065:.154,fly?.27:.402,v)*smooth(1,.937,v),
    ink:fly?0x413345:0x392947,reverse:s<0});
  if(main){
    hairLine(a,point,id,s,[[.432],[.411],[.426],[.47],[.43]],.19,.888,1.92,0xa697bb);
    hairLine(a,point,id,s,[[.46],[.432],[.432],[.411],[.451]],.40,.834,3.64,0xeae0f0);
    hairLine(a,point,id,s,[[.152],[.116],[.11],[.153],[.122]],.394,.96,1.98,0x887597);
  }else if(kind==='rear'){
    hairLine(a,point,id,s,[[.617],[.592],[.573],[.549],[.607]],.282,.929,2.61,0x9986ad);
    hairLine(a,point,id,s,[[.423],[.427],[.488],[.443],[.474]],.28,.916,2.01,0x9481a9);
    hairLine(a,point,id,s,[[.514],[.503],[.525],[.484],[.536]],.418,.833,3.03,0xeadff1);
  }else if(kind==='front'){
    hairLine(a,point,id,s,[[-.215],[-.214],[-.222],[-.22],[-.22]],.115,.841,2.75,0x493957);
    hairLine(a,point,id,s,[[.16],[.207],[.163],[.182]],.143,.664,1.77,0x907e9c);
    hairLine(a,point,id,s,[[.145],[.124],[.139],[.108]],.276,.602,5.24,0xede2f0);
    hairLine(a,point,id,s,[[-.036],[-.078],[-.052],[-.103]],.401,.753,3.06,0xac98be);
  }else if(kind==='side'){
    hairLine(a,point,id,s,[[.232],[.25],[.283],[.233]],.165,.898,1.92,0x9982ac);
    hairLine(a,point,id,s,[[.345],[.32],[.353],[.314]],.31,.84,2.5,0xe4ddef);
  }
}

// 每侧五组有体积的分层发束。每行依次是中心横轴、高度、深度和截面宽度向量、厚度。
function backHair(a,id,s) {
  // 底层在头顶下方合拢，顺着背部分成两片，从披肩两侧朝外翻卷。
  strand(a,id,s,[
    [72,262,-88,36,0,12,42],[81,340,-94,97,0,52,87],
    [88,399,-107,111,0,52,105],[96,445,-112,108,-2,43,108],
    [104,501,-129,98,-10,39,101],[117,553,-153,91,-21,35,94],
    [144,603,-164,83,-31,33,87],[169,649,-160,71,-16,27,70],
    [168,691,-151,55,4,24,53],[159,724,-137,42,0,15,42],
    [172,754,-118,30,-20,4,28],[197,769,-103,12,-18,2,18],
    [224,772,-95,3,-10,0,9],[249,759,-87,-.12,-.22,0,.16]
  ],'main',42,69);
  // 贴近背面的里卷，露出柔软的尖端，避开后腰的刺绣。
  strand(a,id,s,[
    [42,288,-98,26,0,12,29],[59,369,-163,58,0,26,29],
    [61,433,-181,69,0,16,39],[73,501,-202,67,-7,14,42],
    [92,551,-217,65,-23,16,45],[118,603,-221,64,-26,10,46],
    [143,646,-214,48,-11,2,42],[151,680,-210,39,11,1,32],
    [134,711,-202,23,11,-3,23],[109,725,-200,5,11,-4,10],
    [87,711,-191,-.11,.14,0,.13]
  ],'rear',28,59);
  // 肩外的大卷从脸下蓬起，绕过袖口，在裙摆前朝外收笔。
  const curtain=s<0?[
    [175,361,-36,16,0,0,17],[176,405,-26,32,9,-9,38],
    [182,449,-21,44,4,-4,42],[203,488,-21,44,-18,-2,45],
    [216,509,-24,47,0,-5,43],[207,538,-29,44,15,-5,36],
    [192,557,-30,38,5,2,39],[205,590,-32,35,-11,3,34],
    [220,615,-41,34,-18,3,37],[230,643,-42,35,0,3,37],
    [226,678,-44,39,10,3,38],[208,706,-40,39,10,2,39],
    [211,734,-45,29,-14,3,29],[226,754,-43,12,-15,0,15],
    [240,760,-38,5,-9,0,10],[255,757,-36,-.12,-.23,0,.18]
  ]:[
    [157,348,-36,11,1,2,14],[158,398,-33,33,3,-2,35],
    [163,444,-26,31,-4,-9,40],[188,471,-25,36,-19,1,41],
    [199,504,-33,41,2,2,36],[189,536,-34,39,12,2,43],
    [177,563,-36,41,3,4,42],[193,598,-45,40,-18,2,45],
    [211,629,-47,36,-10,0,38],[212,653,-50,33,10,0,37],
    [196,686,-48,36,13,0,43],[187,710,-46,34,-3,1,32],
    [194,737,-41,26,-13,3,28],[217,748,-39,8,-15,1,16],
    [237,743,-34,-9,-13,0,13],[254,730,-30,-.22,-.12,0,.15]
  ];
  strand(a,id,s,curtain,'front',38,92);
  // 外侧的转折缕沿耳后向下，在侧视角形成第二个可辨认的弯钩。
  strand(a,id,s,[
    [131,333,-67,7,0,2,13],[160,397,-83,24,-3,0,35],
    [184,491,-145,32,-8,-3,54],[194,548,-175,30,-12,-11,62],
    [221,605,-196,27,-10,-6,62],[232,651,-179,21,4,7,49],
    [216,687,-141,17,11,10,37],[197,710,-110,10,4,2,24],
    [203,738,-87,6,-6,3,12],[223,748,-74,.12,-.21,0,.11]
  ],'side',20,52);
  // 下层外缘的游丝形成一条狭长的透光缝，朝外绕一圈后收成两个尖端。
  const ring=s<0?[
    [148,342,-65,4,0,0,6],[178,398,-68,11,0,1,14],[218,456,-74,9,-4,4,13],[236,493,-76,9,0,6,16],
    [230,535,-70,7,3,3,11],[238,571,-75,6,-4,1,11],[267,596,-87,6,-6,1,11],
    [290,621,-97,5,-2,0,10],[291,649,-95,6,3,0,9],[275,667,-87,6,6,0,13],
    [249,672,-72,15,15,1,19],[232,692,-61,23,7,-2,22],[235,719,-59,23,-7,-2,22],
    [257,731,-56,1,-16,1,16],[279,728,-55,-7,-11,0,10],[291,711,-51,-6,-3,0,8],
    [293,693,-49,-.16,.02,.01,.16]
  ]:[
    [128,315,-55,3,0,1,8],[162,375,-58,11,0,1,17],[190,421,-71,15,-7,-3,22],[212,461,-72,15,-7,-1,21],
    [220,489,-75,13,1,3,16],[204,526,-77,12,4,1,19],[204,551,-79,12,-9,1,17],
    [228,577,-81,10,-11,0,15],[251,601,-80,7,-5,-2,14],[256,633,-83,6,1,0,12],
    [244,661,-82,8,5,3,13],[223,675,-69,11,9,0,14],[205,697,-60,16,4,0,18],
    [214,722,-58,20,-15,0,18],[241,728,-53,1,-17,2,16],[252,719,-49,-8,-11,0,13],
    [259,704,-44,-5,-4,0,7],[259,696,-41,-.18,.08,0,.19]
  ];
  strand(a,id,s,ring,'fly',22,102);
}

// 脸颊旁的一大绺由两条不同走向的轮廓围成。前四列依次是外缘和内缘的横向距离与高度，
// 最后三列给出两端深度和曲面的前后半径。上端藏进刘海，下面顺着鼓起的脸颊内扣。
const cheekArc=[
  [111,184,90,184,50,52,10],[159,220,117,223,44,54,29],[193,269,132,269,41,67,43],
  [207,296,130,301,39,79,46],[214,325,130.5,330,33,85,47],[216.5,355,133.1,345,28,87,47],
  [214,387,134.65,366,32,91,46],[207,407,134,381,38,93,42],
  [192,430,142.9,392,47,81.4,37],[175,445,146.18,402,53,73.6,31],
  [160,453,146.41,415,61,67,27],[145,457,142.66,429,68,62,23],
  [130,457,131,442,74,69,15],[119,454,121,449,80,80,7.2],[114.37,452.24,114.32,452,86,86,.18]
];

// 椭圆截面往发梢翻转，前后两面保持连续，笔画和发面使用相同的参数。
function cheekShape(u,v,lift=0){
  const [xo,yo,xi,yi,zo,zi,r]=curve(cheekArc,v);
  const t=TAU*u,h=.5+.5*sin(t);
  return [-mix(xi,xo,h)-lift*sin(t),mix(yi,yo,h),mix(zi,zo,h)+(r+lift)*cos(t)];
}

// 用与背发相同的连续样条塑造鬓发，分开眼前碎发、耳侧短发和碰到肩头的发绺。
function sideHair(a,id,s){
  // 顶部固定在头颅，肩前长发逐渐过渡到下层长发的运动。
  function lock(points,type,steps) {
    const long=type==='shoulder',basic=s<0&&!long?cheekShape:lockShape(points,s);
    // 颧骨处留出连贯的圆弧，右侧的发束则顺着珠链内收，给音符留够摆动空间。
    function shape(u,v,lift){
      const p=basic(u,v,lift);
      if(s>0&&!long){
        p[2]-=51*smooth(132,174,p[0])*bell(p[1]-373,93)+16.7*smooth(144,160,p[0])*bell(p[1]-394,56);
        p[2]-=7.2*bell(p[0]-158,16)*bell(p[1]-352,47);
        if(type==='cheek'){
          p[0]+=6.72*bell(p[1]-399,18);
          // 脸颊在耳边鼓起。给这段短卷留足厚度，避免低精度的三角面切到皮肤。
          p[2]+=14.17*bell(p[0]-150,8.46)*bell(p[1]-373,27);
        }
      }
      return p;
    }
    // 时序和动作权重与上一层相连，避免发片从发根脱开。
    const skin=p=>long?between('SideLock'+id,'Hair'+id,smooth(433,557,p[1])):between('Head','SideLock'+id,smooth(325,445,p[1]));
    // 内侧出现柔和的灰紫色暗部，在发丝隆起处留一条细窄的淡色亮面。
    function color(p,n,u,v){
      const angle=u*TAU;
      const k=(long?.18:s<0?.177:.205)+.072*bell(sin(angle)+.23-.11*cos(5*v),.48)-.023*bell(p[1]-420,78);
      const lit=pearl(p,n,k-.043*bell(sin(angle)-.72,.265));
      // 额侧的发面共享一层柔和的珍珠白，弱化小体积上过于集中的高光。
      const tone=blend(rgb(0xc3add6),rgb(0xf9f1fd),.719+.096*sin(angle*2)-.142*smooth(345,542,p[1]));
      return blend(lit,tone,.62*smooth(.05,.67,cos(angle)));
    }
    a.surface(s<0?36:type==='cheek'?34:26,steps,shape,{color,skin,reverse:s<0,ink:0x463648,
      edge:(p,n,u,v)=>4.53*smooth(.14,.43,v)*smooth(1,.96,v)*(1-(long?0:.59)*bell(u-.755,.112))});
    // 发束内缘的笔触与曲面取样一致，镜头转动时不会漂浮在脸上。
    function stroke(us,from,to,weight,shade){
      const path=[];
      for(let i=0;i<=29;i++){
        const v=i/29,u=lockSpline(us,v)[0];
        path.push([...shape(u,mix(from,to,v),.54),weight*pow(sin(v*PI),.58)+.04]);
      }
      a.line(path,weight,shade,skin,{steps:39,sides:6});
    }
    // 找到鬓发内缘与面颊接触的弧线，笔触沿真实表面转折，脸侧不再出现锯齿般的浅缝。
    if(!long){
      const path=[],cheek=type==='cheek';
      const start=cheek?.34:s<0?.246:.49;
      for(let i=0;i<=48;i++){
        const f=i/48,v=mix(start,.9979,f);
        let left=-.245,right=-.03;
        // 二分求表面交界，避免取整采样给面部轮廓带来阶梯。
        for(let j=0;j<13;j++){
          const u=(left+right)*.5,p=shape(u,v);
          if(p[2]>faceDepth(p[0],p[1])+1.45)right=u;
          else left=u;
        }
        const angular=(left+right)*.5;
        const pos=shape(s<0?-.232:angular,v,s<0?.93:1.08);
        pos[2]+=s<0?3.67:1.52;
        path.push([...pos,(cheek?2.53:2.81)*pow(sin(f*PI),.26)+.12]);
      }
      // 平滑接触线的切线，让收笔处保留弧度。
      const trace=path.map((p,i)=>lockSpline(path,i/(path.length-1)));
      a.line(trace,2.04,0x453248,skin,{steps:72,sides:9});
    }
    if(type==='cheek'){
      stroke([[.07],[.013],[.062],[.049]],.27,.912,1.06,0xc7b9d4);
      stroke([[.218],[.21],[.208],[.233]],.714,.99,2.17,0x644b6c);
    }else if(long){
      stroke([[-.072],[-.054],[-.133],[-.088]],.212,.91,1.72,0xa38eb2);
      stroke([[.081],[.045],[.016]],.321,.782,2.1,0xede4f2);
      stroke([[-.226],[-.222],[-.211],[-.229]],.257,.975,1.89,0x634e73);
    }else{
      stroke([[.145],[.121],[.15],[.118]],.236,.686,1.29,0xcdc1d3);
      stroke([[.243],[.248],[.247],[.23],[.236]],.32,.992,2.67,0x453248);
      stroke([[-.061],[-.045],[-.054]],.255,.667,1.6,0xefe6f2);
      stroke([[.289],[.314],[.327],[.248]],.105,.934,1.77,0xab98b8);
      // 原画一侧的珠白色反光，直接贴在耳侧的弧面上。
      if(s<0)a.surface(22,7,(u,v)=>{
        const [angle,top,bottom]=curve([[-.045,.245,.249],[-.025,.229,.256],[.01,.231,.274],
          [.045,.216,.296],[.071,.18,.291],[.097,.184,.264],[.104,.211,.225]],u);
        return shape(angle,mix(top,bottom,v),1.45);
      },{wrap:false,reverse:true,color:0xf7f2f6,skin});
    }
  }
  // 包过额侧的蓬松大绺，宽度在颊侧最大。
  const roots=[[82,184,51,5,-3,1,6],[126,231,50,25,-14,2,35]];
  const wing=[[150,286,42,35,-10,-6,42],[154,344,17,34,-1,-12,54],[157,393,32,34,9,-9,52],
    [145,427,56,32,19,-5,43],[129,444,68,14,14,-8,23],[106,450,86,-.03,.1,-.02,.2]];
  lock([...roots,...wing],'temple',s<0?92:61);
  // 原画两侧并非镜像。一侧翘向脸颊，另一侧提前收笔让出腮红。
  const fringeTips=[[142,269,43,1,0,0,1],[148,296,60,13,-6,1,18],
    [153,337,67,29,0,0,30],[154,368,62,30,2,-1,32],[148,400,74,21,13,-4,26],
    [115,421.3,96,13,9,-5,14],[96,421,123,-.09,.19,0,.37]];
  if(s>0)lock(fringeTips,'cheek',42);
  // 两侧蓬松的前发越过肩线形成一个小回卷，避开披肩上的装饰图案。
  const swash=s<0?[
    [171,362,14,11,3,-3,13],[179,401,22,33,3,-1,40],[161,445,38,36,11,-2,42],
    [140,466,52,31,3,-1,31],[145,489,62,31,-17,-4,34],[176,510,80,31,-16,-3,32],
    [197,534,80,33,-9,-5,31],[201,559,58,31,7,-6,31],[200,585,54,21,14,-3,22],
    [175,594,49,14,20,-5,19],[157,603,44,6,12,-2,12],[144,602,40,0,6,-1,8],
    [139,597,38,-.13,.12,0,.2]
  ]:[
    [162,349,3,14,1,-4,26],[157,403,4,33,6,0,35],[141,443,20,32,8,0,40],
    [138,464,43,31,-7,-2,35],[153,484,52,33,-21,-2,34],[178,497,60,20,-23,-5,32],
    [185,519,61,20,5,-2,30],[167,537,58,19,13,-1,25],[145,553,46,22,13,1,23],
    [134,578,69,20,1,2,21],[135,600,66,16,-4,4,18],[144,611,56,6,-10,2,11],
    [157,613,43,1,-7,2,8],[172,607,31,-.11,-.16,.01,.19]
  ];
  lock(swash,'shoulder',86);
}

// 以侧视的水平坐标控制酒窝旁的两束卷发，根部埋进发帽，端部向前勾起。
// 曲面沿横向的半径是真实深度，三分之四视角下仍能看到发束的起伏。
function portrait(a,id,s){
  const upper=[
    [32,174,72,15,0,0,11],[26,214,128,29,7,-5,21],
    [16,263,155,47,11,-7,24],[13,302,169,56,3,-2,27],
    [14,343,173,61,2,2,31],[6,383,173,56,10,5,32],
    [-11,407,165,38,20,4,27],[-29,422,155,21,18,2,18],
    [-53,428,143,6,11,-1,10],[-67,429,137,.05,.18,0,.21]
  ];
  const lower=[
    [63,267,97,16,0,-5,21],[57,319,124,69,0,-15,32],
    [56,389,144,77,6,-23,35],[68,445,165,74,-12,-16,47],
    [116,484,184,68,-28,-8,37],[147,527,194,59,4,-9,36],
    [148,562,194,60,6,-8,37],[137,603,204,63,19,-2,35],
    [103,638,213,66,24,-8,43],[82,672,203,58,12,-11,37],
    [94,709,199,43,-13,-6,37],[114,735,199,23,-21,-3,22],
    [148,744,198,5,-13,2,13],[177,736,195,-7,-9,1,8],[192,718,186,-.17,-.06,0,.16]
  ];
  for(const [keys,bang] of [[upper,true],[lower,false]]){
    const base=lockShape(keys,1);
    // 将侧面放样的参数坐标旋转回绑定空间，保证两侧朝向相反。
    function posed(u,v,h=0){
      const [l,y,d]=base(u,v,h);
      const x=d-(bang?(s<0?11:0):0)-(bang?1:0)+6*bell(y-365,48);
      return [s*x,y,-l];
    }
    // 鬓发尾端能随转头摆动，长发则在肩下递进到发梢的三节骨骼。
    const skin=p=>bang?between('Head','SideLock'+id,smooth(313,456,p[1])):hairWeights(id,p[1]);
    const piece=a.mesh;
    a.mesh=a.pieces.find(m=>m.name===(bang?'Hair_Locks':'Hair_Flow'));
    a.surface(34,bang?60:81,posed,{skin,reverse:s<0,ink:0x44354f,
      edge:(p,n,u,v)=>(bang?3.62:3.92)*smooth(bang?.27:.19,.56,v)*smooth(1,.96,v),
      color:(p,n,u,v)=>{
        const l=pow(.5+.5*cos(TAU*u+.72),3);
        const tint=.067*cos(TAU*2*u+v*6)+.089*l-.069*bell(v-.61,.18);
        return backTint(p,n,(bang?.157:.086)+tint);
      }});
    for(const [start,end,x,w,col] of [[.2,.85,-.151,1.62,0xa493b4],[.17,.71,-.088,2.14,0xede2f2],[.24,.91,.13,1.89,0xa793b9]]){
      const rail=[];
      for(let i=0;i<=34;i++){
        const f=i/34,p=posed(x+.038*sin(PI*f),mix(start,end,f),.79);
        rail.push([...p,w*pow(sin(PI*f),.61)+.065]);
      }
      a.line(rail,w,col,skin,{axis:[s,0,0],steps:46,sides:6});
    }
    a.mesh=piece;
  }
}

// 构造完整的头发与侧面外翘的发丝。
function buildHair(a) {
  // 单独绑定前额的头发及发丝线，轻微的惯性避开眼睛位置。
  a.part('Hair_Crown',p=>between('Head','Fringe',
    smooth(173,302,p[1])*smooth(118,69,abs(p[0]))*smooth(99,145,p[2])));
  // 在前额一带增加取样密度，保留刘海中间的短分线。
  a.surface(224,50,(u,v)=>{
    const f=2*u-1,theta=PI*f*(.346+.654*abs(f));
    return crown(theta,v);
  },{color:(p,n,u,v)=>backTint(p,n,.092+.098*smooth(.62,.91,v)),edge:(p,n,u,v)=>4.91*smooth(0,.09,v)*(1-.96*smooth(0,-148,p[2])*smooth(335,424,p[1]))*(1-.78*smooth(85,127,p[2])*smooth(.657,.85,v)),
    ink:(p,n,u,v)=>blend(rgb(0x402f41),rgb(0x99859e),smooth(80,47,abs(p[0]))*smooth(110,143,p[2]))});
  for(const side of [-1,1]){
    // 主分缝从头顶顺弧面落到两侧眉尖，颜色在发梢压深，与内缘轮廓相接。
    const part=side<0?[[-.31,171,.05],[-.334,174,3.21],[-.371,193,3.39],[-.406,215,2.84],[-.432,233,2.13],[-.438,240,1.31]]:
      [[.353,203,.05],[.345,209,1.74],[.338,218,2.26],[.327,231,2.19],[.326,236,1.08]];
    const split=[];
    for(let i=0;i<=26;i++){
      const [theta,y,r]=curve(part,i/26);
      const tip=section(side<0?fringeLeft:fringeRight,abs(theta))[2];
      const p=crown(theta,.9*pow((y-112)/(tip-112),1/1.64));
      split.push([p[0],p[1],p[2]+1.13,r]);
    }
    a.line(split,2.6,(p,n,u,v)=>blend(rgb(0xb8a9bd),rgb(0x574761),.025+.81*v*v),a.bind,{sides:9,steps:35});
    locks(a,side*.823,.4,.87,1.45,0xc7bdd0,.078*side);
    locks(a,side*2.23,.34,.81,1.35,0xbdb3ce,.09*side);
    locks(a,side*.659,.36,.74,1.13,0xf4eef5,.054*side);
    locks(a,side*1.188,.303,.794,1.36,0xb9a8c7,-.023*side);
    locks(a,side*2.74,.38,.83,1.6,0xc7b6d5,-.05*side);
    locks(a,side*2.61,.31,.69,1.3,0xdfd4e6,.05*side);
  }
  // 手工加深刘海内缘和中分转折，让银白发在浅肤色前也有清晰轮廓。
  for(const s of [-1,1]){
    const rim=[],rear=[];
    for(let i=0;i<=48;i++){
      const f=i/48,t=s*(s<0?.31+.49*f:.231+.577*f);
      const p=crown(t,.90);
      rim.push([p[0],p[1],p[2]+.8,2.08*pow(max(.001,sin(f*PI)),.18)]);

      const b=crown(s*(PI-.21-.39*f),.044+.274*f);
      rear.push([b[0]+s*.26,b[1]-.9,b[2]-1,2.3*pow(max(.001,sin(f*PI)),.42)]);
    }
    a.line(rim,2.1,0x493844,a.bind,{sides:8,steps:57});

    a.line(rear,1.67,0xb9aabe,a.bind,{sides:6,steps:30});
  }
  combLine(a,[[-10,143,.08],[-17,137,2.3],[-29,132.7,4.6],[-43,132,4.3],[-64,139,3.4],[-89,154.5,2.6],[-109,172,.09]],-1);
  combLine(a,[[-6,142,.09],[4,136.5,2.9],[15,134.4,4.2],[28,137,4.55],[45,146.5,3.77],[64,162.5,2.8],[82,185,.12]],1);
  locks(a,.117,.755,.895,1.96,0xb8adc3,-.017);
  locks(a,-.172,.706,.89,1.72,0xb8acc4,-.024);
  shine(a,[[-.274,.595,.61],[-.238,.524,.677],[-.173,.513,.676],[-.086,.542,.639],[-.018,.528,.626],[.047,.518,.632],[.069,.576,.619]],0xfef8f8);
  shine(a,[[.105,.614,.618],[.129,.566,.633],[.154,.604,.611]],0xfff8fc);
  // 小块的散射高光分别落在头顶、鬓角与后脑，避免大面积塑料反光。
  shine(a,[[-.658,.613,.62],[-.622,.566,.645],[-.565,.537,.609],[-.547,.55,.573]],0xfffbf9);
  shine(a,[[.557,.548,.551],[.58,.526,.558],[.616,.541,.546]],0xf9f4f8);
  shine(a,[[2.778,.463,.467],[2.813,.444,.484],[2.885,.465,.47]],0xe9dfec);
  shine(a,[[2.922,.493,.499],[2.944,.469,.526],[3.0,.469,.522],[3.084,.467,.518],[3.115,.49,.506]],0xf2e9f1);
  a.part('Hair_Flow');
  for (const [id,s] of sides) backHair(a,id,s);
  a.part('Hair_Locks');
  for (const [id,s] of sides){sideHair(a,id,s);portrait(a,id,s);}
  a.sweep([[-125,179,-12,1,2],[-161,214,-10,17,24],[-193,245,-11,17,29],[-218,272,-11,13.28,21],
     [-235,302,-12,7.2,13],[-233,328,-13,5,8],[-217,341,-14,.1,.4]],
    {color:(p,n,u,v)=>blend(rgb(0xb59ec7),rgb(0xfff4fe),.75+.082*n[2]+.058*n[1]-.15*v),
      edge:(p,n,u,v)=>4.06*smooth(.18,.48,v),ink:0x402d42},21,40);
}

return {buildHair};
})();

// 封装 outfit 部件。
const KG_outfit=(()=>{
const {sin,cos,PI,TAU,abs,min,max,pow,sp,curve,blend,rgb,bell,smooth,mix,paint,between,section,sqrt,unit} = KG_atelier;
const {sides} = KG_rig;
const {ink,piping,metal,cream,gold,monogram,bow,crescent,sparkle,notes} = KG_motif;

// 蓝紫色丝绒和米白亚麻共用柔暖的暗部，轮廓用深葡萄紫墨色。
const midnight=0x191831,creamInk=0x50343d;
const velvet=paint(0x17152e,0x504a7c,.046);
const satin=paint(0xbd969a,0xfffcf5,.081);
// 衬衫从胸到腰带有连续权重，动作时下摆保持束紧。
function trunk([,y]){
  return y<569?between('Chest','Spine',smooth(534,569,y)):between('Spine','Pelvis',smooth(569,608,y));
}

// 为装饰线等间隔采样，按所在曲面法向构造圆截面的镶边。
function seam(a,path,r,color,skin,n=60,loop=false,direction=[0,1,0],extra={}){
  const knots=[];
  for(let i=0;i<n+(loop?0:1);i++)knots.push(path(i/n));
  a.line(knots,r,color,skin,{axis:direction,sides:6,steps:n,loop,...extra});
}

// 象牙白衬衫的纵褶、贝壳扣与双层翻领，翻领从后颈连续接到胸前。
function blouse(a){
  a.part('Bodice',trunk);
  a.loft([[431,20,18,-5],[462,24,21,-22],[481,22,18,-16],[496,31,26,-4],[512,58,36],[529,64,40],[545,36,26],[550,.4,.4]],{
    skin:p=>between('Neck','Chest',smooth(456,509,p[1])),tone:1,edge:3.5,ink:creamInk,
    color:(p,n)=>blend(rgb(0xbb7470),rgb(0xffe4d8),.72+.11*n[2]-.31*bell(p[1]-478,16))},32,17);
  const bodice=[[483,27,29,0],[500,46,42,4],[521,57,53,8],[548,64,66,10],
    [565,65,68,11],[591,60,59,5],[618,57,53,1],[630,58,52,0],[645,3,4,0]];
  // 布面压出很浅的平行褶皱，装饰线与纽扣贴着同一深度。
  function bodicePoint(t,y,offset=0){
    const [,w,d,z]=section(bodice,y),dr=1.43*sin(18*t)*bell(y-557,39)+offset;
    return [(w+dr)*sin(t),y,z+(d+dr)*cos(t)];
  }
  a.surface(68,35,(u,v)=>bodicePoint(u*TAU,483+v*198),{edge:3,ink:creamInk,color:(p,n,u,v)=>{
    const mix=.72+.19*n[2]+.14*n[1]-.08*n[0]+.052*sin(18*TAU*u+.98)-.19*bell(p[1]-508,32);
    return blend(rgb(0xc49e99),rgb(0xfff9f3),mix);
  }});
  for(const s of [-1,1]){
    for(const theta of [.12,.37,.63]){
      seam(a,t=>bodicePoint(s*theta,525+73*t,.91),1.26,0xc4a89f,trunk,23);
      seam(a,t=>bodicePoint(s*(theta+.035),525+73*t,1.03),.87,0xfffcf2,trunk,22);
    }
    // 双层翻领在胸针下交叠，背视时仍连接为一段布领。
    a.sweep([[0,486,-38,.3,1],[36*s,483,-9,10,6],[37*s,487,24,11,7],
      [23*s,492,42,10,6],[11*s,501,55,10,6],[0,510,62,4.2,4]],
      {color:satin,edge:2.9,ink:creamInk,skin:'Chest'},20,30);
    a.line([[34*s,484,30,.33],[27*s,489,44,1.24],[18*s,495,52,1.63],[7*s,503,62,.32]],1.39,0xba8f8f,'Chest');
  }
  for(const y of [548,566,582]){
    const p=bodicePoint(0,y,1.96);
    a.oval(p,[2.78,2.78,2.1],{color:paint(0xa36b68,0xffd5c3),edge:.6,ink:0x955c5c},11,8);
  }
}

// 蝴蝶领结有独立的关节和圆形金边珐琅章。
function necktie(a){
  a.part('Collar_Bow','CollarBow');
  bow(a,[0,514,96],44,22.15,'CollarBow',true);
  a.part('K_Badge','CollarBow');
  a.oval([0,510,112],[15.1,15.1,5.25],{color:metal,edge:2.36,ink},35,19);
  a.oval([0,510,116],[11.64,11.64,3.76],{color:paint(0x1a1835,0x4a4669),edge:.81,ink:0x955633},32,15);
  monogram(a,[0,510,120],.475,'CollarBow');
}

// 泡袖从披肩里穿出，肘部平缓鼓起，在腕口收下细褶后再外翻。
function sleeves(a){
  a.part('Sleeves');
  for(const [id,s] of sides){
    const b='Arm'+id,e='Elbow'+id,h='Hand'+id;
    // 刚好在手肘的横截面渐变，腕部的花边与掌心不混用关节。
    const armWeight=p=>p[1]<545?between('Chest',b,smooth(491,535,p[1])):between(b,e,smooth(568,630,p[1]));
    const shape=[[56,510,2,1,2],[70,527,0,12,18],[76,548,0,20,26],[86,572,-3,25,30],
      [101,595,-4,31,36],[110,615,-4,34,40],[121,636,-3,39,43],[131,651,-1,36,39],
      [136,658,0,27,29],[137,663,1,22,23],[139,667,2,20,21],[141,669,2,17,19]];
    // 局部截面斜切，褶皱越靠近收口越密，肩线平滑。
    function puff(t,v){
      const [x,y,z,w,d]=curve(shape,v);
      const fold=(1.04*sin(t*7+1.4*v)+.46*sin(t*11-4*v))*smooth(.31,.71,v);
      const q=w+fold*3.8*bell(v-.665,.162);
      return [s*(x+.888*q*sin(t)),y-.46*q*sin(t),z+(d+fold*4)*cos(t)];
    }
    a.surface(56,38,(u,v)=>puff(u*TAU,v),{skin:armWeight,reverse:s<0,edge:3.51,ink:creamInk,
      color:(p,n,u,v)=>{
        const k=.76+.174*n[2]+.12*n[1]-.072*n[0]-.246*bell(v-.357,.09)-.131*bell(v-.811,.091);
        const crease=.214*bell(v-.697,.11)*pow(.5+.5*cos(7*TAU*u+.232),3.44);
        return blend(rgb(0xc09391),rgb(0xfffaf3),k-crease);
      }});
    // 逐瓣收拢的花袖从腕口一圈翻出，背面也有封底。
    function cuff(t,v,extra=0){
      const k=cos(7*t-.31),f=sin(t);
      const [x,y,w,d]=curve([[134,657,23.6,26],[137,663,23.8,26.3],[143,670,29,33],[147,677,33.3,36],[148,680,33,36],[148,681,26,27],[146,676,17,18],[142,673,6,7]],v);
      const r=w+extra+2.3*k*v;
      return [s*(x+.881*r*f),y+1.72-.435*r*f-4.63*k*v,zCuff(v)+(d+extra+2.8*k*v)*cos(t)];
    }
    // 袖口朝手背稍稍前倾，避免抬臂时与手掌重叠。
    function zCuff(v){return 2+3*v;}
    a.surface(56,26,(u,v)=>cuff(u*TAU,v),{skin:e,reverse:s<0,edge:(p,n,u,v)=>2.58*smooth(.69,.56,v),ink:creamInk,color:(p,n,u,v)=>{
      const b=.713+.178*n[2]-.072*n[0]+.112*cos(7*u*TAU-.31)+.085*v;
      return blend(rgb(0xba8f88),rgb(0xfff8ef),b);
    }});
    for(const [row,r,c] of [[.146,1.72,0x946c70],[.558,2.05,0x4f3642]]){
      seam(a,u=>cuff(u*TAU,row,.86),r,c,e,56,true,[s*.47,1,0]);
    }
    // 收成小团的手，指节和拇指用两层暖色衔接。
    a.loft([[665,9,8,8,143*s],[678,16,15,10,149*s],[686,18.67,17.8,11,153*s],
      [694,17.36,16,13,154*s],[701,10,10.5,13,155*s],[702.4,.3,.3,13,155*s]],
      {skin:h,tone:1,color:paint(0xe7978b,0xffded2,.165),edge:(p,n,u,v)=>3.65*smooth(.14,.51,v),ink:0x452e3e},22,20);
    a.sweep([[139*s,673,16,4.1],[140*s,680,23,7.1],[141*s,685,23,7],[145*s,691,22,4.7],[147*s,691,20,.31]],{
      skin:h,tone:1,color:paint(0xf0ab9e,0xffe9dc,.069),edge:(p,n,u,v)=>1.23*bell(v-.57,.16),ink:0x54363c},16,14);
  }
}

// 肩部的金线和披肩必须使用完全相同的权重，走动时线条才不滑出衣片。
function capeSkin([x,y,z]){
  const id=x>0?'L':'R';
  const lift=smooth(499,591,y)*smooth(14,109,abs(x));
  return between('Chest','Cape'+id,lift);
}

// 从前襟到后颈，沿弧长展开披肩。衣角从领结下分开，在双臂外侧自然下垂。
function capePoint(t,v,extra=0){
  const f=abs(t),s=t<0?-1:1;
  const angle=.113*smooth(0,.66,v)+.038;
  const turn=s*(angle+(PI-angle)*f/PI);
  const e=1-pow(1-v,2.06);
  const w=48+84*e+extra,d=45+49*e+extra;
  const fold=1.43*sin(turn*8-.42)*sin(PI*v);
  const opening=(45*bell(f,.209)+4.15*bell(f-.238,.13))*v;
  const lift=(11.4*pow(abs(sin(turn)),5)+3.43*bell(f-1.17,.24))*v;
  return [(w+fold)*sin(turn),488+111*v-2.76*cos(turn)-opening-lift+10.7*smooth(1.74,3.02,f)*v,
    (d+fold)*cos(turn)+1+4*pow(max(0,cos(turn)),3)];
}

// 披肩上的音符和星月点缀，所有顶点都投射在实际披肩曲面上。
function cape(a){
  a.part('Cape',capeSkin);
  // 左右衣片只在后背相接，领结下方是真正的 V 形开口。
  for(const s of [-1,1]){
    a.surface(80,36,(u,v)=>capePoint(s*max(.00001,u*PI),v),{wrap:false,reverse:s<0,edge:3.32,ink,
      color:(p,n,u,v)=>blend(rgb(0x1b1935),rgb(0x555085),.51+.18*n[1]+.112*n[2]-.089*n[0]+.038*cos(TAU*u*5+.64)-.158*smooth(.81,1,v))});
    a.surface(65,18,(u,v)=>capePoint(s*max(.00001,u*PI),v,-2.83),{wrap:false,reverse:s>0,color:0x282344});
    seam(a,u=>capePoint(s*max(.00001,u*PI),1,.01),2.54,ink,capeSkin,91);
    seam(a,v=>capePoint(s*.0001,v,.92),2.45,0x211b31,capeSkin,35);
    seam(a,v=>capePoint(s*.0001,v,-1.71),2.1,0x201a36,capeSkin,36);
  }
  a.part('Cape_Stars',capeSkin);
  for(const s of [-1,1])for(const r of [.736,.791,.848,.906]){
    seam(a,u=>capePoint(s*max(.00001,u*PI),r,1.87),1.04,0xf1b968,capeSkin,93);
  }
  // 以画稿上的局部位置反解两维参数，星与月不被肩头曲率拉长。
  function onCape(x,y,lift=0){
    const s=x<0?-1:1;
    let t=s*.55,v=.441;
    for(let i=0;i<7;i++){
      const p=capePoint(t,v),b=capePoint(t+.001,v),c=capePoint(t,v+.001);
      const dx=b[0]-p[0],dy=b[1]-p[1],hx=c[0]-p[0],hy=c[1]-p[1],det=dx*hy-hx*dy;
      if(abs(det)<.0000005)break;
      t+=.001*((x-p[0])*hy-(y-p[1])*hx)/det;
      v+=.001*((y-p[1])*dx-(x-p[0])*dy)/det;
      t=s*min(1.15,max(.037,abs(t)));v=min(.85,max(.09,v));
    }
    return [x,y,capePoint(t,v)[2]+2.92+lift];
  }
  for(const [x,y,r] of [[-75,528,12.7],[-85.3,547.2,7.8],[-61,542,7.05]]){
    sparkle(a,(i,j,k)=>onCape(x+i,y+j,k),r,capeSkin);
  }
  crescent(a,(x,y)=>onCape(71+x,537+y,2),14.64,metal,capeSkin);
  for(const t of [-2.86,-2.29,-1.86,-1.14,-.678,-.315,.337,.643,1.08,1.84,2.31,2.86]){
    notes(a,(x,y,z)=>capePoint(t+x/112,.846+y/111,3.46+z),capeSkin,'single',.889);
  }
}

// 给裙摆的每个区域绑定相邻扇区。腰围保持相对稳定，裙脚随步伐摆动。
function dressSkin([x,y,z]) {
  const u=(Math.atan2(x,z)/TAU+1)%1*12,i=Math.floor(u);
  const f=smooth(617,710,y);
  return {Pelvis:1-f,['Skirt'+i]:f*(1-u+i),['Skirt'+(i+1)%12]:f*(u-i)};
}

// 藏青裙的后幅完整闭合，沿腰到下摆逐渐放出十六道压褶。
function skirt(t,v,extra=0){
  const phase=t*16+.31*sin(4*t)+.14*sin(v*PI);
  const fold=cos(phase),wave=cos(8*t);
  const r=61.23+120.4*v-1.84*sin(PI*v)+v*(3.12*fold+1.23*wave)+extra;
  const d=60+105*v+4.2*sin(PI*v)+v*(4.07*fold+1.23*wave)+extra;
  const y=617+v*178.27-v*(28.71*pow(sin(t),2)+2.26*fold+1.21*(1-cos(t)));
  return [r*sin(t),y,3+d*cos(t)];
}

// 乳白色内衬在外裙以下露出一圈荷叶褶。遮住内侧，俯仰旋转时不出现孔洞。
function hemShape(t,v) {
  // 褶尖收窄，褶面略鼓，正面能看出一瓣一瓣的翻边。
  const k=cos(t*20),r=123.0+v*74.5;
  const side=26.4*sin(t)*sin(t)+1.2*(1-cos(t));
  const y=716+v*(117-side)+v*v*(-5.01*k-1.42*cos(t*40)+.66*cos(t*7));
  const w=r+(-.82*k-.44*cos(t*40))*v;
  return [w*sin(t),y,w*.862*cos(t)];
}

// 给不同材质的下摆描边，使用环向的投影避免滚边在转角打结。
function trimCircle(a,point,radius,color,count,loop=false) {
  const path=[];
  for(let i=0;i<=count-(loop?1:0);i++)path.push(point((i/count-.5)*TAU));
  a.line(path,radius,color,dressSkin,{steps:count,sides:5,axis:[0,1,0],loop});
}

// 裙面和象牙白内衬。刺绣全部贴合真实褶皱，转到背面也能看到延续的纹样。
function gown(a) {
  a.part('Dress',dressSkin);
  // 下摆里层是封闭的衬裙，开口处也保留足够遮挡。
  a.loft([[613,48,50],[674,87,74],[735,115,97],[765,139,115],[778,150,126],[785,135,108],[792,.1,.1]],
    {color:paint(0xb399a0,0xe6d2d0,.04),warp:([x,y,z],t,v)=>[x,y-22*sin(t)*sin(t)*v,z]},36,16);
  a.surface(200,21,(u,v)=>hemShape((u-.5)*TAU,v),{
    color:(p,n,u,v)=>{
      const k=cos(u*TAU*20);
      // 褶心沿表面向内折，双侧留出较亮的缎面，靠裙身的上半段落入阴影。
      const lift=.073+.743*v+.094*n[1]+.117*n[2]-.082*k+.12*cos(v*TAU*1.09);
      const dent=bell(k+.99,.427)*bell(v-.761,.074);
      return blend(rgb(0xa67c78),rgb(0xfff7f1),lift-.162*dent-.23*bell(k-1,.21));
    },edge:2.7,ink});
  // 荷叶边往内卷回衬裙，仰视方向同样有完整的内衬和压线。
  a.surface(120,6,(u,v)=>{
    const t=(u-.5)*TAU,outer=hemShape(t,1),inner=[125*sin(t),786-2*cos(t),115*cos(t)];
    const point=blend(outer,inner,v);
    point[1]+=sin(v*PI)*4;
    return point;
  },{color:(p,n,u,v)=>blend(rgb(0x956f7a),rgb(0xe1c9c1),.21+.69*(1-v)),ink,edge:1.6});
  trimCircle(a,t=>hemShape(t,1),2.66,0x492f3d,214,true);
  trimCircle(a,t=>hemShape(t,.945),1.17,0xd4c2be,196,true);
  // 花边的折叠缝沿经向收细。
  for(let i=0;i<20;i++){
    const angle=i*TAU/20;
    // 每瓣内衬在外裙下面向内卷起一片阴影，收口沿弧线变窄，呈现手绘的明暗分面。
    a.surface(9,9,(u,v)=>{
      const x=u*2-1,mid=angle+PI/20;
      const t=mid+x*.051*(1-.132*v);
      const end=.835-.112*pow(x,2)-.061*pow(x,6)-.113*pow(sin(mid),2);
      const f=mix(.48,end,v);
      const p=hemShape(t,f);
      return [p[0]+.89*sin(t),p[1],p[2]+.79*cos(t)];
    },{wrap:false,color:(p,n,u,v)=>blend(rgb(0xaf9188),rgb(0xf0e2de),.127+.62*v)});
    const pts=[];
    for(let j=0;j<=5;j++)pts.push([...hemShape(angle,.42+j*.116),.46+1.57*j/5]);
    a.line(pts,1.34,0x886e6b,dressSkin,{steps:8,sides:5});
  }
  // 积叠的褶面比受光面低半档，保持藏青布料的哑光质感。
  a.surface(228,29,(u,v)=>skirt((u-.5)*TAU,v),{edge:2.64,ink,
    color:(p,n,u,v)=>{
      const t=(u-.5)*TAU,q=t*16+.31*sin(4*t)+.14*sin(v*PI);
      const shade=.283*pow(.5-.5*cos(q),4)*(.82+.16*v);
      const light=.526+.107*n[2]+.117*n[1]-.066*n[0]+.093*cos(q)-shade-.26*bell(v-.19,.116)-.11*bell(v-1,.059);
      return blend(rgb(0x16142c),rgb(0x574f83),light);
    }});
  // 内卷的藏青裙边遮住白色内衬的接合处。
  a.surface(151,6,(u,v)=>{
    const t=(u-.5)*TAU;
    return blend(skirt(t,1),skirt(t,.95,-7.6),v);
  },{color:midnight});
  trimCircle(a,t=>skirt(t,1),2.53,0x1c162c,232,true);
  a.part('Embroidery',dressSkin);
  // 三道细金线沿经线绕满一周，采用同样的角分辨率以防低精度模型闪烁。
  for(const [v,r,col] of [[.792,.98,0xe4ac68],[.843,1.02,0xf5bd72],[.894,1.19,0xf9c975]]){
    trimCircle(a,t=>skirt(t,v,2.13),r,col,232,true);
  }
  // 沿着十二个方位交替放置独立符头和连音符。图案只作服装装饰。
  for(let i=-6;i<6;i++){
    const t=TAU*i/12+.041-.082*sin(i*PI*.5);
    const kind=i%2?'pair':'single';
    const size=i%2?1.093:1.091;
    notes(a,(x,y,z)=>skirt(t+x/165,.835+y/179,3.83+z),dressSkin,kind,size);
  }
}

// 腰封上窄下宽，底缘在胸前形成朝下的锐角。以裙面为下限避免穿过外衣。
function corsetPoint(t,v,extra=0){
  const front=pow(max(0,cos(t)),3);
  const bottom=640.3+front*(40-25*abs(sin(t)))+1.2*cos(t);
  const top=592.5+1.73*cos(t);
  const y=mix(top,bottom,v),g=max(0,(y-617)/179.61);
  const w=62.44+16.82*v-1.26*sin(PI*v)+extra;
  const d=67.95+40*g+24.92*front*pow(v,2)+extra;
  return [w*sin(t),y,4+d*cos(t)];
}

// 腰封和三排横搭扣以实际厚度叠放，金属钮正面嵌一小块米白反光。
function waist(a){
  a.part('Corset','Pelvis');
  a.surface(100,24,(u,v)=>corsetPoint(u*TAU,v),{edge:3.17,ink,color:(p,n,u,v)=>{
    const f=.462+.152*n[2]+.115*n[1]-.086*n[0]-.21*bell(v,.23)+.037*cos(u*16*PI);
    return blend(rgb(0x11122b),rgb(0x504c7e),f);
  }});
  for(const v of [0,1])seam(a,u=>corsetPoint(u*TAU,v,.558),2.3,ink,'Pelvis',108,true);
  // 输入扣子正面坐标，迭代反解腰封表面深度。
  function frontAt(x,y){
    let t=x/69,v=(y-594)/82;
    for(let i=0;i<6;i++){
      const p=corsetPoint(t,v);
      v+=(y-p[1])/77;
      t+=(x-p[0])/65;
    }
    return corsetPoint(t,v)[2];
  }
  for(const y of [606,625.5,645.4]){
    seam(a,f=>{const x=(f-.5)*42;return [x,y,frontAt(x,y)+2.33];},1.7,metal,'Pelvis',15,false,[0,1,0],{edge:1.16,ink});
    for(const side of [-1,1]){
      const x=20.4*side,z=frontAt(x,y)+2.86;
      a.oval([x,y,z],[5.73,5.73,5.72],{edge:1.48,ink,color:metal},17,12);
      a.oval([x-.47,y-1.81,z+4.79],[3.46,2.41,1.39],{color:0xfff9e5},12,7);
    }
  }
  a.part('Waist_Chains',dressSkin);
  // 反解裙面的经纬坐标，把链条的投影做成微斜的圆弧，避免下垂时穿入裙褶。
  function place(x,y,lift){
    let v=(y-603)/168,t=Math.asin(min(.86,abs(x)/(65+115*v)))*Math.sign(x);
    for(let j=0;j<7;j++){
      const p=skirt(t,v);
      v=min(.62,max(0,v+(y-p[1])/166));
      t+=min(.12,max(-.12,(x-p[0])/66));
    }
    const [px,py,z]=skirt(t,v);
    const nearBelt=frontAt(min(65,abs(x)),min(y,652));
    return [x,y,max(z,nearBelt*smooth(75,49,abs(x)))+lift];
  }
  for(const s of [-1,1]){
    for(let j=0;j<2;j++){
      const line=[];
      for(let i=0;i<=41;i++){
        const t=i/41,q=PI*t;
        const x=63.8-(16.27+3.63*j)*cos(q)+4.3*sin(q);
        const y=649+4.2*t+(19.25+14.33*j)*sin(q);
        const point=place(s*x,y,3.43+2.73*sin(q));
        line.push(point);
        if(i%3===1)a.oval(point,[2.11,2.12,2.1],{color:0xffdf95},8,6);
      }
      a.line(line,1.89,metal,dressSkin,{edge:1.22,ink,sides:8,steps:50});
      for(const p of [line[0],line.at(-1)])a.oval(p,[3.12,3.12,2.73],{color:metal,edge:.94,ink},11,7);
    }
  }
}

// 上身与下摆共享正面 K 扣中轴，保持肤色、布面和刺绣网格分组清晰。
function buildOutfit(a){
  blouse(a);sleeves(a);cape(a);necktie(a);gown(a);waist(a);
}

return {buildOutfit};
})();

// 封装 steps 部件。
const KG_steps=(()=>{
const {PI,TAU,sqrt,max,sin,cos,bell,mix,pow,sp,smooth,paint,blend,rgb,curve,sub,add,mul,unit,frame,between,along,U} = KG_atelier;
const {sides,legAxis,kneeBend} = KG_rig;

// 从安全裤里面的衔接面向下放样小腿，保留膝盖与脚踝的转动。
function leg(a,id,s) {
  const thigh='Thigh'+id,knee='Shin'+id,foot='Foot'+id;
  // 过渡区不超过实际小腿长度，弯腿时脚踝保持圆润。
  const skin=p=>p[1]<818?between(thigh,knee,kneeBend(p[1])):between(knee,foot,smooth(847,874,p[1]));
  // 裤口以下保留完整的小腿。向上逐渐内收的连接段始终藏在安全裤内，抬腿时不和布面争抢深度。
  a.loft([[765,6,6,2,51*s],[778,27,27.4,2,51*s],[788,33.5,34.3,2,51*s],[806,34,35.1,1,52.7*s],[823,32.1,36,-2,53.2*s],[850,28.93,29.4,-2,53*s],
    [869,26.8,29,1,53*s],[884,24,32,4,53*s],[890,7,9,3,53*s]],
    {skin,tone:1,color:(p,n)=>blend(rgb(0xe3a397),rgb(0xffece2),.612+.13*n[1]+.089*n[2]-.32*bell(p[1]-831,17)),edge:3.86,ink:0x4a3539},25,25);
}

// 圆头搭带鞋，用连续的鞋楦放样，前掌平整落在地面。
function shoe(a,id,s) {
  // 脚掌抬起时，前端鞋楦随趾骨轻微弯折。
  const foot=p=>between('Foot'+id,'Toe'+id,smooth(22,51,p[2]));
  const ink=0x282031;
  // 鞋楦前宽后窄，后跟加高，向前脚尖平滑过渡。
  function form(t,r,f,dy) {
    const l=cos(t);
    const x=53*s+(31.85+5.55*l)*sp(sin(t),.95)*r;
    const y=dy+f*(9.1*l+4.65+2.42*sin(t)*sin(t));
    return [x,y,6+49.5*sp(l,.94)*r];
  }
  const profile=[[.012,0,901.5],[.678,0,901.2],[.924,.023,897.8],[1.002,.078,891.8],[1.03,.18,885],
    [1.012,.55,878],[.937,1,867],[.843,1.27,863],[.795,1.31,863],[.75,1.33,866],[.1,1.39,883]];
  // 浅口鞋面向内翻边，真正包住脚踝。
  a.surface(36,16,(u,v)=>form(u*TAU,...curve(profile,v)),{reverse:true,
    skin:foot,edge:p=>3.52-.68*smooth(895,901,p[1]),ink,color:(p,n,u,v)=>blend(rgb(0x191632),rgb(0x534d7d),.58+.21*n[1]+.105*n[2]-.09*n[0]+.08*bell(v-.55,.16))});
  a.loft([[896,29.5,44.5,6,53*s],[898.64,30.2,45.8,6,53*s],[901.5,28.4,43,6,53*s],[904.5,20.4,39,6,53*s],[904.61,.1,.1,6,53*s]],
    {skin:foot,exponent:.85,color:0x211a2e},30,7);
  // 鞋口滚线和鞋面横带。
  const rim=[];
  for(let i=0;i<32;i++)rim.push(form(i*TAU/32,.932,1.09,864.3));
  a.line(rim,2.01,0x292039,foot,{axis:[0,1,0],loop:true,steps:40,sides:6});
  const strap=[];
  for(let i=0;i<=12;i++){
    const t=PI*(i/12-.5);
    strap.push([s*(52.7+27.43*sin(t)),873.87-10.12*cos(t)-1.76*s*sin(t),24.35+12.76*cos(t),3.73,3.11]);
  }
  a.sweep(strap,{color:0x403b64,edge:2.2,ink,skin:foot,axis:[0,1,0]},14,26);
  for(const d of [-1,1])a.line(strap.map(([x,y,z])=>[x,y+d*4,z+1.8]),1.47,0x221b30,foot,{steps:20,sides:6,axis:[0,1,0]});
  // 鞋带落在鞋边内侧，扣子朝斜前方，正面和侧面都能看到金边与瓷白扣芯。
  a.oval([s*80.31,872.03-1.06*s,26.18],[6.08,6.33,6.24],{skin:foot,color:paint(0x856050,0xffedc6),edge:1.95,ink},16,10);
  a.oval([s*82.76,871.89-1.06*s,29.39],[5.12,5.28,4.13],{skin:foot,color:paint(0xbd7748,0xffde8d,.16),edge:.81,ink:0x895d47},13,9);
  a.oval([s*84.21,870.05-1.06*s,33.21],[1.31,1.38,1.14],{skin:foot,color:0xfffdfa},9,6);
  a.oval([s*46.1,889.6,56.53],[2.48,1.61,1.09],{skin:foot,color:0x837ba4},11,6);
  a.oval([s*54.6,888.2,56.47],[1.24,1.17,1.13],{skin:foot,color:0x7874a0},9,5);
}

// 将下肢和鞋面注册为可独立编辑的网格。
function buildSteps(a){
  // 以足弓为旋转中心设置轻微内八，网格与法线统一变换，双脚仍共用水平支撑面。
  for(const [part,build] of [['Legs',leg],['Shoes',shoe]]){
    a.part(part);
    for(const [id,s] of sides){
      const {p,n}=a.mesh,start=p.length;
      build(a,id,s);
      const k=part==='Shoes'?-.139*s:0;
      for(let i=start;i<p.length;i+=3){
        const x=p[i]-53*s*U,z=p[i+2];
        p[i]=(53*s+legAxis(s))*U+x*cos(k)+z*sin(k);
        p[i+2]=z*cos(k)-x*sin(k);
        const nx=n[i],nz=n[i+2];
        n[i]=nx*cos(k)+nz*sin(k);n[i+2]=nz*cos(k)-nx*sin(k);
      }
    }
  }
}

return {buildSteps};
})();

// 封装 shorts 部件。
const KG_shorts=(()=>{
const {PI,TAU,sin,cos,abs,max,min,mix,blend,rgb,paint,smooth,sat,curve,section} = KG_atelier;
const {kneeBend} = KG_rig;
// 与泡袖呼应的棉布里衬，裤口留一圈淡紫色包边。
const palette={cloth:0xfff8ef,shade:0xc5aaba,band:0xe6daed,edge:0x877197,ink:0x56405e,glow:0xffedc0,threads:0xa487ad};

// 控制腰围、膝部和收口，行走和落座时采用相同的骨架。
const center=0,split=693,bottom=788;
const waistRows=[[629,69,56],[634,73,60],[643,74,61],[650,77,62],[655,83,62.7],
  [663,88,63],[681,95.4,62],[693,99,60]];
const legRows=[[693,47.5,51.5,58],[715,48.5,52.1,54.9],[736,49.4,51.49,54.5],
  [755,50.7,50.35,54],[770,51.8,48.5,52],[776,51.64,46.4,49],
  [783,51.42,46.13,48.58],[788,51.4,45.36,47.6]];
// 中间的拼接点共享左右腿权重，抬腿时不裂开。裤脚随膝盖移动。
function bind([x,y]){
  const f=smooth(664,725,y),g=kneeBend(y);
  // 拼接带向膝盖逐渐收窄，防止一条裤腿把另一侧的裤脚带偏。
  const width=mix(19,4,smooth(703,759,y)),t=smooth(-width,width,x-center);
  if(!f)return 'Pelvis';
  if(!g)return {Pelvis:1-f,ThighL:f*t,ThighR:f*(1-t)};
  return {ThighL:t*(1-g),ThighR:(1-t)*(1-g),ShinL:t*g,ShinR:(1-t)*g};
}

// 松紧腰和裤身共享接缝位置。从前腰正中向两侧各自采样。
function yoke(t,y,lift=0){
  const [,w,d]=section(waistRows,y);
  const folds=(1.24*cos(14*t)+.94*cos(25*t+.27))*smooth(642,655,y)*smooth(692,667,y);
  const r=folds+lift;
  return [center+(w+r)*sin(t),y-2.34*cos(t)*smooth(693,640,y),1+(d+r)*cos(t)];
}

// 把上片的半圈腰围连续过渡为一整只裤管，约四分之一周的长度分给内侧接缝。
function panel(side,u,y,lift=0) {
  const turn=TAU*(u-.5),v=sat((y-split)/(bottom-split));
  const theta=PI*sat((u-.125)/.75),inset=sat((.125-min(u,1-u))/.125);
  const [,cx,w,d]=section(legRows,y);
  const link=smooth(0,.53,v),bend=smooth(0,.71,v);
  const fold=(1.23*cos(turn*5+.58*v)+.78*sin(8*turn-1.6*v)+.48*cos(12*turn+.13))*sin(PI*v);
  const radius=lift+fold;
  const x=mix((99+lift)*sin(theta),cx+(w+radius)*cos(turn),link);
  const z=mix((60+lift)*cos(theta)*(1-inset),-(d+radius)*sin(turn),bend);
  return [center+side*x,y+11.7*inset*(1-link)+1.74*cos(turn)*smooth(.47,.95,v),1+z];
}

// 主题色与柔和的布褶明暗写入顶点，预览与不同软件中的颜色保持一致。
function fabric(base,shade,highlight=.08) {
  const lo=rgb(shade),hi=rgb(base);
  return (p,n,u,v)=>{
    const topLight=(.16*max(0,n[1])+.13*max(0,n[2])-.098*n[0]);
    const crease=.043*cos(15*TAU*u+v*2.24)+.04*sin(9*TAU*u+.8*v);
    const weight=.622+topLight+highlight+crease-.16*smooth(670,649,p[1]);
    return blend(lo,hi,weight);
  };
}
// 细滚边和折缝全部沿真实曲面走线，直线段也按曲率细分。
function thread(a,fn,width,color,count=60,loop=true){
  const points=[];
  for(let j=0;j<count+(loop?0:1);j++)points.push(fn(j/count));
  a.line(points,width,color,bind,{steps:count,sides:5,axis:loop?[0,1,0]:[0,0,1],loop});
}
// 腰头用带厚度的截面卷进内壁，沿外侧加两道车线与竖向松紧褶。
function belt(a,p){
  const bands=[[648,-.5],[647,2.46],[643,3.3],[633,3.45],[629,2.6],[628,.45],[629,-2.42],[641,-2.7],[649,-2.34]];
  // 返回外翻腰边上的任意点。前后腰略有高低差。
  function elastic(u,v){
    const [y,h]=curve(bands,v),t=TAU*u;
    return yoke(t,y,h+.46*cos(t*42)*sin(PI*v));
  }
  a.surface(130,20,elastic,{reverse:true,color:(q,n,u,v)=>{
    const k=.648+.172*n[2]+.152*n[1]-.092*n[0]+.09*cos(42*u*TAU)-.45*smooth(.62,.88,v);
    return blend(rgb(p.ink),rgb(p.band),k);
  },edge:1.65,ink:p.ink});
  for(const [y,r,c] of [[631.8,.87,p.glow],[643.3,1.04,p.edge],[647.6,1.21,p.ink]]){
    thread(a,u=>yoke(u*TAU,y,3.51),r,c,92);
  }
}
 
// 布料有独立的内壁和包边，用同一副腿部骨骼保证腰头与裤脚连续变形。
function buildShorts(a){
  const p=palette;
  a.part('Bloomers',bind);
  const cloth=fabric(p.cloth,p.shade,.087);
  const inner=fabric(blendColor(p.shade,p.cloth,.33),p.ink,.016);
  // 顶部留给宽腰带，一圈连续圆弧连接两边裤管。
  const columns=a.detail<.7?60:96;
  a.surface(columns/a.detail,24,(u,v)=>yoke(TAU*u,mix(635,split,v)),{color:cloth,edge:2.05,ink:p.ink});
  a.surface(columns/a.detail,16,(u,v)=>yoke(TAU*u,mix(640,split,v),-1.81),{color:inner,reverse:true});
  belt(a,p);
  for(const side of [1,-1]){
    const reverse=side<0;
    // 裤片的首圈与上片对齐，松量逐渐移到外侧。四分之一圈处分片数保持整数。
    const cols=a.detail<.7?40:64;
    a.surface(cols/a.detail,28,(u,v)=>panel(side,u,mix(split,bottom,v)),{color:cloth,reverse,edge:1.86,ink:p.ink});
    a.surface(cols/a.detail,17,(u,v)=>panel(side,u,mix(split,bottom,v),-1.77),{color:inner,reverse:!reverse});
    // 翻折裤脚和嵌条在前后连续，内圈略窄以保持厚度。
    const fold=[[769,.11],[770.5,2.6],[773,3.22],[782,3.19],[786.5,2.84],[788.2,.37],[787.2,-1.96],[781,-2.07],[778,-1.62]];
    a.surface(cols/a.detail,14,(u,v)=>{
      const [y,r]=curve(fold,v);
      return panel(side,u,y,r);
    },{reverse,color:fabric(p.band,p.edge,.193),edge:1.71,ink:p.ink});
    for(const [y,r,c] of [[770.2,.94,p.edge],[773.4,.64,p.cloth],[783.6,.66,p.cloth],[787.45,.96,p.ink]]){
      thread(a,u=>panel(side,u,y,3.3),r,c,68);
    }
    // 裤腿外侧的双线压缝。
    for(const line of [-.013,.013]){
      thread(a,t=>panel(side,.5+line,mix(split,769,t),1.18),.69,p.threads,23,false);
      thread(a,t=>yoke(side*(PI/2+line*3),mix(648.6,split,t),1.17),.67,p.threads,17,false);
    }
  }
}

// 把混合色转成整数供通用上色函数使用。
function blendColor(a,b,t){
  const [r,g,z]=blend(rgb(a),rgb(b),t).map(Math.round);
  return (r<<16)|(g<<8)|z;
}

return {buildShorts};
})();

// 封装 motion 部件。
const KG_motion=(()=>{
const {sin,cos,PI,TAU,abs,min,max,hypot,sat,smooth,sub,unit,xyz,paper,U} = KG_atelier;
const {sides} = KG_rig;

// 站姿的角色中心、步幅和座面距地均使用米。一个步行循环内左右各落脚一次。
const walking={seconds:1.08,distance:172*U,steps:2};
const seatLevels={Bench:.4895,Sofa:.599,Floor:0};
const sittingMeshes=['Dress','Embroidery','Waist_Chains','Bloomers','Hair_Flow'];
// 坐下时褶皱向两边铺开，保留布面厚度和前襟的刺绣，不把裙摆当刚性壳。
function compress(name,[x,y,z],floor) {
  const rel=y-619;
  // 腿抬起后，裤片后侧逐渐贴平在坐垫上方，裤脚和膝盖仍由同一组关节带动。
  if(name==='Bloomers'){
    const seat=smooth(659,698,y)*smooth(775,731,y)*smooth(-15,-53,z);
    // 贴身腰头向内收，弯膝后被撑起的布面在膝盖上方摊平。
    const waist=smooth(702,654,y);
    const tuck=smooth(689,651,y)*smooth(-6,-39,z);
    const lap=(floor?15.4-8*smooth(769,786,y):4.1)*smooth(711,746,y)*smooth(12,54,z);
    return [x*(1-.13*waist),y-1.77*seat-8.5*waist*smooth(-18,-52,z),z*(1-.14*waist)+9.1*tuck+(floor?8.1:13.16)*seat-lap];
  }
  if(name==='Hair_Flow') {
    const s=smooth(502,777,y);
    return [x*(1+s*(floor?.094:.071)),y-(floor?68:69)*s,z+s*(8-13*smooth(-120,-170,z))];
  }
  if(y<617)return [x,y,z];
  const center=smooth(8,93,z),v=sat(rel/200),side=smooth(0,90,abs(x));
  if(floor) {
    const lap=smooth(56,122,z)*smooth(150,68,abs(x));
    // 后摆与地毯相接的弧段多收约三毫米，前幅保留膝盖上方的宽松量。
    const lift=(.461+.255*lap+.0157*smooth(-13,-112,z))*rel;
    const k=smooth(619,680,y),fold=smooth(670,785,y);
    // 在双膝上方留出布料厚度，外裙、内衬和绣片保持相对层次。
    const kneeRoom=11.8*smooth(34,100,z)*smooth(174,96,abs(x))*k*smooth(818,739,y);
    return [x*(1+.21*v),y-lift+v*side*5-center*15*k*(1-fold)-kneeRoom,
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
  // 对所有相关网格同时写入形态键，保证裙边、刺绣和链条贴合。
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
    // 发链与末端音符分段摆动，头部起势时跟随，停止后再回到垂直。
    if(!breathOnly){
      const factor=swayOnly?2.3:walk?1.3:1;
      turn('Chain',.052*sin(wave-.227)*factor,-.014*sin(wave+.21),.042*sin(wave-.1)*factor);
      turn('ChimeTip',.041*sin(wave-.725)*factor,.026*sin(wave-.42)*factor,.037*sin(wave-.63)*factor);
      turn('Headband',.003*sin(wave-.6),0,.003*sin(wave-.43));
      turn('HairBow',.014*sin(wave-.56),.025*sin(wave-.26),.021*sin(wave-.58));
    }
    // 单独的轻摇动画只驱动上身、发饰与发梢。
    if(swayOnly){
      turn('Head',.018*sin(phase*2),.117*sin(phase),.062*sin(phase-.27));
      turn('Chest',0,.029*sin(phase-.29),0);
      for(const [id,s] of sides){
        turn('Hair'+id,0,.045*sin(phase-.45),.033*sin(phase-.64));
        turn('HairMid'+id,-.021*sin(phase),.017*cos(phase),.049*sin(phase-.91));
        turn('HairTip'+id,-.022*cos(phase),.027*sin(phase),.059*sin(phase-1.22));
        turn('Curl'+id,.031*cos(phase-.13),0,.035*sin(phase-1.33));
      }
      continue;
    }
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
    turn('Fringe',-.017*sin(wave-.59)-.018*lead,0,.009*sin(wave-1.12));
    for(const [id,s] of sides){
      // 披肩随上臂抬起，卷发末端与肩膀保持错位。
      turn('Cape'+id,(walk?s*.089*swing:0)-.15*go,0,s*(.011*sin(phase-.5)+.05*go));
      turn('Curl'+id,-.024*cos(wave-1.22),0,s*.026*sin(wave-1.39));
      // 头发的波峰比头部动作晚到，末梢振幅略大。
      turn('Hair'+id,-.025*cos(wave-.43)-.049*lead,.017*sin(wave),s*.013*sin(wave));
      turn('HairMid'+id,-.025*cos(wave-.77),0,s*.027*sin(wave-.63));
      turn('HairTip'+id,-.036*cos(wave-1.15),0,s*.043*sin(wave-.99));
      turn('SideLock'+id,.025*sin(wave-.7),0,.023*sin(wave-.24));
      // 肩、肘和腕部略有相位差。坐下时手臂向前收，掌心落在膝上。
      turn('Arm'+id,(walk?s*.29*swing:.026*sin(wave))-(floor?.701:.513)*go-.22*lead,
        -.056*s*go,s*(.017+.029*sin(wave)-.202*go+.13*lead));
      turn('Elbow'+id,-.034-(walk?.076*(1+s*swing):.015*b)-(floor?.522:.453)*go,0,-s*.23*go);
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
          // 脚尖向前滑出，腿接近伸直时收住膝高，避免落座后膝盖把前裙顶起。
          const height=215+shift-soleHeight(model,angle);
          const limit=Math.sqrt(Math.max(0,171.68**2-height*height));
          const travel=-5+176.1*go+218*go*go*(1-go);
          const end=solveLeg(height,Math.min(limit,travel));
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
    // 呼吸时胸前的领结和衬布一起微动。
    turn('CollarBow',-.009+.009*cos(wave-.63),0,.016*sin(wave-.87));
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
    ['Idle',6.4,'idle'],['Blink',.65,'blink'],['Breathe',3.2,'breath'],['Chime',3.6,'sway'],['Walk',walking.seconds,'walk'],
    ['SitBench',1.48,'seat',seatLevels.Bench],['BenchIdle',3.2,'seatHold',seatLevels.Bench],
    ['SitSofa',1.58,'seat',seatLevels.Sofa],['SofaIdle',3.2,'seatHold',seatLevels.Sofa],
    ['SitFloor',1.32,'floor'],['FloorIdle',3.2,'floorHold']
  ];
  model.animations=clips.map(args=>clip(T,model,...args));
  model.userData={unit:'m',height:1.25,forward:'+Z',up:'+Y',pivot:'feet',walking,seatLevels,seatTravel:426*U};
}

return {buildMotion,seatLevels,walking};
})();

// 封装 kimi 部件。
const KG_kimi=(()=>{
const {Atelier} = KG_atelier;
const {buildHair} = KG_hair;
const {buildHeadwear} = KG_crown;
const {buildOutfit} = KG_outfit;
const {buildShorts} = KG_shorts;
const {buildSteps} = KG_steps;
const {buildMotion} = KG_motion;
const {setSkinTone} = KG_skin;
const {rig} = KG_rig;
const {buildFace,addBlink} = KG_face;

// 宿主传入自己的 Three.js 实例，角色不创建窗口、计时器或渲染器。
function createKimiGirl(T,options={}) {
  const detail=options.detail??1;
  if(!Number.isFinite(detail)||detail<.42||detail>1.5)throw RangeError('模型精度范围为 0.42 至 1.5');
  const a=new Atelier(T,detail);
  rig(a);
  buildFace(a);
  buildHair(a);
  buildHeadwear(a);
  buildOutfit(a);
  buildSteps(a);
  buildShorts(a);
  const model=a.finish(options.ambient!==false);
  addBlink(T,model);
  buildMotion(T,model);
  setSkinTone(model,options.skinTone);
  return model;
}

return {createKimiGirl};
})();

// 封装 controller 部件。
const KG_controller=(()=>{
const {createKimiGirl} = KG_kimi;
const {setSkinTone} = KG_skin;
const {walking,seatLevels} = KG_motion;

// 每个行为可以由多个标准剪辑组成，落座结束后只循环保持姿态的部分。
const actions={
  Stand:[],Idle:['Idle'],Walk:['Walk'],Bench:['SitBench','BenchIdle'],
  Sofa:['SitSofa','SofaIdle'],Floor:['SitFloor','FloorIdle'],
  Blink:['Blink'],Breathe:['Breathe'],Chime:['Chime']
};

// 给 Three.js 场景复用的控制器。时间只由宿主传入，隐藏或暂停时不消耗帧。
function createActor(T,{detail=.52,model=null,height=1.25,skinTone=null}={}) {
  model??=createKimiGirl(T,{detail});
  if(skinTone)setSkinTone(model,skinTone);
  const container=new T.Group();container.name='KimiGirlActor';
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
export const {createActor,actions}=KG_controller;
export const {walking,seatLevels}=KG_motion;
export const {skinPalette,setSkinTone}=KG_skin;
export const {createKimiGirl}=KG_kimi;
