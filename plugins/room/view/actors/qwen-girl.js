// 蓝金云纹千问娘 · 小屋用独立模块。由 source/build-room.mjs 按依赖顺序生成。

// 封装 shade 部件。
const QW_shade=(()=>{
// 只在创建网格时计算柔和的接触阴影。导出 GLB 后仍保留衣领、发束与皮肤之间的明暗关系。
const W=151,H=195,D=137,STEP=5;
const origin=[72,6,73],ratio=700/STEP;
const skip=new Set(['Eyes','Embroidery','Jewels']);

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
    const factor=({Face:.44,Hair_Crown:.27,Hair_Flow:.61,Hat_Crest:.25,Jewels:.17,Shoes:.421,Braid:.68,Hat_Ribbon:.31})[piece.name]??.49;
    for(const range of piece.ranges){
      if(range.count<74)continue;
      const ao=exposure(cells,piece,range,rays);
      for(let i=0;i<range.count;i++){
        const j=(range.start+i)*3;
        // 后脑上多束发根彼此贴合。共用的暗部不在搭接处重复压暗。
        const y=909-700*piece.p[j+1],z=700*piece.p[j+2];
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
const QW_skin=(()=>{
// 色卡是面部基准色。耳廓、腮红、眉色、手臂与腿各自保留原有的明暗差和线稿。
const skinPalette=[
  {name:'原画',hex:'#fee4d8'},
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
const QW_atelier=(()=>{
const {shade} = QW_shade;

// 坐标以用户的 1670 × 942 设定稿为准，横轴原点在正面中央，纵轴向下，深度朝前。
// 进入骨架与网格时统一换成以米为单位的右手坐标，足底在 Y=0。
const U = 1 / 700, FLOOR = 909, TAU = Math.PI * 2;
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
    this.T=T;this.detail=detail;this.root=new T.Group();this.root.name='QwenGirl';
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
  // 在三维曲线路径上放样，用双半径控制长发、手臂、发辫和鞋带的厚度。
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
    mat.name='Qwen_Indigo_Ink';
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
const QW_rig=(()=>{
const {TAU,sin,cos} = QW_atelier;

// 关节左右以角色自身为准。设计稿中身体的中心线在第 344 列，鞋尖略朝内。
const legAxis=s=>s<0?9.46:-5.55;
const sides=[['L',1],['R',-1]];

// 在站姿下定义枢轴，所有尺寸与正面设定图使用同一坐标系。
function rig(a) {
  a.joint('Root',null,[0,909,0]);
  a.joint('Pelvis','Root',[0,678,-3]);
  a.joint('Spine','Pelvis',[0,612,0]);
  a.joint('Chest','Spine',[0,542,2]);
  a.joint('Neck','Chest',[0,484,1]);
  a.joint('Head','Neck',[0,443,-2]);
  a.joint('Fringe','Head',[-20,148,128]);
  // 礼帽跟随头颅，下面两节控制丝带与金珠吊穗。
  a.joint('Beret','Head',[-102,104,64]);
  a.joint('HatRibbon','Beret',[-184,142,128]);
  a.joint('HatDrop','HatRibbon',[-240,274,106]);
  // 侧辫从耳后发根编向左肩。蝴蝶结和辫梢都可独立调整。
  a.joint('BraidRoot','Head',[125,394,-52]);
  a.joint('BraidMid','BraidRoot',[88,478,46]);
  a.joint('BraidEnd','BraidMid',[68,526,89]);
  a.joint('BraidBow','BraidEnd',[62,575,108]);
  a.joint('BraidTip','BraidBow',[63,590,109]);
  // 中后发及两侧发浪均有三段骨骼，可向靠背和裙边外让。
  for(const [id,s] of [...sides,['C',0]]) {
    a.joint('Hair'+id,'Head',[s*136,394,s?-70:-143]);
    a.joint('HairMid'+id,'Hair'+id,[s*147,514,s?-99:-144]);
    a.joint('HairTip'+id,'HairMid'+id,[s*169,638,s?-111:-151]);
  }
  // 裙摆四周按十二个扇区插值，腰带上的三条缀饰单独摆动。
  for(let i=0;i<12;i++){
    const t=i*TAU/12;
    a.joint('Skirt'+i,'Pelvis',[59*sin(t),605,54*cos(t)]);
  }
  a.joint('Pendant','Skirt0',[31,602,74]);
  a.joint('PendantTip','Pendant',[41,733,155]);
  for(const [id,s] of sides) {
    a.joint('SideLock'+id,'Head',[s*138,281,70]);
    a.joint('Ear'+id,'Head',[s*148,377,s>0?-35:8]);
    a.joint('Earring'+id,'Ear'+id,[s*146,417,s>0?-10:26]);
    a.joint('Sash'+id,'Skirt'+(s>0?1:11),[s*39,596,74]);
    a.joint('SashTip'+id,'Sash'+id,[s*51,s>0?663:669,134]);
    a.joint('Arm'+id,'Chest',[s*65,522,0]);
    a.joint('Elbow'+id,'Arm'+id,[s*99,592,-2]);
    a.joint('Hand'+id,'Elbow'+id,[s*152,666,12]);
    a.joint('Thigh'+id,'Pelvis',[s*48+legAxis(s),694,-1]);
    a.joint('Shin'+id,'Thigh'+id,[s*51+legAxis(s),788,2]);
    a.joint('Foot'+id,'Shin'+id,[s*53+legAxis(s),866,-6]);
    a.joint('Toe'+id,'Foot'+id,[s*53+legAxis(s)-s*5.1,891,29]);
  }
}

return {legAxis,rig,sides};
})();

// 封装 face 部件。
const QW_face=(()=>{
const {sin,cos,PI,TAU,abs,max,min,sqrt,pow,blend,rgb,bell,section,mix,smooth,curve,sub,xyz,paper} = QW_atelier;
const {sides} = QW_rig;

// 按正面量横向半径，按左视图量前后深度。脸下半部保留微鼓的面颊和圆下巴。
const jaw=[
  [148,.4,2,1],[178,92,81,-94],[230,146,124,-148],[273,164,140,-158],
  [303,164,142,-157],[327,163,145,-150],[339,153,148,-146],[350,147,157,-140],
  [362,145,165,-131],[381,144.5,169,-118],[394,144,167,-106],[406,141,162,-87],[422,135,152,-58],
  [435,129,139,-33],[444,115,124,-7],[454,88,108,17],[461,53,88,40],[464,.4,66,65]
];

// 让眼窝处的曲率更平缓，鼻尖过渡到稍鼓的脸蛋，两侧视角都保留眼睛。
function faceDepth(x,y) {
  const [,w,f,b]=section(jaw,y);
  const t=min(.999999,abs(x)/w),s=sqrt(1-t*t);
  const base=(f+b)/2+(f-b)/2*s;
  const orbital=128.5-.462*(abs(x)-40)-.00063*pow(abs(x)-69,2)+.012*(y-344)-5.6*smooth(98,144,abs(x));
  const influence=smooth(0,61,abs(x))*smooth(.991,.847,t)*smooth(247,304,y)*smooth(431,394,y);
  return mix(base,orbital,influence);
}

// 面部皮肤的额头压暗、自然红晕和耳侧反光烘入顶点色，夜景也能保留表情。
function faceColor([x,y,z],n){
  // 取原画面中与下巴的暖白底色，避免几何法线在脸中央形成横向阴影。
  const rim=smooth(427,485,y)*.23+smooth(100,173,abs(x))*.245;
  let c=blend(rgb(0xfee4d8),rgb(0xf5d4cb),rim);
  c=blend(c,rgb(0xffcbbb),.095*bell(y-296,28));
  const blush=x<0?bell(x+105,43)*bell(y-403,24):bell(x-104,42)*bell(y-399,23);
  c=blend(c,rgb(0xfb9e94),.394*blush);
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
    const y=148+316*(1-cos(PI*v))*.5, [,w,f,b]=section(jaw,y);
    const t=u*TAU,x=w*sin(t),h=cos(t);
    const z=h>=0?faceDepth(x,y):(f+b)/2+(f-b)/2*h;
    return [x,y,z];
  },{color:faceColor,tone:1,
    // 在眼窝深处逐渐收薄描边壳，避免斜视时从眼皮内侧透出竖向暗线。下巴与侧脸的轮廓保留原笔宽。
    edge:([x,y,z])=>4.12-5.1*smooth(92,112,z)*smooth(304,337,y)*smooth(437,409,y)*smooth(1.5,11,abs(x))*smooth(92,68,abs(x)),
    ink:0x40283a});
  // 眼角上方露出两段暖珊瑚色的短眉，鬓角的阴影由真实发片遮挡。
  eyelid(a,-1,[[56,299,.4],[61,299.5,2.7],[76,300.7,3.6],[93,303.4,3.4],[101,305,.4]],0xffaa9b,2);
  eyelid(a,1,[[36,298,.25],[40,297.7,3.1],[51,297.2,3.8],[63,299.2,3.02],[69,301,.2]],0xffab9b,2);
  // 脸颊每侧有两道浅色短笔，深肤色下与红晕同步换色。
  for(const [,s] of sides){
    irisDisc(a,s,s>0?80:99,405-(s>0?5:0),3.23,7.29,0xffb0a4,1.76,s*.34,15,3);
    irisDisc(a,s,s>0?91:110,404-(s>0?4:0),3.2,7.27,0xfdab9b,1.76,s*.38,15,3);
  }
  a.part('Eyes');
  // 两眼各自的轮廓沿画稿上的转折点排布。控制点横轴从鼻梁中线向外，纵轴朝下。
  for(const [id,s] of sides){
    const right=s>0;
    const outline=right?
      [[44,317],[39,327],[37,341],[38.5,354],[44,365],[52,374],[63,380],[76,383],[91,382],[103,377.5],[111.5,367],[114,354],[112,341],[105,330],[87,324],[62,319]]:
      [[45,319],[40,328],[38.4,341],[39.6,353],[44,366],[52,376],[63,383.4],[77,387.3],[91,387.3],[104,382.9],[113,374.4],[118,362],[119,348],[113,337],[105,330],[82,323],[60,319]];
    const cx=right?73:82,cy=right?350:355;
    // 同一个闭合轮廓控制外圈、虹膜和眼底的暗部。虹膜下边微微向上收，留出加宽的下眼线。
    function iris(scaleX,scaleY,raise,tint,layer){
      a.surface(60,11,(u,v)=>{
        const [start,high]=curve(outline,u,true),wide=right?start-1.6:1.037*start-.61;
        const t=.002+.998*v;
        const x=s*(cx+(wide-cx)*t*scaleX),y=cy+(high-cy)*t*scaleY+raise;
        return [x,y,faceDepth(x,y)+layer];
      },{reverse:s<0,color:tint});
    }
    iris(1,1,0,(p,n,u,v)=>blend(rgb(0x5e447c),rgb(0x3a2749),.84*smooth(.928,1,v)),2.38);
    // 虹膜上缘保留雾紫，眼底透出一点暖色，颜色不会随镜头变化。
    iris(.858,.846,.15,([x,y],n,u,v)=>{
      const l=abs(x)-cx,h=y-cy-.16*l;
      const base=blend(rgb(0x503971),rgb(0x957db0),0+.995*smooth(-29,30,h));
      return blend(base,rgb(0x644589),.094*smooth(.68,1,v)+.071*bell(l-24,18));
    },3.86);
    // 高光相对于瞳心有明显偏移，彩色反光落在虹膜下部。
    const warm=(p,n,u,v)=>blend(rgb(0xfffdf8),rgb(0xefe5ed),.28+.45*v);
    // 虹膜底部的次亮斑比上方的主反光偏紫。
    const pale=(p,n,u,v)=>blend(rgb(0xccb1d9),rgb(0xb395c7),.29+.44*v);
    if(right){
      irisDisc(a,s,65.4,334.51,18.85,12.45,warm,5,.21,36,7);
      irisDisc(a,s,80.3,370.61,12.9,6.52,pale,5,.11,32,6);
    }else{
      irisDisc(a,s,82.6,339.15,19.02,12.63,warm,5,.188,36,7);
      irisDisc(a,s,75.3,374.6,15.33,8.25,pale,5,.149,32,6);
    }
    const lashes=right?
      [[30,317.1,.4],[32,316.8,4.65],[39.5,316.9,6.61],[54,318,7.27],[75,321.6,7.41],[96,326.9,6.96],[119,333.1,5.94],[131,337.3,3.56],[136,338,.24]]:
      [[35.4,319.5,.36],[38,319.1,4.39],[45,318.7,6.34],[66,321.1,7.03],[88,325.61,7.35],[109,331.39,7.07],[126,336.84,6.21],[139,340.3,3.45],[142,340,.26]];
    eyelid(a,s,lashes,(p,n,u,v)=>blend(rgb(0x161322),rgb(0x433146),.366+.21*n[1]-.128*v),6.94);
  }
}

// 在同一张脸上构造闭眼形态。顶点沿脸颊曲率滑动，不把睫毛简单压平到空中。
function addBlink(T,root) {
  const mesh=root.getObjectByName('Eyes'),g=mesh.geometry,at=g.getAttribute('position'),delta=[];
  for(let i=0;i<at.count;i++){
    const pos=[at.getX(i),at.getY(i),at.getZ(i)];
    const [x,h,z]=paper(pos);
    // 把统一比例的顶点还原到雕刻高度，再求眼睑表面深度。
    const y=h-3.66-4.46*smooth(329,469,h);
    const lift=z-faceDepth(x,y);
    const l=abs(x),s=x>0?1:-1,mid=s>0?351:355;
    const crease=mid+5.6*cos((l-85)*.031)+.062*(l-85);
    const isLash=lift>5.16;
    const rest=(s>0?316:318)+.023*pow(max(0,l-36),1.49);
    // 让高光、瞳孔与外圈在合眼过程中始终遵守原始深度顺序。合眼时它们藏在睫毛的宽度内。
    const ey=isLash?crease+.58*(y-rest):crease+.0018*(y-mid);
    const ez=faceDepth(x,ey)+lift+(isLash?.85:0);
    delta.push(...sub(xyz([x,ey+3.66+4.46*smooth(325,461,ey),ez]),pos));
  }
  const d=new T.Float32BufferAttribute(delta,3);d.name='Blink';
  g.morphTargetsRelative=true;g.morphAttributes.position=[d];
  mesh.updateMorphTargets();
}

return {addBlink,buildFace,faceDepth};
})();

// 封装 ornaments 部件。
const QW_ornaments=(()=>{
const {sin,cos,PI,TAU,abs,max,blend,rgb,paint,smooth,curve,sp,add,mul,unit,cross} = QW_atelier;

// 金线采用哑光底色，亮区只落在朝向主光的窄弧上。
const metal=paint(0x996548,0xffdb97,.066);
const antique=0xe6bf83,bronze=0x704127,plum=0x392b41;
const ivory=paint(0xc1aeb1,0xfff6ec,.15);

// 金珠用在发穗、耳坠和腰间流苏；上缘的小亮点保持同一光向。
function bead(a,p,r,skin,tone=metal,ink=plum,edge=2.52) {
  a.oval(p,[r,r,r],{color:tone,edge,ink,skin},20,13);
  a.oval([p[0]-.26*r,p[1]-.41*r,p[2]+.832*r],[.31*r,.26*r,.146*r],
    {color:0xfff0c9,skin},10,6);
}

// 带倒角的方钻底托。正面四个斜面有不同明度，背面收口在衣料或链条旁边。
function diamond(a,center,rx,ry,depth,skin,tint,ink=bronze,width=2) {
  const rows=[[.002,1],[.72,.584],[.96,.365],[1,.092],[.934,-.297],[.708,-.529],[.002,-.77]];
  const shades=typeof tint==='number'?rgb(tint):null;
  // 方钻使用菱形截面，沿四条棱留一圈圆角。
  a.surface(24,13,(u,v)=>{
    const t=u*TAU,[r,z]=curve(rows,v);
    return add(center,[rx*sp(sin(t),1.93)*r,-ry*sp(cos(t),1.93)*r,depth*z]);
  },{skin,edge:width,ink,reverse:true,
    color:(p,n,u,v)=>{
      const light=.139*cos(u*TAU+.65)-.086*sin(2*u*TAU)+.131*n[1];
      const base=shades??tint(p,n,u,v);
      return blend(base,light>0?rgb(0xfff9e1):rgb(0x372141),abs(light));
    }});
}

// 外圈、金框和中心宝石使用同一局部原点。
function brooch(a,p,rx,ry,skin,border=2.51) {
  diamond(a,p,rx,ry,rx*.398,skin,metal,bronze,border);
  diamond(a,add(p,[0,0,.27*rx]),.683*rx,.676*ry,.296*rx,skin,0x4965b5,0xffdf9b,1.04);
}

// 柔软的扇形垂穗。末端先展开再向内折回，摆动时不会露出中空底面。
function drop(a,p,r,h,drift,skin,blue=true) {
  const profile=[[0,.095],[.086,.33],[.31,.63],[.69,.91],[.925,.993],[.965,.961],[.994,.548],[1,.006]];
  a.surface(32,18,(u,v)=>{
    const [k,w]=curve(profile,v),t=TAU*u;
    const f=w*r*(1+.025*cos(t*7)*smooth(.1,.81,k));
    return [p[0]+drift*k+f*sin(t),p[1]+h*k,p[2]+h*.14*k+f*cos(t)*.763];
  },{skin,ink:blue?0x30243d:bronze,edge:blue?3.29:2.21,color:(p,n,u,v)=>{
    const t=u*TAU,l=.479+.21*n[1]-.192*n[0]+.082*cos(8*t)-.09*smooth(.56,.94,v);
    return blue?blend(rgb(0x344989),rgb(0xa6bbf3),l):blend(rgb(0xa86436),rgb(0xffdc95),l);
  }});
}

// 在任意法向下建立局部标架，给帽徽、腰花与弧形扣边定位。
function basis(origin,normal,down=[0,1,0]) {
  const N=unit(normal),X=unit(cross(down,N)),Y=unit(cross(N,X));
  // 轴向位移沿局部表面法向，正值朝外。
  return (x,y,z)=>add(origin,add(mul(X,x),add(mul(Y,y),mul(N,z))));
}

// 架在绸面上的椭圆金边。闭环不在首尾处重复顶点。
function loopLine(a,fn,rad,tint,skin,extra={}) {
  const loop=[];
  for(let j=0;j<32;j++)loop.push(fn(j/32*TAU));
  a.line(loop,rad,tint,skin,{loop:true,steps:48,sides:10,...extra});
}

// 从节点朝外展开的丝带耳或蝴蝶结垂片。外面金色滚边，内侧留出深一档的蓝面。
function bowLeaf(a,rows,skin,tint=0x5070b6,trim=antique) {
  // 横向宽度向量由轮廓控制点给出，厚度由曲面法向支撑。
  function leaf(u,v){
    const [x,y,z,xw,yw,d]=curve(rows,v);
    const t=TAU*u,s=sin(t);
    return [x+s*xw,y+s*yw,z+max(.09,d)*cos(t)-1.1*cos(t*3)*sin(PI*v)];
  }
  a.surface(30,24,leaf,{skin,edge:2.97,ink:plum,color:(p,n,u,v)=>{
    const t=TAU*u;
    const c=blend(rgb(tint),rgb(0x898ed0),.46*n[1]+.219*cos(t)+.06);
    const k=max(smooth(.52,.79,abs(sin(t))),smooth(.61,.691,v),smooth(.191,.09,v));
    return blend(c,blend(rgb(trim),rgb(0xffdd9f),.45*n[1]),k);
  }});
}

return {antique,basis,bead,bowLeaf,bronze,brooch,diamond,drop,ivory,loopLine,metal,plum};
})();

// 封装 crown 部件。
const QW_crown=(()=>{
const {sin,cos,PI,TAU,min,max,pow,blend,rgb,bell,smooth,curve} = QW_atelier;
const {sides} = QW_rig;
const {metal,bronze,plum,bead,drop,basis,loopLine,bowLeaf} = QW_ornaments;

const ink=0x322438;

// 耳轮、耳窝与耳垂共用曲面。宽面朝斜前方，转到人物侧面仍可辨认耳朵。
function ear(a,id,s){
  const skin='Ear'+id;
  const position=basis([s*147,376,s>0?-29:8],[s*.78,.063,.62]);
  // 越靠耳内侧，越往里收，耳垂比上部稍薄。
  function shape(u,v){
    const t=u*TAU,phi=.002+v*(PI-.004),q=sin(phi),front=cos(t);
    const w=33.4*q*(1+.076*cos(phi));
    return position(w*sin(t),-37*cos(phi),18*q*front-9*pow(max(0,front),4)*bell(v-.447,.155));
  }
  a.surface(37,24,shape,{skin,tone:1,edge:3.84,ink,
    color:(p,n,u,v)=>blend(rgb(0xffe2d0),rgb(0xf49b90),.887*bell(v-.468,.155)*pow(max(0,cos(u*TAU)),3))});
  const rim=[];
  for(let k=0;k<=13;k++){
    const f=k/13,t=-1.24+f*2.93;
    rim.push([...position(s*19*sin(t),-5-16*cos(t),15.4),2.75*sin(PI*f)+.054]);
  }
  a.line(rim,2,0xd87c76,skin,{steps:23,tone:2,sides:7});
}

// 耳坠由小圆钉、镂空的金菱和长水滴组成，左右各随一枚独立关节摆动。
function earring(a,id,s){
  const e='Earring'+id,x=s>0?146:-146,y=s>0?411:412,z=s>0?-10:26;
  a.line([[s*149,399,z-8],[s*148,405,z-5],[x,y,z]],2.52,metal,'Ear'+id,{edge:1.52,ink,steps:12});
  bead(a,[x,y,z],6.38,e,metal,bronze,2.2);
  const ring=[[x,y+5,z],[x+9.5,y+16,z-s*5.75],[x,y+27,z],[x-9.5,y+16,z+s*5.75]];
  a.line(ring,2.89,metal,e,{loop:true,ink,edge:2.39,sides:9,steps:12});
  // 八面吊坠用共用的腰棱分开明暗，正面与侧面都能看见锐利的上下尖。
  a.surface(16,8,(u,v)=>{
    const t=u*TAU,h=34.5*v;
    const r=.035+12.31*min(v/.375,(1-v)/.625);
    return [x+r*sin(t),y+24+h,z+r*cos(t)];
  },{skin:e,edge:3.39,ink,color:(p,n,u,v)=>{
    const side=.103*sin(4*PI*u)+.088*cos(8*PI*u);
    return blend(rgb(0xa16039),rgb(0xffdf96),.506+.328*n[1]+.16*n[2]+side-.19*v);
  }});
}

// 从礼帽局部坐标映射到发旋。X 为帽檐长轴，Y 沿帽身向下，Z 指向正面。
function hat(x,y,z){
  const yy=.9987*y+.051*z;
  return [-104+.835*x+.55*yy,116-.55*x+.835*yy,49+.9987*z-.051*y];
}

// 绒面小圆帽由一圈底托和圆弧顶构成，底部收口嵌入头发。
function beret(a){
  const skin='Beret';
  const rings=[[-61,.008],[-59,.248],[-51,.58],[-39,.818],[-22,.951],[-3,1],[8,.992],[14,.899],[18,.54],[18,.047]];
  // 弧顶的边缘比中心略偏蓝，暗部保持哑光。
  function shell(u,v,lift=0){
    const t=TAU*u,[y,f]=curve(rings,v);
    return hat((111*f+lift*sin(v*PI))*sin(t),y-lift*(1-v), (103*f+lift*sin(v*PI))*cos(t));
  }
  a.surface(74,33,shell,{skin,edge:4.14,ink,color:(p,n,u,v)=>{
    const k=.425+.311*n[1]-.047*n[0]+.115*n[2]+.093*bell(v-.353,.124);
    return blend(rgb(0x211d42),rgb(0x6e6298),k);
  }});
  // 零散的金色针脚沿帽顶中线排开。弧面的离散点保留面料起伏。
  for(let i=0;i<11;i++){
    const path=[];
    for(let k=0;k<=4;k++){
      const u=-.167+(i+k*.181)*.026;
      path.push(shell(u,.294-.027*cos(u*TAU*2.2),1.58));
    }
    a.line(path,1.47,0xe5bc8d,skin,{sides:6,steps:6});
  }
  // 白色绞绳环绕整圈，三股连续的螺旋浅沟随外沿转动。
  a.surface(29,220,(u,v)=>{
    const t=v*TAU,q=u*TAU,twist=3*q+18*t;
    const r=18.73+2.75*cos(twist)-.56*cos(2*twist);
    return hat((117+r*cos(q))*sin(t),3-r*sin(q),(106+r*cos(q))*cos(t));
  },{skin,loop:true,edge:3.88,ink,color:(p,n,u,v)=>{
    const f=.622+.234*n[1]+.16*n[2]-.086*n[0]+.147*cos(3*TAU*u+18*TAU*v);
    return blend(rgb(0xc2acb2),rgb(0xfff7ee),f);
  }});
}

// 圆形珐琅徽章朝画面左前方，左右转动时仍能看到镀金厚边和三片白色标记。
function badge(a){
  const skin='Beret',p=basis([-170,130,144],[-.41,-.092,.907]);
  const disk=[[-13,.01],[-12,30],[-8,36],[1,36.5],[7,33.6],[8.4,29],[8.55,23],[9.64,.03]];
  // 局部圆盘沿 Z 方向放样，内环的深蓝珐琅抬高到金边之上。
  a.surface(54,21,(u,v)=>{
    const [z,r]=curve(disk,v),t=TAU*u;
    return p(r*sin(t),-r*cos(t),z);
  },{skin,edge:3.39,ink,color:metal});
  // 背托两侧和顶部露出的三枚小金角。
  for(const [k,l] of [[-.29,60],[1.34,47],[-1.87,47]]){
    const path=[];
    for(const [r,w] of [[23,3],[33,6.4],[l-8,6.4],[l-3,8.7],[l+2,.2]])
      path.push([...p(r*sin(k),-r*cos(k),-5),w,w*.765]);
    a.sweep(path,{skin,color:metal,edge:2.97,ink},16,18);
  }
  loopLine(a,t=>p(32.1*sin(t),32.1*cos(t),7.9),2.37,0xf5cf93,skin);
  loopLine(a,t=>p(27.3*sin(t),27.3*cos(t),8.15),1.86,0x966144,skin);
  a.surface(46,12,(u,v)=>{
    const t=TAU*u,r=(.003+.997*v)*26.41;
    return p(r*sin(t),-r*cos(t),13.3-4.43*v*v);
  },{skin,reverse:true,color:(p,n,u,v)=>blend(rgb(0x39519a),rgb(0x899fea),.395+.37*n[1]+.22*n[2])});
  // 每片标记由两端圆收的折线条压制而成，和图中的小风车保持相同旋向。
  for(let j=0;j<3;j++){
    const t=TAU*(j/3)-.244;
    const shape=[[-10,-13],[-7,-18],[-3,-18],[1,-16],[8,-16],[10,-13],[8,-8],[-5,-8]];
    // 前盖、厚度与后盖围成一个圆角折片。
    a.surface(26,8,(u,v)=>{
      const [r,h]=curve([[.003,15],[.88,15],[1,14],[.95,11],[.004,10]],v);
      const [xx,yy]=curve(shape,u,true),x=xx*r,y=-13+(yy+13)*r;
      return p(x*cos(t)-y*sin(t),y*cos(t)+x*sin(t),h-(x*x+y*y)*.00334);
    },{skin,reverse:true,color:0xfffcf5});
  }
}

// 斜帽右侧的缎带叠成两层，窄带末端只挂一颗金珠和一枚蓝穗。
function hatRibbons(a){
  const bone='HatRibbon';
  // 翻折的边缘经过浅色受光面和下方的窄阴影。
  function ribbon(rows){
    a.surface(27,32,(u,v)=>{
      const [x,y,z,w,b,d]=curve(rows,v),t=u*TAU;
      return [x+w*sin(t),y+b*sin(t),z+max(.18,d)*(cos(t)-.086*sin(t*4))];
    },{skin:bone,color:(p,n,u,v)=>blend(rgb(0xc9b0b7),rgb(0xfff9ee),.618+.18*n[1]+.203*n[2]+.092*cos(u*TAU*5+.68*v)),
      edge:(p,n,u,v)=>3.68*smooth(.05,.25,v)*smooth(1,.863,v),ink});
  }
  ribbon([[-193,150,83,4,0,2],[-219,184,74,16,11,12],[-237,245,75,14,9,11],[-239,264,74,12,7,6],[-243,270,77,.3,.22,.1]]);
  ribbon([[-176,141,96,7,3,2],[-194,178,97,15,5,9],[-212,221,101,24,13,12],
    [-226,253,97,34,19,13],[-229,262,96,28,18,9],[-233,267,94,11,9,4],[-234,267,93,.24,.14,.16]]);
  ribbon([[-169,134,136,10,3,7],[-194,158,124,17,12,12],[-214,182,123,30,22,15],
    [-216,203,126,36,27,16],[-217,210,130,28,21,12],[-218,216,130,16,9,6],[-219,218,131,.3,.22,.13]]);
  a.line([[-234,248,76],[-243,267,77],[-245,291,78]],3.41,metal,bone,{edge:2.4,ink});
  bead(a,[-245,284,79],8.83,'HatDrop',metal,bronze,3.2);
  drop(a,[-245,291,79],19.4,57.3,-7,'HatDrop');
}

// 胸前只留一个蓝金蝴蝶结，背后的发束在结下重新散开。
function bow(a){
  const skin='BraidBow';
  for(const s of [-1,1]){
    // 在结心两侧镜像控制点，同时保持横截面方向一致。
    const side=(x,y,z,w,d)=>[61+s*x,575+y,z,.082*w,-s*w,d];
    bowLeaf(a,[side(0,0,123,2,.7),side(11,0,125,7,5),side(21,0,126,13,7),
      side(34,1,124,18,8),side(40,1,122,16,6),side(42,0,122,8,4),side(42,0,122,.12,.11)],skin);
  }
  bowLeaf(a,[[59,577,126,2,0,2],[54,589,131,7,3,6],[48,602,137,12,4,7],
    [41,619,141,17,5,7],[40,625,142,14,4,6],[39,626,142,8,2,3],[39,627,142,.27,.17,.15]],skin);
  bead(a,[61,575,132],9.09,skin,metal,plum,3.36);
}

// 分离皮肤、耳饰、礼帽、珐琅帽徽、飘带与发结，便于后续独立调整。
function buildHeadwear(a) {
  a.part('Ears');
  for(const [id,s] of sides)ear(a,id,s);
  a.part('Earrings');
  for(const [id,s] of sides)earring(a,id,s);
  a.part('Beret_Crown','Beret');
  beret(a);
  a.part('Hat_Crest','Beret');
  badge(a);
  a.part('Hat_Ribbon','HatRibbon');
  hatRibbons(a);
  a.part('Braid_Ribbon','BraidBow');
  bow(a);
}

return {buildHeadwear};
})();

// 封装 hair 部件。
const QW_hair=(()=>{
const {TAU,PI,abs,sin,cos,min,max,pow,mix,blend,rgb,section,curve,smooth,bell,between,add,unit,sub,mul,cross} = QW_atelier;
const {sides} = QW_rig;

// 头顶、后脑和下层长发共用一套靛蓝色阶。根据朝向分配淡紫色反光。
const edgeBlue=0x30263f;
const night=rgb(0x554d89),day=rgb(0xcbc6ec);
// 沿着发束自身的经线给出明暗，背光的一侧仍然保留蓝色。
function silk(p,n,shift=0) {
  const [x,y,z]=p;
  const t=.515+.15*n[1]-.055*n[0]+.067*n[2]+.047*abs(n[2])+.025*bell(y-215,42)
    -.144*smooth(318,535,y)+.069*bell(y-652,116)+shift;
  return blend(night,day,t);
}

// 多层发片进入脑后时共用同一道缓慢变化的明暗，弱化层间接缝。
function backTint(p,c){
  const [x,y,z]=p;
  const f=smooth(-44,-106,z)*smooth(511,364,y);
  const intensity=.706+.11*bell(y-184,84)-.163*smooth(254,470,y)-.138*pow(abs(x)/182,2)-.04*sin(x*.042+y*.006);
  return blend(c,blend(night,day,intensity),f);
}

// 以高度、前后半径和最宽处的位置定义头颅外的发冠，前额让给独立的刘海。
const cap=[
  [96,.2,2,1,-10],[102,54,46,-53,-9],[124,104,88,-108,-7],[161,141,119,-144,-6],
  [204,164,140,-169,-4],[267,179,155,-189,-3],[315,181,151,-197,-5],[378,177,133,-193,-7],
  [434,165,87,-189,-5],[489,149,52,-169,-1],[526,120,15,-143,0]
];
const limits=[[0,182],[.44,210],[.88,252],[1.15,272],[1.38,314],[1.55,351],[1.85,413],[2.45,487],[PI,509]];
// 在根部统一各发束的走势；下缘向脑后回收，避免出现帽檐状的水平边。
function skull(t,v){
  const p=t>PI?t-TAU:t,extent=section(limits,abs(p))[1];
  const y=96+(extent-96)*pow(min(1,v/.91),1.73);
  const [,r,f,b,x]=section(cap,y);
  const k=1-.38*smooth(.88,1,v)-.009*sin(7*p+.008*y)-.136*bell(y-377,42)*bell(abs(p)-1.72,.273);
  return [x+r*sin(p)*k,y-23*smooth(.93,1,v),.5*(f+b)+.5*(f-b)*cos(p)*k];
}

// 前额发片在实际的左、右轮廓间放样。两缘的行进方向独立，既能收尖也能回卷。
function lock(a,keys,id,options={}){
  const {hue=0,ink=0x56447e,width=3,flash=0,light=0,reverse=false}=options;
  // 半椭圆在横向有缓慢起伏，使每束都保有不同的脊线。
  function point(u,v,lift=0){
    const [x,y,z,b,c,d,r]=curve(keys,v);
    const t=TAU*u,h=.5+.5*sin(t);
    const wave=1+.035*sin(t*3+v*4);
    const front=(max(.055,r)*wave+lift)*cos(t);
    const high=mix(y,c,h);
    // 鬓发要绕过面颊的外侧，弧顶须有横向厚度，近耳处不让脸从中间露出。
    const arc=(options.arc??0)*sin(v*PI)*smooth(279,337,high);
    return [mix(x,b,h)+lift*sin(t)+front*arc,high,mix(z,d,h)+front];
  }
  // 统一为同系列柔雾色阶，发根稍暗，保留完整的发面。
  function color(p,n,u,v){
    const t=u*TAU,k=cos(t);
    const ridge=.037*cos(3*t+.87*v)-.017*bell(sin(t)-.59,.105);
    return silk(p,n,hue+ridge-.037+light*pow(max(0,k),2)-.14*bell(v-.065,.113)+.084*smooth(.62,.92,v));
  }
  // 和大肥鱼、龙娘一样，刘海上只有少数连贯的小色块。描点都依附于真实曲面。
  function mark(cx,cy,rx,ry,tilt,waist,tint){
    a.surface(44,8,(u,v)=>{
      const t=TAU*u,r=.003+v*.997,s=sin(t)*r;
      const x=cx+rx*s,y=cy+ry*cos(t)*r*(1-waist*bell(s,.42))+tilt*s;
      return point(x,y,1.74);
    },{color:tint,skin:id});
  }
  if(flash===213)mark(.003,.281,.133,.08,.004,.53,0xd8d0e8);
  if(flash===211){
    mark(-.059,.264,.029,.037,.005,0,0xd2cce6);
    mark(.022,.275,.028,.035,.015,0,0xcecae7);
  }
  if(flash===197)mark(-.001,.258,.028,.031,.006,0,0xbebada);
  a.surface(options.cols??36,options.rows??59,point,{
    color,reverse,skin:id,ink,edge:(p,n,u,v)=>width*smooth(.013,.245,v)*smooth(1,.966,v)
  });
  // 发根两片弧形暗部从发旋分开，与侧刘海的起笔处相接。
  if(flash===197||flash===211){
    const sign=flash===197?1:-1;
    a.surface(34,5,(u,v)=>{
      const f=.045+.172*u,w=(v-.5)*(.0004+.058*sin(PI*u));
      const x=sign*(-.08+.211*pow(u,.62));
      return point(x,f+w,1.14);
    },{wrap:false,reverse:sign<0,skin:id,color:(p,n,u,v)=>blend(rgb(0x645d96),rgb(0xaea5d6),.073+.436*v+.165*u)});
  }
  // 外侧弯折处用收尖的笔缘补足面颊与鬓发交界，随发束移动。
  if(options.arc||flash===197||flash===211){
    const path=[];
    const side=flash===211?.228:-.228;
    for(let i=0;i<=29;i++){
      const f=i/29,v=mix(options.arc?.257:.164,.997,f);
      path.push([...point(side,v,1.16),1.85*pow(sin(f*PI),.42)+.097]);
    }
    a.line(path,1.6,0x48365c,id,{sides:7,steps:38});
  }
  // 细窄的反光线沿着截面前表面走，靠近发尾时收尖。
  if(options.streak){
    for(const [start,end,at,offset,pen,tint] of options.streak){
      const path=[];
      for(let j=0;j<=25;j++){
        const k=j/25,t=mix(start,end,k),u=at+offset*sin(k*PI);
        path.push([...point(u,t,.5),pen*pow(sin(PI*k),.69)+.07]);
      }
      a.line(path,pen,tint,id,{sides:6,steps:34});
    }
  }
}

// 耳前的小卷沿脸颊兜回。从侧面能看见比外层鬓角略低的第二枚发尖。
function templeTip(a,skin){
  const rows=[
    [83,263,-9,266,104,94,17],[81,302,-33,305,118,120,29],
    [73,340,-24,346,121,132,35],[61,374,-13,377,121,136,33],
    [60,397,-4,400,123,141,23],[56,410,20,415,127,134,14],
    [51,420,42,425,128,134,8],[56,423,55.7,423.3,132,132,.18]];
  a.surface(30,47,(u,v)=>{
    const [f,y,g,k,x,b,r]=curve(rows,v),t=TAU*u,z=.5+.5*sin(t);
    return [mix(x,b,z)+max(.11,r)*cos(t),mix(y,k,z),mix(f,g,z)];
  },{skin,edge:(p,n,u,v)=>3.56*smooth(.276,.647,v)*smooth(.999,.929,v),ink:0x463764,
    color:(p,n,u,v)=>silk(p,n,.088*cos(TAU*u)+.083*cos(TAU*u*3+v)+.102*v)});
}

// 前额重心偏向人物右侧，一绺刘海先向左拱，再向右卷出三个不同高度的尖端。
function bangs(a){
  // 发根贴住头顶，末段的权重让刘海在走动时轻轻追随。
  const front=p=>between('Head','Fringe',smooth(162,312,p[1]));
  // 画面左侧是人物的右鬓。
  const right=p=>between('Head','SideLockR',smooth(215,342,p[1]));
  // 左鬓在耳饰上方独立运动。
  const left=p=>between('Head','SideLockL',smooth(215,342,p[1]));
  // 画面左侧的内层鬓发先从耳侧兜回颊边。
  lock(a,[
    [-58,143,77,-38,147,98,16],[-131,173,49,-91,211,114,41],
    [-176,228,27,-126,276,98,45],[-194,282,19,-143,333,83,50],
    [-196,343,22,-143,369,91,47],[-185,381,31,-137,392,103,37],
    [-161,405,45,-126,405,108,27],[-138,417,68,-118,410,109,15],
    [-122,417,95,-115,411,109,7],[-112,411,109,-112,410.7,109,.1]
  ],right,{width:3.9,ink:edgeBlue,hue:.008,light:.06});
  templeTip(a,left);
  // 画面右侧的鬓发顺着耳前滑下，露出小耳垂。
  lock(a,[
    [52,183,91,74,162,57,16],[91,236,119,148,199,65,35],
    [115,284,93,163,260,17,32],[129,324,74,159,315,-40,31],
    [125,358,81,149,366,-16,40],[112,383,90,145,386,4,37],
    [99,398,94,134,401,12,35],[92,403,99,115,411,56,26],
    [88.1,408,103,88.35,408.3,103,.15]
  ],left,{arc:.598,ink:0x45345e,hue:.027,light:.054,streak:[[.32,.95,.078,.032,1.81,0x7874a4]]});
  // 侧分的大弧从发旋垂下，露出一小块额头；下端为向内收的逗号形。
  lock(a,[
    [-45,125,75,-30,132,81,9],[-106,149,71,-28,153,124,41],
    [-143,181,56,-42,179,144,55],[-166,230,54,-72,215,149,51],
    [-184,276,48,-89,256,141,49],[-196,319,52,-111,297,125,46],
    [-190,359,56,-137,333,99,37],[-172,378,77,-136,356,104,32],
    [-149,388,93,-130,376,111,21],[-128,391,108,-121,384,112,12],
    [-111,387.3,114,-110.9,387,114,.16]
  ],right,{ink:0x54477f,hue:.025,width:3.37,flash:211,light:.077,
    streak:[[.394,.851,-.009,-.034,2.37,0x7771a4],[.351,.862,.007,.017,2.76,0xb6b0d7]]});
  // 左鬓留一条悬空的发丝，侧面可以看见其与主发片之间的空隙。
  a.sweep([[-139,197,32,.4,.3],[-165,239,47,12,12],[-194,293,62,11,12],[-219,347,67,7,10],
    [-220,376,61,5.4,7.2],[-210,392,54,4.7,5],[-192,398,41,6,6],[-166,386,26,.36,.32]],
    {color:(p,n,u,v)=>silk(p,n,.155-.19*v),edge:3.48,ink:edgeBlue,skin:right},18,39);
  // 另一侧从发旋向辫子横扫，最外一绺的尖端藏到编发里。
  lock(a,[
    [-31,138,81,-17,121,66,13],[-2,171,127,41,130,69,42],
    [34,211,151,85,159,66,47],[55,250,148,119,197,53,50],
    [76,286,130,140,242,29,44],[100,309,103,159,269,11,40],
    [122,327,73,173,285,-7,35],[144,339,61,177,302,-10,33],
    [167,339,44,177,317,6,19],[183,313,28,183.1,312.8,28,.1]
  ],left,{width:3.28,hue:-.012,flash:197,light:.055,
    streak:[[.288,.927,.009,.033,2.12,0x706a9c],[.166,.736,.096,.014,3.1,0xaaa5d1]]});
  // 分出刘海下面的两小束，避免一个平直的切口。
  lock(a,[
    [-33,145,101,-20,156,125,8],[-59,192,147,18,194,143,28],
    [-56,235,149,36,224,145,29],[-36,279,150,38,269,149,27],
    [-12,300,160,29,294,153,21],[4,314,161,17,307,154,12],
    [10,314,158,10.1,314,158,.1]
  ],front,{width:2.58,light:.083,flash:215,hue:.055});
  lock(a,[
    [-40,148,106,-28,151,109,9],[-78,199,128,-15,190,145,23],
    [-84,253,144,-22,241,159,30],[-75,286,154,-31,279,162,22],
    [-55,308,154,-37,302,167,14],[-33,322,157,-23,318,164,8],
    [-14,326,162,-13.8,325.7,162,.1]
  ],front,{width:2.6,hue:.064,flash:218});
  lock(a,[
    [-38,134,94,-24,134,98,11],[-62,163,124,2,162,120,32],
    [-76,200,152,24,196,154,38],[-84,239,160,28,231,159,38],
    [-78,276,158,19,265,163,36],[-61,301,156,11,289,165,26],
    [-37,319,163,10,307,167,17],[-8,327,165,16,320,168,9],
    [10,328,165,19,323,167,5],[22,325,165,22.15,324.87,165,.09]
  ],front,{width:2.74,hue:.061,flash:213,light:.082,cols:44,rows:78,
    streak:[[.437,.838,-.083,-.019,2.11,0x7972a7],[.477,.726,.119,.013,1.75,0x756b9b]]});
}

// 三个纵向控制段把发根运动传到发梢。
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

// 后发和两侧卷发用同一组连续曲面。控制点分别为中心、宽边向量和半厚度。
function flow(a,id,s,knots,kind,cols,rows) {
  const base=lockShape(knots,s);
  const outer=kind==='outer',fine=kind==='fine',tip=kind==='tip';
  const back=kind==='back'||kind==='middle',body=kind==='body';
  // 两边有轻微的高低差，外轮廓给袖口和耳下的缀饰留出空隙。
  function point(u,v,push=0){
    const p=base(u,v,push);
    // 发根与额外细束之间留出透光的空隙，臂后发量向后移动半个截面。
    if(outer||tip){
      p[0]-=s*(outer?28:14)*bell(p[1]-478,47)*smooth(121,205,abs(p[0]));
      if(tip)p[2]-=13*bell(p[1]-465,59)+(s>0?39:8)*bell(p[1]-438,61);
    }else if(body){
      p[2]-=36*bell(p[1]-552,89)*smooth(-124,-32,p[2]);
    }
    if(s>0&&id!=='C'){
      p[0]*=1-.114*smooth(129,247,p[0]);
      p[1]-=9*smooth(460,686,p[1]);
    }
    // 耳廓所在的窄区向内让开，防止贴在脑后的发束盖住耳饰。
    const around=smooth(309,368,p[1])*smooth(450,395,p[1])*smooth(-140,-59,p[2]);
    p[0]-=s*42*around*smooth(100,167,abs(p[0]));
    return p;
  }
  // 发根的暗部渐渐消退，照亮大的波峰，转折处留一抹低饱和的蓝紫。
  function color(p,n,u,v) {
    const t=u*TAU,c=cos(t),l=sin(t);
    const fold=.033*sin(t*3+v*5.8)+.069*bell(l+.39+.27*cos(5*v),.32);
    const depth=-.125*bell(p[1]-450,71)*smooth(-128,16,p[2]);
    const front=outer?.078:back?.012:body?-.132:.02;
    let col=silk(p,n,fold+depth+front+.046*smooth(.44,.79,v));
    if(body)col=blend(col,rgb(0x373053),smooth(.08,.93,c)*(.49-.29*smooth(563,702,p[1])));
    if(back)col=blend(col,blend(rgb(0x675f99),rgb(0xbcb6e3),
      .581+.077*n[1]+.084*n[0]+.107*sin(t*3+3*v)+.03*bell(v-.69,.2)),smooth(.15,-.47,c)*.7);
    if(outer||tip)col=blend(col,blend(rgb(0x6d66a2),rgb(0xc6c1e7),.556+.167*l+.109*n[1]+.093*cos(t*3+v*6)-.203*bell(p[1]-435,62)),smooth(-.22,.38,c)*.75);
    if(fine)col=blend(col,rgb(0xa4a0c9),.33);
    return backTint(p,col);
  }
  // 各束的轮廓与主发同步运动，重叠区渐细到发根。
  const weight=p=>hairWeights(id,p[1]);
  a.surface(cols,rows,point,{color,skin:weight,ink:edgeBlue,reverse:s<0,
    edge:(p,n,u,v)=>(fine?3.49:back?3.42:4.07)*smooth(fine?.02:.109,fine?.14:.328,v)*smooth(1,.957,v)});
  // 在起伏最明显的地方顺形描入少量淡色分线，保留大色块。
  function stroke(start,end,x,bend,width,tint){
    const path=[];
    for(let i=0;i<=38;i++){
      const t=i/38,k=x+bend*sin(t*PI*1.57);
      path.push([...point(k,mix(start,end,t),.52),width*pow(sin(t*PI),.67)+.045]);
    }
    a.line(path,width,tint,weight,{steps:48,sides:6});
  }
  if(outer||tip){
    stroke(.146,.87,-.108,-.046,1.8,0x716b9e);
    stroke(.253,.654,.066,.059,3.22,0xb3aed9);
  }
  if(back){
    stroke(.206,.732,.616,-.032,1.58,0x827cb1);
    stroke(.354,.844,.433,.049,2.24,0xafa9d5);
  }
  if(body)stroke(.32,.968,.105,.027,1.91,0x544a82);
}

// 层叠的大卷发。先塑造背面完整的发量，再向前添加回转的外缘和细发。
function waves(a,id,s){
  flow(a,id,s,[
    [78,217,-88,51,0,12,34],[84,310,-97,96,0,42,76],[83,392,-115,96,0,44,92],
    [74,444,-116,96,-7,42,84],[81,502,-118,95,-3,43,73],[92,560,-115,95,-8,41,74],
    [89,604,-129,94,8,36,72],[68,640,-139,99,-8,25,61],[79,669,-144,91,-2,19,49],
    [92,681,-150,67,-6,15,27],[109,688,-154,36,-11,6,18],[145,681,-144,1,-8,0,9],[155,672,-135,-.13,-.09,0,.19]
  ],'body',38,69);
  flow(a,id,s,[
    [68,186,-98,26,0,0,17],[76,242,-112,49,-2,20,31],[92,313,-122,70,0,23,39],
    [88,381,-139,84,1,25,55],[71,454,-167,79,7,19,55],
    [s>0?107:81,515,-179,80,-31,16,56],[s>0?153:146,562,-177,79,-15,15,59],
    [s>0?119:152,604,-169,75,21,12,58],[s>0?94:97,644,-174,61,8,9,59],
    [s>0?130:95,678,-184,54,-12,7,59],[s>0?155:92,712,-178,47,s>0?5:-7,1,51],
    [s>0?145:104,731,-171,23,s>0?23:-24,1,38],[s>0?117:126,739,-159,1,s>0?20:-21,0,24],
    [s>0?98:145,737,-141,-12,s>0?11:-10,0,13],[s>0?94:151,722,-133,-.08,s>0?.18:-.16,0,.19]
  ],'back',34,94);
  // 正面两边的内圈由耳后开始，绕过宽大的袖口，末梢在裙边内收。
  flow(a,id,s,[
    [142,301,-61,20,0,1,19],[131,394,-37,49,3,11,41],[148,456,-29,48,-11,18,49],
    [124,511,-73,53,9,8,56],[154,555,-86,54,-21,10,58],[190,597,-110,49,-31,11,57],
    [206,641,-106,45,1,5,51],[192,688,-85,39,12,3,47],[171,713,-104,35,12,2,39],
    [174,737,-135,27,-9,3,31],[190,752,-172,13,-16,2,23],[212,756,-198,2,-10,2,14],
    [225,743,-208,-.19,-.23,0,.18]
  ],'tip',32,82);
  // 直径较小的外环与大发束间留出几道透光的缝。
  flow(a,id,s,[
    [153,325,-27,12,0,2,15],[170,395,-39,9,-3,1,14],[188,441,-115,9,-5,-3,14],
    [251,471,-151,10,-7,0,16],[254,505,-177,9,1,0,14],[229,523,-136,8,8,0,13],
    [212,522,-123,-1,6,0,8],[192,512,-118,-.13,.18,0,.18]
  ],'fine',16,44);
  flow(a,id,s,[
    [158,428,-80,11,2,0,18],[178,469,-119,9,-1,0,16],[213,501,-158,9,-9,-3,14],
    [273,527,-216,9,-9,-3,14],[301,564,-246,7,-3,0,10],[300,597,-255,6,3,0,11],
    [279,615,-243,4,6,0,10],[253,613,-218,-2,6,0,8],[230,596,-191,-.14,.16,0,.13]
  ],'fine',18,56);
  flow(a,id,s,[
    [185,525,-136,10,0,2,18],[198,585,-146,17,-4,1,22],[199,635,-132,13,-6,0,18],
    [253,668,-155,11,-11,0,19],[267,697,-188,11,-1,0,17],[258,722,-194,9,3,0,16],
    [231,741,-186,4,7,0,12],[217,736,-171,-.12,.14,0,.14]
  ],'fine',18,47);
  // 画面两侧最醒目的外翻大卷，末段切线越过水平方向自然勾起。
  flow(a,id,s,[
    [157,333,-78,18,-3,3,21],[161,394,-66,29,0,2,34],[158,442,-92,33,-2,0,46],
    [177,493,-103,43,-21,-9,54],[237,528,-151,48,-23,-19,53],[260,561,-182,35,-6,-15,47],
    [245,597,-169,35,17,-9,42],[223,628,-145,35,6,-9,38],[236,652,-156,26,-16,-9,33],
    [260,667,-184,11,-22,-2,29],[287,667,-208,-7,-16,1,20],[301,652,-232,-9,-6,1,12],
    [298,633,-234,-.16,.14,0,.18]
  ],'outer',32,86);
}

// 沿颅顶中心的一整片 S 形后发。其余软卷在这一片的下面相交，背面仍为连续的水滴轮廓。
function midWave(a){
  flow(a,'C',-1,[
    [3,131,-71,27,0,2,25],[-9,189,-114,54,-3,1,32],[-14,265,-143,81,1,-4,39],
    [-6,340,-167,91,-4,-2,45],[11,403,-180,94,-3,-3,54],[-4,468,-183,86,11,-2,60],
    [-27,523,-187,78,14,0,64],[-18,564,-193,75,-21,0,65],[15,601,-194,67,-22,0,63],
    [13,642,-197,62,16,2,58],[-25,674,-208,58,16,2,56],[-32,710,-211,54,-3,3,52],
    [-18,737,-203,39,-21,2,38],[10,744,-195,12,-22,3,26],[30,744,-182,-1,-12,2,17],
    [39,725,-170,-.13,-.18,0,.14]
  ],'middle',44,98);
}

// 辫子每股在截面上绕八字形轨迹交替穿过中间，正反面相邻的两股交错出现。
function plait(a,knots,skin){
  for(let j=0;j<3;j++){
    let last=-1,Q,L,D,thick;
    // 侧辫的三股沿高度均匀穿插，在肩上由背后圆滑地转到身前。
    function point(u,v){
      if(v!==last){
        const q=curve(knots,v),axis=unit(sub(curve(knots,v+.001),curve(knots,v-.001)));
        L=unit(cross(axis,[.22,0,1]));D=unit(cross(L,axis));
        const phase=(j/3+(q[1]-459)/128)*TAU;
        const m=max(.14,q[3]),l=m*.567*sin(phase),d=m*.46*sin(2*phase+.028);
        Q=add(q,add(mul(L,l),mul(D,d)));
        Q[2]-=18*bell(q[1]-459,16);
        thick=max(.14,m*.509);last=v;
      }
      const t=u*TAU;
      return add(Q,add(mul(L,thick*sin(t)),mul(D,thick*cos(t))));
    }
    a.surface(23,100,point,{skin,edge:(p,n,u,v)=>3.47*smooth(.018,.122,v)*smooth(.994,.926,v),ink:0x372848,
      color:(p,n,u,v)=>silk(p,n,.035+.074*cos(TAU*u-.23)+.022*sin(3*TAU*u+2*v)+.083*n[1]-.294*pow(abs(sin(TAU*u)),5))});
  }
}

// 贴头的编发从头顶斜绕耳上。前后交错的发股用各自的法向保持体积。
function templeBraid(a) {
  // 把每一小段的两端藏进相邻发股，避免收口正对观察者。
  function bend(rows,offset=0){
    a.sweep(rows,{skin:'Head',edge:(p,n,u,v)=>3.57*smooth(.027,.239,v)*smooth(.997,.829,v),ink:0x3f3056,
      axis:v=>unit([1,.095,mix(.68,-.95,v)+offset]),
      color:(p,n,u,v)=>silk(p,n,.073+.093*cos(TAU*u)+.029*sin(2*TAU*u+v)-.261*pow(abs(sin(TAU*u)),5))},22,38);
  }
  bend([[65,179,51,.2,.2],[111,220,64,24,19],[147,258,44,31,24],[150,288,2,30,25],[143,302,-47,15,13],[111,303,-63,1,1]],.14);
  bend([[99,256,60,.2,.2],[140,287,46,17,20],[172,299,4,23,25],
    [175,318,-39,26,26],[161,326,-76,22,23],[129,340,-84,1,1]],-.054);
  bend([[89,226,109,.4,.4],[118,279,97,18,15],[148,311,71,20,23],[167,324,32,23,25],
    [168,319,-5,19,22],[151,310,-38,8,9],[130,324,-39,.31,.31]],.39);
  bend([[163,288,-21,.4,.4],[168,313,-58,20,23],[167,304,-100,28,26],
    [147,294,-125,24,25],[128,267,-117,22,19],[113,245,-83,1,1]],-.38);
  bend([[140,321,25,.3,.3],[163,348,3,16,18],[181,344,-48,19,22],
    [173,332,-88,18,22],[141,328,-131,22,19],[109,344,-109,.3,.3]],-.08);
}

// 发辫从颞部向后扎起，辫梢越过衣襟，衣服和头发可在编辑器中分开隐藏。
function braid(a){
  a.part('Braid');
  templeBraid(a);
  // 辫根跟随头部，往下逐步过渡到胸前的控制段。
  function bind(p){
    const y=p[1];
    if(y<427)return between('Head','BraidRoot',smooth(378,427,y));
    if(y<493)return between('BraidRoot','BraidMid',smooth(427,493,y));
    if(y<552)return between('BraidMid','BraidEnd',smooth(493,552,y));
    return between('BraidEnd','BraidBow',smooth(552,577,y));
  }
  plait(a,[
    [122,366,-67,.9],[116,411,-56,27],[105,451,-14,32.8],[86,481,45,32],
    [72,507,79,27],[64,531,92,26],[61,554,106,22],[62,574,111,8.5]
  ],bind);
  lock(a,[
    [59,576,116,68,576,109,3],[58,592,115,85,593,111,16],
    [65,606,124,97,610,117,18],[72,626,134,108,631,129,19],
    [75,642,140,104,649,133,17],[67,651,143,92,660,140,12],
    [64,653,142,77,662,145,6],[60,651,146,60.22,651.1,146,.13]
  ],'BraidTip',{width:3.82,ink:edgeBlue,hue:.014,light:.058,streak:[[.21,.825,-.054,.078,1.63,0x716598]]});
}

// 后脑的高光落在发冠真实曲面上，左上角两片小亮面在背光时更柔和。
function capHighlights(a){
  for(const [center,v0,r,h,tilt] of [[2.298,.413,.078,.032,.016],[2.572,.437,.091,.029,.015],[2.427,.405,.031,.016,.006]]){
    a.surface(29,5,(u,v)=>{
      const f=.003+.997*v,k=u*TAU,x=sin(k)*f;
      const t=center+r*x,height=v0+h*cos(k)*f+tilt*x;
      return add(skull(t,height),[1.13*sin(t),-.69,1.14*cos(t)]);
    },{color:0xc6c0e1});
  }
}

// 发冠、前发、后发和发辫分别是可编辑蒙皮网格，使用同一套骨骼。
function buildHair(a) {
  a.part('Hair_Crown');
  a.surface(95,51,(u,v)=>skull(u*TAU,v),{color:(p,n,u,v)=>backTint(p,silk(p,n,.061+.033*sin(u*TAU*9+.63*v))),
    edge:(p,n,u,v)=>4.13*smooth(.992,.81,v),ink:edgeBlue});
  capHighlights(a);
  a.part('Hair_Flow');
  for(const [id,s] of sides)waves(a,id,s);
  midWave(a);
  a.part('Hair_Locks');
  bangs(a);
  braid(a);
}

return {buildHair};
})();

// 封装 outfit 部件。
const QW_outfit=(()=>{
const {sin,cos,TAU,PI,abs,max,min,pow,blend,rgb,curve,bell,smooth,mix,sat,paint,between,add,U} = QW_atelier;
const {sides} = QW_rig;
const {metal,antique,bronze,bead,drop,brooch,loopLine} = QW_ornaments;

// 衣料采用蓝紫色织物和暖白色棉缎，沿用同系列的深色笔缘。
const ink=0x32243a,skinShade=paint(0xe49c90,0xffeadf,.163);
const white=paint(0xc3abb4,0xfff8f0,.095);

// 躯干缓慢从胸骨过渡到脊柱和骨盆，所有盘扣、衣领和腰带沿用布面权重。
function trunk(p){
  const y=p[1];
  return y<558?between('Chest','Spine',smooth(527,558,y)):between('Spine','Pelvis',smooth(558,607,y));
}

// 从矩形窄条构造连续的回纹，所有端点直接投影在衣料参数面上。
function fret(a,point,skin,n,t0,t1,lo,hi,reverse=false) {
  // 统一金线在背面、褶皱和受光处的明暗范围。
  const material=(p,n)=>blend(rgb(0xb58860),rgb(0xf0cc8e),.631+.148*n[1]+.157*n[2]-.086*n[0]);
  // 嵌条横向分段跟随裙褶，纵向各处宽度由本地带高决定。
  function stripe(l,r,b,t,cols,rows,offset=1.87){
    const nx=max(1,cols)*1.14;
    a.surface(nx,rows,(u,v)=>point(mix(t0,t1,mix(l,r,u)),mix(lo,hi,mix(b,t,v)),offset),
      {wrap:false,skin,reverse,color:material});
  }
  stripe(0,1,0,.18,n*8,2);
  stripe(0,1,.819,1,n*8,2);
  // 连续的折角图案用一个接一个的窄面，轻量版也保留直角。
  for(let i=0;i<n;i++){
    for(const [x,y,w,h] of [[0,.18,.12,.53],[.12,.559,.42,.151],[.435,.353,.105,.206],
      [.66,.285,.116,.534],[.776,.285,.224,.151],[.294,.285,.246,.131]]){
      stripe((i+x)/n,(i+x+w)/n,y,y+h,4,3,1.93);
    }
  }
}

// 靠近颈部立起来的两片圆领。正中的小开口给第一枚扣子留出位置。
function collar(a,s){
  // 领根跟随脖颈，肩部逐渐交给胸骨。
  const skin=p=>between('Neck','Chest',smooth(458,502,p[1]));
  const nodes=[[1,483,-26,7,3],[21,482,-23,12,4.6],[32,481,-4,11,5.83],
    [29,482,17,11.5,5.6],[18,484,25,9,6.1],[8,486,30,6.91,5.1],[0,489,34,.31,.1]];
  // 宽度方向沿竖轴展开，拐角的前襟实际围绕脖颈。
  a.surface(22,39,(u,v)=>{
    const [x,y,z,w,r]=curve(nodes,v),t=TAU*u,p=PI*v;
    return [s*(x+r*sin(p)*cos(t)),y-w*sin(t),z-r*cos(p)*cos(t)];
  },{reverse:s>0,color:white,edge:2.96,ink,skin});
}

// 胸前与领口的主体。衣襟弧度根据两张正交图共同调整。
function upper(a){
  a.part('Bodice','Chest');
  // 小臂和肩颈的肤色采用相同映射，换色时保留腮红和投影。
  a.loft([[419,23,19,-1],[454,23,20,-17],[479,23,19,-12],[492,42,28,-4],[509,64,37],
    [528,70,42],[546,61,41,2],[550,16,24]],{skin:p=>between('Neck','Chest',smooth(455,494,p[1])),
    color:(p,n)=>blend(skinShade(p,n),rgb(0xb86a69),.482*bell(p[1]-469,17)),tone:1,ink:0x563440,edge:3.3},34,18);
  const torso=[[466,18,14,-3],[478,26,24,1],[486,45,35,1],[497,56,43,2],[514,54,54,6],[536,59,65,10],
    [549,59,69,11],[575,55,58,5],[591,56,56,3],[612,65,66,1],[643,78,68],[667,12,12]];
  a.loft(torso,{color:(p,n,u)=>blend(rgb(0xbaa1a9),rgb(0xfff7ee),.635+.189*n[2]+.175*n[1]-.11*n[0]+.018*cos(u*TAU*13)),
    warp:(p,t)=>[p[0],p[1],p[2]+1.17*sin(t*11)*bell(p[1]-551,37)],skin:trunk,edge:3.71,ink},49,35);
  for(const s of [-1,1]){
    collar(a,s);
    // 缝线只在上臂开口和胸前弧形的交接处露出。
    a.line([[28*s,479,19,.16],[43*s,486,19,1.17],[56*s,493,24,1.91],[54*s,514,34,1.91],
      [57*s,535,37,1.65],[57*s,555,36,1.31],[53*s,574,25,.12]],1.34,0x573a43,trunk,{steps:29});
    a.line([[5*s,502,55,.4],[20*s,508,53,1.45],[36*s,515,48,1.82],[51*s,522,33,.32]],1.57,0xdac4bd,trunk);
  }
  // 有厚度的衣襟和盘扣。左右的琵琶扣由短金绳和末端圆珠构成。
  a.part('Jewels',trunk);
  const seam=[[0,483,34],[0,489,41],[0,503,56],[0,522,69],[0,543,81],[0,554,82],[0,570,70],[0,585,63]];
  a.line(seam,2.83,metal,trunk,{ink:bronze,edge:1.29,steps:29});
  for(const [y,z,w] of [[487,41,8.5],[505,58,18.51],[531,76,11.67],[555,82,11.76]]){
    const path=[[-w,y,z],[-w*.63,y-1.38,z+1],[-w*.24,y+.88,z+1.76],[w*.26,y+.71,z+1.76],[w*.64,y-1,z+1],[w,y,z]];
    a.line(path,2.76,metal,trunk,{edge:1.82,ink:bronze,steps:18,sides:10});
    for(const s of [-1,1])bead(a,[s*w,y,z+.67],4.02,trunk,metal,bronze,1.89);
  }
  brooch(a,[0,505,63],15.64,14.67,trunk,2.03);
}

// 低垂的宽袖以手肘为铰链，袖口朝前少许。两面的滚边都压在袖身上。
function arms(a) {
  a.part('Sleeves');
  for(const [id,s] of sides) {
    const b='Arm'+id,e='Elbow'+id;
    // 肩头露出小片皮肤，袖筒随上臂和手肘共同移动。
    const bind=p=>p[1]<545?between('Chest',b,smooth(487,531,p[1])):between(b,e,smooth(568,616,p[1]));
    a.sweep([[39*s,498,2,5,12],[54*s,505,2,18.9,25],[65*s,519,2,23.32,30],
      [73*s,539,0,21,27],[85*s,560,-1,15,20],[102*s,596,-2,14,18]],
      {skin:bind,color:skinShade,tone:1,edge:3.73,ink:0x513038},25,25);
    const sleeve=[[78,545,-1,27,34],[81,555,0,29,38],[86,571,0,26,35],[90,577,-1,30,39],
      [95,585,-1,30,38],[108,597,2,37,42],[126,621,7,42,47],[143,646,13,47,50],[151,665,15,45,51]];
    // 小臂与袖管的空间由实际的宽度、深度和轴线方向决定。
    function position(t,v,extra=0){
      const [x,y,z,r,d]=curve(sleeve,v),w=cos(t);
      const k=.338+.202*smooth(.184,.88,v);
      const offset=(r+extra+.981*cos(5*t)*sin(PI*v))*sin(t);
      const forward=10*smooth(.385,1,v);
      return [s*(x+offset*Math.sqrt(1-k*k)),y-k*offset-forward*w,z+(d+extra)*w];
    }
    a.surface(43,36,(u,v)=>position(u*TAU,v),{skin:bind,edge:3.81,ink,reverse:s<0,
      color:(p,n,u,v)=>{
        const t=TAU*u,ripple=.046*sin(4*t+v*3)+.072*bell(v-.33,.042)-.12*bell(v-.274,.042)-.16*bell(v-.497,.047);
        return blend(rgb(0x2c214b),rgb(0x655a91),.42+.204*n[1]+.164*n[2]-.093*n[0]+ripple);
      }});
    // 肩口的窄金边向内折，露出的内圈稍暗。
    function fold(t,f){
      const [lift,r]=curve([[-4,1],[1,2],[3,4],[.5,5],[-12,4],[-14,2],[-11,-3],[-8,-7]],f);
      const p=position(t,0,r);
      p[0]+=s*lift*.24;p[1]+=lift;
      return p;
    }
    a.surface(41,17,(u,v)=>fold(u*TAU,v),{skin:bind,edge:3.38,ink,reverse:s>0,
      color:(p,n)=>blend(rgb(0xac764c),rgb(0xffdc95),.59+.215*n[1]+.103*n[2]-.122*n[0])});
    // 手向下时可以从袖口望见内层布和手套，避开封口硬边。
    a.surface(42,8,(u,v)=>{
      const p=position(u*TAU,1,-.15-v*8);
      return [p[0]-s*23*v,p[1]-v*29.5,p[2]-v*4];
    },{color:paint(0x1f172d,0x59446c,.04),skin:e,edge:1.7,ink,reverse:s<0});
    fret(a,position,bind,9,0,TAU,.816,.968,s<0);
    loopLine(a,t=>position(t,.993,.45),3.04,ink,e,{axis:[s*.53,1,.21]});
    loopLine(a,t=>position(t,.976,1.31),2.42,antique,e,{axis:[s*.53,1,.21]});
  }
  a.part('Gloves');
  for(const [id,s] of sides){
    const hand='Hand'+id,first=a.mesh.p.length;
    // 握成松软的空拳，手指的分段用抹平的凹槽表示。
    a.loft([[623,13,13,10,121*s],[648,15,17,13,132*s],[662,19,18,14,142*s],
      [675,23,22,23,148*s],[688,21,22,26,152*s],[696,15,16,25,153*s],[702,.12,.12,24,153*s]],
      {skin:hand,color:white,edge:3.44,ink,
        // 指节起伏在手套的极点前归零，坐姿露出掌心时不产生放射状黑点。
        warp:(p,t,v)=>[p[0],p[1]-.89*cos(t*6)*smooth(.634,.849,v)*smooth(.981,.853,v),p[2]]},28,23);
    a.sweep([[145*s,658,22,4],[141*s,668,38,8.48],[136*s,677,42,8.1],[136*s,686,42,6.79],[140*s,690,41,.17]],
      {skin:hand,color:white,edge:(p,n,u,v)=>2.27*smooth(.23,.8,v),ink:0x604454},17,16);
    for(const k of [154,164]){
      const z=k===154?47:43;
      a.line([[s*k,681,z,.13],[s*(k+2),688,z-.35,.97],[s*k,694,z-5,1.42],[s*(k-3),698,z-9,.38]],1,0xb99da4,hand,{steps:12,sides:5});
    }
    // 手掌自然落在裙面外侧，掌根仍藏在宽袖口里。
    for(let i=first;i<a.mesh.p.length;i+=3){
      a.mesh.p[i]+=s*6.12*U;
      a.mesh.p[i+2]+=6.54*U;
    }
  }
}

// 给裙摆的每个区域绑定相邻扇区。腰围保持相对稳定，裙脚随步伐摆动。
function dressSkin([x,y,z]) {
  const u=(Math.atan2(x,z)/TAU+1)%1*12,i=Math.floor(u);
  const f=smooth(604,704,y);
  return {Pelvis:1-f,['Skirt'+i]:f*(1-u+i),['Skirt'+(i+1)%12]:f*(u-i)};
}

// 外裙开在正前方，背后的裙片连成一圈。宽度和折线随腰间向下放大。
function skirt(t,v,extra=0,under=false) {
  const front=cos(t),k=sin(t);
  const fold=cos(13*t+.32*sin(t*3)+v*.22),broad=cos(t*8);
  const edge=v*(3.1*fold+1.72*broad);
  const w=60.5+(under?121:131.4)*v+1.83*sin(PI*v)+edge+extra;
  const d=60.4+(under?96.2:110)*v+6.74*sin(PI*v)+1.38*edge+extra;
  const y=589+v*((under?199:207)-23.5*k*k-2.77*fold-3.59*(1-front));
  // 两侧顺着掌缘略微内收，回纹所在的下摆仍保持原有弧长。
  const press=11.16*bell(y-684,39)*pow(abs(k),5);
  return [(w-press)*k,y,d*front+3];
}

// 乳白色内衬在外裙以下露出一圈荷叶褶。遮住内侧，俯仰旋转时不出现孔洞。
function hemShape(t,v) {
  // 褶尖收窄，褶面略鼓，正面能看出一瓣一瓣的翻边。
  const k=cos(t*20),r=95+86*v+18*pow(v,3)+28.7*v*(1-v);
  const side=17*sin(t)*sin(t)+1.8*(1-cos(t))-5.14*pow(sin(2*t),2);
  const y=710+v*109.6-side*(.76+.24*v)+v*v*(-4.27*k-1.42*cos(t*40)+.66*cos(t*7));
  const w=r+(-2.08*k-.44*cos(t*40))*v;
  return [w*sin(t),y,w*.844*cos(t)];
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
  a.loft([[613,48,50],[674,87,74],[735,115,97],[765,139,115],[778,150,126],[785,135,108],[792,.1,.1]],
    {color:paint(0xb399a0,0xe6d2d0,.04),warp:([x,y,z],t,v)=>[x,y-22*sin(t)*sin(t)*v,z]},36,16);
  a.surface(200,21,(u,v)=>hemShape((u-.5)*TAU,v),{
    color:(p,n,u,v)=>{
      const k=cos(u*TAU*20);
      // 褶心沿表面向内折，双侧留出较亮的缎面，靠裙身的上半段落入阴影。
      const lift=.073+.743*v+.094*n[1]+.117*n[2]-.082*k+.12*cos(v*TAU*1.09);
      const dent=bell(k+.99,.427)*bell(v-.761,.074);
      return blend(rgb(0xb18c9f),rgb(0xfffaf1),lift-.162*dent-.23*bell(k-1,.21));
    },edge:2.7,ink});
  // 荷叶边往内卷回衬裙，仰视方向同样有完整的内衬和压线。
  a.surface(120,6,(u,v)=>{
    const t=(u-.5)*TAU,outer=hemShape(t,1),inner=[114*sin(t),789-12*sin(t)*sin(t)-3*cos(t),101*cos(t)];
    const point=blend(outer,inner,v);
    point[1]+=sin(v*PI)*4;
    return point;
  },{color:(p,n,u,v)=>blend(rgb(0x856974),rgb(0xd3c1c3),.21+.69*(1-v)),ink,edge:1.6});
  trimCircle(a,t=>hemShape(t,1),2.66,0x432d41,214,true);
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
    },{wrap:false,color:(p,n,u,v)=>blend(rgb(0xb699a3),rgb(0xf0e2de),.127+.62*v)});
    const pts=[];
    for(let j=0;j<=5;j++)pts.push([...hemShape(angle,.42+j*.116),.46+1.57*j/5]);
    a.line(pts,1.34,0x9b787d,dressSkin,{steps:8,sides:5});
  }
  // 内层白裙大幅铺开到两边，外裙的前襟下面仍然有真实的布面。
  a.surface(144,27,(u,v)=>skirt((u-.5)*TAU,v,0,true),{ink:0x533f51,edge:3.23,color:(p,n,u,v)=>{
    const t=(u-.5)*TAU,lift=.674+.191*n[2]+.155*n[1]-.063*n[0]+.056*cos(13*t+v*.22)-.139*bell(v-.133,.091);
    return blend(rgb(0xc5aab0),rgb(0xfffaf2),lift);
  }});
  trimCircle(a,t=>skirt(t,1,.67,true),2.21,0x573e59,182,true);
  const split=.557;
  // 两侧前缘随真实褶皱往下走，末端特意比中间的内裙长一点。
  a.surface(196,30,(u,v)=>skirt(mix(split,TAU-split,u),v),{ink,edge:3.41,wrap:false,
    color:(p,n,u,v)=>{
      const t=mix(split,TAU-split,u),wave=cos(t*13+.32*sin(t*3)+v*.22);
      const lum=.546+.18*n[2]+.143*n[1]-.093*n[0]+.094*wave+.022*cos(26*t)-.154*bell(v-.083,.112);
      return blend(rgb(0x261f45),rgb(0x695e94),lum);
    }});
  // 厚度收进夹层，在袖底、裙侧和仰视处都留出连续的内衬。
  a.surface(164,6,(u,v)=>{
    const t=mix(split,TAU-split,u);
    return blend(skirt(t,1),skirt(t,.917,-10,true),v);
  },{color:paint(0x34203e,0x68557a),ink,edge:1.21,wrap:false});
  for(const s of [-1,1]){
    const rim=[];
    for(let j=0;j<=25;j++)rim.push(skirt(s*split,j/25,.67));
    a.line(rim,2.72,ink,dressSkin,{sides:7,steps:32});
    a.surface(6,27,(u,v)=>blend(skirt(s*split,v),skirt(s*split,v,-3,true),u),
      {color:0x342543,wrap:false,reverse:s>0});
  }
  const edge=[];
  for(let i=0;i<=180;i++)edge.push(skirt(mix(split,TAU-split,i/180),1,.34));
  a.line(edge,2.63,ink,dressSkin,{steps:205,sides:6,axis:[0,1,0]});
  a.part('Embroidery',dressSkin);
  fret(a,skirt,dressSkin,29,split+.014,TAU-split-.014,.829,.964);
  // 以面板横向距离和高度反求参数，确保祥云一直贴合起伏的布面。
  function panel(x,y,r){
    let v=sat((y-589)/199),t=0;
    for(let i=0;i<6;i++){
      const q=skirt(t,v,0,true);
      v=sat(v+(y-q[1])/190);
      t+=(x-q[0])/max(49,cos(t)*(60.5+121*v));
    }
    return [...skirt(t,v,1.37,true),r];
  }
  // 两朵错开的祥云分别在裙中和下摆，针脚的起、收处圆润。
  function cloud(cx,cy,scale) {
    const path=[[-43,8,0],[-30,3,1.19],[-18,4,1.79],[-27,-3,2.11],[-25,-11,2.54],[-15,-13,2.74],
      [-8,-24,2.65],[7,-24,2.59],[17,-14,2.5],[27,-12,2.7],[31,-3,2.43],[26,5,2.36],
      [16,9,2.44],[9,6,2.23],[7,-2,2.26],[3,-8,2.63],[-3,-8,2.47],[-7,-3,2.32],[-4,1,2.22],[2,2,1.56]];
    const line=path.map(([x,y,r])=>panel(cx+x*scale,cy+y*scale,max(.1,r*scale)));
    a.line(line,2.23,0xdacfdc,dressSkin,{sides:7,steps:70});
    const curls=[[-28,0,.22],[-17,8,2.09],[-6,9,2.29],[3,5,2.31],[4,-3,1.13]];
    a.line(curls.map(([x,y,r])=>panel(cx+x*scale,cy+y*scale,r*scale)),2.1,0xdacfdc,dressSkin,{sides:7,steps:20});
  }
  cloud(14,690,.821);
  cloud(-16,748,1.025);
}

// 蓝绸腰封的前面压出浅人字形，外圈的细金边与一朵梅花扣相连。
function belt(a){
  a.part('Sash',trunk);
  // 两道金线平行贴在腰带上，随腰带的折角转向。
  function point(t,v,lift=0){
    const s=sin(t),c=cos(t),chevron=9.84*(1-min(1,abs(s)*1.87))*smooth(0,.46,c);
    const top=573+7.22*abs(s)*c,bottom=602+chevron;
    const r=59+11.5*v+1.6*sin(PI*v)+lift;
    return [r*s,mix(top,bottom,v),(r+6.56-3*v)*c+6];
  }
  a.surface(56,12,(u,v)=>point(u*TAU,v),{color:(p,n,u,v)=>blend(rgb(0x37467c),rgb(0x817ed5),.59+.159*n[2]+.14*n[1]-.21*bell(v-.57,.134)),edge:3.66,ink});
  for(const t of [0,1,.188,.836]){
    loopLine(a,k=>point(k,t,1.08),t===0||t===1?2.33:1.84,t===0||t===1?ink:0xe8bc82,trunk,{axis:[0,1,0],sides:6,steps:70});
  }
  const flower=[-39,590,70];
  // 五瓣小扣只点缀一处，下面两条小穗与长坠错开。
  for(let k=0;k<5;k++){
    const t=k*TAU/5,x=sin(t)*10.81,y=-cos(t)*10.81;
    const p=add(flower,[x,y,1]);
    a.oval(p,[7.91,7.91,5],{skin:trunk,color:metal,edge:2.36,ink},14,9);
    a.oval(add(p,[0,0,4.6]),[4.11,4.11,2.22],{skin:trunk,color:0x414680},10,7);
  }
  bead(a,add(flower,[0,0,7]),5.46,trunk,metal,bronze,1.31);
}

// 腰间两道成组的流苏和一枚较长的金坠沿前裙的锥面垂落。
function charms(a) {
  a.part('Waist_Ribbons');
  for(const [id,s] of sides){
    const k='Sash'+id,b=s>0?6:0;
    // 上端随腰封，下端逐渐转交给摆动关节。
    const skin=p=>between(k,'SashTip'+id,smooth(666-b,675-b,p[1]));
    const q=[[39*s,596,74],[44*s,618,89],[s*47,639,105],[s*51,661,121],[s*50,666,123]];
    a.line(q,4.57,0x3e4e91,skin,{edge:2.67,ink,steps:24});
    a.line(q.map(([x,y,z])=>[x,y,z+4.13]),1.47,0xf4c986,skin,{steps:21});
    bead(a,[47*s,646-b,113],8.41,skin,metal,ink,2.93);
    bead(a,[50*s,664-b,126],8.35,skin,metal,ink,2.91);
    drop(a,[s*51,669-b,134],15.24,54.6,s*5.2,skin);
  }
  // 长坠分成链条与末段，坐下时末段可以垂过膝盖。
  const skin=p=>between('Pendant','PendantTip',smooth(720,736,p[1]));
  a.line([[31,602,74],[34,637,98],[37,687,130],[40,716,148],[43,748,158]],2.6,metal,skin,{edge:1.23,ink:0xb5835a,steps:32});
  brooch(a,[43,745,163],11.58,13.1,skin,2.44);
  drop(a,[44,757,164],8.34,36.41,1.61,skin,false);
}

// 先做贴身衣物，再放外裙、袖套与压在表面的佩饰。
function buildOutfit(a) {
  upper(a);
  gown(a);
  arms(a);
  belt(a);
  charms(a);
}

return {buildOutfit};
})();

// 封装 steps 部件。
const QW_steps=(()=>{
const {PI,TAU,sin,cos,bell,sp,smooth,paint,blend,rgb,curve,between,U} = QW_atelier;
const {antique,ivory,brooch,loopLine} = QW_ornaments;
const {sides,legAxis} = QW_rig;

// 短腿分成大腿、小腿、脚踝，膝部权重留足弯曲范围。
function leg(a,id,s) {
  const thigh='Thigh'+id,knee='Shin'+id,foot='Foot'+id;
  // 过渡区不超过实际小腿长度，弯腿时脚踝保持圆润。
  const skin=p=>p[1]<818?between(thigh,knee,smooth(756,816,p[1])):between(knee,foot,smooth(847,874,p[1]));
  a.loft([[659,22,22,0,44*s],[684,46,46,0,45*s],[729,43,45,1,47*s],[760,38,38,2,49*s],
    [785,36.7,37,3,51*s],[823,32.1,36,-2,53.2*s],[850,28.93,29.4,-2,53*s],
    [869,26.8,29,1,53*s],[884,24,32,4,53*s],[890,7,9,3,53*s]],
    {skin,tone:1,color:(p,n)=>blend(rgb(0xe7a694),rgb(0xffe3d6),.59+.12*n[1]+.07*n[2]-.185*bell(p[1]-820,17)),edge:3.86,ink:0x4a3539},25,25);
  // 袜口沿一圈小花瓣上下起伏，同一套权重让袜子和小腿保持一致。
  function sock(t,v,lift=0){
    const [y,r,d]=curve([[844,24,25],[838,32.5,37],[842,34.9,38],[848,33.3,36],[857,30,33.5],[870,29.8,34],[879,23,23]],v);
    const l=cos(t*12);
    const c=1-smooth(.288,.595,v);
    return [53*s+(r+lift)*sin(t),y+c*(2.67*l+.43*cos(t*24)),(d+lift)*cos(t)-1];
  }
  a.surface(102,21,(u,v)=>sock(u*TAU,v),{skin,color:ivory,edge:3.25,ink:0x392e47});
  loopLine(a,t=>sock(t,.25,.62),2.15,0x69588f,skin,{axis:[0,1,0],sides:6,steps:94});
  for(let i=0;i<12;i++){
    const t=TAU*(i+.51)/12;
    a.oval(sock(t,.49,.52),[2.39,2.36,1.79],{skin,color:0x9d91c8},10,6);
  }
  // 白色打底裤藏在厚裙下，坐下或俯视时保持完整遮挡。
  a.loft([[660,35,35,1,43*s],[692,48,47,3,44*s],[735,45,47,1,47*s],[765,40,40,2,49*s],
    [781,43,42,2,50*s],[785,38,38,3,51*s]],{skin,color:paint(0xa78f9c,0xeee4e1)},22,10);
}

// 圆头搭带鞋，用连续的鞋楦放样，前掌平整落在地面。
function shoe(a,id,s) {
  // 脚掌抬起时，前端鞋楦随趾骨轻微弯折。
  const foot=p=>between('Foot'+id,'Toe'+id,smooth(22,51,p[2]));
  const ink=0x302039;
  // 鞋楦前宽后窄，鞋跟微微上挑，鞋底留出接地平面。
  function form(t,r,f,dy) {
    const l=cos(t);
    const x=53*s+(32.36+3.42*l)*sp(sin(t),.91)*r;
    const y=dy+f*(7.32*l+2.85+1.91*sin(t)*sin(t));
    return [x,y,5.58+48.1*sp(l,.94)*r];
  }
  const profile=[[.012,0,903.6],[.678,0,903.2],[.926,.023,901.7],[1.014,.078,896.4],[1.024,.18,888.1],
    [1.012,.55,878],[.948,1,865],[.89,1.16,862],[.817,1.31,863],[.765,1.33,867],[.1,1.39,883]];
  // 玛丽珍鞋的鞋口向内翻边，抬脚时也有封闭的鞋底。
  a.surface(42,20,(u,v)=>form(u*TAU,...curve(profile,v)),{reverse:true,
    skin:foot,edge:p=>3.51-.76*smooth(895,901,p[1]),ink,color:(p,n,u,v)=>blend(rgb(0x262044),rgb(0x685e9a),.46+.25*n[1]+.098*n[2]-.092*n[0]+.052*bell(v-.46,.17))});
  a.loft([[896,30.1,44.5,6,53*s],[900.6,32.11,47.03,6,53*s],[904.11,30.76,45,6,53*s],[908.46,22.1,39,6,53*s],[908.61,.1,.1,6,53*s]],
    {skin:foot,exponent:.85,color:paint(0x211932,0x443961)},38,9);
  loopLine(a,t=>form(t,.948,1.14,865.1),2.2,ink,foot,{axis:[0,1,0],steps:46,sides:7});
  loopLine(a,t=>form(t,.974,.1,901.91),1.52,0x22192d,foot,{axis:[0,1,0],steps:46,sides:7});
  const strap=[];
  for(let i=0;i<=16;i++){
    const t=PI*(i/16-.5);
    strap.push([s*(53+26.34*sin(t)),873.64-6.73*cos(t),29+15.41*cos(t),5.12,4.48]);
  }
  a.sweep(strap,{color:0x46416f,edge:2.37,ink,skin:foot,axis:[0,1,0]},15,27);
  a.line(strap.map(([x,y,z])=>[x,y-.22,z+4.51]),1.73,antique,foot,{steps:26,sides:6,axis:[0,1,0]});
  // 鞋带下方露出弧形的白袜，搭带和鞋口之间保留一圈蓝边。
  a.oval([s*53,871.93,48.5],[17.26,4.81,2.41],{skin:foot,color:ivory,edge:1.32,ink},24,12);
  brooch(a,[s*52,868,51],11.85,8.81,foot,2.23);
  a.oval([s*46,884,54.42],[4.75,1.53,1.02],{skin:foot,color:0x9087bf},10,6);
}

// 以双脚为站姿基准，鞋面按足弓位置做轻微内八。
function buildSteps(a){
  // 以足弓为旋转中心设置轻微内八，网格与法线统一变换，双脚仍共用水平支撑面。
  for(const [part,build] of [['Legs',leg],['Shoes',shoe]]){
    a.part(part);
    for(const [id,s] of sides){
      const {p,n}=a.mesh,start=p.length;
      build(a,id,s);
      const k=part==='Shoes'?-.143*s:0;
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

// 封装 motion 部件。
const QW_motion=(()=>{
const {sin,cos,PI,TAU,abs,min,max,hypot,sat,smooth,sub,xyz,paper,U} = QW_atelier;
const {sides} = QW_rig;

// 站姿的角色中心、步幅和座面距地均使用米。一个步行循环内左右各落脚一次。
const walking={seconds:1.08,distance:172*U,steps:2};
const seatLevels={Bench:.4895,Sofa:.599,Floor:0};
const sittingMeshes=['Dress','Embroidery','Hair_Flow'];

// 坐下时褶皱向两边铺开，保留布面厚度和前襟的刺绣，不把裙摆当刚性壳。
function compress(name,[x,y,z],floor) {
  const rel=y-619;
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
  // 对所有相关网格同时写入形态键，保证裙边、刺绣和后发配合。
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
    // 辫梢、耳坠和帽穗有不同摆长。依次延迟相位，并减少坐下时的摆幅。
    if(!breathOnly){
      const power=swayOnly?1.7:walk?1.16:sit?.54:.76;
      const amp=power*(sit&&!hold?go:1),drift=sin(wave-.53)*amp;
      turn('HatRibbon',-.018*drift,0,.032*drift);
      turn('HatDrop',.074*amp*sin(wave-.67),0,.093*amp*sin(wave-1.07));
      // 左肩的辫梢在向胸前回摆时沿弧线抬高，避开紧贴腰带的金珠。
      const lift=.5-.5*sin(wave-.65);
      turn('BraidRoot',-.026*drift-.103*lead-(floor?.111:.028)*go,.011*go+.014*drift,.022*amp*sin(wave-.35)-(floor?.066:.014)*go);
      turn('BraidMid',-.026*amp*sin(wave-.74)-.106*go-.064*amp*lift,0,.033*amp*sin(wave-.9));
      turn('BraidEnd',.017*drift-.138*go-.117*amp*lift,.012*drift,.022*amp*sin(wave-1.26));
      // 坐下时侧辫要翻到膝盖上方，先提起结心，末梢才顺着惯性向外翻。
      turn('BraidBow',.024*drift-(floor?.402:.217)*go,.047*amp*sin(wave-.87),.044*amp*sin(wave-1.04));
      turn('BraidTip',-.035*drift-.247-.12*lift-(floor?.041:-.072)*go,0,.102*amp*sin(wave-1.72)+.217*go+.051);
      // 金珠和流苏有实心截面，落座时绕扣点转到膝上，保持珠形和穗长。
      turn('Pendant',-.062+.017*cos(wave-.28)-(floor?.952:.369)*go,
        floor?-.122*go:0,.036*amp*sin(wave-1.3)-(floor?.189:.07)*go);
      turn('PendantTip',.046*sin(wave-.78)*amp+(floor?1.033:.347)*go,0,.029*amp*sin(wave-1.68));
      for(const [id,s] of sides){
        turn('Earring'+id,-.079*drift,0,.098*amp*sin(wave+.14*s));
        turn('Sash'+id,-.043+.016*cos(wave-.53)-(floor?.868:.513)*go,
          s*(floor?.06:.023)*go,.057*amp*sin(wave-.65+s*.34)+s*(floor?.078:.039)*go);
        turn('SashTip'+id,-.035*amp*sin(wave-.34)+(floor?.162:.224)*go,0,.066*amp*sin(wave-1.27+s*.43));
      }
      // 用三段骨骼传递波动，中间发束稍迟于两侧。
      for(const [id,s] of [...sides,['C',0]]){
        const k=wave+s*.28,hand=s||.82;
        turn('Hair'+id,-.025*amp*cos(k-.43)-.049*lead,.017*amp*sin(k),hand*.016*amp*sin(k));
        turn('HairMid'+id,-.026*amp*cos(k-.77),0,hand*.031*amp*sin(k-.63));
        turn('HairTip'+id,-.037*amp*cos(k-1.15),0,hand*.055*amp*sin(k-.99));
      }
    }
    if(swayOnly)continue;
    // 骨盆在坐下的过程中走平缓弧线。椅面越高，向后轻跃的幅度越大。
    const contact=walk?12-6*sin(phase)*sin(phase):0;
    const crouch=hold||floor?0:11*smooth(0,.105,f)*smooth(.218,.105,f);
    const shift=floor?-165.6*go:(level/U-164.8)*go+(78+.26*level/U)*lead-crouch;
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
      turn('SideLock'+id,.025*sin(wave-.7),0,.023*sin(wave-.24));
      // 肩、肘和腕部略有相位差。坐下时手臂向前收，掌心落在膝上。
      turn('Arm'+id,(walk?s*.29*swing:.026*sin(wave))-(floor?.735:.53)*go-.22*lead,
        -.056*s*go,s*(.017+.025*sin(wave)+.114*go+.118*lead));
      turn('Elbow'+id,-.034-(walk?.076*(1+s*swing):.015*b)-(floor?.54:.47)*go,0,-s*.103*go);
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
    ['Idle',6.4,'idle'],['Blink',.65,'blink'],['Breathe',3.2,'breath'],['BraidSway',3.6,'sway'],['Walk',walking.seconds,'walk'],
    ['SitBench',1.48,'seat',seatLevels.Bench],['BenchIdle',3.2,'seatHold',seatLevels.Bench],
    ['SitSofa',1.58,'seat',seatLevels.Sofa],['SofaIdle',3.2,'seatHold',seatLevels.Sofa],
    ['SitFloor',1.32,'floor'],['FloorIdle',3.2,'floorHold']
  ];
  model.animations=clips.map(args=>clip(T,model,...args));
  model.userData={unit:'m',height:1.25,forward:'+Z',up:'+Y',pivot:'feet',walking,seatLevels,seatTravel:426*U};
}

return {buildMotion,seatLevels,walking};
})();

// 封装 qwen 部件。
const QW_qwen=(()=>{
const {Atelier,FLOOR,smooth,U} = QW_atelier;
const {buildHair} = QW_hair;
const {buildHeadwear} = QW_crown;
const {buildOutfit} = QW_outfit;
const {buildSteps} = QW_steps;
const {buildMotion} = QW_motion;
const {setSkinTone} = QW_skin;
const {rig} = QW_rig;
const {buildFace,addBlink} = QW_face;

// 对齐同系列成品的眼线、下巴与帽顶高度。原坐标仍用于编辑发束和眼睑的三维曲率。
function matchSeries(a) {
  for(const m of a.pieces){
    const face=m.name==='Face',eyes=m.name==='Eyes';
    const main=face||eyes||['Hair_Crown','Hair_Locks','Beret_Crown','Hat_Crest','Hat_Ribbon','Ears','Earrings'].includes(m.name);
    const scalp=m.name==='Hair_Flow'||m.name==='Braid';
    if(!main&&!scalp)continue;
    for(let i=0;i<m.p.length;i+=3){
      const y=FLOOR-m.p[i+1]/U;
      // 只调整眼睛外轮廓，下眼睑略微放宽；深度仍贴着脸。
      if(eyes){
        const x=m.p[i]/U,k=smooth(318,355,y)*smooth(128,116,Math.abs(x));
        const dx=.048*(x-Math.sign(x)*78)*k;
        m.p[i]+=dx*U;
        m.p[i+2]-=.426*dx*Math.sign(x)*U;
      }
      const lift=6.83-3.17*smooth(174,325,y)+4.46*smooth(325,461,y);
      m.p[i+1]-=U*lift*(scalp?smooth(530,338,y):1);
    }
  }
}

// 宿主传入自己的 Three.js 实例，角色不创建窗口、计时器或渲染器。
function createQwenGirl(T,options={}) {
  const detail=options.detail??1;
  if(!Number.isFinite(detail)||detail<.42||detail>1.5)throw RangeError('模型精度范围为 0.42 至 1.5');
  const a=new Atelier(T,detail);
  rig(a);
  buildFace(a);
  buildHair(a);
  buildHeadwear(a);
  matchSeries(a);
  buildOutfit(a);
  buildSteps(a);
  const model=a.finish(options.ambient!==false);
  addBlink(T,model);
  buildMotion(T,model);
  setSkinTone(model,options.skinTone);
  return model;
}

return {createQwenGirl};
})();

// 封装 controller 部件。
const QW_controller=(()=>{
const {createQwenGirl} = QW_qwen;
const {setSkinTone} = QW_skin;
const {walking,seatLevels} = QW_motion;

// 每个行为可以由多个标准剪辑组成，落座结束后只循环保持姿态的部分。
const actions={
  Stand:[],Idle:['Idle'],Walk:['Walk'],Bench:['SitBench','BenchIdle'],
  Sofa:['SitSofa','SofaIdle'],Floor:['SitFloor','FloorIdle'],
  Blink:['Blink'],Breathe:['Breathe'],BraidSway:['BraidSway']
};

// 给 Three.js 场景复用的控制器。时间只由宿主传入，隐藏或暂停时不消耗帧。
function createActor(T,{detail=.52,model=null,height=1.25,skinTone=null}={}) {
  model??=createQwenGirl(T,{detail});
  if(skinTone)setSkinTone(model,skinTone);
  const container=new T.Group();container.name='QwenGirlActor';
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
export const {createActor,actions}=QW_controller;
export const {walking,seatLevels}=QW_motion;
export const {skinPalette,setSkinTone}=QW_skin;
export const {createQwenGirl}=QW_qwen;
