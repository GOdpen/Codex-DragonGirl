import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash, createPublicKey, verify, randomUUID } from 'node:crypto';
import { archiveFiles, parsePlugin, validateMedia } from './plugin-package.js';
import { compareVersions, STABLE_VERSION } from '../shared/releases.js';
import { CHARACTERS } from '../shared/characters.js';
import { isPackId } from '../shared/character-packs.js';
import { t } from '../shared/i18n.js';

// 备用入口仅对项目本身的发布地址生效，无需账号或访问令牌。
const OFFICIAL_SOURCE = 'https://raw.githubusercontent.com/InhamiRei/Codex-DragonGirl/refs/heads/official-plugins/';
const CONTENTS_API = 'https://api.github.com/repos/InhamiRei/Codex-DragonGirl/contents/';
const MAX_INDEX = 1024 * 1024;
const MAX_PACK = 64 * MAX_INDEX;
const roles = CHARACTERS.slice(1);

// 所有下载和启动复核都使用同一个不可变内容摘要。
export function pluginDigest(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

// 区分目录签名和包签名，避免两类文档互换。
export function signingBytes(kind, payload) {
  return Buffer.from('DragonGirl/plugins/1/' + kind + '\n' + payload, 'utf8');
}

// 只信任随应用提供的公钥。先验签，再解析版本、身份、兼容范围等信息。
function unpackSigned(key, kind, envelope) {
  const { payload, signature } = envelope ?? {};
  if (typeof payload !== 'string' || typeof signature !== 'string' || payload.length > MAX_INDEX ||
      !verify(null, signingBytes(kind, payload), key, Buffer.from(signature, 'base64')))
    throw Error(t('plugins.badSignature'));
  return JSON.parse(payload);
}

// 读文件前拒绝链接、非普通文件以及超过上限的内容。
export async function readBounded(file, maximum) {
  const stat = await fs.lstat(file);
  if (!stat.isFile() || stat.size <= 0 || stat.size > maximum) throw Error(t('plugins.badPackage'));
  const bytes = await fs.readFile(file);
  if (bytes.length !== stat.size) throw Error(t('plugins.badPackage'));
  return bytes;
}

// 官方兼容角色保持旧的短编号和路径，仅开放当前角色自己的图片。
export function portraitOwner(file) {
  return roles.find(role => role.avatar === file || file.startsWith('assets/characters/' + role.id + '/'))?.id;
}

// 卡片只读签名目录中的轻量缩略图。图像经内部媒体协议提供，预览无需下载插件本体。
export function listing(entry) {
  const { id, name, version, description, author, thumbnail } = entry;
  const icon = thumbnail ? 'assets/thumbnail.webp' : undefined;
  return { official: true, manifest: { id, name, version, description, author, icon }, spec: { rules: [] },
    assets: icon ? [icon] : [], files: new Map(icon ? [[icon, thumbnail]] : []), defaults: {}, entry };
}

// 目录可独立升级。主程序只固定发布方公钥和 HTTPS 地址，离线时继续使用上次验证过的目录。
export class OfficialChannel {
  // 本机镜像供开发和跨平台安装验收使用，同样必须通过正式的验证流程。
  constructor({ publicKey, baseURL, catalog }, { hostVersion, directory, mirror, offlineDirectory, fetcher = fetch }) {
    this.key = createPublicKey(publicKey);
    if (this.key.asymmetricKeyType !== 'ed25519') throw Error(t('plugins.badSignature'));
    this.hostVersion = hostVersion;
    this.cache = path.join(directory, 'official-index.json');
    this.mirror = mirror;
    this.offlineDirectory = offlineDirectory;
    this.fetcher = fetcher;
    this.entries = new Map();
    if (baseURL) {
      const source = new URL(baseURL);
      if (source.protocol !== 'https:' || source.username || source.password || source.search || source.hash ||
          !source.pathname.endsWith('/')) throw Error(t('plugins.badPackage'));
      this.source = source;
    }
    this.apply(catalog);
  }

  // 包描述签名绑定编号、版本、类型、长度和内容，不接受插件自行填写的下载地址。
  descriptor(envelope) {
    const entry = unpackSigned(this.key, 'package', envelope);
    if (!isPackId(entry.id) || !entry.id.startsWith('official.') ||
        ![entry.version, entry.minimum, entry.maximum].every(v => typeof v === 'string' && STABLE_VERSION.test(v)) ||
        !['rules', 'portrait', 'character', 'view'].includes(entry.kind) ||
        (entry.maintainer !== undefined && !['project', 'community'].includes(entry.maintainer)) ||
        (entry.category !== undefined && (entry.kind !== 'view' || !['game', 'tool'].includes(entry.category))) ||
        !Number.isSafeInteger(entry.size) || entry.size <= 0 || entry.size > MAX_PACK ||
        !/^[0-9a-f]{64}$/.test(entry.sha256)) throw Error(t('plugins.badPackage'));
    return { ...entry, envelope };
  }

  // 仅选择当前主程序能使用的最新版本，旧目录不能替换已接受的新目录。
  apply(envelope) {
    const index = unpackSigned(this.key, 'index', envelope);
    if (!Number.isSafeInteger(index.revision) || index.revision < 1 || !Array.isArray(index.entries) ||
        index.entries.length > 256) throw Error(t('plugins.badPackage'));
    if (this.revision && index.revision <= this.revision) return false;
    const selected = new Map();
    for (const signed of index.entries) {
      const entry = this.descriptor(signed);
      if (!this.compatible(entry)) continue;
      // 旧目录允许省略缩略图。新目录中的图片必须通过签名、体积和尺寸检查。
      const preview = index.thumbnails?.[entry.id];
      if (preview !== undefined) {
        if (typeof preview !== 'string' || preview.length > 98304) throw Error(t('plugins.badPackage'));
        const bytes = Buffer.from(preview, 'base64');
        const { width, height } = validateMedia('thumbnail.webp', bytes);
        if (width > 512 || height > 512) throw Error(t('plugins.badPackage'));
        entry.thumbnail = bytes;
      }
      const prior = selected.get(entry.id);
      if (!prior || compareVersions(entry.version, prior.version) > 0) selected.set(entry.id, entry);
    }
    this.entries = selected;
    this.revision = index.revision;
    return true;
  }

  // 能力边界由宿主版本区间决定，未知版本不会回落为可用。
  compatible(entry) {
    return STABLE_VERSION.test(this.hostVersion) && compareVersions(this.hostVersion, entry.minimum) >= 0 &&
      compareVersions(this.hostVersion, entry.maximum) <= 0;
  }

  // 缓存损坏时使用随包目录，绝不信任用户目录里的裸 JSON。
  async restore() {
    try {
      this.apply(JSON.parse(await readBounded(this.cache, MAX_INDEX)));
    } catch (error) {
      if (error.code !== 'ENOENT') console.warn('忽略无效的官方插件目录缓存：', error.message);
    }
  }

  // 下载目的地只能来自内置来源和合法摘要，限制实际字节数并支持中止。
  async bytes(file, maximum, signal, progress) {
    signal.throwIfAborted();
    if (file !== 'catalog.json' && !/^[a-f0-9]{64}\.zip$/.test(file)) throw Error(t('plugins.badPackage'));
    if (this.mirror) return readBounded(path.join(this.mirror, file), maximum);
    if (!this.source) throw Error(t('plugins.offline'));
    // 可移植离线副本只接受当前签名目录指定的文件，不能提供公钥或更改更新源。
    if (this.offlineDirectory && file !== 'catalog.json') {
      try {
        const bytes = await readBounded(path.join(this.offlineDirectory, file), maximum);
        if (bytes.length === maximum && pluginDigest(bytes) + '.zip' === file) return bytes;
      } catch { /* 未缓存或不可读时正常联网 */ }
    }
    try {
      return await this.transfer(new URL(file, this.source), maximum, signal, progress);
    } catch (error) {
      signal.throwIfAborted();
      if (this.source.href !== OFFICIAL_SOURCE) throw error;
      // 部分网络无法访问原始文件域名，回退到同一仓库的公开内容 API，仍按相同签名和摘要验收。
      const url = new URL(file, CONTENTS_API);
      url.searchParams.set('ref', 'official-plugins');
      return this.transfer(url, maximum, signal, progress, { Accept: 'application/vnd.github.raw+json' });
    }
  }

  // 连接与正文采用不同超时，避免断网时一直等待，同时给大角色包留足慢速传输时间。
  async transfer(url, maximum, signal, progress, headers) {
    const opening = new AbortController();
    const timeout = setTimeout(() => opening.abort(), maximum === MAX_INDEX ? 8000 : 15000);
    const lifetime = AbortSignal.any([signal, opening.signal, AbortSignal.timeout(maximum === MAX_INDEX ? 20000 : 300000)]);
    let response;
    try {
      response = await this.fetcher(url, {
        signal: lifetime, redirect: 'error', cache: 'no-store', credentials: 'omit', headers,
      });
    } finally {
      clearTimeout(timeout);
    }
    if (!response.ok || !response.body || Number(response.headers.get('content-length')) > maximum)
      throw Error(t('plugins.offline'));
    let length = 0;
    const chunks = [];
    for await (const chunk of response.body) {
      length += chunk.byteLength;
      if (length > maximum) throw Error(t('plugins.badPackage'));
      chunks.push(chunk);
      progress?.(Math.floor(length * 100 / maximum));
    }
    if (progress && length !== maximum) throw Error(t('plugins.badPackage'));
    return Buffer.concat(chunks);
  }

  // 成功验证之后才替换磁盘缓存。网络错误不影响已安装版本。
  async refresh(signal) {
    const bytes = await this.bytes('catalog.json', MAX_INDEX, signal);
    if (!this.apply(JSON.parse(bytes))) return false;
    const temp = this.cache + '.' + randomUUID();
    await fs.mkdir(path.dirname(this.cache), { recursive: true });
    await fs.writeFile(temp, bytes, { mode: 0o600, flag: 'wx' });
    await fs.rename(temp, this.cache);
    return true;
  }

  // 每次安装从固定的摘要路径读取，验签后仍校验实际内容。
  async download(entry, signal, progress) {
    const bytes = await this.bytes(entry.sha256 + '.zip', entry.size, signal, progress);
    signal.throwIfAborted();
    return this.open(entry.envelope, bytes);
  }

  // 本机已安装包只有压缩文件和签名凭据，重新启动不会执行解压后被替换的脚本。
  async installed(directory) {
    if (!(await fs.lstat(directory)).isDirectory()) throw Error(t('plugins.badPackage'));
    const envelope = JSON.parse(await readBounded(path.join(directory, 'signature.json'), MAX_INDEX));
    const entry = this.descriptor(envelope);
    return this.open(envelope, await readBounded(path.join(directory, 'package.zip'), entry.size));
  }

  // 按签名绑定的类型分发资源，程序代码不会经过普通角色和社区包的媒体通道。
  async open(envelope, bytes) {
    const entry = this.descriptor(envelope);
    if (!this.compatible(entry) || bytes.length !== entry.size || pluginDigest(bytes) !== entry.sha256)
      throw Error(t('plugins.badPackage'));
    const files = await archiveFiles(bytes, true);
    const appFiles = new Map(), artwork = new Map();
    for (const [name, body] of files) {
      if (entry.kind === 'view' && name.startsWith('view/')) {
        if (!/\.(?:js|css|html|json|png|webp|wav|mp3)$/.test(name)) throw Error(t('plugins.badPackage'));
        appFiles.set(name.slice(5), body);
        files.delete(name);
      }
      if (entry.kind === 'portrait' && name.startsWith('assets/characters/')) {
        if ('official.' + portraitOwner(name) !== entry.id || !/\.(?:png|webp)$/.test(name)) throw Error(t('plugins.badPackage'));
        validateMedia(name, body);
        artwork.set(name, body);
        files.delete(name);
      }
    }
    const pkg = parsePlugin(files, entry.id, false, true);
    if (pkg.manifest.version !== entry.version || !!pkg.manifest.character !== (entry.kind === 'character'))
      throw Error(t('plugins.badPackage'));
    if (entry.kind === 'portrait') {
      const role = roles.find(item => 'official.' + item.id === entry.id);
      if (!role || !artwork.has(role.image) || !artwork.has(role.avatar)) throw Error(t('plugins.badPackage'));
      pkg.role = { ...role, ...validateMedia(role.image, artwork.get(role.image)) };
      pkg.artwork = artwork;
      // 已安装、停用或离线重启时直接展示已验签的角色头像，不依赖资源启用状态。
      pkg.manifest.icon = role.avatar;
      pkg.assets.push(role.avatar);
      pkg.files.set(role.avatar, artwork.get(role.avatar));
    }
    if (entry.kind === 'view') {
      if (!appFiles.has('index.html') || !appFiles.has('main.js')) throw Error(t('plugins.badPackage'));
      pkg.view = appFiles;
    }
    return { ...pkg, entry, archive: bytes };
  }
}
