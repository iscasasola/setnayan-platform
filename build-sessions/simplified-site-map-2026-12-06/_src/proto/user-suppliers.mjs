// Visitor · Suppliers and Pricing: two public screens (/suppliers, /pricing) and what opens from them.
// /suppliers/[event]/[category](/[city]) are the same directory, filtered by its three dropdowns (no panel of their own).
// /pricing/plan forwards to /pricing (the quiz is removed, owner 6 Dec): no panel.
// Panels: a shop's public page (/v/[slug]) with its booth, a shop story, the guest review form, and Compare (/explore/compare).
import * as K from './kit.mjs';
import { pubHero } from '../house-lib.mjs';
const { a, btn, st, row, rows, ic, esc } = K;
const E = esc;
const P = 'user-v-';
const S = K.SAMPLE;

// ───────── small pieces (house classes only) ─────────
const sh = (title) => `<div class="shead"><h2>${title}</h2></div>`;
const lab = (t) => `<div class="lab">${t}</div>`;
const q = (t) => `<p class="q">${t}</p>`;
const fine = (t) => `<div class="fine">${t}</div>`;
const sect = (...parts) => `<div class="col-g">${parts.join('')}</div>`;
const page = (...parts) => `<div class="col-g" style="flex:none;gap:24px;padding-top:4px">${parts.join('')}</div>`;
const link = (word, icon) => btn(word, { rank: 'link', icon });
const kv = (k, v) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`;
const hero = (o) => `<div style="flex:none">${pubHero(o)}</div>`;
const stars = (n = 5) => `<span class="rowf" style="gap:2px" aria-label="${n} of 5 stars">${ic('star', 14).replace('fill="none"', 'fill="currentColor"').repeat(n)}</span>`;
/** An answer that opens in place (no script: the browser's own disclosure). */
const fold = (head, body) =>
  `<details style="padding:0 14px"><summary style="flex-wrap:nowrap;align-items:center;min-height:56px"><b style="flex:1;min-width:0">${head}</b>${ic('chevron-down', 18)}</summary><div class="col-g" style="padding:0 0 14px">${body}</div></details>`;
const folds = (...f) => `<div class="card rows">${f.join('')}</div>`;
/** One line of a price list that opens in place: name, one line, the figure; inside, what it holds and its door. */
const priceRow = ({ name, line, figure, more }) =>
  `<details><summary class="plan" style="flex-wrap:nowrap"><div class="t"><b>${name}</b><span>${line}</span></div><div class="p">${figure}</div>${ic('chevron-down', 18)}</summary><div class="col-g" style="padding:0 0 14px">${more}</div></details>`;

// ───────── the sample shops (the five in K.SAMPLE, plus one plain extra so Compare can swap) ─────────
const SHOP = S.shop;
const LIRA_CARDS = {
  'Filipino buffet': { price: 1400, ev: ['Wedding', 'Birthday'], inc: ['A buffet with five mains', 'Waiters and setup', 'A tasting for four'] },
  'Cocktail spread': { price: 800, ev: ['Wedding', 'Debut'], inc: ['Passed bites and a carving table', 'Waiters and setup', 'Drinks station'] },
  'Merienda table': { price: 420, ev: ['Baptism', 'Birthday'], inc: ['Kakanin, pancit and sandwiches', 'A styled table', 'Setup and clearing'] },
};
const SHOPS = [
  {
    k: 'lira', n: SHOP.n, cat: SHOP.cat, city: SHOP.city,
    about: 'Filipino buffets and merienda tables for weddings, debuts and family days, cooked fresh in Quezon City.',
    cards: SHOP.cards.filter((c) => c.s === 'Online' && LIRA_CARDS[c.n]).map((c) => ({ n: c.n, unit: 'per guest', ...LIRA_CARDS[c.n] })),
    said: ['Dela Cruz family', 'Birthday · Nov 28, 2026', '“Ubos ang kare-kare. The crew was on time and kind to our lola.”'],
  },
  {
    k: 'studio', n: 'Studio Uno', cat: 'Photo & Video', city: 'Makati',
    about: 'A photo and film team for weddings and debuts, from the first look to the last dance.',
    cards: [{ n: 'Full-day photo and video', price: 120000, unit: 'package price', ev: ['Wedding', 'Debut'], inc: ['2 photographers · 1 videographer', '10 hours on the day', 'An online gallery', 'A same-day edit video'] }],
  },
  {
    k: 'hardin', n: 'Hardin Florals', cat: 'Florist', city: 'Quezon City',
    about: 'Garden flowers for ceremonies and receptions, arranged the morning of your day.',
    cards: [{ n: 'Ceremony and reception flowers', price: 68000, unit: 'package price', ev: ['Wedding', 'Debut'], inc: ['Aisle and arch flowers', 'Centrepieces for every table', 'Bouquets and boutonnieres'] }],
    said: ['Mika', 'Wedding · Sep 2026', '“The arch looked just like our peg.”'],
  },
  {
    k: 'lente', n: 'Lente Co.', cat: 'Photo & Video', city: 'Pasig',
    about: 'Quiet, natural photo coverage for weddings, baptisms and birthdays.',
    cards: [{ n: 'Full-day wedding coverage', price: 95000, unit: 'package price', ev: ['Wedding', 'Baptism', 'Birthday'], inc: ['2 photographers · 10 hours', 'Edited photos in 6 weeks', 'An online gallery'] }],
    said: ['Carla', 'Wedding · Oct 2026', '“Calm all day, and the photos came early.”'],
  },
  {
    k: 'tinig', n: 'Tinig Strings', cat: 'Music', city: 'Tagaytay',
    about: 'A string quartet for ceremonies and cocktail hours.',
    cards: [{ n: 'String quartet · 2 sets', price: 48000, unit: 'package price', ev: ['Wedding'], inc: ['4 players', 'Ceremony music', 'Cocktail hour music', 'Their own sound system'] }],
  },
  {
    k: 'habi', n: 'Habi Photo Co.', cat: 'Photo & Video', city: 'Quezon City',
    about: 'A photo and film team for weddings, debuts and birthdays.',
    cards: [{ n: 'Photo and film team', price: 110000, unit: 'package price', ev: ['Wedding', 'Debut', 'Birthday'], inc: ['2 photographers · 1 videographer', '10 hours on the day', 'A printed album'] }],
    said: ['Paula', 'Wedding · Nov 2026', '“They caught every lola crying.”'],
  },
];
const shop = (k) => SHOPS.find((s) => s.k === k);
const LIRA = shop('lira');
const shopId = (s) => (s.k === 'lira' ? `${P}shop` : `${P}shop-${s.k}`);
const inqId = (s) => `${P}inquire-${s.k}`;
const from = (s) => s.cards.reduce((m, c) => (c.price < m.price ? c : m), s.cards[0]);
const SHARE = K.toast('Your phone’s share menu opens here');

// ───────── screen 1 · /suppliers: the directory, filtered by event · category · city ─────────
const EVENTS = ['All events', 'Wedding', 'Debut', 'Birthday', 'Baptism'];
const CATS = ['All categories', ...new Set(SHOPS.map((s) => s.cat))];
const CITIES = ['All cities', ...new Set(SHOPS.map((s) => s.city))];
const ALL_CARDS = SHOPS.flatMap((s) => s.cards.map((c) => ({ s, c })));
const an = (w) => (/^[aeiou]/i.test(w) ? 'an' : 'a');

/** One service card, as the landing pages draw it: cover, name, shop, Verified, the supplier's own published price. */
const serviceCard = ({ s, c }) =>
  K.item(a(
    `<div class="col-g" style="gap:4px;min-width:0"><div class="ph photo" style="height:104px"><span class="pl">cover</span></div>${lab(E(s.cat))}<b>${E(c.n)}</b><span class="q">${E(s.n)} · ${E(s.city)}</span>${st('Verified', 'ok')}<span>${K.peso(c.price)} <span class="q">${c.unit}</span></span><span hidden>${c.ev.join(' ')}</span></div>`,
    K.open(shopId(s)),
  ));

/** "What it costs": low to high per way of pricing, from the cards on this page (the suppliers' own published prices). */
const costs = (hit) =>
  ['per guest', 'package price']
    .map((unit) => {
      const p = hit.filter((h) => h.c.unit === unit).map((h) => h.c.price).sort((x, y) => x - y);
      if (!p.length) return '';
      const word = unit === 'per guest' ? 'Per guest' : 'Package price';
      return kv(word, p.length === 1 ? K.peso(p[0]) : `${K.peso(p[0])} to ${K.peso(p[p.length - 1])}`);
    })
    .join('');

/** One landing page: "<event> <category> in <place>", its service cards, or the plain line when nothing is published there. */
const landing = (e, c, z, n) => {
  const hit = ALL_CARDS.filter(({ s, c: card }) => (e === EVENTS[0] || card.ev.includes(e)) && (c === CATS[0] || s.cat === c) && (z === CITIES[0] || s.city === z));
  const place = z === CITIES[0] ? 'the Philippines' : z;
  const what = c === CATS[0] ? (e === EVENTS[0] ? 'Suppliers' : 'suppliers') : E(c);
  const title = `<h2 class="h2">${e === EVENTS[0] ? '' : `${e} `}${what} in ${place}</h2>`;
  if (!hit.length) {
    return sect(
      title,
      `<div class="card pad col-g"><b>No verified supplier has published ${c === CATS[0] ? 'a service' : `${an(c)} ${E(c).toLowerCase()} service`} for ${e === EVENTS[0] ? 'any event' : `${an(e)} ${e.toLowerCase()}`} in ${place} yet.</b><span class="q">This page fills itself the moment one does. Pick another event, category or city above.</span></div>`,
    );
  }
  const id = `${P}dir-${n}`;
  return sect(
    title,
    q(`${K.count(id)} shown, each from a verified Filipino supplier, with the prices they publish themselves.`),
    `<div class="card pad"><div class="lab">What it costs</div>${costs(hit)}</div>`,
    K.search(id, 'Search services and suppliers'),
    `<div class="g2" data-list="${id}">${hit.map(serviceCard).join('')}<p class="q pempty" data-empty="${id}" style="grid-column:1/-1" hidden>No service here matches that search.</p></div>`,
  );
};
let leafNo = 0;
const DIRECTORY = EVENTS.map((e, i) =>
  K.view(`${P}ev`, e, CATS.map((c, j) =>
    K.view(`${P}cat`, c, CITIES.map((z, k) => K.view(`${P}city`, z, landing(e, c, z, leafNo++), k === 0)).join(''), j === 0)).join(''), i === 0)).join('');

const suppliersBody = page(
  hero({ kick: 'Suppliers', h1: 'Filipino event suppliers by event, category and city', sub: 'Every supplier here is verified. Every price is the one they publish themselves.', short: true }),
  q('Verified means a business-legitimacy check and a video call with a Setnayan admin. You message them from Setnayan and pay them directly.'),
  sect(
    `<div class="rowf" style="flex-wrap:wrap">${K.select({ id: `${P}f-ev`, options: EVENTS, views: `${P}ev` })}${K.select({ id: `${P}f-cat`, options: CATS, views: `${P}cat` })}${K.select({ id: `${P}f-city`, options: CITIES, views: `${P}city` })}</div>`,
    `<div>${DIRECTORY}</div>`,
  ),
  `<div class="card pad col-g"><div><b>Compare your shortlist.</b> <span class="q">Put two saved suppliers side by side — location, rating, services, faith fit.</span></div><div class="rowf">${a(btn('Compare', { after: 'arrow-right' }), K.open(`${P}compare`))}</div></div>`,
  sect(
    sh('Questions people ask'),
    folds(
      fold('How much does it cost?', q('Each card shows the supplier’s own published starting price, read live. A supplier with no price on its card quotes on request: message them from Setnayan.')),
      fold('Are these suppliers verified?', q('Yes. Every supplier listed on Setnayan completed a business-legitimacy check and a video call with a Setnayan admin, and shows its real business name.')),
      fold('Does Setnayan take a commission?', q('You pay your suppliers directly, and Setnayan never sits between you at checkout.')),
    ),
  ),
  sect(
    sh('Planning an event?'),
    q('Setnayan is free to plan with — guest list, RSVP, seat plan, budget and schedule — and every supplier here is one message away from it.'),
    a(btn('Start planning free', { icon: 'arrow-right', rank: 'main', cls: 'web' }), K.open('user-start')),
    `<div class="ctr">${a(link('Are you a supplier? List your services'), K.open('user-for-suppliers'))}</div>`,
  ),
);

// ───────── screen 2 · /pricing ─────────
const buyDoor = (plan) =>
  `${q('A plan is added to an event. Start one, then add the plan to it.')}<div class="rowf" style="flex-wrap:wrap">${a(btn('Start an event', { icon: 'plus' }), K.open('user-start'))}${a(link(`Sign in to get ${plan}`), K.open('user-signin'))}</div>`;
const eventPlans = [
  priceRow({
    name: 'Free', line: 'Included with every event.', figure: 'Included',
    more: `${q('Everything to plan: the Event Hub, guest list and RSVPs, seat plan with 3D, budget and schedule, suppliers and door check-in. Open “Included with every event” below for each one.')}<div class="rowf">${a(btn('Start an event', { icon: 'plus' }), K.open('user-start'))}</div>`,
  }),
  priceRow({
    name: 'Event Plus', line: 'Papic credits and the whole Event Hub, for this event.', figure: K.price(),
    more: `${q('Papic credits for your guests’ cameras and the whole Event Hub: every ready-made theme and every part to design. Your own photos, video and music, the reveal, your logo and QR, prints in your look, and one small “Made with Setnayan” mark instead of the watermark. Works for an event with no suppliers.')}${buyDoor('Event Plus')}`,
  }),
  priceRow({
    name: 'Event Pro', line: 'Setnayan AI and no Setnayan mark.', figure: K.price(),
    more: `<div><b>${K.price()} while you set up your event</b> · ${K.price()} after</div>${q('Everything in Event Plus, plus Setnayan AI, more room for your media and no Setnayan watermark on your Event Hub. The included design stays yours either way. One unlock covers everyone on the event.')}${buyDoor('Event Pro')}`,
  }),
  priceRow({
    name: 'Event Ultra', line: 'Everything in Pro — and your day shared live and kept.', figure: K.price(),
    more: `${q('Everything in Event Pro, plus Live Watch for one day, your full-size photos kept 12 months after the event and more Papic credits. One unlock covers everyone on the event.')}${buyDoor('Event Ultra')}`,
  }),
].join('');

const inc = (name, line, tip) => priceRow({ name, line, figure: 'Included', more: q(tip) });
const INCLUDED = [
  ['The Event Hub', 'A complete design, your details in it, every stage.', 'A complete design written from your details, every stage: Save the Date, RSVP, Invitation, The Day, Post Event. Yours with every event; Pro changes only how it looks.'],
  ['Guest list &amp; RSVPs', 'No limit; guests reply by link.', 'No limit on guests; each replies by link, without an account.'],
  ['Seat plan with 3D', 'Lay it out, then walk the room.', 'Lay the tables out in 2D and walk the room in 3D; guests find their seat on their pass.'],
  ['Budget &amp; schedule', 'Every payment and the day’s timeline.', 'Your budget with every payment tracked, and the day’s timeline from preparation to the last dance.'],
  ['Suppliers', 'Find, compare, book.', 'Find, compare and book verified suppliers; you pay them directly.'],
  ['Door check-in by QR', 'Scan each guest’s pass at the door, live.', 'Your door crew scans each guest’s own QR on a phone; arrivals, plus-ones and tables, live.'],
  ['Guest tickets', 'Each guest’s own pass.', 'Each guest keeps a pass with their name and QR, in the style you pick.'],
  ['Printables', 'Registry, QR codes, seat plan, signs, meal counts.', 'Guest registry, QR codes, seat plan, table signs and place cards, meal counts: print-ready files. Prints in your Event Hub look are part of Pro.'],
  ['Livestream, one camera', 'One camera, live to everyone who can’t be there.', 'One camera streams to everyone who can’t be there. Every camera at once is Live Watch, below.'],
  ['Memories', 'Every photo, in one place.', 'Every photo from the event in one place, for you and your guests.'],
].map((r) => inc(...r));

const addOn = (name, line, tip, fromWord = false) => priceRow({ name, line, figure: `${fromWord ? '<small class="q">from</small> ' : ''}${K.price()}`, more: q(tip) });
const why = (pic, title, line) => `<div class="col-g" style="gap:4px"><div class="ph photo" style="height:96px"><span class="pl">${pic}</span></div><b>${title}</b><span class="q">${line}</span></div>`;
const supplierPlan = (name, line) =>
  a(`<div class="plan"><div class="t"><b>${name}</b><span>${line}</span></div><div class="p">${K.price()} <small class="q">/ month</small></div>${ic('chevron-right', 18)}</div>`, K.open('user-for-suppliers'));

const pricingBody = page(
  hero({ kick: 'Set na ’yan · Pricing', h1: 'Build your whole event in one place.', sub: 'Beautifully made, for you and the people you know — everything to plan is included.', short: true }),
  sect(a(btn('Start your event', { icon: 'arrow-right', rank: 'main', cls: 'web' }), K.open('user-start')), fine('Paid once, for this event and everyone on it. No subscription.')),
  sect(lab('When you want more'), sh('Make it even more yours.'), q('Each one is its own purchase, for this event and everyone on it.'), `<div>${eventPlans}</div>`),
  sect(
    lab('Free · Included with every event'),
    sh('Included with every event'),
    `<div>${INCLUDED.slice(0, 6).join('')}<details><summary class="plan" style="flex-wrap:nowrap"><div class="t"><b>See all included</b></div>${ic('chevron-down', 18)}</summary><div>${INCLUDED.slice(6).join('')}</div></details></div>`,
  ),
  sect(
    sh('Add to any event'),
    lab('The day'),
    `<div>${addOn('Papic credits', 'Top up the pot every guest’s camera spends from.', 'One pot every guest’s camera spends from. Every shot lands in your Memories as it is taken.', true)}${addOn('Live Watch', 'Every camera live, for everyone who can’t be there.', 'A directed Main Stage plus switchable guest cameras, phones joining by the event QR. One unlock, no day limit; the one-camera stream is included.')}</div>`,
    lab('After'),
    `<div>${addOn('Thank-you film', 'A film from your guests’ photos, to send with your thanks.', 'A Papic add-on: a film made from your guests’ photos, to send with your thanks.')}</div>`,
    lab('Help planning'),
    `<div>${addOn('Setnayan AI', 'Suggests your suppliers, then watches your plan.', 'Suggests verified suppliers by fit, then watches your deadlines, budget and dates. Priced by event type. It comes with Event Pro and Event Ultra.', true)}</div>`,
  ),
  sect(
    lab('Why Setnayan'),
    sh('Crafted for every event.'),
    q('The same care for a wedding, a debut, a reunion or a fun run.'),
    `<div class="g2">${why('Event Hub', 'An Event Hub that looks like yours', 'One page your guests open — your look, your reveal.')}${why('seat plan', 'A seat plan you can walk in 3D', 'Lay the tables out, then walk the room.')}${why('Papic', 'Every guest’s phone, a camera', 'Papic: point at a code and shoot — nothing to install.')}${why('lock', 'Private by default. You choose who can view.', 'Only me, invited only, or public.')}</div>`,
    `<div>${a(link('See everything Setnayan does', 'arrow-right'), K.go('user:Features'))}</div>`,
  ),
  sect(
    lab('Better together'),
    sh('Where your people come together.'),
    q('One account for hosts and guests, and your people in one place.'),
    rows(
      row({ t: 'Plan together', s: 'Co-hosts on your event; every unlock covers everyone on it.' }),
      row({ t: 'Groups', s: 'A group for your barkada, family or org.' }),
      row({ t: 'Your story', s: 'Every event you publish becomes a chapter.' }),
    ),
  ),
  sect(
    lab('For suppliers'),
    sh('Selling to couples? Open your shop.'),
    `<div>${supplierPlan('Free', 'Your page, portfolio and the starter tools; the AI chatbot once Verified.')}${supplierPlan('Plus', 'More live cards, more storage and team seats.')}${supplierPlan('Pro', 'Adds the smarter AI chatbot.')}${supplierPlan('Ultra', 'The highest limits and the smarter AI chatbot.')}</div>`,
    fine('Every plan is billed monthly. There is no yearly plan.'),
    `<div class="ctr">${a(link('See supplier plans', 'arrow-right'), K.open('user-for-suppliers'))}</div>`,
  ),
  `<div class="pclose"><h2>Paid once, for this event and everyone on it.</h2>${fine('Prices in Philippine peso, read live from the Setnayan catalogue. No subscription.')}</div>`,
);

export const tabs = [
  { name: 'Suppliers', body: suppliersBody },
  { name: 'Pricing', body: pricingBody },
];

// ───────── /v/[slug]: one shop's public page ─────────
const review = ([who, when, words]) =>
  `<div class="card pad col-g" style="gap:4px"><b>${who}</b><span class="q">${when}</span>${stars()}<span>${words}</span></div>`;
const cardSheetId = (i) => `${P}card-${i + 1}`;
const grid = (n) => `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:4px">${Array.from({ length: n }, (_, i) => `<div class="ph${i % 3 === 1 ? '' : ' photo'}" style="aspect-ratio:1"></div>`).join('')}</div>`;

function shopPage(s) {
  const lira = s.k === 'lira';
  const low = from(s);
  const services = lira
    ? rows(...s.cards.map((c, i) => a(row({ t: E(c.n), s: `${K.peso(c.price)} ${c.unit}`, lead: `<div class="ph photo" style="width:48px;height:48px;flex:none"></div>`, chev: true }), K.open(cardSheetId(i)))))
    : s.cards.map((c) => `<div class="card pad col-g"><div class="ph photo" style="height:120px"><span class="pl">cover</span></div><b class="h3">${E(c.n)}</b><div>${K.peso(c.price)} <span class="q">${c.unit}</span></div><div class="q">${c.inc.map(E).join(' · ')}</div><div class="rowf">${a(btn('Choose this service', { icon: 'message-circle' }), K.open(inqId(s)))}</div></div>`).join('');
  const partners = lira ? [shop('studio'), shop('tinig')] : [LIRA];
  return {
    id: shopId(s),
    kind: 'page',
    tab: 'Suppliers',
    title: E(s.n),
    sub: `${E(s.cat)} · ${E(s.city)}`,
    body: page(
      hero({ kick: `${E(s.cat)} · ${E(s.city)}`, h1: E(s.n), sub: s.about, photo: 'cover photo', short: true }),
      `<div class="card pad col-g"><div class="rowf">${st('Setnayan Verified', 'ok')}<span class="sp"></span><span><span class="q">from</span> ${K.peso(low.price)} <span class="q">${low.unit}</span></span></div>
${a(btn('Inquire', { icon: 'send', rank: 'main', cls: 'cta' }), K.open(inqId(s)))}
<div class="rowf" style="flex-wrap:wrap">${a(btn('Add to your event', { icon: 'heart' }), K.open('user-start'))}${a(btn('Check a date', { icon: 'calendar-check' }), K.open(`${P}dates`))}${a(btn('Share', { icon: 'share-2' }), SHARE)}</div>
${lira ? `<div class="rowf">${a(btn('Walk into my booth', { icon: 'box' }), K.open(`${P}booth`))}</div>` : ''}</div>`,
      sect(lab('About'), `<p>${s.about}</p>`),
      sect(lab('Services offered'), q(E(s.cat))),
      lira ? sect(lab('Details'), `<div class="card pad">${kv('Cuisine', 'Filipino')}${kv('Service style', 'Buffet · cocktail · merienda')}${kv('Food tasting', 'Yes, for four')}</div>`) : '',
      lira ? sect(lab('Event compatibility'), q('Catholic · Civil · Indoor and garden venues')) : '',
      sect(lab('Services'), services),
      sect(lab('Portfolio'), grid(6)),
      lira
        ? sect(
            lab('Featured in these stories'),
            a(`<div class="card pad col-g" style="gap:4px"><span class="lab">Featured story</span><b class="h2">Dela Cruz family</b><span class="q">Quezon City · November 28, 2026</span><span class="rowf" style="padding-top:6px">Our story of this day${ic('arrow-right', 16)}</span></div>`, K.open(`${P}story`)),
          )
        : '',
      s.said || lira
        ? sect(
            lab('Reviews'),
            q(`From hosts who booked ${E(s.n)}.`),
            s.said ? `${lab('From the hosts')}${review(s.said)}` : '',
            lira ? `${lab('From guests · arriving by the supplier’s QR on the day · prototype only')}${rows(a(row({ t: 'A guest rates Lira Catering', s: 'For a guest the door checked in', chev: true }), K.open(`${P}guest-review`)))}` : '',
          )
        : '',
      sect(lab('Where'), `<div class="ph" style="height:120px"><span class="pl">map</span></div>`, q(E(s.city))),
      sect(
        lab('Trusted partners'),
        q(`Suppliers ${E(s.n)} works with.`),
        rows(...partners.map((p) => a(row({ t: E(p.n), s: `${E(p.cat)} · ${E(p.city)}`, chev: true }), K.open(shopId(p))))),
      ),
      `<div class="rowf">${a(btn('See more suppliers', { icon: 'store' }), K.go('user:Suppliers'))}</div>`,
      `<div class="col-g" style="border-top:1px solid var(--line);padding-top:16px"><span class="q">Powered by <b>SETNAYAN</b> · Set na ’yan</span><div class="rowf">${a(btn('Report this shop', { icon: 'flag' }), K.open(`${P}report`))}</div></div>`,
    ),
  };
}

/** The one Inquire: which services, then which event. A visitor has no event yet, so the second step starts one. */
function inquireSheet(s) {
  const g = `${P}inq-${s.k}`;
  return {
    id: inqId(s),
    kind: 'sheet',
    tab: 'Suppliers',
    title: 'Inquire',
    body:
      K.step(g, 1, `<div class="col-g"><b class="h3">Which services?</b>${q(`${E(s.n)} · pick one or more`)}<div class="card rows">${s.cards.map((c, i) => K.sw({ label: E(c.n), sub: `${c.unit === 'per guest' ? 'Per guest' : 'Package price'}`, on: i === 0 })).join('')}</div>${a(btn('Next', { after: 'arrow-right', rank: 'main', cls: 'cta' }), K.next(g, 2))}</div>`) +
      K.step(g, 2, `<div class="col-g"><b class="h3">For which event?</b>${q(`${E(s.n)} · your picks are kept.`)}<p>You have no event yet. Start one and this goes with it, or sign in to pick an event you already have.</p>${a(btn('Start a new event', { icon: 'plus', rank: 'main', cls: 'cta' }), K.open('user-start'))}${a(btn('Sign in', { icon: 'log-in', cls: 'cta' }), K.open('user-signin'))}<div class="ctr">${a(link('Back to the services', 'arrow-left'), K.next(g, 1))}</div></div>`),
  };
}

const liraCardSheets = LIRA.cards.map((c, i) => ({
  id: cardSheetId(i),
  kind: 'sheet',
  tab: 'Suppliers',
  title: E(c.n),
  body: `<div class="ph photo" style="height:140px;flex:none"><span class="pl">cover</span></div>
<div class="rowf">${st('Setnayan Verified', 'ok')}<span class="sp"></span><span>${K.peso(c.price)} <span class="q">${c.unit}</span></span></div>
${q(`${E(LIRA.n)} · ${E(LIRA.cat)} · ${E(LIRA.city)}`)}
${lab('What is included')}<div class="card pad">${c.inc.map((x) => `<div class="rowf" style="padding:4px 0">${ic('check', 16)}<span>${E(x)}</span></div>`).join('')}</div>
${lab('They do this for')}${q(c.ev.join(' · '))}`,
  footer: a(btn('Choose this service', { icon: 'message-circle', rank: 'main', cls: 'cta' }), K.open(inqId(LIRA))),
}));

// Check a date: January 2027 (it starts on a Friday). A day is Available or Not bookable; nothing about other hosts' asks.
const TAKEN = [9, 16, 23, 30];
const DOW = ['Fri', 'Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu'];
const day = (d) =>
  TAKEN.includes(d)
    ? `<span class="q" style="display:grid;place-items:center;min-height:40px;text-decoration:line-through">${d}</span>`
    : a(`<span style="display:grid;place-items:center;min-height:40px;border-radius:var(--r-sm);background:var(--sec);color:var(--ok);font-weight:700">${d}</span>`, K.set(`${P}date-said`, `${DOW[(d - 1) % 7]}, Jan ${d} · Available`, 'ok'), `aria-label="January ${d}, available"`);
const datesSheet = {
  id: `${P}dates`,
  kind: 'sheet',
  tab: 'Suppliers',
  title: 'Check a date',
  body: `<div class="rowf"><b class="h3">January 2027</b><span class="sp"></span>${st('Available', 'ok')}${st('Not bookable', 'q')}</div>
<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:4px;text-align:center">${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d) => `<span class="lab">${d}</span>`).join('')}${'<span></span>'.repeat(5)}${Array.from({ length: 31 }, (_, i) => day(i + 1)).join('')}</div>
<div id="${P}date-said" class="st q">Tap a green day to see what you can book.</div>`,
  footer: a(btn('Back to the shop', { cls: 'cta' }), K.close()),
};

const reportSheet = {
  id: `${P}report`,
  kind: 'sheet',
  tab: 'Suppliers',
  title: 'Report this shop',
  body: `${lab('Reason')}<div>${K.select({ id: `${P}report-why`, options: ['Spam or scam', 'Impersonation / not who it claims', 'Nudity or sexual content', 'Hate or harassment', 'Violence', 'Something else'] })}</div>
${K.area({ id: `${P}report-note`, placeholder: 'Add any detail (optional)' })}`,
  footer: a(btn('Send report', { icon: 'flag', rank: 'main', cls: 'cta' }), K.toast('Report sent. The Setnayan team will look at it.', { then: 'close' })),
};

// ───────── /v/[slug]/booth ─────────
const boothPanel = {
  id: `${P}booth`,
  kind: 'page',
  tab: 'Suppliers',
  title: E(LIRA.n),
  sub: 'Walk into my booth',
  body: `<div class="ph" style="height:440px;flex:none"><span class="pl">the 3D booth · drag to look around</span></div>
<div class="fine" style="flex:none"><b>${E(LIRA.n)}</b> · walk into my booth · drag to look around</div>
<div class="rowf" style="flex:none;justify-content:center">${a(btn(`Back to ${E(LIRA.n)}’s shop page`, { icon: 'chevron-left' }), K.close())}</div>`,
};

// ───────── /v/[slug]/story/[eventSlug]: the shop's own page for one event it served ─────────
const storyPanel = {
  id: `${P}story`,
  kind: 'page',
  tab: 'Suppliers',
  title: 'Dela Cruz family',
  sub: `${E(LIRA.n)} · ${E(LIRA.cat)}`,
  body: page(
    sect(
      `<div class="rowf">${a(link(E(LIRA.n), 'arrow-left'), K.close())}</div>`,
      lab(`${E(LIRA.n)} · ${E(LIRA.cat)}`),
      `<h1 class="hero-n">Dela Cruz family</h1>`,
      q('Quezon City · November 28, 2026'),
    ),
    sect(
      `<div class="g2"><div class="ph photo" style="height:220px"><span class="pl">our photo</span></div><div class="col-g"><div class="ph" style="height:104px"></div><div class="ph photo" style="height:104px"></div></div></div>`,
      q('Our photos from the day'),
    ),
    sect(sh('What we did'), `<div class="card pad">${kv('Filipino buffet', E(LIRA.cat))}</div>`),
    sect(sh('In our words'), `<p>“A birthday lunch for three generations, served the way their lola cooks it.”</p>`),
    sect(sh('What they said'), stars(), `<p>“Ubos ang kare-kare. The crew was on time and kind to our lola.” <span class="q">— Dela Cruz family</span></p>`),
    `<div>${a(link('Read Dela Cruz family’s full story', 'arrow-right'), K.toast('Their own story page opens here'))}</div>`,
  ),
  footer: a(btn(`Check your date with ${E(LIRA.n)}`, { icon: 'calendar-check', rank: 'main', cls: 'cta' }), K.open(`${P}dates`)),
};

// ───────── /v/[slug]/guest-review: a guest rates one supplier they saw at work ─────────
const GR = `${P}gr`;
const rate = (n) =>
  `<div class="rowf" style="gap:2px">${[1, 2, 3, 4, 5].map((i) => a(K.ib('star'), K.next(`${GR}-stars`, i + 1), `aria-label="${i} of 5"`, i <= n ? 'style="color:var(--acc)"' : '')).join('')}<span class="sp"></span><span class="q">${n ? `${n} of 5` : 'Pick from one to five stars.'}</span></div>`;
const shot = (i) => a(`<div class="ph photo" style="width:56px;height:56px;flex:none"></div>`, K.set(`${GR}-shot`, `Shot ${i} picked`), `aria-label="Use shot ${i}"`);
const guestReviewPanel = {
  id: `${P}guest-review`,
  kind: 'page',
  tab: 'Suppliers',
  title: 'Rate a supplier',
  sub: `${E(LIRA.n)} · ${S.event}`,
  body:
    K.step(GR, 1, page(
      sect(lab('From guests · saw the result'), `<h1 class="hero-n">${E(LIRA.n)} at ${S.event}’s wedding</h1>`, q('Just the result — you were there. Public on their card and page.')),
      `<div class="card pad col-g">
<div><b>Filipino buffet</b>${q('The card they delivered at this event.')}</div>
<div>${lab('Overall')}${[0, 1, 2, 3, 4, 5].map((n) => K.step(`${GR}-stars`, n + 1, rate(n))).join('')}</div>
${K.area({ id: `${GR}-line`, label: 'What stood out? (optional)', placeholder: 'One thing you noticed on the day…', rows: 2 })}
${q('Up to 140 characters.')}
<div class="col-g" style="gap:6px">${lab('A photo from the day (optional)')}<div class="rowf">${shot(1)}${shot(2)}${shot(3)}${a(`<div class="ph" style="width:56px;height:56px;flex:none;display:grid;place-items:center"><span class="q">None</span></div>`, K.set(`${GR}-shot`, 'No photo'), 'aria-label="No photo"')}</div><span class="q">Your own Papic shots from this event. <span id="${GR}-shot">No photo</span>.</span></div>
<div class="frow" style="padding:8px 0"><div class="l">Shown as<small>On the card and their page, with ✓ Guest at the event</small></div>${K.select({ id: `${GR}-as`, options: ['Ana R.', 'A. R.'] })}</div>
<div class="rowf"><span class="q rowf" style="gap:4px">${ic('shield-check', 14)}Checked in at the door · ${S.dateShort}</span><span class="sp"></span>${a(btn('Send', { icon: 'send', rank: 'main' }), K.next(GR, 2))}</div>
</div>`,
      q('No communication, price or schedule questions — a guest never dealt with those.'),
    )) +
    K.step(GR, 2, page(
      `<div class="card pad col-g"><b class="h2">Thank you, Ana</b>${q(`Your line is on ${E(LIRA.n)}’s card. They’ll see it today.`)}${a(btn('Back to the event', { cls: 'cta' }), K.go('guest:Event Hub'))}</div>`,
    )),
};

// ───────── /explore/compare: two suppliers side by side (the approved phone drawing, 23 Nov) ─────────
const compareHead = (s) => `<div class="col-g" style="gap:4px;min-width:0"><div class="ph photo" style="height:96px"><span class="pl">cover</span></div><b>${E(s.n)}</b>${st('Verified', 'ok')}</div>`;
const only = (list) => `<div class="col-g" style="gap:4px;min-width:0">${list.length ? list.map((x) => `<span>${E(x)}</span>`).join('') : '<span class="q">Nothing more</span>'}</div>`;
function compareView(x, y) {
  const cx = x.cards[0];
  const cy = y.cards[0];
  const both = cx.inc.filter((i) => cy.inc.includes(i));
  const evBoth = cx.ev.filter((e) => cy.ev.includes(e));
  const cheaper = cx.price === cy.price ? null : cx.price < cy.price ? x : y;
  const cell = (s, c) => `<div class="col-g" style="gap:2px;min-width:0"><b class="h2">${K.peso(c.price)}</b><span class="q">${E(c.n)}</span>${cheaper === s ? `<span class="q rowf" style="gap:4px">${ic('check', 14)}Lower price</span>` : ''}</div>`;
  return `<div class="col-g" style="gap:16px">
<div class="g2">${compareHead(x)}${compareHead(y)}</div>
<div class="col-g" style="gap:6px">${lab('Package price')}<div class="g2">${cell(x, cx)}${cell(y, cy)}</div></div>
<div class="card pad col-g" style="gap:4px">${lab('Both')}<span>Verified · ${E(x.cat)}${evBoth.length ? ` · ${evBoth.join(', ')}` : ''}</span></div>
<div class="col-g" style="gap:6px">${lab('Where')}<div class="g2"><span>${E(x.city)}</span><span>${E(y.city)}</span></div></div>
${both.length ? `<div class="card pad col-g" style="gap:4px">${lab('Both include')}<span>${both.map(E).join(' · ')}</span></div>` : ''}
<div class="col-g" style="gap:6px">${lab('Only here')}<div class="g2">${only(cx.inc.filter((i) => !both.includes(i)))}${only(cy.inc.filter((i) => !both.includes(i)))}</div></div>
<div class="g2"><div>${a(btn('See shop', { icon: 'store' }), K.open(shopId(x)))}</div><div>${a(btn('See shop', { icon: 'store' }), K.open(shopId(y)))}</div></div>
</div>`;
}
const CMP_LEFT = shop('studio');
const CMP_RIGHT = [shop('lente'), shop('habi')];
const comparePanel = {
  id: `${P}compare`,
  kind: 'page',
  tab: 'Suppliers',
  title: 'Compare Photo &amp; Video',
  sub: 'Two suppliers, side by side',
  body: page(
    `<div class="rowf" style="flex-wrap:wrap"><span class="lab">Compare ${E(CMP_LEFT.n)} with</span>${K.select({ id: `${P}cmp-with`, options: CMP_RIGHT.map((s) => s.n), views: `${P}cmp` })}</div>`,
    `<div>${CMP_RIGHT.map((s, i) => K.view(`${P}cmp`, s.n, compareView(CMP_LEFT, s), i === 0)).join('')}</div>`,
    `<div class="ctr">${a(link('Find more Photo &amp; Video suppliers', 'search'), K.go('user:Suppliers'))}</div>`,
  ),
  footer: a(btn('Ask both', { icon: 'send', rank: 'main', cls: 'cta' }), K.open('user-start')),
};

export const panels = [
  ...SHOPS.map(shopPage),
  ...SHOPS.map(inquireSheet),
  ...liraCardSheets,
  datesSheet,
  reportSheet,
  boothPanel,
  storyPanel,
  guestReviewPanel,
  comparePanel,
];
