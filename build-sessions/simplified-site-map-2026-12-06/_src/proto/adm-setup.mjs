// Admin › Insights (the tab) and Setup (under the photo).
// Approved drawing: Setnayan-specs prototypes/admin_reorg_2026-11-16 ("Full · Insights", "Setup · under the IC avatar",
// "Fewest pages"): each set of pages that does one job is ONE page with ONE dropdown. No job is lost.
// Shipped pages read: app-performance (+ its surfaces) · connection-logs · demand · offline · papic-storage · team ·
// admin-log · switches · email-delivery · live-studio-channels · colours · settings (demo mode, notifications, payment
// methods) · business · compliance (+ data-sheet) · data-privacy · integrations · help/guides · ask.
// The shipped Secrets page could not be opened from this session; that view follows the approved 13 Nov drawing.
// Every number on these screens is a sample (dotted underline) or the honest "Couldn't read". No price is typed.
import * as K from './kit.mjs';
const { a, btn, ib, st, row, rows, ic } = K;

const P = 'adm-s-';
const TAB = 'Insights';
const E = K.SAMPLE.event;
const SHOP = K.SAMPLE.shop.n;
const hint = (text, then = '') => K.toast(text, then ? { then } : {});
const label = (word) => `aria-label="${word}"`;
const open = (id) => K.open(P + id);
/** A sample figure: the same dotted underline the kit gives sample money. */
const smp = (v) => `<span class="psample" title="Sample data">${v}</span>`;
const rf = () => K.readFailed();
const kv = (k, v) => `<div class="kv"><span>${k}</span><b style="text-align:right">${v}</b></div>`;
const sec = (word) => `<div class="lab" style="margin-top:4px">${word}</div>`;
const note = (text) => `<p class="q" style="margin:0">${text}</p>`;
const card = (...html) => `<div class="card pad col-g">${html.join('')}</div>`;
const col = (...html) => `<div class="col-g" style="flex:none">${html.join('')}</div>`;
const facts = (pairs) => `<div class="card pad">${pairs.map(([k, v]) => kv(k, v)).join('')}</div>`;
/** A chart is a grey block that says what it shows. */
const chart = (what, h = 88) => `<div class="ph" style="height:${h}px;display:grid;place-items:center;padding:8px 12px"><span class="q" style="text-align:center">${what}</span></div>`;
const nums = (items) => `<div class="card" style="display:grid;grid-template-columns:repeat(${Math.min(items.length, 3)},1fr)">${items.map(([v, l], i) => `<div style="padding:12px;min-width:0${i % 3 ? ';border-left:1px solid var(--line)' : ''}${i > 2 ? ';border-top:1px solid var(--line)' : ''}"><b class="h2">${v}</b><div class="q">${l}</div></div>`).join('')}</div>`;
const list2 = (pairs) => rows(...pairs.map(([t, v, s]) => row({ t, s, e: v })));
/** The lines of a confirm: what happens, what does not, who it reaches. */
const lines = (what = [], not = [], who = '') => `<div class="col-g" style="gap:8px">${what.map((w) => `<div class="rowf" style="align-items:flex-start">${ic('check', 18)}<span style="flex:1;min-width:0">${w}</span></div>`).join('')}${not.map((w) => `<div class="rowf" style="align-items:flex-start">${ic('x', 18)}<span style="flex:1;min-width:0">${w}</span></div>`).join('')}${who ? `<div class="q">Who it reaches: ${who}</div>` : ''}</div>`;
const dots = `<span ${label('Hidden value')} style="letter-spacing:.18em">••••••••••</span>`;
const sheet = (id, title, body, footer) => ({ id: P + id, kind: 'sheet', tab: TAB, title, body: col(body), ...(footer ? { footer } : {}) });
const rise = (id, title, sub, body, more = {}) => ({ id: P + id, kind: 'rise', tab: TAB, title, sub, body: col(body), ...more });
const main = (word, icon, ...acts) => a(btn(word, { icon, rank: 'main', cls: 'cta' }), ...acts);
/** A row that opens its own part in place (one open at a time). n starts at 2, so every part is drawn closed. */
const fold = (name, n, t, s, body) =>
  `<div>${a(row({ t, s, e: ic('chevron-down', 16) }), K.next(name, n))}${K.step(name, n, `<div class="col-g" style="gap:8px;padding:0 14px 14px">${body}</div>`)}</div>`;

// ═════════ INSIGHTS: one read-only page, one dropdown ═════════
const V = P + 'ins';
const VIEWS = ['Overview', 'Visits', 'Sign-ups & growth', 'Funnels', 'Intelligence', 'SEO & GEO', 'Demand', 'Problems', 'Slow loads',
  'Browser blocks', 'Interconnections', 'Offline daemon', 'Expenses & hiring', 'Papic storage'];

// The open problems: one list, counted live on the Overview head card and on the Problems view.
const FAULTS = [
  ['f1', 'Upload stopped', 'Blank Fallback', 'Papic camera · the photo list came back empty', 'Seen today, 8:14 AM'],
  ['f2', 'Save did nothing', 'Broken Button', 'Guests · the "Add guest" button', 'Seen today, 7:02 AM'],
  ['f3', 'Payment page timed out', 'Supabase Error', 'Pay · reading the order', 'Seen yesterday, 9:40 PM'],
];
const faultRow = ([id, t, kind, where, when]) => K.item(
  `<div class="row"><div class="t"><b>${t}</b><span>${kind} · ${where}</span><span>${when}</span></div>${a(ib('search'), open('fault'), label('Inspect fault'))}${a(ib('check', 'fill'), K.remove('Marked resolved · moved to the archive'), label('Mark resolved'))}</div>`, { s: 'open' });

// The charts of the one-page Overview (approved drawing, insights.py). Each opens what is behind it.
// [id, group, title, headline, line under it, what the chart draws, what it is, rows, note, source, full view]
const CHARTS = [
  ['visits', 'Growth', 'Visits per day', smp('2,970'), 'visits this week', 'Bars: visits for each of the last 7 days',
    'Every full page load from a real browser. Bots and our own checks are left out.',
    [['Front page', smp('1,240')], ['Event Hubs (guests)', smp('980')], ['Supplier shops', smp('520')], ['Sign-in and sign-up', smp('230')]],
    'Weekends run highest: guests open Event Hubs on the day.', 'Real browsers · full page loads', 'Visits'],
  ['accounts', 'Growth', 'New accounts per day', smp('42'), 'new accounts this week', 'Bars: new accounts for each of the last 7 days',
    'Everyone who made an account, per day.',
    [['Couples and hosts', smp('29')], ['Suppliers', smp('9')], ['Guests who signed up', smp('4')]],
    'Our own team accounts are not counted.', 'Accounts by the day they were made · 7 days against the 7 before', 'Sign-ups &amp; growth'],
  ['funnel', 'Growth', 'From visit to paid', smp('4'), 'paid, of 42 new accounts', 'Funnel: Visited → Made an account → Made an event → Paid',
    'How many people reach each step this week. The drop between two steps is where people stop.',
    [['Visited', smp('2,970')], ['Made an account', smp('42')], ['Made an event', smp('11')], ['Paid for something', smp('4')]],
    'Pick one supplier in Funnels to see their own funnel.', 'Accounts → events → paid orders', 'Funnels'],
  ['money', 'Growth', 'Money in', smp('4'), 'payments confirmed this week', 'Bars: confirmed payments by the day they were confirmed',
    'Payments an admin confirmed, by the day they were confirmed. The peso totals are read on Money, never typed here.',
    [['Event plans', smp('2')], ['Live stream', smp('1')], ['Papic', smp('1')], ['Supplier plans', smp('0')]],
    'Booking fees show on the day the payout is sent.', 'Paid orders and supplier plans', 'Overview'],
  ['events', 'Growth', 'Events by type', smp('11'), 'new events this week', 'Bars: new events by the type the host picked',
    'New events this week, by the type the host picked.',
    [['Wedding', smp('6')], ['Birthday', smp('2')], ['Debut', smp('1')], ['Baptism', smp('1')], ['Reunion', smp('1')]],
    'An event with no type picked yet is left out.', 'Every event by its type · today', 'Sign-ups &amp; growth'],
  ['search', 'Growth', 'Found on Google and AI', smp('333'), 'search clicks this week', 'Bars: search clicks for each of the last 7 days',
    'Clicks from Google and AI answers onto our pages.',
    [['Event Hub pages', smp('141')], ['Supplier shops', smp('120')], ['Front page', smp('72')]],
    'Open suggestions to fix are under SEO &amp; GEO.', 'Search figures and suggestions', 'SEO &amp; GEO'],
  ['demand', 'Growth', 'What people look for', smp('96'), 'searches with too few suppliers', 'Bars: searches by service where we have too few suppliers',
    'Services people searched for where we have too few suppliers. These are the shops to bring in next.',
    [['Photo &amp; Video · Cebu', smp('21')], ['Catering · Davao', smp('17')], ['Lights and sound · Iloilo', smp('9')]],
    'Counts are searches, not people. No couple is ever identifiable.', 'Demand radar', 'Demand'],
  ['problems', 'App health', 'Problems, last 24 h', K.count(P + 'faults'), 'app errors still open', 'Bars: errors the app reported, in 4-hour blocks',
    'Errors the app reported. Each one can be marked resolved or ignored in the full list.',
    FAULTS.map(([, t, kind]) => [t, st(kind, 'warn')]),
    'A problem marked resolved moves to the archive.', 'The app’s own error log, last 24 hours', 'Problems'],
  ['slow', 'App health', 'How long pages take to open', rf(), 'the load log did not answer', 'Line: time from a tap to the content showing',
    'How long a page takes to show its content after a tap, against each page’s own target.',
    [['Event Hub', rf()], ['Supplier shop', rf()], ['Admin', rf()]],
    'Not the same as no slow pages: nothing was measured, so nothing is ruled out. Reload to try again.', 'Real browsers · tap to content shown · last 30 days', 'Slow loads'],
  ['blocks', 'App health', 'Browser blocks', smp('7'), 'blocked loads this week', 'Bars: blocked loads for each of the last 7 days',
    'Times a browser refused to load something on our pages for safety. Usually a script or an image from a new place.',
    [['Image from a new host', smp('4')], ['Font', smp('2')], ['Other', smp('1')]],
    'Watching, not blocking.', 'Reports the browsers send us', 'Browser blocks'],
  ['spend', 'Costs', 'Monthly digital spend', K.peso(9900), 'this month so far', 'Bars: what we paid for the services the app runs on, last 7 months',
    'What we pay for the services the app runs on, by month.',
    [['Hosting', K.peso(3900)], ['Database', K.peso(2800)], ['Storage', K.peso(1700)], ['Email', K.peso(900)], ['Other', K.peso(600)]],
    'A receipt is missing for 1 charge: add it under Expenses &amp; hiring.', 'The expense ledger', 'Expenses &amp; hiring'],
  ['papic', 'Costs', 'Papic storage', smp('114 GB'), 'photos kept', 'Bars: space the event photos take, by event',
    'Space the event photos take, by event.',
    [[E, smp('41 GB')], ['Lim family debut', smp('33 GB')], ['Dela Cruz birthday', smp('18 GB')], ['Others', smp('22 GB')]],
    'Small copies of old photos can be made to save space.', 'Photos and guest captures · per-event storage', 'Papic storage'],
];
const chartCard = ([id, , title, head, sub, what]) =>
  `<div class="card pad" ${open('c-' + id)} style="display:flex;flex-direction:column;gap:8px"><div class="rowf"><span class="q" style="flex:1;min-width:0;font-weight:600">${title}</span>${ic('chevron-right', 16)}</div><div class="rowf" style="align-items:baseline;flex-wrap:wrap"><b class="h2">${head}</b><span class="q">${sub}</span></div>${chart(what, 64)}</div>`;
const chartSheet = ([id, grp, title, head, sub, what, about, pairs, more, src, full]) => sheet('c-' + id, title,
  `<div class="lab">${grp} · this week</div><div class="rowf" style="align-items:baseline;flex-wrap:wrap"><b class="hero-n">${head}</b><span class="q">${sub}</span></div>${chart(what, 132)}<div>${about}</div>${sec('Broken down')}${list2(pairs)}${note(more)}${note(`Where this comes from: ${src}. The full view is “${full}” in the dropdown.`)}`);

// The admin log: one list, shown whole on Setup › Admin log and by its newest rows on the Overview.
const LOG = [
  ['You', 'Turned demo mode off', 'No area', 'Today, 9:12 AM', ''],
  ['Leo Cruz', 'Confirmed a payment', 'Payments', 'Today, 8:40 AM', `The receipt matches the order for ${E}.`],
  ['You', 'Approved a two-admin request', 'Team', 'Yesterday, 4:05 PM', 'Mara answers help messages on weekends.'],
  ['Jo Bautista', 'Verified a shop', 'Verification', 'Dec 4, 2:30 PM', `Permit and tax form checked for ${SHOP}.`],
  ['Leo Cruz', 'Recorded a refund', 'Refunds', 'Dec 3, 11:18 AM', 'The host paid the same order twice.'],
  ['Mara Ocampo', 'Closed a help message', 'Help &amp; messages', 'Dec 3, 9:02 AM', ''],
  ['System', 'A two-admin request ran out of time', 'Prices &amp; promos', 'Dec 2, 12:00 AM', ''],
  ['Jo Bautista', 'Renamed a category', 'Catalogue', 'Dec 1, 3:44 PM', 'Matches the words suppliers use.'],
  ['You', 'Added an admin', 'Team', 'Nov 28, 10:20 AM', 'Mara runs support on weekends.'],
];
const logRow = ([who, did, area, when, why]) => K.item(
  `<div style="display:flex;flex-direction:column;gap:4px;padding:12px 14px"><div class="rowf" style="align-items:baseline"><b style="flex:1;min-width:0">${did}</b>${st(area)}</div><div class="q">by <b>${who}</b> · ${when}</div>${why ? `<div>“${why}”</div>` : ''}</div>`);

// ───────── the views of Insights ─────────
const vOverview = col(
  `<div class="card pad"><div class="lab">Problems, last 24 h</div><b class="hero-n">${K.count(P + 'faults')}</b><div class="q">app errors still open · pick “Problems” in the dropdown to work them</div></div>`,
  ...['Growth', 'App health', 'Costs'].flatMap((g) => [sec(g), ...CHARTS.filter((c) => c[1] === g).map(chartCard)]),
  note('Tap a chart to see what is behind it.'),
  sec('Standing totals'),
  facts([['All users', smp('1,284')], ['Couples', smp('912')], ['Supplier users', smp('356')], ['Events', smp('431')], ['Supplier profiles', smp('298')],
    ['Chat threads', rf()], ['Internal accounts', smp('2')], ['Team members', K.count(P + 'team-list')]]),
  note('“Chat threads” could not be read just now. That is not the same as none.'),
  sec('Recent admin activity'),
  rows(...LOG.slice(0, 3).map(([who, did, , when]) => row({ t: `${who === 'You' ? 'You' : who}: ${did.toLowerCase()}`, s: when }))),
  a(btn('Open the Admin log', { icon: 'list' }), open('log')),
);

const vVisits = col(
  nums([[smp('1,906'), 'visitors · counted once a day'], [smp('2,970'), 'page views'], [smp('42'), 'sign-ups'], [smp('4'), 'paid orders']].slice(0, 3)),
  facts([['Paid orders', smp('4')]]),
  sec('Per day'), chart('Bars: visitors and page views for each day', 110),
  sec('Top pages'), list2([['Front page', smp('1,240')], ['Event Hub · a guest opening an invite', smp('980')], ['A supplier’s shop', smp('520')], ['Sign in', smp('230')]]),
  sec('Where visitors came from'), list2([['Opened directly', smp('1,020')], ['Search', smp('333')], ['Facebook', smp('402')], ['A shared link', smp('151')]]),
  sec('Phone or computer'), list2([['Phone', smp('1,611')], ['Computer', smp('295')]]),
  sec('Countries'), list2([['Philippines', smp('1,790')], ['Everywhere else', smp('116')]]),
  note('No cookie. Visits are counted in our own database, once a day for each visitor.'),
);

const vGrowth = col(
  sec('Population now'),
  nums([[smp('912'), 'couples and hosts'], [smp('298'), 'suppliers'], [smp('431'), 'events']]),
  sec('Growth over time'), chart('Lines: couples, suppliers and events over the weeks', 110),
  sec('Guest → account conversion'), chart('Bars: guests who went on to make an account', 72),
  facts([['Guests who replied', smp('3,410')], ['Made an account after', smp('188')]]),
  sec('Events by type'), list2([['Wedding', smp('262')], ['Birthday', smp('71')], ['Debut', smp('44')], ['Baptism', smp('31')], ['Reunion', smp('23')]]),
  sec('Events by region'), list2([['Metro Manila', smp('204')], ['Calabarzon', smp('96')], ['Central Visayas', smp('58')], ['Davao Region', smp('37')], ['No region picked yet', rf()]]),
  a(btn('Export as a spreadsheet', { icon: 'download' }), hint('This would download the growth numbers as a CSV file')),
);

const funnelCard = (title, steps) => `${sec(title)}${chart(`Funnel: ${steps.map(([l]) => l).join(' → ')}`, 64)}${list2(steps)}`;
const vFunnels = col(
  note('This week. The drop between two steps is where people stop.'),
  funnelCard('Couple onboarding', [['Couple signups', smp('29')], ['Events created', smp('11')], ['Orders paid', smp('4')]]),
  funnelCard('Supplier onboarding', [['Supplier signups', smp('9')], ['Profile filled', smp('6')], ['First booking thread', smp('3')]]),
  funnelCard('Order pipeline (whole platform)', [['Orders submitted', smp('7')], ['Awaiting payment', smp('2')], ['Paid', smp('4')], ['Fulfilled', smp('1')]]),
  sec('Supplier drill-down'),
  rows(a(row({ t: SHOP, s: 'Catering · Quezon City · pick one to load their funnel', chev: true }), open('funnel')),
    row({ t: 'Studio Uno', s: 'Photo &amp; Video · their funnel could not be read', e: rf() })),
);

const vIntel = col(
  sec('Churn radar'),
  note('Events that have gone quiet. Most at risk first.'),
  rows(row({ t: 'Reyes family', s: 'Baptism · Jan 17, 2027 · no visit for 21 days', e: st('At risk', 'warn') }),
    row({ t: 'Ana &amp; Miguel', s: 'Wedding · Mar 13, 2027 · no supplier booked yet', e: st('Watch') })),
  sec('Market pulse'),
  `<div class="lab">Top regions</div>`, list2([['Metro Manila', smp('204')], ['Calabarzon', smp('96')], ['Central Visayas', smp('58')]]),
  `<div class="lab">Events by type</div>`, chart('Bars: events by type', 64),
  sec('Lead scores'),
  note('Active events, scored by how far along they are.'),
  rows(a(row({ t: E, s: `Wedding · ${K.SAMPLE.dateShort} · 3 suppliers booked`, e: smp('92'), chev: true }), K.open('adm-event')),
    row({ t: 'Lim family', s: 'Debut · Jan 9, 2027 · 1 supplier booked', e: smp('61') }),
    row({ t: 'Ana &amp; Miguel', s: 'Wedding · Mar 13, 2027 · asking for quotes', e: smp('38') })),
);

const vSeo = col(
  sec('Health audit'),
  nums([[smp('31'), 'passing'], [smp('3'), 'warnings'], [smp('1'), 'failing']]),
  K.list(P + 'seo-find', [
    K.item(`<div class="row"><div class="t"><b>A shop page has no description</b><span>Fail · 4 supplier shops</span></div>${a(btn('Mark fixed', { icon: 'check' }), K.remove('Marked fixed'))}</div>`),
    K.item(`<div class="row"><div class="t"><b>Two articles share one title</b><span>Warn · Articles</span></div>${a(btn('Mark fixed', { icon: 'check' }), K.remove('Marked fixed'))}</div>`),
    K.item(`<div class="row"><div class="t"><b>A picture has no words for screen readers</b><span>Warn · the front page</span></div>${a(btn('Mark fixed', { icon: 'check' }), K.remove('Marked fixed'))}</div>`),
  ], { emptyWord: 'Nothing left to fix here.' }),
  sec('Price drift in the page AI tools read'),
  rows(row({ t: 'Prices the AI page shows', s: 'Checked against the live price table', e: st('In step', 'ok') })),
  sec('AI answer check'),
  note('Questions we ask the AI tools, and whether they answered about Setnayan correctly.'),
  rows(row({ t: '“Where can I plan a Filipino wedding with my guests and suppliers?”', s: 'Checked Dec 5', e: st('Correct', 'ok') }),
    row({ t: '“Does Setnayan charge hosts a commission?”', s: 'Checked Dec 5', e: st('Drift', 'warn') })),
  sec('Search Console daily figures'),
  `<div class="card pad"><b class="h3">No Search Console data has arrived</b><div class="q">The figures show here the day after Google sends them.</div></div>`,
  sec('Top queries'),
  rows(row({ t: 'Top queries', s: 'The query list did not load', e: rf() })),
);

const vDemand = col(
  note('Counts only; no couple is ever identifiable.'),
  rows(row({ t: 'Min-N privacy floor', s: 'Cells with fewer signals are hidden everywhere, here too · read-only', e: smp('5') }),
    row({ t: 'Supplier-facing feed', s: 'Couldn’t read this setting: not the same as a default', e: rf() })),
  a(btn('Run now', { icon: 'refresh-cw' }), hint('The demand numbers are being counted again')),
  sec('Demand radar'),
  chart('Grid: searches by month, region, event type and look', 96),
  list2([['Photo &amp; Video · Central Visayas', smp('21'), 'Weddings · Dec to Feb'], ['Catering · Davao Region', smp('17'), 'Weddings and debuts'],
    ['Lights and sound · Western Visayas', smp('9'), 'Reunions'], ['Florist · Metro Manila', smp('7'), 'Weddings']]),
);

const vProblems = col(
  `<div class="rowf">${K.pills(P + 'prob', ['Active issues', 'Resolved archive'])}<span class="sp"></span><span class="q">${K.count(P + 'faults')} open</span></div>`,
  K.view(P + 'prob', 'Active issues', col(
    K.search(P + 'faults', 'Filter by fault type'),
    K.list(P + 'faults', FAULTS.map(faultRow), { emptyWord: 'All clear. Every recorded problem has stopped happening, or nothing matches.' }),
    note('Most-hit first. The search icon opens a fault; the tick marks it resolved and moves it to the archive.'),
    sec('Where people stop'),
    rows(row({ t: 'Send invites · step 2', s: 'People leave here most often this week', e: smp('6') }),
      row({ t: 'Pay · upload a receipt', s: 'Second most often', e: smp('3') }))), true),
  K.view(P + 'prob', 'Resolved archive', col(
    rows(row({ t: 'Seat plan would not save', s: 'Supabase Error · resolved Dec 3 by Leo Cruz', e: st('Resolved', 'ok') }),
      row({ t: 'Blank budget tile', s: 'Blank Fallback · ignored Dec 1 by you', e: st('Ignored') })))),
);

const vSlow = col(
  note('A page over its own target counts as slow. Each page has its own target.'),
  nums([[rf(), 'over target · listed'], [rf(), 'middle wait · every page'], [rf(), 'longest waits · every page']]),
  `<div class="card pad col-g"><b class="h3">The load log could not be read</b><div class="q">Not the same as no slow pages: nothing was measured, so nothing is ruled out.</div>${a(btn('Try again', { icon: 'rotate-cw' }), hint('Reading the load log again'))}</div>`,
  sec('Over target, newest first'),
  rows(row({ t: 'Guests · the seat plan', s: 'Sample row · most of the wait was the server', e: st('Over target', 'warn') }),
    row({ t: 'A supplier’s shop', s: 'Sample row · most of the wait was the download', e: st('Over target', 'warn') })),
  sec('How it is measured'),
  note('Real browsers, from a tap to the content showing, over the last 30 days. The wait is split into server, download and drawing.'),
);

const vBlocks = col(
  note('Watching, not blocking. A browser tells us when it would have refused something on our pages.'),
  rows(row({ t: 'An image from a new host', s: 'Event Hub · seen 4 times this week', e: smp('4') }),
    row({ t: 'A font', s: 'The front page · ours belongs in the allowlist', e: smp('2') }),
    row({ t: 'Something else', s: 'A supplier’s shop', e: smp('1') })),
);

const vInter = col(
  note('What a reader of the app sees against what an admin can see. A quiet ledger is not a pass.'),
  sec('Probes'),
  rows(row({ t: 'Guest counts', s: 'Guests list · seat plan · check-in', e: st('In step', 'ok') }),
    row({ t: 'Budget totals', s: 'Budget page · Today tile · the supplier’s view', e: st('In step', 'ok') }),
    row({ t: 'Booked suppliers', s: 'Suppliers tab · chat cards', e: st('Drift', 'warn') }),
    row({ t: 'Photo credits', s: 'This probe did not answer', e: rf() })),
  sec('What to do'),
  note('Open the page a drifting probe names and compare the two numbers. A probe that did not answer is checked again on reload.'),
);

const vOffline = col(
  `<div class="card pad col-g"><div class="rowf"><b class="h3" style="flex:1;min-width:0">Offline daemon</b>${st('Scaffolded for pilot', 'warn')}</div><div class="q">The helper that keeps a venue working without internet is not live yet. This view only reports what this device can see.</div></div>`,
  sec('Status'),
  rows(row({ t: 'Daemon found on this device', e: st('No') }), row({ t: 'Local network reachable', e: st('No') }),
    row({ t: 'Last check', e: `<span id="${P}off-at">Not checked yet</span>` })),
  a(btn('Refresh', { icon: 'refresh-cw' }), K.set(P + 'off-at', 'Checked just now'), hint('Checked: no daemon on this device')),
  sec('Queue counts'),
  `<div class="card pad"><b class="h3">No services registered</b><div class="q">Queue counts show once the daemon is running at a venue.</div></div>`,
);

const vCosts = col(
  sec('Operations'),
  note('Loading this view runs a sweep of what is waiting.'),
  rows(row({ t: 'Unacknowledged alerts', s: 'Nothing is waiting to be acknowledged', e: smp('0') }),
    row({ t: 'Now', s: 'One person runs support, checks and payments' }),
    row({ t: 'Next milestone', s: 'A second person for support, when help messages pass what one person can answer' })),
  `<div class="lab">Bottleneck signals</div>`,
  rows(row({ t: 'Supplier verification', s: 'Shops waiting for their papers to be checked', e: smp('3') }),
    row({ t: 'Customer support response', s: 'Help messages waiting for a reply', e: smp('2') }),
    row({ t: 'Marketing pipeline', s: 'Posts waiting to go out', e: smp('5') }),
    row({ t: 'Open disputes / force majeure', s: 'The count could not be read', e: rf() })),
  `<div class="lab">Hiring roadmap</div>`,
  rows(row({ t: 'Support · part time', s: 'Opens at the next milestone', e: st('Planned') })),
  sec('Expenses &amp; receipts'),
  `<div class="card pad col-g"><b class="h3">Log an expense</b>${K.input({ id: P + 'exp-who', label: 'Paid to', placeholder: 'The service or office you paid', required: true, enter: P + 'exp-add' })}${K.input({ id: P + 'exp-amt', label: 'Amount in pesos', placeholder: 'Amount ₱', type: 'number' })}<div class="rowf"><span class="lab" style="flex:1">Category</span>${K.select({ id: P + 'exp-cat', options: ['Infra', 'AI credits', 'Domains & fees', 'Tools', 'Permits & documents'] })}</div>${rows(K.sw({ label: 'Recurs monthly' }))}${a(btn('Log the expense', { icon: 'plus', rank: 'main' }), `id="${P}exp-add"`, K.add(P + 'ledger', P + 'exp-who', P + 'exp-tpl'), hint('Logged. Add its receipt from the ledger row.'))}</div>`,
  K.tpl(P + 'exp-tpl', K.item(row({ t: '{{v}}', s: 'Logged just now · no receipt yet', e: st('No receipt', 'warn') }))),
  sec('Monthly digital spend'), chart('Bars: spend by month, split into infra, AI credits and the rest', 96),
  facts([['This month so far', K.peso(9900)], ['Receipt coverage', smp('4 of 5 charges')]]),
  sec('Upcoming charges'),
  rows(row({ t: 'Hosting', s: 'Due Dec 15', e: K.peso(3900) }), row({ t: 'Database', s: 'Due Dec 20', e: K.peso(2800) })),
  `<div class="rowf">${sec('Expense ledger')}<span class="sp"></span><span class="q">${K.count(P + 'ledger')} rows</span></div>`,
  K.list(P + 'ledger', [
    K.item(row({ t: 'Hosting', s: 'Infra · Dec 1 · recurs monthly', e: `${K.peso(3900)} ${a(ib('receipt'), hint('This would open the receipt file'), label('View receipt'))}` })),
    K.item(row({ t: 'Database', s: 'Infra · Dec 1 · recurs monthly', e: `${K.peso(2800)} ${a(ib('receipt'), hint('This would open the receipt file'), label('View receipt'))}` })),
    K.item(row({ t: 'Storage', s: 'Infra · Dec 1', e: `${K.peso(1700)} ${a(ib('receipt'), hint('This would open the receipt file'), label('View receipt'))}` })),
    K.item(row({ t: 'Email', s: 'Tools · Dec 2 · no receipt yet', e: `${K.peso(900)} ${st('No receipt', 'warn')}` })),
  ], { emptyWord: 'The ledger starts with your first logged expense.' }),
);

const vPapic = col(
  sec('Measured'),
  facts([['Photos kept', smp('18,240')], ['Space they take', smp('114 GB')], ['Guest captures', smp('6,105')], ['Share of the storage plan', rf()]]),
  sec('Per-event storage'), chart('Bars: space by event', 72),
  list2([[E, smp('41 GB'), 'Wedding · Dec 12'], ['Lim family', smp('33 GB'), 'Debut'], ['Dela Cruz family', smp('18 GB'), 'Birthday · done'], ['Every other event', smp('22 GB')]]),
  sec('Memory lane copies'),
  `<div class="card pad col-g"><div><b id="${P}tiles">${smp('1,204')} photos have no small copy yet</b><div class="q">Photos taken before the small copy existed fall back to the heavier full-view copy. Each press makes one batch.</div></div>${a(btn('Make copies now', { icon: 'images' }), K.set(P + 'tiles', 'A batch of copies is being made'), hint('Started: one batch of Memory lane copies'))}</div>`,
  sec('Small copies of old photos'),
  `<div class="card pad col-g"><div><b id="${P}old">${smp('6')} oversized covers</b><div class="q">Each gets a web-size copy beside the original, and the cover shows the copy. The original stays; prints still use it.</div></div>${a(btn('Make small copies now', { icon: 'image-down' }), K.set(P + 'old', 'No oversized covers'), hint('Small copies made. The originals are untouched.'))}</div>`,
  sec('Move shots to the right event'),
  rows(a(row({ t: 'Move shots between two camera seats', s: 'For photos taken on the wrong seat', chev: true }), open('move'))),
  sec('Stranded Drive copies'),
  `<div class="card pad"><b class="h3">None stranded</b><div class="q">Every copy sent to a Drive folder has its photo.</div></div>`,
);

const BODY = [vOverview, vVisits, vGrowth, vFunnels, vIntel, vSeo, vDemand, vProblems, vSlow, vBlocks, vInter, vOffline, vCosts, vPapic];

export const tab = {
  name: TAB,
  title: 'Insights',
  sub: 'One read-only page · this week · every number here is a sample',
  pin: K.select({ id: P + 'view', options: VIEWS, views: V }),
  body: VIEWS.map((l, i) => K.view(V, l, BODY[i], i === 0)).join(''),
};

// ═════════ SETUP: under the photo ═════════
const SETUP = [
  ['Team', 'Who can do what', 'users', 'team'],
  ['Admin log', 'Who did it, and why', 'list', 'log'],
  ['Switches &amp; delivery', 'Everything you switch on or off, and how mail goes out', 'toggle-right', 'switches'],
  ['Business, keys &amp; privacy', 'The business, its keys and filings, and where money lands', 'key-round', 'business'],
  ['Help', 'Team guides, and what you can ask', 'circle-help', 'guides'],
];
const lead = (icon) => `<span style="display:grid;place-items:center;width:40px;height:40px;border-radius:var(--r-md);background:var(--sec);flex:none">${ic(icon)}</span>`;
const photo = {
  id: 'adm-photo', kind: 'sheet', tab: TAB, title: 'Admin',
  body: col(
    `<div class="rowf"><span style="display:grid;place-items:center;width:44px;height:44px;border-radius:999px;background:var(--wash);font-weight:700;flex:none">AD</span><div style="flex:1;min-width:0"><b>You</b><div class="q">Owner · every area</div></div></div>`,
    sec('Setup · owner only'),
    rows(...SETUP.map(([t, s, i, id]) => a(row({ t, s, lead: lead(i), chev: true }), open(id)))),
    rows(`<div class="frow" data-dark role="switch"><div class="l">Dark<small>Appearance</small></div><span class="sw2"></span></div>`,
      a(row({ t: 'Sign out', chev: true }), K.toast('This is a prototype: you stay signed in.', { then: 'close' }))),
  ),
};

// ───────── Team ─────────
const AREAS = [
  ['Payments', 'confirm a logged payment · ask for a clearer proof', 'refund · reverse · record a payment by hand'],
  ['Verification', 'check documents · ask for more', 'approve · reject · hide a listing'],
  ['Disputes', 'read both sides · message both', 'decide: deposits, fee waivers'],
  ['Help &amp; messages', 'reply · close · reopen', ''],
  ['Chat flags', 'mark reviewed · dismiss', 'block a sender'],
  ['Photo reports', 'dismiss a report · hide a photo', 'block an uploader'],
  ['Refunds', 'read · note', 'record a refund'],
  ['Prices &amp; promos', 'read', 'change a price · codes · offers'],
  ['Plans', 'read', 'plan contents · set a supplier’s plan'],
  ['Gifts &amp; comps', 'read', 'give or revoke a comp · founder seats'],
  ['Fraud, bans &amp; suspensions', 'read the case · dismiss a signal', 'suspend · ban · wipe'],
  ['Deletions', 'read the request', 'approve a deletion · remove an event'],
  ['Catalogue', 'categories · services · words', 'hide for everyone · combine · retire'],
  ['Insights', 'read every number', ''],
  ['Receiving accounts', 'read', 'add or change an account or a QR'],
  ['Team', 'read', 'add an admin · set areas and levels'],
];
const tog = (word, on) => `<span data-toggle role="switch" aria-checked="${on}" ${label(word)} style="display:grid;place-items:center;width:64px;min-height:44px;flex:none"><span class="sw2${on ? ' on' : ''}"></span></span>`;
/** The areas × Basic / Escalated grid. has(area) → '' | 'b' | 'e'. */
const areaGrid = (has) => `<div><div class="rowf" style="gap:0"><span class="sp"></span><span class="lab" style="width:64px;text-align:center">Basic</span><span class="lab" style="width:64px;text-align:center">Escalated</span></div>${AREAS.map(([l, basic, esc]) => {
  const h = has(l);
  return `<div class="rowf" style="gap:0;border-top:1px solid var(--line);padding:4px 0"><div style="flex:1;min-width:0"><b>${l}</b><div class="q">${basic}${esc ? ` · escalated: ${esc}` : ''}</div></div>${tog(`${l} · Basic`, h !== '')}${esc ? tog(`${l} · Escalated`, h === 'e') : `<span class="q" style="width:64px;text-align:center">—</span>`}</div>`;
}).join('')}</div>`;
const MEMBERS = [
  ['leo', 'Leo Cruz', 'leo@example.com', 'Admin', { Payments: 'e', Refunds: 'e', 'Help &amp; messages': 'b' }, 'Escalated: Payments · Refunds. Basic: Help &amp; messages'],
  ['jo', 'Jo Bautista', 'jo@example.com', 'Admin', { Verification: 'b', Catalogue: 'b' }, 'Basic: Verification · Catalogue'],
  ['mara', 'Mara Ocampo', 'mara@example.com', 'Team member', { 'Help &amp; messages': 'b', 'Chat flags': 'b' }, 'Basic: Help &amp; messages · Chat flags'],
];
const memberRow = ([k, n, mail, role, , sum]) => K.item(a(row({ t: n, s: `${mail} · ${role}<br><span id="${P}sum-${k}">${sum}</span>`, chev: true }), open('m-' + k)));
const memberSheet = ([k, n, mail, role, scopes]) => sheet('m-' + k, n,
  `<div class="q">${mail} · ${role}</div>${areaGrid((l) => scopes[l] || '')}${K.input({ id: `${P}why-${k}`, label: 'Why (recorded in the Admin log)', placeholder: 'Say why (optional)' })}${note('Taking a level away is immediate. Giving Escalated waits for a second admin, or for the owner’s typed word and 24 hours.')}`,
  `${main('Save their areas', 'check', K.toast(`Saved. ${n}’s areas are written to the Admin log.`, { then: 'close' }))}<div class="rowf">${a(btn('Take all away', { icon: 'shield-off' }), 'style="flex:1"', K.set(`${P}sum-${k}`, 'No areas yet: can open the admin and do nothing'), K.toast(`Every area was taken from ${n}`, { then: 'close' }))}${a(btn('Their actions', { icon: 'list' }), 'style="flex:1"', open('log'))}</div>`);

const team = rise('team', 'Team', 'Who can open the admin, and what each person may do',
  `${note('Each area has two levels. Basic is answering and simple steps that give nothing and can be undone. Escalated gives something or takes it away: money, refunds, gifts, prices, bans, deletions, plan changes.')}
<div class="rowf">${sec('Can open the admin')}<span class="sp"></span><span class="q">${K.count(P + 'team-list')} people</span></div>
${K.list(P + 'team-list', [
    K.item(row({ t: 'You', s: 'Owner: every area, Basic and Escalated · can’t be changed', e: st('Owner', 'ok') })),
    ...MEMBERS.map(memberRow),
  ])}
${K.tpl(P + 'team-tpl', K.item(row({ t: '{{v}}', s: 'Waiting for a second admin to approve · no areas until then', e: st('Waiting', 'warn') })))}
${note('Nobody edits their own areas. Nothing here can narrow the owner.')}`,
  { footer: main('Add an admin', 'user-plus', open('team-add')) });

const teamAdd = sheet('team-add', 'Add an admin',
  `${note('Name, email, then what they may do. They need a Setnayan account already. Making someone an admin waits for a second admin.')}
${K.input({ id: P + 'add-name', label: 'Their name', placeholder: 'Ana Reyes' })}
${K.input({ id: P + 'add-mail', label: 'Their account email', placeholder: 'name@example.com', type: 'email', required: true })}
${areaGrid(() => '')}
${K.area({ id: P + 'add-why', label: 'Why (recorded in the Admin log)', placeholder: 'Ana runs support on weekends.', required: true, rows: 2 })}`,
  main('Add them', 'user-plus', K.submit(), K.add(P + 'team-list', P + 'add-mail', P + 'team-tpl'), 'data-at="end"', K.toast('Sent. A second admin approves it before they can open the admin.', { then: 'close' })));

// ───────── Admin log ─────────
const log = rise('log', 'Admin log', 'Every confirm in the admin writes one row here',
  `${K.search(P + 'log-list', 'Search by person, area, action or reason')}
<div class="q">${K.count(P + 'log-list')} actions · newest first</div>
${K.list(P + 'log-list', LOG.map(logRow), { emptyWord: 'Nothing matches these filters.' })}
${note('Each row keeps the person and the reason. Rows are never edited. An older row with no area says “No area”.')}`);

// ───────── Switches & delivery ─────────
const SW = P + 'sw';
const swSwitches = col(
  note('Every switch here changes Setnayan for everyone. Each flip is written to the Admin log.'),
  sec('Couples'),
  `<div class="card pad col-g"><div><b>Setnayan AI paywall</b><div class="q">On: the ranked match and deadlines need a per-event unlock. Off: free for every event.</div></div>${K.select({ id: P + 'paywall', options: ['Use the default (it says Off)', 'On: require a purchase to unlock', 'Off: free for everyone'] })}</div>`,
  rows(a(K.sw({ label: 'Referral program', sub: `Couples see their invite link · reward ${K.price()} is set in Money`, on: true }), hint('Saved · reaches every couple, on their Home')),
    `<div class="frow"><div class="l">Sample event<small>The sample event anyone can open to try Setnayan</small></div>${K.select({ id: P + 'sample', options: ['Default', 'On', 'Off'] })}</div>`,
    a(row({ t: 'Open the sample', s: 'The sample event, as a visitor sees it', chev: true }), hint('This would open the sample event in a new tab'))),
  sec('Suppliers · read here, never guessed'),
  rows(row({ t: 'Booking fee unlocks the event', s: 'No control writes this yet', e: '<b>Off</b>' }),
    row({ t: 'Spotlight on the homepage', s: 'No control writes this yet', e: '<b>Off</b>' }),
    row({ t: 'Demand radar supplier feed', s: 'Couldn’t read what is saved', e: rf() }),
    row({ t: 'Demand radar min-N floor', s: 'No editor anywhere', e: `<b>${smp('5')}</b>` })),
  sec('Admins'),
  rows(a(K.sw({ label: 'Demo mode', sub: 'Demo suppliers show their pricing, and Overview, Growth, Intelligence and Visits show demo data · you, in this session' }), hint('Saved · written to the Admin log')),
    a(row({ t: 'View the supplier marketplace', s: 'The marketplace as a visitor sees it now', chev: true }), hint('This would open the marketplace in a new tab')),
    a(row({ t: 'Manage demo suppliers', s: 'Public, never bookable: a real event can never book, pay or message a demo shop', chev: true }), K.go('adm:People')),
    row({ t: 'Morning digest', s: 'Its switch sits beside the last send: pick “Email delivery” above' })),
  sec('Set outside the app · read-only here'),
  rows(row({ t: 'Package credit', s: 'Changing it needs a new build', e: '<b>Off</b>' }),
    row({ t: 'Live stream channel pool', s: 'Changing it needs a new build', e: '<b>On</b>' }),
    row({ t: 'AI paywall default', s: 'Used when the paywall says “Use the default”', e: '<b>Off</b>' })),
);

const MAIL = [
  ['Your invite to Carmina &amp; Paolo’s wedding', 'a•••@example.com', 'invite', '2 hours ago', 'Delivered', 'ok', 'delivered'],
  ['Payment received for your order', 'c•••@example.com', 'receipt', '3 hours ago', 'Delivered', 'ok', 'delivered'],
  ['A client asked about Dec 12', 'l•••@example.com', 'inquiry', 'yesterday', 'Delivered', 'ok', 'delivered'],
  ['Three guests have not replied', 'p•••@example.com', 'reminder', 'yesterday', 'Sent · not confirmed', 'q', 'unconfirmed'],
  ['Your invite to Carmina &amp; Paolo’s wedding', 'n•••@example.com', 'invite', '2 days ago', 'Did not arrive', 'bad', 'missed'],
  ['Your business permit ends soon', 'l•••@example.com', 'reminder', '3 days ago', 'Delivered', 'ok', 'delivered'],
];
const swEmail = col(
  sec('Email sending'),
  `<div class="card pad">${kv('Key source', 'Saved here')}${kv('From address', 'hello@example.com')}${kv('Last tested', `<span id="${P}mail-at">Dec 5, 3:02 PM</span>`)}</div>`,
  `<div class="rowf">${a(btn('Send a test email', { icon: 'send' }), K.set(P + 'mail-at', 'Just now'), hint('A test email was sent to you'))}${a(btn('Replace the key', { icon: 'key-round' }), open('secret'))}</div>`,
  sec('Email delivery · last 7 days'),
  nums([[K.count(P + 'mail', 'delivered'), 'Delivered'], [K.count(P + 'mail', 'missed'), 'Did not arrive'], [K.count(P + 'mail', 'unconfirmed'), 'Sent · not confirmed'], [smp('0'), 'Waiting'], [smp('0'), 'No answer'], [K.count(P + 'mail'), 'Total']]),
  note('“Delivered” means the mail service handed it to the person’s mail server. It does not mean they opened it.'),
  K.search(P + 'mail', 'Search the emails sent'),
  K.list(P + 'mail', MAIL.map(([sub, to, kind, when, word, tone, s]) => K.item(row({ t: sub, s: `${to} · ${kind} · ${when}`, e: st(word, tone) }), { s })), { emptyWord: 'No emails match.' }),
  sec('Morning digest'),
  rows(a(K.sw({ label: 'Morning digest', sub: 'An 8 AM email of what is waiting, only when something is · last sent today, 8:00 AM', on: true }), hint('Saved · reaches every admin who gets the digest'))),
  sec('This device'),
  rows(a(K.sw({ label: 'Alerts on this phone', sub: 'The admin can reach your phone when something waits' }), hint('Saved for this phone'))),
  `<div class="rowf">${sec('The bell')}<span class="sp"></span><span class="q">${K.count(P + 'bell')} unread</span></div>`,
  K.list(P + 'bell', [
    K.item(`<div class="row"><div class="t"><b>A payment is waiting to be confirmed</b><span>Payments · 20 minutes ago</span></div>${a(ib('check', 'fill'), K.remove('Marked read'), label('Mark read'))}</div>`),
    K.item(`<div class="row"><div class="t"><b>A help message has no reply</b><span>Help &amp; messages · 2 hours ago</span></div>${a(ib('check', 'fill'), K.remove('Marked read'), label('Mark read'))}</div>`),
    K.item(`<div class="row"><div class="t"><b>A shop sent its papers</b><span>Verification · yesterday</span></div>${a(ib('check', 'fill'), K.remove('Marked read'), label('Mark read'))}</div>`),
  ], { emptyWord: 'No unread notifications. Dispute flags, help messages and other team alerts land here.' }),
);

const swLive = col(
  note('One channel per event, then returned. A strike on a channel hits every couple on it, so each event streams on a channel of its own.'),
  sec('Before any of this can work'),
  rows(row({ t: 'Google sign-in client', s: 'Its secret is saved under Business, keys &amp; privacy', e: st('Set', 'ok') })),
  `<div class="rowf">${sec('Channels in the pool')}<span class="sp"></span><span class="q">${K.count(P + 'chan')} channels</span></div>`,
  K.list(P + 'chan', [
    K.item(`<div class="row"><div class="t"><b>Channel A</b><span id="${P}ch-a">Held by ${E} · since today, 2:10 PM</span></div>${a(btn('Return', { icon: 'undo-2' }), K.set(P + 'ch-a', 'Ready · returned to the pool just now'), hint('Channel returned to the pool'))}</div>`),
    K.item(a(row({ t: 'Channel B', s: 'Ready · verified · 1 stream at a time', e: st('Ready', 'ok'), chev: true }), open('channel'))),
    K.item(`<div class="row"><div class="t"><b>Channel C</b><span id="${P}ch-c">Maintenance · not handed to events</span></div>${a(btn('Make ready', { icon: 'check' }), K.set(P + 'ch-c', 'Ready'), hint('Channel C is ready'))}</div>`),
  ]),
  a(btn('Connect a channel', { icon: 'plus' }), hint('This would open Google to connect a YouTube channel')),
  note('Connecting a channel does not make live streaming ready by itself: the channel must be allowed to stream first, which takes a 24-hour wait at YouTube.'),
);

const MOODS = ['Built-in', 'Warm', 'Garden', 'Night'];
const swColours = col(
  note('How colour is used: each colour has one job. Pick a mood to start, then change a job.'),
  sec('Try a mood'),
  `<div class="col-g" style="gap:8px">${MOODS.map((m) => a(`<div class="opt"><span style="flex:1">${m}</span>${ic('chevron-right', 16)}</div>`, K.set(P + 'mood', `${m} · applied to the preview`), hint(`${m} applied to the preview. Nothing is saved yet.`))).join('')}</div>`,
  sec('The jobs'),
  rows(...[['Page', 'The ground every page sits on'], ['Fill', 'Cards and rows'], ['Colour', 'The one main button and what is on'], ['On', 'Words that sit on the colour']].map(([t, s]) => row({ t, s, lead: `<span class="ph" style="width:32px;height:32px;flex:none"></span>`, e: st('Readable', 'ok') }))),
  rows(`<div class="frow"><div class="l">Corners<small>Corner radius</small></div>${K.select({ id: P + 'corner', options: ['Soft', 'Softer', 'Square'] })}</div>`,
    K.sw({ label: 'Lift', sub: 'A soft shadow under cards', on: true })),
  sec('Live preview · a couple’s Home'),
  `<div class="card pad col-g"><div class="q" id="${P}mood">Built-in · repaints as you change</div>${chart('The couple’s Home, painted with these colours', 132)}</div>`,
  `<div class="rowf">${a(btn('Save the colours', { icon: 'check', rank: 'main' }), 'style="flex:1"', hint('Saved · every signed-in page repaints on its next visit'))}${a(btn('Built-in colours', { icon: 'rotate-ccw' }), K.set(P + 'mood', 'Built-in · repaints as you change'), hint('Back to the built-in colours'))}</div>`,
);

const SWV = ['Switches · Demo mode', 'Email delivery', 'Live stream channels', 'Colours'];
const switches = rise('switches', 'Switches &amp; delivery', 'Everything you switch on or off, and how mail goes out',
  `<div class="rowf">${K.select({ id: P + 'sw-view', options: SWV, views: SW })}</div>
${[swSwitches, swEmail, swLive, swColours].map((h, i) => K.view(SW, SWV[i], h, i === 0)).join('')}`);

const channel = sheet('channel', 'Channel B',
  `${facts([['Status', `<span id="${P}ch-b">Ready</span>`], ['Held by', 'No event'], ['Verified', 'Yes']])}
${K.input({ id: P + 'ch-nick', label: 'Nickname', value: 'Channel B' })}
${K.input({ id: P + 'ch-cap', label: 'Max concurrent streams', value: '1', type: 'number' })}
${rows(K.sw({ label: 'Verified', sub: 'Tick only after YouTube allows this channel to stream', on: true }),
    a(K.sw({ label: 'Maintenance', sub: 'Not handed to events while this is on' }), K.set(P + 'ch-b', 'Changed · save to keep it')))}
${a(btn('Disconnect this channel', { icon: 'unplug' }), open('disconnect'))}`,
  main('Save the channel', 'check', K.toast('Saved', { then: 'close' })));
const disconnect = sheet('disconnect', 'Disconnect Channel B?',
  lines(['The channel leaves the pool', 'Its sign-in to YouTube is forgotten'], ['Streams already saved on YouTube stay there', 'It cannot be undone here: connect the channel again to bring it back'], 'Events that have not been handed a channel yet'),
  main('Disconnect', 'unplug', K.toast('Channel disconnected', { then: 'close' })));

// ───────── Business, keys & privacy ─────────
const BZ = P + 'bz';
const bzBusiness = col(
  sec('Business identity'),
  card(K.input({ id: P + 'bz-name', label: 'Business name', value: 'Setnayan' }),
    K.input({ id: P + 'bz-tin', label: 'TIN', placeholder: 'Typed here, then shown as dots' , type: 'password' }),
    K.input({ id: P + 'bz-addr', label: 'Business address', value: 'Quezon City' }),
    K.input({ id: P + 'bz-mail', label: 'Business email', value: 'hello@example.com', type: 'email' }),
    K.input({ id: P + 'bz-vat', label: 'Default VAT rate (%)', placeholder: 'Read from the saved setting', type: 'number' }),
    K.input({ id: P + 'bz-speed', label: 'Average driving speed (km/h)', placeholder: 'Used to estimate travel between venues', type: 'number' }),
    a(btn('Save business identity', { icon: 'check', rank: 'main' }), hint('Business identity saved'))),
  sec('Default brand icon'),
  `<div class="card pad col-g"><div class="rowf"><span class="ph" style="width:16px;height:16px;flex:none"></span><span class="q" style="flex:1">Tab · small</span><span class="ph" style="width:48px;height:48px;flex:none"></span><span class="q">Logo · large</span></div>${a(btn('Reset to default', { icon: 'rotate-ccw' }), hint('Back to the default Setnayan mark'))}</div>`,
  sec('System health'),
  rows(`<div class="row"><div class="t"><b>Error tracker test</b><span id="${P}smoke">Not run today</span></div>${a(btn('Run the test', { icon: 'activity' }), K.set(P + 'smoke', 'Sent just now · look for it in the error tracker'), hint('A test error was sent'))}</div>`),
  sec('Compliance · the privacy law'),
  `<div class="lab">Live scale (from the database)</div>`,
  facts([['Users', smp('1,284')], ['Suppliers', smp('298')], ['Guests', smp('40,912')], ['Events', smp('431')], ['Face vectors (active)', rf()]]),
  card(K.input({ id: P + 'cp-legal', label: 'Legal name', value: 'Setnayan' }),
    K.input({ id: P + 'cp-dti', label: 'DTI Business Name no.', placeholder: 'Not set' }),
    K.input({ id: P + 'cp-npc', label: 'NPC registration no.', placeholder: 'Not set' }),
    K.input({ id: P + 'cp-dpo', label: 'DPO name', placeholder: 'The data protection officer' }),
    K.input({ id: P + 'cp-dpom', label: 'DPO email', value: 'privacy@example.com', type: 'email' }),
    K.input({ id: P + 'cp-head', label: 'Headcount', placeholder: 'People in the business', type: 'number' }),
    K.input({ id: P + 'cp-breach', label: 'Breach response team', placeholder: 'Who answers a breach' }),
    a(btn('Save compliance facts', { icon: 'check' }), hint('Compliance facts saved · the data sheet reads them'))),
  `<div class="rowf">${sec('Sub-processors')}<span class="sp"></span><span class="q">${K.count(P + 'subs')} listed</span></div>`,
  K.list(P + 'subs', [
    K.item(row({ t: 'Database host', s: 'Stores the app’s data · Singapore', e: a(ib('trash-2'), K.remove('Row removed'), label('Remove this row')) })),
    K.item(row({ t: 'File storage', s: 'Stores photos and files · Asia Pacific', e: a(ib('trash-2'), K.remove('Row removed'), label('Remove this row')) })),
    K.item(row({ t: 'Email service', s: 'Sends email · United States', e: a(ib('trash-2'), K.remove('Row removed'), label('Remove this row')) })),
  ], { emptyWord: 'No sub-processors yet.' }),
  K.tpl(P + 'subs-tpl', K.item(row({ t: '{{v}}', s: 'Role and jurisdiction not set yet', e: a(ib('trash-2'), K.remove('Row removed'), label('Remove this row')) }))),
  `<div class="rowf" style="align-items:flex-end">${a(K.input({ id: P + 'subs-in', label: 'Name', placeholder: 'A service that handles personal data', enter: P + 'subs-add' }), 'style="flex:1;min-width:0"')}${a(btn('Add row', { icon: 'plus' }), `id="${P}subs-add"`, 'style="height:52px"', K.add(P + 'subs', P + 'subs-in', P + 'subs-tpl'), 'data-at="end"')}</div>`,
  sec('Elsewhere'),
  rows(a(row({ t: 'Onboarding', s: 'Background music and per-flow knobs, by onboarding type', chev: true }), K.go('adm:Catalogue'))),
);

const ACCTS = [
  ['gcash', 'GCash', 'E-wallet · account ending 4821 · QR added', true],
  ['bdo', 'BDO', 'Bank · account ending 0937 · QR added', true],
];
const bzAccounts = col(
  note('The receiving accounts and QR codes couples see on order pages. It decides where all money lands, so it is owner only.'),
  `<div class="rowf">${sec('Receiving accounts')}<span class="sp"></span><span class="q">${K.count(P + 'accts')} accounts</span></div>`,
  K.list(P + 'accts', ACCTS.map(([k, t, s]) => K.item(a(row({ t, s: `<span id="${P}acct-${k}">${s}</span>`, lead: `<span class="ph" style="width:44px;height:44px;flex:none"></span>`, e: st('Shown', 'ok'), chev: true }), open('acct')))),
    { emptyWord: 'No receiving account. Couples cannot pay until one is added.' }),
  K.tpl(P + 'accts-tpl', K.item(row({ t: '{{v}}', s: 'No number and no QR yet · hidden from payers until both are added', lead: `<span class="ph" style="width:44px;height:44px;flex:none"></span>`, e: st('Hidden', 'warn') }))),
  `<div class="card pad col-g"><b class="h3">Add an account</b>${K.input({ id: P + 'acct-in', label: 'Name customers see', placeholder: 'The bank or wallet', required: false, enter: P + 'acct-add' })}${a(btn('Add the account', { icon: 'plus' }), `id="${P}acct-add"`, K.add(P + 'accts', P + 'acct-in', P + 'accts-tpl'), 'data-at="end"', hint('Added, hidden. Open it to add its number and QR.'))}</div>`,
  sec('One QR: GCash for small payments'),
  `<div class="card pad col-g">${rows(K.sw({ label: 'One QR: GCash for small payments', sub: 'Small payments go to GCash; larger ones to the bank', on: true }))}${K.input({ id: P + 'gc-max', label: 'GCash below (₱)', placeholder: 'amount in pesos', type: 'number' })}${K.input({ id: P + 'gc-month', label: 'GCash allowance per month (₱)', placeholder: 'amount in pesos', type: 'number' })}${K.input({ id: P + 'pay-max', label: 'Most in one payment (₱)', placeholder: 'amount in pesos', type: 'number' })}${a(btn('Save the limits', { icon: 'check' }), hint('Limits saved · written to the Admin log'))}</div>`,
  note('The limits are read from what is saved; none is typed into this drawing.'),
  sec('Older payment methods'),
  `<div class="card pad"><b class="h3">No historical rows</b><div class="q">Methods from before the receiving accounts would be listed here.</div></div>`,
);

const SECRETS = [
  ['Database', 'db', 'Database service key', 'Set outside the app · every 90 days', 'Overdue', 'bad', 'attn'],
  ['Storage', 'r2', 'Storage access key pair', 'Set outside the app · every 90 days', 'Due soon', 'warn', 'soon'],
  ['Email', 'mail', 'Email sending key', 'Saved in the app · every 90 days', 'OK', 'ok', 'ok'],
  ['AI services', 'mod', 'Moderation key', 'Saved in the app · every 90 days', 'OK', 'ok', 'ok'],
  ['Social and Google', 'meta', 'Page access token (Facebook and Instagram)', 'Saved in the app · every 60 days', 'Overdue', 'bad', 'attn'],
  ['Social and Google', 'yt', 'YouTube sign-in secret', 'Saved in the app · every 180 days', 'OK', 'ok', 'ok'],
  ['Payments', 'maya', 'Maya checkout key pair', 'Saved in the app · every 180 days', 'Never recorded', 'bad', 'attn'],
  ['Setnayan-internal', 'cron', 'Job trigger secret', 'Set outside the app · every 90 days', 'Due soon', 'warn', 'soon'],
];
const secretRow = ([grp, k, n, where, word, tone, s]) => K.item(
  `<div style="display:flex;flex-direction:column;gap:8px;padding:12px 14px"><div class="rowf" style="align-items:flex-start"><div style="flex:1;min-width:0"><b>${n}</b><div class="q">${grp} · ${where}</div></div><span class="st ${tone}" id="${P}sec-${k}">${word}</span></div><div class="rowf"><span class="q" style="flex:1;min-width:0">${dots}</span>${a(btn('Replace', { icon: 'key-round' }), open('secret'))}${a(btn('Mark rotated', { icon: 'check' }), K.set(`${P}sec-${k}`, 'OK', 'ok', 'ok'), hint('Rotation recorded · the clock is reset'))}</div></div>`, { s });
const bzSecrets = col(
  note('Write-only. You can set a new value here, but nothing on this page can ever show the current one. If a value is lost, make a new one at its provider.'),
  nums([[K.count(P + 'secrets', 'attn'), 'need attention'], [K.count(P + 'secrets', 'soon'), 'coming up'], [K.count(P + 'secrets', 'ok'), 'inside their window']]),
  sec('Apply pending changes'),
  `<div class="rowf">${a(btn('Redeploy production', { icon: 'rocket' }), open('redeploy'))}${a(btn('Re-encrypt sweep', { icon: 'refresh-cw' }), hint('Sweep done: nothing depends on the previous encryption key'))}</div>`,
  note('A key set outside the app only reaches the running app on the next build. A key saved in the app works on the very next request.'),
  sec('Every key Setnayan holds'),
  K.search(P + 'secrets', 'Search keys'),
  K.list(P + 'secrets', SECRETS.map(secretRow), { emptyWord: 'No key matches.' }),
);

const keyLine = (name, state = 'A value is set') => `<div class="rowf"><div style="flex:1;min-width:0"><b>${name}</b><div class="q">${state === 'Not set' ? 'Not set' : dots}</div></div>${a(btn(state === 'Not set' ? 'Set' : 'Replace', { icon: 'key-round' }), open('secret'))}</div>`;
const intCard = (title, sub, badge, tone, ...body) => `<div class="card pad col-g"><div class="rowf" style="align-items:flex-start"><div style="flex:1;min-width:0"><b class="h3">${title}</b><div class="q">${sub}</div></div>${st(badge, tone)}</div>${body.join('')}</div>`;
const bzIntegrations = col(
  note('Turn integrations on without a new build. Keys are stored encrypted and never shown back.'),
  intCard('Email sending', 'Every notification email, receipt and reminder', 'Active', 'ok',
    `<div>${kv('Key source', 'Saved here')}${kv('From address', 'hello@example.com')}${kv('Last tested', 'Dec 5, 3:02 PM')}</div>`, keyLine('API key'),
    `<div class="rowf">${a(btn('Send a test email', { icon: 'send' }), hint('A test email was sent to you'))}${a(btn('Clear saved key', { icon: 'x' }), open('clear-key'))}</div>`),
  intCard('Content moderation', 'Screens Articles and other editorial text', 'Active', 'ok', keyLine('API key')),
  intCard('YouTube · live stream', 'The Google sign-in client the channel pool uses', 'Secret set', 'ok', keyLine('Client secret'),
    `<div>${kv('Client ID', 'Saved')}${kv('Return address', 'setnayan.com/api/oauth/youtube/callback')}</div>`),
  intCard('Google Drive · Papic and photo delivery', 'One shared Google sign-in client', 'Secret set', 'ok', keyLine('Client secret'), keyLine('Picker key (public: sent to the browser)')),
  intCard('Facebook and Instagram · auto-publish', 'The live posting path: a wrong token stops posting', 'Secret set', 'ok', keyLine('Page access token'),
    `<div>${kv('Facebook Page', 'Saved')}${kv('Instagram account', 'Not set')}</div>`),
  intCard('Maya · automated checkout', 'Real money path: set with care', 'No keys', 'warn',
    rows(a(K.sw({ label: 'Payers see Maya', sub: 'Stays off until both keys are set' }), hint('Both keys must be set first. Nothing changed for payers.'))),
    keyLine('Public API key', 'Not set'), keyLine('Secret API key', 'Not set'),
    note('Both keys are encrypted and never shown back. A payment is approved only by asking Maya, never by a message alone.')),
  intCard('Cards kept for supplier plans', 'The card never reaches our server', 'No keys', 'warn',
    rows(a(K.sw({ label: 'Suppliers can keep a card for their plan', sub: 'Stays off until both keys are set' }), hint('Both keys must be set first. Nothing changed for suppliers.'))),
    keyLine('Public key', 'Not set'), keyLine('Secret key', 'Not set')),
  intCard('Known-image matching', 'Read-only', 'Not enrolled', 'warn',
    `<div>${kv('Provider', 'None')}${kv('Recording hook', 'On')}${kv('Recorded, not checked', smp('1,204'))}${kv('Cleared by a provider', smp('0'))}</div>`,
    note('No known-image matching runs on any upload yet. Enrolling with a provider and signing its agreement are owner acts, not code.')),
  intCard('Set at build time', 'Read-only here: they change only with a new build', 'Read-only', 'q',
    `<div>${['Media public host', 'Phone alert key pair', 'Encryption key', 'Database service key', 'Storage key pair'].map((n) => kv(n, 'Set')).join('')}</div>`),
);

const ctlRow = (k, n, s, word, tone) => K.item(
  `<div style="display:flex;flex-direction:column;gap:8px;padding:12px 14px"><div class="rowf" style="align-items:flex-start"><div style="flex:1;min-width:0"><b>${n}</b><div class="q">${s}</div></div><span class="st ${tone}" id="${P}ctl-${k}">${word}</span></div><div class="rowf">${a(btn('Block', { icon: 'ban' }), K.set(`${P}ctl-${k}`, 'Blocked', 'bad'), hint('Blocked · written to the Admin log'))}${a(btn('Retire', { icon: 'archive' }), K.set(`${P}ctl-${k}`, 'Retired', 'q'), hint('Retired · written to the Admin log'))}</div></div>`);
const todo = (t, s) => K.item(a(row({ t, s, lead: `<span style="display:grid;place-items:center;width:24px;height:24px;border-radius:999px;border:1px solid var(--line);flex:none">${ic('check', 14)}</span>` }), K.check()), { s: 'open' });
const bzPrivacy = col(
  `<div class="card pad col-g"><div class="rowf"><b class="h3" style="flex:1;min-width:0">Filing</b>${st('Not filed', 'bad')}</div><div class="q">Counsel is a required gate. Nothing here files anything by itself.</div></div>`,
  `<div class="rowf">${sec('Blockers · resolve before filing')}<span class="sp"></span><span class="q">${K.count(P + 'block', 'open')} open</span></div>`,
  K.list(P + 'block', [todo('Name the data protection officer', 'Business &amp; compliance · DPO name is empty'), todo('Counsel reviews the privacy notice', 'Waiting on counsel'), todo('Register with the privacy commission', 'Needs the two rows above')]),
  note('Tap a blocker to tick it off.'),
  sec('Controls'),
  K.list(P + 'ctl', [ctlRow('face', 'Face matching for guest photos', 'Declared · consent asked first', 'Active', 'ok'), ctlRow('rsvp', 'Sensitive RSVP fields', 'Declared · meal and health notes', 'Active', 'ok'), ctlRow('ads', 'Marketing email', 'Declared · opt-in only', 'Off', 'q')]),
  sec('Coverage and drift'),
  rows(row({ t: 'Live but not declared', s: 'A feature that handles personal data with no declared control', e: smp('1') }),
    row({ t: 'Declared, but no live control', s: 'A declared control with nothing running behind it', e: smp('0') }),
    row({ t: 'Candidate flows to review', s: 'Not yet listed', e: rf() })),
  sec('Deletions: did they actually run?'),
  rows(row({ t: 'Deleted accounts are wiped after 30 days', s: 'A promise on our privacy notice', e: st('Ran and finished', 'ok') }),
    row({ t: 'Full-size photos are reduced when their plan’s time ends', s: 'A promise on our privacy notice', e: st('No run yet') }),
    row({ t: 'Old sign-in codes are cleared', s: 'Runs on its own', e: st('Outcome unknown', 'warn') })),
  `<div class="rowf">${sec('Filing checklist')}<span class="sp"></span><span class="q">${K.count(P + 'npc', 'done')} done</span></div>`,
  K.list(P + 'npc', [todo('Privacy impact assessment adopted', 'Evidence: add its reference'), todo('Breach response plan adopted', 'Evidence: add its reference'), todo('Processor agreements signed', 'Evidence: add its reference')]),
  sec('Submission documents · drafts, internal only'),
  rows(...['Privacy manual', 'Privacy impact assessment', 'Breach management policy'].map((t) => a(row({ t, s: 'Draft · PDF', chev: true }), hint('This would download the draft PDF')))),
);

const bzSheet = col(
  note('The data to file, not the filing. Not a substitute for legal review.'),
  sec('B.1 · Personal Information Controller'),
  facts([['Legal name', 'Setnayan'], ['Registered office', 'Quezon City'], ['Registration no.', 'Not set']]),
  sec('B.2 · Data Protection Officer'),
  `<div class="card pad col-g"><b class="h3">Couldn’t read the stored compliance facts</b><div class="q">Not the same as none: the officer’s details are saved under Business &amp; compliance.</div>${a(btn('Try again', { icon: 'rotate-cw' }), hint('Reading the compliance facts again'))}</div>`,
  sec('B.3 · Scale of processing'),
  facts([['Users', smp('1,284')], ['Suppliers', smp('298')], ['Guests', smp('40,912')], ['Events', smp('431')]]),
  sec('Categories of data subjects'),
  rows(row({ t: 'Hosts and co-hosts', s: 'Name, email, event details' }), row({ t: 'Guests', s: 'Name, reply, seat, meal notes, photos' }), row({ t: 'Suppliers and their teams', s: 'Name, email, business papers' })),
  sec('Breach response'),
  facts([['Response team', 'Not set'], ['Contacts', 'Not set']]),
  sec('B.8 · Sub-processors and cross-border transfers'),
  rows(row({ t: 'Database host', s: 'Singapore' }), row({ t: 'File storage', s: 'Asia Pacific' }), row({ t: 'Email service', s: 'United States' })),
  sec('B.4 / B.5 · Processing declarations'),
  rows(row({ t: 'Sensitive RSVP fields', e: '<b>Yes</b>' }), row({ t: 'Automated decisions', e: '<b>No</b>' }), row({ t: 'Staff data-access controls', e: '<b>Areas and levels</b>' })),
  a(btn('Copy the sheet', { icon: 'copy' }), hint('The data sheet was copied as text')),
);

const BZV = ['Business & compliance', 'Receiving accounts', 'Secrets', 'Integrations', 'Privacy & NPC filing', 'Data sheet'];
const business = rise('business', 'Business, keys &amp; privacy', 'The business, its keys and filings, and where money lands',
  `<div class="rowf">${K.select({ id: P + 'bz-view', options: BZV, views: BZ })}</div>
${[bzBusiness, bzAccounts, bzSecrets, bzIntegrations, bzPrivacy, bzSheet].map((h, i) => K.view(BZ, BZV[i], h, i === 0)).join('')}`);

const acct = sheet('acct', 'GCash',
  `${K.input({ id: P + 'ac-label', label: 'Name customers see', value: 'GCash' })}
<div class="rowf"><span class="lab" style="flex:1">Type of account</span>${K.select({ id: P + 'ac-kind', options: ['E-wallet', 'Bank', 'Other'] })}</div>
${K.input({ id: P + 'ac-name', label: 'Account name', value: 'Setnayan' })}
<div class="card pad col-g"><div class="rowf"><div style="flex:1;min-width:0"><b>Account number</b><div class="q">•••• ••• 4821</div></div>${a(btn('Replace', { icon: 'pencil' }), hint('This would ask for the new number, then show only its last four digits'))}</div><div class="rowf"><span class="ph" style="width:72px;height:72px;flex:none"></span><div style="flex:1;min-width:0"><b>QR code</b><div class="q">Read off the wallet’s own app</div></div>${a(btn('Replace', { icon: 'qr-code' }), hint('This would open your photos to pick the new QR'))}</div></div>
${rows(K.sw({ label: 'Shown to payers', sub: 'Couples see this account on order pages', on: true }))}`,
  main('Save the account', 'check', K.set(P + 'acct-gcash', 'E-wallet · account ending 4821 · QR added · saved just now'), K.toast('Saved · written to the Admin log', { then: 'close' })));

const secret = sheet('secret', 'Replace a key',
  `${note('The value you type is stored encrypted and shown as dots. The current value is never shown, here or anywhere.')}
${K.input({ id: P + 'sec-new', label: 'New value', placeholder: 'Paste the new value', type: 'password', required: true })}
${K.input({ id: P + 'sec-note', label: 'Note (optional: never paste the secret itself)', placeholder: 'Why it was replaced' })}`,
  main('Save the new value', 'key-round', K.submit(), K.toast('Saved. The old value is replaced and the rotation clock is reset.', { then: 'close' })));
const redeploy = sheet('redeploy', 'Redeploy production?',
  lines(['A production build starts and takes a few minutes', 'Every key set outside the app since the last build is applied'], ['Keys saved in the app need none of this', 'It cannot be stopped once it starts'], 'Every visitor gets the new build'),
  main('Redeploy', 'rocket', K.toast('Production build started', { then: 'close' })));
const clearKey = sheet('clear-key', 'Clear the saved email key?',
  lines(['The stored key is deleted'], ['If no other key is set outside the app, email stops: every receipt and reminder is skipped', 'The key cannot be read back: you would paste a new one'], 'Every email Setnayan sends'),
  main('Clear the key', 'x', K.toast('Key cleared · email now uses the key set outside the app, if there is one', { then: 'close' })));

// ───────── Help: team guides, with "What can I ask?" folded in ─────────
const ASK = P + 'ask';
const TOP = P + 'topic';
const TOPICS = [
  ['Setnayan HQ basics', [['Look up a user or a supplier', 'Type a name, an email, a shop or an order code in the ask box. Every action you take from the record writes a row in the Admin log.'],
    ['Read the Admin log', 'Photo › Admin log. Each row keeps the person, the area, the time and the reason. Use it to see who did what, and when.'],
    ['Delete or blacklist a user', 'Delete is the default: the account can be restored for 30 days. Blacklist only after the abuse is confirmed.']]],
  ['Two-admin approvals', [['What needs two admins', 'Giving something or taking it away at scale: an admin role, a receiving account, a price change, a large refund.'],
    ['Approve another admin’s request', 'Open the request on Work, read the reason and the proof, then Approve or Reject. Both names are kept in the Admin log.'],
    ['Routine or major', 'Routine can be undone by one admin within a business day. When in doubt, send it to a second admin.']]],
  ['Force-majeure escalations', [['Work the escalation queue', 'Each row shows the hosts, the date, the reason, the proof they uploaded and the suppliers it touches.'],
    ['The 7-day window', 'Suppliers have 7 days to agree terms with the hosts in chat. After that the case comes to an admin.'],
    ['Four ways to resolve', 'Refund, reschedule, substitute or partial. Both sides get an email with the outcome.']]],
];
const ASKS = [['“refunds”, “fees owed”, “prices”', 'That page'], ['“disputes”, “verify”, “payouts”', 'That list'], ['A shop’s name or its link name', 'The shop'],
  ['A person’s name or an email', 'The person'], ['A wedding’s name', 'The event'], ['An order code', 'The order'],
  ['“add a new service in the catalog”', 'One recommended action'], ['“create a new promo”', 'One recommended action'], ['“change a pricelist”', 'One recommended action']];
const guides = rise('guides', 'Team help', 'Answers for the team',
  `<div class="rowf" style="align-items:flex-end">${a(K.input({ id: P + 'q', label: 'Ask a question', placeholder: 'How do I confirm a payment?', enter: P + 'ask-go' }), 'style="flex:1;min-width:0"')}${a(ib('arrow-up', 'fill'), `id="${P}ask-go"`, 'style="width:52px;height:52px"', K.next(ASK, 2), label('Ask'))}</div>
${K.step(ASK, 1, col(
    note('Type a question, then press the arrow. This drawing answers one sample question: “How do I confirm a payment?”'),
    sec('Browse topics'),
    `<div class="card rows">${TOPICS.map(([t, arts], i) => fold(TOP, i + 2, t, `${arts.length} guides`, arts.map(([h, b]) => `<div><b>${h}</b><div class="q">${b}</div></div>`).join(''))).join('')}</div>`))}
${K.step(ASK, 2, col(
    `<div class="card pad col-g"><div class="lab">Team guide · sample answer to “How do I confirm a payment?”</div><b class="h2">Confirm a payment</b><div>Open the payment from Work or Money. Check the receipt photo against the order: the amount, the reference and the date. If all three match, press Confirm. If one does not, press Not received and say which.</div><div class="q">A help line never confirms a payment by itself: an admin checks the photo, then presses Confirm.</div><div class="rowf">${a(btn('Open Money', { icon: 'banknote', rank: 'main' }), K.go('adm:Money'))}${a(btn('Ask again', { icon: 'rotate-ccw' }), K.next(ASK, 1))}</div></div>`,
    sec('More team guides'),
    rows(row({ t: 'What needs two admins', s: 'Two-admin approvals' }), row({ t: 'Read the Admin log', s: 'Setnayan HQ basics' }))))}
${sec('What can I ask?')}
<div class="card pad"><div class="kv"><span class="lab">You type</span><span class="lab">You get</span></div>${ASKS.map(([k, v]) => kv(k, v)).join('')}</div>
${a(btn('Download the A4 page', { icon: 'download' }), hint('This would save “What you can ask the admin box” as one A4 page'))}
${sec('No answer yet')}
${note('What people asked that Help could not answer.')}
${rows(row({ t: '“how do I move my event to another date after booking”', s: `Account · asked ${smp('3')} times · no answer` }),
    row({ t: '“can two shops share one team member”', s: `Shop · asked ${smp('2')} times · only near answers` }),
    row({ t: '“where is my seat”', s: `Guest · asked ${smp('1')} time · closest match shown` }))}
${rows(a(row({ t: 'Messages', s: 'Help messages waiting for a reply, on Work', chev: true }), K.go('adm:Work')))}`);

// ───────── sheets opened from Insights ─────────
const fault = sheet('fault', 'Fault detail',
  `${facts([['Fault', 'Upload stopped'], ['Type', 'Blank Fallback'], ['Seen', 'Today, 8:14 AM'], ['Times', smp('2')]])}
${sec('File path')}<div class="card pad q">The Papic camera · the photo list</div>
${sec('Error')}<div class="card pad">The photo list came back empty, so the page drew its empty state.</div>
${sec('Payload snapshot')}<div class="card pad q">event: ${E} · photos: null · reason: undefined</div>
${note('Ignore archives it without calling it a real fix. Mark resolved moves it to the archive.')}`,
  `${main('Mark resolved', 'check', K.toast('Marked resolved · moved to the archive', { then: 'close' }))}${a(btn('Ignore', { icon: 'eye-off' }), K.toast('Ignored · archived without marking it a fix', { then: 'close' }))}`);

const funnel = sheet('funnel', SHOP,
  `<div class="q">Catering · Quezon City · Pro · Setnayan Verified</div>
${chart('Funnel: Supplier signup → Profile filled → First booking thread', 96)}
${rows(row({ t: 'Supplier signup', s: 'Their account was made', e: st('Done', 'ok') }), row({ t: 'Profile filled', s: 'Their shop page is complete', e: st('Done', 'ok') }), row({ t: 'First booking thread', s: `With ${E}`, e: st('Done', 'ok') }))}`,
  main('Open the shop', 'store', K.open('adm-shop')));

const move = sheet('move', 'Move shots to the right event',
  `${note('For photos taken on the wrong camera seat. Nothing moves until you check what would move.')}
${K.input({ id: P + 'mv-from', label: 'Seat the shots are on', placeholder: 'The seat’s code', required: true })}
${K.input({ id: P + 'mv-to', label: 'Seat to move them to', placeholder: 'The seat’s code', required: true })}
${K.area({ id: P + 'mv-why', label: 'Why', placeholder: 'Why these shots move', required: true, rows: 2 })}
${rows(K.sw({ label: 'A different person', sub: 'Only if the two seats are not linked to the same account' }))}
<div class="card pad"><div class="lab">What moves</div><div id="${P}mv-what" class="q">Not checked yet</div></div>
${a(btn('Check what would move', { icon: 'search' }), K.submit(), K.set(P + 'mv-what', 'Sample: 14 shots would move. Nothing has moved yet.'))}`,
  main('Move the shots', 'arrow-right-left', K.submit(), K.toast('Moved · written to the Admin log', { then: 'close' })));

export const panels = [
  photo, team, teamAdd, ...MEMBERS.map(memberSheet), log,
  switches, channel, disconnect,
  business, acct, secret, redeploy, clearKey,
  guides,
  ...CHARTS.map(chartSheet), fault, funnel, move,
];
