// Photographs every card with the game's own characters: node scripts/portraits.mjs [id ...]
// Needs the dev server (npm run dev) and Chrome, or another Chromium named in CHROME. Writes public/cards/<id>.webp, transparent, 360 x 440.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const url = process.env.STUDIO ?? 'http://localhost:5173/dev/portraits.html', out = new URL('../public/cards/', import.meta.url);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }), args: ['--enable-gpu', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])] });
const page = await browser.newPage();
page.on('pageerror', (e) => { console.error(e); process.exitCode = 1; });
await page.goto(url); await page.waitForFunction(() => window.studio);
const ids = process.argv.slice(2).length ? process.argv.slice(2) : await page.evaluate(() => window.studio.ids);
let bytes = 0;
for (const id of ids) {
  const data = Buffer.from((await page.evaluate((i) => window.studio.shoot(i, 180, 220), id)).split(',')[1], 'base64');
  writeFileSync(new URL(`${id}.webp`, out), data); bytes += data.length;
}
await browser.close();
console.info(`${ids.length} portraits, ${Math.round(bytes / 1024)} kB`);
