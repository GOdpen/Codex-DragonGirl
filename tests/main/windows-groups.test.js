import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { test } from 'node:test';
import { windowsCases, windowsGroups, windowsInputs, verifyWindowsGroups } from '../../scripts/release/windows-groups.mjs';

// 只用内存中的元数据测试分组，不启动应用或安装器，不改变测试环境标志。
function sample() {
  const version = '1.2.3';
  const files = ['.zip', '-Setup.exe'].map((ext, index) => ({
    name: 'Codex-DragonGirl-' + version + '-Windows-x64' + ext, bytes: 2048, sha256: String(index).repeat(64),
  }));
  const inputs = windowsInputs({ version, files, platform: 'Windows', architecture: 'x64' },
    { sha: 'a'.repeat(40), run: '11', artifact: '22' });
  const reports = Object.entries(windowsGroups).map(([group, cases]) => ({
    group, inputs: structuredClone(inputs), passed: true,
    results: cases.map(args => ({ name: args.join(' '), passed: true, signal: null, code: 0, timedOut: false, milliseconds: 300 })),
  }));
  return { inputs, reports };
}

// 便携包独立入口保持完整清单，安装场景必须单独指定。
test('便携包覆盖所有旧用例，分组与工作流一致且不重复', async () => {
  const portable = windowsCases().map(entry => entry.join(' '));
  assert.equal(portable.length, 32);
  assert.equal(new Set(portable).size, portable.length);
  assert.deepEqual(windowsCases('install'), [['windows-update-install-smoke.mjs']]);
  assert.ok(!portable.some(name => name.includes('update-install')));
  for (const invalid of ['constructor', 'unknown', '', '__proto__']) assert.throws(() => windowsCases(invalid));
  const workflow = await fs.readFile(new URL('../../.github/workflows/windows.yml', import.meta.url), 'utf8');
  assert.deepEqual(workflow.match(/group: \[([^\]]+)\]/)[1].split(', '), Object.keys(windowsGroups));
  for (const entry of Object.values(windowsGroups).flat()) {
    assert.match(entry[0], /^[a-z0-9-]+\.mjs$/);
    await fs.access(new URL('../../scripts/smoke/' + entry[0], import.meta.url));
  }
});

// 汇总时拒绝缺项、重项、超时和不同提交、不同归档的报告，不能只相信总状态布尔值。
test('Windows 汇总在同一对成品的所有检查通过后才放行', () => {
  const { inputs, reports } = sample();
  const result = verifyWindowsGroups(inputs, reports);
  assert.equal(result.passed, true);
  assert.equal(result.checks.length, windowsCases().length + 1);
  for (const change of [
    groups => groups.pop(),
    groups => groups.push(groups[0]),
    groups => { groups[0].group = 'other'; },
    groups => { groups[0].passed = false; },
    groups => { groups[0].inputs.sha = 'b'.repeat(40); },
    groups => { groups[1].inputs.run = '99'; },
    groups => { groups[1].inputs.artifact = '100'; },
    groups => { groups[1].inputs.files[1].sha256 = 'c'.repeat(64); },
    groups => { groups[1].inputs.files[0].bytes += 10; },
    groups => { groups[1].results.pop(); },
    groups => { groups[2].results[0].name = groups[2].results[1].name; },
    groups => { groups[0].results[0].timedOut = true; },
    groups => { groups[0].results[0].code = 1; },
    groups => { groups[0].results[0].signal = 'SIGKILL'; },
    groups => { groups[0].results[0].passed = false; },
    groups => { delete groups[0].results[0].milliseconds; },
  ]) {
    const copy = structuredClone(reports);
    change(copy);
    assert.throws(() => verifyWindowsGroups(inputs, copy));
  }
});

// 两个格式都要有有效的构建标识和完整文件摘要，缺少输入就不能执行分组核验。
test('Windows 成品清单缺少任一身份或格式都会失败', () => {
  const { inputs } = sample();
  const manifest = { ...inputs, platform: 'Windows', architecture: 'x64' };
  for (const field of ['run', 'sha', 'artifact']) assert.throws(() => windowsInputs(manifest, { ...inputs, [field]: '' }));
  for (const files of [[inputs.files[0]], [inputs.files[1], inputs.files[1]], [inputs.files[0], { ...inputs.files[1], sha256: 'bad' }]])
    assert.throws(() => windowsInputs({ ...manifest, files }, inputs));
});

// 无界面核对手动补验与自动矩阵，确保任意非法目标都不会落到另一台运行器。
test('候选自动运行完整桌面矩阵，手动补验不能扩大到其他分组或运行器', async () => {
  const { desktopPlan } = await import('../../scripts/desktop-plan.mjs');
  const full = desktopPlan();
  assert.equal(full.length, 9);
  assert.ok(full.every(entry => entry.cases === ''));
  const text = await fs.readFile(new URL('../../.github/workflows/desktop-tests.yml', import.meta.url), 'utf8');
  for (const { runner, group } of full) {
    const target = runner + '/' + group;
    assert.ok(text.split(/\r?\n/).some(line => line.trim() === '- ' + target));
    assert.deepEqual(desktopPlan(target), [{ runner, group, cases: '' }]);
  }
  assert.deepEqual(desktopPlan('macos-15/core', 'app  position follow'),
    [{ runner: 'macos-15', group: 'core', cases: 'app position follow' }]);
  for (const [target, cases] of [['all', 'app'], ['macos-15/plugins'], ['self-hosted/core'], ['macos-15/core', '--help'],
    ['windows-2022/core', 'syntax syntax'], ['windows-2022/core', '   ']]) assert.throws(() => desktopPlan(target, cases));
});
