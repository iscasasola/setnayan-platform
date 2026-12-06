// Supplier · Clients tab of the working prototype. Copies the approved drawings: the list by date with Unread on top
// (supplier_five_tabs_2026-12-01), a client's event in the supplier's version (supplier_event_details_2026-11-21: their numbers ·
// To talk about · Your parts · Your booking · New for you) and the eight client pages of supplier_pages_set2_2026-11-21.
// Every old page behind the tab opens on top of it. The shop, its five clients and their money come from K.SAMPLE.
import * as K from './kit.mjs';
const { a, btn, ib, st, row, rows, ic } = K;

// ───────── small layout helpers (no new look: house classes only) ─────────
const col = (...x) => `<div class="col-g">${x.flat().join('')}</div>`;
const lab = (w) => `<div class="lab">${w}</div>`;
const q = (w) => `<div class="q">${w}</div>`;
const pad = (...x) => `<div class="card pad"><div class="col-g">${x.flat().join('')}</div></div>`;
const frow = (label, piece, small = '') => `<div class="frow"><div class="l">${label}${small ? `<small>${small}</small>` : ''}</div>${piece}</div>`;
const kv = (k, v) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`;
const kvs = (...p) => `<div>${p.map(([k, v]) => kv(k, v)).join('')}</div>`;
const line = (...x) => `<div class="rowf" style="flex-wrap:wrap">${x.join('')}</div>`;
const pic = (word, h) => `<div class="ph" style="height:${h}px;flex:none"><span class="pl">${word}</span></div>`;
const grow = (piece) => `<div style="flex:1;min-width:0;display:flex;flex-direction:column">${piece}</div>`;
const sp = '<span class="sp"></span>';
const withId = (piece, id) => a(piece, `id="${id}"`);
const say = (word) => `aria-label="${word}"`;
const figs = (...f) =>
  `<div class="card pad"><div class="rowf" style="align-items:flex-start;gap:12px">${f.map(([v, k]) => `<div style="flex:1;min-width:0"><div class="h2">${v}</div><div class="q">${k}</div></div>`).join('')}</div></div>`;
/** A block of words with one action at its right; the words wrap. */
const talk = (t, s, piece = '') => `<div class="rowf" style="padding:12px 14px;gap:12px"><div style="flex:1;min-width:0"><b>${t}</b><div class="q">${s}</div></div>${piece}</div>`;
const door = (icon, t, s, id, e = '') => a(row({ lead: ic(icon), t, s, e, chev: true }), K.open(id));
/** A row whose second line wraps (for a tool's own blurb). chev: it leads somewhere. */
const wrow = (icon, t, s, chev = true) => `<div class="row">${ic(icon)}<div style="flex:1;min-width:0"><b>${t}</b><div class="q">${s}</div></div>${chev ? ic('chevron-right', 18) : ''}</div>`;
const wdoor = (icon, t, s, id) => a(wrow(icon, t, s), K.open(id));
const rm = (what, word) => a(`<span class="ib">${ic('trash-2', 16)}</span>`, K.remove(word), say(`Remove ${what}`));
const grid3 = (...x) => `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">${x.join('')}</div>`;

// ───────── the sample shop and its clients ─────────
const EV = K.SAMPLE;
const SHOP = EV.shop;
const NOW = new Date('Dec 6, 2026');
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const TONE = { Booked: 'ok', Asked: 'acc', 'Quote sent': 'warn', Done: 'q' };
const C = SHOP.clients.map((c, i) => {
  const [, , mon, day, year] = c.date.match(/^(\w+), (\w+) (\d+), (\d+)$/);
  const when = new Date(`${mon} ${day}, ${year}`);
  return { ...c, i, p: c.n.replace(/&amp;/g, '&'), mon, day, year, when, short: `${mon} ${day}`, id: i === 0 ? 'sup-client' : `sup-clients-c-${i}`, left: (c.agreed || 0) - (c.paid || 0) };
});
const [CP, ANA, LIM, REYES, DELA] = C;
ANA.unread = 'Hi! Is Mar 13 still open for a buffet?';
const groupOf = (c) => {
  if (c.unread) return 'Unread';
  if (c.when < NOW) return 'Earlier';
  if ((c.when - NOW) / 864e5 <= 7) return 'This week';
  return `${MONTHS[c.when.getMonth()]}${c.year === '2026' ? '' : ` ${c.year}`}`;
};
const GROUPS = [];
[...C.filter((c) => c.unread), ...C.filter((c) => !c.unread && c.when >= NOW).sort((x, y) => x.when - y.when), ...C.filter((c) => !c.unread && c.when < NOW)].forEach((c) => {
  const g = groupOf(c);
  const hit = GROUPS.find((x) => x[0] === g);
  if (hit) hit[1].push(c);
  else GROUPS.push([g, [c]]);
});
const slug = (w) => w.toLowerCase().replace(/[^a-z0-9]+/g, '-');

// The event's own facts, counted from the shared sample (counts only: guest names never cross to a supplier).
const nOf = (s) => EV.guests.filter((g) => g.s === s).length;
const G = { all: EV.guests.length, coming: nOf('coming'), pending: nOf('noreply') + nOf('toinvite'), declined: nOf('declined') };
G.ceiling = G.coming + G.pending;
const TABLES = ['Table 1', 'Table 2', 'Table 3'].map((t) => ({ t, n: EV.guests.filter((g) => g.table === t).reduce((s, g) => s + 1 + (g.plus ? 1 : 0), 0) }));
const SEATED = TABLES.reduce((s, t) => s + t.n, 0);
const PLAN = [['Reservation fee', 140000, 'Paid Oct 2', 'ok'], ['Second payment', EV.money.nextDue, 'Due Wed, Dec 9', 'warn'], ['Final balance', CP.left - EV.money.nextDue, 'Due Fri, Dec 11', 'q']];
const QUOTE = [['Wedding buffet · 5 mains', 250000], ['Waiters and setup', 30000]];
const MINE = [['2:00 PM', 'Buffet set-up'], ['5:00 PM', 'Dinner service'], ['', 'Dessert service']];
const EVENT_LINE = `${EV.type} · ${EV.date} · ${EV.venue}`;
const THEIR = q(`Their event · ${EV.event}`);
const askInChat = (word = 'Ask in chat') => a(btn(word, { icon: 'message-circle' }), K.open('sup-chat-thread'), K.toast('Quoted in the chat, ready to send'));

// ───────── the tab: one list by date, Unread on top ─────────
const dateBlock = (c) => `<span style="display:flex;flex-direction:column;align-items:center;width:40px;flex:none"><b class="h2">${c.day}</b><span class="lab">${c.mon.toUpperCase()}</span></span>`;
const clientRow = (c, preview = false) =>
  K.item(
    a(row({ lead: dateBlock(c), t: c.n, s: `${c.type} · ${c.service}${preview && c.unread ? `<br>${c.unread}` : ''}`, e: st(c.s, TONE[c.s]) }), K.open(c.id)),
    { s: slug(c.s) },
  );
const OUT_TPL = K.tpl(
  'sup-clients-out-tpl',
  K.item(row({ lead: ic('user-round'), t: '{{v}}', s: `${st('Day held', 'ok')} · Outside Setnayan · just added`, e: rm('this client', 'Client removed') }), { s: 'outside' }),
);
const allView = `<div class="col-g" data-list="sup-clients-all">${GROUPS.map(
  ([g, cs]) =>
    `${lab(g === 'Unread' ? `Unread · ${K.count('sup-clients-unread')}` : g)}${K.list(g === 'Unread' ? 'sup-clients-unread' : `sup-clients-g-${slug(g)}`, cs.map((c) => clientRow(c, true)), { emptyWord: 'No client here matches.' })}`,
).join('')}${lab('Outside Setnayan')}${K.list('sup-clients-outside', [], { emptyWord: 'None yet. A client you already have can hold their day here.' })}${line(
  sp,
  a(btn('Add a client', { icon: 'user-plus' }), K.open('sup-clients-add')),
)}<p class="q pempty" data-empty="sup-clients-all" hidden>No client matches that search.</p>${OUT_TPL}</div>`;
const SHOW = ['All', 'Asked', 'Booked', 'Done', 'To collect', 'Overdue', 'Unread', 'Coordinating', 'Archived', 'Notes kept'];
const SHOWN = {
  Asked: C.filter((c) => c.s === 'Asked'),
  Booked: C.filter((c) => c.s === 'Booked'),
  Done: C.filter((c) => c.s === 'Done'),
  'To collect': C.filter((c) => c.s === 'Booked' && c.left > 0),
  Unread: C.filter((c) => c.unread),
};
const shownView = (w) =>
  K.view(
    'sup-clients-show',
    w,
    col(
      line(`<b>Showing: ${w}</b>`, sp, a(btn('Show and sort', { icon: 'sliders-horizontal' }), K.open('sup-clients-sort'))),
      K.list(`sup-clients-show-${slug(w)}`, (SHOWN[w] || []).map((c) => clientRow(c)), { emptyWord: 'No client here.' }),
    ),
  );

export const tab = {
  name: 'Clients',
  title: 'Clients',
  actions: a(ib('settings', 'fill'), K.open('sup-clients-settings'), say('Clients settings')),
  sub: `${K.count('sup-clients-all')} clients · ${K.count('sup-clients-unread')} unread · ${K.count('sup-clients-all', 'booked')} booked`,
  body: `<div class="col-g" data-list="sup-clients-find">${K.view('sup-clients-show', 'All', allView, true)}${SHOW.slice(1).map(shownView).join('')}</div>`,
  thumb: `${sp}${K.step('sup-clients-srch', 1, a(ib('search'), K.next('sup-clients-srch', 2), say('Search clients')))}${a(
    K.step('sup-clients-srch', 2, `${grow(K.search('sup-clients-find', 'Search clients'))}${a(ib('x'), K.next('sup-clients-srch', 1), say('Close search'))}`),
    'style="display:flex;align-items:center;gap:8px;flex:1 1 100%;min-width:0"',
  )}${a(ib('calendar-days'), K.open('sup-clients-month'), say('The month'))}${a(ib('sliders-horizontal'), K.open('sup-clients-sort'), say('Show and sort'))}`,
};

// ───────── the tab's own panels: ⚙ · Show and sort · The month · Add a client ─────────
const settings = {
  id: 'sup-clients-settings', kind: 'sheet', tab: 'Clients', title: 'Clients',
  body: col(
    rows(
      door('wallet', 'Money', 'Received, to come in, booking fees', 'sup-clients-money'),
      a(row({ lead: ic('message-square-text'), t: 'Chat forms', s: 'Forms you send to couples in the chat', chev: true }), K.go('sup:Shop'), K.toast('Chat forms are made in Shop')),
      a(row({ lead: ic('calendar-plus'), t: 'Phone calendar', s: 'Your bookings in your phone’s calendar', chev: true }), K.toast('Calendar file saved to your phone')),
    ),
    lab('Teams and days'),
    `<div class="card rows">${frow('At least', K.select({ id: 'sup-clients-min', options: ['Same day', '3 days ahead', '1 week ahead', '1 month ahead'], on: '1 week ahead' }), 'How far away you take bookings')}${frow(
      'At most',
      K.select({ id: 'sup-clients-max', options: ['6 months ahead', '1 year ahead', '2 years ahead', '3 years ahead'], on: '2 years ahead' }),
    )}${frow('How many a day', K.select({ id: 'sup-clients-cap', options: ['1 booking', '2 bookings', '3 bookings'] }), 'Catering schedule')}</div>`,
    rows(door('qr-code', 'QR codes', 'Booked codes and the crew code', 'sup-clients-qrs'), door('calendar-days', 'Not available', 'Close a day in the month', 'sup-clients-month')),
    lab('Auto-reply'),
    `<div class="card rows">${K.sw({ label: 'Answer a first message', sub: 'Sent once, when a new client writes', on: true })}</div>`,
    K.area({ id: 'sup-clients-auto', label: 'Your auto-reply', value: 'Thank you for writing to Lira Catering! We answer within the day. Please tell us your date and guest count.' }),
  ),
  footer: a(btn('Save settings', { icon: 'check', rank: 'main', cls: 'cta' }), K.toast('Clients settings saved', { then: 'close' })),
};
const sortSheet = {
  id: 'sup-clients-sort', kind: 'sheet', tab: 'Clients', title: 'Show and sort',
  body: col(
    `<div class="card rows">${frow('Show', K.select({ id: 'sup-clients-show-pick', options: SHOW, views: 'sup-clients-show' }))}${frow('Service', K.select({ id: 'sup-clients-svc', options: ['All', ...SHOP.cards.map((c) => c.n)] }))}${frow(
      'Status',
      K.select({ id: 'sup-clients-wait', options: ['Any', 'Waiting for you', 'Waiting for the client'] }),
    )}${frow('Sort', K.select({ id: 'sup-clients-order', options: ['Soonest first', 'Latest first', 'Newest asked'] }))}</div>`,
    K.input({ id: 'sup-clients-from', label: 'From date', type: 'date', value: '2026-12-06' }),
    rows(door('calendar-days', 'See the month', 'Every booked day in one calendar', 'sup-clients-month')),
  ),
  footer: a(btn('Show clients', { icon: 'check', rank: 'main', cls: 'cta' }), K.close()),
};
const monthGrid = (key, y, m, marks, pick) => {
  const first = new Date(y, m, 1).getDay();
  const days = new Date(y, m + 1, 0).getDate();
  const cell = (d) => {
    const mk = marks[d];
    const inner = mk === 'has' ? `<b>${d}</b>` : mk === 'shut' ? `<s class="q">${d}</s>` : d;
    return a(`<span style="display:grid;place-items:center;min-height:40px;border-radius:var(--r-sm)${mk === 'has' ? ';background:var(--wash)' : ''}">${inner}</span>`, K.set(`sup-clients-pick-${key}`, `${MONTHS[m].slice(0, 3)} ${d}`));
  };
  const here = C.filter((c) => c.when.getMonth() === m && c.when.getFullYear() === y);
  return col(
    `<div class="card pad"><div style="display:grid;grid-template-columns:repeat(7,1fr);text-align:center">${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d) => `<span class="lab">${d}</span>`).join('')}${'<span></span>'.repeat(first)}${Array.from({ length: days }, (_, i) => cell(i + 1)).join('')}</div></div>`,
    q('Shaded: a client that day. Crossed out: you are closed. Tap a day to pick it.'),
    `<div class="card rows">${K.sw({ label: `Accept bookings on <span id="sup-clients-pick-${key}">${pick}</span>`, sub: 'Off closes the day to new bookings', on: true })}</div>`,
    here.length ? rows(here.map((c) => a(row({ lead: dateBlock(c), t: c.n, s: c.type, e: st(c.s, TONE[c.s]), chev: true }), K.open(c.id)))) : q('No client this month.'),
  );
};
const MONTH_VIEWS = [['December 2026', 'dec', 2026, 11, { 12: 'has', 24: 'shut', 25: 'shut' }, 'Dec 12'], ['January 2027', 'jan', 2027, 0, { 9: 'has', 17: 'has', 1: 'shut' }, 'Jan 9'], ['March 2027', 'mar', 2027, 2, { 13: 'has' }, 'Mar 13']];
const monthSheet = {
  id: 'sup-clients-month', kind: 'sheet', tab: 'Clients', title: 'The month',
  body: col(
    line(K.select({ id: 'sup-clients-month-pick', options: MONTH_VIEWS.map((m) => m[0]), views: 'sup-clients-m' }), sp, a(btn('Phone calendar', { icon: 'calendar-plus' }), K.toast('Calendar file saved to your phone'))),
    MONTH_VIEWS.map(([word, key, y, m, marks, pick], i) => K.view('sup-clients-m', word, monthGrid(key, y, m, marks, pick), i === 0)),
  ),
};
const addClient = {
  id: 'sup-clients-add', kind: 'sheet', tab: 'Clients', title: 'Add a client',
  body: col(
    q('A client you already have, from outside Setnayan. It holds the day so nothing double-books it.'),
    K.input({ id: 'sup-clients-add-name', label: 'Client’s name', placeholder: 'e.g. Santos family', required: true, enter: 'sup-clients-add-go' }),
    K.input({ id: 'sup-clients-add-date', label: 'Event date', type: 'date', value: '2027-02-14' }),
    `<div class="card rows">${frow('Event', K.select({ id: 'sup-clients-add-type', options: ['Wedding', 'Debut', 'Birthday', 'Baptism', 'Corporate'] }))}${frow('Service', K.select({ id: 'sup-clients-add-svc', options: SHOP.cards.map((c) => c.n) }))}</div>`,
    rows(wdoor('qr-code', 'Give them a booked QR instead', 'They scan it and the booking joins Setnayan', 'sup-clients-qrs')),
  ),
  footer: a(btn('Add client', { icon: 'user-plus', rank: 'main', cls: 'cta' }), 'id="sup-clients-add-go"', K.add('sup-clients-outside', 'sup-clients-add-name', 'sup-clients-out-tpl'), K.toast('Client added. Their day is held.', { then: 'close' })),
};

// ───────── Money (the tab's Money view) · log a payment ─────────
const BOOKED = C.filter((c) => c.agreed);
const sum = (k) => BOOKED.reduce((s, c) => s + c[k], 0);
const money = {
  id: 'sup-clients-money', kind: 'rise', tab: 'Clients', title: 'Money', sub: 'Received and to come in, from your own bookings',
  action: a(ib('plus'), K.open('sup-clients-log'), say('Log a payment')),
  body: col(
    figs([K.peso(sum('paid')), 'Received'], [K.peso(sum('left')), 'To come in']),
    lab('Next in'),
    rows(
      a(row({ lead: dateBlock({ day: '9', mon: 'Dec' }), t: CP.n, s: 'Second payment', eb: K.peso(EV.money.nextDue), chev: true }), K.open('sup-clients-payments')),
      row({ lead: dateBlock({ day: '11', mon: 'Dec' }), t: CP.n, s: 'Final balance', eb: K.peso(PLAN[2][1]) }),
      a(row({ lead: dateBlock({ day: '2', mon: 'Jan' }), t: LIM.n, s: 'Balance', eb: K.peso(LIM.left), chev: true }), K.open(LIM.id)),
    ),
    lab('Received'),
    rows(BOOKED.map((c) => row({ t: c.n, s: `${c.type} · ${c.service}`, eb: K.peso(c.paid), e: c.left ? `of ${K.peso(c.agreed)}` : st('All paid', 'ok') }))),
    lab('Setnayan'),
    rows(
      door('receipt', 'Booking fees', 'Every bill and receipt', 'sup-clients-fees', st(`${K.count('sup-clients-fees-due')} to pay`, 'warn')),
      door('file-text', 'Contracts', 'The papers you share with your couples', 'sup-clients-contracts'),
      door('scale', 'Disputes', 'Add your side before anything is decided', 'sup-clients-disputes'),
    ),
  ),
  footer: a(btn('Log a payment', { icon: 'hand-coins', rank: 'main', cls: 'cta' }), K.open('sup-clients-log')),
};
const logPay = {
  id: 'sup-clients-log', kind: 'sheet', tab: 'Clients', title: 'Log a payment',
  body: col(
    `<div class="card rows">${frow('Whose payment?', K.select({ id: 'sup-clients-log-who', options: BOOKED.filter((c) => c.left).map((c) => c.p) }))}${frow('How it came', K.select({ id: 'sup-clients-log-how', options: ['GCash', 'Bank transfer', 'Cash'] }))}</div>`,
    K.input({ id: 'sup-clients-log-amt', label: 'Amount received, in pesos', type: 'number', placeholder: 'e.g. 45000', required: true }),
    K.input({ id: 'sup-clients-log-ref', label: 'Reference number (optional)', placeholder: 'From your GCash or bank message' }),
    q('The hosts see it on their Budget once you log it.'),
  ),
  footer: a(btn('Log payment', { icon: 'check', rank: 'main', cls: 'cta' }), K.submit(), K.toast('Payment logged. The hosts can see it.', { then: 'close' })),
};

// ───────── Booking fees: the list, then one fee to pay (every Setnayan amount is read live: K.price) ─────────
const fees = {
  id: 'sup-clients-fees', kind: 'sheet', tab: 'Clients', title: 'Booking fees',
  body: col(
    `<div class="card pad"><div class="rowf">${ic('receipt', 18)}<span>You have <b>${K.count('sup-clients-fees-due')} unpaid fee</b> totalling ${K.price()}.</span></div></div>`,
    lab('Due'),
    K.list('sup-clients-fees-due', [K.item(a(row({ t: CP.n, s: 'SNM51BN2RX · Nov 18', eb: K.price(), e: st('To pay', 'warn'), chev: true }), K.open('sup-clients-fee')))], { emptyWord: 'Nothing to pay.' }),
    lab('Paid'),
    rows(row({ t: DELA.n, s: 'SN7QK2M4TX · Oct 2, 2026', eb: K.price(), e: `${st('Paid', 'ok')} ${a(`<span class="ib">${ic('download', 16)}</span>`, K.toast('Receipt saved to your phone'), say('Save the receipt'))}` })),
    lab('Waived: nothing owed'),
    `<div class="card pad"><b>Booking fee ${K.price()}, waived for ${LIM.n}</b>${q('It was one of your waived bookings from Setnayan. You were not billed, and nothing is owed on it.')}</div>`,
    q('Each amount is read from the live price table. Nothing here makes or changes a fee.'),
  ),
};
const fee = {
  id: 'sup-clients-fee', kind: 'sheet', tab: 'Clients', title: 'Reference SNM51BN2RX',
  body: col(
    line(withId(st('Awaiting payment', 'warn'), 'sup-clients-fee-st'), sp, q('Order S89O-7K2M9QX4TB')),
    q(`Setnayan booking fee for ${CP.n}. Up for verification, with confirmation after you pay.`),
    `<div class="card pad">${lab('Amount to send')}<div class="h2">${K.price()}</div>${q('Once you pay and we confirm it, this fee moves to paid on its own.')}</div>`,
    lab('Payment instructions'),
    `<div class="card rows">${frow('Amount to send', a(btn('Copy', { icon: 'copy' }), K.toast('Amount copied')), 'Read from the fee order')}${frow('Reference code', a(btn('Copy', { icon: 'copy' }), K.toast('Reference code copied')), 'SNM51BN2RX')}</div>`,
    q('Include the reference code in your transfer note so we can match it to this fee.'),
    lab('Think this fee is wrong?'),
    K.step(
      'sup-clients-fee-d',
      1,
      pad(q('If this couple did not find you through Setnayan, tell us and we will look at it.'), K.area({ id: 'sup-clients-fee-why', label: 'What happened? (optional)', rows: 2 }), line(sp, a(btn('Dispute this fee', { icon: 'flag' }), K.next('sup-clients-fee-d', 2), K.set('sup-clients-fee-st', 'Disputed · under review', 'warn'), K.toast('Dispute sent to our team')))),
    ),
    K.step('sup-clients-fee-d', 2, pad('<b>You disputed this fee.</b>', q('Our team is reviewing it. You will get a notice here when they decide. The fee stays open until then.'))),
    lab('Payment log'),
    q('Nothing logged yet.'),
  ),
  footer: a(btn('Send your payment', { icon: 'send', rank: 'main', cls: 'cta' }), K.toast('The payment page opens with this amount', { then: 'close' })),
};

// ───────── Contracts: the list, upload one, the opened contract ─────────
const CT_TPL = K.tpl('sup-clients-ct-tpl', K.item(a(row({ lead: ic('file-text'), t: '{{v}}', s: 'Just uploaded', e: st('Draft', 'warn'), chev: true }), K.open('sup-clients-contract')), { s: 'draft' }));
const contracts = {
  id: 'sup-clients-contracts', kind: 'sheet', tab: 'Clients', title: 'Contracts',
  body: col(
    q(`${K.count('sup-clients-ct-list')} contracts · ${K.count('sup-clients-ct-list', 'draft')} draft. A draft is seen only by you; Visible means the couple can open it.`),
    K.list(
      'sup-clients-ct-list',
      [
        K.item(a(row({ lead: ic('file-text'), t: 'Catering package · Dec 12', s: `${CP.n} · Dec 12, 2026`, e: withId(st('Draft', 'warn'), 'sup-clients-ct-st'), chev: true }), K.open('sup-clients-contract')), { s: 'draft' }),
        K.item(row({ lead: ic('file-text'), t: 'Debut cocktail package', s: `${LIM.n} · Jan 9, 2027`, e: st('Visible', 'ok') }), { s: 'visible' }),
        K.item(row({ lead: ic('file-text'), t: 'Birthday buffet', s: `${DELA.n} · Nov 28`, e: st('Visible', 'ok') }), { s: 'visible' }),
      ],
      { emptyWord: 'No contracts yet.' },
    ),
    CT_TPL,
  ),
  footer: a(btn('Upload a contract', { icon: 'upload', rank: 'main', cls: 'cta' }), K.open('sup-clients-contract-new')),
};
const contractNew = {
  id: 'sup-clients-contract-new', kind: 'sheet', tab: 'Clients', title: 'Upload a contract',
  body: col(
    `<div class="card rows">${frow('For which event?', K.select({ id: 'sup-clients-ct-for', options: C.filter((c) => c.s !== 'Done').map((c) => c.p) }), 'Required')}</div>`,
    K.input({ id: 'sup-clients-ct-title', label: 'Contract title · required', placeholder: 'Catering package · Dec 12, 2026', required: true }),
    K.area({ id: 'sup-clients-ct-desc', label: 'Description (optional)', placeholder: 'Brief note for the couple (not on the contract PDF).', rows: 2 }),
    `<div class="card rows">${frow('Contract PDF', a(btn('Choose a PDF', { icon: 'upload' }), K.set('sup-clients-ct-file', 'catering-package.pdf · 1.2 MB')), '<span id="sup-clients-ct-file">PDF only · max 25 MB.</span>')}</div>`,
    q('After upload you can review it. It starts as a draft only you see.'),
  ),
  footer: line(a(btn('Cancel', { icon: 'x' }), K.close()), sp, a(btn('Upload draft', { icon: 'upload', rank: 'main' }), K.submit(), K.add('sup-clients-ct-list', 'sup-clients-ct-title', 'sup-clients-ct-tpl'), K.toast('Draft uploaded. Only you see it.', { then: 'close' }))),
};
const contract = {
  id: 'sup-clients-contract', kind: 'sheet', tab: 'Clients', title: 'Contract',
  body: col(
    `<div><div class="h2">Catering package · Dec 12</div>${q(`For ${CP.n} · Dec 12, 2026`)}</div>`,
    `<div>Buffet dinner with five mains and two stations. Final count by Dec 9.</div>`,
    lab('Contract file'),
    rows(a(wrow('file-text', 'catering-carmina-paolo.pdf', '1.2 MB · PDF · View / download'), K.toast('Contract file opened'))),
    q('Setnayan hosts this PDF for the couple to reference. We do not facilitate signing. Handle signatures outside (email, in person, your own tool) and keep the signed copy with your records.'),
    lab('Share with the couple'),
    K.step(
      'sup-clients-ct',
      1,
      col(
        line(st('Draft (only you see this)', 'warn')),
        q('Right now only you can see this. Make it visible so the couple can view and download it from their dashboard.'),
        a(btn('Make visible to couple', { icon: 'eye', rank: 'main', cls: 'cta' }), K.next('sup-clients-ct', 2), K.set('sup-clients-ct-st', 'Visible', 'ok', 'visible'), K.toast('The couple can see it now')),
        rows(a(row({ lead: ic('x'), t: 'Cancel this contract', s: 'Removes it from the couple’s view', chev: true }), K.next('sup-clients-ct', 3))),
      ),
    ),
    K.step('sup-clients-ct', 2, col(line(st('Visible to couple', 'ok')), q('The couple can see this contract in their dashboard.'), rows(a(row({ lead: ic('x'), t: 'Cancel this contract', s: 'Removes it from the couple’s view', chev: true }), K.next('sup-clients-ct', 3))))),
    K.step(
      'sup-clients-ct',
      3,
      pad(
        '<b>Cancel this contract</b>',
        q('Removes the contract from the couple’s view. The file stays in our records for audit but is not shown anywhere else.'),
        K.area({ id: 'sup-clients-ct-why', label: 'Reason (optional, up to 500 characters)', placeholder: 'Couple changed terms / pricing renegotiated / etc.', rows: 2 }),
        line(a(btn('Keep it', { icon: 'undo-2' }), K.next('sup-clients-ct', 1)), sp, a(btn('Cancel contract', { icon: 'x', cls: 'dngr' }), K.next('sup-clients-ct', 4), K.set('sup-clients-ct-st', 'Cancelled', 'bad', 'cancelled'), K.toast('Contract cancelled'))),
      ),
    ),
    K.step('sup-clients-ct', 4, col(line(st('Cancelled', 'bad')), q('Cancelled today. The couple no longer sees it.'))),
  ),
};

// ───────── Disputes · QR codes ─────────
const disputes = {
  id: 'sup-clients-disputes', kind: 'sheet', tab: 'Clients', title: 'Disputes',
  body: col(
    `<div><b>An open dispute does not count against you.</b>${q('If a couple raises a concern about a booking, a neutral Setnayan team reviews the record first, and you get to add your side before anything is decided.')}</div>`,
    lab(`Your disputes · ${K.count('sup-clients-dis')}`),
    K.list('sup-clients-dis', [K.item(talk(`${DELA.n} · Nov 28`, `“The buffet opened 20 minutes late.”<br>${withId(st('Open · under review', 'warn'), 'sup-clients-dis-st')}`), { s: 'open' })], { emptyWord: 'No disputes. If a couple ever raises one, the team reviews it first.' }),
    K.step(
      'sup-clients-dis-s',
      1,
      col(K.area({ id: 'sup-clients-dis-side', label: 'Your side of the story', placeholder: 'What happened, as you saw it. The team reads this when they decide.', required: true }), a(btn('Send your side', { icon: 'send', rank: 'main', cls: 'cta' }), K.submit(), K.next('sup-clients-dis-s', 2), K.set('sup-clients-dis-st', 'Open · your side is in', 'warn'), K.toast('Your side was sent to the team'))),
    ),
    K.step('sup-clients-dis-s', 2, pad('<b>Your side is in.</b>', q('The team reads it with the record. You will see the outcome here once they rule.'))),
  ),
};
const QR_TPL = K.tpl('sup-clients-qr-tpl', K.item(row({ lead: ic('qr-code'), t: '{{v}}', s: `${st('Waiting', 'warn')} · one-time code · just made`, e: rm('this code', 'Code deleted') }), { s: 'waiting' }));
const qrs = {
  id: 'sup-clients-qrs', kind: 'sheet', tab: 'Clients', title: 'QR codes',
  body: col(
    K.pills('sup-clients-qr', ['Booked', 'Crew']),
    K.view(
      'sup-clients-qr',
      'Booked',
      col(
        q(`One-time codes for a client you booked yourself. They scan it and the booking joins Setnayan. ${K.count('sup-clients-qr-list', 'waiting')} waiting · ${K.count('sup-clients-qr-list', 'used')} used.`),
        K.list(
          'sup-clients-qr-list',
          [
            K.item(row({ lead: ic('qr-code'), t: 'Garcia family', s: `${st('Waiting', 'warn')} · Catering · Feb 20, 2027`, e: rm('the Garcia family code', 'Code deleted') }), { s: 'waiting' }),
            K.item(row({ lead: ic('qr-code'), t: LIM.n, s: `${st('Used', 'ok')} · Cocktail spread · scanned Nov 12` }), { s: 'used' }),
          ],
          { emptyWord: 'No booked codes yet.' },
        ),
        K.input({ id: 'sup-clients-qr-name', label: 'Client’s name for a new code', placeholder: 'e.g. Tan family', enter: 'sup-clients-qr-go' }),
        `<div class="card rows">${frow('Service', K.select({ id: 'sup-clients-qr-svc', options: SHOP.cards.map((c) => c.n) }))}</div>`,
        K.input({ id: 'sup-clients-qr-date', label: 'Agreed event date', type: 'date', value: '2027-04-10' }),
        a(btn('Make the code', { icon: 'qr-code', rank: 'main', cls: 'cta' }), 'id="sup-clients-qr-go"', K.add('sup-clients-qr-list', 'sup-clients-qr-name', 'sup-clients-qr-tpl'), K.toast('Code made. Show it to your client.')),
        QR_TPL,
      ),
      true,
    ),
    K.view(
      'sup-clients-qr',
      'Crew',
      col(
        q(`Crew QR · ${EV.event}. Your crew scan it with any phone; each phone waits for your Allow.`),
        pic('Crew QR', 180),
        line(a(btn('Show', { icon: 'maximize' }), K.toast('QR shown full screen')), a(btn('Share', { icon: 'share-2' }), K.toast('Share sheet opened')), a(btn('Save', { icon: 'download' }), K.toast('QR saved to your phone'))),
        `<div class="card rows">${K.sw({ label: 'Crew QR is on', sub: 'Off: every phone on the crew leaves the Hub', on: true })}</div>`,
        rows(a(wrow('refresh-cw', 'Replace the QR', 'The printed one stops working; phones already in stay in'), K.toast('New crew QR made')), door('users', 'Crew for the day', 'Who may open the Hub', 'sup-clients-hub')),
      ),
    ),
  ),
};

// ───────── a client's event, opened: Carmina & Paolo (the shared door "sup-client") ─────────
const FOLDS = ['To talk about', 'Your parts', 'Your booking', 'New for you', 'All event details'];
const foldPick = (id) => line('<span class="lab">Show</span>', K.select({ id, options: FOLDS, views: id }));
const bookingCard = (c, { next, status, statusId, tone = 'warn', covers, payments, acts = '' }) =>
  col(
    figs([K.peso(c.agreed), 'Price'], [K.peso(c.paid), 'Paid'], [K.peso(c.left), 'Left']),
    next ? `<div class="card pad"><div class="col-g"><div class="rowf"><b style="flex:1;min-width:0">${next}</b>${statusId ? withId(st(status, tone), statusId) : st(status, tone)}</div>${acts}</div></div>` : line(st('All paid', 'ok')),
    covers ? q(`Covers: ${covers}`) : '',
    payments ? rows(door('wallet', 'Open payments', 'Your quotation and payment plan', payments)) : '',
    q('Your own booking only. The hosts’ budget is theirs.'),
  );
const cpBody = col(
  `<div><div class="h2">${CP.n}</div>${q(EVENT_LINE)}</div>`,
  figs([`${G.coming} of ${G.ceiling}`, 'Guests named for you'], [EV.daysToGo, 'Days to go']),
  foldPick('sup-client-fold'),
  K.view(
    'sup-client-fold',
    FOLDS[0],
    `<div class="card rows">${talk(`Second payment · ${K.peso(EV.money.nextDue)}`, 'Due Wed, Dec 9', askInChat())}${talk(`${G.pending} guests still not named`, `${G.coming} named of ${G.ceiling} booked`, askInChat())}${talk(
      'Dessert service has no time yet',
      'Your item on the Schedule',
      askInChat(),
    )}${talk('Move Table 3', 'You asked · still waiting for the hosts', askInChat())}</div>`,
    true,
  ),
  K.view(
    'sup-client-fold',
    FOLDS[1],
    col(
      rows(
        door('users', 'Guests', `Your ${G.coming} guests`, 'sup-clients-part-guests'),
        door('armchair', 'Seats', `${TABLES.length} tables`, 'sup-clients-seats'),
        door('list-checks', 'Schedule', `${MINE.length} items are yours`, 'sup-clients-part-schedule'),
        a(row({ lead: ic('image-down'), t: 'Logo', s: 'The event’s mark, to download', chev: true }), K.toast('Logo saved to your phone')),
        door('palette', 'Mood board', 'The look of the day', 'sup-clients-mood'),
        door('martini', 'Cocktail area', 'Place your booth', 'sup-clients-cocktail', st('Yours: edit', 'acc')),
      ),
      line(q('Need another part of this event?'), sp, askInChat('Ask the hosts')),
    ),
  ),
  K.view(
    'sup-client-fold',
    FOLDS[2],
    bookingCard(CP, {
      next: `Next: Second payment · ${K.peso(EV.money.nextDue)}`,
      status: 'Due Wed, Dec 9',
      statusId: 'sup-client-next',
      covers: QUOTE.map((l) => l[0]).join(' · '),
      payments: 'sup-clients-payments',
      acts: line(
        K.step('sup-client-remind', 1, a(btn('Remind the hosts', { icon: 'bell-ring' }), K.next('sup-client-remind', 2), K.toast('Reminder sent to the hosts'))),
        K.step('sup-client-remind', 2, st('Reminded today', 'ok')),
        askInChat(),
        a(btn('Change due date', { icon: 'calendar-clock' }), K.open('sup-clients-due')),
      ),
    }),
  ),
  K.view(
    'sup-client-fold',
    FOLDS[3],
    rows(
      a(row({ lead: ic('users'), t: `Your guest count is now ${G.coming}`, s: 'Guests · 10 min', chev: true }), K.open('sup-clients-part-guests')),
      a(row({ lead: ic('list-checks'), t: 'Your setup moved to 2:00 PM', s: 'Schedule · 1 h', chev: true }), K.open('sup-clients-part-schedule')),
      a(row({ lead: ic('armchair'), t: 'Table 3 moved', s: 'Seats · Yesterday', chev: true }), K.open('sup-clients-seats')),
    ),
  ),
  K.view(
    'sup-client-fold',
    FOLDS[4],
    col(
      `<div class="card pad">${kvs(['Event', EV.type], ['Date', EV.date], ['Place', `${EV.venue}, ${EV.city}`], ['Hosts', EV.hosts.join(' · ')], ['Your service', CP.service], ['Status', 'Booked'])}</div>`,
      rows(door('panels-top-left', 'Hub', 'Set up your tools for the day', 'sup-clients-hub'), door('file-text', 'Contract', 'Catering package · Dec 12', 'sup-clients-contract')),
    ),
  ),
);
const client = {
  id: 'sup-client', kind: 'rise', tab: 'Clients', title: 'Event Details', sub: `Their event · ${EV.event}`,
  action: a(ib('ellipsis'), K.open('sup-clients-more'), say('More for this client')),
  body: cpBody,
  footer: a(btn('Chat', { icon: 'message-circle', rank: 'main', cls: 'cta' }), K.open('sup-chat-thread')),
};
const more = {
  id: 'sup-clients-more', kind: 'sheet', tab: 'Clients', title: CP.n,
  body: col(
    rows(
      door('wallet', 'Book &amp; Budget', 'Your quotation and payment plan', 'sup-clients-payments'),
      door('folder', 'Files', 'What you and the hosts sent in the chat', 'sup-clients-files'),
      door('panels-top-left', 'Hub', 'Set up your tools for the day', 'sup-clients-hub'),
      door('users', 'Crew for Dec 12', 'Who may open the Hub', 'sup-clients-hub'),
      a(row({ lead: ic('calendar-plus'), t: 'Add to my calendar', s: 'The day and its timed moments', chev: true }), K.toast('Added to your phone’s calendar', { then: 'close' })),
    ),
    `<div class="card rows">${K.sw({ label: 'Mute this chat', sub: 'Only for you' })}</div>`,
    rows(door('flag', 'Report a problem', 'Tell Setnayan about this booking', 'sup-clients-report')),
  ),
};
const payments = {
  id: 'sup-clients-payments', kind: 'sheet', tab: 'Clients', title: 'Book &amp; Budget',
  body: col(
    q(`${CP.n} · your own booking`),
    lab('Payments'),
    rows(PLAN.map(([n, amt, word, tone], i) => row({ t: n, s: withId(st(word, tone), `sup-clients-plan-${i}`), eb: K.peso(amt), e: i === 1 ? a(btn('Mark received', { icon: 'check' }), K.set('sup-clients-plan-1', 'Received today', 'ok'), K.toast('Marked as received')) : '' }))),
    line(a(btn('Change due date', { icon: 'calendar-clock' }), K.open('sup-clients-due')), sp, a(btn('Log a payment', { icon: 'hand-coins' }), K.open('sup-clients-log'))),
    lab('Quotation · locked'),
    `<div class="card pad">${kvs(...QUOTE.map(([n, amt]) => [n, K.peso(amt)]), ['Total', K.peso(CP.agreed)])}</div>`,
    q('The deal was locked in the chat. A change goes to the hosts to agree.'),
  ),
  footer: a(btn('Propose a change', { icon: 'pencil', rank: 'main', cls: 'cta' }), K.open('sup-chat-thread'), K.toast('Write your change in the chat')),
};
const due = {
  id: 'sup-clients-due', kind: 'sheet', tab: 'Clients', title: 'Change due date',
  body: col(
    q(`Second payment · ${K.peso(EV.money.nextDue)} · now due Wed, Dec 9. The hosts must agree to a new date.`),
    K.input({ id: 'sup-clients-due-date', label: 'New due date', type: 'date', required: true }),
    K.area({ id: 'sup-clients-due-why', label: 'A note for the hosts (optional)', rows: 2 }),
  ),
  footer: a(btn('Ask the hosts', { icon: 'send', rank: 'main', cls: 'cta' }), K.submit(), K.set('sup-client-next', 'New date waiting on the hosts', 'warn'), K.toast('Sent. The hosts must agree.', { then: 'close' })),
};
const files = {
  id: 'sup-clients-files', kind: 'sheet', tab: 'Clients', title: 'Files',
  body: col(
    K.search('sup-clients-files-list', 'Search files'),
    K.list(
      'sup-clients-files-list',
      [
        K.item(a(row({ lead: ic('file-text'), t: 'catering-carmina-paolo.pdf', s: 'Contract · from you', chev: true }), K.open('sup-clients-contract'))),
        K.item(a(row({ lead: ic('images'), t: 'menu-tasting.jpg', s: 'Photo · from the hosts · Nov 20', chev: true }), K.toast('Photo opened'))),
        K.item(a(row({ lead: ic('file-text'), t: 'venue-rules.pdf', s: 'File · from the hosts · Nov 22', chev: true }), K.toast('File opened'))),
      ],
      { emptyWord: 'No file matches.' },
    ),
    q('Files live where the chat keeps them.'),
  ),
};
const report = {
  id: 'sup-clients-report', kind: 'sheet', tab: 'Clients', title: 'Report a problem',
  body: col(
    `<div class="card rows">${frow('What is it about?', K.select({ id: 'sup-clients-rep-what', options: ['A payment', 'The hosts cannot be reached', 'A change I did not agree to', 'Something else'] }))}</div>`,
    K.area({ id: 'sup-clients-rep-text', label: 'What happened?', placeholder: 'Tell us in your own words.', required: true }),
    q('It goes to the Setnayan team, not to the hosts.'),
  ),
  footer: a(btn('Send report', { icon: 'send', rank: 'main', cls: 'cta' }), K.submit(), K.toast('Report sent to Setnayan', { then: 'close' })),
};

// ───────── the other four clients, each by its stage ─────────
const quoteSheet = {
  id: 'sup-clients-quote', kind: 'sheet', tab: 'Clients', title: 'Quotation',
  body: col(
    `<div class="card rows">${frow('For', K.select({ id: 'sup-clients-q-for', options: [ANA.p, REYES.p] }))}${frow('Service', K.select({ id: 'sup-clients-q-svc', options: SHOP.cards.map((c) => c.n) }))}</div>`,
    K.input({ id: 'sup-clients-q-amt', label: 'Your price, in pesos', type: 'number', placeholder: 'e.g. 42000', required: true }),
    K.area({ id: 'sup-clients-q-note', label: 'What it covers', placeholder: 'One line per item.', rows: 3 }),
    q('It goes into the chat as a quote card. The booking is made there, when the hosts lock the deal.'),
  ),
  footer: a(btn('Send quote', { icon: 'send', rank: 'main', cls: 'cta' }), K.submit(), K.toast('Quote sent in the chat', { then: 'close' })),
};
const chats = (word = 'Chat', main = true) => a(btn(word, { icon: 'message-circle', rank: main ? 'main' : 'neutral', cls: main ? 'cta' : '' }), K.open('sup-chats'));
const detailsCard = (c, extra = []) => `<div class="card pad">${kvs(['Event', c.type], ['Date', c.date], ['Your service', c.service], ['Status', c.s], ...extra)}</div>`;
const head = (c) => `<div><div class="h2">${c.n}</div>${q(`${c.type} · ${c.date}`)}</div>`;
const others = [
  {
    id: ANA.id, kind: 'rise', tab: 'Clients', title: ANA.n, sub: 'Asked · not booked yet',
    action: a(ib('message-circle'), K.open('sup-chats'), say('Chat')),
    body: col(
      head(ANA),
      lab('Their ask'),
      `<div class="card pad"><div class="col-g"><div>“${ANA.unread}”</div>${q('Today, 9:12 AM · found you in Search')}</div></div>`,
      detailsCard(ANA, [['Guests', 'About 120']]),
      lab('Your booking'),
      `<div class="card pad">${q('No amount is set for this booking yet.')}</div>`,
      `<div class="card rows">${K.sw({ label: 'Mar 13 is open for them', sub: 'Off tells them the day is taken', on: true })}</div>`,
    ),
    footer: a(btn('Send a quote', { icon: 'send', rank: 'main', cls: 'cta' }), K.open('sup-clients-quote')),
  },
  {
    id: LIM.id, kind: 'rise', tab: 'Clients', title: 'Event Details', sub: `Their event · ${LIM.n}`,
    body: col(
      head(LIM),
      lab('To talk about'),
      `<div class="card rows">${talk(`Balance · ${K.peso(LIM.left)}`, 'Due Sat, Jan 2', chats('Ask in chat', false))}</div>`,
      lab('Your parts'),
      rows(row({ lead: ic('users'), t: 'Guests', s: 'One group · the hosts have not filled it yet' }), row({ lead: ic('list-checks'), t: 'Schedule', s: 'The hosts have not built their schedule' }), row({ lead: ic('image-down'), t: 'Logo', s: 'The hosts have not made one yet' })),
      lab('Your booking'),
      bookingCard(LIM, {
        next: `Next: Balance · ${K.peso(LIM.left)}`,
        status: 'Due Sat, Jan 2',
        tone: 'q',
        covers: 'Cocktail spread · two stations',
        acts: line(K.step('sup-clients-lim-r', 1, a(btn('Remind the hosts', { icon: 'bell-ring' }), K.next('sup-clients-lim-r', 2), K.toast('Reminder sent to the hosts'))), K.step('sup-clients-lim-r', 2, st('Reminded today', 'ok'))),
      }),
      lab('All event details'),
      detailsCard(LIM),
    ),
    footer: chats(),
  },
  {
    id: REYES.id, kind: 'rise', tab: 'Clients', title: REYES.n, sub: 'Quote sent · waiting for the hosts',
    body: col(
      head(REYES),
      lab('Your quote'),
      `<div class="card pad"><div class="col-g">${kvs([REYES.service, K.peso(REYES.quote)], ['Sent', 'Dec 3'])}<div class="rowf">${st('Waiting for the hosts', 'warn')}${sp}${a(btn('Change the quote', { icon: 'pencil' }), K.open('sup-clients-quote'))}</div></div></div>`,
      lab('Your booking'),
      `<div class="card pad">${q('No amount is set for this booking yet. It is set when the hosts lock the deal.')}</div>`,
      lab('All event details'),
      detailsCard(REYES, [['Guests', 'About 40']]),
    ),
    footer: chats(),
  },
  {
    id: DELA.id, kind: 'rise', tab: 'Clients', title: 'Event Details', sub: `Their event · ${DELA.n}`,
    body: col(
      head(DELA),
      lab('To talk about'),
      `<div class="card pad">${q('Nothing to raise with the hosts.')}</div>`,
      lab('Your booking'),
      bookingCard(DELA, { covers: 'Filipino buffet · 4 mains' }),
      lab('After the event'),
      rows(wdoor('scale', 'A dispute is open on this booking', 'Add your side before anything is decided', 'sup-clients-disputes')),
      lab('All event details'),
      detailsCard(DELA),
    ),
    footer: chats(),
  },
];

// ───────── Their event, one part alone: Guests · Schedule · Seats ─────────
const partGuests = {
  id: 'sup-clients-part-guests', kind: 'sheet', tab: 'Clients', title: 'Guests',
  body: col(
    THEIR,
    line(st('View', 'q'), q('One group · Reception guests')),
    figs([G.coming, 'Coming'], [G.pending, 'No answer yet'], [G.declined, 'Can’t come']),
    `<div class="card pad">${kvs(['Guests on the list', G.all], ['Ceiling if every pending shows', G.ceiling], ['Kids meals', '0'], ['Dietary notes', '1'])}</div>`,
    q('Counts only. Guest names stay with the hosts.'),
    line(sp, askInChat()),
  ),
};
const partSchedule = {
  id: 'sup-clients-part-schedule', kind: 'sheet', tab: 'Clients', title: 'Schedule',
  body: col(
    THEIR,
    q(`${EV.date} · ${MINE.length} items are yours`),
    `<div class="card rows">${row({ t: MINE[0][1], s: MINE[0][0], e: st('Yours', 'acc') })}${EV.schedule
      .map(([t, n]) => (n === 'Reception' ? row({ t: n, s: t }) + row({ t: MINE[1][1], s: `${MINE[1][0]} · with Reception`, e: st('Yours', 'acc') }) : row({ t: n, s: t })))
      .join('')}${frow(`${MINE[2][1]}<small>Yours · no time yet</small>`, K.select({ id: 'sup-clients-dessert', options: ['No time yet', '6:00 PM', '6:30 PM', '7:00 PM'] }))}</div>`,
    q('You change only your own items. The hosts see a new time and agree to it.'),
  ),
  footer: a(btn('Send my times to the hosts', { icon: 'send', rank: 'main', cls: 'cta' }), K.toast('Sent. The hosts must agree.', { then: 'close' })),
};
const seats = {
  id: 'sup-clients-seats', kind: 'sheet', tab: 'Clients', title: 'Seat plan',
  body: col(
    THEIR,
    line(st('View only', 'q'), q('You can look, not move.')),
    q(`The couple’s published floor plan: ${TABLES.length} tables, ${SEATED} guests seated. Counts only; guest names stay private.`),
    pic('Floor plan · stage on top · three round tables · your pin by the service door', 200),
    `<div class="card pad"><b>Your spot: Buffet line</b>${q('Service side · marked on the map')}</div>`,
    lab('Covers per table'),
    rows(TABLES.map((t) => row({ t: t.t, s: 'Round table · 10 seats', e: `${t.n} of 10 seated` }))),
    q('Cocktail area · live during Photos, 4:30 PM.'),
    line(sp, askInChat('Ask to move a table')),
  ),
};

// ───────── Mood board (as the earlier frame in this set has it) ─────────
const LANES = ['Catering · yours to add to', 'Flowers · for their florist', 'The room · for their stylist', 'Palette', 'Reception design', 'More inspirations'];
const dot = (name) => `<span style="display:flex;flex-direction:column;align-items:center;gap:4px;flex:1;min-width:0"><span class="ph" style="width:36px;height:36px;border-radius:999px"></span><span class="lab">${name}</span></span>`;
const SUG_TPL = K.tpl('sup-clients-sug-tpl', K.item(row({ lead: ic('images'), t: '{{v}}', s: `${st('Waits to be kept', 'warn')} · sent just now`, e: rm('this photo', 'Photo taken back') })));
const mood = {
  id: 'sup-clients-mood', kind: 'rise', tab: 'Clients', title: 'Mood board', sub: `Their event · ${EV.event}`,
  body: col(
    `<div>${q(`${EV.date} · ${EV.venue}`)}<div>You can add photos to Catering.</div>${q('Garden romance · Last updated by the couple Nov 28, 2026')}</div>`,
    `<div class="card pad"><div class="col-g">${lab('Sign-off')}<div><b>Backdrop</b>${q('2 days left to answer')}</div>${K.step(
      'sup-clients-sign',
      1,
      line(a(btn('I’ll build this', { icon: 'check', rank: 'main' }), K.next('sup-clients-sign', 3), K.toast('Answer sent to the couple')), a(btn('Not as designed', { icon: 'x' }), K.next('sup-clients-sign', 2))),
    )}${K.step(
      'sup-clients-sign',
      2,
      col(K.area({ id: 'sup-clients-sign-why', label: 'Why not as designed?', placeholder: 'What would change, in a line or two.', rows: 2 }), line(a(btn('Back', { icon: 'undo-2' }), K.next('sup-clients-sign', 1)), sp, a(btn('Send my reason', { icon: 'send' }), K.next('sup-clients-sign', 4), K.toast('Reason sent to the couple')))),
    )}${K.step('sup-clients-sign', 3, line(st('You said: I’ll build this', 'ok')))}${K.step('sup-clients-sign', 4, line(st('You said: Not as designed', 'warn')))}</div></div>`,
    pad(lab('Your main palette'), `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px 8px">${['Dominant', 'Supporting', 'Accent', 'Neutral', 'Accent 2'].map(dot).join('')}</div>`, q('The couple’s five colours. Shown, not changeable here.')),
    line('<span class="lab">Part</span>', K.select({ id: 'sup-clients-lane', options: LANES, views: 'sup-clients-lane' })),
    K.view(
      'sup-clients-lane',
      LANES[0],
      col(
        q('Follows Neutral'),
        K.list('sup-clients-sug', [], { emptyWord: 'No photos yet.' }),
        K.input({ id: 'sup-clients-sug-name', label: 'Name the photo you suggest', placeholder: 'e.g. Three-tier, sugar flowers', enter: 'sup-clients-sug-go' }),
        line(sp, a(btn('Suggest a photo', { icon: 'plus' }), 'id="sup-clients-sug-go"', K.add('sup-clients-sug', 'sup-clients-sug-name', 'sup-clients-sug-tpl'), K.toast('Sent. It waits for the couple to keep it.'))),
        SUG_TPL,
      ),
      true,
    ),
    K.view('sup-clients-lane', LANES[1], col(line(st('Look only', 'q'), q('Bouquets · Centrepieces · Accents')), grid3(pic('Bouquet', 96), pic('Centrepiece', 96), pic('Accents', 96)))),
    K.view('sup-clients-lane', LANES[2], col(line(st('Look only', 'q'), q('Stage · Ceiling · Walls and more')), grid3(pic('Stage', 96), pic('Ceiling', 96), pic('Walls', 96)))),
    K.view('sup-clients-lane', LANES[3], `<div class="card pad">${kvs(['Bride', 'Ivory'], ['Groom', 'Charcoal'], ['Wedding Party (all)', 'Sage'], ['Plain guests', 'Neutrals · no white'])}</div>`),
    K.view('sup-clients-lane', LANES[4], col(q('Ceiling, backdrop, stage, tables, entrance'), grid3(pic('Backdrop', 96), pic('Tables', 96), pic('Entrance', 96)))),
    K.view('sup-clients-lane', LANES[5], col(q('6 photos'), grid3(...Array.from({ length: 6 }, (_, i) => pic(`Photo ${i + 1}`, 96))))),
  ),
};

// ───────── Cocktail area · From your camera · Challenge photos ─────────
const BOOTH_TPL = K.tpl('sup-clients-booth-tpl', K.item(row({ lead: ic('map-pin'), t: '{{v}}', s: 'Placed in the cocktail area · just now', e: rm('this booth', 'Booth removed') })));
const cocktail = {
  id: 'sup-clients-cocktail', kind: 'sheet', tab: 'Clients', title: 'Cocktail Area',
  body: col(
    THEIR,
    line(st('Yours: edit', 'acc')),
    q('Arrange the cocktail / waiting area: place the booths and the signs. The couple sees your changes on their blueprint.'),
    pic('Cocktail area · booths and signs · the reception tables are grey, counts only', 180),
    K.list(
      'sup-clients-booths',
      [
        K.item(row({ lead: ic('pencil'), t: 'Dessert Station', s: 'Your booth', e: rm('Dessert Station', 'Dessert Station removed') })),
        K.item(row({ lead: ic('map-pin'), t: 'Photo Booth', s: 'Another supplier’s booth' })),
        K.item(row({ lead: ic('map-pin'), t: 'Mobile Bar', s: 'Another supplier’s booth' })),
        K.item(row({ lead: ic('signpost'), t: 'Restrooms', s: 'Sign', e: rm('the Restrooms sign', 'Sign removed') })),
      ],
      { emptyWord: 'Nothing placed yet.' },
    ),
    K.input({ id: 'sup-clients-serves', label: 'What does Dessert Station serve?', value: 'Leche flan cups and turon bites', placeholder: 'e.g. Espresso martinis and mocktails' }),
    line(q('Guests see this when they tap your booth in the 3D venue walk.'), sp, a(btn('Save', { icon: 'check' }), K.toast('Saved. Guests see it on your booth.'))),
    K.input({ id: 'sup-clients-booth-name', label: 'A new booth or sign', placeholder: 'e.g. Coffee cart', enter: 'sup-clients-booth-go' }),
    line(sp, a(btn('Add booth', { icon: 'plus', rank: 'main' }), 'id="sup-clients-booth-go"', K.add('sup-clients-booths', 'sup-clients-booth-name', 'sup-clients-booth-tpl'), 'data-at="end"', K.toast('Placed in the room'))),
    q('Changes save as you go. The couple can turn supplier editing off at any time, and the reception layout is theirs alone.'),
    BOOTH_TPL,
  ),
};
const STAGE_TPL = K.tpl('sup-clients-stage-tpl', K.item(row({ lead: ic('images'), t: '{{v}}', s: `${st('Staged', 'q')} · not sent yet`, e: rm('this shot', 'Shot removed') }), { s: 'staged' }));
const camera = {
  id: 'sup-clients-camera', kind: 'sheet', tab: 'Clients', title: 'From your camera',
  body: col(
    THEIR,
    line(q(`Add a few of your favourite shots from ${EV.event}: up to 3 photos and 3 short clips.`), a(ib('info'), K.toast('They show in a “From your suppliers” strip on the couple’s Story.'), say('About From your camera'))),
    lab('Already on their Story'),
    K.list(
      'sup-clients-story',
      [
        K.item(row({ lead: `<span class="ph" style="width:44px;height:44px;flex:none"></span>`, t: 'Dessert table', s: st('Live on their Story', 'ok'), e: rm('this photo', 'Photo removed') }), { s: 'live' }),
        K.item(row({ lead: `<span class="ph" style="width:44px;height:44px;flex:none"></span>`, t: 'Carving station', s: st('Checking…', 'warn'), e: rm('this photo', 'Photo removed') }), { s: 'live' }),
      ],
      { emptyWord: 'Nothing added yet.' },
    ),
    lab(`Add to their Story · ${K.count('sup-clients-story', 'staged')} staged`),
    K.input({ id: 'sup-clients-caption', label: 'Caption for the next shot', placeholder: 'e.g. The buffet line at golden hour', enter: 'sup-clients-stage-go' }),
    line(a(btn('Add photos', { icon: 'images' }), 'id="sup-clients-stage-go"', K.add('sup-clients-story', 'sup-clients-caption', 'sup-clients-stage-tpl'), 'data-at="end"'), a(btn('Add a clip (≤5s)', { icon: 'clapperboard' }), K.toast('Clips loop as a boomerang. Pick one from your phone.'))),
    STAGE_TPL,
  ),
  footer: a(btn('Submit to their Story', { icon: 'send', rank: 'main', cls: 'cta' }), K.toast('Submitted. They go up after the automatic check.', { then: 'close' })),
};
const shot = (w) => a(`<div class="ph" style="aspect-ratio:1"><span class="pl">${w}</span></div>`, K.toast('Photo opened full size'));
const challenge = {
  id: 'sup-clients-challenge', kind: 'sheet', tab: 'Clients', title: 'Challenge photos',
  body: col(
    THEIR,
    line(st('9 shared', 'ok')),
    q('Guest photos and videos from the challenges you sponsored: only the ones a guest chose to share with you. Yours to use.'),
    line('<b>Snap the dessert table</b>', sp, q('6 shared shots')),
    grid3(...['Photo', 'Photo', 'Clip', 'Photo', 'Photo', 'Clip'].map(shot)),
    line('<b>Toast with the couple</b>', sp, q('3 shared shots')),
    grid3(...['Photo', 'Clip', 'Photo'].map(shot)),
  ),
};

// ───────── Production sheet (the caterer's): live counts × your own portion rules ─────────
const up = (n) => Math.ceil(n);
const RULES = [
  ['Rice', '0.35 kg +10%', 'All guests · Expected (+maybe)', G.coming, `${up(0.35 * G.coming * 1.1)} kg`],
  ['Lechon', '0.25 kg +5%', 'Reception · Confirmed', G.coming, `${up(0.25 * G.coming * 1.05)} kg`],
  ['Fish fillet', '0.2 kg', 'Fish · confirmed', 1, `${up(0.2)} kg`],
  ['Canapés', '6 pcs +10%', 'Cocktails · Expected (+maybe)', G.coming, `${up(6 * G.coming * 1.1)} pcs`],
];
/** One portion rule: its name, its working on the second line (it wraps), the total and the delete at the right. */
const ruleRow = (n, working, total, word) => K.item(`<div class="row"><div style="flex:1;min-width:0"><b>${n}</b><div class="q">${working}</div></div>${total ? `<b style="flex:none">${total}</b>` : ''}${rm('this rule', word)}</div>`);
const RULE_TPL = K.tpl('sup-clients-rule-tpl', ruleRow('{{v}}', `Whole event · Confirmed · ${G.coming}`, '', 'Rule deleted'));
const production = {
  id: 'sup-clients-production', kind: 'sheet', tab: 'Clients', title: 'Production sheet',
  body: col(
    THEIR,
    q('Live counts from the couple’s guest list × your own per-head portion rules. Counts only: guest names never cross. Last RSVP movement: Dec 6, 2026, 9:14 AM.'),
    line(st(`Provisional · ${G.pending} pending`, 'warn'), sp, a(btn('Print production sheet', { icon: 'printer' }), K.toast('Sent to your printer'))),
    figs([G.coming, 'Confirmed<br>attending now'], [G.coming, 'Expected<br>plus maybes'], [G.ceiling, 'Ceiling<br>if every pending shows']),
    line(`<b>Ingredient totals</b>`, sp, a(btn('Add a portion rule', { icon: 'plus', rank: 'main' }), K.open('sup-clients-rule'))),
    K.list('sup-clients-rules', RULES.map(([n, per, who, pax, total]) => ruleRow(n, `${per} · ${who} · ${pax}`, total, `${n} rule deleted`)), { emptyWord: 'No portion rules yet. Add your first: how much rice per guest, and a buffer on top.' }),
    q('Rules are saved to your business and reused on every booked event.'),
    lab('Meal mix (confirmed)'),
    `<div class="card pad">${kvs(['Chicken', 3], ['Beef', 2], ['Fish', 1], ['Vegetarian', 0], ['Kids meal', 0], ['Not specified yet', 0])}</div>`,
    q('1 guest has a dietary restriction note. Ask the couple for specifics.'),
    lab('Headcount per part of the day'),
    `<div class="card pad">${kvs(['Ceremony', `${G.coming} / ${G.ceiling} max`], ['Cocktails', `${G.coming} / ${G.ceiling} max`], ['Reception', `${G.coming} / ${G.ceiling} max`])}</div>`,
    lab('Crew meals · 9'),
    `<div class="card pad">${kvs(['Studio Uno', '4 meals'], ['Tinig Strings', '5 meals'])}${q('The suppliers the couple marked as fed by you.')}</div>`,
    RULE_TPL,
  ),
};
const rule = {
  id: 'sup-clients-rule', kind: 'sheet', tab: 'Clients', title: 'Add a portion rule',
  body: col(
    K.input({ id: 'sup-clients-rule-item', label: 'Item', placeholder: 'Item, e.g. Rice', required: true }),
    `<div class="rowf" style="align-items:flex-start">${grow(K.input({ id: 'sup-clients-rule-qty', label: 'Per guest', type: 'number', placeholder: 'Qty per guest' }))}${grow(K.input({ id: 'sup-clients-rule-unit', label: 'Unit', placeholder: 'Unit, e.g. kg' }))}</div>`,
    `<div class="card rows">${frow('Only these meals', K.select({ id: 'sup-clients-rule-meal', options: ['All guests', 'Beef', 'Chicken', 'Fish', 'Vegetarian', 'Vegan', 'Kids meal', 'No preference'] }))}${frow('Part', K.select({ id: 'sup-clients-rule-part', options: ['Whole event', 'Ceremony only', 'Cocktails only', 'Reception only'] }))}${frow(
      'Count',
      K.select({ id: 'sup-clients-rule-count', options: ['Confirmed', 'Expected (+maybe)', 'Ceiling (+pending)'] }),
    )}</div>`,
    K.input({ id: 'sup-clients-rule-buf', label: 'Buffer %', type: 'number', value: '0' }),
  ),
  footer: a(btn('Save rule', { icon: 'check', rank: 'main', cls: 'cta' }), K.submit(), K.add('sup-clients-rules', 'sup-clients-rule-item', 'sup-clients-rule-tpl'), 'data-at="end"', K.toast('Rule saved', { then: 'close' })),
};

// ───────── Hub: set up each booked event (Set up · Crew · The event's pages) ─────────
const TOOLS = [['Production sheet', 'Per-part pax and your portion math.', true], ['Papic capture', 'Shoot photos and clips of the event you’re working.', true], ['Find a guest’s seat', 'Scan their pass: their table shows.', true], ['Hand over to the couple', 'Mark your deliverable done and let the couple acknowledge it.', true], ['Review QR', 'A QR that sends your couple to confirm delivery and rate the booking.', false]];
const hub = {
  id: 'sup-clients-hub', kind: 'rise', tab: 'Clients', title: 'Hub', sub: `${EV.event} · ${EV.date}`,
  body: col(
    K.pills('sup-clients-hub-v', ['Set up', 'Crew', 'The event’s pages']),
    K.view(
      'sup-clients-hub-v',
      'Set up',
      col(
        pad('<b>Open the Hub</b>', q('The Hub is its own page for this event: only your tools for the day. Set up here feeds it.'), a(btn('Open the Hub', { icon: 'arrow-up-right', rank: 'main', cls: 'cta' }), K.open('sup-clients-day'))),
        `<div class="card rows">${frow('Post an update', K.select({ id: 'sup-clients-post', options: ['On our way', 'Setting up', 'Ready to serve', 'Packing up'] }), 'The hosts see it on their Today')}${`<div class="rowf" style="padding:8px 14px">${sp}${a(btn('Post update', { icon: 'megaphone' }), K.toast('Posted to the hosts'))}</div>`}</div>`,
        lab('Your tools for this event'),
        `<div class="card rows">${TOOLS.map(([t, s, on]) => K.sw({ label: t, sub: s, on })).join('')}</div>`,
        lab('Run of show'),
        rows(EV.schedule.map(([t, n]) => row({ t: n, s: t })), door('list-checks', 'Their schedule', `${MINE.length} items are yours`, 'sup-clients-part-schedule')),
      ),
      true,
    ),
    K.view(
      'sup-clients-hub-v',
      'Crew',
      col(
        lab(`Crew for the day · ${K.count('sup-clients-crew')} phones`),
        K.list(
          'sup-clients-crew',
          [
            K.item(row({ lead: ic('smartphone'), t: SHOP.team[1][0], s: `${SHOP.team[1][1]} · ${st('In the Hub', 'ok')}`, e: rm(SHOP.team[1][0], 'Removed from the crew') })),
            K.item(row({ lead: ic('smartphone'), t: 'Nonoy Cruz', s: `Waiter · ${withId(st('Waiting', 'warn'), 'sup-clients-crew-w')}`, e: a(btn('Allow', { icon: 'check' }), K.set('sup-clients-crew-w', 'In the Hub', 'ok'), K.toast('Nonoy is in the Hub')) })),
          ],
          { emptyWord: 'No phones yet. Show them the QR below.' },
        ),
        pic('Crew QR', 160),
        q('Hold it up. Each phone that scans waits for your Allow.'),
        rows(door('qr-code', 'Crew QR', 'Show · Share · Save · Replace', 'sup-clients-qrs')),
      ),
    ),
    K.view(
      'sup-clients-hub-v',
      'The event’s pages',
      rows(
        door('users', 'Guests', 'One group · Reception guests', 'sup-clients-part-guests', 'View'),
        door('armchair', 'Seats', `${TABLES.length} tables`, 'sup-clients-seats', 'View'),
        door('list-checks', 'Schedule', 'See all · edit your items', 'sup-clients-part-schedule', 'Yours: edit'),
        door('palette', 'Mood board', 'The look of the day', 'sup-clients-mood', 'View'),
        door('martini', 'Cocktail area', 'Place your booth in their room', 'sup-clients-cocktail', 'Yours: edit'),
      ),
    ),
  ),
};

// ───────── On the day: the day-of console · the Papic desk · the review QR ─────────
const STEP_TPL = K.tpl('sup-clients-step-tpl', K.item(a(row({ lead: ic('circle'), t: '{{v}}', s: 'Added by you' }), K.check()), { s: 'open' }));
const day = {
  id: 'sup-clients-day', kind: 'rise', tab: 'Clients', title: `Hub · ${EV.event}`, sub: `${EV.date} · in ${EV.daysToGo} days`,
  action: a(ib('message-circle'), K.open('sup-chat-thread'), say('Chat with the hosts')),
  body: col(
    figs([MINE[0][0], `first · ${MINE[0][1]}`], [EV.schedule[0][0], `next · ${EV.schedule[0][1]}`], [`${G.coming}/${G.all}`, 'coming (RSVP)']),
    line(q('Saved for the day'), sp, a(btn('Update now', { icon: 'refresh-cw' }), K.toast('Counts and schedule updated'))),
    `<div class="card pad"><div class="h2">${EV.event}</div>${q(EV.venue)}<div><b>In ${EV.daysToGo} days</b> · ${MINE[0][1]} at ${MINE[0][0]}</div>${q('Following the couple’s program')}</div>`,
    line('<span class="lab">View</span>', K.select({ id: 'sup-clients-day-v', options: ['The Day', 'Scanner', 'Announce'], views: 'sup-clients-day-v' })),
    K.view(
      'sup-clients-day-v',
      'The Day',
      col(
        lab('Your items on the schedule'),
        rows(MINE.map(([t, n]) => row({ t: n, s: t || 'No time yet', e: st('Yours', 'acc') })), door('list-checks', 'The whole schedule', `${EV.schedule.length} moments from the hosts`, 'sup-clients-part-schedule')),
        lab('Headcount'),
        `<div class="card pad"><b>${G.coming} / ${G.all} attending</b>${q(`Pulled live from RSVPs · ${G.pending} still to answer`)}</div>`,
        lab('Covers per table'),
        rows(TABLES.map((t) => row({ t: t.t, s: 'Round table · 10 seats', e: `${t.n} seated` })), door('armchair', 'Seat plan', 'Where each table sits, and your spot', 'sup-clients-seats')),
        lab(`Set-up · ${K.count('sup-clients-setup', 'done')} of ${K.count('sup-clients-setup')} done`),
        K.list(
          'sup-clients-setup',
          [['Buffet line and chafing dishes in place', 'By 2:00 PM'], ['Five mains plated and labelled', 'By 4:30 PM'], ['Waiters briefed on the tables', 'By 4:45 PM'], ['Dessert Station stocked', 'Before dessert service']].map(([t, s], i) =>
            K.item(a(row({ lead: ic(i === 0 ? 'circle-check-big' : 'circle'), t, s }), K.check(), i === 0 ? 'class="row done"' : ''), { s: i === 0 ? 'done' : 'open' }),
          ),
          { emptyWord: 'No set-up steps.' },
        ),
        K.input({ id: 'sup-clients-step-name', label: 'Add a set-up step', placeholder: 'e.g. Ice delivered', enter: 'sup-clients-step-go' }),
        line(sp, a(btn('Add step', { icon: 'plus' }), 'id="sup-clients-step-go"', K.add('sup-clients-setup', 'sup-clients-step-name', 'sup-clients-step-tpl'), 'data-at="end"')),
        lab('Your tools'),
        rows(
          wdoor('chef-hat', 'Production sheet', 'Per-part pax and your portion math.', 'sup-clients-production'),
          wdoor('camera', 'Papic capture', 'Shoot photos and clips of the event you’re working.', 'sup-clients-papic'),
          wdoor('clapperboard', 'From your camera', 'Your shots on their Story', 'sup-clients-camera'),
          wdoor('trophy', 'Challenge photos', 'What guests shared with you · 9 shared', 'sup-clients-challenge'),
          a(wrow('handshake', 'Hand over to the couple', withId(st('Not started yet', 'q'), 'sup-clients-hand')), K.set('sup-clients-hand', 'Marked done · waiting for the couple', 'warn'), K.toast('Marked done. The couple will be asked to confirm.')),
          wdoor('qr-code', 'Review QR', 'Sends your couple to confirm delivery and rate the booking.', 'sup-clients-review'),
        ),
        STEP_TPL,
      ),
      true,
    ),
    K.view(
      'sup-clients-day-v',
      'Scanner',
      pad('<b>Find a guest’s seat</b>', q('Scan their pass: their table shows.'), pic('Camera · point at a guest’s QR pass', 160), line(withId(st('Nothing scanned yet', 'q'), 'sup-clients-scan'), sp, a(btn('Scan a pass', { icon: 'scan-line' }), K.set('sup-clients-scan', 'Table 1 · seat taken', 'ok'), K.toast('Pass read: Table 1')))),
    ),
    K.view('sup-clients-day-v', 'Announce', pad('<b>Announce</b>', q('The hosts and their coordinator announce. Ask them in this event’s chat.'), line(sp, askInChat()))),
  ),
};
const papic = {
  id: 'sup-clients-papic', kind: 'rise', tab: 'Clients', title: 'Papic capture', sub: `${EV.event} · the camera opens on the day itself`,
  body: col(
    K.step(
      'sup-clients-papic-s',
      1,
      col(
        '<div class="h2">Before you shoot</div>',
        rows(
          wrow('badge-check', 'You have the couple’s go-ahead', 'To shoot at this event.', false),
          wrow('camera', 'Only candid event moments', 'No nudity, harassment, or anything a guest hasn’t agreed to.', false),
          wrow('trash-2', 'Guests can ask you to delete a shot', 'The always-on filter also removes explicit content.', false),
          wrow('lock', 'Your captures stay in your shop’s event photos', 'Location is never stored.', false),
        ),
        a(btn('Agree &amp; open camera', { icon: 'camera', rank: 'main', cls: 'cta' }), K.next('sup-clients-papic-s', 2)),
      ),
    ),
    K.step(
      'sup-clients-papic-s',
      2,
      col(
        q('Shown here as on Dec 12.'),
        pic('Camera · tap photo · hold for a 10s clip', 260),
        line(q(`${K.count('sup-clients-shots')} shot`), sp, a(ib('circle-dot', 'fill'), K.toast('Photo saved'), say('Take a photo')), a(ib('switch-camera'), K.toast('Camera flipped'), say('Flip camera')), sp, q('48 left')),
        lab('What you’ve shot'),
        K.list('sup-clients-shots', [K.item(row({ lead: `<span class="ph" style="width:44px;height:44px;flex:none"></span>`, t: 'Photo', s: 'Buffet line · just now', e: rm('this shot', 'Shot deleted') }))], { emptyWord: 'Nothing shot yet.' }),
        lab('Papic credits'),
        `<div class="card rows">${frow('48 left to spend', '', 'For this event')}${frow('Credits pack', K.price(), 'Name and price read from the catalogue')}${frow('Pay with', K.select({ id: 'sup-clients-papic-pay', options: ['GCash', 'Maya', 'Card'] }))}<div class="rowf" style="padding:8px 14px">${sp}${a(btn('Buy this pack', { icon: 'wallet' }), K.toast('The payment page opens for this pack'))}</div></div>`,
        lab('Your private portfolio'),
        pad(q('Only you see this album. A photo you put on your page goes up after the guests’ notice.'), line(sp, a(btn('Import a photo · 1 credit', { icon: 'image-down' }), K.toast('Photo imported to your portfolio')))),
      ),
    ),
  ),
};
const review = {
  id: 'sup-clients-review', kind: 'sheet', tab: 'Clients', title: 'Review QR',
  body: col(pic('Review QR · Lira Catering at this event', 200), q('A guest who scans it lands on the review form for your shop at this event.'), line(a(btn('Show full screen', { icon: 'maximize' }), K.toast('QR shown full screen')), sp, a(btn('Print', { icon: 'printer', rank: 'main' }), K.toast('Sent to your printer')))),
};

export const panels = [client, more, payments, due, files, report, ...others, quoteSheet, partGuests, partSchedule, seats, mood, cocktail, camera, challenge, production, rule, hub, day, papic, review, settings, sortSheet, monthSheet, addClient, money, logPay, fees, fee, contracts, contractNew, contract, disputes, qrs];
