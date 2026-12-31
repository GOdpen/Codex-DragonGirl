// 橘发 Claude 娘 · 小屋用独立模块。由 source/build-room.mjs 按依赖顺序生成。

// 封装 shade 部件。
const CG_shade=(()=>{
// 只在创建网格时计算柔和的接触阴影。导出 GLB 后仍保留衣领、发束与皮肤之间的明暗关系。
const W=151,H=195,D=137,STEP=5;
const origin=[72,6,73],ratio=704/STEP;
const skip=new Set(['Eyes','Embroidery','Jewelry']);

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

// 采用有色环境遮蔽，内层头发和白色布料保持柔和的暖栗调。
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
    const factor=({Face:.44,Hair_Crown:.25,Hair_Locks:.43,Hair_Flow:.42,Sunburst:.239,Pendant:.17,Shoes:.421,Hair_Curls:.48})[piece.name]??.49;
    for(const range of piece.ranges){
      if(range.count<74)continue;
      const ao=exposure(cells,piece,range,rays);
      for(let i=0;i<range.count;i++){
        const j=(range.start+i)*3;
        // 后脑上多束发根彼此贴合。共用的暗部不在搭接处重复压暗。
        const y=905-704*piece.p[j+1],z=704*piece.p[j+2];
        const smooth=Math.max(0,Math.min(1,(y-433)/121));
        const weight=smooth*smooth*(3-2*smooth);
        const merge=piece.name==='Hair_Crown'||piece.name==='Hair_Flow';
        const h=merge&&z<-16?.025+.975*weight:1;
        const d=h*ao[i]*factor*(range.tone?(piece.name==='Face'?.095:.29):1);
        piece.c[j]*=1-d*.79;piece.c[j+1]*=1-d*1.025;piece.c[j+2]*=1-d*.92;
      }
    }
  }
}

return {shade};
})();

// 封装 skin 部件。
const CG_skin=(()=>{
// 色卡是面部基准色。腮红、眉色、手与腿各自保留原有的明暗差和线稿。
const skinPalette=[
  {name:'原画',hex:'#fce6db'},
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
const CG_atelier=(()=>{
const {shade} = CG_shade;

// 坐标以用户的 1671 × 941 设定稿为准，横轴原点在正面中央，纵轴向下，深度朝前。
// 进入骨架与网格时统一换成以米为单位的右手坐标，足底在 Y=0。
const U = 1 / 704, FLOOR = 905, TAU = Math.PI * 2;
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
    this.T=T;this.detail=detail;this.root=new T.Group();this.root.name='ClaudeGirl';
    this.bones=[];this.joints={};this.anchor={};this.pieces=[];this.lookup=new Map();
    this.ink=0x422c37;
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
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      const p=fn(i/nx,j/ny);
      pos.push(this.fit?this.fit(p):p);
    }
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
  // 在三维曲线路径上放样，用双半径控制长发、手臂、刘海和鞋带的厚度。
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
const CG_rig=(()=>{
const { TAU, sin,cos } = CG_atelier;

// 左右从角色自身看。正视图上鞋子略朝画面右侧偏，承重线通过脚踝。
const legAxis=s=>s<0?5:9;
const sides=[['L',1],['R',-1]];

// 关节按定稿正侧两面的共同尺寸落在实际旋转中心。发根、长发和腰饰采用独立骨链。
function rig(a) {
  a.joint('Root',null,[0,905,0]);
  a.joint('Pelvis','Root',[0,661,-3]);
  a.joint('Spine','Pelvis',[0,592,0]);
  a.joint('Chest','Spine',[0,520,2]);
  a.joint('Neck','Chest',[0,475,1]);
  a.joint('Head','Neck',[0,438,-2]);
  a.joint('Sprout','Head',[29,106,16]);
  a.joint('Fringe','Head',[-10,153,134]);
  a.joint('Bow','Head',[179,240,61]);
  a.joint('Earring','Bow',[192,266,63]);
  a.joint('Tassel','Earring',[201,321,45]);
  // 每一根裙骨覆盖三十度，在裙褶的两侧共享权重。
  for(let i=0;i<12;i++){
    const t=i*TAU/12;
    a.joint('Skirt'+i,'Pelvis',[64*sin(t),577,60*cos(t)]);
  }
  a.joint('Ribbon','Skirt0',[22,583,76]);
  a.joint('Charm','Ribbon',[39,579,87]);
  // 右侧肩前是独立的卷发，另一侧头发翻向肩后。
  a.joint('Curl','Head',[152,390,68]);
  a.joint('CurlTip','Curl',[87,509,95]);
  for(const [id,s] of sides) {
    a.joint('SideLock'+id,'Head',[s*144,256,60]);
    a.joint('Hair'+id,'Head',[s*138,381,-87]);
    a.joint('HairMid'+id,'Hair'+id,[s*159,525,-118]);
    a.joint('HairTip'+id,'HairMid'+id,[s*188,642,-139]);
    a.joint('Arm'+id,'Chest',[s*66,503,0]);
    a.joint('Elbow'+id,'Arm'+id,[s*103,574,4]);
    a.joint('Hand'+id,'Elbow'+id,[s*135,641,27]);
    a.joint('Thigh'+id,'Pelvis',[s*47+legAxis(s),676,-1]);
    a.joint('Shin'+id,'Thigh'+id,[s*51+legAxis(s),775,2]);
    a.joint('Foot'+id,'Shin'+id,[s*50+legAxis(s),862,-6]);
    a.joint('Toe'+id,'Foot'+id,[s*50+legAxis(s)-s*4,888,29]);
  }
}

return {legAxis,rig,sides};
})();

// 封装 face 部件。
const CG_face=(()=>{
const {sin,cos,PI,TAU,abs,max,min,sqrt,pow,blend,rgb,bell,section,mix,smooth,curve,sub,xyz,paper} = CG_atelier;
const {sides} = CG_rig;

// 正面与侧面由同一条下颌曲线生成。保留小屋伙伴们低而宽的双眼、圆润侧脸与一侧腮红。
const jaw=[
 [132,.7,2,1],[166,100,100,-95],[215,146,133,-145],[272,165,144,-156],
 [307,162,139,-151],[327,159,137,-144],[348,156,138,-139],[360,154,141,-134],
 [369,153,147,-129],[374,152,155,-127],[385,151,164,-120],[399,150,166,-115],
 [412,151,164,-109],[427,146,159,-100],[438,137,152,-85],[448,126,142,-64],[457,110,127,-37],
 [464,90,107,-12],[468,64,87,19],[470,42,72,35],[471.5,.17,54,53.6]
];

// 保持眼眶的深度单调。中段略内收，眼睛从任一角度看都贴住脸颊。
function faceDepth(x,y) {
  const [,w,f,b]=section(jaw,y);
  const t=min(.999999,abs(x)/w),s=sqrt(1-t*t);
  const base=(f+b)/2+(f-b)/2*s;
  const orbital=125.7-.51*(abs(x)-34)-.00062*pow(abs(x)-64,2)+.012*(y-345);
  const influence=smooth(0,64,abs(x))*smooth(.995,.775,t)*smooth(255,309,y)*smooth(434,398,y);
  return mix(base,orbital,influence);
}

// 杏色底和浅淡的面颊阴影，额头在刘海边缘略偏暖。
function faceColor([x,y,z],n){
  const rim=smooth(423,478,y)*.233+smooth(92,155,abs(x))*.31;
  let c=blend(rgb(0xfde6da),rgb(0xf2d0c7),rim);
  c=blend(c,rgb(0xffd6c9),.15*bell(y-322,35));
  const blush=x<0?bell(x+111,42)*bell(y-411,25):bell(x-113,46)*bell(y-408,25);
  return blend(c,rgb(0xff9a8a),.338*blush);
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
    return [s*x,h,faceDepth(s*x,h)+layer+1.18*sin(ang)+(layer>6?12*smooth(118,146,x):0)];
  },{reverse:s<0,color,tone:a.mesh.name==='Face'?3:0});
}


// 分别塑造脸型、眉毛、眼睫、虹膜与三层反光，所有细节都贴合面颊曲线。
function buildFace(a) {
  a.part('Face');
  // 加密面颊与下巴区域，使圆圆的侧脸在侧光下也有连续的弧度。
  a.surface(114,78,(u,v)=>{
    const y=132+339.5*(1-cos(PI*v))*.5, [,w,f,b]=section(jaw,y);
    const t=u*TAU,x=w*sin(t),h=cos(t);
    const z=h>=0?faceDepth(x,y):(f+b)/2+(f-b)/2*h;
    return [x,y,z];
  },{color:faceColor,tone:1,
    // 窝内收薄墨边，眼睫与面颊之间不出现多余的竖线。
    edge:([x,y,z])=>4.32*(1-.966*smooth(87,112,z)*smooth(263,309,y)*smooth(434,400,y)*smooth(1.8,12,abs(x))*smooth(95,64,abs(x))),
    ink:([x,y,z])=>blend(rgb(0x462d35),rgb(0xfce4d8),smooth(4,13,abs(x))*smooth(101,61,abs(x))*smooth(89,105,z)*smooth(253,312,y)*smooth(444,419,y))});
  // 束发下只露出一点眉梢。单侧短腮红与同系列角色保持相同笔宽。
  for(const [id,s] of sides){
    eyelid(a,s,[[36,273,.2],[53,274,2.08],[73,278,2.42],[104,288,.5]],0xd58b7e,2);
    eyelid(a,s,[[39,302,.16],[45,301,2.94],[58,302,2.71],[75,308,.23]].map(([x,y,r])=>[x+(s<0?16:0),y+(s<0?3:0),r]),0xed9888,2);
  }
  irisDisc(a,-1,121.8,409.7,4.18,9.27,0xffac99,1.72,-.43,16,3);
  irisDisc(a,-1,105.3,412.6,3.86,8.86,0xffb5a5,1.72,-.39,16,3);
  a.part('Eyes');
  for(const [id,s] of sides){
    const right=s>0;
    const outline=right?
      [[41,321],[36,337],[33.8,351],[35,363],[40,375],[49,384],[63,391],
      [79,394.5],[93,394.6],[105,391],[114,383],[118,371],[119,355],[115,343],[106,336],[79,327],[57,322]]:
      [[44,322],[40,334],[40,349],[42,361],[47,373],[56,383],[68,390],[83,394.3],
      [98,394.8],[110.2,391.3],[119.8,384.6],[124,372.6],[124.5,359.1],[120,344.8],[110,336],[86,330],[63,325]];
    const cx=right?76.5:82,cy=358.5;
    // 同一圈样条向心收缩，外圈保留栗色的深线，下半段的笔宽自然收窄。
    function iris(scaleX,scaleY,raise,tint,layer){
      a.surface(52,12,(u,v)=>{
        const [wide,high]=curve(outline,u,true);
        const t=.002+.998*v;
        const x=s*(cx+(right?6:3)+(wide-cx)*1.043*t*scaleX);
        const y=cy-(right?7:2)+(high-cy)*1.032*t*scaleY+raise;
        return [x,y,faceDepth(x,y)+layer];
      },{reverse:s<0,color:tint});
    }
    iris(1,1,0,([x,y],n,u,v)=>blend(rgb(0x4b2b35),rgb(0x91493b),smooth(cy-6,cy+34,y)),2.33);
    // 琥珀色虹膜只保留上方一处窗光和底部一弯蜜色反射，与同系列的眼睛结构一致。
    iris(.871,.835,.52,([x,y],n,u,v)=>{
      const l=abs(x)-cx,h=y-cy-.12*l;
      const main=blend(rgb(0x683632),rgb(0xd18250),.048+.932*smooth(-28,31,h));
      return blend(main,rgb(0x713033),.108*smooth(.64,1,v)+.048*bell(l-18,17));
    },3.81);
    // 上方窗光略偏暖白，向椭圆边缘淡出。
    const warm=(p,n,u,v)=>blend(rgb(0xfffdf7),rgb(0xffe8db),.19+.5*v);
    // 瞳孔下方的浅色反射使用蜜色，区别于上方窗光。
    const pale=(p,n,u,v)=>blend(rgb(0xffd296),rgb(0xffae6f),.25+.3*v);
    irisDisc(a,s,right?72:84,right?333.4:339.7,18.42,12.32,warm,5.14,.17,36,6);
    irisDisc(a,s,right?84.2:81.5,right?375.14:380.11,17.22,8.68,pale,5.14,.128,32,6);
    const lashes=right?
      [[30.5,323.2,.4],[33,323.25,5.73],[40,323.7,7.2],[63,326.7,7.84],[88.8,332.2,7.54],
      [112.6,339,7.4],[129,344.6,6.47],[135,347,4.54],[137,348,.27]]:
      [[38.4,323.6,.3],[40.3,323.6,5.17],[47.1,323.4,7.4],[68,324.6,7.65],[90.6,328.29,7.87],
      [114,334.91,8.05],[132.7,341.52,7.83],[144,346.2,5.55],[147.1,348,.31]];
    const shape=lashes.map(([x,y,w])=>[x+(right?6:3),y-(right?8.55:4.27),w]);
    eyelid(a,s,shape,(p,n,u,v)=>blend(rgb(0x191525),rgb(0x473441),.372+.197*n[1]-.035*v),7.3);
  }
}

// 闭眼时虹膜滑入睫毛弧线下方。沿脸面重算深度，从侧面看也不会悬空。
function addBlink(T,root) {
  const mesh=root.getObjectByName('Eyes'),g=mesh.geometry,at=g.getAttribute('position'),delta=[];
  for(let i=0;i<at.count;i++){
    const pos=[at.getX(i),at.getY(i),at.getZ(i)];
    const [x,y,z]=paper(pos),lift=z-faceDepth(x,y);
    const l=abs(x),s=x>0?1:-1,mid=358,k=l-(s>0?40:46);
    const crease=mid+5.4*cos((l-76)*.033)+.041*(l-76);
    const isLash=lift>5.76;
    const rest=323.12-(s>0?8.55:4.27)+.00165*k*k+.073*k;
    const ey=isLash?crease+.50*(y-rest):crease+.0018*(y-mid);
    const ez=faceDepth(x,ey)+lift+(isLash?1:0);
    delta.push(...sub(xyz([x,ey,ez]),pos));
  }
  const d=new T.Float32BufferAttribute(delta,3);d.name='Blink';
  g.morphTargetsRelative=true;g.morphAttributes.position=[d];
  mesh.updateMorphTargets();
}

return {addBlink,buildFace,faceDepth};
})();

// 封装 crown 部件。
const CG_crown=(()=>{
const {sin,cos,PI,TAU,abs,max,pow,blend,rgb,bell,sat,paint,smooth,curve,add,mul,between} = CG_atelier;

// 发夹和领针使用相同的橘金瓷釉。发夹的花瓣较狭长，领针较小而饱满。
const espresso=0x3a2631,caramel=0x823f2a;

// 花盘的法向朝向太阳穴外侧，花瓣有独立的弧面和圆头，背面不依赖双面材质。
function flower(a,center,radius,tilt,count,small=false){
  const up=[0,1,0],across=[cos(tilt),0,-sin(tilt)],normal=[sin(tilt),0,cos(tilt)];
  const rx=radius*(small?1:1.39),ry=radius;
  // 使用花盘自己的局部坐标，能在不同方向放置同一种花饰。
  function world(x,y,z){
    return add(center,add(mul(across,x),add(mul(up,y),mul(normal,z))));
  }
  const profile=[[.055,.081,.05,.069],[.32,.098,.112,.062],[.60,.171,.145,.026],[.783,.185,.139,.027],
    [.902,.159,.118,.052],[.982,.091,.075,.064],[1,.004,.005,.061]];
  for(let i=0;i<count;i++){
    const alpha=i*TAU/count+(small?.014:.114);
    const ca=cos(alpha),sa=sin(alpha);
    const reach=.988+.036*cos(i*1.62);
    // 从花心向外拱起，靠外的一小段反折，形成椭圆的高光。
    a.surface(small?12:17,small?12:18,(u,v)=>{
      const t=u*TAU,[distance,w,d,h]=curve(profile,v);
      const span=w*(small?1.52:1)*sin(t),k=reach*distance;
      const z=radius*(h+d*cos(t)+.033*sin(i*1.98)*v-.042*k*k);
      return world(rx*(k*sa-span*ca),ry*(-k*ca-span*sa),z);
    },{color:(p,n,u,v)=>{
      const t=u*TAU,h=cos(t),l=sin(t);
      const d=.238+.159*n[1]+.295*h+.151*n[2]+.153*bell(v-.43,.26)-.137*v;
      const base=blend(rgb(0xc7472c),rgb(0xff9952),d);
      const glow=.55*bell(l+.29,.34)*bell(v-.62,.21)*max(0,h)+.59*bell(v-.219,.269);
      return blend(base,rgb(0xffda98),glow);
    },edge:(p,n,u,v)=>(small?3.42:4.8)*smooth(.10,.41,v),ink:espresso});
  }
  // 连续花托把花瓣根部真正连在一起，中心保留一颗淡金色铆钉。
  a.oval(center,[radius*.332,radius*.327,radius*.243],{color:paint(0xd75330,0xffad60,.153)},18,12);
  a.oval(world(0,0,radius*.196),[radius*.122,radius*.108,radius*.129],
    {color:paint(0xe47840,0xffdd99,.23)},14,9);
  a.oval(world(-.025*radius,-.035*radius,.304*radius),[radius*.046,radius*.033,radius*.033],
    {color:0xffedce},8,5);
}

// 带子的轴向位置、斜裁角、扁平厚度分别控制，能从侧面看见挂在发夹后的每一层布。
function ribbon(a,knots,white=false){
  const dark=white?0xd1a998:0x332128,light=white?0xfff6e8:0x685354;
  // 边缘在裁口内向背面翻，减少透视时露出的尖角。
  a.surface(22,27,(u,v)=>{
    const t=u*TAU,l=sin(t),h=cos(t);
    const [x,y,z,w,d,dy,dz]=curve(knots,v);
    const pinch=white?smooth(229,334,y):smooth(202,270,y);
    const forward=white?73*pinch:35-3*pinch;
    const sx=white?9*pinch:3*pinch;
    return [x+w*l+d*h*.68+sx,y+dy*l,z+dz*l+d*h+1.9*sin(2*t)*sin(PI*v)-forward];
  },{color:(p,n,u,v)=>{
    const f=.51+.19*n[1]+.18*n[2]+.15*n[0]+.143*sin(TAU*u*3+v*2)+.137*bell(v-.602,.26);
    const col=blend(rgb(dark),rgb(light),f);
    return blend(col,rgb(white?0xffdda4:0xab8071),.209*bell(v-.814,.048));
  },edge:white?3.51:4.27,ink:white?0x674145:espresso});
}

// 深色双层蝴蝶结与下垂的白缎带连接在同一花托上，避免头部摆动时饰品脱开。
function ribbons(a){
  a.part('Hair_Bow','Bow');
  ribbon(a,[[173,240,57,6,5,0,-6],[176,274,70,13,5,-1,-15],[183,312,64,17,6,0,-19],
    [194,368,58,22,7,3,-23],[209,413,32,18,7,6,-26],[210,416,32,17,5,5,-25],[211,416,32,1,1,0,-1]],true);
  ribbon(a,[[163,242,57,5,4,0,-3],[171,268,68,13,6,-1,-14],[183,306,77,23,6,-2,-23],
    [192,342,77,31,7,-2,-33],[195,371,72,35,7,-3,-44],[194,376,71,32,5,-4,-44],[193,374,72,2,1,0,-1]],true);
  ribbon(a,[[162,228,79,1,2,0,-1],[167,260,90,12,7,2,-12],[162,294,103,18,7,0,-17],
    [165,315,103,15,7,-5,-14],[163,321,102,14,4,-5,-14],[164,317,102,1,1,0,-1]]);
  ribbon(a,[[157,227,64,4,4,0,-5],[181,261,53,16,7,-3,-20],[204,293,26,19,9,-7,-24],
    [220,316,3,16,8,-9,-22],[221,318,2,14,3,-9,-21],[219,316,2,1,1,0,-1]]);
  // 左右两片结翼沿着太阳穴包住发夹底座，外缘有圆角折痕。
  ribbon(a,[[166,218,78,2,3,0,-3],[161,239,91,12,8,5,-16],[144,266,128,20,12,8,-22],
    [141,289,138,22,13,10,-22],[141,297,138,20,9,9,-19],[143,298,138,14,4,6,-13],[143,295,138,1,1,0,-1]]);
  ribbon(a,[[160,217,79,4,5,-2,-6],[175,233,85,14,7,-5,-17],[193,254,66,26,14,-9,-29],
    [207,277,48,26,17,-14,-32],[210,286,44,22,13,-15,-31],[211,287,45,17,6,-13,-23],[207,279,48,1,1,0,-1]]);
}

// 金珠采用深金底、奶黄高光和偏心反光点，小尺寸下仍能辨别相邻珠节。
function bead(a,center,r,skin=a.bind,edge=1.49){
  const [x,y,z]=center;
  a.oval(center,[r,r*1.075,r],{color:paint(0xab532b,0xffcc72,.045),skin,edge,ink:caramel},13,9);
  a.oval([x-r*.159,y-r*.29,z+r*.893],[r*.306,r*.338,r*.183],{color:0xffedce,skin},8,5);
}

// 吊饰在两处关节间平滑过渡，珠链与长坠始终贴合。
function chain(a) {
  // 上段珠串与末端水滴之间交叉淡化两组权重。
  const skin=([x,y,z])=>between('Earring','Tassel',smooth(299,341,y));
  a.part('Pendant',skin);
  const path=[[184,247,67],[191,269,67],[195,285,61],[198,303,53],[201,320,47],[204,345,41],[206,375,36]];
  a.line(path,2.21,0x93412a,skin,{sides:7,steps:20});
  for(let i=1;i<5;i++)bead(a,path[i],i===1?5.8:6.91,skin,1.97);
  for(const [x,y,z] of [[204,342,42],[206,371,37]]){
    a.loft([[-16,1.8,1.5],[-14,4.23,4.73],[-9,5.13,5.6],[8,7.4,7.5],[13,6.7,6.8],[15,3.73,3.79],[15.7,.1,.1]]
      .map(([h,w,d])=>[h+y,w,d,z-h*.097,x+h*.092]),{
      color:(p,n,u,v)=>blend(rgb(0xc57139),rgb(0xffdd8c),.21+.24*n[1]+.45*n[2]-.27*n[0]),edge:2.39,ink:caramel},16,14);
    a.oval([x-1,y-2,z+6.01],[1.89,8.1,1.25],{color:0xffefbd},10,7);
  }
}

// 从发根到发夹保留一个圆形底托，花饰在侧视也有着力点。
function buildHeadwear(a){
  ribbons(a);
  a.part('Sunburst');
  a.oval([145,210,80],[28,31,24],{color:paint(0x3b2932,0x714e45,.13),edge:2.01,ink:espresso},21,12);
  flower(a,[147,208,101],56.88,.745,10);
  chain(a);
}

return {bead,buildHeadwear,flower};
})();

// 封装 hair 部件。
const CG_hair=(()=>{
const {TAU,PI,abs,sin,cos,min,max,pow,sqrt,mix,blend,rgb,section,curve,smooth,bell,between,add,unit,sub,mul,cross} = CG_atelier;
const {sides} = CG_rig;

// 横截面依次记录高度、发冠半径、朝向面部的最前点与后脑的最后点。分缝向一侧略偏。
const volume=[
 [60.8,.15,-6,-6.2],[61.5,25,7,-23],[64,46,21,-47],[68,65,33,-68],
 [78,89,54,-99],[90,109,72,-119],[100,121,87,-134],[120,141,110,-155],[140,156,128,-170],
 [161,169,143,-182],[180,181,155,-191],[199,190,165,-198],[223,199,176,-206],
 [250,206,183,-210],[272,210,185,-214],[294,213,181,-217],[309,214,173,-218],
 [325,215,159,-218],[358,214,151,-224],[386,211,141,-223],[439,203,127,-210],[490,177,115,-154],[516,158,108,-136]
];
// 每个控制点为发根周向角和落笔高度。中间的三道尖角组成刘海分叉。
const falls=[
 [-PI,508],[-2.65,486],[-2.18,494],[-1.66,468],[-1.32,363],[-1.09,353],
 [-.82,326],[-.644,304],[-.565,291],[-.498,282],[-.432,261],[-.378,237],[-.323,207],
 [-.307,264],[-.247,284],[-.202,304],[-.167,314],[-.117,326],[-.067,328],[-.058,321],
 [.029,329],[.084,330],[.129,330],[.136,318],[.156,325],[.173,291],[.204,262],[.245,204],
 [.293,230],[.362,250],[.47,277],[.575,297],[.676,305],[.809,330],[.997,342],[1.16,341],[1.46,351],
 [1.98,486],[2.44,491],[2.84,487],[PI,508]
];
// 在顶点色里调和蜜杏色亮面、赭红色背光和栗色的下层发束，减少塑料反光。
function amber(light) {
  const a=blend(rgb(0x7b3c3e),rgb(0xdf846c),smooth(-.12,.59,light));
  return blend(a,rgb(0xffae91),smooth(.50,.998,light));
}

// 发冠和背发在交界处采样同一组暖色和发丝。颜色受局部空间位置控制，接头转动后也能衔接。
function rootTint([x,y,z],color) {
  const side=smooth(-8,-89,z),mask=side*smooth(229,385,y)*smooth(553,436,y);
  const wave=x-12*sin(y*.025)*cos(x*.053);
  const flare=.11*bell(wave-54,18)+.08*bell(wave+115,18)+.045*cos(wave*.088);
  const groove=.12*bell(wave+76,4.7)+.19*bell(wave-108,5.4)+.17*bell(wave-1,5.7);
  const height=.789-.057*y/450-.102*abs(x)/213+flare-groove;
  return blend(color,amber(height),mask);
}

// 发缝两侧分量不同。保留侧面刘海与眼睛间的小凹角，头顶向中间轻微下凹。
function scalp(theta,y,offset=0){
  const [,r,f,back]=section(volume,y),h=cos(theta),p=abs(theta);
  const middle=(f+back)/2,sgn=sin(theta),k=smooth(80,254,y);
  const line=bell(theta+.319,.025)+bell(theta-.244,.029)+.79*bell(p-.741,.046);
  const volumeBias=1.87*k*cos(theta*7.1+.13*sin(y*.032))-2.9*k*line;
  const x0=-8.7+3.85*smooth(157,382,y);
  const x=x0+(r+offset+volumeBias*.55)*sgn;
  const valley=6.62*bell(x+8.7,16)*smooth(104,63,y);
  const front=smooth(.14,.69,h);
  const pull=(2*bell(p-.279,.21)+31*bell(p-.653,.213))*smooth(220,316,y)*front;
  const z=middle+((f-back)*.5+offset+volumeBias)*h-pull-27*bell(theta-1.04,.31)*smooth(243,334,y);
  const wrap=smooth(237,321,y)*smooth(.85,.51,p);
  const adjust=-18*wrap*bell(theta+.16,.21)+8.5*wrap*bell(p-.394,.068);
  // 顶部增加弧度，额前保留两只眼睛之间短短的齐刘海。
  const low=smooth(170,327,y),high=38.6-.054*(y-61);
  const cut=30.3*low*smooth(119,37,abs(x))*smooth(120,152,z);
  const broad=1-.141*smooth(119,67,abs(x))*low*smooth(80,156,z);
  return [x*broad+4.1*bell(y-110,71),y+valley+high-cut,z+adjust];
}
// 经线末端向内翻折，发梢从侧面看也具有厚度。
function cap(t,v) {
  const end=section(falls,t)[1],s=smooth(.915,1,v);
  const y=60.8+(end-60.8)*pow(min(1,v/.924),1.81);
  let p=scalp(t,y);
  if(s>0){
    const r=smooth(.32,1.23,abs(t));
    p=[mix(p[0],-6,s*(.039+.41*r)),p[1]-s*(15+49*r),p[2]*(1-s*(.31+.235*r))];
  }
  return p;
}
// 发梢逐渐把控制权交给刘海骨。两侧贴脸的鬓发由单独的关节控制。
function capSkin([x,y,z]) {
  return between('Head','Fringe',smooth(126,290,y)*smooth(90,164,z)*smooth(173,65,abs(x)));
}
// 根部分成大束，借宽笔面和深色窄线同时描出凹槽。
function capPaint([x,y,z],n,u,v) {
  y-=27;
  const t=(u-.5)*TAU-.48*sin(u*TAU-PI),k=abs(t),h=cos(t);
  const side=smooth(.39,.88,abs(n[0])),front=smooth(0,.8,h);
  const groove=(bell(t+.317,.022)+bell(t-.245,.024)+.7*bell(k-.735,.041))*front;
  const line=bell(t-.095-.095*sin(y*.015),.013)+bell(t+.477,.013)+bell(k-1.025,.018)+bell(k-1.408,.018)
    +bell(k-1.92,.018)+bell(k-2.34,.013)+bell(k-2.79,.022);
  const streak=smooth(85,178,y)*(.036*cos(22*t+.76*sin(y*.016))+.034*cos(33*t+.42*sin(y*.036)));
  const part=bell(x+9,23)*bell(y-80,17);
  const fall=smooth(230,438,y),back=smooth(-90,-191,z);
  let tone=.828+.063*n[1]-.025*n[0]-.179*side+.033*abs(n[2])-.159*fall-.28*part+streak;
  tone+=.055*bell(y-196,69)-.142*bell(y-101,17);
  tone-=(.274*groove+.067*line)*smooth(89,166,y)+.36*smooth(.918,1,v);
  tone-=.145*smooth(325,445,y)*back;
  let c=amber(tone);
  c=blend(c,rgb(0xffd6b6),.30*bell(y-181+25*abs(sin(t)),36)+.33*bell(y-70,6)+.129*bell(y-239+34*cos(6*t),78)*pow(cos(14*t+.68*sin(y*.016)),4));
  return rootTint([x,y+27,z],c);
}

// 把画稿中的不规则碎光画在曲面上。角度坐标跟随发束朝向，使侧面和背面也有连续的反光。
function shine(a,control,alpha=.77) {
  a.surface(27,6,(u,v)=>{
    const [theta,top,bottom]=curve(control,u);
    const p=scalp(theta,mix(top,max(top+.28,bottom),v),.97);
    return [p[0],p[1]-.33,p[2]];
  },{wrap:false,color:(p,n,u,v)=>blend(rgb(0xffaf96),rgb(0xffdfcf),alpha*(.64+.27*v+.09*sin(u*PI)))});
}
// 绘制分缝的宽窄变化，发根两侧的扇形阴影随头部转动。
function partLine(a,path,back=false){
  const sign=path.at(-1)[0]<path[0][0]?-1:1;
  a.surface(36,5,(u,v)=>{
    const [x,h,w]=curve(path,u),y=h+w*(v*2-1);
    const [,r]=section(volume,y);
    const k=Math.asin(min(.996,max(-.996,(x+8.7)/r)));
    const p=scalp(back?PI-k:k,y,1.46);
    return [p[0],p[1]-.79,p[2]];
  },{wrap:false,reverse:(sign<0)!==back,color:(p,n,u,v)=>blend(rgb(0xa35550),rgb(0xe28a76),.071+.41*v+.41*u)});
}
// 用发面的经线补上中缝和发丝，笔触逐渐从发根到梢端收细。
function capStroke(a,t,from,to,w,shade,sway=0) {
  const path=[];
  for(let i=0;i<=27;i++){
    const f=i/27,r=t+sway*sin(PI*f),y=mix(from,to,f);
    const q=scalp(r,y,.91);
    path.push([...q,.047+w*pow(sin(PI*f),.64)]);
  }
  a.line(path,w,shade,a.bind,{sides:6,steps:37});
}
// 从头顶分缝到耳际连续放样，真实的刘海下缘略向内收。
function crown(a) {
  a.part('Hair_Crown',capSkin);
  // 两鬓保留深栗色粗线，透在皮肤前的发梢使用柔和的赤褐色细线。
  a.surface(208,63,(u,v)=>cap((u-.5)*TAU-.48*sin(u*TAU-PI),v),{color:capPaint,
    edge:(p,n,u,v)=>4.44-1.12*smooth(.72,.92,v)*smooth(-45,110,p[2]),
    ink:p=>blend(rgb(0x512e38),rgb(0x914440),smooth(22,137,p[2])*smooth(154,267,p[1]))});
  // 两个内角加密落笔，便于低面数版本保持尖锐清晰的刘海缺口。
  for(const [t,start,end,w,bend] of [[-.318,93,209,2.53,-.005],[.245,92,203,2.24,.003],[-.728,112,314,1.9,-.039],[.745,129,316,2.13,.02]]){
    capStroke(a,t,start,end,w,0xbc6558,bend);
  }
  for(const s of [-1,1]){
    capStroke(a,s*1.044,109,280,1.25,0xffc29f,s*.052);
    capStroke(a,s*1.422,107,294,1.24,0xffc29f,-s*.063);
    capStroke(a,s*1.87,131,330,1.49,0xd57863,-s*.07);
    capStroke(a,s*2.34,104,356,1.61,0xffc29f,s*.05);
    capStroke(a,s*2.793,97,280,1.42,0xdc8771,s*.021);
    partLine(a,[[-9,93,.1],[-9+s*9,87,4.9],[-9+s*26,85,5.3],[-9+s*47,91,4.05],[-9+s*68,103,2.91],[-9+s*98,133,.1]]);
    partLine(a,[[-8,94,.1],[-8+s*12,87,4.8],[-8+s*27,88,4.3],[-8+s*55,99,3.31],[-8+s*85,124,.15]],true);
  }
  // 在翻折处沿真实发缘压一线暖褐色，保证斜视时收笔仍连贯。
  for(const [from,to] of [[-.639,-.325],[-.321,.245],[.245,.666]]){
    const pts=[];
    for(let j=0;j<=62;j++){
      const f=j/62,t=mix(from,to,f),p=cap(t,.924);
      pts.push([p[0],p[1]-.18,p[2]+.13,.37+1.72*pow(sin(PI*f),.26)]);
    }
    a.line(pts,2.04,0x924746,a.bind,{steps:76,sides:7});
  }
  // 正面的刘海高光分成一块弧形亮面和几片小的杏色反光。
  shine(a,[[-.304,189,191],[-.268,166,203],[-.22,174,198],[-.13,180,211],[-.045,181,216],[.064,174,200],[.085,188,191]],.78);
  shine(a,[[.115,182,194],[.152,165,205],[.188,177,199],[.19,191,192]],.69);
  shine(a,[[-.639,176,181],[-.594,155,198],[-.54,165,192],[-.473,172,196],[-.382,168,178],[-.37,164,164]],.71);
  shine(a,[[.274,165,166],[.369,171,191],[.448,155,188],[.50,163,195],[.505,180,180]],.71);
  shine(a,[[-.973,150,153],[-.923,129,173],[-.841,145,162],[-.756,139,139]],.65);
  // 侧面和背面的反光略错开，避免整圈出现水平的高光条纹。
  for(const s of [-1,1]){
    // 为两侧的几片小高光定义起伏不同的上下边界。
    const spot=t=>[[t-.124,147,149],[t-.082,128,171],[t,144,182],[t+.081,141,169],[t+.121,135,136]];
    shine(a,spot(1.164*s),.45);
    shine(a,spot(1.927*s),.58);
    shine(a,spot(2.604*s),.73);
  }
  shine(a,[[2.889,173,176],[2.941,160,197],[3.01,173,191],[3.09,179,210],[3.2,176,216],[3.309,165,195],[3.354,174,187],[3.37,165,169]],.73);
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
    const bend=smooth(.58,.95,v)*.42;
    const thick=mul(unit([b[0]*bend,b[1]*bend,1-bend+b[2]*bend]),max(.055,q[6]));
    const val={c:q.slice(0,3),w,d:thick};cache.set(v,val);return val;
  }
  // 中间脊线与凹面也跟随整体曲率，让正反面都有实体感。
  return (u,v,push=0)=>{
    const {c,w,d}=slice(v),theta=u*TAU;
    const sine=sin(theta),cosine=cos(theta);
    const lip=1+.011*sin(3*theta+.85*sin(PI*v))*smooth(.12,.45,v);
    const point=add(c,add(mul(w,sine),mul(d,cosine*lip)));
    const normal=unit(add(mul(unit(w),sine),mul(unit(d),cosine)));
    const p=add(point,mul(normal,push));
    return [s*p[0],p[1],p[2]];
  };
}


// 上层柔顺地连入发根。下层由三段发骨依次接管，发梢横向的两条线使用相同权重。
function hairWeights(id,y) {
  if(y<434)return between('Head','Hair'+id,smooth(317,434,y));
  if(y<577)return between('Hair'+id,'HairMid'+id,smooth(434,577,y));
  return between('HairMid'+id,'HairTip'+id,smooth(577,703,y));
}
// 正面垂在左肩前的头发和背部大卷的驱动分开。
function curlWeights([x,y,z]) {
  return y<441?between('Head','Curl',smooth(354,441,y)):between('Curl','CurlTip',smooth(441,542,y));
}
// 在弯曲发束的实际曲面上放置笔触，头尾透明的感觉通过宽度渐变实现。
function stroke(a,point,skin,control,w,tint) {
  const path=[];
  for(let j=0;j<=32;j++){
    const f=j/32,[u,v]=curve(control,f);
    const p=point(u,v,.48);
    path.push([...p,.055+w*pow(sin(f*PI),.64)]);
  }
  a.line(path,w,tint,skin,{steps:39,sides:6});
}
// 每个截面用位置、半宽、半厚、横轴朝向和纵深倾斜定义，长发翻卷后也有完整的背面。
function strand(a,id,s,knots,kind,cols=28,rows=58) {
  const pin=kind==='fringe',face=pin||kind==='cheek',curl=kind==='curl';
  const fly=kind==='wisp',under=kind==='shade',back=kind==='back',rear=back||kind==='center';
  // 椭圆的宽轴由美术控制，厚轴沿空间曲率插值，避免发尾方向突然翻转。
  const controls=knots.map(([x,y,z,w,d,degree=0,dz=0])=>{
    const dy=face||curl||(fly&&knots[0][1]<200)?26.2-9.12*smooth(411,580,y):0;
    const dx=(s<0&&face?28*bell(y-336,69):s>0&&face?8*bell(y-310,42):0);
    return [x+dx,y+dy,z,w*cos(degree*PI/180),w*sin(degree*PI/180),dz,d];
  });
  const base=lockShape(controls,s);
  const sideView=kind==='silhouette';
  // 后发在根部顺着颅骨收进发冠，中段再逐渐向外起伏；面颊一绺从耳际翻向面前。
  function point(u,v,lift=0){
    const q=base(u,v,lift);
    const [x,y,z]=q;
    // 侧面的大卷使用沿耳后到肩背的局部横轴，让两边的轮廓都能看到完整回钩。
    if(sideView){
      const arc=bell(y-676,68);
      return [s*(z+2*arc-5*bell(y-613,45)),y,-s*x+arc*13];
    }
    if(!face&&!curl&&!fly){
      const top=1-smooth(315,476,y);
      q[0]*=1-(rear?.043:.083)*top;
      q[2]+=(under?53:rear?39:19)*top*smooth(9,-152,z);
      if(kind==='center')q[2]-=10*bell(y-486,65);
      if(kind==='back'&&abs(x)>100)q[2]-=10*bell(y-490,64);
      if(kind==='outer')q[0]-=s*24*bell(y-655,53);
      if(kind==='front')q[0]-=s*12*bell(y-633,45);
      if(kind==='outer'||kind==='front'){
        q[0]-=s*(13*bell(y-559,62)+9*bell(y-634,40))*smooth(161,235,abs(x));
      }
    }
    if(fly&&y>453&&knots[0][1]>220)q[0]+=s*(3.2*bell(y-564,66)-6*bell(y-635,45));
    if(face&&s>0){
      q[2]-=22.3*bell(y-331,61)+4.2*bell(y-386,27);
      q[0]+=4*bell(y-359,29);
    }
    return q;
  }
  const skin=curl?curlWeights:face?p=>between('Head','SideLock'+id,smooth(211,369,p[1])):p=>hairWeights(id,p[1]);
  // 内部绺纹以宽弧的高光为主。在两条相邻的大卷之间保留薄的暖色反光。
  function color(p,n,u,v){
    const angle=u*TAU,across=sin(angle),view=cos(angle),[x,y,z]=p;
    const towards=abs(view);
    const strandRidge=.097*bell(across+.09+.25*sin(v*7),.40);
    const micro=.026*sin(5*angle+1.9*v)+.022*sin(11*angle-.81*cos(7*v));
    const glow=.113*bell(y-579-39*across,56)+.093*bell(y-686-26*across,42);
    const top=.127*bell(y-257,101),rim=.133*bell(abs(across)-.76,.12);
    const root=under?.207:face?.55:curl?.54:fly?.45:rear?.43:.36;
    let light=root+.129*towards+.12*n[1]-.045*n[0]+.059*view+strandRidge+micro+top+rim+glow;
    if(!face&&!curl)light-=.138*bell(y-461,93)*smooth(-176,-48,z);
    if(rear)light+=.009-.132*view;
    if(sideView){
      light+=.117+.213*abs(across)-.034*view;
      light+=.088*bell(y-625+19*across,37);
    }
    // 宽亮面顺着波浪翻向高处，窄反光只在内卷顶部出现。
    if(!face&&!curl&&!fly&&!under){
      light+=.117*bell(across-.085+.35*cos(7*v),.31)*bell(y-623,142);
      light-=.11*bell(across+.8,.123)*bell(y-647,113);
    }
    // 以发绺层次区分深浅，前后两面的内卷都与受光面形成连贯的转折。
    if(!face&&!curl&&!fly)light-=.104*bell(y-630,130)+.202*(1-towards);
    if(kind==='front')light-=.136*smooth(196,116,abs(x));
    if(kind==='outer')light-=.076*smooth(196,136,abs(x));
    light-=.109*smooth(.87,1,v);
    const base=amber(light);
    let c=blend(base,rgb(0xffbf9d),(.16+.062*bell(y-626,119))*bell(across-.27+.32*cos(9*v),.225));
    const strandShadow=.188*bell(across+.71+.16*cos(v*8),.088)+.109*bell(across-.65,.078);
    c=blend(c,rgb(0x9e4b42),strandShadow*pow(sin(v*PI),.72));
    // 发根与头顶共用一段固有色，使从头顶分出的长束没有生硬的接缝。
    const scalpColor=amber(.819-.103*abs(n[0])-.071*smooth(242,425,y));
    const crownMix=rear||(!face&&!fly&&!curl&&z<0)?smooth(375,508,y):smooth(155,319,y);
    return rootTint(p,blend(scalpColor,c,crownMix));
  }
  // 厚描边只出现在外轮廓，面颊侧和发束搭接处压细并带暖色，避免一头硬墨线。
  function edge(p,n,u,v){
    const flow=smooth(.023,.28,v),inner=smooth(.33,.93,abs(n[2]));
    const w=fly?4.26:face?4.13:curl?4.18:rear?3.21:4.45;
    const fade=rear?smooth(340,490,p[1]):1;
    return w*(1-.33*inner)*flow*fade*(1-.06*smooth(.907,1,v));
  }
  // 侧面轮廓偏深，受光面的笔锋为杏红色。
  const ink=([x,y,z],n,u,v)=>blend(rgb(0x542e39),rgb(0xa75346),.1+.44*smooth(.10,.79,abs(n[2]))+.29*smooth(139,72,abs(x)));
  a.surface(cols,rows,point,{color,skin,reverse:s<0,edge,ink});
  if(fly||under)return;
  const rearSide=rear?.5:0;
  if(face&&s>0){
    // 在贴脸发尖接一段栗色内线，即使轮廓贴入皮肤也能看到笔锋。
    stroke(a,point,skin,[[-.18,.545],[-.207,.66],[-.188,.79],[-.213,.88],[-.224,.968],[-.23,.998]],1.78,0x73383b);
    stroke(a,point,skin,[[.164,.675],[.20,.778],[.215,.863],[.22,.922],[.245,.997]],1.74,0x71363d);
  }
  // 发面的窄亮边会跟随下摆的卷曲弧度，不在发尖处互相交错。
  stroke(a,point,skin,[[rearSide+.061,.22],[rearSide+.07,.421],[rearSide+.039,.62],[rearSide+.109,.84]],face?.92:1.37,0xffbf9d);
  if(!face){
    stroke(a,point,skin,[[rearSide-.11,.24],[rearSide-.083,.452],[rearSide-.116,.64],[rearSide-.089,.821]],1.41,0xb86453);
  }
}
// 鬓发先压在刘海外侧，再沿两颊向里收。左右轮廓分别依照正、侧面描出。
function sideHair(a){
  // 画面左侧短发的两层末梢错开，露出面颊的淡红。
  strand(a,'R',-1,[
    [112,127,47,3,4],[136,166,70,25,23,0,-14],[161,216,71,39,44,0,-24],
    [169,279,41,43,52,0,-29],[171,336,47,44,61,0,-32],[172,384,43,38,47,21,-27],
    [151,414,43,22,33,47,-19],[132,427,39,11,20,67,-9],[103,427,51,.12,.17,99]
  ],'cheek',28,58);
  strand(a,'R',-1,[
    [111,139,79,1.2,2],[134,185,99,15,17,0,-9],[147,235,95,26,26,0,-14],
    [157,288,41,25,30,0,-14],[151,332,33,26,32,5,-15],[150,367,24,22,21,19,-9],
    [148,386,29,12,19,49,-6],[139,394,9,6,10,73,-3],[126,395,-4,.14,.15,105]
  ],'fringe',29,54);
  strand(a,'L',1,[
    [96,130,64,3,5],[119,178,76,24,25,0,-10],[145,237,77,35,45,0,-26],
    [164,287,49,34,45,0,-13],[162,332,60,36,38,7,-18],[146,369,78,30,32,22,-12],
    [124,390,94,19,20,47,-1],[110,397,106,8,11,82,0],[99,396,115,.2,.14,113]
  ],'cheek',31,59);
  // 耳际两束细卷之间保留完整的镂空缝隙。
  strand(a,'R',-1,[
    [129,139,-3,2,3],[162,196,9,5,12,-24],[205,239,36,7,11,-28],
    [242,293,52,7,13,-24],[246,334,50,7,12,3],[239,362,44,7,10,24],
    [221,357,9,9,9,56],[186,360,-23,.12,.1,90]
  ],'wisp',16,51);
  strand(a,'R',-1,[
    [144,174,-22,1,2],[166,226,-1,12,14,-24],[178,279,43,13,17,-17],
    [199,323,52,14,22,-27],[222,355,40,12,18,-22],[230,390,20,8,13,0],
    [230,413,12,8,11,24],[211,426,14,6,8,73],[196,418,19,.12,.1,116]
  ],'wisp',21,54);
  // 肩前的标志性 S 形长卷，从发饰下方贴着披肩垂下，卷梢向外挑起。
  strand(a,'L',1,[
    [143,244,-4,2,2],[165,303,-5,25,33,0,-15],[176,361,-4,33,39,0,-9],
    [148,406,44,28,32,23,-13],[116,447,62,25,28,41,-11],
    [82,477,85,21,24,38,-9],[59,510,101,18.1,20,13,-4],
    [58,546,103,15,16,-15],[76,569,95,12,13,-56],[95,577,77,7,8,-93],
    [104,566,61,.1,.15,-139]
  ],'curl',27,74);
}

// 与大肥鱼和龙娘共用的弧形翘发有独立骨骼。根部从真实发缝内伸出。
function sprout(a){
  a.part('Ahoge','Sprout');
  a.sweep([[23,114,17,3.1,3.4],[35,98,5,6.9,7.77],[36,76,-10,10.06,10.3],
    [26,56,-17,10.5,10.9],[5,42,-11,9.32,10.9],[-24,34,5,6.77,8.6],
    [-54,38,32,4.87,5.66],[-77,56,58,.14,.23]],
    {color:(p,n,u,v)=>blend(rgb(0xa75a4a),rgb(0xffb48b),.52+.57*n[1]+.17*n[2]-.28*n[0]),
    edge:(p,n,u,v)=>4.23-.96*smooth(.82,1,v),ink:0x472a34},18,47);
}

// 披发的里层一直延伸到裙背。用独立的闭合截面为斜视和仰视补足发量。
function underHair(a) {
  const profile=[
    [219,.2,.2,-99],[282,149,73,-96],[337,177,75,-79],[397,182,82,-91],
    [458,182,94,-96],[517,181,90,-111],[588,192,76,-131],[649,202,68,-151],
    [693,189,43,-165],[713,158,32,-173],[722,113,14,-179],[728,.1,.1,-178]
  ];
  // 两侧发骨在背部中线交叉淡化，头部偏转时中间不裂开。
  function bind([x,y,z]) {
    if(y<334)return 'Head';
    const blendSide=smooth(-86,86,x),weights={};
    for(const [id,s] of sides){
      const joint=hairWeights(id,y),mixing=s>0?blendSide:1-blendSide;
      for(const [k,w] of Object.entries(typeof joint==='string'?{[joint]:1}:joint)){
        weights[k]=(weights[k]??0)+mixing*w;
      }
    }
    return weights;
  }
  a.loft(profile,{skin:bind,exponent:.83,edge:3.55,ink:0x66343b,
    // 弯向前侧的边缘压住外套后襟，后中部为裙摆和肩胛留出空间。
    warp:([x,y,z],t,v)=>{
      const f=sin(t*8+.027*y),arm=smooth(103,200,abs(x));
      const curve=smooth(448,726,y);
      return [x+sin(t)*f*7,y+cos(7*t)*smooth(572,740,y)*4,
        z-63*curve*smooth(161,28,abs(x))*smooth(-179,-67,z)+arm*(29*curve+18)+7*cos(t)*f];
    },
    color:([x,y,z],n,u,v)=>{
      const ripple=.087*sin(28*u+3.4*cos(y*.017))+.035*sin(67*u+2.3*sin(y*.014));
      return amber(.218+.075*n[1]+.088*abs(n[2])+.134*smooth(427,693,y)+ripple);
    }
  },68,48);
}
// 侧边分成内卷、主卷和两根外层游丝。两次反折弧度不同，轮廓处留下逐渐收尖的透光缝。
function waves(a,id,s){
  const right=s>0;
  // 靠内的一束留在手臂后方，深色的背光使白袖和长发彼此分开。
  strand(a,id,s,[
    [116,274,-66,5,6],[136,348,-53,54,50],[125,450,-56,58,44],
    [132,542,-53,49,49],[122,606,-65,48,42,11],[130,664,-107,39,36,-24],
    [158,718,-114,32,29,-27],[191,760,-104,19,19,-52],[215,777,-124,10,12,-89],
    [231,764,-131,.11,.13,-136]
  ],'shade',22,52);
  // 贴肩的一整绺先向里收，然后顺着手臂向外翻，尾梢在胸腰高度回钩。
  strand(a,id,s,[
    [143,256,-44,3,5],[162,319,-29,33,38,0,-15],[168,404,-18,37,47,0,-22],
    [146,469,-36,35,48,4,-25],[160,514,-39,34,42,-24,-21],
    [190,561,-64,41,44,-37,-16],[208,613,-80,44,48,-17,-6],
    [198,657,-85,39,43,13,4],[175,680,-77,33,34,45,0],[152,691,-70,16,19,77],
    [129,679,-64,.15,.17,119]
  ],'front',31,73);
  // 主卷在腰部形成宽大的 S 弧，尾端收笔向上。
  strand(a,id,s,[
    [163,260,-45,4,5],[184,329,-72,29,50,8,-16],[188,410,-59,34,59,2,-17],
    [177,488,-71,31,60,2,-19],[183,552,-116,42,63,-21,-12],
    [212,607,-147,36,64,-16,14],[208,653,-133,37,67,13,13],
    [193,700,-107,32,46,6,-3],[209,729,-134,24,36,-36,-8],
    [240,748,-141,18,24,-82,0],[261,739,-146,12,18,-128,4],[269,716,-153,.29,.43,-173]
  ],'outer',29,78);
  // 发际的游丝从肩部翻出。侧视时弧线绕向后方，不粘在手腕上。
  strand(a,id,s,[
    [163,306,-65,2,4],[185,374,-89,12,19,-7],[189,440,-117,13,16,-8],[212,492,-161,12,15,-34],
    [241,528,-177,9,13,-38],[249,557,-211,10,13,-9],[237,585,-211,9,14,18],
    [211,597,-182,8,13,57],[170,598,-156,.18,.24,91]
  ],'wisp',17,61);
  // 外轮廓的第二根环形碎发有意与上方错开，背面也可看见。
  strand(a,id,s,[
    [164,377,-117,1,2],[186,460,-125,15,20,-6],[179,520,-143,11,16,-16],
    [209,558,-132,14,20,-48],[254,586,-159,13,17,-31],[272,621,-239,13,15,-13],
    [274,656,-237,11,14,6],[253,685,-216,9,14,36],[226,701,-184,8,12,73],
    [188,692,-158,7,11,103],[168,671,-142,.14,.13,131]
  ],'wisp',18,72);
  // 发束先沿耳后下落，越过肩膀以后绕向后方，最后在腰下向前回钩。
  strand(a,id,s,[
    [64,284,152,3,4],[50,356,173,36,22,7,-9],[44,424,178,40,31,8,-8],
    [58,511,176,45,42,-15,1],[112,557,183,41,50,-46,2],
    [171,589,196,46,52,-38,3],[169,643,198,44,47,7,-2],
    [153,675,203,39,40,38,-3],[120,699,206,29,35,58,-4],
    [89,709,212,16,20,90,1],[76,704,214,7,11,118,0],[66,694,214,.21,.32,143]
  ],'silhouette',30,75);
  // 后脑两侧的大卷从帽形发根滑出，宽度向下逐渐增大，末端转向外侧。
  strand(a,id,s,[
    [94,224,-108,1,3],[122,312,-133,41,45,0,25],[119,394,-136,55,52,0,31],
    [128,466,-145,59,53,-7,28],[158,510,-150,53,48,-32,24],
    [183,555,-158,46,55,-25,14],[183,616,-169,46,57,11,3],
    [157,672,-156,48,48,26,-9],[149,713,-151,42,45,-14,-11],
    [179,753,-151,30,34,-42,3],[207,766,-149,16,22,-86,6],
    [231,756,-148,.22,.19,-134]
  ],'back',29,76);
  // 主发束之间是略暗的内层，后中线不留空洞。
  strand(a,id,s,[
    [32,328,-135,2,2],[51,415,-159,55,39],[69,524,-165,61,46],
    [54,613,-167,62,45,8],[52,672,-173,52,46,-15],[76,722,-177,39,30,-32],
    [118,748,-177,14,18,-73],[140,740,-164,.1,.2,-111]
  ],'shade',23,48);
}
// 后中线的两大卷错开收尾，保留修订稿左右不对称的波浪与内钩。
function rearPart(a) {
  strand(a,'L',1,[
    [18,196,-130,2,2],[51,272,-168,45,37,0,8],[54,362,-179,61,40,4,12],
    [35,429,-180,59,42,7,14],[50,506,-181,54,46,-19,9],
    [88,557,-203,58,46,-43,8],[112,605,-201,52,50,-14,5],
    [97,647,-198,49,42,19,13],[78,687,-200,47,43,8,9],
    [75,717,-201,35,41,42,0],[53,749,-189,23,29,67,0],
    [29,751,-187,11,18,102],[20,741,-180,.12,.13,139]
  ],'center',32,87);
  strand(a,'R',-1,[
    [32,198,-134,1.2,2],[53,277,-164,46,36,0,11],[63,359,-171,62,41,8,18],
    [31,440,-176,61,47,15,16],[42,509,-191,59,44,-16,15],
    [87,574,-210,55,39,-39,9],[110,621,-205,46,47,-12,1],
    [109,676,-201,45,45,13,2],[88,704,-200,38,43,43,-2],
    [43,725,-218,32,39,74,-2],[16,715,-218,19,26,105,0],[-3,689,-207,.11,.1,145]
  ],'center',32,89);
  strand(a,'R',-1,[
    [2,329,-164,1,2],[2,407,-181,28,27],[14,488,-180,44,38,-13],
    [21,563,-196,48,42],[8,615,-199,32,33,-6],[32,663,-201,28,28,-33,2],
    [69,681,-208,16,17,-75],[90,670,-208,.16,.2,-119]
  ],'back',24,59);
  strand(a,'L',1,[
    [26,414,-164,4,5],[-6,483,-171,42,33],[-9,549,-175,52,36,11,4],
    [22,598,-184,56,38,31,5],[43,647,-194,51,44,6,5],[31,693,-207,38,36,-29,3],
    [17,723,-208,27,31,-52],[-13,744,-198,15,20,-84],[-39,740,-178,.17,.16,-138]
  ],'center',26,63);
}

// 控制前发、刘海、长卷和头顶翘发的编辑分组。
function buildHair(a){
  // 发夹下的头发压入约一个缎带厚度，给蝴蝶结和珠链留出立体空间。
  a.fit=([x,y,z])=>{
    const behind=smooth(-117,-12,z)*smooth(135,185,x)*smooth(154,237,y)*smooth(458,379,y);
    const tuck=smooth(23,79,z)*smooth(72,141,x)*bell(y-242,45);
    const inward=smooth(-174,-214,x)*bell(y-337,57)*smooth(-135,-34,z);
    return [x-21.3*behind+15*inward*smooth(-244,-221,x),y,z-14*behind-26*tuck];
  };
  crown(a);
  sprout(a);
  a.part('Hair_Locks');sideHair(a);
  a.part('Hair_Flow');underHair(a);
  for(const [id,s] of sides)waves(a,id,s);
  rearPart(a);
  a.fit=null;
}

return {buildHair};
})();

// 封装 outfit 部件。
const CG_outfit=(()=>{
const {sin,cos,TAU,PI,abs,min,max,pow,blend,rgb,curve,sqrt,bell,smooth,mix,paint,between,sp} = CG_atelier;
const {sides} = CG_rig;
const {flower,bead} = CG_crown;

// 奶白、巧克力和橘色分层。布料的反光小于发夹瓷釉，金线保留暖白窄边。
const ink=0x482c35,thread=0xa66b55,apricot=0xff9557,biscuit=0xffdfaa;
const ivory=paint(0xc3968d,0xfff7f0,.134);
const silk=paint(0xcfaca4,0xfffaf3,.142);
const cocoa=paint(0x261c26,0x715654,.061);
const velvet=paint(0xb74d30,0xff9b5e,.098);
const gold=paint(0xb46737,0xffdc83,.166);

// 躯干按照颈、胸、腰和骨盆的实际高度渐变分配权重。
function trunk([x,y,z]){
  return y<544?between('Chest','Spine',smooth(514,544,y)):between('Spine','Pelvis',smooth(544,583,y));
}
// 让一条线依附在实际的曲面上，裙边和袖口缝线在扭动时不脱离布面。
function pathTrim(a,fn,amount,r,color,skin=a.bind,axis=[0,1,0],loop=false){
  const p=[];
  for(let i=0;i<amount+(loop?0:1);i++)p.push(fn(i/amount));
  a.line(p,r,color,skin,{steps:amount,sides:6,axis,loop});
}
// 把窄幅织带的裁口滚向背面，局部弧度决定反光和收束。
function band(a,profile,col,edge=2.72,trimColor=ink){
  a.surface(18,22,(u,v)=>{
    const [x,y,z,w,h,r=0,b=0]=curve(profile,v),t=TAU*u;
    return [x+w*sin(t),y+r*sin(t),z+b*sin(t)+h*cos(t)];
  },{color:col,edge,ink:trimColor});
}
// 贴合曲面的花瓣按中心、宽度和长度放样，精度降低时仍保持尖端和圆瓣。
function petal(a,map,angle,r,len,spread,fill,skin=a.bind){
  const sn=sin(angle),cs=cos(angle);
  a.surface(7,6,(u,v)=>{
    const s=TAU*u;
    const w=(.009+sin(v*PI)*(.68+.54*v))*spread*sin(s);
    const d=r+len*v;
    return map(sn*d+cs*w,-cs*d+sn*w,.09+(.033+.58*sin(PI*v))*cos(s));
  },{reverse:true,color:fill,skin});
}
// 四瓣小花与八瓣肩花共用同一套针脚。每朵都会按局部法线转弯。
function blossom(a,map,number,r,tint,skin=a.bind,round=true){
  for(let i=0;i<number;i++)petal(a,map,i*TAU/number,round?r*.12:r*.182,r*(round?.9:.74),
    r*(round?.163:.22),tint,skin);
  a.oval(map(0,0,.46),[r*.104,r*.104,r*.102],{color:round?0xffcf88:tint,skin},8,5);
}
// 白色褶皱衬衫、腰部里层和颈部连续相接。静止时衣领刚好接到下巴。
function upper(a) {
  a.part('Bodice','Chest');
  a.loft([[415,16,17,-19],[444,21,21,-28],[470,22,22,-28],[479,38,32,0],[495,38,31],[500,4,4]],
    {skin:p=>between('Neck','Chest',smooth(445,498,p[1])),tone:1,color:paint(0xd48271,0xffddd4),edge:3.42,ink},26,16);
  a.loft([[478,24,26],[481,44,39],[502,67,54],[521,69,62,4],[544,62,67,7],[559,59,62,5],
    [581,58,58,3],[606,72,62,1],[644,81,64,-4],[674,81,68,-9],[698,61,52,-11],[704,.2,.2,-11]],
    {skin:trunk,color:(p,n,u)=>blend(rgb(0xcdaaa8),rgb(0xfff8f1),.67+.16*n[2]+.17*n[1]-.08*n[0]+.074*cos(u*TAU*14)),
    warp:([x,y,z],t)=>[x,y,z+1.53*cos(t*14)*bell(y-544,52)],edge:3.3,ink},54,31);
  for(const s of [-1,1]){
    for(const x of [8.5,24]){
      a.line([[x*s,493,54,.37],[x*s,515,64.2,1.52],[x*s,541,75-.114*x,1.73],
        [x*.9*s,559,68-.067*x,1.47],[x*.87*s,571,65,.5]],1.34,0xc9a399,trunk,{steps:17});
    }
  }
  bead(a,[0,553,73],2.13,trunk,.32);
}

// 披肩从前中线向后包覆肩膀。两条橙边和肩花与披肩共用曲率和蒙皮。
function cape(a){
  // 披肩的褶影沿肩部向外展开，领口下方压暗半级。
  const color=([x,y,z],n,u,v)=>{
    const ripple=.057*sin(25*u+1.63*v)+.042*cos(41*u);
    return blend(rgb(0xcaa398),rgb(0xfff8ef),.854+.136*n[1]+.094*n[2]-.056*n[0]+ripple-.39*bell(y-485,19));
  };
  a.part('Capelet','Chest');
  // 两侧披肩下沿随肩关节轻微抬起，颈部维持原位。
  const skin=([x,y])=>between('Chest',x>0?'ArmL':'ArmR',.51*smooth(37,102,abs(x))*smooth(481,549,y));
  // 横向角从前中向后递增，纵向从领口到披肩下缘。
  function drape(t,v,extra=0){
    const k=sin(t),l=cos(t);
    const wide=43+79*v+1.93*sin(PI*v)+extra;
    const deep=45+42*v+6.1*sin(PI*v)+extra;
    return [wide*k,475+v*(84-15*k*k)+1.1*cos(5*t)*v,deep*l+1.5+1.07*sin(4*t)*v];
  }
  // 完整的背片在后背相连，胸口敞开，显露胸针与领带。
  function panel(f,v,push=0){
    const cut=.095+.225*v;
    return drape(cut+f*(TAU-2*cut),v,push);
  }
  a.surface(94,19,(u,v)=>panel(u,v),{wrap:false,skin,color,edge:3.31,ink});
  for(const [v,r,c] of [[1,2.87,ink],[.918,1.88,apricot],[.869,.67,0xffcc94]]){
    pathTrim(a,f=>panel(f,v,1.01),86,r,c,skin);
  }
  for(const s of [-1,1]){
    const u=s>0?0:1;
    pathTrim(a,f=>panel(u,f,1),16,2.2,0x70423c,skin,[0,0,1]);
    pathTrim(a,f=>panel(u+s*.005,f,.97),16,1.17,0xffac74,skin,[0,0,1]);
    // 侧面也有一枚八瓣花，沿披肩向外的弧面展开。
    for(const [t,v,r] of [[.988,.653,16.08],[.532,.809,5.1],[1.876,.79,4.3],[2.318,.764,5.73]]){
      // 侧面花纹根据肩部倾角修正形状，防止花瓣挤成细线。
      const map=(x,y,h)=>drape(s*(t+(x-.82*y)/(42+45*v)),v+(y+.174*x)/79,1.61+h);
      blossom(a,map,r>10?8:4,r,r>10?0xf4864a:0xffae74,skin,r>10);
    }
  }
  // 短领褶用一圈波形实体收边，凸面受光，凹面留出布料阴影。
  a.loft([[470,24,23,1],[475,36,32,3],[477,62,46,10],[485,70,53,12],[497,60,58,15],
    [508,45,56,15],[514,30,53,17],[516,20,48,17],[512,14,41,12],[491,14,34,12]],{
    warp:([x,y,z],t,v)=>{
      const p=cos(14*t),wave=3.16*p*sin(PI*v);
      return [x+wave*sin(t),y+9-10*pow(sin(t),2)*sin(PI*v)+wave,z+wave*cos(t)];
    },edge:2.5,ink:0x895852,color:(p,n,u)=>blend(rgb(0xc39a92),rgb(0xfff4e7),
      .59+.172*n[1]+.162*n[2]+.213*cos(14*u*TAU))},58,26);
}
// 两片短黑领带随衣领的前弧向外放，领口缀小型放射花。
function brooch(a){
  a.part('Brooch','Chest');
  for(const s of [-1,1]){
    band(a,[[s*3,486,72,3,2,0,0],[s*9,502,77,9,4,0,0],[s*14,526,83,12,4,-3*s,0],
      [s*17,538,81,13,3,-5*s,0],[s*17,541,81,12,2,-5*s,0],[s*16,539,80,1,1,0,0]],cocoa,2.85);
    a.line([[s*7,537,85],[s*17,533,85],[s*28,529,83]],1.15,gold);
    a.line([[s*16,522,87,.15],[s*16,527,87,1.2],[s*16,530,87,.09]],1.2,biscuit);
    a.line([[s*11,527,87,.13],[s*16,526,87,1.31],[s*21,525,87,.15]],1.13,biscuit);
  }
  flower(a,[2,498,84],20.31,0,6,true);
}

// 泡泡袖收进斜裁腕带，袖口外散出一圈小荷叶边。
function arms(a) {
  a.part('Sleeves');
  for(const [id,s] of sides) {
    const b='Arm'+id,e='Elbow'+id,h='Hand'+id;
    // 袖筒从肩膀到肘部平滑过渡。
    const armWeight=p=>p[1]<529?between('Chest',b,smooth(473,520,p[1])):between(b,e,smooth(545,596,p[1]));
    // 腕带逐渐跟随手腕，避免袖口与掌心分离。
    const handWeight=p=>between(e,h,smooth(622,653,p[1]));
    // 局部坐标沿手臂轴线向下。袖口相对水平线倾斜，袖褶贯穿腕带上下。
    function alongArm(t,x,y,z,r,d,wave=0) {
      const sn=sin(t),cs=cos(t),fold=wave*(cos(t*9+.34)+.31*sin(6*t));
      return [s*(x+3.65*smooth(560,623,y)+.902*(r+fold)*sn),y-.432*(r+fold)*sn+fold*.38,z+(d+fold)*cs+25*smooth(543,642,y)];
    }
    const path=[[49,499,1,6,8,0],[60,515,0,17,26,0],[77,540,-1,24,36,.76],
      [88,558,-3,28,39,1.8],[104,577,-3,32,42,2.5],[110,587,-2,33,43,3.18],
      [113,596,-1,26.1,33,3.58],[115,601,0,20,28,2.37],[117,618,1,17,25,1],[119,625,1,6,8,0]];
    a.surface(42,23,(u,v)=>alongArm(u*TAU,...curve(path,v)),{
      color:(p,n,u,v)=>blend(rgb(0xc59e92),rgb(0xfff7ee),.742+.224*n[2]+.09*n[1]-.07*n[0]-.28*bell(v-.263,.126)+.081*cos(9*TAU*u)),
      skin:armWeight,edge:3.8,ink,reverse:s<0});
    // 斜裁腕带覆盖袖筒末端，双道细滚边压住缎面。
    function cuff(t,v,extra=0){
      return alongArm(t,114+8*v,599+19*v,3,24.75+extra+1.64*sin(v*PI),33.9+extra+2*sin(v*PI));
    }
    a.surface(34,8,(u,v)=>cuff(u*TAU,v),{skin:e,edge:2.54,ink:thread,reverse:s<0,color:silk});
    for(const v of [.013,.944])pathTrim(a,u=>cuff(u*TAU,v,.68),36,1.78,0xb9806b,e,[s*.45,1,0],true);
    // 四根交错绳带沿腕带表面斜穿，结点落在两条滚边上。
    for(const k of [-1,1])for(const j of [-1,1]){
      pathTrim(a,v=>cuff(k*.484+j*(v-.50)*.936,v,1.6+(j>0?.62:0)),10,1.65,0xa96c55,e,[0,0,1]);
    }
    // 开口从布边内卷到手腕，腕部旋转时能看到完整的里衬。
    const flare=[[121,616,3,21,29,1],[126,625,5,31,38,2.7],[131,636,6,37.2,40,3.42],
      [132,638,6,34.4,39.3,3],[132,636,7,24,26,2],[131,628,8,12,15,.3],[129,623,8,.1,.1,0]];
    a.surface(46,17,(u,v)=>{
      const t=u*TAU;
      const q=alongArm(t,...curve(flare,v));
      q[1]+=3*sin(9*t+.35)*bell(v-.44,.261);
      return q;
    },{color:(p,n,u,v)=>blend(rgb(0xc69b8d),rgb(0xfff9eb),.704+.172*cos(9*TAU*u)+.11*n[1]+.083*n[2]-.49*smooth(.40,.60,v)),
      skin:handWeight,edge:2.88,ink:0x764848,reverse:s<0});
    pathTrim(a,u=>{
      const t=TAU*u,q=alongArm(t,...curve(flare,.428));q[1]+=2.89*sin(9*t+.35);return q;
    },52,2.09,0x855455,handWeight,[s*.46,1,0],true);
  }
  a.part('Hands');
  // 小手与同系列角色保持近似比例，手腕留在袖口内，手指朝掌心轻收。
  a.fit=([x,y,z])=>{
    const s=x>0?1:-1;
    return [s*148+.82*(x-s*144),641+.888*(y-638),33+.86*(z-33)];
  };
  for(const [id,s] of sides){
    const skin='Hand'+id;
    // 指节与掌心由一片连续曲面组成，小拇指稍短，大拇指在身体一侧独立隆起。
    const shade=(p,n)=>blend(rgb(0xec9e91),rgb(0xffebe0),.59+.172*n[1]+.141*n[2]-.079*n[0]+.154*bell(p[1]-660,13));
    a.loft([[623,11,11,5,129*s],[644,18,15,6,135*s],[653,23.3,21.1,8,139*s],
      [662,23.8,22,8,140*s],[672,18.4,17,9,142*s],[677,9,11,8,142*s],[678,.2,.2,8,142*s]],
      {skin,color:shade,tone:1,edge:3.89,ink:0x492e36,
      warp:([x,y,z],t,v)=>[x+3.89*s,y+1.18*sin((x-s*140)*.427)*smooth(.42,.77,v)-1.7*sin(t)*s*smooth(.55,.75,v),z+26.5]},26,22);
    a.sweep([[135*s,642,39,5],[128*s,651,47,9.1],[126*s,660,48,9.7],[129*s,666,48,7.6],[135*s,665,45,.32]],
      {skin,color:shade,tone:1,edge:(p,n,u,v)=>2.45*smooth(1,.71,v),ink:0x693839},16,16);
    a.line([[131*s,662,56,.31],[135*s,666,55,1.38],[137*s,671,50,.27]],1.21,0xc27164,skin,{steps:9});
  }
  a.fit=null;
}

// 从腰围过渡到十二片裙骨。相邻两个扇区在缝线上使用完全相同的权重。
function dressSkin([x,y,z]) {
  const u=(Math.atan2(x,z)/TAU+1)%1*12,i=Math.floor(u);
  const f=smooth(586,681,y);
  return {Pelvis:1-f,['Skirt'+i]:f*(1-u+i),['Skirt'+(i+1)%12]:f*(u-i)};
}
// 外裙纵向轮廓为钟形，正后片比侧面略长。细密的小褶沿布面由浅入深。
function skirt(t,v,extra=0) {
  const l=sin(t),h=cos(t),nv=smooth(0,.9,v);
  const fold=cos(14*t+.43*sin(4*t)+.14*v),wave=cos(9*t+.27);
  const w=60+130*v-5.3*sin(PI*v)+nv*(3.82*fold+1.41*wave)+extra;
  const d=60+108*v+4.41*sin(PI*v)+nv*(4.79*fold+1.39*wave)+extra;
  const y=586+v*(209-20*l*l+1.09*wave+.88*fold);
  return [w*l,y,d*h+2.9];
}
// 下层荷叶褶向外展开，再向内翻回衬裙。起伏沿圆周错开，让布料有实际厚度。
function hemShape(t,v) {
  const l=sin(t),h=cos(t),wave=cos(30*t+.26*sin(5*t)),gather=cos(15*t-.73);
  const [w,d,y,f]=curve([[134,116,-33,1.5],[157,134,-11,2.1],[185,161,13,4.62],
    [197,177,22,6.12],[198,179,27,5.07],[183,173,32,4.51],
    [168,159,28,4.72],[148,138,19,4.1],[120,112,.28,3.56],[91,91,-29,2.3],
    [73,66,-69,1.21],[43,43,-101,.09],[.12,.12,-105,.01]],v);
  const depth=f*(wave+.31*gather);
  const length=795-20*l*l;
  return [(w+depth)*l,length+y+f*(.62*wave+.36*gather),2.9+(d+depth)*h];
}
// 记录每一片裁片的配色与角度范围，正面白色主片偏向左侧，其余部分在背面相接。
const cloth=[
  [-PI,'cream'],[-2.85,'orange'],[-2.607,'dark'],[-2.39,'cream'],[-2.08,'orange'],[-1.941,'dark'],
  [-1.681,'cream'],[-1.172,'orange'],[-.983,'dark'],[-.749,'orange'],[-.507,'cream'],
  [.242,'orange'],[.456,'dark'],[.592,'orange'],[.816,'dark'],[1.063,'cream'],
  [1.984,'orange'],[2.136,'dark'],[2.278,'cream'],[2.62,'dark'],[2.78,'orange'],[2.988,'cream'],[PI,'cream']
];
// 裁片色与立体褶皱共同决定颜色。橘色保留奶白反光，深色压成柔和的可可棕。
function panelColor(kind,t,v,n){
  const fold=cos(14*t+.43*sin(4*t)+.14*v);
  const rim=.087*pow(.5+.5*fold,2)-.098*pow(.5-.5*fold,4);
  const tone=.686+.117*n[1]+.147*abs(n[2])-.064*n[0]+rim-.32*bell(v-.08,.24);
  if(kind==='orange')return blend(rgb(0xc66036),rgb(0xff9f63),tone+.095);
  if(kind==='dark')return blend(rgb(0x251d28),rgb(0x614a4d),tone+.026);
  return blend(rgb(0xd1afa8),rgb(0xfff7f1),tone+.054);
}
// 刺绣沿裙摆逐瓣附着，背面同样排布纹样。小花下的滚边随裁片换色。
function embroidery(a){
  a.part('Embroidery',dressSkin);
  for(let i=0;i<cloth.length-1;i++){
    const [from,kind]=cloth[i],to=cloth[i+1][0];
    const color=kind==='cream'?0xff9b61:kind==='orange'?0xffdc9c:0xe7a354;
    const k=kind==='dark'?.922:.918;
    pathTrim(a,f=>skirt(mix(from,to,f),k,1.06),max(6,Math.ceil((to-from)*30)),kind==='dark'?.97:1.31,color);
    const amount=max(1,Math.round((to-from)*4.24));
    for(let j=0;j<amount;j++){
      const t=mix(from,to,(j+.5)/amount);
      const rad=kind==='dark'?6.49:8.07;
      // 用角度和高度的局部微分定位针脚，避免侧面的花朵被投影拉长。
      const map=(x,y,h)=>skirt(t+x/175,k-.043+y/(208-20*sin(t)**2),1.32+h);
      if(kind==='dark'){
        for(const bend of [-.94,0,.94])petal(a,map,bend,.82,bend?6.31:5.71,1.03,color);
        pathTrim(a,f=>map(0,f*7,0),5,.79,color,dressSkin,[0,0,1]);
      }else blossom(a,map,4,rad,color,dressSkin,false);
    }
  }
}
// 合并外裙、内里和褶边，缝线仍然可以独立修改颜色。
function gown(a){
  a.part('Dress',dressSkin);
  for(let i=0;i<cloth.length-1;i++){
    const [from,kind]=cloth[i],to=cloth[i+1][0];
    const count=max(5,Math.ceil((to-from)*27));
    a.surface(count,23,(u,v)=>skirt(mix(from,to,u),v),
      {wrap:false,color:(p,n,u,v)=>panelColor(kind,mix(from,to,u),v,n),
       edge:(p,n,u,v)=>3.48,ink});
    if(kind!=='cream'||cloth[(i+cloth.length-2)%(cloth.length-1)][1]!=='cream'){
      const dark=kind==='dark'||cloth[(i+cloth.length-2)%(cloth.length-1)][1]==='dark';
      pathTrim(a,v=>skirt(from,v,1.17),28,dark?1.73:1.31,dark?0x482c36:0xae5132,dressSkin,[cos(from),0,-sin(from)]);
    }
  }
  pathTrim(a,u=>skirt(TAU*u,1,.86),156,2.81,ink,dressSkin,[0,1,0],true);
  pathTrim(a,u=>skirt(TAU*u,.96,.96),153,.83,0xe7b799,dressSkin,[0,1,0],true);
  a.surface(202,22,(u,v)=>hemShape(TAU*u,v),{
    color:(p,n,u,v)=>{
      const t=u*TAU,wave=cos(t*30+.26*sin(t*5));
      const h=.739+.124*n[1]+.143*abs(n[2])-.025*n[0]+.155*wave-.20*bell(v-.124,.08)-.387*smooth(.471,.646,v);
      return blend(rgb(0xb88b82),rgb(0xfff2e6),h);
    },edge:3.46,ink:0x56333a});
  // 褶边的内收部位压一圈赭色细线，让暗部保留连续波形。
  pathTrim(a,u=>hemShape(TAU*u,.382),171,1.93,0x805049,dressSkin,[0,1,0],true);
  embroidery(a);
}

// 宽腰封由上下两道暗色滚边固定，左右肩形的短披片顺着钟形裙外扩。
function belt(a){
  a.part('Sash',trunk);
  a.loft([[558,51,59,6],[561,60,65,6],[564,61,67,6],[576,61,67,5],[586,63,67,6],
    [595,66,68,5],[599,65,67,5],[601,58,63,4]],{color:(p,n,u,v)=>{
      const k=.55+.174*n[2]+.133*n[1]-.095*n[0]+.097*cos(9*u*TAU)+.092*cos(3*PI*v);
      return blend(rgb(0x2d2128),rgb(0x675151),k);
    },edge:3.1,ink},49,16);
  for(const [y,w,d,z] of [[561,60,65,6],[580,62,67,5],[597,65,68,5]]){
    pathTrim(a,u=>[w*sin(TAU*u),y+.88*cos(TAU*u),z+d*cos(TAU*u)],46,y===580?1.4:2.01,ink,trunk,[0,1,0],true);
  }
  // 两侧的短饰片包住前腰。下端圆弧随裙摆扇区弯折。
  for(const s of [-1,1]){
    // 短披片的边界从腰封向两侧摊开，金线和布面使用同一参数。
    function hip(f,v,extra=0){
      const t=(.108+f*1.794+.978*v*(1-f))*s;
      const d=.004+v*(.268+.058*bell(f-.27,.34)-.257*smooth(.23,1,f));
      const p=skirt(t,d,8+extra+2.32*sin(PI*v));
      p[2]+=4.02*cos(t);return p;
    }
    a.surface(31,12,(u,v)=>hip(u,v),{color:cocoa,wrap:false,skin:dressSkin,edge:2.63,ink,reverse:s<0});
    pathTrim(a,u=>hip(u,1,.82),38,2.52,ink,dressSkin);
    pathTrim(a,u=>hip(u,.87,1.32),35,.98,gold,dressSkin);
    pathTrim(a,v=>hip(0,v,.73),19,2.32,ink,dressSkin,[0,0,1]);
    pathTrim(a,v=>hip(.041,v,1.31),18,1.1,gold,dressSkin,[0,0,1]);
  }
}
// 垂带在腰前交错搭接。腰部的黄金小链由彼此错转的椭圆环构成。
function accessories(a){
  // 腰结固定在腰封上，带梢的摆动由垂带骨控制。
  const skin=([x,y,z])=>between('Pelvis','Ribbon',smooth(579,641,y));
  a.part('Waist_Ribbons',skin);
  const blackLeft=[[19,583,76,4,3,0,-1],[16,607,85,10,4,-2,1],[15,642,105,12,4,-5,1],
    [15,670,121,12,3,-5,1],[14,675,122,11,2,-5,1],[14,674,121,1,1,0,0]];
  const orangeRight=[[21,585,77,3,3,0,0],[25,610,91,7,5,-1,0],[32,642,111,9,4,3,-1],
    [34,663,120,10,3,2,-1],[35,666,122,9,2,2,-1],[35,665,121,1,1,0,0]];
  const blackRight=[[23,581,75,4,3,0,0],[32,606,87,11,5,-4,-5],[43,631,98,13,5,-6,-7],
    [51,649,107,14,4,-6,-7],[51,651,107,13,2,-6,-7],[51,649,105,1,1,0,0]];
  const orangeLeft=[[20,583,84,3,2,0,0],[14,603,96,9,5,3,0],[9,626,111,13,5,4,2],
    [8,636,116,14,3,4,2],[8,638,116,12,2,4,2],[9,635,115,1,1,0,0]];
  for(const [profile,tint] of [[blackLeft,cocoa],[orangeRight,velvet],[blackRight,cocoa],[orangeLeft,velvet]]){
    band(a,profile,tint,2.7);
    // 细金边贴在黑缎正面和斜裁的末端。
    const [x,y,z,w,h,dy,dz]=profile[3];
    a.line([[x-w*.71,y-dy*.71-5,z-dz*.71+1],[x,y-5,z+2],[x+w*.71,y+dy*.71-5,z+dz*.71+1]],.94,gold);
  }
  a.part('Jewelry','Pelvis');
  // 细链从左边扣环自然下坠到低点，再挂回中央铆扣。
  function guide(t){
    const x=-44+66*t;
    return [x,591-15*t+15.1*sin(t*PI),9.9+Math.sqrt(71*71-x*x)+13*sin(t*PI)];
  }
  for(let i=0;i<11;i++){
    const t=(i+.5)/11,c=guide(t),before=guide(t-.01),after=guide(t+.01);
    const tilt=Math.atan2(after[1]-before[1],after[0]-before[0]);
    const axis=i%2?1.12:.31;
    pathTrim(a,u=>{
      const angle=TAU*u,b=cos(angle)*4.58,l=2.42*sin(angle)*cos(axis);
      return [c[0]+b*cos(tilt)-l*sin(tilt),c[1]+b*sin(tilt)+l*cos(tilt),c[2]+sin(axis)*sin(angle)*2.42];
    },13,1.09,gold,'Pelvis',[0,0,1],true);
  }
  bead(a,[22,575,79],5.89,'Pelvis',2.12);
  bead(a,[40,576,66],4.68,'Pelvis',1.73);
  bead(a,[-44,591,66],2.63,'Pelvis',1.11);
  // 独立挂坠骨在行走中多摆半拍，避免整条带子像硬片一样运动。
  const chain=[[40,578,68],[41,586,76],[43,597,82],[45,604,84]];
  a.line(chain,1.5,gold,'Charm');
  bead(a,chain[1],2.81,'Charm');
  bead(a,chain[2],4.43,'Charm',1.18);
  bead(a,chain[3],1.85,'Charm',.69);
}

// 组装橘色刺绣礼服。
function buildOutfit(a){
  upper(a);arms(a);cape(a);brooch(a);
  gown(a);belt(a);accessories(a);
}

return {buildOutfit};
})();

// 封装 steps 部件。
const CG_steps=(()=>{
const {PI,TAU,sin,cos,bell,mix,sp,smooth,paint,blend,rgb,curve,between} = CG_atelier;
const {sides,legAxis} = CG_rig;
const {bead} = CG_crown;

// 膝盖和脚踝都采用连续权重，短袜跟随踝关节弯曲，不随肤色变化。
function leg(a,id,s) {
  const thigh='Thigh'+id,knee='Shin'+id,foot='Foot'+id;
  // 坐下时膝部和鞋口两侧都保留一段柔软的过渡。
  const skin=p=>p[1]<815?between(thigh,knee,smooth(742,807,p[1])):between(knee,foot,smooth(844,869,p[1]));
  const offset=legAxis(s);
  // 对称构造双腿，通过偏心量对齐角色重心。
  const forms=nodes=>nodes.map(([y,w,d,z,x])=>[y,w,d,z,x*s+offset]);
  a.loft(forms([[650,21,22,0,43],[687,45,45,0,46],[733,42,44,1,48],[760,38,38,2,50],
    [779,35.1,36.3,1,51],[808,33.5,36,-2,52],[829,31.1,35.2,-1,52],[849,28.21,29.6,-1,50],
    [872,25,27,-1,49],[887,18,21,-1,49],[891,.1,.1,-1,49]]),
    {skin,tone:1,color:(p,n)=>blend(rgb(0xe4988a),rgb(0xffecdd),.61+.15*n[1]+.11*n[2]-.41*bell(p[1]-823,16)),
    edge:3.87,ink:0x4c3036},26,25);
  // 奶白色内衬在裙下连到膝盖，避免坐姿露出空洞。
  a.loft(forms([[634,29,30,0,43],[677,48,46,0,44],[707,48.6,46.8,1,45],[740,44,47,2,48],
    [768,42,43,2,50],[775,38.7,39,2,51]]),{skin,color:paint(0xb28b82,0xffede1),edge:1.46,ink:0x80544d},22,12);
  a.loft(forms([[839,27,28,-1,50.2],[841,30.1,32,-1,50.2],[845,30,33.2,-.5,50.08],
    [854,28.86,32.03,-.91,50],[866,27.1,31,.42,49],[880,24.5,33,3,49],[886,12,19,3,49],[887,1,2,3,49]]),
    {skin,color:(p,n)=>blend(rgb(0xe0b3a9),rgb(0xfff8ef),.65+.22*n[2]+.125*n[1]-.24*bell(p[1]-841,4.81)),
    edge:2.86,ink:0x50343b},26,15);
}
// 鞋面、脚背搭带、后跟、鞋底单独放样。脚尖抬起时只弯前掌。
function shoe(a,id,s) {
  // 搭带与鞋跟跟随脚踝，前掌接近脚尖时逐渐转交趾骨。
  const skin=p=>between('Foot'+id,'Toe'+id,smooth(22,51,p[2]));
  const ink=0x36232e,x0=50*s+legAxis(s),leather=paint(0x391e24,0x875e50,.045);
  // 鞋楦前宽后窄，侧面露出脚背上的浅色袜子。
  function form(t,r,f,dy) {
    const l=cos(t);
    const x=x0+(32.36+5.55*l)*sp(sin(t),.94)*r-2.18*s*l;
    const y=dy+f*(11.58*l+3.18+2.03*sin(t)*sin(t));
    return [x,y,4.02+49.9*sp(l,.95)*r];
  }
  const profile=[[.012,0,899.5],[.678,0,898.8],[.924,.023,897.54],[1.002,.078,893.35],[1.03,.18,885],
    [1.011,.551,878],[.953,1,866.51],[.873,1.27,861],[.798,1.31,861.1],[.72,1.26,866],[.1,1.39,884]];
  // 浅口深棕皮鞋，明暗交界处保留一小块鞋头反光。
  a.surface(38,19,(u,v)=>form(TAU*u,...curve(profile,v)),{reverse:true,skin,
    edge:3.66,ink,color:(p,n,u,v)=>blend(rgb(0x3b242d),rgb(0x926754),
    .383+.23*n[1]+.149*n[2]-.11*n[0]+.129*bell(v-.524,.159)+.21*bell(p[0]-x0+8,11)*bell(p[1]-886,7))});
  // 前掌和后跟分别落地，中间收出一段弓形缺口。
  a.loft([[894,30.6,46.4,3,x0],[897.64,31.4,46.5,3,x0],[900.14,28.75,45.67,3,x0],[903.82,23.8,42,3,x0],[904.61,.1,.1,3,x0]],
    {skin,exponent:.81,color:0x38232b,warp:([x,y,z])=>[x,y-4.02*bell(z+9,7),z]},34,11);
  a.loft([[895,29.1,13.7,-27,x0],[900,29,14,-27,x0],[903,25.6,13.77,-27,x0],[904.63,22,11,-27,x0],[904.65,.1,.1,-27,x0]],
    {skin,exponent:.62,color:0x35202a},22,7);
  const rim=[];
  for(let i=0;i<36;i++)rim.push(form(i*TAU/36,.903,1.14,862.38));
  a.line(rim,2.38,0x40242f,skin,{axis:[0,1,0],loop:true,steps:46,sides:7});
  const strap=[];
  for(let i=0;i<=14;i++){
    const t=PI*(i/14-.5);
    strap.push([x0+s*(26.8*sin(t)-1.3),872.2-11.8*cos(t)-1.28*s*sin(t),21.48+15.72*cos(t),4.55,3.67]);
  }
  a.sweep(strap,{color:leather,edge:2.03,ink,skin,axis:[0,1,0]},15,24);
  for(const d of [-1,1])a.line(strap.map(([x,y,z])=>[x,y+d*4.9,z+1.46]),1.51,0x422330,skin,{steps:24,sides:6,axis:[0,1,0]});
  // 侧边金扣与花饰共用金属颜色，外面包一圈深色皮革。
  a.oval([x0+s*28.57,870.7,19.23],[6.91,8.92,7.63],{color:leather,edge:2.32,ink,skin},16,10);
  bead(a,[x0+s*30.85,870.24,23.47],4.78,skin,.92);
  a.oval([x0-1.28,885.9,55.97],[4.9,1.21,.73],{skin,color:0xc39277},11,6);
}

// 与躯干使用同一骨架，袜口、搭带和鞋底均不参与皮肤换色。
function buildSteps(a) {
  a.part('Legs','Pelvis');
  for(const [id,s] of sides)leg(a,id,s);
  a.part('Shoes','Pelvis');
  for(const [id,s] of sides)shoe(a,id,s);
}

return {buildSteps};
})();

// 封装 motion 部件。
const CG_motion=(()=>{
const {sin,cos,PI,TAU,abs,min,max,hypot,sat,smooth,sub,unit,xyz,paper,U} = CG_atelier;
const {sides} = CG_rig;

// 站姿的角色中心、步幅和座面距地均使用米。一个步行循环内左右各落脚一次。
const walking={seconds:1.08,distance:172*U,steps:2};
const seatLevels={Bench:.4895,Sofa:.599,Floor:0};
const sittingMeshes=['Dress','Embroidery','Waist_Ribbons','Sash','Hair_Flow'];
// 坐下时褶皱向两边铺开，保留布面厚度和前襟的刺绣，不把裙摆当刚性壳。
function compress(name,[x,y,z],floor) {
  const rel=y-585;
  if(name==='Hair_Flow') {
    const s=smooth(441,777,y);
    const behind=smooth(-110,-209,z);
    return [x*(1+s*(floor?.191:.123)),y-89*s,z+s*(3-12*behind)];
  }
  if(y<585)return [x,y,z];
  const center=smooth(15,95,z),v=sat(rel/241),side=smooth(0,90,abs(x));
  const lap=smooth(39,106,z)*smooth(155,76,abs(x));
  if(floor) {
    const lift=(.456+.374*lap)*rel;
    const k=smooth(585,653,y),fold=smooth(654,784,y);
    // 裙前在膝盖处抬起，到脚背前停止延伸。短缎带顺势落在裙面上而不埋入布里。
    const lace=name==='Waist_Ribbons'?smooth(585,639,y):0;
    // 膝下布边自然下垂。正中间盖住内衬，两侧沿小腿收住并避开鞋头。
    const edge=lap*smooth(738,824,y);
    const gap=smooth(62,12,abs(x)),roll=4.3+52.6*gap+22*smooth(77,123,abs(x));
    return [x*(1+.213*v),y-lift+v*side*4-center*6.7*k*(1-fold)-2*lace+edge*roll,
      z*(1+(.162-.293*lap)*v)+center*19*k+12*lace-8*edge];
  }
  const near=smooth(601,692,y);
  return [x*(1+.06*v), y-rel*(.462-.133*center)-center*25*near*(1-v),
    z*(1-.055*v)+center*38*near];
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
  const l1=hypot(99,3),l2=hypot(87,8);
  const d=min(l1+l2-.0001,hypot(y,z));
  const theta=Math.atan2(z,y)+Math.acos(max(-1,min(1,(d*d+l1*l1-l2*l2)/(2*d*l1))));
  const beta=Math.atan2(z-l1*sin(theta),y-l1*cos(theta));
  const upper=Math.atan2(3,99)-theta,lower=Math.atan2(-8,87)-beta;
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
    // 风从前额滑到外卷，各层发丝在不同时间到达极值。两绺长发随脚步回摆。
    if(!breathOnly){
      const wind=swayOnly?1.97:walk?1.12:sit?.59:1;
      const sway=sin(wave-.37),flutter=sin(wave-.71);
      turn('Sprout',wind*.055*sway,0,wind*.068*flutter);
      turn('Fringe',wind*-.012*flutter-.021*lead,0,.009*sin(wave-1.12));
      turn('Bow',wind*.023*flutter,0,wind*.017*sway);
      turn('Earring',wind*.042*sin(wave-.48),0,wind*.028*sin(wave+.27));
      turn('Tassel',wind*.041*sin(wave-.73),0,wind*.038*sin(wave-.31));
      turn('Curl',-.01-.027*lead+.011*flutter,0,wind*.023*sin(wave-.12));
      turn('CurlTip',-.039-.159*go+.027*cos(wave-.36),0,wind*.054*sin(wave-.61)-.296*go);
      for(const [id,s] of sides){
        const q=wave+.18*s;
        turn('Hair'+id,-.021*wind*cos(q-.42)-.044*lead,.012*wind*sin(q),wind*(.021*sin(q)+s*.008*sin(q)));
        turn('HairMid'+id,-.025*wind*cos(q-.77),.012*wind*sin(q-.26),wind*(.027*sin(q-.6)+s*.016*sin(q-.65)));
        turn('HairTip'+id,-.04*wind*cos(q-1.13),0,wind*(.049*sin(q-1.23)+s*.018*sin(q-1)));
        turn('SideLock'+id,.013*wind*sin(q-.64),0,.011*wind*sin(q-.24));
      }
      turn('Charm',-.054+.04*cos(wave-.87),0,wind*.048*sin(wave-1.03));
    }
    if(swayOnly)continue;
    // 骨盆在坐下的过程中走平缓弧线。椅面越高，向后轻跃的幅度越大。
    const contact=walk?12-6*sin(phase)*sin(phase):0;
    const crouch=hold||floor?0:11*smooth(0,.105,f)*smooth(.218,.105,f);
    // 长凳边缘弧度较小，留出一点布料压缩余量，避免坐稳时膝后碰入软垫。
    const shift=floor?-182.1*go:(level/U-180.89)*go+(78+.26*level/U)*lead-crouch;
    const dz=floor?-38*go:-428*smooth(.38,.95,go);
    if(sit||walk)move('Pelvis',0,walk?-contact:shift,walk?0:dz);
    // 呼吸主要由胸、脊椎和肩颈带动，不缩放头部。
    move('Chest',0,breathe*(walk?1.25:2.35),breathe*.76);
    turn('Spine',-.009*breathe+lead*.14+(floor?.032*go:0),walk?-.042*sin(phase):0,walk?.026*sin(phase):0);
    turn('Chest',-.008*breathe+lead*.048,walk?.023*sin(phase):0,.006*sin(wave));
    if(breathOnly)continue;
    turn('Head',.014*breathe-.09*lead+.036*go,.028*sin(wave+.21),.023*sin(phase)+.017*sin(phase*2));
    for(const [id,s] of sides){
      // 肩、肘和腕部略有相位差。坐下时手臂向前收，掌心落在膝上。
      turn('Arm'+id,(walk?s*.29*swing:.026*sin(wave))-(floor?.545:.514)*go-.22*lead,
        -.056*s*go,s*(.017+.03*sin(wave)-.19*go+.13*lead));
      turn('Elbow'+id,-.034-(walk?.076*(1+s*swing):.015*b)-(floor?.459:.457)*go,0,-s*.23*go);
      turn('Hand'+id,.03*cos(wave)+.15*go,0,s*.035*cos(wave));
      // 左右脚相差半个周期。站立相速度与对外公布的每周期移动距离相符。
      if(walk) {
        const q=(f+(s>0?0:.5))%1;
        const air=q<.5?0:sin(PI*(q-.5)*2)**2;
        const reach=q<.5?43-172*q:-43+86*smooth(.5,1,q);
        const r=solveLeg(186-contact-31*air,reach-5);
        turn('Thigh'+id,r[0]);turn('Shin'+id,r[1]);turn('Foot'+id,r[2]+air*.16);
        turn('Toe'+id,-air*.076);
      }else if(sit){
        const swingLeg=.145*relax*s*sin(phase*2);
        // 地坐时屈膝前伸，悬坐时小腿垂在坐垫前方。
        if(floor){
          const angle=-.887*smooth(.26,1,go);
          const end=solveLeg(229+shift-soleHeight(model,angle),-5+185*go);
          turn('Thigh'+id,end[0],s*.097*go,0);
          turn('Shin'+id,end[1]);
          turn('Foot'+id,end[2]+angle);
        }else{
          const bend=solveLeg(186-crouch,-5);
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
    turn('Ribbon',-.045+.015*cos(wave-.53),0,.026*sin(wave-.68));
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
  model.userData={unit:'m',height:1.25,forward:'+Z',up:'+Y',pivot:'feet',walking,seatLevels,seatTravel:428*U};
}

return {buildMotion,seatLevels,walking};
})();

// 封装 claude 部件。
const CG_claude=(()=>{
const {Atelier} = CG_atelier;
const {buildHair} = CG_hair;
const {buildHeadwear} = CG_crown;
const {buildOutfit} = CG_outfit;
const {buildSteps} = CG_steps;
const {buildMotion} = CG_motion;
const {setSkinTone} = CG_skin;
const {rig} = CG_rig;
const {buildFace,addBlink} = CG_face;

// 宿主传入自己的 Three.js 实例，角色不创建窗口、计时器或渲染器。
function createClaudeGirl(T,options={}) {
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

return {createClaudeGirl};
})();

// 封装 controller 部件。
const CG_controller=(()=>{
const {createClaudeGirl} = CG_claude;
const {setSkinTone} = CG_skin;
const {walking,seatLevels} = CG_motion;

// 每个行为可以由多个标准剪辑组成，落座结束后只循环保持姿态的部分。
const actions={
  Stand:[],Idle:['Idle'],Walk:['Walk'],Bench:['SitBench','BenchIdle'],
  Sofa:['SitSofa','SofaIdle'],Floor:['SitFloor','FloorIdle'],
  Blink:['Blink'],Breathe:['Breathe'],HairSway:['HairSway']
};

// 给 Three.js 场景复用的控制器。时间只由宿主传入，隐藏或暂停时不消耗帧。
function createActor(T,{detail=.52,model=null,height=1.25,skinTone=null}={}) {
  model??=createClaudeGirl(T,{detail});
  if(skinTone)setSkinTone(model,skinTone);
  const container=new T.Group();container.name='ClaudeGirlActor';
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
export const {createActor,actions}=CG_controller;
export const {walking,seatLevels}=CG_motion;
export const {skinPalette,setSkinTone}=CG_skin;
export const {createClaudeGirl}=CG_claude;
