const { chromium } = require('playwright');
const label = process.argv[2] || 'before';
const fs = require('fs'); const OUT = __dirname + '/shots'; fs.mkdirSync(OUT, { recursive: true });
const B = 'http://127.0.0.1:39301';
(async () => {
  const browser = await chromium.launch();
  const res = {};
  for (const vp of [{ n: '390', w: 390, h: 844, touch: true }, { n: '1280', w: 1280, h: 800, touch: false }]) {
    const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, hasTouch: vp.touch, isMobile: vp.touch, deviceScaleFactor: 1 });
    const page = await ctx.newPage(); await page.addInitScript(() => { const add = () => { const st = document.createElement('style'); st.textContent = '[data-panel-body] [data-bottom-dock]{display:none!important}'; document.head.appendChild(st); }; if (document.head) add(); else document.addEventListener('DOMContentLoaded', add); });
    const errs = []; page.on('pageerror', (e) => errs.push(String(e).slice(0, 200))); page.on('console', (m) => m.type() === 'error' && errs.push(m.text().slice(0, 200)));
    const press = async (sel) => { const l = page.locator(sel).first(); await l.scrollIntoViewIfNeeded(); if (vp.touch) await l.tap(); else await l.click(); await page.waitForTimeout(1300); };
    const state = async () => page.evaluate(() => {
      const rise = [...document.querySelectorAll('[data-rise-screen^="supplier-panel"]')].pop();
      const sheet = document.querySelector('[data-sheet-panel]');
      const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) }; };
      const x = rise?.querySelector('[data-rise-close] button') || document.querySelector('[data-sheet-close]');
      const title = rise?.querySelector('[data-rise-title] b')?.textContent || document.querySelector('[data-sheet-named] h2')?.textContent || null;
      return { url: location.pathname + location.search, kind: rise ? 'rise' : sheet ? 'sheet' : 'none', frame: r(rise || sheet), vp: { w: innerWidth, h: innerHeight }, title, exit: r(x), exitName: x?.getAttribute('aria-label') || x?.textContent || null, len: history.length, overflowX: document.documentElement.scrollWidth > innerWidth };
    });
    const out = [];
    for (const t of ['business', 'promote', 'toolkit', 'badges']) {
      await page.goto(B + '/vendor-dashboard/shop'); await page.waitForTimeout(900);
      await page.evaluate(() => window.scrollTo(0, 0));
      if (t === 'business') await page.screenshot({ path: `${OUT}/${label}-${vp.n}-0-shop.png` });
      await press(`[data-shop-tool="${t}"]`);
      const a = await state(); await page.screenshot({ path: `${OUT}/${label}-${vp.n}-${t}.png` });
      let inner = null, innerBack = null;
      if (t === 'toolkit') {
        const link = page.locator('[data-rise-screen] a[href*="/shop/store/"], [data-sheet-panel] a[href*="/shop/store/"]').first();
        const href = await link.getAttribute('href');
        await link.scrollIntoViewIfNeeded(); if (vp.touch) await link.tap(); else await link.click(); await page.waitForTimeout(1300);
        inner = { href, ...(await state()) }; await page.screenshot({ path: `${OUT}/${label}-${vp.n}-toolkit-inner.png` });
        // exit from the inner level
        await press('[data-rise-screen^="supplier-panel"] [data-rise-close] button, [data-sheet-close]'); await page.waitForTimeout(900);
        innerBack = await state(); await page.screenshot({ path: `${OUT}/${label}-${vp.n}-toolkit-inner-exit.png` });
      }
      let b = null;
      if ((await state()).kind !== 'none') { await press('[data-rise-screen^="supplier-panel"] [data-rise-close] button, [data-sheet-close]'); await page.waitForTimeout(900); b = await state(); }
      out.push({ t, open: a, inner, innerBack, afterExit: b });
    }
    // deep link: the tab's address with ?panel= loaded on its own, then exit
    await page.goto(B + '/vendor-dashboard/shop?panel=shop%2Fstore'); await page.waitForTimeout(1200);
    const d1 = await state(); await press('[data-rise-screen^="supplier-panel"] [data-rise-close] button, [data-sheet-close]'); await page.waitForTimeout(900); const d2 = await state();
    // phone/browser Back closes
    await page.goto(B + '/vendor-dashboard/shop'); await page.waitForTimeout(800); await press('[data-shop-tool="toolkit"]'); const k1 = await state(); await page.goBack(); await page.waitForTimeout(1500); const k2 = await state();
    // Esc (mouse)
    res[vp.n] = { tiles: out, deep: { open: d1, afterExit: d2 }, back: { open: k1, after: k2 }, errs, nav: await page.evaluate(() => window.__nav) };
    await ctx.close();
  }
  fs.writeFileSync(`${OUT}/${label}.json`, JSON.stringify(res, null, 1));
  for (const [n, r] of Object.entries(res)) {
    console.log('==', n, 'errs', r.errs.length, r.errs.slice(0, 3));
    for (const o of r.tiles) console.log(o.t, '| open', o.open.kind, JSON.stringify(o.open.frame), o.open.title, 'exit', JSON.stringify(o.open.exit), o.open.exitName, '| inner', o.inner && [o.inner.kind, o.inner.title, o.inner.url], '| innerExit', o.innerBack && [o.innerBack.kind, o.innerBack.url], '| after', o.afterExit && [o.afterExit.kind, o.afterExit.url], 'ovf', o.open.overflowX);
    console.log('deep', r.deep.open.kind, r.deep.open.url, '->', r.deep.afterExit.kind, r.deep.afterExit.url, '| back', r.back.open.kind, '->', r.back.after.kind, r.back.after.url);
  }
  await browser.close();
})();
