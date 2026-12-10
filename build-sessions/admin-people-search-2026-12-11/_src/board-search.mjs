// Board 1 · One search on People. Route: /admin/accounts (kept). Names in the frames are samples.
import { ic, btn, sel, section, slot, empty, errorState, readFailed, sk } from './ht.mjs';
import { boardAdm, admShell, pair, one, strip, li, code, routes, controls, nowFig, nowView, sbox, kb, rlab, rr, rrs, badge } from './lib-adm.mjs';

const PH = 'Search people, shops, events';
const mt = (field) => `<span class="mt">Matched <b>${field}</b></span>`;
const group = (name, rowsHtml, all = true) => `<div>${rlab(name, all ? 'Show all' : '')}${rrs(rowsHtml)}</div>`;
const skRow = () => `<div class="rr"><div class="t" style="display:flex;flex-direction:column;gap:8px">${sk(150, 13)}${sk(96, 10)}</div>${sk(64, 12)}</div>`;

const PEOPLE = [
  rr({ t: 'Maria Santos', s: 'Person · Host · Active', e: mt('name'), chev: true }),
  rr({ t: 'Marco Dizon', s: 'Person · Supplier member · Active', e: mt('email'), chev: true }),
  rr({ t: 'Bea Reyes', s: 'Person · Host · Suspended', e: mt('username'), chev: true }),
];
const SHOPS = [rr({ t: 'Marikit Florals', s: 'Shop · Verified · Shows in search', e: mt('name'), chev: true }), rr({ t: 'Lira Catering', s: 'Shop · Verified · Shows in search', e: mt('email'), chev: true })];
const EVENTS = [rr({ t: 'Maria &amp; Jose', s: 'Event · Wedding · Active', e: mt('name'), chev: true }), rr({ t: 'Carmina &amp; Paolo', s: 'Event · Wedding · Active', e: mt('host’s email'), chev: true })];
const GUESTS = [rr({ t: 'Marites Cruz', s: 'Guest · Replied yes · Carmina &amp; Paolo', e: mt('name'), chev: true }), rr({ t: 'Mario Lim', s: 'Guest · No reply yet · Maria &amp; Jose', e: mt('email'), chev: true })];

const LIST = rrs(
  rr({ t: 'Maria Santos', s: 'Host · Active', chev: true }), rr({ t: 'Lira Catering', s: 'Shop · Verified', chev: true }),
  rr({ t: 'Carmina &amp; Paolo', s: 'Event · Wedding · Active', chev: true }), rr({ t: 'Marco Dizon', s: 'Supplier member · Active', chev: true }),
  rr({ t: 'Marikit Florals', s: 'Shop · Verified', chev: true }), rr({ t: 'Bea Reyes', s: 'Host · Suspended', chev: true }),
);

const guestsFailed = `<div>${rlab('Guests')}<div class="rr"><div class="t"><b>${readFailed('Couldn’t search guests')}</b><span>People, shops and events above are complete.</span></div><div class="acts">${btn('Try again', { icon: 'rotate-cw' })}</div></div></div>`;

const BODY = {
  rest: LIST,
  typing: rrs(skRow(), skRow(), skRow(), skRow()),
  results: group('People', PEOPLE) + group('Shops', SHOPS) + group('Events', EVENTS) + group('Guests', GUESTS, false),
  resultsShort: group('People', PEOPLE.slice(0, 2)) + group('Shops', SHOPS.slice(0, 1)) + group('Events', EVENTS.slice(1)) + group('Guests', GUESTS.slice(0, 1), false),
  exact: `<div>${rlab('Exact ID')}${rrs(rr({ t: 'Carmina &amp; Paolo', s: 'Event · Wedding · Active', e: mt('ID'), chev: true }))}</div>`,
  none: empty({ fact: 'No match for “zzyx”', action: 'Show everyone', icon: 'users' }),
  failed: errorState({ broke: 'Couldn’t search', kept: 'The lists under Show still open.' }),
  partly: group('People', PEOPLE.slice(0, 2)) + group('Shops', SHOPS.slice(0, 1)) + group('Events', EVENTS.slice(0, 1)) + guestsFailed,
};
const WORD = { rest: '', typing: 'ma', results: 'mar', resultsShort: 'mar', exact: 'S89E-4K7Q2M9XTB', none: 'zzyx', failed: 'mar', partly: 'mar' };

/** The People page. wide: the box sits in the pinned row; on a phone it is the thumb row's field. */
const page = (state, { wide = false, keys = false } = {}) => {
  const box = sbox(PH, { word: WORD[state], focus: keys });
  return admShell({
    title: 'People',
    pin: `${sel('Everyone')}<span class="sp"></span>${wide ? box : ''}`,
    body: `<div class="scroll narrow">${BODY[state]}</div>`,
    thumb: wide ? '' : box,
    noNav: keys,
    toast: keys ? kb() : '',
  });
};
const pageKeys = (state) => page(state, { keys: true });

const proposed =
  section('One search, every state · phone',
    'The box is the thumb row’s field on <code>/admin/accounts</code>. It searches every kind at once, whatever view is picked. Results replace the list, grouped by kind. Each row says which field matched.',
    strip(
      one('Rest', page('rest'), 'The list as it ships. The view dropdown stays.'),
      one('Typing · keyboard up', pageKeys('typing'), 'From 2 letters. Ghost rows after 150 ms.'),
      one('Results', page('results'), 'A row opens its record. A guest opens their event’s Door with the name filled in.', { h: 1010 }),
      one('One whole ID', page('exact'), 'A whole S89 ID that finds one record opens it at once. This frame is what shows if Back is pressed.'),
      one('No match', page('none'), 'One fact, one way out.'),
      one('Read failed', page('failed'), 'Never “No match”.'),
      one('Partly failed', page('partly'), 'The kind that could not be read is named. It is not “no guests”.', { h: 860 }),
    ) +
    strip(
      one('Rest', page('rest'), '', { dark: true }),
      one('Typing · keyboard up', pageKeys('typing'), '', { dark: true }),
      one('Results', page('results'), '', { dark: true, h: 1010 }),
      one('One whole ID', page('exact'), '', { dark: true }),
      one('No match', page('none'), '', { dark: true }),
      one('Read failed', page('failed'), '', { dark: true }),
      one('Partly failed', page('partly'), '', { dark: true, h: 860 }),
    )) +
  section('Desktop · 1440',
    'The same box sits at the right of the pinned row. Nothing else changes.',
    strip(
      one('Results', page('resultsShort', { wide: true }), '', { size: 'd1440' }),
      one('Partly failed', page('partly', { wide: true }), '', { size: 'd1440' }),
      one('No match', page('none', { wide: true }), '', { size: 'd1440' }),
    ) +
    strip(
      one('Results', page('resultsShort', { wide: true }), '', { size: 'd1440', dark: true }),
      one('Read failed', page('failed', { wide: true }), '', { size: 'd1440', dark: true }),
      one('Typing', page('typing', { wide: true }), '', { size: 'd1440', dark: true }),
    ));

const fieldsTable = `<div class="tw"><table class="map p8-routes"><thead><tr><th>Kind</th><th>Found by today (the shipped read)</th><th>Added by this drawing</th><th>The row opens</th></tr></thead><tbody>
<tr><td>People</td><td>name · email · a whole S89U ID</td><td>mobile number · username</td><td><code>/admin/users/[userId]</code></td></tr>
<tr><td>Shops</td><td>business name · address (slug) · a whole S89B ID</td><td>contact email</td><td><code>/admin/vendors/[vendorProfileId]</code></td></tr>
<tr><td>Events</td><td>name words · address (slug) · S89E ID</td><td>a host’s email</td><td><code>/admin/events/[eventId]</code></td></tr>
<tr><td>Guests</td><td>name · a whole guest ID</td><td>email (matched, never shown)</td><td><code>/admin/events/[eventId]?find=&lt;name&gt;#door</code> (the Door’s own address from #8982)</td></tr>
</tbody></table></div>`;

export const searchBoard = () => boardAdm({
  file: 'search.html', title: 'One search on People', n: 1,
  lede: 'Type a name, an email, a mobile number, a username or an S89 ID. People, shops, events and guests answer together, on the People page. Each row says what matched and opens the record.',
  carries: 'The People page with one search across people, shops, events and guests; every state.',
  r0: {
    exists: `The page <code>/admin/accounts</code> with its five views, each with its own <code>?q</code> search. One cross-kind read already ships: <code>searchAdminRecords</code> → <code>ugatSearch</code> (<code>lib/ugat/data.ts</code>), reached only from the ⌘K box. It finds shops, events, people, orders, guests by name, payment references and whole S89 IDs, and it marks a failed kind as failed. The house <code>SearchBox</code>.`,
    missing: 'The People page itself cannot search across kinds. No mobile number, username, shop email, host’s email or guest email in the read. A row does not say what matched. A guest row opens the event’s top, not the Door.',
    delta: 'Draw the shipped read’s answer on the People page through the house SearchBox. Add five match fields. Add the “Matched” word. Point a guest row at the Door. No second search is made: the ⌘K box keeps using the same read.',
  },
  proposed,
  now: nowView(
    [nowFig('shell-people-375-light', '<b>People · the shell today</b><br>The thumb row’s search opens the ⌘K box.'), nowFig('people-person-375-light', '<b>People · a person’s record today</b>')],
    [
      `<code>/admin/accounts</code> draws one view at a time. Each view searches only itself: people by name, email or ID (<code>users-surface.tsx</code>); shops by name, address, email or ID (<code>vendors-surface.tsx</code>); events by name words, address or ID (<code>events-surface.tsx</code>).`,
      'The search that crosses kinds lives in the ⌘K box (<code>admin-command-palette.tsx</code>). It shows eight rows at most, mixed with pages and jobs.',
      'A result row shows a name and a status only. The owner’s rule of 18 Nov: “NEVER contact details. Those live on the record’s own page.” (<code>lib/admin-map/admin-record-rows.ts</code>).',
      'The guest search reads names only, on purpose: no email, mobile or address is selected.',
    ],
  ),
  notes:
    `<h3>What is searched, and where a row goes</h3>${fieldsTable}
    <h3>Routes (all kept)</h3>${routes([
      ['/admin/accounts', 'admin/accounts/page.tsx', 'The page. Its views and their <code>?tab</code> and <code>?q</code> addresses stay. “Show all” on a group opens that view with the same word.'],
      ['/admin/users/[userId]', 'admin/users/[userId]/page.tsx', 'Board 2.'],
      ['/admin/vendors/[vendorProfileId]', 'admin/vendors/[vendorProfileId]/page.tsx', 'Board 3.'],
      ['/admin/events/[eventId]', 'admin/events/[eventId]/page.tsx', 'Board 4. A guest row lands on its Door fold.'],
    ])}
    <h3>Controls on this board</h3>${controls([
      ['Search box', 'Thumb row (phone) · pinned row (desktop)', 'Planned', 'Owner’s ask of 11 Dec. The read exists (<code>searchAdminRecords</code>); the door on this page does not.'],
      ['View dropdown “Everyone ▾”', 'Pinned row', 'Existing', '<code>lib/admin/admin-tabs.ts</code>, People views.'],
      ['“Show all” on a group', 'Group label', 'Planned', 'Opens the shipped view search (<code>?tab=…&amp;q=…</code>).'],
      ['“Matched …” on a row', 'Row end', 'Planned', 'Owner’s ask: “each row shows what matched”.'],
      ['Guest row → Door', 'Guests group', 'Planned', 'Audit § 3 Guests; the Door is PR #8982.'],
      ['Try again (one kind)', 'The failed group', 'Planned', 'The read already returns <code>failed</code> per group.'],
    ])}
    <h3>Rules this board follows</h3>${li([
      'RULE 0: one read, two doors. The People page and the ⌘K box call the same <code>searchAdminRecords</code>. No second search.',
      'Law 7: a failed read says “Couldn’t search”; a failed kind is named; neither looks like “No match”.',
      'The owner’s fence of 18 Nov stands: a row never prints an email or a number. It says “Matched email”.',
      'HOUSE D2: the search is the thumb row’s field on a phone. Ghost rows after 150 ms, kept at least 400 ms.',
      'Admin is monochrome, with no glow in dark (dark standard § 1).',
      'K1: no filled button on this page except the one action of an empty state.',
    ])}
    <h3>What it removes</h3>${li(['Nothing. The five views, their own searches and every address stay.'])}
    <h3>Not drawn</h3>${li(['Venues and Demo suppliers keep their own view search.', 'Orders, payment references and categories stay in the ⌘K box (question 6).'])}`,
  fq: [
    { q: '“Tag name”: which one did you mean?', ships: 'No search by any of the three.', rec: 'The username.', why: `It is the person’s own Setnayan address, made from their name (${code('users.slug')}, owner 15 Nov). Drawn as “Matched username”. The other two readings: a guest’s group or label on a guest list, and a supplier’s category. Neither is drawn.` },
    { q: 'May a result row print the email or number that matched?', ships: 'No. A row shows a name and a status only (your rule of 18 Nov).', rec: 'No. Keep the rule.', why: 'The row says “Matched email”. The email is on the record’s own page.' },
    { q: 'May the search find a guest by email?', ships: 'Guests are found by name only, on purpose.', rec: 'Yes: match on it, never show it.', why: 'A guest who writes to support gives an email, not an event.' },
    { q: 'Add these ways to find: mobile number, username, a shop’s contact email, a host’s email for an event?', ships: 'None of the four.', rec: 'Yes, all four.' },
    { q: 'A whole S89 ID that finds one record: open it at once?', ships: 'It shows one row, “Exact ID”, to tap.', rec: 'Yes. Back returns to the search with the ID still in the box.' },
    { q: 'Should this page also list orders and payment references?', ships: 'The ⌘K box does; this page does not.', rec: 'No. They stay in ⌘K and in Money.', why: 'This page is for people, shops, events and guests.' },
    { q: 'Should venues join the search?', ships: 'Venues have their own view search.', rec: 'Not now.' },
  ],
  looks: [
    ['Where the box sits', 'Phone: the thumb row’s field. Desktop: the right end of the pinned row.'],
    ['The placeholder', '“Search people, shops, events”. The shipped words add “venues”, which this search does not read.'],
    ['Group order', 'People · Shops · Events · Guests. Every group shows its best rows before any group shows more (the shipped rule).'],
    ['The ⌘K box', 'Unchanged. Its rebuild on <code>Sheet</code> is the admin look round (#8800).'],
  ],
});
