import * as T from '../vendor/three.module.min.js';
import { blocked } from './input.js';

// 用头骨局部的脸部中心，人物躺下后取景点也跟着转向。
function center(rig, out) {
  return rig.bones.Head.localToWorld(out.set(0, 0.119, 0.036));
}

// 从正面略偏一侧开始，家具、窗台或楼板挡住时先试左右两侧，再尝试原观察方向。
function angleFor(view, ctx, point, reach) {
  const ray = new T.Raycaster();
  const eye = new T.Vector3();
  const yaw = ctx.rig.root.rotation.y;
  const tilt = ctx.site?.action === 'sleep' ? 1.08 : 0.29;
  const old = view.lens.snapshot();
  const options = [[0.18, tilt], [-0.42, tilt], [0.83, tilt + 0.15], [-1.02, tilt + 0.15],
    [0, Math.min(1.32, tilt + 0.6)], [old.yaw - yaw, old.pitch]];
  for (const [turn, pitch] of options) {
    const angle = yaw + turn;
    const horizontal = reach * Math.cos(pitch);
    eye.set(horizontal * Math.sin(angle), reach * Math.sin(pitch), horizontal * Math.cos(angle));
    ray.ray.direction.copy(eye).normalize().negate();
    ray.ray.origin.copy(eye).add(point);
    ray.far = reach - 0.17;
    if (!blocked(view, ray, ray.far)) return [angle, pitch];
  }
  return null;
}

// 记录原视角，近景期间只跟随进入时选中的角色。
export function closeupCamera(scene, follow) {
  const point = new T.Vector3();
  let current = null;
  // 只有场景、楼层和相机都未改变时才能恢复快照。
  function matches() {
    return current && scene.active.lens === current.lens && scene.current === current.place &&
      scene.level === current.level && scene.villaLevel() === current.floor;
  }
  // 确认取景没有遮挡后保存当前镜头并进入近景。
  function enter(ctx, following) {
    if (!ctx?.closeup || current) return false;
    const lens = scene.active.lens;
    const camera = lens.camera;
    const reach = Math.max(1.32, 0.88 / camera.aspect) * camera.projectionMatrix.elements[5] / 2;
    center(ctx.rig, point);
    const angle = angleFor(scene.active, ctx, point, reach);
    if (!angle) return false;
    current = {
      id: ctx.id, generation: ctx.generation, p: ctx.p, lens, following, view: lens.snapshot(),
      place: scene.current, level: scene.level, floor: scene.villaLevel(),
    };
    follow(false);
    lens.portrait(point, angle[0], angle[1], reach);
    return true;
  }
  // 相机被拖动或双指接管时暂停跟随，目标失效时通知调用方退出。
  function track(ctx, dt, owner) {
    if (!matches() || !ctx?.closeup || ctx.id !== current.id || ctx.p !== current.p ||
        ctx.generation !== current.generation) return false;
    if (owner !== 'camera' && owner !== 'pinch') {
      center(ctx.rig, point);
      current.lens.track(point.x, point.y, point.z, dt);
    }
    return true;
  }
  // 先卸下局部取景限制。闲置直接交还定位器，绝不先闪回进入前的观察点。
  function exit(reason) {
    if (!current) return false;
    const prior = current, same = matches();
    current = null;
    if (same) {
      prior.lens.portrait(null);
      if (reason === 'manual') prior.lens.pullBack();
      else if (reason !== 'locate') prior.lens.restore(prior.view);
      if (reason === 'invalid') follow(prior.following);
    }
    return true;
  }
  return { enter, track, exit, get id() { return current?.id; } };
}
