// My Home: the signed-in person's own home, with its own bar Home · People · Memories · Discover, and every page behind it.
// Approved drawings copied: prototypes/my_home_simpler_2026-12-02 (Yours · ⋯ · Show & sort · ⚙ · the photo),
// prototypes/people_list_needs_you_2026-12-02 (Needs you: Asking you · Waiting for them, then the list) and
// prototypes/discover_everything_else_2026-12-02 (other people's events only; your own shop is left out).
// Shipped pages read: dashboard/(launcher) (yours-list · yours-show-sort · home-gear-sheet · event-card-menu) and
// dashboard/(account)/{people · people/[dependentId] · samahan · library · life-flash · create-event · notifications ·
// billing · profile · creator · search}, plus _components/frontdoor (Discover). Sample data only; no price is typed.
import * as K from './kit.mjs';
const { a, btn, ib, st, row, rows, ic } = K;

const S = K.SAMPLE;
const ME = S.hosts[0];
const SHOP = S.shop;
const hint = (text, then = '') => K.toast(text, then ? { then } : {});
const label = (word) => `aria-label="${word}"`;
const grow = (html) => a(html, 'style="flex:1;min-width:0"');
const sp = '<span class="sp"></span>';
const ini = (n) => n.replace(/&amp;/g, ' ').split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
const first = (n) => n.split(' ')[0];
const key = (n) => n.toLowerCase().replace(/&amp;/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** A person's or a shop's round face: initials on the wash. */
const face = (n, size = 40) => `<span aria-hidden="true" class="lab" style="display:grid;place-items:center;width:${size}px;height:${size}px;border-radius:var(--r-full);background:var(--wash);flex:none">${ini(n)}</span>`;
/** A round icon mark in front of a row. */
const mark = (icon) => `<span aria-hidden="true" style="display:grid;place-items:center;width:40px;height:40px;border-radius:var(--r-full);background:var(--sec);flex:none">${ic(icon, 18)}</span>`;
/** An event's cover as a small thumbnail. */
const cover = (size = 44) => `<span aria-hidden="true" class="ph photo" style="display:block;width:${size}px;height:${size}px;flex:none;border-radius:var(--r-sm)"></span>`;
/** A row whose words may wrap onto a second line. */
const wrow = ({ lead = '', t, s = '', e = '', chev = false }) =>
  `<div class="row">${lead}<div class="t"><b style="white-space:normal">${t}</b>${s ? `<span style="white-space:normal">${s}</span>` : ''}</div>${e ? `<div class="e">${e}</div>` : ''}${chev ? ic('chevron-right', 18) : ''}</div>`;
/** Two states of one control (Follow ↔ Following). Every copy with the same name switches together. */
const flip = (name, off, on) => a(K.step(name, 1, off), 'style="display:contents"') + a(K.step(name, 2, on), 'style="display:contents"');
const stack = (...html) => `<div class="col-g">${html.join('')}</div>`;
const none = (fact, line = '') => `<div class="card pad col-g"><div class="h3">${fact}</div>${line ? `<div class="q">${line}</div>` : ''}</div>`;
const quiet = (line) => `<p class="q" style="margin:0">${line}</p>`;
const kv = (k, v) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`;
const field = (word, control, small = '') => `<div class="frow"><div class="l">${word}${small ? `<small>${small}</small>` : ''}</div>${control}</div>`;
const block = (word, html) => `<div style="display:flex;flex-direction:column;gap:8px;padding:12px 14px"><div style="font-weight:500">${word}</div>${html}</div>`;

// ───────── the sample world of this account (the same event, shop and people as the other tabs) ─────────
const coming = S.guests.filter((g) => g.s === 'coming').length;
const NEED_YOU = 7; // the rows under "Needs you today" on this event's Today, as the sample opens
const cardsOn = SHOP.cards.filter((c) => c.s === 'Online').length;
const INVITED = { n: 'Ana &amp; Miguel', plain: 'Ana & Miguel', type: 'Wedding', date: 'Sat, Mar 13, 2027' };
const PAST = { n: 'Lola Nena turns 80', type: 'Birthday', date: 'Sun, Sep 20, 2026', photos: 9 };
const OWN_PHOTOS = 12; // the same twelve the event's own Memories tab opens with
const LOVED = { n: 'Lola Nena Reyes', rel: 'My grandparent' };
const GROUPS = [
  { n: 'Reyes Clan', s: 'Organizer · Tita Lorna: Sino ang magdadala ng lechon?', id: 'home-group' },
  { n: 'Batch 2015 barkada', s: 'No messages yet', id: '' },
];
const PUT = 'home-put';

// ══════════════════════════ HOME · "Yours" (frame 1) ══════════════════════════
const num = (n, w) => `<div style="display:flex;flex-direction:column;min-width:0;flex:1"><b class="h2">${n}</b><span class="q">${w}</span></div>`;
const hero = `<div ${K.go('host:Today')} role="button" ${label(`Open ${S.event}`)} style="display:flex;flex-direction:column;gap:10px;padding:14px">
<div class="ph photo" style="height:112px;flex:none"><span class="pl">Cover photo</span></div>
<div class="rowf"><span class="badge" id="home-hero-state">You organise this</span>${sp}${a(ib('ellipsis', 'fill'), K.open('home-card-menu'), label('More'))}</div>
<div><div class="lab">${S.type} · ${S.date}</div><div class="hero-n">${S.event}</div></div>
<div class="rowf" style="gap:16px">${num(S.daysToGo, 'days')}${num(NEED_YOU, 'need you')}${num(coming, 'coming')}</div>
</div>`;
const shopRow = () => a(row({ lead: face(SHOP.n), t: SHOP.n, s: `Your shop · 2 new · ${cardsOn} of ${SHOP.cards.length} cards online`, chev: true }), K.go('sup:Today'));
const invitedRow = () => a(row({ lead: cover(), t: INVITED.n, s: `${INVITED.date} · You’re invited`, chev: true }), K.open('home-invited'));
const ownRow = () => a(row({ lead: cover(), t: S.event, s: `${S.dateShort} · ${S.daysToGo} days · ${NEED_YOU} need you`, e: a(ib('ellipsis'), K.open('home-card-menu'), label('More')) }), K.go('host:Today'));
const askingRow = a(row({ lead: mark('user-plus'), t: 'Asking to connect', s: 'People · Needs you', eb: K.count('home-asking', 'ask'), chev: true }), K.go('home:People'));
const NO_MATCH = 'Nothing matches. Events you plan, help with or are invited to show here.';
// By date: the soonest event is the photo, the shop row is always first under it, then one quiet row per event.
const yoursByDate = K.list(
  'home-yours',
  [
    `<div data-item data-s="planning" style="margin-top:-1px">${K.step(PUT, 1, hero)}</div>`,
    K.item(shopRow(), { s: 'shops' }),
    askingRow,
    K.item(invitedRow(), { s: 'invited' }),
  ],
  { emptyWord: NO_MATCH },
);
// By name: no photo; every event is a row.
const yoursByName = K.list(
  'home-yours-n',
  [K.item(shopRow(), { s: 'shops' }), K.item(invitedRow(), { s: 'invited' }), `<div data-item data-s="planning" style="margin-bottom:-1px">${K.step(PUT, 1, ownRow())}</div>`],
  { emptyWord: NO_MATCH },
);
const SHOWS = ['All', 'Planning', 'Invited', 'Helping', 'Shops', 'Celebrated', 'Put away'];
const SORTS = ['By date', 'By name'];
const BLURB = 'Events you plan, help with or are invited to show here.';
const SHOW_VIEW = {
  All: K.view('home-sort', SORTS[0], yoursByDate, true) + K.view('home-sort', SORTS[1], yoursByName),
  Planning: K.step(PUT, 1, rows(ownRow())) + K.step(PUT, 2, none('Nothing under Planning', BLURB)),
  Invited: rows(invitedRow()),
  Helping: none('Nothing under Helping', BLURB),
  Shops: rows(shopRow()),
  Celebrated: rows(a(row({ lead: cover(), t: PAST.n, s: `${PAST.date} · You organised this`, chev: true }), K.open('home-celebrated'))),
  'Put away':
    K.step(PUT, 1, none('Nothing under Put away', 'An event you put away waits here. Nothing is deleted.')) +
    K.step(
      PUT,
      2,
      rows(row({ lead: cover(), t: S.event, s: `${S.dateShort} · Put away`, e: a(btn('Bring it back', { icon: 'archive-restore' }), K.next(PUT, 1), K.set('home-hero-state', 'You organise this', '', 'planning'), hint('Back onto your list.')) })),
    ),
};
const newEventTpl = K.tpl(
  'home-new-tpl',
  K.item(a(row({ lead: cover(), t: '{{v}}', s: 'Just created · You organise this', chev: true }), hint('A new event opens on its own Today. This prototype holds one event dashboard.')), { s: 'planning' }),
);

const homeTab = {
  name: 'Home',
  title: 'Yours',
  actions: `${a(ib('sliders-horizontal', 'fill'), K.open('home-show-sort'), label('Show and sort'))}${a(ib('settings', 'fill'), K.open('home-gear'), label('My Home settings'))}`,
  sub: `${ME} · ${K.count('home-yours', 'planning')} planning · ${K.count('home-yours', 'invited')} invited`,
  body: `${SHOWS.map((s, i) => K.view('home-show', s, SHOW_VIEW[s], i === 0)).join('')}${newEventTpl}`,
  thumb: `${sp}${a(btn('Create an event', { icon: 'plus', rank: 'main' }), K.open('home-create'))}`,
};

// ───────── Create an event (the rise over My Home): type → name → a few details ─────────
const TYPES = [
  ['Wedding', 'The day you say “I do.”'],
  ['Debut', 'Her grand eighteenth.'],
  ['Gender Reveal', 'Pink or blue?'],
  ['Birthday', 'Another year, with your people.'],
  ['Celebration', 'Moments worth gathering for.'],
  ['Travel', 'The trip you’ll always remember.'],
  ['Corporate', 'Where your brand shines.'],
  ['Tournament', 'Game day, elevated.'],
  ['Christening', 'A blessing to remember.'],
];
const YEARLY = ['Celebration', 'Travel', 'Corporate', 'Tournament'];
const BANDS = ['Not sure yet', 'Essentials — Lean & intentional', 'Simple — Comfortable', 'Classic — The sweet spot', 'Elevated — Polished', 'Premium — Entry luxury', 'Luxury — No-compromise', 'No limit — No ceiling'];
const CR = 'home-cr';
const back = (n) => a(btn('Back', { icon: 'chevron-left' }), K.next(CR, n));
const typeStep = ([t, line]) =>
  K.view(
    'home-cr-type',
    t,
    t === 'Wedding'
      ? stack(
          `<div class="card pad col-g"><div class="h3">You’re already planning a wedding</div><div class="q">${S.event} is in planning. You can only plan one wedding at a time. Pick a different type above for anything else.</div></div>`,
          a(btn(`Go to ${S.event}`, { icon: 'arrow-right', rank: 'main', cls: 'cta' }), K.go('host:Today')),
        )
      : stack(quiet(line), a(btn('Next: name it', { icon: 'arrow-right', rank: 'main', cls: 'cta' }), K.next(CR, 2))),
    t === 'Birthday',
  );
const createStep = ([t]) =>
  t === 'Wedding'
    ? ''
    : K.view(
        'home-cr-type',
        t,
        stack(
          YEARLY.includes(t) ? `<div class="card rows">${K.sw({ label: 'Make it a yearly thing', sub: 'We’ll bring it back on your year every year, quietly, so you never miss it.' })}</div>` : '',
          `<div class="eq">${back(2)}${a(btn(`Create ${t.toLowerCase()} event`, { icon: 'check', rank: 'main' }), K.add('home-yours', 'home-cr-name', 'home-new-tpl'), 'data-at="end"', K.next(CR, 1), K.toast('Event created. It’s on your Yours list.', { then: 'close' }))}</div>`,
        ),
        t === 'Birthday',
      );
const createBody = `${K.step(
  CR,
  1,
  stack(
    `<div><div class="lab">Step 1 of 3</div><div class="h2">What kind of event are you planning?</div></div>`,
    `<div class="card rows">${field('Event type', K.select({ id: 'home-cr-type', options: TYPES.map(([t]) => t), on: 'Birthday', views: 'home-cr-type' }))}${field('Who is it for?', K.select({ id: 'home-cr-for', options: ['You', LOVED.n, SHOP.n, 'Someone else'] }))}</div>`,
    TYPES.map(typeStep).join(''),
    K.step('home-cr-ask', 1, `<div>${a(btn('Can’t find yours? Ask us to add it', { rank: 'link' }), K.next('home-cr-ask', 2))}</div>`) +
      K.step(
        'home-cr-ask',
        2,
        stack(
          quiet('We add it with the right suppliers. Meanwhile, start with the closest type.'),
          `<div class="rowf">${grow(K.input({ id: 'home-cr-ask-in', placeholder: 'The kind of event', enter: 'home-cr-ask-go' }))}${a(btn('Send to Setnayan', { icon: 'send' }), 'id="home-cr-ask-go"', K.add('home-cr-asked', 'home-cr-ask-in', 'home-cr-ask-tpl'), K.toast('Sent. We’ll tell you here when it’s added.'))}</div>`,
          `<div data-list="home-cr-asked" class="card rows"><p class="q pempty" data-empty="home-cr-asked" hidden>Nothing asked for yet.</p></div>`,
          K.tpl('home-cr-ask-tpl', K.item(row({ t: '{{v}}', s: 'Asked · we’ll tell you here when it’s added', e: a(ib('x'), K.remove('Request taken back'), label('Take this request back')) }))),
        ),
      ),
  ),
)}${K.step(
  CR,
  2,
  stack(
    `<div><div class="lab">Step 2 of 3</div><div class="h2">Name it</div></div>`,
    K.input({ id: 'home-cr-name', label: 'Event name', placeholder: 'Our event', required: true }),
    quiet('Just the name to start. Add the details next, or anytime later.'),
    `<div class="card pad rowf" style="gap:12px">${ic('lock', 18)}<div style="min-width:0"><b>For you · ${ME}</b><div class="q">To name someone else, change “Who is it for?” on the first step.</div></div></div>`,
    `<div class="eq">${back(1)}${a(btn('Next: the details', { icon: 'arrow-right', rank: 'main' }), K.submit(), K.next(CR, 3))}</div>`,
  ),
)}${K.step(
  CR,
  3,
  stack(
    `<div><div class="lab">Step 3 of 3 · optional</div><div class="h2">A few details</div></div>`,
    `<div class="lab">When</div>`,
    K.pills('home-cr-when', ['Specific date(s)', 'A range']),
    K.view(
      'home-cr-when',
      'Specific date(s)',
      stack(
        K.input({ id: 'home-cr-d1', type: 'date' }),
        K.step('home-cr-opt', 1, `<div>${a(btn('Add another option', { icon: 'plus', rank: 'link' }), K.next('home-cr-opt', 2))}</div>`) +
          K.step('home-cr-opt', 2, stack(K.input({ id: 'home-cr-d2', label: 'Option 2', type: 'date' }), quiet('Up to 4 options.'))),
      ),
      true,
    ),
    K.view('home-cr-when', 'A range', `<div class="g2">${K.input({ id: 'home-cr-from', label: 'From', type: 'date' })}${K.input({ id: 'home-cr-to', label: 'To', type: 'date' })}</div>`),
    K.input({ id: 'home-cr-where', label: 'Where', placeholder: 'Search a city or area…' }),
    K.input({ id: 'home-cr-pax', label: 'Guest count', type: 'number' }),
    `<div class="card rows">${block('Budget feel', `<div>${K.select({ id: 'home-cr-band', options: BANDS })}</div>${quiet('A rough feel. Add your guest count and we’ll show you the range.')}`)}</div>`,
    TYPES.map(createStep).join(''),
  ),
)}`;

// ───────── Billing & receipts (behind the photo). Every Setnayan amount is read from the price table. ─────────
const BILL_SHOW = ['All', 'Purchases', 'Gifts given', 'Payments received', 'Refunds', 'Rewards earned'];
const receipt = (t, s) => K.item(a(row({ t, s, e: K.price(), chev: true }), hint('This would open its receipt')));
const purchases = (k = '') => `<div class="lab">Waiting for payment</div>
${K.list(`home-bill-wait${k}`, [K.item(row({ t: 'Papic credits', s: 'Dec 4, 2026 · Awaiting payment', e: `<div class="rowf">${K.price()}${k ? a(btn('Pay'), hint('This would open checkout')) : a(btn('Pay', { rank: 'main' }), hint('This would open checkout'))}</div>` }))], { emptyWord: 'Nothing is waiting for payment.' })}
<div data-list="home-bill-paid${k}" class="col-g">
<div class="lab">${S.event}</div>
<div class="card rows">${receipt('Event Pro plan', 'Nov 2, 2026 · Paid')}${receipt('Papic credits', 'Nov 18, 2026 · Paid')}</div>
<div class="lab">${SHOP.n}</div>
<div class="card rows">${receipt(`${SHOP.plan} plan`, 'Oct 1, 2026 · Paid')}${receipt(`Booking fee · ${S.event}`, 'Nov 20, 2026 · Paid')}</div>
<p class="q pempty" data-empty="home-bill-paid${k}" hidden>No purchases yet</p></div>`;
const received = rows(
  ...SHOP.clients.filter((c) => c.paid).map((c) => a(row({ t: c.n, s: `${c.paid === c.agreed ? 'Paid in full' : 'First payment'} · ${c.type}`, e: K.peso(c.paid), chev: true }), c.n === S.event ? K.open('sup-client') : hint(`This would open ${c.n.replace(/&amp;/g, '&')} in your shop’s Clients`))),
);
const BILL_PART = {
  Purchases: (k) => purchases(k),
  'Gifts given': () => quiet('No gifts given yet'),
  'Payments received': () => stack(quiet(`What clients paid ${SHOP.n}. Sample amounts.`), received),
  Refunds: () => quiet('No refunds yet'),
  'Rewards earned': () => quiet('No rewards earned yet'),
};
const billingBody = `<div class="card rows">${field('Show', K.select({ id: 'home-bill-show', options: BILL_SHOW, views: 'home-bill' }))}</div>
${K.view(
  'home-bill',
  'All',
  stack(
    quiet(`${K.price()} paid · ${K.count('home-bill-wait')} waiting for payment · ${K.count('home-bill-paid')} receipts`),
    purchases(),
    ...BILL_SHOW.slice(2).map((p) => `<div class="lab">${p}</div>${BILL_PART[p]('')}`),
  ),
  true,
)}${BILL_SHOW.slice(1)
  .map((p) => K.view('home-bill', p, stack(BILL_PART[p]('-p'))))
  .join('')}`;

// ───────── Profile & settings (six groups, one at a time) ─────────
const GROUPS_OF_SETTINGS = ['Profile', 'Guest details', 'Privacy', 'Sign-in & security', 'Preferences', 'Account'];
const NOT_SAID = 'Prefer not to say';
const SETTINGS = {
  Profile: stack(
    K.input({ id: 'home-pf-display', label: 'Display name', value: first(ME), placeholder: 'How you want to appear in the app' }),
    `<div class="g2">${K.input({ id: 'home-pf-first', label: 'First name', value: first(ME) })}${K.input({ id: 'home-pf-last', label: 'Last name', value: ME.split(' ')[1] })}</div>`,
    `<div class="g2">${K.input({ id: 'home-pf-middle', label: 'Middle name' })}${K.input({ id: 'home-pf-suffix', label: 'Suffix', placeholder: 'Jr., II…' })}</div>`,
    quiet('How guest lists and invitations print your name.'),
    K.input({ id: 'home-pf-phone', label: 'Phone', type: 'tel', placeholder: '+63 917 …' }),
    K.input({ id: 'home-pf-bday', label: 'Birthday', type: 'date', value: '1997-03-04' }),
  ),
  'Guest details': stack(
    `<div class="card rows">${field('Meal preference', K.select({ id: 'home-pf-meal', options: ['No default', 'Beef', 'Chicken', 'Fish', 'Vegetarian', 'Vegan', 'Kids', 'No preference'] }))}</div>`,
    K.input({ id: 'home-pf-diet', label: 'Dietary needs / allergies', placeholder: 'halal · nut allergy · …' }),
    `<div class="lab">Personalize your events — optional</div>`,
    `<div class="card rows">${field('Civil status', K.select({ id: 'home-pf-civil', options: [NOT_SAID, 'Single', 'In a relationship', 'Engaged', 'Married', 'Widowed', 'Separated / annulled'], on: 'Engaged' }))}${block('Religion', `<div>${K.select({ id: 'home-pf-faith', options: [NOT_SAID, 'Roman Catholic', 'Muslim', 'Iglesia ni Cristo', 'Christian (other)', 'Other / prefer to describe later'] })}</div>`)}${field('Gender', K.select({ id: 'home-pf-sex', options: [NOT_SAID, 'Female', 'Male'] }))}${K.sw({ label: 'Public birthday and anniversary greetings', on: true })}</div>`,
    quiet('We store your events, not your documents.'),
  ),
  Privacy: stack(
    `<div class="card rows">${K.sw({ label: 'Public profile page', sub: 'setnayan.com/u/carmina', on: true })}${K.sw({ label: 'Can people find you by name?', sub: 'They see your name and photo, and nothing connects until you confirm.', on: true })}${K.sw({ label: 'Share my profile photo with hosts', sub: 'Couples whose event you joined see it on their guest list.' })}${K.sw({ label: 'Reuse my account face profile across my events', sub: 'Each event is separate. Allowing one never allows another.' })}</div>`,
    K.input({ id: 'home-pf-handle', label: 'Your @tag and your address', value: 'carmina', placeholder: 'your-handle' }),
    quiet('3–32 characters: lowercase letters, numbers, hyphens.'),
    `<div>${a(btn('Download my data', { icon: 'download' }), hint('This would prepare a download of your data'))}</div>`,
  ),
  'Sign-in & security': stack(
    `<div class="card pad">${kv('Email', st('On file · verified', 'ok'))}</div>`,
    `<div class="lab">Change password</div>`,
    K.input({ id: 'home-pf-pw0', label: 'Current password', type: 'password' }),
    K.input({ id: 'home-pf-pw1', label: 'New password', type: 'password' }),
    K.input({ id: 'home-pf-pw2', label: 'Confirm new password', type: 'password' }),
    `<div class="card rows">${a(row({ t: 'Other devices', s: 'Sign out everywhere else. This device stays signed in.', chev: true }), hint('Signed out everywhere else. Only this device is still signed in.'))}</div>`,
  ),
  Preferences: `<div class="card rows">${block('Display language', K.pills('home-pf-lang', ['English', 'Tagalog']))}${K.sw({ label: 'Planning reminders', on: true })}${K.sw({ label: 'Marketing emails' })}</div>`,
  Account: stack(
    `<div class="card pad">${kv('Account ID', 'S89USR-4K7M2P9QXT')}${kv('Account type', 'Supplier')}${kv('Language', 'English')}</div>`,
    `<div>${a(btn('Delete my account', { icon: 'trash-2', rank: 'link', cls: 'dngr' }), hint('This would ask you to type DELETE first. Our team reviews every request.'))}</div>`,
  ),
};

// ───────── Your Chapters (My Home ⚙ › Your story › Told) ─────────
const AUDIENCE = ['Only me', 'The people of this event', 'Everyone'];
const AUDIENCE_NOTE = {
  'Only me': 'Nobody else can open it. You can keep writing and choose later.',
  'The people of this event': 'The people of that day can read it: the hosts, the guests who have a seat, and the shops you booked. It stays off your public page.',
  Everyone: 'Anyone with your address can read it, and Setnayan may feature standout chapters on Stories.',
};
const chapter = (n, t, kind, on) => {
  const id = `home-ch-${n}`;
  return K.item(
    `<div style="display:flex;flex-direction:column;gap:8px;padding:12px 14px"><div class="rowf"><div style="flex:1;min-width:0"><b>${t}</b><div class="q">Chapter ${n} · ${kind}</div></div>${a(ib('trash-2'), K.remove('Chapter deleted.'), label(`Delete ${t}`))}</div>
<div class="q">Who can read this?</div><div>${K.select({ id, options: AUDIENCE, on, views: id })}</div>
${AUDIENCE.map((c) => K.view(id, c, quiet(AUDIENCE_NOTE[c]), c === on)).join('')}</div>`,
  );
};
const CH = 'home-chap';
const creatorBody = `${K.step(
  CH,
  1,
  stack(
    `<div class="lab">Partnerships · Discount offers</div>`,
    `<div class="card pad col-g"><div class="rowf"><b style="flex:1">Studio Uno</b>${flip('home-offer', st('Pending', 'warn'), st('Accepted', 'ok'))}</div>${kv('Your rate', 'A discount on your next booking')}${kv('Your viewers', 'The same offer')}
${K.step('home-offer', 1, `<div class="eq">${a(btn('Accept', { icon: 'check' }), K.next('home-offer', 2), hint('Offer accepted — the supplier was notified.'))}${a(btn('Decline', { icon: 'x' }), K.next('home-offer', 3), hint('Offer declined.'))}</div>`)}${K.step('home-offer', 2, quiet('Accepted. Credit this supplier in a chapter when you publish one.'))}${K.step('home-offer', 3, quiet('Declined. Nothing was shared.'))}</div>`,
    `<div class="lab">Your chapters (${K.count('home-chapters')}) · 2026</div>`,
    K.list('home-chapters', [chapter(1, 'Lola Nena at 80', 'Lifestyle', 'Everyone'), chapter(2, 'A week in Siargao', 'Travel', 'Only me')], { emptyWord: 'No chapters yet. Create one, write your story, then publish.' }),
    quiet('Text and links. No photos or videos.'),
    a(btn('New chapter', { icon: 'plus', rank: 'main', cls: 'cta' }), K.next(CH, 2)),
    K.tpl('home-chap-tpl', K.item(row({ t: '{{v}}', s: 'Not placed yet · Only me', e: a(ib('trash-2'), K.remove('Chapter deleted.'), label('Delete this chapter')) }))),
  ),
)}${K.step(
  CH,
  2,
  stack(
    `<div class="h3">New chapter</div>`,
    K.input({ id: 'home-chap-title', label: 'Title', required: true }),
    `<div class="card rows">${field('Type', K.select({ id: 'home-chap-kind', options: ['Wedding', 'Travel', 'Food', 'Lifestyle'] }))}</div>`,
    K.area({ id: 'home-chap-story', label: 'Your story', placeholder: 'Tell it the way you’d tell a friend.', required: true, rows: 4 }),
    K.input({ id: 'home-chap-when', label: 'When did this happen?', type: 'date' }),
    `<div class="card rows">${block('Which event is this about?', `<div>${K.select({ id: 'home-chap-ev', options: ['Not about one of my events', PAST.n] })}</div>${quiet('Optional · only events that are over')}`)}</div>`,
    quiet('Text and links. No photos or videos. Public posts can appear on Google and in AI answers.'),
    `<div class="eq">${a(btn('Cancel', { icon: 'x' }), K.next(CH, 1))}${a(btn('Create chapter', { icon: 'plus', rank: 'main' }), K.submit(), K.add('home-chapters', 'home-chap-title', 'home-chap-tpl'), 'data-at="end"', K.next(CH, 1), hint('Chapter created.'))}</div>`,
  ),
)}`;

// ══════════════════════════ PEOPLE (Needs you first, then the list) ══════════════════════════
const ASKING = ['Nina Robles', 'Rico Manalo', 'Vic Samonte'];
const WAITING = ['Dino Sy', 'Carla Mendoza'];
const LABELS = ['No label yet', 'Partner', 'Spouse', 'Parent', 'Child', 'Sibling', 'Ninong / Ninang', 'Godchild', 'Friend'];
const PEOPLE = [
  { n: 'Paolo Santos', l: 'Partner', g: 'family' },
  { n: 'Lorna Villanueva', l: 'Parent', g: 'family', group: 'Reyes Clan' },
  { n: 'Rosa Santos', l: 'Ninong / Ninang', g: 'ninong' },
  { n: 'Bea Villanueva', l: 'Friend', g: 'friends', group: 'Batch 2015 barkada' },
  { n: 'Daniel Ramos', l: 'Friend', g: 'friends' },
  { n: 'Ana Reyes', l: 'No label yet', g: 'nolabel' },
  { n: 'Miguel Santos', l: 'No label yet', g: 'nolabel' },
];
const PGROUPS = [['family', 'Family', 'heart'], ['ninong', 'Ninong &amp; Ninang', 'hand-heart'], ['friends', 'Friends', 'users'], ['nolabel', 'No label yet', 'user']];
const personId = (p) => `home-person-${key(p.n)}`;
const askItem = (n) => {
  const k = key(n);
  return K.item(
    K.step(
      `home-ask-${k}`,
      1,
      wrow({
      lead: face(n),
      t: n,
      s: `is trying to add you from your ${S.event} event`,
      e: `<div class="rowf"><input type="hidden" id="home-ask-${k}-n" value="${n}">${a(btn('Accept').replace('<span>Accept', `<span id="home-ask-${k}-w">Accept`), label(`Accept ${n}`), K.add('home-people', `home-ask-${k}-n`, 'home-people-tpl'), 'data-at="end"', K.next(`home-ask-${k}`, 2), K.set(`home-ask-${k}-w`, 'Accepted', '', 'done'), hint(`${n} is connected. Find them under No label yet.`))}${a(ib('x'), K.remove(`Declined ${n}`), label(`Decline ${n}`))}</div>`,
      }),
    ),
    { s: 'ask' },
  );
};
const waitItem = (n) => K.item(row({ lead: face(n), t: n, s: 'Waiting for them', e: `<div class="rowf">${a(ib('send'), hint('Sent again.'), label(`Send again to ${n}`))}${a(ib('x'), K.remove(`Your request to ${n} is taken back`), label(`Withdraw ${n}`))}</div>` }));
const needHead = (word, n, action = '') => `<div class="rowf" style="min-height:48px;padding:6px 14px"><b style="flex:1;min-width:0">${word} <span class="q">${n}</span></b>${action}</div>`;
const needsYou = `<div class="lab">Needs you</div>
<div class="card rows">
${needHead('Asking you', K.count('home-asking', 'ask'))}
<div class="rows" data-list="home-asking">${ASKING.map(askItem).join('')}<p class="q pempty" data-empty="home-asking" hidden>Nobody is waiting on your answer right now.</p></div>
${needHead('Waiting for them', K.count('home-waiting'), a(btn('Send again', { icon: 'send' }), hint('Sent again to everyone waiting.'), label('Send again to everyone waiting')))}
<div class="rows" data-list="home-waiting">${WAITING.map(waitItem).join('')}<p class="q pempty" data-empty="home-waiting" hidden>Nobody you asked is still deciding.</p></div>
</div>`;
const personRow = (p) => K.item(a(row({ lead: face(p.n), t: p.n, s: p.group ? `${p.l} · ${p.group}` : p.l, e: ic('pen-line', 18) }), K.open(personId(p)), label(`Open ${p.n}`)), { s: p.g });
const groupHead = ([g, word, icon]) => `<div class="rowf lab" style="padding:10px 14px">${ic(icon, 16)}<span>${word} · ${K.count('home-people', g)}</span></div>`;
const peopleList = `<div class="lab">Your people</div>
<div class="card rows" data-list="home-people">${PGROUPS.map((g) => groupHead(g) + PEOPLE.filter((p) => p.g === g[0]).map(personRow).join('')).join('')}<p class="q pempty" data-empty="home-people" hidden>Nobody here matches. A name and their email invites them: press the add button.</p></div>
${K.tpl('home-people-tpl', K.item(row({ lead: mark('user'), t: '{{v}}', s: 'No label yet · just connected', e: st('Connected', 'ok') }), { s: 'nolabel' }))}
${K.tpl('home-wait-tpl', K.item(row({ lead: mark('user'), t: '{{v}}', s: 'Waiting for them · invited by email', e: `<div class="rowf">${a(ib('send'), hint('Sent again.'), label('Send again'))}${a(ib('x'), K.remove('Your request is taken back'), label('Withdraw'))}</div>` })))}`;
const lovedRow = () => a(row({ lead: face(LOVED.n), t: LOVED.n, s: LOVED.rel, chev: true }), K.open('home-loved-one'));
const groupRow = (g) => a(row({ lead: face(g.n), t: g.n, s: g.s, chev: true }), g.id ? K.open(g.id) : hint('This would open the group’s chat, as Reyes Clan does'));
const foldRow = (name, icon, word, inner) =>
  K.step(name, 1, a(row({ lead: mark(icon), t: word, e: ic('chevron-down', 18) }), K.next(name, 2), label(`Show ${word}`))) +
  K.step(name, 2, `${a(row({ lead: mark(icon), t: word, e: ic('chevron-up', 18) }), K.next(name, 1), label(`Hide ${word}`))}${inner}`);
const folds = `<div class="card rows">
${foldRow('home-f-loved', 'hand-heart', 'Loved ones', lovedRow())}
${foldRow('home-f-groups', 'users', 'Groups', GROUPS.map(groupRow).join(''))}
${foldRow('home-f-tree', 'link-2', 'Your connection tree', `<div style="padding:4px 14px 14px" class="col-g">${quiet('Once you and your closest people confirm each other, the rest works itself out.')}${kv('Paolo Santos', 'Partner')}${kv('Lorna Villanueva', 'Parent')}${kv('Rosa Santos', 'Ninong / Ninang')}${quiet('Name shown once you’re connected.')}</div>`)}
</div>`;
const follow = (n, line, off, on, offLine, onLine) =>
  `<div class="row">${face(n)}<div class="t"><b>${n}</b><span>${flip(`home-fol-${key(n)}`, offLine, onLine)}</span></div>${flip(`home-fol-${key(n)}`, a(btn(off), K.next(`home-fol-${key(n)}`, 2), hint(line[0])), a(btn(on), K.next(`home-fol-${key(n)}`, 1), hint(line[1])))}</div>`;
const PV = ['People', 'Groups', 'Following', 'Followers', 'Loved ones'];
const LV = 'home-loved-new';
const PEOPLE_VIEW = {
  People: stack(needsYou, peopleList, folds),
  Groups: stack(
    K.list('home-groups', GROUPS.map((g) => K.item(groupRow(g))), { emptyWord: 'No group yet. Name it whatever your group calls itself.' }),
    `<div>${a(btn('New group', { icon: 'plus' }), K.open('home-group-new'))}</div>`,
    K.tpl('home-group-tpl', K.item(a(row({ lead: mark('users'), t: '{{v}}', s: 'Organizer · No messages yet', chev: true }), hint('Share the invite link to bring people in.')))),
  ),
  Following: stack(
    `<div class="lab">People you follow</div>`,
    `<div class="card rows">${['Paolo Santos', 'Bea Villanueva', 'Daniel Ramos'].map((n) => follow(n, ['Unfollowed', 'Following again'], 'Unfollow', 'Follow again', 'Connected · you follow each other', 'Unfollowed')).join('')}</div>`,
    quiet('Connect with someone and you follow each other.'),
  ),
  Followers: stack(
    `<div class="lab">People who follow you</div>`,
    `<div class="card rows">${follow('Lorna Villanueva', ['You follow each other', 'Unfollowed'], 'Follow back', 'Unfollow', 'Follows you since Nov 2026', 'You follow each other')}${follow('Rosa Santos', ['You follow each other', 'Unfollowed'], 'Follow back', 'Unfollow', 'Follows you since Nov 2026', 'You follow each other')}</div>`,
    quiet('Guests who say yes to your event follow you on their own.'),
  ),
  'Loved ones': stack(
    K.list('home-loved', [K.item(lovedRow())], { emptyWord: 'No loved ones yet.' }),
    K.step(LV, 1, `<div>${a(btn('Add a loved one', { icon: 'plus' }), K.next(LV, 2))}</div>`) +
      K.step(
        LV,
        2,
        stack(
          `<div class="card rows">${field('What is this?', K.select({ id: 'home-lv-kind', options: ['A person', 'A pet', 'A business', 'Something I own', 'Something else'] }))}${field('Relationship', K.select({ id: 'home-lv-rel', options: ['My child', 'My parent', 'My grandparent', 'My sibling', 'Someone I care for'] }))}</div>`,
          K.input({ id: 'home-lv-name', label: 'Name', enter: 'home-lv-go' }),
          K.input({ id: 'home-lv-bday', label: 'Birthday (optional)', type: 'date' }),
          `<div class="eq">${a(btn('Cancel', { icon: 'x' }), K.next(LV, 1))}${a(btn('Add a loved one', { icon: 'plus', rank: 'main' }), 'id="home-lv-go"', K.add('home-loved', 'home-lv-name', 'home-loved-tpl'), 'data-at="end"', hint('Added to your loved ones'))}</div>`,
        ),
      ),
    K.tpl('home-loved-tpl', K.item(row({ lead: mark('hand-heart'), t: '{{v}}', s: 'My loved one · just added', e: a(ib('x'), K.remove('Record removed'), label('Remove this record')) }))),
  ),
};
const peopleTab = {
  name: 'People',
  title: 'People',
  sub: `${ME} · ${K.count('home-people')} connected`,
  pin: `${K.select({ id: 'home-pv', options: PV, views: 'home-pv' })}${sp}${a(ib('settings', 'fill'), K.open('home-people-settings'), label('People settings'))}`,
  body: PV.map((v, i) => K.view('home-pv', v, PEOPLE_VIEW[v], i === 0)).join(''),
  thumb: `${grow(K.search('home-people', 'Find or invite'))}${a(ib('user-plus', 'pri'), K.open('home-invite'), label('Invite someone'))}`,
};
const personPanel = (p) => ({
  id: personId(p),
  kind: 'sheet',
  tab: 'People',
  title: p.n,
  body: `<div class="rowf" style="gap:12px">${face(p.n, 56)}<div style="min-width:0"><b>${p.n}</b><div class="q">Connected · you follow each other</div></div></div>
<div class="card rows">${field(`How is ${first(p.n)} yours?`, K.select({ id: `${personId(p)}-l`, options: LABELS, on: p.l }), 'Label')}${field('Group', K.select({ id: `${personId(p)}-g`, options: ['No group yet', ...GROUPS.map((g) => g.n)], on: p.group || 'No group yet' }), 'Ask them into a group')}</div>
${rows(
  a(row({ lead: mark('heart-handshake'), t: 'Plan an event together', chev: true }), K.open('home-create')),
  a(row({ lead: mark('external-link'), t: `Open ${first(p.n)}’s page`, chev: true }), hint(`This would open ${p.n}’s public page`)),
)}
<div>${a(btn('Remove from your people', { icon: 'user-minus', rank: 'link', cls: 'dngr' }), hint('This would ask you first. They leave your people; you can add them again any time.'))}</div>`,
  footer: a(btn('Save', { icon: 'check', rank: 'main', cls: 'cta' }), K.toast('Saved', { then: 'close' })),
});
const MEMBERS = [[ME, 'Organizer · Joined Aug 2026', true], ['Lorna Villanueva', 'Joined Aug 2026'], ['Rosa Santos', 'Joined Sep 2026'], ['Paolo Santos', 'Joined Sep 2026']];
const said = (who, line) => K.item(wrow({ lead: face(who), t: who, s: line }));
const GV = ['Usapan', 'Members', 'Events'];
const groupBody = `${K.pills('home-grp', GV)}
${K.view(
  'home-grp',
  'Usapan',
  stack(
    K.list('home-grp-chat', [said('Lorna Villanueva', 'Sino ang magdadala ng lechon sa reunion?'), said('Rosa Santos', 'Ako na sa dessert!'), said('Paolo Santos', 'Kami ni Carmina sa drinks.')], { emptyWord: 'No one has said anything yet. Start it off.' }),
    `<div class="rowf">${grow(K.input({ id: 'home-grp-in', placeholder: 'Message the group', enter: 'home-grp-go' }))}${a(ib('send', 'pri'), 'id="home-grp-go"', K.add('home-grp-chat', 'home-grp-in', 'home-grp-tpl'), 'data-at="end"', label('Send'))}</div>`,
    K.tpl('home-grp-tpl', K.item(wrow({ lead: face(ME), t: 'You', s: '{{v}}' }))),
  ),
  true,
)}${K.view(
  'home-grp',
  'Members',
  stack(
    quiet(`${K.count('home-grp-members')} members · anyone can rename the group or change its photo.`),
    K.list(
      'home-grp-members',
      MEMBERS.map(([n, s, self]) => K.item(row({ lead: face(n), t: self ? `${n} (you)` : n, s, e: self ? a(btn('Leave group', { rank: 'link', cls: 'dngr' }), hint('This would ask you first. A group closes when its last member leaves.')) : a(ib('x'), K.remove('Member removed from the roster.'), label(`Remove ${n}`)) }))),
    ),
    `<div class="lab">Bring people in</div>`,
    `<div class="card rows">${row({ t: 'setnayan.com/samahan/join/RC-7Q2M', s: 'Anyone with this link can join.', e: a(btn('Copy', { icon: 'copy' }), hint('Link copied')) })}${a(row({ lead: ic('refresh-cw', 18), t: 'Rotate link', s: 'The old one stops working at once.', chev: true }), hint('New invite link ready — the old link no longer works.'))}${a(row({ lead: ic('users', 18), t: 'Ask someone from People', chev: true }), K.go('home:People'))}</div>`,
    quiet('A group lives for as long as one person is still in it. It closes on its own when the last member leaves.'),
  ),
)}${K.view(
  'home-grp',
  'Events',
  stack(
    quiet('What this group is going to.'),
    rows(a(row({ lead: cover(), t: 'Reyes Clan reunion', s: 'Reunion · Date to be set · You organise this', chev: true }), hint('A group event opens on its own Today. This prototype holds one event dashboard.'))),
    rows(a(wrow({ lead: mark('plus'), t: 'Plan an event', s: 'A reunion, an outing, a tournament or a party. Every member finds it here.', chev: true }), K.open('home-create'))),
  ),
)}`;

// ══════════════════════════ MEMORIES (your own photos, across every event) ══════════════════════════
const MEM_EVENTS = ['All events', S.eventPlain, PAST.n];
const MEM_SHOW = ['Recent', 'Owned', 'Attended', 'People', 'With me', 'Albums by event', 'Challenges', 'Editorials', 'Saved suppliers'];
const shot = (ev, i, by, me = false) => ({ ev, by, me, open: ev === PAST.n ? 'home-mem-photo-past' : 'home-mem-photo-own', clip: i === 3 });
const OWN_SHOTS = Array.from({ length: OWN_PHOTOS }, (_, i) => shot(S.event, i, ['You', 'Studio Uno', 'Paolo'][i % 3], i % 4 === 0));
const PAST_SHOTS = Array.from({ length: PAST.photos }, (_, i) => shot(PAST.n, i + 10, ['You', 'Lorna', 'Rosa'][i % 3], i % 3 === 0));
const RECENT = [...OWN_SHOTS.slice(0, 7), ...PAST_SHOTS.slice(0, 5)];
const tile = (p, i) =>
  K.item(`<div class="ph${i % 3 === 1 ? '' : ' photo'}" style="aspect-ratio:1;display:grid;place-items:center" ${K.open(p.open)} ${label(`Open a photo from ${p.ev}`)}>${p.clip ? ic('play', 22) : ''}<span class="pl">${p.ev === PAST.n ? 'Lola Nena' : 'C &amp; P'} · ${p.by}</span></div>`);
const grid = (id, shots) =>
  `<div data-list="${id}" style="display:grid;grid-template-columns:repeat(3,1fr);gap:3px">${shots.map(tile).join('')}<p class="q pempty" data-empty="${id}" hidden style="grid-column:1/-1;text-align:center">No event or chapter by that name here.</p></div>`;
const chapterHead = (ev, ch, n) => `<div class="rowf"><b style="flex:1;min-width:0">${ev}</b><span class="q">${ch} · ${n} photos</span></div>`;
const memGrid = { 'All events': grid('home-mem-all', RECENT), [S.eventPlain]: stack(chapterHead(S.event, 'Engagement shoot', OWN_PHOTOS), grid('home-mem-own', OWN_SHOTS)), [PAST.n]: stack(chapterHead(PAST.n, 'The party', PAST.photos), grid('home-mem-past', PAST_SHOTS)) };
const memList = { 'All events': 'home-mem-all', [S.eventPlain]: 'home-mem-own', [PAST.n]: 'home-mem-past' };
const lifeFlashDoor = `<div class="card pad rowf" ${K.open('home-life-flash')} role="button" style="gap:12px">${mark('zap')}<div style="flex:1;min-width:0"><b>Your Life-Flash</b><div class="q">Gathers the moments that mattered most, as your events happen.</div></div>${ic('chevron-right', 18)}</div>`;
const album = (ev, line, act) => K.item(a(row({ lead: cover(52), t: ev, s: line, e: a(ib('share'), hint('Memories link copied'), label('Share the Memories link')), chev: true }), act));
const saved = (s) => K.item(row({ lead: face(s.n), t: s.n, s: `${s.cat} · ${s.s}`, e: a(ib('x'), K.remove(`${s.n.replace(/&amp;/g, '&')} removed from favorites`), label(`Remove ${s.n} from favorites`)) }));
const MEM_VIEW = {
  Recent: MEM_EVENTS.map((e, i) => K.view('home-mem-ev', e, memGrid[e], i === 0)).join(''),
  Owned: stack(quiet('The events you host.'), grid('home-mem-owned', [...OWN_SHOTS.slice(0, 6), ...PAST_SHOTS.slice(0, 3)])),
  Attended: none('No events attended yet', 'The ones you’re invited to gather here too. Their photos land in this lens.'),
  People: stack(
    rows(...[['Paolo Santos', 9], ['Lorna Villanueva', 5], ['Rosa Santos', 4]].map(([n, c]) => row({ lead: face(n), t: n, s: `In ${c} of your photos` }))),
    `<div>${a(btn('Open People', { icon: 'users' }), K.go('home:People'))}</div>`,
  ),
  'With me': stack(quiet('Photos you are in.'), grid('home-mem-me', [...OWN_SHOTS, ...PAST_SHOTS].filter((p) => p.me))),
  'Albums by event': stack(
    quiet('One album per event. This is where a whole event downloads at once.'),
    K.list('home-mem-albums', [album(S.event, `Hosting · ${OWN_PHOTOS} photos · collecting`, K.go('host:Memories')), album(PAST.n, `Hosting · ${PAST.photos} photos`, K.open('home-celebrated'))], { emptyWord: 'No albums yet' }),
  ),
  Challenges: none('No challenge photos yet', 'When your guests answer a challenge, the photos gather here, by challenge.'),
  Editorials: stack(
    quiet('The front-page stories for the weddings you host.'),
    rows(row({ lead: cover(), t: S.event, s: 'Your editorial', e: st('Draft', 'q') })),
    `<div>${a(btn('Edit editorial', { icon: 'pen-line' }), hint(`This would open the story editor of ${S.eventPlain}`))}</div>`,
  ),
  'Saved suppliers': K.list('home-mem-saved', S.suppliers.filter((s) => s.s !== 'Booked').map(saved), { emptyWord: 'No saved suppliers yet. Save a supplier from the marketplace and it lands here.' }),
};
const memoriesTab = {
  name: 'Memories',
  title: 'Memories',
  sub: `${ME} · ${K.count('home-mem-albums')} events`,
  pin: `${K.select({ id: 'home-mem-ev', options: MEM_EVENTS, views: 'home-mem-ev' })}${sp}${a(ib('settings', 'fill'), K.open('home-gear'), label('My Home settings'))}`,
  body: `${lifeFlashDoor}${MEM_SHOW.map((v, i) => K.view('home-mem-show', v, MEM_VIEW[v], i === 0)).join('')}`,
  thumb: `${K.step('home-mem-srch', 1, a(ib('search'), K.next('home-mem-srch', 2), label('Search memories')))}${a(
    K.step('home-mem-srch', 2, `${MEM_EVENTS.map((e, i) => a(K.view('home-mem-ev', e, K.search(memList[e], 'Search memories'), i === 0), 'style="flex:1;min-width:0;display:grid"')).join('')}${a(ib('x'), K.next('home-mem-srch', 1), label('Close search'))}`),
    'style="display:flex;align-items:center;gap:8px;flex:1;min-width:0"',
  )}${sp}${K.select({ id: 'home-mem-show', options: MEM_SHOW, views: 'home-mem-show' })}`,
};
const photoPanel = ({ id, ev, chapter: ch, by, eventDoor }) => ({
  id,
  kind: 'sheet',
  tab: 'Memories',
  title: 'Photo',
  body: `<div class="ph photo" style="height:200px;flex:none"></div>
<div class="card pad">${kv('Event', ev)}${kv('Chapter', ch)}${kv('Taken by', by)}${kv('You', st('You are in it', 'ok'))}</div>
${rows(a(row({ lead: mark('images'), t: 'Event', s: `Open ${ev}’s photos`, chev: true }), eventDoor), a(row({ lead: mark('download'), t: 'Save', s: 'A copy to this phone', chev: true }), hint('Saved to your phone')))}`,
  footer: a(btn('Share', { icon: 'share', rank: 'main', cls: 'cta' }), hint('This would open your phone’s share sheet')),
});
const SCOPES = ['Whole life', '2026', S.eventPlain, PAST.n];
const BEATS = [['Open on a face', 'Paolo, at the engagement shoot'], ['Through someone else’s eyes', 'How Lorna saw it'], ['The ones we hold', `${LOVED.n}, at her eightieth`], ['The present', 'Keep giving it days worth remembering.']];
const beat = ([t, s]) => row({ lead: cover(), t, s });
const remember = (n, c) => {
  const k = `home-lf-${key(n)}`;
  return `<div class="row">${face(n)}<div class="t"><b>${n}</b><span>in ${c} events</span></div>${flip(k, a(btn('Remember ✦'), K.next(k, 2), hint(`${first(n)} is held a little longer in your story.`)), a(btn('Unmark ✦', { icon: 'undo-2' }), K.next(k, 1), hint('Unmarked')))}</div>`;
};
const flashFor = (scope, n) =>
  stack(
    `<div class="ph photo" style="height:190px;flex:none;display:grid;place-items:center">${a(ib('play', 'pri'), hint('This would play your Life-Flash, full screen'), label('Play your Life-Flash'))}<span class="pl">${scope} · ${n} moments</span></div>`,
    rows(...BEATS.slice(0, n > 10 ? 4 : 3).map(beat)),
  );
const lifeFlashBody = `<div class="card rows">${field('Flash scope', K.select({ id: 'home-lf-scope', options: SCOPES, views: 'home-lf-scope' }))}</div>
${SCOPES.map((s, i) => K.view('home-lf-scope', s, flashFor(s.replace(/&/g, '&amp;'), i < 2 ? OWN_PHOTOS + PAST.photos : s === PAST.n ? PAST.photos : OWN_PHOTOS), i === 0)).join('')}
<div class="rowf"><b style="flex:1">Your moments</b>${K.pills('home-lf-order', ['By significance', 'By time'])}</div>
${K.view('home-lf-order', 'By significance', grid('home-lf-sig', [OWN_SHOTS[0], PAST_SHOTS[0], OWN_SHOTS[4], PAST_SHOTS[3], OWN_SHOTS[8], OWN_SHOTS[1]]), true)}${K.view('home-lf-order', 'By time', grid('home-lf-time', [...OWN_SHOTS.slice(0, 3), ...PAST_SHOTS.slice(0, 3)]))}
<div class="lab">The people in your story</div>
<div class="card rows">${remember('Paolo Santos', 2)}${remember('Lorna Villanueva', 2)}${remember('Rosa Santos', 1)}</div>
<div class="card pad col-g"><div class="h3">Your story is still being shot.</div><div class="q">Keep giving it days worth remembering.</div><div>${a(btn('Plan what’s next', { icon: 'calendar-plus' }), K.open('home-create'))}</div></div>`;

// ══════════════════════════ DISCOVER (everything else: never what My Home already shows) ══════════════════════════
const FOLLOWED = [
  { k: 'luz', kind: 'Birthday', nm: 'Tita Luz turns 60', host: 'Lorna Villanueva', rel: 'You follow them · Metro Manila', ask: true },
  { k: 'ines', kind: 'Wedding', nm: 'Daniel &amp; Ines', host: 'Daniel Ramos', rel: 'Connected · Metro Manila', ask: false },
];
const WORLD = [
  { k: 'santos', kind: 'Reunion', nm: 'Santos family reunion', host: 'Rico Santos', rel: 'CALABARZON', ask: true },
  { k: 'amara', kind: 'Christening', nm: 'Amara’s christening', host: 'Joy Dela Cruz', rel: 'Metro Manila', ask: true },
];
const TO_FOLLOW = [['Rico Santos', 'CALABARZON'], ['Joy Dela Cruz', 'Metro Manila']];
const SHOPS = S.suppliers.filter((s) => s.n !== SHOP.n);
const CATS = ['All categories', ...new Set(SHOPS.map((s) => s.cat.replace(/&amp;/g, '&')))];
const plain = (s) => s.replace(/&amp;/g, '&').replace(/’/g, '’');
const evCard = (e) =>
  K.item(`<div class="card" style="display:flex;flex-direction:column;min-width:0">
<div class="ph photo" ${hint(`This would open the Event Hub of ${plain(e.nm)}`)} role="button" ${label(`Open ${e.nm}`)} style="height:96px;border-radius:var(--r-md) var(--r-md) 0 0;display:grid;place-items:center"><b class="h2" style="text-align:center;padding:0 8px">${e.nm}</b></div>
<div style="display:flex;flex-direction:column;gap:6px;padding:10px 12px 12px;min-width:0"><div class="lab">${e.kind}</div>
<div class="rowf" ${hint(`This would open ${e.host}’s public page`)} role="button">${face(e.host, 28)}<b style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${e.host}</b></div>
<div class="q">${e.rel}</div>
${e.ask ? `<div>${flip(`home-join-${e.k}`, a(btn('Ask to join', { icon: 'plus' }), K.next(`home-join-${e.k}`, 2), hint('Asked. The host approves.')), a(btn('Asked', { icon: 'check' }), K.next(`home-join-${e.k}`, 1), hint('Request taken back')))}</div>` : `<div>${st('Guest list only', 'q')}</div>`}
</div></div>`);
const two = (html) => `<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">${html}</div>`;
const shelf = (word, meta = '') => `<div class="rowf"><b class="h3" style="flex:1;min-width:0">${word}</b>${meta}</div>`;
const followBtn = (n) => flip(`home-pf-${key(n)}`, a(btn('Follow', { icon: 'plus' }), K.next(`home-pf-${key(n)}`, 2), hint(`You follow ${n}`)), a(btn('Following', { icon: 'check' }), K.next(`home-pf-${key(n)}`, 1), hint(`Unfollowed ${n}`)));
const toFollow = ([n, where]) => `<div class="row">${face(n)}<div class="t"><b>${n}</b><span>${where}</span></div>${followBtn(n)}</div>`;
const shopCard = (s) => a(row({ lead: face(s.n), t: s.n, s: `${s.cat} · Quezon City`, e: st('Verified', 'ok'), chev: true }), hint(`This would open the shop page of ${plain(s.n)}`));
const SERVICE = [['Same-day edit film', 'Studio Uno'], ['Ceremony strings trio', 'Tinig Strings']];
const serviceCard = ([t, shopName]) => `<div class="card" ${hint(`This would open the service card ${t}`)} role="button" style="display:flex;flex-direction:column;min-width:0"><div class="ph photo" style="height:84px;border-radius:var(--r-md) var(--r-md) 0 0"><span class="pl">Verified shop</span></div><div style="padding:10px 12px 12px;min-width:0"><b>${t}</b><div class="q">${shopName} · Quezon City</div><div class="q">from ${K.price()}</div></div></div>`;
const ARTICLES = [['Off-peak and weekday weddings: the pros and cons', 'Setnayan · 2 Dec'], ['A guide to a destination wedding in the Philippines', 'Setnayan · 30 Nov']];
const seeAll = (what) => a(btn('See all', { rank: 'link' }), hint(`This would open ${what}`));
/** One part of Discover. k keeps the dropdown ids of each copy apart; the Follow and Ask to join states are shared by name. */
const PART = {
  'Upcoming events': (k) =>
    `${k === '' ? '<div data-list="home-disc-up" class="col-g">' : '<div class="col-g">'}${shelf('Upcoming from people you follow')}${two(FOLLOWED.map(evCard).join(''))}${shelf(`More upcoming on ${'Setnayan'}`)}${two(WORLD.map(evCard).join(''))}${k === '' ? '<p class="q pempty" data-empty="home-disc-up" hidden>No public events yet.</p>' : ''}</div>`,
  'People to follow': () => stack(shelf('People to follow'), `<div class="card rows">${TO_FOLLOW.map(toFollow).join('')}</div>`),
  Suppliers: (k) =>
    stack(
      shelf('Suppliers', `<span class="q">verified only</span>${seeAll('the supplier marketplace')}`),
      `<div class="rowf">${K.select({ id: `home-disc-cat${k}`, options: CATS, views: 'home-disc-cat' })}${a(btn('Filters', { icon: 'sliders-horizontal' }), hint('This would open the supplier filters'))}</div>`,
      CATS.map((c, i) => K.view('home-disc-cat', c, rows(...SHOPS.filter((s) => i === 0 || s.cat.replace(/&amp;/g, '&') === c).map(shopCard)), i === 0)).join(''),
    ),
  'Service cards': () => stack(shelf('Service cards', seeAll('every service card')), two(SERVICE.map(serviceCard).join(''))),
  'Event stories': () => stack(shelf('Event stories'), quiet('The first event stories will land right here.')),
  Articles: () => stack(shelf('Articles', seeAll('Articles')), rows(...ARTICLES.map(([t, s]) => a(wrow({ t, s, chev: true }), hint('This would open the article'))))),
  Inspiration: () => stack(shelf('Inspiration'), quiet('Photos from verified suppliers’ shops will land right here.')),
};
const PARTS = Object.keys(PART);
const DISC = ['Discover', ...PARTS];
const FIND = 'home-find';
const FOL = 'home-disc-fol';
const found = (lead, t, s, act) => K.item(a(row({ lead, t, s, chev: true }), act));
const results = K.list(
  'home-found',
  [
    found(cover(), S.event, 'Yours · You organise this', K.go('host:Today')),
    found(face(SHOP.n), SHOP.n, 'Yours · Your shop', K.go('sup:Today')),
    ...[...FOLLOWED, ...WORLD].map((e) => found(cover(), e.nm, `Event · ${e.kind} · ${e.host}`, hint(`This would open the Event Hub of ${plain(e.nm)}`))),
    ...TO_FOLLOW.map(([n, w]) => found(face(n), n, `Person · ${w}`, hint(`This would open ${n}’s public page`))),
    ...SHOPS.map((s) => found(face(s.n), s.n, `Supplier · ${s.cat}`, hint(`This would open the shop page of ${plain(s.n)}`))),
  ],
  { emptyWord: 'Nothing on Setnayan matches that yet.' },
);
const discoverTab = {
  name: 'Discover',
  title: 'Discover',
  sub: `${K.count('home-disc-up')} upcoming`,
  pin: `${K.select({ id: 'home-disc-part', options: DISC, views: 'home-disc' })}${sp}${flip(FOL, a(btn('Following', { icon: 'user' }), K.next(FOL, 2), label('Show only people you follow')), a(btn('Following', { icon: 'check', rank: 'line' }), K.next(FOL, 1), label('Show everyone')))}${a(ib('settings', 'fill'), K.open('home-profile'), label('Profile and settings'))}`,
  body: `${K.step(
    FIND,
    1,
    K.step(FOL, 1, `${K.view('home-disc', 'Discover', stack(...PARTS.map((p) => PART[p](''))), true)}${PARTS.map((p) => K.view('home-disc', p, PART[p](`-${key(p)}`))).join('')}`) +
      K.step(FOL, 2, stack(shelf('Upcoming from people you follow'), two(FOLLOWED.map(evCard).join('')), quiet('Only the people you follow. Press Following again to see everyone.'))),
  )}${K.step(FIND, 2, stack(`<div class="lab">Search · events, people and suppliers</div>`, results))}`,
  thumb: `${K.step(FIND, 1, a(ib('search', 'pri'), K.next(FIND, 2), label('Search Discover')))}${a(
    K.step(FIND, 2, `${grow(K.search('home-found', 'Search events, people, suppliers'))}${a(ib('x'), K.next(FIND, 1), label('Close search'))}`),
    'style="display:flex;align-items:center;gap:8px;flex:1;min-width:0"',
  )}`,
};

export const tabs = [homeTab, peopleTab, memoriesTab, discoverTab];

// ══════════════════════════ THE PANELS ══════════════════════════
const NOTES = [
  ['Nina Robles is asking to connect', 'People · today', K.go('home:People')],
  ['Hardin Florals sent a quote', `${S.event} · today`, K.go('host:Suppliers')],
  ['Lorna Villanueva is coming', `${S.event} · 2 hours ago`, K.go('host:Guests')],
  [`Your second payment to ${SHOP.n} is due`, `${S.event} · Dec 9`, K.go('host:Today')],
  ['Your business permit ends soon', `${SHOP.n} · this week`, K.go('sup:Shop')],
  [`${INVITED.n} invited you`, `${INVITED.date} · yesterday`, K.open('home-invited')],
];

export const panels = [
  // ── the top-right photo (frame 5): the shipped account sheet. Billing and Appearance live only here.
  {
    id: 'home-photo',
    kind: 'sheet',
    tab: 'Home',
    title: ME,
    body: `<div class="card pad rowf" ${K.open('home-profile')} role="button" style="gap:12px">${face(ME, 56)}<div style="flex:1;min-width:0"><b class="h2">${ME}</b><div class="q" style="text-decoration:underline">Profile &amp; settings</div></div><span class="badge">You</span></div>
<div class="lab">Switch to</div>
${rows(
  a(row({ lead: face(ME), t: 'Your events', s: ME, e: ic('check', 18) }), K.go('home:Home')),
  a(row({ lead: face(SHOP.n), t: SHOP.n, s: 'Your shop · 2 new', e: '<span class="badge">Shop</span>' }), K.go('sup:Today')),
  a(row({ lead: mark('external-link'), t: 'View page', s: `${SHOP.n}’s public page` }), hint('This would open your shop’s public page')),
  a(row({ lead: mark('plus'), t: 'Add another account', chev: true }), hint('This would open sign-in for a second account')),
)}
<div class="card rows">
${a(row({ lead: mark('bell'), t: 'Notifications', s: 'View all', chev: true }), K.open('home-notifications'))}
${a(row({ lead: mark('receipt-text'), t: 'Billing &amp; receipts', chev: true }), K.open('home-billing'))}
<div class="frow" data-dark role="switch"><div class="l">Dark<small>Appearance</small></div><span class="sw2"></span></div>
</div>
${rows(
  a(row({ lead: mark('circle-help'), t: 'Help', chev: true }), hint('This would open Help')),
  a(row({ lead: mark('info'), t: 'Show me around', chev: true }), hint('The welcome tour starts again on My Home.', 'close')),
  a(row({ lead: mark('log-out'), t: 'Sign out', chev: true }), hint('This is a prototype: you stay signed in.', 'close')),
)}`,
  },
  // ── Billing & receipts
  { id: 'home-billing', kind: 'sheet', tab: 'Home', title: 'Billing &amp; receipts', body: billingBody },
  // ── Profile & settings
  {
    id: 'home-profile',
    kind: 'sheet',
    tab: 'Home',
    title: 'Profile &amp; settings',
    body: `<div class="card rows">${field('Settings', K.select({ id: 'home-pf-group', options: GROUPS_OF_SETTINGS, views: 'home-pf' }))}</div>
${GROUPS_OF_SETTINGS.map((g, i) => K.view('home-pf', g, SETTINGS[g], i === 0)).join('')}`,
    footer: a(btn('Save changes', { icon: 'check', rank: 'main', cls: 'cta' }), K.toast('Saved.', { then: 'close' })),
  },
  // ── Notifications: the bell's "View all" list
  {
    id: 'home-notifications',
    kind: 'sheet',
    tab: 'Home',
    title: 'Notifications',
    body: `<div class="rowf"><span class="q" style="flex:1">${K.count('home-notes')} here · newest first</span>${a(btn('Mark all read', { icon: 'check-check', rank: 'link' }), hint('All marked read'))}</div>
${K.list('home-notes', NOTES.map(([t, s, to]) => K.item(a(wrow({ t, s, chev: true }), to))), { emptyWord: 'No notifications yet.' })}`,
  },
  // ── ⚙ My Home (frame 4): Profile · Shops · Your story
  {
    id: 'home-gear',
    kind: 'sheet',
    tab: 'Home',
    title: 'My Home',
    body: `<div class="lab">Profile</div>
${rows(
  a(row({ lead: face(ME), t: ME, s: '@carmina · photo, frame, name', e: ic('pen-line', 18) }), K.open('home-profile')),
  a(row({ lead: mark('link-2'), t: 'Public page', s: 'setnayan.com/u/carmina', chev: true }), hint('This would open your public page')),
)}
<div class="lab">Shops</div>
${rows(a(row({ lead: face(SHOP.n), t: 'View your shop page', s: SHOP.n, e: ic('external-link', 18) }), hint('This would open your shop’s public page')))}
<div class="lab">Your story</div>
${rows(
  a(row({ lead: mark('book-open'), t: 'Untold', s: 'Celebrated events with no story yet', chev: true }), K.open('home-celebrated')),
  a(row({ lead: mark('sparkles'), t: 'Told', s: 'Stories you published', chev: true }), K.open('home-creator')),
)}`,
  },
  // ── ⋯ on the event (frame 2): Hub · Chat · Memories · Publish Story · Put away
  {
    id: 'home-card-menu',
    kind: 'sheet',
    tab: 'Home',
    title: S.event,
    body: `<div class="q">${S.date} · You organise this</div>
<div class="card rows">
${a(row({ lead: mark('eye'), t: 'Open your Event Hub', s: 'See your hub as your QR opens it.', chev: true }), K.go('host:Hub'))}
${a(row({ lead: mark('message-circle'), t: 'Open Chat', s: 'Messages with your suppliers.', chev: true }), K.open('h-chat'))}
${a(row({ lead: mark('image'), t: 'Open your Memories', s: 'Photos and videos from this event.', chev: true }), K.go('host:Memories'))}
${a(row({ lead: mark('book-open'), t: 'Publish Story', s: 'Opens the day after your event.', e: ic('lock', 18) }), hint('Publish Story opens the day after your event.'))}
${K.step(PUT, 1, a(row({ lead: mark('archive'), t: 'Put away', s: 'Moves to Show &amp; sort › Put away.', chev: true }), K.next(PUT, 2), K.set('home-hero-state', 'Put away', '', 'putaway'), K.toast('Put away. Nothing is deleted.', { then: 'close' })))}
${K.step(PUT, 2, a(row({ lead: mark('archive-restore'), t: 'Bring it back', s: 'Back onto your list.', chev: true }), K.next(PUT, 1), K.set('home-hero-state', 'You organise this', '', 'planning'), K.toast('Back onto your list.', { then: 'close' })))}
</div>
<div>${a(btn('Delete Event', { icon: 'trash-2', rank: 'link', cls: 'dngr' }), hint('This would ask you first: photos and everything else would be gone for good.'))}</div>`,
  },
  // ── Show & sort (frame 3): search · Show · Worth planning · Sort
  {
    id: 'home-show-sort',
    kind: 'sheet',
    tab: 'Home',
    title: 'Show &amp; sort',
    body: `${K.view('home-sort', SORTS[0], K.search('home-yours', 'Search events'), true)}${K.view('home-sort', SORTS[1], K.search('home-yours-n', 'Search events'))}
<div class="card rows">${field('Show', K.select({ id: 'home-show-sel', options: SHOWS, views: 'home-show' }))}${block('Sort', K.pills('home-sort', SORTS))}</div>
<div class="lab">Worth planning</div>
${rows(a(row({ lead: mark('calendar-days'), t: 'Your birthday, turning 30', s: 'Mar 4', chev: true }), K.open('home-create')))}`,
    footer: a(btn('Show events', { icon: 'check', rank: 'main', cls: 'cta' }), K.close()),
  },
  // ── an event you are invited to: a guest opens the Event Hub from the invitation link
  {
    id: 'home-invited',
    kind: 'sheet',
    tab: 'Home',
    title: INVITED.n,
    body: `<div class="ph photo" style="height:110px;flex:none"><span class="pl">Their cover photo</span></div>
<div class="card pad">${kv('Event', INVITED.type)}${kv('When', INVITED.date)}${kv('Hosts', 'Ana Reyes and Miguel Santos')}${kv('You', st('Invited · no reply yet', 'warn'))}</div>
<div class="card pad col-g"><div class="h3">Your invitation link opens their Event Hub</div><div class="q">A guest never signs in. The link in your invitation email, or the QR on your pass, opens the Event Hub of ${INVITED.n}: the details, your reply, your seat and the photos.</div></div>
<div class="q">Where it is, the schedule and your seat are on their Event Hub. My Home shows only what the hosts shared with your account.</div>`,
    footer: a(btn('Open the Event Hub', { icon: 'external-link', rank: 'main', cls: 'cta' }), hint('This would open their Event Hub, as your invitation link does.')),
  },
  // ── a celebrated event of your own (Show & sort › Celebrated · ⚙ › Untold)
  {
    id: 'home-celebrated',
    kind: 'sheet',
    tab: 'Home',
    title: PAST.n,
    body: `<div class="ph photo" style="height:110px;flex:none"><span class="pl">Cover photo</span></div>
<div class="card pad">${kv('Event', PAST.type)}${kv('When', `${PAST.date} · celebrated`)}${kv('You', 'You organised this')}${kv('Photos', `${PAST.photos} kept in your Memories`)}${kv('Story', st('Untold', 'q'))}</div>
${rows(a(row({ lead: mark('book-open'), t: 'Tell its story', s: 'A chapter about this day, in Your Chapters', chev: true }), K.open('home-creator')))}`,
    footer: a(btn('Open its photos', { icon: 'images', rank: 'main', cls: 'cta' }), K.go('home:Memories')),
  },
  // ── Create an event
  { id: 'home-create', kind: 'rise', tab: 'Home', title: 'Create an event', sub: 'Planning is free', body: createBody },
  // ── Your Chapters
  { id: 'home-creator', kind: 'sheet', tab: 'Home', title: 'Your Chapters', body: creatorBody },

  // ── People ⚙
  {
    id: 'home-people-settings',
    kind: 'sheet',
    tab: 'People',
    title: 'People settings',
    body: `<div class="rowf" style="flex-wrap:wrap">${a(btn('Invite someone', { icon: 'user-plus' }), K.open('home-invite'))}${a(btn('New group', { icon: 'plus' }), K.open('home-group-new'))}${a(btn('Loved ones', { icon: 'hand-heart' }), K.open('home-loved-one'))}</div>
<div class="card rows">${K.sw({ label: 'Can people find you by name?', sub: 'They see your name and photo, never your phone or events, and nothing connects until you confirm.', on: true })}</div>
<div class="q">Off: only someone with your email can add you.</div>`,
  },
  // ── Invite someone (a name finds them; a name and their email invites them)
  {
    id: 'home-invite',
    kind: 'sheet',
    tab: 'People',
    title: 'Invite someone',
    body: `<div class="q">A name is enough to find them on Setnayan; a name and their email invites them.</div>
${K.input({ id: 'home-inv-name', label: 'Their name', placeholder: 'Their name', required: true })}
${K.input({ id: 'home-inv-mail', label: 'Their email', type: 'email', placeholder: 'Their email', required: true })}
<div class="q">They get an email either way.</div>`,
    footer: a(btn('Send invite', { icon: 'send', rank: 'main', cls: 'cta' }), K.submit(), K.add('home-waiting', 'home-inv-name', 'home-wait-tpl'), 'data-at="end"', K.toast('Invite sent. They are under Waiting for them.', { then: 'close' })),
  },
  ...PEOPLE.map(personPanel),
  // ── a loved one's own page: the timeline
  {
    id: 'home-loved-one',
    kind: 'sheet',
    tab: 'People',
    title: LOVED.n,
    body: `<div class="q">${LOVED.rel}</div>
<div class="lab">Timeline</div>
<div class="card rows">
${row({ t: 'Born', s: 'Fri, Sep 20, 1946' })}
${row({ t: 'Added to your loved ones', s: 'Sun, Aug 2, 2026' })}
${a(row({ t: PAST.n, s: `${PAST.date} · ${PAST.type}`, chev: true }), K.open('home-celebrated'))}
${row({ t: 'Turns 81', s: 'Mon, Sep 20, 2027 · upcoming', e: a(btn('Plan it', { icon: 'calendar-plus' }), K.open('home-create')) })}
</div>
<div class="lab">Care</div>
${rows(
  a(row({ lead: mark('link-2'), t: 'Copy hand-over link', s: 'For the day this page becomes their own account', chev: true }), hint('Hand-over link copied')),
  a(row({ lead: mark('heart-handshake'), t: 'Share with your spouse', s: 'Shown once you are connected as spouses', chev: true }), hint('This opens once you and your spouse are connected')),
)}`,
  },
  // ── one group: Usapan · Members · Events
  { id: 'home-group', kind: 'sheet', tab: 'People', title: GROUPS[0].n, body: groupBody },
  // ── New group
  {
    id: 'home-group-new',
    kind: 'sheet',
    tab: 'People',
    title: 'Create a group',
    body: `${K.input({ id: 'home-gn-name', label: 'Name', placeholder: 'Barkada ni Carmina · San Roque Parish Youth · Clan Reyes', required: true })}
${K.area({ id: 'home-gn-about', label: 'Description (optional)', placeholder: 'Ano’ng group ’to? (optional)' })}
<div class="q">It joins your Groups: choose Groups in the People picker.</div>`,
    footer: a(btn('Create group', { icon: 'plus', rank: 'main', cls: 'cta' }), K.submit(), K.add('home-groups', 'home-gn-name', 'home-group-tpl'), 'data-at="end"', K.toast('Set na ’yan. Share the invite link to bring people in.', { then: 'close' })),
  },

  // ── a photo, opened
  photoPanel({ id: 'home-mem-photo-own', ev: S.event, chapter: 'Engagement shoot', by: 'Studio Uno', eventDoor: K.go('host:Memories') }),
  photoPanel({ id: 'home-mem-photo-past', ev: PAST.n, chapter: 'The party', by: 'Lorna Villanueva', eventDoor: K.open('home-celebrated') }),
  // ── Life-Flash
  { id: 'home-life-flash', kind: 'rise', tab: 'Memories', title: 'Life-Flash', sub: 'The moments that mattered most', body: lifeFlashBody },
];
