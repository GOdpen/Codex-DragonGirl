import { defaults, itemById, pairedPose } from '../layout.js';
import { clean, homeFloors, members, placedOn, placement, same, snapped, transform } from './placement.js';

// 位置和楼层共同构成一份试摆副本。只有确认落位才改副本，预览直接更新已有模型。
export function createEditor({ scene, canvas, layout, level, change, notice, exit, dropAt = () => 'place',
  floors: base = homeFloors(), draft, checkpoint = () => {} }) {
  // 后续提交按写时复制更新。草稿与正式快照都可以安全持有上一次的引用。
  let current = draft?.layout ?? layout;
  let floors = draft?.floors ?? base, snap = true, real = false;
  if (draft) scene.place(current, floors);
  const snapshot = () => ({ layout: current, floors, level });
  const history = { undo: [], redo: [] }, contacts = new Map(), warnings = new Set();
  let selected = null, pending = null, drag = null, suspended = null, disposed = false, blocked = false, previous;
  const pieceAt = (id) => ({ ...itemById.get(id), level });

  function state() {
    return {
      level, selected: selected?.id ?? null, moving: !!pending, valid: pending?.valid ?? true,
      canUndo: !pending && !!history.undo.length, canRedo: !pending && !!history.redo.length,
      warning: !!selected && !pending && members(selected.id).some((id) => warnings.has(id)),
      floors, snap, real,
    };
  }
  function render(conflict = pending?.valid === false) {
    const other = selected && !real && members(selected.id).find((id) => id !== selected.id);
    const companion = other ? { piece: pieceAt(other), pose: pending?.changes[other] ?? current[other] } : null;
    const next = state();
    scene.highlight(real ? null : selected, selected && (pending?.pose ?? current[selected.id]),
      pending?.valid ?? true, companion, next.warning);
    if (blocked !== conflict) {
      blocked = conflict;
      if (blocked) notice('blocked');
      else notice();
    }
    if (!previous || Object.keys(next).some((key) => next[key] !== previous[key])) {
      previous = next;
      change(next);
    }
  }
  function diagnostics(ids) {
    warnings.clear();
    for (const id of ids) warnings.add(id);
    if (selected && !pending && !real && previous?.warning !== state().warning) render();
  }
  // 模型按连续指针位置移动，角标和占地按松手将要确认的位置绘制。
  function display() {
    const { source, pose, raw, changes } = pending;
    const visible = same(raw, pose) ? changes : transform(source, selected.id, raw);
    for (const [id, next] of Object.entries(visible)) scene.position(pieceAt(id), next);
  }
  function preview(pose, projected = true, source = pending?.source ?? current, raw = pose) {
    const repeat = pending && same(pose, pending.pose) && pending.projected === projected;
    if (repeat && same(raw, pending.raw)) return;
    if (!repeat) {
      pending = placement(source, floors, level, selected.id, pose);
      pending.source = source;
      pending.projected = projected;
      pending.valid &&= projected;
    }
    pending.raw = raw;
    display();
    if (!repeat) render();
  }
  function apply(entries) {
    warnings.clear();
    current = { ...current };
    let changed = false;
    for (const [id, { pose, floor }] of Object.entries(entries)) {
      current[id] = pose;
      if (floor === floors[id]) continue;
      if (!changed) floors = { ...floors };
      changed = true;
      floors[id] = floor;
    }
    if (selected && floors[selected.id] !== level) selected = null;
    scene.place(current, floors);
    render();
    checkpoint(snapshot());
  }
  // 无论涉及几个楼层和物件都只压入一条记录。库存随楼层归属派生，不另存一份数量。
  function record(poses, destination) {
    const before = {}, after = {};
    for (const [id, pose] of Object.entries(poses)) {
      const floor = typeof destination === 'number' ? destination : destination[id];
      if (floors[id] === floor && same(current[id], pose)) continue;
      before[id] = { pose: current[id], floor: floors[id] };
      after[id] = { pose, floor };
    }
    if (!Object.keys(after).length) {
      scene.place(current, floors);
      render();
      return;
    }
    history.undo.push({ before, after });
    if (history.undo.length > 50) history.undo.shift();
    history.redo.length = 0;
    apply(after);
  }
  function commit(next) {
    // 射线未落在投影平面时没有新位置。真实的占地冲突才留作可重抓的红影。
    if (next.projected === false) return cancel();
    if (!next.valid) {
      pending = { ...next, raw: next.raw ?? next.pose, source: next.source ?? current, parked: true };
      display();
      render();
      return;
    }
    pending = null;
    record(next.changes, level);
  }
  function adjust(dx, dz, turns = 0) {
    if (!selected || (drag && !drag.piece)) return;
    const [x, z, r] = pending?.raw ?? current[selected.id];
    const pose = [clean(x + dx), clean(z + dz), (r + turns) % 4];
    if (drag?.anchor && pending) follow(pose, true, pending.projected);
    else if (drag || (pending && !pending.parked)) preview(pose);
    else {
      const source = pending?.source ?? current;
      commit({ ...placement(source, floors, level, selected.id, pose), source });
    }
  }
  function release() {
    drag = null;
    const ids = Array.from(contacts.keys());
    contacts.clear();
    for (const id of ids) if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  }
  function restore() {
    if (pending) scene.place(current, floors);
    pending = null;
    if (selected && floors[selected.id] !== level) selected = null;
  }
  function cancel() {
    if (disposed) return;
    release();
    restore();
    render();
  }
  // 切到别的窗口只中断当前手势。已经松手的红影仍由玩家决定落位或取消。
  function blur() {
    if (!drag && pending?.parked) return;
    cancel();
  }
  function store(ids) {
    release();
    restore();
    selected = null;
    record(Object.fromEntries(ids.map((id) => [id, current[id]])), 0);
  }
  function command(action, id) {
    if (disposed) return;
    if (action === 'view') {
      if (!real && pending?.parked) suspended = { selected, pending };
      release();
      restore();
      real = !real;
      if (!real && suspended) {
        ({ selected, pending } = suspended);
        suspended = null;
        display();
      }
      render();
      scene.editView(real);
      return;
    }
    if (real) return;
    if (action === 'cancel') {
      if (!drag && !pending) selected = null;
      cancel();
    } else if (action === 'snap') {
      snap = !snap;
      if (drag?.anchor && pending) follow(pending.raw, true, pending.projected);
      render();
    } else if (action === 'select' || action === 'take') {
      const take = action === 'take';
      if (id && floors[id] !== (take ? 0 : level)) return;
      release();
      restore();
      selected = id ? pieceAt(id) : null;
      if (take && selected) preview(current[id]);
      else render();
    } else if (action === 'rotate') adjust(0, 0, 1);
    else if (action === 'align' && selected && !drag && !pending) {
      const pair = members(selected.id);
      if (pair.length !== 2 || pair[0] !== selected.id) return;
      const pose = current[pair[0]];
      preview(pose, true, { ...current, [pair[1]]: pairedPose(pair, pose) });
    } else if (action === 'move') {
      if (selected && !drag && !pending) preview(current[selected.id]);
    } else if (!pending && !drag) {
      if (action === 'store' && selected) store(members(selected.id));
      else if (action === 'clear') store(placedOn(floors, level).map((p) => p.id));
      else if (action === 'reset') {
        selected = null;
        record(defaults(), homeFloors());
      } else if (action === 'undo' || action === 'redo') {
        const step = history[action].pop();
        if (!step) return;
        const undo = action === 'undo';
        history[undo ? 'redo' : 'undo'].push(step);
        apply(undo ? step.before : step.after);
      }
    }
  }
  function span() {
    const [a, b] = contacts.values();
    return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
  }
  function follow(raw, direct, projected = true) {
    const source = pending?.source ?? current;
    const pose = snap ? snapped(source, floors, level, selected.id, ...raw) : raw;
    preview(pose, projected, source, direct ? raw : pose);
  }
  // 直接抓住模型表面后，始终在同一世界高度平移；从面板拿起时用家具中心对准地面。
  function project(x, y, anchor) {
    const pos = scene.point(x, y, anchor?.y), pose = pending?.pose ?? current[selected.id];
    if (!pos || anchor === null) return preview(pose, false, undefined, pending?.raw);
    const u = anchor ? anchor.u + pos.x - anchor.x : pos.x;
    const v = anchor ? anchor.v + pos.z - anchor.z : pos.z;
    follow([clean(u), clean(v), pose[2]], !!anchor);
  }
  function down(e) {
    if (disposed || contacts.has(e.pointerId)) return;
    scene.interrupt();
    e.preventDefault();
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(e.pointerId);
    const x = e.clientX, y = e.clientY;
    contacts.set(e.pointerId, { x, y });
    if (contacts.size > 1) {
      restore();
      drag = { span: span() };
      render();
      return;
    }
    // 从家具栏接管的是 pointermove，button 为 -1，实际按住的左键由 buttons 表示。
    const pan = e.type === 'pointerdown' && (e.button !== 0 || e.shiftKey);
    let drop = !pan && !!pending, anchor;
    // 重叠时优先拾取停放的整组。点其他位置仍可直接指定新落点。
    if (!real && !pan && (!drop || pending.parked)) {
      const preferred = drop ? members(selected.id) : undefined;
      const grab = scene.grab?.(x, y, preferred);
      const hit = scene.grab ? grab?.piece : scene.pick?.(x, y);
      if (!drop) {
        selected = hit?.level === level ? hit : null;
        render();
      } else if (preferred.includes(hit?.id)) drop = false;
      if (selected && !drop) {
        const origin = grab?.point ?? scene.point(x, y);
        const [u, v] = pending?.raw ?? current[selected.id];
        anchor = origin ? { x: origin.x, y: origin.y, z: origin.z, u, v } : null;
      }
    }
    const piece = pan || real ? null : selected;
    drag = {
      id: e.pointerId, x, y, pan, right: e.button === 2, piece, travel: 0,
      anchor,
    };
    if (drop) project(x, y);
  }
  function move(e) {
    if (disposed) return;
    const x = e.clientX, y = e.clientY;
    if (!drag) {
      if (pending && !pending.parked) project(x, y);
      return;
    }
    const last = contacts.get(e.pointerId);
    if (!last) return;
    if (drag.piece && (e.buttons & 2)) return cancel();
    if (last.x === x && last.y === y) return;
    contacts.set(e.pointerId, { x, y });
    if (contacts.size > 1) {
      const next = span();
      scene.magnify(next / drag.span);
      drag.span = next;
      return;
    }
    drag.travel += Math.hypot(x - last.x, y - last.y);
    if (drag.travel < 3) return;
    if (drag.piece) {
      if (dropAt(x, y) === 'place') project(x, y, drag.anchor);
    } else if (drag.pan) scene.pan(x - drag.x, y - drag.y);
    else scene.orbit(x - drag.x, y - drag.y);
    drag.x = x;
    drag.y = y;
  }
  function up(e) {
    if (!contacts.has(e.pointerId)) return;
    if (e.type !== 'pointerup' || drag.id !== e.pointerId) return cancel();
    move(e);
    const gesture = drag;
    if (!gesture) return;
    release();
    if (gesture.piece && (pending || gesture.travel >= 3)) {
      const drop = dropAt(e.clientX, e.clientY);
      if (drop === 'store' && floors[selected.id]) store(members(selected.id));
      else if (drop !== 'place') cancel();
      else if (pending) commit(pending);
    } else if (gesture.right && gesture.travel < 3) command('cancel');
  }

  function keyboard(e) {
    if (disposed || e.defaultPrevented || e.isComposing || e.target?.closest?.('input,textarea,[contenteditable=true]')) return;
    const key = e.key, shortcut = e.ctrlKey || e.metaKey;
    if (e.altKey) return;
    if (real) {
      if (key === 'Escape') {
        e.preventDefault();
        if (!e.repeat) command('view');
      }
      return;
    }
    if (selected && !shortcut && (e.code === 'KeyR' || key.toLowerCase() === 'r')) {
      e.preventDefault();
      if (!e.repeat) command('rotate');
      return;
    }
    if (e.target?.tagName === 'SELECT') return;
    if (key === 'Escape') {
      e.preventDefault();
      if (e.repeat) return;
      if (drag || pending || selected) command('cancel');
      else exit();
      return;
    }
    if (!shortcut && key === 'Delete' && selected && !pending && !drag) {
      e.preventDefault();
      if (!e.repeat) command('store');
      return;
    }
    if (shortcut) {
      if (!['z', 'y'].includes(key.toLowerCase())) return;
      e.preventDefault();
      command(key.toLowerCase() === 'y' || e.shiftKey ? 'redo' : 'undo');
      return;
    }
    if (drag) return;
    const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[key];
    if (!delta) return;
    e.preventDefault();
    const [dx, dz] = delta;
    if (selected) adjust(dx * 0.05, dz * 0.05);
    else scene.orbit(dx * 9, dz * 9);
  }

  // 顶栏换层可直接带走选中件。定位别件、预览和按住鼠标的手势不发起搬运。
  function floor(next, moveSelected = false) {
    if (disposed || ![1, 2, 3].includes(next)) return;
    if (next === level && !drag) return;
    const carry = !real && !drag && selected && (pending || moveSelected)
      ? { id: selected.id, pose: pending?.pose ?? current[selected.id], source: pending?.source }
      : null;
    release();
    restore();
    suspended = null;
    level = next;
    selected = carry ? pieceAt(carry.id) : null;
    if (carry) preview(carry.pose, true, carry.source);
    else render();
    checkpoint(snapshot(), true);
  }
  function dispose(home) {
    if (disposed) return;
    disposed = true;
    release();
    selected = pending = suspended = null;
    scene.highlight(null);
    scene.place(home?.layout ?? layout, home?.floors ?? base);
  }
  return { state, snapshot, command, down, move, up, keyboard, cancel, blur, floor, dispose, diagnostics,
    get dragging() { return !!drag; } };
}
