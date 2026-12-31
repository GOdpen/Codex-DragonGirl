// 托管桌面名单与项目支持的测试分组绑定，不能把输入直接用作运行器名称。
const runners = {
  'windows-2022': ['core', 'interaction', 'characters', 'plugins'],
  'macos-15': ['core', 'interaction'],
  'macos-26': ['characters', 'plugins'],
  'ubuntu-24.04': ['all'],
};

// 手动补验只选择一台桌面；联合构建或未指定范围时始终返回完整矩阵。
export function desktopPlan(target, requested) {
  const cases = (requested || '').trim().split(/\s+/).filter(Boolean);
  const all = !target || target === 'all';
  if ((all && cases.length) || (requested && !cases.length) || cases.some(name => !/^[a-z][a-z0-9-]*$/.test(name))
    || new Set(cases).size !== cases.length) throw Error('请为单一分组指定不重复的用例名');
  const rows = Object.entries(runners).flatMap(([runner, groups]) =>
    groups.map(group => ({ runner, group, cases: cases.join(' ') })));
  const matching = all ? rows : rows.filter(({ runner, group }) => runner + '/' + group === target);
  if (!matching.length) throw Error('指定的平台与桌面分组不匹配');
  return matching;
}
