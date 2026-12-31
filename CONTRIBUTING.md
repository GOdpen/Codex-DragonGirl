# 参与 Codex 龙娘开发

开发需要 Node.js 24 或更高版本。先阅读[项目架构](docs/architecture/README.md)和[构建说明](docs/guide/development.md)。社区插件作者可以直接使用[插件开发指南](docs/plugins/README.md)，离线导出的模板不需要安装开发依赖。

## 开发与检查

### 工作桌面上的检查

本机默认不启动桌面验收。首次检查前用 `node scripts/tools/fetch-reference-audio.mjs --offline` 从仓库内的固定 Git 对象准备音效缓存。日常运行 `npm run check` 和 `npm run test:quiet`。普通终端里的 `npm test` 同样保持静默。测试报告会列出未执行的原生用例，平台不适用和需要独立测试桌面是两种不同的原因。

插件列表用 `npm run test:plugin-list:headless` 验证。它使用内置签名目录、内存中的演示账户和示例角色，检查六种语言、来源与类型筛选、更新提示和窄屏。设置 `DG_GALLERY_SHOTS` 后会额外保存测试截图。

消消乐页面可另跑 `npm run test:match3:headless`。首次使用可用 `npx playwright install --only-shell chromium` 安装无头运行时。该测试读取当前源码生成的插件文件，以静音的内存棋局检查布局、重玩、冰封换位限制、碎冰、补位和音效调度。它无法验证 Electron 窗口层级、宿主通信或真实扬声器。无头启动失败时禁止改用有界面模式。

[工作与待机动作](docs/actions/guide.md)可运行 `npm run test:status:headless`。追加 `-- --styles` 检查内置龙娘六种画风、六款发型和十套服装的组合。仅使用上述静音的 Chromium Headless Shell。设置 `DRAGONGIRL_STATUS_SCREENSHOTS` 为输出目录可保存预览。测试仅在内存中模拟任务和表单，不验证原生窗口。

### 独立桌面上的验收

GitHub 托管运行器可执行桌面测试。独立测试机的管理员可在专用测试会话中设置 `DRAGONGIRL_TEST_DESKTOP=isolated`。不要在日常工作机设置该值。普通 CI 标志和临时用户目录都不足以隔离输入焦点。`npm run test:quiet` 在任何环境均保持静默。

- `npm run test:isolated` 运行全部适用于当前平台的单元测试。直接执行桌面专项或 `npm run verify:project` 时，若没有独立桌面，命令会在启动前失败。macOS 只核对已构建的归档可用 `npm run verify:package -- --archives-only`。
- PR 和 `main` 推送会触发各平台日常工作流。`codex/release-v*` 候选分支会并行运行「三端桌面专项验收」和「三端发布包」。专项工作流合入默认分支后，也可在 Actions 手动选择已推送的分支。运行记录和报告对应所选提交，不包含工作区未推送的改动。
- macOS 输入栏实际捕获需在已获录屏权限的独立 Mac 运行 `npm run test:composer`。Windows 工作流覆盖模拟宿主切换和原生采样，特定 Windows 11 版本的虚拟桌面延迟仍需在相应系统测量。

### 修改代码

1. 在独立分支修改，保留已有的 npm 入口。方法和重要逻辑写中文注释。界面文案同步维护 [locales](locales) 下的六个语言文件。
2. 安装依赖后运行 `npm run check`，检查语法、版本、官方注册表与示例。单个插件可用 `npm run check:plugin -- examples/plugins/focus` 或传入 ZIP 路径。
3. 从 [tests](tests) 选择对应业务目录增加 `*.test.js`。共用夹具放到 `tests/fixtures`。macOS 与 Windows 原生单测使用 [desktopSkip](scripts/test-environment.mjs) 按平台与环境报告跳过原因。
4. 交互改动增加 [桌面验收](scripts/smoke)。会启动应用或操作系统桌面的脚本先导入 `../require-test-desktop.mjs`。使用独立的临时账号与数据目录，清理测试窗口和临时文件。
5. 原生构建脚本在 [scripts/build](scripts/build)，打包和成品核对在 [scripts/release](scripts/release)，开发工具在 [scripts/tools](scripts/tools)。macOS 和 Windows 需要先运行 `npm run build:native`。保持脚本入口与工作流、启动器、文档一致。

## 验证旧版兼容

三端工作流会检出固定的 v1.10.5 基准源码。若要在本机复现，在具备该标签的仓库根目录执行以下命令。使用空的基准目录。

```sh
mkdir -p .artifacts/refactor/v1.10.5
git archive v1.10.5 src assets/plugins package.json locales examples/plugins | tar -x -C .artifacts/refactor/v1.10.5
npm run test:upgrade
```

旧版先生成隔离的设置、账本、打卡、棋局和保留数据的社区包，新版再连续两次启动核对。这个检查与安装器覆盖升级、桌面交互各自独立。

## 提交与验收

说明影响范围、复现步骤、兼容策略和实际测试结果。不要提交用户资料、日志、数据库、验收报告或构建目录。正式发布前逐个核对安装包的 SHA-256，GitHub Release 附件只保留安装包（含便携版）。报告保存在本地或 Actions 产物中。
