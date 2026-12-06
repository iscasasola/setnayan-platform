// Admin › Money: the tab (approved drawing admin_reorg_2026-11-16, "Full · Money · landing, grouped" and "PROPOSED · Money ·
// phone": four head numbers, the 7-day bars, then one card per group) and the four merged pages behind its cards. Each merged
// page is ONE page with ONE dropdown:
//   To approve (/admin/payments)  · What: Payments to confirm · Refunds · Payouts · Fees owed · Payment options · Subscriptions
//   Records (/admin/money)        · Show: Everything · Receipts (/admin/receipts folded in)
//   Prices (/admin/pricing)       · What: Prices · AI prices · Papic shots · Bands · Free windows · Add-ons (old) · Price bands (old)
//   Offers & gifts (/admin/offers)· What: Launch offer · Discount codes · Referrals · Gifts & comps · Founder seats · Badges & seals
// The approval card of one manual QR payment is `adm-payment` (the drawing's "The four piles, opened › Payments to confirm":
// photo first, what was read beside the order, Matches ✓ / Doesn't match per field, then Confirm). Discount codes open as sheets
// (/admin/discount-codes/new and /[id]/edit). Shipped pages read: money · receipts · payments (+ supplier-refunds) · booking-fees ·
// payment-options · payouts · subscriptions · pricing and its surfaces · addons · price-bands · offers · discount-codes (+ the
// voucher form) · founder-seats · gifts · launch-offer · referrals · spotlight-awards.
// Setnayan's own prices and fees are never typed (K.price). Payments an admin checks are sample money (K.peso), built on K.SAMPLE.
import * as K from './kit.mjs';
const { a, btn, ib, st, row, ic } = K;

const P = 'adm-m-';
const TAB = 'Money';
const HOME = `${P}home`;
const S = K.SAMPLE;
const LIRA = S.suppliers[0]; // Lira Catering · agreed 280,000 · paid 140,000
const UNO = S.suppliers[1]; //  Studio Uno · paid 60,000
const TINIG = S.suppliers[4]; // Tinig Strings · paid 48,000

// ───────── small pieces ─────────
const kv = (k, v) => `<div class="kv"><span>${k}</span><b style="text-align:right">${v}</b></div>`;
const lab = (w) => `<div class="lab">${w}</div>`;
const note = (w) => `<p class="q">${w}</p>`;
const h3 = (w, e = '') => `<div class="rowf"><div class="h3" style="flex:1;min-width:0">${w}</div>${e}</div>`;
const col = (...parts) => `<div class="col-g">${parts.flat().join('')}</div>`;
const sheet = (id, title, body, footer) => ({ id: P + id, kind: 'sheet', tab: TAB, title, body, ...(footer ? { footer } : {}) });
const say = (text, then = '') => K.toast(text, then ? { then } : {});
const aria = (word) => `aria-label="${word}"`;
const pick = (word, select) => `<div class="rowf"><span class="lab" style="flex:1;min-width:0">${word}</span>${select}</div>`;
const stId = (id, word, tone) => `<span class="st ${tone}" id="${P}${id}">${word}</span>`;
const avatar = (w) => `<span style="display:grid;place-items:center;width:40px;height:40px;border-radius:999px;background:var(--sec);font-weight:700;flex:none">${w}</span>`;
const iconBox = (name) => `<span style="display:grid;place-items:center;width:40px;height:40px;border-radius:var(--r-sm);background:var(--sec);flex:none">${ic(name)}</span>`;
/** A door between the views of the tab's home: the landing's cards, and each page's way back. */
const door = (to, html) => `<div data-pills="${HOME}">${a(html, `data-pill="${to}"`)}</div>`;
/** The top of a merged page: back to the landing, the page's name, then its ONE dropdown. */
const pageHead = (title, line, word, select) =>
  `<div class="rowf" data-pills="${HOME}">${a(ib('chevron-left'), 'data-pill="Money"', aria('Back to Money'))}<div class="h2" style="flex:1;min-width:0;padding-left:8px">${title}</div></div>${note(line)}${pick(word, select)}`;
/** A proof picker: a grey block that takes a photo (never a typed address). */
const proof = (id, word = 'Add the transfer screenshot') =>
  a(`<div class="ph" style="height:72px"><span class="pl" id="${P}${id}">${word}</span></div>`, 'role="button"', K.set(`${P}${id}`, 'transfer-screenshot.jpg · added'), say('Screenshot added'));
const sw2 = (on, word) => `<span class="sw2${on ? ' on' : ''}" data-toggle role="switch" aria-checked="${on}" ${aria(word)}></span>`;
const adder = (list, key, placeholder, word, tplId, type = 'text') =>
  `<div class="rowf" style="align-items:flex-start"><div style="flex:1;min-width:0">${K.input({ id: `${P}${key}`, placeholder, type, enter: `${P}${key}-go` })}</div>${a(btn(word, { icon: 'plus' }), `id="${P}${key}-go"`, 'style="margin-top:6px"', K.add(P + list, `${P}${key}`, P + tplId))}</div>`;

// ═════════ To approve · /admin/payments ═════════
// The pile of manual QR payments. Amounts are sample money built on K.SAMPLE: Carmina & Paolo's next payment to Lira Catering,
// and the Reyes family's quote from the same shop.
const RF = S.shop.clients[3]; // Reyes family · Baptism · quote 42,000
const PAYS = [
  {
    n: 1, who: S.event, ini: 'CP', what: `${S.type} · ${S.date} · ${S.city}`, order: S.money.nextDue, read: S.money.nextDue,
    channel: 'GCash', ref: '9031 2284 117', into: 'GCash · Setnayan GCash QR', when: '5 Dec, 9:42 PM', logged: 'logged 9:44 PM',
    forWhat: `Booking · ${LIRA.n}`, wait: '31 h · past 24 h', open: 'adm-event',
  },
  {
    n: 2, who: RF.n, ini: 'RF', what: `${RF.type} · ${RF.date}`, order: RF.quote, read: RF.quote - 1000,
    channel: 'BDO', ref: '55102', into: 'BDO · Setnayan BDO', when: '6 Dec, 10:05 AM', logged: 'logged 10:07 AM',
    forWhat: `Booking · ${S.shop.n}`, wait: '4 h',
  },
];
const PILE = `${P}pile`;
const payRow = (p) => K.item(a(row({
  t: p.who,
  s: p.read === p.order ? `${K.peso(p.order)} · ${p.channel} · ${p.wait.split(' ·')[0]}` : `${K.peso(p.order)} · Doesn’t match: amount · ${p.wait}`,
  lead: avatar(p.ini),
  e: stId(`pay-st-${p.n}`, 'To confirm', 'warn'),
  chev: true,
}), K.next(PILE, p.n), K.open('adm-payment')), { s: 'wait' });

const field = (name, readV, orderV, ok, why = '') =>
  `<div class="frow"><div class="l">${name}<small>Photo: ${readV}</small><small>Order: ${orderV}${why ? ` · ${why}` : ''}</small></div>${ok ? st('Matches ✓', 'ok') : st('Doesn’t match', 'bad')}</div>`;
const payStep = (p, i) => {
  const ok = p.read === p.order;
  const last = i === PAYS.length - 1;
  const confirm = last
    ? a(btn('Confirm payment', { icon: 'check', rank: 'main', cls: 'cta' }), K.set(`${P}pay-st-${p.n}`, 'Confirmed', 'ok', 'done'), say('Confirmed. The receipt is sent. That was the last one in the pile.', 'close'))
    : a(btn('Confirm payment', { icon: 'check', rank: 'main', cls: 'cta' }), K.set(`${P}pay-st-${p.n}`, 'Confirmed', 'ok', 'done'), K.next(PILE, PAYS[i + 1].n), say(`Confirmed. The receipt is sent. The next one in the pile is open: ${PAYS[i + 1].who.replace('&amp;', '&')}.`));
  return K.step(PILE, p.n, col(
    `<div class="rowf"><span class="lab" style="flex:1;min-width:0">Payments to confirm</span><span class="badge">${i + 1} of ${PAYS.length}</span></div>`,
    `<div class="h2">${p.who} paid ${K.peso(p.order)}</div>`,
    `<div class="card rows">${p.open ? a(row({ t: p.who, s: p.what, lead: avatar(p.ini), chev: true }), K.open(p.open)) : row({ t: p.who, s: p.what, lead: avatar(p.ini) })}</div>`,
    a(`<div class="ph" style="height:200px"><span class="pl">Receipt photo · tap to open full size</span></div>`, 'role="button"', K.open(`${P}photo-${p.n}`)),
    note(`${p.channel} · Sent ${K.peso(p.read)} to SETNAYAN · Ref ${p.ref} · ${p.when}`),
    `<div class="rowf"><span class="lab" style="flex:1">Read off the photo</span><span class="lab">The order · check</span></div>`,
    `<div class="card rows">
      ${field('Amount', K.peso(p.read), K.peso(p.order), ok, ok ? '' : `${K.peso(p.order - p.read)} short`)}
      ${field('Reference', `${p.ref} · new`, 'no confirmed payment carries it', true)}
      ${field('Paid into', p.into, 'on', true)}
      ${field('Date', p.when, p.logged, true)}
    </div>`,
    `<p>${ok ? 'All four match.' : 'One field doesn’t match. Read the photo yourself before you decide.'} That is a help, not a decision: you still check the photo and press Confirm.</p>`,
    `<div class="card pad">${kv('For', p.forWhat)}${kv('Waiting', p.wait)}</div>`,
    `<div class="card pad col-g"><div class="rowf">${ic('info', 18)}<b>What Confirm does</b></div>${note('Nothing confirms on its own, even when all four match. Confirm marks the order paid, sends the receipt, and unlocks what they bought.')}</div>`,
    `<div class="rowf" style="flex-wrap:wrap">${confirm}${a(btn('Doesn’t match', { icon: 'x' }), K.open(`${P}nomatch-${p.n}`))}</div>`,
  ));
};
const paymentCard = {
  id: 'adm-payment', kind: 'rise', tab: TAB, title: 'Payments to confirm', sub: 'Oldest first · the photo, then your press',
  body: col(
    PAYS.map(payStep),
    note('Above the two-admin amount, a second admin confirms it too before it counts as paid.'),
  ),
};
const photoPanel = (p) => ({
  id: `${P}photo-${p.n}`, kind: 'rise', tab: TAB, title: 'Receipt photo', sub: `${p.who} · ${p.channel}`,
  body: col(
    `<div class="ph" style="height:520px"><span class="pl">The receipt, full size</span></div>`,
    note(`${p.channel} · Sent ${K.peso(p.read)} to SETNAYAN · Ref ${p.ref} · ${p.when}`),
  ),
});
const NOMATCH = ['No money arrived', 'Wrong amount', 'Photo unreadable: ask again', 'Paid to the wrong account'];
const nomatchSheet = (p) => sheet(`nomatch-${p.n}`, 'Doesn’t match', col(
  `<div>${p.who} is told what did not match and asked to send it again. The order stays unpaid. This cannot be undone.</div>`,
  pick('What is wrong', K.select({ id: `${P}nm-why-${p.n}`, options: NOMATCH, on: p.read === p.order ? NOMATCH[0] : NOMATCH[1] })),
  K.area({ id: `${P}nm-note-${p.n}`, label: 'Note to the payer', placeholder: 'Say what you saw, in plain words. They read this.', required: true, rows: 2 }),
), a(btn('Send it back', { icon: 'undo-2', rank: 'main', cls: 'cta dngr' }), K.submit(), K.set(`${P}pay-st-${p.n}`, 'Sent back', 'bad', 'done'), say('Sent back. They are asked to pay or send the photo again.', 'close')));

const paymentsView = col(
  `<div class="card pad"><div class="eq">${num('To confirm', K.count(`${P}pays`, 'wait'), 'oldest first')}${num('Received this week', K.peso(WEEK()), 'taken in')}</div></div>`,
  lab('Oldest first'),
  K.list(`${P}pays`, PAYS.map(payRow), { emptyWord: 'No payment is waiting for a check.' }),
  h3('Recently confirmed'),
  `<div class="card rows">
    ${row({ t: `${S.event} · ${K.peso(LIRA.paid)}`, s: `GCash · Booking · ${LIRA.n} · Nov 30`, e: st('Confirmed', 'ok') })}
    ${row({ t: `${S.event} · ${K.peso(TINIG.paid)}`, s: `BDO · Booking · ${TINIG.n} · Dec 2`, e: st('Confirmed', 'ok') })}
  </div>`,
);

// Refunds (/admin/payments/supplier-refunds): our own refunds, large refunds waiting, and refunds suppliers gave back.
const refundSheet = sheet('refund-1', `Refund ${K.peso(15000)} to the Garcia family`, col(
  `<div class="card rows">${row({ t: 'Garcia family', s: `Baptism · booking with ${UNO.n} · order S89O-4K7QZ2M9XA`, lead: avatar('GF') })}</div>`,
  `<div class="card pad">${kv('They paid', `${K.peso(15000)} · BDO · Dec 2`)}${kv('Refund', `${K.peso(15000)} · full`)}${kv('Why', 'Event cancelled before any use')}${kv('Asked', '1 day ago')}</div>`,
  lab('Send it to'),
  `<div class="card rows">${row({ t: 'GCash · Liza Garcia', s: '0917 ••• 4410 · read off their own payment slip', lead: iconBox('wallet') })}</div>`,
  lab('Proof you sent it'),
  proof('refund-proof'),
  note('Above the two-admin amount, a second admin marks it too, or you mark it and it waits a day.'),
  `<div class="card pad col-g"><div class="rowf">${ic('info', 18)}<b>What Refunded does</b></div>${note('Marks the order refunded, emails them the proof, and lowers this week’s total.')}</div>`,
  pick('Not now', K.select({ id: `${P}rf-not`, options: ['Ask them a question', 'Refund part of it', 'Decline: say why'] })),
  a(btn('Do this instead', { icon: 'corner-up-right' }), K.set(`${P}rf-st-1`, 'Asked them', 'q', 'done'), say('Sent. It waits for their answer.', 'close')),
), a(btn('Mark refunded', { icon: 'check', rank: 'main', cls: 'cta' }), K.set(`${P}rf-st-1`, 'Refunded', 'ok', 'done'), say('Marked refunded. They get the proof by email.', 'close')));

const refundsView = col(
  h3('Our refunds', `<b>${K.count(`${P}refunds`, 'wait')}</b>`),
  K.list(`${P}refunds`, [
    K.item(a(row({ t: `Order S89O-4K7QZ2M9XA · ${K.peso(15000)}`, s: 'Garcia family · full · asked 1 day ago', e: stId('rf-st-1', 'Waiting', 'warn'), chev: true }), K.open(`${P}refund-1`)), { s: 'wait' }),
    K.item(row({ t: `Order S89O-2B8D5F1RTE · ${K.peso(8000)}`, s: 'Recorded on the payment · Nov 21', e: st('Refunded', 'ok') }), { s: 'done' }),
  ], { emptyWord: 'No refund recorded yet. One lands here when it is recorded on a payment.' }),
  h3('Large refunds waiting'),
  `<div class="card"><div class="empty"><p class="q">No large refund is waiting.</p></div></div>`,
  h3('Refunds suppliers gave back · read only'),
  `<div class="card rows">
    ${row({ t: `${UNO.n} · Garcia family`, s: `Given back ${K.peso(5000)} · proof attached`, e: st('Done', 'ok') })}
    ${row({ t: 'Hardin Florals · Lim family', s: `Given back ${K.peso(3500)} · no proof yet`, e: st('Waiting', 'warn') })}
  </div>`,
);

// Payouts (/admin/payouts): money Setnayan sends a shop, one booking payout per card.
const payoutSheet = sheet('payout-1', `Send ${UNO.n} its payout`, col(
  `<div class="card rows">${a(row({ t: UNO.n, s: 'Photo &amp; Video · Verified', lead: avatar('SU'), chev: true }), K.open('adm-shop'))}</div>`,
  `<div class="card pad">
    ${kv('For', `Booking · ${S.event} · photo &amp; video, ${S.dateShort}`)}
    ${kv('Couple paid', `${K.peso(UNO.paid)} · Nov 30`)}
    ${kv('Setnayan fee', `− ${K.price()}`)}
    ${kv('Gateway fee', `− ${K.price()} · QR payment`)}
    ${kv('BIR 0.5%', `− ${K.peso(UNO.paid * 0.005)}`)}
    ${kv('Send', `${K.price()} · what is left`)}
    ${kv('When', 'Dec 1 · next day, in full')}
  </div>`,
  lab('Their receiving account'),
  `<div class="card rows">${row({ t: `GCash QR · ${UNO.n}`, s: 'From their shop’s payment info', lead: iconBox('qr-code') })}</div>`,
  lab('Proof you sent it'),
  proof('payout-proof'),
  `<div class="card pad col-g"><div class="rowf">${ic('info', 18)}<b>How payouts are split</b></div>${note('Verified shop: one payout, in full, the day after the couple pays. A shop not yet verified: three payouts, 20% the day after, then 60% and the last 20% after the event, each once its dispute window closes. Setnayan pays the transfer fee. BIR 0.5% is withheld; Form 2307 goes to the shop each quarter.')}</div>`,
  a(btn('Hold', { icon: 'pause' }), K.open(`${P}hold-1`)),
), a(btn('Mark paid', { icon: 'check', rank: 'main', cls: 'cta' }), K.set(`${P}po-st-1`, 'Paid', 'ok', 'paid'), say('Marked paid. The shop sees it on its payouts.', 'close')));
const holdSheet = sheet('hold-1', 'Place this payout on hold?', col(
  `<div>The payout to ${UNO.n} stops until you lift the hold. The shop sees that it is on hold and why.</div>`,
  pick('Why', K.select({ id: `${P}hold-why`, options: ['Hold: say why', 'Change the amount', 'Wrong account: ask the shop'] })),
  K.area({ id: `${P}hold-note`, label: 'Hold reason', placeholder: 'Hold reason', required: true, rows: 2 }),
), a(btn('Place on hold', { icon: 'pause', rank: 'main', cls: 'cta' }), K.submit(), K.set(`${P}po-st-1`, 'On hold', 'warn', 'hold'), say('On hold. The shop is told why.', 'close')));

const payoutsView = col(
  `<div class="card pad"><div class="eq">${num('Pending', K.count(`${P}payouts`, 'pending'), 'to send')}${num('On hold', K.count(`${P}payouts`, 'hold'), 'stopped')}${num('Paid', K.count(`${P}payouts`, 'paid'), 'this month')}</div></div>`,
  K.search(`${P}payouts`, 'Supplier (name or ID)'),
  K.list(`${P}payouts`, [
    K.item(a(row({ t: `${UNO.n} · couple paid ${K.peso(UNO.paid)}`, s: `Booking · ${S.event} · scheduled Dec 1 · next day (T+1)`, e: stId('po-st-1', 'Pending', 'warn'), chev: true }), K.open(`${P}payout-1`)), { s: 'pending' }),
    K.item(row({ t: `${TINIG.n} · couple paid ${K.peso(TINIG.paid)}`, s: `Booking · ${S.event} · paid Nov 28`, e: st('Paid', 'ok') }), { s: 'paid' }),
    K.item(row({ t: `${LIRA.n} · couple paid ${K.peso(LIRA.paid)}`, s: `Booking · ${S.event} · paid Nov 21`, e: st('Paid', 'ok') }), { s: 'paid' }),
  ], { emptyWord: 'No payout matches.' }),
);

// Fees owed (/admin/booking-fees): the bookings switch, the fees owed, and suppliers to review.
const feeMore = sheet('fee-1', `${LIRA.n} · fee owed`, col(
  `<div class="card pad">${kv('Fee', K.price())}${kv('On a booking of', K.peso(LIRA.agreed))}${kv('Where it stands', 'Billed: nothing sent yet')}</div>`,
  `<div class="card rows">${a(row({ t: 'Open the shop', s: `${S.shop.n} · ${S.shop.plan} · Verified`, chev: true }), K.open('adm-shop'))}</div>`,
));
const feesView = col(
  h3('Bookings'),
  `<div class="card rows">${K.sw({ label: 'Bookings are open', sub: 'Verified shops can be booked, and booking fees are made.', on: true })}</div>`,
  h3('Fees owed', `<b>${K.count(`${P}fees`)}</b>`),
  note('1 never billed · 0 sent proof and are waiting on you'),
  K.list(`${P}fees`, [
    K.item(row({ t: `${LIRA.n} · ${K.price()}`, s: `On a ${K.peso(LIRA.agreed)} booking · 6d`, e: `<span class="rowf"><span class="badge">Billed: nothing sent yet</span>${a(ib('ellipsis'), K.open(`${P}fee-1`), aria(`More for ${LIRA.n}`))}</span>` })),
    K.item(row({ t: `${TINIG.n} · ${K.price()}`, s: 'The order was never made when the booking locked', e: `<span class="rowf">${stId('fee-st-2', 'Never billed', 'bad')}${a(ib('send'), K.set(`${P}fee-st-2`, 'Billed', 'q'), say(`Billed. ${TINIG.n} is asked to pay.`), aria('Bill it now'))}</span>` })),
  ], { emptyWord: 'Nobody owes a booking fee right now.' }),
  h3('Suppliers to review'),
  note('A supplier with this many events booked outside Setnayan is listed here for a look.'),
  `<div class="rowf" style="align-items:flex-end"><div style="flex:1;min-width:0">${K.input({ id: `${P}fee-min`, label: 'Events before a supplier is listed', value: '3', type: 'number' })}</div>${a(btn('Save', { icon: 'check' }), say('Saved ✓'), 'style="margin-bottom:6px"')}</div>`,
  `<div class="card"><div class="empty"><p class="q">No supplier has 3 or more such events.</p></div></div>`,
);

// Payment options (/admin/payment-options): the links and QRs suppliers put up for couples.
const optionSheet = sheet('option-1', 'Hardin Florals · GCash QR', col(
  `<div class="ph" style="height:180px"><span class="pl">The QR they uploaded</span></div>`,
  `<div class="card pad">${kv('Decoded destination', 'GCash · Hardin Florals')}${kv('Account name', 'Rosa Hardin')}${kv('Account number', '0918 ••• 2271')}${kv('Supplier note', 'Main shop account')}</div>`,
  note('Approve it and couples see it on Hardin Florals’ payment page.'),
  `<div class="rowf">${a(btn('Hold', { icon: 'pause' }), K.set(`${P}opt-st-1`, 'Held', 'warn', 'held'), say('Held. Couples do not see it.', 'close'))}${a(btn('Remove', { icon: 'trash-2', cls: 'dngr' }), K.set(`${P}opt-st-1`, 'Removed', 'bad', 'held'), say('Removed. The supplier is told.', 'close'))}</div>`,
), a(btn('Approve', { icon: 'check', rank: 'main', cls: 'cta' }), K.set(`${P}opt-st-1`, 'Approved', 'ok', 'ok'), say('Approved. Couples see it now.', 'close')));
const optionsView = col(
  h3('Needs review', `<b>${K.count(`${P}opts`, 'review')}</b>`),
  K.list(`${P}opts`, [
    K.item(a(row({ t: 'Hardin Florals · GCash QR', s: 'Added Dec 5 · Primary', lead: iconBox('qr-code'), e: stId('opt-st-1', 'Needs review', 'warn'), chev: true }), K.open(`${P}option-1`)), { s: 'review' }),
  ], { emptyWord: 'Nothing waiting for review: every payment method is approved or removed.' }),
  h3('Published links &amp; QRs'),
  note('Approved links and QR codes already visible to couples. Re-screen any that look off with Hold or Remove.'),
  K.list(`${P}pubopts`, [
    K.item(row({ t: `${LIRA.n} · GCash QR`, s: 'Primary · approved Nov 12', lead: iconBox('qr-code'), e: `<span class="rowf">${stId('pub-st-1', 'Published', 'ok')}${a(ib('pause'), K.set(`${P}pub-st-1`, 'Held', 'warn'), say('Held. Couples do not see it.'), aria('Hold'))}</span>` })),
    K.item(row({ t: `${UNO.n} · BDO account`, s: 'Approved Nov 3', lead: iconBox('landmark'), e: `<span class="rowf">${stId('pub-st-2', 'Published', 'ok')}${a(ib('trash-2'), K.remove('Removed. Couples no longer see it.'), aria('Remove'))}</span>` })),
  ], { emptyWord: 'No approved links or QR codes yet.' }),
);

// Subscriptions (/admin/subscriptions): supplier plan orders that wait for a payment check.
const SUBS = [[1, 'Hardin Florals', 'Plus', 'Ref 7741 0032'], [2, 'Kusina Luntian', 'Pro', 'Ref 55219']];
const subRejectSheet = sheet('sub-reject', 'Reject this plan order?', col(
  `<div>Hardin Florals stays on its current plan. They are told the payment was not found and can pay again.</div>`,
  K.area({ id: `${P}sub-why`, label: 'Why', placeholder: 'They read this.', required: true, rows: 2 }),
), a(btn('Reject order', { icon: 'x', rank: 'main', cls: 'cta dngr' }), K.submit(), K.set(`${P}sub-st-1`, 'Rejected', 'bad', 'done'), say('Rejected. The supplier is told.', 'close')));
const subsView = col(
  h3('Awaiting confirmation', `<b>${K.count(`${P}subs`, 'wait')}</b>`),
  K.list(`${P}subs`, SUBS.map(([n, shop, plan, ref]) => K.item(row({
    t: `${shop} · ${plan}`,
    s: `${K.price()} · ${ref}`,
    e: `<span class="rowf">${stId(`sub-st-${n}`, 'Pending', 'warn')}${a(btn('Confirm', { icon: 'check' }), K.set(`${P}sub-st-${n}`, 'Confirmed', 'ok', 'done'), say(`Confirmed. ${shop} is on ${plan} now.`))}${n === 1 ? a(ib('x'), K.open(`${P}sub-reject`), aria('Reject')) : ''}</span>`,
  }), { s: 'wait' })), { emptyWord: 'No pending subscription orders.' }),
  h3('Recently resolved'),
  `<div class="card rows">${row({ t: `${S.shop.n} · ${S.shop.plan}`, s: 'Confirmed Nov 18', e: st('Confirmed', 'ok') })}${row({ t: 'Lente Co. · Plus', s: 'Rejected Nov 9 · payment not found', e: st('Rejected', 'bad') })}</div>`,
);

const APPROVE = [['Payments to confirm', paymentsView], ['Refunds', refundsView], ['Payouts', payoutsView], ['Fees owed', feesView], ['Payment options', optionsView], ['Subscriptions', subsView]];
const approveView = col(
  pageHead('To approve', 'Every money item that waits for an admin press. One card each.', 'What', K.select({ id: `${P}ap-what`, options: APPROVE.map(([n]) => n), views: `${P}ap` })),
  APPROVE.map(([n, html], i) => K.view(`${P}ap`, n, html, i === 0)),
);

// ═════════ Records · /admin/money (+ /admin/receipts) ═════════
const TX = [
  { n: 1, t: `Booking payment · ${LIRA.n}`, who: 'carmina@example.com', amt: K.peso(S.money.nextDue), ref: 'S89O-7H2K4M9QXA', when: 'Dec 5', s: 'Waiting for a check', tone: 'warn' },
  { n: 2, t: `Booking payment · ${TINIG.n}`, who: 'paolo@example.com', amt: K.peso(TINIG.paid), ref: 'S89O-3N6P8R2VWC', when: 'Dec 2', s: 'Paid', tone: 'ok' },
  { n: 3, t: 'Pro plan · supplier', who: 'lira@example.com', amt: K.price(), ref: 'S89O-9C1E5G7JKM', when: 'Dec 1', s: 'Paid', tone: 'ok' },
  { n: 4, t: `Booking payment · ${LIRA.n}`, who: 'carmina@example.com', amt: K.peso(LIRA.paid), ref: 'S89O-5T4Y2W8ZQB', when: 'Nov 30', s: 'Paid', tone: 'ok' },
  { n: 5, t: 'Event Plus · couple', who: 'ana@example.com', amt: K.price(), ref: 'S89O-8F3H6K1MNP', when: 'Nov 29', s: 'Paid', tone: 'ok' },
  { n: 6, t: `Booking payment · ${UNO.n}`, who: 'liza@example.com', amt: K.peso(15000), ref: 'S89O-4K7QZ2M9XA', when: 'Dec 2', s: 'Refund asked', tone: 'q' },
];
const txRow = (x) => K.item(a(row({ t: x.t, s: `${x.amt} · ${x.who} · ${x.when}`, e: st(x.s, x.tone), chev: true }), K.open(`${P}tx-${x.n}`)));
const txSheet = (x) => sheet(`tx-${x.n}`, x.t, col(
  `<div class="card pad">${kv('What they bought', x.t)}${kv('Amount', x.amt)}${kv('Email', x.who)}${kv('Reference', x.ref)}${kv('When', `${x.when}, 2026`)}${kv('Where it stands', x.s)}</div>`,
  x.tone === 'ok' ? `<div class="ph" style="height:120px"><span class="pl">The receipt, as they got it</span></div>` : note('No receipt yet: one is made when the payment is confirmed.'),
), x.tone === 'ok' ? a(btn('Download receipt', { icon: 'download', rank: 'main', cls: 'cta' }), say('The receipt is downloading as a PDF', 'close')) : '');
const BARS = [['Mon', 30], ['Tue', 0], ['Wed', 55], ['Thu', 20], ['Fri', 100], ['Sat', 70], ['Sun', 12]];
const bars = `<div class="card pad col-g">${lab('Taken in, last 7 days')}
  <div style="display:flex;align-items:flex-end;gap:8px;height:72px">${BARS.map(([, h]) => `<span style="flex:1;height:${Math.max(h, 3)}%;background:var(--ink3);border-radius:var(--r-xs)"></span>`).join('')}</div>
  <div style="display:flex;gap:8px">${BARS.map(([d]) => `<span class="q" style="flex:1;text-align:center">${d}</span>`).join('')}</div></div>`;
const everythingView = col(
  `<div class="card pad"><div class="eq">${num('This week', K.peso(WEEK()), 'taken in')}${num('Receipts', K.count(`${P}receipts`), 'issued this week')}</div></div>`,
  `<div class="card pad">${kv('Booking fees', K.price())}${kv('Software sales', K.price())}${kv('Refunds', K.peso(23000))}</div>`,
  note('Booking fees and software sales are read live from the sales; none is typed here.'),
  h3('Every transaction', `<b>${K.count(`${P}tx`)}</b>`),
  K.search(`${P}tx`, 'Email, reference or what they bought'),
  K.list(`${P}tx`, TX.map(txRow), { emptyWord: 'Nobody bought anything that matches.' }),
);
const receiptsView = col(
  note('Receipts for the tax file. Every confirmed payment makes one.'),
  pick('Month', K.select({ id: `${P}rc-month`, options: ['All months', 'December 2026', 'November 2026'] })),
  K.list(`${P}receipts`, TX.filter((x) => x.tone === 'ok').map((x) => K.item(row({ t: `Receipt · ${x.ref}`, s: `${x.t} · ${x.amt} · ${x.when}`, e: a(ib('download'), say('The receipt is downloading as a PDF'), aria('Download receipt')) }))), { emptyWord: 'No receipt this month.' }),
  a(btn('Download all as one file', { icon: 'download' }), say('All receipts are downloading')),
);
const recordsView = col(
  pageHead('Records', 'Read-only: all money in and out, and every receipt.', 'Show', K.select({ id: `${P}rec-show`, options: ['Everything', 'Receipts'], views: `${P}rec` })),
  bars,
  K.view(`${P}rec`, 'Everything', everythingView, true),
  K.view(`${P}rec`, 'Receipts', receiptsView),
);

// ═════════ Prices · /admin/pricing (+ /admin/addons, /admin/price-bands) ═════════
const PRODUCTS = [
  [1, 'Event Plus', 'Couples · one event'], [2, 'Event Pro', 'Couples · one event'], [3, 'Event Ultra', 'Couples · one event'],
  [4, 'Live Watch', 'Couples · add-on'], [5, 'Papic camera', 'Couples · add-on'],
  [6, 'Plus', 'Suppliers · per month'], [7, 'Pro', 'Suppliers · per month'], [8, 'Ultra', 'Suppliers · per month'],
  [9, 'Supplier booking fee', 'Suppliers · per booking'],
];
const priceRow = ([n, t, s]) => K.item(row({
  t, s: `${s} · <span id="${P}pr-st-${n}">On sale</span>`,
  e: `<span class="rowf">${K.price()}${a(ib('pencil'), K.open(`${P}price-${n}`), aria(`Edit ${t}`))}</span>`,
}));
const priceSheet = ([n, t, s]) => sheet(`price-${n}`, `Edit ${t}`, col(
  note(s),
  `<div class="card pad">${kv('Price now', K.price())}</div>`,
  K.input({ id: `${P}pr-new-${n}`, label: 'New price (₱)', placeholder: '—', type: 'number', required: true }),
  K.area({ id: `${P}pr-desc-${n}`, label: 'What couples and suppliers read', placeholder: 'One plain line', rows: 2 }),
  `<div class="card rows">${K.sw({ label: 'On sale', sub: 'Off hides it from every checkout', on: true })}</div>`,
  note('Every page reads this one price, so a save shows everywhere at once.'),
), a(btn('Save price', { icon: 'check', rank: 'main', cls: 'cta' }), K.submit(), K.set(`${P}pr-st-${n}`, 'On sale · changed just now'), say(`Saved. ${t} reads the new price everywhere.`, 'close')));
const pricesView = col(
  note(`${K.count(`${P}products`)} products live in the catalogue. Prices are read live everywhere they show.`),
  K.search(`${P}products`, 'Find a product'),
  K.list(`${P}products`, PRODUCTS.map(priceRow), { emptyWord: 'No product matches.' }),
);
const AI_BANDS = [['Small', 'Birthday · Baptism'], ['Medium', 'Debut · Corporate event'], ['Large', 'Wedding']];
const aiView = col(
  note('Setnayan AI prices: one price band per size of event. Each kind of event pays the band it sits in.'),
  `<div class="card rows">${AI_BANDS.map(([b, kinds], i) => row({ t: `${b} · ${K.price()}`, s: kinds, e: a(ib('pencil'), K.open(`${P}ai-${i}`), aria(`Edit ${b}`)) })).join('')}</div>`,
  `<div class="card pad col-g"><div class="h3">Not offered: no price</div>${note('No kind of event pays this price.')}</div>`,
);
const aiSheet = ([b, kinds], i) => sheet(`ai-${i}`, `${b} band`, col(
  `<div class="card pad">${kv('Price now', K.price())}${kv('Kinds of event', kinds)}</div>`,
  K.input({ id: `${P}ai-new-${i}`, label: 'New price (₱)', placeholder: '—', type: 'number', required: true }),
  pick('Move a kind here', K.select({ id: `${P}ai-move-${i}`, options: ['Keep as it is', 'Birthday', 'Baptism', 'Debut', 'Corporate event', 'Wedding'] })),
  note('This is not a free version: a band always has a price.'),
), a(btn('Save band', { icon: 'check', rank: 'main', cls: 'cta' }), K.submit(), say('Saved', 'close')));
const papicView = col(
  note('Papic credit prices: the ladder of shot packs. The regular price is read live; nothing is typed here.'),
  `<div class="card rows">${[50, 150, 300, 600].map((n) => row({ t: `${n} shots`, s: `Per shot ${K.price()}`, e: K.price() })).join('')}</div>`,
  `<div class="g2">${K.input({ id: `${P}papic-shots`, label: 'Shots', value: '1000', type: 'number' })}${K.input({ id: `${P}papic-price`, label: 'Regular price (₱)', placeholder: '—', type: 'number' })}</div>`,
  a(btn('Save shot prices', { icon: 'check', rank: 'main', cls: 'cta' }), say('Shot prices saved')),
);
const bandsView = col(
  note('Market price bands, worked out from what suppliers really charge. A band with too few shops is hidden, so no shop can be singled out.'),
  `<div class="card rows">
    ${row({ t: 'Catering · per head', s: `Low ${K.price()} · high ${K.price()} · 14 shops`, e: st('Shown', 'ok') })}
    ${row({ t: 'Photo &amp; video · package', s: `Low ${K.price()} · high ${K.price()} · 9 shops`, e: st('Shown', 'ok') })}
    ${row({ t: 'Lights &amp; sound · package', s: 'Too few shops to show', e: st('Hidden', 'q') })}
  </div>`,
  a(btn('Recompute', { icon: 'rotate-ccw' }), say('Recomputed from today’s prices')),
);
const freeView = col(
  `<div class="card rows">${K.sw({ label: 'Master switch', sub: 'Free windows can run', on: true })}</div>`,
  h3('New free window · for couples'),
  note('Audience: all couples.'),
  adder('windows', 'fw-title', 'Free Papic weekend', 'Add window', 'tpl-window'),
  `<div class="col-g">${K.input({ id: `${P}fw-start`, label: 'Starts (PH time)', type: 'date' })}${K.input({ id: `${P}fw-end`, label: 'Ends (PH time)', type: 'date' })}</div>`,
  `<div class="card rows">${K.sw({ label: 'Show a banner', sub: 'Couples see it on their Home', on: true })}</div>`,
  h3('Scheduled &amp; past windows', `<b>${K.count(`${P}windows`)}</b>`),
  K.list(`${P}windows`, [
    K.item(row({ t: 'Free Papic weekend', s: 'Couples · Dec 19 to Dec 20', e: `<span class="rowf">${st('Scheduled', 'q')}${a(ib('trash-2'), K.remove('Window removed'), aria('Remove'))}</span>` })),
    K.item(row({ t: 'Free Pro month for all suppliers', s: 'Suppliers · Nov 1 to Nov 30', e: st('Ended', 'q') })),
  ], { emptyWord: 'No free windows yet. Create one above.' }),
);
const ADDONS = ['Live Watch', 'Papic camera', 'Memory lane', 'Logo Maker prints'];
const addonsView = col(
  note('This old address forwards here. The add-ons now sit with every other price.'),
  `<div class="card rows">${ADDONS.map((t) => row({ t, s: 'Couples · add-on', e: K.price() })).join('')}</div>`,
  a(btn('Edit in Prices', { icon: 'pencil' }), K.open(`${P}price-4`)),
);
const oldBandsView = col(
  note('This old address forwards here. The budget bands couples pick from at the start.'),
  `<div class="card rows">${['Essentials', 'Simple', 'Classic', 'Elevated', 'Premium', 'Luxury'].map((t) => row({ t, s: `Per-head median ${K.price()}`, e: st('Active', 'ok') })).join('')}</div>`,
  a(btn('Recompute', { icon: 'rotate-ccw' }), say('Recomputed')),
);
const PRICES = [['Prices', pricesView], ['AI prices', aiView], ['Papic shots', papicView], ['Bands', bandsView], ['Free windows', freeView], ['Add-ons (old address)', addonsView], ['Price bands (old address)', oldBandsView]];
const pricingView = col(
  pageHead('Prices', 'Every price in one place. Two old addresses forward here.', 'What', K.select({ id: `${P}pr-what`, options: PRICES.map(([n]) => n), views: `${P}prv` })),
  PRICES.map(([n, html], i) => K.view(`${P}prv`, n, html, i === 0)),
);

// ═════════ Offers & gifts · /admin/offers ═════════
const SERVICES = ['Event Plus', 'Event Pro', 'Live Watch', 'Papic camera'];
const CODES = [
  { n: 1, code: 'LIGAYA20', kind: 'Percentage off', pct: '20', until: '2026-12-31', used: '4 of 50 used', s: 'Active', tone: 'ok' },
  { n: 2, code: 'PASKO15', kind: 'Percentage off (capped)', pct: '15', until: '2026-12-25', used: '11 used', s: 'Active', tone: 'ok' },
  { n: 3, code: 'TAGAYTAY', kind: 'Free (100% off)', pct: '100', until: '2026-10-31', used: '1 of 1 used', s: 'Ended', tone: 'q' },
];
const codeRow = (c) => K.item(a(row({ t: c.code, s: `<span id="${P}code-s-${c.n}">${c.kind}${c.kind === 'Free (100% off)' ? '' : ` · ${c.pct}%`} · until ${c.until} · ${c.used}</span>`, e: stId(`code-st-${c.n}`, c.s, c.tone), chev: true }), K.open(`${P}code-${c.n}`)), { s: c.tone === 'ok' ? 'live' : 'ended' });
/** The voucher form (shipped voucher-form.tsx): the same fields for New and Edit. */
const voucherFields = (k, c = null) => col(
  c ? `<div class="card pad">${kv('Code', c.code)}</div>${note('A code cannot be renamed once people have it.')}` : K.input({ id: `${P}${k}-code`, label: 'Code', placeholder: 'e.g. SALAMAT10', required: true }),
  pick('What kind of discount?', K.select({ id: `${P}${k}-kind`, options: ['Percentage off', 'Percentage off (capped)', 'Free (100% off)'], on: c ? c.kind : 'Percentage off' })),
  `<div class="g2">${K.input({ id: `${P}${k}-pct`, label: 'Percentage off (1-100)', value: c ? c.pct : '', type: 'number', required: true })}${K.input({ id: `${P}${k}-cap`, label: 'Maximum discount (₱)', placeholder: '—', type: 'number' })}</div>`,
  `<div class="col-g">${K.input({ id: `${P}${k}-until`, label: 'Effective until', value: c ? c.until : '', type: 'date', required: true })}${K.input({ id: `${P}${k}-from`, label: 'Effective from (optional)', type: 'date' })}</div>`,
  K.input({ id: `${P}${k}-max`, label: 'Max uses (optional)', type: 'number', placeholder: 'No limit' }),
  lab('Which services does this code cover?'),
  `<div class="card rows">${SERVICES.map((t, i) => K.sw({ label: t, on: i < 2 })).join('')}</div>`,
  K.input({ id: `${P}${k}-who`, label: 'Accounts that can redeem', placeholder: 'Anyone, or name@example.com' }),
);
const codeNew = sheet('code-new', 'New discount code', voucherFields('cn'),
  a(btn('Create code', { icon: 'plus', rank: 'main', cls: 'cta' }), K.submit(), K.add(`${P}codes`, `${P}cn-code`, `${P}tpl-code`), say('Code created. It is in the list.', 'close')));
const codeEdit = (c) => sheet(`code-${c.n}`, `Edit ${c.code}`, col(
  voucherFields(`ce${c.n}`, c),
  `<div class="card pad col-g"><div class="h3">End this code</div>${note('Nobody can use it after this. People who already used it keep their discount.')}${a(btn('End code', { icon: 'circle-stop', cls: 'dngr' }), K.set(`${P}code-st-${c.n}`, 'Ended', 'q', 'ended'), say(`${c.code} ended`, 'close'))}</div>`,
), a(btn('Save code', { icon: 'check', rank: 'main', cls: 'cta' }), K.submit(), K.set(`${P}code-s-${c.n}`, 'Changed just now'), say(`${c.code} saved`, 'close')));
const codesView = col(
  note(`${K.count(`${P}codes`, 'live')} discount codes running.`),
  K.search(`${P}codes`, 'Find a code'),
  K.list(`${P}codes`, CODES.map(codeRow), { emptyWord: 'No code matches.' }),
  a(btn('New code', { icon: 'plus' }), K.open(`${P}code-new`)),
);
const launchView = col(
  `<div class="card pad">${kv('Status', `<span id="${P}lo-st">Running</span>`)}${kv('Free Pro ends', 'Jan 31, 2027')}${kv('Fee-free bookings used', '18 of 50')}</div>`,
  h3('The offer'),
  `<div class="g2">${K.input({ id: `${P}lo-cap`, label: 'Fee-free bookings', value: '50', type: 'number' })}${K.input({ id: `${P}lo-papic`, label: 'Papic credits per booking', value: '20', type: 'number' })}</div>`,
  K.input({ id: `${P}lo-cycle`, label: 'Subscription cycle (days)', value: '30', type: 'number' }),
  a(btn('Save', { icon: 'check', rank: 'main', cls: 'cta' }), say('Launch offer saved')),
  h3('Free-fee window'),
  `<div class="col-g">${K.input({ id: `${P}lo-from`, label: 'Free from (Manila time)', type: 'date', value: '2026-11-01' })}${K.input({ id: `${P}lo-until`, label: 'Free until (Manila time)', type: 'date', value: '2027-01-31' })}</div>`,
  K.input({ id: `${P}lo-why`, label: 'Reason', placeholder: 'Why bookings are fee-free' }),
  a(btn('Save the free-fee window', { icon: 'calendar-check' }), say('Free-fee window saved')),
  h3('Special tools · Pro and up'),
  K.input({ id: `${P}lo-tools`, label: 'Pro and up from (Manila time)', type: 'date' }),
  note('Until then the Cake Maker is open to every plan. Leave empty to keep it open.'),
  a(btn('End it now', { icon: 'circle-stop', cls: 'dngr' }), K.open(`${P}lo-end`)),
);
const launchEnd = sheet('lo-end', 'End the launch offer now?', col(
  `<div>Fee-free bookings stop today and free Pro ends for every supplier on it. Suppliers are told by email.</div>`,
  note('This cannot be undone.'),
), a(btn('End the offer', { icon: 'circle-stop', rank: 'main', cls: 'cta dngr' }), K.set(`${P}lo-st`, 'Ended'), say('The launch offer has ended', 'close')));
const refView = col(
  note('Who invited whom, and the reward each one earns.'),
  K.list(`${P}refs`, [
    K.item(row({ t: `${LIRA.n} → Kusina Luntian`, s: `Joined Nov 20 · reward ${K.price()}`, e: `<span class="rowf">${stId('ref-st-1', 'Earned', 'warn')}${a(btn('Give reward', { icon: 'gift' }), K.set(`${P}ref-st-1`, 'Given', 'ok', 'done'), say('Reward given'))}</span>` }), { s: 'earned' }),
    K.item(row({ t: `${UNO.n} → Lente Co.`, s: 'Joined Oct 2 · not verified yet', e: st('Waiting', 'q') })),
    K.item(row({ t: 'Carmina Reyes → Ana Reyes', s: `Started an event Nov 14 · reward ${K.price()}`, e: st('Given', 'ok') }), { s: 'done' }),
  ], { emptyWord: 'No referral yet.' }),
);
const giftsView = col(
  `<div class="card rows">${K.sw({ label: 'Supplier deals are live', on: true })}${K.sw({ label: 'Couple windows are live', on: true })}</div>`,
  h3('Comp this supplier'),
  pick('Give suppliers this tier', K.select({ id: `${P}gift-tier`, options: ['Plus', 'Pro', 'Ultra'], on: 'Pro' })),
  K.input({ id: `${P}gift-days`, label: 'Each supplier keeps it (days, optional)', type: 'number', placeholder: 'Blank = until you end it' }),
  adder('comps', 'gift-shop', 'Supplier name', 'Comp', 'tpl-comp'),
  h3('Active comp grants', `<b>${K.count(`${P}comps`)}</b>`),
  K.list(`${P}comps`, [
    K.item(row({ t: 'Hardin Florals · Pro', s: 'Until Jan 15, 2027 · given Dec 1', e: a(ib('trash-2'), K.remove('Comp ended'), aria('End comp')) })),
    K.item(row({ t: `${S.event} · Event Plus`, s: 'User &amp; event comp · lifetime', e: a(ib('trash-2'), K.remove('Comp ended'), aria('End comp')) })),
  ], { emptyWord: 'No comp is active.' }),
);
const seatsView = col(
  note('The first shops on Setnayan, each with a numbered seat.'),
  h3('Seats', `<b>${K.count(`${P}seats`)}</b>`),
  K.list(`${P}seats`, [
    K.item(row({ t: `Seat 1 · ${LIRA.n}`, s: 'lira@example.com · Founding caterer', e: st('Taken', 'ok') })),
    K.item(row({ t: `Seat 2 · ${UNO.n}`, s: 'uno@example.com', e: st('Taken', 'ok') })),
    K.item(row({ t: 'Seat 3', s: 'Empty: fill later.', e: st('Open', 'q') })),
  ]),
  h3('Grant a seat'),
  K.input({ id: `${P}seat-label`, label: 'Label (optional)', placeholder: 'Founding florist' }),
  adder('seats', 'seat-email', 'Account email · name@example.com', 'Grant seat', 'tpl-seat', 'email'),
);
const BADGES = ['Completed bookings', 'Five-star reviews', 'Gifts given', 'Trusted by', 'Invites'];
const badgesView = col(
  note('Five badges, Bronze to Black Diamond, kept for life. What each one pays is read live.'),
  h3('Five badges'),
  `<div class="card rows">${BADGES.map((b) => row({ t: b, s: `Gold pays ${K.price()}`, e: st('Live', 'ok') })).join('')}</div>`,
  h3('2026 seals'),
  `<div class="card rows">${row({ t: 'Top 10 2026', s: 'The list locks on Dec 31', e: a(btn('Lock the list', { icon: 'lock' }), K.open(`${P}seal-lock`)) })}</div>`,
  h3('Monthly Spotlight Awards'),
  K.list(`${P}spot`, [
    K.item(row({ t: `${LIRA.n} · November`, s: 'Most five-star reviews', e: a(ib('trash-2'), K.remove('Award removed'), aria('Remove award')) })),
    K.item(row({ t: 'Tinig Strings · October', s: 'Most gifts given', e: a(ib('trash-2'), K.remove('Award removed'), aria('Remove award')) })),
  ], { emptyWord: 'No award given yet.' }),
  adder('spot', 'spot-shop', 'Shop for December', 'Give award', 'tpl-spot'),
  h3('Owed &amp; held'),
  `<div class="card rows">${row({ t: 'Earned, not yet given', s: `${LIRA.n} · Gold, Completed bookings`, e: a(btn('Give', { icon: 'gift' }), K.set(`${P}owed-st`, 'Given'), say('Reward given')) })}${row({ t: 'Holds', s: `<span id="${P}owed-st">Nothing held</span>` })}</div>`,
);
const sealLock = sheet('seal-lock', 'Lock the Top 10 list?', col(
  `<div>The ten shops on the list keep the Top 10 2026 seal for life. Nobody can join or leave the list after this.</div>`,
  note('This cannot be undone.'),
), a(btn('Lock the list', { icon: 'lock', rank: 'main', cls: 'cta' }), say('Locked. The ten shops get their seal.', 'close')));
const OFFERS = [['Launch offer', launchView], ['Discount codes', codesView], ['Referrals', refView], ['Gifts &amp; comps', giftsView], ['Founder seats', seatsView], ['Badges &amp; seals', badgesView]];
const plain = (s) => s.replace(/&amp;/g, '&');
const offersView = col(
  pageHead('Offers &amp; gifts', 'Everything Setnayan gives away, and what badges and seals pay.', 'What', K.select({ id: `${P}of-what`, options: OFFERS.map(([n]) => plain(n)), on: 'Discount codes', views: `${P}of` })),
  OFFERS.map(([n, html]) => K.view(`${P}of`, plain(n), html, n === 'Discount codes')),
);

// ═════════ the landing (approved "Full · Money" / "PROPOSED · Money · phone") ═════════
function WEEK() { return LIRA.paid + TINIG.paid + 15000; } // the booking money confirmed in the last 7 days (sample rows above)
function num(l, v, s) { return `<div><div class="lab">${l}</div><div class="hero-n">${v}</div><div class="q">${s}</div></div>`; }
const group = (to, name, count, line, chips) => door(to, `<div class="card pad col-g">
  <div class="rowf"><div class="h3" style="flex:1;min-width:0">${name}</div>${count ? `<b>${count}</b>` : ''}</div>
  <div class="q">${line}</div>
  <div class="chips">${chips.map((c) => `<span class="chip">${c}</span>`).join('')}</div>
  <div class="rowf q"><span style="flex:1">Open ${name}</span>${ic('chevron-right', 18)}</div>
</div>`);
const chipN = (w, n) => `${w} <b style="margin-left:6px">${n}</b>`;
const toConfirm = K.count(`${P}pays`, 'wait');
const head = (l, v, s) => `<div class="card pad col-g"><div class="lab">${l}</div><div class="h2">${v}</div><div class="q">${s}</div></div>`;
const landing = col(
  `<div class="g2">
    ${head('To confirm', K.peso(PAYS.reduce((t, p) => t + p.order, 0)), `${toConfirm} payments`)}
    ${head('Refunds', K.peso(15000), `${K.count(`${P}refunds`, 'wait')} waiting`)}
    ${head('Payouts', K.peso(UNO.paid), `${K.count(`${P}payouts`, 'pending')} due · couple paid`)}
    ${head('This week', K.peso(WEEK()), 'taken in')}
  </div>`,
  bars,
  group('To approve', 'To approve', '', `Oldest 31 h · ${S.event}`, [chipN('Payments', toConfirm), chipN('Refunds', K.count(`${P}refunds`, 'wait')), chipN('Payouts', K.count(`${P}payouts`, 'pending')), chipN('Fees owed', K.count(`${P}fees`)), chipN('Payment options', K.count(`${P}opts`, 'review')), chipN('Subscriptions', K.count(`${P}subs`, 'wait'))]),
  group('Records', 'Records', K.count(`${P}receipts`), `${K.count(`${P}receipts`)} receipts this week`, [chipN('Receipts', K.count(`${P}receipts`)), 'Everything']),
  group('Prices', 'Prices', K.count(`${P}products`), `${K.count(`${P}products`)} products live in the catalogue`, [chipN('Prices', K.count(`${P}products`)), 'AI prices', 'Papic shots', 'Bands']),
  group('Offers', 'Offers &amp; gifts', K.count(`${P}codes`, 'live'), `${K.count(`${P}codes`, 'live')} discount codes running`, [chipN('Codes', K.count(`${P}codes`, 'live')), 'Referrals', 'Gifts', 'Founder seats', 'Launch offer']),
);

const templates = [
  K.tpl(`${P}tpl-window`, K.item(row({ t: '{{v}}', s: 'Couples · dates as set above', e: `<span class="rowf">${st('Scheduled', 'q')}${a(ib('trash-2'), K.remove('Window removed'), aria('Remove'))}</span>` }))),
  K.tpl(`${P}tpl-code`, K.item(row({ t: '{{v}}', s: 'New · 0 used', e: `<span class="rowf">${st('Active', 'ok')}${a(ib('trash-2'), K.remove('Code removed'), aria('Remove'))}</span>` }), { s: 'live' })),
  K.tpl(`${P}tpl-comp`, K.item(row({ t: '{{v}} · comp', s: 'Given just now', e: a(ib('trash-2'), K.remove('Comp ended'), aria('End comp')) }))),
  K.tpl(`${P}tpl-seat`, K.item(row({ t: 'New seat', s: '{{v}}', e: `<span class="rowf">${st('Taken', 'ok')}${a(ib('trash-2'), K.remove('Seat taken back'), aria('Take back'))}</span>` }))),
  K.tpl(`${P}tpl-spot`, K.item(row({ t: '{{v}} · December', s: 'Given just now', e: a(ib('trash-2'), K.remove('Award removed'), aria('Remove award')) }))),
].join('');

export const tab = {
  name: TAB,
  title: 'Money',
  sub: `${K.peso(PAYS.reduce((t, p) => t + p.order, 0))} to confirm · sample`,
  body: `${K.view(HOME, 'Money', landing, true)}${K.view(HOME, 'To approve', approveView)}${K.view(HOME, 'Records', recordsView)}${K.view(HOME, 'Prices', pricingView)}${K.view(HOME, 'Offers', offersView)}${templates}`,
};

export const panels = [
  paymentCard,
  ...PAYS.map(photoPanel),
  ...PAYS.map(nomatchSheet),
  refundSheet,
  payoutSheet,
  holdSheet,
  feeMore,
  optionSheet,
  subRejectSheet,
  ...TX.map(txSheet),
  ...PRODUCTS.map(priceSheet),
  ...AI_BANDS.map(aiSheet),
  codeNew,
  ...CODES.map(codeEdit),
  launchEnd,
  sealLock,
];
