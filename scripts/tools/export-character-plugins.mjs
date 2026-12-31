import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildFiles } from '../release/plugin-dist.mjs';
import { pluginZip } from './plugin-zip.mjs';
import { parsePlugin, readPluginZip } from '../../src/core/plugin-package.js';
import { pluginDigest } from '../../src/core/official-channel.js';

const root = fileURLToPath(new URL('../../', import.meta.url));

// 导出 ZIP 与随应用提供的可选包使用完全相同的文件、编号和普通第三方校验。
export async function characterArchive(folder) {
  if (!/^[a-z][a-z0-9_-]*$/.test(folder)) throw Error('角色目录名不合法');
  const { files, kind, manifest } = await buildFiles(folder);
  if (kind !== 'character' || manifest.schemaVersion !== 3 || manifest.id !== 'official.' + folder)
    throw Error('只能导出格式 3 的角色插件');

  // 仅更改内存副本的编号。本地导入不持有官方身份，也不能覆盖已安装的签名版本。
  const local = { ...manifest, id: 'dragongirl.' + folder };
  files.set('manifest.json', Buffer.from(JSON.stringify(local, null, 2) + '\n'));
  parsePlugin(files);
  return { manifest: local, bytes: pluginZip(files), fileCount: files.size };
}

// 只为格式 3 的纯数据角色导出本地试用包，官方安装仍使用原清单、原编号和独立签名。
export async function exportCharacterPlugin(folder, directory) {
  const { manifest: local, bytes, fileCount } = await characterArchive(folder);
  // 先按实际导入路径验证临时文件，完成后再替换同版本的输出。
  await fs.mkdir(directory, { recursive: true });
  const destination = path.join(directory, local.id + '-' + local.version + '.zip');
  const staging = await fs.mkdtemp(path.join(directory, '.character-'));
  const archive = path.join(staging, 'package.zip');
  try {
    await fs.writeFile(archive, bytes);
    const result = await readPluginZip(archive);
    if (result.official || result.manifest.id !== local.id || result.files.size !== fileCount)
      throw Error('导出的角色包与原清单不一致');
    await fs.rename(archive, destination);
  } finally {
    await fs.rm(staging, { recursive: true, force: true });
  }
  return { destination, id: local.id, size: bytes.length, sha256: pluginDigest(bytes) };
}

// 默认一次导出三个格式 3 角色包，也可以传入单个目录名。测试导入本模块时不写入项目目录。
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const folders = process.argv.slice(2);
  const directory = path.join(root, 'output', 'character-plugins');
  for (const folder of folders.length ? folders : ['dafeiyu', 'jiqimao', 'miku']) {
    const result = await exportCharacterPlugin(folder, directory);
    console.log(path.relative(root, result.destination), result.size, result.sha256);
  }
}
