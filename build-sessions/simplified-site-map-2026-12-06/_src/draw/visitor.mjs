// Visitor batch: 17 public website screens (token links, story pages, directory, shop pages, pricing).
import { rows, row, btn, sel, st, slot, peso, empty, errorState, readFailed, ic, pubShell, pubHero, pubFoot } from '../house-lib.mjs';

// ───────── small pieces (house classes only) ─────────
const main = (word, icon) => btn(word, { rank: 'main', cls: 'web', icon });
const mainCta = (word, icon) => btn(word, { rank: 'main', cls: 'cta', icon });
const link = (word, icon) => btn(word, { rank: 'link', icon });
const sh = (title, more = '') => `<div class="shead"><h2>${title}</h2>${more ? `<span>${more}</span>` : ''}</div>`;
const plan = (name, line = '', price = '') =>
  `<div class="plan"><div class="t"><b>${name}</b>${line ? `<span>${line}</span>` : ''}</div>${price ? `<div class="p">${price}</div>` : ''}</div>`;
const plans = (...p) => `<div>${p.join('')}</div>`;
const fold = (q, icon = 'chevron-down') => `<div class="frow"><div class="l">${q}</div>${ic(icon, 18)}</div>`;
const folds = (...q) => `<div class="card rows">${q.map((x) => fold(x)).join('')}</div>`;
const doors = (...q) => `<div class="card rows">${q.map((x) => fold(x, 'chevron-right')).join('')}</div>`;
const lede = (t) => `<p class="q">${t}</p>`;
const para = (t) => `<p>${t}</p>`;
const fine = (t) => `<div class="fine">${t}</div>`;
const sect = (...parts) => `<div class="col-g">${parts.join('')}</div>`;
const chips = (...c) => `<div class="chips">${c.map((x) => `<span class="chip">${x}</span>`).join('')}</div>`;
const tick = (t) => `<div class="rowf">${ic('check', 16)}<span>${t}</span></div>`;
const kv = (k, v) => `<div class="kv"><span>${k}</span><span>${v}</span></div>`;
const big = (t) => `<h2 class="h2" style="font-size:22px;line-height:1.15">${t}</h2>`;
const localeSwitch = (word) => `<div class="rowf"><span class="sp"></span>${link(word, 'languages')}</div>`;

// A token card: one card, one main button (Join or accept card).
const tokenCard = (center, bar = '') => `<div class="col"><div class="center">${center}</div>${bar ? `<div class="cta-bar">${bar}</div>` : ''}</div>`;
const deadEnd = ({ eyebrow, title, body, action, icon }) =>
  tokenCard(`<div class="lab">${eyebrow}</div>${big(title)}${lede(body)}`, action ? mainCta(action, icon) : '');

const RETAIL = 'platform_retail_catalog_v2';
const P = () => peso(RETAIL);
const V = () => `${peso('vendor_billing_catalog')} <small class="q">/ month</small>`;

// ───────── 1 · /vendor-invite/[slug] ─────────
const inviteShop = `<div class="col-g ctr"><div class="ph" style="width:80px;height:80px"><span class="pl">logo</span></div><div class="lab">Catering · invites you · Wedding</div><h1 class="hero-n">Lira Catering</h1><p class="q">Home-style Filipino feasts · Makati</p></div>`;
const inviteFine = fine('Adding a supplier to your plan is free. You can remove them any time.');

// ───────── 2 · /vendor/claim/[token] ─────────
const claimPerks = (...p) => `<div class="col-g">${p.map(tick).join('')}</div>`;

// ───────── 4 · 8 · 9 · About (English, the /our-story forward, Taglish) ─────────
const ABOUT = {
  en: {
    other: 'Taglish',
    kick: 'About Setnayan',
    sub: 'One place for the whole event.',
    start: 'Start planning · free',
    startFine: 'No card required to begin.',
    intro:
      'Setnayan (SET-na-yan, from the Tagalog “I-set na ’yan”: “let’s get that set”) is one place for the whole event: plan it, hire verified local suppliers, and capture the day so every guest can find the photos they’re in.',
    facts: [
      ['Built in the Philippines', 'For the way Filipino families plan, with prices in pesos.'],
      ['Planning is free', 'You pay just for the premium tools you choose to add.'],
      ['You pay suppliers directly', 'Setnayan never holds the money between you and a supplier.'],
      ['In your language', 'English-primary, with Taglish.'],
    ],
    softTitle: 'Software, not an agency',
    soft: 'Setnayan isn’t a wedding coordinator. It’s the toolkit: planning tools, verified suppliers you message directly, and services for the day. Everything you create is gathered into Memories.',
    how: 'How it works',
    pricing: 'See transparent pricing',
    faqTitle: 'Frequently asked',
    faqMore: 'The full help center',
    faq: ['What is Setnayan?', 'Is Setnayan free for couples?', 'Who do I pay when I book a supplier?', 'Where does Setnayan operate?'],
    faqNote: '',
    close: 'Start planning — free.',
    closeLine: 'Build your guest list, sketch your seating and budget, and browse verified Filipino suppliers.',
    browse: 'Browse suppliers',
  },
  tl: {
    other: 'English',
    kick: 'Tungkol sa Setnayan',
    sub: 'Isang lugar para sa buong event.',
    start: 'Magsimula · libre',
    startFine: 'No card needed para magsimula.',
    intro:
      'Ang Setnayan (SET-na-yan, galing sa Tagalog na “I-set na ’yan”) ang isang lugar para sa buong event: i-plan ito, mag-hire ng verified local suppliers, at i-capture ang araw para mahanap ng bawat guest ang mga litratong kasama sila.',
    facts: [
      ['Gawa sa Pilipinas', 'Para sa paraan ng pag-plan ng mga Pinoy, presyo sa piso.'],
      ['Free ang simula', 'Babayaran mo lang ang premium tools na gusto mong i-add.'],
      ['Direkta mong binabayaran ang suppliers', 'Hindi hinahawakan ng Setnayan ang pera sa pagitan mo at ng supplier.'],
      ['Sa wika mo', 'English-primary, with Taglish.'],
    ],
    softTitle: 'Software, not an agency',
    soft: 'Hindi wedding coordinator ang Setnayan. Toolkit ’to: planning tools, verified Pinoy suppliers na direkta mong ma-message, at services para sa araw mo. Naiipon ang lahat ng ginawa mo sa Memories.',
    how: 'How it works',
    pricing: 'Tingnan ang pricing',
    faqTitle: 'Mga madalas itanong',
    faqMore: 'Help center',
    faq: [
      'Ano ang Setnayan?',
      'Free ba ang Setnayan para sa couples?',
      'Sino ang binabayaran ko kapag nag-book ako ng supplier?',
      'Supported ba ang mga Pinoy wedding traditions?',
      'Saan gumagana ang Setnayan?',
    ],
    faqNote: 'Nasa English pa ang buong help center.',
    close: 'Start planning — free.',
    closeLine: 'Gawin ang guest list mo, i-sketch ang seating at budget, at mag-browse ng verified Pinoy suppliers.',
    browse: 'Browse suppliers',
  },
};
const aboutFrame = (lang = 'en') => {
  const w = ABOUT[lang];
  return pubShell({
    body: [
      localeSwitch(w.other),
      pubHero({ kick: w.kick, h1: 'Set na ’yan. Plan it · Live it · Keep it.', sub: w.sub, short: true }),
      sect(main(w.start, 'arrow-right'), fine(w.startFine)),
      para(w.intro),
      plans(...w.facts.map(([n, l]) => plan(n, l))),
      sect(sh(w.softTitle), lede(w.soft), `<div class="rowf">${btn(w.how)}${btn(w.pricing)}</div>`),
      sect(sh(w.faqTitle, w.faqMore), folds(...w.faq), w.faqNote ? lede(w.faqNote) : ''),
      `<div class="pclose"><h2>${w.close}</h2>${fine(w.closeLine)}<div>${link(w.browse)}</div></div>`,
      pubFoot(),
    ].join(''),
  });
};

// ───────── 12 · 13 · /suppliers/[event]/[category](/[city]) ─────────
const serviceCard = (name, shop, unit) =>
  `<div class="col-g"><div class="ph" style="height:118px"><span class="pl">cover</span></div><div><b>${name}</b><div class="q">${shop}</div><div>${st('Verified', 'ok')}</div><div>${peso('the supplier’s own published price')} <span class="q">${unit}</span></div></div>${btn('View details')}</div>`;
const landing = ({ crumbs, place, also }) =>
  pubShell({
    body: [
      sect(`<div class="q">${crumbs}</div>`, `<h1 class="hero-n">Wedding Catering in ${place}</h1>`, lede(`${slot('n services', 'cardsForPage')} from ${slot('n suppliers', 'shopCount')} verified Filipino suppliers, with the prices they publish themselves. You message them from Setnayan and pay them directly.`)),
      sect(sh('What it costs'), lede(`${slot('n', 'priceSummaries')} list a package price from ${peso('priceSummaries')} to ${peso('priceSummaries')}, with a median of ${peso('priceSummaries')}.`)),
      sect(
        `<div class="g2">${serviceCard('Wedding buffet package', 'Lira Catering', 'per guest')}${serviceCard('Plated reception dinner', 'Mesa Catering', 'package price')}</div>`,
        fine(`Showing ${slot('n of n', 'cardsForPage')} · <u>See them all on the marketplace</u>`),
      ),
      sect(sh('Questions people ask'), folds(`How much does a wedding catering cost in ${place}?`, 'Are these catering suppliers verified?', 'Does Setnayan take a commission?')),
      sect(sh('Also on Setnayan'), chips(...also)),
      sect(sh('Planning a wedding?'), lede('Setnayan is free to plan with — guest list, RSVP, seat plan, budget and schedule — and every supplier here is one message away from it.'), main('Start planning free', 'arrow-right'), `<div class="ctr">${link('Are you a supplier? List your services')}</div>`),
      pubFoot(),
    ].join(''),
  });
const landingEmpty = ({ crumbs, place, wider }) =>
  pubShell({
    body: [
      sect(`<div class="q">${crumbs}</div>`, `<h1 class="hero-n">Wedding Catering in ${place}</h1>`),
      `<div class="card">${empty({ fact: `No verified supplier has published a catering service for a wedding in ${place} yet`, line: 'This page fills itself the moment one does.', action: 'Browse every verified supplier', icon: 'search' })}</div>`,
      fine(`${slot('n verified suppliers', 'loadLandingCards')} on Setnayan today`),
      wider ? `<div class="ctr">${link(wider)}</div>` : '',
      sect(sh('Planning a wedding?'), lede('Setnayan is free to plan with — guest list, RSVP, seat plan, budget and schedule.'), `<div class="col-g ctr">${link('Start planning free')}${link('Are you a supplier? List your services')}</div>`),
      pubFoot(),
    ].join(''),
  });

// ───────── 16 · /pricing ─────────
const pricingPlans = (amount, open = '') =>
  plans(
    plan('Free', 'Included with every event.', 'Included'),
    plan('Event Plus', 'Papic credits and the whole Event Hub, for this event.', amount()),
    plan('Event Pro', 'Setnayan AI and no Setnayan mark.', amount()),
    open,
    plan('Event Ultra', 'Everything in Pro — and your day shared live and kept.', amount()),
  );
const pricingHero = () => [
  pubHero({ kick: 'Set na ’yan · Pricing', h1: 'Build your whole event in one place.', sub: 'Everything to plan is included.', short: true }),
  sect(main('Start your event', 'arrow-right'), fine('Paid once, for this event and everyone on it. No subscription.')),
];

// ───────── 17 · /pricing/plan ─────────
const quizTop = (back, pct) => `<div class="rowf">${back ? btn('Back', { icon: 'arrow-left', rank: 'link' }) : ''}<span class="sp"></span>${link('Close')}</div><div class="prog"><i style="width:${pct}%"></i></div>`;
const quizStep = (of, q, line, answer = '') => `<div class="step"><div class="of">${of}</div><h2>${q}</h2><p class="q">${line}</p>${answer}</div>`;

export const screens = [
  {
    url: '/vendor-invite/[slug]',
    name: 'Add a supplier to your plan',
    fam: 'pub',
    frame: () =>
      tokenCard(
        `${inviteShop}<div class="h3 ctr">Save Lira Catering to your event</div>`,
        `${mainCta('Sign up free &amp; add this supplier', 'user-plus')}${link('I already have an account', 'log-in')}${inviteFine}`,
      ),
    states: {
      'signed in · picks the event': () =>
        tokenCard(
          `${inviteShop}<div class="col-g"><div class="lab">Add to which event?</div><div class="opt"><div><b>Carmina &amp; Paolo</b> ${st('Primary')}<div class="q">March 13, 2027</div></div><span class="sp"></span>${ic('chevron-down', 18)}</div></div>`,
          `${mainCta('Add Lira Catering to my plan')}${link('or create a new event', 'plus')}${inviteFine}`,
        ),
      'failed read': () =>
        tokenCard(`<h2 class="h2">Couldn’t open this supplier just now</h2>${errorState({ broke: 'We couldn’t read this supplier’s page.', kept: 'Nothing was added to your plan.' })}`),
    },
    kept: [
      'The supplier’s head: logo, "Catering · invites you · Wedding", name, tagline, city',
      'Signed out: "Sign up free & add this supplier" and "I already have an account"',
      'Signed in with events: "Add to which event?" as one dropdown (hidden when there is one event), "Add Lira Catering to my plan", "or create a new event"',
      'Signed in with no event: "Create your wedding event" is the one button',
      'A paused shop: "This shop is paused · It isn’t taking new bookings right now." in place of the buttons',
      'Status lines (not your event, link no longer available, could not add) and the unread-events card with Try again',
      'A scan of a shared gown look keeps its approved drawing (gown_maker_way_in C1–C5); this frame is the plain Shortlist scan',
    ],
    removed: ['The ⓘ helper line under "Save … to your event" ("manage your whole wedding in one place"): it repeated the button'],
    sources: [
      'apps/web/app/vendor-invite/[slug]/page.tsx',
      'apps/web/app/vendor-invite/[slug]/_components/gown-look-landing.tsx',
      'apps/web/app/vendor-invite/[slug]/_components/event-pick.tsx',
      'apps/web/lib/shop-status.ts',
    ],
    questions: [],
  },
  {
    url: '/vendor/claim/[token]',
    name: 'Claim your Setnayan profile',
    fam: 'pub',
    h: 900,
    frame: () =>
      tokenCard(
        `<div class="lab">Host invite</div>${big('<b>Carmina &amp; Paolo</b> invited you to claim your free Setnayan profile.')}${lede('They’ve added you as their <b>Catering</b> for their wedding on <b>March 13, 2027</b>.')}` +
          `<div class="col-g"><div class="lab">What they’ve recorded</div><div class="card pad">${kv('Business', '<b>Lira Catering</b>')}${kv('Service', 'Catering')}${kv('Phone', slot('phone', 'event_vendors.contact_phone'))}</div>${lede('Package &amp; payment details stay private until you finish signup.')}</div>` +
          `<div class="col-g"><div class="lab">What you get</div>${claimPerks('A free supplier page, found by your own link and QR', 'Chat with Carmina &amp; Paolo in-app', 'Calendar + payments + contracts tracking', 'No upfront cost · no credit card required')}</div>`,
        `${mainCta('Claim &amp; sign up', 'user-plus')}${btn('Sign in &amp; claim', { icon: 'log-in', cls: 'cta' })}${link('I’m not this supplier', 'x')}`,
      ),
    states: {
      'sent by the Setnayan team': () =>
        tokenCard(
          `<div class="lab">Your invite</div>${big('Your shop is ready, <b>Lira Catering</b>.')}${lede('Set up for you by the Setnayan team as a <b>Catering</b>. Claim it to add your photos, services and prices.')}` +
            `<div class="col-g"><div class="lab">Your offer</div><div class="card pad">${kv('Plan', `${slot('plan', 'readInviteOffer')} · free until ${slot('date', 'readInviteOffer')}`)}${kv('Portfolio photos', `${slot('n', 'readInviteOffer')} · yours to keep`)}${kv('Booking fee', slot('fee words', 'getBookingFeeSchedule'))}</div></div>` +
            `<div class="col-g"><div class="lab">What you get</div>${claimPerks('A free supplier page, found by your own link and QR', 'Chat with couples in-app', 'Calendar + bookings dashboard', slot('the commission line', 'supplierCommissionShort'), 'No upfront cost · no credit card required')}</div>`,
          `${mainCta('Claim &amp; sign up', 'user-plus')}${link('I’m not this supplier', 'x')}`,
        ),
      'link already used': () => deadEnd({ eyebrow: 'Already claimed', title: 'This invite has already been claimed.', body: 'If this wasn’t you, tell us and we’ll look into it.', action: 'Message us', icon: 'mail' }),
    },
    kept: [
      'Who invited, as what service, for which event and date',
      '"What they’ve recorded" (business, service, contact) and "What you get"',
      '"Claim & sign up" (main), "Sign in & claim", "I’m not this supplier"',
      'The Setnayan-team invite with "Your offer" (plan, portfolio photos, booking fee) read from the invite',
      'A supplier already on Setnayan: "You’re already on Setnayan as …" with "Sign in & connect"',
      'Dead ends: already claimed, expired, no longer active, declined, each with its own line',
    ],
    removed: [
      '"What they wrote · Price · what’s included · your payment plan — after you join": folded into the one privacy line under the record',
      '"Not the right supplier? Just ignore this page — we won’t follow up.": the "I’m not this supplier" link says it',
    ],
    sources: [
      'apps/web/app/vendor/claim/[token]/page.tsx',
      'apps/web/app/vendor/claim/[token]/_components/claim-parts.tsx',
      'apps/web/app/_components/door/door-shell.tsx',
    ],
    questions: ['The address still says "vendor" (/vendor/claim/…). Rename it to /supplier/claim/… with a forward from the old emailed links?'],
  },
  {
    url: '/vendor/claim/[token]/finalize',
    name: 'Connecting your Setnayan profile',
    fam: 'pub',
    frame: () =>
      deadEnd({ eyebrow: 'Claim', title: 'This link was already used.', body: 'Someone has already joined with it. If that wasn’t you, ask Carmina &amp; Paolo for a new link.', action: 'Back to sign in', icon: 'log-in' }),
    states: {
      'a personal account': () =>
        deadEnd({
          eyebrow: 'Claim',
          title: 'This link is for a supplier account.',
          body: `You’re signed in as ${slot('email', 'the signed-in account')}, a personal account with no shop. The link for Lira Catering has not been used. Open your account menu to switch to (or add) the supplier’s account, then open the invite again.`,
          action: 'Open the invite again',
        }),
      'could not finish': () =>
        deadEnd({ eyebrow: 'Claim', title: 'Couldn’t finish connecting.', body: 'Nothing was changed and your link still works. Please try again in a moment.', action: 'Try again', icon: 'rotate-cw' }),
    },
    kept: [
      'When all goes well this step draws nothing: it readies the shop, links the event, then forwards (the first service card, the shop profile for a team invite, or the welcome page)',
      'Signed out: back to the claim card',
      'Refusals, each with its own words: link already used · link for a supplier account · "Invite link not found." · "This invite is <status>." · "We couldn’t check your account." · "Couldn’t set up your supplier profile." · "Couldn’t finish connecting."',
    ],
    removed: [],
    sources: ['apps/web/app/vendor/claim/[token]/finalize/page.tsx', 'apps/web/app/vendor/claim/[token]/finalize/loading.tsx'],
    questions: ['Same rename as the claim card: /supplier/claim/…/finalize with a forward?'],
  },
  {
    url: '/about',
    name: 'About Setnayan',
    fam: 'pub',
    h: 1778,
    frame: () => aboutFrame('en'),
    kept: [
      'The brand line, what Setnayan is (with how to say the name), the four facts',
      '"Software, not an agency" with "How it works" and "See transparent pricing"',
      '"Frequently asked": the About Setnayan help answers, now opening in place, with the way to the full help center',
      'The Taglish switch; "Start planning · free" (the one main button) and "Browse suppliers"',
      'In the phone app the pricing line is not shown (the page already does this)',
    ],
    removed: [
      'The long paragraphs (the 2,725-word wall): each section keeps one or two lines; FAQ answers fold',
      'The second "Start planning" card at the end repeated the button: the close keeps its heading and "Browse suppliers"',
      'The breadcrumb "Home / About": the top bar already goes home',
      'The line "many bookings come with free Papic photos as a Setnayan gift": a gift promise, left to the Pricing page',
      'The list of cities in "Built in the Philippines"',
    ],
    sources: ['apps/web/app/(shell)/about/page.tsx', 'apps/web/app/(shell)/about/_about-motion.tsx', 'apps/web/lib/help/topics-existing.ts'],
    questions: [],
  },
  {
    url: '/creators',
    name: 'For storytellers',
    fam: 'pub',
    h: 2276,
    frame: () =>
      pubShell({
        body: [
          pubHero({ kick: 'For storytellers', h1: 'Publish your events as Chapters', sub: 'Your edit embedded, the real suppliers behind it shoppable.', short: true }),
          sect(main('Publish your story — free'), fine('Your edit stays on your channel · Setnayan never hosts your video.')),
          plans(
            plan('Free', 'To publish a Chapter — storytellers pay Setnayan nothing.'),
            plan('Yours', 'Your edit stays on your channel, embedded here — you keep its monetization.'),
            plan('Courted', 'Suppliers who like your audience send you exclusive discount offers.'),
          ),
          sect(
            sh('Anatomy of a Chapter'),
            lede('Every Chapter lives on your own public page — <b>setnayan.com/u/yourname</b>.'),
            `<div class="ph" style="height:150px"><span class="pl">your edit, embedded</span></div>`,
            `<div class="lab">Shop this wedding</div>`,
            rows(row({ t: 'Lira Catering', s: 'Catering', e: 'View supplier' }), row({ t: 'Mesa Films', s: 'Photo &amp; video', e: 'View supplier' })),
            rows(
              row({ t: 'The embed', s: 'Your edit plays from your own channel.' }),
              row({ t: 'Shop this event', s: 'The suppliers who made the day, as cards.' }),
              row({ t: 'Your audience layer', s: 'Followers, views and the Storyteller badge.' }),
            ),
          ),
          sect(
            sh('Why publish here'),
            rows(
              row({ t: 'Suppliers court you', s: 'Discount offers for a Chapter that credits them.' }),
              row({ t: 'Zero setup', s: 'Paste your published edit, credit the suppliers.' }),
              row({ t: 'Your monetization, untouched', s: 'Views, ads and deals stay on your channel.' }),
              row({ t: 'Permanence, not a feed', s: 'A Chapter doesn’t scroll away.' }),
              row({ t: 'The Storyteller badge', s: 'Your page carries the storyteller mark.' }),
              row({ t: 'Featured on Discover', s: 'Standout Chapters can be featured.' }),
            ),
          ),
          sect(sh('Who it’s for'), chips('Wedding creators', 'Travel creators', 'Event &amp; lifestyle creators')),
          `<div class="pclose"><h2>Publish your story.</h2>${fine('Any Setnayan account can publish a Chapter.')}<div>${link('See stories on Discover')}</div></div>`,
          pubFoot(),
        ].join(''),
      }),
    kept: [
      'What a Chapter is: your edit embedded from your channel, the real suppliers under it as cards, on setnayan.com/u/yourname',
      'The three promises (Free · Yours · Courted), the six reasons, who it is for',
      '"Publish your story — free" (the one main button) and "See stories on Discover"',
    ],
    removed: [
      'Headline "Everywhere else, they watch. Here, they book.": a claim against everyone else; the page’s own title is used instead',
      '"100% yours", "watch with a credit card open" and "Live today": claims, left out',
      'The emoji icon tiles and the dark bands: one card of hairline rows per section',
      '"The wedge" and "In one breath" sections: they said the three promises again',
      'The second "Publish your story — free" at the end: one main button',
      '"See what a Chapter is ↓": the anatomy is the next block',
    ],
    sources: [
      'apps/web/app/(shell)/creators/page.tsx',
      'apps/web/app/creators/_components/creator-story-hero.tsx',
      'apps/web/app/creators/_components/creator-story-sections.tsx',
    ],
    questions: ['Is the headline "Everywhere else, they watch. Here, they book." allowed, or does it stay out as a rank claim?'],
  },
  {
    url: '/download',
    name: 'Download Setnayan',
    fam: 'pub',
    h: 1416,
    frame: () =>
      pubShell({
        body: [
          pubHero({ kick: 'Download', h1: 'Setnayan, on your Mac.', sub: 'The desktop app is for streaming your event with Live Watch. Planning needs no install.', photo: 'the app window', short: true }),
          sect(
            main('Download for Mac', 'download'),
            btn('Download for Windows', { icon: 'download', cls: 'web' }),
            fine(`For Apple-silicon Macs and Windows 10/11 · ${slot('file size', 'resolveDesktopRelease')} · released ${slot('date', 'resolveDesktopRelease')}`),
            `<div class="ctr">${link('Use it on the web instead', 'globe')}</div>`,
          ),
          lede('Streaming Live Watch from this computer needs an Apple-silicon Mac on macOS 14 or later with the Safari 26 update, or Windows 10/11 with hardware video encoding. Older computers can stream with OBS instead.'),
          lede('On a phone or tablet? Open setnayan.com in your browser and add it to your home screen.'),
          sect(
            sh('Install'),
            rows(
              row({ t: 'Download', s: 'It lands in your Downloads folder.' }),
              row({ t: 'Open the .dmg', s: 'Double-click the file.' }),
              row({ t: 'Drag to Applications', s: 'Drop the Setnayan icon onto the shortcut.' }),
              row({ t: 'Open it', s: 'Sign in once — it remembers you next time.' }),
            ),
          ),
          sect(sh('Good to know'), folds('First launch', 'Live Watch system requirements')),
          pubFoot(),
        ].join(''),
      }),
    states: {
      'download not available': () =>
        pubShell({
          body: [
            pubHero({ kick: 'Download', h1: 'Setnayan, on your Mac.', sub: 'The desktop app is for streaming your event with Live Watch. Planning needs no install.', photo: 'the app window', short: true }),
            `<div class="card pad col-g"><b>The desktop download isn’t available right now.</b>${lede('Try again shortly, or use Setnayan on the web in the meantime.')}${main('Use Setnayan on the web', 'globe')}</div>`,
            lede('On a phone or tablet? Open setnayan.com in your browser and add it to your home screen.'),
            pubFoot(),
          ].join(''),
        }),
    },
    kept: [
      '"Download for Mac" (main) and "Download for Windows", each with its file size read from the release',
      'Which computers, and the release date; "Use it on the web instead"',
      'The Live Watch readiness notice, word for word (a guard test holds it)',
      'The phone and tablet line; the App Store line shows only once the App Store address exists',
      'The four install steps; "First launch" and "Live Watch system requirements" open in place',
      'The older-or-Intel Mac nudge and the notarized / not-yet-notarized lines keep their place under the buttons',
      'The honest "isn’t available right now" state',
    ],
    removed: [
      '"The same Setnayan, closer to hand." three columns (Dock icon, opens to your plan, signed): the technical wall; the signed line stays under the buttons',
      'Heading "Four steps, done.": a typed count; the block is called Install',
      '"opens like any trusted Mac app": the word trusted is left out',
      'The animated app window: one still picture in the hero',
    ],
    sources: ['apps/web/app/(shell)/download/page.tsx', 'apps/web/app/download/_download-motion.tsx', 'apps/web/lib/live-studio-readiness.ts'],
    questions: [],
  },
  {
    url: '/help/what-is-setnayan',
    name: 'What is Setnayan?',
    fam: 'pub',
    h: 944,
    frame: () =>
      pubShell({
        body: [
          sect(
            `<div class="q">Help / About Setnayan</div>`,
            `<h1 class="hero-n">What is Setnayan?</h1>`,
            para('Setnayan (SET-na-yan, from Tagalog “I-set na ’yan”: “let’s get that set”) is a Philippines-first platform for life’s events: one free account to plan each one, run the day and keep it for life. It runs weddings, debuts, christenings, birthdays, graduations, anniversaries, reunions, corporate events, wakes and more. Planning is free with no guest limit, you book verified Filipino suppliers and pay them directly, and everything you make gathers into your Memories.'),
          ),
          sect(
            sh('More in About Setnayan'),
            doors(
              'How much does Setnayan cost?',
              'Is Setnayan free for couples?',
              'What do Event Plus, Event Pro and Event Ultra add?',
              'Who do I pay when I book a supplier?',
              'What is Setnayan AI?',
              'Does Setnayan support Filipino wedding customs?',
            ),
          ),
          `<div class="rowf">${link('All help topics', 'chevron-left')}<span class="sp"></span>${link('Still stuck? Contact support')}</div>`,
          pubFoot(),
        ].join(''),
      }),
    kept: [
      'One question, its whole answer, and the trail "Help / About Setnayan"',
      '"More in About Setnayan": the other answers in the same topic',
      '"All help topics" and "Still stuck? Contact support"',
      'An answer with app wording still shows the right one in the phone app',
      'No main button: the page has links, and none is added',
    ],
    removed: ['The page’s own header (logo + "All help topics"): it now wears the public top bar; "All help topics" stays at the end', '"Home" in the trail: the top bar goes home'],
    sources: ['apps/web/app/help/[slug]/page.tsx', 'apps/web/lib/help.ts', 'apps/web/lib/help/topics-existing.ts'],
    questions: [],
  },
  {
    url: '/our-story',
    name: 'Our story (forwards to About)',
    fam: 'pub',
    h: 1778,
    frame: () => aboutFrame('en'),
    kept: [
      'The address keeps working: it forwards to /about (owner, 6 Dec), so this is the About frame',
      'The page’s own words about what Setnayan is are covered by About’s intro and facts',
    ],
    removed: [
      'The manifesto ("A new way to remember") with its moving clips: gone with the forward',
      'The "What Setnayan is" list, with the Google Drive (Papic, Photo Delivery) and YouTube (Live Watch) lines and the Privacy Policy link: see the question',
    ],
    sources: ['apps/web/app/(shell)/our-story/page.tsx', 'apps/web/app/(shell)/about/page.tsx'],
    questions: [
      'This address forwards to /about (owner, 6 Dec): nothing new is drawn for it.',
      'Google’s sign-in review reads /our-story for the Google Drive and YouTube lines. Should /about carry those two lines and the Privacy Policy link before the forward ships?',
    ],
  },
  {
    url: '/tl/about',
    name: 'Tungkol sa Setnayan',
    fam: 'pub',
    h: 1908,
    frame: () => aboutFrame('tl'),
    kept: [
      'The same page as /about, in Taglish: brand line, what Setnayan is, four facts, "Software, not an agency", the questions, the close',
      'The English switch; "Magsimula · libre" (the one main button), "Tingnan ang pricing", "Browse suppliers"',
      '"Nasa English pa ang buong help center."',
    ],
    removed: [
      'The long paragraphs: one or two lines each; answers fold',
      '"may libreng credits ang unang event mo": a free-on-your-first-event promise, left out',
      '"pitong ceremony types" in one answer: a typed count; the answer should name the types without counting them',
      'The second start button at the end',
    ],
    sources: ['apps/web/app/(shell)/tl/about/page.tsx', 'apps/web/app/(shell)/about/page.tsx'],
    questions: [],
  },
  {
    url: '/tl/features',
    name: 'Lahat ng kaya ng Setnayan',
    fam: 'pub',
    h: 3208,
    frame: () =>
      pubShell({
        body: [
          localeSwitch('English'),
          pubHero({ kick: 'Features', h1: 'Lahat ng kaya ng Setnayan', sub: 'Magplano, mag-imbita, magdiwang, mag-alala — at sa suppliers, ma-book.', short: true }),
          sect(main('Magsimula · libre', 'arrow-right')),
          sect(
            sh('Planuhin'),
            plans(
              plan('Budget', 'Target, agreed, bayad at utang — sa piso, sa isang screen. · <u>Subukan</u>', 'Libre'),
              plan('Guest list', 'Bawat bisita, isang row — sagot, role, table at ticket. · <u>Subukan</u>', 'Libre'),
            ),
          ),
          sect(
            sh('Mag-imbita at magtipon'),
            plans(
              plan('Event Hub', 'Isang link na sumasabay sa event mo — mula save-the-date hanggang pagkatapos. Libre · may upgrade.', `<small class="q">Mula</small> ${P()}`),
              plan('E-Gifts', 'Diretso sa iyo ang regalo, may wish list na masusundan.', slot('presyo', 'featurePriceLabel')),
            ),
          ),
          sect(
            sh('Sa mismong araw'),
            plans(
              plan('Papic', 'Ginagawang photo crew ang mga bisita mo.', `<small class="q">Mula</small> ${P()}`),
              plan('Live Watch', 'Dinadala ang mga hindi makadalo sa araw mo — live.', P()),
            ),
          ),
          sect(sh('Itago ang Memories'), plans(plan('Memories', 'Ang mga keepsake ng event mo, iniipon sa isang lugar.', slot('presyo', 'featurePriceLabel')))),
          sect(
            sh('Para sa suppliers'),
            plans(
              plan('Magpa-Verified', 'Libre — at mahahanap ka sa search.', 'Libre'),
              plan('Supplier plans', 'Free kasama ang Verified, tapos Plus, Pro at Ultra para sa mas malaking shop.', `<small class="q">Mula</small> ${peso('vendor_billing_catalog')}`),
            ),
          ),
          sect(
            sh('Walang tina-type nang dalawang beses.'),
            lede('Ipinapasa ng bawat bahagi ang trabaho sa susunod.'),
            `<div class="card pad col-g"><div class="lab">Ang mga bisita mo</div><div>Guest list → Event Hub → Seat plan → Papic → Memories</div></div>`,
          ),
          sect(
            sh('Ito ang dala ng Setnayan'),
            plans(
              plan('Buong planning mo, libre', 'Guest list, RSVP, seating, budget, at Event Hub — libre pagsimula.'),
              plan('Live na guest Memories', 'Papic: may sariling face-tagged photos ang bawat guest.'),
              plan('AI na naghahanap ng suppliers mo', 'Nire-rank ng Setnayan AI ang shortlist na bagay sa style, budget, at petsa mo.'),
              plan('Para sa mga Pilipinong event', 'Kaugalian at seremonyang Pilipino; direkta mong babayaran ang suppliers.'),
            ),
          ),
          sect(sh('Sino-sino sa Setnayan.'), folds('Host', 'Supplier', 'Coordinator', 'Guest')),
          sect(sh('Mga unang itinatanong'), folds('Ano ang ginagawa ng Setnayan?', 'Kailangan ko pa ba ng hiwalay na app para sa guest photos?', 'Libre ba talaga?')),
          `<div class="pclose"><h2>Magsimula nang libre. Idagdag lang ang kailangan ng event mo.</h2>${btn('Magbukas ng shop · libre', { icon: 'store', cls: 'web' })}<div>${link('Para sa storytellers')}</div></div>`,
          pubFoot(),
        ].join(''),
      }),
    kept: [
      'The Taglish hub as shipped: the five groups (Planuhin · Mag-imbita at magtipon · Sa mismong araw · Itago ang Memories · Para sa suppliers), every feature a row with its line, "Subukan" and its price read from the catalogue',
      '"Walang tina-type nang dalawang beses." with its chains, "Ito ang dala ng Setnayan", "Sino-sino sa Setnayan." (roles open in place), the questions',
      'The English switch; "Magsimula · libre" (main), "Magbukas ng shop · libre", "Para sa storytellers"',
      'A price that cannot be read says "Hindi mabasa ang presyo"',
      'The frame shows a few rows per group; the page lists every feature in the group',
    ],
    removed: [
      'Headings "Katumbas ng tatlong app, nasa isa lang." and "Tatlong trabaho, isang lugar": a typed tool count',
      '"Event Hub sa limang stage": a typed count',
      'The icon circle on every feature row: a list is hairline rows',
      'The long role paragraphs under "Sino-sino": they open in place',
    ],
    sources: [
      'apps/web/app/(shell)/tl/features/(hub)/page.tsx',
      'apps/web/app/features/_PageBody.tsx',
      'apps/web/app/features/_sections/_Hero.tsx',
      'apps/web/app/features/_sections/_FeatureGroups.tsx',
      'apps/web/app/features/_sections/_Ecosystem.tsx',
      'apps/web/app/features/_sections/_WhySetnayan.tsx',
      'apps/web/app/features/_sections/_HowItWorks.tsx',
      'apps/web/app/features/_sections/_FinalCTA.tsx',
      'apps/web/lib/feature-pages/index.ts',
    ],
    questions: ['The Taglish page still shows the older five-group list; English shows the approved story. Should Taglish switch to the story layout once its rows are written in Taglish?'],
  },
  {
    url: '/suppliers',
    name: 'Suppliers',
    fam: 'pub',
    h: 1488,
    frame: () => {
      const card = (name, shop) => `<div><div class="ph"><span class="pl">cover</span></div><b>${name}</b><span>${shop} · Verified</span><br>${peso('the supplier’s own published price')}</div>`;
      const place = (word) => `${word}&nbsp;${slot('n', 'qualifyingPages')}`;
      return pubShell({
        body: [
          pubHero({ kick: 'Suppliers', h1: 'Filipino event suppliers by event, category and city', sub: 'Every supplier here is verified. Every price is the one they publish themselves.', short: true }),
          lede('Verified means a business-legitimacy check and a video call with a Setnayan admin. You message them from Setnayan and pay them directly.'),
          sect(
            sh('Wedding'),
            `<div class="shelf">${card('Wedding buffet package', 'Lira Catering')}${card('Garden reception styling', 'Mesa Events')}${card('Full-day photo cover', 'Hiraya Photo')}</div>`,
            chips(place('Catering in Makati'), place('Catering in Metro Manila'), place('Photographer in Cebu City')),
          ),
          sect(
            sh('Debut'),
            `<div class="shelf">${card('Debut coordination', 'Mesa Events')}${card('Debut buffet', 'Lira Catering')}${card('Hair &amp; makeup', 'Ganda Studio')}</div>`,
            chips(place('Coordinator in Quezon City'), place('Catering in Makati')),
          ),
          pubFoot(),
        ].join(''),
      });
    },
    states: {
      empty: () =>
        pubShell({
          body: [
            pubHero({ kick: 'Suppliers', h1: 'Filipino event suppliers by event, category and city', sub: 'Every supplier here is verified. Every price is the one they publish themselves.', short: true }),
            `<div class="card">${empty({ fact: 'No place has enough verified suppliers to compare yet', line: 'This directory builds itself as suppliers publish their services.', action: 'Browse every verified supplier', icon: 'search' })}</div>`,
            `<div class="ctr">${link('Are you a supplier? List your services')}</div>`,
            pubFoot(),
          ].join(''),
        }),
    },
    kept: [
      'The title and the line on what Verified means and who you pay',
      'One block per event; every place link ("Catering in Makati") with its count read at run time',
      'Empty: the directory says it builds itself, with "Browse every verified supplier" and "Are you a supplier? List your services"',
      'In the phone app an empty directory forwards to browse on Discover',
    ],
    removed: [],
    sources: ['apps/web/app/(shell)/suppliers/(index)/page.tsx', 'apps/web/lib/supplier-landing.ts', 'apps/web/lib/supplier-landing-data.ts', 'apps/web/app/_components/service-card-view.tsx'],
    questions: [
      'E3 adds real verified supplier cards under each event (today the page is place links). Is one shelf of cards per event, above its place links, the right shape?',
      'The full directory has no main button today. Should it get "Start planning free", as the landing pages have?',
    ],
  },
  {
    url: '/suppliers/wedding/catering',
    name: 'Wedding Catering in the Philippines',
    fam: 'pub',
    h: 1438,
    frame: () => landing({ crumbs: 'Suppliers', place: 'the Philippines', also: ['Wedding Catering in Makati', 'Wedding Catering in Metro Manila', 'Wedding Photographer in the Philippines'] }),
    states: {
      empty: () => landingEmpty({ crumbs: 'Suppliers', place: 'the Philippines', wider: '' }),
    },
    kept: [
      'The trail back to Suppliers and the title "<event> <category> in <place>"',
      'How many services from how many verified suppliers (read at run time), and who you pay',
      '"What it costs": low, high and median from the suppliers’ own published prices',
      'The service cards (cover, name, shop, Verified, price, View details); past the page limit, "See them all on the marketplace"',
      '"Questions people ask" (answers open in place), "Also on Setnayan" place and category links',
      '"Planning a wedding?" with "Start planning free" (main) and "Are you a supplier? List your services"',
      'Empty: says no supplier has published here yet, with "Browse every verified supplier" and, new, how many verified suppliers Setnayan has (the counted exit from the site map)',
      'A mistyped address is still a real not-found',
    ],
    removed: ['The answers under "Questions people ask" are folded (they were always open)'],
    sources: ['apps/web/app/(shell)/suppliers/[event]/[category]/page.tsx', 'apps/web/app/(shell)/suppliers/_landing.tsx', 'apps/web/lib/supplier-landing.ts', 'apps/web/lib/commission-promise.ts'],
    questions: [],
  },
  {
    url: '/suppliers/wedding/catering/makati',
    name: 'Wedding Catering in Makati',
    fam: 'pub',
    h: 1438,
    frame: () => landing({ crumbs: 'Suppliers · Wedding Catering · Metro Manila', place: 'Makati', also: ['Wedding Catering in Taguig', 'Wedding Catering in Quezon City', 'Wedding Photographer in Makati'] }),
    states: {
      empty: () => landingEmpty({ crumbs: 'Suppliers · Wedding Catering · Metro Manila', place: 'Makati', wider: 'Wedding catering anywhere in the Philippines' }),
    },
    kept: [
      'Same page as the nationwide landing, for one city (or one region)',
      'The trail adds the nationwide page and the city’s region',
      '"Also on Setnayan" lists places in the same region before the rest',
      'Empty adds the link "Wedding catering anywhere in the Philippines"',
    ],
    removed: ['The answers under "Questions people ask" are folded'],
    sources: ['apps/web/app/(shell)/suppliers/[event]/[category]/[city]/page.tsx', 'apps/web/app/(shell)/suppliers/_landing.tsx', 'apps/web/lib/supplier-landing.ts'],
    questions: [],
  },
  {
    url: '/v/[slug]/booth',
    name: 'Supplier booth',
    fam: 'pub',
    frame: () =>
      `<div class="col"><div class="rowf" style="padding:12px 16px">${btn('Back to Lira Catering’s shop page', { icon: 'chevron-left' })}</div><div class="ph" style="flex:1;margin:0 16px"><span class="pl">the 3D booth · drag to look around</span></div><div class="cta-bar">${fine('<b>Lira Catering</b> · walk into my booth · drag to look around')}</div></div>`,
    states: {
      'not set up': () =>
        tokenCard(`<div class="col-g ctr"><h2 class="h2">Lira Catering</h2>${lede('This supplier’s service doesn’t have a 3D booth yet.')}</div>`, mainCta('Back to Lira Catering’s shop page', 'chevron-left')),
      'failed read': () =>
        tokenCard(`<div class="col-g ctr"><h2 class="h2">We couldn’t open this booth</h2>${lede('Something went wrong loading it — this is <b>not</b> a sign the shop has closed or gone private. Please reload in a moment.')}</div>`),
    },
    kept: [
      'The full-screen 3D booth you drag to look around, with the shop’s name under it',
      '"Back to <shop>’s shop page", the one way out',
      'The soft "not set up" card, with its second wording: "A 3D booth showcase is a Pro feature — this supplier hasn’t set theirs up yet."',
      '"Loading the booth…" while it loads; the failed-read card that says the shop has not closed',
      'A shop that is not public or not verified is a real not-found',
    ],
    removed: [],
    sources: ['apps/web/app/v/[slug]/booth/page.tsx', 'apps/web/app/v/[slug]/booth/booth-showcase-client.tsx', 'apps/web/app/v/[slug]/booth/booth-showcase-loader.tsx'],
    questions: [
      'While the booth switch (NEXT_PUBLIC_PLAN3D_BOOTH_SHOWCASE) is off, the whole address is a not-found. Should it show the soft "not set up" card instead?',
      'I could not tell from the page whether anything inside the 3D booth can be pressed (a Book or Message spot); only the Back button is drawn. Is the booth look-around only?',
    ],
  },
  {
    url: '/v/[slug]/story/[eventSlug]',
    name: 'Shop story',
    fam: 'pub',
    h: 1148,
    frame: () =>
      pubShell({
        body: [
          sect(
            `<div class="rowf">${link('Lira Catering', 'arrow-left')}</div>`,
            `<div class="lab">Lira Catering · Catering</div>`,
            `<h1 class="hero-n">Carmina &amp; Paolo</h1>`,
            lede('Tagaytay · March 13, 2027'),
          ),
          sect(
            `<div class="g2"><div class="ph" style="height:230px"><span class="pl">our photo</span></div><div class="col-g"><div class="ph" style="height:109px"></div><div class="ph" style="height:109px"></div></div></div>`,
            lede(`Our photos from the day · ${slot('n', 'loadShopStoryPage')}`),
          ),
          sect(sh('What we did'), `<div class="card pad">${kv('Wedding buffet package', 'Catering')}</div>`),
          sect(sh('In our words'), para('“A garden reception for the two families, served the way their lola cooks it.”')),
          sect(sh('What they said'), `<div class="rowf">${slot('stars', 'the host’s review')}</div>`, para('“Every table was served warm and on time.” <span class="q">— Carmina &amp; Paolo</span>')),
          `<div>${link('Read Carmina &amp; Paolo’s full story', 'arrow-right')}</div>`,
          pubFoot(),
        ].join(''),
        sticky: main('Check your date with Lira Catering', 'calendar-check'),
      }),
    states: {
      'failed read': () =>
        pubShell({
          body: `<h2 class="h2">Couldn’t open this story</h2>${errorState({ broke: 'The story did not load just now.', kept: 'Nothing about it has changed.' })}`,
        }),
    },
    kept: [
      'The way back to the shop, the shop and its kind, the hosts’ names, city and date',
      'The shop’s own photos from the day with their count',
      '"What we did", "In our words", "What they said" (stars and the hosts’ words); each shows when the shop has it',
      '"Read <hosts>’s full story" and "Check your date with <shop>" (the one main button)',
      'A story that is not there, or a shop without Ultra, is a real not-found; a failed read says so',
    ],
    removed: ['The second "Back to Lira Catering" button at the end: the back link on top stays'],
    sources: ['apps/web/app/v/[slug]/story/[eventSlug]/page.tsx', 'apps/web/lib/ultra-story-pages.ts'],
    questions: [],
  },
  {
    url: '/pricing',
    name: 'Pricing',
    fam: 'pub',
    h: 3580,
    frame: () =>
      pubShell({
        body: [
          ...pricingHero(),
          sect(
            sh('Make it even more yours.'),
            lede('Each one is its own purchase, for this event and everyone on it.'),
            pricingPlans(
              P,
              `<div class="card pad col-g" style="margin-bottom:14px"><div><b>${P()} while you set up your event</b> · ${P()} after</div><div class="rowf"><span class="q">Everything, or just the parts you need</span><span class="sp"></span>${sel('Everything')}</div><div>${link('Sign in to get Event Pro')}</div></div>`,
            ),
          ),
          sect(
            sh('Included with every event'),
            plans(
              plan('The Event Hub', `A complete design, your details in it, all ${slot('n', 'MAKER_PAGE_STAGES')} stages.`, 'Included'),
              plan('Guest list &amp; RSVPs', 'No limit; guests reply by link.', 'Included'),
              plan('Seat plan with 3D', 'Lay it out, then walk the room.', 'Included'),
              plan('Budget &amp; schedule', 'Every payment and the day’s timeline.', 'Included'),
              plan('Suppliers', 'Find, compare, book.', 'Included'),
              plan('Door check-in by QR', 'Scan each guest’s pass at the door, live.', 'Included'),
            ),
            `<div>${btn('See all included', { icon: 'list-checks' })}</div>`,
          ),
          sect(
            sh('Add to any event'),
            plans(
              plan('Papic credits', 'Top up the pot every guest’s camera spends from.', `<small class="q">from</small> ${P()}`),
              plan('Live Watch', 'Every camera live, for everyone who can’t be there.', P()),
              plan('Thank-you film', 'A film from your guests’ photos, to send with your thanks.', P()),
              plan('Setnayan AI', 'Suggests your suppliers, then watches your plan.', `<small class="q">from</small> ${P()}`),
            ),
          ),
          sect(
            sh('Crafted for every event.'),
            `<div class="shelf"><div><div class="ph"><span class="pl">Event Hub</span></div><b>An Event Hub that looks like yours</b></div><div><div class="ph"><span class="pl">seat plan</span></div><b>A seat plan you can walk in 3D</b></div><div><div class="ph"><span class="pl">Papic</span></div><b>Every guest’s phone, a camera</b></div><div><div class="ph"><span class="pl">lock</span></div><b>Private by default. You choose who can view.</b></div></div>`,
            `<div>${link('See everything Setnayan does', 'arrow-right')}</div>`,
          ),
          sect(
            sh('Where your people come together.'),
            rows(
              row({ t: 'Plan together', s: 'Co-hosts on your event; an unlock covers everyone.' }),
              row({ t: 'Groups', s: 'A group for your barkada, family or org.' }),
              row({ t: 'Your story', s: 'Every event you publish becomes a chapter.' }),
            ),
          ),
          sect(
            `<div class="lab">For suppliers</div>`,
            sh('Selling to couples? Open your shop.'),
            plans(
              plan('Free', 'Your page, portfolio and the starter tools; the AI chatbot once Verified.'),
              plan('Plus', 'More live cards, more storage and team seats.', V()),
              plan('Pro', 'Adds the smarter AI chatbot.', V()),
              plan('Ultra', 'The highest limits and the smarter AI chatbot.', V()),
            ),
            fine('Every plan is billed monthly. There is no yearly plan.'),
            `<div class="ctr">${link('See supplier plans', 'arrow-right')}</div>`,
          ),
          `<div class="pclose"><h2>Paid once, for this event and everyone on it.</h2><div>${link('See what Setnayan does for you', 'arrow-right')}</div>${fine('Prices in Philippine peso, read live from the Setnayan catalogue.')}</div>`,
          pubFoot(),
        ].join(''),
      }),
    states: {
      'failed read': () =>
        pubShell({
          body: [
            ...pricingHero(),
            sect(sh('Make it even more yours.'), lede('Couldn’t read the prices of the paid extras. Refresh the page to try again.'), pricingPlans(() => readFailed())),
            pubFoot(),
          ].join(''),
        }),
    },
    kept: [
      'Order from the house standard: hero → event plans → included with every event → add to any event → supplier plans → close',
      'The four event plans; each paid plan opens in place with its buy door ("Sign in to get Event Pro", or "Add to an event" when signed in)',
      'Event Pro’s two prices (while you set up · after) and "Everything, or just the parts you need"',
      '"Included with every event" (six rows, then "See all included"), the add-ons by name, each with its ⓘ detail',
      '"Crafted for every event." four pictures and "Where your people come together." three rows',
      'The four supplier plans per month, "There is no yearly plan.", "See supplier plans"',
      '"Start your event" (the one main button) and the way to the quiz, "See what Setnayan does for you"',
      'Every amount is read from the catalogue; an unread price says "Couldn’t read", an off-sale row is not drawn',
    ],
    removed: [
      'E2: the first-visit tour that opened by itself (spotlight pricing_page_v1)',
      'The second "Start your event" at the close: one main button',
      'Free’s "₱0 / month" on the supplier rows: the name Free says it',
      'Music Maker row: retired (20 Nov); it draws only while the catalogue still sells it',
      'The "Why Setnayan" and "Better together" blocks moved below the prices, so the first prices show without a swipe',
    ],
    sources: [
      'apps/web/app/(shell)/pricing/page.tsx',
      'apps/web/app/(shell)/pricing/_pricing-pickers.tsx',
      'apps/web/app/(shell)/pricing/_pricing-reads.ts',
      'apps/web/app/_components/marketing/plan-buy-cta.tsx',
      'apps/web/lib/event-plans.ts',
      'apps/web/lib/vendor-plan-change-words.ts',
    ],
    questions: ['The shipped page names the first level "Free Event" (owner, 3 Dec); this drawing says "Free". Keep "Free"?'],
  },
  {
    url: '/pricing/plan',
    name: 'What Setnayan does for you',
    fam: 'pub',
    h: 780,
    frame: () =>
      pubShell({
        body: `${quizTop(false, 4)}${quizStep('1 of 3', 'What are you planning?', 'We price a few things by event type.', `<div class="card"><div class="frow"><div class="l">Event type</div><span class="ans">A wedding${ic('chevron-down', 16)}</span></div></div>`)}`,
        sticky: main('Continue', 'arrow-right'),
      }),
    states: {
      'question 3 of 3': () =>
        pubShell({
          body: `${quizTop(true, 67)}${quizStep('3 of 3', 'Do you want the Event Hub to look like yours?', 'Your photos, music, themes and logo.')}`,
          sticky: `<div class="col-g">${main('Yes')}${btn('Not needed', { cls: 'web' })}</div>`,
        }),
      'the price': () =>
        pubShell({
          body: [
            quizTop(true, 100),
            sect(`<div class="lab">Your Setnayan plan</div>`, `<h1 class="hero-n">Your event, built with Setnayan.</h1>`, lede('What you get — made with care, in one place.')),
            plans(
              plan('Everything to plan', 'Guest list, seat plan, Event Hub, door check-in, printables.', 'Included'),
              plan('Event Pro', 'Your photos, music, themes and logo.', P()),
              plan('Your event with Setnayan', `for ${slot('n guests', 'the answer to question 2')}`, peso(RETAIL, true)),
            ),
            `<div class="card"><div class="frow"><div class="l">Buying while I set up my event</div><span class="sw2 on"></span></div></div>`,
            `<div class="ctr">${link('What each one does')}</div>`,
          ].join(''),
          sticky: main('Start your event', 'arrow-right'),
        }),
    },
    kept: [
      'E1: three questions, then the price (it was a long run of yes/no steps)',
      'Question 1 "What are you planning?" with the Event type dropdown (a wedding · a debut, corporate or gala · a birthday, christening or another event · a date or hangout)',
      'Question 2 "How many guests?" with its slider ("Roughly is fine. Nothing here has a guest limit.")',
      'Back and Close on every step, and the thin progress line',
      'The price: what is included, each paid pick with its amount, the total for the event, and "Buying while I set up my event"',
      '"Start your event" (main) and "What each one does"',
      'Under the quiz, below the first screen on every step: "Plans for your event", each plan with its amount and buy door (kept, not drawn in these frames)',
      'Unread prices: "Couldn’t read the plan prices. Refresh the page to try again."',
    ],
    removed: [
      'The yes/no questions for things every event already includes (guest list, seat plan, tickets, door check-in, printables, livestream, plan together): they are one "Included" row in the price',
      'The separate questions for Papic, Live Watch, Event Plus and Setnayan AI: their prices are on Pricing, one tap away ("What each one does")',
      'The "n of n included" highlight: a count',
      '"What Setnayan does for you" old-way block (one place instead of n tools · money kept · hours back from a survey): typed counts and claims; see the question',
    ],
    sources: ['apps/web/app/(shell)/pricing/plan/page.tsx', 'apps/web/app/(shell)/pricing/plan/_plan-quiz.tsx', 'apps/web/app/(shell)/pricing/plan/_plan-steps.ts'],
    questions: [
      'E1: are the three questions event type, guest count, and "Do you want the Event Hub to look like yours?" (Event Pro)?',
      'May the result drop the old-way block (tool count, money kept, hours back)?',
    ],
  },
];
