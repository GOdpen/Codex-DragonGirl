// 白裙龙娘 · 小屋用独立模块。由 source/build-room.mjs 按依赖顺序生成。

// 封装 shade 部件。
const DG_shade=(()=>{
// 只在创建网格时计算柔和的接触阴影。导出 GLB 后仍保留衣领、发束与皮肤之间的明暗关系。
const W=151,H=195,D=137,STEP=5;
const origin=[72,6,73],ratio=700/STEP;
const skip=new Set(['Eyes','Embroidery','Amethyst']);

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
    const factor=({Face:.44,Hair_Crown:.27,Hair_Flow:.61,Temple_Knot:.239,Pendant:.17,Shoes:.421,DragonTail:.49})[piece.name]??.49;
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
const DG_skin=(()=>{
// 色卡是面部基准色。耳廓、腮红、眉色、手与腿各自保留原有的明暗差和线稿。
const skinPalette=[
  {name:'原画',hex:'#fce4da'},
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
    this.T=T;this.detail=detail;this.root=new T.Group();this.root.name='DragonGirl';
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
  // 在三维曲线路径上放样，用双半径控制长发、手臂、龙角和鞋带的厚度。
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
const DG_rig=(()=>{
const { TAU, sin,cos} = DG_atelier;

// 龙尾静止时斜向自身右方。前视和背视的左右方向应当相反。
const tailRoute=[
  [0,643,-44,1.5,1.5],[-4,699,-113,48,46],[-24,743,-134,48,46],
  [-67,786,-155,44,42],[-125,827,-183,35.2,34.2],[-184,852,-215,24,23],
  [-232,862,-249,13.8,13.6],[-273,855,-277,6.3,5.8],[-304,828,-300,.12,.13]
];

// 两侧的骨骼名遵循角色本人的左右方向。
// 站立时双脚轴线偏向画面右侧，鞋尖稍微朝内，脚掌与踝关节共享位移。
const legAxis=s=>s<0?4.3:7.1;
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
  a.joint('Sprout','Head',[0,122,16]);
  a.joint('Fringe','Head',[5,168,117]);
  a.joint('Earring','Head',[169,300,84]);
  a.joint('Tassel','Earring',[175,346,72]);
  // 裙摆四周各有独立控制点，保证坐姿时能避开膝盖和凳面。
  for(let i=0;i<12;i++){
    const t=i*TAU/12;
    a.joint('Skirt'+i,'Pelvis',[59*sin(t),622,54*cos(t)]);
  }
  a.joint('Ribbon','Skirt1',[41,619,55]);
  // 将长发与肩膀分开，避免抬手时把头发拉向手腕。
  for(const [id,s] of sides) {
    a.joint('SideLock'+id,'Head',[s*138,281,70]);
    a.joint('Hair'+id,'Head',[s*136,402,-70]);
    a.joint('HairMid'+id,'Hair'+id,[s*147,523,-99]);
    a.joint('HairTip'+id,'HairMid'+id,[s*174,652,-111]);
    a.joint('Ear'+id,'Head',[s*181,352,-34]);
    a.joint('Arm'+id,'Chest',[s*70,529,0]);
    a.joint('Elbow'+id,'Arm'+id,[s*106,601,-2]);
    a.joint('Hand'+id,'Elbow'+id,[s*139,666,1]);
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

// 封装 face 部件。
const DG_face=(()=>{
const {sin,cos,PI,TAU,abs,max,min,sqrt,pow,blend,rgb,bell,section,mix,smooth,curve,sub,xyz,paper} = DG_atelier;
const {sides} = DG_rig;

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
  let c=blend(rgb(0xfce4da),rgb(0xf2d5ce),rim);
  c=blend(c,rgb(0xf4cabb),.095*bell(y-296,28));
  const blush=x<0?bell(x+113,42)*bell(y-411,27):bell(x-115,43)*bell(y-399,26);
  c=blend(c,rgb(0xfb9e94),.348*blush);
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
    iris(1,1,0,(p,n,u,v)=>blend(rgb(0x63506f),rgb(0x36283f),.84*smooth(.928,1,v)),2.38);
    // 虹膜上缘保留雾紫，眼底透出一点暖色，颜色不会随镜头变化。
    iris(.825,.827,.15,([x,y],n,u,v)=>{
      const l=abs(x)-cx,h=y-cy-.16*l;
      const base=blend(rgb(0x71558d),rgb(0xac8abf),.069+.862*smooth(-29,30,h));
      return blend(base,rgb(0x64497b),.094*smooth(.68,1,v)+.071*bell(l-24,18));
    },3.86);
    // 高光相对于瞳心有明显偏移，彩色反光落在虹膜下部。
    const warm=(p,n,u,v)=>blend(rgb(0xfffdf8),rgb(0xefe5ed),.28+.45*v);
    const pale=(p,n,u,v)=>blend(rgb(0xf2dced),rgb(0xdbc8e3),.29+.44*v);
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

// 封装 crown 部件。
const DG_crown=(()=>{
const {sin,cos,PI,TAU,abs,max,pow,blend,rgb,bell,sat,paint,smooth,curve,add,sub,mul,frame} = DG_atelier;
const {sides} = DG_rig;

// 耳廓真正向后伸出，内侧向前收成浅浅的耳窝。
function pointedEar(a,id,s) {
  const nodes=[[154,364,-12,21,13],[182,369,-1,29,16],[212,373,-43,30,17],
    [244,366,-108,18,11],[258,363,-132,10,6],[264,362,-143,5,3],[266,362,-147,.1,.12]];
  // 用切线与前后横截面定位耳廓，尖端保持完整。
  function point(t,f) {
    const [x,y,z,r,d]=curve(nodes,f);
    const h=sin(t),j=cos(t);
    const cavity=smooth(0,.2,f)*smooth(.86,.46,f)*pow(max(0,j),3);
    const reach=(s<0?.071:-.153)*(x-154);
    return [s*(x+d*j*.84-7*cavity+reach),y+h*r+(s<0?1.52:0),z+d*j*.71-6*cavity];
  }
  a.surface(28,26,(u,v)=>point(u*TAU,v),{reverse:s>0,tone:1,edge:(p,n,u,v)=>3.78*(1-.66*smooth(.847,1,v)),ink:0x442f39,skin:'Ear'+id,
    color:([x,y,z],n,u,v)=>blend(rgb(0xffe5d9),rgb(0xf5b6ad),smooth(.32,1,cos(TAU*u))*.86+.16*(1-n[1]))});
  // 暖色的内耳折线在末梢收细。
  const pts=[];
  for(let i=0;i<=14;i++){
    const f=i/14,p=point(-.052-.24*sin(f*PI),.212+f*.59);
    pts.push([p[0]+s*1,p[1]-3,p[2]+2,1.7*sin(PI*f)+.51]);
  }
  a.line(pts,1.55,0xa56462,'Ear'+id,{steps:20});
}

// 左右龙角的截面均从角根向角尖采样。每站包含原画中外缘和内缘的落点、横截面深度及前后半径。
// 把内外轮廓分别定形，既保留角节的起伏，也让角尖在俯视时自然回勾。
const hornLeft=[
  [183,245,249,175,-32,34],[159,219,227,154,-62,43],
  [142,197,217,144,-86,42],[141,174,202,134,-110,41],
  [129,151,194,123,-129,37],[132,133,191,112,-140,32],
  [140,119,190,101,-143,27],[145,103,195,91,-141,24],
  [162,84,204,80,-138,19],[182,70,217,74,-129,13.1],
  [206,63.4,225,71,-115,8.5],[224,65,231,70,-97,4],[234.8,69.25,235,69.55,-81,.17]
];
const hornRight=[
  [477,246,409,175,-31,36],[501,216,434,153,-58,43],
  [517,198,446,142,-81,45],[520,173,464,130,-108,39],
  [533.4,147,474,117,-126,35],[530,132,474,112,-139,31],
  [524,116,474,103,-143,27],[521,103,471,94,-142,23],
  [507,88,463,81,-139,18],[488,74,451,74,-129,14],
  [464,64,439,70,-113,9],[441,64,430,72,-96,4.3],[425,71.8,425.23,72.03,-82,.17]
];

// 各鳞面独立受光，边缘具有连续的实体内衬和反向墨线。
function sculptHorn(a,id,s) {
  const nodes=s<0?hornLeft:hornRight;
  const stations=new Map();
  // 倾斜截面以相邻弧线连成水平方向的曲率，正面、背面和侧面共用同一组点。
  function station(k){
    if(stations.has(k))return stations.get(k);
    const [x1,y1,x2,y2,z,d]=curve(nodes,k);
    const center=[(x1+x2)/2-350,(y1+y2)/2,z];
    const size=Math.hypot(x2-x1,y2-y1)*.5;
    const w=[s*(x1-x2)*.5,s*(y1-y2)*.5,4*s*sin(PI*k)];
    const result={center,w,size,d};stations.set(k,result);return result;
  }
  // 鳞片所在的环线随弯度有少量错位，让高光在转折处变向。
  function horn(u,k,lift=0){
    const {center,w,size,d}=station(k);
    const t=TAU*(u+.062*sin(PI*1.6*k-.4)+.019*cos(17*k)+.036*s);
    const l=(lift+.61*cos(5*t+6*k)+.59*sin(11*PI*k))*smooth(1,.83,k);
    return add(add(center,mul(w,sin(t)*(1+l/max(.1,size)))),[0,0,max(.11,d+l)*cos(t)]);
  }
  a.surface(40,52,(u,v)=>horn(u,v,-.88),{
    color:0xb19dbb,reverse:true,edge:(p,n,u,v)=>5.55*(1-.756*smooth(.855,1,v)),ink:0x38283b});
  // 菱形向边缘逐渐变窄，分缝处降低表面、减弱亮度，象牙色主片间穿插灰紫小片。
  const rows=12,cols=8;
  for(let row=0;row<=rows;row++)for(let j=0;j<cols;j++){
    // 交错排列的相邻鳞片在四条边上的采样位置一致。
    function coords(u,v){
      const along=row+u+v-1;
      const k=(along<1?.5*(along+1):along>rows-1?.5*(rows-1+along):along)/rows;
      return [(j+.5*(row%2)+.5*(u-v))/cols,sat(k)];
    }
    const index=(j*11+row*3+(s>0?1:0))%7;
    const violet=(row%2===0&&row>1&&row<10&&index!==5)||(row===5&&j%4===2);
    const shadow=rgb(violet?0xa390b6:0xb39eba),light=rgb(violet?0xe8dced:0xf9f2ef);
    a.surface(5,5,(u,v)=>{
      const [theta,k]=coords(u,v);
      return horn(theta,k,(.3+1.71*sin(u*PI)*sin(v*PI))*smooth(1,.79,k));
    },{wrap:false,reverse:true,color:(p,n,u,v)=>{
      const [theta,k]=coords(u,v),{center:c,d}=station(k);
      const key=.66-.103*(p[0]-c[0])/max(d,1)-.124*(p[1]-c[1])/max(d,1)+.131*(p[2]-c[2])/max(d,1);
      const tilt=.109*(v-u)+.048*sin(22*theta)+.077*(1-v)*sin(u*PI);
      const rim=pow(max(abs(2*u-1),abs(2*v-1)),7);
      const cut=.072*(1-sin(u*PI)*sin(v*PI))+.209*rim-.063*smooth(.68,1,k);
      return blend(shadow,light,key+tilt-cut+.097*k-(violet?.119:0)-.032*(index-3));
    }});
  }
}

// 发结的局部平面同时朝前和朝外。流苏、珠串和绳股有各自的厚度。
function hairpin(a) {
  const center=[146.5,265,98.5],right=[.796,0,-.6053],normal=[.6053,0,.796];
  // 将盘结局部坐标映射到左鬓的斜切平面。
  function place(x,y,h) {return add(center,add(mul(right,1.241*x),[normal[0]*h,.947*y,normal[2]*h+6.78*sat((-x-13)/26)]));}
  a.part('Temple_Knot');
  // 暖白绳芯与暖灰侧面之间只保留一档浅阴影，减轻绳股交叠时的重影。
  const cotton=paint(0xbda5a6,0xfffbf6,.142);
  const ivory=(p,n)=>blend(cotton(p,n),rgb(0xf2e5dd),.46);
  // 发托伸入发束，避免盘花浮在头发外侧。
  a.oval([131,266,78],[34,30,36],{color:paint(0x937e92,0xede1dd)},22,15);
  // 五瓣盘结由独立绳股编成。用局部截面区分暗色绳边和中间的高光。
  for(let i=0;i<5;i++){
    const q=i*TAU/5-.21;
    const cp=[[-17,2,3],[-16,-10,4],[-16,-21,7],[-12,-31,9],[-4,-36,11],
      [6,-36,12],[14,-30,13],[16,-21,13],[13,-13,13],[5,-6,11],[-7,-2,8],[-17,3,5]];
    const p=cp.map(([x,y,h])=>[...place(x*cos(q)-y*sin(q),x*sin(q)+y*cos(q),h),7.58]);
    a.sweep(p,{axis:normal,color:(p,n,u,v)=>{
      const k=abs(cos(u*TAU));
      return blend(rgb(0x49303b),ivory(p,n),smooth(.24,.45,k));
    },edge:3.93,ink:0x48343c},16,32);
  }
  // 盘长结中间的两条绳股一上一下穿过，沿实际编织方向压出暖灰色窄边。
  for(const s of [1,-1]) {
    const line=[[-22,17,6],[-16,12,14],[-10,7,18],[0,0,18],[10,-7,18],[16,-12,12],[22,-16,7]];
    const path=line.map(([x,y,h])=>[...place(s*x,y,h+(s<0?10:0)*bell(x,12)),6.58]);
    a.sweep(path,{axis:normal,color:ivory,edge:2.16,ink:0x806172},16,25);
  }
  a.part('Pendant','Earring');
  a.line([[165,289,92],[170,300,83],[174,320,79],[176,344,72],[177,356,69]],3.1,0x49333e,'Earring');
  // 圆珠逐渐增大，最后一颗连接扇形丝穗。
  for(const [x,y,z,r] of [[169,300,84,8],[173,320,79,10.64],[175,344,72,11.36]]){
    a.oval([x,y,z],[r,r,r],{color:ivory,edge:4.12,ink:0x45313e},17,13);
    // 珠面的斜上方留一粒柔光，在正视与侧视时都能看见。
    a.oval([x+r*.4,y-r*.4,z+r*.82],[r*.33,r*.31,r*.22],{color:0xfffefd},12,8);
  }
  a.loft([[352,5,4,71,176],[361,10,9,70,177],[381,14,11,69,178],[408,17,14,72,179],
    [417,17.7,13.8,73,179],[419,12,10.5,73,179],[419.5,.1,.1,73,179]],
    {skin:'Tassel',edge:4.05,ink:0x43323f,warp:(p,t,v)=>[p[0]+.7*cos(t*8),p[1]+1.18*cos(8*t)*v*v,p[2]+.7*sin(8*t)],
     color:(p,n,u,v)=>blend(rgb(0xb7a0ab),rgb(0xfffaf0),.734+.134*n[2]+.097*sin(u*TAU*8)-.116*v)},28,12);
  for(let j=-1;j<=1;j+=2){
    a.line([[177+j*3,361,79,.3],[178+j*4,381,80,1.12],[179+j*7,408,85,1.3],[179+j*8,417,86,.3]],1,0xb19ca8,'Tassel');
  }
}

// 部件的名称在 GLB 和小屋加载接口中保持一致。
function buildHeadwear(a) {
  a.part('Horns');
  for(const [id,s] of sides)sculptHorn(a,id,s);
  a.part('Ears');
  for(const [id,s] of sides)pointedEar(a,id,s);
  hairpin(a);
}

return {buildHeadwear};
})();

// 封装 hair 部件。
const DG_hair=(()=>{
const {TAU,PI,abs,sin,cos,min,max,pow,mix,blend,rgb,section,curve,smooth,bell,paint,between,along,add,unit,sub,mul,cross} = DG_atelier;
const {sides} = DG_rig;
const {faceDepth} = DG_face;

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
  return blend(rgb(0x9788af),rgb(0xfff8f6),t);
}
// 后脑勺和下层披发在重合区域共用一组明暗。避免转到背面时出现一条水平接缝。
function backTint(p,n,offset){
  const [x,y,z]=p;
  const fade=smooth(-42,-101,z)*smooth(247,323,y)*smooth(555,435,y);
  const color=pearl(p,n,offset);
  const weight=.72-.235*smooth(301,563,y)-.177*pow(abs(x)/201,2)+.024*sin(x*.032);
  return blend(color,blend(rgb(0x927da6),rgb(0xfaf5f3),weight),fade);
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
  // 盘花和珠链下方的发冠稍稍凹入，随头摆动时给描边留出深度。
  const underPin=12.4*smooth(144,163,x)*bell(y-319,43)*smooth(.035,.34,h);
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

// 依据实际发冠外表面定位分线和碎光。发缝两侧弧线各有起伏，根部在呆毛下方会合。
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
  },{wrap:false,reverse:s<0,color:(p,n,u,v)=>blend(rgb(0x9886a4),rgb(0xe3d9e4),.136+.55*v+.28*u)});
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
      col=blend(col,rgb(0x756586),smooth(-.1,.86,cos(k))*low);
    }
    if(fly&&cos(k)>0)col=blend(col,rgb(s<0?0xdacde2:0xc4b3d4),.48*cos(k));
    if(kind==='front'){
      const core=s<0?.647:.52;
      const shade=core+.195*across+.032*n[1]+.039*cos(k*3+8*v)-.155*bell(p[1]-456,52);
      col=blend(col,blend(rgb(0x8e7aa8),rgb(0xfff6fe),shade),.88*smooth(-.38,.04,cos(k)));
    }
    return col;
  }
  a.surface(cols,rows,point,{color,skin:p=>hairWeights(id,p[1]+(fly?25:0)),
    edge:(p,n,u,v)=>(fly?4.04:4.45)*smooth(fly?.015:.153,fly?.16:.386,v)*smooth(1,.959,v),
    ink:fly?0x413345:0x3e3147,reverse:s<0});
  if(main){
    hairLine(a,point,id,s,[[.432],[.411],[.426],[.47],[.43]],.19,.888,1.92,0xa697bb);
    hairLine(a,point,id,s,[[.46],[.432],[.432],[.411],[.451]],.40,.834,3.64,0xe0d4e8);
    hairLine(a,point,id,s,[[.152],[.116],[.11],[.153],[.122]],.394,.96,1.98,0x887597);
  }else if(kind==='rear'){
    hairLine(a,point,id,s,[[.617],[.592],[.573],[.549],[.607]],.282,.929,2.61,0x9986ad);
    hairLine(a,point,id,s,[[.423],[.427],[.488],[.443],[.474]],.28,.916,2.01,0x9481a9);
    hairLine(a,point,id,s,[[.514],[.503],[.525],[.484],[.536]],.418,.833,3.03,0xe2d6ec);
  }else if(kind==='front'){
    hairLine(a,point,id,s,[[-.215],[-.214],[-.222],[-.22],[-.22]],.115,.841,2.75,0x493957);
    hairLine(a,point,id,s,[[.16],[.207],[.163],[.182]],.143,.664,1.77,0x907e9c);
    hairLine(a,point,id,s,[[.145],[.124],[.139],[.108]],.276,.602,5.24,0xede2f0);
    // 宽亮面从肩部沿波峰向下走，到发尾前自然渐消。
    if(s<0)a.surface(9,33,(u,v)=>{
      const t=.118+.51*v,center=.047+.034*sin(PI*2.5*v);
      const w=.076*pow(max(.0004,sin(PI*v)),.89);
      return point(center+(u-.5)*w*2,t,1.1);
    },{wrap:false,reverse:true,skin:p=>hairWeights(id,p[1]),color:(p,n,u,v)=>blend(rgb(0xd0c0da),rgb(0xeee5f0),.76+.149*sin(PI*u)-.42*v)});
    hairLine(a,point,id,s,[[-.036],[-.078],[-.052],[-.103]],.401,.753,3.06,0xac98be);
  }else if(kind==='side'){
    hairLine(a,point,id,s,[[.232],[.25],[.283],[.233]],.165,.898,1.92,0x9982ac);
    hairLine(a,point,id,s,[[.345],[.32],[.353],[.314]],.31,.84,2.5,0xe4ddef);
  }
}

// 每侧六组有体积的分层发束。每行依次是中心横轴、高度、深度和截面宽度向量、厚度。
function backHair(a,id,s) {
  // 底层在头顶下方合拢，顺着背部分成两片，在尾巴两侧朝外翻卷。
  strand(a,id,s,[
    [72,262,-88,36,0,12,42],[81,340,-94,97,0,52,87],
    [88,399,-107,111,0,52,105],[96,445,-112,108,-2,43,108],
    [104,501,-129,98,-10,39,101],[117,553,-153,91,-21,35,94],
    [144,603,-164,83,-31,33,87],[169,649,-160,71,-16,27,70],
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
    [151,511,4,36,-4,4,43],[159,553,-9,37,-19,4,42],[185,599,-27,41,-24,0,38],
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
    [184,491,-145,32,-8,-3,54],[194,548,-175,30,-12,-11,62],
    [221,605,-196,27,-10,-6,62],[232,651,-179,21,4,7,49],
    [216,687,-141,17,11,10,37],[197,710,-110,10,4,2,24],
    [203,738,-87,6,-6,3,12],[223,748,-74,.12,-.21,0,.11]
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
    [179,399,-52,13,0,2,18],[205,440,-75,21,2,4,29],[208,491,-98,27,-3,7,38],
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
    const basic=s<0?cheekShape:lockShape(points,s),long=type==='shoulder';
    // 颧骨处留出连贯的圆弧，右侧的发束则顺着珠链内收，给流苏留够摆动空间。
    function shape(u,v,lift){
      const p=basic(u,v,lift);
      if(s>0&&!long){
        p[2]-=51*smooth(132,174,p[0])*bell(p[1]-373,93)+16.7*smooth(144,160,p[0])*bell(p[1]-394,56);
        if(type==='cheek'){
          p[0]+=6.72*bell(p[1]-399,18);
          // 脸颊在耳边鼓起。给这段短卷留足厚度，避免低精度的三角面切到皮肤。
          p[2]+=12.8*bell(p[0]-152,8.46)*bell(p[1]-369,30);
        }
      }
      return p;
    }
    // 时序和动作权重与上一层相连，避免发片从发根脱开。
    const skin=p=>long?between('SideLock'+id,'Hair'+id,smooth(433,557,p[1])):between('Head','SideLock'+id,smooth(325,445,p[1]));
    // 内侧出现柔和的灰紫色暗部，在发丝隆起处留一条细窄的淡色亮面。
    function color(p,n,u,v){
      const angle=u*TAU;
      const k=(long?.21:s<0?.177:.205)+.072*bell(sin(angle)+.23-.11*cos(5*v),.48)-.023*bell(p[1]-420,78);
      const lit=pearl(p,n,k-.043*bell(sin(angle)-.72,.265));
      // 额侧的发面共享一层柔和的珍珠白，弱化小体积上过于集中的高光。
      const tone=blend(rgb(0xc2b2cc),rgb(0xf5eff3),.719+.096*sin(angle*2)-.142*smooth(345,542,p[1]));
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
      stroke([[.228],[.226],[.248],[.249]],.618,.99,2.58,0x4c364c);
    }else if(long){
      stroke([[-.072],[-.054],[-.133],[-.088]],.212,.91,1.72,0xa38eb2);
      stroke([[.081],[.045],[.016]],.321,.782,2.1,0xede4f2);
      stroke([[-.226],[-.222],[-.211],[-.229]],.257,.975,2.04,0x49364d);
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
  // 包过精灵耳前方的蓬松大绺，宽度在颊侧最大。
  const roots=[[82,184,51,5,-3,1,6],[126,231,50,25,-14,2,35]];
  const wing=[[150,286,42,35,-10,-6,42],[154,344,17,34,-1,-12,54],[157,393,32,34,9,-9,52],
    [145,427,56,32,19,-5,43],[129,444,68,14,14,-8,23],[106,450,86,-.03,.1,-.02,.2]];
  lock([...roots,...wing],'temple',s<0?92:61);
  // 原画两侧并非镜像。一侧翘向脸颊，另一侧提前收笔让出腮红。
  const fringeTips=[[142,269,43,1,0,0,1],[148,296,60,13,-6,1,18],
    [153,337,67,29,0,0,30],[154,368,62,30,2,-1,32],[148,400,74,21,13,-4,26],
    [115,421.3,96,13,9,-5,14],[96,421,123,-.09,.19,0,.37]];
  if(s>0)lock(fringeTips,'cheek',42);
  // 耳后长发在肩头收成一枚小弯钩。
  if(s>0)lock([[163,343,-7,7,0,1,9],[158,399,4,34,16,0,35],[147,450,17,31,13,0,36],
    [132,481,31,30,10,-3,32],[118,518,37,23,6,1,25],[117,543,38,17,-7,3,18],
    [126,557,38,10,-10,1,12],[143,558,32,4,-7,0,6],[155,548,28,-.11,-.24,-.2,.1]],'shoulder',52);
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
  // 发冠两侧靠近角根的位置做成窄扁滚边，正面能看清角和发的分层，侧面随头颅弧度收窄。
  for(const s of [-1,1]){
    const outline=[];
    for(let i=0;i<=40;i++){
      const t=i/40,y=mix(125,s<0?231:244,t);
      const [,r,f,back,small]=section(volume,y);
      outline.push([s*((s<0?r:small)+1.33),y,(f+back)*.5+1,3.31*pow(sin(t*PI),.235)+.055,.205]);
    }
    a.sweep(outline,{color:0x423449},11,44);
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
  for (const [id,s] of sides) sideHair(a,id,s);
  a.sweep([[-125,179,-12,1,2],[-161,214,-10,17,24],[-193,245,-11,17,29],[-218,272,-11,13.28,21],
     [-235,302,-12,7.2,13],[-233,328,-13,5,8],[-217,341,-14,.1,.4]],
    {color:(p,n,u,v)=>blend(rgb(0xb8a7c3),rgb(0xfaf4f4),.75+.082*n[2]+.058*n[1]-.15*v),
      edge:(p,n,u,v)=>4.06*smooth(.18,.48,v),ink:0x402d42},21,40);
  a.part('Ahoge','Sprout');
  a.sweep([[-6,128,16,3.5],[-5,104,11,6],[-14,77,-4,10.2],[-39,51,-34,10.1],
    [-74,37,-70,6.94],[-106,39,-102,4.11],[-126,49,-124,.17]],
    {color:paint(0xb4a6c0,0xfffaf3,.08),edge:(p,n,u,v)=>3.98*smooth(.05,.18,v)*smooth(1,.947,v),axis:[0,0,1]},21,42);
}

return {buildHair};
})();

// 封装 outfit 部件。
const DG_outfit=(()=>{
const {sin,cos,TAU,PI,max,pow,blend,rgb,curve,sqrt,bell,smooth,mix,paint,between,U} = DG_atelier;
const {sides} = DG_rig;

// 统一处理暖白缎面、棉布阴影和深色轮廓。
const ink=0x463539,skinShade=paint(0xf1bcb0,0xffeee5,.122);
const satin=paint(0xbca7aa,0xfffbf4,.122);
const skinLine=0x5b3a3b;
const trim=0xa78ab8;

// 躯干按身高渐变分配三段骨骼的权重。
function trunk(p){
  const y=p[1];
  return y<569?between('Chest','Spine',smooth(536,569,y)):between('Spine','Pelvis',smooth(569,613,y));
}

// 交叉领、立体胸襟、袖口和腰身。
function upper(a) {
  a.part('Bodice','Chest');
  a.loft([[424,19,17,-1],[462,21,18,-24],[482,22,19,-18],[495,32,27,-4],[508,63,36],
    [529,70,42],[547,59,43,2],[554,26,27]],{skin:p=>between('Neck','Chest',smooth(455,506,p[1])),
      color:(p,n)=>blend(skinShade(p,n),rgb(0xb86556),.599*bell(p[1]-479,17)),tone:1,ink:skinLine,edge:3.38},34,16);
  a.loft([[486,28,30,-1],[497,45,35,3],[518,55,52,7],[546,62,66,11],[561,62.4,69,12],
    [590,57.6,57,6],[617,59,56,2],[648,72,69],[674,5,5]],
    {color:(p,n,u)=>blend(rgb(0xb89eaa),rgb(0xfff9ee),.602+.193*n[2]+.185*n[1]-.11*n[0]+.023*cos(u*TAU*14)),
    warp:(p,t,v)=>[p[0],p[1],p[2]+1.31*sin(t*17)*bell(p[1]-559,34)],skin:trunk,edge:3.63,ink},44,28);
  // 领口在交叉处略有前后层次。
  for(const s of [1,-1]){
    const path=[[39,482,3,1,1],[34,489,25,9,4],[18,496,43,8.7,4],
      [0,506,57.5,8,5],[-22,519,61,8,5],[-45,535,53,7,4],[-59,549,32,5,4],[-62,557,15,.1,.2]];
    const pts=path.map(([x,y,z,w,h])=>[s*x,y,z+(s>0?0:3),w,h]);
    a.sweep(pts,{skin:'Chest',color:satin,edge:2.55,ink:0x654e4a},12,28);
    // 领片由两层布叠起。翻折处压一条窄线，到交叉点逐渐收笔。
    const collar=[[36,485,27,.45],[27,491,41,1.23],[16,497,48,1.32],[7,501,57,1],[0,506,63,.35]];
    a.line(collar.map(([x,y,z,r])=>[s*x,y,z+(s>0?0:3),r]),1.2,0x977b7b,'Chest',{steps:16,sides:7});
    // 从领后延伸到肩部的两条细肩带，压住肩头的轮廓线。
    const tape=[[51,505,27,5],[53,514,33,6.9],[53.8,527,36,6.1],[54,537,41,5]];
    a.sweep(tape.map(([x,y,z,r])=>[s*x,y,z,r,2.9]),{skin:'Chest',color:satin},12,17);
    a.line([[54*s,500,29,.66],[57*s,508,35.5,1.53],[57.8*s,522,41.2,1.78],[58*s,539,43,1.12]],1.38,0x6f524f,'Chest',{steps:21});
    // 在交叉领上沿压出连续的缝线，经过胸针时藏在镶托后。
    const fold=[[39,488,28,.32],[34,496,36,1.23],[20,505,47,1.38],[5,514,59,1.83],
      [-9,517,67,1.72],[-23,525,68,1.41],[-44,539,60,1.17],[-57,552,39,.51]];
    a.line(fold.map(([x,y,z,r])=>[x*s,y,z,r]),1.32,0x9f8983,'Chest',{steps:35});
    const upperEdge=[[39,481,29,.44],[26,484,43,1.39],[10,492,54,1.22],[-3,502,62,1.7],
      [-25,514,66,1.57],[-48,529,55,1.71],[-59,542,42,1.83],[-61,552,29,1.66],[-61,562,26,1.53],
      [-58.5,579,24,1.73],[-56,592,23,.72]];
    a.line(upperEdge.map(([x,y,z,r])=>[x*s,y,z+(s>0?1:3),r]),1.66,0x523d3f,trunk,{steps:52});
    // 纵褶和三颗小扣压在布面上。
    for (const x of [9.6,30.5]) {
      const w=x===9.6;
      a.line([[s*x*.96,528+(w?0:5),w?69:59,.66],[s*x,551,w?80.8:72,1.41],
        [s*x,570,w?81:72,1.46],[s*x*.89,596,w?61:54,1.06]],1.1,0xc2adad,trunk);
    }
  }
  for(const [y,z] of [[551,81.5],[569,81.4],[584,70]])a.oval([0,y,z],[2.73,2.85,2.2],{skin:trunk,color:paint(0x9372ad,0xbd9ec8),edge:.32},10,7);
  a.loft([[591,53,54,8],[593,59.8,60,6],[598,60.9,61,5],[613,62,63,4],[620,63.2,66,3],
    [623,62,63,3],[625,47,45,1]],{color:satin,skin:trunk,edge:3,ink},44,12);
  // 细滚边把腰带与裙身区分开。
  for(const [y,r,z] of [[592.7,60.6,7],[620.6,63.5,5]]){
    const ring=[];
    for(let i=0;i<44;i++){
      const t=TAU*i/44;
      ring.push([r*sin(t),y+2*cos(t),z+r*cos(t)]);
    }
    a.line(ring,2.08,0x543c3c,trunk,{loop:true,steps:55,sides:6,axis:[0,1,0]});
  }
  // 菱形胸针使用多个真实棱面，留出金色镶边和一线反光。
  a.part('Amethyst','Chest');
  // 镶托的内端没入领口，外端包住紫晶。在侧视时托座和布面之间没有空隙。
  a.surface(4/a.detail,9,(u,v)=>{
    const [z,r]=curve([[47,9],[58,15],[65,17],[70,18.2],[72,15.9]],v);
    const t=TAU*u;
    return [r*sin(t),517-1.11*r*cos(t),z];
  },{color:(p,n,u,v)=>blend(rgb(0x432c3b),rgb(0x744747),.34+.22*n[1]-.19*n[0]),edge:1.24,ink:0x372434});
  for(const [r,f,z,col] of [[18.55,4,70,0x39273a],[15.35,3,74,0xe6c493],[12.4,7.3,77,0x795290]]) {
    a.surface(4/a.detail,6,(u,v)=>{
      // 两端在镶托与宝石内部留微小截面，避免顶点重合产生零面积三角形。
      const k=.003+.997*sin(PI*v),t=u*TAU;
      return [r*k*sin(t),517-r*1.12*k*cos(t),z+f*cos(PI*v)];
    },{reverse:true,color:r<14?(p,n,u,v)=>blend(rgb(0x4c3266),rgb(0xc499de),.04+.8*v+.17*n[1]+.1*sin(u*TAU)):col});
  }
  // 紫水晶的切角使用独立三角面，亮边不跨越镶座。
  const gems=[[0,504,78.2],[11,517,78.2],[0,530,78.2],[-11,517,78.2]];
  const facets=[0x9561c3,0x603b92,0x8249aa,0xbd8ddb];
  for(let i=0;i<4;i++){
    const p=gems[i],q=gems[(i+1)%4];
    a.surface(3,3,(u,v)=>blend(blend(p,q,u),[.4,515,87.1],v*.998),
      {wrap:false,color:(p,n,u,v)=>blend(rgb(facets[i]),rgb(0xdab1f3),.19*v)});
  }
  a.line([[-9,516,81,.42],[-6,512,82,1.35],[-2,508,81,.22]],1,0xffecd4,'Chest');
}

// 袖筒沿手臂的骨骼轴展开，轮廓由窄至宽，接双层波浪袖口。
function arms(a) {
  a.part('Sleeves');
  for(const [id,s] of sides) {
    const b='Arm'+id,e='Elbow'+id,h='Hand'+id;
    // 肩头露出少量皮肤，转动手臂时由胸口平滑接到上臂。
    const armWeight=p=>p[1]<541?between('Chest',b,smooth(490,534,p[1])):between(b,e,smooth(568,628,p[1]));
    a.sweep([[41*s,506,2,6,12],[61*s,519,2,18.6,29],[69*s,534,2,21,29],
      [77*s,556,0,18,24],[87*s,578,-1,14,15],[103*s,602,-2,13,15]],
      {skin:armWeight,color:skinShade,tone:1,edge:3.76,ink:0x492f33},20,20);
    // 喇叭袖和袖口的中心线。摆动时手肘带动布料，手掌独立旋转。
    const sleeve=[[78,555,0,18,20],[83,567,0,21,25],[94,597,0,22,29],[110,626,0,28,35],[125,651,3,32,39],[132,661.5,5,33.95,40]];
    // 在袖子所在的斜平面内绕轴取样。
    const pos=(u,k,rDelta=0,ruffles=0)=>{
      const [x,y,z,r,d]=curve(sleeve,k);
      const c=sin(u),w=cos(u);
      const wave=ruffles*(.2+.8*cos(u*10));
      return [s*(x+c*(r+rDelta+wave)*.88),y-c*(r+rDelta+wave)*.48+wave,z+w*(d+rDelta+wave)];
    };
    // 从同一剖面生成两端卷边。
    a.surface(32,17,(u,v)=>pos(u*TAU,v,1.6*cos(7*TAU*u)*v),{
      color:(p,n,u,v)=>blend(rgb(0xbfa9ae),rgb(0xfff8ee),.55+.30*n[2]+.13*n[1]-.09*n[0]+.055*sin(TAU*u*7)-.19*bell(v-.22,.1)),
      skin:armWeight,edge:3.47,ink,reverse:s<0});
    // 上臂围边单独放样，边线与袖筒共用倾斜角，两侧缝线沿肩头完整绕一圈。
    function cuff(u,t,extra=0){
      const k=sin(u),r=22.05+.8*t+extra;
      return [s*(79.9+4.68*t+r*k),549.6+19.3*t-5.44*k,-.87+(31+extra-.6*t)*cos(u)];
    }
    a.surface(32,9,(u,v)=>cuff(u*TAU,v,.82*sin(v*PI)),{skin:b,edge:2.92,ink,reverse:s<0,color:satin});
    for(const k of [0,1]){
      const path=[];
      for(let i=0;i<32;i++)path.push(cuff(i*TAU/32,k,.38));
      a.line(path,1.91,0x50383b,b,{axis:[s*.25,1,0],loop:true,steps:36,sides:7});
    }
    // 袖子底部接花边，用圆弧遮住袖筒的开口。
    a.surface(42,9,(u,v)=>{
      const t=u*TAU,p=pos(t,1,-.16-32.2*smooth(.69,1,v),2.78*sin(v*PI));
      return [p[0]+s*v*7,p[1]+v*16.8,p[2]];
    },{color:paint(0xa58989,0xfdf1e9,.09),skin:e,edge:2.8,ink,reverse:s<0});
    for(const [k,r,tint] of [[.876,1.79,trim],[1,2.24,0x513b44]]){
      const path=[];
      for(let i=0;i<40;i++)path.push(pos(i*TAU/40,k,1.4*cos(7*TAU*i/40)*k+1.05));
      a.line(path,r,tint,e,{axis:[s*.47,1,0],loop:true,steps:46,sides:6});
    }
    // 接近袖口的细点顺着翻边排布。相邻珠绣大小错开，和裙边的淡紫色一致。
    for(let m=0;m<12;m++){
      const t=TAU*(m+.16)/12,larger=m%3===1;
      const p=pos(t,.824,1.86+1.23*cos(t*7));
      a.oval(p,larger?[2.69,1.99,2.11]:[1.67,1.34,1.72],{skin:e,color:larger?0xae91ba:0xc3a6c8},9,6);
    }
    // 袖口底部保留独立的波花滚边。
    const lower=[];
    for(let i=0;i<60;i++){
      const t=i*TAU/60,p=pos(t,1,-.86,2.42);
      lower.push([p[0]+s*5.3,p[1]+11.8,p[2]]);
    }
    a.line(lower,2.17,0x493643,e,{axis:[s*.47,1,0],loop:true,steps:62,sides:6});
    // 掌心偏向衣裙，露在袖口外的是拇指和一整片圆润的指节。
    a.loft([[661,10,11,10,141*s],[675,16.4,15,11,150*s],[683,17.14,18,12,153*s],
      [691,16.1,16,13,154*s],[697.5,9.54,10.6,14,155*s],[699.4,.3,.3,14,155*s]],
      {skin:h,color:paint(0xeca298,0xffddd1,.161),tone:1,edge:(p,n,u,v)=>3.79*smooth(1,.88,v),ink:0x483039,
      warp:(p,t,v)=>[p[0],p[1]-.98*sin(t+.43)*sin(PI*v),p[2]]},22,21);
    a.sweep([[141*s,670,17,5],[140*s,678,24,8.18],[140*s,683,24,7.11],[143*s,687,22,4.6],[146*s,688,20,.56]],
      {skin:h,color:paint(0xf0b3a5,0xffe5d6,.05),tone:1,edge:(p,n,u,v)=>1.59*smooth(1,.51,v),ink:skinLine},14,12);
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
  const angle=t*(1-.123*smooth(.097,.54,v));
  const fold=cos(angle*13+.28*sin(3*angle)),wave=cos(8*angle);
  const w=62+121*v+1.9*sin(PI*v)+v*(3.05*fold+1.4*wave)+extra;
  const d=60+111*v+6*sin(PI*v)+v*(4.48*fold+2.08*wave)+extra;
  const y=617+v*183.4-(38.6*pow(sin(angle),2)+1.55*fold+5.7*(1-cos(angle)))*v;
  return [w*sin(angle),y,d*cos(angle)+3];
}

// 乳白色内衬在外裙以下露出一圈荷叶褶。遮住内侧，俯仰旋转时不出现孔洞。
function hemShape(t,v) {
  // 褶尖收窄，褶面略鼓，正面能看出一瓣一瓣的翻边。
  const k=cos(t*20),r=143+v*59;
  const side=33.15*sin(t)*sin(t)+8*(1-cos(t));
  const y=716+v*(121-side)+v*v*(-5.01*k-1.42*cos(t*40)+.66*cos(t*7));
  const w=r+(-.82*k-.44*cos(t*40))*v;
  return [w*sin(t),y,w*.862*cos(t)];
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
      return blend(rgb(0x9c7974),rgb(0xfffaf1),lift-.162*dent-.23*bell(k-1,.21));
    },edge:2.7,ink});
  // 荷叶边往内卷回衬裙，仰视方向同样有完整的内衬和压线。
  a.surface(120,6,(u,v)=>{
    const t=(u-.5)*TAU,outer=hemShape(t,1),inner=[125*sin(t),790-4*cos(t),119*cos(t)];
    const point=blend(outer,inner,v);
    point[1]+=sin(v*PI)*4;
    return point;
  },{color:(p,n,u,v)=>blend(rgb(0x947b82),rgb(0xe1c9c1),.21+.69*(1-v)),ink,edge:1.6});
  trimCircle(a,t=>hemShape(t,1),2.66,0x50383a,214,true);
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
  a.surface(216,25,(u,v)=>skirt((u-.5)*TAU,v),{
    wrap:false,edge:2.65,ink,color:(p,n,u,v)=>{
      const t=(u-.5)*TAU*(1-.123*smooth(.097,.54,v));
      const ridge=t+.013*sin(PI*v);
      const crease=bell(ridge+.177,.036)+.94*bell(ridge+.575,.042)+.74*bell(ridge+.916,.05)+.63*bell(ridge-.785,.042);
      const l=.759+.138*n[2]-.048*n[0]+.051*cos(13*t+.28*sin(3*t))-.124*bell(v,.127)-.024*v
        -.572*crease*smooth(1.024,.54,v)-.083*pow(.5-.5*cos(13*t+.28*sin(3*t)),13);
      return blend(rgb(0xb9a1a0),rgb(0xfffaf6),l);
    }});
  // 在上裙的实际褶脊压出三道收尖的细阴影，顺着裙面弧度延伸。
  for(const [theta,end,width] of [[-.928,.746,.021],[-.593,.904,.023],[-.159,.779,.024]]){
    a.surface(5,20,(u,v)=>{
      const q=.043+(end-.043)*v;
      const crease=theta-.018*sin(PI*v);
      return skirt((crease+(2*u-1)*width*(1-.84*v))/(1-.123*smooth(.097,.54,q)),q,1.22);
    },{wrap:false,color:(p,n,u,v)=>blend(rgb(0xcab9b7),rgb(0xeee5e1),.182+.343*v+.238*u)});
  }
  trimCircle(a,t=>skirt(t,1),2.42,0x493739,196);
  // 后片的开衩用滚边收口，围着龙尾根部自然展开。
  for(const side of [-1,1]){
    const path=[];
    for(let i=0;i<=22;i++)path.push(skirt(PI*side,.094+.906*i/22,1.2));
    a.line(path,2.3,0x554145,dressSkin,{sides:6,steps:28});
  }
  // 后腰的两片小搭襟包住尾根，从背面看是中间分开的倒 V 形。
  for(const s of [1,-1]){
    // 从腰带下沿延伸到开衩两侧，收窄的后片服帖覆盖尾巴根部。
    function flap(u,v){
      const x=62*u+v*(7*u);
      const end=652+61*pow(u,.86);
      const y=mix(618,end,v);
      const z=-(62*sqrt(max(.02,1-.84*u*u))+v*(62+131*u-112*pow(u,3)));
      return [s*x,y,z];
    }
    a.surface(16,10,flap,{wrap:false,reverse:s>0,skin:dressSkin,
      color:(p,n,u,v)=>blend(rgb(0xc7b2af),rgb(0xf5e9e4),.65+.24*sin(u*PI*2)-.25*v)});
    const path=[];
    for(let i=0;i<=18;i++)path.push(flap(i/18,1));
    a.line(path,1.98,0x543f44,dressSkin,{steps:23,sides:7,axis:[0,0,1]});
  }
  // 下摆的薰衣草双线和中央菱形。
  trimCircle(a,t=>skirt(t,.902,1.96),2.03,0xb099c5,178);
  trimCircle(a,t=>skirt(t,.858+.009*cos(26*t),2.02),1.19,0xb9a4ca,188);
  a.part('Embroidery',dressSkin);
  // 两圈滚边之间的银线刺绣，用对称叶片呼应领坠。
  for(let i=-7;i<=7;i++){
    const t=i*.366,xt=i===0?.052:.029;
    const p=[];
    if(i===2||i===-2){
      // 正面两侧的花梗用卷起的小圆芽收尾，中央单独留给菱形。
      const branch=[],d=i>0?1:-1;
      for(const [dx,f,r] of [[-.082,.865,.4],[-.032,.853,1.26],[.017,.824,1.42],[.069,.816,1.61],[.111,.842,1.16],[.139,.85,.46]]){
        branch.push([...skirt(t+dx*d,f,2.82),r]);
      }
      a.line(branch,1.37,0xad8cbb,dressSkin,{steps:20,sides:6,axis:[0,0,1]});
      a.oval(skirt(t-.021*d,.868,2.91),[2.12,2.55,1.7],{color:0x9873a9},9,6);
      a.oval(skirt(t+.014*d,.823,2.91),[3.16,2.59,2.41],{color:0xa281b6},9,6);
    }else if(i%2===0) {
      for(const [dx,dy] of [[0,.055],[-1,0],[0,-.056],[1,0]])p.push(skirt(t+xt*dx,.849+dy,2.75));
      a.line(p,1.32,0xa887bf,dressSkin,{loop:true,steps:15,sides:6,axis:[sin(t*.827),0,cos(t*.827)]});
      // 灰紫与银白双面针脚，中心使用尖角绣纹。
      a.surface(4/a.detail,3,(u,v)=>{
        const ang=TAU*u,r=.007+.991*v;
        return skirt(t+xt*r*sin(ang),.849+.052*r*cos(ang),5.36);
      },{color:(p,n,u,v)=>blend(rgb(0xb79dce),rgb(0x9979b8),u*.77)});
      for(const side of [-1,1]){
        const pts=[];
        for(const [offset,depth,r] of [[.046,.866,.45],[.083,.855,1.16],[.107,.847,1.49],[.134,.846,1.55],[.139,.85,.32]])
          pts.push([...skirt(t+offset*side,depth,2.9),r]);
        a.line(pts,1.31,0xb399c3,dressSkin,{steps:11,sides:5,axis:[sin(t*.827),0,cos(t*.827)]});
      }
    } else for(const s of [-1,1]){
      const pts=[];
      for(const [dx,v,r] of [[0,.868,1.32],[.019,.817,1.74],[.054,.804,2.08],[.059,.825,1.63],[.015,.856,.41]])
        pts.push([...skirt(t+dx*s,v,2.6),r]);
      a.line(pts,1.58,trim,dressSkin,{steps:14,sides:6,axis:[sin(t*.827),0,cos(t*.827)]});
      const stem=[];
      for(const [offset,depth,r] of [[.036,.859,.66],[.078,.858,1.11],[.118,.847,1.06],[.164,.859,.41]])
        stem.push([...skirt(t+offset*s,depth,2.95),r]);
      a.line(stem,1.3,0xac8dbd,dressSkin,{steps:12,sides:5,axis:[sin(t*.827),0,cos(t*.827)]});
    }
  }
  // 只留两根平整的下垂缎带，腰上没有花结。
  a.part('Waist_Ribbons');
  for(const [startL,startR,endL,endR,bottom] of [[24,43,36,65,724.61],[45,62,69,98,741.48]]){
    // 沿裙面求垂带的前后位置，两条带子保留不同的长度和斜度，末端稍微翘起。
    function ribbon(u,v){
      const x=mix(mix(startL,startR,u),mix(endL,endR,u),v);
      const y=mix(617,bottom-(u-.24)*4.9,v);
      const lift=mix(-3.86,4.15+4.2*v+1.16*cos(TAU*u),smooth(0,.099,v));
      let t=.6,q=(y-617)/183;
      for(let i=0;i<5;i++){
        const p=skirt(t,q,lift);
        const w=skirt(t+.001,q,lift);
        t+=.001*(x-p[0])/Math.max(.021,w[0]-p[0]);
        q+=(y-p[1])/168;
      }
      return [x,y,skirt(t,q,lift)[2]-2.5*smooth(.061,0,v)];
    }
    // 腰带根部固定，末端保留拖曳的余量。
    const side=p=>between('Pelvis','Ribbon',smooth(614,696,p[1]));
    a.surface(12,20,ribbon,{wrap:false,color:(p,n,u,v)=>blend(satin(p,n),rgb(0xd5bbc6),.34*bell(u-.11,.03)+.36*bell(u-.89,.04)),skin:side});
    for(const u of [0,1]){
      const line=[];
      for(let j=0;j<=15;j++)line.push(ribbon(u,j/15));
      a.line(line,1.87,0x513b3e,side,{steps:24,sides:6});
    }
    a.line([ribbon(0,1),ribbon(.5,1),ribbon(1,1)],1.84,0x543d40,side,{sides:8});
    for(const u of [0,1])a.oval(ribbon(u,1),[1.85,1.87,1.85],{skin:side,color:0x563d41},9,6);
  }
}

// 身体由三个可以单独定位的结构组成。
function buildOutfit(a) {
  // 脸的中线和礼裙的中心相差约五毫米，衣服的各层在同一坐标系内对齐。
  const index=a.pieces.length;
  upper(a);arms(a);gown(a);
  for(const piece of a.pieces.slice(index)){
    for(let i=0;i<piece.p.length;i+=3)piece.p[i]+=3.32*U;
  }
}

return {buildOutfit};
})();

// 封装 steps 部件。
const DG_steps=(()=>{
const {PI,TAU,sqrt,max,sin,cos,bell,mix,pow,sp,smooth,paint,blend,rgb,curve,sub,add,mul,unit,frame,between,along,U} = DG_atelier;
const {sides,tailRoute,tailNames,legAxis} = DG_rig;

// 短腿分成大腿、小腿、脚踝，膝部权重留足弯曲范围。
function leg(a,id,s) {
  const thigh='Thigh'+id,knee='Shin'+id,foot='Foot'+id;
  // 过渡区不超过实际小腿长度，弯腿时脚踝保持圆润。
  const skin=p=>p[1]<818?between(thigh,knee,smooth(752,812,p[1])):between(knee,foot,smooth(847,874,p[1]));
  a.loft([[659,22,22,0,44*s],[684,46,46,0,45*s],[729,43,45,1,47*s],[760,38,38,2,49*s],
    [785,36.7,37,3,51*s],[823,32.1,36,-2,53.2*s],[850,28.93,29.4,-2,53*s],
    [869,26.8,29,1,53*s],[884,24,32,4,53*s],[890,7,9,3,53*s]],
    {skin,tone:1,color:(p,n)=>blend(rgb(0xe3a397),rgb(0xffe8dd),.59+.12*n[1]+.07*n[2]-.47*bell(p[1]-830,17)),edge:3.86,ink:0x4a3539},25,25);
  // 白色打底裤藏在厚裙下，坐下或俯视时保持完整遮挡。
  a.loft([[660,35,35,1,43*s],[692,48,47,3,44*s],[735,45,47,1,47*s],[765,40,40,2,49*s],
    [781,43,42,2,50*s],[785,38,38,3,51*s]],{skin,color:paint(0xa78f9c,0xeee4e1)},22,10);
}

// 圆头搭带鞋，用连续的鞋楦放样，前掌平整落在地面。
function shoe(a,id,s) {
  // 脚掌抬起时，前端鞋楦随趾骨轻微弯折。
  const foot=p=>between('Foot'+id,'Toe'+id,smooth(22,51,p[2]));
  const ink=0x433138;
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
    skin:foot,edge:p=>3.52-.68*smooth(895,901,p[1]),ink,color:(p,n,u,v)=>blend(rgb(0xba9a92),rgb(0xfffaf4),.58+.21*n[1]+.105*n[2]-.09*n[0]+.08*bell(v-.55,.16))});
  a.loft([[896,29.5,44.5,6,53*s],[898.64,30.2,45.8,6,53*s],[901.5,28.4,43,6,53*s],[904.5,20.4,39,6,53*s],[904.61,.1,.1,6,53*s]],
    {skin:foot,exponent:.85,color:0x443039},30,7);
  // 鞋口滚线和鞋面横带。
  const rim=[];
  for(let i=0;i<32;i++)rim.push(form(i*TAU/32,.932,1.09,864.3));
  a.line(rim,2.01,0x583f43,foot,{axis:[0,1,0],loop:true,steps:40,sides:6});
  const strap=[];
  for(let i=0;i<=12;i++){
    const t=PI*(i/12-.5);
    strap.push([s*(52.7+24.46*sin(t)),874.32-10.56*cos(t)-1.76*s*sin(t),30.31+6.45*cos(t),3.73,3.11]);
  }
  a.sweep(strap,{color:0xffeee1,edge:2.2,ink,skin:foot,axis:[0,1,0]},14,26);
  for(const d of [-1,1])a.line(strap.map(([x,y,z])=>[x,y+d*4,z+1.8]),1.47,0x6c5158,foot,{steps:20,sides:6,axis:[0,1,0]});
  // 鞋带落在鞋边内侧，扣子朝斜前方，正面和侧面都能看到金边与瓷白扣芯。
  a.oval([s*73.54,872.8-1.06*s,37.53],[4.08,4.33,5.24],{skin:foot,color:paint(0x856050,0xffedc6),edge:1.95,ink},16,10);
  a.oval([s*73.7,872.53-1.06*s,41.31],[3.12,3.28,3.13],{skin:foot,color:paint(0xd0aca2,0xfffcf0,.24),edge:.81,ink:0x895d47},13,9);
  a.oval([s*74.1,871.6-1.06*s,43.5],[1.42,1.48,1.14],{skin:foot,color:0xfffdfa},9,6);
  a.oval([s*47,889,56.55],[5.9,1.68,1.14],{skin:foot,color:0xfffbfa},11,6);
}

// 尾巴的法截面随着弯度旋转，背脊始终在弧线的外侧。
function tailFrame(v) {
  const c=curve(tailRoute,v),t=unit(sub(curve(tailRoute,v+.002),curve(tailRoute,v-.002)));
  const angle=.41+1.19*smooth(0,.7,v);
  const [l,d]=frame(t,[0,-sin(angle),-cos(angle)]);
  return {c,t,l,d};
}

// 在指定弧长上放置一个径向采样点，细部在尖端逐渐消失。
function pointOnTail(u,v,thick=0) {
  const ang=u*TAU;
  const {c,l,d}=tailFrame(v);
  return add(c,add(mul(l,(max(.06,c[3])+thick)*sin(ang)),mul(d,(max(.07,c[4])+thick)*cos(ang))));
}

// 龙尾从根部到尖端分成十六排，逐排缩小横向鳞片。
const rows=16;
// 在相邻两排之间错开半片鳞，形成鱼鳞瓦式的圆弧搭接关系。
function scallop(k,u) {
  const f=(u*8+.5*(k%2)+10)%1-.5;
  const arc=sqrt(max(0,1-4*f*f));
  return (k+.519*(arc-.4)*smooth(0,1,k)*smooth(rows,rows-2,k))/rows;
}

// 将尾巴表面直接切分成连续鳞片。每个边界共用相同坐标，避免鳞甲飘离蒙皮。
function tail(a){
  a.part('DragonTail');
  // 尾部轮廓在不同精度下均使用相同的蒙皮坐标。
  a.surface(36,45,(u,v)=>pointOnTail(u,v,-.58*smooth(.97,.84,v)),{
    edge:(p,n,u,v)=>4.86*smooth(1,.951,v),ink:0x493848,
    skin:(p,n,u,v)=>along(tailNames,v),color:0xa990b6});
  for(let row=0;row<rows;row++){
    // 跨行的鳞片下缘和前一行上缘共用同一条弧线。
    const span=(u,v)=>mix(scallop(row,u),scallop(row+1,u),v);
    // 光线在单片鳞甲中间更亮，边缘略带紫色。
    const shade=(p,n,u,v)=>{
      const f=(u*8+.5*((row+1)%2)+10)%1-.5;
      const light=pow(max(0,1-4*f*f),.75);
      const shadeUnderDress=.38*smooth(-211,-121,p[0])*smooth(888,813,p[1])*smooth(655,768,p[1]);
      const tint=.41+.105*n[1]+.127*n[2]-.071*n[0]+.132*light+.13*v-.21*bell(v,.19)-shadeUnderDress;
      return blend(rgb(0x9a7eaf),rgb(0xfffaff),tint);
    };
    a.surface(64/a.detail,6,(u,v)=>pointOnTail(u,span(u,v),1.15*sin(PI*v)*smooth(rows,rows-4,row)),{
      color:shade,skin:(p,n,u,v)=>along(tailNames,span(u,v))});
    // 同一排相邻鳞片的会合处压出短缝，鳞边在尾尖前逐渐变浅。
    if(row>0&&row<rows-1){
      for(let j=0;j<8;j++){
        const center=(j-.5*((row+1)%2))/8;
        const stroke=.00268*smooth(rows-1,rows-4,row);
        a.surface(3,4,(s,t)=>{
          const u=center+(s*2-1)*stroke*(.41+.59*t);
          return pointOnTail(u,span(u,t),.5+1.15*sin(PI*t)*smooth(rows,rows-4,row));
        },{wrap:false,color:row<11?0x967eaa:0xb59ec2,
          skin:(p,n,s,t)=>along(tailNames,span(center+(s*2-1)*stroke*(.41+.59*t),t))});
      }
    }
    if(row===0)continue;
    // 加一圈窄缝，沿实际曲线着色和绑定。
    const gap=.041*smooth(rows+1,rows-3,row)/rows;
    a.surface(64/a.detail,2,(u,v)=>pointOnTail(u,scallop(row,u)+gap*(2*v-1),.64),{
      color:row<11?0x8e779f:0xa48db0,skin:(p,n,u,v)=>along(tailNames,scallop(row,u)+gap*(2*v-1))});
  }
  // 低矮的背刺随尾尖递减，末梢仍然是一条连续的尖尾。
  for(const [i,v] of [.18,.258,.338,.414,.522,.625,.733].entries()){
    const {c,t,l,d}=tailFrame(v);
    const r=max(3,c[4]),h=1.05*r+22-i*1.5;
    const w=20-i*1.38;
    const base=add(c,mul(d,.68*r)),top=add(add(c,mul(d,h)),mul(t,w*1.25));
    a.sweep([[...base,w,10-i*.7],[...add(c,mul(d,r+4)),w*.74,7-i*.46],
      [...add(top,mul(t,-5)),w*.22,2],[...top,.1,.1]],{
      color:paint(0xb297af,0xfff6ed,.06),skin:along(tailNames,v),axis:l,edge:(p,n,u,v)=>3.53*smooth(1,.87,v),ink:0x4b3c4f},10,11);
  }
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

// 封装 motion 部件。
const DG_motion=(()=>{
const {sin,cos,PI,TAU,abs,min,max,hypot,sat,smooth,sub,unit,xyz,paper,U} = DG_atelier;
const {sides,tailNames,tailRoute} = DG_rig;

// 站姿的角色中心、步幅和座面距地均使用米。一个步行循环内左右各落脚一次。
const walking={seconds:1.08,distance:172*U,steps:2};
const seatLevels={Bench:.4895,Sofa:.599,Floor:0};
const sittingMeshes=['Dress','Embroidery','Waist_Ribbons','Hair_Flow'];
const seatedTail=[
 [0,643,-44],[-28,664,-132],[-75,678,-153],[-136,681,-173],[-210,685,-177],
 [-273,691,-147],[-307,700,-93],[-327,700,-40],[-317,679,0]
];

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
          .0055*cos(drift-.41)*waveWeight));
        q.multiply(swingQ);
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
    turn('Earring',.046*sin(wave-.5),0,.039*sin(wave+.27));
    turn('Tassel',.046*sin(wave-.73),0,.047*sin(wave-.31));
    for(const [id,s] of sides){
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

// 封装 dragon 部件。
const DG_dragon=(()=>{
const {Atelier} = DG_atelier;
const {buildHair} = DG_hair;
const {buildHeadwear} = DG_crown;
const {buildOutfit} = DG_outfit;
const {buildSteps} = DG_steps;
const {buildMotion} = DG_motion;
const {setSkinTone} = DG_skin;
const {rig} = DG_rig;
const {buildFace,addBlink} = DG_face;

// 宿主传入自己的 Three.js 实例，角色不创建窗口、计时器或渲染器。
function createDragonGirl(T,options={}) {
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

return {createDragonGirl};
})();

// 封装 controller 部件。
const DG_controller=(()=>{
const {createDragonGirl} = DG_dragon;
const {setSkinTone} = DG_skin;
const {walking,seatLevels} = DG_motion;

// 每个行为可以由多个标准剪辑组成，落座结束后只循环保持姿态的部分。
const actions={
  Stand:[],Idle:['Idle'],Walk:['Walk'],Bench:['SitBench','BenchIdle'],
  Sofa:['SitSofa','SofaIdle'],Floor:['SitFloor','FloorIdle'],
  Blink:['Blink'],Breathe:['Breathe'],TailSway:['TailSway']
};

// 给 Three.js 场景复用的控制器。时间只由宿主传入，隐藏或暂停时不消耗帧。
function createActor(T,{detail=.52,model=null,height=1.25,skinTone=null}={}) {
  model??=createDragonGirl(T,{detail});
  if(skinTone)setSkinTone(model,skinTone);
  const container=new T.Group();container.name='DragonGirlActor';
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
export const {createDragonGirl}=DG_dragon;
