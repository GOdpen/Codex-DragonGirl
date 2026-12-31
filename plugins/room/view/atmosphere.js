import * as T from './vendor/three.module.min.js';

// 天光、玻璃倒影和远处空气共用同一组线性颜色，三个时段不重新上传高楼纹理。
const common = `
uniform float dusk;
uniform float night;
uniform vec3 sunVector;
uniform vec3 horizon;
uniform vec3 zenith;
uniform vec3 sunlight;

// 采用连续、可复现的空间采样，转动镜头不改变窗户的开灯状态。
float hash21(vec2 p){
 vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float cloudNoise(vec2 p){
 vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
 return mix(mix(hash21(i),hash21(i+vec2(1.,0.)),f.x),
            mix(hash21(i+vec2(0.,1.)),hash21(i+vec2(1.)),f.x),f.y);
}
vec3 air(vec3 ray){
 float glow=pow(max(dot(sunVector,ray),0.),6.);
 return mix(horizon,zenith,pow(smoothstep(-.041,.8,ray.y),.59))+
   sunlight*glow*(.129+.538*dusk)*(1.-night*.73);
}
`;

// 天幕贴着相机远平面绘制，夜间保留月亮与稀疏星点，晨昏时有分层云带。
export function atmosphere(scene) {
  const sky = {
    dusk: { value: 0 },
    night: { value: 0 },
    sunVector: { value: new T.Vector3() },
    horizon: { value: new T.Color() },
    zenith: { value: new T.Color() },
    sunlight: { value: new T.Color() },
  };
  // 远景中的太阳高度比室内更低，以在平视时看到落日。
  function set(time, direction) {
    const night = time === 'night',
      dusk = time === 'golden';
    sky.dusk.value = Number(dusk);
    sky.night.value = Number(night);
    sky.sunVector.value.copy(direction).normalize();
    if (dusk) sky.sunVector.value.setY(0.064).normalize();
    sky.horizon.value.set(night ? '#423a68' : dusk ? '#ffcbac' : '#d4e8ef');
    sky.zenith.value.set(night ? '#0a1638' : dusk ? '#6a76aa' : '#397ebc');
    sky.sunlight.value.set(night ? '#bce0ff' : dusk ? '#ffae68' : '#ffebce');
  }
  const material = new T.ShaderMaterial({
    uniforms: sky,
    depthWrite: false,
    depthTest: true,
    vertexShader: `varying vec3 ray;
   void main(){
     vec4 dir=inverse(projectionMatrix)*vec4(position.xy,1.,1.);
     ray=(vec4(dir.xyz,0.)*viewMatrix).xyz;
     gl_Position=vec4(position.xy,1.,1.);
   }`,
    fragmentShader:
      common +
      `
   varying vec3 ray;
   void main(){
     vec3 d=normalize(ray);
     vec3 col=air(d);
     float alignment=length(d-sunVector);
     float size=mix(.017,.028,dusk);
     vec2 uv=d.xz/max(.01,.085+d.y)*vec2(.83,1.43);
     float clouds=.56*cloudNoise(uv)+.27*cloudNoise(uv*2.31)+.12*cloudNoise(uv*5.2)+.05*cloudNoise(uv*12.);
     float shade=smoothstep(.48,.833,clouds)*smoothstep(.001,.115,d.y);
     vec3 cloudColor=mix(vec3(1.),vec3(1.,.63,.44),dusk);
     col=mix(col,cloudColor,shade*.79*(1.-night*.984));
     float moon=smoothstep(size+.001,size+.003,alignment);
     col+=sunlight*((1.-moon)*(2.3+1.8*dusk)+.085*exp(-alignment*6.));
     vec2 grid=vec2(atan(d.x,d.z),asin(d.y))*317.;
     float sparkle=step(.997,hash21(floor(grid)))*(1.-smoothstep(.04,.369,length(fract(grid)-.5)));
     col+=vec3(.67,.81,1.)*night*sparkle*smoothstep(.02,.226,d.y);
     gl_FragColor=vec4(col,1.);
     #include <colorspace_fragment>
   }`,
  });
  const panel = new T.Mesh(new T.PlaneGeometry(2, 2), material);
  panel.frustumCulled = false;
  panel.renderOrder = 40;
  scene.add(panel);
  return { sky, set };
}

// 以下材质由盒体、六边树冠和圆柱实例共享。窗格按世界尺寸生成并用导数滤掉远景锯齿。
export function architectureSkin(sky) {
  return new T.ShaderMaterial({
    uniforms: sky,
    vertexShader: `
   attribute vec2 style;
   varying vec3 p;
   varying vec3 n;
   varying vec3 tint;
   varying vec2 design;
   varying vec2 localUV;
   void main(){
     vec4 world=modelMatrix*instanceMatrix*vec4(position,1.);
     p=world.xyz;
     n=normalize(mat3(modelMatrix*instanceMatrix)*normal);
     tint=instanceColor;
     design=style;localUV=uv;
     gl_Position=projectionMatrix*viewMatrix*world;
   }`,
    fragmentShader:
      common +
      `
   varying vec3 p;
   varying vec3 n;
   varying vec3 tint;
   varying vec2 design;
   varying vec2 localUV;
   // 凹进的办公窗、幕墙和公寓横窗有不同的格栅宽度及天空反光强度。
   vec3 facade(vec3 normal,vec3 look,float facing,float style,float seed,float farAway){
     bool glass=style<1.5;
     bool loft=style>2.5;
     float c=abs(normal.z)>.5?p.x:p.z;
     float spacing=glass?1.55:loft?2.83:2.13;
     vec2 coords=vec2(c/spacing,(p.y+.13)/3.24)+seed*71.;
     vec2 cell=floor(coords),st=fract(coords);
     vec2 a=min(st,1.-st);
     vec2 slit=glass?vec2(.025,.039):(loft?vec2(.071,.158):vec2(.139,.126));
     vec2 aa=min(vec2(.164),fwidth(coords)*.52);
     vec2 panel=smoothstep(slit-aa,slit+aa,a);
     float windowMask=panel.x*panel.y;
     float value=hash21(cell+seed),floorLight=hash21(vec2(cell.y,seed));
     float band=1.-smoothstep(.036-aa.y,.036+aa.y,abs(st.y-.277));
     float louver=smoothstep(.435,.68,st.y+value*.411);
     vec3 skyRay=reflect(-look,normal);
     float reflection=cloudNoise(vec2(c*.035+skyRay.x,p.y*.043+skyRay.z*.48));
     float hot=pow(max(0.,dot(skyRay,sunVector)),16.);
     float skyline=step(.26+.42*hash21(floor(vec2(c*.171+seed*40.,seed*91.))),.55*reflection+.37+.0027*p.y);
     vec3 glassTone=mix(tint*vec3(.52,.713,.911),air(skyRay),.147+.224*reflection+.18*skyline);
     glassTone*=.421+.36*value+.31*floorLight+.12*louver;
     glassTone+=sunlight*(.127+.458*dusk)*hot;
     float shade=(.46+.50*facing)*(1.-.22*dusk);
     vec3 spandrel=tint*shade*mix(1.,.54,step(.15,st.y)*step(st.y,.18));
     glassTone=mix(glassTone,glassTone*.027+vec3(.008,.016,.035)*(.58+.79*value),night);
     spandrel=mix(spandrel,spandrel*.042+vec3(.012,.019,.035),night);
     glassTone*=1.-.41*band;
     float shadeHeight=hash21(cell+vec2(.2,seed*101.));
     float blinds=smoothstep(.012,.059,st.y-.88+shadeHeight*.314);
     glassTone=mix(glassTone,spandrel,blinds*.421);
     float lit=step(1.-(.009+dusk*.227+.38*night)*(.536+.972*floorLight),value);
     vec3 lamp=mix(vec3(1.,.539,.233),vec3(1.,.815,.579),shadeHeight);
     lamp=mix(lamp,vec3(.405,.758,1.),step(.882,shadeHeight));
     float office=.69+.31*step(abs(st.x-.5),.33);
     glassTone+=lit*lamp*(.34+.66*louver)*office*(.246+.58*hash21(cell-69.))*(1.-blinds*.53);
     // 随视角滑动的纵深、办公室吊顶灯、半拉窗帘及栏杆投影。
     vec2 back=st-.189*vec2(dot(look.xz,normal.zx),look.y);
     float soffit=step(back.y,.108)*step(.16,st.y);
     float stripe=smoothstep(.157,.306,back.x)*(1.-smoothstep(.626,.844,back.x));
     float curtain=smoothstep(.577,.83,hash21(cell+19.))*step(st.x,.15+.417*shadeHeight);
     float slats=.751+.247*cos(38.*st.x);
     glassTone*=1.-.397*soffit;
     glassTone+=lamp*lit*.47*stripe*(1.-smoothstep(.004,.067+aa.y,abs(back.y-.638)));
     glassTone=mix(glassTone,glassTone*.4+spandrel*slats*.82,curtain*.61);
     glassTone*=1.-smoothstep(.0,.193,max(.16-st.x,.23-st.y))*.47;
     if(loft)glassTone*=.626+.375*smoothstep(.12,.26,st.y);
     float divider=1.-smoothstep(.011,.017+aa.x,abs(st.x-.5));
     if(loft||!glass)glassTone*=1.-divider*.46;
     float sill=1.-smoothstep(.006,.014+aa.y,abs(st.y-slit.y+.02));
     spandrel+=vec3(.12,.131,.154)*sill*shade*(1.-night*.95);
     return mix(spandrel,glassTone,windowMask);
   }
   // 车道、虚线、斑马线和路口独立于建筑着色，俯视时也保留街区尺度。
   vec3 streets(vec2 at){
     vec2 cell=abs(mod(at,26.)-13.);
     float dist=min(cell.x,cell.y),along=max(cell.x,cell.y);
     vec3 base=mix(vec3(.101,.134,.151),vec3(.016,.023,.046),night);
     float edge=1.-smoothstep(.055,.168,abs(dist-2.701));
     float center=1.-smoothstep(.064,.155,dist);
     float dash=step(.26,fract(along*.35))*step(3.,along);
     float cross=step(3.,along)*step(along,4.553)*step(dist,2.541)*step(.53,fract(dist*1.7));
     base+=vec3(.46,.407,.32)*(center*dash+.61*edge+.7*cross)*(1.-night*.83);
     base+=vec3(1.,.394,.086)*night*.133*exp(-dist*.51)*(.455+.545*cos(along*.644));
     return base;
   }
   // 反射天光的河面上保留细波、桥面投影和沿岸灯影。
   vec3 water(vec3 look){
     vec2 q=p.xz*vec2(.621,2.52);
     float w=cloudNoise(q+cloudNoise(q*.293)*2.);
     float crest=smoothstep(.66,.87,w);
     float gold=pow(max(0.,dot(normalize(vec3(look.x,-look.y,look.z)),sunVector)),6.);
     vec3 base=mix(vec3(.073,.274,.346),vec3(.29,.252,.336),dusk);
     base=mix(base,vec3(.005,.018,.048),night);
     float pier=abs(mod(p.x+6.,18.)-9.);
     vec3 light=mix(vec3(1.,.537,.241),vec3(.584,.832,1.),step(.54,hash21(vec2(floor(p.x/5.),2.))));
     base+=light*(night+dusk*.51)*(crest*.64+.076)*exp(-pier*.77);
     base+=sunlight*gold*(.17+crest*.67)*(1.-night);
     float waves=cloudNoise(q*vec2(1.313,2.157));
     float bank=abs(p.z+91.)/26.;
     float skyline=cloudNoise(vec2(.077*p.x+waves*.166,w*.254));
     base*=.669+.337*w+.318*waves;
     base*=1.-smoothstep(.45,1.,bank)*skyline*.74;
     base+=vec3(.116,.264,.33)*(1.-night)*pow(max(waves,0.),4.);
     base+=vec3(.042,.47,.834)*night*pow(max(waves,0.),3.)*skyline*.423;
     float bridge=min(abs(p.x+22.),abs(p.x-91.));
     base*=.566+.434*smoothstep(2.9,6.74,bridge+w*.718);
     base+=.105*crest*(1.-night*.85);
     return base;
   }
   void main(){
     vec3 normal=normalize(n);
     vec3 look=normalize(cameraPosition-p);
     float radius=length(vec3(p.x-.65,p.y*.36,p.z));
     float farAway=smoothstep(69.,261.,radius);
     float facing=max(0.,dot(normal,sunVector));
     float skyLight=.55+.44*max(0.,normal.y);
     float style=design.x;
     float seed=design.y;
     vec3 col=tint*(skyLight+sunlight*(.617*facing));
     col=mix(col,col*vec3(.83,.59,.66)+sunlight*.122*facing,dusk);
     col=mix(col,col*vec3(.038,.057,.12)+vec3(.006,.009,.022),night);
     if(style>.5&&style<3.5&&abs(normal.y)<.4){
       col=facade(normal,look,facing,style,seed,farAway);
     }else if(style>3.5&&style<4.5){
       col=tint*(.572+night*1.19+dusk*.687);
     }else if(style>4.5&&style<5.5){
       col=streets(p.xz);
     }else if(style>5.5&&style<6.5){
       col=water(look);
     }else if(style>6.5&&style<7.5){
       float grille=step(.53,fract((p.x+p.z)*6.));
       col*=.58+.42*grille;
     }else if(style>7.5&&style<8.5){
       float clump=cloudNoise(p.xz*3.41+p.y*.712);
       float leaves=cloudNoise(p.xz*9.425+p.y*3.706);
       col*=.566+.747*clump+.399*leaves;
       col+=vec3(.048,.065,.011)*smoothstep(.437,.936,leaves)*facing*(1.-night);
     }else if(style>8.5&&style<9.5){
       float alpha=1.-smoothstep(.126,.49,length(localUV-.5));
       if(alpha<.012)discard;
       col=mix(vec3(.221,.244,.254),vec3(.048,.069,.064),alpha)*(1.-night*.916);
     }
     // 街道靠近地面的凹处稍暗，近处的窗户保留细节，远处融入蓝色或金色薄雾。
     col*=mix(.744,1.062,smoothstep(-56.,19.,p.y));
     float mist=(.023+.117*smoothstep(17.,83.,radius)+.657*farAway)*(1.-.354*night);
     if(style==6.)mist*=.489;
     if(style==4.)mist*=.785;
     vec3 haze=mix(mix(horizon,vec3(.49,.369,.547),dusk*.48),vec3(.054,.066,.16),night);
     haze=mix(haze,haze*vec3(.689,.827,1.024),.764);
     col=mix(col,haze,clamp(mist,0.,1.));
     col=mix(col,horizon,smoothstep(248.,369.,radius));
     gl_FragColor=vec4(col,1.);
     #include <colorspace_fragment>
   }`,
  });
}
