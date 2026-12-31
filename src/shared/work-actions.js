// 同一场景的首项为经典动作，第二项为手势，随机只在一次动作开始时抽取。
export const ACTION_CHOICES = Object.freeze({
  wink: ['wink', 'thinking'],
  think: ['think', 'thinking', 'random'],
  command: ['command', 'typing', 'random'],
  read: ['read', 'typing'],
  write: ['write', 'typing'],
  compact: ['compact', 'typing'],
  paint: ['paint', 'typing'],
  skill: ['skill', 'typing'],
  search: ['search', 'typing'],
  computer: ['computer', 'typing'],
  waiting: ['badge', 'waiting'],
  success: ['success', 'celebrate', 'random'],
});
export const WORK_ACTIONS = Object.freeze(['thinking', 'typing', 'waiting', 'celebrate']);

// 仅接受已有手势，外部设置不能指定素材或脚本。
export const isWorkAction = name => WORK_ACTIONS.includes(name);
// 表单沿用现有扁平偏好，场景开关和动作选择独立保存。
export const actionKey = scene => 'action' + scene[0].toUpperCase() + scene.slice(1);

// 经典与手势预设固定映射，自定义逐项验证。未配置的用户完整保留经典反馈及各分项开关。
export function actionSettings(input = {}) {
  const actionPreset = ['classic', 'gestures', 'custom'].includes(input.actionPreset) ? input.actionPreset : 'classic';
  const result = { actionPreset };
  for (const [scene, choices] of Object.entries(ACTION_CHOICES)) {
    const key = actionKey(scene);
    result[key] = actionPreset === 'custom' && choices.includes(input[key])
      ? input[key] : choices[actionPreset === 'gestures' ? 1 : 0];
  }
  return result;
}

// 每次真实触发或预览一轮时选择一次，续时、重绘和切换画风均沿用同一结果。
export function chooseAction(scene, settings, random = Math.random) {
  const choices = ACTION_CHOICES[scene];
  if (!choices) return scene;
  const value = settings[actionKey(scene)];
  if (!choices.includes(value)) return choices[0];
  return value === 'random' ? choices[random() < .5 ? 0 : 1] : value;
}
