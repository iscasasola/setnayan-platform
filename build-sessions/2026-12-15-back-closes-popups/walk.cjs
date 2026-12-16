// 🔙 Back closes the pop-up at 390 touch: open → Back closes it and stays; nested → Back closes only the top.
const { chromium } = require('playwright');
const fs = require('fs');
const js = fs.readFileSync(process.argv[2] || require('path').join(__dirname, 'out/lab.js'), 'utf8');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.route('**/*', r => {
    const u = r.request().url();
    if (u.endsWith('/lab.js')) return r.fulfill({ contentType: 'text/javascript', body: js });
    if (u.endsWith('/start')) return r.fulfill({ contentType: 'text/html', body: '<p id="start">start</p>' });
    return r.fulfill({ contentType: 'text/html', body: '<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>body>:not(#root):not(script),dialog{position:fixed;inset:0}</style></head><body><div id="root"></div><script src="/lab.js"></script></body></html>' });
  });
  const results = [];
  const rec = (name, ok, extra = '') => { results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${extra}`); };
  const fresh = async () => { await p.goto('http://lab.test/start'); await p.goto('http://lab.test/lab'); await p.waitForSelector('#open-confirm'); };
  const back = async () => { try { await p.evaluate(() => history.back()); } catch {} await p.waitForTimeout(500); };
  const onLab = async () => (await p.$('#open-confirm')) !== null && /\/lab(\?|$)/.test(p.url());
  const vis = async (sel) => p.url().endsWith('/start') ? false : p.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; if (e.tagName === 'DIALOG') return e.open; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; }, sel);
  const tap = async (sel) => { try { await p.tap(sel, { timeout: 2000 }); } catch { await p.$eval(sel, (e) => e.click()); } await p.waitForTimeout(450); };

  // 1 · ConfirmDialog: Back closes it, stays on page
  await fresh(); await tap('#open-confirm');
  const c1 = await vis('[data-confirm-box]'); await back();
  rec('confirm: Back closes it and stays on the page', c1 && !(await vis('[data-confirm-box]')) && (await onLab()) && (p.url().endsWith('/start') ? 'left' : await p.textContent('#said')) === 'no');
  // 2 · Cancel leaves no stray entry: next Back leaves the page
  await fresh(); await tap('#open-confirm'); await p.tap('[data-confirm-box] button:has-text("Cancel")'); await p.waitForTimeout(500);
  const closed2 = !(await vis('[data-confirm-box]'));
  await back();
  rec('confirm: Cancel then Back leaves the page (no stray entry)', closed2 && p.url().endsWith('/start'), p.url());
  // 3 · Confirm answers after the step back
  await fresh(); await tap('#open-confirm'); await p.tap('[data-confirm-box] button:has-text("Remove")'); await p.waitForTimeout(500);
  const said3 = await p.textContent('#said'); await back();
  rec('confirm: Remove answers yes, then Back leaves the page', said3 === 'yes' && p.url().endsWith('/start'), said3);
  // 4 · DateSheet
  await fresh(); await tap('#open-date');
  const d4 = (p.url().endsWith('/start') ? 0 : await p.$$eval('[role="dialog"]', (n) => n.length)); await back();
  rec('date sheet: Back closes it and stays on the page', d4 > 0 && ((p.url().endsWith('/start') ? 0 : await p.$$eval('[role="dialog"]', (n) => n.length))) === 0 && (await onLab()), `dialogs before=${d4}`);
  // 5 · SidePanel
  await fresh(); await tap('#open-side');
  const s5 = await vis('#side-body'); await back(); await p.waitForTimeout(400);
  rec('side panel: Back closes it and stays on the page', s5 && !(await vis('#side-body')) && (await onLab()));
  // 6 · Nested: confirm inside a Sheet
  await fresh(); await tap('#open-sheet'); await tap('#in-confirm');
  const n6 = (await vis('#sh')) && ((p.url().endsWith('/start') ? false : await p.$$eval('dialog[data-confirm-box]', (d) => d.some((x) => x.open))));
  await back();
  const afterOne = { confirm: (p.url().endsWith('/start') ? false : await p.$$eval('dialog[data-confirm-box]', (d) => d.some((x) => x.open))), sheet: await vis('#sh'), lab: await onLab() };
  await back();
  const afterTwo = { sheet: await vis('#sh'), lab: await onLab() };
  await back();
  rec('nested confirm in sheet: Back closes only the confirm, then the sheet, then leaves', n6 && !afterOne.confirm && afterOne.sheet && afterOne.lab && !afterTwo.sheet && afterTwo.lab && p.url().endsWith('/start'), JSON.stringify({ afterOne, afterTwo, url: p.url() }));
  // 7 · Nested: date sheet inside a Sheet
  await fresh(); await tap('#open-sheet'); await tap('#in-date');
  const n7 = (p.url().endsWith('/start') ? 0 : await p.$$eval('[role="dialog"]', (n) => n.length));
  await back();
  const a7 = { dialogs: (p.url().endsWith('/start') ? 0 : await p.$$eval('[role="dialog"]', (n) => n.length)), sheet: await vis('#sh'), lab: await onLab() };
  rec('nested date in sheet: Back closes only the date sheet', n7 >= 2 && a7.sheet && a7.lab && a7.dialogs < n7, JSON.stringify({ n7, a7 }));
  // 8–10 · 16 Dec 2026 — a Sheet opened far down a scrolled page keeps the page's place however it is closed.
  // (✕ steps back while the body is still locked at scrollY 0; the hook must leave the place to the lock.)
  for (const how of ['✕', 'the caller', 'Back']) {
    await fresh(); await p.evaluate(() => window.scrollTo(0, 1200)); await p.waitForTimeout(150);
    const held = await p.evaluate(() => Math.round(window.scrollY));
    await p.$eval('#open-sheet-low', (e) => e.click()); await p.waitForTimeout(600);
    if (how === '✕') await p.evaluate(() => [...document.querySelectorAll('[role="dialog"] button')].find((b) => /close/i.test(b.getAttribute('aria-label') || '')).click());
    else if (how === 'the caller') await p.$eval('#sheet-done', (e) => e.click());
    else await p.evaluate(() => history.back());
    await p.waitForTimeout(900);
    const now = await p.evaluate(() => Math.round(window.scrollY));
    rec(`sheet on a scrolled page, closed by ${how}: the page stays where it was`, held > 500 && Math.abs(now - held) <= 1 && (await onLab()), `held=${held} now=${now}`);
  }
  // 11 · A pop-up that opens BY ITSELF (no tap: the ticket, the door pass): its ✕ leaves no stray entry.
  await p.goto('http://lab.test/start'); await p.goto('http://lab.test/lab?auto=1'); await p.waitForSelector('#open-confirm'); await p.waitForTimeout(500);
  const auto = await vis('[data-confirm-box]');
  await p.tap('[data-confirm-box] button:has-text("Cancel")'); await p.waitForTimeout(500);
  const autoClosed = !(await vis('[data-confirm-box]')) && p.url().includes('/lab');
  await back();
  rec('a pop-up that opened by itself: Cancel closes it, then Back leaves the page', auto && autoClosed && p.url().endsWith('/start'), p.url());
  await p.screenshot({ path: require('path').join(__dirname, 'nested-date-after-back-390.png') });
  console.log(results.join('\n'));
  if (errs.length) console.log('page errors:', errs.slice(0, 5));
  await b.close();
})();
