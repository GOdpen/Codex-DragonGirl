import assert from 'node:assert/strict';
import { EYE_ARTWORK } from '../../src/shared/gaze.js';

// 蛋包饭保持原画尺寸，悬空的瓶子随酱线依次画过爱心左半边、底尖和右半边。
export async function verifyOmuriceRender(page, still = false) {
  const face = page.locator('#dragon-expression');
  // 采样笑脸，再按盘面位置和颜色分别核对爱心、直落酱流和大瓶。
  const frame = () => face.evaluate((canvas, artwork) => {
    const character = document.getElementById('character');
    const bounds = canvas.getBoundingClientRect();
    const { width, height } = canvas;
    // 从独立画布读取像素，避免反复读回时改变正在显示的画布的渲染路径。
    const context = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true });
    context.drawImage(canvas, 0, 0);
    context.drawImage(document.getElementById('dragon-prop'),0,0,width,height);
    // 采样点按原画坐标换算，覆盖桌宠缩放和不同屏幕像素比。
    const sample = (x, y) => context.getImageData(Math.round(x * width / artwork.width),
      Math.round(y * height / artwork.height), 1, 1).data;
    const fitted = !!document.getElementById('portrait').whiteBlinkShape;
    // 白衣的两侧眯眼各取上下笔画的中部，避开缩小时只有半个像素的笔尖。
    const marks = fitted ? [[487, 708], [487, 760], [833, 725], [833, 777]] : [[548, 742], [765, 760]];
    const eyes = marks.every(([x, y]) => {
      const [r, g, b] = sample(x, y);
      return r < 65 && g < 65 && b < 90;
    });
    // 下半张脸仍是原本的肤色，双颊仅叠加浅淡的粉红。
    const [skinR, skinG, skinB] = sample(668, 888);
    const cheeks = [[438, 822], [818, 855]].every(([x, y]) => {
      const [r, g, b] = sample(x, y);
      return g >= 195 && r - g >= 17 && r - g < 55 && b >= 192;
    });
    const smiling = eyes && cheeks;
    const mouthless = skinR >= 236 && skinG >= 222 && skinB >= 205;
    const x = Math.round(width * .32), y = Math.round(height * .59);
    const sampleWidth = Math.round(width * .68) - x;
    const pixels = context.getImageData(x, y, sampleWidth, height - y).data;
    let left = 0, right = 0, tip = 0, bottlePixels = 0, bottleSum = 0, sauceTop = 1;
    const streamStart = Math.ceil(height * .79), streamEnd = Math.ceil(height * .837);
    const streamRows = Array.from({ length: streamEnd - streamStart }, () => ({ left: width, right: -1 }));
    for (let index = 0; index < pixels.length; index += 4) {
      const r = pixels[index], g = pixels[index + 1], b = pixels[index + 2];
      const pixelX = x + (index / 4) % sampleWidth, pixelY = y + Math.floor(index / 4 / sampleWidth);
      const col = pixelX / width, row = pixelY / height;
      if (row < .92 && r > 168 && g < 119 && b >= 77 && b <= 136 && b > g + 6 && r > g * 1.6) {
        bottlePixels += 1;
        bottleSum += col;
      }
      // 窄酱流在普通像素密度下会与底色混合，按红色优势识别，再检查连续行的宽度和列位置。
      if (pixelY >= streamStart && pixelY < streamEnd && r > 140 && r - Math.max(g, b) > 48) {
        const span = streamRows[pixelY - streamStart];
        span.left = Math.min(span.left, pixelX);
        span.right = Math.max(span.right, pixelX);
      }
      if (row < .79 || r < 150 || r <= g * 1.8 || b >= 66) continue;
      sauceTop = Math.min(sauceTop, row);
      if (col < .47) left += 1;
      if (col > .53) right += 1;
      if (col > .482 && col < .518 && row > .912 && row < .937) tip += 1;
    }
    const fixed = Math.abs(bounds.top - character.offsetTop) < 1
      && Math.abs(bounds.height - character.clientHeight) < 1
      && height === Math.round(character.clientHeight * devicePixelRatio);
    const bottle = bottlePixels > 12 ? bottleSum / bottlePixels : null;
    const largeBottle = bottlePixels > width * height * .002;
    const maxStreamSpan = Math.ceil(width * .013);
    const minStreamRows = Math.max(3, Math.round(height * .018));
    let verticalFlow = false, run = 0, previousCenter = 0;
    for (const { left, right } of streamRows) {
      if (right < left || right - left > maxStreamSpan) {
        run = 0;
        continue;
      }
      const center = (left + right) / 2;
      run = run > 0 && Math.abs(center - previousCenter) <= 1 ? run + 1 : 1;
      previousCenter = center;
      if (run >= minStreamRows) verticalFlow = true;
    }
    // 原门槛来自 60% 尺寸的高分屏画面，按画布面积换算后在各像素密度上检查同一覆盖比例。
    const areaScale = width * height / (312 * 278);
    return { fixed, smiling, mouthless, hasLeft: left > 20 * areaScale, hasRight: right > 20 * areaScale,
      emptyRight: right === 0, hasTip: tip > 10 * areaScale, verticalFlow, bottle, largeBottle, sauceTop };
  }, EYE_ARTWORK);
  // 虚拟桌面可能在两次取样之间跳过整段酱流。逐步推进浏览器时钟，保持原动画、颜色和位置断言。
  async function sampleUntil(check, message, duration) {
    for (let elapsed = 0; elapsed < duration; elapsed += 50) {
      await page.clock.fastForward(50);
      if (await check()) return;
    }
    throw new Error(message);
  }
  // 关闭动画时盘面直接显示完成态。等眼睑淡入后分别核对完整爱心、双颊和无口原画。
  if (still) {
    await page.clock.runFor(350);
    const result = await frame();
    assert.ok(result.smiling && result.mouthless && result.hasLeft && result.hasRight && result.hasTip &&
      result.bottle === null && result.sauceTop < .853, '静态蛋包饭显示不完整：' + JSON.stringify(result));
    return;
  }
  let leftBottle;
  await sampleUntil(async () => {
    const { smiling, hasLeft, emptyRight, verticalFlow, bottle, largeBottle } = await frame();
    if (hasLeft) assert.equal(smiling, true, '画爱心时没有显示眯眼笑脸');
    if (!hasLeft || !emptyRight || !verticalFlow || !largeBottle || bottle === null || bottle >= .48) return false;
    leftBottle = bottle;
    return true;
  }, '悬空的酱瓶没有把可见的酱流挤到爱心左半边', 1400);
  await sampleUntil(async () => {
    const { fixed, smiling, hasLeft, hasRight, hasTip, bottle } = await frame();
    assert.equal(fixed, true, '蛋包饭改变了人物的底部位置或画布高度');
    assert.equal(smiling, true, '画爱心时丢失了眯眼笑脸');
    return hasLeft && hasRight && hasTip && bottle !== null && bottle > leftBottle + .045;
  }, '悬空的酱瓶没有沿爱心底尖画到右半边', 2300);
  await sampleUntil(async () => {
    const { smiling, mouthless, hasLeft, hasRight, hasTip, bottle, sauceTop } = await frame();
    return smiling && mouthless && hasLeft && hasRight && hasTip && bottle === null && sauceTop < .853;
  }, '收瓶后蛋皮中上部没有显示完整爱心', 1700);
}
