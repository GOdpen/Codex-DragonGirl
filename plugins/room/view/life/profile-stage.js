import * as T from '../vendor/three.module.min.js';
import { roster, friendName } from './roster.js';
import { lineup, pickedSlot, wrap, arcDistance } from './lineup.js';
import { makeActor } from './models.js';
import { eyelidsFor } from './blink.js';
import { reducedMotion, softwareRenderer } from '../motion.js';
import { wardrobe } from './wardrobe.js';

const total = roster.length;
// 一张画布展示九人轮盘的可见部分。轮换仅移动模型，不重建画布或更换渲染器。
export function profileStage($, copy, locale) {
  const dialog = $('profiles'),
    canvas = $('portrait'),
    stage = canvas.parentElement,
    spinner = $('profile-spinner');
  const title = $('profile-title'),
    view = $('view-profile'),
    sheet = wardrobe($, copy);
  const prev = $('prev-actor'),
    next = $('next-actor'),
    position = $('position-mark');
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 8000);
  camera.position.z = 4000;
  scene.fog = new T.Fog('#f5f2ff', 4160, 5150);
  const cast = new Map();
  const shadows = stage.querySelector('.group-stage');
  const marks = roster.map(() => shadows.appendChild(document.createElement('i')));
  const dots = roster.map(() => position.appendChild(document.createElement('i')));
  let renderer,
    software = false,
    frame = 0,
    previous = 0,
    previewTime = 0,
    resizePending = true,
    opacity = 1,
    enabled = false,
    session = 0,
    requested = 0,
    active = 0,
    cursor = 0,
    spin = null,
    press = null,
    yaw = 0,
    geometry = null,
    sent = -1;
  // 仅龙娘可以进入详情，切换伙伴不会带出她的物品和状态。
  function identity(i, alpha = 1) {
    if (alpha !== opacity) {
      opacity = alpha;
      title.style.opacity = view.style.opacity = String(alpha);
    }
    if (sent === i) return;
    sent = i;
    const name = friendName(roster[i].id, locale);
    title.textContent = name;
    canvas.setAttribute('aria-label', name);
    if (i !== 0 && document.activeElement === view) next.focus({ preventScroll: true });
    view.hidden = i !== 0;
    for (const [j, dot] of dots.entries()) dot.toggleAttribute('data-selected', j === i);
    for (const [button, side, label] of [
      [prev, -1, copy.previousActor],
      [next, 1, copy.nextActor],
    ]) {
      // 辅助阅读保留方向和目标名字，鼠标连点时不反复弹出系统提示。
      button.setAttribute('aria-label', label + ' · ' + friendName(roster[wrap(i + side)].id, locale));
    }
  }
  // 尺寸观察器在合成前触发，此处若重置画布会清掉已经绘制的一帧。将尺寸更新留到下次绘制。
  function resize() {
    resizePending = true;
    schedule();
  }
  // 真实窗口变动时，在同一个绘制回调里更新投影和帧缓冲。
  function measure() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return false;
    const pixel = Math.min(devicePixelRatio, 2, Math.sqrt((software ? 400000 : 2650000) / (w * h)));
    const width = Math.round(w * pixel),
      height = Math.round(h * pixel);
    if (canvas.width !== width || canvas.height !== height) renderer.setSize(width, height, false);
    Object.assign(camera, { left: -w / 2, right: w / 2, top: h / 2, bottom: -h / 2 });
    camera.updateProjectionMatrix();
    scene.fog.color.set(document.documentElement.dataset.dark === 'true' ? '#393650' : '#eeebfd');
    sheet.measure();
    geometry = null;
    resizePending = false;
    return true;
  }
  // 重新排版时只设置九个脚底投影的位置，空闲帧不会反复测量 DOM。
  function layout() {
    if (geometry && geometry.cursor === cursor) return geometry;
    const info = sheet.arrange(lineup(camera.right * 2, camera.top * 2, cursor));
    const { slots, arrowX, arrowY } = info;
    for (const [i, s] of slots.entries()) {
      const m = marks[i];
      m.hidden = !s.visible || !cast.has(i);
      if (m.hidden) continue;
      for (const [key, n] of Object.entries({ x: s.x, y: s.y, size: s.size }))
        m.style.setProperty('--' + key, n.toFixed(2) + 'px');
    }
    stage.style.setProperty('--switch-x', arrowX + 'px');
    stage.style.setProperty('--switch-y', arrowY + 'px');
    stage.style.setProperty('--dots-y', arrowY - 2 + 'px');
    geometry = { ...info, cursor };
    return geometry;
  }
  // 两侧保持正面，正中可手动转身。出屏后保留模型，只停掉不可见的骨架更新和绘制。
  function draw(dt, t) {
    const { slots, width, height } = layout();
    const still = software || reducedMotion();
    if (!still) previewTime += dt;
    for (const [i, { actor, scale, eyelids }] of cast) {
      const { x, y, size, depth, visible } = slots[i],
        object = actor.object;
      object.visible = visible;
      if (!visible) continue;
      object.position.set(x - width / 2, height / 2 - y, -depth);
      object.rotation.y = spin ? (i === spin.rotated ? spin.angle * (1 - t) : 0) : i === active ? yaw : 0;
      object.scale.setScalar(scale * size);
      if (!still) actor.update(dt);
      eyelids(roster[i].id, still ? 0 : previewTime);
    }
    renderer.render(scene, camera);
  }
  // 不可见时立即停帧，减弱动态效果下继续支持直接切换和手动旋转。
  function schedule() {
    if (!frame && enabled && dialog.open && !document.hidden) frame = requestAnimationFrame(paint);
  }
  // 九个模型都就绪并绘制完当前视野后才结束等待。选角期间保持旧场景，文字与数据在换位时淡入淡出。
  function paint(now) {
    frame = 0;
    if (!enabled || !dialog.open || document.hidden) return;
    if (resizePending && !measure()) return;
    const dt = previous ? Math.min(0.064, Math.max(0, now - previous) / 1000) : 0;
    previous = now;
    let t = 1;
    if (spin) {
      spin.elapsed = Math.min(1, spin.elapsed + dt / spin.seconds);
      const u = reducedMotion() ? 1 : spin.elapsed;
      t = u * u * (3 - 2 * u);
      cursor = t >= 1 ? active : spin.start + spin.range * t;
      const focus = Math.min(1, Math.max(0, (Math.abs(t - 0.5) - 0.07) * 3.4));
      if (!spin.exchange) identity(active, spin.opacity + (1 - spin.opacity) * t);
      else if (t < 0.5) identity(sent, focus * spin.opacity);
      else identity(active, focus);
      if (t >= 1) spin = null;
    }
    if (sheet.advance(dt, software || reducedMotion())) geometry = null;
    draw(dt, t);
    if (
      cast.size === total &&
      !spin &&
      !sheet.moving &&
      sent === active &&
      canvas.getAttribute('aria-busy') === 'true'
    ) {
      view.disabled = false;
      canvas.setAttribute('aria-busy', 'false');
      spinner.hidden = true;
    }
    // CPU 光栅器只在用户操作或尺寸改变时绘制，避免九人轮盘无人操作时持续占用处理器。
    if (spin || sheet.moving || (!software && !reducedMotion() && cast.size)) schedule();
  }
  // 一次打开只加载每位角色一次。旧预览仍在排队的结果无法进入新会话。
  async function prepare(i, token) {
    // 关闭或重新打开时丢弃延迟到达的任务。
    const wanted = () => token === session && dialog.open;
    const actor = await makeActor(roster[i].id, 0.6, wanted, { waiting: i !== 0 });
    if (!actor || !wanted()) {
      actor?.dispose();
      return;
    }
    actor.play('Idle', 0.18 + i * 0.34);
    scene.add(actor.object);
    cast.set(i, { actor, scale: actor.object.scale.x, eyelids: eyelidsFor(actor) });
    geometry = null;
    if (i === active) spinner.hidden = true;
    schedule();
  }
  // 先准备前排，再左右交替填充两侧，等待期间仍能关闭页面。
  async function fill(token) {
    try {
      await Promise.all([0, 1, 8, 2, 7, 3, 6, 4, 5].map((i) => prepare(i, token)));
      if (token !== session || !dialog.open) return;
      select(requested);
    } catch {
      if (token !== session || !dialog.open) return;
      title.textContent = copy.previewWait;
      sent = -1;
      spinner.hidden = true;
      canvas.setAttribute('aria-busy', 'false');
    }
  }
  // 选中的角色沿短弧来到中间。连续操作从当下的位置重新转向，转过首尾不反跳。
  function select(i) {
    requested = wrap(i);
    if (cast.size !== total) return;
    const rotated = spin?.rotated ?? active,
      angle = cast.get(rotated).actor.object.rotation.y;
    active = requested;
    const range = arcDistance(active, cursor);
    yaw = 0;
    canvas.setAttribute('aria-busy', 'true');
    if (!range || software || reducedMotion()) {
      spin = null;
      cursor = active;
      identity(active);
    } else {
      spin = {
        start: cursor,
        opacity,
        exchange: sent !== active,
        range,
        rotated,
        angle,
        elapsed: 0,
        seconds: 0.268 + Math.min(4, Math.abs(range)) * 0.144,
      };
    }
    schedule();
  }
  // 按钮和左右键按固定名册轮换，首尾相连。
  function step(direction) {
    if (sheet.active || sheet.moving) return;
    press = null;
    select(requested + direction);
  }
  // 拾取按当前站位反查角色，回到后排的龙娘同样能被点中。
  function pick(e) {
    if (!geometry || spin || sheet.active || sheet.moving) return -1;
    const area = canvas.getBoundingClientRect();
    const index = pickedSlot(geometry.slots, e.clientX - area.left, e.clientY - area.top);
    return index !== active ? index : -1;
  }
  // 拖动和方向键共用角度归一化，连续转动多圈后切回轮盘也只走最近的方向。
  function turn(delta) {
    const angle = yaw + delta;
    yaw = Math.atan2(Math.sin(angle), Math.cos(angle));
    schedule();
  }
  // 捕获当前手势，点击两侧切人，在中间拖动只旋转角色。
  canvas.onpointerdown = (e) => {
    if (e.button !== 0 || !e.isPrimary || sheet.moving) return;
    canvas.setPointerCapture(e.pointerId);
    press = { x: e.clientX, side: pick(e), moved: 0 };
  };
  // 轻微抖动不影响点击，旋转设置仅在单次预览期间生效。
  canvas.onpointermove = (e) => {
    if (!press || !canvas.hasPointerCapture(e.pointerId)) {
      canvas.toggleAttribute('data-side', pick(e) >= 0);
      return;
    }
    const diff = e.clientX - press.x;
    press.moved += Math.abs(diff);
    if (press.moved > 4 && press.side < 0 && !spin) turn(diff * 0.014);
    press.x = e.clientX;
  };
  // 只有按下和抬起都落在同一位后景角色才触发切换。
  canvas.onpointerup = (e) => {
    if (press && press.moved <= 4 && press.side >= 0 && pick(e) === press.side) select(press.side);
    press = null;
  };
  // 失去捕获时不补发点击。
  canvas.onlostpointercapture = () => {
    press = null;
  };
  // 预览内换页不会关闭对话框或重新载入模型，也不推进住宅时钟。
  function inspect(value) {
    if (value && (active !== 0 || spin || view.disabled || sheet.moving)) return;
    press = null;
    canvas.removeAttribute('data-side');
    canvas.setAttribute('aria-busy', 'true');
    sheet.show(value);
    resize();
  }
  // 入口只出现在龙娘的轮盘位置。
  view.onclick = () => inspect(true);
  // 返回一次先回到选角，第二次才回到原场景。
  $('close-profiles').onclick = () => (sheet.active ? inspect(false) : dialog.close());
  // Esc 在详情页仅返回选角，防止浏览器接着关闭对话框。
  dialog.addEventListener('cancel', (e) => {
    if (!sheet.active) return;
    e.preventDefault();
    inspect(false);
  });
  // 切换时不改变当前住户与生活存档。
  prev.onclick = () => step(-1);
  // 右箭头进入下一位。
  next.onclick = () => step(1);
  // 详情页只有聚焦模型才可用方向键旋转，不把方向键解释为换人。
  dialog.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey || e.isComposing || !['ArrowLeft', 'ArrowRight'].includes(e.key))
      return;
    e.preventDefault();
    const side = e.key === 'ArrowLeft' ? -1 : 1;
    if (sheet.active && e.target === canvas) turn(side * 0.16);
    else if (!e.repeat) step(side);
  });
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  observer.observe(sheet.frame);
  // 切走、锁屏时不补帧。
  function visible(value) {
    enabled = value;
    if (!value) {
      cancelAnimationFrame(frame);
      frame = previous = 0;
      press = null;
    } else if (dialog.open) resize();
  }
  // 失效的异步任务只能自行释放，不再触碰下一场预览。
  function clear() {
    session++;
    visible(false);
    for (const { actor } of cast.values()) actor.dispose();
    cast.clear();
    scene.clear();
    spin = geometry = null;
    renderer?.renderLists.dispose();
    renderer?.clear();
  }
  return {
    visible,
    clear,
    // 每次打开从龙娘开始，不延续上一次邻居的手动旋转。
    open() {
      clear();
      requested = active = yaw = 0;
      cursor = previewTime = 0;
      sheet.reset();
      view.disabled = true;
      canvas.removeAttribute('data-side');
      for (const m of marks) m.hidden = true;
      spinner.hidden = false;
      canvas.setAttribute('aria-busy', 'true');
      sent = -1;
      identity(0);
      dialog.showModal();
      enabled = true;
      if (!renderer) {
        renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
        software = softwareRenderer(renderer.getContext());
      }
      resize();
      void fill(session);
    },
    // 小屋关闭时释放展示台渲染器和容器观察器。
    dispose() {
      clear();
      observer.disconnect();
      renderer?.dispose();
      renderer = null;
    },
  };
}
