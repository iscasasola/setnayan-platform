// The host's Suppliers tab and the top-bar Chat, as a working prototype (drawings only).
// Copies: specs corpus prototypes/suppliers_simplest_2026-12-02/index.html (approved 3 Dec: ONE page, Find | My list; a booking
// is made only in chat, at "Lock this deal", then the reservation fee) and prototypes/unichat_live_v3_2026-11-20.html (one chat,
// the + tray, quotes as cards). Shipped pages read: apps/web/app/dashboard/[eventId]/vendors (+ categories, [vendorId]/workspace,
// [vendorId]/review, packages/[bookingId]), manpower, contracts/[contractId], disputes, messages, studio/playlist, proposals/[publicId].
import * as K from './kit.mjs';
const { a, btn, ib, st, row, rows, ic, esc } = K;

const S = K.SAMPLE;
const E = esc;
const DAY = S.dateShort; // Dec 12
const DATE = S.date.replace(/^\w+, /, ''); // Dec 12, 2026
const TAB = 'Suppliers';
const SP = '<span class="sp"></span>';
const col = (...x) => `<div class="col-g">${x.flat().join('')}</div>`;
const lab = (t) => `<span class="lab">${t}</span>`;
const q = (t) => `<p class="q">${t}</p>`;
const kv = (k, v) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`;
const card = (...x) => `<div class="card pad">${x.flat().join('')}</div>`;
const line = (...x) => `<div class="rowf" style="flex-wrap:wrap">${x.join('')}</div>`;
const ticks = (items) => `<div class="card pad col-g">${items.map((t) => `<div class="rowf">${ic('check', 16)}<span>${E(t)}</span></div>`).join('')}</div>`;
const tail = (rowHtml, extra) => rowHtml.replace(/<\/div>$/, `${extra}</div>`);
const av = (n) => `<span class="av">${n.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase()}</span>`;
const noFiles = K.toast('This prototype has no camera or files. In the app, your phone’s picker opens here.');
const bin = (word) => a(ib('trash-2'), K.remove(word), 'aria-label="Remove"');

// ───────── sample shops (the five in K.SAMPLE, plus plain extras for Find) ─────────
const sup = (name) => S.suppliers.find((s) => s.n === name);
const HARDIN = sup('Hardin Florals');
const FEE = HARDIN.quote / 2; // the reservation fee of the quote: half to book, the rest before the day
const QUOTE_LINES = [['Ceremony aisle and arch', 38000], ['Reception centrepieces', 24000], ['Bouquets and entourage flowers', 6000]];

const SHOPS = [
  { k: 'hardin', n: 'Hardin Florals', cat: 'Florist', rate: '4.8', rev: 19, city: 'Quezon City', svc: 'Ceremony and reception flowers', inc: ['Aisle and arch flowers', 'Centrepieces for every table', 'Bouquets and boutonnieres'], say: ['The arch looked just like our peg.', 'Mika, Sep 2026'], state: 'quote' },
  { k: 'lente', n: 'Lente Co.', cat: 'Photo & Video', rate: '4.7', rev: 12, city: 'Pasig', svc: 'Full-day wedding coverage', inc: ['2 photographers · 10 hours', '400+ edited photos in 6 weeks', 'An online gallery'], say: ['Calm all day, and the photos came early.', 'Carla, Oct 2026'], state: 'listed' },
  { k: 'tugtog', n: 'Tugtog Band', cat: 'Live Band & Singers', rate: '4.9', rev: 27, city: 'Marikina', svc: 'Reception band · 3 sets', inc: ['A 5-piece band', '3 sets of 45 minutes', 'Their own instruments'], say: ['Everyone was on the dance floor.', 'Jo, Aug 2026'] },
  { k: 'kusina', n: 'Kusina ni Ate', cat: 'Catering', rate: '4.6', rev: 41, city: 'Quezon City', svc: 'Filipino buffet', inc: ['A buffet with 5 mains', 'Waiters and setup', 'A tasting for 4'], say: ['The kare-kare was gone in minutes.', 'Liza, Jul 2026'] },
  { k: 'bulaklak', n: 'Bulaklak & Co.', cat: 'Florist', rate: '4.9', rev: 33, city: 'Makati', svc: 'Garden-style florals', inc: ['Ceremony and reception flowers', 'A flower wall', 'Setup and pack-up'], say: ['Fresh, full and on time.', 'Ana, Oct 2026'] },
  { k: 'sampaguita', n: 'Sampaguita Studio', cat: 'Florist', rate: '4.7', rev: 11, city: 'Pasig', svc: 'Minimal florals', inc: ['Centrepieces', 'A bridal bouquet', 'Aisle markers'], say: ['Simple and exactly what we asked for.', 'Trina, Sep 2026'] },
  { k: 'habi', n: 'Habi Photo Co.', cat: 'Photo & Video', rate: '4.9', rev: 38, city: 'Quezon City', svc: 'Photo and film team', inc: ['2 photographers · 1 videographer', '10 hours', 'A printed album'], say: ['They caught every lola crying.', 'Paula, Nov 2026'] },
  { k: 'ganda', n: 'Ganda Hair & Make-up', cat: 'Hair & Make-up (HMUA)', rate: '4.8', rev: 22, city: 'Quezon City', svc: 'Bridal hair and make-up', inc: ['The bride, with one retouch', 'A trial session', 'Stays until the reception'], say: ['My make-up lasted through the tears.', 'Bea, Oct 2026'] },
  { k: 'ilaw', n: 'Ilaw Lights & Sounds', cat: 'Lights & Sounds', rate: '4.6', rev: 15, city: 'Mandaluyong', svc: 'Lights and sound for the reception', inc: ['A sound system for the hall', 'Stage and dance floor lights', 'A technician all night'], say: ['Clear speeches, no feedback.', 'Rico, Sep 2026'] },
  { k: 'matamis', n: 'Matamis Cakes', cat: 'Cakes & Desserts', rate: '4.8', rev: 17, city: 'San Juan', svc: 'Three-tier wedding cake', inc: ['A three-tier cake', 'A cake tasting', 'Delivery and setup'], say: ['Pretty, and not too sweet.', 'Dana, Aug 2026'] },
];
const ALL = 'All categories';
// The 8 display folders of the approved drawing, with everyday words the search knows.
const CATS = [
  { c: 'Catering', folder: 'Food & drinks', words: 'food, handaan, lechon', booked: true },
  { c: 'Cakes & Desserts', folder: 'Food & drinks', words: 'cake, sweets, matamis' },
  { c: 'Photo & Video', folder: 'Photo & video', words: 'pictures, film, litrato', booked: true },
  { c: 'Hair & Make-up (HMUA)', folder: 'Your look', words: 'make-up, MUA, ayos' },
  { c: 'Florist', folder: 'Styling & flowers', words: 'flowers, bulaklak' },
  { c: 'Live Band & Singers', folder: 'Program & people', words: 'band, kanta, music' },
  { c: 'Lights & Sounds', folder: 'Program & people', words: 'lights, sound, ilaw' },
];
const ckey = (c) => (c === ALL ? 'all' : c.toLowerCase().replace(/[^a-z]+/g, '-').replace(/-$/, ''));
const flist = (c) => `h-sup-f-${ckey(c)}`;
const setCat = (c) => `data-pills="h-sup-cat" data-pill="${E(c)}"`;
const grp = (s) => `h-sup-c-${s.k}`; // the steps of one shop: not in list → in your list → asked

// ───────── Find: one service card in the grid ─────────
const cardState = (s) => {
  if (s.state === 'quote') return st('In your list', 'ok');
  if (s.state === 'listed') return K.step(grp(s), 1, st('In your list', 'ok')) + K.step(grp(s), 2, st('Asked · waiting', 'warn'));
  return K.step(grp(s), 1, a(btn('Add to list', { icon: 'plus' }), 'style="width:100%"', K.add('h-sup-mine', `h-sup-src-${s.k}`, `h-sup-tpl-${s.k}`), K.next(grp(s), 2), K.toast(`${s.n} added to ${s.cat}`)))
    + K.step(grp(s), 2, st('In your list', 'ok')) + K.step(grp(s), 3, st('Asked · waiting', 'warn'));
};
const findCard = (s) => K.item(`<div class="card" style="display:flex;flex-direction:column;overflow:hidden;min-width:0">${
  a(`<div style="display:flex;flex-direction:column"><div class="ph" style="height:84px;border-radius:0"><span class="pl">Free ${DAY}</span></div><div style="display:flex;flex-direction:column;gap:2px;padding:8px 10px 0;min-width:0">${lab(E(s.cat))}<b>${E(s.n)}</b><span class="q rowf" style="gap:4px">${ic('star', 13)}${s.rate} · ${s.rev} · ${E(s.city)}</span><span class="q">from ${K.price()}</span></div></div>`, K.open(`h-sup-card-${s.k}`))
}<div style="padding:8px 10px 10px;margin-top:auto">${cardState(s)}</div></div>`);

const stillNeed = `<div class="col-g" style="gap:6px">${lab('Still need')}<div class="chips">${CATS.filter((c) => !c.booked).map((c) => `<span class="chip" ${setCat(c.c)} style="gap:6px">${E(c.c)}<b>${K.count(flist(c.c))}</b></span>`).join('')}</div></div>`;
const inspiration = `<div class="col-g" style="gap:6px">${line(lab('Your florist inspiration'), SP, a(btn('See all', { rank: 'link' }), K.go('host:Hub')))}<div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px">${[1, 2, 3, 4].map(() => '<div class="ph photo" style="height:64px"></div>').join('')}</div></div>`;
const catView = (c) => {
  const shops = c === ALL ? SHOPS : SHOPS.filter((s) => s.cat === c);
  return K.view('h-sup-cat', c, col(
    K.search(flist(c), c === ALL ? 'Search suppliers or a name' : `Search in ${c}`),
    line(a(`<span class="sel">${E(c)}${ic('chevron-down', 16)}</span>`, K.open('h-sup-categories')), SP, `<span class="q">${K.count(flist(c))} found · free on ${DAY} first</span>`),
    c === ALL ? stillNeed : '',
    c === 'Florist' ? inspiration : '',
    `<div data-list="${flist(c)}" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px">${shops.map(findCard).join('')}<p class="q pempty" data-empty="${flist(c)}" style="grid-column:1/-1" hidden>No supplier matches that. Try another word, or add your own below.</p></div>`,
    rows(a(row({ t: 'Add your own', s: 'A supplier you already know', lead: ic('plus'), chev: true }), K.open('h-sup-addown'))),
  ), c === ALL);
};
// What "Add to list" drops into My list, one hidden source and one row template per shop.
const newShops = SHOPS.filter((s) => !s.state);
const listRow = (s, name) => K.item(tail(a(row({ t: name, s: `${E(s.cat)} · ${a(st('In your list', 'q'), `id="h-sup-st-${s.k}"`)}` }), K.open(`h-sup-card-${s.k}`)), bin('Taken off your list')), { s: 'listed' });
const sources = `<div hidden>${newShops.map((s) => K.input({ id: `h-sup-src-${s.k}`, value: s.n })).join('')}</div>${newShops.map((s) => K.tpl(`h-sup-tpl-${s.k}`, listRow(s, '{{v}}'))).join('')}`;
const findView = col(...[ALL, ...CATS.map((c) => c.c)].map(catView), sources);

// ───────── My list ─────────
const BOOKED = [
  { k: 'lira', ...sup('Lira Catering'), cat: 'Catering', phone: '0917 555 0142', pkg: 'Wedding buffet · 5 mains', inc: ['A buffet with 5 mains', 'Waiters and a head waiter', 'Tables, chairs and linens', 'A drinks station'], not: ['Lechon'], extras: 'Mobile bar · Live pasta station', choices: ['Beef caldereta', 'Chicken inasal', 'Pancit canton'],
    lines: [['Wedding buffet · 5 mains', 250000], ['Waiters and setup', 30000]], plan: [['First payment · reservation fee', 140000, 'Paid Oct 2', 'paid'], ['Second payment', 45000, 'Due Dec 9', 'due'], ['Final balance', 95000, 'Due Dec 11', 'open']],
    sched: [['Dec 12 · 12:00 PM', 'Ingress and kitchen setup'], ['Dec 12 · 5:00 PM', 'Reception service'], ['Dec 12 · 10:00 PM', 'Pack-up']], files: [['Menu-final.pdf', 'From the chat · Nov 30']], contract: 'Catering services agreement', crew: 12 },
  { k: 'studio', ...sup('Studio Uno'), cat: 'Photo & Video', phone: '0918 555 0177', pkg: 'Full-day photo and video', inc: ['2 photographers · 1 videographer', '10 hours on the day', '400+ edited photos', 'A same-day edit video'], not: ['Drone shots'], extras: 'Printed album · Drone shots', choices: ['Same-day edit video'],
    lines: [['Full-day photo and video', 100000], ['Same-day edit video', 20000]], plan: [['First payment · reservation fee', 60000, 'Paid Sep 20', 'paid'], ['Final balance', 60000, 'Due Dec 11', 'due']],
    sched: [['Dec 12 · 1:00 PM', 'Preparations coverage'], ['Dec 12 · 3:00 PM', 'Ceremony'], ['Dec 12 · 4:30 PM', 'Photos']], files: [['Shot-list.pdf', 'From the chat · Nov 22']], contract: 'Photo and video contract', crew: 4, handover: true },
  { k: 'tinig', ...sup('Tinig Strings'), cat: 'Music', phone: '0919 555 0125', pkg: 'String quartet · 2 sets', inc: ['4 players', 'Ceremony music', 'Cocktail hour music', 'Their own sound system'], not: [], extras: 'A third set for dinner', choices: ['First dance: At Last'],
    lines: [['String quartet · 2 sets', 48000]], plan: [['Full payment', 48000, 'Paid Nov 15', 'paid']],
    sched: [['Dec 12 · 2:30 PM', 'Guests arrive: quartet plays'], ['Dec 12 · 3:00 PM', 'Ceremony']], files: [], contract: 'Performance agreement', crew: 4 },
];
const HARD = { k: 'hardin', ...HARDIN, cat: 'Florist', phone: '0916 555 0163', inc: SHOPS[0].inc, lines: QUOTE_LINES, plan: [['Reservation fee', FEE, 'To book', 'open'], ['Final balance', HARDIN.quote - FEE, 'By Dec 11', 'open']], sched: [], files: [] };
const threadOf = (k) => (k === 'hardin' ? 'h-chat-thread' : `h-sup-chat-${k}`);
const due = (b) => b.plan.find((p) => p[3] === 'due');

const bookedRow = (b) => {
  const d = b.k === 'lira' ? due(b) : null;
  return K.item(a(row({ t: E(b.n), s: `${E(b.cat)} · ${st('Booked', 'ok')}`, eb: K.peso(b.agreed), e: d ? `${K.peso(d[1])} due ${d[2].replace('Due ', '')}` : b.paid === b.agreed ? 'paid in full' : `paid ${K.peso(b.paid)}`, chev: true }), K.open(`h-sup-workspace-${b.k}`)), { s: 'booked' });
};
const myView = `<div data-list="h-sup-all" class="col-g">
${line(lab(`Choosing · ${K.count('h-sup-mine')}`), SP, `<span class="q">Press a supplier for what is next</span>`)}
${K.list('h-sup-mine', [
    K.item(tail(a(row({ t: 'Hardin Florals', s: `Florist · ${a(st('Quote in', 'ok'), 'id="h-sup-st-hardin"')}`, eb: K.peso(HARDIN.quote), e: 'until Dec 10' }), K.open('h-chat-thread')), bin('Taken off your list')), { s: 'quote' }),
    K.item(tail(a(row({ t: 'Lente Co.', s: `Photo &amp; Video · ${a(st('In your list', 'q'), 'id="h-sup-st-lente"')}` }), K.open('h-sup-card-lente')), bin('Taken off your list')), { s: 'listed' }),
  ], { emptyWord: 'Nobody is waiting here. Add the service cards you like from Find, then ask them for a quote.' })}
${lab(`Booked · ${K.count('h-sup-booked')}`)}
${K.list('h-sup-booked', [`<div data-list="h-sup-due">${bookedRow(BOOKED[0])}</div>`, bookedRow(BOOKED[1]), bookedRow(BOOKED[2])])}
${q('A booking is made in one place only: <b>Lock this deal</b> in the chat, then the reservation fee.')}
${rows(
    a(row({ t: 'Manpower', s: 'Day-of crew, paid direct', lead: ic('hard-hat'), chev: true }), K.open('h-sup-manpower')),
    a(row({ t: 'Disputes', s: 'Report a problem with a supplier or the day', lead: ic('flag'), chev: true }), K.open('h-sup-disputes')),
  )}
</div>`;

export const tab = {
  name: TAB,
  title: 'Suppliers',
  sub: `${DATE} · ${S.city} · <b>${K.count('h-sup-mine', 'quote')} quote in</b> · <b>${K.count('h-sup-due')} to pay</b>`,
  pin: `${K.pills('h-sup-v', ['Find', 'My list'])}<span class="q">${K.count('h-sup-all')} in your list</span>${SP}${a(ib('settings'), K.open('h-sup-more'), 'aria-label="More in Suppliers"')}`,
  body: K.view('h-sup-v', 'Find', findView, true) + K.view('h-sup-v', 'My list', myView),
};

// ───────── the full service card (the shipped grown card), one per shop in Find ─────────
const askToast = (s) => K.toast(`Asked ${s.n} for a quote. Their answer lands in Chat.`);
const asked = (s) => col(st('Asked · waiting for their quote', 'warn'), q(`${E(s.n)} answers in Chat. Nothing is booked until you lock a deal there.`));
const cardFooter = (s) => {
  const g = grp(s); const setAsked = K.set(`h-sup-st-${s.k}`, 'Asked · waiting', 'warn');
  if (s.state === 'quote') return a(btn('See the quote in chat', { icon: 'message-circle', rank: 'main', cls: 'cta' }), K.open('h-chat-thread'));
  if (s.state === 'listed') return K.step(g, 1, a(btn('Ask for a quote', { icon: 'send', rank: 'main', cls: 'cta' }), K.next(g, 2), setAsked, askToast(s))) + K.step(g, 2, asked(s));
  const add = K.add('h-sup-mine', `h-sup-src-${s.k}`, `h-sup-tpl-${s.k}`);
  return K.step(g, 1, col(a(btn('Ask for a quote', { icon: 'send', rank: 'main', cls: 'cta' }), add, K.next(g, 3), setAsked, askToast(s)), a(btn('Add to list', { icon: 'plus', cls: 'cta' }), add, K.next(g, 2), K.toast(`${s.n} added to ${s.cat}`))))
    + K.step(g, 2, a(btn('Ask for a quote', { icon: 'send', rank: 'main', cls: 'cta' }), K.next(g, 3), setAsked, askToast(s)))
    + K.step(g, 3, asked(s));
};
const cardStateBox = (s) => {
  if (s.state === 'quote') return card(kv('In your list', st('Quote in', 'ok')), kv('Their quote', K.peso(HARDIN.quote)), kv('Good until', 'Dec 10'));
  if (s.state === 'listed') return card(kv('In your list', K.step(grp(s), 1, st('Not asked yet', 'q')) + K.step(grp(s), 2, st('Asked · waiting', 'warn'))));
  return K.step(grp(s), 2, card(kv('In your list', st('Not asked yet', 'q')))) + K.step(grp(s), 3, card(kv('In your list', st('Asked · waiting', 'warn'))));
};
const servicePanel = (s) => ({
  id: `h-sup-card-${s.k}`, kind: 'sheet', tab: TAB, title: E(s.svc),
  body: col(
    `<div class="ph photo" style="height:132px"><span class="pl">Photos</span></div>`,
    `<div>${lab(E(s.cat))}<div class="h3 rowf">${E(s.n)}<span class="q rowf" style="gap:4px">${ic('badge-check', 14)}Verified</span></div><div class="q rowf" style="gap:4px">${ic('star', 13)}${s.rate} · ${s.rev} reviews · ${E(s.city)}</div></div>`,
    card(kv('From', K.price()), kv(`On ${DAY}`, st('Free', 'ok'))),
    cardStateBox(s),
    lab('Included'), ticks(s.inc),
    lab('Reviews'), q(`“${E(s.say[0])}” · ${E(s.say[1])}`),
  ),
  footer: cardFooter(s),
});

// ───────── Categories (the sheet behind "All categories") ─────────
const catRow = (c) => K.item(a(row({ t: E(c.c), s: `${E(c.folder)} · ${E(c.words)}`, e: c.booked ? st('Booked', 'ok') : K.count(flist(c.c)), chev: true }), setCat(c.c), K.close()));
const categories = {
  id: 'h-sup-categories', kind: 'sheet', tab: TAB, title: 'Categories',
  body: col(
    q('Pick one to narrow Find.'),
    K.search('h-sup-cats', 'Search: flowers, food, kanta'),
    K.list('h-sup-cats', [K.item(a(row({ t: ALL, s: 'Everyone who can serve your date and place', e: K.count(flist(ALL)), chev: true }), setCat(ALL), K.close())), ...CATS.map(catRow)], { emptyWord: 'No category matches that word.' }),
    q('Showing what fits a church wedding.'),
  ),
};

// ───────── Add your own (the shipped walk) ─────────
const addOwn = {
  id: 'h-sup-addown', kind: 'sheet', tab: TAB, title: 'Add your own supplier',
  body: col(
    q('Not on Setnayan yet.'),
    K.input({ id: 'h-sup-own-name', label: 'Name', placeholder: 'Rosas ni Lola', required: true }),
    line(lab('Category'), SP, K.select({ id: 'h-sup-own-cat', options: CATS.map((c) => c.c), on: 'Florist' })),
    K.input({ id: 'h-sup-own-reach', label: 'Phone or email (optional)', placeholder: 'So you can reach them' }),
    K.input({ id: 'h-sup-own-price', label: 'Price you agreed (₱, optional)', placeholder: 'If you have one', type: 'number' }),
    card(`<b>Then: a link and QR for them</b>`, q('They can claim their card on Setnayan and chat with you.')),
    K.tpl('h-sup-tpl-own', K.item(tail(row({ t: '{{v}}', s: `Added by you · ${st('Not on Setnayan yet', 'q')}` }), bin('Taken off your list')), { s: 'own' })),
  ),
  footer: a(btn('Add to list', { icon: 'plus', rank: 'main', cls: 'cta' }), K.add('h-sup-mine', 'h-sup-own-name', 'h-sup-tpl-own'), K.toast('Added to My list', { then: 'close' })),
};

const more = {
  id: 'h-sup-more', kind: 'sheet', tab: TAB, title: 'More in Suppliers',
  body: rows(
    a(row({ t: 'Manpower', s: 'Day-of crew, paid direct', lead: ic('hard-hat'), chev: true }), K.open('h-sup-manpower')),
    a(row({ t: 'Disputes', s: 'Report a problem with a supplier or the day', lead: ic('flag'), chev: true }), K.open('h-sup-disputes')),
    a(row({ t: 'Add your own supplier', s: 'A supplier you already know', lead: ic('plus'), chev: true }), K.open('h-sup-addown')),
  ),
};

// ───────── Workspace (the picked supplier): Details · Book & Budget · Schedule · Files · Report; Chat is the main button ─────────
const WS_TABS = ['Details', 'Book & Budget', 'Schedule', 'Files', 'Report'];
const who = (you, them, name) => `<p class="q rowf" style="gap:6px;flex-wrap:wrap">${ic('users', 14)}<span>You · <b>${you}</b></span><span>${E(name)} · <b>${them}</b></span></p>`;
const planRow = (b, p, i) => row({ t: p[0], s: p[2], eb: K.peso(p[1]), e: a(st(p[3] === 'paid' ? 'Confirmed by supplier' : p[3] === 'due' ? 'To pay' : 'Later', p[3] === 'paid' ? 'ok' : p[3] === 'due' ? 'acc' : 'q'), `id="h-sup-plan-${b.k}-${i}"`) });
const notes = (b) => col(
  lab('Your notes'),
  K.list(`h-sup-notes-${b.k}`, [K.item(tail(row({ t: b.booked === false ? 'Ask if the arch can be reused at the reception' : 'Confirm the call time two days before', s: 'Only you see this' }), bin('Note removed')))], { emptyWord: 'No notes yet.' }),
  K.tpl(`h-sup-note-tpl-${b.k}`, K.item(tail(row({ t: '{{v}}', s: 'Only you see this' }), bin('Note removed')))),
  K.input({ id: `h-sup-note-${b.k}`, placeholder: 'Add a note', enter: `h-sup-note-add-${b.k}` }),
  line(a(btn('Add note', { icon: 'plus' }), `id="h-sup-note-add-${b.k}"`, K.add(`h-sup-notes-${b.k}`, `h-sup-note-${b.k}`, `h-sup-note-tpl-${b.k}`))),
);
const handover = (b) => K.step('h-sup-ho', 1, card(`<b>Did you get everything from ${E(b.n)}?</b>`, q('Prenup shoot · 86 photos · sent Nov 20'),
  line(a(btn('Yes, I got everything', { icon: 'check' }), K.next('h-sup-ho', 2), K.toast('Receipt confirmed')), a(btn('Something’s missing', { rank: 'link' }), K.next('h-sup-ho', 3))),
  q('If you don’t respond, this auto-confirms after 7 days so your review can still go up.')))
  + K.step('h-sup-ho', 2, card(line(`<b>How was ${E(b.n)}?</b>`, SP, a(st('Not reviewed yet', 'q'), 'id="h-sup-review-state"')), q('Your service is complete. Leave a public review to help other couples decide.'), line(a(btn('Leave a review', { icon: 'star' }), K.open('h-sup-review')))))
  + K.step('h-sup-ho', 3, card(`<b>You reported a problem</b>`, q(`We’ve noted that something was missing from ${E(b.n)}.`), line(a(btn('Open Disputes', { icon: 'flag' }), K.open('h-sup-disputes')))));

const workspace = (b) => {
  const isBooked = b.s === 'Booked'; const v = `h-sup-ws-${b.k}`; const d = isBooked ? due(b) : null;
  const details = col(
    who('Edit', 'View · Ask', b.n),
    b.handover ? handover(b) : '',
    isBooked
      ? card(kv('Status', st('Booked', 'ok')), kv('Price', K.peso(b.agreed)), kv('Paid so far', K.peso(b.paid)), kv('Contact', b.phone))
      : card(kv('Status', st('Quote in', 'ok')), kv('Their quote', K.peso(b.quote)), kv('Good until', 'Dec 10'), kv('Contact', b.phone)),
    line(a(btn('Copy', { icon: 'copy' }), K.toast('Number copied'))),
    lab('What’s included'), ticks(b.inc),
    isBooked ? rows(a(row({ t: 'Booked package', s: E(b.pkg), lead: ic('package'), chev: true }), K.open(`h-sup-package-${b.k}`))) : '',
    isBooked ? col(lab('Optional extras'), q(E(b.extras))) : '',
    isBooked ? col(K.input({ id: `h-sup-crew-${b.k}`, label: 'Crew size on the day', value: String(b.crew), type: 'number' }), line(a(btn('Save crew', { icon: 'check' }), K.toast('Crew saved')))) : '',
    notes({ ...b, booked: isBooked }),
  );
  const money = isBooked
    ? col(
      who('Pay · Log paid · Ask for a change', 'Ask · Confirm', b.n),
      lab('Payment'),
      card(kv('Total', K.peso(b.agreed)), kv('Paid so far', K.peso(b.paid)), kv('Still to pay', b.agreed === b.paid ? st('Paid in full', 'ok') : K.peso(b.agreed - b.paid))),
      lab('Payment plan'),
      rows(...b.plan.map((p, i) => planRow(b, p, i))),
      d ? col(q(`Pay ${E(b.n)} their own way, then record it here.`), line(a(btn('Log a payment', { icon: 'hand-coins' }), K.open(`h-sup-pay-${b.k}`)))) : q('Nothing more to pay.'),
      rows(a(row({ t: 'The quote you accepted', s: 'Quotation · accepted', lead: ic('file-text'), chev: true }), K.open(`h-sup-proposal-${b.k}`))),
    )
    : col(
      who('Accept · Turn down · Ask for a change', 'Edit', b.n),
      lab(`Quotes from ${E(b.n)}`),
      q('Open a quote to review, print, accept, or decline. Accepting signals your choice: it never charges you.'),
      rows(a(row({ t: 'Quotation', s: 'Good until Dec 10', eb: K.peso(b.quote), lead: ic('file-text'), chev: true }), K.open(`h-sup-proposal-${b.k}`))),
      card(`<b>Nothing owed yet</b>`, q('Your first payment starts once you lock the deal in the chat.')),
    );
  const sched = col(
    who('Accept · Propose a meeting', 'Propose', b.n),
    lab('Schedules'),
    b.sched.length ? rows(...b.sched.map(([t, s]) => row({ t: s, s: t }))) : q(`No times with ${E(b.n)} yet.`),
    line(a(btn('Propose a meeting in chat', { icon: 'calendar-clock' }), K.open(threadOf(b.k)))),
  );
  const files = col(
    who('Add · Confirm receipt', 'Add', b.n),
    lab('Documents'),
    isBooked ? rows(a(row({ t: E(b.contract), s: `Uploaded by ${E(b.n)}`, lead: ic('file-text'), e: st('Active', 'ok'), chev: true }), K.open(`h-sup-contract-${b.k}`))) : q('No contracts yet.'),
    lab('From the chat'),
    b.files.length ? rows(...b.files.map(([t, s]) => a(row({ t, s, lead: ic('paperclip'), chev: true }), K.toast(`${t} opens in the app. This prototype has no files.`)))) : q('Nothing attached in the chat yet.'),
  );
  const report = col(
    who('Report them', 'Report you', b.n),
    card(`<b>Report a problem</b>`, q('It goes to the Setnayan team. You can follow it on Disputes.'), line(a(btn('Report a problem', { icon: 'flag' }), K.open('h-sup-disputes')))),
  );
  return {
    id: `h-sup-workspace-${b.k}`, kind: 'rise', tab: TAB, title: E(b.n), sub: `${E(b.cat)} · ${isBooked ? 'Booked' : 'Quote in'} · ${DAY}`,
    body: col(
      line(K.select({ id: `h-sup-wsel-${b.k}`, options: WS_TABS, views: v })),
      K.view(v, 'Details', details, true), K.view(v, 'Book & Budget', money), K.view(v, 'Schedule', sched), K.view(v, 'Files', files), K.view(v, 'Report', report),
    ),
    footer: a(btn(`Message ${E(b.n)}`, { icon: 'message-circle', rank: 'main', cls: 'cta' }), K.open(threadOf(b.k))),
  };
};

// ───────── Log a payment (the host records money paid straight to the supplier) ─────────
const payPanel = (b) => {
  const i = b.plan.findIndex((p) => p[3] === 'due'); const p = b.plan[i];
  return {
    id: `h-sup-pay-${b.k}`, kind: 'sheet', tab: TAB, title: 'Log your payment',
    body: col(
      q(`Pay ${E(b.n)} their own way, then record it here. Setnayan never holds this money.`),
      card(kv(p[0], K.peso(p[1])), kv('When', p[2])),
      K.input({ id: `h-sup-pay-amt-${b.k}`, label: 'Amount to pay (₱)', value: String(p[1]), type: 'number', required: true }),
      q('Paying part of it? Enter what you paid: the rest stays due.'),
      line(lab('Method'), SP, K.select({ id: `h-sup-pay-how-${b.k}`, options: ['GCash', 'BDO', 'Cash'] })),
      K.input({ id: `h-sup-pay-ref-${b.k}`, label: 'Reference (optional)', placeholder: 'Reference #' }),
      line(a(btn('Attach receipt (optional)', { icon: 'paperclip' }), noFiles)),
    ),
    footer: a(btn('Record payment', { icon: 'check', rank: 'main', cls: 'cta' }), K.submit(), K.set(`h-sup-plan-${b.k}-${i}`, 'Waiting to confirm', 'warn'), K.toast(`Payment recorded. ${b.n} will confirm it reached them.`, { then: 'close' })),
  };
};

// ───────── Quotation (the shared proposal page) ─────────
const proposal = (b) => {
  const isBooked = b.s === 'Booked'; const g = `h-sup-prop-${b.k}`; const total = b.lines.reduce((n, l) => n + l[1], 0);
  return {
    id: `h-sup-proposal-${b.k}`, kind: 'sheet', tab: TAB, title: `Quotation · ${E(b.n)}`,
    body: col(
      card(kv('For', `${S.event} · ${DATE}`), kv('Where', `${S.venue}, ${S.city}`), kv('Status', isBooked ? st('Accepted', 'ok') : K.step(g, 1, st('Good until Dec 10', 'ok')) + K.step(g, 2, st('Accepted', 'ok')) + K.step(g, 3, st('Declined', 'q')))),
      card(...b.lines.map(([t, n]) => kv(E(t), K.peso(n))), kv('<b>Total</b>', K.peso(total))),
      lab('Payment schedule'),
      card(...b.plan.map((p) => kv(`${p[0]} · ${p[2]}`, K.peso(p[1]))), kv('Total across payments', K.peso(total))),
      lab('How to pay'),
      card(kv('GCash', b.phone), line(a(btn('Copy account no.', { icon: 'copy' }), K.toast('Account number copied')), a(btn('Save QR', { icon: 'qr-code' }), K.toast('QR saved')), a(btn('Print', { icon: 'printer' }), K.toast('The print view opens in the app.')))),
      lab('Terms'),
      q('The first payment holds your date. A change after booking is agreed in the chat first.'),
      q(`Prices on this quote are set by ${E(b.n)}. Setnayan never holds this money. Verify account details with your supplier through a call before you pay.`),
    ),
    footer: isBooked ? '' : K.step(g, 1, col(a(btn('Accept quote', { icon: 'check', rank: 'main', cls: 'cta' }), K.next(g, 2), K.toast(`Accepted. ${b.n} is told. Nothing is charged.`)), a(btn('Decline', { cls: 'cta' }), K.next(g, 3), K.toast(`Declined. ${b.n} is told.`)), q(`Accepting tells ${E(b.n)} you chose them. It never charges you.`)))
      + K.step(g, 2, col(q('Accepted. Book on your Suppliers page: lock the deal in the chat.'), a(btn('Lock this deal in chat', { icon: 'lock', rank: 'main', cls: 'cta' }), K.open('h-chat-thread'))))
      + K.step(g, 3, q(`You declined this quote. Ask ${E(b.n)} for a new one in the chat.`)),
  };
};

// ───────── Booked package (the receipt of what was booked) ─────────
const packagePanel = (b) => ({
  id: `h-sup-package-${b.k}`, kind: 'sheet', tab: TAB, title: 'Supplier package',
  body: col(
    card(line(`<b>${E(b.pkg)}</b>`, SP, st('Booked', 'ok')), q(E(b.n)), kv('Total booked', K.peso(b.agreed))),
    lab(`Your choices (${b.choices.length})`), ticks(b.choices),
    lab(`Included in this booking (${b.inc.length})`), ticks(b.inc),
    b.not.length ? col(lab(`Not included in this booking (${b.not.length})`), q(E(b.not.join(' · ')))) : '',
    lab('Optional extras'), q(E(b.extras)),
    rows(
      a(row({ t: 'View contracts', s: E(b.contract), lead: ic('file-text'), chev: true }), K.open(`h-sup-contract-${b.k}`)),
      a(row({ t: 'Open thread', s: 'Messages', lead: ic('message-circle'), chev: true }), K.open(threadOf(b.k))),
    ),
  ),
});

// ───────── One contract ─────────
const contractPanel = (b) => ({
  id: `h-sup-contract-${b.k}`, kind: 'sheet', tab: TAB, title: E(b.contract),
  body: col(
    card(kv('Supplier', E(b.n)), kv('Status', st('Active', 'ok')), kv('Uploaded', b.plan[0][2].replace('Paid ', ''))),
    lab('Contract file'),
    rows(row({ t: `${b.n.replace(/\s+/g, '-')}-contract.pdf`, s: 'PDF · 3 pages', lead: ic('file-text') })),
    q(`This contract was uploaded by ${E(b.n)}.`),
  ),
  footer: a(btn('View / download', { icon: 'upload', rank: 'main', cls: 'cta' }), K.toast('The file opens in the app. This prototype has no files.')),
});

// ───────── Review a supplier ─────────
const stars = (n) => `<div class="rowf" style="gap:2px">${[1, 2, 3, 4, 5].map((i) => {
  const s = a(ib('star'), K.next('h-sup-stars', i + 1), `aria-label="${i} of 5"`, i <= n ? 'style="color:var(--acc)"' : '');
  return i <= n ? s.replace('fill="none"', 'fill="currentColor"') : s;
}).join('')}<span class="q" style="margin-left:8px">${n ? `${n} of 5` : 'Tap a star'}</span></div>`;
const review = {
  id: 'h-sup-review', kind: 'sheet', tab: TAB, title: 'How was Studio Uno?',
  body: col(
    card(kv('Reviewing', 'Studio Uno'), kv('Which card', 'Prenup shoot'), kv('Booking', st('Verified booking', 'ok'))),
    lab('Ratings'),
    [0, 1, 2, 3, 4, 5].map((n) => K.step('h-sup-stars', n + 1, stars(n))).join(''),
    K.area({ id: 'h-sup-review-text', label: 'Tell other couples about your experience (optional)', placeholder: 'What stood out? Anything future couples should know?' }),
    q('Up to 500 characters.'),
    card(kv('Shown as', 'Carmina R.'), q('On the card and their page, with ✓ Verified booking')),
    q('Verified couple: review tied to a delivered service.'),
  ),
  footer: K.step('h-sup-stars', 1, q('Tap a star to rate, then submit.'))
    + [2, 3, 4, 5, 6].map((n) => K.step('h-sup-stars', n, a(btn('Submit review', { icon: 'send', rank: 'main', cls: 'cta' }), K.set('h-sup-review-state', 'Reviewed', 'ok'), K.toast('Thank you. Your review is on Studio Uno’s page.', { then: 'close' })))).join(''),
};

// ───────── Disputes ─────────
const FLAG_TYPES = ['Typhoon', 'Family emergency', 'Supplier cancellation', 'Venue cancellation', 'Other'];
const flag = ({ head, whoFor, status, tone, text, foot }) => `<div style="padding:12px 14px;display:flex;flex-direction:column;gap:4px"><div class="q">${head}</div><div class="rowf"><b>${whoFor}</b>${SP}${st(status, tone)}</div><div>${text}</div><div class="q">${foot}</div></div>`;
const disputes = {
  id: 'h-sup-disputes', kind: 'sheet', tab: TAB, title: 'Disputes',
  body: K.step('h-sup-disp', 1, col(
    lab(`Existing flags (${K.count('h-sup-flags')})`),
    K.list('h-sup-flags', [K.item(flag({ head: 'Typhoon · Nov 18, 2026', whoFor: 'Whole event', status: 'Resolved', tone: 'ok', text: 'Signal no. 3 on our ocular day; the venue moved the visit.', foot: 'Resolved Nov 21, 2026' }))], { emptyWord: 'No disputes on record. Open one below when something goes sideways.' }),
    K.tpl('h-sup-flag-tpl', K.item(flag({ head: 'Filed just now', whoFor: 'Your new dispute', status: 'Open', tone: 'warn', text: '{{v}}', foot: 'The Setnayan team reads it and answers here.' }))),
  )) + K.step('h-sup-disp', 2, col(
    `<div class="h3">Open a new dispute</div>`,
    line(lab('Flag type'), SP, K.select({ id: 'h-sup-flag-type', options: FLAG_TYPES })),
    line(lab('Affects which supplier? (optional)'), SP, K.select({ id: 'h-sup-flag-who', options: ['Whole event (no specific supplier)', ...S.suppliers.map((s) => s.n)] })),
    K.area({ id: 'h-sup-flag-what', label: 'What happened? (min 30 characters)', placeholder: 'Brief but specific: date, supplier, what you expected vs. what happened.', required: true, rows: 4 }),
    lab('Evidence (optional: photos, screenshots, weather alerts, PDFs)'),
    line(a(btn('Add files', { icon: 'upload' }), noFiles)),
  )),
  footer: K.step('h-sup-disp', 1, a(btn('Open a new dispute', { icon: 'plus', rank: 'main', cls: 'cta' }), K.next('h-sup-disp', 2)))
    + K.step('h-sup-disp', 2, col(a(btn('File flag', { icon: 'flag', rank: 'main', cls: 'cta' }), K.add('h-sup-flags', 'h-sup-flag-what', 'h-sup-flag-tpl'), K.next('h-sup-disp', 1), K.toast('Flag filed')), a(btn('Cancel', { cls: 'cta' }), K.next('h-sup-disp', 1)))),
};

// ───────── Manpower (day-of crew gigs, cash paid straight to the crew) ─────────
const GIGS = [
  { k: 'setup', t: 'Setup crew · 6 AM call', cash: 6000, grp: 'Open for suppliers', status: 'Open', tone: 'q', notes: 'Service entrance of Seda Vertis North. Bring gloves.' },
  { k: 'teardown', t: 'Teardown crew · 11 PM', cash: 4500, grp: 'Crew assigned', status: 'Crew assigned', tone: 'ok', by: 'Lira Catering', at: 'Dec 1, 8:00 AM', notes: 'Pack-up starts after the last song.' },
  { k: 'runners', t: 'Ocular day runners', cash: 2000, grp: 'Wrapped', status: 'Cancelled', tone: 'bad', reason: 'The ocular was moved, so we no longer needed runners.' },
];
const gigRow = (g) => a(row({ t: g.t, s: `${K.peso(g.cash)} · ${g.by ? `Accepted by ${g.by}` : 'paid directly to crew'}`, e: a(st(g.status, g.tone), `id="h-sup-gig-st-${g.k}"`), chev: true }), K.open(`h-sup-gig-${g.k}`));
const manpower = {
  id: 'h-sup-manpower', kind: 'sheet', tab: TAB, title: 'Manpower',
  body: K.step('h-sup-mp', 1, col(
    `<div>${lab('Setnayan note')}<div class="rowf" style="align-items:flex-start">${q('The cash amount you set on each gig flows directly from you to the supplier’s crew.')}${ic('info', 16)}</div></div>`,
    lab('Open for suppliers'),
    K.list('h-sup-gigs-open', [K.item(gigRow(GIGS[0]))], { emptyWord: 'No open gigs. Post one below to start.' }),
    K.tpl('h-sup-gig-tpl', K.item(row({ t: '{{v}}', s: 'Paid directly to crew', e: st('Open', 'q') }))),
    lab('Crew assigned'), rows(gigRow(GIGS[1])),
    lab('Wrapped'), rows(gigRow(GIGS[2])),
  )) + K.step('h-sup-mp', 2, col(
    `<div class="h3">Day-of crew · paid direct</div>`,
    K.input({ id: 'h-sup-gig-label', label: 'Gig label', placeholder: '8-person setup crew · 6 AM call', required: true }),
    K.input({ id: 'h-sup-gig-cash', label: 'Cash amount (₱)', placeholder: 'Amount you will pay the crew', type: 'number' }),
    q('You pay this directly to the crew on the day. Setnayan never touches the money.'),
    K.area({ id: 'h-sup-gig-notes', label: 'Notes (optional)', placeholder: 'Venue, call time, parking, what to bring...' }),
  )),
  footer: K.step('h-sup-mp', 1, a(btn('Post a manpower gig', { icon: 'plus', rank: 'main', cls: 'cta' }), K.next('h-sup-mp', 2)))
    + K.step('h-sup-mp', 2, col(a(btn('Post gig', { icon: 'check', rank: 'main', cls: 'cta' }), K.add('h-sup-gigs-open', 'h-sup-gig-label', 'h-sup-gig-tpl'), K.next('h-sup-mp', 1), K.toast('Gig posted')), a(btn('Cancel', { cls: 'cta' }), K.next('h-sup-mp', 1)))),
};
const gigPanel = (g) => ({
  id: `h-sup-gig-${g.k}`, kind: 'sheet', tab: TAB, title: g.t,
  body: col(
    card(kv('Status', st(g.status, g.tone)), kv('Cash, paid directly to crew', K.peso(g.cash)), g.by ? kv('Accepted by', g.by) + kv('Accepted', g.at) : '', g.notes ? kv('Notes', g.notes) : '', g.reason ? kv('Reason', g.reason) : ''),
    g.reason ? q('Past gigs stay here after the event.') : K.input({ id: `h-sup-gig-why-${g.k}`, label: 'Reason', placeholder: 'Why are you cancelling?', required: true }),
  ),
  footer: g.reason ? '' : a(btn('Cancel gig', { cls: 'dngr cta' }), K.submit(), K.set(`h-sup-gig-st-${g.k}`, 'Cancelled', 'bad'), K.toast('Gig cancelled', { then: 'close' })),
});

// ───────── Chat: the list, one thread per supplier, the + tray ─────────
const me = (t) => `<div style="align-self:flex-end;max-width:84%;padding:8px 12px;border-radius:var(--r-md);background:var(--wash)">${t}</div>`;
const them = (t) => `<div class="card" style="align-self:flex-start;max-width:84%;padding:8px 12px">${t}</div>`;
const quiet = (t) => `<div class="q" style="align-self:center;text-align:center">${t}</div>`;
const chatCard = (kind, inner, mine = false) => `<div class="card col-g" style="align-self:${mine ? 'flex-end' : 'flex-start'};width:88%;padding:12px 14px;gap:6px">${lab(kind)}${inner}</div>`;
const TOOLS = [
  { key: 'counter', t: 'Counter', s: 'Answer their quote with your own number', icon: 'scale', wait: true, pre: true },
  { key: 'plan', t: 'Payment plan', s: 'Split the total into dated parts', icon: 'banknote', wait: true },
  { key: 'meeting', t: 'Dates & times', s: 'A meeting, a call, a time on the day', icon: 'calendar-clock', wait: true },
  { key: 'decision', t: 'Decision', s: 'One question, one clear answer', icon: 'pin' },
  { key: 'poll', t: 'Poll', s: 'Everyone in the chat picks', icon: 'vote' },
];
const toolCard = (tool, name) => chatCard(tool.t === 'Dates & times' ? 'Meeting' : tool.t, `<b>{{v}}</b>${tool.key === 'poll' ? `<div class="opt" data-toggle>Yes</div><div class="opt" data-toggle>No</div>` : tool.key === 'decision' ? st('Pinned until it is settled', 'acc') : st(`Waiting for ${E(name)}`, 'warn')}`, true);

const dealCard = `<div class="card pad col-g" style="align-self:stretch">
${line(lab('Quotation'), SP, K.step('h-sup-deal', 1, st('Quote in', 'ok')) + K.step('h-sup-deal', 2, st('Deal locked', 'acc')) + K.step('h-sup-deal', 3, st('Booked', 'ok')))}
${q('Good until Dec 10 · 4 days left')}
<div>${QUOTE_LINES.map(([t, n]) => kv(E(t), K.peso(n))).join('')}${kv('<b>Total</b>', K.peso(HARDIN.quote))}</div>
${q('Reservation fee to book · the rest by Dec 11')}
${K.step('h-sup-deal', 1, line(a(btn('Ask to change', { icon: 'pencil' }), K.open('h-sup-plus-hardin')), SP, a(btn('Lock this deal', { icon: 'lock', rank: 'main' }), K.next('h-sup-deal', 2), K.set('h-sup-st-hardin', 'Pay the reservation fee', 'acc'), K.toast('Deal locked. Pay the reservation fee to book.'))))}
${K.step('h-sup-deal', 2, col(`<b>Deal locked. Hardin Florals holds ${DAY} for you.</b>`, `<div>${kv('Reservation fee', K.peso(FEE))}${kv('Pay to', 'GCash · Hardin Florals')}</div>`, q('Pay them their own way, then record it here. Setnayan never holds this money.'), a(btn('Pay the reservation fee', { icon: 'hand-coins', rank: 'main', cls: 'cta' }), K.next('h-sup-deal', 3), K.set('h-sup-st-hardin', 'Booked', 'ok'), K.toast('Reservation fee recorded. Hardin Florals is booked.'))))}
${K.step('h-sup-deal', 3, col(`<div>${kv('Reservation fee', K.peso(FEE))}${kv('Payment', st('Waiting to confirm', 'warn'))}</div>`, q('Hardin Florals will confirm it reached them. The rest is due by Dec 11.')))}
</div>`;

const THREADS = [
  { k: 'hardin', b: HARD, turn: 'Your turn', last: `Quotation · ${K.peso(HARDIN.quote)}`, unread: true, msgs: [
    quiet('Dec 4'),
    me(`Hi! Are you free on ${DAY} at ${S.venue}? We’d like a quote for the ceremony and reception flowers.`),
    them('Yes, we’re free! Here’s our quote for your wedding.'),
    dealCard,
  ] },
  { k: 'lira', b: BOOKED[0], turn: 'Your turn', last: 'Second payment due Dec 9', msgs: [
    quiet('Nov 30'),
    them('Hi Carmina! The tasting notes are in. Here is the final menu.'),
    chatCard('File', `<b>Menu-final.pdf</b>${q('PDF · 2 pages')}`),
    quiet('Today'),
    chatCard('Payment', `<b>Second payment</b><div>${kv('Amount', K.peso(due(BOOKED[0])[1]))}${kv('Due', 'Dec 9')}</div>${line(a(btn('Log a payment', { icon: 'hand-coins' }), K.open('h-sup-pay-lira')))}`),
    me('Thank you! We will send it by Dec 9.'),
  ] },
  { k: 'studio', b: BOOKED[1], turn: 'Your turn', last: 'Handover: your prenup photos', msgs: [
    quiet('Nov 20'),
    them('Your prenup photos are ready!'),
    chatCard('Handover', `<b>Prenup shoot · 86 photos</b>${q('Awaiting your confirmation')}${line(a(btn('Open their page', { icon: 'chevron-right' }), K.open('h-sup-workspace-studio')))}`),
    me('They look wonderful, thank you!'),
  ] },
  { k: 'tinig', b: BOOKED[2], turn: 'Their turn', last: '“We will learn At Last.”', msgs: [
    quiet('Nov 15'),
    chatCard('Receipt', `<b>Full payment</b><div>${kv('Amount', K.peso(BOOKED[2].paid))}${kv('Payment', st('Confirmed by supplier', 'ok'))}</div>`),
    me('We added our first dance song to the playlist.'),
    chatCard('Playlist', `<b>Your wedding playlist</b>${q('Synced with Tinig Strings')}${line(a(btn('Open playlist', { icon: 'list-music' }), K.open('h-sup-playlist')))}`, true),
    them('Got it. We will learn At Last for the first dance.'),
  ] },
];
const tid = (t, part) => `h-sup-t-${t.k}-${part}`;
const thread = (t) => ({
  id: threadOf(t.k), kind: 'page', tab: TAB, title: E(t.b.n), sub: `${E(t.b.cat)} · ${DAY}`,
  action: a(ib('info'), K.open(`h-sup-workspace-${t.k}`), `aria-label="Details of ${E(t.b.n)}"`),
  // Newest first in the page source and drawn bottom-up, so the chat opens on its latest message and a sent message shows at once.
  body: `<div data-list="${tid(t, 'msgs')}" style="flex:1;min-height:0;overflow-y:auto;display:flex;flex-direction:column-reverse;gap:8px">${[...t.msgs].reverse().join('')}</div>${K.tpl(tid(t, 'bubble'), me('{{v}}'))}`,
  footer: `<div class="rowf">${a(ib('plus', 'fill'), K.open(`h-sup-plus-${t.k}`), 'aria-label="Ask or share"')}<div style="flex:1;min-width:0">${K.input({ id: tid(t, 'in'), placeholder: `Message ${t.b.n}`, enter: tid(t, 'send') })}</div>${a(ib('send', 'fill'), `id="${tid(t, 'send')}"`, K.add(tid(t, 'msgs'), tid(t, 'in'), tid(t, 'bubble')), 'aria-label="Send"')}</div>`,
});
const tray = (t) => {
  const isBooked = t.b.s === 'Booked';
  const tool = (x) => (x.pre && isBooked
    ? row({ t: x.t, s: 'Booked at this quote · ask for a change order in Details', lead: ic(x.icon), eg: true })
    : a(row({ t: x.t, s: x.s, lead: ic(x.icon), chev: true }), K.add(tid(t, 'msgs'), tid(t, 'words'), tid(t, x.key)), K.close(), K.toast(`${x.t} sent`)));
  return {
    id: `h-sup-plus-${t.k}`, kind: 'sheet', tab: TAB, title: 'Ask or share',
    body: col(
      K.input({ id: tid(t, 'words'), label: 'Say it in a few words, then pick a tool', placeholder: 'Can we meet on Dec 8 at 3 PM?' }),
      lab('Ask'),
      rows(...TOOLS.map(tool)),
      lab('Share'),
      rows(
        a(row({ t: 'Photos &amp; files', s: 'Upload pictures, plans, contracts', lead: ic('paperclip'), chev: true }), noFiles),
        a(row({ t: 'Camera', s: 'Take a photo or a video now', lead: ic('camera'), chev: true }), noFiles),
        isBooked
          ? a(row({ t: 'Log a payment', s: 'Record money you have paid', lead: ic('hand-coins'), chev: true }), K.add(tid(t, 'msgs'), tid(t, 'words'), tid(t, 'logpay')), K.close(), K.toast('Payment logged'))
          : row({ t: 'Log a payment', s: 'After booking', lead: ic('hand-coins'), eg: true }),
      ),
      TOOLS.map((x) => K.tpl(tid(t, x.key), toolCard(x, t.b.n))).join(''),
      K.tpl(tid(t, 'logpay'), chatCard('Payment logged', `<b>{{v}}</b>${st(`Waiting for ${E(t.b.n)} to confirm`, 'warn')}`, true)),
    ),
  };
};

const chatRow = (t) => K.item(a(row({ lead: av(t.b.n), t: E(t.b.n), s: `${t.turn} · ${t.last}`, e: a(ib('archive'), K.remove('Archived'), 'aria-label="Archive"') }), K.open(threadOf(t.k))), { s: t.unread ? 'unread' : 'read' });
const chatList = {
  id: 'h-chat', kind: 'rise', tab: TAB, title: 'Chat', sub: `${S.event} · one chat per supplier`,
  action: a(ib('square-pen'), K.open('h-sup-newchat'), 'aria-label="New message"'),
  body: col(
    K.pills('h-sup-chats', ['All', 'Unread']),
    K.view('h-sup-chats', 'All', `<div data-list="h-sup-chat-all" class="col-g">
${K.search('h-sup-chat-all', 'Search chats')}
${lab('Unread · pinned')}
${K.list('h-sup-chat-new', THREADS.filter((t) => t.unread).map(chatRow), { emptyWord: 'Nothing unread.' })}
${lab('Recent')}
${K.list('h-sup-chat-old', THREADS.filter((t) => !t.unread).map(chatRow), { emptyWord: 'No other chats.' })}
</div>`, true),
    K.view('h-sup-chats', 'Unread', col(K.list('h-sup-chat-unread', THREADS.filter((t) => t.unread).map(chatRow), { emptyWord: 'Nothing unread.' }))),
    q('A booking is made here: a supplier’s quote carries <b>Lock this deal</b>.'),
  ),
};
const newChat = {
  id: 'h-sup-newchat', kind: 'sheet', tab: TAB, title: 'Message one of your suppliers',
  body: col(
    rows(...THREADS.map((t) => a(row({ lead: av(t.b.n), t: E(t.b.n), s: `${E(t.b.cat)} · ${t.b.s}`, chev: true }), K.open(threadOf(t.k))))),
    q('Not here yet? Ask for a quote on a supplier’s card and the chat starts.'),
    rows(a(row({ lead: av('Lente Co.'), t: 'Lente Co.', s: 'Photo &amp; Video · not asked yet', chev: true }), K.open('h-sup-card-lente'))),
  ),
};

// ───────── Playlist (its door is the playlist card in the band’s chat) ─────────
const MOMENTS = [
  ['Guest arrival', []], ['Processional', [['Canon in D', 'Pachelbel']]], ['Ceremony', []], ['Recessional', []], ['Grand entrance', []], ['Cocktail hour', []],
  ['First dance', [['At Last', 'Etta James · Play the radio edit']]], ['Parents dance', []], ['Dinner', []], ['Open floor', []], ['Don’t play these', [['Macarena', 'Los del Río']]],
];
const FEELS = ['No feel', 'Acoustic', 'Classical', 'Jazz', 'OPM', 'Pop', 'Showband'];
const pick = (t, s) => K.item(tail(row({ t, s, lead: ic('music') }), bin('Song removed')));
const backToMoments = line(a(btn('All moments', { icon: 'chevron-left' }), K.next('h-sup-pl', 1)));
const moment = ([name, picks], i) => {
  const no = i === MOMENTS.length - 1; const id = `h-sup-pl-${i}`;
  return K.step('h-sup-pl', i + 2, col(
    backToMoments,
    `<div class="h2">${name}</div>`,
    no ? '' : line(lab('Feel'), SP, K.select({ id: `${id}-feel`, options: FEELS })),
    no ? q('Songs your band will skip, whoever asks.') : q('Optional. Name a feel and your band fills the gaps you don’t.'),
    K.list(id, picks.map(([t, s]) => pick(t, s)), { emptyWord: 'No picks yet.' }),
    K.tpl(`${id}-tpl`, pick('{{v}}', no ? 'On the don’t-play list' : 'Added by you')),
    K.input({ id: `${id}-in`, label: no ? 'Song to skip' : 'Song', placeholder: 'Song and artist', enter: `${id}-add` }),
    a(btn('Add a song', { icon: 'plus', rank: 'main', cls: 'cta' }), `id="${id}-add"`, K.add(id, `${id}-in`, `${id}-tpl`), 'data-at="end"'),
  ));
};
const NO = MOMENTS.length - 1;
const playlist = {
  id: 'h-sup-playlist', kind: 'rise', tab: TAB, title: 'Your wedding playlist',
  sub: `${K.count('h-sup-pl-all')} songs picked · ${K.count(`h-sup-pl-${NO}`)} on the don’t-play list`,
  body: K.step('h-sup-pl', 1, col(
    q('Synced with <b>Tinig Strings</b>. They’ll always see your latest picks.'),
    rows(a(row({ t: 'What your band is playing', s: 'Tinig Strings · Set 1 · Ceremony', lead: ic('list-music'), chev: true }), K.next('h-sup-pl', MOMENTS.length + 2))),
    rows(...MOMENTS.map(([name], i) => a(row({ t: name, s: i === NO ? `${K.count(`h-sup-pl-${i}`)} on the list` : `${K.count(`h-sup-pl-${i}`)} picked`, chev: true }), K.next('h-sup-pl', i + 2)))),
  )) + `<div data-list="h-sup-pl-all">${MOMENTS.slice(0, NO).map(moment).join('')}</div>${moment(MOMENTS[NO], NO)}`
    + K.step('h-sup-pl', MOMENTS.length + 2, col(
      backToMoments,
      `<div class="h2">What your band is playing</div>`,
      q('Tinig Strings’ own set list. Only they change it.'),
      rows(row({ t: 'Canon in D', s: 'Pachelbel', e: st('In their set', 'ok') }), row({ t: 'A Thousand Years', s: 'Christina Perri', e: st('In their set', 'ok') }), row({ t: 'At Last', s: 'Etta James', e: st('You asked · learning it', 'warn') })),
    )),
};

export const panels = [
  chatList, ...THREADS.map(thread), ...THREADS.map(tray), newChat,
  categories, more, addOwn, ...SHOPS.map(servicePanel),
  ...[...BOOKED, HARD].map(workspace), ...[...BOOKED, HARD].map(proposal),
  ...BOOKED.filter(due).map(payPanel), ...BOOKED.map(packagePanel), ...BOOKED.map(contractPanel),
  review, disputes, manpower, ...GIGS.map(gigPanel), playlist,
];
