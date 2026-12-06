// Admin › People: the tab (approved drawing admin_reorg_2026-11-16, "Full · People", owner 17 Nov: "The Look up and Papers
// cards are gone: this list and Show & sort do their job") and the three merged pages behind it, each ONE page with ONE dropdown:
//   Look up (/admin/accounts)              · Who ▾ Everyone · People · Shops · Events · Venues · Demo shops
//   Papers  (/admin/verify)                · Which ▾ Three papers (shops) · ID documents (/admin/verification-docs)
//   Ties    (/admin/vendor-partnerships)   · Show ▾ Partnerships · Recommendations (/admin/vendor-recommendations)
// Records open on top as sheets: a person (users/[userId]), a shop (vendors/[id] + its plan, team and the unclaimed-shop editor),
// an event (events/[eventId]) and a venue (venues/[id], venues/new). A long record has a Section ▾, and its dangers sit under
// ONE Account actions ▾ (owner E10). Shipped pages read: directory · accounts and its five surfaces · users/[userId] ·
// vendors/[vendorProfileId] (+ edit, plan, team) · events/[eventId] · venues (+ new, [id], venue-form) · verify ·
// verification-docs · vendor-partnerships · vendor-recommendations. Sample data only; no Setnayan price is typed.
import * as K from './kit.mjs';
const { a, btn, ib, st, row, ic } = K;

const P = 'adm-p-';
const TAB = 'People';
const HOME = `${P}home`;
const S = K.SAMPLE;

// ───────── small pieces ─────────
const kv = (k, v) => `<div class="kv"><span>${k}</span><b style="text-align:right">${v}</b></div>`;
const lab = (w) => `<div class="lab">${w}</div>`;
const note = (w) => `<p class="q">${w}</p>`;
const h3 = (w, e = '') => `<div class="rowf"><div class="h3" style="flex:1;min-width:0">${w}</div>${e}</div>`;
const col = (...parts) => `<div class="col-g">${parts.flat().join('')}</div>`;
const facts = (...pairs) => `<div class="card pad">${pairs.map(([k, v]) => kv(k, v)).join('')}</div>`;
const pad = (...parts) => `<div class="card pad col-g">${parts.flat().join('')}</div>`;
const sheet = (id, title, body, footer) => ({ id, kind: 'sheet', tab: TAB, title, body, ...(footer ? { footer } : {}) });
const say = (text, then = '') => K.toast(text, then ? { then } : {});
const aria = (word) => `aria-label="${word}"`;
const pick = (word, select) => `<div class="rowf"><span class="lab" style="flex:1;min-width:0">${word}</span>${select}</div>`;
const badges = (...b) => `<div class="rowf" style="flex-wrap:wrap;gap:6px">${b.flat().join('')}</div>`;
const plain = (s) => s.replace(/&amp;/g, '&');
const main = (word, icon, ...acts) => a(btn(word, { icon, rank: 'main', cls: 'cta' }), ...acts);
const danger = (word, icon, ...acts) => a(btn(word, { icon, rank: 'main', cls: 'cta dngr' }), ...acts);
/** A door between the views of the tab's home (the landing and the three pages). */
const door = (to, html) => `<div data-pills="${HOME}">${a(html, `data-pill="${to}"`)}</div>`;
/** The top of a merged page: back to the landing, the page's name, its line, then its ONE dropdown. */
const pageHead = (title, line, word, select) =>
  `<div class="rowf" data-pills="${HOME}">${a(ib('chevron-left'), 'data-pill="People"', aria('Back to People'))}<div class="h2" style="flex:1;min-width:0">${title}</div></div>${note(line)}${pick(word, select)}`;
/** Initials in a round, for a record's head (not pressable). */
const initials = (name) => `<span style="display:grid;place-items:center;width:44px;height:44px;border-radius:999px;background:var(--sec);flex:none;font-weight:700">${plain(name).split(/\s+/).filter((w) => /^[A-Z]/.test(w)).slice(0, 2).map((w) => w[0]).join('')}</span>`;
const recHead = (name, small, line, b) => pad(`<div class="rowf">${initials(name)}<div style="flex:1;min-width:0">${lab(small)}${line ? `<div class="q">${line}</div>` : ''}</div></div>`, b);
/** A plain-words list of what happens, for a sheet that asks once. */
const what = (...lines) => `<div class="card pad col-g">${lines.map((l) => `<div class="rowf" style="align-items:flex-start">${ic('dot', 18)}<span style="flex:1;min-width:0">${l}</span></div>`).join('')}</div>`;

// ───────── the sample world (K.SAMPLE plus a few plain made-up admin rows) ─────────
const PEOPLE = [
  { k: 'carmina', n: 'Carmina Reyes', kind: 'Couple', email: 'carmina@example.com', pid: 'S89U-7K2M4QX9TA', joined: 'Mar 2, 2026', login: 'Today', life: 4, badges: ['Host'],
    events: [['cp', 'Host']], orders: [['Event Plus plan', 'Paid', 'ok', 'Mar 9'], ['Papic for Carmina &amp; Paolo', 'Awaiting payment', 'warn', 'Dec 4']], payments: [['Maya · Event Plus plan', 'Mar 9']],
    activity: [['Paid for the Event Plus plan', 'Mar 9'], ['Booked Lira Catering', 'Jun 14'], ['Sent the invitations', 'Oct 3'], ['Opened the guest list', 'Dec 5']] },
  { k: 'paolo', n: 'Paolo Santos', kind: 'Couple', email: 'paolo@example.com', pid: 'S89U-3N8D5RW2KB', joined: 'Mar 4, 2026', login: 'Dec 3, 2026', life: 2, badges: ['Host'],
    events: [['cp', 'Co-host']], orders: [], payments: [], activity: [['Joined Carmina &amp; Paolo as a co-host', 'Mar 4'], ['Added 4 guests', 'Sep 21']] },
  { k: 'lira', n: 'Lira Mendoza', kind: 'Supplier', email: 'lira@example.com', pid: 'S89U-9F4T7HC6MZ', joined: 'Jan 18, 2026', login: 'Today', life: 3, badges: ['Supplier member · Lira Catering'],
    events: [], orders: [['Pro plan', 'Paid', 'ok', 'Jan 20']], payments: [['Maya · Pro plan', 'Jan 20']], activity: [['Opened the shop Lira Catering', 'Jan 18'], ['Sent three papers to be checked', 'Jan 22']] },
  { k: 'nora', n: 'Nora Dizon', kind: 'Couple', email: 'nora@example.com', pid: 'S89U-5W1Q8JT4PE', joined: 'Nov 28, 2026', login: 'Nov 29, 2026', life: 0, badges: [], hold: ['Spam', 'Nov 30'],
    events: [], orders: [], payments: [], activity: [['Sent the same message to 40 suppliers', 'Nov 29']] },
];
const personId = (k) => (k === 'carmina' ? 'adm-person' : `${P}person-${k}`);
const SHOPS = [
  { k: 'lira', n: S.shop.n, cat: S.shop.cat, city: S.shop.city, tier: S.shop.plan, vis: 'Verified', owner: 'lira', slug: 'lira-catering', pid: 'S89B-4R7N2W8KQD', joined: 'Jan 18, 2026',
    applied: 'Approved · Feb 3, 2026', renewal: 'Due Jan 22, 2027', cards: S.shop.cards.map((c) => [c.n, c.s]), team: S.shop.team, branches: [['Lira Catering · Quezon City', 'Main shop']] },
  { k: 'uno', n: 'Studio Uno', cat: 'Photo &amp; video', city: 'Pasig', tier: 'Plus', vis: 'Verified', ownerName: 'Marco Uy', slug: 'studio-uno', pid: 'S89B-8C3V6NA2XR', joined: 'Feb 9, 2026',
    applied: 'Approved · Feb 20, 2026', renewal: 'Due Jan 15, 2027', cards: [['Wedding photo and video', 'Online'], ['Prenup shoot', 'Online']], team: [['Marco Uy', 'Owner'], ['Ella Cruz', 'Account Manager']], branches: [] },
  { k: 'kl', n: 'Kusina Luntian', cat: 'Catering', city: 'Marikina', tier: 'Free', vis: 'Hidden', unclaimed: true, slug: 'kusina-luntian', pid: 'S89B-2M9K4TB7WF', joined: 'Nov 12, 2026',
    applied: 'No application yet', renewal: 'Not started', cards: [], team: [], branches: [] },
];
const shopId = (k) => (k === 'lira' ? 'adm-shop' : `${P}shop-${k}`);
const shopOf = (name) => SHOPS.find((s) => plain(s.n) === plain(name));
const coming = S.guests.filter((g) => g.s === 'coming').length;
const declined = S.guests.filter((g) => g.s === 'declined').length;
const EVENTS = [
  { k: 'cp', n: S.event, type: S.type, date: S.date, pid: 'S89E-2H6P9M3VXA', venue: S.venue, hosts: [['Carmina Reyes', 'carmina'], ['Paolo Santos', 'paolo']], guests: S.guests,
    booked: S.suppliers.filter((s) => s.s === 'Booked'), perHead: [['Catering', S.shop.n]] },
  { k: 'lim', n: 'Lim family debut', type: 'Debut', date: 'Sat, Jan 9, 2027', pid: 'S89E-6T4B8QK1MN', venue: 'Casa Acacia Events Place', hosts: [['Grace Lim', '']], guests: [],
    booked: [{ n: S.shop.n, cat: 'Catering' }], perHead: [['Cocktail spread', S.shop.n]] },
];
const eventId = (k) => (k === 'cp' ? 'adm-event' : `${P}event-${k}`);
const VENUES = [
  { k: 'seda', n: S.venue, type: 'Hotel Ballroom', city: S.city, addr: 'North Avenue corner Mindanao Avenue, Quezon City', slug: 'seda-vertis-north', lat: '14.6540', lng: '121.0330', faiths: ['Catholic', 'Christian', 'Civil'], src: 'Hotel ballroom with a garden for the ceremony' },
  { k: 'cath', n: 'Manila Cathedral', type: 'Catholic Church', city: 'Manila', addr: 'Plaza Roma, Intramuros, Manila', slug: 'manila-cathedral', lat: '14.5919', lng: '120.9742', faiths: ['Catholic'], src: '' },
  { k: 'acacia', n: 'Casa Acacia Events Place', type: 'Events Place', city: S.city, addr: '', slug: 'casa-acacia', lat: '14.6420', lng: '121.0510', faiths: ['Catholic', 'Christian', 'Civil', 'Muslim'], src: 'Garden and a covered hall' },
];
const venueId = (k) => `${P}venue-${k}`;
const VENUE_TYPES = ['Hotel Ballroom', 'Events Place', 'Garden', 'Beach', 'Catholic Church', 'Christian Church', 'Civil Registrar', 'Mosque', 'Temple', 'Restaurant', 'Heritage', 'Destination Resort', 'Multi-Purpose Hall', 'Outdoor Tent', 'Cultural Site'];
const FAITHS = ['Catholic', 'Christian', 'Civil', 'Muslim', 'Born Again', 'Aglipayan (IFI)', 'Chinese', 'Buddhist'];
const PAPERS = ['DTI or SEC registration', 'BIR 2303', 'Business Permit'];
const APPS = [
  { k: 'nena', n: 'Tita Nena’s Catering', cat: 'Catering', city: 'Antipolo', s: 'pending', sent: 'Dec 5', wait: 'waiting 1 day', by: 'Nena Bautista',
    papers: [['The name on it is not the shop’s name', 'In doubt', 'bad'], ['Read: registered in Antipolo', 'To check', 'warn'], ['Read: valid until Dec 2027', 'To check', 'warn']] },
  { k: 'hardin', n: 'Hardin Florals', cat: 'Florist', city: S.city, s: 'pending', sent: 'Dec 2', wait: 'waiting 4 days', by: 'Ramon Hardin',
    papers: [['Read: registered in Quezon City', 'To check', 'warn'], ['Read: registered in Quezon City', 'To check', 'warn'], ['Read: valid until Jun 2027', 'To check', 'warn']] },
  { k: 'lente', n: 'Lente Co.', cat: 'Photo &amp; video', city: 'Makati', s: 'review', sent: 'Nov 27', wait: 'in review since Nov 30', by: 'Joel Lim',
    papers: [['Read: registered in Makati', 'Looks right', 'ok'], ['Read: registered in Makati', 'Looks right', 'ok'], ['The photo is cut off at the date', 'In doubt', 'bad']] },
];
const appId = (k) => `${P}app-${k}`;

// ═════════ Records ═════════
// ───────── one person · /admin/users/[userId] ─────────
const LIFE = ['Signed up', 'Onboarded', 'First event', 'First purchase', 'Active'];
const SUSPEND_REASONS = ['Fraud or fake bookings', 'Abuse or harassment', 'Spam', 'Payment dispute under review', 'Asked by the person', 'Other'];
const ERASE = 'This signs them out everywhere, locks the account, wipes their name, email, phone and photos, and removes their own records. Orders and payments are kept for the books, without their name.';

const personRecord = (u) => {
  const R = `${P}u-${u.k}-`;
  const life = LIFE.map((w, i) => (i === u.life ? `<b>${w}</b>` : i < u.life ? w : `<span class="q">${w}</span>`)).join(' → ');
  const sections = [
    ['Profile', col(
      facts(['Account type', u.kind], ['Onboarding', u.life > 0 ? 'Completed' : 'Not finished'], ['Last login', u.login], ['Marketing consent', 'Opted out'], ['Internal', 'No'], ['Team member', `<span id="${R}team">No</span>`], ['Public ID', u.pid]),
      note('Internal and Team member are changed under Flags.'),
    )],
    ['Events', u.events.length
      ? `<div class="card rows">${u.events.map(([k, role]) => { const e = EVENTS.find((x) => x.k === k); return a(row({ t: e.n, s: `${role} · ${e.type} · ${e.date}`, chev: true }), K.open(eventId(k))); }).join('')}</div>`
      : `<div class="card"><div class="empty"><h3>Not a member of any event yet.</h3></div></div>`],
    ['Orders &amp; payments', col(
      h3(`Orders (${u.orders.length})`, a(btn('Reconcile in Payments', { icon: 'banknote', rank: 'link' }), K.go('adm:Money'))),
      u.orders.length ? `<div class="card rows">${u.orders.map(([t, w, tone, d]) => row({ t, s: d, e: st(w, tone) })).join('')}</div>` : note('No orders placed.'),
      h3(`Logged payments (${u.payments.length})`),
      u.payments.length ? `<div class="card rows">${u.payments.map(([t, d]) => row({ t, s: d, e: st('Confirmed', 'ok') })).join('')}</div>` : note('No payments logged.'),
      h3('Refunds (0)'), note('No refunds issued.'),
    )],
    ['Comps', col(note('No comp grants.'), a(btn('Gifts and comps live in Money', { icon: 'gift', rank: 'link' }), K.go('adm:Money')))],
    ['Problems', facts(['Help tickets', '0'], ['Disputes opened', '0'], ['Reports filed', '0'])],
    ['Activity', `<div class="card rows">${u.activity.map(([t, d]) => row({ t, s: d })).join('')}</div>`],
    ['Access', col(
      `<div class="card rows">
        ${row({ t: 'Confirm email', s: 'When the sign-in email does not arrive', e: a(btn('Confirm email', { icon: 'mail-check' }), say('Email confirmed. Recorded in the admin log.')) })}
        ${row({ t: 'Temporary password', s: 'Shown once, at the top of Look up › People. Share it in person or by a private message.', e: a(btn('Generate', { icon: 'key-round' }), say('Temporary password made. It shows once in Look up › People.')) })}
        ${row({ t: 'Their data', s: 'For a data request sent to us. Downloading it is recorded on this account.', e: a(btn('Download', { icon: 'download' }), say('Their data is downloading. This is recorded on the account.')) })}
      </div>`,
      h3('Who viewed this account'),
      note('The right-to-know trail: every admin read of this account’s data.'),
      `<div class="card rows">${row({ t: 'You', s: 'Today · this page' })}</div>`,
    )],
    ['Flags', `<div class="card rows">
      ${row({ t: 'Internal', s: 'A staff account. Set by the owner only.', e: st('No', 'q') })}
      ${row({ t: 'Team member', s: 'Needs a second admin to agree', e: a(btn('Add to team', { icon: 'user-plus' }), K.set(`${R}team`, 'Waiting on 2nd admin'), say('Asked. It waits on a second admin in Approvals.')) })}
    </div>`],
    ['Admin log', note('No admin action on this account yet.')],
  ];
  const actions = [
    ['Sign out everywhere', col(note('They are signed out on every device at once. Use it for an account someone else got into. Their data is untouched; they can sign in again.'),
      a(btn('Sign out everywhere', { icon: 'log-out', cls: 'dngr' }), say('Signed out everywhere. Recorded in the admin log.')))],
    ['Suspend', col(note('The gentler step before Delete: it can be lifted, and nothing is deleted.'), a(btn('Suspend…', { icon: 'pause', cls: 'dngr' }), K.open(`${R}suspend`)))],
    ['Delete account', col(note(`${ERASE} Their email is freed, so they can sign up again.`), a(btn('Delete account…', { icon: 'trash-2', cls: 'dngr' }), K.open(`${R}delete`)))],
    ['Delete and block this email', col(note(`${ERASE} The email is also blocked from signing up again.`), a(btn('Delete and block…', { icon: 'ban', cls: 'dngr' }), K.open(`${R}block`)))],
  ];
  const status = u.hold ? 'Suspended' : 'Active';
  const holdCard = u.hold
    ? pad(h3('Account hold'), `<div>On hold until lifted · ${u.hold[0]}</div>`, note(`Since ${u.hold[1]}. They can’t sign in. Any shop they own is hidden and takes no new work.`),
      main('Unsuspend', 'undo-2', K.set(`${R}status`, 'Active', 'ok'), say('Unsuspended. They were told in the app.')))
    : '';
  const record = sheet(personId(u.k), u.n, col(
    recHead(u.n, `Person · ${u.pid}`, `${u.email} · Joined ${u.joined}`, badges(a(btn('Copy email', { icon: 'copy' }), say('Email copied')), u.badges.map((b) => st(b, 'q')), `<span class="st ${u.hold ? 'warn' : 'ok'}" id="${R}status">${status}</span>`)),
    holdCard,
    facts(['Account lifecycle', life]),
    pick('Section', K.select({ id: `${R}sec`, options: sections.map(([n]) => plain(n)), views: `${R}sec` })),
    sections.map(([n, html], i) => K.view(`${R}sec`, plain(n), html, i === 0)),
    pick('Account actions', K.select({ id: `${R}act`, options: actions.map(([n]) => n), views: `${R}act` })),
    actions.map(([n, html], i) => K.view(`${R}act`, n, html, i === 0)),
  ));
  return [
    record,
    sheet(`${R}suspend`, `Suspend ${u.n}`, col(
      what('They can’t sign in or act until it ends. They are signed out now.', 'Any shop they run is hidden.', 'Every record is kept as it is. Money stays as it stands: paid stays paid, owed stays owed.', 'They are told why, in words, in the app.'),
      pick('Reason', K.select({ id: `${R}why`, options: SUSPEND_REASONS })),
      pick('Until', K.select({ id: `${R}until`, options: ['7 days', '30 days', 'Until lifted'], on: '30 days' })),
      K.area({ id: `${R}note`, label: 'Note for admins (they don’t see this)', rows: 2 }),
    ), danger('Suspend', 'pause', K.set(`${R}status`, 'Suspended', 'warn'), say('Suspended. They were signed out and told in the app.', 'close'))),
    sheet(`${R}delete`, 'Erase this account?', col(`<div>Erase ${u.email}?</div>`, what(ERASE, 'Their email is freed, so they can sign up again.'), note('Not reversible from this page.')),
      danger('Delete permanently', 'trash-2', K.set(`${R}status`, 'Deleted', 'bad'), say('Account erased. Recorded in the admin log.', 'close'))),
    sheet(`${R}block`, 'Blacklist this email?', col(`<div>Blacklist ${u.email}?</div>`, what(ERASE, 'The email is also blocked from signing up again. The block (not the erasure) can be lifted from Look up › People › Blocked.')),
      danger('Blacklist and delete', 'ban', K.set(`${R}status`, 'Deleted · email blocked', 'bad'), say('Erased, and the email is blocked.', 'close'))),
  ];
};

// ───────── one shop · /admin/vendors/[vendorProfileId] (+ /plan, /team, /edit) ─────────
const TIERS = ['Free', 'Plus', 'Pro', 'Ultra'];
const shopRecord = (s) => {
  const R = `${P}s-${s.k}-`;
  const runBy = s.owner ? a(`<span style="text-decoration:underline">${PEOPLE.find((u) => u.k === s.owner).n}</span>`, K.open(personId(s.owner))) : s.unclaimed ? 'Unclaimed · claim link sent' : s.ownerName;
  const sections = [
    ['Verification', col(
      facts(['State', `<span id="${R}ver">${s.vis === 'Verified' ? 'Verified' : 'Unverified'}</span>`], ['Latest application', s.applied], ['Registration number', s.unclaimed ? '—' : 'DTI · on file']),
      door('Papers', a(btn('Verification queue', { icon: 'shield-check' }), K.close())),
    )],
    ['Renewal', facts(['Papers renewal', s.renewal], ['If it lapses', 'Free · Unverified'])],
    ['Plan', col(
      facts(['Tier', `<span id="${R}tier">${s.tier}</span>`], ['Subscription ends', s.tier === 'Free' ? 'No end date' : 'Jan 20, 2027']),
      note('Tier, end date, founding supplier and comps are set on the plan page.'),
    )],
    ['Services', s.cards.length
      ? K.list(`${R}cards`, s.cards.map(([t, w], i) => K.item(row({ t, s: w === 'Online' ? 'Public · shows in search' : 'Not public', e: w === 'Online' ? `<span class="rowf"><span class="st ok" id="${R}card-${i}">Live</span>${a(ib('eye-off'), K.open(`${R}down-${i}`), aria(`Take down ${t}`))}</span>` : st('Not public', 'q') }))))
      : `<div class="card"><div class="empty"><h3>No service cards yet.</h3><p class="q">A card appears here as soon as the supplier saves one, even as a draft.</p></div></div>`],
    ['Spaces', note('This shop has no halls, rooms or rentals set.')],
    ['Money', `<div class="card"><div class="empty"><h3>No payouts yet</h3><p class="q">Couples pay suppliers directly, so nothing is paid out here. Only an older booking paid through Setnayan would show.</p></div></div>`],
    ['Branches', col(
      s.branches.length ? `<div class="card rows">${s.branches.map(([t, w]) => row({ t, s: w })).join('')}</div>` : note('No branches.'),
      note('A branch carries its shop’s DTI or SEC registration number; it never has one of its own.'),
    )],
    ['Team', col(facts(['People on the team', String(s.team.length)]), a(btn('See team', { icon: 'users' }), K.open(`${R}team`)))],
  ];
  const actions = [
    ['Pause this shop', col(note('The shop is hidden from search and takes no new work until you unpause it. Bookings already made stay.'),
      a(btn('Pause', { icon: 'pause', cls: 'dngr' }), K.set(`${R}live`, 'Paused', 'warn'), say('Paused. The shop is hidden until you unpause it.')))],
    ['Take the badge off', col(note('The shop stops showing Verified and goes back to Free · Unverified. The supplier is told why.'), a(btn('Take the badge off…', { icon: 'shield-x', cls: 'dngr' }), K.open(`${R}demote`)))],
    ['Archive this supplier', col(note('The shop leaves search and the supplier list. Its bookings and money records are kept.'), a(btn('Archive…', { icon: 'archive', cls: 'dngr' }), K.open(`${R}archive`)))],
  ];
  const live = s.vis === 'Verified' ? 'Shows in search' : 'Not in search';
  const record = sheet(shopId(s.k), s.n, col(
    recHead(s.n, `Shop${s.unclaimed ? ' · unclaimed' : ''} · ${s.pid} · /${s.slug}`, '', badges(`<span class="st ${s.vis === 'Verified' ? 'ok' : 'q'}" id="${R}badge">${s.vis === 'Verified' ? 'Verified' : 'Unverified'}</span>`, `<span class="st ${s.vis === 'Verified' ? 'ok' : 'q'}" id="${R}live">${live}</span>`)),
    facts(['Run by', runBy], ['City', s.city], ['Shows in search', s.vis === 'Verified' ? 'Yes' : 'No'], ['Joined', s.joined]),
    s.unclaimed ? a(btn('Edit this unclaimed shop', { icon: 'pencil' }), K.open(`${P}shop-edit`)) : '',
    `<div class="card rows">${K.sw({ label: 'Sample shop', sub: 'Shown as a sample; never bookable' })}</div>`,
    pick('Section', K.select({ id: `${R}sec`, options: sections.map(([n]) => n), views: `${R}sec` })),
    sections.map(([n, html], i) => K.view(`${R}sec`, n, html, i === 0)),
    pick('Account actions', K.select({ id: `${R}act`, options: actions.map(([n]) => n), views: `${R}act` })),
    actions.map(([n, html], i) => K.view(`${R}act`, n, html, i === 0)),
  ), main('Change plan', 'layers', K.open(`${R}plan`)));

  const plan = sheet(`${R}plan`, `${s.n} · Plan`, col(
    facts(['Current', s.tier], ['Subscription ends', s.tier === 'Free' ? 'No end date' : 'Jan 20, 2027']),
    s.unclaimed ? note('This supplier hasn’t claimed yet. A tier set now applies the moment they sign in with their claim link.') : '',
    h3('Subscription tier'),
    pick('Tier', K.select({ id: `${R}tier-pick`, options: TIERS, on: s.tier, views: `${R}tiers` })),
    K.input({ id: `${R}ends`, label: 'Subscription ends (optional)', type: 'date' }),
    note('Leave the end date blank for open-ended access; you will need to change it back by hand.'),
    K.area({ id: `${R}reason`, label: 'Reason (logged)', placeholder: 'Why the tier changes, for the admin log', required: true, rows: 2 }),
    TIERS.map((t) => K.view(`${R}tiers`, t, col(
      `<div class="card rows">${row({ t: `${t}${t === 'Free' ? ' · Verified is part of Free' : ''}`, s: 'Price from the live price table', e: K.price() })}</div>`,
      main(`Set tier to ${t}`, 'check', K.submit(), K.set(`${R}tier`, t), say(`Tier set to ${t}.`, 'close')),
    ), t === s.tier)),
    h3('Founding supplier'),
    `<div class="card rows">${row({ t: `Current: <span id="${R}founder">No</span>`, s: 'May list under unlimited categories and services, whatever the plan allows. Billing, verification and visibility are unchanged.', e: a(btn('Mark', { icon: 'badge-check' }), K.set(`${R}founder`, 'Yes — founding supplier'), say('Founding supplier granted.')) })}</div>`,
    h3('Papic Challenges'),
    `<div class="card rows">${row({ t: `Current: <span id="${R}papic">Not active</span>`, s: 'Grants one cycle, stacking onto any time already live. One add-on only; it moves no money.', e: a(btn('Comp one cycle', { icon: 'gift' }), K.set(`${R}papic`, 'Active'), say('Papic Challenges comped for one cycle.')) })}</div>`,
  ));

  const admins = s.team.filter(([, r]) => r === 'Owner').length;
  const team = sheet(`${R}team`, `${s.n} · Team`, col(
    note(`${s.pid} · ${admins} admin${admins === 1 ? '' : 's'} · ${s.team.length} member${s.team.length === 1 ? '' : 's'}`),
    lab('Members'),
    s.team.length
      ? `<div class="card rows">${s.team.map(([n, r]) => { const u = PEOPLE.find((x) => x.n === n); return u ? a(row({ t: n, s: r, chev: true }), K.open(personId(u.k))) : row({ t: n, s: r }); }).join('')}</div>`
      : `<div class="card"><div class="empty"><h3>No one yet.</h3><p class="q">The team starts when the owner claims the shop.</p></div></div>`,
    note('Roles: Owner · Shop Manager · Branch Manager · Account Manager. Read-only: who is on the team is the shop’s own admins’ call.'),
    a(btn('Plan', { icon: 'badge-check' }), K.open(`${R}plan`)),
  ));

  const downs = s.cards.map(([t, w], i) => (w === 'Online' ? sheet(`${R}down-${i}`, `Take down “${t}”?`, col(
    what('The card leaves search and the shop page at once.', 'The supplier is told why, in your words.', 'You can put it back later from this record.'),
    K.area({ id: `${R}down-why-${i}`, label: 'Why take this card down?', placeholder: 'They read this.', required: true, rows: 3 }),
  ), danger('Take down', 'eye-off', K.submit(), K.set(`${R}card-${i}`, 'Taken down', 'bad'), say('Card taken down. The supplier is told.', 'close'))) : null)).filter(Boolean);

  return [
    record, plan, team, ...downs,
    sheet(`${R}demote`, 'Take the badge off?', col(what(`${s.n} stops showing Verified.`, 'It goes back to Free · Unverified until its papers are checked again.', 'The supplier is told why, in the app.')),
      danger('Take it off', 'shield-x', K.set(`${R}badge`, 'Demoted', 'bad'), say('Badge taken off. The supplier is told.', 'close'))),
    sheet(`${R}archive`, 'Archive this supplier?', col(what(`${s.n} leaves search and the supplier list.`, 'Its bookings, chats and money records are kept.')),
      danger('Archive', 'archive', K.set(`${R}live`, 'Archived', 'q'), say('Archived.', 'close'))),
  ];
};

const editShop = (() => {
  const s = SHOPS.find((x) => x.unclaimed);
  const E = `${P}edit-`;
  return sheet(`${P}shop-edit`, 'Edit unclaimed supplier', col(
    note(`${s.n} has not been claimed, so this is the only editor for it. The owner takes over when they claim it.`),
    K.input({ id: `${E}name`, label: 'Business name', value: s.n, required: true }),
    K.input({ id: `${E}tag`, label: 'Tagline', placeholder: 'One sentence that captures what this supplier does well.' }),
    K.input({ id: `${E}city`, label: 'Location (city)', value: s.city, placeholder: 'Quezon City' }),
    K.input({ id: `${E}addr`, label: 'HQ address (found on the map by itself)', placeholder: '123 Katipunan Ave, Quezon City' }),
    K.input({ id: `${E}mail`, label: 'Contact email', type: 'email', placeholder: 'shop@example.com' }),
    K.input({ id: `${E}phone`, label: 'Contact phone', type: 'tel' }),
    K.input({ id: `${E}svc`, label: 'Services (comma-separated)', value: 'catering', placeholder: 'catering, photographer, mobile_bar' }),
    `<div class="card rows">${K.sw({ label: 'Published', sub: 'Shows in search before it is claimed' })}</div>`,
  ), main('Save shop', 'check', K.submit(), say('Saved. The shop shows the new details.', 'close')));
})();

// ───────── one event · /admin/events/[eventId] ─────────
const eventRecord = (e) => {
  const R = `${P}e-${e.k}-`;
  const total = e.guests.length;
  const yes = e.guests.filter((g) => g.s === 'coming').length;
  const no = e.guests.filter((g) => g.s === 'declined').length;
  const supRow = (n, sub, right = '') => { const s = shopOf(n); return s ? a(row({ t: n, s: sub, e: right, chev: true }), K.open(shopId(s.k))) : row({ t: n, s: sub, e: right }); };
  const sections = [
    ['Guest list', col(
      facts(['Guests', String(total)], ['Replied yes', String(yes)], ['Declined', String(no)], ['State', 'Open'], ['Finalized on', '—'], ['Final count', '—'], ['Reply-by date', 'Not set']),
      note('Counted by the one guest reader: a guest counts once they reply yes.'),
    )],
    ['Face tagging', col(
      facts(['Face auto-tagging', `<span id="${R}face">Off</span>`], ['Running on this event', 'No']),
      a(btn('Turn on…', { icon: 'scan-face' }), K.open(`${R}face-on`)),
      lab('Guests and face enrolment'),
      total
        ? `<div class="card rows">${e.guests.slice(0, 5).map((g) => row({ t: g.n, s: 'Enrolled: No · Excluded by host: No' })).join('')}</div>`
        : `<div class="card"><div class="empty"><h3>No guests yet</h3><p class="q">The read went through and this event has no guests on its list.</p></div></div>`,
    )],
    ['Suppliers', col(
      lab('Who each supplier counts'),
      `<div class="card rows">${e.perHead.map(([svc, n]) => supRow(n, `${svc} · priced per head`, `<b>${yes}</b>`)).join('')}</div>`,
      note('Counted = guests who replied yes.'),
      lab('Suppliers’ schedule'),
      `<div class="card rows">${e.booked.map((s) => supRow(plain(s.n), `${s.cat} · ${e.date}`, st('Locked in', 'ok'))).join('')}</div>`,
      lab('Suppliers’ scans'),
      note('Verified: no supplier has scanned a guest at this event.'),
    )],
  ];
  const record = sheet(eventId(e.k), e.n, col(
    recHead(e.n, `Event · ${e.pid} · ${e.type}`, `${e.date} · ${e.venue}`, badges(`<span class="st ok" id="${R}status">Active</span>`)),
    facts(['Type', e.type], ['Date', e.date], ['ID', e.pid], ['Status', 'Active']),
    lab(`Hosts (${e.hosts.length})`),
    `<div class="card rows">${e.hosts.map(([n, k]) => (k ? a(row({ t: n, s: `${PEOPLE.find((u) => u.k === k).email} · Host`, chev: true }), K.open(personId(k))) : row({ t: n, s: 'grace@example.com · Host' }))).join('')}</div>`,
    pick('Section', K.select({ id: `${R}sec`, options: sections.map(([n]) => n), views: `${R}sec` })),
    sections.map(([n, html], i) => K.view(`${R}sec`, n, html, i === 0)),
    lab('Account actions'),
    pad(note('Hard-delete removes the event for good. The host can put an event away themselves instead, if they might want it back.'), a(btn('Hard-delete this event…', { icon: 'trash-2', cls: 'dngr' }), K.open(`${R}delete`))),
  ));
  const paid = e.booked.length;
  return [
    record,
    sheet(`${R}face-on`, 'Turn face tagging on?', col(
      `<div>Turn face auto-tagging ON for “${e.n}”?</div>`,
      what('A face pattern is stored for each guest who ticked consent AND said they are 18 or older, and whom the host has not left out. Nobody else.', 'New photos are matched to those guests.', 'You are making this call as the data protection officer.'),
    ), main('Turn on', 'scan-face', K.set(`${R}face`, 'On'), say('Face tagging is on for this event.', 'close'))),
    sheet(`${R}delete`, 'Hard-delete this event?', col(
      `<div>Hard-delete “${e.n}”?</div>`,
      what(`This event has ${paid} paid supplier${paid === 1 ? '' : 's'}: their order rows survive but lose the event link.`, 'Guests, members, seating, budget and schedule are all deleted with it.', 'Not reversible.'),
    ), danger('Delete for good', 'trash-2', K.set(`${R}status`, 'Deleted', 'bad'), say('Event deleted. Recorded in the admin log.', 'close'))),
  ];
};

// ───────── a venue · /admin/venues/[id] and /admin/venues/new (the same VenueForm) ─────────
const venueFields = (V, v = {}) => col(
  K.input({ id: `${V}slug`, label: 'Slug', value: v.slug || '', placeholder: 'manila-cathedral', required: true }),
  note('Lowercase letters, digits and single hyphens. Unique across all venues.'),
  pick('Venue type', K.select({ id: `${V}type`, options: VENUE_TYPES, on: v.type || VENUE_TYPES[0] })),
  K.input({ id: `${V}name`, label: 'Name', value: v.n ? plain(v.n) : '', placeholder: 'Manila Cathedral', required: true }),
  K.input({ id: `${V}city`, label: 'Location city', value: v.city || '', placeholder: 'Manila / Tagaytay / Cebu', required: true }),
  K.input({ id: `${V}addr`, label: 'Address (optional)', value: v.addr || '', placeholder: 'Plaza Roma, Intramuros, Manila' }),
  `<div class="g2">${K.input({ id: `${V}lat`, label: 'Latitude', value: v.lat || '', placeholder: '14.5919', required: true })}${K.input({ id: `${V}lng`, label: 'Longitude', value: v.lng || '', placeholder: '120.9742', required: true })}</div>`,
  note('Decimal degrees. In the Philippines, latitude runs about 4 to 21 and longitude about 117 to 127.'),
  lab('Compatible ceremony types'),
  `<div class="card rows">${FAITHS.map((f) => K.sw({ label: f, on: (v.faiths || []).includes(f) })).join('')}</div>`,
  K.input({ id: `${V}src`, label: 'Source note (optional)', value: v.src || '', placeholder: 'UNESCO heritage church / Beachfront pavilion / etc.' }),
);
const venueRecord = (v) => {
  const V = `${P}v-${v.k}-`;
  return [
    sheet(venueId(v.k), 'Edit venue', col(
      note(`${v.n} · ${v.type} · ${v.city}`),
      venueFields(V, v),
      pad(h3('Remove the venue'), note('Events that picked it keep their own address. It leaves the venue list couples pick from.'), a(btn('Remove', { icon: 'trash-2', cls: 'dngr' }), K.open(`${V}delete`))),
    ), main('Save venue', 'check', K.submit(), say('Venue saved.', 'close'))),
    sheet(`${V}delete`, `Delete ${v.n}?`, col(what(`${v.n} leaves the venue list couples pick from.`, 'Events that already picked it keep their own address.', 'This cannot be undone.')),
      danger('Delete venue', 'trash-2', K.set(`${P}ven-st-${v.k}`, 'Deleted', 'bad'), say('Venue deleted.', 'close'))),
  ];
};
const venueNew = sheet(`${P}venue-new`, 'New venue', venueFields(`${P}vn-`),
  main('Create venue', 'plus', K.submit(), K.add(`${P}lu-ven`, `${P}vn-name`, `${P}tpl-ven`), say('Venue created. It is in Look up › Venues.', 'close')));

// ───────── one application · the shipped verify card (Three papers) ─────────
const appRecord = (p) => {
  const A = `${P}a-${p.k}-`;
  const paper = (name, [read, word, tone], i) => pad(
    `<div class="rowf"><b style="flex:1;min-width:0">${name}</b><span class="st ${tone}" id="${A}p${i}">${word}</span></div>`,
    note(read),
    `<div class="rowf" style="flex-wrap:wrap;gap:8px">${a(btn('View', { icon: 'eye' }), K.open(`${P}paper`))}${a(btn('Approve', { icon: 'check' }), K.set(`${A}p${i}`, 'Looks right', 'ok'), say(`${name} approved`))}${a(btn('Undo', { icon: 'undo-2', rank: 'link' }), K.set(`${A}p${i}`, word, tone), say('Undone. The paper is back to check.'))}</div>`,
  );
  return [
    sheet(appId(p.k), p.n, col(
      note(`${p.cat} · ${p.city} · sent ${p.sent} · ${p.wait}`),
      facts(['Run by', p.by], ['Application', `<span id="${A}status">${p.s === 'review' ? 'In review' : 'Pending'}</span>`], ['Papers complete', '3 of 3']),
      lab('The three papers'),
      PAPERS.map((n, i) => paper(n, p.papers[i], i)),
      `<div class="rowf" style="flex-wrap:wrap;gap:8px">${p.s === 'review' ? '' : a(btn('Mark in review', { icon: 'eye' }), K.set(`${A}status`, 'In review'), say('Marked in review'))}${a(btn('Reject…', { icon: 'x', cls: 'dngr' }), K.open(`${A}reject`))}</div>`,
      note('Approve only after you have looked at each paper. A help line never approves by itself.'),
    ), main('Approve → Verified', 'badge-check', K.set(`${P}app-st-${p.k}`, 'Verified', 'ok', 'approved'), say(`${p.n} is Verified. The supplier is told.`, 'close'))),
    sheet(`${A}reject`, 'Send it back', col(
      note('Only the papers you tick read “Needs a new copy”, with your reason. The rest keep their state.'),
      lab('Which paper needs a new copy? (at least one)'),
      `<div class="card rows">${PAPERS.map((n, i) => K.sw({ label: n, on: p.papers[i][2] === 'bad' })).join('')}</div>`,
      K.area({ id: `${A}why`, label: 'Reason (required, shown on the named paper)', placeholder: 'Say what is wrong, in plain words. They read this.', required: true, rows: 3 }),
    ), danger('Confirm reject', 'x', K.submit(), K.set(`${P}app-st-${p.k}`, 'Sent back', 'bad', 'rejected'), say('Sent back. The supplier sees your reason on that paper.', 'close'))),
  ];
};

// ═════════ Look up · /admin/accounts (Who ▾) ═════════
const personRow = (u, tag = '') => K.item(a(row({ t: u.n, s: `${u.kind} · joined ${u.joined.replace(', 2026', '')}`, e: tag || (u.hold ? st('On hold', 'warn') : ''), chev: true }), K.open(personId(u.k))));
const shopRow = (s, tag = '') => K.item(a(row({ t: s.n, s: `${s.cat} · ${s.tier}${s.vis === 'Verified' ? ' · verified' : ''} · ${s.city}`, e: tag || (s.unclaimed ? st('Unclaimed', 'q') : ''), chev: true }), K.open(shopId(s.k))));
const eventRow = (e, tag = '') => K.item(a(row({ t: e.n, s: `${e.date.replace(/^\w+, /, '')} · ${e.guests.length} guests · ${e.venue}`, e: tag, chev: true }), K.open(eventId(e.k))));
const venueRow = (v, withId = false) => K.item(a(row({ t: v.n, s: `${v.type} · ${v.city} · ${v.faiths.join(', ')}`, e: withId ? `<span class="st q" id="${P}ven-st-${v.k}">In the list</span>` : '', chev: true }), K.open(venueId(v.k))));

const UF = [
  ['Everyone', PEOPLE], ['Couples', PEOPLE.filter((u) => u.kind === 'Couple')], ['Suppliers', PEOPLE.filter((u) => u.kind === 'Supplier')],
  ['Internal', []], ['On hold', PEOPLE.filter((u) => u.hold)],
];
const usersView = col(
  pick('Show', K.select({ id: `${P}uf`, options: [...UF.map(([n]) => n), 'Blocked'], views: `${P}uf` })),
  UF.map(([n, list], i) => K.view(`${P}uf`, n, col(
    K.search(`${P}uf-${i}`, 'Search name, email or ID'),
    K.list(`${P}uf-${i}`, list.map((u) => personRow(u)), { emptyWord: list.length ? 'No account matches that search.' : 'No accounts in this filter.' }),
  ), i === 0)),
  K.view(`${P}uf`, 'Blocked', col(
    note('Emails that cannot sign up again. Lifting a block does not bring the erased account back.'),
    K.search(`${P}blocked`, 'Search blocked emails'),
    K.list(`${P}blocked`, [K.item(row({ t: 'promo.seller@example.com', s: 'Blocked Nov 20 · Spam', e: a(btn('Unblock', { icon: 'undo-2' }), K.remove('Allowed to sign up again')) }))], { emptyWord: 'No blocked emails' }),
  )),
);

const shopsView = col(
  pick('Show', K.select({ id: `${P}sf`, options: ['All', 'Published', 'Draft', 'Renewals'], views: `${P}sf` })),
  K.view(`${P}sf`, 'All', col(K.search(`${P}sf-all`, 'name · slug · email · S89B-…'), K.list(`${P}sf-all`, SHOPS.map((s) => shopRow(s)), { emptyWord: 'No supplier profiles match.' })), true),
  K.view(`${P}sf`, 'Published', K.list(`${P}sf-pub`, SHOPS.filter((s) => s.vis === 'Verified').map((s) => shopRow(s, st('Verified', 'ok'))))),
  K.view(`${P}sf`, 'Draft', col(
    note('Shops we set up that no owner has claimed yet. Send the claim link to the owner.'),
    K.list(`${P}sf-draft`, SHOPS.filter((s) => s.unclaimed).map((s) => K.item(a(row({ t: s.n, s: `${s.cat} · ${s.city} · link sent ${s.joined.replace(', 2026', '')}`, e: a(btn('Copy claim link', { icon: 'link' }), say('Claim link copied')), chev: true }), K.open(shopId(s.k)))))),
  )),
  K.view(`${P}sf`, 'Renewals', K.list(`${P}sf-ren`, SHOPS.filter((s) => s.renewal.startsWith('Due')).map((s) => shopRow(s, st(s.renewal.replace(', 2027', ''), 'warn'))))),
  h3('New supplier requests'),
  note('Suppliers a host asked us to add.'),
  `<div class="card rows">${row({ t: 'Bulaklak ni Inday', s: 'Florist · inday@example.com · asked Dec 3' })}${row({ t: 'Tunog Lights', s: 'Lights &amp; sound · tunog@example.com · asked Nov 30' })}</div>`,
);

const eventsView = col(
  K.search(`${P}lu-evt`, 'display name · slug · S89E-…'),
  `<div class="card rows">${K.sw({ label: 'Show archived', sub: 'Events a host put away' })}</div>`,
  K.list(`${P}lu-evt`, EVENTS.map((e) => eventRow(e, st(e.k === 'cp' ? `${S.suppliers.filter((s) => s.s === 'Booked').length} paid` : '1 paid', 'q'))), { emptyWord: 'No event matches that search' }),
  note('A row opens the event. Hard-delete is on the event, under Account actions.'),
);

const venuesView = col(
  K.search(`${P}lu-ven`, 'Name, type or city'),
  K.list(`${P}lu-ven`, VENUES.map((v) => venueRow(v, true)), { emptyWord: 'No venue matches these filters' }),
  a(btn('New venue', { icon: 'plus' }), K.open(`${P}venue-new`)),
);

const DEMO = [['Batch 3 · Dec 1', 'Quezon City, Makati, Pasig', 24], ['Batch 2 · Nov 14', 'Cebu, Iloilo', 18], ['Batch 1 · Jun 1', 'Test seed', 12]];
const demoView = col(
  pad(`<b>Demo shops are public and never bookable.</b>`, note('They show beside real shops, marked (DEMO ONLY). A real event can never book, pay or message one, and a demo event books only demo shops.')),
  `<div class="card pad"><div class="eq"><div><div class="lab">Batches</div><div class="hero-n">${K.count(`${P}demo`)}</div><div class="q">on this page</div></div></div></div>`,
  lab('Demo batches'),
  K.list(`${P}demo`, DEMO.map(([t, s, n]) => K.item(row({ t, s: `${s} · ${n} suppliers` }))), { emptyWord: 'No demo batches' }),
  note('These counts are floors, not totals.'),
  `<div class="card rows">${K.sw({ label: 'Demo mode for your session', sub: 'Create works only while it is on' })}</div>`,
  pad(h3('Actions', `<span class="st q" id="${P}demo-st">Live</span>`), note('Acts on every demo supplier at once.'), a(btn('Delete all demo suppliers…', { icon: 'trash-2', cls: 'dngr' }), K.open(`${P}demo-delete`))),
);

const everyoneRows = () => [...PEOPLE.slice(0, 3).map((u) => personRow(u, st('People', 'q'))), ...SHOPS.map((s) => shopRow(s, st('Shop', 'q'))), ...EVENTS.map((e) => eventRow(e, st('Event', 'q'))), ...VENUES.slice(0, 2).map((v) => venueRow(v))];
const lookupView = col(
  pageHead('Look up', 'One search for any person, shop, event or venue; each opens its own page.', 'Who', K.select({ id: `${P}who`, options: ['Everyone', 'People', 'Shops', 'Events', 'Venues', 'Demo shops'], views: `${P}who` })),
  K.view(`${P}who`, 'Everyone', col(K.search(`${P}lu-all`, 'Search people, shops, events, venues'), K.list(`${P}lu-all`, everyoneRows(), { emptyWord: 'Nothing matches that search.' })), true),
  K.view(`${P}who`, 'People', usersView),
  K.view(`${P}who`, 'Shops', shopsView),
  K.view(`${P}who`, 'Events', eventsView),
  K.view(`${P}who`, 'Venues', venuesView),
  K.view(`${P}who`, 'Demo shops', demoView),
);

// ═════════ Papers · /admin/verify (Three papers) and /admin/verification-docs (ID documents) ═════════
const appRow = (p, withId) => K.item(a(row({ t: p.n, s: `${p.cat} · sent ${p.sent} · ${p.wait}`, e: withId ? `<span class="st ${p.s === 'review' ? 'q' : 'warn'}" id="${P}app-st-${p.k}">${p.s === 'review' ? 'In review' : 'Pending'}</span>` : st(p.s === 'review' ? 'In review' : 'Pending', 'q'), chev: true }), K.open(appId(p.k))), { s: p.s === 'pending' ? 'pending' : 'review' });
const approvedRows = () => SHOPS.filter((s) => s.vis === 'Verified').map((s) => K.item(a(row({ t: s.n, s: `${s.cat} · ${s.applied}`, e: st('Approved', 'ok'), chev: true }), K.open(shopId(s.k)))));
const rejectedRow = () => K.item(row({ t: 'Kape Kariton', s: 'Catering · sent back Nov 21 · BIR 2303 needs a new copy', e: st('Rejected', 'bad') }));
const quiet = (h) => `<div class="card"><div class="empty"><h3>${h}</h3></div></div>`;
const threePapers = col(
  note('Each shop sends three papers: DTI or SEC registration, BIR 2303 and a Business Permit. A row opens the shop’s papers.'),
  pick('Status', K.select({ id: `${P}appst`, options: ['Pending', 'In review', 'Approved', 'Verified automatically', 'Rejected', 'Demoted', 'All'], views: `${P}appst` })),
  K.view(`${P}appst`, 'Pending', K.list(`${P}apps`, APPS.filter((p) => p.s === 'pending').map((p) => appRow(p, true)), { emptyWord: 'No applications waiting for review.' }), true),
  K.view(`${P}appst`, 'In review', K.list(`${P}apps-rev`, APPS.filter((p) => p.s === 'review').map((p) => appRow(p, true)), { emptyWord: 'No applications in review.' })),
  K.view(`${P}appst`, 'Approved', K.list(`${P}apps-ok`, approvedRows())),
  K.view(`${P}appst`, 'Verified automatically', quiet('No shop was verified automatically.')),
  K.view(`${P}appst`, 'Rejected', K.list(`${P}apps-no`, [rejectedRow()])),
  K.view(`${P}appst`, 'Demoted', quiet('No demoted shops.')),
  K.view(`${P}appst`, 'All', K.list(`${P}apps-all`, [...APPS.map((p) => appRow(p, false)), ...approvedRows(), rejectedRow()])),
);
const DOCS = {
  use: [['DTI or SEC registration', 'Lira Catering', '412 KB · Jan 22'], ['BIR 2303', 'Lira Catering', '380 KB · Jan 22'], ['Business Permit', 'Studio Uno', '1.2 MB · Feb 12'], ['DTI or SEC registration', 'Tita Nena’s Catering', '640 KB · Dec 5']],
  left: [['Government ID', 'Studio Uno', '1.1 MB · Jul 2025 · replaced by a newer upload'], ['Business Permit', 'Hardin Florals', '820 KB · Nov 30 · replaced by a re-upload']],
  odd: [['uploads/x7/scan-final.pdf', 'We cannot tell whose this is', '2.4 MB · Sep 2025']],
};
const docOpens = (who) => { const s = shopOf(who); if (s) return K.open(shopId(s.k)); const p = APPS.find((x) => x.n === who); return p ? K.open(appId(p.k)) : ''; };
const docRow = ([t, who, sub], i, shelf) => K.item(a(row({
  t, s: `${who} · ${sub}`,
  e: `<span class="rowf">${shelf === 'left' ? `<span class="st warn" id="${P}doc-st-${i}">Left over</span>` : ''}${a(ib('eye'), K.open(`${P}paper`), aria('View the paper'))}${shelf === 'left' ? a(ib('trash-2'), K.open(`${P}doc-del-${i}`), aria('Delete the file')) : ''}</span>`,
  chev: shelf !== 'odd',
}), shelf === 'odd' ? '' : docOpens(who)));
const idDocs = col(
  note('What suppliers uploaded to prove who they are: registration papers and permits, and older government IDs. Each file is checked against every supplier record. A row opens the supplier.'),
  h3('In use', `<b>${K.count(`${P}docs-use`)}</b>`),
  note('A supplier record names it.'),
  K.list(`${P}docs-use`, DOCS.use.map((d, i) => docRow(d, i, 'use')), { emptyWord: 'Nothing here.' }),
  h3('Left over', `<b>${K.count(`${P}docs-left`)}</b>`),
  note('Nothing points at it any more. You can remove it. Deleting is permanent and there is no undo.'),
  K.list(`${P}docs-left`, DOCS.left.map((d, i) => docRow(d, i, 'left')), { emptyWord: 'Nothing here.' }),
  h3('Not sure', `<b>${K.count(`${P}docs-odd`)}</b>`),
  note('A file whose paper we cannot name. It is never offered for removal.'),
  K.list(`${P}docs-odd`, DOCS.odd.map((d, i) => docRow(d, i, 'odd')), { emptyWord: 'Nothing here.' }),
);
const papersView = col(
  pageHead('Papers', 'Every paper waiting for an eye.', 'Which', K.select({ id: `${P}which`, options: ['Three papers (shops)', 'ID documents'], views: `${P}papers` })),
  K.view(`${P}papers`, 'Three papers (shops)', threePapers, true),
  K.view(`${P}papers`, 'ID documents', idDocs),
);

// ═════════ Ties · /admin/vendor-partnerships (Show ▾ Partnerships · Recommendations) ═════════
const TYPES = ['Accredited', 'Included in package', 'Discounted', 'General referral'];
const shopNames = [...SHOPS.map((s) => plain(s.n)), 'Hardin Florals', 'Tinig Strings'];
const partnerships = col(
  h3('Open proposals', `<b>${K.count(`${P}props`, 'proposed')}</b>`),
  note('Waiting for the recommended supplier to accept or decline. Reject to veto: rejecting sets it inactive, so no badge can ever show.'),
  K.list(`${P}props`, [K.item(row({ t: 'Lira Catering recommends Hardin Florals', s: 'Discounted · 10% off · 2 days ago', e: `<span class="rowf"><span class="st warn" id="${P}prop-st-1">Proposed</span>${a(btn('Reject', { icon: 'x' }), K.open(`${P}prop-reject`))}</span>` }), { s: 'proposed' })], { emptyWord: 'No open partnership proposals.' }),
  h3('Live partnerships', `<b>${K.count(`${P}ties`)}</b>`),
  K.list(`${P}ties`, [
    K.item(row({ t: 'Lira Catering recommends Tinig Strings', s: 'Accredited · accepted Nov 12', e: a(btn('Take down', { icon: 'eye-off' }), K.remove('Partnership taken down')) })),
    K.item(row({ t: 'Studio Uno recommends Lira Catering', s: 'Included in package · accepted Oct 2', e: a(btn('Take down', { icon: 'eye-off' }), K.remove('Partnership taken down')) })),
  ], { emptyWord: 'No live partnerships yet' }),
  pad(
    h3('Add partnership (HQ entry)'),
    note('For a tie agreed outside the app. It goes live at once.'),
    pick('Recommending supplier', K.select({ id: `${P}tie-from`, options: shopNames })),
    K.input({ id: `${P}tie-to`, label: 'Recommended supplier', placeholder: 'Select supplier…', required: true }),
    pick('Relationship type', K.select({ id: `${P}tie-type`, options: TYPES })),
    `<div class="g2">${K.input({ id: `${P}tie-fee`, label: 'Additional fee (₱)', type: 'number', placeholder: '—' })}${K.input({ id: `${P}tie-pct`, label: 'Discount % (for discounted)', type: 'number', placeholder: '—' })}</div>`,
    main('Add partnership', 'handshake', K.submit(), K.add(`${P}ties`, `${P}tie-to`, `${P}tpl-tie`), say('Partnership added. It is live.')),
  ),
);
const RECS = [['Papic', 'Catering', 100, 'Guests’ photos of the buffet line show the food at its best.', true, false], ['Live Watch', 'Photo &amp; video', 80, 'Family abroad watches while the team shoots.', true, true], ['Save the Date reveal', 'Florist', 60, 'The flowers star in the reveal.', false, false]];
const recRow = ([t, leaf, pr, why, on, opt]) => K.item(row({ t: `${t}${opt ? ' <span class="badge">Opt-in</span>' : ''}`, s: `${leaf} · priority ${pr} · ${why}`, e: `<span class="rowf"><span class="sw2${on ? ' on' : ''}" data-toggle role="switch" aria-checked="${on}" ${aria('Active')}></span>${a(ib('trash-2'), K.remove('Recommendation removed'), aria('Remove'))}</span>` }));
const FLAGS = [[1, 'Studio Uno', 'not a fit', 'Papic on Photo &amp; video', 'We already shoot every guest table.'], [2, 'Hardin Florals', 'suggest add', 'Save the Date reveal on Florist', 'Couples ask us for this.']];
const recommendations = col(
  `<div class="card pad"><div class="eq">
    <div><div class="lab">Total recs</div><div class="hero-n">${K.count(`${P}recs`)}</div></div>
    <div><div class="lab">Pending flags</div><div class="hero-n">${K.count(`${P}flags`, 'pending')}</div></div>
  </div></div>`,
  h3('Recommendation map'),
  note('What a supplier of each kind may recommend to their couples. A recommendation shows only when it adds to the supplier’s own work. Opt-in ones could compete with the supplier, so they stay hidden until the supplier turns them on.'),
  K.list(`${P}recs`, RECS.map(recRow), { emptyWord: 'No recommendations yet — add one below.' }),
  pad(
    h3('Add a recommendation'),
    pick('Supplier leaf', K.select({ id: `${P}rec-leaf`, options: ['Catering', 'Photo & video', 'Florist', 'Music'] })),
    K.input({ id: `${P}rec-sku`, label: 'Recommended service', placeholder: 'Pick a service…', required: true }),
    K.input({ id: `${P}rec-pr`, label: 'Priority', type: 'number', value: '100' }),
    K.area({ id: `${P}rec-why`, label: 'Rationale (optional)', placeholder: 'Why this adds to their own work', rows: 2 }),
    `<div class="card rows">${K.sw({ label: 'Active', on: true })}${K.sw({ label: 'Opt-in', sub: 'It could compete with their own service' })}</div>`,
    main('Add to map', 'plus', K.submit(), K.add(`${P}recs`, `${P}rec-sku`, `${P}tpl-rec`), say('Added to the map.')),
  ),
  h3('Supplier flags', `<b>${K.count(`${P}flags`, 'pending')}</b>`),
  note('Suppliers tell us a recommendation is not a fit, or suggest one. Accepting changes the map.'),
  K.list(`${P}flags`, FLAGS.map(([n, who, kind, what2, said]) => K.item(row({
    t: `${who} · ${kind}`, s: `${what2} · “${said}”`,
    e: `<span class="rowf"><span class="st warn" id="${P}flag-st-${n}">Pending</span>${a(ib('check'), K.set(`${P}flag-st-${n}`, 'Accepted', 'ok', 'done'), say('Accepted. The map is updated.'), aria('Accept'))}${a(ib('x'), K.set(`${P}flag-st-${n}`, 'Declined', 'q', 'done'), say('Declined. The supplier is told.'), aria('Decline'))}</span>`,
  }), { s: 'pending' })), { emptyWord: 'No pending flags.' }),
);
const tiesView = col(
  pageHead('Ties', 'How shops are linked to each other.', 'Show', K.select({ id: `${P}ties-show`, options: ['Partnerships', 'Recommendations'], views: `${P}tiesv` })),
  K.view(`${P}tiesv`, 'Partnerships', partnerships, true),
  K.view(`${P}tiesv`, 'Recommendations', recommendations),
);

// ═════════ the landing (approved "Full · People") ═════════
const SHOWS = [
  ['Everyone', `${P}all`, () => [...PEOPLE.slice(0, 3).map((u) => personRow(u, st('People', 'q'))), ...SHOPS.slice(0, 2).map((s) => shopRow(s, st('Supplier', 'q'))), ...EVENTS.map((e) => eventRow(e, st('Event', 'q')))]],
  ['People', `${P}all-ppl`, () => PEOPLE.map((u) => personRow(u))],
  ['Suppliers', `${P}all-sup`, () => SHOPS.map((s) => shopRow(s))],
  ['Events', `${P}all-evt`, () => EVENTS.map((e) => eventRow(e))],
];
const tile = (to, word, value, sub) => door(to, `<div style="cursor:pointer"><div class="lab">${word}</div><div class="hero-n">${value}</div><div class="q">${sub}</div></div>`);
const toVerify = K.count(`${P}apps`, 'pending');
const waitingTies = K.count(`${P}props`, 'proposed');
const landing = col(
  `<div class="card pad"><div class="eq">${tile('Papers', 'To verify', toVerify, 'papers waiting')}${tile('Ties', 'Partnerships', waitingTies, 'waiting')}</div></div>`,
  door('Ties', `<div class="card pad col-g" style="cursor:pointer">
    <div class="rowf"><div class="h3" style="flex:1;min-width:0">Ties</div><b>${waitingTies}</b></div>
    <div class="q">How shops are linked to each other.</div>
    <div class="chips"><span class="chip">Partnerships <b style="margin-left:6px">${waitingTies}</b></span><span class="chip">Recommendations</span></div>
    <div class="rowf q"><span style="flex:1">Open Ties</span>${ic('chevron-right', 18)}</div>
  </div>`),
  lab('Everyone'),
  SHOWS.map(([n, id, rows], i) => K.view(`${P}show`, n, col(K.list(id, rows(), { emptyWord: 'Nothing matches that search.' }), note(`${K.count(id)} shown`)), i === 0)),
);

const templates = [
  K.tpl(`${P}tpl-ven`, K.item(row({ t: '{{v}}', s: 'New · just created', e: st('New', 'ok') }))),
  K.tpl(`${P}tpl-tie`, K.item(row({ t: 'HQ entry · recommends {{v}}', s: 'Live · added just now', e: a(btn('Take down', { icon: 'eye-off' }), K.remove('Partnership taken down')) }))),
  K.tpl(`${P}tpl-rec`, recRow(['{{v}}', 'New', 100, 'added just now', true, false])),
].join('');

const grow = (html) => a(html, 'style="flex:1;min-width:0;display:grid"');
export const tab = {
  name: TAB,
  title: 'People',
  sub: 'Find anyone',
  pin: a(btn('People', { icon: 'users', after: 'chevron-down' }), K.open(`${P}pages`), aria('Pages of People')),
  body: `${K.view(HOME, 'People', landing, true)}${K.view(HOME, 'Look up', lookupView)}${K.view(HOME, 'Papers', papersView)}${K.view(HOME, 'Ties', tiesView)}${templates}`,
  thumb: `${a(K.view(HOME, 'People', `${SHOWS.map(([n, id], i) => grow(K.view(`${P}show`, n, K.search(id, 'Find anyone'), i === 0))).join('')}${a(ib('sliders-horizontal'), K.open(`${P}show`), aria('Show and sort'))}${a(ib('plus'), K.open(`${P}venue-new`), aria('New venue'))}`, true), 'style="display:flex;align-items:center;gap:8px;flex:1;min-width:0"')}${a(K.view(HOME, 'Look up', `<span class="sp"></span>${a(btn('New venue', { icon: 'plus' }), K.open(`${P}venue-new`))}`), 'style="display:flex;flex:1;min-width:0"')}`,
};

const pageRow = (to, t, s, icon) => door(to, a(row({ t, s, lead: `<span style="display:grid;place-items:center;width:40px;height:40px;border-radius:var(--r-sm);background:var(--sec);flex:none">${ic(icon)}</span>`, chev: true }), K.close()));
export const panels = [
  sheet(`${P}pages`, 'People', `<div class="card rows">
    ${pageRow('People', 'People', 'Everyone, and the numbers that matter now', 'users')}
    ${pageRow('Look up', 'Look up', 'Who ▾ Everyone · People · Shops · Events · Venues · Demo shops', 'search')}
    ${pageRow('Papers', 'Papers', 'Which ▾ Three papers (shops) · ID documents', 'file-text')}
    ${pageRow('Ties', 'Ties', 'Show ▾ Partnerships · Recommendations', 'handshake')}
  </div>`),
  sheet(`${P}show`, 'Show & sort', col(
    note('Pick what the list shows.'),
    `<div class="card rows"><div class="frow"><div class="l">Show<small>One kind at a time</small></div>${K.select({ id: `${P}show-sel`, options: SHOWS.map(([n]) => n), views: `${P}show` })}</div></div>`,
    note('Papers to check and ID documents live in Papers; approvals live in Work.'),
  )),
  ...PEOPLE.flatMap(personRecord),
  ...SHOPS.flatMap(shopRecord),
  editShop,
  ...EVENTS.flatMap(eventRecord),
  ...VENUES.flatMap(venueRecord),
  venueNew,
  ...APPS.flatMap(appRecord),
  sheet(`${P}paper`, 'The paper', col(
    `<div class="ph" style="height:300px"><span class="pl">The paper, as the supplier sent it</span></div>`,
    note('Opened from private storage for this look only. Opening it is recorded.'),
  )),
  ...DOCS.left.map(([t, who], i) => sheet(`${P}doc-del-${i}`, 'Delete this file?', col(
    `<div>${t} · ${who}</div>`,
    what('Nothing points at this file any more.', 'It is removed from storage for good. There is no undo.'),
  ), danger('Delete the file', 'trash-2', K.set(`${P}doc-st-${i}`, 'Deleted', 'q'), say('Deleted. That file is gone from storage.', 'close')))),
  sheet(`${P}prop-reject`, 'Reject this proposal?', col(
    `<div>Lira Catering recommends Hardin Florals · Discounted</div>`,
    what('The proposal is set inactive, so no badge can ever show.', 'Both suppliers are told.'),
  ), danger('Reject proposal', 'x', K.set(`${P}prop-st-1`, 'Rejected', 'bad', 'rejected'), say('Partnership rejected and deactivated.', 'close'))),
  sheet(`${P}demo-delete`, 'Delete all demo suppliers?', col(
    what('Every demo supplier in every batch is removed.', 'Real shops and real events are not touched.', 'This cannot be undone. Seed a fresh batch afterwards if you need one.'),
  ), danger('Delete all demo suppliers', 'trash-2', K.set(`${P}demo-st`, 'Deleted'), say('Demo suppliers deleted.', 'close'))),
];
