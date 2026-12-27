import { readPluginFolder, readPluginZip } from '../../src/core/plugin-package.js';
import fs from 'node:fs/promises';
import path from 'node:path';
import { OfficialChannel } from '../../src/core/official-channel.js';
import { out } from '../release/plugin-dist.mjs';

// 专用验签只信任构建方指定的客户端配置，不能使用 ZIP 内的公钥或声明。
async function checkOfficial(id) {
  const config = process.env.DG_PLUGIN_CHANNEL_FILE || path.join(out, 'plugin-channel.json');
  const { version: hostVersion } = JSON.parse(await fs.readFile(new URL('../../package.json', import.meta.url)));
  const channel = new OfficialChannel(JSON.parse(await fs.readFile(config)), {
    directory: out, hostVersion, mirror: path.resolve(path.dirname(config), 'public'),
  });
  const entry = channel.entries.get(id);
  if (!entry) throw Error('目录中没有这个兼容的官方插件');
  const pkg = await channel.download(entry, AbortSignal.timeout(30000));
  console.log('签名、兼容性与 SHA-256 通过', id, entry.version, entry.size, entry.sha256);
  return pkg;
}

// 作者可以离线检查文件夹或 ZIP，与龙娘实际导入使用同一个解析器。
const file = process.argv[2];
if (!file) throw Error('用法 / Usage: npm run check:plugin -- <folder|plugin.zip>');
try {
  const pkg = file === '--official' ? await checkOfficial(process.argv[3]) :
    await (/\.zip$/i.test(file) ? readPluginZip(file) : readPluginFolder(file));
  console.log(pkg.manifest.id + ' · v' + pkg.manifest.version + ' · schema ' + pkg.manifest.schemaVersion);
  for (const field of pkg.warnings) console.warn('未知设置 / Unknown setting: ' + field);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
