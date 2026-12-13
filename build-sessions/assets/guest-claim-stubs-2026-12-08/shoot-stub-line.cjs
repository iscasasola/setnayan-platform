// Proof shots for the supplier's one line on the stub (PR #8874; owner 2026-12-08 "add the supplier's one line under
// the service name"). Run with the dev server on :3100:
//   node build-sessions/assets/guest-claim-stubs-2026-12-08/shoot-stub-line.cjs
// Lab only, nothing read or written: /dev/supplier-lab?s=scan-guest&stubs=book (the prints stub carries a line, the
// coffee cart has none) and /dev/supplier-lab?s=services (the editor row: one service with a line, one without).
// Dark is forced (html.dark after load), as in the other lab captures.
const { chromium } = require('playwright');
const path = require('path');
const OUT = path.join(__dirname, '/');
const HIDE = 'nextjs-portal{display:none!important}';

async function open(b, w, dark, url) {
  const p = await b.newPage({ viewport: { width: w, height: 900 }, deviceScaleFactor: 2 });
  await p.goto(url, { waitUntil: 'networkidle', timeout: 300000 });
  await p.addStyleTag({ content: HIDE });
  await p.evaluate(() => document.fonts.ready);
  if (dark) await p.evaluate(() => document.documentElement.classList.add('dark'));
  await p.waitForTimeout(500);
  return p;
}
const cut = (p) => p.evaluate(() => [...document.querySelectorAll('[data-stub-line]')].filter((l) => l.scrollWidth > l.clientWidth).length);

(async () => {
  const b = await chromium.launch();
  for (const w of [320, 375]) {
    for (const dark of [false, true]) {
      const mode = dark ? 'dark' : 'light';
      const p = await open(b, w, dark, 'http://localhost:3100/dev/supplier-lab?s=scan-guest&stubs=book');
      await p.locator('[data-stub-key="prints"]').first().screenshot({ path: `${OUT}line-${w}-${mode}-stub-with-line.jpg`, quality: 85 });
      await p.locator('[data-stub-key="coffee"]').first().screenshot({ path: `${OUT}line-${w}-${mode}-stub-without-line.jpg`, quality: 85 });
      await p.screenshot({ path: `${OUT}line-${w}-${mode}-book.jpg`, fullPage: true, quality: 82 });
      console.log(w, mode, 'lines', await p.locator('[data-stub-line]').count(), 'cut', await cut(p), 'scrollWidth', await p.evaluate(() => document.documentElement.scrollWidth));
      await p.locator('[data-stub-key="prints"] [data-stub-open]').first().click();
      await p.waitForTimeout(900);
      await p.screenshot({ path: `${OUT}line-${w}-${mode}-opened.jpg`, quality: 85 });
      console.log(w, mode, 'opened · line in the tall stub', await p.locator('[data-stub-tall] [data-stub-line]').count());
      await p.close();

      const e = await open(b, w, dark, 'http://localhost:3100/dev/supplier-lab?s=services');
      const rows = e.locator('[data-shop-service-list] > li');
      const box = await rows.nth(0).boundingBox();
      const box2 = await rows.nth(1).boundingBox();
      await e.screenshot({ path: `${OUT}line-${w}-${mode}-editor.jpg`, quality: 85, clip: { x: 0, y: box.y, width: w, height: box2.y + box2.height - box.y } });
      // the empty one opened and typed into: the live counter
      await e.locator('[data-service-stub-line]').nth(1).locator('button').first().click();
      await e.waitForTimeout(400);
      await e.keyboard.type('Glazed, ube or choco');
      await e.waitForTimeout(300);
      const b2 = await rows.nth(1).boundingBox();
      await e.screenshot({ path: `${OUT}line-${w}-${mode}-editor-typing.jpg`, quality: 85, clip: { x: 0, y: b2.y, width: w, height: b2.height } });
      console.log(w, mode, 'editor fields', await e.locator('[data-service-stub-line]').count());
      await e.close();
    }
  }
  await b.close();
})();
