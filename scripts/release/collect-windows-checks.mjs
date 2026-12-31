import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readReleaseVersion, verifyReleaseFile } from './release-payload.mjs';
import { windowsInputs, verifyWindowsGroups } from './windows-groups.mjs';

// 这里只读构建产物和报告，不需要 Electron 或测试桌面，所有结果必须来自同一条构建链。
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = path.join(root, 'output');
const manifest = JSON.parse(await fs.readFile(path.join(output, 'release-manifest-Windows-x64.json'), 'utf8'));
const inputs = windowsInputs(manifest);
if (inputs.version !== await readReleaseVersion(root)) throw Error('Windows 成品与源码版本不同');
for (const file of inputs.files) await verifyReleaseFile(output, file);
const folder = path.join(root, '.artifacts/windows-results');
const reports = [];
for (const name of await fs.readdir(folder)) {
  if (!/^verification-Windows-x64-[a-z]+\.json$/.test(name)) throw Error('未知验收文件 ' + name);
  reports.push(JSON.parse(await fs.readFile(path.join(folder, name), 'utf8')));
}
const result = verifyWindowsGroups(inputs, reports);
await fs.writeFile(path.join(output, 'verification-Windows-x64.json'), JSON.stringify(result, null, 2));
console.log('Windows 安装和便携版全部通过', result.checks.length, '项，构建产物', inputs.artifact);
