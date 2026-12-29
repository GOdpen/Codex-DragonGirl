import test from 'node:test';
import assert from 'node:assert/strict';
import { ART_STYLES } from '../../src/shared/art-styles.js';
import { DRAGON_HAIRSTYLES } from '../../src/shared/dragon-gear.js';
import { quotaDarkness } from '../../src/shared/status-expressions.js';
import { eyelidAt, loadWhiteEyeShape } from '../../src/renderer/white-blink.js';
import { lidPose } from '../../src/renderer/white-sad.js';
import { EYE_ARTWORK } from '../../src/shared/gaze.js';
import { SHADE_RECT, shadeProfile, shadePoint } from '../../src/renderer/quota-shade.js';

// 跨全部材质和发型核对含泪、半闭与闭眼锚点，遮罩不随额度改变几何形状。
test('六种材质六款发型的阴影随下眼睑移动，闭眼再睁开可恢复', async () => {
  for (const style of ART_STYLES) for (const hair of DRAGON_HAIRSTYLES) {
    const shape = await loadWhiteEyeShape(style,hair.id);
    const profile = shadeProfile(shape);
    assert.equal(profile,shadeProfile(shape));
    for (const [i,eye] of profile.entries()) {
      const center = eye[20];
      const {bottom,lowerShift} = lidPose(shape[i].open,center.openX,i);
      assert.equal(center.openY,bottom-5);
      assert.ok(lowerShift < -10);
      // 根据左右端点计算实际阴影宽度。
      const width=t=>shadePoint(eye.at(-1),t,0)[0]-shadePoint(eye[0],t,0)[0];
      const lashes=shape[i].closed;
      assert.ok(Math.abs(width(1)-.96*(lashes.at(-1)[0]-lashes[0][0]))<1e-6);
      assert.ok(width(1)>width(0),style+'/'+hair.id);
      const opened=shape[i].open;
      // 计算每套睫毛在画布中的横向跨度。
      const span=points=>points.at(-1)[0]-points[0][0];
      // 从眨眼渲染时的实际横坐标反查两条眼睑，覆盖两侧眼角和中间所有列。
      for (const t of [.1,.25,.5,.65,.7]) {
        const left=(1-t)*opened[0][0]+t*lashes[0][0];
        const extent=(1-t)*span(opened)+t*span(lashes);
        for (const p of eye) {
          const [x,y]=shadePoint(p,t,0);
          const u=(x-left)/extent;
          const ox=opened[0][0]+u*span(opened);
          const cx=lashes[0][0]+u*span(lashes);
          const edge=(1-t)*eyelidAt(opened,ox)[3]+t*eyelidAt(lashes,cx)[2];
          assert.ok(Math.abs(ox-p.openX)<1e-6);
          assert.ok(Math.abs(edge-y-(5-4*t))<1e-6);
          assert.equal(shadePoint(p,t,0,true)[0],p.openX);
        }
      }
      for (const t of [.75,.85,.95,1]) {
        const xs=eye.map(p=>shadePoint(p,t,0)[0]);
        assert.ok(xs.every((x,j)=>j===0 || x>xs[j-1]));
      }
      for (const point of eye) {
        const open = shadePoint(point,0,0);
        const closed = shadePoint(point,1,0);
        for (const n of [0,.1,.5,.85,1]) {
          const [x,y] = shadePoint(point,n,0);
          assert.ok(Number.isFinite(x+y));
          assert.equal(shadePoint(point,0,n)[1],open[1]+n*point.lowerShift);
        }
        assert.deepEqual(shadePoint(point,1,1),closed);
        assert.deepEqual(shadePoint(point,0,0),open);
      }
    }
  }
});

// 对每份眼部素材检查接近闭合时的阴影位置。
test('慢闭眼在虹膜隐去后贴合移动中的睫毛，左右眼各自沿眼角展开', async () => {
  for (const style of ART_STYLES) for (const hair of DRAGON_HAIRSTYLES) {
    const shape=await loadWhiteEyeShape(style,hair.id);
    for (const [i,points] of shadeProfile(shape).entries()) {
      const {open,closed}=shape[i];
      for (const t of [.92,.96,.99]) {
        const left=open[0][0]*(1-t)+closed[0][0]*t;
        const right=open.at(-1)[0]*(1-t)+closed.at(-1)[0]*t;
        for (const p of points) {
          const [x,y]=shadePoint(p,t,0,true);
          const u=(x-left)/(right-left);
          // 在相同的横向比例处查找真实睫毛下缘。
          const lash=curve=>eyelidAt(curve,curve[0][0]*(1-u)+curve.at(-1)[0]*u)[2];
          const edge=lash(open)*(1-t)+lash(closed)*t;
          assert.ok(Math.abs(y-edge)<3,style+'/'+hair.id+' '+[x,y,edge]);
        }
      }
    }
  }
});

// 以四分之一个百分点为步长检查显示边界。
test('额度以百分比连续调节阴影，重置、未知和越界值不产生残留', () => {
  let last = 0;
  for (let n=100; n>=0; n-=.25) {
    const value = quotaDarkness({remaining:n},1);
    assert.ok(value>=0 && value<=1);
    if (n>=50) assert.equal(value,0);
    else assert.ok(value>last && value-last<.006);
    last=value;
  }
  assert.equal(last,1);
  assert.equal(quotaDarkness({remaining:-1},0),1);
  assert.equal(quotaDarkness({remaining:NaN},0),0);
  assert.equal(quotaDarkness({remaining:0,expires:10},10),0);
});

// 缩小阴影画布后，逐个采样点检查上下边缘、最大视线行程及含泪、自然眨眼和慢闭眼。
test('所有画风和发型的黑眼圈在最大视线偏移时也不会被裁剪', async () => {
  const { x, y, width, height } = SHADE_RECT;
  const { travel } = EYE_ARTWORK;
  assert.ok(width * height < EYE_ARTWORK.width * EYE_ARTWORK.height / 5);
  for (const style of ART_STYLES) for (const hair of DRAGON_HAIRSTYLES) {
    const shapes = await loadWhiteEyeShape(style, hair.id);
    for (const eye of shadeProfile(shapes)) for (const point of eye) {
      for (const slow of [false, true]) for (const tears of [0, 1]) for (let i = 0; i <= 20; i++) {
        const progress = i / 20;
        const [left, top] = shadePoint(point, progress, tears, slow);
        const depth = point.depth + (point.closedDepth - point.depth) * progress;
        assert.ok(left - travel.x > x && left + travel.x < x + width, style + '/' + hair.id);
        assert.ok(top - travel.y > y && top + depth + travel.y < y + height, style + '/' + hair.id);
      }
    }
  }
});
