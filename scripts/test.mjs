import fs from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { hasTestDesktop, requireTestDesktop } from './test-environment.mjs';

const cwd = fileURLToPath(new URL('../', import.meta.url));
const args = process.argv.slice(2);
// 静默命令在托管机上同样有效。要求原生测试的作业缺少隔离环境时直接失败。
const env = { ...process.env };
if (args[0] === '--no-desktop') {
  args.shift();
  env.DRAGONGIRL_TEST_DESKTOP = 'off';
} else if (args[0] === '--require-desktop') {
  args.shift();
  requireTestDesktop(env);
}

// 所有环境使用相同的清单，原生用例自己报告跳过原因，不再按文件名删减测试。
const cases = (await Array.fromAsync(fs.glob('tests/**/*.test.js', { cwd }))).sort();
if (!cases.length) throw Error('未找到测试文件，请检查 tests 目录。');
if (!hasTestDesktop(env)) console.log('本机静默检查。真实窗口、原生启动助手和系统注册用例列为跳过。');
console.log('运行测试文件数：' + cases.length);
const result = spawnSync(process.execPath, ['--test', ...args, ...cases], { cwd, env, stdio: 'inherit', windowsHide: true });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
