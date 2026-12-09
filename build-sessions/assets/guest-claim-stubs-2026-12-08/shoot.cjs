// Proof shots for the claim-stub tickets (PR #8874; drawing claim_stub_tickets_2026-12-08_fable.html).
// Run with the dev server on :3100:  node build-sessions/assets/guest-claim-stubs-2026-12-08/shoot.cjs
// Lab only: /dev/supplier-lab?s=scan-guest&stubs=… (sample stubs, nothing read or written).
// Dark is forced (html.dark after load), as in the other lab captures.
const { chromium } = require('playwright');
const path = require('path');
const OUT = path.join(__dirname, '/');
const BASE = 'http://localhost:3100/dev/supplier-lab?s=scan-guest&stubs=';
const HIDE = 'nextjs-portal{display:none!important}';
const LOOKS = ['all', 'book', 'me', 'used', 'unread'];

async function page(b, w, dark, look) {
  const p = await b.newPage({ viewport: { width: w, height: 900 }, deviceScaleFactor: 2 });
  await p.goto(BASE + look, { waitUntil: 'networkidle', timeout: 300000 });
  await p.addStyleTag({ content: HIDE });
  if (dark) await p.evaluate(() => document.documentElement.classList.add('dark'));
  await p.waitForTimeout(500);
  return p;
}
const sw = (p) => p.evaluate(() => document.documentElement.scrollWidth);

(async () => {
  const b = await chromium.launch();
  for (const w of [375, 320]) {
    for (const dark of [false, true]) {
      const mode = dark ? 'dark' : 'light';
      for (const look of LOOKS) {
        const p = await page(b, w, dark, look);
        await p.screenshot({ path: `${OUT}${w}-${mode}-${look}.jpg`, fullPage: true, quality: 82 });
        console.log(w, mode, look, 'scrollWidth', await sw(p));
        if (look === 'book') {
          // the pile, unfolded
          await p.locator('.st-pile > summary').first().click();
          await p.waitForTimeout(600);
          await p.locator('.st-pile').first().screenshot({ path: `${OUT}${w}-${mode}-pile-open.jpg`, quality: 82 });
          // a stub opened big: the Ready one
          await p.locator('[data-stub-open]').first().click();
          await p.waitForTimeout(900);
          await p.screenshot({ path: `${OUT}${w}-${mode}-opened.jpg`, quality: 82 });
          console.log(w, mode, 'opened · dialog', await p.locator('[role="dialog"]').count());
        }
        await p.close();
      }
      // the tear: before, then each booth scans once
      const t = await page(b, w, dark, 'tear');
      await t.screenshot({ path: `${OUT}${w}-${mode}-tear-before.jpg`, fullPage: true, quality: 82 });
      for (const btn of await t.locator('[data-lab-scan]').all()) await btn.click();
      await t.waitForTimeout(1200);
      await t.screenshot({ path: `${OUT}${w}-${mode}-tear-after.jpg`, fullPage: true, quality: 82 });
      await t.close();
    }
  }
  await b.close();
})();
