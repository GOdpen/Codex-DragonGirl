import * as T from '../vendor/three.module.min.js';
import { batchDetails } from '../materials.js';
import { mechanism } from './mechanisms.js';
import { computerHands, keyboardKey, office, workspace } from './keys.js';

// 下沉式键盘架的两侧有伸缩导轨，支撑杆跟随高度变化，避免键盘离开桌沿后悬空。
export function keyboard(kit, owner) {
  const { group, block, oval, ink, cream, brass } = kit;
  const frame = group(owner, office.center, 0, 0);
  const fixed = group(frame);
  const tray = group(frame);
  const mouse = group(frame);
  const rails = [];
  for (const side of [-1, 1]) {
    const x = side * 0.325;
    block(fixed, x, 0.693, 0.338, 0.046, 0.041, 0.232, ink, 0.011);
    const arm = group(frame, x, 0.696, 0.461);
    block(arm, 0, 0, 0, 0.024, 0.024, 1, ink);
    const hinge = group(frame, x, 0, 0.561);
    block(hinge, 0, 0, 0, 0.029, 1, 0.032, brass);
    rails.push({ arm, hinge });
  }
  block(tray, 0, -0.005, 0, 0.694, 0.024, 0.251, '#4d485d', 0.011);
  block(tray, -0.028, 0.021, 0, 0.463, 0.028, 0.15, '#e7dfdf', 0.01);
  block(tray, -0.028, 0.037, 0, 0.438, 0.006, 0.134, '#806f7d', 0.002);
  // 由同一组圆角键帽实例构成，按下有独立键程，每帧最多更新双手对应的两枚和上次的回弹键。
  const origin = block(frame, 0, 0, 0, 0.0281, 0.014, 0.028, '#ffffff', 0.004);
  origin.removeFromParent();
  const keycaps = new T.InstancedMesh(origin.geometry, origin.material, 51);
  const keys = new Map(),
    pal = new T.Color(),
    transform = new T.Matrix4();
  keycaps.instanceMatrix.setUsage(T.DynamicDrawUsage);
  keycaps.frustumCulled = false;
  frame.add(keycaps);
  for (let row = 0; row < 4; row++)
    for (let col = 0; col < 14; col++) {
      if (row === 3 && col >= 4 && col <= 8) continue;
      const key = keyboardKey(col, row),
        i = keys.size;
      keys.set(key.id, { ...key, i });
      keycaps.setMatrixAt(i, transform.makeTranslation(key.x, 0.047, key.z));
      const color =
        key.id === 0 || key.id === 41
          ? '#d48b7d'
          : col === 0 || col === 13 || row === 3
            ? '#b3a8be'
            : '#f5eee8';
      keycaps.setColorAt(i, pal.set(color));
    }
  block(tray, keyboardKey(6, 3).x, 0.047, 0.048, 0.15, 0.014, 0.028, '#d4c4dc', 0.005);
  // 键盘指示灯、单独的鼠标滚轮和边缝让拉近后仍能辨认操作。
  for (let k = 0; k < 3; k++)
    block(tray, 0.193 + 0.009 * k, 0.031, -0.067, 0.004, 0.004, 0.006, k === 0 ? '#5fc7ac' : '#857485', 0.002);
  oval(mouse, 0, 0.03, 0, 0.046, 0.031, 0.065, cream);
  block(mouse, 0, 0.058, -0.023, 0.009, 0.011, 0.02, ink, 0.004);
  block(mouse, 0, 0.054, -0.039, 0.002, 0.002, 0.026, '#b7a9a7');
  batchDetails(tray);
  batchDetails(mouse);
  batchDetails(fixed);
  const pressed = new Set();
  // 使用实例矩阵而非新建或销毁单键几何。
  function depress(key, d) {
    if (!key) return;
    keycaps.setMatrixAt(key.i, transform.makeTranslation(key.x, 0.047 - d * office.drop, key.z));
    keycaps.instanceMatrix.needsUpdate = true;
  }
  mechanism(
    owner,
    frame,
    (_frame, { t, weight }, p) => {
      const { y, z } = workspace(p?.phase ?? 0);
      tray.position.set(0, y, z);
      keycaps.position.copy(tray.position);
      const { left, right, tap, mx, mz } = computerHands(t);
      mouse.position.set(mx, y, z + mz);
      for (const { arm, hinge } of rails) {
        const reach = Math.max(0.012, z - 0.092 - 0.461);
        arm.position.z = 0.461 + reach / 2;
        arm.scale.z = reach;
        hinge.position.set(hinge.position.x, (y - 0.015 + 0.696) / 2, z - 0.092);
        hinge.scale.y = Math.max(0.009, y - 0.705);
        hinge.visible = z > 0.554;
        arm.visible = z > 0.55;
      }
      for (const key of pressed) depress(key, 0);
      pressed.clear();
      for (const hit of [left, right])
        if (hit.down * weight * tap > 0) {
          const key = keys.get(hit.id);
          depress(key, hit.down * weight * tap);
          pressed.add(key);
        }
    },
    false,
  );
}
