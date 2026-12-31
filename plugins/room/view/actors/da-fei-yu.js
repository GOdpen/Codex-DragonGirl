// 大肥鱼 · 小屋用独立模块。由 source/build-room.mjs 按依赖顺序生成。

// 封装 shade 部件。
const DFY_shade=(()=>{
// 只在创建网格时计算柔和的接触阴影。导出 GLB 后仍保留衣领、发束与皮肤之间的明暗关系。
const W=151,H=195,D=137,STEP=5;
const origin=[72,6,73],ratio=700/STEP;
const skip=new Set(['Eyes','Embroidery','Sapphire_Bow','Whale_Shorts']);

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
    const factor=({Face:.44,Hair_Crown:.27,Hair_Flow:.61,Fin_Ribbons:.239,Bonnet_Band:.17,Shoes:.421,WhaleTail:.49})[piece.name]??.49;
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
const DFY_skin=(()=>{
// 色卡是面部基准色。鳍耳不参与换色，腮红、眉色、手与腿各自保留原有的明暗差和线稿。
const skinPalette=[
  {name:'原画',hex:'#ead9cf'},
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
const DFY_atelier=(()=>{
const {shade} = DFY_shade;

// 以大肥鱼的正面三视图为基准，每米按七百个设计单位建模，Y 轴朝下、深度朝前。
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
    this.T=T;this.detail=detail;this.root=new T.Group();this.root.name='DaFeiYu';
    this.bones=[];this.joints={};this.anchor={};this.pieces=[];this.lookup=new Map();
    this.ink=0x161630;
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
  // 在三维曲线路径上放样，用双半径控制长发、手臂、头饰和鞋带的厚度。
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
    mat.name='Tidal_Ink';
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

// 封装 draft 部件。
const DFY_draft=(()=>{
const {mix,curve,TAU,sin,cos,add,mul,unit,cross,sub,blend,rgb,max,min,smooth} = DFY_atelier;

// 定稿为 1320 × 743 的同尺度三视图。正面脚轴在 (278,708.5)，单位换算独立于网格精度。
const ratio=.776,axis=278,base=6.22;
const navy=0x12152b,midnight=0x161936,thread=0xc8a277;
// 把正视图标记换成骨架所用的三维局部位置。
function mark(x,y,z=0){return [(x-axis)/ratio,(y-base)/ratio,z/ratio];}
// 还原纸面高度，用于分层上色。
function level(y){return (y-base)/ratio;}
// 扫描方向和三维轨迹共用一组控制点，厚度和半径也随尺寸换算。
function path(nodes){return nodes.map(([x,y,z,...t])=>[...mark(x,y,z),...t.map(v=>v/ratio)]);}
// 材料直接烘进顶点，减弱环境光造成的偏色。
function cloth(shadow,base,light,weight=.2){
  const a=rgb(shadow),b=rgb(base),c=rgb(light);
  return (p,n,u,v)=>{
    const tone=-.235*n[0]+.265*n[1]+.413*n[2]-.188+weight*cos(TAU*3*u+.7*v);
    return tone<0?blend(b,a,-tone):blend(b,c,tone);
  };
}
// 织带或衣料上的针迹沿指定表面弯曲。两端可单独收细。
function stitch(a,surface,nodes,color,skin,steps=26,sides=6){
  const pts=nodes.map(([x,y,r=1.15])=>[...surface(x,y),r/ratio]);
  a.line(pts,1.3,color,skin,{steps,sides});
}
// 以圆形参数在弧形面料上做封闭绣片，整块图案跟随蒙皮。
function patch(a,project,outline,center,palette,skin,cols=32,rows=5,reverse=false){
  a.surface(cols,rows,(u,v)=>{
    const p=curve(outline,u,true),t=.002+.998*v;
    return project(mix(center[0],p[0],t),mix(center[1],p[1],t));
  },{skin,color:palette,reverse});
}

return {axis,base,cloth,level,mark,midnight,navy,patch,path,ratio,stitch,thread};
})();

// 封装 rig 部件。
const DFY_rig=(()=>{
const {TAU,sin,cos,smooth} = DFY_atelier;

// 鱼尾静止时斜向自身右方。前视和背视的左右方向应当相反。
const tailRoute=[
  [0,623,-32,3,4],[-1,672,-85,30,30],[-8,712,-131,59.1,56],
  [-43,760,-154,59.5,56],[-86,802,-166,46.1,42.7],[-131,826,-186,32.3,31.7],
  [-171,839,-203,23,24.7],[-208,841,-223,19.3,19.2],[-237,840,-246,3.7,4.5]
];

// 两侧的骨骼名遵循角色本人的左右方向。
// 站立时双脚轴线偏向画面右侧，鞋尖稍微朝内，脚掌与踝关节共享位移。
const legAxis=s=>s<0?3.65:2.14;
const sides=[['L',1],['R',-1]];
const tailNames=['TailRoot','Tail01','Tail02','Tail03','Tail04','Tail05','Tail06','Tail07','TailTip'];

// 小腿和安全裤必须沿相同的区间弯曲，裤脚位置由小腿关节完全接管。
function kneeBend(y){
  return smooth(725,788,y);
}

// 把关节放到实际的旋转中心，在相同的初始站姿下导出和预览。
function rig(a) {
  a.joint('Root',null,[0,905,0]);
  a.joint('Pelvis','Root',[0,674,-3]);
  a.joint('Spine','Pelvis',[0,613,0]);
  a.joint('Chest','Spine',[0,544,2]);
  a.joint('Neck','Chest',[0,493,1]);
  a.joint('Head','Neck',[0,450,-2]);
  a.joint('Sprout','Head',[0,122,16]);
  a.joint('Fringe','Head',[5,168,117]);
  // 裙摆四周各有独立控制点，保证坐姿时能避开膝盖和凳面。
  for(let i=0;i<12;i++){
    const t=i*TAU/12;
    a.joint('Skirt'+i,'Pelvis',[59*sin(t),622,54*cos(t)]);
  }
  a.joint('Bib','Chest',[0,529,66]);
  // 将长发与肩膀分开，避免抬手时把头发拉向手腕。
  for(const [id,s] of sides) {
    a.joint('SideLock'+id,'Head',[s*138,281,70]);
    a.joint('Hair'+id,'Head',[s*136,402,-70]);
    a.joint('HairMid'+id,'Hair'+id,[s*147,523,-99]);
    a.joint('HairTip'+id,'HairMid'+id,[s*174,652,-111]);
    a.joint('Ear'+id,'Head',[s*175,352,-31]);
    a.joint('FinTip'+id,'Ear'+id,[s*226,378,-96]);
    a.joint('Arm'+id,'Chest',[s*70,529,-6]);
    a.joint('Elbow'+id,'Arm'+id,[s*106,601,-23]);
    a.joint('Hand'+id,'Elbow'+id,[s*139,666,-38]);
    a.joint('Thigh'+id,'Pelvis',[s*48+legAxis(s),690,-1]);
    a.joint('Shin'+id,'Thigh'+id,[s*51+legAxis(s),784,2]);
    a.joint('Foot'+id,'Shin'+id,[s*53+legAxis(s),862,-6]);
    a.joint('Toe'+id,'Foot'+id,[s*53+legAxis(s)-s*5.1,887,29]);
  }
  // 逐节控制尾部的弯曲，尾鳍不再作为独立悬浮物。
  tailRoute.forEach((p,i)=>a.joint(tailNames[i],i?tailNames[i-1]:'Pelvis',p));
  // 两瓣尾鳍共用尾柄，扇面的收拢和展开可以独立编辑。
  a.joint('FlukeA','Tail07',[-214,837,-224]);
  a.joint('FlukeB','Tail07',[-213,847,-223]);
}

return {kneeBend,legAxis,rig,sides,tailNames,tailRoute};
})();

// 封装 face 部件。
const DFY_face=(()=>{
const {sin,cos,PI,TAU,abs,max,min,sqrt,pow,blend,rgb,bell,section,mix,smooth,curve,sub,xyz,paper} = DFY_atelier;
const {sides} = DFY_rig;

// 按正面量横向半径，按左视图量前后深度。脸下半部保留微鼓的面颊和圆下巴。
const jaw=[
  [148,.4,2,1],[178,95,85,-94],[232,151,132,-152],[282,169,146,-163],
  [318,168,142,-157],[339,166,144,-149],[352,163,151,-145],[363,164,164,-139],
  [380,161,166,-132],[398,160,164,-123],[408,159,161,-116],[420,156.5,155,-109],[437,148,145,-96],
  [452,128,124,-70],[461,112,112,-42],[471,84,92,-25],[478,48,69,-1],[481.6,.4,49,48.5]
];

// 让眼窝处的曲率更平缓，鼻尖过渡到稍鼓的脸蛋，两侧视角都保留眼睛。
function faceDepth(x,y) {
  const [,w,f,b]=section(jaw,y);
  const t=min(.999999,abs(x)/w),s=sqrt(1-t*t);
  const base=(f+b)/2+(f-b)/2*s;
  const orbital=120.9-.497*(abs(x)-40)-.00102*pow(abs(x)-75,2)+.012*(y-344);
  const influence=(1-bell(x,36))*smooth(.997,.785,t)*smooth(247,304,y)*smooth(446,393,y);
  // 太阳穴处适当内收，让发梢从侧脸向前拢时有连续的接触面。
  const recess=smooth(88,134,abs(x))*smooth(1,.852,t)*smooth(251,300,y)*smooth(450,388,y);
  return mix(base,orbital,influence)-9.03*recess;
}

// 面部皮肤的额头压暗、自然红晕和耳侧反光烘入顶点色，夜景也能保留表情。
function faceColor([x,y,z],n){
  // 象牙色的脸颊在刘海下自然转暖。面部暗部保留肤色，不染上藏蓝发色。
  const rim=smooth(440,482,y)*.255+smooth(96,178,abs(x))*.211;
  let c=blend(rgb(0xeddcd2),rgb(0xe1c9bf),rim);
  c=blend(c,rgb(0xe3d1c5),.94*smooth(406,317,y));
  const blush=x<0?bell(x+113,43)*bell(y-415,32):bell(x-107,47)*bell(y-393,31);
  return blend(c,rgb(0xea9585),.473*blush);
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
    return [s*x,h,faceDepth(s*x,h)+layer+1.4*sin(ang)+(layer>5?(s<0?22.15:15.61)*smooth(106,142,x):0)];
  },{reverse:s<0,color,tone:a.mesh.name==='Face'?3:0});
}

// 面部的每一笔都有三维位置和正常的深度遮挡。
function buildFace(a) {
  a.part('Face');
  // 头部下缘加密，确保下巴的轮廓不会变成折线。
  a.surface(102,67,(u,v)=>{
    const y=148+333.6*(1-cos(PI*v))*.5, [,w,f,b]=section(jaw,y);
    const t=u*TAU,x=w*sin(t),h=cos(t);
    const z=h>=0?faceDepth(x,y):(f+b)/2+(f-b)/2*h;
    return [x,y,z];
  },{color:faceColor,tone:1,
    // 在眼窝深处逐渐收薄描边壳，避免斜视时从眼皮内侧透出竖向暗线。下巴与侧脸的轮廓保留原笔宽。
    edge:([x,y,z])=>4.12-5.1*smooth(92,112,z)*smooth(304,337,y)*smooth(437,409,y)*smooth(1.5,11,abs(x))*smooth(92,68,abs(x)),
    ink:0x362337});
  // 头部下缘用连续细线收口，避免领口翻过脸颊的轮廓。
  const chin=[];
  for(let i=0;i<=53;i++){
    const t=i/53,rad=(2*t-1)*1.27,x=136*sin(rad);
    let lo=448,hi=481.6;
    for(let k=0;k<14;k++){
      const y=.5*(lo+hi);
      if(section(jaw,y)[1]>abs(x))lo=y;else hi=y;
    }
    const [,,f,b]=section(jaw,lo);
    chin.push([x,lo+.66,(f+b)/2,.12+2.32*pow(max(.0001,sin(PI*t)),.52)]);
  }
  a.line(chin,1.72,0x39232e,'Head',{steps:66,sides:6,axis:[0,1,0]});
  // 保留原稿中一边浅、一边偏桃色的眉梢，裸露长度由刘海决定。
  eyelid(a,-1,[[60,285,.3],[64,286.2,1.9],[75,288.3,2.1],[84,292,.42]],0xc4877f,2.8);
  eyelid(a,1,[[50,290.5,.25],[55,291.2,3.51],[66,293,3.27],[78,296.5,2.58],[83,297.6,.2]],0xce867b,2);
  // 保留定稿中只在右脸明显的两道短腮红。
  irisDisc(a,-1,128.1,411.1,3.91,9.21,0xe8a699,1.8,-.375,14,3);
  irisDisc(a,-1,107.5,412.6,3.97,9.61,0xe4a291,1.8,-.286,14,3);
  a.part('Eyes');
  // 两眼各自的轮廓沿画稿上的转折点排布。控制点横轴从鼻梁中线向外，纵轴朝下。
  for(const [id,s] of sides){
    const right=s>0;
    const outline=right?
      [[49,312],[44,322],[41.5,337],[43,350],[48.2,361.5],[56,371],[67,379],[82,383.8],[98,385.4],[112,383.2],[123.3,376.5],[129.1,364.7],[129.5,350],[126.3,337.5],[116,329.2],[91,320],[67,314]]:
      [[48,317],[42,325],[36.85,338],[35.3,353.6],[38.75,367.2],[45,378],[54.5,387],[68,392.35],[86,395.1],[102,394.4],[116,390],[124,382.2],[128.6,369],[126.5,355.4],[120.8,344],[112,334],[86,326],[65,321]];
    const cx=right?87.4:83.6,cy=right?350:359.6;
    // 同一个闭合轮廓控制外圈、虹膜和眼底的暗部。虹膜下边微微向上收，留出加宽的下眼线。
    function iris(scaleX,scaleY,raise,tint,layer){
      a.surface(60,11,(u,v)=>{
        const [wide,high]=curve(outline,u,true);
        const t=.002+.998*v;
        const x=s*(cx+(wide-cx)*t*scaleX),y=cy+(high-cy)*t*scaleY+raise;
        return [x,y,faceDepth(x,y)+layer];
      },{reverse:s<0,color:tint});
    }
    iris(1,1,0,(p,n,u,v)=>blend(rgb(0x495472),rgb(0x373348),.84*smooth(.928,1,v)),2.38);
    // 虹膜上缘压入靛蓝，眼底透出一小块浅海色，颜色不会随镜头变化。
    iris(.825,.827,.15,([x,y],n,u,v)=>{
      const l=abs(x)-cx,h=y-cy-.16*l;
      const base=blend(rgb(0x35406a),rgb(0x6585b0),.127+.847*smooth(-29,30,h));
      return blend(base,rgb(0x334371),.094*smooth(.68,1,v)+.071*bell(l-24,18));
    },3.86);
    // 高光相对于瞳心有明显偏移，彩色反光落在虹膜下部。
    const warm=(p,n,u,v)=>blend(rgb(0xfffaf2),rgb(0xe1dfe2),.28+.45*v);
    const pale=(p,n,u,v)=>blend(rgb(0xb3d8dc),rgb(0x9dc4d3),.29+.44*v);
    if(right){
      irisDisc(a,s,70.4,330.9,19.56,13.46,warm,5,.21,36,7);
      irisDisc(a,s,87.5,374.38,14.38,6.39,pale,5,.11,32,6);
    }else{
      irisDisc(a,s,88.25,338.96,19.37,13.06,warm,5,.188,36,7);
      irisDisc(a,s,81.6,380.72,18.11,7.98,pale,5,.331,32,6);
    }
    const lashes=right?
      [[40,313.5,.4],[42.5,313.5,5.25],[49,314,7],[65,316,7.64],[84,320,7.9],[107,326,7.8],[126,333,7.15],[139,335,5.6],[144.23,337.1,.3]]:
      [[35.1,316.5,.33],[38.2,316.75,5.57],[47,317.6,8.1],[68,320.7,8.64],[90,326.4,8.06],[110,333.1,8.03],[124,338.4,7.41],[137,343,6.37],[143.65,344,4.39],[145,344.65,.25]];
    eyelid(a,s,lashes,(p,n,u,v)=>blend(rgb(0x0e1427),rgb(0x273053),.366+.21*n[1]-.128*v),6.94);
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
    const ez=faceDepth(x,ey)+lift+(isLash?.65-(s<0?13.1:8.14)*smooth(106,142,l):0);
    delta.push(...sub(xyz([x,ey,ez]),pos));
  }
  const d=new T.Float32BufferAttribute(delta,3);d.name='Blink';
  g.morphTargetsRelative=true;g.morphAttributes.position=[d];
  mesh.updateMorphTargets();
}

return {addBlink,buildFace,faceDepth};
})();

// 封装 crown 部件。
const DFY_crown=(()=>{
const {TAU,PI,cos,sin,abs,pow,mix,blend,rgb,bell,sat,paint,smooth,curve,add,sub,mul,frame,unit,between} = DFY_atelier;
const {sides} = DFY_rig;
const {ratio,mark,path,navy,cloth} = DFY_draft;

// 两片鳍耳的上脊和下缘独立放样。外侧向后掠过，侧视时露出有厚度的浅色扇缘。
function finEar(a,id,s){
  const root='Ear'+id,tip='FinTip'+id;
  const outline=s>0?[
    [385,225,3,382,312,-14,7],[412,236,-15,404,316,-31,13],
    [433,251,-37,419,332,-54,15],[452,269,-61,439,339,-72,13],
    [469,286,-84,459,337,-94,11.4],[486,301,-106,478,334,-109,9],
    [502,314,-124,496,331,-125,5],[506,319,-133,506.4,321,-133.7,1.4]
  ]:[
    [156,229,-6,155,311,-14,9],[123,243,-19,133,324,-33,13],
    [103,263,-39,117,342,-53,14],[89,280,-65,102,348,-74,13],
    [74,296,-90,84,346,-94,11],[56,312,-111,66,345,-112,8.6],
    [40,326,-126,45,342,-128,5.9],[35,332,-134,35.1,334.2,-134.7,1.3]
  ];
  // 将波浪边缘融入鳍本体。耳根和外缘分别绑定，行走时有轻微的弹性。
  function shell(u,v){
    const [x,y,z,X,Y,Z,r]=curve(outline,v);
    const w=sin(TAU*u),face=cos(TAU*u),t=.5+.5*w;
    const h=2.3*sin(PI*6.45*v+.7)*smooth(.66,1,t)*sin(PI*v);
    const rise=r*face*(1+.071*cos(PI*6*v));
    return mark(mix(x,X,t)+s*.732*rise,mix(y,Y,t)+h-.104*rise,mix(z,Z,t)+.669*rise);
  }
  // 藏蓝主色带三道放射状深纹，下面留一圈灰蓝色镶边。
  function palette(p,n,u,v){
    const height=.5+.5*sin(TAU*u);
    const border=.813-.039*cos(PI*6.42*v+.12)-.066*bell(v-.49,.026);
    const fold=.062*cos(18*v+2.8*u)+.026*sin(8*u);
    const body=blend(rgb(0x131f43),rgb(0x475f95),.423+.168*n[2]-.108*n[0]+fold-.159*height);
    const hem=blend(rgb(0x6d809e),rgb(0xc4d9df),.518+.322*n[2]+.096*n[1]-.062*v);
    return blend(body,hem,smooth(border-.017,border+.017,height));
  }
  a.surface(74,54,shell,{skin:(p,n,u,v)=>between(root,tip,smooth(.22,.91,v)),color:palette,edge:(p,n,u,v)=>3.74*(1-.33*smooth(.943,1,v)),ink:navy,reverse:s>0});
  // 窄边顺着鳍尖转折，封闭末端截面，透视缩小时仍留有墨线。
  const end=shell(0,1);
  a.oval(end,[1.93,1.94,1.72],{color:navy,skin:tip,edge:1.13,ink:navy},12,8);
  for(const off of [0,.5]){
    const line=[];
    for(let i=0;i<=40;i++){
      const v=.18+.816*i/40,border=.813-.039*cos(PI*6.42*v+.12)-.066*bell(v-.49,.026);
      const u=off+(off? -1:1)*Math.asin(2*border-1)/TAU;
      line.push([...shell(u,v),.27+.84*sin(i*PI/40)]);
    }
    a.line(line,1.04,0x15264e,p=>between(root,tip,smooth(167,276,abs(p[0]))),{steps:49,sides:6});
  }
}

// 女仆发箍沿头顶的横向拱线包住头发，用独立的衬底和收褶布面形成连续厚度。
function bonnet(a) {
  const line=path([[104,247,-47,.36,6],[119.5,195,-32,7,21],[144,147,-14,7.5,27],
    [185,113,-4,9,30],[226,96,3,8,32],[266,92,5,7.1,33.3],
    [314,96,1,8,32],[353,110,-7,8,30],[390,142,-18,8,28],
    [413,185,-27,7.5,24],[425,222,-36,6,16],[433,242,-43,.44,6]]);
  a.part('Bonnet_Band');
  const trim=0x332936;
  // 缎带内侧的米色基布承接分片的褶边。
  a.sweep(line,{axis:[0,0,1],edge:2.78,ink:trim,
    warp:(p,t,v,c,n)=>add(p,mul(n,-(12.3-10.8*sin(t))*smooth(0,.12,v)*smooth(1,.855,v))),
    color:cloth(0x756a70,0xcfc6bd,0xfff8ef,.05)},32,92);
  a.part('Maid_Bonnet');
  // 每片花边都绕着头箍中轴弯曲，根部略收，朝着头顶外侧展开。
  const count=12;
  // 收褶从一侧发夹连续延伸到另一侧，内衬略埋进发面。
  function fabric(u,v){
    const t=TAU*u,flute=count*v,phase=flute+.043*sin(t);
    const center=curve(line,v),dir=sub(curve(line,v+.001),curve(line,v-.001));
    const [a,b]=frame(dir);
    const f=pow(abs(sin(PI*phase)),.65);
    const end=smooth(0,.07,v)*smooth(1,.934,v);
    const h=(center[3]*.817+7.19*f)*(.017+.983*end);
    const d=(center[4]+2.1+1.58*f)*(.037+.963*end);
    return add(center,add(mul(a,h*sin(t)+1.76*end-11.4*end*pow(.5-.5*sin(t),1.25)),mul(b,d*cos(t))));
  }
  // 将侧光和缝线阴影烘进褶边的棉布色。
  function cotton(p,n,u,v){
    const f=abs(sin(PI*(count*v+.043*sin(TAU*u))));
    const light=.452+.189*n[1]+.184*n[2]-.135*n[0]+.086*sin(PI*v)+.139*f-.348*bell(f,.218);
    return blend(rgb(0x8c8188),rgb(0xfffcf4),light);
  }
  a.surface(32,12*12,fabric,{color:cotton,edge:(p,n,u,v)=>4.05*smooth(0,.071,v)*smooth(1,.918,v),ink:trim});
  // 深色内沿紧贴底带，正面和背面均有独立的一道窄线。
  for(const u of [-.055,.563]){
    const hem=[];
    for(let j=0;j<=123;j++){
      const t=j/123,v=.036+.928*t;
      const p=fabric(u,v);
      // 发缝处的小凸点跟随头顶弧线，让内沿恰好压住布根。
      p[1]+=5.39*bell((p[0]+15),15);
      const z=u<0?3.31:-3.39;
      hem.push([p[0],p[1],p[2]+z,.33+2.28*pow(sin(t*PI),.37)]);
    }
    a.line(hem,1.99,0x20213d,'Head',{sides:7,steps:135});
  }
  // 立体压线从每段最窄的位置翻向背面，前后都能辨认发箍分段。
  for(let i=1;i<count;i++){
    const seam=[];
    for(let j=0;j<=15;j++){
      const u=-.029+j*.0367,v=(i-.043*sin(TAU*u))/count;
      const p=fabric(u,v);
      seam.push([...p,.35+1.27*pow(sin(PI*j/15),.48)]);
    }
    a.line(seam,1.1,0xb1a5a2,'Head',{steps:19,sides:6});
  }
}

// 两侧各有一只海蓝色发夹，接在头箍下缘与鳍耳之间。
function ribbons(a){
  a.part('Fin_Ribbons');
  for(const [id,s] of sides){
    const x=s>0?431.7:102.4,y=s>0?241:252,z=-33.1;
    const n=[s*.865,0,.502],w=[s*.502,0,-.865];
    // 发夹上的蓝玻璃扣有凸起的弧面和一小块亮窗反光。
    function place(dx,dy,h){
      return mark(x+w[0]*dx+n[0]*h,y+dy,z+w[2]*dx+n[2]*h);
    }
    for(const d of [-1,1]){
      const cp=[[1,1,0,4,3],[8,-1,1,10,5],[12,-3,2,12,6.4],[15,-4,2,8,5.9],[16.19,-4,1,.27,.27]];
      const pts=cp.map(([dx,dy,h,r,q])=>[...place(dx*d,dy*d,h),r/ratio,q/ratio]);
      a.sweep(pts,{axis:n,edge:3.06,ink:navy,color:paint(0x164773,0x5db3d1,.03)},16,19);
    }
    a.oval(place(0,0,2),[6.11,8.87,6.4],{color:paint(0x15537c,0x73b6d2),edge:2.21,ink:navy},16,12);
    a.oval(place(-6,-3,7.3),[2.41,2.95,1.9],{color:0x97cfdb},12,8);
  }
}

// 发箍、鳍耳和发夹各自可选，便于调整颜色和绑定。
function buildHeadwear(a){
  a.part('Fin_Ears');
  for(const [id,s] of sides)finEar(a,id,s);
  bonnet(a);
  ribbons(a);
}

return {buildHeadwear};
})();

// 封装 hair 部件。
const DFY_hair=(()=>{
const {TAU,PI,abs,sin,cos,min,max,pow,mix,blend,rgb,section,curve,smooth,bell,paint,between,along,add,unit,sub,mul,cross} = DFY_atelier;
const {sides} = DFY_rig;
const {faceDepth} = DFY_face;

// 头顶的横截面依次为高度、画面左半径、前后深度和画面右半径。头发的分量略向左偏。
const volume=[
 [112,.16,-8,-8.5,.15],[115,65,38,-55,48],[125,94,65,-98,73],[142,122,92,-132,96],
 [172,152,128,-159,123],[204,178,152,-178,147],[228,194,168,-192,162],
 [275,205,180,-206,181],[319,214,177,-212,187],[370,215,169,-212,188],
 [430,209,145,-210,191],[510,192,137,-209,181],[560,186,129,-202,180]
];
// 以弧线参数、距面部中线的宽度和高度定位每一绺刘海。中间为齐刘海，两侧从发缝自然翻落。
const fringeLeft=[
  [0,0,312.86],[.123,26,312.3],[.241,51,313.3],[.307,73,313.2],
  [.345,81.3,309],[.377,87.1,297],[.403,87.2,279],[.425,86.5,253],[.438,86.7,240],
  [.466,89.5,258],[.51,98,275],[.598,112,293],[.666,124,309],[.74,132,324],
  [.794,132,339],[.918,155,361],[1.10,180,388]
];
const fringeRight=[
  [0,0,312.7],[.11,23,312.4],[.193,41,312.4],[.226,49,313.1],
  [.264,52,305],[.297,56.5,267],[.328,60,235],[.355,64.2,253],
  [.437,75,267],[.512,89.3,284],[.608,104,302],[.668,116,311],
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

// 蓝发的明暗来自额前的漫反射、刘海外缘的蓝色反光，以及落在耳后的深色投影。
function pearl(p,n,wave=0) {
  const [x,y,z]=p;
  const t=.406+.062*n[1]-.105*n[0]+.127*n[2]+.163*bell(y-253,127)
    -.19*bell(y-426,73)+.196*smooth(450,774,y)+wave;
  return blend(rgb(0x101a3d),rgb(0x5275ac),t);
}
// 后脑保留一整片深靛蓝，只有转到发尾时才提亮。接缝处用同一颜色过渡。
function backTint(p,n,offset){
  const [x,y,z]=p;
  const front=pearl(p,n,offset);
  const fade=smooth(30,-111,z);
  const base=.22+.13*bell(y-180,91)*smooth(187,0,x)+.54*smooth(422,769,y)+.046*sin(x*.041)+.058*n[1];
  const k=base+.095*smooth(425,622,y)*sin(x*.063-y*.017);
  return blend(front,blend(rgb(0x101b41),rgb(0x3b69a5),k),fade);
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
  const h=cos(theta),s=sin(theta),r=mix(wide,narrow,smooth(-.23,.42,s));
  const mid=(f+back)/2;
  const groove=bell(p-(left?.438:.328),.046)+.5*bell(p-.166,.017)+.6*bell(p-.97,.04);
  // 刘海边缘贴合定稿，中段由头颅椭球导向，内层绕回发根形成实际厚度。
  const depth=1-.012*groove*smooth(.2,.65,v);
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
  const height=y-7*fold+4.58*bell(x+14,14)*smooth(148,114,y)+.91*smooth(161,113,y)-arched;
  return [x*mix(rad,1-.008*fold,fringe),height,mid+.5*(f-back)*z*depth*(rad-.2*fold*fringe)-41*lock*rim-24*lock*rim*bell(y-334,33)-8*center+6*sweep-17*smooth(250,317,y)*smooth(.55,.19,p)];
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

// 浅蓝碎光是沿头发曲率的窄带，用两条手画边界控制宽度。
function shine(a,control,color) {
  // 保持光斑的里外两道手绘曲线与发面一致。
  a.surface(20,4,(u,v)=>{
    const [theta,top,bottom]=curve(control,u);
    const p=crown(theta,mix(top,bottom,v));
    return [p[0]+1.45*sin(theta),p[1]-1.4,p[2]+1.45*cos(theta)];
  },{color,wrap:false});
}

// 发尾对中段和末段关节用柔和的连续蒙皮过渡。
function hairWeights(id,y) {
  if(y<455)return between('Head','Hair'+id,smooth(329,455,y));
  if(y<608)return between('Hair'+id,'HairMid'+id,smooth(455,603,y));
  return between('HairMid'+id,'HairTip'+id,smooth(608,732,y));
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
    const bend=smooth(.58,.95,v)*.72;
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
    if(s>0&&(main||kind==='side')){
      const low=smooth(518,639,p[1]);
      p[0]-=low*smooth(126,227,p[0])*(main?10+32*smooth(672,773,p[1]):28);
      p[1]-=(main?17:8)*smooth(689,781,p[1]);
    }
    if(s<0&&main)p[1]+=9*smooth(683,774,p[1]);
    // 两侧弯回的细发与主发束之间留一条透光的缝，幅度沿弧长平滑过渡。
    if(s<0){
      if(fly)p[0]+=4.5*bell(p[1]-699,14)*smooth(.82,.72,v)-9.04*smooth(-280,-252,p[0])*bell(p[1]-659,26);
      else p[0]+=4.22*bell(p[1]-660,44)*smooth(-198,-244,p[0]);
    }else if(fly){
      p[0]+=(6.91*bell(p[1]-664,28)-6.25*bell(p[1]-717,19))*smooth(211,234,p[0]);
    }
    if(s<0&&kind==='front'){
      p[0]-=21*bell(p[1]-610,59)*smooth(-241,-153,p[0])+3*bell(p[1]-503,47)*smooth(-141,-100,p[0]);
    }
    // 正面的大绺落在袖筒之后，从侧面能读出肩、手臂和发尾的分界。
    const fall=smooth(392,553,p[1]);
    if(kind==='front')p[2]-=fall*(s>0?58.1:76.3)*(1-.26*smooth(658,782,p[1]));
    if(fly)p[2]-=fall*(s>0?45:34)*smooth(-146,-34,p[2]);
    // 后脑中央的长发缓缓向里收，贴着尾根弯回，使后背形成一条狭长的开口。
    if(kind==='rear'){
      const inward=smooth(441,612,p[1])*(1-.57*smooth(617,739,p[1]));
      p[0]-=s*inward*(7.49+9.68*bell(p[1]-578,54))*smooth(182,85,abs(p[0]));
      p[1]+=39*smooth(644,737,p[1]);
      p[2]+=19.04*bell(p[1]-655,93);
    }
    if(main)p[2]-=fall*20*smooth(-204,-67,p[2]);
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
      const low=.643-.365*smooth(514,675,p[1])+.093*sin(9*k+v*4);
      col=blend(col,rgb(0x172047),smooth(-.1,.86,cos(k))*low);
    }
    if(fly&&cos(k)>0)col=blend(col,rgb(s<0?0x223a6c:0x1e366a),.48*cos(k));
    if(kind==='front'){
      const core=s<0?.426:.318;
      const shade=core+.146*across+.033*n[1]+.073*cos(k*3+8*v)-.486*bell(p[1]-456,88)
        -.138*bell(p[1]-582,55)+.403*smooth(553,739,p[1]);
      col=blend(col,blend(rgb(0x15234e),rgb(0x508bc5),shade),.88*smooth(-.38,.04,cos(k)));
    }
    return col;
  }
  a.surface(cols,rows,point,{color,skin:p=>hairWeights(id,p[1]+(fly?25:0)),
    edge:(p,n,u,v)=>(fly?4.04:4.45)*smooth(fly?.015:.153,fly?.16:.386,v)*smooth(1,.959,v),
    ink:fly?0x101730:0x10162f,reverse:s<0});
  if(main){
    hairLine(a,point,id,s,[[.432],[.411],[.426],[.47],[.43]],.19,.888,1.92,0x223c72);
    hairLine(a,point,id,s,[[.46],[.432],[.432],[.411],[.451]],.40,.834,3.64,0x35619e);
    hairLine(a,point,id,s,[[.152],[.116],[.11],[.153],[.122]],.394,.96,1.98,0x20386c);
  }else if(kind==='rear'){
    hairLine(a,point,id,s,[[.617],[.592],[.573],[.549],[.607]],.282,.929,2.61,0x1b3566);
    hairLine(a,point,id,s,[[.423],[.427],[.488],[.443],[.474]],.28,.916,2.01,0x192e5e);
    hairLine(a,point,id,s,[[.514],[.503],[.525],[.484],[.536]],.418,.833,3.03,0x2d568d);
  }else if(kind==='front'){
    hairLine(a,point,id,s,[[-.215],[-.214],[-.222],[-.22],[-.22]],.115,.841,2.75,0x151a3a);
    hairLine(a,point,id,s,[[.16],[.207],[.163],[.182]],.143,.664,1.77,0x1f3663);
    hairLine(a,point,id,s,[[.145],[.124],[.139],[.108]],.276,.602,5.24,0x487cb3);
    // 宽亮面从肩部沿波峰向下走，到发尾前自然渐消。
    if(s<0)a.surface(9,33,(u,v)=>{
      const t=.171+.396*v,center=.036+.047*sin(PI*2.24*v);
      const w=.053*pow(max(.0004,sin(PI*v)),.69);
      return point(center+(u-.5)*w*2,t,1.1);
    },{wrap:false,reverse:true,skin:p=>hairWeights(id,p[1]),color:(p,n,u,v)=>blend(rgb(0x244377),rgb(0x548ac1),.191+.231*sin(PI*u)+.529*v)});
    hairLine(a,point,id,s,[[-.036],[-.078],[-.052],[-.103]],.401,.753,3.06,0x284679);
  }else if(kind==='side'){
    hairLine(a,point,id,s,[[.232],[.25],[.283],[.233]],.165,.898,1.92,0x192c5c);
    hairLine(a,point,id,s,[[.345],[.32],[.353],[.314]],.31,.84,2.5,0x2b4781);
  }
}

// 每侧六组有体积的分层发束。每行依次是中心横轴、高度、深度和截面宽度向量、厚度。
function backHair(a,id,s) {
  // 底层在头顶下方合拢，顺着背部分成两片，在尾巴两侧朝外翻卷。
  strand(a,id,s,[
    [72,262,-88,36,0,12,42],[81,340,-94,97,0,52,87],
    [88,399,-107,111,0,52,105],[96,445,-112,108,-2,43,108],
    [104,501,-129,98,-10,39,101],[117,553,-153,91,-21,35,94],
    [144,603,-164,83,-31,33,87],[169,649,-160,66,-16,27,65],
    [168,691,-151,55,4,24,53],[159,724,-137,42,0,15,42],
    [172,754,-118,30,-20,4,28],[197,769,-103,12,-18,2,18],
    [224,772,-95,3,-10,0,9],[249,759,-87,-.12,-.22,0,.16]
  ],'main',42,69);
  // 贴近背面的里卷，露出柔软的尖端，和尾根始终留有空间。
  strand(a,id,s,[
    [42,288,-98,26,0,12,29],[59,369,-163,58,0,26,29],
    [61,433,-181,69,0,16,39],[73,501,-202,67,-7,14,42],
    [92,551,-217,65,-23,16,45],[127,603,-221,58,-31,10,46],
    [150,650,-214,43,-15,2,41],[157,684,-210,36,7,1,29],
    [143,706,-202,23,14,-3,19],[116,718,-200,5,10,-4,9],
    [92,707,-191,-.11,.14,0,.13]
  ],'rear',28,59);
  // 人物右侧的大束从面颊平缓扫至裙边，另一侧折进肩前短卷的后面。
  const curtain=s<0?[
    [170,364,-23,19,-3,4,22],[158,423,3,28,-3,2,42],[155,469,5,33,-1,1,40],
    [151,511,4,36,-4,4,43],[159,553,-7,37,-19,4,42],[185,599,-21,40,-24,0,37],
    [213,640,-39,33,-7,0,34],[220,682,-39,31,14,4,31],[203,709,-49,31,16,1,28],
    [192,731,-49,32,2,1,30],[197,758,-50,23,-10,2,22],[217,777,-50,10,-11,1,12],
    [240,780,-48,1,-6,1,7],[255,772,-42,-.1,-.24,0,.14]
  ]:[
    [156,353,-47,14,-3,5,23],[158,405,-30,34,-4,2,34],[151,478,-44,31,2,2,38],
    [147,528,-58,42,-7,1,42],[161,559,-74,46,-15,1,41],[189,603,-81,39,-15,-3,42],
    [190,646,-77,33,12,0,36],[170,680,-67,33,9,4,34],[165,716,-66,34,-3,2,33],
    [177,749,-56,27,-18,2,29],[202,767,-54,10,-20,1,20],[231,765,-41,-1,-12,0,11],
    [251,752,-24,-.12,-.15,0,.19]
  ];
  strand(a,id,s,curtain,'front',32,77);
  // 外侧的转折缕沿耳后向下，在侧视角形成第二个可辨认的弯钩。
  strand(a,id,s,[
    [173,354,-88,15,0,3,29],[179,409,-93,25,-4,0,32],
    [184,491,-145,32,-8,-3,54],[194,548,-189,30,-12,-11,48],
    [221,605,-207,27,-10,-6,43],[239,651,-202,19,4,7,28],
    [219,687,-171,17,11,10,29],[197,710,-139,10,4,2,23],
    [203,738,-109,6,-6,3,12],[223,748,-97,.12,-.21,0,.11]
  ],'side',20,52);
  // 耳后的披发沿大束边缘展开，耳朵下端的一缕在肩外形成细长的空隙。
  const upper=s<0?[
    [195,346,-51,10,0,1,14],[213,404,-67,6,0,0,11],[221,449,-94,4,0,0,8],
    [231,484,-110,4,-1,0,7],[251,528,-120,5,-2,0,8],[262,563,-128,5,0,0,10],
    [260,592,-123,5,2,0,12],[246,608,-119,6,4,0,8],[230,626,-115,.11,.25,0,.17]
  ]:[
    [171,349,-67,9,0,0,14],[186,390,-71,6,0,0,12],[187,437,-87,5,0,0,8],
    [205,491,-90,4,-2,0,7],[232,527,-89,3.5,-3,0,9],[241,553,-86,3.8,-1,0,7],
    [237,575,-87,4,2,0,8],[228,593,-92,5,5,0,7],[211,602,-103,-.08,.18,0,.16]
  ];
  strand(a,id,s,upper,'fly',16,48);
  // 较低的一根由宽卷过渡到薄片再回勾。两侧的外翻方向和收尖位置按画稿单独设置。
  const ring=s<0?[
    [179,399,-29,13,0,2,18],[205,440,-75,21,2,4,29],[208,491,-98,27,-3,7,38],
    [216,538,-94,22,-5,6,29],[221,581,-82,14,3,1,22],[239,611,-73,12,-5,0,15],
    [265,637,-78,11,-5,0,20],[269,665,-77,12,2,1,18],[252,691,-76,14,9,1,16],
    [227,704,-72,18,10,1,23],[209,715,-67,24,0,1,23],[219,732,-64,19,-14,2,21],
    [251,740,-66,4,-14,3,16],[273,728,-69,-8,-13,1,12],[285,705,-70,-5,-4,0,5],[282,695,-67,-.11,.19,0,.16]
  ]:[
    [175,385,-15,7,0,1,13],[184,427,-28,12,-2,1,27],[176,479,-32,17,-6,2,31],
    [180,529,-39,17,-10,1,30],[200,571,-32,14,-8,1,24],[240,598,-21,11,-5,2,19],
    [260,640,-22,9,-2,1,16],[248,673,-33,11,7,2,21],[218,693,-36,15,10,1,22],
    [206,719,-41,18,-4,0,22],[217,741,-42,15,-14,1,20],[244,756,-36,2,-12,0,15],
    [262,745,-31,-6,-5,0,8],[262,728,-27,-.21,.08,0,.28]
  ];
  strand(a,id,s,ring,'fly',20,91);
  // 后发外侧的小回勾，在侧面与主体之间留一道月牙形的光隙。
  if(s>0)strand(a,id,s,[
    [107,471,-164,4,0,0,5],[129,530,-191,12,0,0,12],
    [159,561,-216,12,0,0,11],[177,597,-241,10,0,0,8.6],
    [185,638,-263,8.48,0,0,8.33],[185,679,-257,8.4,0,-3,8.03],
    [182,705,-243,9.9,0,0,10],[178,716,-219,12,2,1,11],
    [171,716,-186,15,2,3,16],[164,702,-165,5,2,1,9],[156,692,-156,.18,.09,0,.23]
  ],'fly',22,55);
}

// 脸颊旁的一大绺由两条不同走向的轮廓围成。前四列依次是外缘和内缘的横向距离与高度，
// 最后三列给出两端深度和曲面的前后半径。上端藏进刘海，下面顺着鼓起的脸颊内扣。
const cheekArc=[
  [111,184,90,184,50,52,10],[159,220,117,223,44,54,29],[193,269,132,269,41,67,43],
  [209,296,136,301,39,79,46],[218.8,325,137,330,33,85,47],[221,355,137.5,345,28,87,47],
  [220.3,387,137.3,366,32,91,46],[212,407,137.9,381,38,93,42],
  [199,431,148.1,392,47,81.4,37],[182,448,153.19,402,53,75.6,31],
  [163,457,152.9,415,61,72,27],[148,462,147.28,427,68,70,23],
  [136,463,136,441,74,75,15.2],[123,458,127,448,82,86,7.75],[115.67,452.64,115.62,452.23,94,94,.25]
];

// 椭圆截面往发梢翻转，前后两面保持连续，笔画和发面使用相同的参数。
function cheekShape(u,v,lift=0){
  const [xo,yo,xi,yi,zo,zi,r]=curve(cheekArc,v);
  const t=TAU*u,h=.5+.5*sin(t);
  const x=mix(xi,xo,h),y=mix(yi,yo,h);
  const tuck=25.8*bell(x-142,24)*bell(y-345,36);
  return [-x-lift*sin(t),y,mix(zi,zo,h)+(r+lift)*cos(t)-tuck];
}

// 用与背发相同的连续样条塑造鬓发，分开眼前碎发、耳侧短发和碰到肩头的发绺。
function sideHair(a,id,s){
  // 顶部固定在头颅，肩前长发逐渐过渡到下层长发的运动。
  function lock(points,type,steps) {
    const basic=s<0?cheekShape:lockShape(points,s),long=type==='shoulder';
    // 颧骨处留出连贯的圆弧，鳍耳的下方收出微微内扣的发丝。
    function shape(u,v,lift){
      const p=basic(u,v,lift);
      if(s>0&&!long){
        p[2]-=12.22*smooth(138,180,p[0])*bell(p[1]-373,93);
        if(type==='cheek'){
          p[2]-=7.8*bell(p[0]-138,22)*bell(p[1]-335,38);
          p[0]+=5.14*bell(p[1]-368,33);
          p[2]-=15.91*bell(p[1]-337,69)-4*smooth(374,416,p[1]);
        }else{
          p[0]+=1.98*bell(p[1]-367,64);
          p[2]-=16.4*bell(p[1]-320,82);
        }
      }
      return p;
    }
    // 时序和动作权重与上一层相连，避免发片从发根脱开。
    const skin=p=>long?between('SideLock'+id,'Hair'+id,smooth(433,557,p[1])):between('Head','SideLock'+id,smooth(325,445,p[1]));
    // 内侧出现柔和的蓝紫色暗部，在发丝隆起处留一条细窄的淡色亮面。
    function color(p,n,u,v){
      const angle=u*TAU;
      const k=(long?.21:s<0?.177:.205)+.072*bell(sin(angle)+.23-.11*cos(5*v),.48)-.013*bell(p[1]-420,78);
      const lit=pearl(p,n,k-.043*bell(sin(angle)-.72,.265));
      // 额侧的发面共享一层柔和的海蓝色，弱化小体积上过于集中的高光。
      const tone=blend(rgb(0x183069),rgb(0x4f79b2),.653+.105*sin(angle*2)+.156*smooth(350,542,p[1]));
      if(long)return blend(tone,rgb(0x0b1c44),.73*bell(p[1]-449,57));
      return blend(lit,tone,.62*smooth(.05,.67,cos(angle)));
    }
    a.surface(s<0?36:type==='cheek'?34:26,steps,shape,{color,skin,reverse:s<0,ink:0x0e1227,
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
        pos[2]+=s<0?3.47:1.18;
        path.push([...pos,(cheek?2.37:2.61)*pow(sin(f*PI),.32)+.12]);
      }
      // 平滑接触线的切线，让收笔处保留弧度。
      const trace=path.map((p,i)=>lockSpline(path,i/(path.length-1)));
      a.line(trace,2.04,0x111329,skin,{steps:72,sides:9});
    }
    if(type==='cheek'){
      stroke([[.14],[.167],[.167],[.16]],.36,.885,1.36,0x253d70);
      stroke([[.229],[.241],[.248],[.249]],.568,.986,2.09,0x121837);
    }else if(long){
      stroke([[-.072],[-.054],[-.133],[-.088]],.212,.91,1.72,0x19345e);
      stroke([[.081],[.045],[.016]],.321,.782,2.1,0x3966a2);
      stroke([[-.226],[-.222],[-.211],[-.229]],.257,.975,2.04,0x101835);
    }else{
      stroke([[.145],[.121],[.15],[.118]],.236,.686,1.29,0x3f5c94);
      stroke([[.243],[.248],[.247],[.23],[.236]],.32,.885,2.13,0x111329);
      stroke([[-.061],[-.045],[-.054]],.255,.667,1.6,0x4d73a4);
      stroke([[.289],[.314],[.327],[.248]],.105,.934,1.77,0x1d2b58);
      // 额前一侧的水蓝色反光，直接贴在耳侧的弧面上。
      if(s<0)a.surface(22,7,(u,v)=>{
        const [angle,top,bottom]=curve([[-.045,.245,.249],[-.025,.229,.256],[.01,.231,.274],
          [.045,.216,.296],[.071,.18,.291],[.097,.184,.264],[.104,.211,.225]],u);
        return shape(angle,mix(top,bottom,v),1.45);
      },{wrap:false,reverse:true,color:0x518dbe,skin});
    }
  }
  // 包过鳍耳前方的蓬松大绺，宽度在颊侧最大。
  const roots=[[82,184,51,5,-3,1,6],[126,231,50,25,-14,2,35]];
  const wing=[[150,286,42,36,-10,-6,42],[156,344,25,34,-1,-12,54],[157,393,32,34,9,-9,52],
    [145,420,56,32,20,-4,42],[130,438,68,15,14,-7,25],[105,450,88,-.03,.1,-.02,.2]];
  lock([...roots,...wing],'temple',s<0?92:61);
  // 两侧发梢各有不同的走向。一侧翘向脸颊，另一侧提前收笔让出腮红。
  const fringeTips=[[142,269,43,1,0,0,1],[148,296,62,13,-6,1,18],
    [153,337,70,29,0,0,32],[154,368,66,30,2,-1,35],[148,400,74,21,13,-4,26],
    [115,421.3,97,13,9,-5,14],[96,421,123,-.09,.19,0,.37]];
  if(s>0)lock(fringeTips,'cheek',61);
  // 耳后长发在肩头收成一枚小弯钩。
  if(s>0)lock([[163,343,-30,7,0,1,9],[158,399,-19,34,16,0,35],[147,450,-6,31,13,0,36],
    [132,481,9,30,10,-3,31],[118,513,22,23,6,1,26],[117,537,27,17,-7,2,18],
    [124,551,20,12,-9,0,12],[138,556,9,6,-7,-6,7],[151,554,-1,3.3,-4,-3,4],[155,548,-4,-.11,-.24,-.2,.1]],'shoulder',52);
}

// 构造完整的头发和弯曲的呆毛。
function buildHair(a) {
  // 单独绑定前额的头发及发丝线，轻微的惯性避开眼睛位置。
  a.part('Hair_Crown',p=>between('Head','Fringe',
    smooth(173,302,p[1])*smooth(118,69,abs(p[0]))*smooth(99,145,p[2])));
  // 在前额一带增加取样密度，保留刘海中间的短分线。
  a.surface(224,50,(u,v)=>{
    const f=2*u-1,theta=PI*f*(.346+.654*abs(f));
    return crown(theta,v);
  },{color:(p,n,u,v)=>backTint(p,n,.081+.15*smooth(.62,.91,v)),edge:(p,n,u,v)=>5.38*smooth(0,.075,v)*(1-.96*smooth(0,-148,p[2])*smooth(335,424,p[1]))*(1-.67*smooth(85,127,p[2])*smooth(.657,.85,v)),
    ink:(p,n,u,v)=>blend(rgb(0x131936),rgb(0x3b5287),smooth(80,47,abs(p[0]))*smooth(110,143,p[2]))});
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
    a.line(split,2.6,(p,n,u,v)=>blend(rgb(0x273864),rgb(0x101931),.025+.81*v*v),a.bind,{sides:9,steps:35});
    locks(a,side*.823,.4,.87,1.45,0x2b4281,.078*side);
    locks(a,side*2.23,.34,.81,1.35,0x14244d,.09*side);
    locks(a,side*.659,.36,.74,1.13,0x455f99,.054*side);
    locks(a,side*1.188,.303,.794,1.36,0x263963,-.023*side);
    locks(a,side*2.74,.38,.83,1.6,0x152b57,-.05*side);
    locks(a,side*2.61,.31,.69,1.3,0x1f3869,.05*side);
  }
  // 手工加深刘海内缘和中分转折，让深蓝发在浅肤色前也有清晰轮廓。
  for(const s of [-1,1]){
    const rim=[],rear=[];
    for(let i=0;i<=48;i++){
      const f=i/48,t=s*(s<0?.31+.49*f:.231+.577*f);
      const p=crown(t,.90);
      rim.push([p[0],p[1],p[2]+.8,2.08*pow(max(.001,sin(f*PI)),.18)]);

      const b=crown(s*(PI-.21-.39*f),.044+.274*f);
      rear.push([b[0]+s*.26,b[1]-.9,b[2]-1,2.3*pow(max(.001,sin(f*PI)),.42)]);
    }
    a.line(rim,2.1,0x141c38,a.bind,{sides:8,steps:57});

    a.line(rear,1.67,0x162550,a.bind,{sides:6,steps:30});
  }
  // 原画中左眉的一截在刘海表面若隐若现。沿发面取样，转到侧面时仍贴合。
  const brow=[];
  for(let i=0;i<=18;i++){
    const t=i/18,q=-.389+.135*t,tip=section(fringeLeft,-q)[2];
    const pos=crown(q,.9*pow((292.7-t*6.87-112)/(tip-112),1/1.64));
    brow.push([pos[0],pos[1],pos[2]+.55,.26+1.59*pow(sin(PI*t),.49)]);
  }
  a.line(brow,1.6,0xc08982,a.bind,{sides:7,steps:25});
  locks(a,.117,.755,.895,1.96,0x2d406f,-.017);
  locks(a,-.172,.706,.89,1.72,0x283966,-.024);
  shine(a,[[-.274,.595,.61],[-.238,.524,.677],[-.173,.513,.676],[-.086,.542,.639],[-.018,.528,.626],[.047,.518,.632],[.069,.576,.619]],0x4e86bb);
  shine(a,[[.105,.614,.618],[.129,.566,.633],[.154,.604,.611]],0x4f80b6);
  // 小亮点停留在右侧太阳穴的上方，转动时跟随刘海。
  shine(a,[[.971,.535,.542],[1.024,.519,.576],[1.08,.537,.607],[1.156,.531,.598],[1.212,.506,.541],[1.217,.512,.519]],0x446ea3);
  // 小块的散射高光分别落在头顶、鬓角与后脑，避免大面积塑料反光。
  shine(a,[[-.658,.613,.62],[-.622,.566,.645],[-.565,.537,.609],[-.547,.55,.573]],0x5b91c6);
  shine(a,[[.557,.548,.551],[.58,.526,.558],[.616,.541,.546]],0x4668a1);
  shine(a,[[2.778,.463,.467],[2.813,.444,.484],[2.885,.465,.47]],0x24386b);
  shine(a,[[2.922,.493,.499],[2.944,.469,.526],[3.0,.469,.522],[3.084,.467,.518],[3.115,.49,.506]],0x22376a);
  a.part('Hair_Flow');
  for (const [id,s] of sides) backHair(a,id,s);
  a.part('Hair_Locks');
  for (const [id,s] of sides) sideHair(a,id,s);
  a.sweep([[-125,182,24,1,2],[-161,211,18,14,24],[-192,245,11,15,29],[-221,272,9,12.7,21],
     [-240,298,8,7.1,14],[-237,325,9,5.2,8],[-217,338,10,.1,.4]],
    {color:(p,n,u,v)=>blend(rgb(0x1b2b60),rgb(0x5a7db5),.75+.082*n[2]+.058*n[1]-.15*v),
      edge:(p,n,u,v)=>4.06*smooth(.18,.48,v),ink:0x101630},21,40);
  a.part('Ahoge','Sprout');
  // 呆毛在前后和左右两个轴上同时弯曲，侧视时仍然有明显的弧形。
  a.sweep([[1,133,17,4.48,5.1],[2,94,8,4.3,4.45],[-11,67,-2,6.21,6],
    [-38,46,-20,9,8.72],[-76,39.72,-51,8.56,8.42],[-111,44.1,-84,5.39,5.03],
    [-136,54.2,-107,2.71,2.33],[-154,70,-120,.18,.17]],
    {color:paint(0x17214a,0x527bb9,.081),edge:(p,n,u,v)=>3.87*smooth(.03,.23,v)*smooth(1,.85,v),axis:[0,0,1]},27,55);
}

return {buildHair};
})();

// 封装 outfit 部件。
const DFY_outfit=(()=>{
const {sin,cos,TAU,PI,max,min,abs,pow,blend,rgb,curve,sqrt,bell,smooth,mix,paint,between,U,section} = DFY_atelier;
const {sides} = DFY_rig;
const {ratio,navy,mark,stitch,patch,level,cloth} = DFY_draft;

// 海军蓝主裙、棉麻围裙和淡金线共用一套受控的明暗关系。
const ink=0x241f30,skinShade=paint(0xb9786c,0xffddcf,.1);
const satin=paint(0xa89b97,0xfffcf2,.128),skinLine=0x382330;
const trim=0xc39d72,grosgrain=cloth(0x050b1e,0x151e3f,0x374873,.062);

// 躯干按身高渐变分配三段骨骼的权重。
function trunk(p){
  const y=p[1];
  return y<569?between('Chest','Spine',smooth(536,569,y)):between('Spine','Pelvis',smooth(569,613,y));
}

// 上身的基准剖面在胸前稍鼓，腰带上方有小幅度的收腰。
const bodice=[
  [492,21,21,-1],[500,46,32,-1],[508,77,42,0],[519,88,51,2],[539,87,56,4],
  [554,79,59,6],[577,72,59,4],[596,68,59,1],[618,69,59,1],[652,65,54,0],[675,2,3,0]
];
// 根据水平截面求出外表面位置，用于铺设衬衣、肩带和圆扣。
function chest(x,y,lift=0){
  const [,w,d,c]=section(bodice,y);
  return [x,y,c+sqrt(max(.002,1-x*x/(w*w)))*d+lift];
}

// 白色衬布沿领口延伸至上腰，在腰身上方留出两排白色小纽扣。
function upper(a) {
  a.part('Bodice','Chest');
  // 颈部藏在衣领和下颌之间，随换色功能同步调整。
  a.loft([[424,19,17,-1],[461,20,21,-14],[481,19,22,-7],[493,18,24,0],
    [508,21,26],[528,8,12]],{skin:p=>between('Neck','Chest',smooth(455,506,p[1])),
      color:(p,n)=>blend(skinShade(p,n),rgb(0xba665e),.537*bell(p[1]-480,17)),tone:1,ink:skinLine,edge:3.34},32,16);
  a.loft(bodice,{color:grosgrain,skin:trunk,edge:3.49,ink:navy},60,34);
  // 后襟的折角和三枚小纽扣位于两束头发中间。
  for(const s of [-1,1]){
    a.surface(12,9,(u,v)=>{
      const x=46*s*u,y=mix(521+11*u,551-7*u,v);
      const [,w,d,c]=section(bodice,y);
      return [x,y,c-d*sqrt(1-x*x/(w*w))-2.44];
    },{color:paint(0x776a6a,0xbbb4af,.31),skin:trunk,edge:1.29,ink:navy,wrap:false,reverse:s>0});
    const selvedge=[];
    for(let j=0;j<=12;j++){
      const u=j/12,x=46*s*u,y=538-8*u;
      const [,w,d,c]=section(bodice,y);
      selvedge.push([x,y,c-d*sqrt(1-x*x/(w*w))-3.35]);
    }
    a.line(selvedge,1.43,0xc09861,trunk,{steps:14,sides:6});
  }
  for(const y of [564,578,592]){
    const [,,d,c]=section(bodice,y);
    a.oval([0,y,c-d-1.71],[1.71,1.78,1.23],{color:0x977d6a,skin:trunk},9,6);
  }
  // 细立领绕颈一周，正面中间向下收成 V 字。
  a.loft([[493,20,24,0],[496,23,28,1],[507,32,35,3],[515,33,34,1]],{
    warp:([x,y,z],t)=>[x,y+13.1*bell(x,13)*smooth(12,20,z),z],edge:2.23,ink:navy,
    color:paint(0x587492,0xabc7ce)},40,12);
  // 燕尾领两侧从后颈搭到胸针背后，白棉布的尖角在领结上方露出。
  for(const s of [-1,1]){
    const path=[[21,491,1,3,1.1],[22,495,21,5.4,3.91],[15,499,35,5,4.21],[7,504,49,4.99,2.9],[0,511,66,4,2.9]];
    a.sweep(path.map(([x,y,z,r,d])=>[x*s,y,z,r,d]),{color:paint(0x46516e,0xb5c9cd),edge:2.33,ink:navy},15,19);
  }
  // 乳白色胸襟带细微压褶，外侧埋进肩带。
  a.surface(36,19,(u,v)=>{
    const f=2*u-1,x=(48.1+4.9*sin(v*PI))*f;
    const y=mix(515+f*f*8,578.3-4*f*f+1.68*cos(PI*7*f),v);
    return chest(x,y,2.15+1.01*sin(PI*5*f));
  },{wrap:false,color:(p,n,u,v)=>blend(rgb(0xa19492),rgb(0xfffcf3),
    .58+.21*n[2]-.08*n[0]+.067*sin(TAU*5*u)-.26*(1-v)),skin:trunk,edge:1.32,ink:0x4b4050});
  for(const s of [1,-1]){
    // 水蓝色小披领铺在肩后，侧视时可以看到圆润的翻边。
    const collar=[[24,498,13,4,5],[40,491,4,9,13],[66,491,-1,12.68,20],
      [87,498,-7,15.7,21.6],[91,511,-17,13.2,25],[80,524,-28,3,8]];
    a.sweep(collar.map(([x,y,z,r,d])=>[x*s,y,z,r,d]),{color:paint(0x46536e,0x9db7c5,.061),edge:2.72,ink:navy},19,25);
    // 肩带上的白褶从背后越过肩头，外缘用四个波瓣收起。
    const strap=[[55,575,-39],[61,551,-47],[64,515,-43],[68,500,-12],
      [63,504,25],[56,526,43],[54,551,49],[55,580,45],[54,608,38]];
    // 归一化路径确定肩带边线，同时保证胸前的背带高于袖筒。
    function onStrap(t,x,lift=0){
      const [dx,y,dz]=curve(strap,t),d=smooth(.32,.48,t);
      const z=mix(dz,max(dz,chest(dx+x,y)[2]+5.3),smooth(.47,.68,t));
      return [s*(dx+x),y,z+lift*(2*d-1)];
    }
    // 褶尖向上翻起，褶根与背带连接，肩部换视角时不会露空。
    a.surface(9,50,(u,v)=>{
      const f=.225+v*.662,t=abs(sin(PI*(v*5.03+.044)));
      const end=.112+.888*pow(sin(v*PI),.59);
      return onStrap(f,2.1+u*end*(22.1+8.9*t),1+3.57*t+5.1*sin(u*PI)+u*4);
    },{wrap:false,reverse:s<0,skin:trunk,edge:2.15,ink:0x39313c,color:(p,n,u,v)=>{
      const k=abs(sin(PI*(v*5.03+.044)));
      return blend(rgb(0x998b87),rgb(0xfffbf1),.45+.33*k+.15*u-.33*bell(k,.246)+.049*n[2]);
    }});
    a.surface(10,44,(u,v)=>onStrap(v,13.16*(u-.5),5.94+1.36*sin(u*PI)),{
      wrap:false,reverse:s<0,skin:trunk,edge:2.46,ink:0x30283a,color:satin});
    // 沿肩带两侧和衬衫中缝各缝一根压线。
    for(const j of [-1,1]){
      const points=[];
      for(let i=0;i<=32;i++)points.push(onStrap(i/32,j*6.79,6.17));
      a.line(points,1.5,0x382d3b,trunk,{steps:42,sides:6});
    }
    const placket=[];
    for(let i=0;i<=10;i++)placket.push(chest(s*(9+.21*i),526+i*5.2,4.16));
    a.line(placket,1.39,0x493b43,trunk,{steps:18,sides:6});
  }
  // 深色和浅色两组小圆扣都有略微凸起的扣面。
  for(const y of [545,569]){
    a.oval(chest(0,y,5.01),[3.28,3.47,2.6],{color:paint(0x161529,0x756466),skin:trunk,edge:.89,ink:0x352a33},12,8);
    a.oval(chest(-.8,y-.93,7.6),[.94,.89,.53],{color:0xf1dacf,skin:trunk},8,5);
  }
  for(const y of [587.1,601])for(const x of [-26.1,1.1,26.1]){
    a.oval(chest(x,y-x*x*.00265,1.65),[1.91,2.16,1.55],{skin:trunk,color:0xfff3d8,edge:.78,ink:0x050920},10,6);
  }
  // 腰头包住内衬和围裙的顶部，略呈弧形。
  a.loft([[604,64,55,1],[606,71.2,63,1],[611,72,65,1],[622,73.2,69.5,1],[627.9,74.2,70.9,1],
    [630.3,74,68.2,0],[632,59,55,1]],{color:satin,skin:trunk,edge:2.46,ink,
    warp:([x,y,z],t)=>[x,y+4.01*cos(t),z]},52,15);
  for(const [y,w,d] of [[606.8,72.4,64.1],[628.4,74.8,72.24]]){
    const ring=[];
    for(let i=0;i<48;i++){
      const t=TAU*i/48;
      ring.push([w*sin(t),y+4.01*cos(t),1+d*cos(t)]);
    }
    a.line(ring,1.72,0x312b37,trunk,{loop:true,steps:56,sides:6,axis:[0,1,0]});
  }
  tie(a);
}

// 两翼缎带包向胸前，中心为包金边的海蓝菱形胸针。
function tie(a) {
  a.part('Sapphire_Bow','Bib');
  for(const s of [-1,1]){
    // 宽大的折翼有完整的前面、背面与向内收拢的侧边。
    const shape=[[1,522,74,7,5],[13,521,73,14,11],[33,521,69,23,14.4],
      [49,522,62,27,13.5],[56.6,522,55,26,12],[60.5,518,51,20,9],[62.1,513,48,1.6,1.9]];
    a.surface(32,28,(u,v)=>{
      const [x,y,z,h,d]=curve(shape,v),k=TAU*u;
      return [s*(x-5*sin(k)*v),y+h*sin(k),z+d*cos(k)*(1-.424*bell(sin(k)-.093,.21)*(1-v))];
    },{color:(p,n,u,v)=>blend(rgb(0x06091d),rgb(0x243660),
      .486+.221*n[2]-.101*n[0]+.11*cos(TAU*3*u)-.256*bell(sin(TAU*u),.24)*(1-v)),edge:3.12,ink:0x060a1c,reverse:s>0});
    // 短垂带下端略微斜切，末梢贴着白色胸襟。
    const nodes=[[3,532,65,5,5],[12,540,74,10,5],[22,553,75,14,5],[31,562,72,13.77,4],
      [32,565,71,12.7,2],[32.6,565.9,70,.13,.14]];
    a.sweep(nodes.map(([x,y,z,r,d])=>[s*x,y,z,r,d]),{color:grosgrain,edge:2.39,ink:0x080b20},16,21);
    a.line([[12*s,529,82,.12],[24*s,533,81,1.4],[43*s,534,76,.18]],.9,0x0e1128,'Bib',{steps:16,sides:6});
  }
  // 菱形扣分为黑色托底、米金边、内圈金属和蓝晶体四层。
  for(const [r,f,z,col] of [[18.2,5.2,86,0x0c0b1e],[14.82,3.26,90.5,0xf8dec0],[12.39,2.61,92.45,0x2b293b],[10.79,2.32,93.43,0x276193]]) {
    a.surface(4/a.detail,9,(u,v)=>{
      const k=.002+.998*sin(PI*v),t=u*TAU;
      return [r*k*sin(t),518.5-r*1.053*k*cos(t),z+f*cos(PI*v)];
    },{color:col});
  }
  const gems=[[0,507.9,94.23],[10.24,518.4,94.33],[0,529,94.23],[-10.2,518.5,94.33]];
  const facets=[0x448ac3,0x225792,0x3076ab,0x76badb];
  // 各棱面独立，保留不同蓝色反光和切面锐线。
  for(let i=0;i<4;i++){
    const p=gems[i],q=gems[(i+1)%4];
    a.surface(3,3,(u,v)=>blend(blend(p,q,u),[.4,516,99.7],v*.997),
      {wrap:false,color:(p,n,u,v)=>blend(rgb(facets[i]),rgb(0x9de4ff),.183*v)});
  }
}
// 袖筒沿手臂的骨骼轴展开，轮廓由窄至宽，接双层波浪袖口。
function arms(a) {
  a.part('Sleeves');
  for(const [id,s] of sides) {
    const begin=a.mesh.p.length;
    const b='Arm'+id,e='Elbow'+id,h='Hand'+id;
    // 上臂的泡袖与袖筒相接，弯曲时在肘部连续过渡。
    const armWeight=p=>p[1]<541?between('Chest',b,smooth(493,534,p[1])):between(b,e,smooth(568,628,p[1]));
    const sleeve=[[43,503,-1,4,7],[65,517,-1,22,28],[78,535,0,24,32],[88,554,0,23.7,30],
      [99,572,0,25.3,32],[105,584,0,28.5,34],[106,592,1,24,33],[114,610,2,25,34],
      [124,631,3,28.72,36],[131,643,4,30.4,36.5],[136.1,653.67,5,31.2,36.72]];
    // 在袖子所在的斜平面内绕轴取样。
    const pos=(u,k,rDelta=0,ruffles=0)=>{
      const [x,y,z,r,d]=curve(sleeve,k);
      const c=sin(u),w=cos(u);
      const wave=ruffles*(.2+.8*cos(u*10));
      return [s*(x+c*(r+rDelta+wave)*.88),y-c*(r+rDelta+wave)*.48+wave,z+w*(d+rDelta+wave)];
    };
    // 缎面上用数道柔和折痕示意手肘位置，双侧共用同一放样。
    a.surface(38,40,(u,v)=>pos(u*TAU,v,1.28*cos(7*TAU*u)*v),{
      color:(p,n,u,v)=>blend(rgb(0x070c24),rgb(0x263862),.36+.26*n[2]+.103*n[1]-.1*n[0]
        +.042*sin(TAU*u*7)-.197*bell(v-.59-.067*sin(u*6.28),.043)-.097*bell(v-.39+.051*sin(u*7.5),.036)),
      skin:armWeight,edge:3.42,ink:0x090e26,reverse:s<0});
    // 袖子底部接花边，用圆弧遮住袖筒的开口。
    a.surface(60,14,(u,v)=>{
      const t=u*TAU,p=pos(t,1,-.16-28.2*smooth(.69,1,v),2.31*sin(v*PI));
      return [p[0]+s*v*7,p[1]+v*13.6,p[2]];
    },{color:paint(0x9d8780,0xfff6ec,.09),skin:e,edge:2.8,ink,reverse:s<0});
    for(const [k,r,tint] of [[.815,1.12,trim],[1,2.24,0x090d22]]){
      const path=[];
      for(let i=0;i<40;i++)path.push(pos(i*TAU/40,k,1.4*cos(7*TAU*i/40)*k+1.05));
      a.line(path,r,tint,e,{axis:[s*.47,1,0],loop:true,steps:46,sides:6});
    }
    // 小金珠顺着袖口翻边排布，与裙边的金线呼应。
    for(let m=0;m<12;m++){
      const t=TAU*(m+.16)/12,larger=m%3===1;
      const p=pos(t,.926,1.86+1.23*cos(t*7));
      a.oval(p,larger?[1.67,1.58,1.61]:[1.19,1.21,1.18],{skin:e,color:larger?0xf9e2bc:0xd9b585},9,6);
    }
    // 袖口底部保留独立的波花滚边。
    const lower=[];
    for(let i=0;i<60;i++){
      const t=i*TAU/60,p=pos(t,1,-.86,2.15);
      lower.push([p[0]+s*5.3,p[1]+9.9,p[2]]);
    }
    a.line(lower,1.48,0x271f2e,e,{axis:[s*.47,1,0],loop:true,steps:62,sides:6});
    // 掌心偏向衣裙，露在袖口外的是拇指和一整片圆润的指节。
    a.loft([[661,10,11,10,141*s],[675,16.4,15,11,150*s],[683,17.14,18,12,153*s],
      [689,16.4,16,13,156*s],[695.5,9.54,10.6,14,157*s],[697.25,.3,.3,14,157*s]],
      {skin:h,color:paint(0xc47469,0xfacebc,.057),tone:1,edge:(p,n,u,v)=>3.79*smooth(1,.88,v),ink:0x24172a,
      warp:(p,t,v)=>[p[0],p[1]-.98*sin(t+.43)*sin(PI*v),p[2]]},22,21);
    a.sweep([[141*s,670,17,5],[140*s,678,24,8.18],[140*s,683,24,7.11],[143*s,687,22,4.6],[146*s,688,20,.56]],
      {skin:h,color:paint(0xba7066,0xffddc8,.01),tone:1,edge:(p,n,u,v)=>1.59*smooth(1,.51,v),ink:skinLine},14,12);
    // 手腕和袖筒顺着肩线向后倾斜，侧视时掌心落在袖口下方。
    for(let i=begin;i<a.mesh.p.length;i+=3){
      const y=905-a.mesh.p[i+1]/U;
      a.mesh.p[i+2]-=U*(4.65+38.1*smooth(509,693,y));
    }
  }
}

// 给裙摆的每个区域绑定相邻扇区。腰围保持相对稳定，裙脚随步伐摆动。
function dressSkin([x,y,z]) {
  const u=(Math.atan2(x,z)/TAU+1)%1*12,i=Math.floor(u);
  const f=smooth(617,710,y);
  return {Pelvis:1-f,['Skirt'+i]:f*(1-u+i),['Skirt'+(i+1)%12]:f*(u-i)};
}

// 上裙的三维弧面，后片根据高度向两边分开，让尾巴从裙后开口伸出。
function skirt(t,v,extra=0) {
  const angle=t*(1-.078*smooth(.097,.54,v));
  const fold=cos(angle*13+.28*sin(3*angle)),wave=cos(8*angle);
  const w=68.26+119.4*v+1.9*sin(PI*v)+v*(3.05*fold+1.4*wave)+extra;
  const d=57.5+106*v+17.49*sin(PI*v)-9.9*pow(v,6)+5.3*bell(v-.918,.086)+v*(4.48*fold+2.08*wave)+extra;
  const y=621+v*190.1-(42.2*pow(sin(angle),2)+1.55*fold+5.7*(1-cos(angle)))*v;
  return [w*sin(angle),y,d*cos(angle)+3];
}

// 乳白色内衬在外裙以下露出一圈荷叶褶。遮住内侧，俯仰旋转时不出现孔洞。
function hemShape(t,v) {
  // 褶尖收窄，褶面略鼓，正面能看出一瓣一瓣的翻边。
  const k=cos(t*20),r=106+v*101.7-11.9*sin(PI*v);
  const side=38.18*sin(t)*sin(t)+8*(1-cos(t));
  const y=716+v*(126.4-side)+v*v*(-5.01*k-1.42*cos(t*40)+.66*cos(t*7));
  const w=r+(-.82*k-.44*cos(t*40))*v;
  // 下缘在接近裙脚处先鼓出再折回，侧面保留柔软弧度。
  const depth=w*.733+24.15*bell(v-.877,.114)-5.7*smooth(.954,1,v);
  return [w*sin(t),y,depth*cos(t)];
}

// 给不同材质的下摆描边，使用环向的投影避免滚边在转角打结。
function trimCircle(a,point,radius,color,count,loop=false) {
  const path=[];
  for(let i=0;i<=count-(loop?1:0);i++)path.push(point((i/count-.5)*TAU));
  a.line(path,radius,color,dressSkin,{steps:count,sides:5,axis:[0,1,0],loop});
}

// 裙面和正面腰带。刺绣全部贴合真实褶皱，转到背面也能看到延续的纹样。
function gown(a) {
  a.part('Dress',dressSkin);
  // 下摆里层是封闭的衬裙，开口处也保留足够遮挡。
  a.loft([[613,48,50],[674,87,74],[735,115,97],[765,139,115],[778,150,125],[785,135,108],[792,.1,.1]],
    {color:paint(0x655663,0xc5b7ae,.04),warp:([x,y,z],t,v)=>[x,y-22*sin(t)*sin(t)*v,z]},36,16);
  a.surface(220,27,(u,v)=>hemShape((u-.5)*TAU,v),{
    color:(p,n,u,v)=>{
      const k=cos(u*TAU*20);
      // 褶心沿表面向内折，双侧留出较亮的缎面，靠裙身的上半段落入阴影。
      const lift=.044+.673*v+.094*n[1]+.127*n[2]-.057*k+.094*cos(v*TAU*1.09)+.10*min(0,cos(u*TAU-PI));
      const dent=bell(k+.99,.427)*bell(v-.761,.074);
      return blend(rgb(0x867674),rgb(0xfffaf1),lift-.162*dent-.23*bell(k-1,.21));
    },edge:2.7,ink});
  // 荷叶边往内卷回衬裙，仰视方向同样有完整的内衬和压线。
  a.surface(120,6,(u,v)=>{
    const t=(u-.5)*TAU,outer=hemShape(t,1),inner=[125*sin(t),790-4*cos(t),112*cos(t)];
    const point=blend(outer,inner,v);
    point[1]+=sin(v*PI)*4;
    return point;
  },{color:(p,n,u,v)=>blend(rgb(0x574750),rgb(0xddd0c0),.21+.69*(1-v)),ink,edge:1.6});
  trimCircle(a,t=>hemShape(t,1),2.66,0x302531,214,true);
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
    },{wrap:false,color:(p,n,u,v)=>blend(rgb(0x8e827f),rgb(0xf0e8e0),.127+.62*v)});
    const pts=[];
    for(let j=0;j<=5;j++)pts.push([...hemShape(angle,.42+j*.116),.46+1.57*j/5]);
    a.line(pts,1.62,0x766459,dressSkin,{steps:8,sides:5});
  }
  a.surface(216,25,(u,v)=>skirt((u-.5)*TAU,v),{
    wrap:false,edge:2.65,ink,color:(p,n,u,v)=>{
      const t=(u-.5)*TAU*(1-.078*smooth(.097,.54,v));
      const ridge=t+.013*sin(PI*v);
      const crease=bell(ridge+.177,.036)+.94*bell(ridge+.575,.042)+.74*bell(ridge+.916,.05)+.63*bell(ridge-.785,.042);
      const l=.759+.138*n[2]-.048*n[0]+.051*cos(13*t+.28*sin(3*t))-.124*bell(v,.127)-.024*v
        -.572*crease*smooth(1.024,.54,v)-.083*pow(.5-.5*cos(13*t+.28*sin(3*t)),13);
      return blend(rgb(0x0b1027),rgb(0x2a375f),l);
    }});
  // 在上裙的实际褶脊压出三道收尖的细阴影，顺着裙面弧度延伸。
  for(const [theta,end,width] of [[-.928,.746,.021],[-.593,.904,.023],[-.159,.779,.024]]){
    a.surface(5,20,(u,v)=>{
      const q=.043+(end-.043)*v;
      const crease=theta-.018*sin(PI*v);
      return skirt((crease+(2*u-1)*width*(1-.84*v))/(1-.078*smooth(.097,.54,q)),q,1.22);
    },{wrap:false,color:(p,n,u,v)=>blend(rgb(0x0b1028),rgb(0x1e2847),.182+.343*v+.238*u)});
  }
  trimCircle(a,t=>skirt(t,1),2.42,0x0b0c1b,196);
  // 深色裙里始终托住开衩，尾巴转向侧边时也不会露出白色三角形。
  a.surface(32,13,(u,v)=>{
    const t=(u-.5)*.76+PI;
    const k=.534+.457*v;
    const p=skirt(t/(1-.078*smooth(.097,.54,k)),k,-3.1);
    return [p[0],p[1],p[2]];
  },{wrap:false,skin:dressSkin,color:paint(0x0d1025,0x242e4f,.074),edge:1.85,ink:navy});
  // 后片的开衩用滚边收口，围着鱼尾根部自然展开。
  for(const side of [-1,1]){
    const path=[];
    for(let i=0;i<=22;i++)path.push(skirt(PI*side,.094+.906*i/22,1.2));
    a.line(path,2.3,0xb8aba3,dressSkin,{sides:6,steps:28});
  }
  // 后腰三角形的开口沿着鱼尾的圆截面隆起。两边的滚边在中央相接。
  for(const s of [-1,1]){
    // 从腰头向下摊开的两片布，最后一列过渡回外裙，侧面不会悬空。
    function flap(u,v,lift=0){
      const x=(-.056+u*(53.2+15.3*v))*s;
      const end=504+51.6*pow(u,.86)+5.67*sin(1.12*PI*u);
      const y=mix(484.7,end,v);
      const start=47*sqrt(max(.01,1-.962*u*u));
      const finish=section([[0,91],[.12,117],[.26,140],[.47,151],[.72,152],[.85,139],[1,72]],u)[1];
      const z=mix(start,finish,v)+19.8*sin(PI*v)*sin(PI*u)+lift;
      return [x/ratio,level(y),-z/ratio];
    }
    a.surface(38,24,flap,{wrap:false,reverse:s>0,skin:dressSkin,
      color:(p,n,u,v)=>blend(rgb(0x090f24),rgb(0x20315d),.51+.156*sin(u*PI*2)-.246*v)});
    // 包边使用一个连续窄面，覆盖尾根的左右接缝。
    a.surface(39,6,(u,v)=>flap(u,1-v*(.344-.206*u),1.36+1.08*sin(v*PI)),{reverse:s<0,wrap:false,
      color:(p,n,u,v)=>blend(rgb(0x786e71),rgb(0xe1d9d1),.41+.18*v+.07*sin(u*PI*12))});
    const path=[];
    for(let i=0;i<=38;i++)path.push(flap(i/38,1,1.87));
    a.line(path,1.7,0x292434,dressSkin,{steps:41,sides:6,axis:[1,0,0]});
  }
  // 下摆的暗金滚边从后衩的一侧一直绕到另一侧。
  trimCircle(a,t=>skirt(t,.919,1.82),1.23,0x97734e,226);
  trimCircle(a,t=>skirt(t,.932,1.46),.46,0x12182d,226);
  a.part('Embroidery',dressSkin);
  goldwork(a);
  for(const s of [-1,1])hemBow(a,s);
  apron(a);
}

// 裙摆下缘的麦穗、茎和水滴都沿长裙的实际褶面缝合。
function goldwork(a){
  // 花茎使用极细的线，随离中心的角度变暗。
  function stalk(theta,s,points,color){
    const path=points.map(([d,v,w])=>[...skirt(theta+s*d,v,2.45),w]);
    a.line(path,1,color,dressSkin,{steps:14,sides:5,axis:[sin(theta*.877),0,cos(theta*.877)]});
  }
  // 菱形纹样由短弧包围。两条弧末端各接一片小叶。
  const nodes=[[0,.803],[-.037,.816],[-.069,.845],[-.048,.872],[0,.881],[.05,.866],[.067,.832],[.027,.807]];
  for(let i=-2;i<=2;i++){
    const t=i*1.32;
    const metal=abs(i)===2?0x755a48:abs(i)===1?0x826451:0xa68567;
    a.surface(16,4,(u,v)=>{
      const [x,y]=curve(nodes,u,true);
      return skirt(t+x*(.002+.998*v),mix(.838,y,.002+.998*v),2.67);
    },{color:metal});
    for(const s of [-1,1]){
      stalk(t,s,[[.037,.873,.13],[.095,.891,.95],[.154,.856,1.08],[.207,.864,.78],[.284,.817,.22]],metal);
      stalk(t,s,[[.091,.827,.25],[.112,.866,1],[.141,.873,.56],[.176,.883,.13]],metal);
      stalk(t,s,[[.157,.842,.15],[.197,.799,.76],[.251,.799,1.12],[.308,.828,.32]],metal);
      stalk(t,s,[[.217,.823,.18],[.272,.806,1.11],[.328,.752,1.02],[.345,.747,.18]],metal);
      stalk(t,s,[[.304,.841,.13],[.366,.823,.87],[.432,.833,.72],[.503,.81,.24]],metal);
      stalk(t,s,[[.338,.769,.18],[.385,.779,1.05],[.435,.735,1.28],[.477,.751,.39],[.466,.768,.12]],metal);
      for(const [x,y,d,e] of [[.147,.843,.023,-.033],[.203,.802,-.023,-.028],[.255,.79,.031,-.013],
        [.313,.772,-.014,-.042],[.373,.779,.032,.009],[.437,.739,-.018,-.041],[.469,.741,.031,-.013]]){
        const start=skirt(t+x*s,y,2.38),mid=skirt(t+(x+.44*d)*s,y+.44*e,2.54),end=skirt(t+(x+d)*s,y+e,2.69);
        a.line([[...start,.31],[...mid,1.55],[...end,.15]],1.23,metal,dressSkin,
          {steps:7,sides:5,axis:[sin(t*.877),0,cos(t*.877)]});
      }
      for(const [x,y] of [[.101,.801],[.163,.788],[.395,.725],[.519,.765]]){
        a.oval(skirt(t+x*s,y,2.24),[1.34,1.5,1.24],{color:metal},7,5);
      }
    }
  }
}

// 裙前左右两枚小蝴蝶结用金色滚边压住海军蓝织带。
function hemBow(a,s){
  const theta=.742*s;
  // 在一个裙摆局部坐标系内制作带翼和下垂的两条织带。
  function at(x,y,depth){
    return skirt(theta+s*x*.00936,.75+y*.00603,depth);
  }
  for(const d of [-1,1]){
    // 飘带顺着裙摆自然垂下，离开裙边时末端微微外翘。
    function ribbon(u,v){
      const k=2*u-1,x=(2.4+7.4*v)*d+k*(4.3+v*3.61);
      return at(x,2+v*(35+2.24*d-1.68*k*d),5.3+1.27*cos(k*PI)+1.21*v+2.4*v*v);
    }
    a.surface(12,14,ribbon,{reverse:s<0,wrap:false,edge:1.39,ink:0x090915,
      color:(p,n,u,v)=>blend(rgb(0x0e1126),rgb(0x655c5b),.31+.177*cos(u*PI*3)+.217*v)});
    for(const u of [0,1]){
      const edge=[];
      for(let j=0;j<=14;j++)edge.push(ribbon(u,j/14));
      a.line(edge,1.38,0x0e1024,dressSkin,{steps:15,sides:5});
    }
    const bottom=[];
    for(let i=0;i<=10;i++)bottom.push(ribbon(i/10,1));
    a.line(bottom,1.41,0x0c0c1b,dressSkin,{steps:11,sides:5});
    // 两片环形折翼有向外鼓起的亮面和折暗面。
    function wing(x,y,z=0){
      return at(d*x,y,10.7+z+2.9*bell(x-9,5.4)-.03*y*y);
    }
    const ring=[[1,-2],[7,-4],[16,-9],[19,-9],[20,-3],[19,4],[18,8],[15,7],[6,3],[1,2]];
    patch(a,wing,ring,[11,0],paint(0x040716,0x403137,-.2),dressSkin,25,6,s*d>0);
    for(const [r,c,lift] of [[2.94,0x0b0b1c,0],[1.43,0xd6ac74,1.97]]){
      a.line(ring.map(([x,y])=>wing(x,y,lift)),r,c,dressSkin,{loop:true,steps:31,sides:6});
    }
  }
  a.oval(at(0,0,15.2),[6.2,5.83,5.51],{color:paint(0x5d362b,0xf0c784),edge:1.83,ink:navy},14,9);
  a.oval(at(-.8,-.9,20.5),[1.67,1.31,1.61],{color:0xf9dca4},9,6);
}

// 围裙有一层独立的圆弧前片，比外裙稍微向前鼓；绣花沿同一曲面分层。
function bibPoint(px,py,extra=0){
  const x=(px-280.57632)/ratio,y=level(py),q=(y-621)/190.1;
  const w=72.5+127*q+3.75*sin(PI*q);
  const d=61.7+115.63*q+12.74*sin(PI*q);
  const f=sqrt(max(.021,1-.934*x*x/(w*w)));
  const gather=2.15*bell(q-.17,.129)*cos(.337*x+.4);
  const z=3+d*f+gather+extra+2.18*smooth(.02,.22,q);
  return [x,y,z];
}

// 由腰头到围裙下沿，内外两条线分别控制白棉布的口袋和波浪花边。
function apron(a){
  a.part('Apron',dressSkin);
  const rim=[[230,489,210,491],[224,500,205,499],[218,517,199,515],
    [216.8,532,198,533],[219,546,201,547],[227,557,209,564],[242,566,231,581],
    [260,572.5,255,589.5],[280.6,575.7,280.6,593],[301,572.5,305,589],
    [319,566,329,581],[334,557,350,564],[342,546,360,548],[344.4,532,363,533],
    [342.8,517,361,515],[337,500,356,499],[331,489,350,491]];
  // 花边和口袋共用起伏的接缝，围裙中央横截面保持圆润。
  function edge(u,v,offset=0){
    const [x,y,X,Y]=curve(rim,u);
    const w=abs(sin(PI*(u*18+.045*sin(PI*v))));
    const k=v*(.805+.185*pow(w,.61)+.051*w*w);
    const z=2.97+v*(.53+3.5*w)+2.79*sin(PI*v)+offset;
    return bibPoint(mix(x,X,k),mix(y,Y,k),z);
  }
  // 围裙正片中心使用同一深度曲面，针脚和鲸鱼不会在转身时陷入褶皱。
  const outline=rim.map(row=>row.slice(0,2)).concat([[310,490],[281,491],[251,490]]);
  patch(a,(x,y)=>bibPoint(x,y,3.65),outline,[280,529],
    (p,n,u,v)=>blend(rgb(0xb9a9a0),rgb(0xfffdf4),.615+.147*n[2]+.064*n[1]-.076*n[0]-.16*v**9
      -.28*bell(p[1]-639,17)*(bell(abs(p[0])-49,3.9)+bell(abs(p[0])-55,2.3))),
    dressSkin,104,29);
  a.surface(18*10,13,(u,v)=>edge(u,v),{wrap:false,edge:1.94,ink:0x241f2d,color:(p,n,u,v)=>{
    const petal=abs(sin(PI*(u*18+.045*sin(PI*v))));
    return blend(rgb(0x93847e),rgb(0xfffcf3),.335+.261*petal+.143*n[2]+.103*n[1]+.131*v-.238*bell(petal,.19));
  }});
  // 花边从最外侧往里卷回底裙，斜视时能看到包边厚度。
  a.surface(148,6,(u,v)=>{
    const p=edge(u,1,1);
    return [p[0]*(1-.091*v),p[1]-(1.6+3.2*sin(PI*u))*v,p[2]-v*17.5];
  },{wrap:false,color:paint(0x938782,0xe1d8c9),edge:1.15,ink:0x3f3435});
  // 围裙外缘做深色包边。内侧一道雾灰压线和短针迹绕过鲸鱼图案。
  for(const [v,r,c,h] of [[1,2,0x251e2a,1.11],[.006,1.17,0xb3a59a,2.28],[.134,.93,0xfff6e2,1.21]]){
    const curvePts=[];
    for(let i=0;i<=144;i++)curvePts.push(edge(i/144,v,h));
    a.line(curvePts,r,c,dressSkin,{steps:177,sides:6});
  }
  for(let i=0;i<39;i++){
    const t=(i+.32)/39;
    const start=edge(t,.012,4.07),end=edge(t+.0112,.012,4.1);
    a.line([start,end],.79,0x918881,dressSkin,{steps:4,sides:5});
  }
  // 浅褶从腰间散开。在不同角度下也能看见布面向外展开的明暗。
  for(const s of [-1,1]){
    for(const [x,y,k] of [[37,511,1.27],[46,518,1.82],[52,504,1.06]]){
      const pts=[];
      for(let i=0;i<=10;i++){
        const t=i/10;
        pts.push([...bibPoint(280.58+s*(x+7.44*t-3.07*t*t),mix(494,y,t),4.43),.147+k*pow(sin(PI*t),.741)]);
      }
      a.line(pts,1,0xcabdb5,dressSkin,{steps:16,sides:5});
    }
  }
  whale(a);
}

// 鲸鱼图案由相互叠压的背鳍、躯干、浅色肚皮和三滴水花组成，无需外部贴图。
function whale(a){
  a.part('Apron_Emblem',dressSkin);
  // 分层绣片沿布面起伏，水花和小鲸鱼一起跟随坐姿的围裙形变。
  const layer=h=>(x,y)=>bibPoint(x,y,h);
  const pool=layer(4.26),flipper=layer(4.69),belly=layer(5.14);
  const blue=(p,n)=>blend(rgb(0x344f8c),rgb(0x668cc3),.35+.13*n[1]-.0045*p[0]);
  // 先绣鱼尾的两瓣和向上翘的尾柄。
  patch(a,pool,[[296,550],[296,560],[306,558],[313,553],[317,545],[313,542],[307,545]],
    [306,552],blue,dressSkin,32,7);
  patch(a,pool,[[308,533],[306,537],[308,543],[314,547],[315,541],[313,536]],
    [311,539],blue,dressSkin,24,4);
  patch(a,pool,[[324.8,536.7],[320.1,536.4],[315,538.1],[311.7,544],[313,547],[318.7,546],[323.6,542]],
    [318,542],blue,dressSkin,24,4);
  patch(a,flipper,[[278,527],[266.8,531],[260,541],[259.4,550],[263.2,558.9],[271.8,565.7],
    [283.5,567.7],[296,565.6],[305.3,561.3],[307.7,551.8],[301,542.6],[293.6,533.6],[286.4,528.7]],
    [282,546],blue,dressSkin,46,9);
  // 深色小胸鳍和蓝灰色肚皮在弧线上相接。
  patch(a,belly,[[292.4,554.6],[291.8,561.8],[298.8,565.2],[308.3,566.1],[311.4,563.2],[307,560.7],[302.1,556.4]],
    [302,562],blue,dressSkin,28,5);
  patch(a,belly,[[260,548.1],[261.9,555.9],[268.4,562.7],[280.8,565.8],[295,563.3],[287.6,558.9],
    [279.4,551.7],[270.4,547.4]], [273.4,556.2],(p,n,u,v)=>blend(rgb(0x80a4bd),rgb(0xc2d4d8),.688-.28*v),dressSkin,41,7);
  stitch(a,layer(6.36),[[261.2,547.8,.19],[268.4,546.8,.67],[278.3,550.4,.84],[293.3,562.6,.21]],0x718ea9,dressSkin,23,5);
  // 喷泉的三片水滴向外翻起。
  for(const [x,y,angle] of [[276.9,522.1,-.89],[282.3,517.9,.07],[287.8,522.1,1.03]]){
    const drop=[[0,-3.7],[-3,-1],[-2.7,1.1],[0,3.88],[2.91,.95],[3,-1]].map(
      ([dx,dy])=>[x+dx*cos(angle)-dy*sin(angle),y+dy*cos(angle)+dx*sin(angle)]);
    patch(a,flipper,drop,[x,y],0x5e79ae,dressSkin,19,5);
  }
}

// 身体由三个可以单独定位的结构组成。
function buildOutfit(a) {
  // 脸的中线和女仆裙的中心相差约五毫米，衣服的各层在同一坐标系内对齐。
  const index=a.pieces.length;
  upper(a);arms(a);gown(a);
  for(const piece of a.pieces.slice(index)){
    for(let i=0;i<piece.p.length;i+=3)piece.p[i]+=3.32*U;
  }
}

return {buildOutfit};
})();

// 封装 steps 部件。
const DFY_steps=(()=>{
const {PI,TAU,sqrt,max,sin,cos,bell,mix,pow,sp,smooth,paint,blend,rgb,curve,sub,add,mul,unit,frame,between,along,U} = DFY_atelier;
const {mark,ratio,path,navy} = DFY_draft;
const {sides,tailRoute,tailNames,legAxis,kneeBend} = DFY_rig;

// 从安全裤里面的衔接面向下放样小腿，保留膝盖与脚踝的转动。
function leg(a,id,s) {
  const thigh='Thigh'+id,knee='Shin'+id,foot='Foot'+id;
  // 过渡区不超过实际小腿长度，弯腿时脚踝保持圆润。
  const skin=p=>p[1]<818?between(thigh,knee,kneeBend(p[1])):between(knee,foot,smooth(847,874,p[1]));
  // 裤口以下保留完整的小腿。向上逐渐内收的连接段始终藏在安全裤内，抬腿时不和布面争抢深度。
  a.loft([[765,6,6,2,51*s],[778,27,27.4,2,51*s],[788,33.5,34.3,2,51*s],[806,34,35.1,1,52.7*s],[823,32.1,36,-2,53.2*s],[850,28.93,29.4,-2,53*s],
    [869,26.8,29,1,53*s],[884,24,32,4,53*s],[890,7,9,3,53*s]],
    {skin,tone:1,color:(p,n)=>blend(rgb(0x947c80),rgb(0xf2dcd2),.418+.128*n[1]+.073*n[2]-.36*bell(p[1]-834,18)),edge:3.86,ink:0x4a3539},25,25);
}

// 圆头搭带鞋，用连续的鞋楦放样，前掌平整落在地面。
function shoe(a,id,s) {
  // 脚掌抬起时，前端鞋楦随趾骨轻微弯折。
  const foot=p=>between('Foot'+id,'Toe'+id,smooth(22,51,p[2]));
  const ink=0x0c0d1f;
  // 鞋楦前宽后窄，后跟加高，向前脚尖平滑过渡。
  function form(t,r,f,dy) {
    const l=cos(t);
    const x=53*s+(31.85+5.55*l)*sp(sin(t),.95)*r;
    const y=dy+f*(11.73*l+3.45+2.42*sin(t)*sin(t));
    return [x,y,6+49.5*sp(l,.94)*r];
  }
  const profile=[[.012,0,901.5],[.678,0,901.2],[.924,.023,897.8],[1.002,.078,891.8],[1.03,.18,885],
    [1.012,.55,878],[.937,1,867],[.843,1.27,863],[.795,1.31,863],[.75,1.33,866],[.1,1.39,883]];
  // 浅口鞋面向内翻边，真正包住脚踝。
  a.surface(36,16,(u,v)=>form(u*TAU,...curve(profile,v)),{reverse:true,
    skin:foot,edge:p=>3.52-.68*smooth(895,901,p[1]),ink,color:(p,n,u,v)=>blend(rgb(0x080e25),rgb(0x232c49),.58+.21*n[1]+.105*n[2]-.09*n[0]+.08*bell(v-.55,.16))});
  a.loft([[896,29.5,44.5,6,53*s],[898.64,30.2,45.8,6,53*s],[901.5,28.4,43,6,53*s],[904.5,20.4,39,6,53*s],[904.61,.1,.1,6,53*s]],
    {skin:foot,exponent:.85,color:0x0d0d19},30,7);
  // 鞋口滚线和鞋面横带。
  const rim=[];
  for(let i=0;i<32;i++)rim.push(form(i*TAU/32,.932,1.09,864.3));
  a.line(rim,2.01,0x080b20,foot,{axis:[0,1,0],loop:true,steps:40,sides:6});
  const strap=[];
  for(let i=0;i<=12;i++){
    const t=PI*(i/12-.5);
    strap.push([s*(52.7+24.46*sin(t)),874.32-10.56*cos(t)-1.76*s*sin(t),30.31+6.45*cos(t),3.73,3.11]);
  }
  a.sweep(strap,{color:0x141b34,edge:2.2,ink,skin:foot,axis:[0,1,0]},14,26);
  for(const d of [-1,1])a.line(strap.map(([x,y,z])=>[x,y+d*4,z+1.8]),1.47,0x090e1d,foot,{steps:20,sides:6,axis:[0,1,0]});
  // 鞋带落在鞋边内侧，扣子朝斜前方，正面和侧面都能看到金边与瓷白扣芯。
  a.oval([s*73.54,872.8-1.06*s,37.53],[4.08,4.33,5.24],{skin:foot,color:paint(0x856050,0xffedc6),edge:1.95,ink},16,10);
  a.oval([s*73.7,872.53-1.06*s,41.31],[3.12,3.28,3.13],{skin:foot,color:paint(0x3b2d23,0xb59c6d,.1),edge:.81,ink:0x895d47},13,9);
  a.oval([s*74.1,871.6-1.06*s,43.5],[1.31,1.38,1.14],{skin:foot,color:0xfffdfa},9,6);
  a.oval([s*46.1,889.6,56.53],[2.48,1.61,1.09],{skin:foot,color:0xc3d6e4},11,6);
  a.oval([s*54.6,888.2,56.47],[1.24,1.17,1.13],{skin:foot,color:0xaab9ce},9,5);
}

// 尾巴的法截面随着弯度旋转，背脊始终在弧线的外侧。
function tailFrame(v) {
  const c=curve(tailRoute,v),t=unit(sub(curve(tailRoute,v+.002),curve(tailRoute,v-.002)));
  const angle=.49+1.10*smooth(0,.74,v);
  const [l,d]=frame(t,[0,-sin(angle),-cos(angle)]);
  return {c,t,l,d};
}

// 在指定弧长上放置一个径向采样点，细部在尖端逐渐消失。
function pointOnTail(u,v,thick=0) {
  const ang=u*TAU;
  const {c,l,d}=tailFrame(v);
  return add(c,add(mul(l,(max(.06,c[3])+thick)*sin(ang)),mul(d,(max(.07,c[4])+thick)*cos(ang))));
}

// 在尾柄的每一排鳞片上错开半片，亮边沿自然弧度起伏。
const rows=20,columns=10;
// 沿轴向控制交错弧度。相邻鳞片的尖端共用同一条曲线。
function scallop(k,u) {
  const f=(u*columns+.5*(k%2)+10)%1-.5;
  const arc=sqrt(max(0,1-4*f*f));
  return (k+.472*(arc-.43)*smooth(0,1,k)*smooth(rows,rows-2,k))/rows;
}

// 上下两片尾鳍的边缘沿着不同弧线展开。横截面包含上缘高度、下缘高度和鳍面厚度。
function fluke(a,upper){
  const rows=upper?[
    [134,649,670,5],[116,643,672,14.2],[99,630,670,16.8],[75,620,661,13.61],
    [52,619,653,9.8],[41,620,639,5.7],[37.8,623.1,625.5,1.24]
  ]:[
    [130,654,667,5.2],[111,654,678,15],[95,653,690,16.71],[74,656,697,14.1],
    [55,661,699,11.4],[38,672,699,9.13],[25,689,698,4.9],[23.5,694.7,696.3,.83]
  ];
  const name=upper?'FlukeA':'FlukeB';
  // 鳍面相对于身体斜放，侧视和背视都能读出双叶轮廓。
  function leaf(u,v,lift=0){
    const [x,top,bottom,r]=curve(rows,v),k=TAU*u,t=.5+.5*sin(k);
    const f=cos(k)*(r+lift)*(1+.024*sin(PI*6*t)*sin(PI*v));
    const y=mix(top,bottom,t)+.56*sin(6*PI*t)*sin(v*PI);
    return mark(x-.73*f+2.25*v,y,x-279+.681*f+4.5*sin(PI*v)+(upper?2:-2));
  }
  // 尾柄的权重在根部平缓过渡到鳍骨，避免弯曲时裂开。
  const bone=(p,n,u,v)=>between('Tail07',name,smooth(.01,.68,v));
  // 鳍条间的凹面和透明感由不同深浅的海蓝色形成。
  function tint(p,n,u,v){
    const k=TAU*u,t=.5+.5*sin(k);
    const ribs=.072*sin(PI*(5.1*t+.34*sin(PI*v)))+.034*cos(PI*11*t);
    const shade=.16+.42*sin(PI*v)+.24*max(0,cos(k)**2)+ribs-.21*bell(t-.5,.034)-.198*v**4;
    return blend(rgb(0x101f47),rgb(0x458bca),shade);
  }
  a.surface(42,38,leaf,{skin:bone,color:tint,ink:0x101931,edge:(p,n,u,v)=>4.04*smooth(0,.19,v)*(.38+.62*smooth(1,.87,v))});
  // 鳍条顺着扇面由粗到细展开，颜色根据两面的受光略有差别。
  for(const side of [0,.5])for(const [i,t] of [-.103,-.037,.035,.102].entries()){
    const ps=[];
    for(let j=0;j<=28;j++){
      const f=j/28,v=.139+f*(.802-.059*(i%2)),u=side+t*(.076+.908*f)+.014*sin(f*PI);
      ps.push([...leaf(u,v,.37),.11+1.36*pow(sin(PI*f),.71)]);
    }
    a.line(ps,1.4,i%2?0x4278af:0x244674,p=>between('Tail07',name,smooth(-175,-277,p[0])),{steps:34,sides:6});
  }
}

// 鱼尾表面保持一张连续的深色内衬，每一排大鳞片有单独的弧度和高光。
function tail(a){
  a.part('WhaleTail');
  a.surface(40,49,(u,v)=>pointOnTail(u,v,-.74*smooth(.94,.79,v)),{
    edge:(p,n,u,v)=>4.66*smooth(1,.824,v),ink:0x101834,
    skin:(p,n,u,v)=>along(tailNames,v),color:0x102853});
  for(let row=0;row<rows;row++){
    const span=(u,v)=>mix(scallop(row,u),scallop(row+1,u),v);
    // 腰下深蓝，向下过渡到带水色高光的海蓝，朝背面的鳞片有一道窄亮边。
    function shade(p,n,u,v){
      const f=(u*columns+.5*((row+1)%2)+10)%1-.5;
      const light=pow(max(0,1-4*f*f),.78);
      const turn=.283+.22*sin(PI*row/rows)-.009*row;
      const reflection=bell(p[0]+64,46)*bell(p[1]-770,61)*smooth(-.19,-.88,n[2]);
      const tint=turn-.079*n[0]+.059*n[1]-.11*n[2]+.075*light+.54*reflection;
      const glint=.31*bell(p[0]+58,21)*bell(p[1]-760,42)*smooth(-.15,-.84,n[2])*pow(light,4);
      const base=blend(rgb(0x081333),rgb(0x245898),tint-.313*bell(v,.247)+.054*light);
      const rim=light*bell(v-.858,.133)*(.088+.704*reflection+.064*light+.16*smooth(-.24,-.86,n[2]));
      const blue=blend(base,rgb(0x69c2f5),rim+.19*reflection*light*bell(v-.7,.32));
      const shine=blend(blue,rgb(0x92ddff),glint*bell(v-.854,.114));
      return blend(shine,rgb(0x172b54),.62*smooth(-109,-185,p[0])*smooth(-.53,.53,n[2]));
    }
    a.surface((a.detail>.65?120:80)/a.detail,8/a.detail,(u,v)=>pointOnTail(u,span(u,v),1.49*sin(PI*v)*smooth(rows,rows-3,row)),{
      color:shade,skin:(p,n,u,v)=>along(tailNames,span(u,v))});
    if(!row)continue;
    const gap=.049*smooth(rows,rows-3,row)/rows;
    a.surface((a.detail>.65?120:80)/a.detail,2,(u,v)=>pointOnTail(u,scallop(row,u)+gap*(2*v-1),1.26),{
      color:0x101f45,skin:(p,n,u,v)=>along(tailNames,scallop(row,u)+gap*(2*v-1))});
  }
  a.part('Caudal_Fin');
  fluke(a,true);fluke(a,false);
}

// 将下肢和尾巴注册为可独立编辑的网格。
function buildSteps(a){
  // 以足弓为旋转中心设置轻微内八，网格与法线统一变换，双脚仍共用水平支撑面。
  for(const [part,build] of [['Legs',leg],['Shoes',shoe]]){
    a.part(part);
    for(const [id,s] of sides){
      const {p,n}=a.mesh,start=p.length;
      build(a,id,s);
      const k=part==='Shoes'?-.217*s:0;
      for(let i=start;i<p.length;i+=3){
        const x=p[i]-53*s*U,z=p[i+2];
        p[i]=(53*s+legAxis(s))*U+x*cos(k)+z*sin(k);
        p[i+2]=z*cos(k)-x*sin(k);
        const nx=n[i],nz=n[i+2];
        n[i]=nx*cos(k)+nz*sin(k);n[i+2]=nz*cos(k)-nx*sin(k);
      }
    }
  }
  tail(a);
}

return {buildSteps,tailFrame};
})();

// 封装 shorts 部件。
const DFY_shorts=(()=>{
const {PI,TAU,sin,cos,abs,max,min,mix,blend,rgb,paint,smooth,sat,curve,section} = DFY_atelier;
const {kneeBend} = DFY_rig;
const {patch} = DFY_draft;

// 采用定稿的白底蓝鲸款，腰头、嵌线、水纹和鲸鱼分别用独立的色值。
const palette={
  cloth:0xfffdf5,shade:0xafc5da,band:0x8cc6e8,edge:0x3979af,ink:0x202f50,
  whale:0x327ac5,belly:0xaee7f0,glow:0xfff6cb,threads:0x6099c3
};

// 控制腰围、膝部和收口，行走和落座时采用相同的骨架。
const center=2.895,split=693,bottom=788;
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
// 对称的两条斜袋口，用棉布压线和小铜铆钉封住两端。
function pockets(a,p){
  for(const side of [-1,1]){
    // 微弯的袋沿沿裤腰向外翻，靠近侧缝时收尖。
    const place=(u,d=0,lift=1.7)=>yoke(side*(.726+.688*u+d),652.3+35.96*u+1.87*sin(PI*u),lift);
    a.surface(9,24,(u,v)=>place(v,(u-.5)*.135,1.09+1.3*sin(u*PI)),
      {wrap:false,reverse:side<0,color:fabric(p.band,p.shade,.045),skin:bind});
    for(const d of [-.066,.066])thread(a,t=>place(t,d,1.37),.84,p.edge,25,false);
    for(let j=1;j<10;j++){
      const v=(j-.5)/10;
      thread(a,q=>place(v+.048*q,.006,2.54),.33,0xfffbdf,4,false);
    }
    for(const v of [0,.995]){
      a.oval(place(v,0,2.48),[2.07,2.01,1.86],{color:paint(0xa3764c,0xffdfa0,.18),edge:.55,ink:p.ink},10,7);
    }
  }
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
  // 腰头中央有两枚铜扣和带金属端帽的棉绳。
  for(const d of [-1,1]){
    const pos=yoke(d*.17,637.5,4.84);
    a.oval(pos,[2.73,2.74,1.72],{color:paint(0xab7948,0xffe59b,.11),edge:.6,ink:p.ink},12,8);
    a.oval([pos[0],pos[1],pos[2]+1.71],[1.38,1.38,.81],{color:p.ink},10,6);
    const cord=[[12.3,635,67,.89],[11.7,641,69,1.21],[8.2,646,71,1.22],[7.7,653,70,.99],[9,661,68,1.09]];
    a.line(cord.map(([x,y,z,w])=>[center+d*x,y+(d>0?0:1),z,w]),1.13,0xfffaf2,bind,{steps:19,sides:7});
    a.oval([center+d*9,d>0?661:662,68],[1.63,3.64,1.46],{color:paint(0xc48f46,0xffe8a7,.12),edge:.39,ink:p.ink},12,9);
  }
}

// 把二维绣样按弧长贴到弯曲的裤管上，一层层抬高避免图形与布面闪动。
function applique(a,side,u0,y0,size,flip=false) {
  const scale=(flip?-1:1)*size;
  // 按局部法向推开刺绣，每一层都复用裤管的蒙皮规则。
  function point(x,y,height=1.24){
    return panel(side,u0+scale*x/315,y0+y*size,height);
  }
  // 以轮廓的有向面积决定左右镜像时的三角面绕序。
  function fill(nodes,origin,color,h=1.31,cols=26,rows=6){
    let area=0;
    for(let i=0;i<nodes.length;i++){
      const [x,y]=nodes[i],[xx,yy]=nodes[(i+1)%nodes.length];
      area+=x*yy-y*xx;
    }
    patch(a,(x,y)=>point(x,y,h),nodes,origin,color,bind,cols,rows,area*side*scale>0);
  }
  // 小圆点同样沿弧面分布，使斜视时与织物保持贴合。
  function dot(x,y,r,color,h=1.86,k=1){
    a.surface(r>2?18:12,4,(u,v)=>{
      const t=TAU*u,rad=r*(.01+.99*v);
      return point(x+rad*cos(t),y+rad*sin(t)*k,h);
    },{color,reverse:side*scale>0});
  }
  // 装饰线使用实际宽度，细小的花纹保留最小线宽。
  function trace(nodes,color,width,h=2.34){
    const path=nodes.map(([x,y])=>point(x,y,h));
    a.line(path,max(.23,width*size),color,bind,{steps:13,sides:5,axis:[0,0,1]});
  }
  return {fill,dot,trace};
}

// 圆头、分叉尾鳍、浅色腹纹和喷泉构成一只小鲸鱼，与主裙上的刺绣呼应。
function littleWhale(a,p,side,u,y,s,flip=false){
  const {fill,dot,trace}=applique(a,side,u,y,s,flip);
  const body=p.whale,bottom=p.belly;
  // 尾柄、两瓣尾鳍和身体在转折点重叠，轮廓处保留圆角。
  fill([[7,-1],[12,2],[16,.1],[19,-5],[21.7,-6],[21,-1],[19,3],[15,7],[9,8]], [15,4],body,1.46,29,7);
  fill([[20.4,-4.6],[15,-7.8],[13.7,-13.6],[17,-13.3],[20,-10.7],[21,-7.3]], [18,-9.4],body,1.57,24,4);
  fill([[19.3,-5.1],[21.3,-10.6],[26,-12.8],[29.9,-12],[28.6,-7.8],[25,-5.1]], [24,-8],body,1.66,24,4);
  fill([[-23,0],[-21,-6.4],[-15.4,-10.3],[-8.1,-11.5],[-.5,-10.4],[6.3,-6.1],[11.5,-.3],
    [17.1,2.5],[16,6.7],[9.1,10.3],[1,12.6],[-7,13.1],[-16,11.1],[-21.2,6.4]],[-5,1],body,1.92,42,9);
  fill([[-22.4,2],[-18,1.58],[-11,3.41],[-2,8.76],[6,10.43],[.9,12.34],
    [-7,12.8],[-16,10.53],[-20.5,6.61]],[-10,7.89],bottom,2.57,33,6);
  fill([[.34,2.5],[4.6,3.47],[8,7.48],[11.4,9.17],[9.1,10.92],[4.32,10.84],[.54,7.84]],
    [4.23,6.72],blend(rgb(body),rgb(p.edge),.34),2.93,26,6);
  dot(-14.3,-2.7,1.69,0x132843,2.91,1.1);
  if(s>.68){
    dot(-14.76,-3.36,.55,0xffffff,3.29);
    dot(-10.22,.22,1.76,0xf6ae9a,2.93,.56);
    trace([[-21.4,1.7],[-18.14,2.8],[-15.8,2.3]],0x244363,.54,3.65);
    trace([[-15.86,-7.47],[-12.4,-8.73],[-9.23,-8.91]],0x8bd2f0,.67,3.6);
  }
  // 三滴水花以不同方向散开。
  for(const [x,h,t] of [[-11.6,-16.43,-.84],[-6.67,-19.38,-.07],[-1.49,-16.7,.88]]){
    const pts=[[0,-2.83],[-1.77,-1.1],[-1.38,1.19],[0,2.66],[1.56,.41],[1.82,-1.61]].map(
      ([i,j])=>[x+i*cos(t)-j*sin(t),h+j*cos(t)+i*sin(t)]);
    fill(pts,[x,h],p.whale,1.94,14,4);
  }
}

// 每个小气泡都有深色外缘和一处白色亮点。
function bubbles(a,p,side,u,y,r){
  const {dot}=applique(a,side,u,y,r);
  dot(0,0,3.88,p.threads,1.83);
  dot(0,0,2.96,0xc4eff5,2.19);
  dot(-1.21,-1.27,1.24,0xffffff,2.62);
}

// 贴合裤脚宽度的波浪线。每条深浅线都有细微相位差。
function wave(a,side,y,h,w,c,phase=0){
  thread(a,u=>panel(side,u,y+h*sin(u*TAU*5+phase)+.64*cos(u*TAU*9),1.31),w,c,101);
}

// 浅蓝波浪横贯裤脚，左右两侧的鲸鱼和气泡错开位置。
function decorate(a,p,s){
  // 一侧是一只跳出海面的小鲸鱼，另一侧的气泡连向两条波纹。
  if(s>0){
    littleWhale(a,p,s,.2431,739.8,1.29);
    bubbles(a,p,s,.354,716.3,.83);
    bubbles(a,p,s,.325,708,.45);
    littleWhale(a,p,s,.746,740,.663,true);
  }else{
    littleWhale(a,p,s,.292,725,.742);
    for(const [u,y,r] of [[.206,744,1.24],[.243,740,.61],[.156,737,.69],[.359,712,.75],[.373,723,.47],[.822,752,.88],[.72,736,.69]])
      bubbles(a,p,s,u,y,r);
  }
  wave(a,s,760.12,2.66,1.36,0x81c6e4,.24);
  wave(a,s,765.7,2.24,.74,0x4795c5,.13);
}

// 布料有独立的内壁和包边，用同一副腿部骨骼保证腰头与裤脚连续变形。
function buildShorts(a){
  const p=palette;
  a.part('Whale_Shorts',bind);
  const cloth=fabric(p.cloth,p.shade,.087);
  const inner=fabric(blendColor(p.shade,p.cloth,.33),p.ink,.016);
  // 顶部留给宽腰带，一圈连续圆弧连接两边裤管。
  const columns=a.detail<.7?60:96;
  a.surface(columns/a.detail,24,(u,v)=>yoke(TAU*u,mix(635,split,v)),{color:cloth,edge:2.05,ink:p.ink});
  a.surface(columns/a.detail,16,(u,v)=>yoke(TAU*u,mix(640,split,v),-1.81),{color:inner,reverse:true});
  belt(a,p);
  pockets(a,p);
  // 后腰的小标。两条缝线沿同一段圆弧收口。
  a.surface(12,8,(u,v)=>yoke(PI+(u-.5)*.418,632.22+11.42*v,4.37),{wrap:false,color:0xffedc1,edge:.88,ink:p.edge});
  for(const k of [0,1])thread(a,t=>yoke(PI+(t-.5)*.318,634+k*7.41,4.97),.43,p.edge,14,false);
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
    decorate(a,p,side);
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
const DFY_motion=(()=>{
const {sin,cos,PI,TAU,abs,min,max,hypot,sat,smooth,sub,unit,xyz,paper,U} = DFY_atelier;
const {sides,tailNames,tailRoute} = DFY_rig;

// 站姿的角色中心、步幅和座面距地均使用米。一个步行循环内左右各落脚一次。
const walking={seconds:1.08,distance:172*U,steps:2};
const seatLevels={Bench:.4895,Sofa:.599,Floor:0};
const sittingMeshes=['Dress','Embroidery','Apron','Apron_Emblem','Whale_Shorts','Hair_Flow'];
const seatedTail=[
 [0,623,-32],[-42,642,-92],[-82,655,-139],[-146,662,-152],[-207,659,-138],
 [-249,655,-113],[-282,650,-78],[-304,648,-42],[-323,646,5]
];

// 坐下时褶皱向两边铺开，保留布面厚度和前襟的刺绣，不把裙摆当刚性壳。
function compress(name,[x,y,z],floor) {
  const rel=y-619;
  // 腿抬起后，裤片后侧逐渐贴平在坐垫上方，裤脚和膝盖仍由同一组关节带动。
  if(name==='Whale_Shorts'){
    const seat=smooth(659,698,y)*smooth(775,731,y)*smooth(-15,-53,z);
    // 贴身腰头向内收，弯膝后被撑起的布面在膝盖上方摊平。
    const waist=smooth(702,654,y);
    const tuck=smooth(689,651,y)*smooth(-6,-39,z);
    const lap=(floor?15.4-8*smooth(769,786,y):4.1)*smooth(711,746,y)*smooth(12,54,z);
    return [x*(1-.13*waist),y-1.77*seat-8.5*waist*smooth(-18,-52,z),z*(1-.14*waist)+9.1*tuck+(floor?8.1:13.16)*seat-lap];
  }
  if(name==='Hair_Flow') {
    const s=smooth(502,777,y);
    return [x*(1+s*(floor?.18:.111)),y-73*s,z+s*(8-13*smooth(-120,-170,z))];
  }
  if(y<617)return [x,y,z];
  const center=smooth(8,93,z),v=sat(rel/200),side=smooth(0,90,abs(x));
  if(floor) {
    const lap=smooth(56,122,z)*smooth(150,68,abs(x));
    const lift=(.47+.32*lap)*rel;
    const k=smooth(619,680,y),fold=smooth(670,785,y);
    // 在双膝上方留出布料厚度，外裙、围裙和绣片保持相对层次。
    const kneeRoom=13*smooth(34,100,z)*smooth(174,96,abs(x))*k*smooth(818,739,y);
    return [x*(1+.21*v),y-lift+v*side*5-center*25*k*(1-fold)-kneeRoom,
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
        const motion=walk?.044:sit?.013:.033;
        const waveWeight=sit?relax:1;
        const q=new T.Quaternion().slerp(turns[i],go);
        const swingQ=new T.Quaternion().setFromEuler(new T.Euler(
          .011*sin(drift+.18)*waveWeight,motion*sin(drift)*waveWeight,
           .0055*cos(drift-.41)*waveWeight-(i===0?(walk?.054:sit?(.026*(1-go)+.018*lead):.003):0)));
        q.multiply(swingQ);
        write(tailNames[i]+'.quaternion',q.toArray());
      }
    }
    if(!breathOnly){
      // 尾柄带动两片鳍叶，弯曲相位略有先后，坐下时朝上收，避开接触面。
      const ripple=sin(wave-2.46)*(walk?.044:sit?.026:.032);
      turn('FlukeA',ripple*.52,.027*sin(wave-2.73),ripple*.65+.012*go);
      turn('FlukeB',-ripple*.56,.026*sin(wave-2.91),-ripple*.41-.047*go);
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
    for(const [id,s] of sides){
      // 鳍耳先从根部张合，末端稍稍延迟回弹。
      const fin=sin(wave+.19*s-.24);
      turn('Ear'+id,.025*fin,.027*s*fin,s*(.037*fin-.055*lead));
      turn('FinTip'+id,.054*sin(wave-.59),s*.048*sin(wave-.76),s*.061*sin(wave-.693));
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
          // 脚尖向前滑出，腿接近伸直时收住膝高，避免落座后膝盖把围裙顶起。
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
    turn('Bib',-.009+.009*cos(wave-.63),0,.016*sin(wave-.87));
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

// 封装 fish 部件。
const DFY_fish=(()=>{
const {Atelier} = DFY_atelier;
const {buildHair} = DFY_hair;
const {buildHeadwear} = DFY_crown;
const {buildOutfit} = DFY_outfit;
const {buildShorts} = DFY_shorts;
const {buildSteps} = DFY_steps;
const {buildMotion} = DFY_motion;
const {setSkinTone} = DFY_skin;
const {rig} = DFY_rig;
const {buildFace,addBlink} = DFY_face;

// 宿主传入自己的 Three.js 实例，角色不创建窗口、计时器或渲染器。
function createDaFeiYu(T,options={}) {
  const detail=options.detail??1;
  if(!Number.isFinite(detail)||detail<.42||detail>1.5)throw RangeError('模型精度范围为 0.42 至 1.5');
  const a=new Atelier(T,detail);
  rig(a);
  buildFace(a);
  buildHair(a);
  buildHeadwear(a);
  buildOutfit(a);
  buildSteps(a);
  // 固定装配用户指定的白底蓝鲸安全裤，所有精度和自定义肤色导出共用此入口。
  buildShorts(a);
  const model=a.finish(options.ambient!==false);
  addBlink(T,model);
  buildMotion(T,model);
  model.userData.garment='Whale_Shorts';
  setSkinTone(model,options.skinTone);
  return model;
}

return {createDaFeiYu};
})();

// 封装 controller 部件。
const DFY_controller=(()=>{
const {createDaFeiYu} = DFY_fish;
const {setSkinTone} = DFY_skin;
const {walking,seatLevels} = DFY_motion;

// 每个行为可以由多个标准剪辑组成，落座结束后只循环保持姿态的部分。
const actions={
  Stand:[],Idle:['Idle'],Walk:['Walk'],Bench:['SitBench','BenchIdle'],
  Sofa:['SitSofa','SofaIdle'],Floor:['SitFloor','FloorIdle'],
  Blink:['Blink'],Breathe:['Breathe'],TailSway:['TailSway']
};

// 给 Three.js 场景复用的控制器。时间只由宿主传入，隐藏或暂停时不消耗帧。
function createActor(T,{detail=.52,model=null,height=1.25,skinTone=null}={}) {
  model??=createDaFeiYu(T,{detail});
  if(skinTone)setSkinTone(model,skinTone);
  const container=new T.Group();container.name='DaFeiYuActor';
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
export const {createActor,actions}=DFY_controller;
export const {walking,seatLevels}=DFY_motion;
export const {skinPalette,setSkinTone}=DFY_skin;
export const {createDaFeiYu}=DFY_fish;
