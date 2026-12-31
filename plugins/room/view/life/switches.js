// 把灯罩和光晕从全屋通用发光材质中分出，单独关闭时不影响旁边的灯。
const switches = new WeakMap();
// 固定灯组按真实面板编号注册，关闭后仍保留灯罩几何。
export function lampCircuit(kit, root, id) {
  const material = kit.bulb.clone(),
    halos = [];
  let used = false;
  root.traverse((m) => {
    if (m.material === kit.bulb) {
      m.material = material;
      used = true;
    }
    if (m.material === kit.halo) halos.push(m);
  });
  if (!used) {
    material.dispose();
    return;
  }
  if (!switches.has(kit)) switches.set(kit, []);
  switches.get(kit).push({ id, material, halos });
}
// 昼夜切换会更新公共光色。已关闭的灯保持熄灭，灯下的局部照度由房间的光源同步。
export function setCircuits(kit, state) {
  for (const { id, material, halos } of switches.get(kit) ?? []) {
    const lit = state[id] !== false;
    if (lit) material.color.copy(kit.bulb.color);
    else material.color.set('#ada097');
    for (const halo of halos) halo.visible = lit;
  }
}
