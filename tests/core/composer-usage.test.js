import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { setImmediate } from 'node:timers/promises';
import { Worker } from 'node:worker_threads';
import { ConversationUsage, findConversationLog, readDesktopThread, threadFromDesktopRoute } from '../../src/core/composer-usage.js';
import { normalizeSettings } from '../../src/core/settings.js';
import { composerUsageText } from '../../src/shared/presentation.js';
import { composerPlacement, placeComposerWindow, stabilizeComposerAnchor, COMPOSER_ANCHOR_GRACE, COMPOSER_LEFT_SHIFT, COMPOSER_UP_SHIFT } from '../../src/shared/composer-placement.js';
import { detectComposerAnchor, expiredComposerAnchor, normalizedComposerAnchor } from '../../src/shared/composer-anchor.js';
import { observeWindowsComposer } from '../../src/workers/windows-composer.js';

const first = '01a2a111-1111-7111-8111-111111111111';
const second = '01a2a222-2222-7222-8222-222222222222';
const start = Date.parse('2026-12-23T04:00:00.000Z');

// 生成独立的 Codex 会话日志，测试数据不包含真实账户、对话或工具记录。
function event(type, payload, offset = 0) {
  return JSON.stringify({ type, timestamp: new Date(start + offset * 1000).toISOString(), payload }) + '\n';
}
// 用官方包含关系构造输入、输出及缓存计数。
function usage(input, output, cached) {
  return { input_tokens: input, cached_input_tokens: cached, output_tokens: output, total_tokens: input + output };
}
// 创建具有明确会话身份的空日志和只读查找所需的状态行。
async function logFile(home, id) {
  const folder = path.join(home, 'sessions', '2026', '12', '23');
  await fs.mkdir(folder, { recursive: true });
  const file = path.join(folder, `rollout-2026-12-23T04-00-00-${id}.jsonl`);
  await fs.writeFile(file, event('session_meta', { id, timestamp: new Date(start).toISOString(), source: 'cli' }));
  const db = new DatabaseSync(path.join(home, 'state_5.sqlite'));
  db.exec('CREATE TABLE IF NOT EXISTS threads(id TEXT PRIMARY KEY,rollout_path TEXT)');
  db.prepare('INSERT OR REPLACE INTO threads VALUES (?,?)').run(id, file);
  db.close();
  return file;
}
// 同一实例仿照真实客户端保存两个账户的路由，只允许当前渲染账户决定会话。
function routeStore(home, id) {
  const db = new DatabaseSync(path.join(home, '.codex-global-state.sqlite'));
  db.exec('PRAGMA journal_mode=WAL; CREATE TABLE settings(scope TEXT,key TEXT,value TEXT, PRIMARY KEY(scope,key))');
  const set = db.prepare('INSERT OR REPLACE INTO settings VALUES (?,?,?)');
  set.run('global', 'electron-renderer-content-owner', JSON.stringify('active-owner'));
  set.run('electron-owner-atoms:old-owner', 'desktop-last-route-v1', JSON.stringify(`/local/${second}`));
  set.run('electron-owner-atoms:active-owner', 'desktop-last-route-v1', JSON.stringify({ route: `/local/${id}`, row: {} }));
  return { db, set, route: value => set.run('electron-owner-atoms:active-owner', 'desktop-last-route-v1', JSON.stringify(value)) };
}

test('当前对话路由按实例和当前渲染账户选择，兼容字符串、对象和旧状态文件', async () => {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), 'dg-composer-route-'));
  const store = routeStore(home, first);
  try {
    assert.equal(readDesktopThread(home), first);
    store.route(`/local/${second}`);
    assert.equal(readDesktopThread(home), second);
    store.route('/');
    assert.equal(readDesktopThread(home), null);
    store.route(`/remote/${first}`);
    assert.equal(readDesktopThread(home), null);
    store.set.run('global', 'electron-renderer-content-owner', JSON.stringify('old-owner'));
    assert.equal(readDesktopThread(home), second);
    assert.equal(threadFromDesktopRoute({ route: `/local/${first}?view=chat` }), first);
    assert.equal(threadFromDesktopRoute('/local/not-a-thread'), null);
  } finally {
    store.db.close();
    await fs.rm(path.join(home, '.codex-global-state.sqlite'), { force: true });
    await fs.writeFile(path.join(home, '.codex-global-state.json'), JSON.stringify({
      'electron-renderer-content-owner': 'active-owner', 'electron-owner-atoms:active-owner': { 'desktop-last-route-v1': `/local/${first}` },
    }));
    assert.equal(readDesktopThread(home), first);
    await fs.rm(home, { recursive: true, force: true });
  }
});

test('对话账本准确累计、按最新轮显示零与进行中用量，重复快照和旧请求不重复入账', async () => {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), 'dg-composer-usage-'));
  const file = await logFile(home, first);
  const reader = new ConversationUsage(home, first, file);
  try {
    assert.equal(await findConversationLog(home, first), await fs.realpath(file));
    const a = usage(100, 20, 80), b = usage(250, 20, 200), combined = usage(350, 40, 280);
    const begin = (id, offset) => event('event_msg', { type: 'task_started', turn_id: id }, offset);
    const record = (id, response, counts, total, offset) => event('token_usage_record', {
      thread_id: first, turn_id: id, response_id: response, usage: counts, turn_token_usage: counts, thread_token_usage: total,
    }, offset);
    const snapshot = (total, offset) => event('event_msg', { type: 'token_count', info: { total_token_usage: total } }, offset);
    assert.deepEqual(await reader.refresh(), { total: 0, latest: null, cacheHit: null });
    await fs.appendFile(file, begin('turn-a', 1) + record('turn-a', 'r-a', a, a, 2) + snapshot(a, 3));
    assert.deepEqual(await reader.refresh(), { total: 120, latest: 120, cacheHit: 0.8 });
    await fs.appendFile(file, begin('turn-b', 4));
    assert.deepEqual(await reader.refresh(), { total: 120, latest: 0, cacheHit: 0.8 });
    await fs.appendFile(file, record('turn-b', 'r-b', b, combined, 5) + snapshot(combined, 6) + record('turn-a', 'r-a', a, a, 7));
    assert.deepEqual(await reader.refresh(), { total: 390, latest: 270, cacheHit: 0.8 });
    assert.deepEqual(await reader.refresh(), { total: 390, latest: 270, cacheHit: 0.8 });
  } finally { reader.close(); await fs.rm(home, { recursive: true, force: true }); }
});

// 新一轮已经开始后，迟到的请求仍属于旧轮，不能改变下一条累计快照的归属。
test('跨轮迟到的请求明细不吞掉本轮累计增量', async t => {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), 'dg-composer-late-'));
  const file = await logFile(home, first);
  const reader = new ConversationUsage(home, first, file);
  t.after(async () => { reader.close(); await fs.rm(home, { recursive: true, force: true }); });
  const initial = usage(100, 20, 80);
  await fs.appendFile(file, event('event_msg', { type: 'task_started', turn_id: 'old' }, 1)
    + event('event_msg', { type: 'token_count', info: { total_token_usage: initial } }, 2)
    + event('event_msg', { type: 'task_started', turn_id: 'new' }, 3));
  assert.deepEqual(await reader.refresh(), { total: 120, latest: 0, cacheHit: 0.8 });
  await fs.appendFile(file, event('token_usage_record', {
    thread_id: first, turn_id: 'old', response_id: 'late', usage: initial, turn_token_usage: initial, thread_token_usage: initial,
  }, 4) + event('event_msg', { type: 'token_count', info: { total_token_usage: usage(150, 30, 90) } }, 5));
  assert.deepEqual(await reader.refresh(), { total: 180, latest: 60, cacheHit: 0.6 });
  assert.deepEqual(reader.ledger.rows().map(row => [row.turn, row.kind]), [['old', 'canonical'], ['new', 'delta']]);
});

test('旧累计日志通过轮次边界计算最新轮，日志路径不允许越过实例会话目录', async () => {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), 'dg-composer-legacy-'));
  const file = await logFile(home, second);
  const reader = new ConversationUsage(home, second, file);
  try {
    const snapshot = (total, offset) => event('event_msg', { type: 'token_count', info: { total_token_usage: total } }, offset);
    await fs.appendFile(file, event('turn_context', { turn_id: 'old-a' }, 1) + snapshot(usage(200, 10, 50), 2)
      + event('event_msg', { type: 'task_started', turn_id: 'old-b' }, 3) + snapshot(usage(300, 30, 100), 4));
    assert.deepEqual(await reader.refresh(), { total: 330, latest: 120, cacheHit: 1 / 3 });
    const db = new DatabaseSync(path.join(home, 'state_5.sqlite'));
    db.prepare('INSERT INTO threads VALUES (?,?)').run(first, '/tmp/' + first + '.jsonl'); db.close();
    assert.equal(await findConversationLog(home, first), null);
  } finally { reader.close(); await fs.rm(home, { recursive: true, force: true }); }
});

// 等待 Worker 的实际异步结果，切换路由无需等待历史账本下一次扫描。
async function waitMessage(messages, predicate, timeout = 4500) {
  const until = Date.now() + timeout;
  while (Date.now() < until) {
    const found = messages.find(predicate);
    if (found) return found;
    await new Promise(resolve => setTimeout(resolve, 30));
  }
  throw new Error('未收到输入栏会话用量');
}

test('同一宿主切换到另一个对话清除旧值，并在日志追加后增量更新', async () => {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), 'dg-composer-worker-'));
  const one = await logFile(home, first), two = await logFile(home, second);
  const store = routeStore(home, first);
  const worker = new Worker(new URL('../../src/workers/composer-worker.js', import.meta.url));
  const messages = [];
  worker.on('message', message => messages.push(message));
  try {
    await fs.appendFile(one, event('event_msg', { type: 'task_started', turn_id: 'one' }, 1)
      + event('event_msg', { type: 'token_count', info: { total_token_usage: usage(90, 10, 45) } }, 2));
    worker.postMessage({ generation: 1, home });
    await waitMessage(messages, message => message.thread === first && message.usage?.total === 100);
    // 路由数据库和正在写入的日志短时不可见时，原有统计不得被反复清空。
    messages.length = 0;
    // Windows 不能重命名已打开的 SQLite 文件，临时改表名让真实路由查询在两次轮询内不可用。
    store.db.exec('ALTER TABLE settings RENAME TO settings_unavailable');
    try {
      assert.equal(readDesktopThread(home), undefined);
      await new Promise(resolve => setTimeout(resolve, 1100));
    } finally { store.db.exec('ALTER TABLE settings_unavailable RENAME TO settings'); }
    assert.equal(readDesktopThread(home), first);
    assert.ok(messages.every(message => message.thread === first && message.usage), '短暂路由读取失败不隐藏同一对话');
    await fs.rename(one, one + '.unavailable');
    try { await new Promise(resolve => setTimeout(resolve, 850)); }
    finally { await fs.rename(one + '.unavailable', one); }
    assert.ok(messages.every(message => message.thread === first && message.usage), '短暂日志读取失败不隐藏同一对话');
    await fs.appendFile(one, event('event_msg', { type: 'token_count', info: { total_token_usage: usage(190, 10, 90) } }, 3));
    await waitMessage(messages, message => message.thread === first && message.usage?.total === 200);
    messages.length = 0;
    store.route(`/local/${second}`);
    await waitMessage(messages, message => message.thread === second && message.usage?.total === 0);
    assert.equal(messages[0].thread, second);
    assert.equal(messages[0].usage, null);
    assert.ok(messages.every(message => message.thread !== first));
    await fs.appendFile(two, event('event_msg', { type: 'task_started', turn_id: 'two' }, 3)
      + event('event_msg', { type: 'token_count', info: { total_token_usage: usage(450, 50, 300) } }, 4));
    await waitMessage(messages, message => message.thread === second && message.usage?.latest === 500);
    store.route('/home');
    await waitMessage(messages, message => message.thread === null && message.usage === null);
  } finally { await worker.terminate(); store.db.close(); await fs.rm(home, { recursive: true, force: true }); }
});

test('设置默认关闭，只格式化本轮和缓存并跟随不同 DPI 的实际锚点', () => {
  assert.equal(normalizeSettings().showComposerUsage, false);
  assert.equal(normalizeSettings({ showComposerUsage: true }).showComposerUsage, true);
  assert.equal(normalizeSettings({ showComposerUsage: true }, { nativeDesktop: false }).showComposerUsage, false);
  assert.equal(composerUsageText({ total: 128300, latest: 12300, cacheHit: 0.7374 }), '本轮 12.3K · 缓存 73.7%');
  const frame = { x: 100, y: 40, width: 1200, height: 800 };
  const anchor = { left: 0.4, right: 0.78, y: 0.95, width: 1200, height: 800, scale: 1 };
  const short = composerPlacement(frame, anchor);
  const long = composerPlacement(frame, { ...anchor, right: 0.7 });
  assert.equal(short.bounds.x + short.bounds.width, 1036 - COMPOSER_LEFT_SHIFT);
  assert.equal(long.bounds.x + long.bounds.width, 940 - COMPOSER_LEFT_SHIFT);
  assert.equal(short.bounds.y + short.bounds.height / 2 + short.centerOffset, 800 - COMPOSER_UP_SHIFT);
  const measured = composerPlacement(frame, anchor, undefined, 210);
  assert.equal(measured.bounds.width, 210);
  assert.equal(measured.bounds.x + measured.bounds.width, 1036 - COMPOSER_LEFT_SHIFT);
  const physical = { ...frame, physicalBounds: { x: 150, y: 60, width: 1800, height: 1200 } };
  const display = { screenToDipPoint: p => ({ x: p.x / 1.5, y: p.y / 1.5 }), getDisplayNearestPoint: () => ({ scaleFactor: 1.5 }) };
  assert.deepEqual(composerPlacement(physical, anchor, display), short);
  assert.equal(composerPlacement(frame, { ...anchor, width: 500 }), null);
});

// 复现 Windows 托管机把请求的 32 像素高工具窗自动撑到 39 像素的情况。
test('输入栏小窗受系统最小尺寸限制时保留字形对齐与测量结果，移动和缩放后仍能调整', () => {
  const frame = { x: 0, y: 24, width: 1024, height: 680 };
  const anchor = { left: 218 / 1024, right: 724 / 1024, y: 637.5 / 680, width: 1024, height: 680, scale: 1.15 };
  const target = composerPlacement(frame, anchor, undefined, 152);
  let bounds = { x: 0, y: 0, width: 240, height: 39 }, calls = 0;
  const window = {
    // 以值拷贝模拟 Electron 的原生窗口读写，不能靠修改返回对象伪造尺寸变化。
    getBounds: () => ({ ...bounds }),
    // 系统会在实际设置时限制宽度和高度。
    setBounds(value) {
      calls++;
      bounds = { ...value, width: Math.max(136, value.width), height: Math.max(39, value.height) };
    },
  };
  assert.equal(target.bounds.height, 32);
  const first = placeComposerWindow(window, target);
  assert.equal(first.resized, true);
  assert.equal(bounds.height, 39);
  assert.equal(bounds.x + bounds.width, target.bounds.x + target.bounds.width);
  assert.equal(bounds.y + bounds.height / 2 + first.centerOffset, frame.y + 637.5 - COMPOSER_UP_SHIFT * anchor.scale);
  const writes = calls;
  const stable = placeComposerWindow(window, target, first);
  assert.equal(stable.resized, false);
  assert.equal(calls, writes);
  const moved = placeComposerWindow(window, composerPlacement({ ...frame, x: 80, y: 30 }, anchor, undefined, 152), stable);
  assert.equal(moved.resized, false);
  assert.equal(bounds.x, first.bounds.x + 80);
  assert.equal(bounds.y, first.bounds.y + 6);
  const narrow = placeComposerWindow(window, composerPlacement(frame, anchor, undefined, 96), moved);
  assert.equal(bounds.width, 136);
  assert.equal(bounds.x + bounds.width, target.bounds.x + target.bounds.width);
  const enlarged = placeComposerWindow(window, composerPlacement(frame, { ...anchor, scale: 2 }, undefined, 216), narrow);
  assert.equal(enlarged.resized, true);
  assert.equal(bounds.height, 52);
  assert.equal(bounds.width, 216);
});

// 合成独立的灰度工具栏图，麦克风是通用几何笔画，测试不使用用户截图或产品素材。
function toolbar(scale, modelWidth, dark = false, labelShift = 0, hover = false, options = {}) {
  const width = Math.round(1040 * scale), height = Math.round(125 * scale), bg = dark ? 32 : 255, fg = dark ? 230 : 25;
  const data = new Uint8ClampedArray(width * height * 4);
  const micX = options.micX ?? 950, y = options.y ?? 87, ringX = micX - modelWidth - 43;
  // 使用四倍采样生成任意缩放下的抗锯齿胶囊、麦克风底座和空心圆环。
  function draw(left, right, top, bottom, ink, shape) {
    for (let py = Math.max(0, Math.floor(top * scale)); py < Math.min(height, Math.ceil(bottom * scale)); py++)
      for (let px = Math.max(0, Math.floor(left * scale)); px < Math.min(width, Math.ceil(right * scale)); px++) {
        let hits = 0;
        for (const a of [0.125, 0.375, 0.625, 0.875]) for (const b of [0.125, 0.375, 0.625, 0.875]) if (shape((px + a) / scale, (py + b) / scale)) hits++;
        if (!hits) continue;
        const at = (py * width + px) * 4, value = Math.round(data[at] + (ink - data[at]) * hits / 16);
        data[at] = data[at + 1] = data[at + 2] = value;
      }
  }
  for (let i = 0; i < data.length; i += 4) { data[i] = data[i + 1] = data[i + 2] = bg; data[i + 3] = 255; }
  draw(micX - 9, micX + 9, y - 9, y + 9, fg, (x, row) => {
    const dx = x - micX + 0.5, dy = row - y;
    const near = dy < -3.5 ? dy + 3.5 : dy > -0.5 ? dy + 0.5 : 0;
    const capsule = Math.abs(Math.hypot(dx, near) - 2.8) < 0.65;
    const support = dy >= 1.4 && Math.abs(Math.hypot(dx / 5.5, (dy - 1.4) / 4.2) - 1) < 0.13;
    return capsule || support || Math.abs(dx) < 0.55 && dy >= 5 && dy <= 7.5;
  });
  const outline = dark ? bg + 30 : bg - 22;
  if (!options.hideRing) draw(ringX - 7, ringX + 7, y - 7, y + 7, outline, (x, row) => Math.abs(Math.hypot(x - ringX, row - y) - 5.5) < 0.9);
  if (!options.hideAction) draw(micX + 21, micX + 51, y - 15, y + 15, dark ? 200 : 75, (x, row) => Math.hypot(x - micX - 36, row - y) < 14);
  // 模型名可以任意长度，圆环后留有真实字号量级的文字空隙。
  const textY = y + labelShift;
  for (let x = ringX + 21; x < micX - 18; x += 7) {
    draw(x, x + 4, textY - 5, textY + 5, fg, (px, py) => px < x + 1.2 || py > textY + 3.2 || py < textY - 3.2);
  }
  // 模拟问答卡片或侧栏的加载环：后面虽有短文字，和真正的模型选择区之间存在明显空白。
  if (options.sidebarRing) {
    const spinner = ringX - 250;
    draw(spinner - 7, spinner + 7, y - 7, y + 7, outline, (x, row) => Math.abs(Math.hypot(x - spinner, row - y) - 5.5) < .9);
    for (let x = spinner + 21; x < spinner + 64; x += 7)
      draw(x, x + 4, y - 5, y + 5, fg, (px, py) => px < x + 1.2 || py > y + 3.2 || py < y - 3.2);
  }
  // 模拟捕获鼠标指针进入统计文字区，空白扫描会遇到短暂的深色笔画。
  if (hover) draw(ringX - 40, ringX - 25, y - 6, y + 12, fg, (x, row) => x - (ringX - 40) < row - y + 7);
  return { width, height, data, ringX };
}

// 按指定像素列拼接同尺寸的工具栏夹具，保留最左栏的圆环坐标作为预期位置。
function joinToolbars(left, right, cut) {
  for (let y = 0; y < left.height; y++) {
    const start = (y * left.width + cut) * 4;
    left.data.set(right.data.subarray(start, (y + 1) * left.width * 4), start);
  }
  return left;
}

// 无界面夹具：在同一帧拼合主对话和右侧子代理的完整工具栏，两栏的圆环可分别遮挡。
function splitToolbar(scale, dark, main = {}, child = {}) {
  const left = toolbar(scale, 90, dark, 0, false, { micX: 490, ...main });
  const right = toolbar(scale, child.modelWidth ?? 110, dark, 0, false, { y: 82, ...child });
  return joinToolbars(left, right, Math.round(560 * scale));
}

// 无界面回归：子代理的麦克风更靠上，或恰好占据展开前的位置，都不能抢走主会话的用量。
test('展开子代理后输入栏用量跟随主对话，收起后恢复单栏', () => {
  for (const [scale, dark] of [[1, false], [1.5, true]]) {
    const single = toolbar(scale, 90, dark);
    const original = detectComposerAnchor(single);
    assert.ok(original, '单栏必须先能定位');
    const split = splitToolbar(scale, dark);
    const fresh = detectComposerAnchor(split);
    assert.ok(fresh && Math.abs(fresh.right - (split.ringX - 11) * scale) < 6 * scale, '双栏首帧应选左侧主对话');
    const opened = detectComposerAnchor(splitToolbar(scale, dark, {}, { y: 87 }), original);
    assert.ok(opened && Math.abs(opened.right - fresh.right) <= 2, '不能把原位置上的子代理当成主对话');
    const closed = detectComposerAnchor(single, opened);
    assert.ok(closed && Math.abs(closed.right - original.right) <= 2, '收起面板后应恢复单栏定位');
  }
});

// 无界面回归：连续两帧误定位就会越过主进程的位置确认，需从识别端阻止跨栏切换。
test('主栏与子代理交替遮挡时，短时保留主栏位置，超时收起', () => {
  const split = splitToolbar(1, false);
  const main = detectComposerAnchor(splitToolbar(1, false, {}, { hideRing: true }));
  assert.ok(main);
  const previous = detectComposerAnchor(split, main);
  assert.ok(previous && previous.right === main.right);
  const { width, height, data } = split;
  const original = normalizedComposerAnchor(previous, width, 680, height);
  assert.deepEqual(Object.keys(original).sort(), ['dark', 'height', 'left', 'obscured', 'right', 'scale', 'width', 'y'],
    '主进程只接收当前主栏的归一化几何和显示状态');
  // 用 Windows 兼容采样的灰度格式逐帧遮住不同控件，最后遮住整个主栏。
  const pixels = Uint8Array.from({ length: width * height }, (_, i) => data[i * 4]);
  for (const [start, end] of [[348, 366], [480, 500], [507, 544], [0, 560]]) {
    const covered = pixels.slice();
    for (let y = 0; y < height; y++) covered.fill(255, y * width + start, y * width + end);
    const found = detectComposerAnchor({ width, height, pixels: covered }, previous);
    const missing = normalizedComposerAnchor(found, width, 680, height);
    assert.ok(!missing || missing.obscured, `遮住主栏 ${start}–${end} 时不能改用子代理的圆环`);
    assert.equal(stabilizeComposerAnchor(original, missing, false, 1000, 1500), original);
    assert.equal(stabilizeComposerAnchor(original, missing, false, 1000, 1001 + COMPOSER_ANCHOR_GRACE), null);
  }
  // 旧帧过期后只剩主栏麦克风和发送按钮时，也不能仅凭完整的子代理工具栏显示用量。
  assert.equal(detectComposerAnchor(splitToolbar(1, false, { hideRing: true })), null);
  assert.equal(detectComposerAnchor(split, previous).right, main.right);
});

// 无界面回归：主栏在超宽窗口中可能只占左侧很小一段。即使排不下用量也不能跳到右栏。
test('超宽分栏拖过窗口四分之一时仍以主栏实际空间为准', () => {
  for (const micX of [270, 235, 195]) {
    const source = splitToolbar(1, false, { micX });
    const found = detectComposerAnchor(source);
    assert.ok(found && Math.abs(found.microphone.x - micX) <= 2, `主栏麦克风在 ${micX} 时选错了输入栏`);
    const frame = { x: 0, y: 0, width: source.width, height: 680 };
    const anchor = normalizedComposerAnchor(found, frame.width, frame.height, source.height);
    assert.equal(!!composerPlacement(frame, anchor), micX !== 195);
  }
});

// 无界面回归：同一主栏先后遇到侧栏加载、主栏遮挡和侧栏改名，不得把用量放到子代理。
test('两栏轮流遮挡和侧栏更换模型时保留分栏身份', () => {
  const single = toolbar(1, 90, false, 0, false, { micX: 740 });
  const original = detectComposerAnchor(single);
  const split = splitToolbar(1, false);
  const opened = detectComposerAnchor(split, original);
  const loading = detectComposerAnchor(splitToolbar(1, false, {}, { hideRing: true }), opened);
  assert.ok(opened && loading && loading.right === opened.right);
  for (const previous of [loading, opened, expiredComposerAnchor(loading)]) {
    for (const modelWidth of [110, 180]) {
      const child = toolbar(1, modelWidth, false, 0, false, { y: 82 });
      assert.equal(detectComposerAnchor(child, previous), null, '侧栏单独可见时不能变成主栏');
    }
    assert.equal(detectComposerAnchor(single, previous).right, original.right, '真正收起后恢复主栏');
  }
});

// 无界面回归：右侧两个子代理的匹配分数可能不同，均不能在主栏遮挡时接管定位。
test('三栏布局中遮住主对话时不跳到中间或最右侧子代理', () => {
  const single = toolbar(1, 90, false, 0, false, { micX: 720 });
  const agents = splitToolbar(1, false);
  const three = joinToolbars(toolbar(1, 90, false, 0, false, { micX: 255 }), agents, 325);
  const opened = detectComposerAnchor(three, detectComposerAnchor(single));
  assert.ok(opened && Math.abs(opened.microphone.x - 255) < 2);
  assert.equal(detectComposerAnchor(agents, opened), null);
  const right = toolbar(1, 110, false, 0, false, { y: 82 });
  assert.equal(detectComposerAnchor(right, expiredComposerAnchor(opened)), null);
  assert.equal(detectComposerAnchor(three, opened).right, opened.right);
});

// 无界面回归：两栏同模型时原单栏和右栏可能完全重合。旧帧超时不能误认仍有左栏的场景。
test('同模型同位置的右栏要核对左栏，真正收起后仍可恢复单栏', () => {
  const single = toolbar(1, 90);
  const split = splitToolbar(1, false, {}, { y: 87, modelWidth: 90 });
  const opened = detectComposerAnchor(split, detectComposerAnchor(single));
  assert.ok(opened && opened.right < split.width / 2);
  assert.equal(detectComposerAnchor(single, opened), null, '短时遮挡不能立即切换到完全重合的右栏');
  const expired = expiredComposerAnchor(opened);
  // 左栏只遮住麦克风，圆环、模型文字和发送按钮仍能证明主栏存在。
  for (let y = 0; y < split.height; y++)
    split.data.fill(255, (y * split.width + 480) * 4, (y * split.width + 500) * 4);
  assert.equal(detectComposerAnchor(split, expired), null);
  assert.equal(detectComposerAnchor(single, expired).right, detectComposerAnchor(single).right);
  const longer = toolbar(1, 200);
  assert.equal(detectComposerAnchor(longer, expired).right, detectComposerAnchor(longer).right);
});

// 将相同工具栏按 Windows 桥的二进制格式分块发送，核对跨管道边界的尺寸与坐标。
test('Windows 灰度采样复用同一进程，拆分和缩放后仍能定位输入栏', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const child = Object.assign(new EventEmitter(), { stdin: new PassThrough(), stdout: new PassThrough(),
    kill() { this.killed = true; } });
  let launches = 0;
  const anchors = [];
  const stop = observeWindowsComposer({ id: 42, pid: 7 }, anchor => anchors.push(anchor), () => { launches++; return child; });
  t.after(stop);
  for (const scale of [1, 1.5]) {
    const source = toolbar(scale, 90);
    const { width, height, data } = source, fullHeight = Math.round(660 * scale);
    const header = Buffer.alloc(12), band = Buffer.alloc(width * 330, 255);
    header.writeUInt32LE(width);
    header.writeUInt32LE(fullHeight, 4);
    header.writeUInt32LE(330, 8);
    for (let i = 0; i < width * height; i++) band[band.length - width * height + i] = data[i * 4];
    assert.equal(child.stdin.read().toString(), 'frame\n');
    child.stdout.write(header.subarray(0, 7));
    await setImmediate();
    child.stdout.write(header.subarray(7));
    for (let offset = 0; offset < band.length; offset += 16384) {
      child.stdout.write(band.subarray(offset, offset + 16384));
      await setImmediate();
    }
    const found = detectComposerAnchor(source), result = anchors.at(-1);
    assert.equal(result.width, width);
    assert.equal(result.height, fullHeight);
    assert.equal(result.right, found.right / width);
    assert.ok(Math.abs(result.y * fullHeight - (fullHeight - height + found.y)) < 1);
    assert.equal(Object.hasOwn(result, 'pixels'), false);
    t.mock.timers.tick(500);
  }
  stop();
  t.mock.timers.tick(60000);
  assert.equal(launches, 1);
  assert.equal(anchors.length, 2);
  assert.equal(child.killed, true);
});

// 使用不同主题和缩放校验视频的工具栏定位结果。
test('视觉定位跟随长短模型名、浅深色工具栏与缩放比例，空白画面不会产生锚点', () => {
  for (const scale of [0.8, 1, 1.5]) {
    for (const dark of [false, true]) {
      const short = toolbar(scale, 90, dark), long = toolbar(scale, 200, dark);
      const a = detectComposerAnchor(short), b = detectComposerAnchor(long, a);
      assert.ok(a && b, `缩放 ${scale}，深色 ${dark} 的工具栏未识别`);
      assert.equal(a.dark, dark);
      assert.equal(b.dark, dark);
      assert.ok(Math.abs(a.right - (short.ringX - 11) * scale) < 6 * scale);
      assert.ok(Math.abs((a.right - b.right) - 110 * scale) < 8 * scale);
    }
  }
  const blank = { width: 800, height: 120, data: new Uint8ClampedArray(800 * 120 * 4).fill(255) };
  assert.equal(detectComposerAnchor(blank), null);
});

test('按模型字形中心定位，吸收细小抖动和短暂漏帧，持续丢失锚点后收起', () => {
  const plain = detectComposerAnchor(toolbar(1, 90));
  const shifted = detectComposerAnchor(toolbar(1, 90, false, 2));
  assert.ok(plain && shifted);
  assert.ok(Math.abs(shifted.y - plain.y - 2) <= 1, '文字应跟随模型字形中心而不是固定圆环中心');
  const hovered = detectComposerAnchor(toolbar(1, 90, false, 0, true), plain);
  assert.ok(hovered);
  assert.ok(hovered.right - hovered.left < 65, '模拟光标应使原始空白宽度收窄');
  // 和实际渲染器跨进程回传保持同样的归一化坐标。
  const normalize = anchor => ({ ...anchor, left: anchor.left / 1040, right: anchor.right / 1040, y: anchor.y / 125, width: 1040, height: 125 });
  const original = normalize(plain), pointer = normalize(hovered);
  assert.equal(stabilizeComposerAnchor(original, pointer, true, 1000, 1400).left, original.left);
  assert.equal(stabilizeComposerAnchor(original, pointer, false, 1000, 1400).left, pointer.left);
  assert.equal(stabilizeComposerAnchor(original, null, false, 1000, 1600), original);
  assert.equal(stabilizeComposerAnchor(original, null, true, 1000, 1001 + COMPOSER_ANCHOR_GRACE), null);
  assert.equal(stabilizeComposerAnchor(original, { ...original, obscured: true }, true, 1000, 5000), original);
  assert.equal(stabilizeComposerAnchor(original, { ...original, obscured: true }, false, 1000, 1600), original);
  const jitter = { ...original, right: original.right + 1 / original.width, y: original.y + 1 / original.height };
  assert.equal(stabilizeComposerAnchor(original, jitter, false, 1000, 1500).right, original.right);
  assert.equal(stabilizeComposerAnchor(original, jitter, false, 1000, 1500).y, original.y);
  const moved = detectComposerAnchor(toolbar(1, 200, false, 0, true));
  assert.ok(moved);
  const next = normalize(moved);
  assert.equal(stabilizeComposerAnchor(original, next, true, 1000, 1600), next);
});

test('问答面板的加载环无法抢占模型锚点，捕获自己的悬浮文字时仍识别真实留白', () => {
  const source = toolbar(1, 90);
  const anchor = detectComposerAnchor(source);
  assert.ok(anchor);
  const question = detectComposerAnchor(toolbar(1, 90, false, 0, false, { hideRing: true, sidebarRing: true }), anchor);
  assert.ok(!question || question.obscured, '侧栏圆环和分离的文字不能被接受为输入栏');
  assert.equal(detectComposerAnchor(toolbar(1, 90, false, 0, false, { hideAction: true })), null);
  const overlay = { width: 128, height: 22, x: Math.round(anchor.right - COMPOSER_LEFT_SHIFT - 128),
    y: Math.round(anchor.y - COMPOSER_UP_SHIFT - 11), data: new Uint8ClampedArray(128 * 22 * 4) };
  // 将独立字形遮罩绘制到合成捕获帧，模拟 window capture 包含自己的 Tokens 标签。
  for (let y = 6; y < 17; y++) for (let x = 4; x < 124; x++) {
    if (x % 9 >= 5 || (y < 9 && x % 9 > 1)) continue;
    overlay.data[(y * overlay.width + x) * 4 + 3] = 255;
    const at = ((overlay.y + y) * source.width + overlay.x + x) * 4;
    source.data[at] = source.data[at + 1] = source.data[at + 2] = 104;
  }
  const occluded = detectComposerAnchor(source, anchor);
  assert.ok(occluded && occluded.right - occluded.left < 65);
  const restored = detectComposerAnchor(source, anchor, overlay);
  assert.ok(restored && Math.abs(restored.right - anchor.right) <= 2 && Math.abs(restored.left - anchor.left) <= 2, JSON.stringify(restored));
});
