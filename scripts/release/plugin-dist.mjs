import fs from 'node:fs/promises';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { createPrivateKey, createPublicKey, generateKeyPairSync, sign } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { pluginZip } from '../tools/plugin-zip.mjs';
import { OfficialChannel, pluginDigest, signingBytes } from '../../src/core/official-channel.js';
import { compareVersions } from '../../src/shared/releases.js';
import { CHARACTERS } from '../../src/shared/characters.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
// 发布签名机与日常开发共用仓库时，两个输出目录始终隔离，避免混入开发密钥或旧包。
export const out = path.join(root, process.env.DG_PLUGIN_BASE_URL ? '.artifacts/plugin-publish' : '.artifacts/plugin-dist');
const staging = path.join(out, 'public');

// 公钥进入应用，私钥只从发布环境或本机受限的开发目录读取。
async function readKey() {
  const file = process.env.DG_PLUGIN_SIGNING_KEY_FILE;
  if (file) return createPrivateKey(await fs.readFile(file));
  if (process.env.DG_PLUGIN_BASE_URL) throw Error('配置正式地址时必须指定独立的签名私钥文件');
  const devKey = path.join(out, 'local-only.pem');
  try {
    await fs.writeFile(devKey, generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'pem' }),
      { mode: 0o600, flag: 'wx' });
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  }
  return createPrivateKey(await fs.readFile(devKey));
}

// 签名包含用途标签，校验时直接使用原字节，避免 JSON 的键排序影响结果。
export function envelope(privateKey, kind, data) {
  const payload = JSON.stringify(data);
  return { payload, signature: sign(null, signingBytes(kind, payload), privateKey).toString('base64') };
}

// 发布文件始终为正斜线，跳过开发文件和符号链接，构建顺序不依赖平台。
async function collect(files, folder, prefix, extensions) {
  for (const name of (await fs.readdir(folder, { recursive: true })).sort()) {
    if (!extensions.test(name)) continue;
    const file = path.join(folder, name);
    if (!(await fs.lstat(file)).isFile()) throw Error('不支持的资源路径：' + name);
    files.set(prefix + name.split(path.sep).join('/'), await fs.readFile(file));
  }
}

// 三位角色使用相同的安装协议与原有的渲染标定，保留全部画风和逐帧素材。
export async function buildFiles(folder) {
  const files = new Map();
  const plugin = path.join(root, 'plugins', folder);
  await collect(files, path.join(plugin, 'package'), '', /\.(json|png|webp|wav|mp3)$/);
  const manifest = JSON.parse(files.get('manifest.json'));
  let kind = manifest.character ? 'character' : 'rules';
  const role = CHARACTERS.slice(1).find(item => item.id === folder);
  if (role) {
    kind = 'portrait';
    const prefix = 'assets/characters/' + role.id + '/';
    await collect(files, path.join(root, prefix), prefix, /\.(webp|png)$/);
    files.set(role.avatar, await fs.readFile(path.join(root, role.avatar)));
    files.set('rules.json', Buffer.from('{"rules":[]}'));
  } else if (folder === 'match3') {
    kind = 'view';
    // 只打包浏览器代码和受限页面。旧存档的磁盘访问始终由宿主提供。
    for (const dir of ['renderer', 'shared', 'assets'])
      await collect(files, path.join(plugin, dir), 'view/plugins/match3/' + dir + '/', /\.(js|css|json|webp|wav)$/);
    await collect(files, path.join(plugin, 'view'), 'view/', /\.(js|css|html)$/);
    // 按页面和样式表内的相对路径收录共享资源。隔离视图只依赖本包，不从宿主读取缺失样式或图片。
    for (const file of ['src/shared/i18n.js', 'src/shared/plugins.js',
      'src/renderer/audio.js', 'src/shared/audio-library.js', 'src/shared/official-audio.js',
      'src/renderer/dashboard-theme.css', 'src/renderer/dashboard/controls.css', 'assets/characters/dragon-gear/horns.webp'])
      files.set('view/' + file, await fs.readFile(path.join(root, file)));
    // 1.1.1 已签名的语言文件包含宿主设置词条。固定使用官方目录 f2bb7dd 的原文，避免同版包随宿主变化。
    if (manifest.version === '1.1.1') {
      await collect(files, path.join(root, 'scripts/release/match3-1.1.1'), 'view/locales/', /^[a-z]{2}-[A-Z]{2}\.json$/);
    } else {
      // 新版继续从当前语言表提取游戏及共享控件的译文。
      for (const locale of (await fs.readdir(path.join(root, 'locales'))).filter(name => name.endsWith('.json')).sort()) {
        const lang = JSON.parse(await fs.readFile(path.join(root, 'locales', locale)));
        const messages = Object.fromEntries(Object.entries(lang.messages).filter(([key]) =>
          key.startsWith('match3.') || key.startsWith('plugins.') || key.startsWith('ui.') || key.startsWith('audio.')));
        files.set('view/locales/' + locale, Buffer.from(JSON.stringify({ messages })));
      }
    }
  } else if (await fs.stat(path.join(plugin, 'view')).then(stat => stat.isDirectory(), () => false)) {
    kind = 'view';
    await collect(files, path.join(plugin, 'view'), 'view/', /\.(js|css|html|json|png|webp|wav|mp3)$/);
    // 渲染库及其完整许可只进入小屋的隔离包，不向主程序注册依赖。
    if (folder === 'room') {
      // 主程序与小屋共用探头动效。隔离页自行携带样式和小图，无需访问宿主文件。
      files.set('view/room-loading.css', await fs.readFile(path.join(root, 'src/renderer/room-loading.css')));
      const engine = 'view/vendor/three.module.min.js';
      const license = await fs.readFile(path.join(plugin, 'LICENSE-three.txt'), 'utf8');
      files.set(engine, Buffer.concat([Buffer.from('/*\n' + license + '\n*/\n'), files.get(engine)]));
    }
  }
  // 目录签名表明由项目分发。初音未来由投稿者维护，维护方写入签名描述，离线也保留第三方标签。
  const maintainer = folder === 'miku' ? 'community' : undefined;
  return { files, kind, manifest, maintainer };
}

// 每个插件版本单独签名，同名同版本内容变化需要作者明确递增版本。
export function signedPackage(key, { files, kind, manifest, maintainer, category }, minimum = '1.10.6', maximum = '1.999.999') {
  const bytes = pluginZip([...files].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
  const { id, version, author, name, description } = manifest;
  const info = { id, version, author, name, description, kind, minimum, maximum,
    size: bytes.length, sha256: pluginDigest(bytes) };
  // 只有发布方提供的独立元数据可以进入签名；不采信第三方清单自报的来源和用途。
  if (maintainer !== undefined) {
    if (!['project','community'].includes(maintainer)) throw Error('插件维护方无效');
    info.maintainer = maintainer;
  }
  if (category !== undefined) {
    if (kind !== 'view' || !['game','tool'].includes(category)) throw Error('插件用途无效');
    info.category = category;
  }
  return { bytes, info, signed: envelope(key, 'package', info) };
}

// 应用构建机只需要经过审核的公开配置和对应镜像，不需要持有发布私钥。
export async function prepareChannel(file) {
  const { publicKey, baseURL, catalog } = JSON.parse(await fs.readFile(file, 'utf8'));
  const config = { publicKey, baseURL, catalog };
  const mirror = path.resolve(path.dirname(file), 'public');
  const { version: hostVersion } = JSON.parse(await fs.readFile(path.join(root, 'package.json')));
  const channel = new OfficialChannel(config, { hostVersion, directory: out, mirror });
  if (!channel.entries.size) throw Error('目录中没有兼容的官方插件');
  for (const entry of channel.entries.values()) {
    const pkg = await channel.download(entry, AbortSignal.timeout(30000));
    if (mirror !== staging) await fs.writeFile(path.join(staging, entry.sha256 + '.zip'), pkg.archive);
  }
  await fs.writeFile(path.join(staging, 'catalog.json'), JSON.stringify(catalog));
  await fs.writeFile(path.join(out, 'plugin-channel.json'), JSON.stringify(config, null, 2));
  return config;
}

// 正式构建只信任经过审查的公钥和目录快照。所有平台必须使用同一批包，不能临时生成开发密钥。
export async function prepareReleaseChannel() {
  const pinned = JSON.parse(await fs.readFile(path.join(root, 'scripts/release/official-channel.json')));
  if (!pinned.baseURL || process.env.DG_PLUGIN_SIGNING_KEY_FILE || process.env.DG_PLUGIN_BASE_URL)
    throw Error('请分开执行插件签名和应用构建，应用仅需要公开配置');
  await fs.mkdir(staging, { recursive: true, mode: 0o700 });
  const { version: hostVersion } = JSON.parse(await fs.readFile(path.join(root, 'package.json')));
  const channel = new OfficialChannel(pinned, { hostVersion, directory: out });
  // 正式包必须有新小屋、两位新角色和原有插件的兼容版本及可见封面。
  for (const id of ['water', 'match3', 'room', 'dafeiyu', 'jiqimao', ...CHARACTERS.slice(1).map(role => role.id)]) {
    if (!channel.entries.get('official.' + id)?.thumbnail) throw Error('缺少兼容条目或插件缩略图 ' + id);
  }
  const shared = process.env.DG_PLUGIN_CHANNEL_FILE;
  if (shared) {
    const source = JSON.parse(await fs.readFile(shared));
    if (!isDeepStrictEqual(source, pinned)) throw Error('构建镜像的信任配置与审核版本不符');
    return prepareChannel(shared);
  }
  // 联合构建时由首个作业以匿名用户身份核实线上目录和每个摘要，其他作业只读已验证的镜像。
  const live = JSON.parse(await channel.bytes('catalog.json', 1024 * 1024, AbortSignal.timeout(50000)));
  const remote = new OfficialChannel({ ...pinned, catalog: live }, { hostVersion, directory: out });
  if (remote.revision < channel.revision) throw Error('线上目录尚未更新至本次发行所需版本');
  for (const entry of channel.entries.values()) {
    const current = remote.entries.get(entry.id);
    if (!current || compareVersions(current.version, entry.version) < 0 ||
        (current.version === entry.version && current.sha256 !== entry.sha256)) throw Error('线上插件版本或内容与审核记录不一致 ' + entry.id);
    const pkg = await channel.download(entry, AbortSignal.timeout(360000));
    await fs.writeFile(path.join(staging, entry.sha256 + '.zip'), pkg.archive);
    console.log('已验证公开插件', entry.id, entry.version, entry.sha256);
  }
  await fs.writeFile(path.join(staging, 'catalog.json'), JSON.stringify(pinned.catalog));
  await fs.writeFile(path.join(out, 'plugin-channel.json'), JSON.stringify(pinned, null, 2));
  return pinned;
}

// 按真实目录规则确定兼容版本、签名描述和缩略图。无头验收可以用临时密钥独立核对单个投稿。
export async function buildCatalogEntry(key, folder) {
  const input = await buildFiles(folder);
  // 冰层存档必须配合新版的旧档检查和隐藏视图初始化，旧客户端继续使用原签名包。
  // 小屋和格式 3 投稿角色沿用已验证的 1.11.0 宿主下限。
  const minimum = ['room', 'dafeiyu', 'jiqimao', 'miku'].includes(folder) ? '1.11.0'
    : folder === 'match3' ? '1.10.7' : '1.10.6';
  const pkg = signedPackage(key, input, minimum);
  // 角色与陪伴配置共用头像。功能插件提供预先压缩的封面，不把完整安装资源放入目录。
  const role = CHARACTERS.slice(1).find(item => item.id === folder);
  const thumbnail = role ? input.files.get(role.avatar) : folder === 'room' ? input.files.get(input.manifest.icon)
    : await fs.readFile(path.join(root, 'plugins', folder, 'thumbnail.webp')).catch(error => {
      if (error.code !== 'ENOENT') throw error;
    });
  return { pkg, thumbnail };
}

// 输出公共目录与独立的客户端信任配置，先核对全部包再发布新目录。
export async function buildDistribution() {
  await fs.mkdir(staging, { recursive: true, mode: 0o700 });
  if (process.env.DG_PLUGIN_CHANNEL_FILE) return prepareChannel(process.env.DG_PLUGIN_CHANNEL_FILE);
  const { version: hostVersion } = JSON.parse(await fs.readFile(path.join(root, 'package.json')));
  const key = await readKey();
  const publicKey = createPublicKey(key).export({ type: 'spki', format: 'pem' });
  const baseURL = process.env.DG_PLUGIN_BASE_URL || '';
  const packages = [];
  const thumbnails = {};
  for (const folder of (await fs.readdir(path.join(root, 'plugins'), { withFileTypes: true }))
    .filter(item => item.isDirectory()).map(item => item.name).sort()) {
    const { pkg, thumbnail } = await buildCatalogEntry(key, folder);
    packages.push(pkg);
    if (thumbnail) thumbnails[pkg.info.id] = thumbnail.toString('base64');
  }
  // 发布目录中每个编号只能有一个当前版本，同版本内容不可在同一个发布通道中悄悄替换。
  const entries = packages.map(pkg => pkg.signed);
  if (new Set(packages.map(pkg => pkg.info.id)).size !== entries.length) throw Error('存在重复的官方插件编号');
  if (baseURL) {
    const previous = await fs.readFile(path.join(out, 'plugin-channel.json'), 'utf8').then(JSON.parse, error => {
      if (error.code !== 'ENOENT') throw error;
      return fs.readFile(path.join(root, 'scripts/release/official-channel.json'), 'utf8').then(JSON.parse);
    });
    if (previous?.baseURL === baseURL) {
      if (previous.publicKey !== publicKey) throw Error('发布公钥发生变化，需要先配置新通道');
      const prior = new OfficialChannel(previous, { hostVersion, directory: out });
      for (const { info } of packages) {
        const old = prior.entries.get(info.id);
        if (old && old.version === info.version && old.sha256 !== info.sha256)
          throw Error(info.id + ' 的内容有改动，请提高插件版本号');
      }
      // 客户端按宿主版本筛选后再选最高版本。保留签过名的旧条目及原始 ZIP，不能借升级改写旧包。
      const legacy = new OfficialChannel(previous, { hostVersion: '1.10.6', directory: out });
      const game = legacy.entries.get('official.match3');
      if (game) entries.push(game.envelope);
    }
  }
  const catalog = envelope(key, 'index', { revision: Date.now(), entries, thumbnails });
  const config = { publicKey, baseURL, catalog };
  const verifier = new OfficialChannel(config, { hostVersion, directory: out, mirror: staging });
  for (const { bytes, signed, info } of packages) {
    await verifier.open(signed, bytes);
    await fs.writeFile(path.join(staging, info.sha256 + '.zip'), bytes);
    console.log(info.id, info.version, info.size, info.sha256);
  }
  await fs.writeFile(path.join(staging, 'catalog.json.tmp'), JSON.stringify(catalog));
  await fs.rename(path.join(staging, 'catalog.json.tmp'), path.join(staging, 'catalog.json'));
  // 只清理本机临时构建目录，线上仍需保留旧目录引用的历史包。
  if (!baseURL) {
    const current = new Set(packages.map(pkg => pkg.info.sha256 + '.zip'));
    for (const name of await fs.readdir(staging)) {
      if (/^[0-9a-f]{64}\.zip$/.test(name) && !current.has(name)) await fs.unlink(path.join(staging, name));
    }
  }
  await fs.writeFile(path.join(out, 'plugin-channel.json'), JSON.stringify(config, null, 2));
  return config;
}

// 只有作为命令运行时才生成目录，单测导入不会写入用户工作区。
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--release')) await prepareReleaseChannel();
  else await buildDistribution();
}
