import { statusKey } from './status-expressions.js';
import { chooseAction, isWorkAction, actionKey } from './work-actions.js';

// 思考、敲命令和压缩上下文共用闭眼概率，每次新动作只抽取一次。
const CLOSED_EYE_CHANCE = .25;
// 仅允许具备闭眼姿势的动作抽取闭眼帧。
export const canCloseEyes = name => ['think','command','compact'].includes(name);

// 桌宠和设置预览共用播放时长（毫秒），不改变任务触发门槛和抽取概率。
export const DURATIONS = Object.freeze({
  sleep: 12000, wink: 1600, think: 8000, idea: 4000, stopped: 4000, sweat: 5000,
  compact: 6400, paint: 6400,
  read: 6000, write: 6000, search: 6000, command: 6000, computer: 10000, summon: 12000, skill: 8000,
});

// 同批按优先级，读写同级。不同批在实时模式下以最新事件为准。
export const COOLDOWN_MS = 5000;
const TOOL_RANK = { compact: 7, paint: 6, computer: 5, search: 4, skill: 3, read: 2, write: 2, command: 1 };
// 按优先级选择本批已开启的动作，同级保留首项。
export function selectTool(actions, enabled) {
  let best;
  for (const name of actions) {
    if (TOOL_RANK[name] > (TOOL_RANK[best] ?? 0) && enabled(name)) best = name;
  }
  return best;
}

// 实时模式的待机接管没有动作队列。结束时只重新检查当前快照的最新事件。
const holdsWork = settings => settings?.statusCooldown === false && settings.idleOverridesStatus === true;

// 每个角色独立计时。一次调用只消耗一次，关闭开关、隐藏或手动接管后均不追播。
export class StatusCycle {
  // 为当前角色创建独立的冷却时间和随机源。
  constructor(now, random = Math.random) {
    this.random = random;
    this.lastTool = this.lastSummon = 0;
    this.ends = new Map();
    this.interrupt(now);
    this.lastStart = -Infinity;
    this.dismissedAt = -Infinity;
  }

  // 记录各通道的结束时刻。切换开关即时生效，不再有独立的技能或随机休息计时器。
  ready(channel,now,settings) {
    return settings.statusCooldown === false || now >= (this.ends.get(channel) ?? -Infinity) + COOLDOWN_MS;
  }

  // 工作线程的事件编号递增。多任务切换时只前进，不倒退到旧快照的编号。
  consumeTool(tool) {
    if (tool) this.lastTool = Math.max(this.lastTool, tool.id);
  }

  // 区分主动操作与自动待机，后者不取消即将到达的主任务反馈。
  interrupt(now, tool, automatic = false, settings, level = 0) {
    this.trackLoad(now,automatic && settings?.statusSweat ? level : 0);
    if (!automatic) this.lastStart = this.dismissedAt = now;
    this.pendingSummon = null;
    this.rendered = this.waitingSince = this.intro = null;
    this.pose = this.idea = this.stoppedAt = null;
    if (!automatic || !holdsWork(settings)) this.consumeTool(tool);
    if (automatic) return this.frame(now,settings);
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
    return settings.statusSummon && this.ready('summon',now,settings) && summon && summon.id > this.lastSummon
      && summon.time > this.dismissedAt && now - summon.time < 5000
      && turns.some(t => t.id === summon.turn);
  }

  // 等待输入或授权时，开工眨眼不打断当前待机动作。
  hasNewFeedback(now, status, settings, waiting = false) {
    return this.canSummon(now, status, settings) || (!waiting && settings.statusWink
      && status.turns.some(t => t.started && t.since > this.lastStart && now - t.since < 5000));
  }

  // 负载独立于工作道具和自动待机。降档和空闲都应及时结束相应计时。
  trackLoad(now, level) {
    if (level > 0) this.busyAt ??= now;
    else this.busyAt = this.sweat = null;
    if (level >= 2) this.heavyAt ??= now;
    else this.heavyAt = null;
  }

  // 忙碌五秒后才出汗，换工作道具不重新计时。
  updateSweat(now, settings) {
    if (this.busyAt == null) return 0;
    if (now - this.busyAt >= 5000 && (this.sweat == null || now >= this.sweat + DURATIONS.sweat) && this.ready('sweat',now,settings)) {
      this.sweat = now;
      // 每一波单独决定强度，避免中途降档时已经滑落的汗珠突然消失。
      this.sweatPeak = this.heavyAt == null ? .35 : Math.min(1, .35 + (now - this.heavyAt) / 10000);
      this.ends.set('sweat',now + DURATIONS.sweat);
    }
    if (this.sweat == null) return 0;
    const elapsed = now - this.sweat;
    if (elapsed >= DURATIONS.sweat) {
      this.sweat = null;
      return 0;
    }
    return this.sweatPeak * Math.min(1, elapsed / 2200);
  }

  // 在任务状态和时间变化时更新当前姿态与冷却。
  tick(now, status, settings, waiting = false, idlePending = false, eyesBusy = false) {
    const { turns, level, tool, summon } = status;
    const live = settings.statusCooldown === false;

    // 灵感灯泡沿用思考开关，其余场景独立判断。
    const on = name => settings[statusKey(name === 'idea' ? 'think' : name)] !== false;
    const active = turns.length > 0;
    this.trackLoad(now,active && on('sweat') ? level : 0);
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

    // 手持信封不修改真实待办，最后一张处理完后重新读取当前任务，不补播过期道具。
    if (waiting && settings.actionWaiting === 'waiting') {
      this.waitingSince ??= now;
      this.pose = this.pendingSummon = this.idea = this.intro = null;
      this.ends.delete('think');
      this.consumeTool(tool);
      if (summon) this.lastSummon = Math.max(this.lastSummon, summon.id);
      this.trackLoad(now, 0);
      return { pose: { name: 'waiting', start: this.waitingSince } };
    }
    this.waitingSince = null;
    if (!active) {
      this.idea = null;
      this.ends.delete('think');
    }
    const pose = this.pose;
    if (pose) {
      const turn = turns.find(t => t.id === pose.turn);
      if (!on(pose.name) || !turn) this.pose = null;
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
      this.pendingSummon = { turn: summon.turn, eventTime:summon.time, until: now + DURATIONS.wink + 500 };
    }
    if (summon) this.lastSummon = Math.max(this.lastSummon, summon.id);
    // 回执在眨眼期间可能从下一次快照过期，只为仍在运行的同一主任务保留一次。
    if (this.pendingSummon) {
      const {turn,until}=this.pendingSummon;
      if (!settings.statusSummon || now>until || !turns.some(t=>t.id===turn)) this.pendingSummon=null;
      else if (live || this.pose?.name!=='wink') {
        this.pose={name:'summon',start:now,turn,eventTime:this.pendingSummon.eventTime};
        this.pendingSummon=this.idea=null;
        this.ends.delete('tool');
        this.ends.set('summon',now+DURATIONS.summon);
      }
    }
    if (this.pose?.name === 'summon' && (!live || !tool || tool.time <= this.pose.eventTime)) {
      // 冷却模式下保护召唤，实时模式只跳过旧事件和同一时刻的工具。
      this.consumeTool(tool);
    }
    // 已到眨眼阈值，淡出时不再抬起新道具。开工、召唤、中止仍走上面的优先通道。
    const yielding = idlePending && holdsWork(settings) && !this.protectsFeedback;
    if (!yielding && tool && tool.id > this.lastTool && (live || this.pose?.name !== 'wink')) {
      this.consumeTool(tool);
      const current = this.pose;
      const name = selectTool(live ? tool.latest ?? tool.actions : tool.actions,on);
      const renew = name && current?.name === name;
      const promote = current && TOOL_RANK[name] > TOOL_RANK[current.name];
      const turn = tool.turn ?? turns[0]?.id;
      // 具体工具可直接接替思考与灵感，工具之间仍保留冷却，避免多个调用频繁切换。
      const thinking = current?.name === 'think' || current?.name === 'idea';
      const available = live || renew || promote || ((!current || thinking) && this.ready('tool', now, settings));
      if (name && available && now - tool.time < 5000 && turns.some(t => t.id === turn)) {
        const end = now + DURATIONS[name];
        const next = { name, start: renew ? current.start : now, turn, end };
        if (canCloseEyes(name)) next.closed = renew ? current.closed : this.random() < CLOSED_EYE_CHANCE;
        if (renew) {
          // 若已开始淡出，从当前透明度平滑回升，闭眼动作的眼睑也不会突然重闭。
          next.fadeStart = Math.max(current.fadeStart ?? current.start, now - (current.end - now));
        }
        this.pose = next;
        this.idea = null;
        this.ends.set('tool',end);
      }
    }
    // 转圈后的同一轮首次新增输出才抽取灯泡，输入变化、其他轮次和审批均不触发。
    if (!yielding && this.idea) {
      const ticket = this.idea, turn = turns.find(t => t.id === ticket.id);
      if (!on('think') || !turn || now > ticket.until || turn.output < ticket.output) this.idea = null;
      else if (ticket.output === null) ticket.output = turn.output;
      else if (turn.output > ticket.output) {
        this.idea = null;
        if (this.random() < .3) this.pose = { name: 'idea', start: now, turn: turn.id };
      }
    }
    const intro = this.intro;
    let fallback;
    if (intro && !this.pose && on('command') && now >= intro.start + 2500) {
      fallback = { name: 'typing', start: intro.start + 2500, turn: intro.turn };
    } else if (intro && this.pose?.name === 'wink' && this.pose.turn === intro.turn) {
      // 只延长这一轮开场，真实工具或召唤已抵达时仍按经典开场时长交接。
      this.pose.end = intro.start + 2500;
    }
    // 背景思考会重新闭眼，先让已经达到眨眼阈值的表情播完。真实任务信号不受此限制。
    if (!eyesBusy && !yielding && !fallback && !this.pose && active && on('think') && this.ready('think', now, settings) && now - turns[0].since >= 3000) {
      this.pose = { name: 'think', start: now, turn: turns[0].id, closed: this.random() < CLOSED_EYE_CHANCE };
      this.ends.set('think',now + DURATIONS.think);
    }
    return this.frame(now,settings,fallback);
  }

  // 先选中场景再映射到展示手势，使重绘和续时不重复抽取随机动作。
  frame(now,settings,fallback) {
    const sweatIntensity = this.updateSweat(now,settings);
    return { pose: fallback ?? this.displayPose(this.pose, settings), sweat: this.sweat, sweatIntensity };
  }
}
