// 普通 CI 标志、临时用户目录和自托管执行器都不能证明当前桌面无人使用。
// 专用测试机需显式标记。强制静默或无法识别的配置始终禁止桌面测试。
export function hasTestDesktop(env = process.env) {
  if (env.DRAGONGIRL_TEST_DESKTOP !== undefined) return env.DRAGONGIRL_TEST_DESKTOP === 'isolated';
  return env.GITHUB_ACTIONS === 'true' && env.RUNNER_ENVIRONMENT === 'github-hosted';
}

// 按平台和环境区分跳过原因。直接运行单个文件时，Node 也会报告每条未执行的用例。
export function desktopSkip(target, platform = process.platform, env = process.env) {
  if (target === 'darwin' && platform !== 'darwin') return '仅 macOS';
  if (target === 'win32' && platform !== 'win32') return '仅 Windows';
  if (!['darwin', 'win32'].includes(platform)) return '仅 macOS 和 Windows';
  return hasTestDesktop(env) ? false : '需要独立测试桌面';
}

// 主动请求桌面验收时应在创建窗口或写入测试产物前明确失败，防止误报成功。
export function requireTestDesktop(env = process.env) {
  if (!hasTestDesktop(env)) {
    throw new Error('需要独立测试桌面，已停止本次桌面验收。请在 GitHub 托管运行器或独立测试机运行。本机可用 npm run test:quiet。');
  }
}
