// 角色身份在小屋、访客队伍、头像和存档之间共用。数组序号不写入存档。
export const roster = [
  ['dragon-girl', '龙娘', '龍娘', 'DragonGirl', '龍娘', '용소녀'],
  ['da-fei-yu', '大肥鱼', '大肥魚', 'Big Whale', '大肥魚', '대왕고래'],
  // 保留已有存档和三维模型的编号，英文显示名由轮盘、读屏与地图共同读取。
  ['jiqi-cat', '极其猫', '極其貓', 'Gemini', '極其猫', '지치캣'],
  ['claude-girl', 'Claude 娘', 'Claude 娘', 'Claude', 'Claude 娘', 'Claude'],
  ['doubao-girl', '豆包娘', '豆包娘', 'Doubao', '豆包娘', 'Doubao'],
  ['glm-girl', 'GLM 娘', 'GLM 娘', 'GLM', 'GLM 娘', 'GLM'],
  ['kimi-girl', 'Kimi 娘', 'Kimi 娘', 'Kimi', 'Kimi 娘', 'Kimi'],
  ['grok-girl', 'Grok 娘', 'Grok 娘', 'Grok', 'Grok 娘', 'Grok'],
  ['qwen-girl', '千问娘', '千問娘', 'Qwen', '千問娘', 'Qwen'],
].map(([id, cn, tw, en, ja, ko]) => ({
  id,
  names: { 'zh-CN': cn, 'zh-TW': tw, 'zh-HK': tw, 'en-US': en, 'ja-JP': ja, 'ko-KR': ko },
}));
export const hero = roster[0].id;
export const neighbors = roster.slice(1).map((p) => p.id);
// 只加载已随插件签名的九个模块，不接受来自存档的任意脚本路径。
export function modelFor(id) {
  if (!roster.some((entry) => entry.id === id)) throw Error('未知住户');
  switch (id) {
    case 'dragon-girl':
      return import('../actors/dragon-girl.js');
    case 'da-fei-yu':
      return import('../actors/da-fei-yu.js');
    case 'jiqi-cat':
      return import('../actors/jiqi-cat.js');
    case 'claude-girl':
      return import('../actors/claude-girl.js');
    case 'doubao-girl':
      return import('../actors/doubao-girl.js');
    case 'glm-girl':
      return import('../actors/glm-girl.js');
    case 'kimi-girl':
      return import('../actors/kimi-girl.js');
    case 'grok-girl':
      return import('../actors/grok-girl.js');
    case 'qwen-girl':
      return import('../actors/qwen-girl.js');
  }
}
// 伙伴名称来自角色清单，名称与用户设置无关。
export function friendName(id, locale) {
  const entry = roster.find((person) => person.id === id);
  return entry?.names[locale] ?? entry?.names['en-US'] ?? '';
}
