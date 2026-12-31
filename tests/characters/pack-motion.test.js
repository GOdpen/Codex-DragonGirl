import test from 'node:test';
import assert from 'node:assert/strict';
import { PackMotion } from '../../src/renderer/pack-portrait.js';
import { REST_POSE } from '../../src/renderer/portrait-motion.js';
import { eyeTrackingEnabled } from '../../src/shared/gaze.js';
import { imagePoint } from '../../src/shared/hit-test.js';

const rect = { x: 10, y: 20, width: 400, height: 240 };
const gesture = { scaleX: 1, scaleY: 1, angle: 0 };
const bodyMotion = { x: 30, y: 40 };
const gaze = { pupils: 'pupils.png', x: 3, y: 2 };
// 构造使用固定画幅和可选身体标定的测试清单。
const pack = portrait => ({ width: 200, height: 120, portrait: { idle: 'idle.png', ...portrait } });

// 使用真实动画控制器，手动推进帧时钟，避免依赖桌面或实际刷新率。
function setup(t, portrait) {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  t.mock.method(performance, 'now', () => Date.now());
  const frames = new Map();
  let id = 0;
  globalThis.document = { hidden: false };
  globalThis.requestAnimationFrame = fn => { frames.set(++id, fn); return id; };
  globalThis.cancelAnimationFrame = key => frames.delete(key);
  const motion = new PackMotion(() => {});
  const model = { rect, appearance: { pack: pack(portrait), settings: {} } };
  const canvas = { look: t.mock.fn(), changePose: t.mock.fn(async () => {}) };
  // 按指定手势更新临时画布，不控制真实光标。
  function update(pressed = false, pose = gesture) {
    motion.configure(canvas, model, pressed, pose);
  }
  // 手动推进当前一批帧回调，避免依赖系统刷新率。
  function step(ms = 32) {
    t.mock.timers.tick(ms);
    const pending = [...frames.values()];
    frames.clear();
    for (const frame of pending) frame(performance.now());
  }
  t.after(() => {
    motion.configure(null, {}, false);
    delete globalThis.document;
    delete globalThis.requestAnimationFrame;
    delete globalThis.cancelAnimationFrame;
  });
  update();
  return { motion, model, canvas, frames, step, update };
}

test('窗口外轮询只为正在使用的瞳孔或身体跟随开启', () => {
  // 核对不同动作配置下是否需要跟踪光标。
  const follows = (portrait, settings = {}) => eyeTrackingEnabled('plugin', settings, pack(portrait));
  assert.equal(follows({}), false);
  assert.equal(follows({ bodyMotion }), true);
  assert.equal(follows({ bodyMotion }, { motion: false }), false);
  assert.equal(follows({ gaze }, { motion: false }), true);
  assert.equal(follows({ gaze, bodyMotion }, { eyeTracking: false }), false);
});

test('单图角色以原图中点跟随，翻转时身体仍朝屏幕上的鼠标倾斜', t => {
  const { motion, frames, step, update } = setup(t, { bodyMotion });
  const center = { x: 70, y: 100 };
  motion.follow(center);
  assert.deepEqual(motion.body.target, { x: 0, y: 0 });
  motion.follow({ x: 1000, y: 100 });
  for (let i = 0; i < 20; i++) step();
  assert.ok(motion.pose.translateX > 0 && motion.pose.angle > 0);
  const target = motion.body.target;
  motion.follow({ x: 70, y: -500 });
  assert.ok(motion.body.target.y < 0);
  motion.follow({ x: 1000, y: 100 });
  const started = motion.body.idleStarted;
  update();
  assert.deepEqual(motion.body.target, target);
  assert.equal(motion.body.idleStarted, started);
  assert.equal(frames.size, 1);
  update(false, { ...gesture, scaleX: -1 });
  assert.ok(motion.body.target.x > 0);
  update(false, { ...gesture, scaleX: 0 });
  assert.deepEqual(motion.body.target, { x: 0, y: 0 });
  // 透明命中使用实际绘制姿态反求原图位置。
  const pose = { ...motion.pose, scaleX: -1 };
  const point = { x: rect.x + rect.width / 2 + pose.translateX, y: rect.y + rect.height + pose.translateY };
  assert.deepEqual(imagePoint(point, rect, pose), { x: 0.5, y: 1 });
});

test('视线与身体共用稳定锚点，停用视线、拖动、隐藏和换图分别复位', t => {
  const { motion, model, canvas, frames, step, update } = setup(t, { bodyMotion, gaze });
  const point = { x: 70, y: 100 };
  motion.follow(point);
  assert.deepEqual(canvas.look.mock.calls.at(-1).arguments[0], { x: 0.5, y: 0.5 });
  motion.follow({ x: 1000, y: 100 });
  step();
  const first = canvas.look.mock.calls.at(-1).arguments[0];
  step();
  motion.follow({ x: 1000, y: 100 });
  assert.deepEqual(canvas.look.mock.calls.at(-1).arguments[0], first);
  update(false, { ...gesture, scaleX: -1 });
  assert.ok(canvas.look.mock.calls.at(-1).arguments[0].x < 0.5);
  update(false, { ...gesture, scaleX: 0 });
  assert.deepEqual(canvas.look.mock.calls.at(-1).arguments[0], { x: 0.5, y: 0.5 });
  model.appearance.settings.eyeTracking = false;
  update();
  assert.deepEqual(motion.body.target, { x: 0, y: 0 });
  assert.deepEqual(canvas.look.mock.calls.at(-1).arguments[0], { x: 0.5, y: 0.5 });
  assert.equal(frames.size, 1);
  model.appearance.settings.eyeTracking = true;
  update(true);
  assert.equal(motion.pose, REST_POSE);
  assert.equal(frames.size, 0);
  update();
  document.hidden = true;
  update();
  assert.equal(frames.size, 0);
  document.hidden = false;
  update();
  model.appearance.settings.motion = false;
  update();
  assert.equal(motion.pose, REST_POSE);
  assert.equal(frames.size, 0);
  motion.follow({ x: 1000, y: 100 });
  assert.ok(canvas.look.mock.calls.at(-1).arguments[0].x > 0.5);
  model.appearance.settings.motion = true;
  update();
  model.appearance.pack = pack({ gaze });
  motion.configure({ look: canvas.look }, model, false, gesture);
  assert.equal(motion.pose, REST_POSE);
  assert.equal(frames.size, 0);
  motion.follow({ x: 210, y: 140 });
  assert.deepEqual(canvas.look.mock.calls.at(-1).arguments[0], { x: 0.5, y: 0.5 });
  motion.configure(null, model, false, gesture);
  motion.follow(point);
  assert.equal(frames.size, 0);
});

test('眨眼和手动动作保持同一身体姿态，过期表情不会触发新角色点头', async t => {
  const { motion, canvas, frames, update } = setup(t, {
    bodyMotion, blink: 'blink.png', happy: 'happy.png', sad: 'sad.png',
    motions: [{ id: 'wave', frames: [{ image: 'wave.png', ms: 120 }] }],
  });
  const timer = motion.timer;
  update();
  assert.equal(motion.timer, timer);
  const started = motion.body.idleStarted;
  const blink = motion.run([{ image: 'blink.png', ms: 145 }]);
  await Promise.resolve();
  t.mock.timers.tick(145);
  await blink;
  assert.equal(motion.body.gestureAction, undefined);
  motion.play('happy');
  await Promise.resolve();
  assert.ok(motion.body.gestureAction);
  motion.play('sad');
  await Promise.resolve();
  assert.ok(motion.body.gestureAction);
  motion.play('pack.wave');
  await Promise.resolve();
  assert.equal(motion.body.gestureAction, undefined);
  assert.equal(motion.body.idleStarted, started);
  assert.equal(frames.size, 1);
  const delayed = Promise.withResolvers();
  canvas.changePose.mock.mockImplementation(file => file === 'sad.png' ? delayed.promise : Promise.resolve());
  const pending = motion.run([{ image: 'sad.png', ms: 200 }], 'sad');
  motion.configure({}, { rect, appearance: { pack: pack({ bodyMotion }) } }, false, gesture);
  delayed.resolve();
  await pending;
  assert.equal(motion.body.gestureAction, undefined);
  assert.equal(frames.size, 1);
});
