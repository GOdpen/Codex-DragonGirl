// 只保留屏幕上这一件道具。收起时持续读取最新目标，不给中间事件排队。
export const LEAVE_MS = 170;
export const ENTER_MS = 230;
// 把线性进度转换为平滑的交接曲线。
function smooth(x) {
  const u=Math.min(1,Math.max(0,x));
  return u*u*(3-2*u);
}
// 按切换权重同步道具透明度与下落位移。
function blend(pose,weight) {
  return {pose,weight,drop:66*(1-weight)};
}
export class WorkTransition {
  // 清除上一动作的入场、退场和衔接记录。
  reset() { this.visible=null; this.exit=null; this.enter=null; this.resume=null; }
  // 首次显示前初始化各阶段的缓存。
  constructor() { this.reset(); }
  // 交接期间只保留最新目标，不回放过期输入。
  frame(target, now, still=false) {
    if (still || !target || target.name==='stopped') {
      this.reset();
      return blend(target,1);
    }
    // 入场只需 230ms。期间再收到事件也先完成抬手，避免密集调用时只见闪烁。
    if (this.enter && now-this.enter.at < ENTER_MS) {
      const k=smooth((now-this.enter.at)/ENTER_MS);
      return blend(this.visible,this.enter.from+(1-this.enter.from)*k);
    }
    this.enter=null;
    if (this.visible && target.name!==this.visible.name) {
      this.exit ??= now;
      const phase=(now-this.exit)/LEAVE_MS;
      if (phase<1) return blend(this.visible,1-smooth(phase));
      this.enter={at:this.exit+LEAVE_MS,from:0};
      this.exit=null;
    } else if (this.exit!=null) {
      // 快速切回原动作，沿当前高度回升，卷轴无需重新打开。
      this.enter={at:now,from:1-smooth((now-this.exit)/LEAVE_MS)};
      this.exit=null;
      this.resume={name:target.name,start:target.start,prior:this.visible.start};
    }
    if (this.resume?.name!==target.name || this.resume.start!==target.start) this.resume=null;
    this.visible=this.resume ? {...target,start:this.resume.prior,fadeStart:this.resume.prior,closed:this.visible.closed} : target;
    if (!this.enter) return blend(this.visible,1);
    return blend(this.visible,this.enter.from+(1-this.enter.from)*smooth((now-this.enter.at)/ENTER_MS));
  }
}
