# 候选版打包与补验

推送 `codex/release-v*` 后由 [三端发布包](../../.github/workflows/release.yml) 统一调度，桌面验收与签名目录校验同时开始。三个系统用同一份经过校验的目录构建。桌面组和三端成品全部通过后才汇总六个文件。流程只生成 Actions 产物。

## 分工

- Windows 2022、macOS 15 与 Ubuntu 24.04 各自的桌面核心组覆盖语法、单元和同一份 1.10.5 样本的升级。Windows 的源码插件更新由插件组检查。Linux 的两种分辨率、两代 macOS 和正式签名目录下的 Windows 输入栏测试都保留。
- 单平台工作流自行承担基础检查。联合构建由 `shared_checks` 表示已有桌面验收依赖，`shared_plugins` 只表示复用公开的签名目录。
- Windows 编译一次，交付一个中间归档 `Windows-input`。安装升级单独验收，便携包的核心、交互、角色、插件和换装五组分别使用独立桌面。每组先核对两种包的摘要、原生文件和应用源码，再按顺序执行。每个用例单独写日志。
- [汇总校验](../../scripts/release/windows-groups.mjs) 要求六组报告对应同一提交、运行、归档编号和两个文件的摘要。汇总作业重新核对文件，缺项、重复或失败均会阻止生成 `Windows-x64`。

## 失败后如何补验

1. 在同一运行中定位失败的平台和分组，先看对应的 `verification.json` 和单项日志。明确的临时故障只定向重试一次。输入未变时，重试失败的 Windows 成品组可复用原始归档。
2. 单独检查源码时，可从 [三端桌面专项验收](../../.github/workflows/desktop-tests.yml) 选择提交所在分支和目标组。比如选 `macos-15/core`，在用例栏填写 `app position follow`。留空运行整组。只输入本组支持的名称，混用分组、重复名称或空白字符串会失败。
3. 补验报告记录选择范围。只有测试或流程变更时，先比对应用、构建输入及环境，逐项关联原失败和新证据。成品发生变化后必须核对受影响的系统和全部下游检查。未通过或未执行的作业不能计作成功。

工作流调用方式可查阅 [GitHub 可复用工作流说明](https://docs.github.com/en/actions/how-tos/reuse-automations/reuse-workflows)。归档编号和隐藏目录选项见 [上传操作](https://github.com/actions/upload-artifact/blob/v4/README.md)，按名称合并报告见 [下载操作](https://github.com/actions/download-artifact/blob/v4/README.md)。
