const { chromium } = require('playwright');
(async () => {
  const [file, shots] = process.argv.slice(2);
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 1 });
  const errs = []; p.on('pageerror', (e) => errs.push(String(e))); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('file://' + require('path').resolve(file));
  const out = {};
  const go = (id) => p.evaluate((id) => document.querySelector('.botnav [data-go="' + id + '"]').click(), id);
  const txt = (sel) => p.evaluate((sel) => { const e = document.querySelector(sel); return e ? e.textContent.trim() : null; }, sel);
  const vis = (sel) => p.evaluate((sel) => { const e = document.querySelector(sel); return !!e && e.getClientRects().length > 0; }, sel);
  const cnt = (list, where) => p.evaluate(([list, where]) => { const c = [...document.querySelectorAll('[data-count="' + list + '"]')].find((x) => (x.dataset.where || '') === (where || '')); return c ? c.textContent : null; }, [list, where]);
  const closeAll = async () => { for (let i = 0; i < 5; i++) await p.keyboard.press('Escape'); };
  // People: accept, decline + undo
  await go('home:People');
  out.asking0 = await cnt('home-asking', 'ask'); out.conn0 = await cnt('home-people');
  await p.click('[aria-label="Accept Nina Robles"]');
  out.asking1 = await cnt('home-asking', 'ask'); out.conn1 = await cnt('home-people'); out.nolabel1 = await cnt('home-people', 'nolabel');
  out.toastAccept = await txt('.ptoast span');
  out.ninaAskVisible = await vis('[aria-label="Accept Nina Robles"]');
  await p.click('[aria-label="Decline Rico Manalo"]');
  out.asking2 = await cnt('home-asking', 'ask');
  await p.click('.ptoast button'); out.asking3 = await cnt('home-asking', 'ask');
  await p.click('[aria-label="Accept Rico Manalo"]'); await p.click('[aria-label="Accept Vic Samonte"]');
  out.asking4 = await cnt('home-asking', 'ask'); out.askEmptyShown = await vis('[data-empty="home-asking"]');
  if (shots) await p.locator('.pphone').screenshot({ path: shots + '/flow-people-accepted.png' });
  // search
  await p.fill('[data-filter="home-people"]', 'bea'); out.searchVisible = await p.evaluate(() => [...document.querySelectorAll('[data-list="home-people"] [data-item]')].filter((i) => !i.hidden).map((i) => i.querySelector('b').textContent));
  await p.fill('[data-filter="home-people"]', 'zzz'); out.searchEmpty = await vis('[data-empty="home-people"]'); await p.fill('[data-filter="home-people"]', '');
  // invite
  await p.click('[aria-label="Invite someone"]'); await p.click('#home-invite .sh-f .btn'); out.inviteBlocked = await vis('#home-invite');
  await p.fill('#home-inv-name', 'Tess Aquino'); await p.fill('#home-inv-mail', 'x@y.z'); await p.click('#home-invite .sh-f .btn');
  out.inviteClosed = !(await vis('#home-invite')); out.waiting = await cnt('home-waiting');
  // Home: asking row count follows; create an event
  await go('home:Home'); out.homeAskRow = await txt('[data-list="home-yours"] [data-go="home:People"] b');
  await p.click('.thumb [data-open="home-create"]');
  await p.selectOption('#home-cr-type', 'Wedding'); out.weddingGate = await vis('#home-create [data-go="host:Today"]');
  await p.selectOption('#home-cr-type', 'Travel');
  await p.click('#home-create [data-view="home-cr-type:Travel"] [data-step="home-cr:2"]');
  await p.click('#home-create [data-submit]'); out.nameErr = await vis('#home-create .pf.bad .perr');
  await p.fill('#home-cr-name', 'Siargao with the barkada'); await p.click('#home-create [data-submit]');
  out.step3 = await vis('#home-cr-where');
  if (shots) await p.locator('.pphone').screenshot({ path: shots + '/flow-create-step3.png' });
  await p.click('#home-create [data-view="home-cr-type:Travel"] [data-add]');
  out.createClosed = !(await vis('#home-create')); out.planning = await cnt('home-yours', 'planning');
  out.newRow = await p.evaluate(() => [...document.querySelectorAll('[data-list="home-yours"] [data-item] b')].map((b) => b.textContent));
  // put away, bring back
  await p.click('[data-list="home-yours"] [data-open="home-card-menu"]'); await p.click('#home-card-menu [data-step="home-put:2"]');
  out.heroHidden = !(await vis('#home-hero-state')); out.planningAfterPut = await cnt('home-yours', 'planning');
  await p.click('[data-open="home-show-sort"]'); await p.selectOption('#home-show-sel', 'Put away'); await closeAll();
  out.putAwayRow = await vis('[data-view="home-show:Put away"] [data-step="home-put:1"]');
  await p.click('[data-view="home-show:Put away"] [data-step="home-put:1"]'); out.planningBack = await cnt('home-yours', 'planning');
  await p.click('[data-open="home-show-sort"]'); await p.selectOption('#home-show-sel', 'All'); await p.click('#home-show-sort [data-pill="By name"]'); await closeAll();
  out.byName = await p.evaluate(() => [...document.querySelectorAll('[data-list="home-yours-n"] [data-item] b')].filter((b) => b.getClientRects().length).map((b) => b.textContent));
  await p.click('[data-open="home-show-sort"]'); await p.click('#home-show-sort [data-pill="By date"]'); await closeAll();
  // photo menu: dark, billing
  await p.click('.pscr:not([hidden]) [data-open="home-photo"]');
  if (shots) await p.locator('.pphone').screenshot({ path: shots + '/flow-photo.png' });
  await p.click('#home-photo [data-dark]'); out.dark = await p.evaluate(() => document.body.classList.contains('pd') && document.querySelector('#home-photo .sw2').classList.contains('on'));
  await p.click('#home-photo [data-dark]'); out.light = await p.evaluate(() => !document.body.classList.contains('pd'));
  await p.click('#home-photo [data-open="home-billing"]'); out.billSummary = await txt('#home-billing [data-view="home-bill:All"] p');
  if (shots) await p.locator('.pphone').screenshot({ path: shots + '/flow-billing.png' });
  await p.selectOption('#home-bill-show', 'Payments received'); out.billReceived = await vis('#home-billing [data-view="home-bill:Payments received"] .psample');
  await closeAll();
  // Discover
  await go('home:Discover'); out.upcoming = await cnt('home-disc-up');
  await p.click('[data-view="home-disc:Discover"] [data-step="home-join-luz:2"]');
  out.asked = await txt('[data-view="home-disc:Discover"] [data-stepview="home-join-luz:2"] .btn');
  await p.selectOption('#home-disc-part', 'Upcoming events'); out.askedInPart = await vis('[data-view="home-disc:Upcoming events"] [data-stepview="home-join-luz:2"] .btn');
  await p.selectOption('#home-disc-part', 'Discover');
  await p.click('.pscr:not([hidden]) .thumb [data-step="home-find:2"]'); await p.fill('[data-filter="home-found"]', 'studio');
  out.found = await p.evaluate(() => [...document.querySelectorAll('[data-list="home-found"] [data-item]')].filter((i) => !i.hidden).map((i) => i.querySelector('b').textContent));
  await p.click('.pscr:not([hidden]) .thumb [data-step="home-find:1"]');
  await p.click('.pscr:not([hidden]) .pin [data-step="home-disc-fol:2"]'); out.followingOnly = await vis('[data-stepview="home-disc-fol:2"]');
  await p.click('.pscr:not([hidden]) .pin [data-step="home-disc-fol:1"]');
  // Memories
  await go('home:Memories'); await p.selectOption('#home-mem-ev', 'Lola Nena turns 80'); out.memPast = await vis('[data-list="home-mem-past"]');
  await p.click('[data-list="home-mem-past"] [data-open]'); out.photoOpen = await vis('#home-mem-photo-past'); await closeAll();
  await p.selectOption('#home-mem-show', 'Saved suppliers'); out.saved = await vis('[data-list="home-mem-saved"]');
  // group chat
  await go('home:People'); await p.selectOption('#home-pv', 'Groups'); await p.click('[data-list="home-groups"] [data-open="home-group"]');
  await p.fill('#home-grp-in', 'Game!'); await p.click('#home-grp-go'); out.chat = await p.evaluate(() => document.querySelectorAll('[data-list="home-grp-chat"] [data-item]').length);
  if (shots) await p.locator('.pphone').screenshot({ path: shots + '/flow-group.png' });
  out.emails = await p.evaluate(() => (document.querySelector('.pphone').innerHTML.match(/[\w.+-]+@[\w-]+\.[a-z]{2,}/gi) || []));
  out.errs = errs;
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
