const h = require('./h.cjs');
const log = (...a) => console.log(...a);
const SERP = '?more=4&serpseats=20&serpkeep=3,4,5,9&locked=';
async function hub(p, tid) { return p.evaluate((tid) => { const e = document.querySelector(`button[data-pick="table:${tid}"]`) || document.querySelector(`svg[data-pick="table:${tid}"]`); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, tid); }
async function toast(p) { await p.waitForTimeout(450); return p.evaluate(() => { const t = document.querySelector('[data-peek-toast="seat-plan"]'); return t ? `${t.innerText.replace(/\s+/g, ' ').trim()} [${t.getAttribute('data-tone') || 'ok'}]` : null; }); }
const rows = async (p) => (await p.locator('[data-seat-look-table] [data-seat-open-drop]').evaluateAll((a) => a.map((li) => `${li.dataset.seatOpenDrop}:${li.querySelector('.truncate')?.textContent ?? '-'}`))).join(' ');
async function openSheet(p, tid) { const q = await hub(p, tid); await h.tap(p, q.x, q.y); await p.waitForTimeout(900); return p.locator('[data-seat-look-table]'); }
async function center(p, sel) { const l = p.locator(sel).first(); await l.scrollIntoViewIfNeeded(); const b = await l.boundingBox(); return { x: b.x + Math.min(b.width / 2, 60), y: b.y + b.height / 2 }; }
/** Hold then drag: a finger (CDP touch: hold 600 ms, then move) or a mouse (press, move). */
async function dragRow(p, fromSel, toSel, opts = {}) {
  const a = await center(p, fromSel);
  const bEl = p.locator(toSel).first();
  let b = await bEl.boundingBox(); let to = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  if (h.ph) {
    const c = await p.context().newCDPSession(p);
    const pt = (q) => [{ x: q.x, y: q.y, id: 1 }];
    await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(a) });
    await p.waitForTimeout(opts.hold ?? 600);
    const N = 14;
    for (let i = 1; i <= N; i++) { await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt({ x: a.x + ((to.x - a.x) * i) / N, y: a.y + ((to.y - a.y) * i) / N }) }); await p.waitForTimeout(30); }
    if (opts.shot) await opts.shot();
    await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    await p.mouse.move(a.x, a.y); await p.mouse.down();
    const N = 14;
    for (let i = 1; i <= N; i++) { await p.mouse.move(a.x + ((to.x - a.x) * i) / N, a.y + ((to.y - a.y) * i) / N); await p.waitForTimeout(20); }
    if (opts.shot) await opts.shot();
    await p.mouse.up();
  }
  await p.waitForTimeout(500);
}
(async () => {
  const flows = (process.argv[4] || '1,2,3,4,5,6,7').split(',').map(Number);
  // 1 · select a row → the row, the Guests' map and the plan mark it (round + serpentine), keyboard too
  if (flows.includes(1)) { const { b, p, shot } = await h.open(SERP, h.W, h.H);
    let sh = await openSheet(p, 'lab-s-0');
    log('1 serpentine sheet:', (await sh.locator('h2').innerText()).replace(/\s+/g, ' '));
    await sh.locator('[data-seat-open-pick="1"]').click(); await p.waitForTimeout(400);
    const st = async () => `selected=${await p.locator('[data-seat-open-selected]').getAttribute('data-seat-open-drop').catch(() => 'none')} aria-pressed=${await sh.locator('[aria-pressed=true][data-seat-open-pick]').getAttribute('data-seat-open-pick').catch(() => 'none')} map#=${await p.locator('[data-seat-open-map-seat]').innerText().catch(() => 'none')} plan#=${await p.locator('[data-plan-seat-picked]').getAttribute('data-plan-seat-picked').catch(() => 'none')} on piece=${await p.locator('[data-plan-seat-picked]').evaluate((e) => e.closest('[data-plan-table]')?.getAttribute('data-plan-table')).catch(() => 'none')}`;
    log('1 tap row 1 →', await st()); await shot('01-serp-seat-1');
    await sh.locator('[data-seat-open-pick="20"]').click(); await p.waitForTimeout(400);
    log('1 tap row 20 →', await st()); await p.locator('[data-seat-open-map]').scrollIntoViewIfNeeded(); await shot('02-serp-seat-20-map');
    await sh.locator('[data-seat-open-pick="20"]').click(); await p.waitForTimeout(300);
    log('1 tap row 20 again (unpick) →', await st());
    // keyboard: Tab onto a row's button, Enter
    await sh.locator('[data-seat-open-pick="4"]').focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
    log('1 keyboard Enter on row 4 →', await st(), '| its name:', await sh.locator('[data-seat-open-pick="4"]').getAttribute('aria-label'));
    await p.keyboard.press('Escape'); await p.waitForTimeout(600);
    sh = await openSheet(p, 'lab-r-0');
    await sh.locator('[data-seat-open-pick="8"]').click(); await p.waitForTimeout(400);
    log('1 round Table 3, row 8 →', await st()); await p.locator('[data-seat-open-map]').scrollIntoViewIfNeeded(); await shot('03-round-seat-8');
    await b.close(); }
  // 2 · drag a name onto an empty row → moved, one change
  if (flows.includes(2)) { const { b, p, shot } = await h.open(SERP, h.W, h.H);
    const sh = await openSheet(p, 'lab-s-0');
    log('2 before:', await rows(p));
    await dragRow(p, '[data-seat-look-table] [data-seat-open-grip]', '[data-seat-look-table] [data-seat-open-drop="2"]', { shot: async () => { log('2 over row 2 shows:', await p.locator('[data-seat-open-over]').innerText().catch(() => 'nothing lit')); await shot('04-drag-over-empty'); } });
    const t = await toast(p);
    log('2 after:', await rows(p), '| toast:', t, '| chip:', await h.chip(p), '| sheet open:', await sh.count(), '| picked row:', await p.locator('[data-seat-open-selected]').getAttribute('data-seat-open-drop').catch(() => 'none'));
    await shot('05-dragged-to-empty');
    await b.close(); }
  // 3 · drag onto a seated row → swap
  if (flows.includes(3)) { const { b, p, shot } = await h.open('?more=4&locked=lab-jg-20', h.W, h.H);
    const sh = await openSheet(p, 'lab-r-0');
    log('3 before:', await rows(p));
    await dragRow(p, '[data-seat-look-table] [data-seat-open-grip="lab-jg-19"]', '[data-seat-look-table] [data-seat-open-drop="5"]', { shot: async () => { log('3 over row 5 shows:', await p.locator('[data-seat-open-over]').innerText().catch(() => 'nothing lit')); await shot('06-drag-over-seated'); } });
    const t = await toast(p);
    log('3 after:', await rows(p), '| toast:', t, '| chip:', await h.chip(p), '| ask:', (await p.locator('[data-seat-move-ask]').innerText().catch(() => 'none')).replace(/\s+/g, ' ').slice(0, 120));
    await shot('07-dragged-swap-asks');
    await p.locator('[data-seat-move-go]').click(); const t2 = await toast(p);
    log('3 Swap → toast:', t2, '| rows:', await rows(p), '| chip:', await h.chip(p), '| sheet open:', await sh.count());
    await shot('07b-swapped');
    await b.close(); }
  // 4 · locked: drag the locked guest, and drag onto the locked guest → refused
  if (flows.includes(4)) { const { b, p, shot } = await h.open('?more=4&locked=lab-jg-20', h.W, h.H);
    const sh = await openSheet(p, 'lab-r-0');
    log('4 before:', await rows(p));
    await dragRow(p, '[data-seat-look-table] [data-seat-open-grip="lab-jg-20"]', '[data-seat-look-table] [data-seat-open-drop="4"]', { shot: async () => log('4 over:', (await p.locator('[data-seat-open-over]').innerText().catch(() => 'nothing lit')).replace(/\s+/g, ' '), '| ghost:', await p.locator('[data-seat-open-ghost]').count()) });
    let t = await toast(p);
    log('4 locked dragged → toast:', t, '| after:', await rows(p), '| chip:', await h.chip(p)); await shot('08-locked-refused');
    await dragRow(p, '[data-seat-look-table] [data-seat-open-grip="lab-jg-22"]', '[data-seat-look-table] [data-seat-open-drop="2"]', { shot: async () => log('4b over:', (await p.locator('[data-seat-open-over]').innerText().catch(() => 'nothing lit')).replace(/\s+/g, ' ')) });
    t = await toast(p);
    log('4 dragged onto locked → toast:', t, '| after:', await rows(p), '| chip:', await h.chip(p));
    await b.close(); }
  // 5 · the list still scrolls (touch: a swipe on the names; mouse: the wheel); a short hold-less move lifts nothing
  if (flows.includes(5)) { const { b, p, shot } = await h.open(SERP, h.W, h.H);
    const sh = await openSheet(p, 'lab-s-0');
    const body = async () => p.evaluate(() => { const r = document.querySelector('[data-seat-look-table]').closest('[data-sheet-body]'); return r ? r.scrollTop : -1; });
    const s0 = await body();
    const a = await center(p, '[data-seat-look-table] [data-seat-open-grip]');
    if (h.ph) {
      const c = await p.context().newCDPSession(p);
      await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: a.x, y: a.y, id: 1 }] });
      for (let i = 1; i <= 15; i++) { await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a.x, y: a.y - i * 20, id: 1 }] }); await p.waitForTimeout(16); }
      await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else { await p.mouse.move(a.x, a.y); await p.mouse.wheel(0, 300); }
    await p.waitForTimeout(700);
    log(`5 ${h.ph ? 'swipe up on the names' : 'wheel'} → sheet scrolled ${s0} → ${await body()} | ghost left: ${await p.locator('[data-seat-open-ghost]').count()} | chip: ${await h.chip(p)} | rows: ${await rows(p)}`);
    await shot('09-list-scrolls');
    await b.close(); }
  // 6 · ⇄ then a row in the same sheet: empty → move; seated → swap; Another table / Cancel
  if (flows.includes(6)) { const { b, p, shot } = await h.open('?more=4&locked=lab-jg-20', h.W, h.H);
    const sh = await openSheet(p, 'lab-r-0');
    await sh.locator('[data-seat-open-move="lab-jg-21"]').click(); await p.waitForTimeout(500);
    log('6 ⇄ Vic → sheet open:', await sh.count(), '| strip:', (await p.locator('[data-seat-open-moving]').innerText().catch(() => 'none')).replace(/\s+/g, ' '), '| row 9 says:', await sh.locator('[data-seat-open-drop="9"]').innerText().then((x) => x.replace(/\s+/g, ' ')));
    await shot('10-move-picked-in-sheet');
    await sh.locator('[data-seat-open-here="9"]').click(); let t = await toast(p);
    log('6 tap row 9 → toast:', t, '| rows:', await rows(p), '| chip:', await h.chip(p));
    await sh.locator('[data-seat-open-move="lab-jg-19"]').click(); await p.waitForTimeout(400);
    await sh.locator('[data-seat-open-pick="6"]').click(); await p.waitForTimeout(800);
    const ask = (await p.locator('[data-seat-move-ask]').innerText().catch(() => 'none')).replace(/\s+/g, ' ').slice(0, 120);
    t = await toast(p);
    log('6 ⇄ Tess, tap row 6 (Yul) → toast:', t, '| ask:', ask);
    await p.locator('[data-seat-move-go]').click(); t = await toast(p);
    log('6 Swap → toast:', t, '| rows:', await rows(p), '| chip:', await h.chip(p), '| strip:', await p.locator('[data-seat-open-moving]').count());
    await shot('11-move-then-tap-swap');
    await sh.locator('[data-seat-open-move="lab-jg-23"]').click(); await p.waitForTimeout(300);
    await p.locator('[data-seat-open-moving-cancel]').click(); await p.waitForTimeout(300);
    log('6 Cancel → strip:', await p.locator('[data-seat-open-moving]').count());
    await sh.locator('[data-seat-open-move="lab-jg-23"]').click(); await p.waitForTimeout(300);
    await p.locator('[data-seat-open-moving-table]').click(); await p.waitForTimeout(800);
    log('6 Another table → sheet open:', await sh.count(), '| picker:', (await p.locator('[role=dialog]').last().innerText().catch(() => 'none')).replace(/\s+/g, ' ').slice(0, 120));
    await shot('12-another-table');
    await b.close(); }
  // 7 · ⇄ on a locked guest is refused (unchanged)
  if (flows.includes(7)) { const { b, p, shot } = await h.open('?more=4&locked=lab-jg-20', h.W, h.H);
    const sh = await openSheet(p, 'lab-r-0');
    await sh.locator('[data-seat-open-move="lab-jg-20"]').click(); const t = await toast(p);
    log('7 ⇄ locked → toast:', t, '| strip:', await p.locator('[data-seat-open-moving]').count());
    await b.close(); }
})();
