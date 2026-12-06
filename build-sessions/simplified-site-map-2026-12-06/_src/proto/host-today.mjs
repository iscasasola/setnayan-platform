// Host › Today. The tab is the approved drawing (today_planners_2026-12-03, v7): the event on top as five facts, each a door
// (days to go · coming · to pay · next on the schedule · your plan), then "Needs you today". Every old page behind Today
// opens on top of it and closes back: Budget, Schedule, the date pages, Documents (Paperwork · Supplier contracts ·
// Your services), Recent activity, Close out the day, Refer a couple, Nikah essentials, Event Details and its fields.
// Words are copied from apps/web/app/dashboard/[eventId]/… and from the approved drawings. Drawings only: no app code.
import * as K from './kit.mjs';
const { a, btn, ib, st, row, rows, ic } = K;

const S = K.SAMPLE;
const M = S.money;
const php = (n) => K.peso(n);
const num = (n) => Number(n).toLocaleString('en-PH');
const sum = (list, key) => list.reduce((t, x) => t + (x[key] || 0), 0);

// ───────── small pieces ─────────
const q = (words) => `<p class="q" style="margin:0">${words}</p>`;
const kv = (k, v) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`;
const head = (word, count = '', end = '') =>
  `<div class="rowf"><b class="h3">${word}</b>${count ? `<span class="q">${count}</span>` : ''}<span class="sp"></span>${end}</div>`;
const lead = (icon) => `<span style="flex:none;display:grid;place-items:center;width:24px">${ic(icon, 22)}</span>`;
/** A row whose title may run to two lines (a to-do reads in full). */
const wrow = ({ t, s = '', icon = '', e = '', chev = false }) =>
  `<div class="row">${icon ? lead(icon) : ''}<div class="t"><b style="white-space:normal">${t}</b>${s ? `<span style="white-space:normal">${s}</span>` : ''}</div>${e ? `<div class="e">${e}</div>` : ''}${chev ? ic('chevron-right', 18) : ''}</div>`;
const trash = (word) => a(ib('trash-2'), K.remove(word), 'aria-label="Remove"');
const frow = (label, answer, small = '') => `<div class="frow"><div class="l">${label}${small ? `<small>${small}</small>` : ''}</div>${answer}</div>`;
const ans = (word) => `<span class="ans">${word}</span>`;
const pick = (label, id, options, on = options[0]) => `<div class="pf"><span class="lab">${label}</span>${K.select({ id, options, on })}</div>`;
const link = (word, act, icon = '') => a(btn(word, { rank: 'link', icon }), act);
/** A view or a step keeps the house 12 px gap between its blocks. */
const view = (name, label, html, on = false) => K.view(name, label, `<div class="col-g">${html}</div>`, on);
const step = (name, n, html) => K.step(name, n, `<div class="col-g">${html}</div>`);
const main = (word, icon, ...acts) => a(btn(word, { icon, rank: 'main', cls: 'cta' }), ...acts);

// ───────── the sample event, read once ─────────
const PLAN = 'Event Pro';
const RITE = 'Civil ceremony';
const coming = S.guests.filter((g) => g.s === 'coming').length;
const toInvite = S.guests.filter((g) => g.s === 'toinvite').length;
const [nextTime, nextName] = S.schedule[0];

// Booked suppliers and what each still owes. Each plan below ends on the supplier's own owed amount.
const PAY_PLAN = {
  'Lira Catering': { on: 'Nov 20', how: 'Bank transfer', due: [['Dec 9', 'in 3 days', 'Second payment', M.nextDue], ['Dec 12', 'in 6 days', 'Balance', null]] },
  'Studio Uno': { on: 'Nov 15', how: 'GCash', due: [['Dec 11', 'in 5 days', 'Balance', null]] },
  'Tinig Strings': { on: 'Nov 28', how: 'GCash', due: [] },
};
const B = S.suppliers.filter((s) => s.s === 'Booked').map((s) => {
  const p = PAY_PLAN[s.n] || { on: 'Nov 20', how: 'GCash', due: [] };
  const owed = s.agreed - s.paid; let left = owed;
  const due = p.due.map(([date, when, what, amt]) => { const v = amt ?? left; left -= v; return { date, when, what, amt: v }; });
  return { ...s, owed, due, on: p.on, how: p.how };
});
const supOwed = sum(B, 'owed');
// Your expenses hold the rest of the agreed money, so the page's totals are the kit's own: agreed = paid + still owed.
const expTotal = M.stillOwed - supOwed;
const EXP = [
  { n: S.venue, cat: 'Venue', amt: expTotal - 14000, date: 'Dec 10', when: 'in 4 days' },
  { n: 'Wedding rings', cat: 'Attire', amt: 14000, date: '', when: '' },
];
if (sum(B, 'agreed') + expTotal !== M.agreed || sum(B, 'paid') !== M.paid || M.agreed !== M.paid + M.stillOwed) throw new Error('host-today: the sample money no longer adds up');
const HOW = ['GCash', 'Bank transfer', 'Cash', 'Card'];

// ══════════════════════════ THE TAB ══════════════════════════
const fact = (value, label, span, act, edge = '') =>
  `<div ${act} role="button" style="grid-column:span ${span};min-width:0;padding:12px 14px;display:flex;flex-direction:column;gap:2px;${edge}"><b class="h2" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${value}</b><span class="q rowf" style="gap:2px">${label}${ic('chevron-right', 14)}</span></div>`;
const L = 'border-left:1px solid var(--line);';
const T = 'border-top:1px solid var(--line);';
const facts = `<div class="card" style="display:grid;grid-template-columns:repeat(6,minmax(0,1fr))">
${fact(S.daysToGo, 'days to go', 2, K.open('h-today-find-date'))}
${fact(coming, 'coming', 2, K.go('host:Guests'), L)}
${fact(php(M.stillOwed), 'to pay', 2, K.open('h-budget'), L)}
${fact(`${nextName} · ${nextTime}`, 'next on the schedule', 4, K.open('h-today-schedule'), T)}
${fact(PLAN, 'your plan', 2, K.open('h-today-plan'), T + L)}
</div>`;

const tick = (t, s) => K.item(a(wrow({ t, s, icon: 'circle' }), K.check()), { s: 'open' });
const ask = (icon, t, s, act, e = '') => K.item(a(wrow({ t, s, icon, e, chev: true }), act), { s: 'open' });
const needs = K.list('h-today-needs', [
  tick('Distribute call-times &amp; roles to the entire entourage', 'due Dec 8'),
  ask('wallet', `Pay ${B[0].n} · second payment`, 'Budget · due Dec 9', K.open('h-budget'), php(M.nextDue)),
  tick(`Confirm the final headcount with ${B[0].n}`, 'due Dec 9'),
  ask('scroll-text', 'Pick up your marriage licence', 'Paperwork · due Dec 9', K.open('h-documents')),
  tick('Prepare labelled cash envelopes for tips &amp; balances', 'due Dec 11'),
  ask('mail', `Send ${toInvite} invites`, 'Guests · To invite', K.go('host:Guests')),
  ask('store', 'Hardin Florals sent a quote', 'Suppliers · Quote in', K.go('host:Suppliers'), php(68000)),
], { emptyWord: 'Nothing needs you today.' });

const alsoHere = rows(
  a(row({ t: 'Documents', s: 'Paperwork · Supplier contracts · Your services', chev: true }), K.open('h-documents')),
  a(row({ t: 'Recent activity', s: 'What changed, newest first', chev: true }), K.open('h-today-activity')),
  a(row({ t: 'Close out the day', s: 'Opens on the day itself', chev: true }), K.open('h-today-clearance')),
  a(row({ t: 'Refer a couple', s: 'Shown while the referral program is on', chev: true }), K.open('h-today-refer')),
  a(row({ t: 'Nikah essentials', s: 'Shown only on a Muslim wedding', chev: true }), K.open('h-today-nikah')),
);

export const tab = {
  name: 'Today',
  title: 'Today',
  sub: `${S.type} · ${S.date}`,
  actions: a(ib('settings'), K.open('h-today-details'), 'aria-label="Event Details"'),
  body: `${facts}
${head('Needs you today', K.count('h-today-needs', 'open'))}
${needs}
<div class="lab">Also in Today</div>
${alsoHere}`,
};

// ══════════════════════════ YOUR PLAN ══════════════════════════
const planRow = (name, line, mine = false, price = true) =>
  `<div class="row"><div class="t"><b>${name}</b><span style="white-space:normal">${line}</span></div><div class="e">${price ? `<b>${K.price()}</b>` : ''}${mine ? st('Your plan', 'ok') : ''}</div></div>`;
const planSheet = {
  id: 'h-today-plan', kind: 'sheet', tab: 'Today', title: 'Your plan',
  body: `${q(`${S.event} is on <b>${PLAN}</b>. Planning is free on every plan.`)}
<div class="card rows">
${planRow('Free Event', 'Plan your event, your guest list and your suppliers.', false, false)}
${planRow('Event Plus', 'The whole Event Hub, with every theme.')}
${planRow('Event Pro', 'Everything in Event Plus, with Setnayan AI and no Setnayan watermark.', true)}
${planRow('Event Ultra', 'Everything in Event Pro. From Plus or Pro you pay only the difference.')}
</div>
${q('Prices are read from the live price table, in Philippine peso.')}
${rows(a(row({ t: 'Your receipts', s: 'Documents · Your services', chev: true }), K.open('h-documents')))}`,
  footer: main('Upgrade to Event Ultra', 'arrow-up-right', K.toast('The payment page opens next. Nothing is charged in this prototype.', { then: 'close' })),
};

// ══════════════════════════ THE DATE PAGES ══════════════════════════
const findDate = {
  id: 'h-today-find-date', kind: 'sheet', tab: 'Today', title: 'Find your date',
  body: `${q('We check the dates you are considering against your shortlisted suppliers, so you can see which one keeps your team together.')}
${frow('Pin a must-have', K.select({ id: 'h-today-fd-pin', options: ['No pin', ...S.suppliers.map((s) => s.n)] }), 'Dates that keep your pinned supplier free are listed first.')}
<div class="lab">Your date</div>
<div class="card pad col-g">
<div class="rowf"><b class="h2">${S.date}</b><span class="sp"></span>${st('Best match', 'ok')}</div>
${q(`${S.daysToGo} days to go · This date works: your full team is free.`)}
<div><div class="lab">Who works together on ${S.dateShort}</div>
${S.suppliers.filter((s) => s.s !== 'In your list').map((s) => kv(s.cat, `${s.n} · ${s.s === 'Booked' ? 'booked' : 'free that day'}`)).join('')}</div>
</div>
${rows(
    a(row({ t: 'Considering other dates?', s: 'Set a month or a date range', chev: true }), K.open('h-today-date')),
    a(row({ t: 'Found the date?', s: 'Lock it in your date settings', chev: true }), K.open('h-today-date')),
    a(row({ t: 'Shortlist suppliers', s: 'More suppliers to check against your dates', chev: true }), K.go('host:Suppliers')),
  )}`,
};

const heldWord = `${B.map((s) => s.n).join(', ')} hold ${S.dateShort}, so the date stays as it is.`;
const opt = (word, act) => a(`<div class="opt"><span>${word}</span><span class="sp"></span>${ic('chevron-right', 18)}</div>`, act);
const stepHead = (n, question, line = '') => `<div class="col-g"><div class="lab">Step ${n} of 4</div><div class="h2">${question}</div>${line ? q(line) : ''}</div>`;
const backTo = (n) => link('Back', K.next('h-today-date', n), 'chevron-left');
const pickDate = {
  id: 'h-today-date', kind: 'rise', tab: 'Today', title: 'Pick your date', sub: `${S.date} · ${S.daysToGo} days to go`,
  body: [
    step('h-today-date', 1, `<div class="card pad col-g"><div class="lab">Your date is set</div><div class="h2">${S.date}</div>${q(heldWord)}<div>${a(btn('Contact support to change it', { icon: 'life-buoy' }), K.toast('Your request to change the date was sent to support.'))}</div></div>
<div class="lab">How a date is picked, before a booking holds it</div>
${rows(
      a(row({ t: 'I have a date in mind', s: 'Pick from the calendar', chev: true }), K.next('h-today-date', 2)),
      a(row({ t: 'Help me pick a meaningful one', s: 'Four questions, then date suggestions', chev: true }), K.next('h-today-date', 3)),
      a(row({ t: 'I’m not ready yet', s: 'Explore the rest of your event first', chev: true }), K.toast(`Your bookings hold ${S.dateShort}. Nothing was changed.`, { then: 'close' })),
    )}
${q('You can come back to this any time from Today.')}`),
    step('h-today-date', 2, `<div class="h2">What date are you thinking of?</div>
${K.input({ id: 'h-today-date-cal', label: 'Date', type: 'date', value: '2026-12-12' })}
<div class="card pad"><div class="lab">Why this date works</div>${kv('Your suppliers', `${B.length} of ${B.length} available`)}${kv('Why this date', 'Cool, dry season')}${kv('Your budget', `${php(M.target)} target`)}${kv('Time to prepare', `${S.daysToGo} days away`)}</div>
${main('Lock this date and start planning', 'lock', K.toast(`Your bookings hold ${S.dateShort}. Contact support to change it.`))}
<div>${backTo(1)}</div>`),
    step('h-today-date', 3, `${stepHead(1, 'Which tradition guides your wedding?', 'Some traditions keep to lucky or holy days.')}
${['Catholic', 'Civil', 'Muslim', 'Chinese', 'Another tradition'].map((w) => opt(w, K.next('h-today-date', 4))).join('')}
<div>${backTo(1)}</div>`),
    step('h-today-date', 4, `${stepHead(2, 'Indoor, outdoor, or both?', 'Outdoor weddings carry weather considerations we’ll gently account for.')}
${['Indoor', 'Outdoor', 'Mix of both', 'Not decided yet'].map((w) => opt(w, K.next('h-today-date', 5))).join('')}
<div>${backTo(3)}</div>`),
    step('h-today-date', 5, `${stepHead(3, 'Any dates close to your heart?', 'An anniversary, a birthday, the day you met. Add as many as you like.')}
${K.list('h-today-heart', [K.item(`<div class="row"><div class="t"><b>Dec 12</b><span>The day you met</span></div>${trash('Date removed')}</div>`)], { emptyWord: 'No dates added yet.' })}
${K.tpl('h-today-heart-tpl', K.item(`<div class="row"><div class="t"><b>{{v}}</b><span>Close to your heart</span></div>${trash('Date removed')}</div>`))}
<div class="rowf" style="align-items:flex-end"><div style="flex:1;min-width:0">${K.input({ id: 'h-today-heart-in', label: 'A date and what it means', placeholder: 'Feb 14 · our first date', enter: 'h-today-heart-add' })}</div>${a(ib('plus', 'fill'), 'id="h-today-heart-add" aria-label="Add this date"', K.add('h-today-heart', 'h-today-heart-in', 'h-today-heart-tpl'), 'data-at="end"')}</div>
${a(btn('Continue', { rank: 'main', cls: 'cta', after: 'arrow-right' }), K.next('h-today-date', 6))}
<div>${backTo(4)}</div>`),
    step('h-today-date', 6, `${stepHead(4, 'Is a brother or sister marrying in the same year?', 'Many families avoid two weddings in one year (sukob).')}
<div class="card">${K.sw({ label: 'A sibling marries this year', sub: 'We keep your dates apart from theirs' })}</div>
${a(btn('See my dates', { rank: 'main', cls: 'cta', after: 'arrow-right' }), K.next('h-today-date', 7))}
<div>${backTo(5)}</div>`),
    step('h-today-date', 7, `<div class="col-g"><div class="h2">${S.event}, here are your best dates</div>${q('Only pros shown. These all work.')}</div>
<div class="card pad col-g"><div class="lab">Our pick · Most suppliers free</div><div class="h2">${S.date}</div>
<div>${kv('Your suppliers', `${B.length} of ${B.length} available`)}${kv('Meaningful', 'The day you met')}${kv('Why this date', 'Cool, dry season')}${kv('Time to prepare', `${S.daysToGo} days away`)}</div>
${main(`Lock in ${S.date}`, 'lock', K.toast(`${S.date} is already your date.`, { then: 'close' }))}</div>
${rows(
      a(row({ t: 'Sat, Dec 19, 2026', s: 'Most time to plan', chev: true }), K.toast(`Your bookings hold ${S.dateShort}. Contact support to change it.`)),
      a(row({ t: 'Sat, Jan 9, 2027', s: 'Most meaningful', chev: true }), K.toast(`Your bookings hold ${S.dateShort}. Contact support to change it.`)),
    )}
<div class="rowf">${link('Pick a different date', K.next('h-today-date', 2))}${link('Start over', K.next('h-today-date', 1))}</div>`),
  ].join(''),
};

// ══════════════════════════ BUDGET (shared id h-budget) ══════════════════════════
const dueRows = [
  ...B.flatMap((s, i) => s.due.map((d) => ({ ...d, who: s.n, what: d.what, door: `h-today-budget-pay-${i}` }))),
  ...EXP.filter((e) => e.date).map((e, i) => ({ date: e.date, when: e.when, amt: e.amt, who: e.n, what: 'Your expense', door: `h-today-budget-exp-${i}` })),
].sort((x, y) => Number(x.date.split(' ')[1]) - Number(y.date.split(' ')[1]));
const dueRow = (d) => a(row({ t: d.who, s: `${d.date} · ${d.when} · ${d.what}`, eb: php(d.amt), e: 'Pay ›' }), K.open(d.door));
const dueSoon = sum(dueRows, 'amt');
const paidTpl = (s, i) => K.tpl(`h-today-paidtpl-${i}`, K.item(`<div class="row"><div class="t"><b>Dec 6 · ₱{{v}}</b><span>Waiting for ${s.n} to confirm</span></div>${trash('Payment removed')}</div>`));
const share = (n) => `${((n / M.agreed) * 100).toFixed(1)}% of agreed`;
const CATS = [
  ...B.map((s) => ({ cat: s.cat, amt: s.agreed, line: `1 supplier · ${php(s.paid)} paid · ${php(s.owed)} owed` })),
  ...EXP.map((e) => ({ cat: e.cat, amt: e.amt, line: `1 expense · ${php(0)} paid · ${php(e.amt)} owed` })),
].sort((x, y) => y.amt - x.amt);
const expRow = (e, i) => K.item(a(`<div class="row"><div class="t"><b>${e.n}</b><span>${e.cat} · ${e.date ? `due ${e.date}` : 'no date'}</span></div><div class="e"><b>${php(e.amt)}</b>${php(e.amt)} owed</div>${trash(`${e.n} deleted`)}</div>`, K.open(`h-today-budget-exp-${i}`)));

const budget = {
  id: 'h-budget', kind: 'rise', tab: 'Today', title: 'Budget', sub: `${S.event} · ${S.date}`,
  action: a(ib('ellipsis'), K.open('h-today-budget-more'), 'aria-label="More: share and files"'),
  body: `<div class="card pad col-g">
${K.input({ id: 'h-today-btarget', label: 'Target (₱) · type to change it', value: num(M.target) })}
<div>${kv('Agreed', php(M.agreed))}${kv('Paid', php(M.paid))}${kv('Owed', php(M.stillOwed))}</div>
${q(`${php(M.target - M.agreed)} left of target`)}
</div>
${head('Due next', dueRows.length, `<span class="q">${php(dueSoon)} in the next 7 days</span>`)}
${step('h-today-due', 1, `${rows(...dueRows.slice(0, 3).map(dueRow))}${dueRows.length > 3 ? `<div class="rowf">${q(`${dueRows.length - 3} more, to ${dueRows.at(-1).date}`)}<span class="sp"></span>${link(`Show all ${dueRows.length}`, K.next('h-today-due', 2))}</div>` : ''}`)}
${step('h-today-due', 2, `${rows(...dueRows.map(dueRow))}<div class="rowf"><span class="sp"></span>${link('Show fewer', K.next('h-today-due', 1))}</div>`)}
<div class="rowf">${K.pills('h-today-bv', ['List', 'By category'])}</div>
${view('h-today-bv', 'List', `${K.search('h-today-bl-sup', 'Search booked suppliers')}
${head('Booked suppliers', K.count('h-today-bl-sup'), `<span class="q">${php(supOwed)} owed</span>`)}
${K.list('h-today-bl-sup', B.map((s, i) => K.item(a(row({ t: s.n, s: `${s.cat} · <span id="h-today-bnote-${i}">${s.due[0] ? `next ${s.due[0].date}` : 'paid in full'}</span>`, eb: php(s.agreed), e: s.owed ? `${php(s.owed)} owed` : 'paid ✓' }), K.open(`h-today-budget-sup-${i}`)))), { emptyWord: 'No booked supplier matches that search.' })}
${head('Bought on Setnayan', '2')}
${rows(
    a(row({ t: PLAN, s: 'Your plan · receipt', eb: K.price(), e: 'paid ✓' }), K.open('h-documents')),
    a(row({ t: 'Papic photo credits', s: 'Photo credits · receipt', eb: K.price(), e: 'paid ✓' }), K.open('h-documents')),
  )}
${head('Your expenses', K.count('h-today-bl-exp'), `<span class="q">${php(expTotal)} owed</span>`)}
${K.list('h-today-bl-exp', EXP.map(expRow), { emptyWord: 'No expenses yet.' })}
${K.tpl('h-today-exptpl', K.item(`<div class="row"><div class="t"><b>{{v}}</b><span>Your expense · added just now</span></div>${trash('Expense deleted')}</div>`))}`, true)}
${view('h-today-bv', 'By category', `<div class="lab">Where the money goes</div>
${rows(...CATS.map((c) => wrow({ t: c.cat, s: c.line, e: `<b>${php(c.amt)}</b>${share(c.amt)}` })), row({ t: 'Setnayan', s: '2 purchases · paid in full', eb: K.price() }))}
${step('h-today-bcat', 1, `<div class="rowf">${q('Nothing booked yet in the other categories.')}<span class="sp"></span>${link('Show them', K.next('h-today-bcat', 2))}</div>`)}
${step('h-today-bcat', 2, `${rows(
    a(row({ t: 'Florist', s: 'Hardin Florals · quote in', eb: php(68000), chev: true }), K.go('host:Suppliers')),
    a(row({ t: 'Hair and makeup', s: 'Nothing booked yet', chev: true }), K.go('host:Suppliers')),
    a(row({ t: 'Host and emcee', s: 'Nothing booked yet', chev: true }), K.go('host:Suppliers')),
  )}<div class="rowf"><span class="sp"></span>${link('Hide them', K.next('h-today-bcat', 1))}</div>`)}`)}
${B.map(paidTpl).join('')}`,
  footer: main('Record', 'plus', K.open('h-today-budget-record')),
};

/** The payment form for one booked supplier. p keeps the ids apart: 'r' inside ＋ Record, 'p' in the supplier's own sheet. */
const payFields = (s, i, p) => `${K.input({ id: `h-today-${p}amt-${i}`, label: 'Amount (₱)', value: s.due[0] ? num(s.due[0].amt) : '', placeholder: 'Type the amount you paid', enter: `h-today-${p}go-${i}` })}
<div class="g2">${K.input({ id: `h-today-${p}date-${i}`, label: 'Date', value: 'Dec 6, 2026' })}${pick('How it was paid', `h-today-${p}how-${i}`, HOW, s.how)}</div>
${q(s.due[0] ? `Filled in with what is due first: ${s.due[0].what.toLowerCase()}, due ${s.due[0].date}. ${s.n} is asked to confirm it.` : `Nothing is due to ${s.n}. ${s.n} is asked to confirm any payment you record.`)}`;
const payGo = (s, i, p) => a(btn('Record', { icon: 'check', rank: 'main', cls: 'cta' }), `id="h-today-${p}go-${i}"`, K.add(`h-today-paid-${i}`, `h-today-${p}amt-${i}`, `h-today-paidtpl-${i}`), K.set(`h-today-bnote-${i}`, 'recorded today · to confirm'), K.toast('Recorded', { then: 'close' }));

const record = {
  id: 'h-today-budget-record', kind: 'sheet', tab: 'Today', title: 'Record',
  body: `<div class="rowf"><b class="h3">For</b><span class="sp"></span>${K.select({ id: 'h-today-rec-for', options: [...B.map((s) => s.n), 'Something else'], views: 'h-today-rec' })}</div>
${q('A booked supplier records a payment. Something else adds an expense.')}
${B.map((s, i) => view('h-today-rec', s.n, `<div class="h3">Record a payment</div>${payFields(s, i, 'r')}${payGo(s, i, 'r')}`, i === 0)).join('')}
${view('h-today-rec', 'Something else', `<div class="h3">Add an expense</div>
${K.input({ id: 'h-today-exp-name', label: 'Name', placeholder: 'Tips for the crew', enter: 'h-today-exp-go' })}
<div class="g2">${K.input({ id: 'h-today-exp-amt', label: 'Amount (₱)', placeholder: '5,000' })}${K.input({ id: 'h-today-exp-paid', label: 'Paid so far (₱)', placeholder: '0' })}</div>
<div class="g2">${pick('Category', 'h-today-exp-cat', ['Not decided yet', 'Venue', 'Attire', 'Transport', 'Tips', 'Other'])}${K.input({ id: 'h-today-exp-due', label: 'Due', placeholder: 'No date' })}</div>
${a(btn('Add', { icon: 'plus', rank: 'main', cls: 'cta' }), 'id="h-today-exp-go"', K.add('h-today-bl-exp', 'h-today-exp-name', 'h-today-exptpl'), 'data-at="end"', K.toast('Added', { then: 'close' }))}`)}`,
};

const supSheets = B.map((s, i) => ({
  id: `h-today-budget-sup-${i}`, kind: 'sheet', tab: 'Today', title: s.n,
  body: `${q(`${s.cat} · booked`)}
<div class="card pad">${kv('Agreed', php(s.agreed))}${kv('Paid', php(s.paid))}${kv('Owed', php(s.owed))}</div>
<div class="lab">Still to pay</div>
${s.due.length ? rows(...s.due.map((d) => row({ t: `Due ${d.date}`, s: `${d.what} · ${d.when}`, eb: php(d.amt) }))) : `<div class="card pad">${q('Nothing left to pay.')}</div>`}
<div class="lab">Paid so far</div>
${K.list(`h-today-paid-${i}`, [K.item(`<div class="row"><div class="t"><b>${s.on} · ${s.how}</b><span>Confirmed by ${s.n}</span></div><div class="e"><b>${php(s.paid)}</b>Receipt</div></div>`)], { emptyWord: 'No payments recorded yet.' })}
${q('A payment can be removed until the supplier confirms it.')}`,
  footer: `<div class="rowf">${a(btn('Chat', { icon: 'message-circle' }), K.open('h-chat-thread'))}<span class="sp"></span>${a(btn('Record a payment', { icon: 'check', rank: 'main' }), K.open(`h-today-budget-pay-${i}`))}</div>`,
}));
const paySheets = B.map((s, i) => ({
  id: `h-today-budget-pay-${i}`, kind: 'sheet', tab: 'Today', title: 'Record a payment',
  body: `<div class="card pad">${kv('For', s.n)}${kv('Owed', php(s.owed))}</div>${payFields(s, i, 'p')}`,
  footer: payGo(s, i, 'p'),
}));
const expSheets = EXP.map((e, i) => ({
  id: `h-today-budget-exp-${i}`, kind: 'sheet', tab: 'Today', title: e.n,
  body: `${q(`${e.cat} · edits keep as you type`)}
<div class="g2">${K.input({ id: `h-today-xamt-${i}`, label: 'Amount (₱)', value: num(e.amt) })}${K.input({ id: `h-today-xpaid-${i}`, label: 'Paid so far (₱)', value: '0' })}</div>
<div class="g2">${pick('Category', `h-today-xcat-${i}`, ['Not decided yet', 'Venue', 'Attire', 'Transport', 'Tips', 'Other'], e.cat)}${K.input({ id: `h-today-xdue-${i}`, label: 'Due', value: e.date ? `${e.date}, 2026` : '', placeholder: 'No date' })}</div>`,
  footer: main('Done', 'check', K.toast('Kept', { then: 'close' })),
}));
const budgetMore = {
  id: 'h-today-budget-more', kind: 'sheet', tab: 'Today', title: 'Share and files',
  body: `<div class="card rows">
${a(row({ t: 'Share as PDF', s: 'Your totals, suppliers and what is due', chev: true }), K.toast('Your budget PDF is ready to share.'))}
${frow('Paper', K.select({ id: 'h-today-bpaper', options: ['A4', 'Letter', 'Legal'] }))}
${a(row({ t: 'Save as a spreadsheet', chev: true }), K.toast('The spreadsheet was saved to your downloads.'))}
${a(row({ t: 'Add the due dates to my calendar', chev: true }), K.toast(`${dueRows.length} due dates were added to your calendar.`))}
${K.sw({ label: 'Show suppliers my price range' })}
</div>`,
};

// ══════════════════════════ SCHEDULE ══════════════════════════
const CH_MORE = {
  'Guests arrive': { sup: [], mom: [['2:30 PM', 'Doors open', 'Welcome drinks'], ['2:45 PM', 'Guests take their seats', '']] },
  Ceremony: { sup: ['Tinig Strings', 'Studio Uno'], mom: [['3:00 PM', 'Processional', 'Entourage march'], ['3:15 PM', 'Exchange of vows', ''], ['4:15 PM', 'Recessional', '']] },
  Photos: { sup: ['Studio Uno'], mom: [['4:30 PM', 'Family photos', ''], ['4:45 PM', 'Entourage photos', 'Optional']] },
  Reception: { sup: ['Tinig Strings', 'Studio Uno'], mom: [['5:00 PM', 'Grand entrance', ''], ['5:30 PM', 'Dinner is served', ''], ['6:45 PM', 'Toasts', '']], ask: 'Lira Catering' },
  'First dance': { sup: ['Tinig Strings'], mom: [] },
};
const mins = (t) => { const [h, m] = t.replace(/ [AP]M/, '').split(':').map(Number); return ((h % 12) + (/PM/.test(t) ? 12 : 0)) * 60 + m; };
const span = (x, y) => { const d = mins(y) - mins(x); return `${d >= 60 ? `${Math.floor(d / 60)} h` : ''}${d >= 60 && d % 60 ? ' ' : ''}${d % 60 ? `${d % 60} min` : ''}`; };
const CH = [
  ...S.schedule.map(([t, n], i) => ({ t, n, end: S.schedule[i + 1]?.[0] || '', ...(CH_MORE[n] || { sup: [], mom: [] }) })),
  { t: '', n: 'Prep', end: '', sup: [], mom: [] },
];
const supWord = (c) => (c.sup.length ? `${c.sup.length} supplier${c.sup.length > 1 ? 's' : ''}` : 'No supplier yet');
const timeCol = (c) => `<div class="q" style="flex:none;width:62px"><b>${c.t}</b>${c.end ? `<br>${c.end}` : ''}</div>`;
const chRow = (c, i) => K.item(a(`<div class="row">${c.t ? timeCol(c) : ''}<div class="t"><b>${c.n}</b><span>${c.t ? `${c.end ? `${span(c.t, c.end)} · ` : ''}${S.venue}` : 'No venue yet'}</span><span>${supWord(c)} · ${K.count(`h-today-mom-${i}`)} moments</span></div>${c.t ? ic('chevron-right', 18) : a('<span class="chip">Set time</span>', K.open('h-today-sched-time'))}</div>`, K.open(`h-today-sched-ch-${i}`)));
const timed = CH.map((c, i) => [c, i]).filter(([c]) => c.t);
const untimed = CH.map((c, i) => [c, i]).filter(([c]) => !c.t);
const stepRow = (date, t, kind) => K.item(a(wrow({ t, s: `${date} · ${kind}`, icon: 'circle' }), K.check()), { s: 'open' });

const schedule = {
  id: 'h-today-schedule', kind: 'rise', tab: 'Today', title: 'Schedule', sub: `${S.date} · ${S.daysToGo} days to go`,
  body: `<div class="rowf">${K.select({ id: 'h-today-sched-view', options: ['Event Day', 'Planning Stage'], views: 'h-today-sched' })}<span class="sp"></span>${a(btn('1 needs you', { rank: 'link', after: 'chevron-right' }), K.open('h-today-sched-needs'))}</div>
${view('h-today-sched', 'Event Day', `${q(`${K.count('h-today-sched-day')} chapters with a time`)}
${K.list('h-today-sched-day', timed.map(([c, i]) => chRow(c, i)), { emptyWord: 'No chapters yet.' })}
<div class="lab">Time not set · ${K.count('h-today-sched-notime')}</div>
${K.list('h-today-sched-notime', untimed.map(([c, i]) => chRow(c, i)), { emptyWord: 'Every chapter has a time.' })}
${K.tpl('h-today-sched-tpl', K.item(`<div class="row"><div class="t"><b>{{v}}</b><span>${S.venue}</span><span>No supplier yet · No moments yet</span></div>${a('<span class="chip">Set time</span>', K.open('h-today-sched-time'))}${trash('Chapter deleted')}</div>`))}
${rows(a(row({ t: 'Add a chapter', lead: lead('plus'), chev: true }), K.open('h-today-sched-add')))}`, true)}
${view('h-today-sched', 'Planning Stage', `<div class="lab">Chapters before the day · 1</div>
${rows(a(`<div class="row"><div class="q" style="flex:none;width:62px"><b>Fri, Dec 11</b><br>2:00 PM</div><div class="t"><b>Final walkthrough</b><span>${S.venue}</span></div>${ic('chevron-right', 18)}</div>`, K.open('h-today-sched-time')))}
<div class="lab">December 2026 · ${K.count('h-today-steps', 'open')} to do · ${K.count('h-today-steps', 'done')} done</div>
${K.list('h-today-steps', [
    stepRow('Mon, Dec 7', `Final headcount to ${B[0].n}`, 'To do'),
    stepRow('Wed, Dec 9', `Second payment · ${B[0].n}`, 'Payment'),
    stepRow('Wed, Dec 9', 'Marriage licence pick-up', 'Paperwork'),
    stepRow('Thu, Dec 10', `Final meeting · ${B[1] ? B[1].n : B[0].n}`, 'Meeting'),
    stepRow('Fri, Dec 11', 'Break in the shoes', 'To do'),
  ], { emptyWord: 'No steps yet.' })}
${K.tpl('h-today-steps-tpl', K.item(a(wrow({ t: '{{v}}', s: 'No date · To do', icon: 'circle' }), K.check()), { s: 'open' }))}
<div class="rowf" style="align-items:flex-end"><div style="flex:1;min-width:0">${K.input({ id: 'h-today-steps-in', label: 'Add a step', placeholder: 'Steam the gown', enter: 'h-today-steps-add' })}</div>${a(ib('plus', 'fill'), 'id="h-today-steps-add" aria-label="Add a step"', K.add('h-today-steps', 'h-today-steps-in', 'h-today-steps-tpl'), 'data-at="end"')}</div>`)}`,
};

const momRow = ([t, n, note]) => K.item(`<div class="row"><div class="q" style="flex:none;width:62px"><b>${t}</b></div><div class="t"><b>${n}</b>${note ? `<span>${note}</span>` : ''}</div>${trash('Moment deleted')}</div>`);
const chSheets = CH.map((c, i) => ({
  id: `h-today-sched-ch-${i}`, kind: 'sheet', tab: 'Today', title: c.n,
  body: `${q(`${K.count(`h-today-mom-${i}`)} moments · ${supWord(c).toLowerCase()}`)}
<div class="card rows">
${a(frow('Time', ans(c.t ? `${c.t}${c.end ? ` – ${c.end}` : ''}` : 'Not set'), c.t && c.end ? span(c.t, c.end) : ''), K.open('h-today-sched-time'))}
${frow('Venue', K.select({ id: `h-today-chv-${i}`, options: [S.venue, 'Not set'], on: c.t ? S.venue : 'Not set' }))}
</div>
<div class="lab">Event</div>
${K.list(`h-today-mom-${i}`, c.mom.map(momRow), { emptyWord: 'No moments yet.' })}
${K.tpl(`h-today-mom-tpl-${i}`, K.item(`<div class="row"><div class="q" style="flex:none;width:62px"><b>No time</b></div><div class="t"><b>{{v}}</b></div>${trash('Moment deleted')}</div>`))}
${K.input({ id: `h-today-mom-in-${i}`, label: 'A new moment', placeholder: 'Cake cutting', enter: `h-today-mom-add-${i}` })}
<div class="lab">Suppliers in this chapter</div>
${c.sup.length || c.ask ? rows(
    ...c.sup.map((n) => row({ t: n, s: (S.suppliers.find((x) => x.n === n) || {}).cat || '', e: st('Booked', 'ok') })),
    ...(c.ask ? [`<div class="row"><div class="t"><b>${c.ask}</b><span id="h-today-ask-ch">Has not picked a chapter</span></div>${a(btn('Add'), K.set('h-today-ask-ch', `On ${c.n}`), K.toast(`${c.ask} is on ${c.n}. They have been told.`))}</div>`] : []),
  ) : `<div class="card pad">${q('No supplier yet.')}</div>`}`,
  footer: a(btn('Add a moment', { icon: 'plus', rank: 'main', cls: 'cta' }), `id="h-today-mom-add-${i}"`, K.add(`h-today-mom-${i}`, `h-today-mom-in-${i}`, `h-today-mom-tpl-${i}`), 'data-at="end"', K.toast('Moment added')),
}));
const asked = CH.find((c) => c.ask);
const schedNeeds = {
  id: 'h-today-sched-needs', kind: 'sheet', tab: 'Today', title: 'Needs you',
  body: `${asked ? rows(`<div class="row"><div class="t"><b>${asked.ask}</b><span id="h-today-ask-need">Needs a chapter</span></div>${a(btn(`Add to ${asked.n}`), K.set('h-today-ask-need', `On ${asked.n}`), K.toast(`${asked.ask} is on ${asked.n}. They have been told.`))}</div>`) : q('Nothing is waiting on you.')}
<div class="lab">Suppliers</div>
${rows(...[...new Set(CH.flatMap((c) => c.sup))].map((n) => row({ t: n, s: CH.filter((c) => c.sup.includes(n)).map((c) => c.n).join(' · ') })))}
<div class="lab">Release</div>
<div class="card"><div class="frow"><div class="l">Each guest’s full schedule<small id="h-today-rel">Not released</small></div>${a(btn('Release'), K.set('h-today-rel', 'Released: guests see it in the Event Hub'), K.toast('Released. Each guest now sees their full schedule.'))}</div></div>`,
};
const schedAdd = {
  id: 'h-today-sched-add', kind: 'sheet', tab: 'Today', title: 'Add a chapter',
  body: `${K.input({ id: 'h-today-sched-what', label: 'What', placeholder: 'Cocktail hour', enter: 'h-today-sched-go' })}
<div class="card rows">${frow('Date', K.select({ id: 'h-today-sched-date', options: [`${S.dateShort} · the day`, 'Fri, Dec 11', 'Thu, Dec 10'] }))}${frow('Venue', K.select({ id: 'h-today-sched-venue', options: [S.venue, 'Not set'] }))}${frow('Starts', '<b>Not set</b>')}${frow('Ends', '<b>Not set</b>')}</div>
${q('A new chapter waits under “Time not set”. Press its Set time and it moves into time order.')}`,
  footer: a(btn('Add chapter', { icon: 'plus', rank: 'main', cls: 'cta' }), 'id="h-today-sched-go"', K.add('h-today-sched-notime', 'h-today-sched-what', 'h-today-sched-tpl'), 'data-at="end"', K.toast('Chapter added', { then: 'close' })),
};
const schedTime = {
  id: 'h-today-sched-time', kind: 'sheet', tab: 'Today', title: 'Set time',
  body: `<div class="g2">${K.input({ id: 'h-today-sched-starts', label: 'Starts', type: 'time', required: true })}${K.input({ id: 'h-today-sched-ends', label: 'Ends', type: 'time' })}</div>
${q('Leave Ends empty when you do not know it yet. The chapter then moves into time order.')}`,
  footer: main('Save time', 'check', K.submit(), K.toast('Time saved', { then: 'close' })),
};

// ══════════════════════════ RECENT ACTIVITY · CLOSE OUT ══════════════════════════
const activity = {
  id: 'h-today-activity', kind: 'sheet', tab: 'Today', title: 'Recent activity',
  body: `<div class="lab">Today</div>
${rows(
    a(wrow({ t: `${S.guests[2].n} added · confirmed attending`, s: '2h ago', chev: true }), K.go('host:Guests')),
    a(wrow({ t: 'Supplier added · Hardin Florals (florist)', s: '5h ago', chev: true }), K.go('host:Suppliers')),
  )}
<div class="lab">Yesterday</div>
${rows(
    a(wrow({ t: `Order placed · ${PLAN} · ${K.price()}`, s: '1d ago', chev: true }), K.open('h-documents')),
    a(wrow({ t: 'Schedule added · First dance', s: '1d ago', chev: true }), K.open('h-today-schedule')),
    a(wrow({ t: `${S.guests[6].n} added · awaiting RSVP`, s: '1d ago', chev: true }), K.go('host:Guests')),
  )}
<div class="lab">3 days ago</div>
${rows(a(wrow({ t: `Supplier added · ${B[0].n} (catering)`, s: '3d ago', chev: true }), K.go('host:Suppliers')))}`,
};
const clearance = {
  id: 'h-today-clearance', kind: 'sheet', tab: 'Today', title: 'Close out the day',
  body: `${rows(
    a(row({ t: 'Stop the livestream', s: 'End any live broadcast still running.', chev: true }), K.open('h-tools')),
    a(row({ t: 'Freeze Memory lane', s: 'Lock Memory lane so it becomes the recap.', chev: true }), K.go('host:Memories')),
    a(row({ t: 'Close check-in', s: 'Last arrivals are in. Close the desk.', chev: true }), K.go('host:Guests')),
  )}
${q(`Close out opens on the day itself, ${S.date}. Until then there is nothing to wrap up.`)}
${q('It can’t be undone from here, so wrap up the live services first.')}`,
};

// ══════════════════════════ DOCUMENTS (shared id h-documents) ══════════════════════════
const DOCS = [
  { n: 'PSA Birth Certificate (you)', s: 'Received', tone: 'ok', by: 'Nov 14', time: 'PSA processing: 2-4 weeks', where: 'Order it from the PSA, online or at a PSA outlet.', psa: true },
  { n: 'PSA Birth Certificate (partner)', s: 'Received', tone: 'ok', by: 'Nov 14', time: 'PSA processing: 2-4 weeks', where: 'Order it from the PSA, online or at a PSA outlet.', psa: true },
  { n: 'CENOMAR (you)', s: 'In processing', tone: 'warn', by: 'Nov 28', time: 'PSA processing: 2-4 weeks', where: 'Order it from the PSA, online or at a PSA outlet.', psa: true },
  { n: 'Marriage License', s: 'Requested', tone: 'warn', by: 'Dec 9', time: '10-day posting period + ID review at the LGU', where: 'Visit the Civil Registry of the LGU where you or your partner has lived for at least 6 months.' },
];
const nextStep = (d) => (d.s === 'Received' ? ['Reset status', 'Not started', 'q', 'rotate-ccw'] : d.s === 'Not started' ? ['Mark as requested', 'Requested', 'warn', 'send'] : ['Mark as received', 'Received', 'ok', 'circle-check']);
const CONTRACTS = B.map((s, i) => ({ n: `${s.cat.split(' ')[0]} agreement`, from: s.n, date: ['Nov 28, 2026', 'Nov 20, 2026', 'Nov 12, 2026'][i] || 'Nov 10, 2026' }));
const ORDERS = [
  { n: 'Papic photo credits', id: 'S89ORD-7K2M4Q9XTB', ref: 'SN-48213', s: 'Paid', tone: 'ok', date: 'Nov 9, 2026' },
  { n: 'Save-the-Date Video', id: 'S89ORD-3F8T1N6WHC', ref: 'SN-48377', s: 'Awaiting payment', tone: 'warn', date: 'Dec 4, 2026' },
];
const documents = {
  id: 'h-documents', kind: 'sheet', tab: 'Today', title: 'Your wedding documents',
  body: `${q(`${K.count('h-today-doc-paper')} paperwork · ${K.count('h-today-doc-con')} contracts · ${K.count('h-today-doc-ord')} orders on file`)}
${head('Paperwork', '', `<span class="q">Anchored to ${S.date}</span>`)}
<div class="card pad">${kv('Received', `${DOCS.filter((d) => d.s === 'Received').length} of ${DOCS.length}`)}${kv('In progress', DOCS.filter((d) => d.tone === 'warn').length)}${kv('Overdue', '0')}${kv('License status', '—')}</div>
${rows(a(row({ t: 'Your civil wedding', s: 'What to expect', chev: true }), K.open('h-today-doc-rite')))}
${K.list('h-today-doc-paper', DOCS.map((d, i) => K.item(a(wrow({ t: d.n, s: `Complete by ${d.by}`, e: `<span class="st ${d.tone}" id="h-today-pst-${i}">${d.s}</span>`, chev: true }), K.open(`h-today-doc-paper-${i}`)))), { emptyWord: 'No paperwork to track yet.' })}
${head('Supplier contracts')}
${K.list('h-today-doc-con', CONTRACTS.map((c, i) => K.item(a(row({ t: c.n, s: `From ${c.from}`, e: `${st('Visible to couple', 'ok')}<br>${c.date}`, chev: true }), K.open(`h-today-doc-con-${i}`)))), { emptyWord: 'No contracts yet.' })}
${head('Your services (orders)')}
${K.list('h-today-doc-ord', [
    K.item(a(row({ t: PLAN, s: 'Your plan on this event', e: st('Active', 'ok'), chev: true }), K.open('h-today-plan'))),
    ...ORDERS.map((o, i) => K.item(a(row({ t: o.n, s: `${K.price()} incl. VAT`, e: `<span class="st ${o.tone}" id="h-today-ost-${i}">${o.s}</span><br>${o.date}`, chev: true }), K.open(`h-today-doc-ord-${i}`)))),
  ], { emptyWord: 'No orders yet.' })}
${K.tpl('h-today-doc-ord-tpl', K.item(`<div class="row"><div class="t"><b>{{v}}</b><span>Custom quote · requested today</span></div><div class="e">${st('Submitted', 'warn')}</div>${trash('Order cancelled.')}</div>`))}`,
  footer: main('New order', 'plus', K.open('h-today-order-new')),
};
const docSheets = DOCS.map((d, i) => {
  const [word, to, tone, icon] = nextStep(d);
  return {
    id: `h-today-doc-paper-${i}`, kind: 'sheet', tab: 'Today', title: d.n,
    body: `<div class="card pad">${kv('Complete by', `${d.by}, 2026`)}${kv('Processing time', d.time)}${kv('Status', d.s)}</div>
<div><div class="lab">Where to go</div>${q(d.where)}</div>
${d.psa ? `<div>${a(btn('Open PSA portal', { icon: 'external-link' }), K.toast('The PSA portal opens in your browser.'))}</div>` : ''}
${K.input({ id: `h-today-doc-ref-${i}`, label: 'Tracking reference', placeholder: 'PSA order # or batch number' })}
<div class="card">${frow('Scan', a(btn('Upload scan', { icon: 'upload' }), K.toast('Scan saved')), 'PDF or photo, up to 20 MB')}</div>
${K.area({ id: `h-today-doc-note-${i}`, label: 'Notes (private)', placeholder: 'Only you and your partner see this', rows: 2 })}`,
    footer: main(word, icon, K.set(`h-today-pst-${i}`, to, tone), K.toast(`${d.n}: ${to.toLowerCase()}`, { then: 'close' })),
  };
});
const riteSheet = {
  id: 'h-today-doc-rite', kind: 'sheet', tab: 'Today', title: 'Your civil wedding',
  body: `${q('The simplest path: a marriage license and an authorized solemnizing officer, with no religious requirements.')}
<div class="card rows">
${wrow({ t: 'Judge, mayor, or registrar', s: 'Officiant' })}
${wrow({ t: 'Brief ceremony', s: 'At city hall or a venue of your choice, with two witnesses' })}
${wrow({ t: 'Pre-marriage counseling', s: 'Many LGUs ask for a seminar before the license' })}
${wrow({ t: 'Marriage license', s: 'Posted 10 days before issuance, then valid 120 days' })}
</div>
${q('Confirm the details with your local civil registrar.')}`,
};
const conSheets = CONTRACTS.map((c, i) => ({
  id: `h-today-doc-con-${i}`, kind: 'sheet', tab: 'Today', title: c.n,
  body: `<div class="card pad">${kv('From', c.from)}${kv('Sent', c.date)}${kv('Status', 'Visible to couple')}</div>
<div class="ph" style="height:180px"><span class="pl">${c.n} · page 1</span></div>`,
  footer: `<div class="rowf">${a(btn('Open chats', { icon: 'message-circle' }), K.open('h-chat'))}<span class="sp"></span>${a(btn('Save a copy', { icon: 'download' }), K.toast('The contract was saved to your downloads.'))}</div>`,
}));
const ordSheets = ORDERS.map((o, i) => ({
  id: `h-today-doc-ord-${i}`, kind: 'sheet', tab: 'Today', title: o.n,
  body: `<div class="card pad">${kv('Order', o.id)}${kv('Reference', o.ref)}${kv('Placed', o.date)}${kv('Total to pay', `${K.price()} incl. VAT`)}${kv('Status', o.s)}</div>
<div class="lab">Payment log</div>
<div class="card pad">${q(o.s === 'Paid' ? `Paid in full on ${o.date}. Your receipt is on file.` : 'No payment logged yet.')}</div>`,
  footer: o.s === 'Paid'
    ? a(btn('Save the receipt', { icon: 'download', cls: 'cta' }), K.toast('The receipt was saved to your downloads.'))
    : main('Pay for this order', 'credit-card', K.set(`h-today-ost-${i}`, 'Paid', 'ok'), K.toast('Payment logged.', { then: 'close' })),
}));
const orderNew = {
  id: 'h-today-order-new', kind: 'sheet', tab: 'Today', title: 'New order',
  body: `${q('Use New order to request a custom quote.')}
${K.input({ id: 'h-today-order-what', label: 'What would you like?', placeholder: 'A printed guest book', enter: 'h-today-order-go' })}
${K.area({ id: 'h-today-order-note', label: 'Notes (optional)', placeholder: 'Sizes, dates, anything that helps us quote it', rows: 2 })}`,
  footer: a(btn('Send request', { icon: 'send', rank: 'main', cls: 'cta' }), 'id="h-today-order-go"', K.add('h-today-doc-ord', 'h-today-order-what', 'h-today-doc-ord-tpl'), 'data-at="end"', K.toast('Order created.', { then: 'close' })),
};

// ══════════════════════════ NIKAH · REFER ══════════════════════════
const essential = (t, help, cta = '') => `<div class="row">${lead('circle')}<div class="t"><b>${t}</b><span style="white-space:normal">${help}</span></div>${cta ? a(btn(cta), K.go('host:Guests')) : ''}</div>`;
const nikah = {
  id: 'h-today-nikah', kind: 'sheet', tab: 'Today', title: 'Nikah essentials',
  body: `${q('This page shows only when the wedding is a Nikah. It is drawn here so you can see it kept.')}
<div><div class="h2">The five essentials of your Nikah</div>${q('0 of 4 set. The rest is gentle guidance: confirm the details with your imam.')}</div>
<div class="card rows">
${essential('Mutual consent', 'Both partners’ free, willing agreement: the heart of every nikah.')}
${essential('Wali confirmed', 'Add the bride’s wali (guardian) to your guest list.', 'Add wali')}
${essential('Two witnesses', 'Add at least two adult witnesses to your guest list.', 'Add witnesses')}
${essential('Mahr set', 'The groom’s gift to the bride. Set it below.')}
${essential('Imam / qadi', 'Add the imam or qadi who will solemnize the nikah.', 'Add imam')}
</div>
${K.area({ id: 'h-today-nikah-mahr', label: 'Mahr: the gift to the bride', placeholder: 'It can be money, gold, or something symbolic', rows: 2 })}
${q('The mahr is the bride’s alone. Setnayan never charges or processes it. This is just your private record.')}
${pick('Walima seating', 'h-today-nikah-seat', ['Mixed seating (most common)', 'Separate men’s and women’s sections', 'Separate spaces / halls'])}
${rows(a(wrow({ t: 'Set a guest modesty note in your Mood Board', chev: true }), K.open('h-tools')))}`,
  footer: main('Save Nikah details', 'circle-check', K.toast('Nikah details saved', { then: 'close' })),
};
const refer = {
  id: 'h-today-refer', kind: 'sheet', tab: 'Today', title: 'Refer a couple',
  body: `<div class="card pad col-g">
<div><div class="lab">Your referral code</div><div class="rowf"><b class="h2">CARMINA-7Q2K</b><span class="sp"></span>${a(btn('Copy code', { icon: 'copy' }), K.toast('Copied'))}</div></div>
<div><div class="lab">Your share link</div><div class="rowf"><span style="min-width:0;overflow-wrap:anywhere">setnayan.com/r/CARMINA-7Q2K</span><span class="sp"></span>${a(btn('Copy link', { icon: 'copy' }), K.toast('Copied'))}</div></div>
</div>
${head('Couples you’ve referred', '', '<span class="q">1 of 2 booked their first service</span>')}
${rows(
    row({ t: 'Booked their first service', s: 'Your perk is on its way', e: 'Nov 18', lead: lead('gift') }),
    row({ t: 'Signed up', s: 'Waiting on their first booking', e: 'Dec 2', lead: lead('hourglass') }),
  )}`,
};

// ══════════════════════════ EVENT DETAILS (stays a full page) and its fields ══════════════════════════
const open = (word, act) => `<div>${a(btn(word, { rank: 'link', after: 'arrow-right' }), act)}</div>`;
const notSet = '<span class="q">Not set yet</span>';
const details = {
  id: 'h-today-details', kind: 'page', tab: 'Today', title: 'Event Details',
  body: `<div><div class="h3">${S.hosts.join(' &amp; ')}</div>${q(`${RITE} · ${S.date} · ${S.city}`)}</div>
<div class="rowf">${K.select({ id: 'h-today-det-fold', options: ['How it looks', 'How it works', 'Your event', 'Guests and money', 'Event access'], on: 'Your event', views: 'h-today-det' })}</div>
${view('h-today-det', 'How it looks', `<div class="card pad">${kv('Font', 'Classic serif')}${kv('Colours', 'Sage and cream')}${kv('Buttons', 'Rounded')}${kv('Cover photo', 'Set')}${kv('Logo', 'C &amp; P')}${kv('Music', notSet)}</div>${open('Open the Event Hub', K.go('host:Hub'))}`)}
${view('h-today-det', 'How it works', `<div class="card rows">
${K.sw({ label: 'Guests take photos', sub: 'Papic, from their own phones', on: true })}
${K.sw({ label: 'E-Gifts', sub: 'Guests send straight to your account', on: true })}
${K.sw({ label: 'Your logo on the QR pass', on: true })}
${K.sw({ label: 'RSVP', sub: 'Guests answer from the Event Hub', on: true })}
</div><div class="card pad">${kv('Event Hub address', 'setnayan.com/carmina-and-paolo')}</div>${open('Open the Event Hub tools', K.open('h-tools'))}`)}
${view('h-today-det', 'Your event', `<div class="lab">The basics</div>
${rows(a(row({ t: 'Names', s: S.hosts.join(' &amp; '), chev: true }), K.open('h-today-field-names')), row({ t: 'Kind of wedding', s: RITE }), row({ t: 'Area', s: S.city }))}
<div class="lab">Key dates</div>
${rows(a(row({ t: 'Date &amp; time', s: `${S.date} · ${S.schedule[1][1]} ${S.schedule[1][0]}`, lead: lead('lock'), chev: true }), K.open('h-today-details-field')), ...S.schedule.slice(0, 4).filter((x, i) => i !== 2).map(([t, n]) => row({ t: n, s: t })))}
<div class="lab">Venues</div>
${rows(a(row({ t: 'Ceremony and reception', s: `${S.venue} · ${S.city}`, chev: true }), K.open('h-today-field-venues')))}
<div class="lab">Love Story &amp; message</div>
<div class="card pad">${kv('Love Story', notSet)}${kv('Special message', notSet)}${kv('What everyone wears', notSet)}</div>`, true)}
${view('h-today-det', 'Guests and money', `<div class="lab">Guests</div>
<div class="card pad">${kv('On your list', S.guests.length)}${kv('Coming', coming)}</div>${open('Open Guests', K.go('host:Guests'))}
<div class="lab">Budget</div>
<div class="card pad">${kv('Target', php(M.target))}${kv('Agreed', php(M.agreed))}${kv('Paid', php(M.paid))}${kv('Still owed', php(M.stillOwed))}</div>${open('Open Budget', K.open('h-budget'))}
<div class="lab">Your suppliers</div>
<div class="card pad">${kv('Booked', B.length)}${kv('On your list', S.suppliers.length)}</div>${open('Open Suppliers', K.go('host:Suppliers'))}
<div class="lab">Services</div>
<div class="card rows"><div class="frow"><div class="l">Your plan</div><b>${PLAN}</b></div>${K.sw({ label: 'Plan it myself', sub: 'Setnayan AI steps back' })}</div>${open('Open your plan', K.open('h-today-plan'))}
<div class="lab">Purchases</div>
${open('Open Documents', K.open('h-documents'))}`)}
${view('h-today-det', 'Event access', `${q('Who can open this event, and what each person can change.')}
${K.list('h-today-people', [
    K.item(row({ t: S.hosts[0], s: 'Host · you' })),
    K.item(row({ t: S.hosts[1], s: 'Host' })),
    K.item(`<div class="row"><div class="t"><b>${S.guests[5].n}</b><span>Helper · Guests: Edit · Seats: View</span></div>${trash(`${S.guests[5].n} removed`)}</div>`),
  ], { emptyWord: 'Nobody has access yet.' })}
${K.tpl('h-today-people-tpl', K.item(`<div class="row"><div class="t"><b>{{v}}</b><span>Helper · invited · waiting for them to accept</span></div>${trash('Invite withdrawn')}</div>`))}
${K.input({ id: 'h-today-people-in', label: 'Invite a helper by email', type: 'email', placeholder: 'name@example.com', enter: 'h-today-people-add' })}
<div>${a(btn('Send invite', { icon: 'send' }), 'id="h-today-people-add"', K.add('h-today-people', 'h-today-people-in', 'h-today-people-tpl'), 'data-at="end"', K.toast('Invite sent by email'))}</div>
${rows(a(row({ t: 'Put this away', s: 'Off your active list. Nothing is deleted.', chev: true }), K.open('h-today-putaway')))}`)}`,
};
const field = (id, title, group, body, word) => ({ id, kind: 'page', tab: 'Today', title, sub: group, body, footer: main(word, 'check', K.submit(), K.toast('Saved', { then: 'close' })) });
const fields = [
  field('h-today-details-field', 'Date &amp; time', 'Your event · Key dates', `<div class="card pad col-g"><div class="rowf">${ic('lock', 18)}<b>${S.date}</b></div>${q(`Fixed by your booking: ${B.map((s) => s.n).join(', ')}.`)}<div>${a(btn('Contact support', { icon: 'life-buoy' }), K.toast('Your request to change the date was sent to support.'))}</div></div>
${K.input({ id: 'h-today-f-arrive', label: 'Guests arrive', type: 'time', value: '14:30', required: true })}
${K.input({ id: 'h-today-f-ceremony', label: 'Ceremony', type: 'time', value: '15:00', required: true })}
${K.input({ id: 'h-today-f-reception', label: 'Reception', type: 'time', value: '17:00' })}`, 'Save times'),
  field('h-today-field-names', 'Names', 'Your event · The basics', `${K.input({ id: 'h-today-f-n1', label: 'First host', value: S.hosts[0], required: true })}
${K.input({ id: 'h-today-f-n2', label: 'Second host', value: S.hosts[1], required: true })}
${K.input({ id: 'h-today-f-n3', label: 'How your names appear', value: S.eventPlain, required: true })}
${q('Your names show on the Event Hub, on invites and on every QR pass.')}`, 'Save names'),
  field('h-today-field-venues', 'Venues', 'Your event · Venues', `${K.input({ id: 'h-today-f-v1', label: 'Ceremony venue', value: S.venue, required: true })}
${K.input({ id: 'h-today-f-v2', label: 'Reception venue', value: S.venue })}
${K.input({ id: 'h-today-f-v3', label: 'City', value: S.city, required: true })}
${q('Guests get directions to these from the Event Hub.')}`, 'Save venues'),
];
const putAway = {
  id: 'h-today-putaway', kind: 'sheet', tab: 'Today', title: 'Put this away',
  body: `${q(`${S.event} goes off your active list, and its cameras and Memory lane go quiet: no new photos come in while it is put away.`)}
${q('<b>Nothing is deleted.</b> Every photo, the guest list and the page your guests use are all still here. Bring it back any time.')}`,
  footer: a(btn(`Yes, put ${S.event} away`, { icon: 'archive', cls: 'cta dngr' }), K.toast(`${S.eventPlain} is put away. Bring it back any time.`, { then: 'close' })),
};

export const panels = [
  findDate, pickDate, planSheet,
  budget, record, ...supSheets, ...paySheets, ...expSheets, budgetMore,
  schedule, ...chSheets, schedNeeds, schedAdd, schedTime,
  activity, clearance,
  documents, ...docSheets, riteSheet, ...conSheets, ...ordSheets, orderNew,
  nikah, refer,
  details, ...fields, putAway,
];
