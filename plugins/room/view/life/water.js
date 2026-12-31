import * as T from '../vendor/three.module.min.js';
import { dryingRail } from './linen.js';
import { activityTiming } from './poses.js';

// 固定水路只在使用时显示，水滴、转筒和磨砂拉门都属于同一动态层。
export function bathroomEffects(world, kit) {
  const { group, block, oval, rod, ring } = kit;
  const line = dryingRail(world, kit);
  const wet = group(world),
    basin = group(world),
    drum = group(world, 0.499, 0.452, -2.38),
    flush = group(world, -1.025, 0.565, -2.771);
  const mist = kit.surface('#acd6df', {
    transparent: true,
    opacity: 0.63,
    roughness: 0.17,
    depthWrite: false,
  });
  const glass = kit.surface('#a1c2ca', {
    transparent: true,
    opacity: 0.91,
    roughness: 0.41,
    depthWrite: false,
  });
  const silver = kit.surface('#f9f3e9', { metalness: 0.52, roughness: 0.35 });
  const water = new T.MeshBasicMaterial({
    color: '#b9f1fa',
    transparent: true,
    opacity: 0.764,
    depthWrite: false,
  });
  // 滑门的下半部不透明。上方窄窗保留水滴反光，整套造型仍沿用日常服装。
  const screen = group(wet, 0.584, 0.031, -4.054);
  block(screen, 0, 0.982, 0, 1.604, 1.961, 0.015, glass, 0.007);
  block(screen, 0, 1.947, 0, 1.639, 0.028, 0.038, kit.ink);
  for (const x of [-0.793, 0.793]) rod(screen, [x, 0, 0], [x, 1.956, 0], 0.018, silver);
  for (let k = 0; k < 23; k++) block(screen, -0.755 + 0.068 * k, 0.971, 0.009, 0.014, 1.864, 0.009, glass);
  rod(screen, [-0.667, 0.771, 0.05], [-0.667, 1.196, 0.05], 0.016, kit.brass);
  const drops = new T.InstancedMesh(new T.SphereGeometry(0.012, 6, 4), water, 42);
  const matrix = new T.Matrix4();
  wet.add(drops);
  rod(basin, [-0.914, 1.153, -5.327], [-0.914, 0.989, -5.278], 0.014, water);
  // 同心小涟漪不出洗手盆。转动彩色衣物时保留原来的金属舱门。
  const bubbles = [];
  for (let i = 0; i < 8; i++) {
    bubbles.push(
      oval(
        basin,
        -0.914 + 0.119 * Math.cos(i),
        1.025,
        -5.204 + 0.083 * Math.sin(i),
        0.028,
        0.016,
        0.026,
        mist,
      ),
    );
    oval(
      drum,
      0,
      0.131 * Math.cos(i * 0.7854),
      0.131 * Math.sin(i * 0.7854),
      0.012,
      0.079,
      0.078,
      [mist, silver, '#698fa1', '#c8a687'][i % 4],
    );
  }
  ring(drum, -0.018, 0, 0, 0.204, 0.009, silver, false).rotation.y = Math.PI / 2;
  for (let i = 0; i < 3; i++) ring(flush, 0, 0.001 * i, 0, 0.063 + i * 0.036, 0.005, water);
  // 洗衣机位于墙边，指示灯与玻璃门上滚动的衣物由整批洗涤进度驱动。
  const progress = Array.from({ length: 5 }, (_, i) =>
    block(world, 0.525, 0.832, -2.283 + i * 0.044, 0.007, 0.029, 0.033, kit.bulb, 0.003),
  );
  // 关闭楼层只收起显示，洗衣及晾干计时由生活时钟继续推进。
  function update(level, uses, laundry, clock = 0) {
    const open = !level || level === 1;
    line(open, laundry, uses.get('clothesline'), clock);
    const turning = laundry?.stage === 'wash';
    drum.visible = open && (turning || laundry?.stage === 'wet');
    if (drum.visible) drum.rotation.x = turning ? (32 + clock - laundry.until) * 5.7 : 0;
    for (const [i, led] of progress.entries())
      led.visible = drum.visible && (!turning || (32 + clock - laundry.until) * 5 >= i * 32);
    for (const [id, group] of [
      ['shower', wet],
      ['basin', basin],
      ['toilet', flush],
    ]) {
      const p = uses.get(id);
      group.visible = !!(open && p?.phase > 0.753);
      if (!group.visible) continue;
      const { t, weight } = activityTiming(p);
      if (id === 'shower') {
        screen.scale.x = Math.max(0.014, weight);
        screen.position.x = 1.386 - 0.802 * weight;
        for (let i = 0; i < drops.count; i++) {
          const h = (i * 0.623 + t * 1.323) % 1;
          const r = 0.147 + 0.069 * h;
          matrix
            .makeScale(1, 3.706, 1)
            .setPosition(0.949 + r * Math.cos(i * 2.4), 2.207 - 2.045 * h, -4.88 + r * Math.sin(i * 2.4));
          drops.setMatrixAt(i, matrix);
        }
        drops.instanceMatrix.needsUpdate = true;
      }
      if (id === 'basin')
        for (const [n, b] of bubbles.entries())
          b.scale.set(0.028, 0.016, 0.026).multiplyScalar(0.71 + 0.24 * Math.cos(n + t * 6.4));
      if (id === 'toilet') flush.scale.setScalar(0.56 + 0.44 * Math.sin(t * 6.06) ** 2);
    }
  }
  return { update };
}
