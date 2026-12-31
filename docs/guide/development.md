# 开发与构建

[返回首页](../../README_CN.md) · [English](development.en.md)

[项目架构](https://github.com/InhamiRei/Codex-DragonGirl/blob/main/docs/architecture/README.md) · [贡献指南](https://github.com/InhamiRei/Codex-DragonGirl/blob/main/CONTRIBUTING.md) · [官方插件](https://github.com/InhamiRei/Codex-DragonGirl/tree/main/plugins)

需要 Node.js 24+。Windows 构建使用系统内置 .NET Framework 编译器；macOS 原生桥需要 Xcode Command Line Tools。

```sh
npm ci
# 仅 Windows 和 macOS 需要编译原生窗口桥
npm run build:native
npm start
```

```sh
# 工作桌面上运行，原生窗口用例会明确标为跳过
node scripts/tools/fetch-reference-audio.mjs --offline
npm run check
npm run test:quiet
# 可选，首次用 npx playwright install --only-shell chromium 准备无头浏览器
npm run test:match3:headless

# 以下桌面验收仅在 GitHub 托管运行器或独立测试机执行，详见贡献指南
npm run test:isolated
npm run test:match3
# macOS 和 Windows 输入栏专项，macOS 需要为测试应用授予屏幕录制权限
npm run test:composer

# 当前系统的项目验收，测试应用与数据均隔离
npm run verify:project

# Windows x64：在 Windows 或 GitHub Actions 中执行
npm run test:windows
npm run package:win
npm run verify:windows

# Linux x86-64：需要 X11 桌面，验收需要 xdotool 与 xprop
npm run test:linux
npm run package:linux
npm run verify:linux

# Apple Silicon macOS
npm run test:desktop
npm run test:app
npm run test:startup
npm run test:position
npm run test:follow
npm run test:bubble
npm run test:eyes
npm run test:blink
npm run test:expression
npm run test:menu
npm run test:performance
npm run test:sad
npm run test:characters
npm run test:kanna  # 表情与视线总览在 .artifacts/kanna/expressions.png，透明原图及描线报告在同级的 linework/ 目录
npm run test:dragon-config
npm run test:art-styles  # 比对四个角色所有穿搭的配置页和桌宠画面，检查动作与重启恢复
npm run test:accounts
npm run package:mac
npm run verify:package
```

声音测试使用隔离目录中的原声音效，首次运行测试前需准备上述音效缓存。本机构建输出位于 `output/`，测试报告位于 `.artifacts/`。

普通终端中的 `npm test` 默认静默。要在远端验收已推送的源码，可在 GitHub Actions 手动运行「三端桌面专项验收」。本机可用 `npm run verify:package -- --archives-only` 核对 macOS 归档，完整交互验收需在独立桌面运行。

发版用 `npm version <版本号> --no-git-tag-version` 同步应用与锁文件。在 GitHub Actions 运行「三端发布包」，或推送 `codex/release-v*` 打包分支。工作流从同一个提交并行构建 Windows x64、Linux x64 和 Apple 芯片版 macOS。macOS CI 校验 DMG、ZIP、签名、架构和内容。

GitHub Release 附件只放安装包。从 Actions 的 `Release` 产物中取出已校验版本、大小和 SHA-256 的 6 个安装包（含便携版），上传到草稿 Release。逐个确认 GitHub 显示的 SHA-256 与本地一致后，由维护者以 `v<版本号>` 标签发布。校验清单（如 `SHA256SUMS.txt`）、构建清单、构建报告和验收报告仅保存在本地或 Actions 的平台产物中。

`verify:project` 串行检查语法、单元测试和当前系统的桌面功能，覆盖窗口跟随、启动、位置恢复、声音、气泡、视线、眨眼、开心、伤心、菜单和账号测智。性能回归检查重复推送不重建未变化的卡片、图表和托盘菜单，以及常驻气泡和账号运行状态的及时更新。汇总报告与各项日志位于 `.artifacts/project-audit/`，任意检查失败会返回非零退出码。

## 无界面专项

运行 `npm run test:plugin-list:headless` 检查插件筛选、更新状态和六种界面语言。该命令只使用静音的 Chromium Headless Shell。详情见[贡献指南](https://github.com/InhamiRei/Codex-DragonGirl/blob/main/CONTRIBUTING.md)。
