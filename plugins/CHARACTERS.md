# 格式 3 角色插件

## 大肥鱼与极其猫

两只角色可以单独安装。它们使用龙娘的[格式 3 角色包](../docs/plugins/characters.md)，只包含清单和静态 WebP。角色不会连接 DeepSeek、Gemini 或 Antigravity，也不读取这些应用的使用记录。

## 本地体验

在「龙娘插件」中选择「导入 ZIP」，逐个选择角色包并安装启用。到「陪伴配置」选角色，再点击「画风」。两只角色分别保存画风。右键角色，在「动作」中预览完成和失败表情。眨眼、视线跟随和动态表情沿用应用内的独立开关。

| 角色 | 本地导入编号 | 开发签名目录编号 |
| --- | --- | --- |
| [大肥鱼](dafeiyu/package/manifest.json) | `dragongirl.dafeiyu` | `official.dafeiyu` |
| [极其猫](jiqimao/package/manifest.json) | `dragongirl.jiqimao` | `official.jiqimao` |

同一只角色选择一种安装方式即可。两种编号各有自己的偏好和安装记录。用户导入的 ZIP 无官方签名，不能覆盖签名安装。升级本地 ZIP 时保持编号相同、版本更高，直接再次导入即可。

## 大肥鱼与极其猫的画风和表情

每只角色有原版、粗彩铅、硬卡纸、蓬松羊毛毡、细针织布贴、掐丝珐琅六种画风。任务完成时眼睛出现星光，失败时含泪。每只角色有 24 句日常语录、4 句完成提示、3 句取消提示和 3 句失败提示，覆盖应用的六种界面语言。

- `character.portrait.idle` 是给导入页的完整静态预览。头像和插件目录的缩略图由上游原图等比缩小。
- `character.slots.style` 的首项为原版。每种画风分别声明待机底图、双眼高光层、眨眼和两张任务表情，均为 627 × 627 的透明图。只有待机时叠加视线层。表情解码后使用同一外轮廓，发饰和衣领固定。
- 极其猫使用粉金异瞳。未翻转时画面左眼粉色，右眼金色。开启自动朝向或手动翻转时会跟随整张立绘镜像。

## 大肥鱼与极其猫的素材来源

大肥鱼的参考图为 MeteorNOX 的 [DSniang1.png](https://github.com/MeteorNOX/DeepSeek-Balance-Whale-Widget/blob/61d68ed52c51428b1a39df72287fe58df4d939be/assets/DSniang1.png)，原始 SHA-256 为 `dcc456613dbb1102a4b7ef636a8b622371e33b763489d6249c434fb54248ba5c`。项目维护者已向原作者沟通并确认可用于龙娘。上游 [PROVENANCE.md](https://github.com/MeteorNOX/DeepSeek-Balance-Whale-Widget/blob/61d68ed52c51428b1a39df72287fe58df4d939be/PROVENANCE.md) 将美术素材排除在代码 MIT 许可之外。本插件不另行授予素材再分发许可。

极其猫的参考图为 yunjuanyunshu114-byte 的[反重力观察窗粉金异瞳待机图](https://github.com/yunjuanyunshu114-byte/antigravity-observer/blob/1a4b0696a65a6e6b67e8767e9c7d8d32c7717570/assets/skins/heterochromia/idle.webp)，原始 SHA-256 为 `793ae0b5ac96d6a8d2d75207e1cc1e29042d1774d1c5a48c7183b525a97c997b`。仓库保留[上游许可](jiqimao/LICENSE)。两个包在头像的 WebP XMP 中携带来源和使用说明，极其猫的头像同时保留 MIT 声明。

立绘由内置图像生成工具根据上述原图和龙娘的画风样图补齐侧边及表情，再按实际眼位分层和对齐。插件不含上游应用的代码、音效或安装器。

## 初音未来

[初音未来](miku/package/manifest.json)是 [wuchenovo 的非官方同人投稿](https://github.com/InhamiRei/Codex-DragonGirl/pull/52)。开发目录中的编号为 `official.miku`，签名用于验证分发包，插件页按维护方显示「第三方」。1.11.1 的安装包提供可选的离线 ZIP，使用普通第三方编号 `dragongirl.miku`，点「安装并启用」才写入用户目录。旧版可手动导入 `dragongirl.miku-1.1.5.zip`。本地和目录版本的编号、偏好与更新路径分开，选择一种安装即可。

在「陪伴配置」中先选「系列」，再选「形象」。5 个系列共 14 套形象，各有待机、眨眼、开心和伤心四张 260 × 231 的静态图。28 句日常语录按顺序轮换，完成、取消和失败各有 2 句。保留原投稿的立绘配置，未额外启用整身跟随。

Hatsune Miku, © Crypton Future Media, Inc. 2007。[角色使用指引](https://piapro.jp/license/character_guideline)和 [Piapro Character License](https://piapro.jp/license/pcl)可供查阅。角色包为非商业同人作品。

## 开发与验收

在项目根目录运行下列命令。本地导出使用普通导入路径复核 ZIP。无头脚本使用项目的立绘合成器和表情控制器，需要 Playwright 的 Chromium Headless Shell，只会读取本次生成的 ZIP 和项目渲染代码。

```sh
node scripts/tools/export-character-plugins.mjs
node scripts/smoke/character-plugins-headless.mjs
```

`output/character-plugins/` 包含三个可导入的 ZIP。无头预览脚本只为大肥鱼和极其猫生成六种画风的对照。单独导出初音未来可运行 `node scripts/tools/export-character-plugins.mjs miku`。

`npm run test:quiet` 覆盖签名、安装、换画风、离线重载、启停、卸载、语录和表情时序。默认开发环境的 `npm run build:plugins` 在独立开发目录生成签名包，正式通道仍按原发布流程处理。真实桌面验收由独立测试机上的 `official-channel-smoke.mjs` 运行。
