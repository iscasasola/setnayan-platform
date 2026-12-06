// Demos B: the sample event (/sample): its landing and each persona's door. Drawn for the owner's OK, not approved.
// Owner, 6 Dec: "stay but update it." The landing moves into the public shell; each persona opens what that person sees today.
import { shell, rows, row, btn, ib, st, slot, peso, ic, pubShell, pubFoot, hubShell } from '../house-lib.mjs';

// ───────── the fixtures' own facts (apps/web/lib/sample-event/snapshot.ts). Nothing below is made up. ─────────
const EVENT = 'Maria and Jose';
const CEREMONY = { at: '3:00 PM', place: 'Kapilya ng Liwanag, Tagaytay' };
const RECEPTION = { at: '5:00 PM', place: 'The Glasshouse at Hacienda Alon, Tagaytay' };
// NO DATE IS STORED: the wedding is the nearest Saturday on or after today + 3 months, so the date is read at runtime.
const DAY = () => slot('the wedding day', 'sampleDay(now).label · lib/sample-event/date.ts');
const TOGO = () => slot('n days', 'sampleDay(now).daysToGo · lib/sample-event/hub.ts');
// The three personas, word for word (PERSONAS). Today the page offers only the two with a guestKey.
const PERSONAS = [
  ['The bride’s cousin', 'A guest with a plus-one. Her pass, her seat and the day’s schedule.'],
  ['The bride’s sister', 'The maid of honor. Her role, her table and when she walks.'],
  ['Maria and Jose', 'The couple planning it. Guests, suppliers, budget and the day.'],
];
const COUSIN = {
  name: 'Bea Villanueva',
  role: null,
  wear: 'In the wedding colours',
  arrive: '2:30 PM',
  withYou: 'Rafael Torres',
  table: 'Table 3',
  seat: 'Seat 3',
  mates: 'Lorna Villanueva, Rosa Santos, Rafael Torres',
};
const SISTER = {
  name: 'Ana Santos',
  role: 'Maid of Honor',
  side: 'Bride’s side',
  wear: 'Plum, floor length',
  arrive: '1:00 PM',
  withYou: null,
  table: 'VIP Table',
  seat: 'Seat 6',
  mates: 'Eduardo Reyes, Corazon Reyes, Ramon Aquino',
};

// ───────── local pieces (helpers only, no new CSS) ─────────
// Swap the helper's stand-in data for the fixtures'. It throws if the helper stops drawing the stand-in, so a frame can never keep it silently.
const must = (html, from, to) => {
  const hit = typeof from === 'string' ? html.includes(from) : from.test(html);
  if (!hit) throw new Error(`demos-b: the shell helper no longer draws ${from}`);
  return typeof from === 'string' ? html.split(from).join(to) : html.replace(from, () => to);
};
const lab = (word, extra = '') => `<div class="lab" style="text-transform:uppercase;letter-spacing:.1em;${extra}">${word}</div>`;
const lede = (word) => `<p class="q" style="font-size:15px;line-height:1.45">${word}</p>`;
// A row's second line that may wrap (the persona lines are whole sentences).
const wrap = (word) => `<span style="display:block;white-space:normal">${word}</span>`;
const hair = '<div style="border-top:1px solid var(--line)"></div>';

// ───────── 1 · /sample, in the public shell ─────────
// The top block is the only block that carries the dark glow, so it runs the full width of the frame.
const BLEED = 'margin:0 calc((100% - 100cqw) / 2);padding:4px calc((100cqw - 100%) / 2) 20px';
const landing = () =>
  pubShell({
    body: [
      `<div class="band" style="${BLEED}"><div class="col-g">${lab('Sample event')}<h1 class="hero-n">${EVENT}</h1>${lede(
        `A wedding in preparation. Look around as one of ${slot('n', 'the personas drawn: sample.personas')} people. Nothing you do here is saved.`,
      )}</div></div>`,
      `<div class="col-g"><div class="lab">Look around as</div>${rows(PERSONAS.map(([t, s]) => row({ t, s: wrap(s), chev: true })))}</div>`,
      btn('Start your own event', { rank: 'main', cls: 'web' }),
      pubFoot(),
    ].join(''),
  });

// ───────── 2 · the guest's door: the approved Event Hub, with the fixtures' data ─────────
// Before the day the Hub's bar is Home · Details · Me (site-nav.ts): Story needs a story and Camera needs Papic, and the fixtures have neither.
const HUB_TABS = [['house', 'Home'], ['info', 'Details'], ['user', 'Me']];
const hubNav = (on) => `<nav class="hnav">${HUB_TABS.map(([i, l]) => `<div class="c${l === on ? ' on' : ''}">${ic(i)}<span>${l}</span></div>`).join('')}</nav>`;
// The way out (approved 3 Dec): one pill, top left. In the sample it goes back to /sample (exitHref="/sample").
const EXIT = `<div class="hhead" style="padding-left:12px">${btn('SETNAYAN', { icon: 'chevron-left' })}<span class="sp"></span><span class="hserif" style="font-size:19px;padding-right:4px">M &amp; J</span></div>`;
const EXIT_COVER = `<div class="hhead" style="padding-left:12px">${btn('SETNAYAN', { icon: 'chevron-left' })}</div>`;
// The page's own marker, word for word: "Sample event · N days to go".
const MARK = () => lab(`Sample event · ${TOGO()} to go`, 'text-align:center');

const hub = ({ on, cover = false, body }) => {
  let h = hubShell({ on: 'Home', cover, title: on, body });
  h = must(h, /<nav class="hnav">[\s\S]*?<\/nav>/, hubNav(on));
  if (cover) {
    h = must(h, 'A&amp;M', 'M&amp;J');
    h = must(h, 'Ana and Miguel', EVENT);
    h = must(h, 'March 13, 2027', DAY());
    return must(h, '<div class="hcover">', `${EXIT_COVER}<div class="hcover" style="padding-top:8px">`);
  }
  return must(h, /<div class="hhead">[\s\S]*?<\/div>/, EXIT);
};

// One centred block of the Me page (approved 3 Dec: a small label over the fact, hairlines between).
const part = (label, fact, sub = '') =>
  `<div class="col-g ctr" style="gap:4px">${lab(label)}<div class="hserif" style="font-size:22px;line-height:1.2">${fact}</div>${sub ? `<div class="q" style="font-size:14px;line-height:1.4">${sub}</div>` : ''}</div>`;
const greeting = (p) =>
  `<div class="col-g ctr" style="gap:4px">${lab('Your invitation')}<div class="hserif" style="font-size:30px;line-height:1.1">${p.name}</div>${p.role ? `<div class="q" style="font-size:14px">${p.role} · ${p.side}</div>` : ''}<div style="margin-top:4px">${DAY()}</div>${lab('Ceremony', 'margin-top:8px')}<div>${CEREMONY.place}</div>${lab('Reception', 'margin-top:4px')}<div>${RECEPTION.place}</div></div>`;
// The ticket is a PICTURE (the shipped renderer's PNG, served at /sample/pass/<key>): drawn as a grey block, never re-drawn by hand.
const ticket = (p) =>
  `<div class="col-g ctr">${lab('Your ticket')}<div style="display:flex;gap:14px;align-items:center;text-align:left"><div class="ph" style="width:84px;height:112px;flex:none"><span class="pl">ticket</span></div><div><div class="hserif" style="font-size:19px">${p.name}</div><div class="q" style="font-size:14px">Show this at the door.</div></div></div><div class="rowf" style="justify-content:center">${btn('Save my ticket', { icon: 'download' })}${btn('Copy link', { icon: 'copy' })}</div></div>`;
const seat = (p) =>
  part('Your table', p.table, `${p.seat} · with ${p.mates} and ${slot('n more', 'sampleSeat().tablemates · lib/sample-event/hub.ts')}`) +
  `<div class="ph" style="height:110px"><span class="pl">The seat plan · your table marked YOU</span></div>`;

const hubMe = (p) =>
  hub({
    on: 'Me',
    body: [
      MARK(),
      greeting(p),
      hair,
      ticket(p),
      hair,
      p.role ? part('Your role', p.role, slot('You walk 4th', 'sampleMarchPlace · lib/march-place.ts')) : '',
      `<div class="g2">${part('What to wear', `<span style="font-size:17px">${p.wear}</span>`)}${part('Arrive by', p.arrive)}</div>`,
      p.withYou ? part('Coming with you', p.withYou) : '',
      hair,
      seat(p),
    ].join(''),
  });

// The day-only doors, word for word (SAMPLE_DAY_ONLY). Each opens nothing: the sample is never on the day.
const DAY_ONLY = [
  ['Check-in', 'Your ticket is scanned once at the door.', ''],
  ['Live Watch', 'Follow the ceremony live if you cannot be there.', ''],
  ['Papic camera', 'Your photos go straight into the couple’s album.', ''],
  ['The reveal', 'The couple’s opening, the moment the day begins.', 'Reveal · Event Pro'],
];
const dayOnly = rows(
  DAY_ONLY.map(([t, s, pro]) => row({ t: pro ? `${t} ${st(pro, 'acc')}` : t, s: wrap(s), e: '<span style="display:block;width:100px">Opens on the wedding day</span>' })),
);
const hubHome = () =>
  hub({
    on: 'Home',
    cover: true,
    body: `<div class="card pad col-g ctr" style="gap:4px">${lab('Sample event')}<div class="hserif" style="font-size:26px">${TOGO()} to go</div></div><div class="lab">The Day</div>${dayOnly}`,
  });

const hubDetails = () =>
  hub({
    on: 'Details',
    body: [
      '<div class="lab">The program</div>',
      rows(
        row({ t: 'Ceremony', s: wrap(`${CEREMONY.place} · starts with The Wedding March`), eb: CEREMONY.at }),
        row({ t: 'Reception', s: wrap(`${RECEPTION.place} · starts with cocktails`), eb: RECEPTION.at }),
      ),
      `<div class="q">${slot('n moments', 'sampleScheduleBlocks(now) · lib/sample-event/hub.ts')} under the two chapters, each with its time.</div>`,
      '<div class="lab">The entourage</div>',
      rows(
        row({ t: 'Principal Sponsors', s: wrap('Eduardo Reyes · Corazon Reyes · Ramon Aquino · Teresita Aquino') }),
        row({ t: 'Best Man · Maid of Honor', s: 'Daniel Ramos · Ana Santos' }),
        row({ t: slot('n more groups', 'sampleMarch() · in walking order'), s: wrap('Secondary sponsors, bridesmaids and groomsmen, bearers, flower girl'), chev: true }),
      ),
      '<div class="lab">Dress code</div>',
      `<div class="card pad col-g" style="gap:8px"><div class="h3">Garden formal in ivory, blush and plum</div><div class="chips"><span class="chip">Ivory</span><span class="chip">Blush</span><span class="chip">Plum</span><span class="chip">Gold</span></div></div>`,
    ].join(''),
  });

// Owner, 6 Dec ("3. yes"): the sample couple's event gets sample suppliers, a budget and payments as FIXTURES: never a table,
// never real money, no catalog price. An amount is still a value read at runtime (from the fixtures, formatted by lib/php.ts), so it
// is drawn as a read slot: the builder writes the fixture amounts, this drawing types none.
const SAMPLE_PESO = (what) => slot('₱ sample amount', `${what}: the sample fixtures (lib/sample-event), shaped like resolveEventMoney, formatted by lib/php.ts`);
// The Suppliers tab is approved (3 Dec, suppliers_simplest: one page with Find and My list) and is NOT redrawn: this frame shows its
// My list filled from the sample fixtures.
const coupleSuppliers = () => {
  const sw = `<span class="ffsw" role="group" aria-label="Find or My list"><span>Find</span><span class="on">My list</span></span>`;
  const sup = (name, cat, word, tone, money) => row({ t: name, s: cat, e: `${st(word, tone)}${money ? `<br>${money}` : ''}`, chev: true });
  let h = shell({
    fam: 'ev',
    on: 'Suppliers',
    back: true,
    title: 'Suppliers',
    sub: `${DAY()} · ${slot('n quotes in', 'the sample fixtures')} · ${slot('n to pay', 'the sample fixtures')}`,
    pin: `${sw}<span class="sp"></span>${ib('settings')}`,
    oneCol: true,
    list: [
      rows(
        sup('Sample caterer', 'Catering', 'Booked', 'ok', `${SAMPLE_PESO('left to pay')} left`),
        sup('Sample photographer', 'Photo &amp; Video', 'Booked', 'ok', `${SAMPLE_PESO('left to pay')} left`),
        sup('Sample florist', 'Florist', 'Quote in', 'warn', SAMPLE_PESO('the quote')),
        sup('Sample host', 'Host / emcee', 'In your list', 'q', ''),
      ),
      '<p class="q">Sample suppliers. Nothing you do here is saved.</p>',
    ].join(''),
  });
  h = must(h, 'Carmina &amp; Paolo', EVENT);
  return must(h, '>CP<', '>MJ<');
};

// ───────── 3 · the couple's door: the approved five-tab event, with the fixtures' data ─────────
// Today is approved (3 Dec) and is NOT redrawn: its five facts are listed as rows, each with the sample's value.
const coupleToday = () => {
  let h = shell({
    fam: 'ev',
    on: 'Today',
    back: true,
    title: 'Today',
    sub: `Sample event · Wedding · ${DAY()}`,
    oneCol: true,
    list: [
      rows(
        row({ t: TOGO(), s: 'days to go', chev: true }),
        row({ t: slot('n guests', 'countsTowardEvent · lib/guests.ts, over the fixture guests'), s: 'coming', chev: true }),
        row({ t: SAMPLE_PESO('what is still owed'), s: 'to pay', chev: true }),
        row({ t: `Ceremony · ${CEREMONY.at}`, s: 'next on the schedule', chev: true }),
        row({ t: 'Free', s: 'your plan', chev: true }),
      ),
      '<div class="h2" style="margin-top:4px">Needs you today</div>',
      rows(
        row({
          t: `${slot('n guests', 'rsvp_status pending · the fixture guests')} have not replied`,
          s: wrap('Guests · Nina Robles, Rico Manalo, Vic Samonte, Dino Sy'),
          chev: true,
        }),
      ),
      '<p class="q">Nothing you do here is saved.</p>',
    ].join(''),
  });
  h = must(h, 'Carmina &amp; Paolo', EVENT);
  return must(h, '>CP<', '>MJ<');
};

export const screens = [
  // 1 ───────── /sample
  {
    url: '/sample',
    name: 'Sample event',
    frames: [
      { label: 'The landing · phone', size: 'p390', fn: landing },
      { label: 'The landing · desktop', size: 'd1280', fn: landing },
    ],
    kept: [
      'Every word and row comes from the fixtures through loadSampleOrNotFound(): the eyebrow "Sample event", the name "Maria and Jose", each persona’s title and line.',
      'The list’s own name, "Look around as", and its rows: one press opens that persona’s door.',
      'One main button, "Start your own event", to routes.start().',
      'A persona with nothing built is not listed (final check A1-004): the list draws only the personas that open.',
      'The switch stays: with platform_settings.sample_event_enabled off, every /sample address is a plain 404 for all but an internal account.',
      'Never indexed, in no sitemap; no server action, no table (the two guard tests).',
    ],
    removed: [
      'The old look: its own <main>, the mulberry pill, text-[11px] and tracking-[0.2em]. It moves into the public shell (top bar and footer) and the house type scale.',
      'Code today: the row "Maria and Jose" is NOT offered (its guestKey is null). The ruling makes it the third row, opening the couple’s five-tab event.',
      'Code today: the line reads "Look around as one of N guests — nothing you do here is saved." With the couple offered it reads "people", in two short sentences.',
    ],
    sources: [
      'apps/web/app/sample/page.tsx',
      'apps/web/app/sample/layout.tsx',
      'apps/web/lib/sample-event/snapshot.ts',
      'apps/web/lib/sample-event/switch.server.ts',
      'apps/web/lib/sample-event/gate.ts',
      'apps/web/app/sample/the-sample-is-sealed.test.ts',
    ],
    questions: [
      'With the couple offered, the line says "one of N people", not "guests". OK? Yes or no.',
      'The public footer is added because the page moves into the public shell. Keep it? Yes or no.',
    ],
  },

  // 2 ───────── /sample/hub/[guestKey]
  {
    url: '/sample/hub/[guestKey]',
    name: 'Sample event · a guest’s Event Hub',
    frames: [
      { label: 'The bride’s cousin · Home', size: 'p390', fam: 'hub', fn: hubHome },
      { label: 'The bride’s cousin · Details', size: 'p390', fam: 'hub', fn: hubDetails },
      { label: 'The bride’s cousin · Me', size: 'p390', fam: 'hub', h: 1040, fn: () => hubMe(COUSIN) },
      { label: 'The bride’s sister · Me', size: 'p390', fam: 'hub', h: 1040, fn: () => hubMe(SISTER) },
      { label: 'The bride’s cousin · Home · desktop', size: 'd1280', fam: 'hub', h: 800, fn: hubHome },
    ],
    kept: [
      'Every part the page mounts today, drawn by the shipped Hub parts: the greeting, the ticket, Your role · What to wear · Arrive by · Coming with you, Your table with the seat plan, The program, The entourage in march order, Dress code, and The Day.',
      'The page’s own marker, "Sample event · N days to go".',
      'The way out goes back to /sample (exitHref="/sample"), drawn as the approved exit pill (3 Dec).',
      'The ticket is the shipped renderer’s picture, served at /sample/pass/<key> (a picture address, no page). "Save my ticket" and "Copy link" are its two buttons; its QR opens this same sample hub.',
      'The Day’s four doors each say "Opens on the wedding day" and open nothing: the sample is never on the day. The reveal carries its Event Pro mark from HUB_PARTS.',
      'The date is never stored: the nearest Saturday on or after today + 3 months. Seats show because the fixtures say seatsPublished.',
      'Only a fixture guest’s key opens; any other key is a 404. Nothing posts, nothing is saved, no table is read.',
      'Fixture facts drawn: Bea Villanueva, Table 3, Seat 3, arrives 2:30 PM, with Rafael Torres. Ana Santos, Maid of Honor, VIP Table, Seat 6, arrives 1:00 PM.',
    ],
    removed: [
      'Code today: one long page with no cover and no bottom bar. The ruling opens the Event Hub as it is now: the cover on Home, and the bar a guest sees before the day (Home · Details · Me).',
      'Code today: a close "X" beside the Setnayan mark. Drawn as the approved "‹ SETNAYAN" pill; it still goes to /sample.',
      'The typed sizes (text-[11px], tracking-[0.2em]) on the marker and The Day list move to the Hub’s own type.',
      'Not drawn because the sample does not mount them: the reply button, "Stop keeping a record", "Sign out of this invitation", "Leave this event", Apple Wallet. Each would post or sign someone in.',
    ],
    sources: [
      'apps/web/app/sample/hub/[guestKey]/page.tsx',
      'apps/web/app/sample/pass/[guestKey]/route.ts',
      'apps/web/lib/sample-event/hub.ts',
      'apps/web/lib/sample-event/pass.ts',
      'apps/web/lib/sample-event/snapshot.ts',
      'apps/web/lib/sample-event/date.ts',
      'apps/web/app/[slug]/_lib/site-nav.ts',
      'apps/web/app/[slug]/_components/invitation-shell.tsx',
      'apps/web/app/[slug]/_components/guest-ticket.tsx',
      'apps/web/app/sample/the-sample-hub-reaches-no-table.test.ts',
      'Setnayan-specs prototypes/walkthrough5_two_drawings_2026-12-01.html',
      'Setnayan-specs prototypes/event_hub_exit_and_leave_2026-12-03_fable.html',
    ],
    questions: [
      'The guest’s door lands on Home (the cover), as a real guest’s link does. Yes or no (no = it lands on Me, on the ticket)?',
      'The split by tab is drawn as: Home holds the cover, days to go and The Day; Details holds the program, entourage and dress code; Me holds the invitation, ticket, role, wear, arrive and seat. OK? Yes or no.',
      'The bar reads Home · Details · Me: the fixtures have no love story and no Papic, so no Story and no Camera. OK? Yes or no.',
      'The ticket stays a picture address of its own (/sample/pass/<key>), with no page. Yes or no.',
      'The page’s own note plans a persona switcher inside the hub. It is not built and not drawn; the way to switch is back to /sample. Add a switcher? Yes or no.',
    ],
  },

  // 3 ───────── the couple's door. No address exists today: the catch-all answers 404 for it.
  {
    url: '/sample/[...rest]',
    name: 'Sample event · the couple’s event (no address today)',
    frames: [
      { label: 'Maria and Jose · Today · phone', size: 'p390', fam: 'ev', fn: coupleToday },
      { label: 'Maria and Jose · Today · desktop', size: 'd1280', fam: 'ev', fn: coupleToday },
      { label: 'Maria and Jose · Suppliers · My list · phone', size: 'p390', fam: 'ev', fn: coupleSuppliers },
    ],
    kept: [
      'The catch-all still answers 404 for every /sample address no page claims. The couple’s page sits beside it and opens through loadSampleOrNotFound().',
      'The approved five tabs, unchanged: Today · Guests · Suppliers · Hub · Memories. Today’s five facts and "Needs you today" are the approved ones (3 Dec), filled from the fixtures.',
      'From the fixtures: the name, the derived day, Ceremony at 3:00 PM, the guests who are coming, and the four who have not replied (Nina Robles, Rico Manalo, Vic Samonte, Dino Sy).',
      'The plan reads Free: the sample is Free first (lib/sample-event/pass.ts draws the free look).',
      'The same "Sample event" marker the hub page prints, and the landing’s own words, "Nothing you do here is saved."',
      'Sealed like the rest: no table, no server action, no real event id. Edits stay in the visitor’s browser (the snapshot’s own note: sessionStorage only).',
    ],
    removed: [
      'Code today: the couple persona opens NOTHING. Its guestKey is null, the landing does not list it, and no page exists. The ruling makes it open the five-tab event.',
      'A new address is needed for it under /sample (this record uses the catch-all’s address because no other exists).',
      'Owner, 6 Dec ("yes"): the fixtures gain sample suppliers, a budget and payments (lib/sample-event/), never a table and never real money. "To pay" and the Suppliers tab read them through the shapes the real pages use: booked is BOOKED_EVENT_VENDOR_STATUSES, totals are shaped like resolveEventMoney, and every peso goes through lib/php.ts. No catalog price is typed into a fixture.',
      'The amounts are drawn as read slots ("₱ sample amount"): the builder writes the fixture amounts; this drawing types none. The supplier names here are placeholders, not fixture names.',
      'The Suppliers tab is the approved one (3 Dec: Find and My list) and is shown on My list with the sample rows. The Guests, Hub and Memories tabs are not drawn: each wears its approved drawing (1 Dec) with the fixtures’ rows.',
    ],
    sources: [
      'apps/web/app/sample/[...rest]/page.tsx',
      'apps/web/app/sample/page.tsx',
      'apps/web/lib/sample-event/snapshot.ts',
      'apps/web/lib/sample-event/pass.ts',
      'apps/web/app/sample/the-sample-is-sealed.test.ts',
      'Setnayan-specs prototypes/today_planners_2026-12-03/index.html',
      'Setnayan-specs prototypes/event_dashboard_simpler_2026-12-01/index.html',
    ],
    questions: [
      'The couple’s door lands on Today. Yes or no?',
      'Its address: /sample/event, with the five tabs under it. Yes or no?',
      { q: 'Add sample suppliers, a budget and payments to the fixtures, so Suppliers and "to pay" show something? Yes or no (no = those two are left out of the sample).', owner: '"yes". Sample suppliers, a budget and payments are added as fixtures: never a table, never real money.' },
      'The back arrow on the top bar returns to /sample, as the hub’s exit does. Yes or no?',
      'A visitor has no account: hide the bell and the profile photo in the sample? Yes or no.',
      'Every button that saves keeps its change in the visitor’s browser only, and says so once. Yes or no?',
    ],
  },
];
