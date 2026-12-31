import * as T from '../vendor/three.module.min.js';
import { REAR } from '../layout.js';
import { texture, batchDetails } from '../materials.js';
import { apartmentFloor } from './lift.js';

// 一张字形表容纳所有楼号，经过一层只移动 UV，不重复画字或向显卡分配新材质。
function digits(kit, parent) {
  const map = texture(1024, 384, (c) => {
    c.fillStyle = '#261f24';
    c.fillRect(0, 0, 1024, 384);
    c.font = 'bold 76px monospace';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#ffe3ac';
    for (let i = 0; i < 30; i++)
      c.fillText(String(i + 1).padStart(2, '0'), 64 + (i % 8) * 128, 50 + Math.floor(i / 8) * 96);
  });
  map.repeat.set(1 / 8, 1 / 4);
  kit.mesh(parent, new T.PlaneGeometry(0.328, 0.227), new T.MeshBasicMaterial({ map }), 0.065, 2.656, 0.154);
  const arrow = kit.group(parent, -0.168, 2.655, 0.154);
  for (const side of [-1, 1])
    kit.block(arrow, side * 0.027, 0, 0, 0.023, 0.085, 0.006, kit.bulb, 0.003).rotation.z = side * 0.726;
  let last = 0;
  // 只有行驶途中显示方向，静止时保留实际停靠楼层。
  return (floor, direction) => {
    arrow.visible = direction !== 0;
    arrow.rotation.z = direction < 0 ? Math.PI : 0;
    if (floor === last) return;
    last = floor;
    const n = floor - 1;
    map.offset.set((n % 8) / 8, (3 - Math.floor(n / 8)) / 4);
  };
}

// 四片伸缩门分前后两轨收入门套，门洞中央留出通道。只合成动态层，不重绘整座城市。
export function elevatorPanels(kit, world) {
  const parent = kit.group(world, 10.63, 0, REAR),
    show = digits(kit, parent);
  const steel = kit.surface('#b9b0a7', { metalness: 0.62, roughness: 0.36 });
  const panels = [];
  for (const side of [-1, 1])
    for (let i = 0; i < 2; i++) {
      const leaf = kit.group(parent, 0, 1.179, 0.094 + i * 0.049);
      kit.block(leaf, 0, 0, 0, 0.437, 2.236, 0.037, steel, 0.006);
      kit.block(leaf, side * 0.196, 0, 0.019, 0.009, 2.191, 0.005, kit.ink);
      if (!i) kit.block(leaf, side * -0.203, 0, 0.022, 0.011, 2.209, 0.007, kit.brass);
      batchDetails(leaf);
      panels.push({ leaf, side, i });
    }
  // 楼层和后墙都可见时才绘制轿厢门；保留无角色模式下的 30 楼显示。
  return (visible, reading) => {
    parent.visible = !!visible;
    if (!visible) return;
    const { floor = apartmentFloor, direction = 0, gap = 0 } = reading ?? {};
    show(floor, direction);
    for (const { leaf, side, i } of panels)
      leaf.position.x = side * (0.221 + 0.435 * i + (0.87 - 0.435 * i) * gap);
  };
}
