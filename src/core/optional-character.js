import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { listing, pluginDigest, readBounded } from './official-channel.js';
import { archiveFiles, parsePlugin, validateMedia } from './plugin-package.js';
import { t } from '../shared/i18n.js';

// 目录升级后同一角色只出现一次，已安装的第三方版本仍保留原编号和用户配置。
export const OPTIONAL_ID = 'dragongirl.miku';
export const CATALOG_ID = 'official.miku';

// 只读取应用内置的固定卡片和缩略图。启动时不解压、不注册角色、不访问网络。
export async function optionalCharacter(root) {
  const folder = path.join(root, 'assets/optional');
  const metadata = JSON.parse(await readBounded(path.join(folder, 'miku.json'), 128 * 1024));
  const { id, name, author, version, description, size, sha256 } = metadata;
  if (id !== OPTIONAL_ID || !Number.isSafeInteger(size) || size < 1 || size > 64 * 1024 * 1024 ||
      !/^[a-f0-9]{64}$/.test(sha256)) throw Error(t('plugins.badPackage'));
  const thumbnail = Buffer.from(metadata.thumbnail, 'base64');
  validateMedia('thumbnail.webp', thumbnail);
  const fields = { id, name, author, version, description };
  const card = listing({ ...fields, kind: 'character', thumbnail });
  // 只有用户选择安装时才读取原包。始终走普通第三方解析，绝不授予签名插件的权限。
  async function unpack() {
    const bytes = await readBounded(path.join(folder, 'miku.zip'), size);
    if (bytes.length !== size || pluginDigest(bytes) !== sha256) throw Error(t('plugins.badPackage'));
    const pack = parsePlugin(await archiveFiles(bytes));
    if (pack.official || !pack.manifest.character || pack.manifest.schemaVersion !== 3 ||
        Object.entries(fields).some(([key, value]) => !isDeepStrictEqual(pack.manifest[key], value)))
      throw Error(t('plugins.badPackage'));
    return pack;
  }
  return { ...card, official: false, downloadSize: size, unpack };
}
