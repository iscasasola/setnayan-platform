// Supplier › Today (approved drawing prototypes/supplier_five_tabs_2026-12-01, frames today-work · avatar · shop-settings;
// owner 1 Dec "yes to all"): the date, "n things to do", ONE list; a done row greys and stays. Plus the supplier's top bar:
// Chats (the list and every open chat, from the supplier's side: prototypes/unichat_live_v3_2026-11-20.html, Supplier phone),
// the photo menu (Settings · My Home · Sign out) and the way in (Open your shop: prototypes/open_shop_two_steps_2026-12-01.html).
// Shipped pages read: vendor-dashboard/page.tsx · _components/{supplier-today-first-screen,today-v2,overview-sections}.tsx ·
// messages · messages/[threadId] (thread-tools-sheet, vendor-payment-live) · lib/chat-plus.ts · notifications · settings ·
// payment-options · lib/vendor-verification.ts (the papers) · open-shop · open-shop/logo · open-shop/invite.
// Sample data only (K.SAMPLE.shop); no Setnayan price is typed.
import * as K from './kit.mjs';
const { a, btn, ib, st, row, rows, ic } = K;

const S = K.SAMPLE;
const SHOP = S.shop;
const P = 'sup-today';
const [CP, ANA, LIM, REYES, DELA] = SHOP.clients;
const SP = '<span class="sp"></span>';
const col = (...x) => `<div class="col-g">${x.flat().join('')}</div>`;
const lab = (t) => `<span class="lab">${t}</span>`;
const q = (t) => `<p class="q">${t}</p>`;
const kv = (k, v) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`;
const card = (...x) => `<div class="card pad">${x.flat().join('')}</div>`;
const line = (...x) => `<div class="rowf" style="flex-wrap:wrap">${x.join('')}</div>`;
const label = (word) => `aria-label="${word}"`;
const plain = (n) => n.replace(/&amp;/g, '&');
const av = (n) => `<span class="av">${plain(n).replace(/&/g, ' ').split(/\s+/).filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase()}</span>`;
/** "Sat, Dec 12, 2026" → "Dec 12" this year, "Jan 9, 2027" next year. */
const day = (d) => (d.endsWith('2026') ? d.replace(/^\w+, /, '').replace(/, \d{4}$/, '') : d.replace(/^\w+, /, ''));
const dot = (icon) => `<span style="display:grid;place-items:center;width:40px;height:40px;flex:none">${ic(icon)}</span>`;
const frow = (word, piece, sub = '') => `<div class="frow"><div class="l">${word}${sub ? `<small>${sub}</small>` : ''}</div>${piece}</div>`;
const noFiles = K.toast('This prototype has no camera or files. In the app, your phone’s picker opens here.');
/** Views of one small state, inline (a status word that follows a step). */
const inl = (group, ...views) => views.map((v, i) => (v ? a(K.step(group, i + 1, v), 'style="display:inline"') : '')).join('');

// ───────── Today: the one list (frame today-work) ─────────
const LIST = `${P}-list`;
const stId = (k) => `${P}-st-${k}`;
const wrap = (t) => `<span style="white-space:normal">${t}</span>`;
const todo = ({ k, icon, t, s, door }) =>
  K.item(a(row({ lead: a(ib(icon, 'fill'), K.check(), label('Tick when done')), t: wrap(t), s: `<span id="${stId(k)}">${s}</span>`, chev: true }), door), { s: 'open' });
const doneRow = (t) => K.item(row({ lead: dot('check'), t: wrap(t), s: 'Done', eg: true }), { s: 'done' });
const finish = (k) => K.set(stId(k), 'Done', 'ok', 'done');
const tomorrow = (k, group) =>
  a(K.step(group, 1, a(btn('Do it tomorrow', { rank: 'link' }), K.set(stId(k), 'Tomorrow', 'q', 'tomorrow'), K.toast('Moved to tomorrow', { then: 'close' }))), 'style="display:inline-flex"');
const openInPage = (door) => a(btn('Open in page', { rank: 'link', after: 'chevron-right' }), door);

export const tab = {
  name: 'Today',
  title: `<span class="lab" style="display:block">Sun, Dec 6</span>${K.count(LIST, 'open')} things to do`,
  body: K.list(LIST, [
    todo({ k: 'fee', icon: 'wallet', t: `Confirm ${CP.n}’s reservation fee`, s: `${st('Soon', 'warn')} · For ${day(CP.date)}`, door: K.open(`${P}-fee`) }),
    todo({ k: 'date', icon: 'calendar-days', t: 'Answer a date-change request', s: `${LIM.n} · Jan 9 to Jan 16`, door: K.open(`${P}-date`) }),
    todo({ k: 'review', icon: 'star', t: 'Reply to a review', s: `${DELA.n} · a verified client`, door: K.open(`${P}-review`) }),
    todo({ k: 'permit', icon: 'file-text', t: 'Renew your business permit', s: 'Ends Dec 20', door: K.open(`${P}-papers`) }),
    todo({ k: 'photo', icon: 'image-plus', t: `${SHOP.cards[3].n} needs a photo to go online`, s: 'Service cards', door: K.go('sup:Service cards') }),
    doneRow('Add your logo'),
    doneRow('Make your first service card'),
  ], { emptyWord: 'Nothing waiting on you. New asks land here first.' }),
};

// ───────── the three answers that open in place (the shipped forms: LockBody · DateChangeBody · ReviewBody) ─────────
const G_FEE = `${P}-fee`; // 1 waiting · 2 confirmed · 3 "it hasn’t reached you?" · 4 told it never arrived
const MSGS = (k) => `${P}-msgs-${k}`;
const feeYes = (opts = {}) => [K.add(MSGS('cp'), `${P}-rcpt-src`, `${P}-rcpt-tpl`), K.next(G_FEE, 2), finish('fee'), K.toast('Confirmed. Carmina and Paolo are told.', opts)];
const feeNo = (opts = {}) => [K.next(G_FEE, 4), finish('fee'), K.toast('Sent. They are told it has not arrived.', opts)];
const FEE_NO_NOTE = 'Their record of paying is cleared so they can send it again with the right receipt. It does not cancel the booking, and nothing about your date changes.';
const feeSheet = {
  id: `${P}-fee`, kind: 'sheet', tab: 'Today', title: 'Confirm the reservation fee',
  body: col(
    `<div><b class="h3">${CP.n}</b>${q(`They say they have made your first payment · ${day(CP.date)}`)}</div>`,
    card(kv('Amount', K.peso(CP.paid)), kv('How', 'GCash'), kv('Status', inl(G_FEE, st('Waiting for you', 'warn'), st('You confirmed it arrived', 'ok'), st('Waiting for you', 'warn'), st('You said it never arrived', 'bad')))),
    rows(a(row({ lead: ic('paperclip'), t: 'See what they sent', s: 'GCash receipt · 1 photo', chev: true }), K.toast('Their receipt opens here. This prototype has no files.'))),
    K.step(G_FEE, 1, col(
      a(btn('Yes, it arrived', { icon: 'check', rank: 'main', cls: 'cta' }), ...feeYes({ then: 'close' })),
      line(a(btn('It hasn’t reached you?', { rank: 'link' }), K.next(G_FEE, 3)), SP, tomorrow('fee', G_FEE)),
    )),
    K.step(G_FEE, 2, q(`${CP.n} got a receipt in the chat. Nothing else to do here.`)),
    K.step(G_FEE, 3, col(
      K.input({ id: `${P}-fee-why`, label: 'It hasn’t reached you?', placeholder: 'Why? (optional, they see this)' }),
      q(`What this does: ${FEE_NO_NOTE}`),
      line(a(btn('Back', { icon: 'arrow-left' }), K.next(G_FEE, 1)), SP, a(btn('It never arrived', { icon: 'x', cls: 'dngr' }), ...feeNo({ then: 'close' }))),
    )),
    K.step(G_FEE, 4, q(FEE_NO_NOTE)),
    line(openInPage(K.open('sup-client'))),
  ),
};

const G_DATE = `${P}-datec`; // 1 waiting · 2 moved · 3 unlocked
const dateSheet = {
  id: `${P}-date`, kind: 'sheet', tab: 'Today', title: 'Answer a date change',
  body: col(
    `<div><b class="h3">${LIM.n} asks to move their date</b>${q(`${LIM.type} · ${LIM.service}`)}</div>`,
    card(kv('From', 'Sat, Jan 9, 2027'), kv('To', 'Sat, Jan 16, 2027'), kv('Your answer', inl(G_DATE, st('Waiting for you', 'warn'), st('You can move', 'ok'), st('Service unlocked', 'q')))),
    K.step(G_DATE, 1, col(
      q('The new date clashes with your calendar. Tell them whether you can move with them. Answer by Dec 9: after that they may release the booking themselves.'),
      a(btn('Move to Sat, Jan 16', { icon: 'calendar-clock', rank: 'main', cls: 'cta' }), K.next(G_DATE, 2), finish('date'), K.toast('Saved. You told them you can move.', { then: 'close' })),
      a(btn('Unlock my service', { icon: 'log-out', cls: 'cta' }), K.next(G_DATE, 3), finish('date'), K.toast('Your service is unlocked and the booking released.', { then: 'close' })),
      q('What unlocking does: it releases this booking. Any payment is settled by the cancellation terms on the booking. Setnayan never decides a refund.'),
    )),
    K.step(G_DATE, 2, q('You told them you can move. Your held day moves with the date when they use it.')),
    K.step(G_DATE, 3, q('Your service is unlocked and the booking released. Any payment is settled by the cancellation terms on the booking.')),
    line(openInPage(K.go('sup:Clients')), SP, tomorrow('date', G_DATE)),
  ),
};

const G_REV = `${P}-rev`; // 1 writing · 2 posted
const REVIEW_QUOTE = '“The food was the talk of the party. The team set up early and stayed until the last guest.”';
const reviewSheet = {
  id: `${P}-review`, kind: 'sheet', tab: 'Today', title: 'Reply to a review',
  body: col(
    `<div><b class="h3">${DELA.n}</b>${q(`5 of 5 · 3 days ago · ${DELA.type}, ${day(DELA.date)}`)}</div>`,
    card(`<div>${REVIEW_QUOTE}</div>`),
    lab('Your public reply'),
    K.list(`${P}-replies`, [], { emptyWord: 'No reply yet.' }),
    K.tpl(`${P}-reply-tpl`, K.item(row({ lead: av(SHOP.n), t: SHOP.n, s: wrap('{{v}}') }))),
    K.step(G_REV, 1, col(
      K.area({ id: `${P}-reply`, placeholder: 'Write your public reply. Couples reading your shop will see it.', required: true }),
      q('One public reply, and it’s final once posted.'),
    )),
    K.step(G_REV, 2, q('Posted. Couples reading your shop see it under the review.')),
    line(openInPage(K.go('sup:Shop')), SP, tomorrow('review', G_REV)),
  ),
  footer: K.step(G_REV, 1, a(btn('Post reply', { icon: 'reply', rank: 'main', cls: 'cta' }), K.submit(), K.add(`${P}-replies`, `${P}-reply`, `${P}-reply-tpl`), K.next(G_REV, 2), finish('review'), K.toast('Reply posted', { then: 'close' })))
    + K.step(G_REV, 2, a(btn('Done', { icon: 'check', cls: 'cta' }), K.close())),
};

// ───────── Chats: one row per event, and each event’s chat from the supplier’s side ─────────
const me = (t) => `<div style="align-self:flex-end;max-width:84%;padding:8px 12px;border-radius:var(--r-md);background:var(--wash)">${t}</div>`;
const them = (t) => `<div class="card" style="align-self:flex-start;max-width:84%;padding:8px 12px">${t}</div>`;
const quiet = (t) => `<div class="q" style="align-self:center;text-align:center">${t}</div>`;
const chatCard = (kind, inner, mine = false) => `<div class="card col-g" style="align-self:${mine ? 'flex-end' : 'flex-start'};width:88%;padding:12px 14px;gap:6px">${lab(kind)}${inner}</div>`;
const turn = (html) => `<div class="q" style="flex:none">${html}</div>`;
const threadOf = (k) => (k === 'cp' ? 'sup-chat-thread' : `${P}-thread-${k}`);
const trayOf = (k) => `${P}-plus-${k}`;
const stepOf = (k) => `${P}-tray-${k}`;
/** The quote a service card makes (sample): the card’s total as this shop’s clients were quoted it. */
const CARD_TOTAL = { [CP.service]: CP.agreed, [LIM.service]: LIM.agreed, [REYES.service]: REYES.quote };
const ONLINE = SHOP.cards.filter((c) => c.s === 'Online').map((c) => c.n);
const quoteCard = (service, total, state, note = '') => chatCard('Quotation', `<b>${service}</b>${note ? `<div>${note}</div>` : ''}<div>${kv('Total', K.peso(total))}</div>${state}`, true);
const waiting = (c) => st(`Waiting for ${c.n}`, 'warn');

const feeCard = `<div class="card col-g" style="flex:none;padding:14px;gap:8px">
${line(lab('Payment'), SP, inl(G_FEE, st('Waiting for you', 'warn'), st('Received', 'ok'), st('Waiting for you', 'warn'), st('Not received', 'bad')))}
<div><b>Reservation fee</b> · ${K.peso(CP.paid)}</div>
${q('Carmina logged it · GCash · receipt attached')}
${K.step(G_FEE, 1, line(a(btn('Not received'), K.next(G_FEE, 3)), SP, a(btn('Confirm received', { icon: 'check', rank: 'main' }), ...feeYes())))}
${K.step(G_FEE, 2, q('You confirmed it arrived. They got a receipt.'))}
${K.step(G_FEE, 3, col(K.input({ id: `${P}-fee-why2`, placeholder: 'Why? (optional, they see this)' }), line(a(btn('Back', { icon: 'arrow-left' }), K.next(G_FEE, 1)), SP, a(btn('Tell them it hasn’t arrived', { cls: 'dngr' }), ...feeNo()))))}
${K.step(G_FEE, 4, q('You told them it has not arrived. Their record is cleared so they can send it again.'))}
</div>`;

const THREADS = [
  { k: 'cp', c: CP, who: 'Carmina', unread: false, stage: 'booked',
    last: inl(G_FEE, '<b>Your turn</b> · confirm the reservation fee', 'Their turn · second payment due Dec 9', '<b>Your turn</b> · confirm the reservation fee', 'Their turn · they send the receipt again'),
    pin: `${turn(inl(G_FEE, '<b>Your turn</b> · confirm the reservation fee', 'Their turn · second payment due Dec 9', '<b>Your turn</b> · confirm the reservation fee', 'Their turn · they send the receipt again'))}
<div class="card" style="flex:none;padding:6px 14px">${kv('Paid', `${K.peso(CP.paid)} of ${K.peso(CP.agreed)}`)}</div>${feeCard}`,
    extra: `<div hidden>${K.input({ id: `${P}-rcpt-src`, value: 'Reservation fee' })}</div>${K.tpl(`${P}-rcpt-tpl`, chatCard('Receipt', `<b>{{v}}</b><div>${kv('Amount', K.peso(CP.paid))}${kv('Payment', st('Confirmed by you', 'ok'))}</div>`, true))}`,
    versions: [['Version 1', 'Sent Oct 1 · accepted Oct 2', CP.agreed, st('Accepted', 'ok')]],
    msgs: [
      quiet('Oct 1'),
      quoteCard(CP.service, CP.agreed, st('Accepted · booked', 'ok')),
      quiet('Nov 30'),
      me('Hi Carmina! The tasting notes are in. Here is the final menu.'),
      chatCard('File', `<b>Menu-final.pdf</b>${q('PDF · 2 pages')}`, true),
      quiet('Today'),
      chatCard('Payment', `<b>Second payment</b><div>${kv('Amount', K.peso(S.money.nextDue))}${kv('Due', 'Dec 9')}</div>${waiting(CP)}`, true),
      them('Thank you! We will send it by Dec 9.'),
    ] },
  { k: 'ana', c: ANA, who: 'Ana', unread: true, stage: 'asked',
    last: '<b>Your turn</b> · reply with a quote',
    pin: turn(`<span id="${P}-turn-ana"><b>Your turn</b> · reply with a quote</span>`),
    versions: [],
    msgs: [
      quiet('Today'),
      chatCard('Inquiry', `<b>${ANA.service}</b><div>${kv('Event', `${ANA.type} · ${ANA.date}`)}${kv('Guests', 'About 150')}</div>`),
      them('Hi! Is Mar 13 still open? We are looking at your Filipino buffet for about 150 guests.'),
    ] },
  { k: 'lim', c: LIM, who: 'the Lim family', unread: true, stage: 'booked',
    last: inl(G_DATE, '<b>Your turn</b> · answer the date change', 'Their turn · you can move to Jan 16', 'Closed · you unlocked your service'),
    pin: turn(inl(G_DATE, '<b>Your turn</b> · answer the date change', 'Their turn · you can move to Jan 16', 'You unlocked your service')),
    versions: [['Version 1', 'Sent Nov 16 · accepted Nov 18', LIM.agreed, st('Accepted', 'ok')]],
    msgs: [
      quiet('Nov 18'),
      quoteCard(LIM.service, LIM.agreed, st('Accepted · booked', 'ok')),
      chatCard('Receipt', `<b>Reservation fee</b><div>${kv('Amount', K.peso(LIM.paid))}${kv('Payment', st('Confirmed by you', 'ok'))}</div>`, true),
      quiet('Today'),
      chatCard('Date change', `<b>Sat, Jan 9 → Sat, Jan 16</b>${inl(G_DATE, st('Waiting for you', 'warn'), st('You can move', 'ok'), st('Service unlocked', 'q'))}${line(a(btn('Answer', { icon: 'calendar-clock' }), K.open(`${P}-date`)))}`),
      them('Hi po! The venue moved us to Jan 16. Can you still do it?'),
    ] },
  { k: 'reyes', c: REYES, who: 'the Reyes family', unread: false, stage: 'quoted',
    last: 'Their turn · quote sent Dec 3',
    pin: turn(`<span id="${P}-turn-reyes">Their turn · quote sent Dec 3</span>`),
    versions: [['Version 1', 'Sent Dec 3 · good until Dec 17', REYES.quote, st('Sent', 'q')]],
    msgs: [
      quiet('Dec 3'),
      them('Good day! Can you do a merienda table for a baptism on Jan 17?'),
      me('Yes, we are free that day. Here is our quote.'),
      quoteCard(REYES.service, REYES.quote, waiting(REYES), q('Good until Dec 17')),
    ] },
  { k: 'dela', c: DELA, who: 'the Dela Cruz family', unread: false, stage: 'booked',
    last: inl(G_REV, '<b>Your turn</b> · reply to their review', 'Done · you replied to their review'),
    pin: turn(inl(G_REV, '<b>Your turn</b> · reply to their review', 'Done · you replied to their review')),
    versions: [['Version 1', 'Sent Nov 2 · accepted Nov 4', DELA.agreed, st('Accepted', 'ok')]],
    msgs: [
      quiet('Nov 28'),
      chatCard('Receipt', `<b>Full payment</b><div>${kv('Amount', K.peso(DELA.paid))}${kv('Payment', st('Confirmed by you', 'ok'))}</div>`, true),
      me('Thank you for having us! It was a lovely party.'),
      quiet('Dec 3'),
      chatCard('Review', `<b>5 of 5</b><div>${REVIEW_QUOTE}</div>${inl(G_REV, line(a(btn('Reply', { icon: 'reply' }), K.open(`${P}-review`))), st('You replied', 'ok'))}`),
      them('Salamat! Everyone asked who the caterer was.'),
    ] },
];

const thread = (t) => ({
  id: threadOf(t.k), kind: 'page', tab: 'Today', title: t.c.n, sub: `${t.c.type} · ${day(t.c.date)} · ${t.c.s}`,
  action: a(ib('info'), t.k === 'cp' ? K.open('sup-client') : K.go('sup:Clients'), label('Client details')),
  // Newest first in the page source and drawn bottom-up, so the chat opens on its latest message and a sent one shows at once.
  body: `${t.pin}<div data-list="${MSGS(t.k)}" style="flex:1;min-height:120px;overflow-y:auto;display:flex;flex-direction:column-reverse;gap:8px">${[...t.msgs].reverse().join('')}</div>${K.tpl(`${P}-bubble-${t.k}`, me('{{v}}'))}${t.extra || ''}`,
  footer: `<div class="rowf">${a(ib('plus', 'fill'), K.next(stepOf(t.k), 1), K.open(trayOf(t.k)), label('Add to the chat'))}<div style="flex:1;min-width:0">${K.input({ id: `${P}-in-${t.k}`, placeholder: `Message ${plain(t.who)}`, enter: `${P}-send-${t.k}` })}</div>${a(ib('send', 'fill'), `id="${P}-send-${t.k}"`, K.add(MSGS(t.k), `${P}-in-${t.k}`, `${P}-bubble-${t.k}`), label('Send'))}</div>`,
});

// The ＋ tray, "Add to chat" (lib/chat-plus.ts `supplierPlusRows`, in its order): tiles two across, the quote first and full
// width, a shut tile drawn with its lock and its reason. A tile drops its card into the chat.
const tile = (icon, t, { s = '', wide = false, shut = '', more = false, act = [] } = {}) =>
  a(`<div class="card" style="display:flex;align-items:center;gap:10px;padding:10px 12px;min-height:56px${wide ? ';grid-column:1/-1' : ''}${shut ? ';opacity:.5' : ''}">${ic(shut ? 'lock' : icon)}<span style="display:flex;flex-direction:column;min-width:0;flex:1"><b>${t}</b>${shut || s ? `<span class="q">${shut || s}</span>` : ''}</span>${!shut && wide && more ? ic('chevron-right', 18) : ''}</div>`, ...act);
const TOOLS = [
  { key: 'offer', t: 'Drop an offer', kind: 'Offer', icon: 'badge-percent', needs: 'quote', state: (c) => st(`${c.n} can apply it with one tap`, 'acc') },
  { key: 'plan', t: 'Payment plan', kind: 'Payment plan', icon: 'banknote', state: waiting },
  { key: 'payment', t: 'Ask for a payment', kind: 'Payment', icon: 'hand-coins', needs: 'booking', state: (c) => `<div>${kv('Still to pay', K.peso(c.agreed - c.paid))}</div>${waiting(c)}` },
  { key: 'meeting', t: 'Dates &amp; times', kind: 'Meeting', icon: 'calendar-clock', state: waiting },
  { key: 'photos' }, { key: 'camera' },
  { key: 'decision', t: 'Decision', kind: 'Decision', icon: 'pin', state: () => st('Pinned until it is settled', 'acc') },
  { key: 'poll', t: 'Poll', kind: 'Poll', icon: 'vote', state: () => '<div class="opt" data-toggle>Yes</div><div class="opt" data-toggle>No</div>' },
  { key: 'form', t: 'Form', kind: 'Form', icon: 'clipboard-list', needs: 'booking', state: waiting },
];
const tray = (t) => {
  const g = stepOf(t.k);
  const words = `${P}-words-${t.k}`;
  const tplOf = (key) => `${P}-tpl-${t.k}-${key}`;
  const drops = TOOLS.filter((x) => x.kind);
  const back = line(a(btn('Back', { icon: 'arrow-left' }), K.next(g, 1)));
  const quoteTile = t.stage === 'booked'
    ? tile('receipt-text', 'Change quote', { wide: true, shut: 'Booked at this quote · propose a change order on their Schedule' })
    : tile('receipt-text', t.stage === 'asked' ? 'Make a quote' : 'Change quote', { wide: true, more: true, s: 'Your service cards and offers go in here', act: [K.next(g, 3)] });
  const toolTile = (x) => {
    if (x.key === 'photos') return tile('paperclip', 'Photos &amp; files', { act: [noFiles] });
    if (x.key === 'camera') return tile('camera', 'Camera', { act: [noFiles] });
    if (x.needs === 'quote' && t.stage !== 'quoted') return tile(x.icon, x.t, { shut: t.stage === 'asked' ? 'After your first quote' : 'Booked at this quote' });
    if (x.needs === 'booking' && t.stage !== 'booked') return tile(x.icon, x.t, { shut: 'After booking', wide: x.key === 'form' });
    if (x.key === 'payment' && t.c.agreed === t.c.paid) return tile(x.icon, x.t, { shut: 'Paid in full' });
    return tile(x.icon, x.t, { wide: x.key === 'form', act: [K.add(MSGS(t.k), words, tplOf(x.key)), K.close(), K.toast(`${plain(x.t).replace('&', 'and')} sent`)] });
  };
  const quoteView = (service) => K.view(`${P}-q-${t.k}`, service, col(
    card(kv(service, K.peso(CARD_TOTAL[service])), kv('Good until', 'Dec 20 · 14 days'), kv('<b>Total</b>', K.peso(CARD_TOTAL[service]))),
    a(btn('Send quote', { icon: 'send', rank: 'main', cls: 'cta' }), K.add(MSGS(t.k), `${P}-qnote-${t.k}`, `${P}-qtpl-${t.k}-${ONLINE.indexOf(service)}`), K.set(`${P}-turn-${t.k}`, 'Their turn · quote sent today'), K.next(g, 1), K.close(), K.toast('Quote sent')),
  ), service === t.c.service);
  const quoteMaker = t.stage === 'booked' ? '' : K.step(g, 3, col(
    back,
    `<div><b class="h2">${t.stage === 'asked' ? 'Make a quote' : 'Change quote'}</b>${q('It reads like the quote. Pick the service card it is built from.')}</div>`,
    `<div class="card rows">${frow('Service card', K.select({ id: `${P}-qcard-${t.k}`, options: ONLINE, on: t.c.service, views: `${P}-q-${t.k}` }), 'Only cards that are online')}</div>`,
    K.input({ id: `${P}-qnote-${t.k}`, label: 'A line to go with it', value: 'Here is our quote for your day.' }),
    ONLINE.map(quoteView).join(''),
    ONLINE.map((service, i) => K.tpl(`${P}-qtpl-${t.k}-${i}`, quoteCard(service, CARD_TOTAL[service], waiting(t.c), '{{v}}'))).join(''),
  ));
  return {
    id: trayOf(t.k), kind: 'sheet', tab: 'Today', title: 'Add to chat',
    body: [
      K.step(g, 1, col(
        K.input({ id: words, label: 'Say it in a few words, then pick a tile', placeholder: 'Can we meet on Dec 8 at 3 PM?' }),
        `<div class="g2" style="gap:8px">${quoteTile}${TOOLS.map(toolTile).join('')}${tile('puzzle', 'Share from your widgets', { wide: true, more: true, s: 'A cake, a layout, a timeline, a script, a playlist', act: [K.next(g, 2)] })}${
          t.versions.length ? tile('history', 'Every version', { wide: true, more: true, s: 'The quote’s full history', act: [K.next(g, 4)] }) : tile('history', 'Every version', { wide: true, shut: 'After your first quote' })}</div>`,
        drops.map((x) => K.tpl(tplOf(x.key), chatCard(x.kind, `<b>{{v}}</b>${x.state(t.c)}`, true))).join(''),
      )),
      K.step(g, 2, col(back, '<b class="h2">Share from your widgets</b>', q('None of your widgets can be shared yet. Add Run of show or Emcee script to your Shop from the Toolkit.'), line(a(btn('Open the Store', { icon: 'store' }), K.go('sup:Shop'))))),
      quoteMaker,
      t.versions.length ? K.step(g, 4, col(back, `<div><b class="h2">Every version</b>${q(`The quote’s full history with ${t.c.n}`)}</div>`, rows(...t.versions.map(([v, when, total, state]) => row({ t: `${v} · ${t.c.service}`, s: when, eb: K.peso(total), e: state }))))) : '',
    ].join(''),
  };
};

const chatRow = (t) => K.item(a(row({ lead: av(t.c.n), t: t.c.n, s: `${t.c.s} · ${t.last.replace(/<(\/?)b>/g, '<$1strong>')}`, e: a(ib('archive'), K.remove('Archived'), label('Archive')) }), K.open(threadOf(t.k))), { s: t.unread ? 'unread' : 'read' });
const unreadFirst = THREADS.filter((t) => t.unread);
const chatList = {
  id: 'sup-chats', kind: 'rise', tab: 'Today', title: 'Chats', sub: `${SHOP.n} · one chat per event`,
  body: `<div data-list="${P}-chat-all" class="col-g">
${K.pills(`${P}-chats`, ['All', 'Unread'])}
${K.view(`${P}-chats`, 'All', col(lab('Unread · pinned'), K.list(`${P}-chat-new`, unreadFirst.map(chatRow), { emptyWord: 'No unread chats to show.' }), lab('Recent'), K.list(`${P}-chat-old`, THREADS.filter((t) => !t.unread).map(chatRow), { emptyWord: 'No other chats to show.' })), true)}
${K.view(`${P}-chats`, 'Unread', col(K.list(`${P}-chat-unread`, unreadFirst.map(chatRow), { emptyWord: 'No unread chats to show.' })))}
</div>`,
  footer: K.search(`${P}-chat-all`, 'Search chats'),
};

// ───────── the photo menu (frame avatar: Settings · My Home · Sign out) and Settings (frame shop-settings) ─────────
const photoMenu = {
  id: 'sup-photo', kind: 'sheet', tab: 'Today', title: SHOP.n,
  body: rows(
    a(row({ lead: ic('settings'), t: 'Settings', s: 'Notifications · getting paid · help', chev: true }), K.open(`${P}-settings`)),
    a(row({ lead: ic('house'), t: 'My Home', s: 'The events you plan yourself', chev: true }), K.go('home:Home')),
    a(row({ lead: ic('plus'), t: 'Open another shop', s: 'A second shop under your account', chev: true }), K.next(`${P}-open`, 1), K.open(`${P}-open`)),
    a(row({ lead: ic('log-out'), t: 'Sign out' }), K.toast('This is a prototype: you stay signed in.', { then: 'close' })),
  ),
};

const G_NREAD = `${P}-nread`; // 1 some are new · 2 all read
const settings = {
  id: `${P}-settings`, kind: 'sheet', tab: 'Today', title: 'Settings',
  body: col(
    rows(
      a(row({ lead: ic('panels-top-left'), t: 'Your page', s: 'Look, link, reviews', chev: true }), K.go('sup:Shop')),
      a(row({ lead: ic('file-text'), t: 'Papers', s: 'Your papers and their dates', chev: true }), K.open(`${P}-papers`)),
      a(row({ lead: ic('wallet'), t: 'Getting paid', s: 'Couples can see how to pay you', chev: true }), K.open(`${P}-paid`)),
    ),
    lab('Notifications'),
    rows(
      K.sw({ label: 'Push notifications', sub: 'On this phone, when a couple writes, books or pays', on: true }),
      a(row({ lead: ic('bell-ring'), t: 'Recent notifications', s: inl(G_NREAD, '3 new in the bell', 'Nothing new in the bell'), chev: true }), K.open(`${P}-notifications`)),
    ),
    rows(
      a(row({ lead: ic('users-round'), t: 'Team', s: 'Who helps you, and what each can do', chev: true }), K.go('sup:Shop')),
      a(row({ lead: ic('wrench'), t: 'More tools', s: 'What couples see · with others · protection', chev: true }), K.go('sup:Shop')),
      a(row({ lead: ic('life-buoy'), t: 'Help', s: 'How fees work · how booking works · report a problem', chev: true }), K.open(`${P}-help`)),
      a(row({ lead: ic('user-round'), t: 'Account', s: 'Profile · password · delete account', chev: true }), K.toast('Your account page opens here: profile, password, delete account.')),
      a(row({ lead: ic('repeat'), t: 'Your events', s: 'Switch to My Home: the events you plan yourself', chev: true }), K.go('home:Home')),
    ),
    line(...['Terms', 'Privacy', 'Acceptable use', 'Cookies', 'Refunds'].map((w) => a(btn(w, { rank: 'link' }), K.toast(`The ${w} page opens here.`)))),
  ),
};

// Papers (Settings › Papers; the four required documents, lib/vendor-verification.ts DOC_SLOTS; the renewal words, lib/papers-renewal.ts)
const G_PERMIT = `${P}-permit`; // 1 ends soon · 2 sent, waiting for the check
const paper = (t, s) => a(row({ lead: ic('file-text'), t, s, chev: true }), K.toast(`${plain(t)} opens here. This prototype has no files.`));
const papers = {
  id: `${P}-papers`, kind: 'sheet', tab: 'Today', title: 'Papers',
  body: col(
    line(st('Setnayan Verified', 'ok'), SP, `<span class="q">Setnayan checks them, then you keep the Verified check.</span>`),
    K.step(G_PERMIT, 1, card(
      '<b>14 days left: renew your papers by Dec 20</b>',
      q('After Dec 20 new couples can’t find you until your papers are checked. Bookings you already have carry on.'),
    )),
    K.step(G_PERMIT, 2, card('<b>Waiting for Setnayan</b>', q('Your new permit is in. A person checks it. Your shop stays listed and couples can still book you.'))),
    rows(
      paper('DTI or SEC registration', 'Still good · no end date'),
      paper('BIR 2303', 'Still good · no end date'),
      row({ lead: ic('file-text'), t: 'Business Permit', s: inl(G_PERMIT, 'Valid until Dec 20', 'This year’s permit sent'), e: inl(G_PERMIT, st('Ends soon', 'warn'), st('Checking', 'q')) }),
      paper('Owner’s ID', 'Checked'),
    ),
    q('PDF, JPG or PNG, up to 15 MB each.'),
  ),
  footer: K.step(G_PERMIT, 1, a(btn('Upload this year’s permit', { icon: 'upload', rank: 'main', cls: 'cta' }), K.next(G_PERMIT, 2), finish('permit'), K.toast('Permit sent. Waiting for Setnayan’s check.')))
    + K.step(G_PERMIT, 2, a(btn('Done', { icon: 'check', cls: 'cta' }), K.close())),
};

// Getting paid (payment-options/surface.tsx): how clients pay you; Setnayan never holds the money.
const payRow = ({ k, t, s, primary }) => K.item(row({
  lead: ic(k === 'qr' ? 'qr-code' : 'landmark'), t, s: `${s} · <span id="${P}-pay-st-${k}" class="st ${primary ? 'ok' : 'q'}">${primary ? 'Primary' : 'Shown to clients'}</span>`,
  e: `<div class="rowf">${primary ? '' : a(btn('Make primary'), K.set(`${P}-pay-st-${k}`, 'Primary', 'ok'), K.toast('Saved. Clients see this one first.'))}${a(ib('trash-2'), K.remove('Payment option removed'), label('Remove this payment option'))}</div>`,
}));
const paid = {
  id: `${P}-paid`, kind: 'sheet', tab: 'Today', title: 'How clients pay you',
  body: col(
    q('Couples pay you directly with whatever you add here. Setnayan never holds the money.'),
    K.list(`${P}-pay`, [
      payRow({ k: 'gcash', t: 'GCash', s: 'Lira Mendoza · 0917 555 0142', primary: true }),
      payRow({ k: 'bdo', t: 'BDO', s: 'Lira Catering · ends 4471' }),
    ], { emptyWord: 'No payment options yet.' }),
    K.tpl(`${P}-pay-tpl`, K.item(row({ lead: ic('landmark'), t: '{{v}}', s: 'New · shown to clients', e: a(ib('trash-2'), K.remove('Payment option removed'), label('Remove this payment option')) }))),
  ),
  footer: a(btn('Add a payment option', { icon: 'plus', rank: 'main', cls: 'cta' }), K.open(`${P}-add-pay`)),
};
const PAY_KINDS = ['Bank / e-wallet', 'QR code', 'Payment link'];
const addPay = {
  id: `${P}-add-pay`, kind: 'sheet', tab: 'Today', title: 'Add a payment option',
  body: col(
    `<div class="card rows">${frow('What kind of payment option?', K.select({ id: `${P}-pay-kind`, options: PAY_KINDS, views: `${P}-pay-kind` }))}</div>`,
    K.input({ id: `${P}-pay-name`, label: 'Account name', placeholder: 'Juan Dela Cruz' }),
    K.view(`${P}-pay-kind`, PAY_KINDS[0], col(
      `<div class="card rows">${frow('Provider', K.select({ id: `${P}-pay-prov`, options: ['BDO', 'GCash', 'Maya', 'BPI', 'UnionBank'] }))}</div>`,
      K.input({ id: `${P}-pay-no`, label: 'Account number / mobile', placeholder: '0917 000 0000  ·  1234 5678 90' }),
      q('Shown to your clients so they can pay you. Double-check it’s correct.'),
    ), true),
    K.view(`${P}-pay-kind`, PAY_KINDS[1], col(
      lab('QR image'),
      line(a(btn('Upload your QR', { icon: 'upload' }), noFiles)),
      K.input({ id: `${P}-pay-where`, label: 'Where it sends money', placeholder: 'GCash · 0917…' }),
    )),
    K.view(`${P}-pay-kind`, PAY_KINDS[2], col(K.input({ id: `${P}-pay-link`, label: 'Payment link', placeholder: 'maya.me/yourbusiness' }), q('Maya, PayPal, Stripe…'))),
    K.input({ id: `${P}-pay-label`, label: 'Label (optional)', placeholder: 'Main account' }),
    K.input({ id: `${P}-pay-note`, label: 'Note for clients (optional)', placeholder: 'Send the screenshot after paying' }),
  ),
  footer: a(btn('Save payment option', { icon: 'check', rank: 'main', cls: 'cta' }), K.add(`${P}-pay`, `${P}-pay-name`, `${P}-pay-tpl`), 'data-at="end"', K.toast('Payment option saved', { then: 'close' })),
};

// Notifications › Recent (notifications-view.tsx): Today / Earlier, "Mark all read", and the row back to Settings.
const note = (t, s, door, fresh = false) => a(row({ t, s, e: fresh ? inl(G_NREAD, st('New', 'acc'), '') : '', chev: true }), door);
const notifications = {
  id: `${P}-notifications`, kind: 'sheet', tab: 'Today', title: 'Notifications',
  body: col(
    line(lab('Today'), SP, K.step(G_NREAD, 1, a(btn('Mark all read', { rank: 'link' }), K.next(G_NREAD, 2), K.toast('All marked read'))) + K.step(G_NREAD, 2, '<span class="q">All read</span>')),
    rows(
      note(`${CP.n} logged a payment`, 'Reservation fee · confirm it arrived', K.open(`${P}-fee`), true),
      note(`${ANA.n} asked about Mar 13`, `${ANA.service} · reply with a quote`, K.open(threadOf('ana')), true),
      note(`${LIM.n} asks to move their date`, 'Jan 9 to Jan 16 · answer by Dec 9', K.open(`${P}-date`), true),
    ),
    lab('Earlier'),
    rows(
      note(`${DELA.n} left a review`, '5 of 5 · Dec 3', K.open(`${P}-review`)),
      note('Your business permit ends Dec 20', 'Papers · Dec 1', K.open(`${P}-papers`)),
      note(`${REYES.n} opened your quote`, `${REYES.service} · Dec 4`, K.open(threadOf('reyes'))),
    ),
    rows(a(row({ t: 'Push and email', s: 'How we reach you · Settings', chev: true }), K.open(`${P}-settings`))),
  ),
};

// Help (settings-rows.ts SUPPLIER_HELP_ROWS): five doors.
const G_TALK = `${P}-talk`;
const help = {
  id: `${P}-help`, kind: 'sheet', tab: 'Today', title: 'Help',
  body: col(
    K.step(G_TALK, 1, rows(
      a(row({ t: 'How fees work', s: 'A fee on bookings, unless you are the first to bring the event', chev: true }), K.toast('The Help answer “What do suppliers pay Setnayan” opens here.')),
      a(row({ t: 'How booking works', s: 'They ask · you agree · the fee · they are told', chev: true }), K.toast('The Help answer “How booking works” opens here.')),
      a(row({ t: 'Getting paid', s: 'Couples pay you directly: bank, GCash or QR', chev: true }), K.open(`${P}-paid`)),
      a(row({ t: 'Report a problem', s: 'A couple · a booking · a stolen photo', chev: true }), K.go('sup:Clients'), K.toast('Pick the client the problem is about.')),
      a(row({ t: 'Talk to Setnayan', s: 'Send us a message', chev: true }), K.next(G_TALK, 2)),
    )),
    K.step(G_TALK, 2, col(
      line(a(btn('Back', { icon: 'arrow-left' }), K.next(G_TALK, 1))),
      K.area({ id: `${P}-talk-msg`, label: 'Talk to Setnayan', placeholder: 'What do you need help with?' }),
      a(btn('Send message', { icon: 'send', rank: 'main', cls: 'cta' }), K.next(G_TALK, 1), K.toast('Message sent to Setnayan', { then: 'close' })),
    )),
  ),
};

// ───────── the way in: Open your shop (two steps, then logo and cover, then "Invite shops you trust") ─────────
const G_OPEN = `${P}-open`;
const TRADES = ['Cakes', 'Catering', 'Coffee and dessert bar', 'Coordination', 'Florist', 'Lights and sound', 'Music', 'Photo and video', 'Venue'];
const YEARS = ['2026', '2025', '2024', '2023', '2022', '2021', '2020', '2019', '2018', 'Before 2018'];
const stepHead = (small, big, words = '') => `<div>${lab(small)}<div class="h2">${big}</div>${words ? q(words) : ''}</div>`;
const openShop = {
  id: `${P}-open`, kind: 'rise', tab: 'Today', title: 'Open your shop', sub: 'A second shop under your account',
  body: [
    K.step(G_OPEN, 1, col(
      stepHead('Step 1 of 2 · Free', 'Your shop'),
      K.input({ id: `${P}-os-name`, label: 'Shop name', value: 'Lira Cakes', required: true }),
      q('Your page: setnayan.com/liracakes · available'),
      `<div class="card rows">${frow('What do you do?', K.select({ id: `${P}-os-trade`, options: TRADES }))}</div>`,
      K.input({ id: `${P}-os-city`, label: 'Where are you based?', value: SHOP.city, placeholder: 'City or town', required: true }),
      K.input({ id: `${P}-os-phone`, label: 'Mobile number · +63', value: '917 555 0142', placeholder: '9XX XXX XXXX', type: 'tel', required: true }),
      q('Use 9XX XXX XXXX: 10 digits starting with 9.'),
      `<div class="card rows">${frow('In business since', K.select({ id: `${P}-os-since`, options: YEARS, on: '2019' }))}</div>`,
      a(btn('Continue', { rank: 'main', cls: 'cta', after: 'arrow-right' }), K.submit(), K.next(G_OPEN, 2)),
    )),
    K.step(G_OPEN, 2, col(
      stepHead('Step 2 of 2', 'Your account'),
      rows(row({ lead: dot('user-round'), t: SHOP.owner, s: 'Signed in as', e: a(btn('Not you?', { rank: 'link' }), K.toast('You would sign in as someone else here. What you typed stays.')) })),
      K.input({ id: `${P}-os-role`, label: 'Your role in the shop', value: 'Owner', placeholder: 'Your title' }),
      q('You own the shop either way. This is the title couples see next to your name.'),
      rows(K.sw({ label: 'I agree to the Terms and Privacy Policy.', on: true })),
      line(a(ib('info'), K.toast('Free to open, free to run. You pay only when a couple books you through Setnayan.'), label('About fees')), '<span class="q">Opening is free.</span>'),
      line(a(btn('Back', { icon: 'arrow-left' }), K.next(G_OPEN, 1)), SP, a(btn('Open my shop', { icon: 'store', rank: 'main' }), K.next(G_OPEN, 3), K.toast('Your shop is open'))),
    )),
    K.step(G_OPEN, 3, col(
      stepHead('Your shop is open', 'Add your logo and cover photo', 'You can skip either one.'),
      card(`<div class="rowf" style="gap:12px;align-items:flex-start"><div class="ph" style="width:72px;height:72px;border-radius:var(--r-full);flex:none"></div><div class="col-g" style="gap:6px;flex:1;min-width:0"><div class="rowf"><b>Logo</b>${SP}<span id="${P}-os-logo" class="st q">Not added</span></div>${q('Couples see your logo on every supplier card. The circle is what couples see.')}${line(a(btn('Upload', { icon: 'upload' }), K.set(`${P}-os-logo`, 'Logo saved', 'ok'), K.toast('Logo saved')))}</div></div>`),
      card(`<div class="col-g" style="gap:8px"><div class="rowf"><b>Cover photo</b>${SP}<span id="${P}-os-cover" class="st q">Not added</span></div><div class="ph photo" style="height:96px"></div>${q('The big photo at the top of your page. Your first portfolio photo becomes it.')}${line(a(btn('Upload cover photo', { icon: 'upload' }), K.set(`${P}-os-cover`, 'Cover saved', 'ok'), K.toast('Cover photo saved')))}</div>`),
      q('Next, on your Today page: pin your exact address, make your first service card, and check the events you serve.'),
      line(a(btn('Skip for now', { rank: 'link' }), K.next(G_OPEN, 4)), SP, a(btn('Continue', { rank: 'main', after: 'arrow-right' }), K.next(G_OPEN, 4))),
    )),
    K.step(G_OPEN, 4, col(
      stepHead('SETNAYAN', 'Invite shops you trust', 'Your own invite QR. A shop that scans it joins as your trusted partner.'),
      `<div class="card pad" style="display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center">
<div class="ph" style="width:168px;height:168px;display:grid;place-items:center" ${K.toast('The code opens big here, for a scanner.')}>${ic('qr-code', 112)}</div>
<div class="h3">Your new shop</div>${q('Only invite those you trust.')}
${q('The phone’s own share opens, so the link comes from you. One link for every supplier you invite.')}
<div class="rowf" style="flex-wrap:wrap;justify-content:center">${a(btn('Share', { icon: 'share', rank: 'main' }), K.toast('This would open your phone’s share sheet'))}${a(btn('Copy link', { icon: 'copy' }), K.toast('Link copied'))}${a(btn('Download', { icon: 'download' }), K.toast('QR saved to your phone'))}</div>
${a(btn('Write to NFC', { rank: 'link' }), K.toast('Hold an NFC tag to the back of your phone.'))}</div>`,
      a(btn('Done', { icon: 'check', cls: 'cta' }), K.next(G_OPEN, 1), K.close(), K.toast('Your new shop lands on its own Today.')),
    )),
  ].join(''),
};

export const panels = [
  feeSheet, dateSheet, reviewSheet,
  chatList, ...THREADS.map(thread), ...THREADS.map(tray),
  photoMenu, settings, papers, paid, addPay, notifications, help,
  openShop,
];
