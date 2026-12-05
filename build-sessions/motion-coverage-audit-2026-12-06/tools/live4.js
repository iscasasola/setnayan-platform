const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  await p.goto('https://setnayan.com/features', { waitUntil: 'networkidle' }); await p.waitForTimeout(1000);
  const btn = p.locator('[data-persona-pick] button, button[aria-haspopup="listbox"]').first();
  await btn.tap(); await p.waitForTimeout(700);
  await p.screenshot({ path: 'shots/features-pickmenu-open-light.png' });
  await p.goto('https://setnayan.com/articles', { waitUntil: 'networkidle' }); await p.waitForTimeout(1000);
  await p.locator('button[aria-haspopup="listbox"]').first().tap(); await p.waitForTimeout(700);
  await p.screenshot({ path: 'shots/articles-linkpickmenu-open-light.png' });
  console.log(p.url());
  await b.close();
})();
