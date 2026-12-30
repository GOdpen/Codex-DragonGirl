import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { readPluginZip } from '../../src/core/plugin-package.js';
import { ART_STYLES } from '../../src/shared/art-styles.js';
import { packOutfit } from '../../src/shared/character-packs.js';

// 本脚本只允许静音无头内核。读取导出的 ZIP，不运行桌面宿主、音效、鼠标或键盘操作。
if (process.env.PWDEBUG) throw Error('请关闭调试界面后在 Headless Shell 运行');
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = path.join(root, 'output/character-plugins');
const origin = 'https://dragon.invalid/';
const sources = new Map();
const packages = [];
const poses = ['idle', 'blink', 'happy', 'sad'];

// 所有资源从实际可导入的归档解码。两个角色用独立的地址空间，避免文件同名互相覆盖。
for (const folder of ['dafeiyu', 'jiqimao']) {
  const file = path.join(root, 'plugins', folder, 'package/manifest.json');
  const { version } = JSON.parse(await fs.readFile(file));
  const pkg = await readPluginZip(path.join(output, 'dragongirl.' + folder + '-' + version + '.zip'));
  const { id, character, name } = pkg.manifest;
  assert.equal(id, 'dragongirl.' + folder);
  for (const asset of pkg.assets) sources.set(id + '/' + asset, pkg.files.get(asset));
  const styles = ART_STYLES.map(style => {
    const { portrait } = packOutfit(character, { style });
    const label = character.slots.style.choices.find(item => item.id === style).name['zh-CN'];
    // 与主进程一样，渲染器只收到当前包下的内部资源名。
    const images = Object.fromEntries(poses.map(key => [key, id + '/' + portrait[key]]));
    const gaze = { ...portrait.gaze, pupils: id + '/' + portrait.gaze.pupils };
    return { style, label, portrait: { ...images, gaze } };
  });
  packages.push({ folder, name: name['zh-CN'], styles });
}

// 独立内存页面使用项目的画布和表情控制器。没有请求会发到外网。
const renderer = await fs.readFile(path.join(root, 'src/renderer/pack-portrait.js'));
const browser = await chromium.launch({ headless: true,
  args: ['--mute-audio', '--disable-audio-output', '--disable-notifications'] });
try {
  const page = await browser.newPage({ viewport: { width: 1662, height: 1500 }, serviceWorkers: 'block' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  // 将内部协议映射到本次无头页面的内存文件表，未知资源一律阻断。
  await page.route('**/*', route => {
    const url = route.request().url();
    if (url === origin) return route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><body></body>' });
    if (url === origin + 'pack-portrait.js') return route.fulfill({ contentType: 'text/javascript', body: renderer });
    const bytes = url.startsWith(origin) && sources.get(url.slice(origin.length));
    if (!bytes) return route.abort();
    return route.fulfill({ contentType: 'image/webp', body: bytes });
  });
  await page.goto(origin);
  const report = await page.evaluate(async ({ origin, packages, assets, poses }) => {
    const { packPortrait, PackMotion } = await import('./pack-portrait.js');
    // 无头页面没有 Electron 的自定义协议，代理图片地址，保留原生解码与画布行为。
    const native = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
    Object.defineProperty(HTMLImageElement.prototype, 'src', {
      ...native,
      // 只替换应用内图片协议，不改写插件文件名。
      set(value) { native.set.call(this, value.replace('dragon://app/', origin)); },
    });
    // 连图标都逐张解码，损坏文件不能通过表情控制器的待机回退蒙混过关。
    for (const name of assets) {
      const bitmap = await createImageBitmap(await (await fetch(name)).blob());
      bitmap.close();
    }
    // 比较两次绘制，记录变化范围与明显像素差。头饰、衣领及外轮廓应持续稳定。
    function difference(a, b, width, height) {
      let changed = 0, outside = 0, alpha = 0;
      for (let p = 0; p < a.length; p += 4) {
        if (a[p + 3] !== b[p + 3]) alpha++;
        const x = (p / 4 % width) / width, y = Math.floor(p / 4 / width) / height;
        if (Math.max(Math.abs(a[p] - b[p]), Math.abs(a[p + 1] - b[p + 1]), Math.abs(a[p + 2] - b[p + 2])) < 12) continue;
        changed++;
        if (x < .18 || x > .8 || y < .37 || y > .8) outside++;
      }
      return { changed, outside, alpha };
    }
    // 在两枚虹膜的独立区域采样，镜像之前固定为屏幕左粉右金。排除高光和腮红。
    function eyeColors(data, width, height) {
      let pink = 0, gold = 0;
      for (let y = Math.floor(height * .54); y < height * .665; y++) {
        for (let x = Math.floor(width * .31); x < width * .68; x++) {
          const i = 4 * (y * width + x), r = data[i], g = data[i + 1], b = data[i + 2];
          if (x < width * .43 && r - g > 48 && r - b > 22 && b - g > 12) pink++;
          if (x > width * .55 && r - b > 62 && g - b > 28 && r > g) gold++;
        }
      }
      return { pink, gold };
    }
    const report = [];
    for (const role of packages) {
      const section = document.createElement('section');
      const heading = document.createElement('h2');
      heading.textContent = role.name;
      section.append(heading);
      document.body.append(section);
      for (const label of ['画风', '待机', '眨眼', '完成', '失败']) {
        const header = document.createElement('strong');
        header.textContent = label;
        section.append(header);
      }
      for (const { style, label, portrait } of role.styles) {
        const name = document.createElement('span');
        name.textContent = label;
        section.append(name);
        const canvas = await packPortrait({ portrait, layers: [] });
        const { width, height } = canvas;
        // 像素断言始终读取原生分辨率，避免缩图时的插值掩盖表情、视线或轮廓变化。
        const ctx = canvas.getContext('2d');
        const read = () => ctx.getImageData(0, 0, width, height).data;
        // 对照图单独高质量采样，避免卡纸和珐琅边缘出现锯齿。
        function snapshot() {
          const copy = document.createElement('canvas');
          copy.width = copy.height = 154;
          const thumb = copy.getContext('2d');
          thumb.imageSmoothingQuality = 'high';
          thumb.drawImage(canvas, 0, 0, copy.width, copy.height);
          section.append(copy);
          return read();
        }
        const idle = snapshot();
        const motion = new PackMotion();
        // 快照阶段只由脚本切换表情，随机眨眼和任务时序留给单元测试。
        motion.configure(canvas, { appearance: { pack: { portrait }, settings: { blinkEnabled: false } } }, false);
        // 捕获正在解码的精确帧，避免用延时猜测完成或失败表情是否已经绘制。
        const change = canvas.changePose;
        let ready;
        canvas.changePose = file => (ready = change(file));
        const row = { folder: role.folder, style, colors: { idle: eyeColors(idle, width, height) } };
        for (const pose of poses.slice(1)) {
          if (pose === 'blink') canvas.changePose(portrait.blink);
          else motion.play(pose);
          await ready;
          const pixels = snapshot();
          row[pose] = difference(idle, pixels, width, height);
          if (pose !== 'blink') row.colors[pose] = eyeColors(pixels, width, height);
        }
        motion.reset();
        // 极限视线输入只进入离屏画布，不操作系统指针。
        canvas.look({ x: -2, y: -2 });
        const left = read();
        canvas.look({ x: 3, y: 3 });
        row.gaze = difference(left, read(), width, height);
        canvas.look({ x: .5, y: .5 });
        row.restored = difference(idle, read(), width, height);
        report.push(row);
      }
    }
    return report;
  }, { origin, packages, assets: [...sources.keys()], poses });

  // 导出两组真实渲染的对照图。只有静态预览使用这里的排版，角色包不包含页面脚本。
  await page.addStyleTag({ content: `
    * { box-sizing:border-box }
    body { margin:0; background:#f0eff8; color:#282a45; font:18px "PingFang SC",sans-serif;
      display:flex; gap:22px; padding:26px; width:1662px; height:max-content }
    section { flex:1; overflow:hidden; background:#fff; border-radius:24px;
      display:grid; grid-template-columns:122px repeat(4,1fr); align-items:center; padding:0 12px 14px }
    h2 { grid-column:1/-1; margin:0; padding:23px 16px 15px; font-size:32px; letter-spacing:1px; color:#334c8f }
    section+section h2 { color:#714495 }
    strong,span { text-align:center; font-weight:560; color:#4e526f }
    strong { padding:12px 0; background:#f3f6fe }
    section+section strong { background:#f8f2fd }
    span { font-size:17px }
    canvas { padding:12px 4px 0; width:100%; border-bottom:1px solid #e9e9f2 }
  ` });
  await page.locator('body').screenshot({ path: path.join(output, 'character-styles.png'), animations: 'disabled' });
  // 截取同一批待机画布，给窄屏预览提供每个角色一行的六画风版本。
  await page.evaluate(() => {
    for (const panel of document.querySelectorAll('section')) {
      panel.querySelectorAll('strong').forEach(header => header.remove());
      panel.querySelectorAll('canvas').forEach((canvas, i) => {
        if (i % 4 !== 0) canvas.remove();
      });
    }
  });
  await page.addStyleTag({ content: `
    body { width:1060px; flex-direction:column; gap:16px; padding:20px }
    section { display:grid; grid-template-columns:repeat(6,162px); padding:0 24px 20px }
    h2 { padding:18px 5px 0; font-size:26px }
    canvas { grid-row:2; padding-top:0; border:0 }
    span { grid-row:3; padding-top:10px }
  ` });
  await page.locator('body').screenshot({ path: path.join(output, 'character-preview.png'), animations: 'disabled' });
  assert.deepEqual(errors, []);
  for (const row of report) {
    const key = row.folder + ' ' + row.style;
    console.log(key, JSON.stringify(row));
    // 表情必须有可见变化，并且不能让脸外轮廓发生跳动。
    for (const kind of ['blink', 'happy', 'sad', 'gaze']) {
      assert.ok(row[kind].changed > 500, key + ' ' + kind);
      assert.equal(row[kind].outside, 0, key + ' 脸外像素变化');
      assert.equal(row[kind].alpha, 0, key + ' 轮廓变化');
    }
    assert.equal(row.restored.changed, 0, key + ' 未还原待机');
    if (row.folder === 'jiqimao') for (const [pose, color] of Object.entries(row.colors))
      assert.ok(color.pink > 300 && color.gold > 300, key + ' ' + pose + ' 缺少粉金异瞳');
  }
  console.log('静音无头验收通过', report.length, '套画风', sources.size, '张资源');
} finally {
  await browser.close();
}
