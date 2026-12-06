// Supplier › Shop: the tab (approved frames shop · shop-business · shop-toolkit · shop-promote · shop-badges · shop-plan ·
// shop-settings, 1 Dec) and every page behind it, each opening on top of the tab.
// Shipped pages read: shop · shop/business · shop/promote · shop/qrs · shop/store · shop/badges · subscription · profile ·
// team · website · payment-options · notifications · verify · spaces · creators · partnerships · recommendations ·
// deep-search · track-record · theft-watch · repertoire · activities · lines. Sample data only; no price is typed.
// What each plan holds is read from apps/web/lib/vendor-tier-caps.ts (TIER_CAPS); badge steps from lib/badge-tiers.ts.
import * as K from './kit.mjs';
const { a, btn, ib, st, row, rows, ic } = K;

const S = K.SAMPLE.shop;
const P = 'sup-shop-';
const TAB = 'Shop';
const hint = (text, then = '') => K.toast(text, then ? { then } : {});
const label = (word) => `aria-label="${word}"`;
const open = (id) => K.open(P + id);
const LINK = 'setnayan.com/lira-catering';
const ABOUT = 'Filipino buffets and merienda tables for weddings, debuts and family days, cooked fresh in Quezon City.';
const PHONE = '0917 555 0142';
const EMAIL = 'lira@example.com';
/** The three figures on the face agree with the shop's service cards (K.SAMPLE.shop.cards). */
const LIVE = S.cards.filter((c) => c.s === 'Online');
const ASKED = S.cards.reduce((n, c) => n + c.inquiries, 0);
const VIEWS = 124;
const RANK = ['Free', 'Plus', 'Pro', 'Ultra'];
/** Does the shop's plan hold what this tool needs? A lock is drawn only where it does not. */
const has = (need) => RANK.indexOf(S.plan) >= RANK.indexOf(need);

const lead = (icon) => `<span style="display:grid;place-items:center;width:40px;height:40px;border-radius:var(--r-md);background:var(--sec);flex:none">${ic(icon)}</span>`;
const thumbPh = (w = 56) => `<div class="ph photo" style="width:${w}px;height:${w}px;flex:none"></div>`;
const kv = (k, v) => `<div class="kv"><span>${k}</span><b style="text-align:right">${v}</b></div>`;
const sheet = (id, title, body, footer) => ({ id: P + id, kind: 'sheet', tab: TAB, title, body, ...(footer ? { footer } : {}) });
const save = (word = 'Save', said = 'Saved') => a(btn(word, { icon: 'check', rank: 'main', cls: 'cta' }), K.submit(), K.toast(said, { then: 'close' }));
const flexIn = (html) => a(html, 'style="flex:1;min-width:0"');
/** A row that opens its own part in place (one open at a time). Start n at 2 to draw every part closed. */
const fold = (name, n, t, s, body, e = '') =>
  `<div>${a(row({ t, s, e: `<span class="rowf">${e}${ic('chevron-down', 16)}</span>` }), K.next(name, n))}${K.step(name, n, `<div style="display:flex;flex-direction:column;gap:10px;padding:0 14px 14px">${body}</div>`)}</div>`;
const stars = (n = 5) => `<span class="rowf" style="gap:2px" aria-label="${n} out of 5 stars">${ic('star', 14).repeat(n)}</span>`;
const planDoor = (word = 'See plans') => a(btn(word, { icon: 'crown' }), K.open('sup-plan'));

// ───────── the tab (frame shop): the public page, edited in place · three figures · View my page · six tools ─────────
const pen = (word, id) => a(ib('pencil', 'fill'), open(id), label(word));
const face = `<div class="card" style="overflow:hidden;flex:none">
<div class="ph photo" style="height:112px;border-radius:0;display:flex;align-items:flex-start;justify-content:flex-end;padding:10px">${a(btn('Change cover', { icon: 'camera' }), hint('This would open your photos'))}</div>
<div style="display:flex;flex-direction:column;gap:8px;padding:0 16px 16px">
<div style="display:flex;margin-top:-32px;position:relative">${a(`<span class="av" style="width:64px;height:64px;border:3px solid var(--card)"><b class="h2">LC</b></span>`, hint('This would open your photos'), label('Change your logo'))}</div>
<div class="rowf"><b class="h2" style="flex:1;min-width:0">${S.n}</b>${pen('Edit your details', 'details')}</div>
<div>${st(S.verified ? 'Setnayan Verified' : 'Not verified yet', S.verified ? 'ok' : 'warn')}</div>
<div class="rowf"><span class="q" style="flex:1;min-width:0">${S.cat} · ${S.city} · Since 2019</span>${pen('Edit what you do', 'd-what')}</div>
<div class="rowf" style="align-items:flex-start"><span style="flex:1;min-width:0">${ABOUT}</span>${pen('Edit your About', 'd-about')}</div>
</div></div>`;
const fig = (n, l, i) => `<div style="padding:14px 12px;min-width:0${i ? ';border-left:1px solid var(--line)' : ''}"><b class="hero-n">${n}</b><div class="q">${l}</div></div>`;
const figures = `<div class="card" style="display:grid;grid-template-columns:repeat(3,1fr);flex:none">${fig(VIEWS, 'Views this week', 0)}${fig(ASKED, 'Inquiries', 1)}${fig(LIVE.length, 'Cards live', 2)}</div>`;
const acts = `<div class="rowf" style="flex:none">${a(btn('View my page', { icon: 'external-link', rank: 'main', cls: 'cta' }), 'style="flex:1;min-width:0"', open('public'))}${a(btn('Share', { icon: 'share' }), 'style="height:52px;flex:none"', hint('This would open your phone’s share sheet'))}</div>`;
const TOOLS = [
  ['Business', 'chart-column', `${P}business`],
  ['Promote', 'megaphone', `${P}promote`],
  ['Toolkit', 'puzzle', `${P}store`],
  ['Badges', 'award', `${P}badges`],
  ['Plan', 'crown', 'sup-plan'],
  ['Settings', 'settings', `${P}settings`],
];
const grid = `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;flex:none">${TOOLS.map(([w, i, id]) => `<div class="card" ${K.open(id)} style="display:flex;flex-direction:column;align-items:center;gap:8px;padding:16px 4px">${lead(i)}<b>${w}</b></div>`).join('')}</div>`;

export const tab = {
  name: TAB,
  body: `<div style="height:0;flex:none"></div>${face}${figures}${acts}${grid}`,
};

// ───────── Plan (the shared sheet `sup-plan`) ─────────
const PLANS = [
  { n: 'Free', holds: [['Verified', 'Part of Free'], ['Service cards', '1 · 3 once Verified'], ['Kinds of work', '1'], ['Storage for your files', '50 MB · 1 GB once Verified'], ['Widgets', 'Free widgets once Verified']] },
  { n: 'Plus', holds: [['Service cards', '15'], ['Kinds of work', 'Every kind'], ['Team', '2 people beyond you'], ['Storage for your files', '50 GB'], ['Also', 'Deep Search · your own web address · paid widgets, once bought']] },
  { n: 'Pro', holds: [['Service cards', 'No limit'], ['Team', 'No limit'], ['Branches', 'No limit · one registered business'], ['Storage for your files', '256 GB'], ['Also', 'Everything in Plus · makers · Papic challenge · 3D plan']] },
  { n: 'Ultra', holds: [['Everything in Pro', 'Yes'], ['Storage for your files', '1 TB']] },
];
const planCard = (p) =>
  `<div class="card pad col-g"${p.n === S.plan ? ' style="border-color:var(--acc)"' : ''}><div class="rowf"><b class="h2">${p.n}</b>${p.n === S.plan ? st('Your plan', 'ok') : ''}<span class="sp"></span><span>${K.price()}</span></div><div>${p.holds.map(([k, v]) => kv(k, v)).join('')}</div></div>`;
const planPanel = {
  id: 'sup-plan',
  kind: 'sheet',
  tab: TAB,
  title: 'Plan',
  body: `<div class="card pad col-g"><div class="rowf"><div style="flex:1;min-width:0"><div class="lab">Your plan</div><b class="h2">${S.plan}</b></div>${st('Active until Jan 3, 2027', 'ok')}</div>
<div><div class="prog"><i style="width:5%"></i></div><div class="rowf q" style="justify-content:space-between;padding-top:6px"><span>Storage for your files</span><span>12 GB of 256 GB</span></div></div>
<div>${kv('Booking fee', `${K.price()} a booking`)}${kv('Bills waiting', `1 to pay · ${K.price()}`)}</div>
<div class="q">Free when you bring the event first. Every other booking carries the fee.</div></div>
<div class="lab">The four plans · what each holds</div>
${PLANS.map(planCard).join('')}
<div class="card rows"><div class="frow"><div class="l">Change to<small>A lower plan waits until your paid days end</small></div>${K.select({ id: 'sup-plan-to', options: RANK.filter((n) => n !== S.plan), on: 'Ultra' })}</div></div>
<div class="lab">Receipts</div>
${rows(
  a(row({ t: `${S.plan} · paid Dec 3, 2026`, s: 'Receipt sent to your email', e: K.price(), chev: true }), hint('This would open the receipt')),
  a(row({ t: `${S.plan} · paid Nov 5, 2026`, s: 'Receipt sent to your email', e: K.price(), chev: true }), hint('This would open the receipt')),
)}`,
  footer: a(btn('Change plan', { icon: 'crown', rank: 'main', cls: 'cta' }), hint('This would open checkout')),
};

// ───────── View my page: the public page, as a couple sees it ─────────
const REVIEWS = [
  ['Dela Cruz family', 'Birthday · Nov 28, 2026', '“Ubos ang kare-kare. The crew was on time and kind to our lola.”', 'Maraming salamat po! See you at the next handaan.'],
  ['Maria &amp; Jose', 'Wedding · Oct 10, 2026', '“Hot food from the first table to the last. Guests kept asking who catered.”', ''],
];
const review = ([n, when, quote, reply]) =>
  `<div class="row" style="align-items:flex-start"><div class="t"><b>${n}</b><span>${when}</span><div style="padding-top:4px">${stars()}</div><div style="padding-top:4px">${quote}</div>${reply ? `<div class="q" style="padding-top:6px">${S.n} replied: ${reply}</div>` : ''}</div></div>`;
const publicPanel = {
  id: `${P}public`,
  kind: 'rise',
  tab: TAB,
  title: S.n,
  sub: 'As couples see it',
  action: a(ib('share'), hint('This would open your phone’s share sheet'), label('Share your page')),
  body: `<div class="card" style="overflow:hidden;flex:none"><div class="ph photo" style="height:140px;border-radius:0"><span class="pl">Cover photo</span></div>
<div style="display:flex;flex-direction:column;gap:6px;padding:14px 16px"><b class="h2">${S.n}</b><div>${st('Setnayan Verified', 'ok')}</div>
<div class="q">${S.cat} · ${S.city} · travels up to 40 km</div><div class="rowf">${stars()}<span class="q">4.9 · 18 reviews</span></div></div></div>
<div>${ABOUT}</div>
<div class="lab">Services</div>
${rows(...LIVE.map((c) => a(row({ t: c.n, s: S.cat, lead: thumbPh(44), chev: true }), hint('A couple would open this service card'))))}
<div class="lab">Photos and videos</div>
<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:3px;flex:none">${[0, 1, 2, 3, 4, 5].map((i) => `<div class="ph${i % 3 === 1 ? '' : ' photo'}" style="aspect-ratio:1" ${hint('A couple would open this photo')}></div>`).join('')}</div>
<div class="lab">Reviews</div>
<div class="card rows">${REVIEWS.map(review).join('')}</div>
<div class="lab">Who trusts you</div>
${rows(row({ t: 'Studio Uno', s: 'Photo &amp; Video · served 3 events together' }), row({ t: 'Tinig Strings', s: 'Music · served 1 event together' }))}
<div class="lab">Badges</div>
<div class="rowf" style="flex-wrap:wrap">${st('Verified', 'ok')}${st('Completed bookings · Bronze')}${st('Trusted by · Bronze')}</div>`,
  footer: a(btn(`Message ${S.n}`, { icon: 'message-circle', rank: 'main', cls: 'cta' }), hint('This is where a couple starts a chat with you')),
};

// ───────── Business: the one analytics carousel, then the drawn rows ─────────
const bars = (hs) => `<div style="display:flex;align-items:flex-end;gap:3px;height:48px">${hs.map((h) => `<i style="flex:1;height:${h}%;background:var(--sec);border-radius:var(--r-xs)"></i>`).join('')}</div>`;
const WIN = ['30 days', '12 months'];
const agreedAhead = S.clients.filter((c) => c.s === 'Booked').reduce((n, c) => n + c.agreed, 0);
const GRAPH_CARDS = [
  ['Opened', ['486', '3,912'], ['486 couples opened your page in the last 30 days.', '3,912 couples opened your page in the last 12 months.'], [30, 42, 36, 55, 48, 66, 60, 82, 74, 90]],
  ['Asked', [String(ASKED), '64'], [`${ASKED} couples asked in the last 30 days.`, '64 couples asked in the last 12 months.'], [20, 24, 40, 32, 48, 44, 62, 58, 70, 66]],
  ['Booked', ['2', '14'], [`2 bookings confirmed in the last 30 days · ${K.peso(agreedAhead)} agreed.`, '14 bookings confirmed in the last 12 months.'], [10, 30, 20, 40, 30, 50, 40, 70, 60, 80]],
];
const graphCard = ([title, big, words, hs]) =>
  `<div class="card pad col-g" style="flex:0 0 78%;min-width:0"><b class="h3">${title}</b>${WIN.map((w, i) => K.view(`${P}win`, w, `<div class="col-g"><b class="hero-n">${big[i]}</b>${bars(i ? [...hs].reverse().map((h) => 100 - h / 2) : hs)}<div class="q">${words[i]}</div></div>`, i === 0)).join('')}</div>`;
const businessPanel = sheet(
  'business',
  'Business',
  `<div class="rowf"><span class="lab" style="flex:1">Analytics</span>${K.pills(`${P}win`, WIN)}</div>
<div style="display:flex;gap:8px;overflow-x:auto;flex:none;padding-bottom:4px">${GRAPH_CARDS.map(graphCard).join('')}
<div class="card pad" ${open('shelf-graphs')} style="flex:0 0 60%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px">${lead('plus')}<b>Add a graph</b><span class="q">${K.count(`${P}graphs`, 'on')} on your Analytics</span></div></div>
${rows(
  row({ t: 'Booked', s: '1 event this month', lead: lead('trending-up') }),
  row({ t: 'Portfolio', s: '8 photos opened this week', lead: lead('images') }),
  a(row({ t: 'Track record', s: 'Your events, reviews and replies, as couples weigh them', lead: lead('shield-check'), chev: true }), open('track')),
)}`,
);
const trackPanel = sheet(
  'track',
  'Track record',
  `<div><div class="h3">Across life events</div><div class="q">Completed events and the public proof they build. Once a couple marks a booking delivered, it lands here.</div></div>
<div class="card pad" style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;text-align:center"><div><b class="h2">20</b><div class="q">events</div></div><div><b class="h2">4.9</b><div class="q">stars</div></div><div><b class="h2">18</b><div class="q">reviews</div></div></div>
${rows(
  row({ t: 'Wedding', s: '11 events · 10 reviews', e: '4.9' }),
  row({ t: 'Debut', s: '4 events · 4 reviews', e: '5.0' }),
  row({ t: 'Birthday', s: '3 events · 3 reviews · latest: Dela Cruz family', e: '4.8' }),
  row({ t: 'Baptism', s: '2 events · 1 review', e: '5.0' }),
)}
<div class="lab">Replies</div>
${rows(a(row({ t: '1 review waits for your reply', s: 'One public reply per review', chev: true }), open('page')))}`,
);

// ───────── Promote: the shop's QR, My QRs, Prints, Gifts, Share your work ─────────
const promotePanel = sheet(
  'promote',
  'Promote',
  `<div class="card pad ctr" style="display:flex;flex-direction:column;gap:8px">
<div ${open('qr')} ${label('Open this code big')} style="display:grid;place-items:center">${ic('qr-code', 132)}</div>
<div class="h3">${S.n}</div><div class="q">Your own invite QR. Only invite those you trust.</div>
<div class="rowf" style="align-self:stretch"><span class="pillin" style="overflow:hidden;white-space:nowrap">${LINK}</span>${a(btn('Copy', { icon: 'copy' }), hint('Link copied'))}</div></div>
${rows(
  a(row({ t: 'My QRs', s: 'Shop page, reviews, shortlist, booked one-use', lead: lead('qr-code'), chev: true }), open('qrs')),
  a(row({ t: 'Prints', s: 'Posters and table cards', lead: lead('printer'), chev: true }), open('prints')),
  a(row({ t: 'Gifts', s: 'Give a gift to a couple', lead: lead('gift'), chev: true }), open('gifts')),
)}
<div><div class="lab">Share your work</div><div class="q">When a couple you worked with publishes their event to Stories, or publishes their recap, it shows here with your shop credited.</div></div>
<div class="card rows"><div class="row" style="align-items:flex-start">${thumbPh()}<div class="t"><b style="white-space:normal">Dela Cruz family — a day we helped create, on Setnayan</b><span>Featured in Stories</span><div class="rowf" style="flex-wrap:wrap;padding-top:8px">${a(btn('Copy link', { icon: 'copy' }), hint('Link copied'))}${a(btn('View the story', { icon: 'external-link' }), hint('This would open the story'))}</div></div></div>
<div class="row"><div class="t"><b>Recaps</b><span style="white-space:normal">Once someone you helped publishes their recap, you’ll find it here, ready to share.</span></div></div></div>`,
  a(btn('Share', { icon: 'share', rank: 'main', cls: 'cta' }), hint('This would open your phone’s share sheet')),
);
const QR_CODES = [
  ['Shop page', 'Couples scan and open your page'],
  ['Reviews', 'Guests leave a review on the day'],
  ['Shortlist', 'They scan, sign up free, and you join their shortlist'],
];
const qrsPanel = sheet(
  'qrs',
  'My QRs',
  `<div class="lab">Your shop’s codes</div>
${rows(...QR_CODES.map(([t, s]) => a(row({ t, s, lead: lead('qr-code'), chev: true }), open('qr'))))}
<div><div class="lab">Booked · one-use codes</div><div class="q">One code per deal. Scanned once, it locks the booking. Every code you issued:</div></div>
${rows(
  ...S.clients.filter((c) => c.s === 'Booked' || c.s === 'Done').map((c) => row({ t: c.n, s: `${c.type} · ${c.date}`, e: st('Used', 'ok') })),
)}
${rows(a(row({ t: 'Print your QR', s: 'On a card, a sticker or a poster, from your Prints', lead: lead('printer'), chev: true }), open('prints')))}`,
);
const qrPanel = {
  id: `${P}qr`,
  kind: 'rise',
  tab: TAB,
  title: 'Your shop’s QR',
  sub: LINK,
  body: `<div class="card pad ctr" style="display:flex;flex-direction:column;gap:10px">
<div class="lab">Scan or tap</div>
<div style="display:grid;place-items:center">${ic('qr-code', 184)}</div>
<div class="h2">${S.n}</div>
${QR_CODES.map(([t, s], i) => K.view(`${P}code`, t, `<div class="q">${s}.</div>`, i === 0)).join('')}
<div class="q">The NFC tap carries the same link as this code.</div></div>
<div class="card rows">
<div class="frow"><div class="l">Code</div>${K.select({ id: `${P}code`, options: QR_CODES.map((c) => c[0]), views: `${P}code` })}</div>
<div class="frow"><div class="l">For<small>The kind of event a scan starts</small></div>${K.select({ id: `${P}code-for`, options: ['Any event', 'Wedding', 'Debut', 'Birthday', 'Baptism'] })}</div>
<div class="frow"><div class="l">Service<small>What they shortlist you as</small></div>${K.select({ id: `${P}code-svc`, options: ['All my services', ...LIVE.map((c) => c.n)] })}</div>
</div>
${rows(a(row({ t: 'Prints', s: 'This code on your cards, stickers and posters', chev: true }), open('prints')))}`,
  footer: a(btn('Print', { icon: 'printer', rank: 'main', cls: 'cta' }), hint('This would open your printer')),
};
const PIECES = [
  ['Calling card', '3.5 × 2 in'],
  ['A5 mini standee', '148 × 210 mm'],
  ['Door print', 'A4'],
  ['Booth backdrop', '8 × 8 ft'],
  ['Booth / office tarp', '6 × 3 ft'],
  ['Roll-up banner', '80 × 200 cm'],
  ['Table-front', '6 × 2.5 ft'],
];
const printsPanel = sheet(
  'prints',
  'Prints',
  `<div class="q">One fixed layout per piece. A design changes only the look; your shop changes the facts.</div>
<div class="card rows">
<div class="frow"><div class="l">Design</div>${K.select({ id: `${P}print-design`, options: ['Ink & gold', 'Ivory foil', 'Marble', 'Classic serif', 'Sage linen', 'Terracotta', 'Jet mono', 'Spotlight', 'Electric blue', 'Fiesta'] })}</div>
<div class="frow"><div class="l">QR on your prints</div>${K.select({ id: `${P}print-qr`, options: ['Check a date', 'Shortlist', 'My page', 'Reviews'] })}</div>
</div>
<div class="lab">Your facts · from your shop</div>
<div class="card pad">${kv('Shop name', S.n)}${kv('Line', `${S.cat} · ${S.city}`)}${kv('Verified seal', 'On your prints')}</div>
<div class="lab">On your prints · always on: your name and the QR</div>
<div class="card rows">${K.sw({ label: 'Rating', sub: 'Earned, never set', on: true })}${K.sw({ label: 'Badges', sub: 'Earned, never set', on: true })}</div>
<div class="lab">All pieces · tap one to save it</div>
<div class="card rows">${PIECES.map(([t, s]) => row({ t, s, lead: thumbPh(44), e: a(btn('Save', { icon: 'download' }), hint('Saved a print-ready file')) })).join('')}</div>`,
  a(btn('Save all', { icon: 'download', rank: 'main', cls: 'cta' }), hint('Saved every piece as print-ready files')),
);
const GIFTS = [
  ['Event Plus', 2],
  ['Event Pro', 1],
  ['Event Ultra', 0],
  ['Papic credits', 3],
];
const giftsPanel = sheet(
  'gifts',
  'Gifts',
  `<div><div class="h3">Your gifts</div><div class="q">Bought ahead, for your couples. Put them on a quote; they leave your stock only when that couple’s first payment clears, and land on their event. Never cashed out.</div></div>
<div class="card pad" style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;text-align:center">${[['6', 'Total'], ['5', 'Available'], ['1', 'Held'], ['2', 'Given']].map(([n, l]) => `<div><b class="h2">${n}</b><div class="q">${l}</div></div>`).join('')}</div>
<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;flex:none">${GIFTS.map(([t, n]) => `<div class="card pad ctr" style="display:flex;flex-direction:column;gap:4px${n ? '' : ';opacity:.55'}">${ic('ticket', 28)}<b>${t}</b><span class="q">${n ? `${n} available` : '0 left'}</span></div>`).join('')}</div>
<div class="lab">Buy gifts</div>
<div class="card rows">
<div class="frow"><div class="l">Gift</div>${K.select({ id: `${P}gift`, options: GIFTS.map((g) => g[0]) })}</div>
<div class="frow"><div class="l">How many<small>One is the least you can buy</small></div>${a(K.input({ id: `${P}gift-n`, type: 'number', value: '1', required: true }), 'style="width:92px"')}</div>
<div class="frow"><div class="l">Each</div>${K.price()}</div>
</div>
<div class="lab">History</div>
${rows(
  row({ t: 'Event Plus · given', s: 'Dela Cruz family · Nov 28, 2026', e: st('Given', 'ok') }),
  row({ t: 'Papic credits · held', s: 'On a quote to Reyes family', e: st('Held', 'warn') }),
  row({ t: 'Badge rewards', s: 'Each badge you earn adds a gift here for your next couples', e: 'None yet' }),
)}`,
  a(btn('Buy gifts', { icon: 'gift', rank: 'main', cls: 'cta' }), K.submit(), hint('This would open checkout')),
);

// ───────── Toolkit (the store): its four shelves, one shelf opened, one item opened ─────────
const WIDGETS = [
  { k: 'scanner', sec: 'Yours', t: 'Scanner', s: 'One per service · how each scan counts', icon: 'scan-line', state: 'built' },
  { k: 'headcount', sec: 'Yours', t: 'Headcount', s: 'Who is coming, from the RSVPs', icon: 'users', state: 'yours' },
  { k: 'production', sec: 'Yours', t: 'Production sheet', s: 'Per-part pax and your portion math', icon: 'clipboard-list', state: 'item' },
  { k: 'spaces', sec: 'Yours', t: 'Spaces', s: 'Rooms · clothing · objects you rent out', icon: 'box', state: 'open' },
  { k: 'run', sec: 'Included', t: 'Run of show', s: 'Now · Next · Coming, with a countdown', icon: 'timer', state: 'get' },
  { k: 'seat', sec: 'Included', t: 'Seat plan', s: 'The couple’s floor plan, with each table’s count', icon: 'layout-grid', state: 'get' },
  { k: 'issues', sec: 'Included', t: 'Issues log', s: 'Log anything that comes up on the floor', icon: 'triangle-alert', state: 'get' },
  { k: 'papic', sec: 'With a plan', t: 'Papic challenge', s: 'Photo games for the guests', icon: 'camera', state: 'item', need: 'Pro', included: true },
  { k: 'plan3d', sec: 'With a plan', t: '3D plan', s: 'Your booth inside the couple’s 3D plan', icon: 'boxes', state: 'fact', need: 'Pro', included: true },
  { k: 'cake', sec: 'With a plan', t: 'Cake Maker', s: 'Couples design their cake in your chat', icon: 'cake-slice', state: 'item', need: 'Pro' },
  { k: 'song', sec: 'With a plan', t: 'Song bank', s: 'The songs you play; couples request and preview', icon: 'music', state: 'buy', need: 'Plus' },
];
const swap = (name, first, second) => `${K.step(name, 1, first)}${K.step(name, 2, second)}`;
const lockBtn = (need) => a(btn(`Part of ${need}`, { icon: 'lock' }), K.open('sup-plan'));
const widgetRow = (w) => {
  const sid = `${P}w-${w.k}`;
  const locked = w.need && !has(w.need);
  const word = locked
    ? ['Not on your plan', 'q']
    : w.state === 'built'
      ? ['Built in · always on your shop', 'q']
      : w.sec === 'Yours'
        ? ['Installed', 'ok']
        : w.included
          ? [`Works while your shop is on Pro or Ultra`, 'ok']
          : w.need
            ? ['Buy once · works while you stay on a plan', 'q']
            : ['Not installed', 'q'];
  const install = a(btn('Get', { icon: 'plus' }), K.next(`${P}wb-${w.k}`, 2), K.set(sid, 'Installed', 'ok'), hint('Installed. It is in your widgets.'));
  const takeOff = a(btn('Remove'), K.next(`${P}wb-${w.k}`, 1), K.set(sid, 'Not installed', 'q'), hint('Removed. Install again is free.'));
  const e = locked
    ? lockBtn(w.need)
    : w.state === 'yours'
      ? swap(`${P}wb-${w.k}`, a(takeOff, K.next(`${P}wb-${w.k}`, 2)).replace(`data-step="${P}wb-${w.k}:1" `, ''), a(install, K.next(`${P}wb-${w.k}`, 1)).replace(`data-step="${P}wb-${w.k}:2" `, ''))
      : w.state === 'get'
        ? swap(`${P}wb-${w.k}`, install, takeOff)
        : w.state === 'open'
          ? a(btn('Open', { icon: 'arrow-right' }), open(w.k))
          : w.state === 'buy'
            ? a(btn(`Buy ${K.price()}`), hint('This would open checkout'))
            : w.state === 'item'
              ? ic('chevron-right', 18)
              : '';
  const door = w.state === 'item' ? ` ${open(`item-${w.k}`)}` : '';
  return K.item(`<div class="row"${door}>${lead(w.icon)}<div class="t"><b>${w.t}</b><span>${w.s}</span><div>${a(st(word[0], word[1]), `id="${sid}"`)}</div></div>${e}</div>`);
};
const SECTIONS = [
  ['Yours', 'Installed on your shop'],
  ['Included', 'Free with every shop'],
  ['With a plan', 'Plus or higher. Buy once; it works while you stay on a plan.'],
];
const GRAPHS = [
  ['Opened', 'Couples opening your page', true],
  ['Asked', 'Inquiries, on the day they arrived', true],
  ['Booked', 'Bookings confirmed', true],
  ['Where couples found you', 'Search, your link, a category, a share', false],
  ['How fast you answer', 'Minutes to your first reply', false],
  ['Quotes waiting', 'Quotes sent and not yet answered', false],
  ['The next 13 weeks', 'Booked days, and days you were full', false],
  ['Dates you lost', 'Dates couples asked for while you were full', false],
  ['Where your price sits', 'Your starting price against your area’s', false],
];
const graphRow = ([t, s, on], i) => {
  const sid = `${P}g-${i}`;
  const name = `${P}gb-${i}`;
  const add = (to) => a(btn('Add', { icon: 'plus' }), K.next(name, to), K.set(sid, 'On your Analytics', 'ok', 'on'), hint('Added to your Analytics'));
  const off = (to) => a(btn('Take off'), K.next(name, to), K.set(sid, 'Not added', 'q', 'off'), hint('Taken off your Analytics'));
  return K.item(`<div class="row"><div class="t"><b>${t}</b><span>${s}</span><div>${a(st(on ? 'On your Analytics' : 'Not added', on ? 'ok' : 'q'), `id="${sid}"`)}</div></div>${on ? swap(name, off(2), add(1)) : swap(name, add(2), off(1))}</div>`, { s: on ? 'on' : 'off' });
};
const TEMPLATES = [
  ['Payment plans', 'Ready-made ways to split a payment. Change any part.', [['Half to book, half a week before', '2 parts · change any', false], ['Three equal parts', '3 parts · change any', false]]],
  ['Availability', 'Ready-made ways your cards book. Change any of it.', [['One booking a day', 'How a card books', true], ['Exact time slots', 'How a card books', false]]],
];
const templateRow = ([t, s, on], id) => {
  const sid = `${P}t-${id}`;
  const name = `${P}tb-${id}`;
  const get = (to) => a(btn('Install', { icon: 'plus' }), K.next(name, to), K.set(sid, 'Installed · yours to change', 'ok'), hint('Installed. It joins your saved plans.'));
  const drop = (to) => a(btn('Remove'), K.next(name, to), K.set(sid, 'Not installed', 'q'), hint('Removed. Nothing you saved is lost.'));
  return K.item(`<div class="row"><div class="t"><b>${t}</b><span>${s}</span><div>${a(st(on ? 'Installed · yours to change' : 'Not installed', on ? 'ok' : 'q'), `id="${sid}"`)}</div></div>${on ? swap(name, drop(2), get(1)) : swap(name, get(2), drop(1))}</div>`);
};
const storePanel = sheet(
  'store',
  'Toolkit',
  `<div class="q">Widgets, QR designs, graphs and badges for your shop.</div>
<div class="lab">For your services</div>
${rows(
  a(row({ t: 'Production sheet', s: 'Per-part pax and your portion math', lead: lead('clipboard-list'), e: st('Installed', 'ok'), chev: true }), open('item-production')),
  a(row({ t: 'Papic challenge', s: 'Photo games for the guests', lead: lead('camera'), e: has('Pro') ? st('On Pro', 'ok') : `<span class="rowf">${ic('lock', 14)}Pro</span>`, chev: true }), open('item-papic')),
)}
<div class="lab">Shelves</div>
${rows(
  a(row({ t: 'Widgets', s: 'Yours · included · with a plan', lead: lead('puzzle'), chev: true }), open('shelf-widgets')),
  a(row({ t: 'Templates', s: 'Payment plans and availability', lead: lead('layout-template'), chev: true }), open('shelf-templates')),
  a(row({ t: 'Graphs', s: `All free · ${K.count(`${P}graphs`, 'on')} on your Analytics`, lead: lead('chart-column'), chev: true }), open('shelf-graphs')),
  a(row({ t: 'Badges', s: 'Earned, never sold', lead: lead('award'), chev: true }), open('badges')),
)}`,
);
const shelfWidgets = sheet(
  'shelf-widgets',
  'Widgets',
  `${K.search(`${P}wid`, 'Search widgets')}
<div data-list="${P}wid" class="col-g">${SECTIONS.map(([sec, line]) => `<div><div class="lab">${sec}</div><div class="q">${line}</div></div><div class="card rows">${WIDGETS.filter((w) => w.sec === sec).map(widgetRow).join('')}</div>`).join('')}<p class="q pempty" data-empty="${P}wid" hidden>Nothing in the Toolkit matches that.</p></div>`,
);
const shelfTemplates = sheet(
  'shelf-templates',
  'Templates',
  TEMPLATES.map(([t, s, list], i) => `<div><div class="lab">${t}</div><div class="q">${s}</div></div><div class="card rows">${list.map((r, j) => templateRow(r, `${i}-${j}`)).join('')}</div>`).join(''),
);
const shelfGraphs = sheet(
  'shelf-graphs',
  'Graphs',
  `<div class="q">${GRAPHS.length} graphs, all free. ${K.count(`${P}graphs`, 'on')} on your Analytics.</div>
${K.search(`${P}graphs`, 'Search graphs')}
${K.list(`${P}graphs`, GRAPHS.map(graphRow), { emptyWord: 'Nothing here matches that.' })}`,
);
const adds = (lines) => `<div class="lab">What it adds to your shop</div>${rows(...lines.map(([t, s]) => `<div class="row"><div class="t"><b>${t}</b><span style="white-space:normal">${s}</span></div></div>`))}`;
const info = (pairs) => `<div class="lab">Information</div><div class="card pad">${pairs.map(([k, v]) => kv(k, v)).join('')}</div>`;
const inEvent = a(btn('Open in a booked event', { icon: 'arrow-right', rank: 'main', cls: 'cta' }), K.go('sup:Clients'), hint('Open a booked client to use it'));
const seePlans = a(btn('See plans', { icon: 'crown', rank: 'main', cls: 'cta' }), K.open('sup-plan'));
const itemProduction = sheet(
  'item-production',
  'Production sheet',
  `<div class="ph" style="height:120px;flex:none;display:grid;place-items:center">${ic('clipboard-list', 36)}</div>
${adds([
  ['Live counts × your portion rules', 'The couple’s RSVPs become how much of each dish to cook.'],
  ['Per-part pax', 'Cocktails, the meal and the late snack, each with its own count.'],
])}
${info([['Price', 'Free with every shop'], ['Works in', 'The event hub'], ['For', 'Caterers'], ['Status', 'Installed']])}
<div>${a(btn('Remove', { rank: 'link' }), K.set(`${P}w-production`, 'Not installed', 'q'), hint('Removed. Install again is free.', 'close'))}</div>`,
  inEvent,
);
const itemPapic = sheet(
  'item-papic',
  'Papic challenge',
  `<div class="ph photo" style="height:120px;flex:none;display:grid;place-items:center">${ic('camera', 36)}</div>
${
  has('Pro')
    ? ''
    : `<div class="card pad col-g"><div class="rowf">${ic('lock', 16)}<b>Part of Pro</b></div><div class="q">Guests take photos, but few of them show your work. Photo games send them to your buffet, your booth, your table.</div><div class="rowf"><span class="q" style="flex:1">Pro</span>${K.price()}</div></div>`
}
${adds([
  ['Photo games for the guests', 'You write the challenges; guests shoot them on their own phones.'],
  ['Your work in their album', 'Every challenge photo lands in the couple’s Memories with your shop credited.'],
])}
${info([['Price', has('Pro') ? `Comes with ${S.plan}` : K.price()], ['Works in', 'The event hub'], ['For', 'Any shop'], ['Status', has('Pro') ? 'Works while your shop is on Pro or Ultra' : 'Not on your plan']])}`,
  has('Pro') ? inEvent : seePlans,
);
const itemCake = sheet(
  'item-cake',
  'Cake Maker',
  `<div class="ph photo" style="height:120px;flex:none;display:grid;place-items:center">${ic('cake-slice', 36)}</div>
${adds([
  ['A tile in Your widgets', 'Set your sizes, flavours and finishes once.'],
  ['A card in your chat', 'The couple builds a cake and sends it to you.'],
  ['A line on your quote', 'The design becomes a line you can price.'],
])}
${info([['Price', K.price()], ['Free trial', 'Yes, then the price above'], ['Works in', 'Chat · your quote'], ['Suggested for', 'Cake shops'], ['Opens on', 'Pro or Ultra'], ['After', 'Pay by card, GCash or BDO']])}`,
  has('Pro') ? a(btn(`Buy ${K.price()}`, { icon: 'shopping-bag', rank: 'main', cls: 'cta' }), hint('This would open checkout')) : seePlans,
);

// ───────── Badges: every badge, its seven steps and what is left ─────────
const TIERS = ['Bronze', 'Silver', 'Gold', 'Ruby', 'Emerald', 'Diamond', 'Black Diamond'];
const BADGES = [
  { t: 'Completed bookings', icon: 'award', steps: [5, 25, 50, 100, 250, 500, 1000], have: 20, unit: 'bookings', counts: 'Counts events a couple marked delivered.' },
  { t: 'Five-star reviews', icon: 'star', steps: [50, 250, 500, 1000, 2500, 5000, 10000], have: 16, unit: 'five-star reviews', counts: 'Counts five-star reviews only; a four-star review does not count.' },
  { t: 'Gifts given', icon: 'gift', steps: [150, 750, 1500, 3000, 5000, 10000, 20000], have: 60, unit: 'points', counts: 'Counts gift points, and only once the event the gift was for is complete.' },
  { t: 'Trusted by', icon: 'heart-handshake', steps: [1, 5, 10, 25, 50, 100, 250], have: 2, unit: 'clients who booked again', counts: 'Counts the clients who booked you a second time. Each client counts once.' },
  { t: 'Invites', icon: 'user-plus', steps: [1, 5, 10, 25, 50, 100, 250], have: 0, unit: 'suppliers you added', counts: 'Counts the suppliers you added onto Setnayan, once that supplier has a completed booking.' },
];
const badgeFold = (b, i) => {
  const reached = b.steps.filter((n) => b.have >= n).length;
  const next = b.steps[reached];
  const line = reached === TIERS.length ? TIERS[reached - 1] : `${reached ? `${TIERS[reached - 1]} · ` : ''}${TIERS[reached]} at ${next.toLocaleString('en-PH')} · ${(next - b.have).toLocaleString('en-PH')} to go`;
  const ladder = `<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:4px">${TIERS.map((tier, n) => `<div class="ctr" style="display:flex;flex-direction:column;gap:4px${n < reached ? '' : n === reached ? '' : ';opacity:.4'}"><span style="display:grid;place-items:center;height:36px;border-radius:var(--r-sm);background:var(${n < reached ? '--acc' : '--sec'});color:var(${n < reached ? '--on-acc' : '--ink3'})">${ic(n < reached ? 'check' : 'award', 16)}</span><small class="q">${tier === 'Black Diamond' ? 'Black D.' : tier}</small></div>`).join('')}</div>`;
  return `<div>${a(row({ t: b.t, s: line, lead: lead(b.icon), e: ic('chevron-down', 16) }), K.next(`${P}bdg`, i + 1))}${K.step(
    `${P}bdg`,
    i + 1,
    `<div style="display:flex;flex-direction:column;gap:10px;padding:0 14px 14px">${ladder}<div class="q">You have ${b.have.toLocaleString('en-PH')} ${b.unit}. ${b.counts}</div>${K.sw({ label: 'Show on your Shop', on: reached > 0 })}</div>`,
  )}</div>`;
};
const badgesPanel = sheet(
  'badges',
  'Badges',
  `<div class="q">Every badge, its seven steps and what is left. Earned, never sold.</div>
${rows(row({ t: 'Verified', s: 'Earned. Your papers were approved.', lead: lead('badge-check'), e: st('Earned', 'ok') }))}
<div class="lab">Pick the badges on your Shop</div>
<div class="card rows">${BADGES.map(badgeFold).join('')}</div>`,
);

// ───────── Settings (frame shop-settings) ─────────
const settingsPanel = sheet(
  'settings',
  'Settings',
  rows(
    a(row({ t: 'Your page', s: 'Look, link, reviews', lead: lead('panels-top-left'), chev: true }), open('page')),
    a(row({ t: 'Papers', s: 'Your 4 papers and their dates', lead: lead('file-text'), chev: true }), open('papers')),
    a(row({ t: 'Getting paid', s: 'How couples pay you', lead: lead('wallet'), chev: true }), open('pay')),
    a(row({ t: 'Notifications', s: 'This phone’s push switch', lead: lead('bell-ring'), chev: true }), open('notify')),
    a(row({ t: 'Team', s: 'Who helps you, and what each can do', lead: lead('users-round'), chev: true }), open('team')),
    a(row({ t: 'More tools', s: 'What couples see · with others · protection', lead: lead('wrench'), chev: true }), open('more')),
    a(row({ t: 'Help', s: 'How fees work · how booking works · report a problem', lead: lead('life-buoy'), chev: true }), open('help')),
    a(row({ t: 'Account', s: 'Profile · password · sign out', lead: lead('user-round'), chev: true }), K.open('sup-photo')),
  ),
);

// ───────── Your details: one list, each row a small form ─────────
const DETAILS = [
  ['Name and logo', S.n, 'd-name', st('Done', 'ok')],
  ['What you do', S.cat, 'd-what', st('Done', 'ok')],
  ['Where you work', `${S.city} · travels up to 40 km`, 'd-where', st('Done', 'ok')],
  ['Contact', `${PHONE} · ${EMAIL}`, 'd-contact', st('Done', 'ok')],
  ['About', 'One paragraph on your page', 'd-about', st('Done', 'ok')],
  ['Deep Search', 'Last search Nov 25, 2026', 'deep', st('Verified shops')],
  ['How clients pay you', `GCash · ${PHONE}`, 'pay', st('Done', 'ok')],
  ['Something wrong?', 'Ask us to correct it', 'd-wrong', ''],
];
const detailsPanel = sheet(
  'details',
  'Your details',
  `<div><div><b>Verified · everything is in</b></div><div class="prog" style="margin-top:8px"><i style="width:100%"></i></div></div>
${rows(...DETAILS.map(([t, s, id, e]) => a(row({ t, s, e, chev: true }), open(id))))}
${rows(
  row({ t: 'Verified', s: 'Couples see your badge and can book you', e: st('Verified', 'ok') }),
  a(row({ t: 'Documents in', s: 'DTI or SEC · BIR 2303 · permit · owner’s ID', e: '4 of 4', chev: true }), open('papers')),
)}`,
);
const dName = sheet(
  'd-name',
  'Name and logo',
  `<div class="rowf"><span class="av" style="width:64px;height:64px" ${hint('This would open your photos')}><b class="h2">LC</b></span>${a(btn('Change logo', { icon: 'camera' }), hint('This would open your photos'))}</div>
${K.input({ id: `${P}name`, label: 'Shop name', value: S.n, required: true })}
<div class="q">Your shop’s web address is permanent: it goes on printed cards and QR codes. Your address today: ${LINK}</div>
${K.input({ id: `${P}since`, label: 'When your shop opened', type: 'number', value: '2019', required: true })}
${K.input({ id: `${P}start`, label: 'Business start date (optional)', type: 'date', value: '2019-06-12' })}
<div class="q">The exact day you started powers your business anniversary. Leave it blank to use the year above.</div>`,
  save(),
);
const dWhat = sheet(
  'd-what',
  'What you do',
  `<div class="card rows"><div class="frow"><div class="l">Main service</div>${K.select({ id: `${P}main-svc`, options: ['Catering', 'Mobile bar', 'Grazing table', 'Dessert table'] })}</div></div>
${K.input({ id: `${P}line`, label: 'Your one line', value: 'Filipino buffets and merienda tables, cooked fresh', placeholder: 'The one line couples read under your name' })}
<div class="lab">Events you take</div>
<div class="card rows">${[['Weddings', true], ['Debuts', true], ['Birthdays', true], ['Baptisms', true], ['Company events', false]].map(([l, on]) => K.sw({ label: l, on })).join('')}</div>
<div class="q">Your service cards follow what you tick here.</div>`,
  save(),
);
const dWhere = sheet(
  'd-where',
  'Where you work',
  `${K.input({ id: `${P}city`, label: 'City', value: S.city, required: true })}
${K.input({ id: `${P}km`, label: 'How far you travel (km)', type: 'number', value: '40', required: true })}
<div class="lab">Branches · ${K.count(`${P}branches`)}</div>
${K.list(`${P}branches`, [K.item(row({ t: 'Main', s: S.city, e: st('Main') }))], { emptyWord: 'No branches yet.' })}
${K.tpl(`${P}branch-tpl`, K.item(row({ t: '{{v}}', s: 'Added just now', e: a(ib('x'), K.remove('Branch removed'), label('Remove this branch')) })))}
<div class="rowf">${flexIn(K.input({ id: `${P}branch-in`, placeholder: 'Add a branch: its city', enter: `${P}branch-go` }))}${a(btn('Add branch', { icon: 'plus' }), `id="${P}branch-go"`, K.add(`${P}branches`, `${P}branch-in`, `${P}branch-tpl`), 'data-at="end"')}</div>
<div class="q">Every branch belongs to the same registered business.</div>`,
  save(),
);
const dContact = sheet(
  'd-contact',
  'Contact',
  `${K.input({ id: `${P}mobile`, label: 'Mobile', type: 'tel', value: PHONE, required: true })}
${K.input({ id: `${P}email`, label: 'Email', type: 'email', value: EMAIL, required: true })}
<div><div class="lab">Social media</div><div class="q">Paste your links. We can tell which site each one is.</div></div>
${K.list(`${P}links`, [K.item(row({ t: 'Facebook', s: 'facebook.com/liracatering', e: a(ib('x'), K.remove('Link removed'), label('Remove your Facebook link')) }))], { emptyWord: 'No links added.' })}
${K.tpl(`${P}link-tpl`, K.item(row({ t: '{{v}}', s: 'Added just now', e: a(ib('x'), K.remove('Link removed'), label('Remove this link')) })))}
<div class="rowf">${flexIn(K.input({ id: `${P}link-in`, placeholder: 'Add a link', enter: `${P}link-go` }))}${a(btn('Add', { icon: 'plus' }), `id="${P}link-go"`, K.add(`${P}links`, `${P}link-in`, `${P}link-tpl`), 'data-at="end"')}</div>
<div class="lab">Where else you show up (optional)</div>
<div class="card rows">${K.sw({ label: 'Take same-day and day-of jobs', sub: 'When something goes wrong on a wedding day, the couple sees nearby suppliers who can step in' })}${K.sw({ label: 'Don’t feature my business on Setnayan’s social pages', sub: 'Leave it off and yours may be featured' })}</div>`,
  save(),
);
const dAbout = sheet(
  'd-about',
  'About',
  `${K.area({ id: `${P}about`, label: 'About', value: ABOUT, required: true, rows: 5 })}
<div class="q">Two or three sentences on who you are and the couples you work with.</div>`,
  save('Save', 'About saved.'),
);
const dWrong = sheet(
  'd-wrong',
  'Something wrong?',
  `<div class="q">Tell us what it should say. Setnayan reviews it and lets you know.</div>
<div class="card rows"><div class="frow"><div class="l">What’s wrong</div>${K.select({ id: `${P}wrong`, options: ['Shop name', 'Web address', 'Main service', 'Something else'] })}</div></div>
${K.input({ id: `${P}wrong-to`, label: 'What it should be', placeholder: 'Type it as it should read', required: true })}
${K.area({ id: `${P}wrong-why`, label: 'Why (helps us say yes)', placeholder: 'Our name was typed wrong when we signed up.' })}`,
  a(btn('Send to Setnayan', { icon: 'send', rank: 'main', cls: 'cta' }), K.submit(), K.toast('Sent. Setnayan will review it and let you know.', { then: 'close' })),
);

// ───────── Deep Search ─────────
const part = (word, inner) => `<div><div class="lab">${word}</div><div style="margin-top:4px">${inner}</div></div>`;
const deepPanel = sheet(
  'deep',
  'Deep Search',
  `<div class="card pad col-g"><div class="rowf">${ic('search', 16)}<b class="h3" style="flex:1">Run a Deep Search</b>${a(st('Not run this month', 'q'), `id="${P}ds"`)}</div>
<div class="q">We search the web for ${S.n}, never other shops, and show you what we found. Nothing on your page changes on its own: you choose what to use.</div>
<div>Included in your plan: 2 searches left this month, of 3.<div class="q">Unused searches don’t carry over.</div></div>
<div>${a(btn('Run Deep Search', { icon: 'search', rank: 'main' }), K.set(`${P}ds`, 'Running', 'warn'), hint('Deep Search started'))}</div></div>
<div class="lab">Your latest result</div>
<div class="card pad col-g">
<div class="rowf"><span class="lab">What we learned</span><span class="sp"></span>${st('High confidence', 'ok')}</div>
${part('Business summary', 'A Quezon City caterer serving weddings and debuts, known for buffet service.')}
${part('Services we found', `<div class="rowf" style="flex-wrap:wrap">${st('Filipino buffet')}${st('Mobile bar')}</div>`)}
${part('Where you show up', 'Facebook · a page with reviews')}
${part('Things to double-check', 'An old phone number on a listing')}
<div class="q">A research snapshot from the open web. Review it and copy anything accurate into your details.</div>
<div>${a(btn('Share this search (PDF)', { icon: 'share' }), hint('This would share the search as a PDF'))}</div></div>
<div class="lab">Search history</div>
${rows(
  row({ t: 'Nov 25, 2026, 2:10 PM', s: 'Included', e: `<span class="rowf">${st('Done', 'ok')}${a(ib('share'), hint('This would share the search as a PDF'), label('Share this search'))}</span>` }),
  row({ t: 'Oct 21, 2026, 9:40 AM', s: 'Included', e: st('Failed', 'bad') }),
)}`,
);

// ───────── Your page: the editor (a draft on this phone, one Apply) ─────────
const PG = `${P}pg`;
const pagePanel = {
  id: `${P}page`,
  kind: 'rise',
  tab: TAB,
  title: 'Your page',
  sub: 'A draft on this phone · one Apply',
  body: `<div class="card" style="overflow:hidden;flex:none"><div class="ph photo" style="height:92px;border-radius:0"><span class="pl">Cover photo</span></div>
<div style="padding:10px 14px"><div class="h3">${S.n}</div><div class="rowf"><span class="q">4.9 · 18 reviews · ${S.cat}</span><span class="sp"></span>${st('Couples can see it', 'ok')}</div></div></div>
<div class="lab">Tap a part to change it</div>
<div class="card rows">
${fold(PG, 2, 'Cover photo', 'Automatic · your first photo', `${K.pills(`${P}cover`, ['Automatic', 'Your pick'])}<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:4px">${[0, 1, 2, 3].map((i) => `<div class="ph${i ? '' : ' photo'}" style="aspect-ratio:1" ${hint('Use as cover: it shows once you Apply')}></div>`).join('')}</div>`)}
${fold(PG, 3, 'Services shown first', 'Up to 3', `<div class="card rows">${S.cards.map((c) => K.sw({ label: c.n, sub: c.s === 'Online' ? 'Online' : 'Offline · not shown to couples', on: c.s === 'Online' })).join('')}</div>`)}
${fold(PG, 4, 'Photos and videos', '12 photos · 2 videos · from your collections', `<div class="card rows">${K.sw({ label: 'Show them on my page', on: true })}</div><div>${a(btn('Pick from your collections', { icon: 'images' }), K.go('sup:Portfolio'))}</div>`, st('Shown', 'ok'))}
${fold(
  PG,
  5,
  'Reviews and stories',
  '4.9 · 18 reviews · 1 waits for your reply',
  `<div class="card rows"><div class="frow"><div class="l">Pinned review<small>Only a couple’s review can be pinned</small></div>${K.select({ id: `${P}pin-review`, options: ['None · newest first', 'Maria & Jose', 'Dela Cruz family'] })}</div></div>
<div class="card pad col-g"><div><b>${REVIEWS[1][0]}</b> · ${a(st('Waiting for your reply', 'warn'), `id="${P}reply-st"`)}</div><div>${stars()}</div><div>${REVIEWS[1][2]}</div>
${K.area({ id: `${P}reply`, label: 'Public reply', placeholder: 'Thank them: everyone who opens your page sees it…' })}
<div class="q">One public reply per review. Every couple sees it, and it’s final once posted.</div>
<div>${a(btn('Post reply', { icon: 'send' }), K.set(`${P}reply-st`, 'Reply posted', 'ok'), hint('Reply posted. It can’t be edited.'))}</div></div>`,
)}
${fold(PG, 6, 'Your colour', 'Champagne', `<div class="card rows"><div class="frow"><div class="l">Your colour<small>Buttons, links and marks on your page</small></div>${K.select({ id: `${P}colour`, options: ['Champagne', 'Sage', 'Terracotta', 'Navy', 'Blush'] })}</div></div>`)}
${fold(
  PG,
  7,
  'Your web address',
  LINK,
  `<div class="q">Use your own web address. It comes with your plan.</div>
${K.list(`${P}domains`, [], { emptyWord: 'No domain of your own yet.' })}
${K.tpl(`${P}domain-tpl`, K.item(row({ t: '{{v}}', s: 'Pending DNS', e: `<span class="rowf">${a(btn('Verify'), hint('Still waiting for your DNS. Try again later.'))}${a(ib('x'), K.remove('Domain removed'), label('Remove this domain'))}</span>` })))}
<div class="rowf">${flexIn(K.input({ id: `${P}domain-in`, placeholder: 'Your custom domain', enter: `${P}domain-go` }))}${a(btn('Add domain', { icon: 'plus' }), `id="${P}domain-go"`, K.add(`${P}domains`, `${P}domain-in`, `${P}domain-tpl`), 'data-at="end"')}</div>`,
)}
${fold(PG, 8, 'What each plan adds', 'Free · Plus · Pro', `<div class="q">A part marked with a plan never blocks you here: try it, and Apply asks for the plan.</div><div>${planDoor()}</div>`)}
</div>`,
  footer: `<div class="rowf">${a(btn('View my page', { icon: 'eye', cls: 'cta' }), open('public'))}${a(btn('Apply', { icon: 'check', rank: 'main', cls: 'cta' }), hint('Your page is updated. Couples see it now.', 'close'))}</div>`,
};

// ───────── Team ─────────
const ROLES = ['Shop Manager', 'Branch Manager', 'Account Manager'];
const ROLE_DOES = ['The whole shop: plan, team and every branch', 'One branch: its team, cards and clients', 'Their own clients and chats'];
const mailOf = (n) => `${n.split(' ')[0].toLowerCase()}@example.com`;
const member = ([n, role]) =>
  K.item(
    role === 'Owner'
      ? `<div class="row"><div class="t"><b>${n}</b><span>${mailOf(n)}</span></div>${st('Owner')}</div>`
      : `<div class="row" style="align-items:flex-start"><div class="t"><b>${n}</b><span>${mailOf(n)}</span><div style="padding-top:6px">${K.select({ id: `${P}role-${n.split(' ')[0].toLowerCase()}`, options: ROLES, on: role })}</div></div>${a(ib('x'), K.remove(`${n} removed from the shop`), label(`Remove ${n} from the shop`))}</div>`,
  );
const teamPanel = sheet(
  'team',
  'Team',
  `<div class="q">Each person has one role. They see the shop the next time they open Setnayan.</div>
<div class="lab">Your team · ${K.count(`${P}team`)}</div>
${K.list(`${P}team`, S.team.map(member), { emptyWord: 'Just you so far.' })}
${ROLES.map((r, i) => K.tpl(`${P}team-tpl-${i}`, K.item(row({ t: '{{v}}', s: `${r} · added just now`, e: a(ib('x'), K.remove('Removed from the shop'), label('Remove from the shop')) })))).join('')}
<div class="lab">Invite to your team</div>
${K.input({ id: `${P}inv-email`, label: 'Their email', type: 'email', placeholder: 'The email of their Setnayan account' })}
<div class="card rows"><div class="frow"><div class="l">Role</div>${K.select({ id: `${P}inv-role`, options: ROLES, on: ROLES[2], views: `${P}inv-role` })}</div></div>
${K.input({ id: `${P}inv-does`, label: 'What they do (optional)', placeholder: 'Couples see this when they reply for you · e.g. Front desk' })}
<div class="lab">Roles · what each can do</div>
${rows(...ROLES.map((r, i) => row({ t: r, s: ROLE_DOES[i] })))}
<div class="card rows"><div class="frow"><div class="l">Seats on your plan<small>${S.plan}: no limit</small></div>${a(btn('Change plan'), K.open('sup-plan'))}</div>
<div class="frow"><div class="l">Who gets new inquiries<small>Each new client goes to one Account Manager: by branch, card, event type and last name</small></div>${a(btn('Reset'), hint('Reset to the fair split'))}</div></div>`,
  ROLES.map((r, i) => K.view(`${P}inv-role`, r, a(btn('Send the invite', { icon: 'send', rank: 'main', cls: 'cta' }), K.add(`${P}team`, `${P}inv-email`, `${P}team-tpl-${i}`), 'data-at="end"', hint('They are on your team. They see it the next time they open Setnayan.')), i === 2)).join(''),
);

// ───────── Papers (verification and documents) ─────────
const PAPERS = [
  ['DTI or SEC registration', 'Approved', 'ok', 'No end date'],
  ['BIR 2303', 'Approved', 'ok', 'No end date'],
  ['Business permit', 'Ends Jan 20, 2027', 'warn', 'Send the new one when you have it'],
  ['Owner’s ID', 'Approved', 'ok', 'Ends Mar 2030'],
];
const papersPanel = sheet(
  'papers',
  'Papers',
  `<div class="rowf"><div style="flex:1;min-width:0"><b>You’re verified</b><div class="q">Kept private: only Setnayan sees them. Your badge stays while a new copy is checked.</div></div>${st('Verified', 'ok')}</div>
<div class="card rows">${PAPERS.map(
    ([t, word, tone, s], i) =>
      `<div class="row" style="align-items:flex-start"><div class="ph" style="width:56px;height:72px;flex:none;display:grid;place-items:center">${ic('file-text')}</div><div class="t"><b>${t}</b><span>${s}</span><div style="padding-top:2px">${a(st(word, tone), `id="${P}paper-${i}"`)}</div><div style="padding-top:8px">${a(btn('Upload a new copy', { icon: 'upload' }), K.set(`${P}paper-${i}`, 'In review', 'warn'), hint('Sent. Setnayan is checking it.'))}</div></div></div>`,
  ).join('')}</div>
${rows(a(row({ t: 'Your details', s: 'Name, contact and social links', chev: true }), open('details')))}`,
);

// ───────── Getting paid (how clients pay you) ─────────
const PAY_KINDS = ['Bank / e-wallet', 'QR image', 'Payment link'];
const payRow = (t, s, e) => K.item(row({ t, s, e: `<span class="rowf">${e}${a(ib('x'), K.remove('Payment option removed'), label('Remove this payment option'))}</span>` }));
const payPanel = sheet(
  'pay',
  'Getting paid',
  `<div class="q">Couples pay you directly with whatever you add here. Setnayan never holds the money.</div>
<div class="lab">How clients pay you · ${K.count(`${P}pay`)}</div>
${K.list(`${P}pay`, [payRow('GCash', `${S.owner} · ${PHONE}`, st('Primary', 'ok'))], { emptyWord: 'No payment options yet. Add at least one so couples know how to pay you the moment they book.' })}
${PAY_KINDS.map((k, i) => K.tpl(`${P}pay-tpl-${i}`, payRow('{{v}}', `${k} · added just now`, st('In review', 'warn')))).join('')}
<div class="q">Bank, e-wallet and QR are free on every plan. Always confirm you’ve received payment before delivering, and keep your own records.</div>`,
  a(btn('Add a payment option', { icon: 'plus', rank: 'main', cls: 'cta' }), open('pay-add')),
);
const paySave = (i, src) => a(btn('Save payment option', { icon: 'check', rank: 'main', cls: 'cta' }), K.add(`${P}pay`, src, `${P}pay-tpl-${i}`), 'data-at="end"', hint('Saved. Setnayan is checking it.', 'close'));
const payAddPanel = sheet(
  'pay-add',
  'Add a payment option',
  `<div class="card rows"><div class="frow"><div class="l">What kind of payment option?</div>${K.select({ id: `${P}pay-kind`, options: PAY_KINDS, views: `${P}pay-kind` })}</div></div>
${K.view(
  `${P}pay-kind`,
  PAY_KINDS[0],
  `<div class="col-g"><div class="card rows"><div class="frow"><div class="l">Provider</div>${K.select({ id: `${P}pay-provider`, options: ['GCash', 'Maya', 'BDO', 'BPI', 'Metrobank', 'UnionBank'], on: 'BDO' })}</div></div>
${K.input({ id: `${P}pay-name`, label: 'Account name', value: S.owner })}
${K.input({ id: `${P}pay-no`, label: 'Account number or mobile', placeholder: 'Type the number couples send to' })}
<div class="q">Shown to your clients so they can pay you. Double-check it’s correct.</div></div>`,
  true,
)}
${K.view(
  `${P}pay-kind`,
  PAY_KINDS[1],
  `<div class="col-g"><div class="ph" style="height:140px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px">${ic('qr-code', 28)}${a(btn('Upload your QR', { icon: 'upload' }), hint('This would open your photos'))}</div>
${K.input({ id: `${P}pay-qr`, label: 'Where it sends money', placeholder: 'GCash · 0917…' })}
<div class="q">We read your QR and show clients where it pays. This note is the fallback if the image can’t be read.</div></div>`,
)}
${K.view(
  `${P}pay-kind`,
  PAY_KINDS[2],
  `<div class="col-g">${has('Plus') ? '' : `<div class="rowf">${ic('lock', 16)}<span class="q" style="flex:1">Payment links are part of every paid plan. Fill it in here; saving asks for the plan.</span>${planDoor()}</div>`}
${K.input({ id: `${P}pay-link`, label: 'Payment link', placeholder: 'Paste your provider’s checkout link' })}
${K.input({ id: `${P}pay-label`, label: 'Label (optional)', placeholder: 'Main account' })}
<div class="q">Recognised providers publish at once; anything else publishes after a review.</div></div>`,
)}`,
  [`${P}pay-no`, `${P}pay-qr`, `${P}pay-link`].map((src, i) => K.view(`${P}pay-kind`, PAY_KINDS[i], paySave(i, src), i === 0)).join(''),
);

// ───────── Notifications ─────────
const notifyPanel = sheet(
  'notify',
  'Notifications',
  `<div class="lab">How we reach you</div>
<div class="card rows">
${K.sw({ label: 'Push notifications', sub: 'An alert on this phone when a couple sends an inquiry', on: true })}
<div class="frow"><div class="l">Email<small>Bookings · payments · messages after your yes</small></div>${st('On', 'ok')}</div>
</div>
<div class="q">When a couple writes, books or pays, or someone else is booked on a date you were asked for, it shows in the bell.</div>`,
);

// ───────── More tools, and Help ─────────
const MORE = [
  ['What couples see', [['Track record', 'Completed events and the public proof they build', 'track'], ['Your segments', 'The parts of the day you run; couples tick these onto their timeline', 'activities'], ['Questions for the couple', 'Write them once; every couple you work with answers them', 'activities'], ['Lines you say', 'Every line you wrote, ready for the next event', 'lines'], ['Repertoire', 'Your set list, for couples to browse', 'repertoire']]],
  ['Working with others', [['Recommend', 'Add-ons you’d recommend to your couples', 'recommend'], ['Partnerships', 'Your trusted partners: the shops you work with', 'partners'], ['Creators', 'Offer discounts to creators for a credited feature', 'creators'], ['Team', 'Seats and roles', 'team']]],
  ['Protection', [['Theft Watch', 'Portfolio-theft reports', 'theft']]],
];
const morePanel = sheet('more', 'More tools', MORE.map(([g, list]) => `<div class="lab">${g}</div>${rows(...list.map(([t, s, id]) => a(row({ t, s, chev: true }), open(id))))}`).join(''));
const helpPanel = sheet(
  'help',
  'Help',
  `<div class="card rows">
${a(row({ t: 'Deep Search', s: 'We read the web about your business', chev: true }), open('deep'))}
${fold(`${P}help`, 2, 'How fees work', 'A fee on bookings', `<div class="q">Setnayan’s fee is ${K.price()} a booking. An event unlocks once its fee is settled. Free when you bring the event first.</div>`)}
${fold(`${P}help`, 3, 'How booking works', 'They ask · you agree · the fee · they are told', `<div class="q">A couple asks about a date. You agree on the service and the price in chat. The booking fee is settled, then the couple is told they are booked.</div>`)}
${a(row({ t: 'Getting paid', s: 'Couples pay you directly: bank, GCash or QR', chev: true }), open('pay'))}
${a(row({ t: 'Report a problem', s: 'A couple · a booking · a stolen photo', chev: true }), hint('This would open the report form'))}
${a(row({ t: 'Talk to Setnayan', s: 'Send us a message', chev: true }), hint('This would open a chat with Setnayan'))}
</div>`,
);

// ───────── Spaces (a Toolkit widget) ─────────
const spaceRow = (t, s) => K.item(row({ t, s, e: a(ib('x'), K.remove(`${t} removed`), label(`Remove ${t}`)) }));
const spacesPanel = sheet(
  'spaces',
  'Spaces',
  `<div class="q">Halls, rooms and what you rent out. Set once; your cards pick from here.</div>
${K.search(`${P}spaces`, 'Search your spaces')}
${K.list(`${P}spaces`, [spaceRow('Tiffany chairs', 'What you rent out · 200 owned'), spaceRow('Round tables', 'What you rent out · 30 owned'), spaceRow('Chafing dishes', 'What you rent out · 24 owned · 2 in repair')], { emptyWord: 'Nothing matches. Add it below.' })}
${K.tpl(`${P}space-tpl`, K.item(row({ t: '{{v}}', s: 'Added just now · 1 owned', e: a(ib('x'), K.remove('Removed'), label('Remove')) })))}
<div class="lab">Add a space</div>
<div class="card rows"><div class="frow"><div class="l">What is it</div>${K.select({ id: `${P}space-kind`, options: ['Hall or room', 'Room with beds', 'Clothing', 'Something you rent out'], on: 'Something you rent out' })}</div></div>
<div class="rowf">${flexIn(K.input({ id: `${P}space-in`, placeholder: 'Name', enter: `${P}space-go` }))}${a(btn('Add a space', { icon: 'plus', rank: 'main' }), `id="${P}space-go"`, K.add(`${P}spaces`, `${P}space-in`, `${P}space-tpl`), 'data-at="end"')}</div>
<div>${a(btn('Have a floor plan? Read it', { rank: 'link' }), hint('This would read a PDF, picture or photo of your floor plan'))}</div>`,
);

// ───────── Creators ─────────
const CREATORS = [
  ['@kainmnl', '48,200 followers · food', 'Not asked', 'q'],
  ['@weddingsbyria', '21,500 followers · weddings', 'Awaiting response', 'warn'],
  ['@thedebutdiaries', '12,900 followers · debuts', 'Not asked', 'q'],
];
const creatorsPanel = sheet(
  'creators',
  'Creators',
  `<div class="q">Offer a discount to a creator for a credited feature in their story. Free to send; it expires if they don’t reply within 14 days. Discounts settle off-platform: Setnayan never touches the money.</div>
<div class="lab">Reach bar</div>
<div class="rowf">${flexIn(K.input({ id: `${P}reach`, type: 'number', value: '10000', placeholder: 'Minimum followers' }))}${a(btn('Set reach bar'), hint('Reach bar set'))}</div>
<div class="lab">Send a discount offer</div>
${K.input({ id: `${P}rate-own`, label: 'Creator rate (their own booking)', value: '15% off any buffet' })}
${K.input({ id: `${P}rate-aud`, label: 'Audience rate (your viewers) · optional', placeholder: 'Shown where their story credits you' })}
<div class="lab">Eligible creators</div>
${K.search(`${P}creators`, 'Search creators')}
${K.list(
  `${P}creators`,
  CREATORS.map(([n, s, word, tone], i) => K.item(`<div class="row"><div class="t"><b>${n}</b><span>${s}</span><div>${a(st(word, tone), `id="${P}cr-${i}"`)}</div></div>${a(btn('Send offer', { icon: 'send' }), K.set(`${P}cr-${i}`, 'Awaiting response', 'warn'), hint('Offer sent. It expires if they don’t reply within 14 days.'))}</div>`)),
  { emptyWord: 'No creator matches that.' },
)}
<div class="lab">Your offers</div>
${rows(row({ t: '@weddingsbyria', s: 'Creator rate: 15% off any buffet', e: st('Awaiting response', 'warn') }), row({ t: '@lakwatserangbride', s: 'Fulfilled · chapter linked', e: st('Accepted', 'ok') }))}`,
);

// ───────── Partnerships ─────────
const partnersPanel = sheet(
  'partners',
  'Partnerships',
  `<div class="lab">Requests · ${K.count(`${P}partner-req`)}</div>
${K.list(
  `${P}partner-req`,
  [K.item(`<div class="row" style="align-items:flex-start"><div class="t"><b>Hardin Florals</b><span>Florist · wants to be partners</span><div class="rowf" style="padding-top:8px">${a(btn('Accept', { icon: 'check' }), K.remove('Partnership accepted. You trust each other once you have served an event together.'))}${a(btn('Decline'), K.remove('Request declined.'))}</div></div></div>`)],
  { emptyWord: 'No pending requests.' },
)}
<div class="lab">Trusted partners · ${K.count(`${P}partners`)}</div>
${K.list(
  `${P}partners`,
  [
    ['Studio Uno', 'Photo &amp; Video · served 3 events together', 'Trusted', 'ok'],
    ['Tinig Strings', 'Music · waiting for your first event together', 'Partners', 'q'],
  ].map(([n, s, word, tone]) => K.item(row({ t: n, s, e: `<span class="rowf">${st(word, tone)}${a(ib('x'), K.remove('Removed from both shop pages.'), label(`Remove ${n}`))}</span>` }))),
  { emptyWord: 'No partners yet.' },
)}
<div class="card rows">${K.sw({ label: 'Show on your Trusted partners', sub: 'On your page, under Who trusts you', on: true })}</div>
<div><div class="lab">Propose a partnership</div><div class="q">They decide whether to accept. Nothing goes public until they do.</div></div>
${K.list(`${P}partner-sent`, [], { emptyWord: 'No requests sent.' })}
${K.tpl(`${P}partner-tpl`, K.item(row({ t: '{{v}}', s: 'Request sent · waiting for them to accept', e: a(btn('Withdraw'), K.remove('Request withdrawn.')) })))}
${K.input({ id: `${P}partner-in`, label: 'Search Setnayan shops', placeholder: 'Type a shop’s name' })}
<div class="card rows"><div class="frow"><div class="l">What kind of partnership?</div>${K.select({ id: `${P}partner-kind`, options: ['General', 'Included in a package', 'Discounted together', 'Accredited'] })}</div></div>`,
  a(btn('Send request', { icon: 'send', rank: 'main', cls: 'cta' }), K.add(`${P}partner-sent`, `${P}partner-in`, `${P}partner-tpl`), 'data-at="end"', hint('Request sent. They will see it in their partnerships inbox.')),
);

// ───────── Recommend ─────────
const ADDONS = [
  ['Papic', 'Guests’ phones become cameras; your buffet is in their photos', true],
  ['Live Watch Cast', 'Family far away follows the day', false],
  ['Save the Date', 'A film that opens their Event Hub', false],
];
const recommendPanel = sheet(
  'recommend',
  'Recommend',
  `<div class="q">Add-ons we’d pair with what you do. Switch on the ones you want to stand behind.</div>
<div class="card rows">${ADDONS.map(([t, s, on]) => K.sw({ label: t, sub: s, on })).join('')}</div>
<div class="lab">Suggest to a couple</div>
<div class="card rows"><div class="frow"><div class="l">Add-on</div>${K.select({ id: `${P}rec-what`, options: ADDONS.map((x) => x[0]) })}</div>
<div class="frow"><div class="l">Couple</div>${K.select({ id: `${P}rec-who`, options: S.clients.filter((c) => c.s === 'Booked').map((c) => c.n.replace('&amp;', '&')) })}</div></div>
${K.input({ id: `${P}rec-note`, placeholder: 'Add a short note for the couple (optional)' })}
<div>${a(btn('Suggest', { icon: 'send', rank: 'main' }), hint('Suggested. The couple will see it in their event.'))}</div>
<div class="lab">Suggest a service we should recommend here</div>
${K.input({ id: `${P}rec-idea`, placeholder: 'Why would this pair well with your work? (optional)' })}
<div>${a(btn('Send suggestion'), hint('Thanks. We’ll review your note and get back to you.'))}</div>`,
);

// ───────── Theft Watch ─────────
const theftPanel = sheet(
  'theft',
  'Theft Watch',
  `<div><div class="h3">Reposts flagged · ${K.count(`${P}theft`)}</div><div class="q">We fingerprint every photo you upload and scan the marketplace for copies. Our team reviews each match.</div></div>
${K.list(
  `${P}theft`,
  [
    ['Portfolio photo', 'Flagged Nov 30, 2026', 'Under review', 'warn'],
    ['Service card photo', 'Flagged Oct 12, 2026', 'Cleared · no theft', 'ok'],
  ].map(([t, s, word, tone]) => K.item(row({ t, s, lead: thumbPh(), e: st(word, tone) }))),
  { emptyWord: 'No reposts flagged. Your work is clean. We’ll keep watching.' },
)}
<div class="q">Only you and our review team can see these flags. We never name another supplier on an unconfirmed match.</div>`,
);

// ───────── Repertoire (music acts) ─────────
const song = (t, s) => K.item(row({ t, s, e: `<span class="rowf">${a(btn('Video'), hint('This would ask for a link to a video of you playing it'))}${a(ib('x'), K.remove(`${t} removed`), label(`Remove ${t}`))}</span>` }));
const repertoirePanel = sheet(
  'repertoire',
  'Repertoire',
  `<div class="q">For music acts: bands, singers, orchestras, choirs and DJs. When a couple’s chosen songs overlap your set list, you rank as a better match for their event.</div>
<div class="lab">Your set list · ${K.count(`${P}songs`)}</div>
${K.search(`${P}songs`, 'Search your set list')}
${K.list(`${P}songs`, [song('Ikaw', 'Yeng Constantino'), song('Can’t Help Falling in Love', 'Elvis Presley'), song('Tadhana', 'Up Dharma Down')], { emptyWord: 'No songs match. Add it below.' })}
${K.tpl(`${P}song-tpl`, K.item(row({ t: '{{v}}', s: 'Your own · not in the library', e: a(ib('x'), K.remove('Song removed'), label('Remove this song')) })))}
<div class="lab">Not listed? Add your own</div>
<div class="rowf">${flexIn(K.input({ id: `${P}song-in`, placeholder: 'Song title', enter: `${P}song-go` }))}${a(btn('Add to my set list', { icon: 'plus', rank: 'main' }), `id="${P}song-go"`, K.add(`${P}songs`, `${P}song-in`, `${P}song-tpl`), 'data-at="end"')}</div>
<div class="lab">Song bank</div>
<div class="card pad col-g"><div class="q">The songs you play, each with a video, on your shop page: couples comparing bands see what you can do.</div><div>${has('Plus') ? a(btn(`Buy ${K.price()}`), hint('This would open checkout')) : lockBtn('Plus')}</div></div>`,
);

// ───────── Your segments, and Questions for the couple ─────────
const seg = (t, s) => K.item(row({ t, s, e: a(btn('Stop offering'), K.remove('Stopped offering. Kept, not deleted.')) }));
const ask = (t, s) => K.item(row({ t, s, e: a(btn('Stop asking'), K.remove('Stopped asking. Kept, not deleted.')) }));
const activitiesPanel = sheet(
  'activities',
  'Your segments',
  `<div class="q">Write your programme once, and every couple after picks from it. It stays yours.</div>
<div class="lab">Your menu · ${K.count(`${P}segs`)}</div>
${K.list(`${P}segs`, [seg('Grazing table opens', '20 min · Cocktail hour'), seg('Lechon carving', '10 min · Reception'), seg('Dessert table opens', '15 min · Reception')], { emptyWord: 'Nothing here yet. A couple can only pick from what you have written down.' })}
${K.tpl(`${P}seg-tpl`, K.item(row({ t: '{{v}}', s: 'Added just now', e: a(btn('Stop offering'), K.remove('Stopped offering. Kept, not deleted.')) })))}
<div class="lab">Add a segment</div>
${K.input({ id: `${P}seg-in`, label: 'Segment name', placeholder: 'What happens, in your words' })}
<div class="card rows"><div class="frow"><div class="l">How long it takes (min)</div>${a(K.input({ id: `${P}seg-min`, type: 'number', value: '15' }), 'style="width:92px"')}</div>
<div class="frow"><div class="l">Where in the day</div>${K.select({ id: `${P}seg-where`, options: ['Cocktail hour', 'Reception', 'Ceremony', 'After-party'] })}</div></div>
<div>${a(btn('Add segment', { icon: 'plus', rank: 'main' }), K.add(`${P}segs`, `${P}seg-in`, `${P}seg-tpl`), 'data-at="end"', hint('Segment added'))}</div>
<div class="lab">Questions for the couple · ${K.count(`${P}asks`)}</div>
${K.list(`${P}asks`, [ask('Any guests with food allergies?', 'Hint: nuts, shellfish, halal'), ask('Who is our contact on the day?', 'Hint: a name and a mobile number')], { emptyWord: 'You are not asking anything yet.' })}
${K.tpl(`${P}ask-tpl`, K.item(row({ t: '{{v}}', s: 'Yours', e: a(btn('Stop asking'), K.remove('Stopped asking. Kept, not deleted.')) })))}
<div class="rowf">${flexIn(K.input({ id: `${P}ask-in`, placeholder: 'Write your own question', enter: `${P}ask-go` }))}${a(btn('Add question', { icon: 'plus' }), `id="${P}ask-go"`, K.add(`${P}asks`, `${P}ask-in`, `${P}ask-tpl`), 'data-at="end"')}</div>`,
);

// ───────── Lines you say ─────────
const SEGS = ['Not tied to a segment', 'Grazing table opens', 'Lechon carving', 'Dessert table opens'];
const line = (t, tied, i) =>
  K.item(`<div class="row" style="align-items:flex-start"><div class="t"><b style="white-space:normal">${t}</b><div class="rowf" style="padding-top:6px"><span class="q">Tied to</span>${K.select({ id: `${P}line-${i}`, options: SEGS, on: tied })}</div></div>${a(ib('x'), K.remove('Line removed'), label('Remove this line'))}</div>`);
const linesPanel = sheet(
  'lines',
  'Lines you say',
  `<div class="q">Every line you write on an event lands here, names blanked. The next event opens already written. Only you see it.</div>
<div class="lab">My lines · ${K.count(`${P}lines`)}</div>
${K.list(`${P}lines`, [line('“Dinner is served. Table ___, please follow our crew to the buffet.”', SEGS[0], 0), line('“The grazing table is open while ___ and ___ take their photos.”', SEGS[1], 1)], { emptyWord: 'Nothing here yet. Write your lines on your next event and they land here on their own.' })}
<div><div class="lab">Notes to yourself · ${K.count(`${P}notes`)}</div><div class="q">Written on private moments, so they are kept for you but never reused on another event.</div></div>
${K.list(`${P}notes`, [K.item(row({ t: 'Kare-kare goes out last: keep it hot', s: 'Never reused', e: a(ib('x'), K.remove('Note removed'), label('Remove this note')) }))], { emptyWord: 'No notes.' })}`,
);

export const panels = [
  planPanel,
  publicPanel,
  businessPanel,
  trackPanel,
  promotePanel,
  qrsPanel,
  qrPanel,
  printsPanel,
  giftsPanel,
  storePanel,
  shelfWidgets,
  shelfTemplates,
  shelfGraphs,
  itemProduction,
  itemPapic,
  itemCake,
  badgesPanel,
  settingsPanel,
  detailsPanel,
  dName,
  dWhat,
  dWhere,
  dContact,
  dAbout,
  dWrong,
  deepPanel,
  pagePanel,
  teamPanel,
  papersPanel,
  payPanel,
  payAddPanel,
  notifyPanel,
  morePanel,
  helpPanel,
  spacesPanel,
  creatorsPanel,
  partnersPanel,
  recommendPanel,
  theftPanel,
  repertoirePanel,
  activitiesPanel,
  linesPanel,
];
