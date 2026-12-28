# 官方插件构建与分发

## 目录结构

`plugins/<名称>/package/manifest.json` 中的 `id` 使用 `official.<名称>`，版本由插件单独维护。规则包提供 `rules.json`。格式 3 的角色包只需要清单和图片。签名的功能插件可以另带 `view/index.html` 和 `view/main.js`，通过 [隔离接口](../../src/main/plugin-preload.cjs)访问自己的设置和存档。社区 ZIP 始终走声明式解析，不能注册页面。

## 本地验证

运行 `npm run build:plugins` 后，`.artifacts/plugin-dist/public/` 存放开发目录和按 SHA-256 命名的 ZIP。`npm start` 使用本地开发镜像。开发私钥 `local-only.pem` 仅用于本机调试，不能进入 Git、安装包、Actions 产物或下载站。

正式应用构建使用 [审核过的公开配置](../../scripts/release/official-channel.json)。运行 `node scripts/release/plugin-dist.mjs --release` 匿名下载正式目录，逐包验证。联合构建将同一批已验证的包作为 Actions 产物传给三个构建作业。成品会直接从网上安装插件，验收还会模拟离线重启和旧版缺件恢复。主下载域名不可用时，应用尝试同一仓库的公开内容 API。两种入口都需要通过签名与摘要检查。

如需离线安装，把同一份签名目录中按摘要命名的 ZIP 和 `catalog.json` 放入应用旁或用户数据目录下的 `official-plugins/`。应用只读取本机信任的目录中已有的文件名，不从离线目录读取公钥。用 `npm run check:plugin -- --official official.maro` 检查当前构建的麻吕完整包。

## 独立发布

1. 修改插件并提高它的版本号。运行 `npm run check`、`npm run test:official-plugins` 和 `npm run test:plugin-update`。使用单独的签名环境制作线上目录。
2. 在签名机设置 `DG_PLUGIN_SIGNING_KEY_FILE` 指向受保护的 Ed25519 私钥文件，设置 `DG_PLUGIN_BASE_URL` 为以斜杠结尾的 HTTPS 目录。运行 `npm run build:plugins`，签名产物在 `.artifacts/plugin-publish/`。同一通道复用同一密钥，保留上次的公开配置以核对同版本内容。
3. 只向 [official-plugins 分支](https://github.com/InhamiRei/Codex-DragonGirl/tree/official-plugins) 同步本次目录引用的 ZIP。这个分支是已发布应用的下载源，需持续保留。按签名描述核对大小和 SHA-256，最后替换 `catalog.json`。保留旧目录引用的 ZIP 供仍在使用旧目录的客户端重试。插件包和目录均不放入应用 Release。
4. 首次接入或更新内置快照时，只将签名机输出的公开配置核对后放入 `scripts/release/official-channel.json`。应用构建机只接收 `plugin-channel.json` 和同级 `public/`。用 `DG_PLUGIN_CHANNEL_FILE` 指向经过审核的这份公开配置，再运行平台打包命令。构建时逐包复核签名，无需私钥。首次部署后同一地址和公钥下的兼容更新不需要重发应用。

客户端仅接受更新的签名目录和兼容的插件版本。下载中可取消。正在使用的页面关闭后才更新，候选版本先在隔离环境迁移存档副本，成功后原子替换状态文件。校验或试运行失败会继续使用旧版本。如需撤回已发布且正常通过校验的版本，使用更高的插件版本号重新签发修复版。

消消乐 1.1.0 使用第四版棋局格式，最低宿主版本为 1.10.7。正式目录同时保留兼容宿主 1.10.6 的游戏条目及其原始 ZIP。发布后分别按两个宿主版本验签并核对可见版本，升级前后原有棋子、关卡和分数应保持一致。

## 升级行为

旧版选择的麻吕、可可萝或康娜会留下单次恢复记录。离线时临时显示龙娘，恢复网络后重试。主动换角色或使用自定义图片会撤销旧选择。其他角色维持未安装，用户已安装的官方插件包括已停用的插件都会检查兼容更新。
