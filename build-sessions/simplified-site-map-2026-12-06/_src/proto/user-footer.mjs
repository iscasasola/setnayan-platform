// The public footer and what opens from it: the footer pages (For suppliers, For coordinators, About, Download, the legal
// pages) and the looks a person lands on from a link they were sent (a supplier's invite, the claim card, Fit check, a Locked
// QR, an event group chat). No tab of its own: the frame puts `footer` under every public screen.
// Words come from the shipped pages: reskin-footer.tsx, for-suppliers/_components/supplier-front-page.tsx,
// (shell)/for-coordinators, about, tl/about, download, terms, privacy, privacy/google-access, refunds, cookies, acceptable-use,
// i/[slug], vendor/claim/[token] (+ finalize), vendor/fit/[ref], vendor/lock/[token], samahan/chat/[threadId], samahan/chat/new.
import * as K from './kit.mjs';
import { pubHero } from '../house-lib.mjs';
const { a, btn, ib, st, row, rows, ic } = K;
const S = K.SAMPLE;
const TAB = 'Front page';

// ───────── small pieces (house classes only) ─────────
const col = (...p) => `<div class="col-g">${p.flat().join('')}</div>`;
/** A page's whole body: one block that never shrinks, so the page scrolls instead of squeezing. */
const page = (...p) => `<div class="col-g" style="flex:none;gap:24px">${p.flat().join('')}</div>`;
const sh = (title, more = '') => `<div class="shead"><h2>${title}</h2>${more}</div>`;
const para = (t) => `<p>${t}</p>`;
const q = (t) => `<p class="q">${t}</p>`;
const fine = (t) => `<div class="fine">${t}</div>`;
const lab = (t) => `<div class="lab">${t}</div>`;
const kv = (k, v) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`;
const card = (...p) => `<div class="card pad">${p.flat().join('')}</div>`;
const pic = (word, h = 150) => `<div class="ph photo" style="height:${h}px"><span class="pl">${word}</span></div>`;
const tick = (t, icon = 'check') => `<div class="rowf" style="align-items:flex-start"><span style="flex:none;display:inline-flex;padding-top:3px;color:var(--ink3)">${ic(icon, 16)}</span><span>${t}</span></div>`;
const ticks = (...t) => `<div class="col-g" style="gap:8px">${t.map((x) => tick(x)).join('')}</div>`;
const fact = (name, line, right = '') => `<div class="plan"><div class="t"><b>${name}</b>${line ? `<span>${line}</span>` : ''}</div>${right}</div>`;
const facts = (...f) => `<div>${f.join('')}</div>`;
const sect = (title, lede, ...parts) => col(sh(title), lede ? q(lede) : '', ...parts);
const main = (word, icon, ...act) => a(btn(word, { icon, rank: 'main', cls: 'cta' }), ...act);
const second = (word, icon, ...act) => a(btn(word, { icon, cls: 'cta' }), ...act);
const link = (word, icon, ...act) => a(btn(word, { icon, rank: 'link' }), ...act);
const center = (...p) => `<div class="rowf" style="justify-content:center;flex-wrap:wrap">${p.join('')}</div>`;

// ───────── the public footer (reskin-footer.tsx: Explore · Company · Legal, then the base line) ─────────
const fl = (word, act) => `<span class="q" style="display:flex;align-items:center;min-height:44px;color:var(--ink2)" ${act}>${word}</span>`;
const fgroup = (name, links) => `<div style="min-width:0">${lab(name)}${links.map(([w, act]) => fl(w, act)).join('')}</div>`;
export const footer = `<footer style="flex:none;display:flex;flex-direction:column;gap:16px;margin-top:16px;padding:20px 0 8px;border-top:1px solid var(--line)">
<div><b style="letter-spacing:.02em">Setnayan</b>${q('Plan it · Live it · Keep it. <i>Set na ’yan.</i>')}</div>
<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px">
${fgroup('Explore', [
    ['Prices', K.go('user:Pricing')],
    ['Suppliers', K.go('user:Suppliers')],
    ['Papic', K.go('user:Features')],
    ['Logo Maker', K.go('user:Features')],
    ['Articles', K.go('user:Articles')],
    ['Download app', K.open('user-o-download')],
  ])}
${fgroup('Company', [
    ['About', K.open('user-o-about')],
    ['Help center', K.go('user:Help')],
    ['For suppliers', K.open('user-for-suppliers')],
    ['For coordinators', K.open('user-o-for-coordinators')],
    ['For storytellers', K.go('user:Articles')],
    ['Plan your wedding', K.open('user-start')],
  ])}
${fgroup('Legal', [
    ['Privacy', K.open('user-o-privacy')],
    ['Terms', K.open('user-o-terms')],
    ['Refunds &amp; cancellations', K.open('user-o-refunds')],
    ['Cookie policy', K.open('user-o-cookies')],
    ['Acceptable use', K.open('user-o-acceptable-use')],
  ])}
</div>
<div class="q" style="display:flex;flex-direction:column;border-top:1px solid var(--line);padding-top:12px">
<span>© 2026 Setnayan · Made in the Philippines</span>
<span style="display:flex;align-items:center;min-height:44px" ${K.toast('This opens your email app.')}>Data Protection Officer · dpo@setnayan.com</span>
<span style="display:flex;align-items:center;gap:6px;min-height:44px;text-decoration:underline;text-underline-offset:3px" ${K.open('user-o-links')}>${ic('link', 14)}Links people receive</span>
</div>
</footer>`;

// ───────── /for-suppliers ─────────
const PLANS = [
  { n: 'Free', price: 'Free', line: 'Run your own clients. Found in search until your first inquiry.', note: 'Open your shop with the button below. No card needed.' },
  { n: 'Verified', price: 'Free', tag: 'Part of Free', line: 'We check your papers. Couples can find you. On the marketplace with the basics.', cta: 'Get verified', icon: 'badge-check' },
  { n: 'Plus', line: 'The starter business: every business tool.', cta: 'Start on Plus' },
  { n: 'Pro', line: 'The growing business: every business tool, no limit on services, people or branches.', cta: 'Start on Pro' },
  { n: 'Ultra', line: 'The big studio: every business tool, no limit on services, people or branches.', cta: 'Start on Ultra' },
];
const planCard = (p) =>
  card(
    col(
      `<div class="rowf"><b class="h2">${p.n}</b>${p.tag ? st(p.tag, 'ok') : ''}<span class="sp"></span><b>${p.price || `${K.price()} <small class="q">a month</small>`}</b></div>`,
      para(p.line),
      q('Plans are storage sizes with the same features. Each size and limit is read from the plan table.'),
      p.cta ? a(btn(p.cta, { icon: p.icon || 'arrow-right' }), K.go('sup:Today')) : q(p.note),
    ),
  );
const beat = (n, say, mean, word) => col(`<div><b>${n} / 3 · ${say}</b>${q(mean)}</div>`, pic(word, 120));

const forSuppliers = page(
  pubHero({ kick: 'For suppliers', h1: 'Run the business you already have.', sub: 'Your clients, quotes and dates. One free place.', photo: 'a florist setting a long table', short: true }),
  col(fine('No card needed.'), fine('No fee on clients you bring. Every booking includes a Setnayan gift for your couple.')),
  sect(
    'A couple finds your card.',
    'It already knows their date, their venue and their guest count.',
    para('<b>This is a couple planning their event.</b> These are four suppliers’ cards.'),
    beat(1, 'A couple picks Sat 19 Dec.', 'Lumen Studio is booked that day. Its card steps aside.', 'the date pick · one card leaves the row'),
    beat(2, 'They invite 120 guests.', 'Casa Lirio Catering shows its price for 120 guests by itself.', 'the guest count · the caterer’s price changes'),
    beat(3, 'Their venue is in Makati.', 'Each card shows how far it is from their venue.', 'the venue · each card’s distance changes'),
    `<b class="h3">Badges you earn</b>`,
    q('Earned from real bookings. Never bought.'),
  ),
  sect('Your page answers before you do.', 'Dates, reviews and events, at one address.', pic('a shop page · check a date', 150), fine('Reviews come only from completed bookings.')),
  sect(
    'The clients you bring stay yours.',
    'Start free.',
    para('<b>Two couples book you.</b> One you brought. One found you on Setnayan.'),
    facts(fact('Clients you bring', 'Clients you bring carry no fee.', '<div class="p">No fee</div>'), fact('Clients Setnayan brings', 'Read from the live fee table. Shown in full before you agree to any booking.')),
    q('Free only for the supplier who brings the couple in first.'),
  ),
  sect(
    'The day your papers come through.',
    'Open today, even without permits.',
    pic('open your shop · your clients', 130),
    facts(fact('Today', 'Open your shop. Bring your clients.', st('Free', 'ok')), fact('Verified', 'We check your papers. Couples can find you.', st('Free', 'ok'))),
    `<b class="h3">Try it. Leave anytime.</b>`,
    ticks('Free to open. No card.', 'Leave anytime, from Profile.'),
  ),
  sect(
    'Tools made for your trade.',
    '',
    `<div class="g2">${col(pic('the Papic camera', 96), `<div><b>Papic challenge</b> ${st('Paid', 'q')}${q('Photo games for the guests.')}</div>`)}${col(pic('the 3D plan', 96), `<div><b>3D plan</b> ${st('Paid', 'q')}${q('Your booth inside the couple’s 3D plan.')}</div>`)}</div>`,
    `<div class="rowf"><span style="flex:1;min-width:0">Your Toolkit, ready to use.</span>${a(btn('See all', { icon: 'layout-grid' }), K.open('user-o-toolkit'))}</div>`,
  ),
  sect(
    'A gift you hand your couple.',
    'Something you could not offer alone.',
    pic('a gift box opens · a Papic ticket rises out', 130),
    card(kv('Gift packs', K.price()), q('The gifts on sale and their prices are read from the live price table.')),
    fine('Every booking includes one.'),
  ),
  sect(
    'When you outgrow free.',
    'No hurry.',
    `<div class="rowf">${lab('Plan')}<span class="sp"></span>${K.select({ id: 'user-o-fs-plan', options: PLANS.map((p) => p.n), on: 'Verified', views: 'user-o-fs-plan' })}</div>`,
    PLANS.map((p) => K.view('user-o-fs-plan', p.n, planCard(p), p.n === 'Verified')).join(''),
    fine('No plan limits your inquiries.'),
    center(link('Couple pricing', 'arrow-right', K.go('user:Pricing')), link('For coordinators', 'arrow-right', K.open('user-o-for-coordinators'))),
  ),
  `<div class="pclose"><h2>Open your shop.</h2>${fine('Then make your first service card. Free.')}</div>`,
);

const SHELVES = [
  ['Widgets', 'Every widget for your shop'],
  ['Payment plans', 'Ready-made schedules for a booking'],
  ['Availability', 'Ready-made calendars'],
  ['QR designs', 'Shortlist, Check a date, My page, Booked, Crew, Review'],
  ['Graphs', 'Your numbers, drawn'],
  ['Badges', 'Earned from real bookings'],
];

// ───────── /for-coordinators ─────────
const forCoordinators = page(
  pubHero({ kick: 'For coordinators', h1: 'Your business’s new home.', sub: 'Run every client’s event from one screen.', photo: 'a coordinator as the guests are seated', short: true }),
  col(para('You’ve always run other people’s big days.'), fine('No card needed.')),
  sect('We know running other people’s days is hard.', '', para('You hold the whole day together, and nobody sees it. We built the place where your work is seen, and where your business lives.')),
  sect(
    'One screen for every client’s event',
    'One login opens every event you run.',
    pic('every event side by side', 130),
    para('Every event you were given access to sits side by side, with what needs you on top.'),
    para('Your clients get the guest list, seat plan, Event Hub and schedule at no cost.'),
    fine('No subscription needed. Your clients start free.'),
  ),
  sect(
    'You can’t be left out',
    'The hosts open each part of their event to you.',
    facts(fact('Each part', 'The hosts decide: edit, view or off.'), fact('Stays with the hosts', 'Publishing the seat plan and sending the first invitation.')),
  ),
  sect('On the day, you move the show forward', 'Part by part, from your phone.', pic('the show, part by part', 130), para('Every guest’s screen follows as you move the show. The hosts can move it too.')),
  sect(
    'Bring your clients',
    'Their event starts with you already on it.',
    facts(fact('Your code', 'One Booked code for each client.'), fact('Their event', 'Made on the scan, with you booked on it.')),
    q('You fill in the deal once. One code, for that client only.'),
  ),
  sect(
    'Your shop',
    'A shop page, service cards and a calendar, like any supplier’s.',
    para('Your shop works like any supplier’s. Badges on a card are earned from real bookings, never bought.'),
    q('A sample card and calendar. Hosts see free days, never who booked.'),
    `<div>${link('For suppliers', 'arrow-right', K.open('user-for-suppliers'))}</div>`,
  ),
  col(
    lab('Trusted partners'),
    sh('Invite the suppliers you trust.'),
    q('Suppliers who join show on your shop page, under Trusted by.'),
    rows(row({ t: 'Name your shop', s: 'The coordination services come first.', lead: `<span class="av">1</span>` }), row({ t: 'Add your first service card', lead: `<span class="av">2</span>` }), row({ t: 'Share your link', s: 'With the suppliers you trust.', lead: `<span class="av">3</span>` })),
    fine('Only invite those you trust.'),
  ),
);

// ───────── /about (English) and /tl/about (the Tagalog switch). /our-story forwards to /about: no panel of its own. ─────────
const ABOUT = {
  English: {
    key: 'en', kick: 'About Setnayan', sub: 'One place for the whole event.', start: 'Start planning · free', startFine: 'No card required to begin.',
    intro: 'Setnayan (SET-na-yan, from the Tagalog “I-set na ’yan”: “let’s get that set”) is one place for the whole event: plan it, hire verified local suppliers, and capture the day so every guest can find the photos they’re in.',
    facts: [
      ['Built in the Philippines', 'For the way Filipino families plan, with prices in pesos.'],
      ['Planning is free', 'You pay just for the premium tools you choose to add.'],
      ['You pay suppliers directly', 'Setnayan never holds the money between you and a supplier.'],
      ['In your language', 'English-primary, with Taglish.'],
    ],
    softTitle: 'Software, not an agency',
    soft: 'Setnayan isn’t a wedding coordinator. It’s the toolkit: planning tools, verified suppliers you message directly, and services for the day. Everything you create is gathered into Memories.',
    how: 'How it works', pricing: 'See transparent pricing', faqTitle: 'Frequently asked', faqMore: 'The full help center',
    faq: [
      ['What is Setnayan?', 'A Philippines-first platform for life’s events: one free account to plan each one and run the day. Everything you make gathers into your Memories.'],
      ['Is Setnayan free for couples?', 'Starting is free, with no card. Optional paid plans and services are priced individually. You only pay for what you choose to add.'],
      ['Who do I pay when I book a supplier?', 'You pay your supplier directly, and Setnayan never touches that money.'],
      ['Where does Setnayan operate?', 'In the Philippines: Metro Manila, Cebu, Davao, and any city Filipino suppliers serve.'],
    ],
    faqNote: '',
    close: 'Start planning — free.', closeLine: 'Build your guest list, sketch your seating and budget, and browse verified Filipino suppliers.', browse: 'Browse suppliers',
  },
  Tagalog: {
    key: 'tl', kick: 'Tungkol sa Setnayan', sub: 'Isang lugar para sa buong event.', start: 'Magsimula · libre', startFine: 'No card needed para magsimula.',
    intro: 'Ang Setnayan (SET-na-yan, galing sa Tagalog na “I-set na ’yan”) ang isang lugar para sa buong event: i-plan ito, mag-hire ng verified local suppliers, at i-capture ang araw para mahanap ng bawat guest ang mga litratong kasama sila.',
    facts: [
      ['Gawa sa Pilipinas', 'Para sa paraan ng pag-plan ng mga Pinoy, presyo sa piso.'],
      ['Free ang simula', 'Babayaran mo lang ang premium tools na gusto mong i-add.'],
      ['Direkta mong binabayaran ang suppliers', 'Hindi hinahawakan ng Setnayan ang pera sa pagitan mo at ng supplier.'],
      ['Sa wika mo', 'English-primary, with Taglish.'],
    ],
    softTitle: 'Software, not an agency',
    soft: 'Hindi wedding coordinator ang Setnayan. Toolkit ’to: planning tools, verified Pinoy suppliers na direkta mong ma-message, at services para sa araw mo. Naiipon ang lahat ng ginawa mo sa Memories.',
    how: 'How it works', pricing: 'Tingnan ang pricing', faqTitle: 'Mga madalas itanong', faqMore: 'Help center',
    faq: [
      ['Ano ang Setnayan?', 'Ang lugar para i-plan, i-live at i-keep ang bawat Pinoy event. Gawa at pinapatakbo sa Pilipinas.'],
      ['Free ba ang Setnayan para sa couples?', 'Free ang simula: schedule, budget, guest list, seat plan at mood board. Babayaran mo lang ang gusto mong i-add; nasa Pricing page ang presyo.'],
      ['Sino ang binabayaran ko kapag nag-book ako ng supplier?', 'Ang supplier mismo, direkta. Hindi kailanman hinahawakan ng Setnayan ang pera sa pagitan ng host at supplier.'],
      ['Supported ba ang mga Pinoy wedding traditions?', 'Oo. Supported ang Catholic, Civil, INC, Christian, Muslim, Cultural at Mixed na seremonya, at ang buong Pinoy entourage.'],
      ['Saan gumagana ang Setnayan?', 'Sa Pilipinas: Metro Manila, Cebu, Davao, at kahit saan may Pinoy supplier na nagse-serve.'],
    ],
    faqNote: 'Nasa English pa ang buong help center.',
    close: 'Start planning — free.', closeLine: 'Gawin ang guest list mo, i-sketch ang seating at budget, at mag-browse ng verified Pinoy suppliers.', browse: 'Browse suppliers',
  },
};
const aboutView = (w) => {
  const faq = `user-o-about-faq-${w.key}`;
  return page(
    pubHero({ kick: w.kick, h1: 'Set na ’yan. Plan it · Live it · Keep it.', sub: w.sub, short: true }),
    col(main(w.start, 'arrow-right', K.open('user-start')), fine(w.startFine)),
    para(w.intro),
    facts(...w.facts.map(([n, l]) => fact(n, l))),
    col(sh(w.softTitle), q(w.soft), `<div class="rowf" style="flex-wrap:wrap">${a(btn(w.how), K.go('user:Features'))}${a(btn(w.pricing), K.go('user:Pricing'))}</div>`),
    col(
      sh(w.faqTitle, `<span ${K.go('user:Help')}>${w.faqMore}</span>`),
      `<div>${K.select({ id: faq, options: w.faq.map(([x]) => x), views: faq })}</div>`,
      w.faq.map(([x, ans], i) => K.view(faq, x, card(`<b>${x}</b>${para(ans)}`), i === 0)).join(''),
      w.faqNote ? q(w.faqNote) : '',
    ),
    `<div class="pclose"><h2>${w.close}</h2>${fine(w.closeLine)}<div>${link(w.browse, 'arrow-right', K.go('user:Suppliers'))}</div></div>`,
  );
};
const about = `<div class="rowf" style="flex:none"><span class="sp"></span>${ic('languages', 18)}${K.pills('user-o-about-lang', ['English', 'Tagalog'])}</div>${Object.entries(ABOUT)
  .map(([lang, w], i) => K.view('user-o-about-lang', lang, aboutView(w), i === 0))
  .join('')}`;

// ───────── /download ─────────
const download = page(
  pubHero({ kick: 'Download', h1: 'Setnayan, on your Mac.', sub: 'The desktop app is for streaming your event with Live Watch. Planning needs no install.', photo: 'the app window', short: true }),
  col(
    main('Download for Mac', 'download', K.toast('Prototype: the Mac download starts here.')),
    second('Download for Windows', 'download', K.toast('Prototype: the Windows download starts here.')),
    fine('For Apple-silicon Macs and Windows 10/11. The file size and the release date are read from the release.'),
    center(link('Use it on the web instead', 'globe', K.go('user:Front page'))),
  ),
  card(`<b>On a phone or tablet?</b>${para('Open setnayan.com in your browser and add it to your home screen.')}${q('It then opens like an app, from its own icon.')}`),
  q('Streaming Live Watch from this computer needs an Apple-silicon Mac on macOS 14 or later with the Safari 26 update, or Windows 10/11 with hardware video encoding. Older computers can stream with OBS instead.'),
  col(
    sh('Install'),
    rows(
      row({ t: 'Download', s: 'It lands in your Downloads folder.', lead: `<span class="av">1</span>` }),
      row({ t: 'Open the .dmg', s: 'Double-click the file.', lead: `<span class="av">2</span>` }),
      row({ t: 'Drag to Applications', s: 'Drop the Setnayan icon onto the shortcut.', lead: `<span class="av">3</span>` }),
      row({ t: 'Open it', s: 'Sign in once. It remembers you next time.', lead: `<span class="av">4</span>` }),
    ),
  ),
  col(
    sh('Good to know'),
    K.pills('user-o-dl-know', ['First launch', 'Live Watch'], 'First launch'),
    K.view('user-o-dl-know', 'First launch', card(`<b>First launch</b>${para('The first time, macOS may ask once to confirm you downloaded it from the internet: click Open.')}${para('On Windows, SmartScreen may ask once the first time you run it: click More info, then Run anyway.')}`), true),
    K.view(
      'user-o-dl-know',
      'Live Watch',
      card(col(`<b>Live Watch system requirements</b>`, q('Only for streaming with Live Watch. Planning needs no install.'), ticks('Apple-silicon Mac (M1 or newer) on macOS 14 or later, with the Safari 26 update', 'Or Windows 10/11 with hardware video encoding', 'An internet connection: it opens your account in a native window'), q('On an Intel Mac, or an older macOS? Use OBS or setnayan.com instead.'))),
    ),
  ),
);

// ───────── the legal pages: the shipped headings, one or two plain lines under each ─────────
const toPage = (word, id) => a(row({ t: word, chev: true }), K.open(id));
const toHelp = a(row({ t: 'Help center', chev: true }), K.go('user:Help'));
const legal = ({ title, meta, sections, related, note = '' }) =>
  page(
    col(`<h1 class="hero-n">${title}</h1>`, q(meta)),
    note ? q(note) : '',
    ...sections.map(([h, line, extra = '']) => col(`<h2 class="h2">${h}</h2>`, para(line), extra)),
    col(lab('Related'), rows(...related)),
  );

const terms = legal({
  title: 'Setnayan terms of service',
  meta: 'Effective Oct 23, 2026 · last updated Oct 25, 2026 · governed by the laws of the Republic of the Philippines',
  sections: [
    ['Who we are', 'Setnayan is a Philippines-first life-events platform. These terms are an agreement between you and Setnayan’s operator.'],
    ['Eligibility', 'You must be at least 18 years old to create a Setnayan account. Event guests of any age may interact with an event they’re invited to, under the host’s responsibility.'],
    ['Your account', 'You’re responsible for keeping your login credentials safe and for activity under your account. You can ask us to delete your account at any time.'],
    ['Acceptable use', 'Your use of Setnayan must follow our acceptable use and community guidelines. In short: nothing illegal, abusive, infringing, or harmful.'],
    ['Payments, pricing &amp; receipts', 'All Setnayan services are quoted before payment. You only pay what you’ve agreed to. Pricing is in Philippine pesos.'],
    ['Content you create', 'You own the content you put into Setnayan: guest lists, event details, photos, palettes, messages, and the like.'],
    ['Live Watch, YouTube &amp; your broadcast', 'Live Watch uses YouTube API Services. By using Live Watch you agree to be bound by the YouTube Terms of Service.'],
    ['Your information &amp; the content you share', 'Setnayan is a self-service platform. The information you put in is self-provided, and yours to keep accurate.'],
    ['Suppliers', 'Supplier profiles are published only when you choose to make them visible. You must accurately represent your business, services, and prices.'],
    ['Service availability', 'Setnayan is provided “as is” and “as available”. We may add, change, or remove features over time.'],
    ['Disclaimers &amp; liability', 'To the fullest extent permitted by Philippine law, our liability is limited as this section sets out. We aren’t liable for your dealings with third-party suppliers.'],
    ['Suspension &amp; termination', 'You may stop using Setnayan and close your account at any time. We may suspend or terminate access if you breach these terms.'],
    ['Governing law &amp; disputes', 'These terms are governed by the laws of the Republic of the Philippines. We’d much rather resolve any concern directly: please reach the help center first.'],
    ['Changes to these terms', 'We may update these terms. Material changes are announced by in-app notification before they take effect.'],
    ['Contact', 'Questions about these terms? Reach us via the help center. For data and privacy matters, contact our Data Protection Officer.'],
  ],
  related: [toPage('Privacy policy', 'user-o-privacy'), toPage('Acceptable use policy', 'user-o-acceptable-use'), toPage('Refund policy', 'user-o-refunds'), toHelp],
});

const privacy = legal({
  title: 'How we handle your data',
  meta: 'Effective May 13, 2026 · last updated Nov 3, 2026 · subject to RA 10173 (Philippines Data Privacy Act)',
  note: 'This drawing keeps the main headings. The full page has every section.',
  sections: [
    ['Data Protection Officer', 'Setnayan’s Data Protection Officer is reachable at dpo@setnayan.com, for requests under RA 10173: access, correction, blocking, erasure and complaints.'],
    ['Self-declared information (and what we verify)', 'Most of what we hold about an account is self-declared. We do not require a government ID, except from a supplier who asks to be verified.'],
    ['What we collect', 'Account info, the event data you create, the messages you send in the in-app chat, and payment metadata.'],
    ['Google user data', 'All the ways Setnayan connects to a Google account are your choice. You can use Setnayan with an email address and never connect Google at all.', rows(toPage('What connecting Google does', 'user-o-google-access'))],
    ['Biometric data (facial recognition)', 'Optional features can match you to event photos from a selfie you choose to provide. You can withdraw that consent.'],
    ['Photos and videos: location data and guest capture', 'An original file can carry the device metadata a camera records. Originals are stored privately.'],
    ['What we do not collect', 'No precise location for advertising, no advertising identifiers, no third-party cookies and no cross-site tracking signals.'],
    ['Supplier identity masking', 'When you chat with a supplier, the supplier sees only your event display name and date, unless you choose to share more.'],
    ['How long we keep things', 'Different kinds of data have different lifespans, and two of them are set by law. The whole schedule is on this page.'],
    ['If there is a data breach', 'If a breach happens that the law requires us to report, we tell the National Privacy Commission and the people affected, as RA 10173 requires.'],
    ['Your rights (RA 10173)', 'Access, correction, erasure and withdrawing consent. You can download an archive of your data from your profile.'],
    ['Subprocessors', 'The services that run Setnayan for us: the database, hosting, storage, email and error monitoring are each named here.'],
    ['Contact', 'For privacy questions or RA 10173 requests, message us via the help center with the subject “Privacy”.'],
  ],
  related: [toPage('Cookie policy', 'user-o-cookies'), toPage('Terms of service', 'user-o-terms'), toHelp],
});

const googleAccess = legal({
  title: 'What connecting Google does',
  meta: 'Setnayan · last reviewed Aug 9, 2026 · a plain summary of the two optional Google connections',
  sections: [
    ['The short version', 'Setnayan offers two optional connections to a Google account. Both are off by default, asked for only when you use the feature, and either can be disconnected at any time.'],
    ['YouTube: broadcasting the ceremony', 'So Live Watch can set up the live broadcast of a ceremony and put the player on the event page. Broadcasts are always created unlisted.'],
    ['Google Drive: photos in a folder you own', 'So photos are copied into folders Setnayan creates in a Drive the couple owns. We cannot see, read, edit or delete anything else in the Drive.'],
    ['Disconnecting', 'Open the page for the feature and use its Disconnect button, or revoke Setnayan from your Google Account permissions page.'],
    ['Limited Use', 'Our use of information received from Google APIs adheres to the Google API Services User Data Policy, including the Limited Use requirements.'],
    ['The full detail', 'This page is a summary. The complete disclosure is in our privacy policy.'],
  ],
  related: [toPage('Privacy policy', 'user-o-privacy')],
});

const refunds = legal({
  title: 'Refunds &amp; cancellations',
  meta: 'Effective Oct 23, 2026 · governed by Philippine law (incl. RA 7394, the Consumer Act)',
  sections: [
    ['The short version', 'What you buy from Setnayan is not refunded. If you paid for a service and then cannot use it, we turn what you paid into Papic credits for your event.'],
    ['When a service can’t be used', 'Tell us when a service you paid for can’t be used. If you haven’t used it yet, it can wait for your next event; otherwise we add Papic credits worth what you paid.'],
    ['Charged twice or by mistake', 'A charge made twice or in error is our mistake, not a purchase. Tell us and we return the extra payment to the GCash or bank account it came from.'],
    ['How to tell us', 'Open the help center and tell us the order reference and what went wrong. We check the order and reply with what we will do.'],
    ['Supplier bookings are different', 'When you book a supplier through Setnayan, you pay the supplier directly. A supplier’s reservation fee, refunds and cancellation terms are their own, shown before you book.'],
    ['Free &amp; granted orders', 'An order given free or as a grant involved no payment, so there is nothing to convert.'],
    ['Your rights', 'Nothing in this policy takes away a right Philippine law gives you, including under the Consumer Act of the Philippines (RA 7394).'],
    ['Receipts', 'Every paid order has an in-app transaction receipt on its order page.'],
    ['Questions', 'Reach us any time via the help center.'],
  ],
  related: [toHelp, toPage('Terms of service', 'user-o-terms')],
});

const cookies = legal({
  title: 'Cookies &amp; browser storage',
  meta: 'Effective Oct 22, 2026 · last updated Oct 23, 2026 · subject to RA 10173 (Philippines Data Privacy Act)',
  sections: [
    ['The short version', 'Setnayan uses essential cookies only: the ones that sign you in, keep the service secure, remember an invitation pass, and remember choices you make.'],
    ['Signing in', 'If you sign in with Google or Apple, you go to their page for a moment; any cookies there are theirs, under their own policies.'],
    ['Invitations and guests', 'Your signed guest pass for an invitation, so the page knows which seat is yours.'],
    ['Event screens and your choices', 'Pairs a venue screen with an event, and remembers your Appearance choice (light or dark).'],
    ['Setnayan staff', 'Switches and one-time notices for Setnayan staff only. Never set for anyone else.'],
    ['Keeping view counts honest', 'These cookies only stop the same browser being counted twice. They are never used for advertising or to follow you to other sites.'],
    ['Counting visits: no cookie', 'We also count how many people open Setnayan each day. This sets no cookie and stores nothing in your browser.'],
    ['Browser storage', 'Setnayan keeps things in your browser’s own storage so pages load quickly and work offline. This stays on your device.'],
    ['What we do NOT use', 'No analytics cookies. No advertising or retargeting cookies. No cross-site tracking, and no data brokers.'],
    ['Removing cookies', 'You can clear cookies and site data for Setnayan in your browser settings at any time. Clearing them signs you out.'],
  ],
  related: [toPage('Privacy policy', 'user-o-privacy')],
});

const acceptableUse = legal({
  title: 'Acceptable use &amp; community guidelines',
  meta: 'Effective Jun 30, 2026 · last updated Oct 25, 2026 · part of the Setnayan terms of service',
  sections: [
    ['Who this covers', 'These rules apply to everyone who uses Setnayan: couples and event hosts, suppliers, and the guests who upload photos and clips at an event.'],
    ['Content that isn’t allowed', 'Don’t upload, post, or share content that is illegal, sexualizes anyone under 18, is pornographic or graphically violent, or harasses anyone.'],
    ['The NSFW filter is always on', 'For event Memories and capture services like Papic, our not-safe-for-work filter is enabled by default and cannot be turned off.'],
    ['Guest captures &amp; consent', 'Event capture features are for the event they belong to. Don’t photograph or share images of someone who has asked not to be.'],
    ['Don’t abuse the platform', 'No scraping or automated access without our written permission. No probing or attacking our systems or other users’ accounts.'],
    ['Supplier conduct', 'Represent your business, services, and prices accurately. Don’t pressure couples for personal details they haven’t given.'],
    ['Reporting &amp; takedown', 'If you see something that breaks these rules, report it through the help center. Rights-holders can use the same channel for takedown requests.'],
    ['Enforcement', 'Depending on severity, we may remove content, issue a warning, suspend a feature, or suspend and close an account.'],
    ['Changes', 'We may update these guidelines as the product grows. Material changes are announced in-app before they take effect.'],
  ],
  related: [toPage('Terms of service', 'user-o-terms'), toHelp],
});

// ───────── links for other people: ONE look (door-shell.tsx): who sent it · what it is · one main button ─────────
const door = ({ logo = '', eyebrow, icon = '', title, sub = '' }, ...parts) =>
  `<div class="col-g" style="flex:none;gap:20px;padding-top:8px">${col(
    logo ? `<div class="ph" style="width:64px;height:64px"><span class="pl">${logo}</span></div>` : '',
    `<div class="lab rowf" style="gap:6px">${icon ? ic(icon, 14) : ''}<span>${eyebrow}</span></div>`,
    `<h1 class="hero-n">${title}</h1>`,
    sub ? para(sub) : '',
  )}${parts.flat().join('')}</div>`;
const signIn = (word) => center(link(word, 'log-in', K.open('user-signin')));
const perks = (...p) => col(lab('What you get'), `<div class="col-g" style="gap:8px">${p.map((x) => tick(x, 'sparkles')).join('')}</div>`);

// /i/[slug]: ANOTHER SUPPLIER'S invite link (SupplierInviteDoor). It opens a shop; it is not a guest's invitation.
const inviteDoor = door(
  { eyebrow: 'Invited by a supplier', icon: 'handshake', title: '<b>Studio Uno</b> invited you', sub: 'You’ll show on their page as a trusted partner.' },
  card(col(`<div><b>Studio Uno</b> <span class="q">· Photo &amp; Video</span></div>`, q('Joining makes you partners at once'), q('Free. Tools for your own clients.'))),
);

// /vendor/claim/[token] (+ its finalize step): the card from a host's own link, or from the Setnayan team.
const CLAIM = 'user-o-claim';
const claimFromHost = door(
  { eyebrow: 'Host invite', icon: 'mail', title: `<b>${S.event}</b> invited you to claim your free Setnayan profile.`, sub: `They’ve added you as their <b>Catering</b> for their wedding on <b>${S.date}</b>.` },
  col(lab('What they’ve recorded'), card(kv('Business', S.shop.n), kv('Service', S.shop.cat), kv('Who they talk to', S.shop.owner), kv('Phone', '0917 555 0142')), q('Package &amp; payment details stay private until you finish signup.')),
  perks('A free supplier page, found by your own link and QR', `Chat with ${S.event} in-app`, 'Calendar + payments + contracts tracking', 'No upfront cost · no credit card required'),
);
const claimFromTeam = door(
  { eyebrow: 'Your invite', icon: 'gift', title: `Your shop is ready, <b>${S.shop.n}</b>.`, sub: 'Set up for you by the Setnayan team as a <b>Catering</b>. Claim it to add your photos, services and prices.' },
  col(lab('Your offer'), card(kv('Plan', 'On your invite, with its end date'), kv('Portfolio photos', 'Yours to keep'), kv('Booking fee', 'Read from the live fee table')), q('Nothing to pay, nothing renews by itself.')),
  perks('A free supplier page, found by your own link and QR', 'Chat with couples in-app', 'Calendar + bookings dashboard', 'No upfront cost · no credit card required'),
);
const claimBody =
  K.step(CLAIM, 1, `<div class="rowf" style="flex:none">${lab('This link came')}<span class="sp"></span>${K.pills('user-o-claim-from', ['From a host', 'From Setnayan'])}</div>${K.view('user-o-claim-from', 'From a host', claimFromHost, true)}${K.view('user-o-claim-from', 'From Setnayan', claimFromTeam)}`) +
  K.step(
    CLAIM,
    2,
    door(
      { eyebrow: 'Claim', icon: 'link', title: 'Connecting your Setnayan profile', sub: 'When all goes well you never see this step: it forwards you to your shop.' },
      col(tick(`Your shop is ready: <b>${S.shop.n}</b>`), tick(`${S.event}’s event is linked to it`)),
      col(lab('When it cannot finish, it says why'), rows(row({ t: 'This link was already used.', s: 'Someone has already joined with it.' }), row({ t: 'This link is for a supplier account.', s: 'A personal account cannot claim a shop.' }), row({ t: 'Couldn’t finish connecting.', s: 'Nothing was changed and your link still works.' }))),
    ),
  );
const claimFooter =
  K.step(CLAIM, 1, col(main('Claim &amp; sign up', 'user-plus', K.next(CLAIM, 2)), second('Sign in &amp; claim', 'log-in', K.open('user-signin')), center(link('I’m not this supplier', 'x', K.toast('Invite declined. We won’t follow up.', { then: 'close' }))))) +
  K.step(CLAIM, 2, main('Go to your shop', 'store', K.go('sup:Today')));

// /vendor/fit/[ref]: a supplier's Fit check QR, opened by a host.
const FIT = 'user-o-fit';
const fitShop = S.suppliers.find((x) => x.n === 'Hardin Florals');
const check = (icon, word) => `<div class="rowf" style="min-height:44px">${ic(icon, 18)}<span style="flex:1;min-width:0">${word}</span><span style="display:inline-flex;color:var(--ok)">${ic('check', 18)}</span></div>`;
const fitBody = door(
  { logo: 'logo', eyebrow: 'Fit check', icon: 'sparkles', title: fitShop.n, sub: `${fitShop.cat} · ${S.city}<br>Starts at ${K.peso(fitShop.quote)}` },
  K.step(FIT, 1, para(`Sign in to check whether ${fitShop.n} fits your event’s date, venue, and budget, and add them to your shortlist.`)),
  K.step(
    FIT,
    2,
    col(
      `<div class="rowf">${lab('Check against your event')}<span class="sp"></span>${K.select({ id: 'user-o-fit-event', options: [S.eventPlain] })}</div>`,
      `<div class="rowf" style="flex-wrap:wrap">${st('Fits', 'ok')}<b>${fitShop.n} fits ${S.event}.</b></div>`,
      `<div class="card rows" style="padding:0 14px">${check('calendar-check-2', 'Free on your date')}${check('navigation', 'Reaches your venue')}${check('wallet', 'Within your budget')}</div>`,
      fine('Flags are a heads-up, not a block. You can always add and decide later.'),
    ),
  ),
);
const fitFooter =
  K.step(FIT, 1, col(main('Sign up free &amp; check the fit', 'sparkles', K.next(FIT, 2)), signIn('I already have an account'))) +
  K.step(FIT, 2, main('Add to my shortlist', 'check', K.go('host:Today'), K.toast(`${fitShop.n} is in your shortlist`)));

// /vendor/lock/[token]: a supplier's Locked QR, opened by a host. The deal is the sample's own (Lira Catering).
const LOCK = 'user-o-lock';
const lockShop = S.suppliers.find((x) => x.n === S.shop.n);
const lockBody = door(
  { logo: 'logo', eyebrow: `${lockShop.cat} · ${S.type}`, icon: 'lock', title: lockShop.n },
  col(lab('The deal'), card(kv('Total', K.peso(lockShop.agreed)), kv('First payment received', `<span style="color:var(--ok)">${K.peso(lockShop.paid)}</span>`), kv('Wedding date', S.date))),
  col(
    lab('Payment schedule'),
    rows(
      row({ t: 'Reservation fee', s: 'Paid Oct 2', eb: K.peso(lockShop.paid) }),
      row({ t: 'Second payment', s: 'Due Dec 9', eb: K.peso(S.money.nextDue) }),
      row({ t: 'Final balance', s: 'Due Dec 11', eb: K.peso(lockShop.agreed - lockShop.paid - S.money.nextDue) }),
    ),
  ),
  col(lab('What you availed'), para('Wedding buffet · 5 mains. Waiters and setup.')),
  K.step(LOCK, 1, para(`Create your free Setnayan plan to lock in ${lockShop.n} and track this payment schedule.`)),
  K.step(LOCK, 2, col(lab('Lock into which event?'), `<label class="opt on"><input type="radio" name="user-o-lock-event" checked><span style="min-width:0"><b>${S.event}</b><span class="q" style="display:block">${S.date}</span></span></label>`)),
);
const lockFooter =
  K.step(LOCK, 1, col(main('Sign up free &amp; lock it in', 'lock', K.next(LOCK, 2)), signIn('I already have an account'))) +
  K.step(LOCK, 2, main('Lock it in', 'lock', K.go('host:Today'), K.toast(`${lockShop.n} is locked in. Find them under Suppliers.`)));

// /samahan/chat/[threadId]: ONE event group chat, the same address for a host, the coordinator, a guest and a supplier.
const GRP = 'user-o-grp';
const me = (t) => `<div style="align-self:flex-end;max-width:84%;padding:8px 12px;border-radius:var(--r-md);background:var(--wash)">${t}</div>`;
const them = (who, t) => `<div class="card" style="align-self:flex-start;max-width:84%;padding:8px 12px">${lab(who)}${t}</div>`;
const quiet = (t) => `<div class="q" style="align-self:center;text-align:center">${t}</div>`;
const chatCard = (kind, inner) => `<div class="card col-g" style="align-self:flex-end;width:88%;padding:12px 14px;gap:6px">${lab(kind)}${inner}</div>`;
const MSGS = [
  quiet('Dec 5'),
  them('Paolo', `Call time for the entourage is 1:00 PM at ${S.venue}.`),
  them(`Lira · ${S.shop.n}`, 'Our crew arrives at 12:30 PM to set up the buffet.'),
  quiet('Today'),
  me('Daniel, please bring the rings. Bea has the veil and the cord.'),
  them('Daniel', 'Got it. See you all on Saturday!'),
];
const person = (n, kind) => K.item(row({ t: n, s: kind, lead: `<span class="av">${n.split(' ').map((x) => x[0]).slice(0, 2).join('')}</span>` }));
const PEOPLE = [['Carmina Reyes', 'Host · you'], ['Paolo Santos', 'Host'], [`Lira Mendoza · ${S.shop.n}`, 'Supplier'], ['Daniel Ramos', 'Guest'], ['Bea Villanueva', 'Guest']];
const MORE = [['Miguel Santos', 'Guest'], ['Jun Ramos · Studio Uno', 'Supplier']];
const candidate = ([n, kind], i) =>
  `<div class="row"><div class="t"><b>${n}</b><span>${kind}</span></div><input type="hidden" id="${GRP}-c${i}" value="${n}">${a(btn(`<span id="${GRP}-cw${i}">Add</span>`, { icon: 'plus' }), K.add(`${GRP}-people`, `${GRP}-c${i}`, `${GRP}-ptpl`), 'data-at="end"', K.set(`${GRP}-cw${i}`, 'Added'), K.toast(`${n.split(' ·')[0]} is in the group`))}</div>`;
const groupChat = {
  id: 'user-o-samahan-chat', kind: 'page', tab: TAB, title: 'Day-of crew', sub: `${K.count(`${GRP}-people`)} inside · made by Carmina`,
  action: a(ib('users'), K.open('user-o-samahan-people'), 'aria-label="Who is in this group"'),
  // Newest first in the source and drawn bottom-up, so the chat opens on its latest message and a sent line shows at once.
  body: `<div data-list="${GRP}-msgs" style="flex:1;min-height:0;overflow-y:auto;display:flex;flex-direction:column-reverse;gap:8px">${[...MSGS].reverse().join('')}</div>${K.tpl(`${GRP}-bubble`, K.item(me('{{v}}')))}`,
  footer: `<div class="rowf">${a(ib('plus', 'fill'), K.open('user-o-samahan-plus'), 'aria-label="Decision, poll and more"')}<div style="flex:1;min-width:0">${K.input({ id: `${GRP}-in`, placeholder: 'Message Day-of crew', enter: `${GRP}-send` })}</div>${a(ib('send', 'fill'), `id="${GRP}-send"`, K.add(`${GRP}-msgs`, `${GRP}-in`, `${GRP}-bubble`), 'aria-label="Send"')}</div>`,
};
const plusTool = (t, s2, icon, tplId, word) => a(row({ t, s: s2, lead: ic(icon), chev: true }), K.add(`${GRP}-msgs`, `${GRP}-words`, tplId), K.close(), K.toast(word));
const groupPlus = {
  id: 'user-o-samahan-plus', kind: 'sheet', tab: TAB, title: 'Ask the group',
  body: col(
    K.input({ id: `${GRP}-words`, label: 'Say it in a few words, then pick', placeholder: 'Who holds the rings before the ceremony?' }),
    rows(
      plusTool('Decision', 'Pin a topic until it is settled', 'pin', `${GRP}-tpl-decision`, 'Decision pinned'),
      plusTool('Poll', 'Everyone in the group picks', 'chart-bar', `${GRP}-tpl-poll`, 'Poll sent'),
      row({ t: 'Meeting', s: 'Not open in group chats yet', lead: ic('calendar'), eg: true }),
      row({ t: 'Photos &amp; files', s: 'Not open in group chats yet', lead: ic('paperclip'), eg: true }),
      row({ t: 'Quote · Payment · Form', s: 'In each supplier’s own chat, never in a group', lead: ic('receipt'), eg: true }),
    ),
    K.tpl(`${GRP}-tpl-decision`, K.item(chatCard('Decision', `<b>{{v}}</b>${q('Pinned until it is settled')}`))),
    K.tpl(`${GRP}-tpl-poll`, K.item(chatCard('Poll', `<b>{{v}}</b>${q('Everyone in the group picks')}`))),
  ),
};
const groupPeople = {
  id: 'user-o-samahan-people', kind: 'sheet', tab: TAB, title: 'Group chat',
  body: col(
    lab(`In this group · ${K.count(`${GRP}-people`)}`),
    K.list(`${GRP}-people`, PEOPLE.map(([n, kind]) => person(n, kind))),
    K.tpl(`${GRP}-ptpl`, person('{{v}}', 'Added just now')),
    lab('Add people · hosts and the coordinator'),
    `<div class="card rows">${MORE.map(candidate).join('')}</div>`,
    q('A group may hold hosts, your coordinator, guests and your suppliers.'),
    rows(a(row({ t: 'Leave this group', s: 'Hosts only. Its row stays in your Chats, greyed.', lead: ic('log-out'), chev: true }), K.toast('You left Day-of crew. Open it again to join back.', { then: 'close' }))),
  ),
};

// /samahan/chat/new: "+ New group", hosts only, from the event's Chats.
const groupNew = {
  id: 'user-o-samahan-new', kind: 'page', tab: TAB, title: 'New group', sub: `${S.event} · hosts only`,
  body: page(
    K.input({ id: `${GRP}-new-name`, label: 'Name', placeholder: 'Day-of crew', required: true }),
    col(
      `<div><b class="h3">Who is in it</b>${q('Hosts, your coordinator, guests and your suppliers. Quotes and payments stay in each supplier’s own chat.')}</div>`,
      `<div class="card rows">${[['Paolo Santos', 'Host', true], ['Lira Mendoza', 'Supplier', true], ['Jun Ramos', 'Supplier', false], ['Daniel Ramos', 'Guest', true], ['Bea Villanueva', 'Guest', true], ['Miguel Santos', 'Guest', false], ['Ana Reyes', 'Guest', false]].map(([n, kind, on]) => K.sw({ label: n, sub: kind, on })).join('')}</div>`,
    ),
  ),
  footer: main('Make the group', 'users', K.submit(), K.toast('Group made. It is in your Chats.', { then: 'close' })),
};

// ───────── the doors to the link looks (prototype only) ─────────
const linkRow = (t, s2, icon, id) => a(row({ t, s: s2, lead: ic(icon), chev: true }), K.open(id));
const links = col(
  q('Each of these is a page someone lands on from a link or a QR they were given. They all wear one look: who sent it, what it is, one main button.'),
  rows(
    linkRow('A supplier invites a supplier', 'Create a shop, or join as a partner', 'handshake', 'user-o-i'),
    linkRow('A supplier claims their profile', 'From a host’s own link, or from the Setnayan team', 'user-plus', CLAIM),
    linkRow('A supplier’s Fit check', 'A host checks the date, the reach and the budget', 'sparkles', FIT),
    linkRow('A supplier’s Locked QR', 'A host locks the deal into their event', 'lock', LOCK),
  ),
  lab('Event group chats'),
  rows(
    linkRow('A group chat', 'One address for hosts, guests and suppliers', 'messages-square', 'user-o-samahan-chat'),
    linkRow('New group', 'Hosts only, from the event’s Chats', 'plus', 'user-o-samahan-new'),
  ),
);

export const panels = [
  { id: 'user-for-suppliers', kind: 'page', tab: TAB, title: 'For suppliers', body: forSuppliers, footer: main('Open your shop', 'store', K.go('sup:Today')) },
  { id: 'user-o-toolkit', kind: 'sheet', tab: TAB, title: 'Your Toolkit', body: col(q('Most are free. Your card templates and print designs wait inside the app.'), rows(...SHELVES.map(([t, s2]) => row({ t, s: s2 })))) },
  { id: 'user-o-for-coordinators', kind: 'page', tab: TAB, title: 'For coordinators', body: forCoordinators, footer: main('Start as a coordinator free', 'arrow-right', K.go('sup:Today')) },
  { id: 'user-o-about', kind: 'page', tab: TAB, title: 'About', body: about },
  { id: 'user-o-download', kind: 'page', tab: TAB, title: 'Download', body: download },
  { id: 'user-o-terms', kind: 'page', tab: TAB, title: 'Terms of service', body: terms },
  { id: 'user-o-privacy', kind: 'page', tab: TAB, title: 'Privacy policy', body: privacy },
  { id: 'user-o-google-access', kind: 'page', tab: TAB, title: 'Google access', body: googleAccess },
  { id: 'user-o-refunds', kind: 'page', tab: TAB, title: 'Refund &amp; cancellation policy', body: refunds },
  { id: 'user-o-cookies', kind: 'page', tab: TAB, title: 'Cookie policy', body: cookies },
  { id: 'user-o-acceptable-use', kind: 'page', tab: TAB, title: 'Acceptable use policy', body: acceptableUse },
  { id: 'user-o-links', kind: 'sheet', tab: TAB, title: 'Links for other people · prototype only', body: links },
  { id: 'user-o-i', kind: 'page', tab: TAB, title: 'You’re invited', body: inviteDoor, footer: col(main('Create my free shop', 'user-plus', K.go('sup:Today')), second('I already have a shop', 'log-in', K.open('user-signin'))) },
  { id: CLAIM, kind: 'page', tab: TAB, title: 'Claim your Setnayan profile', body: claimBody, footer: claimFooter },
  { id: FIT, kind: 'page', tab: TAB, title: 'Fit check', body: fitBody, footer: fitFooter },
  { id: LOCK, kind: 'page', tab: TAB, title: 'Lock in your supplier', body: lockBody, footer: lockFooter },
  groupChat,
  groupPlus,
  groupPeople,
  groupNew,
];
