import { bonkFrame, paintImpact, paintDrool } from './dragon-bonk.js';
import { drawAgent } from './status-summon.js';
import { BONK_DURATION, dragonFaceFrame } from '../shared/expression.js';
import { drawBook, titles, readDuration } from './dragon-book.js';
import { DURATIONS } from '../shared/status-cycle.js';
import { paintStatus, statusClosure } from './status-art.js';
import { statusBrush } from './status-material.js';
import { leaveWeight, propDrop } from '../shared/work-transition.js';

// 手部与书本共用前景画布，切换五官时不重置时间、书名或番茄酱笔画。
export class DragonProps {
  // 创建角色独立的前景道具画布，空闲时隐藏。
  constructor(parent) {
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'dragon-prop';
    this.canvas.hidden = true;
    this.canvas.setAttribute('aria-hidden','true');
    parent.append(this.canvas);
  }

  // 手动与循环共用一个播放位置，不排队。
  start(name, manual, art) {
    this.art = art;
    this.name = name;
    this.manual = manual;
    this.started = performance.now();
    this.canvas.dataset.action = name;
    this.title = name === 'read' ? Math.floor(Math.random()*titles.length) : null;
  }

  // 释放道具占用的眼区，保留立绘和额度图层。
  stop() {
    this.leavingAt = null;
    this.canvas.style.opacity = '';
    this.art = null;
    this.impact = false;
    this.canvas.removeAttribute('data-behind');
    this.name = null;
    this.manual = false;
    this.closure = 0;
    this.canvas.hidden = true;
    delete this.canvas.dataset.action;
  }

  // 继续使用当前画风的盘面与手部。书名、徽标不随人物镜像。
  paint({rect, portrait, closed, plate, flipped, still}) {
    const now = performance.now();
    // 打断时从当前帧收起，防止书本在进场途中继续上升或盘面重新变亮。
    const held = this.name === 'read' || this.name === 'omurice';
    const elapsed = (held && this.leavingAt != null ? this.leavingAt : now)-this.started;
    // 工作动作接管时按现有的退场节奏收起道具。睡觉单独插值眼睑，保持黑眼圈对齐。
    const weight = this.leavingAt == null ? 1 : still ? 0 : leaveWeight(now-this.leavingAt);
    if (weight <= 0) return false;
    const book = this.name === 'read';
    const sleep = this.name === 'sleep';
    const bonk = this.name === 'bonk';
    const frame = this.name === 'omurice' ? dragonFaceFrame('omurice',elapsed,{amount:0}) : null;
    if (bonk && elapsed >= BONK_DURATION) return false;
    if ((book && elapsed >= readDuration) || (sleep && elapsed >= DURATIONS.sleep) || frame?.finished) return false;
    const canvas = this.canvas;
    const width = Math.ceil(rect.width*devicePixelRatio*2), height = Math.ceil(rect.height*devicePixelRatio*2);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    canvas.hidden = false;
    if (!sleep && this.leavingAt != null) canvas.style.opacity = String(weight);
    // 打瞌睡只由动作菜单或眨眼循环发起，仍复用原来的眼睑、鼻泡和额度位置。
    if (sleep) {
      const pose = {name:'sleep',start:0};
      this.closure = statusClosure(pose,elapsed,still)*weight;
      paintStatus(canvas,{pose},elapsed,{portrait,closed,still,poseStrength:weight,exitProgress:1-weight});
      return true;
    }
    const c = canvas.getContext('2d');
    c.setTransform(width/1330,0,0,height/1182,0,0);
    c.clearRect(0,0,1330,1182);
    c.lineCap = c.lineJoin = 'round';
    if (bonk) {
      const frame = bonkFrame(elapsed);
      // 淡出途中刚好经过撞击点时，不再突然切出白眼。
      if (this.leavingAt == null) this.impact = frame.impact;
      const sprite = still ? bonkFrame(1200) : frame;
      // 整个图层在轨道两端经过角色外侧时切换前后关系，避免角和发丝穿帮。
      canvas.toggleAttribute('data-behind',sprite.hiddenByHead);
      const brush = statusBrush(c,portrait);
      c.save();
      c.scale(1.33,1.33);
      if (sprite.alpha && (!still || !this.impact)) drawAgent(c,this.art,sprite,1-weight);
      if (!still) paintImpact(c,frame,brush);
      c.restore();
      paintDrool(c,still ? 8450 : elapsed,frame.drool,brush);
      return true;
    }
    // 书、盘子和握持它们的手使用同一坐标系。
    if (weight < 1) c.translate(0,propDrop(weight));
    if (!book) {
      plate.paint(c,still ? 2500 : elapsed,still ? 1 : frame.amount);
      return true;
    }
    // 阅读只绘制手和书页，眼睑始终跟随角色的自然眨眼设置。
    if (flipped) { c.translate(1330,0); c.scale(-1,1); }
    drawBook(c,still ? 2.5 : elapsed/1000,this.title,statusBrush(c,portrait));
    return true;
  }
}
