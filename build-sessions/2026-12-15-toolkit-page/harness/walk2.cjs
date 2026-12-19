const { chromium } = require('playwright');
const fs = require('fs'); const OUT = __dirname + '/shots'; const B = 'http://127.0.0.1:39301';
process.on('uncaughtException', (e) => { console.log(globalThis.__log?.join('\n')); console.log(String(e).slice(0,200)); process.exit(1); });
(async () => {
  const browser = await chromium.launch(); const log = []; globalThis.__log = log;
  for (const vp of [{ n: '390', w: 390, h: 844, touch: true }, { n: '1280', w: 1280, h: 800, touch: false }]) {
    const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, hasTouch: vp.touch, isMobile: vp.touch });
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(String(e).slice(0, 300)));
    await page.addInitScript(() => { const add = () => { const st = document.createElement('style'); st.textContent = '[data-panel-body] [data-bottom-dock]{display:none!important}'; document.head.appendChild(st); }; if (document.head) add(); else document.addEventListener('DOMContentLoaded', add); });
    const tapL = async (l) => { await l.scrollIntoViewIfNeeded(); if (vp.touch) await l.tap(); else await l.click(); await page.waitForTimeout(1400); };
    const st = async (step) => { const s = await page.evaluate(() => { const rise = [...document.querySelectorAll('[data-rise-screen^="supplier-panel"]')].pop(); const x = rise?.querySelector('[data-rise-close] button'); const b = x?.getBoundingClientRect(); return { url: location.pathname + location.search, rise: rise?.getAttribute('data-rise-screen') || null, n: document.querySelectorAll('[data-rise-screen^="supplier-panel"]').length, title: rise?.querySelector('[data-rise-title] b')?.textContent, line: rise?.querySelector('[data-rise-title] small')?.textContent, exit: x?.getAttribute('aria-label'), at: b && [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)], pinH1: !!rise && [...rise.querySelectorAll('[data-tool-pin] h1')].length, emptyPinLine: !!rise && [...rise.querySelectorAll('[data-tool-pin] > div:first-child')].some((d) => d.getBoundingClientRect().height > 0 && !d.children.length), scrollY: window.scrollY, ovf: document.documentElement.scrollWidth > innerWidth }; }); log.push(`${vp.n} | ${step} | ${JSON.stringify(s)}`); return s; };
    const exit = () => page.locator('[data-rise-screen^="supplier-panel"] [data-rise-close] button').last();
    // A · Shop (scrolled) → Toolkit → shelf → widget page → ‹ → ‹ → ✕
    await page.goto(B + '/vendor-dashboard/shop'); await page.waitForTimeout(900);
    await page.evaluate(() => window.scrollTo(0, 180)); await page.waitForTimeout(200);
    const y0 = await page.evaluate(() => window.scrollY);
    await tapL(page.locator('[data-shop-tool="toolkit"]')); await st('Toolkit open');
    await tapL(page.locator('[data-rise-screen] a[href*="/shop/store/"]').first()); await st('shelf');
    const item = page.locator('[data-rise-screen] a[href^="/vendor-dashboard/shop/store/"]').filter({ hasText: /Scanner|Song|Cake/ }).first();
    log.push(`${vp.n} | item href ${await item.getAttribute('href')}`);
    await tapL(item); await st('widget page'); await page.screenshot({ path: `${OUT}/after-${vp.n}-toolkit-widget.png` });
    await tapL(exit()); await st('‹ from widget page');
    await tapL(exit()); await st('‹ from shelf');
    await tapL(exit()); await page.waitForTimeout(800); const end = await st('✕ from Toolkit'); log.push(`${vp.n} | Shop scroll before ${y0} after ${end.scrollY}`);
    // B · phone/browser Back steps the same way
    await tapL(page.locator('[data-shop-tool="toolkit"]')); await tapL(page.locator('[data-rise-screen] a[href*="/shop/store/"]').first()); await st('B shelf');
    await page.goBack(); await page.waitForTimeout(1400); await st('B Back → Toolkit'); await page.goBack(); await page.waitForTimeout(1600); await st('B Back → Shop');
    // C · Esc on the first screen (keyboard)
    await tapL(page.locator('[data-shop-tool="badges"]')); await st('C Badges open'); await page.keyboard.press('Escape'); await page.waitForTimeout(1600); await st('C Esc');
    // D · a widget page loaded on its own (?panel=), ‹ lands on the tab
    await page.goto(B + '/vendor-dashboard/shop?panel=' + encodeURIComponent('shop/store/tools/scanner')); await page.waitForTimeout(1300); await st('D widget page loaded on its own');
    await tapL(exit()); await page.waitForTimeout(900); await st('D ‹');
    // E · each page on its OWN address (hard load): the whole page, its own ‹ and title
    for (const p of ['business', 'promote', 'store', 'badges']) { await page.goto(B + '/vendor-dashboard/shop/' + p); await page.waitForTimeout(900); const o = await page.evaluate(() => ({ h1: document.querySelector('[data-tool-pin] h1')?.textContent, back: !!document.querySelector('[data-tool-pin] a, [data-tool-pin] button'), rise: document.querySelectorAll('[data-rise-screen]').length })); log.push(`${vp.n} | E own address ${p} | ${JSON.stringify(o)}`); if (p === 'store') await page.screenshot({ path: `${OUT}/after-${vp.n}-toolkit-own-address.png` }); }
    log.push(`${vp.n} | page errors ${errs.length} ${errs.slice(0, 2).join(' || ')}`);
    await ctx.close();
  }
  fs.writeFileSync(OUT + '/walk2.txt', log.join('\n')); console.log(log.join('\n')); await browser.close();
})();
