// Walks a built prototype in Chromium: node _src/proto/check.cjs <file.html> [shots-dir]
// Visits every screen, opens every panel it can reach (panels inside panels too), closes each back, and lists dead controls.
const { chromium } = require('playwright');
(async () => {
  const [file, shots] = process.argv.slice(2);
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 1 });
  const errs = []; p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); }); p.on('pageerror', (e) => errs.push(String(e)));
  const reqs = []; p.on('request', (r) => { if (!/^(file|data|about):/.test(r.url())) reqs.push(r.url()); });
  await p.goto('file://' + require('path').resolve(file));
  const screens = await p.evaluate(() => [...document.querySelectorAll('.pscr')].map((s) => s.dataset.id));
  const ACT = '[data-go],[data-open],[data-close],[data-toast],[data-set],[data-remove],[data-check],[data-add],[data-submit],[data-step],[data-toggle],[data-pill],[data-dark],label,select,input,textarea,a[href]';
  const dead = await p.evaluate((ACT) => {
    const out = [];
    const looks = (e) => e.matches('.btn,.ib,.chip,.sel,.opt,.fold,.av') || (e.matches('.row,.frow,.la-it') && [...e.querySelectorAll('svg')].some((s) => /chevron-(right|down)/.test(s.getAttribute('class') || '')));
    document.querySelectorAll('.pphone *').forEach((e) => { if (!looks(e)) return; if (e.closest(ACT) || e.querySelector(ACT)) return; const host = e.closest('.pov,.pscr'); out.push((host ? host.id || host.dataset.id : '?') + ' · ' + e.className.toString().split(' ').slice(0, 2).join('.') + ' · "' + e.textContent.trim().slice(0, 40) + '"'); });
    return out;
  }, ACT);
  const seen = new Set(); const bad = []; let opened = 0;
  for (const id of screens) {
    await p.evaluate((id) => { const d = document.querySelector('[data-go="' + id + '"]'); if (d) d.click(); else { document.querySelectorAll('.pscr').forEach((s) => { s.hidden = s.dataset.id !== id; }); } }, id);
    const queue = await p.evaluate(() => [...new Set([...document.querySelectorAll('.pscr:not([hidden]) [data-open]')].map((e) => e.dataset.open))]);
    const from = new Map(queue.map((q) => [q, null]));
    while (queue.length) {
      const pid = queue.shift(); if (seen.has(id + '>' + pid)) continue; seen.add(id + '>' + pid);
      const ok = await p.evaluate(({ pid, parent }) => {
        document.querySelectorAll('.pov').forEach((x) => { x.hidden = true; });
        const root = parent ? document.getElementById(parent) : document.querySelector('.pscr:not([hidden])'); if (parent) root.hidden = false;
        const door = root.querySelector('[data-open="' + pid + '"]'); if (!door) return 'no door'; door.click();
        const el = document.getElementById(pid); if (!el || el.hidden) return 'did not open';
        const inner = [...new Set([...el.querySelectorAll('[data-open]')].map((e) => e.dataset.open))];
        const c = el.querySelector('[data-close]'); if (!c) return 'no way to close'; c.click(); if (!el.hidden) return 'did not close';
        return inner;
      }, { pid, parent: from.get(pid) });
      if (typeof ok === 'string') bad.push(id + ' > ' + pid + ': ' + ok); else { opened++; for (const q of ok) if (!from.has(q)) { from.set(q, pid); queue.push(q); } }
      await p.evaluate(() => document.querySelectorAll('.pov').forEach((x) => { x.hidden = true; }));
    }
  }
  const allPanels = await p.evaluate(() => [...document.querySelectorAll('.pov')].map((x) => x.id));
  const reached = new Set([...seen].map((s) => s.split('>')[1]));
  const orphan = allPanels.filter((x) => !reached.has(x));
  const over = await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  console.log(JSON.stringify({ screens: screens.length, panels: allPanels.length, opened_and_closed: opened, problems: bad, panels_no_door_reaches: orphan, dead_controls: dead.length, sideways_scroll: over, console_errors: errs.slice(0, 5), outside_requests: reqs.length }, null, 1));
  for (const d of dead.slice(0, 60)) console.log('DEAD', d);
  if (shots) {
    require('fs').mkdirSync(shots, { recursive: true });
    for (const dark of [false, true]) {
      if (dark) await p.click('[data-dark]');
      for (const id of screens) {
        await p.evaluate((id) => { document.querySelectorAll('.pov').forEach((x) => { x.hidden = true; }); document.querySelector('[data-go="' + id + '"]')?.click(); }, id);
        const name = id.replace(/[^a-z0-9]+/gi, '-').toLowerCase() + (dark ? '-dark' : '-light');
        await p.locator('.pphone').screenshot({ path: `${shots}/${name}.png` });
        const first = await p.evaluate(() => { const d = document.querySelector('.pscr:not([hidden]) .main [data-open], .pscr:not([hidden]) .pin [data-open], .pscr:not([hidden]) .thumb [data-open]'); if (!d) return null; d.click(); return d.dataset.open; });
        if (first) { await p.locator('.pphone').screenshot({ path: `${shots}/${name}-panel-${first}.png` }); await p.keyboard.press('Escape'); }
      }
    }
  }
  await b.close();
})();
