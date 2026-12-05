const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.goto('https://setnayan.com/', { waitUntil: 'networkidle' }); await page.waitForTimeout(1000);
  const fixedBefore = await page.evaluate(() => Array.from(document.querySelectorAll('*')).filter(e => getComputedStyle(e).position === 'fixed' && e.getBoundingClientRect().width > 0).length);
  const menu = page.locator('button[aria-label="Menu"], button:has-text("Menu")').first();
  console.log('menu attrs', await menu.evaluate(e => e.outerHTML.slice(0, 250)));
  await menu.tap(); await page.waitForTimeout(120);
  const mid = await page.evaluate(() => document.getAnimations().map(a => `${a.animationName || a.transitionProperty || 'waapi'} ${Math.round(a.effect.getTiming().duration)} ${a.effect.getTiming().easing}`).slice(0, 8));
  await page.waitForTimeout(700);
  const st = await page.evaluate(() => {
    const fx = Array.from(document.querySelectorAll('*')).filter(e => getComputedStyle(e).position === 'fixed' && e.getBoundingClientRect().width > 300);
    const sc = document.querySelector('[data-overlay-backdrop], .sn-popup-dark, .sn-side-panel-scrim');
    return { fixedBig: fx.map(e => e.tagName + '.' + String(e.className).slice(0, 60) + ' role=' + e.getAttribute('role') + ' z=' + getComputedStyle(e).zIndex).slice(0, 6), scrim: sc ? [getComputedStyle(sc).backgroundColor, getComputedStyle(sc).backdropFilter] : null, bodyPos: getComputedStyle(document.body).position, inert: !!document.querySelector('main[inert], [inert] main, body[inert] , #__next[inert]') || !!document.querySelector('[inert]') };
  });
  console.log('after Menu', JSON.stringify({ mid, st }));
  await page.screenshot({ path: 'shots/home-menu-open-light.png' });
  await page.keyboard.press('Escape'); await page.waitForTimeout(600);
  console.log('after Esc bodyPos', await page.evaluate(() => getComputedStyle(document.body).position), await page.evaluate(() => !!document.querySelector('.sn-popup-dark,[data-overlay-backdrop]')));
  // pricing: what is the first opener?
  await page.goto('https://setnayan.com/pricing', { waitUntil: 'networkidle' }); await page.waitForTimeout(1000);
  console.log('pricing openers', await page.evaluate(() => Array.from(document.querySelectorAll('button[aria-haspopup], button[aria-expanded]')).slice(0, 6).map(e => e.outerHTML.slice(0, 160))));
  const info = page.locator('button[aria-haspopup="dialog"]').first();
  if (await info.count()) {
    await info.scrollIntoViewIfNeeded(); await info.tap({ force: true }).catch(e => console.log('tap err', String(e).slice(0, 80))); await page.waitForTimeout(700);
    console.log('pricing info open', await page.evaluate(() => { const sc = document.querySelector('[data-overlay-backdrop], .sn-popup-dark'); return { dlg: Array.from(document.querySelectorAll('[role=dialog],[aria-modal]')).map(e => e.getAttribute('aria-label')), scrim: sc ? [getComputedStyle(sc).backgroundColor, getComputedStyle(sc).backdropFilter] : null, bodyPos: getComputedStyle(document.body).position, anyInert: !!document.querySelector('[inert]') }; }));
    await page.screenshot({ path: 'shots/pricing-info-open-light.png' });
    await page.touchscreen.tap(10, 10); await page.waitForTimeout(600);
    console.log('pricing after outside', await page.evaluate(() => document.querySelectorAll('[role=dialog],[aria-modal=true]').length));
  }
  // loading: delay RSC navigations and look at what shows
  await page.goto('https://setnayan.com/', { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
  await page.route(/_rsc=/, async (r) => { await new Promise(s => setTimeout(s, 2500)); r.continue(); });
  for (const href of ['/explore', '/pricing', '/articles']) {
    await page.goto('https://setnayan.com/', { waitUntil: 'networkidle' }).catch(() => {});
    const ok = await page.evaluate((h) => { const a = Array.from(document.querySelectorAll('a[href]')).find(x => new URL(x.href).pathname === h); if (!a) return false; a.click(); return true; }, href);
    if (!ok) { console.log('no link to', href); continue; }
    await page.waitForTimeout(600);
    const s = await page.evaluate(() => ({ path: location.pathname, sk: document.querySelectorAll('[data-sk], .sk, [class*="skeleton"], [aria-busy="true"]').length, progress: !!document.querySelector('[data-nav-progress], .nav-progress, [role=progressbar]'), anims: document.getAnimations().filter(a=>a.playState==='running').map(a => a.animationName || a.transitionProperty || 'waapi').slice(0, 6) }));
    console.log('loading', href, JSON.stringify(s));
    await page.screenshot({ path: `shots/loading-${href.slice(1)}-600ms.png` });
  }
  await b.close();
})();
