// Run after updating a featured screenshot. Keep full-size sources for the catalog.
import { readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import catalog from '../catalog/catalog.json' with { type: 'json' };
import { featuredIds, galleryPath } from './featured.mjs';

const asset = path => new URL('./public/' + path, import.meta.url);
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined });
try {
  const page = await browser.newPage();
  for (const id of featuredIds) {
    const { screenshot } = catalog.templates.find(template => template.id === id).presentation;
    const source = await readFile(asset(screenshot));
    const webp = await page.evaluate(async base64 => {
      const image = new Image();
      image.src = 'data:image/png;base64,' + base64;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = Math.min(image.naturalWidth, 1080);
      canvas.height = Math.round(canvas.width * image.naturalHeight / image.naturalWidth);
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/webp', 0.84).split(',')[1];
    }, source.toString('base64'));
    const bytes = Buffer.from(webp, 'base64');
    await writeFile(asset(galleryPath(id)), bytes);
    console.log(id, source.length, '->', bytes.length);
  }
} finally {
  await browser.close();
}
