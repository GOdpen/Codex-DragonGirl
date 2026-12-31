// 豆包娘 · 小屋用独立模块。由 source/build-room.mjs 按依赖顺序生成。

// 封装 shade 部件。
const DG_shade=(()=>{
// 只在创建网格时计算柔和的接触阴影。导出 GLB 后仍保留衣领、发束与皮肤之间的明暗关系。
const W=151,H=195,D=137,STEP=5;
const origin=[72,6,73],ratio=700/STEP;
const skip=new Set(['Eyes','Laces','Knits']);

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
    const factor=({Face:.47,Ears:.32,Hair_Crown:.066,Hair_Bob:.093,Hair_Part:.042,Shoes:.42,Sweater:.55})[piece.name]??.49;
    for(const range of piece.ranges){
      if(range.count<74)continue;
      const ao=exposure(cells,piece,range,rays);
      for(let i=0;i<range.count;i++){
        const j=(range.start+i)*3;
        // 后脑上多束发根彼此贴合。共用的暗部不在搭接处重复压暗。
        const y=905-700*piece.p[j+1],z=700*piece.p[j+2];
        const smooth=Math.max(0,Math.min(1,(y-270)/136));
        const weight=smooth*smooth*(3-2*smooth);
        const merge=piece.name==='Hair_Crown'||piece.name==='Hair_Bob';
        const h=merge&&z<-16?.3+.7*weight:1;
        const d=h*ao[i]*factor*(range.tone?(piece.name==='Face'?.095:.29):1);
        piece.c[j]*=1-d*.88;piece.c[j+1]*=1-d*1.025;piece.c[j+2]*=1-d*.74;
      }
    }
  }
}

return {shade};
})();

// 封装 skin 部件。
const DG_skin=(()=>{
// 色卡是面部基准色。耳廓、腮红、眉色、手与腿各自保留原有的明暗差和线稿。
const skinPalette=[
  {name:'原画',hex:'#ffe9df'},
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
const DG_atelier=(()=>{
const {shade} = DG_shade;

// 坐标以用户的 1671 × 941 画风稿的归一化标尺为准，横轴原点在正面中央，纵轴向下，深度朝前。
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
    this.T=T;this.detail=detail;this.root=new T.Group();this.root.name='DoubaoGirl';
    this.bones=[];this.joints={};this.anchor={};this.pieces=[];this.lookup=new Map();
    this.ink=0x392c3c;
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
  // 在三维曲线路径上放样，用双半径控制短发、手臂、袖口和鞋带的厚度。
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
    mat.name='Cocoa_Ink';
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
const DG_rig=(()=>{
const { TAU,sin,cos } = DG_atelier;

// 左右按角色自身确定，正视图中角色左耳在观者右手边。
const sides=[['L',1],['R',-1]];
// 画稿中的重心在中线左边约两个像素。
const legAxis=s=>s*57-1.5;

// 关节使用设定图中的实际旋转中心。短发与肩膀独立，裙褶环绕髋部。
function rig(a) {
  a.joint('Root',null,[0,905,0]);
  a.joint('Pelvis','Root',[0,674,-3]);
  a.joint('Spine','Pelvis',[0,605,0]);
  a.joint('Chest','Spine',[0,527,2]);
  a.joint('Neck','Chest',[0,463,1]);
  a.joint('Head','Neck',[0,413,-2]);
  a.joint('Fringe','Head',[27,127,97]);
  a.joint('Nape','Head',[0,311,-159]);
  for(let i=0;i<12;i++){
    const t=i*TAU/12;
    a.joint('Skirt'+i,'Pelvis',[82*sin(t),652,73*cos(t)+6]);
  }
  // 前鬓、耳后两层发尾分开控制，走路时外层比内层稍慢。
  for(const [id,s] of sides){
    a.joint('Lock'+id,'Head',[s*134,218,81]);
    a.joint('Bob'+id,'Head',[s*152,260,-35]);
    a.joint('End'+id,'Bob'+id,[s*154,376,-62]);
    a.joint('Arm'+id,'Chest',[s*74,503,-3]);
    a.joint('Elbow'+id,'Arm'+id,[s*112,578,-6]);
    a.joint('Hand'+id,'Elbow'+id,[s*141,653,0]);
    const x=legAxis(s);
    a.joint('Thigh'+id,'Pelvis',[x-5*s,690,-1]);
    a.joint('Shin'+id,'Thigh'+id,[x+s,784,2]);
    a.joint('Foot'+id,'Shin'+id,[x,862,-6]);
    a.joint('Toe'+id,'Foot'+id,[x,887,30]);
  }
}

return {legAxis,rig,sides};
})();

// 封装 face 部件。
const DG_face=(()=>{
const {sin,cos,PI,TAU,abs,max,min,sqrt,pow,blend,rgb,bell,section,mix,smooth,curve,sub,xyz,paper} = DG_atelier;
const {sides} = DG_rig;

// 横轴半径、面中最前点和后脑深度分别来自系列稿正面与侧面，脸颊单独加密。
const jaw=[
  [110,.45,1,-1],[127,62,52,-59],[144,97,78,-114],[167,126,98,-154],
  [214,144,125,-169],[252,151,139,-165],[286,151,141,-157],[312,149,142.2,-150],
  [323,152,143.5,-146],[332,148,149,-143],[342,147,161,-135],[352,149,166,-129],
  [365,150,169,-120],[380,147,167.4,-108],[397,137,159,-95],[409,124,149,-76],
  [418,106,139,-58],[426,86,125,-32],[432,63,110,-7],[436.5,39,94,21],[439,.34,62,61.5]
];

// 眼窝沿横向微收，眼珠贴合曲面的弧度，正交侧视仍有清楚的半睁眼。
function faceDepth(x,y){
  const [,w,f,b]=section(jaw,y);
  const t=min(.999999,abs(x)/w),s=sqrt(1-t*t);
  const base=(f+b)/2+(f-b)/2*s;
  const orbital=111-.538*(abs(x)-39)-.00084*pow(abs(x)-68,2)+.008*(y-313);
  // 接近耳侧时用另一段椭圆衔接，避免眼尾之后的深度反向，引出多余轮廓线。
  const cx=.78*w,cz=111-.538*(cx-39)-.00084*pow(cx-68,2)+.008*(y-313);
  const side=(f+b)*.5+(cz-(f+b)*.5)*s/.62578;
  const influence=smooth(0,54,abs(x))*smooth(204,270,y)*smooth(431,383,y);
  return mix(base,mix(orbital,side,smooth(.768,.89,t)),influence);
}

// 暖调肤色的边缘阴影、发际线暗部和两侧的面颊反光。
function faceColor([x,y,z],n){
  const rim=smooth(395,441,y)*.33+smooth(91,154,abs(x))*.22;
  let c=blend(rgb(0xffebe1),rgb(0xf2c9c0),rim);
  c=blend(c,rgb(0xeda596),.48*bell(y-160-.0048*(x-25)**2,17)*smooth(341,239,y));
  c=blend(c,rgb(0xfcb7a1),.19*bell(y-(x<0?279:273),10)*bell(abs(x)-77,39));
  const glow=bell(abs(x)-113,38)*bell(y-(x<0?384:374),26);
  return blend(c,rgb(0xff9e91),.358*glow);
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
    const h=y+Math.max(.1,r)*(layer>5?.936:1)*cos(ang);
    const depth=faceDepth(s*min(129,x),h)-.58*max(0,x-129);
    return [s*x,h,depth+layer+1.4*sin(ang)+(s<0&&layer>5?8.4*smooth(119,159,x):0)];
  },{reverse:s<0,color,tone:a.mesh.name==='Face'?3:0});
}

// 两侧耳廓有独立厚度。外缘翘起、耳窝内凹，向脸侧自然倾斜。
function ear(a,s) {
  const rows=[[0,.001,8],[.1,.19,8.9],[.26,.40,14],[.36,.57,19.7],[.46,.77,19],
    [.58,.951,12],[.68,1,4],[.75,.974,-3],[.84,.84,-11],[.94,.49,-18],[1,.001,-20]];
  a.surface(58,32,(u,v)=>{
    const [,w,z]=section(rows,v),t=u*TAU;
    const l=w*sin(t),h=-w*cos(t);
    const r=41*l-7*h,depth=z-5*bell(l+.27,.21)*bell(h-.16,.24);
    return [s*(164+.84*r+.542*depth),341+38.6*h-6.2*l,-39-.73*r+.82*depth];
  },{reverse:s>0,tone:1,edge:(p,n,u,v)=>4.04*smooth(.26,.41,v),ink:0x62383c,
    // 一条淡桃色折痕放在耳窝内侧，外圈与脸颊在同一色系中。
    color:(p,n,u,v)=>{
      const shade=smooth(.39,.17,v)*(.48+.24*cos(u*TAU)-.21*sin(u*TAU));
      const c=blend(rgb(0xffe5d9),rgb(0xf3a28e),shade+.13*smooth(.62,.89,v));
      return blend(c,rgb(0xc66650),.46*bell(v-.26,.077)*bell(u-.90,.187));
    }});
}

// 面部完全无嘴，眼皮、眼睛、眉梢和短腮红都有实际的几何位置。
function buildFace(a){
  a.part('Ears');
  ear(a,1);ear(a,-1);
  a.part('Face');
  a.surface(164,96,(u,v)=>{
    const y=110+329*(1-cos(PI*v))*.5,[,w,f,b]=section(jaw,y);
    const t=u*TAU,x=w*sin(t),h=cos(t);
    return [x,y,h>=0?faceDepth(x,y):(f+b)/2+(f-b)/2*h];
  },{color:faceColor,tone:1,
    // 斜侧面眼窝收薄，保证脸颊初显隆起处不出现内描边。
    edge:([x,y,z])=>4.35-4.22*smooth(78,113,z)*smooth(234,283,y)*smooth(424,407,y)*smooth(.44,7.78,abs(x))*smooth(91,64,abs(x)),
    ink:([x,y,z],n)=>blend(rgb(0x613940),rgb(0xffe5db),smooth(5,17,abs(x))*smooth(92,62,abs(x))*smooth(76,105,z)*smooth(235,280,y)*smooth(424,398,y))});
  eyelid(a,-1,[[45,244,.22],[49,243,3.5],[64,241.6,4.65],[85,244,3.7],[112,251,.2]],0x85565b,2.56);
  eyelid(a,1,[[39,240,.25],[43,238.1,3.42],[59,235.6,4.65],[81,237.3,3.7],[108,244.85,.2]],0x87565a,2.56);
  // 两颊的短线顺着皮肤延展，近看保留温暖的浅桃色。
  for(const [s,x,y] of [[-1,107,385],[-1,93,387],[1,103,374],[1,115,374]]){
    irisDisc(a,s,x,y,2.42,8.44,0xffbaaa,1.83,s*.51,18,4);
  }
  a.part('Eyes');
  for(const [id,s] of sides){
    const right=s>0,cx=right?82:81,cy=right?317:324;
    const outline=right?
      [[47,284],[40.5,293],[37.3,307],[38.45,324],[44,339],[52,349],[64,356.5],[80,360.6],[97,359.3],[111.3,352.8],[120.4,342],[125,327],[126,310],[122,293],[91,288],[63,284]]:
      [[46,289],[39,299],[37.7,315],[39.6,331],[44.5,344],[52.8,355.7],[64,362.7],[81,366.4],[98,365],[111,359],[120.3,347],[125.2,332],[125,316],[121,302],[93,295],[64,289]];
    // 深色轮缘、茶棕渐变和两块大小不一的反光共用同一椭圆眼型。
    function iris(scaleX,scaleY,raise,tint,layer) {
      a.surface(64,13,(u,v)=>{
        const [wide,high]=curve(outline,u,true),t=.002+.998*v;
        const x=s*(cx+(wide-cx)*t*scaleX),y=cy+(high-cy)*t*scaleY+raise;
        return [x,y,faceDepth(x,y)+layer];
      },{reverse:s<0,color:tint});
    }
    iris(1,1,0,(p,n,u,v)=>blend(rgb(0x664047),rgb(0x341e2b),.92*smooth(.866,1,v)),2.27);
    iris(.873,.861,.18,([x,y],n,u,v)=>{
      const l=abs(x)-cx,h=y-cy-.13*l;
      const color=blend(rgb(0x4a2c39),rgb(0xb27c6e),.048+.891*smooth(-24,36,h));
      return blend(color,rgb(0x573342),.117*smooth(.79,1,v)+.11*bell(l-27,15));
    },3.72);
    const warm=(p,n,u,v)=>blend(rgb(0xfffeff),rgb(0xf4e7e5),.11+.51*v);
    const pale=(p,n,u,v)=>blend(rgb(0xf3c4ae),rgb(0xd99f90),.22+.27*v);
    irisDisc(a,s,right?81.9:78, right?302.4:308.6,21.1,14.32,warm,4.95,s*.144,44,7);
    irisDisc(a,s,right?79.7:79.4, right?345.3:351.28,18.22,9.34,pale,4.96,s*.086,42,6);
    const lashes=right?
      [[35,286.2,.5],[37.7,286.1,6.39],[45.6,285.6,8.3],[64,285.8,8.95],[83,287.1,8.93],[107,290.3,8.69],[132,294.5,8.55],[151,299,7.5],[159,300.6,4.65],[161,301,.14]]:
      [[38,289.3,.36],[40,289.35,5.5],[45,289.2,8.52],[69,290.9,8.91],[91,294.5,8.99],[112,299.7,8.95],[136,307,8.56],[151,312.6,7.8],[157,314.7,5.7],[159,315,.14]];
    eyelid(a,s,lashes,(p,n,u,v)=>blend(rgb(0x201729),rgb(0x492e40),.409+.21*n[1]-.114*v),7.12);
  }
}

// 在同一张脸上构造闭眼形态。顶点沿脸颊曲率滑动，不把睫毛简单压平到空中。
function addBlink(T,root) {
  const mesh=root.getObjectByName('Eyes'),g=mesh.geometry,at=g.getAttribute('position'),delta=[];
  for(let i=0;i<at.count;i++){
    const pos=[at.getX(i),at.getY(i),at.getZ(i)];
    const [x,y,z]=paper(pos),lift=z-faceDepth(x,y);
    const l=abs(x),s=x>0?1:-1,mid=s>0?323:329;
    const crease=mid+5.6*cos((l-85)*.031)+.062*(l-85);
    const isLash=lift>5.28;
    const rest=(s>0?285.5:289)+.00164*(s>0?.69:1.13)*pow(max(0,l-39),2);
    // 让高光、瞳孔与外圈在合眼过程中始终遵守原始深度顺序。合眼时它们藏在睫毛的宽度内。
    const ey=isLash?crease+.58*(y-rest):crease+.0018*(y-mid);
    const ez=faceDepth(x,ey)+lift+(isLash?.85:0)-(s<0&&isLash?6*smooth(116,159,l):0);
    delta.push(...sub(xyz([x,ey,ez]),pos));
  }
  const d=new T.Float32BufferAttribute(delta,3);d.name='Blink';
  g.morphTargetsRelative=true;g.morphAttributes.position=[d];
  mesh.updateMorphTargets();
}

return {addBlink,buildFace,faceDepth};
})();

// 封装 hair 部件。
const DG_hair=(()=>{
const {TAU,PI,abs,sin,cos,min,max,pow,mix,blend,rgb,section,curve,smooth,bell,paint,between,along,add,unit,sub,mul,cross,sat} = DG_atelier;
const {sides} = DG_rig;
const {faceDepth} = DG_face;

// 分缝从额角一路弯向后脑。两个方向的发根在同一条曲线上，耳前的分量不对称。
const seam=[[28,167,86],[30,166,103],[33,156,107],[36,142,92],[40,122,71],[43,99,41],[46,80,2],[45,83,-35],[42,87,-68],[39,95,-99],[35,99,-132]];
// 发束网格的行沿头发生长，列从露额处跨过头顶到后颈，每一项都是实际空间位置。
const wide=[
 seam,
 [[-14,165,107],[-15,156,129],[-12,139,142],[-9,106,140],[-11,73,99],[-17,48,55],[-27,36,4],[-20,44,-50],[-9,65,-103],[10,81,-137],[32,107,-159]],
 [[-54,189,119],[-61,171,148],[-68,136,163],[-75,99,154],[-81,85,109],[-88,54,64],[-94,44,4],[-80,58,-63],[-69,82,-124],[-35,109,-163],[27,132,-191]],
 [[-82,234,117],[-100,200,159],[-117,165,179],[-132,140,169],[-150,122,123],[-158,109,63],[-158,99,-8],[-145,103,-90],[-115,128,-160],[-60,157,-201],[19,176,-224]],
 [[-110,286,79],[-132,254,123],[-151,220,177],[-169,204,166],[-189,187,135],[-201,174,66],[-199,161,-14],[-185,169,-116],[-151,184,-186],[-78,208,-227],[11,232,-241]],
 [[-133,341,48],[-159,322,91],[-181,285,136],[-198,273,163],[-215,258,127],[-228,245,63],[-226,234,-22],[-210,239,-133],[-164,245,-205],[-83,262,-236],[6,285,-243]],
 [[-135,381,36],[-155,379,86],[-176,355,118],[-204,345,132],[-223,337,104],[-239,325,50],[-236,317,-39],[-220,315,-136],[-170,314,-209],[-89,324,-238],[4,334,-242]],
 [[-123,420,18],[-135,429,74],[-172,413,105],[-207,404,100],[-227,404,73],[-240,391,34],[-236,382,-52],[-212,381,-147],[-152,380,-205],[-75,382,-231],[1,385,-229]],
 [[-100,441,-6],[-117,460,43],[-149,455,79],[-188,453,69],[-207,452,49],[-220,443,10],[-219,435,-69],[-181,432,-145],[-120,427,-197],[-50,422,-215],[-2,429,-211]],
 [[-77,440,-49],[-100,470,15],[-131,473,44],[-166,471,37],[-189,469,22],[-200,464,-18],[-187,463,-76],[-153,457,-132],[-93,449,-169],[-40,449,-179],[-8,453,-170]]
];
// 贴耳的一边收紧，在耳廓前后留出清晰的空隙。
const narrow=[
 seam,
 [[57,181,88],[65,174,98],[70,156,103],[77,139,97],[81,114,74],[78,87,46],[72,75,-1],[67,75,-48],[57,81,-94],[48,94,-125],[32,107,-159]],
 [[81,203,85],[99,193,93],[113,175,98],[118,152,85],[124,127,64],[122,105,24],[114,93,-25],[103,93,-83],[84,100,-126],[61,116,-164],[27,132,-191]],
 [[108,238,84],[127,225,90],[140,211,80],[150,191,57],[157,169,32],[154,148,-4],[148,132,-57],[133,132,-112],[111,141,-164],[75,158,-207],[19,176,-224]],
 [[136,291,55],[151,271,65],[163,249,53],[167,238,24],[180,218,0],[181,202,-39],[174,190,-92],[156,192,-146],[129,199,-197],[84,213,-231],[11,232,-241]],
 [[142,335,9],[156,307,16],[166,287,-3],[179,282,-22],[189,273,-40],[195,264,-68],[190,258,-113],[166,256,-167],[139,259,-206],[87,272,-237],[6,285,-243]],
 [[138,367,-53],[148,351,-58],[165,333,-72],[178,325,-70],[187,324,-79],[193,321,-97],[185,317,-132],[163,315,-180],[126,320,-214],[76,326,-238],[4,334,-242]],
 [[134,413,-49],[147,402,-55],[157,388,-69],[169,385,-79],[175,383,-98],[182,384,-117],[169,382,-149],[145,381,-190],[108,381,-213],[66,385,-228],[1,385,-229]],
 [[115,435,-63],[138,438,-68],[152,432,-75],[163,430,-84],[167,433,-109],[159,431,-131],[144,430,-166],[121,428,-186],[81,432,-204],[45,431,-211],[-2,429,-211]],
 [[92,433,-77],[119,451,-76],[142,445,-79],[157,445,-87],[153,453,-106],[133,461,-128],[111,462,-151],[98,458,-165],[66,454,-173],[33,453,-179],[-8,453,-170]]
];

// 从前鬓、耳后和后脑的生长方向推导骨骼权重，发根紧贴头部。
function hairWeight([x,y,z]){
  const side=x<0?'R':'L',bob='Bob'+side;
  if(z>69&&y<271)return between('Head','Fringe',.57*smooth(132,215,y)*smooth(271,216,y));
  if(z>45)return between('Head','Lock'+side,.84*smooth(216,425,y)*smooth(45,90,z));
  const h=smooth(218,371,y),r=smooth(155,220,-z)*smooth(136,46,abs(x)),tip=smooth(362,450,y);
  return {Head:1-h,Nape:h*r,[bob]:h*(1-r)*(1-tip),['End'+side]:h*(1-r)*tip};
}

// 随角度变化的发沟，越到发尾，分束越明显。
const groovesA=[.177,.309,.47,.637,.764,.909];
const groovesB=[.098,.29,.521,.676,.817,.948];
// 头发末端的细微摆向，不让所有发缝都朝同一方向排列。
function groove(s,k,v){
  const row=s<0?groovesA:groovesB;
  return row[k]+.014*sin(4.7*v+k*1.46)*smooth(.04,.57,v)+.012*sin(k*3.76)*smooth(.63,1,v);
}
// 张量样条沿发根、发中和发梢变化，后脑共用中线，额前边缘有独立回卷。
function cap(s) {
  const grid=s<0?wide:narrow,cache=new Map();
  // 同一横排的所有顶点共用一组经线采样。
  function raw(u,v){
    if(!cache.has(v))cache.set(v,grid[0].map((_,i)=>curve(grid.map(g=>g[i]),v)));
    return curve(cache.get(v),u);
  }
  // 发根和发梢都能计算平滑出射方向，支持从任意方向看头部。
  return (u,v,push=0,lock=false)=>{
    const p=raw(u,v);
    const n=mul(unit(cross(sub(raw(u+.0007,v),raw(u-.0007,v)),sub(raw(u,v+.0007),raw(u,v-.0007)))),s);
    let depth=0;
    for(let k=0;k<6;k++){
      const d=u-groove(s,k,v);
      depth-=bell(d,.019)*(1.5+4.7*smooth(.42,1,v));
      depth+=bell(d-.036,.031)*2.6;
    }
    const weight=smooth(0,.25,v)*smooth(1,.953,u);
    const q=add(p,mul(n,push+depth*weight*(1-smooth(.73,.985,v))));
    if(s>0)q[0]-=12.4*bell(v-.678,.112)*bell(u-.49,.141);
    // 顶盖下部逐渐退进内层，留出外层卷发的厚度。
    const k=lock?0:smooth(.562,.865,v);
    q[0]*=1-.295*k;q[1]-=k*53;q[2]=q[2]*(1-.235*k)-14*k;
    // 发顶的峰值朝厚侧轻移，偏分根部保留圆润的起伏。
    q[1]+=(-2*bell(u-.33,.26)+4.7*bell(u-.581,.143))*bell(v-.16,.127)*smooth(.0,.09,v);
    q[1]-=5.4*bell(u-.54,.092)*bell(v-.087,.053)*smooth(.0,.045,v);
    const safe=smooth(.012,.101,v)*smooth(1,.97,u);
    q[0]+=s*(s<0?11:3.6)*bell(u-.506,.235)*bell(v-.326,.227)*safe;
    q[0]+=s<0?-9.67*bell(v-.505,.114)*bell(u,.079):0;
    q[2]+=s<0?safe*(23*bell(u-.261,.106)*bell(v-.522,.084)-36*bell(u-.314,.213)*bell(v-.184,.101)):0;
    q[2]-=s>0?12*bell(u-.088,.15)*bell(v-.461,.089):0;
    q[2]+=s<0?-25*bell(u-.241,.102)*bell(v-.683,.067):0;
    // 左鬓的内衬贴在外层后面，给眼皮末端和面颊留一条光滑连续的边界。
    if(s<0){
      const border=bell(u,.22);
      q[2]-=51.65*bell(v-.51,.067)*bell(u-.095,.114);
      // 眼尾处向内收，仍然保持发面略高于皮肤，眨眼或转头不会露出额角。
      if(q[0]>-150&&q[1]>220&&q[1]<347&&u<.22){
        const lower=faceDepth(q[0],q[1])+3.96+push;
        q[2]=mix(q[2],max(q[2],lower),smooth(220,268,q[1])*smooth(347,320,q[1])*smooth(.22,.154,u));
      }
      if(!lock){
        q[0]-=35.8*smooth(.581,.795,v)*border;
        q[2]-=59.3*smooth(.598,.748,v)*bell(u-.15,.156);
      }
    }
    return q;
  };
}

// 以暖咖啡色为中间调，发束相交处压暗，发顶留一圈柔和的暖光。
function tintHair(p,n,factor=0){
  const [x,y,z]=p;
  const t=.534+.129*n[1]-.068*n[0]+.041*n[2]+.079*bell(y-169,101)
    -.117*bell(y-435,68)+.048*bell(y-347,49)+factor;
  return blend(rgb(0x301b2b),rgb(0x956c6b),t);
}
// 沿曲面画由尖到粗再到尖的分束线，线条和实体共享骨骼。
function hairLine(a,shape,path,thick,tint,steps=43){
  const nodes=[];
  for(let i=0;i<=steps;i++){
    const f=i/steps,[u,v,r]=curve(path,f);
    const p=shape(u,v,r<.15?-.48:.49);
    nodes.push([...p,.063+thick*(r??pow(sin(f*PI),.62))]);
  }
  a.line(nodes,thick,tint,hairWeight,{steps,sides:7});
}
// 发顶反光使用上下两条手绘轮廓，嵌在曲面上，转头时自然移到侧面。
function highlight(a,shape,s,keys,c1,c2){
  const mid=keys.reduce((p,d)=>[p[0]+d[0]/keys.length,p[1]+d[1]/keys.length],[0,0]);
  let area=0;
  for(let i=0;i<keys.length;i++){
    const [x,y]=keys[i],[q,r]=keys[(i+1)%keys.length];
    area+=x*r-y*q;
  }
  a.surface(46,11,(u,v)=>{
    const [t,r]=curve(keys,u,true);
    return shape(mix(mid[0],t,.002+.998*v),mix(mid[1],r,.002+.998*v),2.1);
  },{reverse:area*s>0,skin:hairWeight,color:(p,n,u,v)=>blend(rgb(c1),rgb(c2),.3+v*.5+.21*n[0])});
}
// 内层在发梢回卷，填满仰视时的空隙，遮住颅骨与短发之间的接缝。
function innerCap(a,s,shape){
  // 向内层收拢，边缘卷回时起笔和收笔都保留厚度。
  function inside(u,v,d){
    const p=shape(u,v),r=smooth(0,.23,u),h=.003+.997*smooth(.0,.29,v);
    const radial=(.999-.30*r),k=1-d*h*(1-radial);
    return [p[0]*k+d*h*s*8.8*(1-r),p[1]+d*h*mix(25,-47,smooth(.28,.84,v)),p[2]*k-40*d*h];
  }
  a.surface(48,32,(u,v)=>inside(u,v,1),{wrap:false,reverse:s>0,skin:hairWeight,color:0x372333});
  // 将贴脸的发根边缘接回内层。
  a.surface(8,72,(u,v)=>inside(0,v,1-u),{wrap:false,reverse:s<0,skin:hairWeight,color:0x382133,edge:.67});
  a.surface(71,8,(u,v)=>inside(u,1,v),{wrap:false,reverse:s<0,skin:hairWeight,color:0x372333});
}

// 加入侧边向外散开的几绺发束。线心、截面与端点曲率均在三维中定义。
function blade(a,path,style={}){
  const color=(p,n,u,v)=>tintHair(p,n,.032+.076*cos(TAU*(u-.14))-.18*smooth(.71,1,v)+(.09*bell(v-.27,.056)));
  a.sweep(path,{skin:hairWeight,color,ink:0x3a2331,edge:(p,n,u,v)=>.32+3.42*pow(sin(PI*v),.43),...style},26,50);
}
// 发根到后颈共用同一套配色，明暗跟着每条发沟沿曲面流动。
function capColor(p,n,s,u,v){
  let wave=-.35*bell(v,.054)-.19*bell(u,.046)-.134*smooth(.86,1,v);
  for(let k=0;k<6;k++){
    const d=u-groove(s,k,v);
    wave+=(-.169*bell(d,.019)+.111*bell(d-.038,.041))*smooth(0,.26,v)*smooth(1,.96,u);
  }
  const c=tintHair(p,n,wave);
  return blend(c,rgb(0xd79d94),(s>0?.256:.859)*bell(u-.534,.089)*bell(v-.221,.221)+(s>0?.082:.356)*bell(u-.455,.108)*bell(v-.271,.166));
}

// 每个内卷发尾沿头顶外壳同一经线接出，再用截面厚度反卷回内层。
// 末端的控制点在水平面内偏转，避免身体转向时露出横向截断面。
function flow(a,s,shape,start,stop,tip,turn,scale=1){
  // 单次采样同时负责外表和内表，发束边缘为连续圆弧。
  function lock(u,v){
    const va=.418+.582*v,theta=u*TAU;
    const q=sin(theta),f=cos(theta);
    const fall=smooth(.54,.81,va),k=smooth(.578,.94,va);
    const half=.5*(stop-start);
    const t=mix(start,stop,.5+.5*q)+fall*(.018*scale*q);
    const r=sat(t),h=mix(va,va-.027*fall*abs(q),fall);
    const radius=scale*min(25,half*295);
    const offset=mix(-14,1.84,smooth(.416,.546,va))-(1-f)*(radius*(.76+.29*k));
    const p=shape(r,h,offset,true);
    // 外缘先向内扣，末梢缓收。把不同发片的受力方向错开。
    const progress=smooth(.704,1,va),taper=pow(max(0,(va-.721)/.279),2.84);
    const end=add(tip,mul(turn,1-va));
    const inward=pow(max(0,(va-.725)/.275),1.46);
    const wider=progress*(1-progress)*4;
    let x=mix(p[0],end[0],.993*taper)+s*scale*5*wider;
    if(s<0&&start<.15)x-=22*smooth(.463,.716,va)*smooth(.932,.694,va)*smooth(.111,.009,r);
    const dz=turn[2]*.031*wider;
    const z=mix(p[2],end[2],.993*taper)+dz+6*bell(va-.8,.076)*smooth(.7,.965,r);
    const y=mix(p[1]-3.6*pow(abs(q),2),tip[1],.996*inward)-2.79*q*wider-2.09*bell(va-.83,.069);
    return [x,y,z];
  }
  a.surface(36,45,lock,{reverse:s<0,skin:hairWeight,ink:0x351e2d,
    edge:(p,n,u,v)=>.32+3.65*smooth(.36,.86,v)*smooth(1.044,.935,v),
    color:(p,n,u,v)=>{
      const f=cos(TAU*u),t=mix(start,stop,.5+.5*sin(TAU*u)),va=.418+.582*v;
      const shadow=.81*smooth(.885,.497,f)*smooth(.539,.754,va);
      const tone=tintHair(p,n,.368*f-.223-.116*bell(va-.925,.103)+.077*bell(va-.773,.132));
      const c=blend(capColor(p,n,s,t,va),tone,smooth(.57,.804,va));
      return blend(c,rgb(0x281526),shadow);
    }});
}
// 发梢从脸周往后脑分片，两边的数目和曲率按偏分发量分别调整。
function curlLayers(a){
  const left=cap(-1),right=cap(1);
  // 后脑内部衬一层短发，发束分开摆动时不会露出头皮。
  a.loft([[182,31,28,-113],[277,118,71,-118],[369,121,78,-109],[412,109,70,-112],[437,83,48,-114],[452,32,25,-102],[454,1,1,-95]],
    {skin:hairWeight,color:0x3b2635},46,25);
  flow(a,-1,left,.007,.187,[-72,464,11],[0,0,87],.91);
  flow(a,-1,left,.142,.323,[-95,474,26],[-128,0,102]);
  flow(a,-1,left,.31,.483,[-145,477,22],[-115,0,79]);
  flow(a,-1,left,.459,.627,[-184,476,-25],[-132,0,-38]);
  flow(a,-1,left,.617,.769,[-128,477,-85],[-167,0,-132]);
  flow(a,-1,left,.757,.923,[-71,472,-122],[-133,0,-169]);
  flow(a,-1,left,.89,1,[-14,457,-146],[-79,0,-100]);
  flow(a,1,right,0,.249,[100,447,6],[52,0,-152]);
  flow(a,1,right,.21,.461,[178,444,-61],[-144,0,-138],.74);
  flow(a,1,right,.425,.63,[82,456,-65],[136,0,-155]);
  flow(a,1,right,.619,.786,[67,462,-89],[121,0,-177]);
  flow(a,1,right,.768,.936,[30,457,-114],[41,0,-191]);
  flow(a,1,right,.888,1,[-14,457,-146],[10,0,-188]);
}
// 耳后及外轮廓单独收梢，向内的主发束和向外的碎发交替出现。
function buildEnds(a){
  a.part('Hair_Bob');
  blade(a,[[-100,81,1,.27,.27],[-156,118,9,12,22],[-198,175,20,16,25],[-229,230,22,19,22],[-255,284,17,14,19],[-269,329,16,7.4,13],[-266,367,15,5.2,10],[-257,386,8,3.4,5],[-236,401,-3,.12,.18]]);
  blade(a,[[-145,121,-16,.2,.3],[-214,186,16,5,8],[-265,254,30,4.3,6],[-282,294,29,2.7,4],[-276,332,16,.23,.4]],{color:0x68434c,edge:1.12});
  // 贴脸的鬓角单独卷向下颌，遮住耳前发片的侧面。
  blade(a,[[-164,264,76,.21,.27],[-165,308,34,18,12],[-160,343,55,22,18],[-158,371,70,23,18],[-145,398,57,21,17],[-125,422,31,9,12],[-105,436,10,.17,.18]],{
    edge:(p,n,u,v)=>3.94*smooth(.217,.59,v)*smooth(1,.89,v),
    color:(p,n,u,v)=>tintHair(p,n,.01+.069*cos(TAU*u)-.129*smooth(.62,1,v))
  });
  // 耳下的一缕小翘发比后脑发片更薄，末梢自然地朝外抬起。
  blade(a,[[153,302,-92,.32,.37],[162,342,-90,7,11],[158,371,-82,14,18],[157,408,-69,17,22],[164,434,-59,13,16],[177,444,-51,5.6,8],[190,446,-48,.17,.22]],{color:(p,n,u,v)=>tintHair(p,n,.008-.089*bell(v-.66,.12)+.069*cos(TAU*u)),edge:(p,n,u,v)=>.19+3.92*smooth(.21,.59,v)*smooth(1.06,.936,v)});
  // 两道短发根沿额角向后分开，收笔自然藏入侧发。
  curlLayers(a);
}

// 两边共用发根，背后融成连续的弧度，发际线和耳侧可独立校正。
function buildHair(a){
  buildEnds(a);
  a.part('Hair_Crown');
  const caps=sides.map(([,s])=>[s,cap(s)]);
  for(const [s,shape] of caps){
    a.surface(152,104,shape,{wrap:false,reverse:s<0,skin:hairWeight,edge:3.93,ink:0x382232,
      color:(p,n,u,v)=>capColor(p,n,s,u,v)});
    innerCap(a,s,shape);
  }
  a.part('Hair_Part');
  for(const [s,shape] of caps){
    hairLine(a,shape,[[0,.004],[.0005,.14],[.001,.34],[.001,.53],[.003,.655],[.012,.72]],2.11,0x392131);
    for(let k=0;k<6;k++){
      const start=k<2?.021:k===2?.39:k===3?.08:.415;
      const path=Array.from({length:15},(_,i)=>{
        const v=mix(start,.609,i/14);
        const light=s>0&&k===1?bell(v-.226,.104):s>0&&k===3?bell(v-.42,.095):bell(v-.377,.102);
        return [groove(s,k,v),v,pow(sin(PI*i/14),.57)*(.94-1.04*light)];
      });
      if((s>0&&k===0)||k===5)continue;
      hairLine(a,shape,path,k===1||k===4?3.01:2.18,k===1?0x331c2a:0x462837);
    }
    if(s<0){
      hairLine(a,shape,[[.002,.009],[.052,.04],[.063,.092],[.066,.166],[.061,.238],[.032,.309]],2.21,0x3e2130);
      highlight(a,shape,s,[[.413,.402],[.439,.387],[.449,.356],[.435,.333],[.381,.352],[.34,.327],[.276,.303],[.272,.328],[.284,.371],[.311,.402],[.347,.39],[.376,.407]],0xd3a69c,0xb88789);
      highlight(a,shape,s,[[.114,.315],[.145,.309],[.15,.271],[.143,.232],[.119,.249],[.111,.236],[.094,.267],[.105,.292]],0x926668,0x825762);
      highlight(a,shape,s,[[.685,.431],[.705,.388],[.72,.362],[.753,.383],[.799,.367],[.813,.382],[.811,.419],[.79,.454],[.747,.432],[.7,.466]],0xbe8a86,0xa87475);
    }else{
      hairLine(a,shape,[[.016,.003],[.055,.071],[.063,.138],[.076,.215],[.102,.336],[.127,.428],[.13,.526]],2.2,0x3e2334);
      highlight(a,shape,s,[[.165,.185],[.192,.16],[.233,.157],[.274,.176],[.323,.162],[.343,.18],[.336,.23],[.319,.272],[.291,.268],[.251,.244],[.215,.241]],0xc9918c,0xb28284);
      highlight(a,shape,s,[[.434,.362],[.474,.368],[.509,.397],[.556,.383],[.572,.414],[.566,.45],[.542,.46],[.51,.435],[.478,.442],[.451,.405]],0xc5918c,0xad787c);
      highlight(a,shape,s,[[.722,.423],[.745,.382],[.797,.342],[.802,.369],[.852,.342],[.863,.366],[.841,.427],[.804,.411],[.785,.436],[.734,.454]],0xc28c87,0xad7a7d);
    }
  }
  // 后脑中央的小幅反光跨过两边的分缝，随发顶弧面连续转向。
  const back=(u,v,z)=>u<=1?caps[0][1](u,v,z):caps[1][1](2-u,v,z);
  highlight(a,back,1,[[.946,.372],[.955,.33],[.98,.341],[.996,.364],[1.018,.348],[1.029,.353],[1.023,.394],[1.008,.42],[.989,.402],[.966,.424],[.951,.408]],0xb88786,0x9c6c71);
  // 上层发束的分线延伸到后脑，靠近发梢时渐收。
  for(const [s,shape] of caps){
    const path=s===1?[[.986,.005],[.922,.055],[.86,.125],[.809,.227],[.737,.387],[.695,.493],[.667,.558]]:[[.991,.006],[.911,.069],[.866,.158],[.848,.265],[.815,.379],[.785,.479],[.755,.576]];
    hairLine(a,shape,path,2.57,0x452435,48);
  }
  hairLine(a,caps[0][1],[[.004,0],[.151,.001],[.28,.001],[.56,.001],[.78,.001],[1,.001]],2.6,0x37202d);
}

return {buildHair,cap};
})();

// 封装 outfit 部件。
const DG_outfit=(()=>{
const {sin,cos,TAU,PI,max,abs,min,pow,blend,rgb,curve,sqrt,bell,smooth,mix,paint,between,sp,section,sat} = DG_atelier;
const {sides,legAxis} = DG_rig;

// 一组暖黑色线条，衣料阴影和肤色分开控制。
const ink=0x301e2e,skinLine=0x723e41;
const powder=paint(0xd69785,0xffebe0,.145);
// 胸口、腰和髋渐变分配权重，衣服不会随着手臂单独扭动。
function trunk([x,y]){
  return y<588?between('Chest','Spine',smooth(515,588,y)):between('Spine','Pelvis',smooth(588,657,y));
}
// 衣服使用定稿的炭紫色，受光面带暖，内褶保留紫灰暗部。
function knit([x,y,z],n,delta=0){
  const t=.46+.18*n[1]+.061*n[2]-.11*n[0]+.128*bell(y-528,53)+delta;
  return blend(rgb(0x291c2b),rgb(0x6a586c),t);
}

// 垂坠卫衣前襟。下腹两边是收口受力的折线，胸口左侧有一条斜向布褶。
function garment(a){
  a.part('Neckline','Chest');
  a.loft([[391,15,24,4],[428,24,33,4],[443,24.5,31,6],[452,25.5,30,6],[457,28,33,5],[467,32,35,5],[481,31,33,5],[490,19,24,5]],{
    skin:p=>between('Neck','Chest',smooth(418,471,p[1])),
    warp:([x,y,z],t,v)=>[x,y+9*cos(t)*smooth(.4,.69,v),z],
    color:(p,n)=>blend(powder(p,n),rgb(0xc3685d),.54*bell(p[1]-439,16)),tone:1,ink:skinLine,edge:3.34},44,24);
  // 卫衣领内的乳白色打底领在后颈只露出窄窄一圈。
  a.loft([[448,24,29,5],[449,32,36,5],[451,42,46,5],[455,47,51,5],[461,48,51,5],[465,29,34,5]],{
    warp:([x,y,z],t,v)=>[x,y+(16+12*v)*max(0,cos(t))**1.51+8*max(0,-cos(t))**1.51,z],
    color:paint(0xe0cacc,0xfff9eb,.24),edge:2.26,ink:0x513440},64,20);
  welt(a,t=>[32*sin(t),449+18*max(0,cos(t))**1.51+8*max(0,-cos(t))**1.51,5+36*cos(t)],1.86,0x875558,'Chest');
  a.part('Sweater',trunk);
  const sections=[[457,34,34,5],[459,56,40,5],[466,69,49,5],[481,86,56,6],[502,95,65,6],
    [524,88,72,6],[551,85,78,6],[577,91,86,7],[596,103,95,7],[609,112,102,7],
    [623,113,104,7],[636,106,99,7],[640,96,91,7],[636,63,62,7],[625,4,4,7]];
  // 用相同的函数控制几何起伏和投影颜色，让高光跟随褶线。
  function fold(x,y,z){
    const diag=x+8+1.32*(y-582),side=abs(x)-72-.69*(y-592);
    const seam=y-621-8*bell(abs(x)-78,29)+5*bell(x,42);
    return (-3.4*bell(diag,19)+4.9*bell(diag+23,15))*bell(y-583,37)
      -4*bell(side,9)*bell(y-583,33)+5.5*bell(seam,11)-2.5*bell(seam+16,8);
  }
  a.loft(sections,{color:([x,y,z],n,u,v)=>{
      const shadow=bell(y-633,6)*bell(x,75);
      return knit([x,y,z],n,.049*fold(x,y,z)-.21*shadow-.18*bell(y-473,22));
    },warp:([x,y,z],t,v)=>{
      const f=fold(x,y,z)*smooth(.081,.27,v);
      const side=sin(t)**2,top=smooth(507,453,y);
      return [x+f*.67*sin(t),y+top*23*max(0,cos(t))**1.42+(8.4*side-3.5*cos(t)**4)*smooth(580,631,y),z+f*cos(t)];
    },edge:4.01,ink},110,68);
}

// 细密罗纹的凹槽直接在织物上起伏，边缘压一道细线。
function rib(a,nodes,count,warp,skin,tone=0){
  const cols=Math.ceil(count*(a.detail>.77?6:3)/a.detail);
  a.loft(nodes,{skin,warp:(p,t,v)=>{
    const r=.69*(cos(count*t)-.21*cos(2*count*t))*smooth(0,.27,v)*smooth(1,.78,v);
    const q=[p[0]+r*sin(t),p[1],p[2]+r*cos(t)];
    return warp?warp(q,t,v):q;
  },color:(p,n,u,v)=>knit(p,n,tone-.385*pow(.5-.5*cos(TAU*u*count),3.5)-.21*bell(v-.14,.11)+.082*bell(v-.61,.245)),
  ink,edge:3.62},cols,18);
}
// 沿真实衣片边缘放样一圈窄滚边，内外正反面都有自然的线条。
function welt(a,point,width,color,bind){
  const loop=[];
  for(let i=0;i<58;i++)loop.push(point(TAU*i/58));
  a.line(loop,width,color,bind,{axis:[0,1,0],loop:true,steps:67,sides:8});
}
// 领口圆弧及略弯的衣摆分开编织，前襟自然蓬起。
function trim(a){
  a.part('Knits',trunk);
  const collar=(x,y,z,t)=>[x,y+24.8*max(0,cos(t))**1.51+9.2*max(0,-cos(t))**1.75,z];
  rib(a,[[453,43,46,5],[456,49,54,5],[459,53,57,5],[465,57,61,5],[470,59,63,6],[471,56,61,6],[475,37,38,6]],
    36,([x,y,z],t,v)=>collar(x,y,z,t),trunk,-.033);
  welt(a,t=>collar(49*sin(t),455.6,5+54*cos(t),t),2.1,0x392435,trunk);
  welt(a,t=>collar(58.5*sin(t),470.5,6+62.5*cos(t),t),2.32,ink,trunk);
  rib(a,[[624,78,78,7],[628,104,97,6],[637,108,101,7],[649,109,101,7],[661,113,102,7],[664,109,100,6],[663,68,60,6]],
    41,([x,y,z],t,v)=>[x,y+6.44*abs(cos(t))**1.5,z],trunk,.055);
  welt(a,t=>[112*sin(t),663+6.6*cos(t)**2,6.5+103*cos(t)],2.48,ink,trunk);
  welt(a,t=>[109*sin(t),642-7.8*cos(t)**4+3*sin(3*t),7+103.5*cos(t)],2.96,0x2c1d2a,trunk);
}

// 对实际三角面作水平截切，得到袖山和衣身交叠处的一对线段序列。
// 后面调整衣袖厚度或采样精度时，接缝仍然贴合布面。
function cutAt(part,range,y,side){
  const segments=[],xyz=part.p,idx=part.idx;
  const height=(905-y)/700;
  for(let i=range.first;i<range.last;i+=3){
    const p=idx[i]*3,q=idx[i+1]*3,r=idx[i+2]*3;
    const ay=xyz[p+1],by=xyz[q+1],cy=xyz[r+1];
    if(height<min(ay,by,cy)||height>=max(ay,by,cy))continue;
    const points=[];
    // 只取跨越水平面的边，共点边以半开区间归属于唯一的三角形。
    for(const [j,k] of [[p,q],[q,r],[r,p]]){
      if((xyz[j+1]<=height)===(xyz[k+1]<=height))continue;
      const f=(height-xyz[j+1])/(xyz[k+1]-xyz[j+1]);
      points.push([side*mix(xyz[j],xyz[k],f)*700,mix(xyz[j+2],xyz[k+2],f)*700]);
    }
    if(points.length===2&&max(points[0][0],points[1][0])>48)segments.push(points);
  }
  return segments;
}
// 在衣片交线最外侧压一条收笔线。抬手后布线随袖身走，不留在胸前。
function sleeveSeam(a,skin,s,range){
  const coat=a.pieces.find(p=>p.name==='Sweater');
  const strokes=[[],[]];
  for(let y=487;y<=641;y+=4){
    const left=cutAt(coat,coat.ranges[0],y,s),right=cutAt(a.mesh,range,y,s);
    const hits=[];
    for(const [[ax,az],[bx,bz]] of left)for(const [[cx,cz],[dx,dz]] of right){
      const det=(bx-ax)*(dz-cz)-(bz-az)*(dx-cx);
      if(abs(det)<1e-9)continue;
      const r=((cx-ax)*(dz-cz)-(cz-az)*(dx-cx))/det;
      const t=((cx-ax)*(bz-az)-(cz-az)*(bx-ax))/det;
      if(r<0||r>1||t<0||t>1)continue;
      hits.push([mix(ax,bx,r),mix(az,bz,r)]);
    }
    for(let i=0;i<2;i++){
      const d=i===0?1:-1;
      const point=hits.filter(p=>p[1]*d>3).sort((l,r)=>(r[1]-l[1])*d)[0];
      if(!point)continue;
      const thick=.45+2.37*smooth(487,523,y)*smooth(647,632,y);
      strokes[i].push([point[0]*s,y,point[1]+d*.71,thick]);
    }
  }
  for(const path of strokes)if(path.length>3)a.line(path,2.1,ink,skin,{steps:48,sides:8});
}
// 袖身顺着抬臂旋转。上段归肩骨，下段接肘，松紧口在手腕前停住。
function sleeves(a){
  a.part('Sleeves');
  for(const [id,s] of sides){
    const arm='Arm'+id,elbow='Elbow'+id;
    const skin=p=>between(arm,elbow,smooth(530,610,p[1]));
    const guide=[[63,474,-2,9,13],[73,493,-2,23,30],[88,514,-3,29,43],[99,541,-3,33,47],
      [109,567,-1,34,48],[121,585,-1,39,52],[131,602,0,42,55],[134,616,0,40,51],
      [137,628,-1,34,43],[139,636,-2,28,39],[141,642,-1,7,12]];
    // 弯肘处的布料向外鼓起，一条斜褶连到手腕。
    const fold=([x,y,z])=>-5.34*bell(y-586+.453*(abs(x)-130),9)+4.38*bell(y-574+.535*(abs(x)-130),13)
      -5.17*bell(y-618-.346*(abs(x)-147),8.6)+5.3*bell(y-605-.352*(abs(x)-147),12.8);
    a.sweep(guide.map(([x,...r])=>[s*x,...r]),{skin,warp:(p,t,v)=>{
      const f=fold(p)*smooth(.35,.67,v);
      return [p[0]+f*.47*sin(t),p[1],p[2]+f*cos(t)];
    },color:(p,n,u,v)=>knit(p,n,.039*fold(p)+.071-.26*bell(v-.884,.107)),ink,edge:3.86},61,55);
    sleeveSeam(a,skin,s,a.mesh.ranges.at(-1));
    // 收口围绕腕轴稍稍倾斜，衣料条纹也随之旋转。
    rib(a,[[622,22,28,-1,s*140],[626,30,36,-1,s*140],[633,31,38,-1,s*140],[645,31,38,0,s*140],[651,31,37,0,s*140],[654,29,35,0,s*140],[654,17,19,0,s*140]],
      21,([x,y,z],t,v)=>[x+s*(y-638)*.291,y-s*(x-s*140)*.365,z],elbow,.014);
    for(const [y,rx,rz] of [[630,31.6,39.8],[654,30.25,36.9]]){
      welt(a,t=>[s*(140+(y-638)*.291)+rx*sin(t),y-s*rx*sin(t)*.365,-1+rz*cos(t)],2.14,ink,elbow);
    }
  }
  // 圆手与拇指单独建形，挥手时和罗纹袖口保持接触。
  a.part('Hands');
  for(const [id,s] of sides){
    const hand='Hand'+id;
    a.oval([s*144,660,1],[26,23.8,28.2],{skin:hand,tone:1,edge:3.91,ink:skinLine,
      color:(p,n)=>blend(powder(p,n),rgb(0xe29682),.27*smooth(682,646,p[1])),
      warp:([x,y,z])=>[x,y-(x*s-144)*.19,z]},33,21);
    a.oval([s*128,662,9],[11,14.6,14.5],{skin:hand,tone:1,color:powder,edge:2.44,ink:0x804339},23,15);
  }
}
// 围绕腰口插值相邻两根裙骨，腰线上方的顶点归骨盆。
function skirtBind(p){
  const angle=(Math.atan2((p[0]+2)*.853,p[2]-6)/TAU+1)%1*12;
  const i=Math.floor(angle),q=angle-i,d=smooth(642,714,p[1]);
  return {Pelvis:1-d,['Skirt'+i]:d*(1-q),['Skirt'+((i+1)%12)]:d*q};
}

// 褶裥先向外展开，在最低处以连续圆弧回卷。横向和纵向分别按定稿前、侧轮廓控制。
// 每一片的表面、底边、内侧和针脚使用同一个曲面，以免换角度时露缝。
function skirt(a){
  a.part('Skirt',skirtBind);
  const angles=[-.303,.303,.88,1.311,1.831,2.262,2.839,3.445,4.021,4.452,4.973,5.403,TAU-.303];
  const base=[[0,642,96,82],[.13,662,106,90],[.32,688,119,101],[.53,717,137,115],
    [.712,741,149,125],[.813,752,153,131],[.863,761,149,127],[.92,770,141,122],
    [.956,775,135,119],[.98,779,128,115],[1,781,123,110]];
  // 外部朝各自主轴的方向收拢，内侧保留宽裕的膝围。
  function panel(part,u,h,inset){
    const theta=mix(angles[part],angles[part+1],u),ct=cos(theta),sn=sin(theta);
    const r=min(1,2*abs(u-.5));
    const [,y,w,d]=section(base,h);
    const roll=smooth(.748,1,h),spread=smooth(.826,1,h);
    const fold=(4.2+6*h)*r**4.2;
    const wt=abs(sn),dt=abs(ct);
    const wx=mix(w,157,spread),dz=mix(d,135,spread);
    const width=(wx-(wx-w)*wt**2.59)*sn;
    const depth=(dz-(dz-d)*dt**2.87)*ct;
    const drop=roll*(5.28*ct*ct-1.48*wt**6.2-12.7*wt*wt*ct*ct-1.25*r**6+.31*sin(part*2.33)-1.34*inset);
    const dent=fold*(1-.82*roll)+inset*(1.46-.24*roll);
    return [-2+width-dent*sn,y+drop-1.2*r**3*roll,6+depth-dent*ct];
  }
  for(let part=0;part<12;part++){
    const knots=[[0,0],[.14,0],[.43,0],[.68,0],[.785,0],[.85,0],[.918,0],[.963,0],[.991,0],[1,.21],[.998,2.7],[.971,5],[.89,6],[.74,7],[.52,7],[.21,6],[.016,3]];
    a.surface(32,52,(u,v)=>{
      const [h,inset]=curve(knots,v);
      return panel(part,u,h,inset);
    },{wrap:false,color:(p,n,u,v)=>{
      const r=abs(u-.5)*2,light=.797+.051*n[2]-.064*n[0]-.265*r**3.55-.251*bell(p[1]-659,26);
      const c=blend(rgb(0x433040),rgb(0x907983),light);
      return blend(c,rgb(0x34232e),.78*smooth(.852,1,r)+.624*smooth(.58,.69,v)+.026*bell(v-.274,.022));
    },edge:(p,n,u,v)=>v>.601?-2.63:4.4*smooth(.027,.17,v)*smooth(.585,.421,v),ink:0x382430});
    // 正反褶之间的暗缝和圆角下摆都随同一扇区转动。
    const seam=[],bottom=[];
    for(let i=0;i<=22;i++){
      const t=i/22;
      seam.push([...panel(part,0,t,0),2.68+.58*t]);
      bottom.push([...panel(part,t,.9997,.12),2.33]);
    }
    a.line(seam,2.6,0x402839,skirtBind,{sides:7,steps:37});
    a.line(bottom,2.44,0x362232,skirtBind,{axis:[0,1,0],steps:32,sides:7});
  }
  // 同色内衬把各层连成一周，坐下时和外裙共用形态键。
  a.loft([[636,89,77,6,-2],[662,97,82,6,-2],[710,114,98,6,-2],[746,128,105,6,-2],
    [758,118,99,6,-2],[765,106,80,6,-2],[733,86,66,6,-2],[676,25,24,6,-2]],
    {color:0x48323f},60,23);
}

// 同色打底短裤采用左右独立裤管，坐姿和行走时跟着相应的大腿。
function baseLayer(a){
  a.part('Shorts','Pelvis');
  a.loft([[633,51,40],[667,87,61],[682,94,63],[701,83,56],[711,36,31],[713,1,1]],{color:0x362833},39,19);
  for(const [id,s] of sides){
    const leg='Thigh'+id,x=legAxis(s);
    a.loft([[655,8,13,1,x-5*s],[681,44,46,1,x-4*s],[712,47,47,0,x-3*s],[739,46,45,1,x-1*s],
      [747,46,45,1,x],[749,44,44,1,x],[748,35,34,0,x]],{color:paint(0x281b29,0x544251,.04),ink:0x30202f,edge:1.9,
      skin:p=>between('Pelvis',leg,smooth(653,702,p[1]))},38,20);
  }
}

// 服装按局部功能分组，方便在 Blender 单独编辑各部分。
function buildOutfit(a){
  garment(a);trim(a);sleeves(a);skirt(a);baseLayer(a);
}

return {buildOutfit};
})();

// 封装 steps 部件。
const DG_steps=(()=>{
const {PI,TAU,abs,sqrt,max,min,sin,cos,bell,mix,pow,sp,smooth,paint,blend,rgb,curve,section,sub,add,mul,unit,frame,between,U} = DG_atelier;
const {sides,legAxis} = DG_rig;

// 短腿与脚踝各自保留一段圆滑的过渡，不让袜口挤进皮肤。
function leg(a,id,s) {
  const x=legAxis(s),thigh='Thigh'+id,knee='Shin'+id,foot='Foot'+id;
  // 膝盖朝前，弯腿时小腿的上部向膝窝折叠。
  const skin=p=>p[1]<818?between(thigh,knee,smooth(728,789,p[1])):between(knee,foot,smooth(843,871,p[1]));
  a.loft([[666,3,3,0,x-7*s],[683,35,38,0,x-5*s],[709,41,42,0,x-4*s],[731,41,42,1,x-3*s],
    [758,39.4,41,0,x-1*s],[781,37,39,-4,x],[801,34.7,35.5,-5,x],[822,30,31,-6,x],
    [842,27,29,-6,x],[861,23,25,-6,x],[879,18,25,1,x],[882,2,2,6,x]],{
      skin,tone:1,color:(p,n)=>blend(rgb(0xe8a296),rgb(0xffeae0),.86+.09*n[1]+.073*n[2]-.605*bell(p[1]-781,18.7)),
      edge:3.87,ink:0x773f43},44,32);
}
// 白色短袜的袜口微微外翻，纵向罗纹在鞋口内结束。
function sock(a,id,s){
  const x=legAxis(s);
  const weight=p=>between('Shin'+id,'Foot'+id,smooth(842,869,p[1]));
  a.loft([[824,25,26,-6,x],[822,33,34,-6,x],[825,35,35,-6,x],[831,33.8,33.7,-6,x],
    [845,31,32,-6,x],[855,30,30,-6,x],[863,22,25,-5,x]],{skin:weight,
    color:(p,n,u)=>blend(rgb(0xc8acb4),rgb(0xfff9f2),.84+.15*n[1]+.092*n[2]-.271*pow(.5+.5*cos(22*TAU*u),4)),
    warp:([x,y,z],t,v)=>[x+.51*cos(t*22)*sin(t),y+4*cos(t)**2,z+.51*cos(t*22)*cos(t)],
    edge:3.48,ink:0x72515a},Math.ceil(22*(a.detail>.75?5:3)/a.detail),16);
  const rim=[];
  for(let i=0;i<36;i++){
    const t=TAU*i/36;
    rim.push([x+32.4*sin(t),821.78+4.4*cos(t)**2,33.8*cos(t)-6]);
  }
  a.line(rim,1.8,0xcf9f91,weight,{axis:[0,1,0],loop:true,steps:47});
}

const navy=0x30202b,cream=paint(0xd3b5ac,0xfff8eb,.128);
// 鞋面横断面按鞋跟、脚背和圆头依次排列，鞋头朝 Z 正方向。
const last=[[-46.5,.1,887,889],[-43,19,852,890],[-38,28,849,891],[-22,34,848,892],[-4,36,850,893],
 [12,37,850.2,893],[28,38,844,893],[39,38.8,846,893],[48,39,852,893],[56,37,861,892],
 [63,34,865,892],[70,28,870,892],[76,21,874,892],[79.2,13,880,891],[80.4,.2,885,891]];
// 以纵轴建立连续鞋楦，鞋帮、橡胶包头和两条鞋带都用它作为定位面。
function trainer(x,t,z,off=0){
  const [,r,top,sole]=section(last,z);
  return [x+(r+off)*sp(sin(t),.817),mix(top-off,sole,.5+.5*sp(-cos(t),.812)),z];
}
// 脚趾骨带动鞋前掌，离地时鞋跟和鞋带仍贴合鞋身。
function toeWeight(id){
  return p=>between('Foot'+id,'Toe'+id,smooth(26,65,p[2]));
}
// 制作圆润的帆布鞋面、白色橡胶包头和双层鞋底。
function shoe(a,id,s){
  const x=legAxis(s),skin=toeWeight(id);
  a.surface(48,56,(u,v)=>trainer(x,TAU*u,-46.5+126.9*v),{
    skin,color:(p,n,u,v)=>blend(rgb(0x322330),rgb(0x675360),.47-.129*n[0]+.39*n[1]+.061*n[2]-.267*bell(p[2]-2,34)),
    edge:3.42,ink:navy});
  // 白包头的弧线在两侧降到鞋底。
  a.surface(36,18,(u,v)=>{
    const t=(u-.5)*PI*1.23,start=71.27-8.2*sin(t)**2;
    return trainer(x,t,mix(start,80.4,v),1.2);
  },{wrap:false,skin,color:cream});
  const arc=[];
  for(let i=0;i<=24;i++){
    const t=(i/24-.5)*PI*1.1;
    arc.push(trainer(x,t,71.27-8.2*sin(t)**2,2.93));
  }
  a.line(arc,2.19,navy,skin,{axis:[0,0,1],steps:32});
  // 鞋底在脚尖处略微抬高，脚下的下表面严格在地面之上。
  const sole=[[882,32.7,53,19],[882.5,36,63.3,18.5],[886,39,65.6,18.5],[891,40,66.1,18.5],[898,38.1,64,18.5],[901.2,29,56,18.5],[902.5,2,3,18.5]];
  a.loft(sole.map(p=>[...p,x]),{exponent:.738,skin,
    warp:([x,y,z],t,v)=>[x,y+3.22*cos(t)**2*smooth(900,885,y),z],
    color:(p,n,u,v)=>blend(rgb(0xddbab0),rgb(0xfff6e6),.671+.12*n[1]-.24*bell(v-.471,.059)+.131*n[2]),
    edge:(p,n,u,v)=>3.52-1.73*smooth(.56,.83,v),ink:0x472d36},58,24);
  // 细压线和深色橡胶外底按同一轮廓收边。
  const rim=[];
  for(let i=0;i<60;i++){
    const t=TAU*i/60;
    rim.push([x+38.1*sp(sin(t),.738),882.76+3.22*cos(t)**2,18.5+65.4*sp(cos(t),.738)]);
  }
  a.line(rim,1.52,0xbe9688,skin,{axis:[0,1,0],loop:true,steps:65});
  a.loft([[898.9,33,59,14,x],[902.67,32.4,55,14,x],[904.36,29,51,14,x],[904.72,23,40,14,x],[904.724,.2,.21,14,x]],
    {color:0x452d33,exponent:.75,skin},42,12);
  // 鞋底的支撑中心用封口面补齐，静坐抬脚时看不到内部和鞋面。
  a.oval([x,904.06,14],[15,.624,28],{color:0x452d33,skin},20,8);
  // 细小分段的防滑纹沿脚掌和鞋跟排布，轮廓不越过支撑平面。
  for(const dz of [-26,-16,29,39,49]){
    const path=[];
    for(let i=-4;i<=4;i++)path.push([x+4.6*i,904.35+.019*cos(i),dz+2.1*cos(i*.84),.392]);
    a.line(path,.39,0x664954,skin,{sides:6,steps:12});
  }
}
// 双排米白色鞋带、鞋眼与侧面压线都置于鞋楦外侧，侧视时能分出层次。
function bindings(a,id,s){
  const x=legAxis(s),skin=toeWeight(id);
  for(const [z,t] of [[53.22,.387],[65.29,.433]]){
    const path=[];
    for(let i=0;i<=14;i++){
      const q=(i/7-1)*t;
      const p=trainer(x,q,z,5.78);
      path.push([p[0],p[1]+2.59*(q/t)**2,p[2]+1.6*(1-(q/t)**2),2.76,2.81]);
    }
    a.sweep(path,{skin,color:cream,edge:2.16,ink:navy,axis:[0,0,1]},12,23);
    for(const sign of [-1,1]){
      const p=trainer(x,sign*t,z,1.48);
      a.oval(p,[4,3.9,3.41],{skin,color:0xe6cabe,ink:navy,edge:1.3},12,7);
    }
  }
  for(const sign of [-1,1]){
    // 鞋帮线迹为一排短针，脚跟连接处留小段空隙。
    for(let i=0;i<14;i++){
      const f=i/14;
      const at=t=>trainer(x,sign*(.935+.133*sin(t*PI)+.296*smooth(.62,1,t)),-42+94*t,1.81);
      a.line([at(f),at(f+.041)],.64,0xebcbbd,skin,{sides:5,steps:3,axis:[0,1,0]});
    }
    const seam=[];
    for(let i=0;i<=7;i++)seam.push([x+4.83*sign,854+4.24*i,-44.58-.37*i]);
    a.line(seam,1.24,0x36242c,skin,{steps:10});
    for(let i=0;i<6;i++){
      const y=855+4.6*i;
      a.line([[x+2.96*sign,y,-47],[x+2.96*sign,y+2.4,-47]],.56,0xead1c4,skin,{sides:5,steps:3});
    }
  }
}

// 双脚正对前方，共用同一条鞋底基准线。
function buildSteps(a){
  for(const [name,make] of [['Legs',leg],['Socks',sock],['Shoes',shoe],['Laces',bindings]]){
    a.part(name);
    for(const [id,s] of sides)make(a,id,s);
  }
}

return {buildSteps};
})();

// 封装 motion 部件。
const DG_motion=(()=>{
const {sin,cos,PI,TAU,abs,min,max,hypot,sat,smooth,sub,unit,xyz,paper,U} = DG_atelier;
const {sides} = DG_rig;

// 站姿的角色中心、步幅和座面距地均使用米。一个步行循环内左右各落脚一次。
const walking={seconds:1.08,distance:172*U,steps:2};
const seatLevels={Bench:.4895,Sofa:.599,Floor:0};
const sittingMeshes=['Skirt','Sweater','Knits'];

// 形态键以腰口为固定边。后片铺在座面上，前片沿大腿隆起，在膝下卷回。
function compress(name,[x,y,z],floor) {
  const t=smooth(600,690,y),mid=smooth(-18,71,z),side=smooth(46,137,abs(x));
  if(name!=='Skirt'){
    const p=t*mid;
    return [x*(1+.026*t),y-(floor?20:12)*p,z+(floor?9:10)*p];
  }
  const v=sat((y-650)/137),rel=max(0,y-650),front=mid*(1-side*.29);
  const lap=front*smooth(651,716,y);
  const lift=(floor?55:35)*lap*(1-.49*v);
  // 后片以实际座高为基面。布料触到凳面后逐渐铺开，折边保留不足一毫米的空隙。
  const hem=(floor?8.72:9.01)*smooth(685,765,y)*(1-smooth(-27,80,z));
  return [x*(1+(floor?.184:.073)*v),
    y-rel*(.455+(floor?.25:.106)*front)-lift-(floor?20:12)*t*mid+hem,
    z+front*((floor?12:13)+v*(floor?36:26))*t-(1-mid)*11*v];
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
  const hold=kind.endsWith('Hold'),blinkOnly=kind==='blink',waving=kind==='wave',breathOnly=kind==='breath';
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
  // 对所有相关网格同时写入形态键，保证裙边和上衣下摆贴合。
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
    if(!breathOnly){
      const stamps=blinkOnly?[.29]:idle?[1.12,3.93,4.27]:walk?[.69]:hold?[1.38]:[.55];
      write('Eyes.morphTargetInfluences',[blink(t,stamps)]);
    }
    if(blinkOnly)continue;
    // 招手先把手臂向前移出短发的范围，随后前臂和手掌错开半拍摆动。
    const hello=waving?smooth(.04,.31,f)*smooth(.96,.73,f):0;
    const greet=hello*sin(phase*3.2-.25);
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
    turn('Head',.014*breathe-.09*lead+.036*go+.056*hello,.028*sin(wave+.21)+.063*hello,.023*sin(phase)+.017*sin(phase*2)+.092*hello);
    turn('Fringe',-.012*sin(wave-.6)-.016*lead,0,.008*sin(wave-1.12));
    turn('Nape',-.035*sin(wave-.79)-.031*lead,0,.018*sin(wave-.98));
    for(const [id,s] of sides){
      // 外层短发与发尾接力，前鬓的力度单独控制以免遮住眼睛。
      turn('Bob'+id,-.024*cos(wave-.49)-.037*lead,.013*sin(wave),s*.014*sin(wave));
      turn('End'+id,-.042*cos(wave-.94),0,s*.039*sin(wave-.71));
      turn('Lock'+id,.021*sin(wave-.71),0,.012*sin(wave-.24));
      const hi=s>0?hello:0,tilt=s>0?greet:0;
      // 袖子蓬松，抬臂时手肘前移，挥手时前臂向外让出脸颊。
      turn('Arm'+id,(walk?s*.29*swing:.026*sin(wave))-(floor?.735:.53)*go-.22*lead-1.42*hi,
        -.056*s*go+.05*hi,s*(.017+.03*sin(wave)-.19*go+.13*lead)+.20*hi);
      turn('Elbow'+id,-.034-(walk?.076*(1+s*swing):.015*b)-(floor?.54:.47)*go-.746*hi,0,-s*.23*go+.325*tilt);
      turn('Hand'+id,.03*cos(wave)+.15*go-.25*hi,0,s*.035*cos(wave)+.35*tilt);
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
    ['Idle',6.4,'idle'],['Blink',.65,'blink'],['Breathe',3.2,'breath'],['Wave',2.8,'wave'],['Walk',walking.seconds,'walk'],
    ['SitBench',1.48,'seat',seatLevels.Bench],['BenchIdle',3.2,'seatHold',seatLevels.Bench],
    ['SitSofa',1.58,'seat',seatLevels.Sofa],['SofaIdle',3.2,'seatHold',seatLevels.Sofa],
    ['SitFloor',1.32,'floor'],['FloorIdle',3.2,'floorHold']
  ];
  model.animations=clips.map(args=>clip(T,model,...args));
  model.userData={unit:'m',height:1.25,forward:'+Z',up:'+Y',pivot:'feet',walking,seatLevels,seatTravel:426*U};
}

return {buildMotion,seatLevels,walking};
})();

// 封装 proportions 部件。
const DG_proportions=(()=>{
const {FLOOR,U,section} = DG_atelier;

// 统一画风稿为 1671 × 941。58 到 905 是发顶至鞋底，与同系列的 1.25 米对应。
const draftScale=875/847;
// 头发、眼睛、肩部与衣摆用同一垂直标尺，眼位低于第一版，肩到手腕更紧凑。
const head=[[25,25],[65,66],[100,101],[164,175],[235,266],[287,316],[325,354],
  [361,387],[383,408],[439,468],[456,482],[478,502],[510,534]];
const upper=[[394,422],[437,467],[461,484],[493,509],[514,526],[549,552],[577,572],
  [607,599],[638,631],[673,665],[710,705]];
const pleats=[[640,632],[668,659],[697,691],[749,748],[772,776],[786,793],[809,815]];
// 同一层曲面和它的反向墨线始终套用相同的变换。
function metric(name){
  if(['Ears','Face','Eyes','Head','Nape','Fringe'].includes(name)||/^(Hair_|Bob|End|Lock)/.test(name))return head;
  if(['Skirt'].includes(name)||/^Skirt[0-9]/.test(name))return pleats;
  if(['Neckline','Sweater','Sleeves','Hands','Knits','Chest','Neck','Spine'].includes(name)||/^(Hand|Arm|Elbow)/.test(name))return upper;
  return null;
}
// 以脚底为支点校准静止网格、骨架和眨眼形态键，座高和步幅则保留场景单位。
function alignSeries(T,model){
  const rig=model.getObjectByName('Face').skeleton;
  model.updateMatrixWorld(true);
  const anchors=new Map();
  for(const b of rig.bones){
    const p=b.getWorldPosition(new T.Vector3()),table=metric(b.name);
    if(table)p.y=(FLOOR-section(table,FLOOR-p.y/U)[1])*U;
    p.x*=draftScale;if(table)p.z*=draftScale;
    anchors.set(b,p);
  }
  for(const [b,p] of anchors){
    b.position.copy(p);
    if(anchors.has(b.parent))b.position.sub(anchors.get(b.parent));
  }
  for(const obj of model.children){
    if(!obj.isSkinnedMesh)continue;
    const g=obj.geometry,at=g.attributes.position,table=metric(obj.name);
    const dz=table?draftScale:1;
    for(let i=0;i<at.count;i++){
      const srcY=FLOOR-at.getY(i)/U;
      const dstY=table?section(table,srcY)[1]:srcY;
      for(const d of g.morphAttributes.position??[]){
        const target=table?section(table,srcY-d.getY(i)/U)[1]:srcY-d.getY(i)/U;
        d.setXYZ(i,d.getX(i)*draftScale,(dstY-target)*U,d.getZ(i)*dz);
      }
      at.setXYZ(i,at.getX(i)*draftScale,(FLOOR-dstY)*U,at.getZ(i)*dz);
    }
    at.needsUpdate=true;
    g.computeBoundingSphere();
  }
  model.updateMatrixWorld(true);rig.calculateInverses();
}

return {alignSeries,draftScale};
})();

// 封装 doubao 部件。
const DG_doubao=(()=>{
const {alignSeries} = DG_proportions;
const {Atelier} = DG_atelier;
const {buildHair} = DG_hair;
const {buildOutfit} = DG_outfit;
const {buildSteps} = DG_steps;
const {buildMotion} = DG_motion;
const {setSkinTone} = DG_skin;
const {rig} = DG_rig;
const {buildFace,addBlink} = DG_face;

// 独立构建豆包娘。只需要宿主传入 Three.js，不占用窗口、网络和定时器。
function createDoubaoGirl(T,options={}) {
  const detail=options.detail??1;
  if(!Number.isFinite(detail)||detail<.42||detail>1.5)throw RangeError('模型精度范围为 0.42 至 1.5');
  const a=new Atelier(T,detail);
  rig(a);
  buildFace(a);
  buildHair(a);
  buildOutfit(a);
  buildSteps(a);
  const model=a.finish(options.ambient!==false);
  addBlink(T,model);
  alignSeries(T,model);
  buildMotion(T,model);
  setSkinTone(model,options.skinTone);
  return model;
}

return {createDoubaoGirl};
})();

// 封装 controller 部件。
const DG_controller=(()=>{
const {createDoubaoGirl} = DG_doubao;
const {setSkinTone} = DG_skin;
const {walking,seatLevels} = DG_motion;

// 每个行为可以由多个标准剪辑组成，落座结束后只循环保持姿态的部分。
const actions={
  Stand:[],Idle:['Idle'],Walk:['Walk'],Bench:['SitBench','BenchIdle'],
  Sofa:['SitSofa','SofaIdle'],Floor:['SitFloor','FloorIdle'],
  Blink:['Blink'],Breathe:['Breathe'],Wave:['Wave']
};

// 给 Three.js 场景复用的控制器。时间只由宿主传入，隐藏或暂停时不消耗帧。
function createActor(T,{detail=.52,model=null,height=1.25,skinTone=null}={}) {
  model??=createDoubaoGirl(T,{detail});
  if(skinTone)setSkinTone(model,skinTone);
  const container=new T.Group();container.name='DoubaoGirlActor';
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
export const {createActor,actions}=DG_controller;
export const {walking,seatLevels}=DG_motion;
export const {skinPalette,setSkinTone}=DG_skin;
export const {createDoubaoGirl}=DG_doubao;
