import { statusKey } from './status-expressions.js';

// 桌宠和设置预览共用播放时长（毫秒），不改变任务触发门槛和抽取概率。
export const DURATIONS = Object.freeze({
  sleep: 12000, wink: 1600, think: 8000, idea: 4000, stopped: 4000, sweat: 5000, fire: 3000,
  search: 6000, command: 6000, computer: 10000,
});

// 每个角色独立计时。一次调用只消耗一次，关闭开关、隐藏或手动接管后均不追播。
export class StatusCycle {
  // 为当前角色创建独立的冷却时间和随机源。
  constructor(now, random = Math.random) {
    this.random = random;
    this.nextFire = this.nextSweat = this.nextThink = this.nextTool = 0;
    this.interrupt(now);
    this.lastStart = -Infinity;
  }

  // 收起全部状态层，同时消费已经看见的任务和工具事件。
  interrupt(now, tool, keepSleep = false) {
    this.lastStart = now;
    this.pose = this.idea = this.fire = this.sweat = this.stoppedAt = null;
    // 自动待机动作不属于用户交互，不应反复推迟打瞌睡。
    if (!keepSleep) this.nextSleep = now + 600000;
    if (tool) this.lastTool = tool.id;
  }

  // 负载升档立即生效，降档宽限十秒。尚未达到触发时长的短脉冲不能靠宽限期点火。
  load(now, level) {
    if (!level) {
      this.level = 0;
      this.busyAt = this.hotAt = this.lowerAt = null;
      this.sweat = this.fire = null;
      return;
    }
    this.busyAt ??= now;
    if (level === 2) this.hotAt ??= now;
    if (level < this.level) {
      this.lowerAt ??= now;
      if (this.lowerAt - this.hotAt < 10000) this.hotAt = null;
      if (now - this.lowerAt < 10000) return;
    }
    this.level = level;
    this.lowerAt = null;
    if (level < 2) this.hotAt = null;
  }

  // 依次处理任务边界、互斥动作和允许叠加的负载效果。
  tick(now, status, settings, waiting = false) {
    const { turns, level, tool } = status;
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
      if (tool) this.lastTool = tool.id;
      return { pose: { name: 'stopped', start: this.stoppedAt } };
    }
    this.stoppedAt = null;
    const active = turns.length > 0;
    this.load(now, active ? level : 0);
    if (active || waiting) this.nextSleep = now + 600000;
    if (!active) {
      this.idea = null;
      this.nextThink = 0;
    }
    const pose = this.pose;
    if (pose) {
      const turn = turns.find(t => t.id === pose.turn);
      if (!on(pose.name) || (pose.name === 'sleep' ? active || waiting : !turn)) this.pose = null;
      else if (now >= (pose.end ?? pose.start + DURATIONS[pose.name])) {
        if (pose.name === 'think') this.idea = { ...turn, until: now + 15000 };
        this.pose = null;
      }
    }
    // 不抢占正在使用的道具。与开始事件同批到达的工具等眨眼结束再接手。
    if (started && settings.statusWink && !waiting && (!this.pose || this.pose.name === 'think')) {
      this.pose = { name: 'wink', start: now, turn: started.id };
      this.idea = this.fire = null;
    }
    if (tool && this.lastTool !== tool.id && this.pose?.name !== 'wink') {
      this.lastTool = tool.id;
      const options = [...new Set(tool.actions.filter(on))];
      // 同批调用含当前道具时优先续时。保留动作起点，仅把结束时间推到最后一次调用之后。
      const current = this.pose;
      const renew = current && options.includes(current.name);
      const name = renew ? current.name : options[Math.floor(options.length * this.random())];
      const turn = tool.turn ?? turns[0]?.id;
      if (name && turns.some(t => t.id === turn) && (renew || now >= this.nextTool) && now - tool.time < 5000) {
        const end = now + DURATIONS[name];
        const next = { name, start: renew ? current.start : now, turn, end };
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
    if (!this.pose && active && on('think') && now >= this.nextThink && now - turns[0].since >= 3000) {
      this.pose = { name: 'think', start: now, turn: turns[0].id, closed: this.random() < .25 };
      this.nextThink = now + 25000 + this.random() * 20000;
    }
    if (this.level && now - this.busyAt >= 5000 && now >= this.nextSweat && on('sweat')) {
      this.sweat = now;
      this.nextSweat = now + (this.level === 2 ? 12000 + this.random() * 8000 : 20000 + this.random() * 15000);
    }
    const closed = this.pose?.closed || ['sleep','command'].includes(this.pose?.name);
    const canBurn = !closed && !['search','wink'].includes(this.pose?.name) && on('fire');
    if (this.hotAt != null && now - this.hotAt >= 10000 && now >= this.nextFire && canBurn) {
      const show = this.random() < .2;
      if (show) this.fire = now;
      this.nextFire = now + (show ? 60000 : 15000);
    }
    if (!canBurn || now - this.fire >= DURATIONS.fire) this.fire = null;
    if (!on('sweat') || now - this.sweat >= DURATIONS.sweat) this.sweat = null;
    return { pose: this.pose, sweat: this.sweat, fire: this.fire };
  }
}
