// Live pop-up / K3 probe + dark cookie + features orphan detail. Opens only menus, sheets and ⓘ (aria-haspopup /
// aria-expanded / dialog openers). Never submits, saves or pays.
const { chromium } = require('playwright');
const fs = require('fs');
const [OUT, SHOTS] = process.argv.slice(2);
const BASE = 'https://setnayan.com';
const PAGES = ['/', '/explore', '/pricing', '/for-suppliers', '/for-coordinators', '/features', '/articles', '/papic', '/about'];

const listOpeners = () => {
  const vis = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.top >= 0 && r.top < 800; };
  const bad = /sign|log ?in|submit|pay|buy|send|save|delete|remove|book|apply|create|start|join|subscribe|continue|get started/i;
  return Array.from(document.querySelectorAll('button[aria-haspopup], button[aria-expanded="false"], [role=button][aria-haspopup], button[aria-controls]'))
    .filter((el) => vis(el) && el.type !== 'submit' && !el.closest('form[action]') && !bad.test(el.textContent + ' ' + (el.getAttribute('aria-label') || '')))
    .slice(0, 6).map((el, i) => { el.setAttribute('data-probe-opener', String(i)); return `${i}: ${(el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 50)}`; });
};
const state = () => {
  const layers = Array.from(document.querySelectorAll('[role=dialog],[role=menu],[role=listbox],[aria-modal=true],dialog[open],[data-sheet-panel]')).filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; });
  const scrims = Array.from(document.querySelectorAll('[data-overlay-backdrop], .sn-popup-dark, .sn-side-panel-scrim')).filter((e) => e.getBoundingClientRect().width > 0);
  const sc = scrims[0] ? getComputedStyle(scrims[0]) : null;
  const main = document.querySelector('main');
  const b = document.body;
  return {
    layers: layers.map((l) => `${l.tagName.toLowerCase()}[${l.getAttribute('role') || ''}] ${(l.getAttribute('aria-label') || '').slice(0, 30)}`),
    layerAnims: layers.flatMap((l) => l.getAnimations({ subtree: true }).map((a) => `${a.animationName || a.transitionProperty || 'waapi'} ${Math.round(a.effect.getTiming().duration)}ms ${a.effect.getTiming().easing || ''}`)).slice(0, 6),
    scrim: sc ? { bg: sc.backgroundColor, blur: sc.backdropFilter || sc.webkitBackdropFilter, opacity: sc.opacity } : null,
    bodyPos: getComputedStyle(b).position, bodyOverflow: getComputedStyle(b).overflow,
    mainInert: main ? (main.inert || !!main.closest('[inert]')) : null,
    anyInert: !!document.querySelector('[inert]'),
    dark: document.documentElement.classList.contains('dark'),
  };
};

(async () => {
  const browser = await chromium.launch();
  const out = {};
  for (const scheme of ['light', 'dark']) {
    const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
    if (scheme === 'dark') await ctx.addCookies([{ name: 'sn-theme', value: 'dark', domain: 'setnayan.com', path: '/' }]);
    const page = await ctx.newPage();
    for (const p of PAGES) {
      const key = `${p}|${scheme}`;
      out[key] = { openers: [], tests: [] };
      try {
        await page.goto(BASE + p, { waitUntil: 'networkidle', timeout: 45000 });
        await page.waitForTimeout(1200);
        out[key].dark = await page.evaluate(() => document.documentElement.classList.contains('dark'));
        if (scheme === 'dark') await page.screenshot({ path: `${SHOTS}/${p.replace(/\//g, '_') || '_home'}-dark-cookie.png` });
        const openers = await page.evaluate(listOpeners);
        out[key].openers = openers;
        for (let i = 0; i < Math.min(openers.length, 4); i++) {
          await page.goto(BASE + p, { waitUntil: 'networkidle', timeout: 45000 });
          await page.waitForTimeout(800);
          await page.evaluate(listOpeners);
          const sel = `[data-probe-opener="${i}"]`;
          if (!(await page.$(sel))) continue;
          const t = { opener: openers[i] };
          const before = await page.evaluate(state);
          await page.tap(sel).catch(() => page.click(sel));
          await page.waitForTimeout(60);
          t.mid = await page.evaluate(state);
          await page.waitForTimeout(600);
          t.open = await page.evaluate(state);
          if (t.open.layers.length <= before.layers.length) { t.result = 'no layer opened (inline expand or nav)'; out[key].tests.push(t); continue; }
          if (i === 0) await page.screenshot({ path: `${SHOTS}/${p.replace(/\//g, '_') || '_home'}-${scheme}-popup.png` });
          // scroll-through test
          const y0 = await page.evaluate(() => scrollY);
          await page.mouse.wheel(0, 400); await page.waitForTimeout(250);
          t.scrollMoved = (await page.evaluate(() => scrollY)) !== y0;
          // tap outside (top-left corner)
          await page.touchscreen.tap(8, 8); await page.waitForTimeout(700);
          t.afterOutside = (await page.evaluate(state)).layers.length;
          if (t.afterOutside > before.layers.length) {
            await page.keyboard.press('Escape'); await page.waitForTimeout(700);
            t.afterEscape = (await page.evaluate(state)).layers.length;
          } else {
            await page.tap(sel).catch(() => {}); await page.waitForTimeout(600);
            if ((await page.evaluate(state)).layers.length > before.layers.length) {
              await page.keyboard.press('Escape'); await page.waitForTimeout(700);
              t.afterEscape = (await page.evaluate(state)).layers.length;
            }
          }
          t.base = before.layers.length;
          out[key].tests.push(t);
        }
        if (p === '/features' && scheme === 'light') {
          out.featuresOrphan = await page.evaluate(() => Array.from(document.querySelectorAll('div')).filter((e) => getComputedStyle(e).cursor === 'pointer' && !e.closest('button,a,[role=button],summary,label')).slice(0, 3).map((e) => e.outerHTML.slice(0, 300)));
        }
        console.log(key, 'dark=', out[key].dark, 'openers', openers.length, out[key].tests.map((x) => x.result || `L${x.open.layers.length} scrim=${!!x.open.scrim} inert=${x.open.mainInert} lockpos=${x.open.bodyPos} scroll=${x.scrollMoved} out=${x.afterOutside} esc=${x.afterEscape}`).join(' ; '));
      } catch (e) { out[key].error = String(e).slice(0, 200); console.log(key, 'ERR', String(e).slice(0, 100)); }
    }
    await ctx.close();
  }
  fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
  await browser.close();
})();
