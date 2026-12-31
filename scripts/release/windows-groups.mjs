import assert from 'node:assert/strict';

// 每台独立桌面只运行一组，组内保持串行。安装升级仅在明确选择后由一次性 Windows 托管机执行。
export const windowsGroups = {
  install: [['windows-update-install-smoke.mjs']],
  core: [
    ['windows-smoke.mjs'], ['update-smoke.mjs'], ['startup-smoke.mjs'], ['position-smoke.mjs'],
    ['bubble-smoke.mjs'], ['follow-smoke.mjs'], ['bubble-refresh-smoke.mjs'],
    ['app-smoke.mjs', '--reset-tooltip-only'], ['app-smoke.mjs', '--reset-tracker-only'],
    ['app-smoke.mjs', '--api-sources-only'], ['account-activity-smoke.mjs', '--ledger-only'],
  ],
  interaction: [
    ['facing-smoke.mjs'], ['menu-smoke.mjs'], ['eyes-smoke.mjs'], ['blink-smoke.mjs'],
    ['expression-smoke.mjs'], ['sad-smoke.mjs'], ['account-tests-smoke.mjs'], ['performance-smoke.mjs'],
    ['theme-smoke.mjs'], ['audio-library-smoke.mjs'],
  ],
  characters: [
    ['character-smoke.mjs'], ['maro-frame-audit.mjs'], ['maro-interaction-smoke.mjs'], ['maro-gaze-audit.mjs'],
    ['portrait-interaction-smoke.mjs', 'kokkoro'], ['portrait-interaction-smoke.mjs', 'kanna'],
  ],
  // 换装逐帧检查独占桌面，配置迁移可与三个插件场景在另一台机器上串行完成。
  plugins: [
    ['official-channel-smoke.mjs'], ['character-pack-smoke.mjs'], ['plugins-smoke.mjs'],
    ['dragon-config-smoke.mjs', 'configuration'],
  ],
  outfits: [['dragon-config-smoke.mjs', 'outfits']],
};

// 不带参数时继续执行全部便携包用例，绝不隐式安装。错误分组和空参数不得退回全量。
export function windowsCases(group) {
  if (group === undefined) return Object.entries(windowsGroups).filter(([name]) => name !== 'install').flatMap(([, cases]) => cases);
  if (!Object.hasOwn(windowsGroups, group)) throw Error('未知 Windows 验收分组 ' + group);
  return windowsGroups[group];
}

// 绑定提交、运行、构建产物及两个文件的完整摘要。重试只要沿用同一次构建就能复用成功组。
export function windowsInputs(manifest, context = {
  sha: process.env.GITHUB_SHA, run: process.env.GITHUB_RUN_ID, artifact: process.env.DG_WINDOWS_ARTIFACT,
}) {
  const { version, platform, architecture, files } = manifest;
  assert.equal(platform, 'Windows');
  assert.equal(architecture, 'x64');
  assert.equal(files.length, 2);
  for (const suffix of ['.zip', '-Setup.exe']) {
    const entry = files.find(file => file.name === 'Codex-DragonGirl-' + version + '-Windows-x64' + suffix);
    assert.ok(entry && Number.isSafeInteger(entry.bytes) && entry.bytes > 0 && /^[a-f0-9]{64}$/.test(entry.sha256));
  }
  const { sha, run, artifact } = context;
  assert.match(sha ?? '', /^[a-f0-9]{40}$/);
  for (const id of [run, artifact]) assert.match(id ?? '', /^[1-9]\d*$/);
  return { version, sha, run, artifact, files };
}

// 汇总逐项检查输入、顺序和退出状态，缺组、重名、不同构建以及过期结果一律不能签收。
export function verifyWindowsGroups(inputs, reports) {
  const groups = Object.keys(windowsGroups);
  assert.deepEqual(reports.map(report => report.group).sort(), [...groups].sort());
  const checks = [];
  for (const report of reports) {
    assert.deepEqual(report.inputs, inputs);
    assert.equal(report.passed, true);
    const expected = windowsCases(report.group).map(args => args.join(' '));
    assert.deepEqual(report.results.map(test => test.name), expected);
    for (const test of report.results) {
      assert.equal(test.passed, true);
      assert.equal(test.code, 0);
      assert.equal(test.signal, null);
      assert.equal(test.timedOut, false);
      assert.ok(Number.isFinite(test.milliseconds) && test.milliseconds >= 0);
      checks.push(test.name);
    }
  }
  assert.equal(new Set(checks).size, checks.length);
  return { passed: true, version: inputs.version, inputs, checks, reports };
}
