import * as T from '../vendor/three.module.min.js';
import { serveBowl } from '../ramen-service.js';
import { smooth } from './movement.js';
import { express } from './emotion.js';

// 柜内的工作踏台抬高脚底，让原尺寸 Q 版角色可以平视客人，双手刚好够到食器和扫码台。
const booths = {
  ramen: { x: 0.17, y: 0.55, z: -0.985, yaw: 0.05 },
  market: { x: -4.453, y: 0.477, z: 0.155, yaw: 1.322 },
};

// 休班时翻出桌牌。牌面朝向顾客，木底座与店铺配色、柜台顶面分别对齐。
function selfService({ kit, craft }, world, ramen) {
  const stand = ramen ? kit.group(world, 0.348, 1.3, -0.104) : kit.group(world, -3.475, 0.963, 0.334, 1.18);
  const trim = ramen ? '#973928' : '#167660';
  kit.block(stand, 0, 0.026, 0, 0.782, 0.052, 0.169, kit.darkWood, 0.016);
  const plaque = kit.group(stand, 0, 0.185, 0);
  plaque.rotation.x = -0.155;
  kit.block(plaque, 0, 0, 0, 0.747, 0.324, 0.036, kit.brass, 0.019);
  craft.sign(
    plaque,
    0,
    0,
    0.019,
    0.707,
    0.283,
    ramen ? '自助取餐' : '自助结账',
    '#fff9e4',
    trim,
    false,
    null,
    true,
  );
  return stand;
}

// 在同一只实物面碗上拌面，筷子转轴跟着手掌，筷尖在汤面内做小幅圆周运动。
function noodleStation(ctx, frame, moving) {
  const { kit, craft } = ctx;
  kit.block(frame, 0, 0.209, 0.384, 0.609, 0.408, 0.317, kit.wood, 0.016);
  kit.block(frame, 0, 0.416, 0.351, 0.724, 0.052, 0.398, craft.maple, 0.015);
  serveBowl(ctx, frame, 0, 0.442, 0.338, 0);
  const sticks = kit.group(moving);
  const axis = new T.Vector3(0, 0, 1),
    tip = new T.Vector3();
  for (const sign of [-1, 1]) {
    kit.rod(sticks, [sign * 0.014, 0, -0.101], [sign * 0.006, 0, 0.217], 0.006, '#623521', 0.0037);
    kit.rod(sticks, [sign * 0.014, 0, -0.098], [sign * 0.012, 0, -0.054], 0.0065, '#c34330');
  }
  // 一手扶碗，另一手抬筷。迎客时先放开碗沿再挥手。
  return function stir(rig, t, wave) {
    const angle = 3.25 * t,
      lift = smooth((Math.cos(t * 1.56) - 0.32) / 0.68);
    rig.hand(-1, -0.092 + 0.041 * Math.sin(angle), 0.582 + 0.085 * lift, 0.167 - 0.048 * lift);
    rig.hand(1, 0.161, 0.497, 0.177);
    greet(rig, t, wave);
    sticks.position.copy(rig.joint('HandR'));
    tip.set(0.023 * Math.sin(angle), 0.494, 0.319 + 0.028 * Math.cos(angle));
    sticks.quaternion.setFromUnitVectors(axis, tip.sub(sticks.position).normalize());
  };
}

// 商品从台面经过感应区再放回，移动范围只在收银台内侧，避开键盘和顾客通道。
function checkoutStation({ kit, craft }, frame, moving) {
  const pad = kit.group(frame, 0, 0.489, 0.272);
  kit.block(pad, 0, -0.021, 0, 0.579, 0.043, 0.247, '#274d50', 0.016);
  kit.block(pad, 0, 0, 0, 0.166, 0.007, 0.222, '#89c9c4', 0.004);
  const scan = kit.block(moving, 0, 0.499, 0.263, 0.008, 0.008, 0.207, '#ff7664');
  const milk = kit.group(moving);
  kit.block(milk, 0, 0.073, 0, 0.091, 0.146, 0.081, '#fbf7e5', 0.009);
  kit.block(milk, 0, 0.032, 0, 0.093, 0.051, 0.084, '#5a9dbf', 0.004);
  kit.block(milk, 0, 0.15, 0, 0.093, 0.012, 0.084, '#75b5c7');
  kit.tube(milk, 0.018, 0.162, 0, 0.016, 0.014, '#436787');
  craft.sign(milk, 0, 0.092, 0.042, 0.083, 0.059, '鲜奶', '#345973', '#fcf6e7');
  // 用纸包侧边作为手指触点。停在左右两端的时间里抬头招呼顾客。
  return function scanItem(rig, t, wave) {
    const move = Math.max(-1, Math.min(1, Math.sin(t * 1.81) * 1.45));
    const x = 0.114 * move;
    const y = 0.495 + 0.026 * (1 - move * move);
    milk.position.set(x, y, 0.229);
    scan.visible = Math.abs(move) < 0.63;
    for (const sign of [-1, 1]) rig.hand(sign, x + sign * 0.065, y + 0.064, 0.171);
    greet(rig, t, wave);
  };
}

// 头部和视线同时朝向门口，用同一套骨架呼吸、眨眼和挥手。
function greet(rig, t, amount) {
  if (amount > 0) rig.hand(1, 0.239 + 0.048 * Math.sin(t * 11), 0.58, 0.093, amount);
  rig.bend('Head', 0.063 - 0.121 * amount, Math.sin(t * 0.93) * 0.082, -0.045 * amount);
}

// 只管理踏台、桌牌和工具。角色由居民系统按身份复用，不在店铺里再创建一套模型。
export function serviceCounter(ctx, world, place) {
  const ramen = place === 'ramen';
  const { x, y, z, yaw } = booths[place],
    { kit } = ctx;
  const fixed = kit.group(ctx.fixed, x, 0, z, yaw);
  const surface = kit.group(fixed, 0, y, 0);
  const mat = ramen ? kit.darkWood : '#637877';
  // 踏台沿柜身摆正，台阶在侧边。背后的煮面通道和补货通道各留出整条通行面。
  const deck = kit.group(fixed, 0, 0, 0, ramen ? -yaw : Math.PI / 2 - yaw);
  const depth = ramen ? 0.686 : 0.374;
  kit.block(deck, 0, y / 2, 0, 1.341, y, depth, mat, 0.018);
  for (let i = 0; i < 7; i++)
    kit.block(deck, (i - 3) * 0.184, y - 0.009, 0, 0.177, 0.021, depth - 0.027, ramen ? kit.wood : mat);
  for (let i = 1; i <= 2; i++)
    kit.block(deck, -1.156 + i * 0.197, (y * i) / 6, 0, 0.203, (y * i) / 3, depth, mat, 0.013);
  const station = kit.group(world, x, y, z, yaw);
  const sign = selfService(ctx, world, ramen);
  const task = (ramen ? noodleStation : checkoutStation)(ctx, surface, station);
  // 交班只切换两组陈设的可见性，不重复创建纹理和几何体。
  function open(staffed) {
    sign.visible = !staffed;
    station.visible = staffed;
  }
  open(false);
  return {
    open,
    position: booths[place],
    // 位置使用真实台面，不利用抬高角色缩放的方式拉长四肢。
    pose(rig, id, clock, time, emotion) {
      rig.root.position.set(x, y, z);
      rig.root.rotation.y = yaw;
      rig.root.scale.setScalar(1);
      rig.sample('Idle', clock);
      const u = time % 13.8;
      const wave = smooth(u / 0.39) * (1 - smooth((u - 1.21) / 0.42));
      rig.bend('Spine', 0.066 - 0.073 * wave, ramen ? 0.06 : -0.134);
      if (!ramen) rig.bend('Head', -0.046, -0.25);
      task(rig, time, wave);
      express(rig, null, emotion);
      rig.expression(id, clock, emotion);
      rig.root.updateMatrixWorld(true);
      return rig.root.position;
    },
  };
}
