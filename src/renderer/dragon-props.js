import { bonkFrame, paintImpact, paintDrool } from './dragon-bonk.js';
import { drawAgent } from './status-summon.js';
import { BONK_DURATION, dragonFaceFrame } from '../shared/expression.js';
import { drawBook, titles, readDuration } from './dragon-book.js';
import { DURATIONS } from '../shared/status-cycle.js';
import { drawClosure, paintStatus, statusClosure } from './status-art.js';
import { statusBrush } from './status-material.js';

// 阅读中段短暂闭眼。表情已接管眼区时让位，避免两套眼睛叠在一起。
function readingClosure(t) {
  // 平滑过渡起止帧，避免速度突变。
  const ease = n => .5-.5*Math.cos(Math.PI*Math.max(0,Math.min(1,n)));
  return ease((t-2790)/340)*(1-ease((t-4420)/350));
}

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
    this.skipClosure = false;
  }

  // 释放道具占用的眼区，保留立绘和额度图层。
  stop() {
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
  paint({rect, portrait, closed, plate, flipped, still, face}) {
    const elapsed = performance.now()-this.started;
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
    // 打瞌睡只由动作菜单或眨眼循环发起，仍复用原来的眼睑、鼻泡和额度位置。
    if (sleep) {
      const pose = {name:'sleep',start:0};
      this.closure = statusClosure(pose,elapsed,still);
      paintStatus(canvas,{pose},elapsed,{portrait,closed,still});
      return true;
    }
    const c = canvas.getContext('2d');
    c.setTransform(width/1330,0,0,height/1182,0,0);
    c.clearRect(0,0,1330,1182);
    c.lineCap = c.lineJoin = 'round';
    if (bonk) {
      const frame = bonkFrame(elapsed);
      this.impact = frame.impact;
      const sprite = still ? bonkFrame(1200) : frame;
      // 整个图层在轨道两端经过角色外侧时切换前后关系，避免角和发丝穿帮。
      canvas.toggleAttribute('data-behind',sprite.hiddenByHead);
      const brush = statusBrush(c,portrait);
      c.save();
      c.scale(1.33,1.33);
      if (sprite.alpha && (!still || !this.impact)) drawAgent(c,this.art,sprite);
      if (!still) paintImpact(c,frame,brush);
      c.restore();
      paintDrool(c,still ? 8450 : elapsed,frame.drool,brush);
      return true;
    }
    if (!book) {
      plate.paint(c,still ? 2500 : elapsed,still ? 1 : frame.amount);
      return true;
    }
    if (face && elapsed >= 2790) this.skipClosure = true;
    this.closure = still || this.skipClosure ? 0 : readingClosure(elapsed);
    if (this.closure && closed) {
      c.save();
      c.globalAlpha = this.closure;
      drawClosure(c,{portrait,closed},this.closure);
      c.restore();
    }
    if (flipped) { c.translate(1330,0); c.scale(-1,1); }
    drawBook(c,still ? 2.5 : elapsed/1000,this.title,statusBrush(c,portrait));
    return true;
  }
}
