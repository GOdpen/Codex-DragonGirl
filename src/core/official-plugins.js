import { MATCH3_ID } from '../shared/plugins.js';

// 仅旧版源码启动器和 Node 测试需要原始资源。成品不探测应用目录下的插件脚本。
const legacy = !process.versions.electron || (process.defaultApp && !process.env.DG_PLUGIN_DEV_DIRECTORY);
const { publicFiles } = legacy ? await import('../../plugins/match3/shared/resources.js') : { publicFiles: [] };

// 官方来源只由本应用注册，禁止通过导入的清单指定可执行入口或读取路径。
export const WATER_ID = 'official.water';
// 小屋仅通过签名通道安装，不进入旧版内置插件列表。
export const ROOM_ID = 'official.room';
export const OFFICIAL_PLUGINS = Object.freeze({ [WATER_ID]: 'water', [MATCH3_ID]: 'match3' });
export const officialResources = new Set(publicFiles);

// 这些存量目录包由项目持续维护。不能从作者署名、用户提供的编号或目录前缀推断维护方。
const projectMaintained = new Set([
  WATER_ID, MATCH3_ID, ROOM_ID, 'official.kanna', 'official.kokkoro', 'official.maro',
  'official.dafeiyu', 'official.jiqimao',
]);

// 展示用途只影响标签和筛选。签名、更新、视图权限继续由原有的 official 和签名记录决定。
export function pluginPresentation({ manifest, official, entry, role }) {
  const { id, character } = manifest;
  // 新目录可随包签名声明维护方。旧版本和离线安装沿用已核对过的项目清单。
  const project = official && (entry?.maintainer === undefined ? projectMaintained.has(id) : entry.maintainer === 'project');
  const isRole = character || role || entry?.kind === 'portrait' || entry?.kind === 'character';
  const game = official && (id === ROOM_ID || id === MATCH3_ID || entry?.category === 'game');
  return { origin: project ? 'official' : 'community', category: isRole ? 'role' : game ? 'game' : 'tool' };
}
