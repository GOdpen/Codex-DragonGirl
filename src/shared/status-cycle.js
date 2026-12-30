import { statusKey } from './status-expressions.js';
import { chooseAction, isWorkAction, actionKey } from './work-actions.js';

// 思考和敲命令共用闭眼概率，每次新动作只抽取一次。
const CLOSED_EYE_CHANCE = .25;

// 桌宠和设置预览共用播放时长（毫秒），不改变任务触发门槛和抽取概率。
export const DURATIONS = Object.freeze({
  sleep: 12000, wink: 1600, think: 8000, idea: 4000, stopped: 4000, sweat: 5000,
  search: 6000, command: 6000, computer: 10000, summon: 12000,
});

// 每个角色独立计时。一次调用只消耗一次，关闭开关、隐藏或手动接管后均不追播。
export class StatusCycle {
  // 为当前角色创建独立的冷却时间和随机源。
  constructor(now, random = Math.random) {
    this.random = random;
    this.lastTool = this.lastSummon = 0;
    this.nextSweat = this.nextThink = this.nextTool = 0;
    this.interrupt(now);
    this.lastStart = -Infinity;
    this.dismissedAt = -Infinity;
  }

  // 工作线程的事件编号递增。多任务切换时只前进，不倒退到旧快照的编号。
  consumeTool(tool) {
    if (tool) this.lastTool = Math.max(this.lastTool, tool.id);
  }

  // 区分主动操作与自动待机，后者不取消即将到达的主任务反馈。
  interrupt(now, tool, keepSleep = false) {
    if (!keepSleep) this.lastStart = this.dismissedAt = now;
    this.pendingSummon = null;
    this.rendered = this.waitingSince = this.intro = null;
    this.pose = this.idea = this.sweat = this.stoppedAt = null;
    // 自动待机动作不属于用户交互，不应反复推迟打瞌睡。
    if (!keepSleep) this.nextSleep = now + 600000;
    this.consumeTool(tool);
  }

  // 只改变展示方式，事件消耗、优先级、闭眼概率及工具冷却仍由原场景决定。
  displayPose(pose, settings) {
    if (!pose) return null;
    const choice = settings[actionKey(pose.name)];
    const last = this.rendered;
    if (!last || last.start !== pose.start || last.scene !== pose.name || last.choice !== choice) {
      this.rendered = { scene: pose.name, start: pose.start, choice,
        name: chooseAction(pose.name, settings, this.random) };
    }
    if (!isWorkAction(this.rendered.name)) return pose;
    return { name: this.rendered.name, start: pose.start, end: pose.end ?? pose.start + DURATIONS[pose.name], turn: pose.turn };
  }

  // 一次性反馈先于待机。工作中的工具、思考和负载叠加仍尊重用户的待机打断设置。
  get protectsFeedback() {
    return this.waitingSince != null || this.stoppedAt != null || this.pose?.name==='summon' || this.pose?.name==='wink';
  }

  // 待机让位与实际播放必须使用相同的回执时效和轮次判断。
  canSummon(now, { turns, summon }, settings) {
    return settings.statusSummon && summon && summon.id > this.lastSummon
      && summon.time > this.dismissedAt && now - summon.time < 5000
      && turns.some(t => t.id === summon.turn);
  }

  // 等待输入或授权时，开工眨眼不打断当前待机动作。
  hasNewFeedback(now, status, settings, waiting = false) {
    return this.canSummon(now, status, settings) || (!waiting && settings.statusWink
      && status.turns.some(t => t.started && t.since > this.lastStart && now - t.since < 5000));
  }

  // 忙碌五秒后才出汗。保持每轮的休息时间，短暂降档、换任务或切换工具均不提前触发。
  updateSweat(now, level) {
    if (!level) {
      this.busyAt = this.heavyAt = this.sweat = null;
      return 0;
    }
    this.busyAt ??= now;
    if (level >= 2) this.heavyAt ??= now;
    else this.heavyAt = null;
    if (now - this.busyAt >= 5000 && now >= this.nextSweat) {
      this.sweat = now;
      // 每一波单独决定强度，避免中途降档时已经滑落的汗珠突然消失。
      this.sweatPeak = this.heavyAt == null ? .35 : Math.min(1, .35 + (now - this.heavyAt) / 10000);
      const rest = level >= 2 ? 20000 + this.random() * 10000 : 35000 + this.random() * 15000;
      this.nextSweat = now + DURATIONS.sweat + rest;
    }
    if (this.sweat == null) return 0;
    const elapsed = now - this.sweat;
    if (elapsed >= DURATIONS.sweat) {
      this.sweat = null;
      return 0;
    }
    return this.sweatPeak * Math.min(1, elapsed / 2200);
  }

  // 依次处理任务边界、互斥动作和允许叠加的负载效果。
  tick(now, status, settings, waiting = false) {
    const { turns, level, tool, summon } = status;
    // 灵感灯泡沿用思考开关，其他动作分别读取各自的偏好。
    const on = name => settings[statusKey(name === 'idea' ? 'think' : name)] !== false;
    // 同批主任务只招呼一次。先消费时间戳，避免切换开关、重绘或中止后补播。
    let started;
    for (const turn of turns) {
      if (turn.started && turn.since > this.lastStart && now - turn.since < 5000) {
        this.lastStart = turn.since;
        started = turn;
      }
    }
    // 中止发生在主轮次移除后，不能依靠仍在运行的任务维持这段反馈。
    if (this.stoppedAt != null && on('stopped') && now - this.stoppedAt < DURATIONS.stopped) {
      this.consumeTool(tool);
      if (summon) this.lastSummon = Math.max(summon.id, this.lastSummon);
      return { pose: { name: 'stopped', start: this.stoppedAt } };
    }
    this.stoppedAt = null;
    const active = turns.length > 0;

    if (active || waiting) this.nextSleep = now + 600000;
    // 手持信封不修改真实待办，最后一张处理完后重新读取当前任务，不补播过期道具。
    if (waiting && settings.actionWaiting === 'waiting') {
      this.waitingSince ??= now;
      this.pose = this.pendingSummon = this.idea = this.intro = null;
      this.nextThink = 0;
      this.consumeTool(tool);
      if (summon) this.lastSummon = Math.max(this.lastSummon, summon.id);
      this.updateSweat(now, 0);
      return { pose: { name: 'waiting', start: this.waitingSince } };
    }
    this.waitingSince = null;
    if (!active) {
      this.idea = null;
      this.nextThink = 0;
    }
    const pose = this.pose;
    if (pose) {
      const turn = turns.find(t => t.id === pose.turn);
      if (!on(pose.name) || (pose.name === 'sleep' ? active || waiting : !turn)) this.pose = null;
      else if (now >= (pose.end ?? pose.start + DURATIONS[pose.name])) {
        if (pose.name === 'think' && this.rendered?.name !== 'thinking') this.idea = { ...turn, until: now + 15000 };
        this.pose = null;
      }
    }
    // 不抢占正在使用的道具。与开始事件同批到达的工具等眨眼结束再接手。
    if (started && settings.statusWink && !waiting && (!this.pose || this.pose.name === 'think')) {
      this.pose = { name: 'wink', start: now, turn: started.id };
      this.idea = null;
    }
    // 手势预设兼容只有起止信号的任务。托腮后约 2.5 秒敲键盘，有真实进度则交还原调度。
    if (started && settings.actionPreset === 'gestures' && !waiting)
      this.intro = { turn: started.id, start: now };
    if (this.intro) {
      const current = turns.find(turn => turn.id === this.intro.turn);
      if (settings.actionPreset !== 'gestures' || !current || current.output > 0 || tool || summon || waiting) {
        this.intro = null;
        if (this.pose?.name === 'wink' && this.pose.end) {
          delete this.pose.end;
          if (now - this.pose.start >= DURATIONS.wink) this.pose = null;
        }
      }
    }
    // 开工眨眼播完再召唤。批量创建只演一次，旧回执、关闭分项和手动打断均不补播。
    if (this.canSummon(now, status, settings) && this.pose?.name !== 'summon') {
      this.pendingSummon = { turn: summon.turn, until: now + DURATIONS.wink + 500 };
    }
    if (summon) this.lastSummon = Math.max(this.lastSummon, summon.id);
    // 回执在眨眼期间可能从下一次快照过期，只为仍在运行的同一主任务保留一次。
    if (this.pendingSummon) {
      const {turn,until}=this.pendingSummon;
      if (!settings.statusSummon || now>until || !turns.some(t=>t.id===turn)) this.pendingSummon=null;
      else if (this.pose?.name!=='wink') {
        this.pose={name:'summon',start:now,turn};
        this.pendingSummon=this.idea=null;
        this.nextTool=0;
      }
    }
    if (this.pose?.name === 'summon') {
      // 召唤期间消费工具事件，不补播旧道具。汗珠仍可独立叠加。
      this.consumeTool(tool);
    }
    if (tool && tool.id > this.lastTool && this.pose?.name !== 'wink') {
      this.consumeTool(tool);
      const options = [...new Set(tool.actions.filter(on))];
      // 同批调用含当前道具时优先续时。保留动作起点，仅把结束时间推到最后一次调用之后。
      const current = this.pose;
      const renew = current && options.includes(current.name);
      const name = renew ? current.name : options[Math.floor(options.length * this.random())];
      const turn = tool.turn ?? turns[0]?.id;
      // 具体工具可直接接替思考与灵感，工具之间仍保留冷却，避免多个调用频繁切换。
      const thinking = current?.name === 'think' || current?.name === 'idea';
      if (name && turns.some(t => t.id === turn) && (renew || thinking || now >= this.nextTool) && now - tool.time < 5000) {
        const end = now + DURATIONS[name];
        const next = { name, start: renew ? current.start : now, turn, end };
        if (name === 'command') next.closed = renew ? current.closed : this.random() < CLOSED_EYE_CHANCE;
        if (renew) {
          // 若已开始淡出，从当前透明度平滑回升，命令行动作的眼睑也不会突然重闭。
          next.fadeStart = Math.max(current.fadeStart ?? current.start, now - (current.end - now));
        }
        this.pose = next;
        this.idea = null;
        this.nextTool = end + 5000;
      }
    }
    // 转圈后的同一轮首次新增输出才抽取灯泡，输入变化、其他轮次和审批均不触发。
    if (this.idea) {
      const ticket = this.idea, turn = turns.find(t => t.id === ticket.id);
      if (!on('think') || !turn || now > ticket.until || turn.output < ticket.output) this.idea = null;
      else if (ticket.output === null) ticket.output = turn.output;
      else if (turn.output > ticket.output) {
        this.idea = null;
        if (this.random() < .3) this.pose = { name: 'idea', start: now, turn: turn.id };
      }
    }
    if (!this.pose && !active && !waiting && now >= this.nextSleep && on('sleep')) {
      this.pose = { name: 'sleep', start: now };
      this.nextSleep = now + 120000 + 120000 * this.random();
    }
    const intro = this.intro;
    let fallback;
    if (intro && !this.pose && on('command') && now >= intro.start + 2500) {
      fallback = { name: 'typing', start: intro.start + 2500, turn: intro.turn };
    } else if (intro && this.pose?.name === 'wink' && this.pose.turn === intro.turn) {
      // 只延长这一轮开场，真实工具或召唤已抵达时仍按经典开场时长交接。
      this.pose.end = intro.start + 2500;
    }
    if (!fallback && !this.pose && active && on('think') && now >= this.nextThink && now - turns[0].since >= 3000) {
      this.pose = { name: 'think', start: now, turn: turns[0].id, closed: this.random() < CLOSED_EYE_CHANCE };
      this.nextThink = now + 25000 + this.random() * 20000;
    }
    const sweatIntensity = this.updateSweat(now, active && on('sweat') ? level : 0);
    return { pose: fallback ?? this.displayPose(this.pose, settings), sweat: this.sweat, sweatIntensity };
  }
}
