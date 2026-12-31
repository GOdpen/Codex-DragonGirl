import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { releaseFiles, releaseReadme } from '../../scripts/release/release-payload.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const homes = ['README_CN.md','README.md'];
// 同时覆盖 Markdown 与首页图文表格。只对仓库内目标做离线文件检查。
function targets(text) {
  return Array.from(text.matchAll(/\]\(([^)]+)\)|(?:src|href)="([^"]+)"/g), m => m[1] ?? m[2])
    .filter(link => !link.startsWith('https://') && !link.startsWith('#'));
}

// 无界面核对两个语言版本使用相同的署名，并保留待审、仅供参考的投稿。
test('双语首页图片、头像、投稿索引及迁移后的开发入口保持一致', async () => {
  let baseline;
  for (const name of homes) {
    const home = await fs.readFile(path.join(root,name),'utf8');
    const guide = 'docs/guide/credits' + (name === 'README.md' ? '.en' : '') + '.md';
    const credits = await fs.readFile(path.join(root,guide),'utf8');
    const authors = Array.from(home.matchAll(/alt="@([^"]+)"/g), m=>m[1]);
    assert.equal(new Set(authors).size, authors.length);
    assert.equal(authors[0], 'InhamiRei');
    assert.deepEqual(authors, Array.from(credits.matchAll(/^\| \[@([^\]]+)\]/gm), m=>m[1]));
    for (const author of authors) assert.ok(home.includes('href="https://github.com/' + author + '"'));
    const pulls = Array.from(credits.matchAll(/\[#(\d+)\]\([^)]*\/pull\/(\d+)\)/g), m=>[m[1],m[2]]);
    for (const [number, target] of pulls) assert.equal(number,target);
    assert.ok(pulls.some(([number])=>number === '52'));
    const ids = pulls.map(([number])=>number);
    assert.equal(new Set(ids).size, ids.length);
    if (baseline) assert.deepEqual({authors,ids},baseline);
    baseline = {authors,ids};
    assert.match(home, /api\.star-history\.com\/svg\?repos=inhamirei%2Fcodex-dragongirl/i);
    for (const link of targets(home)) await fs.access(path.join(root,link.split(/[?#]/)[0]));
  }
  assert.match(await fs.readFile(path.join(root,'CONTRIBUTING.md'),'utf8'),/\]\(docs\/guide\/development.md\)/);
});

// 只生成内存中的平台清单，不启动安装器、联网或读取用户配置。
test('三端打包清单包含完整独立指南，离线首页没有外部图片或找不到的本地链接', async () => {
  for (const extension of [null, '', '.exe']) {
    const files = new Set([...homes,...(await releaseFiles(root,extension)).map(f=>f.split(path.sep).join('/'))]);
    const guides = (await fs.readdir(path.join(root,'docs/guide'))).filter(f=>f.endsWith('.md')).map(f=>'docs/guide/'+f);
    // 工作动作说明及其静态截图也应能从离线首页逐级访问。
    for (const doc of [...homes,...guides,'docs/actions/guide.md','docs/actions/guide.en.md']) {
      assert.ok(files.has(doc),doc);
      const text = homes.includes(doc) ? await releaseReadme(root,doc) : await fs.readFile(path.join(root,doc),'utf8');
      if (homes.includes(doc)) {
        assert.doesNotMatch(text,/<img\b|!\[|assets\/readme/);
        assert.match(text,/docs\/guide\/install/);
        assert.match(text,/@[a-zA-Z]/);
      }
      for (const link of targets(text)) {
        const file = path.posix.join(path.posix.dirname(doc),link.split(/[?#]/)[0]);
        assert.ok(files.has(file) || Array.from(files).some(name=>name.startsWith(file+'/')),doc+' → '+link);
      }
    }
  }
});
