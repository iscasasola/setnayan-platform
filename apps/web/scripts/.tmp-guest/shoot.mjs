import { chromium } from '@playwright/test';
import { readdirSync } from 'node:fs';
const dir = process.argv[2]; const only = process.argv[3] || '';
const b = await chromium.launch({ executablePath: process.env.CHROME });
for (const f of readdirSync(dir).filter((f) => f.endsWith('.html') && f.includes(only))) {
  for (const w of [390, 1280]) {
    const ctx = await b.newContext({ viewport: { width: w, height: w === 390 ? 844 : 900 }, deviceScaleFactor: w === 390 ? 2 : 1, hasTouch: w === 390, isMobile: w === 390, colorScheme: f.includes('-dark') ? 'dark' : 'light' });
    const p = await ctx.newPage();
    await p.goto('file://' + dir + '/' + f); await p.waitForTimeout(400);
    // the page is drawn without its scripts: un-hide the first page group so the shot shows what a guest sees
    await p.evaluate(() => { document.querySelectorAll('[data-hub-page="home"][hidden]').forEach((e) => e.removeAttribute('hidden')); document.querySelectorAll('[data-pahina-chapters] > *').forEach((e) => e.classList.add('pahina-in')); });
    await p.waitForTimeout(900); await p.screenshot({ path: `${dir}/${f.replace('.html', '')}-${w}.png`, fullPage: true });
    await ctx.close();
  }
}
await b.close();
