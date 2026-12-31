import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { roster } from '../../plugins/room/view/life/roster.js';

// 在离线无头内核中直接渲染模型头像。仅在模型更新时重建，预览列表无需同时实例化九个骨架。
if (process.env.PWDEBUG) throw Error('仅支持静音无头渲染');
const dir = fileURLToPath(new URL('../../plugins/room/view/', import.meta.url));
const browser = await chromium.launch({
  headless: true,
  args: ['--mute-audio', '--disable-audio-output', '--disable-notifications'],
});
try {
  const page = await browser.newPage({ offline: true, serviceWorkers: 'block' });
  const origin = 'https://portraits.invalid/';
  // 只读本地角色模块和已随小屋打包的渲染引擎。
  await page.route('**/*', async (route) => {
    const url = route.request().url();
    if (url === origin)
      return route.fulfill({ body: '<canvas width="216" height="216"></canvas>', contentType: 'text/html' });
    const file = url.slice(origin.length);
    if (
      !url.startsWith(origin) ||
      !['vendor/three.module.min.js', ...roster.map((p) => 'actors/' + p.id + '.js')].includes(file)
    )
      return route.abort();
    return route.fulfill({ body: await fs.readFile(path.join(dir, file)), contentType: 'text/javascript' });
  });
  await page.goto(origin);
  // 用同一相机按物理高度取景，保留头饰、眉眼和服装领口。
  const results = await page.evaluate(
    async (ids) => {
      const T = await import('./vendor/three.module.min.js');
      const canvas = document.querySelector('canvas');
      const renderer = new T.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
        preserveDrawingBuffer: true,
      });
      const scene = new T.Scene(),
        camera = new T.OrthographicCamera(-0.437, 0.437, 0.437, -0.437, 0.1, 9);
      camera.position.set(0.31, 1.05, 4);
      camera.lookAt(0, 0.899, 0);
      const images = [];
      for (const id of ids) {
        const kit = await import('./actors/' + id + '.js');
        const actor = kit.createActor(T, { detail: 0.63, height: 1.25 });
        actor.play('Idle', 0.31);
        scene.add(actor.object);
        renderer.render(scene, camera);
        images.push(canvas.toDataURL('image/webp', 0.94).split(',')[1]);
        actor.dispose();
      }
      renderer.dispose();
      return images;
    },
    roster.map((p) => p.id),
  );
  await fs.mkdir(path.join(dir, 'portraits'), { recursive: true });
  for (const [i, src] of results.entries()) {
    const bytes = Buffer.from(src, 'base64');
    if (bytes.toString('ascii', 8, 12) !== 'WEBP' || bytes.length < 1000) throw Error(roster[i].id);
    await fs.writeFile(path.join(dir, 'portraits', roster[i].id + '.webp'), bytes);
    console.log(roster[i].id, bytes.length);
  }
} finally {
  await browser.close();
}
