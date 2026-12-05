// The eight boards: index · visitor · guest · host · supplier · coordinator · admin · flows.
import { CSS } from './css.mjs';
import { MAP_CSS } from './map-css.mjs';
import { esc, frame, strip, section, fontCss } from './house-lib.mjs';
import { readSite, placeArea, KINDS, AREA_OF } from './site.mjs';
import * as F from './frames.mjs';

const site = readSite();
const placed = Object.fromEntries(Object.entries(AREA_OF).map(([k, a]) => [k, placeArea(site, a)]));
export const report = { placed, site };

const md = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>');
const k = (kind) => `<span class="k k-${kind}" title="${esc(KINDS[kind][1])}">${KINDS[kind][0]}</span>`;
const c = (u) => `<code>${esc(u)}</code>`;

function page(b) {
  const head = `<meta name="claude:viewport-fit-sides" content="cover"><title>${b.tabTitle}</title><style>${fontCss({ hub: b.hub })}${CSS}${MAP_CSS}</style>`;
  const body = `<div class="wrap">
${b.file === 'index.html' ? '' : '<a class="crumb" href="index.html">← Simplified site map · 6 Dec 2026</a>'}
<div class="bh"><h1>${b.title}</h1><span class="tag">${b.kind}</span><span class="tag draft">Drawing · not yet approved</span></div>
<p class="lede">${b.lede}</p>
<div class="r0"><div><b>Exists</b><span>${b.r0[0]}</span></div><div><b>Missing</b><span>${b.r0[1]}</span></div><div><b>Delta</b><span>${b.r0[2]}</span></div></div>
<input class="swi" type="radio" name="v" id="v-p" checked><input class="swi" type="radio" name="v" id="v-n"><input class="swi" type="radio" name="v" id="v-o">
<div class="sw" role="tablist"><label for="v-p">Target</label><label for="v-n">Today</label><label for="v-o">Notes</label></div>
<div class="view vp">${b.target}</div>
<div class="view vn">${b.today}</div>
<div class="view vo"><div class="notes">${b.notes}</div></div>
</div>`;
  return { file: b.file, html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">${head}</head><body>${body}</body></html>` };
}

// ───────── lists ─────────
const keptLi = (r) => `<li>${c(r.url)}${k(r.kind)}<span class="why">${md(r.reason)}${r.ifYes ? `<span class="if">${md(r.ifYes)}</span>` : ''}</span></li>`;
const fwdLi = (r) => `<li>${c(r.url)}${k(r.kind)}<span class="why">→ ${c(r.target)} · ${md(r.reason)}</span></li>`;
function groupBlock(g, admin) {
  const cnt = [g.kept.length ? `${g.kept.length} kept` : '', g.fwd.length ? `${g.fwd.length} forward here` : ''].filter(Boolean).join(' · ');
  return `<details class="grp" open><summary><h3>${g.title}</h3><span class="cnt">${cnt}</span></summary>${g.blurb ? `<p>${md(g.blurb)}</p>` : ''}
${g.kept.length ? `<ul class="ul">${g.kept.map(keptLi).join('')}</ul>` : ''}
${g.fwd.length ? `<div class="sub">Old addresses that forward here, one hop${admin ? ' (307 today, owner question D-R2)' : ''}</div><ul class="ul f">${g.fwd.map(fwdLi).join('')}</ul>` : ''}</details>`;
}
const usedKeys = (p) => {
  const used = new Set();
  for (const g of p.groups) { for (const r of g.kept) used.add(r.kind); for (const r of g.fwd) used.add(r.kind); }
  return `<ul class="keys">${Object.keys(KINDS).filter((x) => used.has(x)).map((x) => `<li>${k(x)}<span>${KINDS[x][1]}</span></li>`).join('')}</ul>`;
};
const redirectsFor = (area) => {
  const rows = site.redirects.filter((r) => r.area === area);
  if (!rows.length) return '';
  return section('Already forwarding, with no page file', 'These addresses are live forwards today. The audit marks each one OK, CHANGE or CHECK.',
    `<ul class="ul f">${rows.map((r) => `<li>${c(r.url)}${k('fwd')}<span class="why">→ ${c(r.target)} · ${md(r.verdict)} <span class="mono">(${md(r.where)})</span></span></li>`).join('')}</ul>`);
};
const laneTable = (area) => {
  const lanes = new Map();
  for (const r of site[area]) {
    const l = lanes.get(r.lane) || { all: 0, keep: 0, fwd: 0, merge: 0 };
    l.all++; l[r.verdict === 'KEEP' ? 'keep' : r.verdict === 'MERGE' ? 'merge' : 'fwd']++;
    lanes.set(r.lane, l);
  }
  const tot = placed[Object.keys(AREA_OF).find((x) => AREA_OF[x] === area)].counts;
  const tr = (n, l) => `<tr><td>${n}</td><td class="num">${l.all}</td><td class="num">${l.keep}</td><td class="num">${l.fwd}</td><td class="num">${l.merge}</td></tr>`;
  return `<div class="tw"><table class="map"><thead><tr><th>Lane in SITE.draft</th><th>URLs</th><th>Keep</th><th>Forward</th><th>Merge</th></tr></thead><tbody>${[...lanes].sort((a, b) => b[1].all - a[1].all).map(([n, l]) => tr(n, l)).join('')}${tr('All', tot)}</tbody></table></div>`;
};
const tally = (p) => {
  const n = (x) => p.kinds[x] || 0;
  return `<div class="tally"><span><b>${p.counts.all}</b> rows in SITE.draft</span><span><b>${p.counts.keep}</b> kept</span><span><b>${p.counts.fwd}</b> forward</span><span><b>${p.counts.merge}</b> merge</span><span>placed here: <b>${p.counts.all - p.unplaced.length}</b> of ${p.counts.all}</span></div>
<div class="tally"><span>As drawn: <b>${n('home')}</b> home or tab</span><span><b>${n('view')}</b> views</span><span><b>${n('sheet')}</b> sheets</span><span><b>${n('rise')}</b> full tools</span><span><b>${n('page') + n('link') + n('step') + n('print')}</b> pages, links, steps, prints</span><span><b>${n('inner') + n('held')}</b> inside or held</span></div>`;
};
const fr = (fam, title, inner, o = {}) => frame({ size: o.size || 'p390', fam, dark: o.dark, title, note: o.note, h: o.h || (o.size ? undefined : 700) }, inner);
const ul = (...li) => `<ul>${li.map((x) => `<li>${x}</li>`).join('')}</ul>`;
const COMMON_NOTE = 'Where a tab is named for a row, it follows the shipped menu when the menu claims that page. Elsewhere the tab is this drawing\'s proposal, to confirm per row, as § 8.3 says of its own estimate.';

function personBoard(o) {
  const p = placed[o.key];
  const admin = o.key === 'admin';
  const target = `${section('The one home', o.homeLine, o.frames)}
${section('What lives where', `Every row of SITE.draft § ${AREA_OF[o.key]} is listed once, under the home it belongs to. The reason beside each row is the audit's own.`, `${tally(p)}${usedKeys(p)}${p.groups.map((g) => groupBlock(g, admin)).join('')}`)}
${redirectsFor(AREA_OF[o.key])}${o.extra || ''}`;
  const today = `${section('Today, by lane', o.todayLine, laneTable(AREA_OF[o.key]))}${o.todayExtra || ''}`;
  const notes = `<h3>What this board illustrates</h3>${ul(...o.illustrates)}<h3>How the rows were placed</h3>${ul(COMMON_NOTE, ...(o.placedNotes || []))}<h3>Not placed</h3>${ul(...(p.unplaced.length ? p.unplaced.map((r) => c(r.url)) : ['Every SITE.draft row of this area is placed.']), ...(o.notPlaced || []))}<h3>Questions for the owner (yes or no)</h3>${ul(...o.questions)}`;
  return page({ file: `${o.key}.html`, tabTitle: `${o.name} site map`, title: o.name, kind: o.kind, lede: o.lede, r0: o.r0, target, today, notes, hub: o.hub });
}

// ───────── the six people ─────────
const visitor = () => personBoard({
  key: 'visitor', name: 'Visitor', kind: 'Person 1 of 6',
  lede: 'Someone who has not signed in. One top bar with five words, and one main button on every public page: Start.',
  r0: ['66 kept public URLs. Several doors lead to the same thing: 12 old feature pages beside <code>/features/[slug]</code>, 5 <code>/tour</code> pages, the try pages and the Tagalog copies (§ 2.1, 2.2).',
    'One top bar that is the same on every public page, and one home for each demo.',
    'Top bar: Features · Pricing · Suppliers · Articles · Help, plus Start. 21 addresses forward and 2 merge, each in one hop. Every demo opens from the feature it shows.'],
  homeLine: 'Public signed-out pages are light only today (house standard K2.4), so these frames are light only.',
  frames: strip(
    fr('pub', 'Home', F.visHome(), { note: 'One main button: Start. Sign in is a quiet word.' }),
    fr('pub', 'Menu on a phone', F.visMenu(), { note: 'The same five words, and the same one Start.' }),
    fr('pub', 'A feature page', F.visFeature(), { note: 'Its demo opens on top (W1). Waits on D-P3.' }),
    fr('pub', 'Home', F.visHome(), { size: 'd1280', note: 'At 1024 and wider the five words sit in the bar.' }),
  ),
  todayLine: 'The 89 public rows of SITE.draft, by the lane the audit gave each.',
  todayExtra: section('What is doubled today', '', `<div class="notes">${ul('12 older feature pages repeat <code>/features/[slug]</code>, each with its own canonical, so search sees two pages per feature (§ 2.1).', 'Five <code>/tour</code> pages show an older demo; two of them show empty results (§ 2.2).', '<code>/sample</code> is dark behind its switch, so its doors lead nowhere today (§ 2.2).', 'Footer and article links named "Suppliers" point at the signed-in Discover; signed-out readers belong on <code>/suppliers</code> (§ 2.4).')}</div>`),
  illustrates: ['<b>§ 8.1 Visitor</b>: one top bar, one Start, every demo opens from its feature.', '<b>W1</b> (D-W1): one home, tools on top.', '<b>W3</b> (D-W3): every old URL forwards in one hop; the redirect-only table is shown as the audit judged it.', '<b>W8</b> (D-W8): features, supplier lists, help and pricing come from data; the Tagalog pages are the same data.', '<b>W11</b> and <b>W9</b>: the sign-in door and the event start are drawn on the flows board.', '<b>D-F1, D-F2, D-F3, D-M1, D-M2</b>: the forwards and merges listed under Features and Home.'],
  placedNotes: ['The five top-bar words and Start are § 8.1. Which pages sit in the footer is this drawing\'s proposal.', 'Seven rows that SITE.draft files under public belong to a supplier or a signed-in host. They are listed under "Links for other people" and named again on that person\'s board.'],
  notPlaced: ['The Tagalog pages are listed beside their English twins; W8 says they are drawn from the same data, so no Tagalog frame is drawn.'],
  questions: ['Q-V1. The top bar becomes Features · Pricing · Suppliers · Articles · Help plus Start, and "For suppliers" and "For coordinators" move to the footer and the home page\'s doors. Yes?',
    'Q-V2. D-P3 is still open: do the public demos survive the 23 Nov "no more try first" ruling? The feature frame shows a demo door; it goes if the answer is no.',
    'Q-V3. "Sign in" stays as a quiet word beside Start, so Start is the only filled button. Yes?',
    'Q-V4. <code>/papic</code> and <code>/pa3d</code> stay as pages under Features (the audit keeps both). Yes?'],
});

const guest = () => personBoard({
  key: 'guest', name: 'Guest', kind: 'Person 2 of 6', hub: true,
  lede: 'One link, <code>/[slug]</code>. A guest never signs in. Reply, seat, venue, gifts and photos open on top of the Event Hub.',
  r0: ['41 kept URLs: Event Hub pages, Papic, pay, receipts and join links. Some are dead ends with no way back (§ 2.10).',
    'One look for every link with a token. One "Open my invitation" on every dead end (E8).',
    'Everything opens on top of <code>/[slug]</code>. A token link lands on the Event Hub with the right sheet open. 3 addresses forward.'],
  homeLine: 'The Event Hub wears the couple\'s theme, which is their data, so the frames show two themes instead of dark.',
  frames: strip(
    fr('hub', 'The one link', F.guestHub(), { note: 'One Reply button on the cover.' }),
    fr('hub', 'Reply, on top', F.guestReply(), { note: 'A sheet. Its address stays as a deep link.' }),
    fr('hub2', 'Your seat, on top', F.guestSeat(), { note: 'A second couple theme.' }),
    fr('hub', 'Camera', F.guestCamera(), { note: 'A full tool rises; ✕ returns to the Event Hub.' }),
    fr('hub', 'The one link', F.guestHub(), { size: 'fold', note: 'Foldable open.' }),
  ),
  todayLine: 'The 44 guest rows of SITE.draft, by lane.',
  todayExtra: section('What is rough today', '', `<div class="notes">${ul('Dead ends with no way back: <code>/papic/guest</code>, <code>/papic/pool</code>, <code>/papic/decorate</code>, <code>/[slug]/seat</code>, <code>/[slug]/everyone</code>, <code>/[slug]/pabuya</code> (§ 2.10, E8).', 'One invalid-token state is drawn five ways (§ 2.10).', '<code>/[slug]/find-my-table</code> draws the same seat as <code>/[slug]/find-seat</code>.')}</div>`),
  illustrates: ['<b>§ 8.1 Guest</b>: one link, everything on top.', '<b>W1</b> (D-W1): the hub pages become sheets and risen tools; their URLs stay as deep links.', '<b>W2</b> (D-W2): the 17 token links listed under "Links with a token".', '<b>W12</b> (D-W12): one receipt look for the three receipt addresses.', '<b>D-F6</b>: <code>/[slug]/find-my-table</code> forwards to <code>/[slug]/find-seat</code>.'],
  placedNotes: ['Sheet or full tool for each hub page is this drawing\'s proposal: a short job is a sheet; the 3D room, the avatar maker and the camera are full tools.', 'The bottom bar (Home · Memories · Camera · Me) is the template set\'s guest shell (PR #8811), not a new proposal.'],
  notPlaced: ['§ 8.1 lists a "pass" among the things that open on top. SITE.draft has no pass URL; the audit names the door pass inside <code>/[slug]/find-seat</code>. No separate pass sheet is drawn.', '<code>/join/crew/[token]</code> and <code>/panood/cam/[token]</code> are in the guest area of SITE.draft but serve a supplier\'s crew and a camera operator. They are listed here and named again on the coordinator and photographer board.'],
  questions: ['Q-G1. <code>/pay/[reference]</code> and the three receipts stay pages of their own, because hosts and suppliers open them from emails too. Yes?',
    'Q-G2. The venue screens (<code>/live</code>, <code>/live/screen</code>, <code>/wall/[eventId]</code>) stay outside the one link, as shared screens. Yes?',
    'Q-G3. D-R6: rename <code>/[slug]/pabuya</code> to <code>/[slug]/e-gifts</code> with a forward. Yes?'],
});

const host = () => personBoard({
  key: 'host', name: 'Host', kind: 'Person 3 of 6',
  lede: 'The couple, co-hosts and helpers. Five tabs and Account. Every other screen is a view inside a tab, a sheet, or a full tool that rises.',
  r0: ['99 kept screens under 140 addresses. About 21 addresses reach the Event Hub Maker, six of them in two hops (§ 2.6). The five tabs already ship.',
    'One door into the Maker. One home for each kept screen, so nothing is "a list with a back button".',
    'Tabs unchanged: Today · Guests · Suppliers · Hub · Memories, plus Account. 39 addresses forward and 2 merge. The other kept screens open on top.'],
  homeLine: 'Dark carries the glow on the top block (K2). The rows are doors: each shows how it opens.',
  frames: strip(
    fr('ev', 'Today', F.hostToday(), { note: 'Budget and Schedule are views of Today.' }),
    fr('ev', 'Today', F.hostToday(), { dark: true }),
    fr('ev', 'Account, on top', F.hostAccount(), { note: 'From the avatar, on every tab.' }),
    fr('ev', 'A sheet on Guests', F.hostGuestsSheet(), { note: 'D-M4: <code>guests/new</code> folds into this sheet.' }),
    fr('ev', 'A full tool rises', F.hostRise(), { dark: true }),
    fr('ev', 'Today', F.hostToday(), { size: 'd1280', note: 'The rail holds the same five, at 1024 and wider.' }),
  ),
  todayLine: 'The 140 host rows of SITE.draft, by lane.',
  todayExtra: section('What is doubled today', '', `<div class="notes">${ul('About 21 addresses reach the Maker; its own rows point at six stand-alone copies (§ 2.6).', 'Two "add a guest" forms, and two homes for one guest card (§ 2.6).', '<code>galleries</code> repeats Memories.', 'Three ways to create an event beside onboarding (W9).')}</div>`),
  illustrates: ['<b>§ 8.1 Host</b>: 5 tabs plus Account.', '<b>W1</b> (D-W1): every other screen is a sheet, a view or a risen tool; the address stays as a deep link.', '<b>W7</b> (D-W7): one editor per thing; the 17 addresses under Hub forward into <code>launch?open=&lt;row&gt;</code>.', '<b>W3</b> (D-W3): 39 forwards, one hop each.', '<b>D-F4, D-F5, D-F7, D-M3, D-M4</b>: the forwards and merges listed under Hub, Guests, Memories and Today.', '<b>W10</b>: the chat thread is drawn on the flows board.'],
  placedNotes: ['The shipped menu (<code>lib/customer-menu.ts</code>) lights Today for <code>/budget</code>, <code>/schedule</code> and every <code>/studio</code> page; Guests for hosts, people, sponsors, event-qr and seats; Suppliers for manpower, messages and contracts; Memories for galleries and alaala.', 'Sheet or full tool is this drawing\'s proposal: makers, live consoles and step-by-step setups rise; lists, records and settings are sheets.'],
  notPlaced: ['Seven retired-product and flag-off pages are marked Held, not placed as new sheets (D-R5, D-M12).'],
  questions: ['Q-H1. The chats stay a view of Suppliers, as the menu lights them today, and are not a sixth place. Yes?',
    'Q-H2. Account opens from the avatar on every tab, with My Home (<code>/dashboard</code>) as its first row. Yes?',
    'Q-H3. "Your services" (Papic, Live Watch, add-ons, orders) stays under Today, as the menu lights it today. Yes?',
    'Q-H4. The E-Gifts manager (<code>/dashboard/[eventId]/pabuya</code>) sits under Hub in this drawing. Yes?',
    'Q-H5. D-M7: fold contracts, paperwork and orders into Documents (three fewer sheets). Yes?'],
});

const supplier = () => personBoard({
  key: 'supplier', name: 'Supplier', kind: 'Person 4 of 6',
  lede: 'A shop and its team. Five tabs and Menu. Settings, team and plan live in Menu.',
  r0: ['78 kept screens under 105 addresses. The area was folded into five tabs on 1 Dec; 20 stub pages still forward, five through a second hop (§ 2.9).',
    'One forward per old address. Live doors that still point at a stub (five to <code>/vendor-dashboard/verify</code>, five to <code>/vendor-dashboard/clients</code>).',
    'Tabs unchanged: Today · Clients · Service cards · Shop · Portfolio, plus Menu. 27 addresses forward, one hop each. No merge and no delete.'],
  homeLine: 'Supplier blue in light, gold on navy in dark, by token only. The glow sits on the top block in dark.',
  frames: strip(
    fr('sup', 'Today', F.supToday()),
    fr('sup', 'Today', F.supToday(), { dark: true }),
    fr('sup', 'Menu, on top', F.supMenu(), { note: 'Settings, team and plan (§ 8.1).' }),
    fr('sup', 'A client card on Clients', F.supClientSheet(), { note: 'The amount is this shop\'s own money only.' }),
    fr('sup', 'The card maker rises', F.supRise(), { dark: true }),
    fr('sup', 'Today', F.supToday(), { size: 'd1280' }),
  ),
  todayLine: 'The 105 supplier rows of SITE.draft, by lane.',
  todayExtra: section('What is rough today', '', `<div class="notes">${ul('Five two-hop chains through stub pages (§ 2.9).', 'An email\'s chat link lands on the Clients list, not the chat (drawn on the flows board, W13).', 'Three editors of the shop\'s one public page: Shop, Your page and Your details (D-M8).', 'Sixteen pop-up twins and slot clearers are routes, not places; they are marked Inside.')}</div>`),
  illustrates: ['<b>§ 8.1 Supplier</b>: 5 tabs plus Menu.', '<b>W1</b> (D-W1): the client card, contracts and tools open on top; the card maker and the day-of console rise.', '<b>W3</b> (D-W3): 27 forwards, one hop each, with the five chains cut.', '<b>W10</b> and <b>W13</b>: the chat and the email link are drawn on the flows board.', '<b>W2</b>: the claim, lock and fit links are listed on the visitor board (SITE.draft files them under public).'],
  placedNotes: ['The shipped claims (<code>vendor-nav-destinations.ts</code>) light Clients for messages, on-the-day and contracts; Service cards for packages and attributes; Shop for website, profile, team, subscription, theft-watch, recommendations, partnerships, repertoire and activities; Portfolio for moodboard-library.', '§ 8.1 moves settings, team and plan into Menu, so this drawing lists them under Menu, not Shop.'],
  notPlaced: ['<code>/vendor-dashboard/manpower</code> is kept by address with no door (owner, 9 Nov). It is marked Held under Shop.', 'The claim, lock and fit links (<code>/vendor/claim/[token]</code>, <code>/vendor/lock/[token]</code>, <code>/vendor/fit/[ref]</code>) and <code>/i/[slug]</code> are supplier links that SITE.draft files under public; see the visitor board.'],
  questions: ['Q-S1. Menu holds Settings, Team, Plan, and Billing and receipts (<code>booking-fees</code>). Yes?',
    'Q-S2. "Your details" (<code>/vendor-dashboard/profile</code>) stays under Shop, where the menu lights it, not in Menu. Yes?',
    'Q-S3. The emcee and band libraries (repertoire, activities, lines) stay under Shop as shipped. Yes?',
    'Q-S4. D-M8: one shop editor in place of Shop, Your page and Your details. Yes?'],
});

const admin = () => personBoard({
  key: 'admin', name: 'Admin', kind: 'Person 6 of 6',
  lede: 'Queues first: what needs you now. Then one place per job. Every old admin address forwards.',
  r0: ['45 kept and 82 forwarding addresses. The live menu has 7 places; a second, older menu still drives search and disagrees with it on 8 places and 6 names (§ 2.5).',
    'One navigation. Fabric types and Makers have no door but the Studio rail.',
    'Focus opens on the queues. Seven places: Focus · Work · Money · People · Catalogue · Insights, and Setup under the avatar. Four in-page menus go (D-PD2).'],
  homeLine: 'Admin is the same shell in monochrome. Dark has no glow by the template set.',
  frames: strip(
    fr('adm', 'Focus', F.admFocus(), { note: 'The three queues of § 8.1. Counts are read, never typed.' }),
    fr('adm', 'Focus', F.admFocus(), { dark: true }),
    fr('adm', 'One place per job', F.admPlace(), { note: 'The pinned selector picks the view.' }),
    fr('adm', 'One record, on top', F.admSheet(), { note: 'D-M11 folds. Dangers under Account actions (E10).' }),
    fr('adm', 'Focus', F.admFocus(), { size: 'd1280' }),
  ),
  todayLine: 'The 128 admin rows of SITE.draft, by lane.',
  todayExtra: section('What is doubled today', '', `<div class="notes">${ul('Two navigations: the live one (7 places, 18 pages, 102 views) and a legacy one (83 links) that drives search (§ 2.5).', 'Four in-page pickers repeat the menu: the Studio rail, the Ugat tab strip, the Payments pills and the People chips.', 'Three forward chains: <code>/admin/notifications</code>, <code>/admin/npc-readiness</code> and <code>settings?tab=notifications</code>.', 'Help appears twice under the avatar (<code>/admin/ask</code> and <code>/admin/help/guides</code>).')}</div>`),
  illustrates: ['<b>§ 8.1 Admin</b>: queues first, then one place per job.', '<b>W3</b> (D-W3): 82 forwards. Admin forwards are 307 today on purpose; D-R2 asks whether they stay 307.', '<b>W6</b> (D-W6, D-PD1): fewer confirms; a record\'s dangers sit under one "Account actions".', '<b>D-N1</b>: one navigation. <b>D-M5</b>: <code>/admin/ask</code> merges into Team help. <b>D-M10, D-M11</b>: new and edit pages become sheets and folds.'],
  placedNotes: ['The seven places and the page names are the live menu (<code>lib/admin/admin-pages.ts</code>).', 'Open-one pages (a person, a shop, an event, a venue, a case) are drawn as sheets over their list.'],
  notPlaced: ['<code>/admin/secrets</code> forwards; the audit could not read its body.'],
  questions: ['Q-A1. On a phone the bar holds Work · Money · People · Catalogue · Insights, and Focus is the home behind the wordmark. Yes?',
    'Q-A2. § 8.1 names "badge progress" as a queue. This drawing points it at Offers &amp; gifts › Badges (<code>/admin/offers?view=badges</code>). Yes?',
    'Q-A3. D-R2: admin forwards stay 307 while every other forward is 301. Yes?'],
});

// The coordinator and the photographer have no rows of their own: they are seats in the same event.
const xref = (rows) => `<ul class="ul">${rows.map(([u, kind, why]) => `<li>${c(u)}${k(kind)}<span class="why">${why}</span></li>`).join('')}</ul>`;
const coordinator = () => {
  const target = `${section('A seat in the same event', 'A coordinator is a supplier (owner, 30 Nov). The seat follows the booked card, and the hosts\' access approval is the consent. No separate area.', strip(
    fr('sup', 'From the shop: the client card', F.coordFromShop(), { note: 'The way in: the booked event in Clients.' }),
    fr('ev', 'The host allows it', F.coordAsk(), { note: 'One main button. <code>access-requests</code>.' }),
    fr('ev', 'The same event, coordinator seat', F.coordSeat(), { note: 'Same tabs and shell; fewer controls. No Book, no Pay.' }),
    fr('ev', 'The same event, coordinator seat', F.coordSeat(), { dark: true }),
    fr('sup', 'Photographer: photos for the event', F.photoRise(), { note: 'A full tool on the booked event.' }),
  ))}
${section('The screens this seat uses', 'None of these is a new place. Each is a row on another board; it is named here so the seat is whole. The reason is the audit\'s.', `
<details class="grp" open><summary><h3>Getting the seat</h3></summary>${xref([
    ['/for-coordinators', 'page', 'Coordinator front page (visitor board).'],
    ['/open-shop', 'step', 'The one sign-up door: a coordinator opens a shop (supplier board).'],
    ['/dashboard/[eventId]/access-requests', 'sheet', 'Host answers coordinator access asks (host board, Guests).'],
    ['/host/accept/[token]', 'link', 'Co-host invite door (host board, Guests).'],
  ])}</details>
<details class="grp" open><summary><h3>Inside the event, with fewer controls</h3></summary><p>From the decision log: on the day a coordinator has the timeline, the seat plan, the supplier list and guest check-in. Only a host books or pays.</p>${xref([
    ['/dashboard/[eventId]/schedule', 'view', 'Run of show and Preparation (host board, Today).'],
    ['/dashboard/[eventId]/guests?gview=seats', 'view', 'Seat plan view of Guests (host board, Guests).'],
    ['/dashboard/[eventId]/vendors', 'home', 'Suppliers tab (host board).'],
    ['/dashboard/[eventId]/guests/checkin', 'rise', 'Door check-in desk, roles honest (host board, Guests).'],
    ['/dashboard/[eventId]/details', 'sheet', 'Helper read-only record (host board, Today).'],
    ['/dashboard/[eventId]/details/field/[row]', 'sheet', 'Helper field view (host board, Today).'],
    ['/dashboard/[eventId]/hosts', 'view', 'Helper-without-guest-list view (host board, Guests).'],
    ['/dashboard/[eventId]/find-date', 'sheet', 'Renders for coordinators and no-Hub types (host board, Today).'],
    ['/dashboard/[eventId]/live', 'rise', 'Memory lane and wall console, couple or coordinator (host board, Your services).'],
    ['/dashboard/[eventId]/event-qr', 'sheet', 'Crew device QR (host board, Guests).'],
  ])}</details>
<details class="grp" open><summary><h3>From the shop side</h3></summary>${xref([
    ['/vendor-dashboard/clients/[eventId]', 'sheet', 'The client card (supplier board, Clients).'],
    ['/vendor-dashboard/clients/[eventId]/their-event/[part]', 'sheet', 'One part of the couple\'s event, opened alone from chat (supplier board, Clients).'],
    ['/vendor-dashboard/on-the-day', 'view', 'Set up each booked event (supplier board, Clients).'],
    ['/vendor-dashboard/on-the-day/live/[eventId]', 'rise', 'Day-of console (supplier board, Clients).'],
  ])}</details>
<details class="grp" open><summary><h3>Photographer and crew</h3></summary>${xref([
    ['/vendor-dashboard/on-the-day/live/[eventId]/papic', 'rise', 'Supplier Papic and the event album (supplier board, Clients).'],
    ['/vendor-dashboard/clients/[eventId]/editorial-media', 'sheet', 'Recommended pick uploads day-of media (supplier board, Clients).'],
    ['/dashboard/[eventId]/studio/photo-delivery', 'sheet', 'Photo delivery release choice, set by the host (host board, Memories).'],
    ['/dashboard/[eventId]/studio/papic/crew', 'sheet', 'Papic crew QR and link (host board, Your services).'],
    ['/join/crew/[token]', 'link', 'Supplier crew QR landing (guest board, Links with a token).'],
    ['/panood/cam/[token]', 'link', 'Camera-operator join link (guest board, Links with a token).'],
    ['/panood/control/[eventId]', 'rise', 'Live Watch controller (host board, Your services).'],
  ])}</details>`)}`;
  const today = section('Today', 'SITE.draft has no coordinator or photographer area, so there is no count to show. § 8.1 says: "Seats inside the same event."', `<div class="notes">${ul('A coordinator is a supplier (owner, 30 Nov): the shop is their home, on the supplier board.', 'The seat opens on every way into booked, and follows the booked card (DECISION_LOG, 1 Dec).', 'Booking, then the booking fee, then the coordinator asks for access, then the hosts approve at <code>/dashboard/[eventId]/access-requests</code> (DECISION_LOG, 1 Dec).', 'The coordinator and team audit is on branch <code>audit/design-2026-12-06-team</code>; this board did not re-read it screen by screen.')}</div>`);
  const notes = `<h3>What this board illustrates</h3>${ul('<b>§ 8.1 Coordinator / photographer</b>: the same event screens with fewer controls; no separate area.', '<b>W1</b>: no new home is added for this person.', '<b>W10</b>: the chat thread is the same for this seat (flows board).')}<h3>How the rows were placed</h3>${ul('Every row here is a cross-reference to a row on the host, supplier, guest or visitor board. Nothing is counted twice.', 'Which controls a coordinator loses is taken from the audit\'s row notes and the decision log, not designed here.')}<h3>Not placed</h3>${ul('The exact list of controls hidden in a coordinator seat, screen by screen. The audit gives it only for the rows named above.', 'The "Their event" door: its 21 Nov drawing still awaits the owner\'s verdict, so the door is shown as the client card\'s row and no more.', 'A photographer has no screens of their own in SITE.draft beyond Supplier Papic, editorial media and the crew and camera links.')}<h3>Questions for the owner (yes or no)</h3>${ul('Q-C1. A coordinator reaches the event only from their shop\'s client card ("Their event"), never from a second dashboard. Yes?', 'Q-C2. In a coordinator seat the tabs are the host\'s five, with the controls a coordinator may not use left out (no Book, no Pay). Yes?', 'Q-C3. A photographer needs nothing beyond Supplier Papic, editorial media, and the crew and camera links. Yes?')}`;
  return page({ file: 'coordinator.html', tabTitle: 'Coordinator site map', title: 'Coordinator and photographer', kind: 'Person 5 of 6', lede: 'A seat inside the same event. The same screens as the host, with fewer controls. No separate area.',
    r0: ['A coordinator is a supplier; their seat opens when their card is booked and the hosts allow access. A photographer works from the booked event in their shop.', 'Nothing to add: § 8.1 asks for no new area.', 'No new home. This board only names the rows of the other boards that this seat uses.'], target, today, notes });
};

// ───────── flows ─────────
const flow = (n, w, d, title, line, frames, urls) => `<section class="sec"><div class="flowhead"><h2>${n} · ${title}</h2><span class="wl">${w}</span><span class="wl">${d}</span></div><p>${line}</p>${frames}${urls ? `<details class="grp" open><summary><h3>Addresses in this flow</h3></summary>${urls}</details>` : ''}</section>`;
const st = (n, t) => `${n} · ${t}`;
const flows = () => {
  const target = [
    flow(1, 'W2', 'D-W2', 'A link with a token', 'Valid goes straight in, with the right sheet open. Ended shows one card and who to ask. Used asks to sign in. The addresses stay: they are on printed QR codes and in sent emails.', strip(
      fr('hub', st('A', 'Valid: straight in'), F.tokValid(), { h: 640, note: 'No card at all. The Event Hub opens with the right sheet.' }),
      fr('pub', st('B', 'Ended: one card'), F.tokEnded(), { h: 640, note: 'The same card for every token link. The name is read from the event.' }),
      fr('pub', st('C', 'Used: sign in'), F.tokUsed(), { h: 640, note: 'One main button, to <code>/login</code>.' }),
    ), xref([
      ['/claim/[token]', 'link', 'Alaga claim link.'], ['/join/[eventId]', 'link', 'Poster and token join entry.'], ['/join/crew/[token]', 'link', 'Supplier crew QR landing.'],
      ['/papic/join/[token]', 'link', 'Every Papic QR.'], ['/papic/me/[token]', 'link', 'Guest\'s own photos.'], ['/papic/order/[token]', 'link', 'Guest\'s own order.'], ['/papic/seat/[token]', 'link', 'The one camera, seat mode.'], ['/papic/claim/[token]', 'link', 'Seat claim link.'],
      ['/panood/cam/[token]', 'link', 'Camera-operator join link.'], ['/vendor/claim/[token]', 'link', 'Emailed shop claim link.'], ['/vendor/lock/[token]', 'link', 'Date-lock code page.'], ['/vendor/fit/[ref]', 'link', 'Supplier fit page by ref.'],
      ['/samahan/join/[token]', 'link', 'Group invite accept.'], ['/3d_plan/demo/[token]', 'link', 'QR leg of the 3D demo.'], ['/papic/demo/[token]', 'link', 'QR leg of the Papic demo.'], ['/panood/demo/[token]', 'link', 'QR leg of the Live Watch demo.'],
    ])),
    flow(2, 'W9', 'D-W9', 'Start an event', 'What kind, when (or "not yet"), a name, then see your event. One question per step. The account is asked for at save, not before.', strip(
      fr('pub', st(1, 'What kind'), F.evKind(), { note: '<code>/start</code> into <code>/onboarding/[type]</code>. The list is data.' }),
      fr('pub', st(2, 'When, or not yet'), F.evWhen(), { note: '"Not yet" is a full answer.' }),
      fr('pub', st(3, 'A name'), F.evName()),
      fr('ev', st(4, 'See your event'), F.evSee(), { note: 'The event is real before any account exists.' }),
      fr('ev', st(5, 'The account, at save'), F.evSave(), { note: 'Continues through the one sign-in door (flow 4).' }),
    ), xref([
      ['/start', 'page', 'Public event-type picker before sign-up.'], ['/onboarding/[type]', 'step', 'The one wizard, steps as data.'], ['/onboarding/wedding', 'step', 'Wedding onboarding; fewer steps.'],
      ['/onboarding/simple', 'step', 'W9: forwards into <code>/onboarding/[type]</code>.'], ['/dashboard/create-event', 'rise', 'W9: forwards into <code>/onboarding/[type]</code>.'], ['/dashboard/[eventId]', 'home', 'Today: where the new event opens.'],
    ])),
    flow(3, 'W10', 'D-W10', 'One chat thread for every seat', 'Host, supplier, coordinator and group chat wear the same thread. A tool opens on top of the chat and posts one card. One inbox per person.', strip(
      fr('sup', st(1, 'Supplier opens a tool'), F.chatSupTool(), { note: 'The tool is a sheet on top. The amount is read from the card.' }),
      fr('sup', st(2, 'One card is posted'), F.chatSup(), { note: 'Supplier seat, supplier colours.' }),
      fr('ev', st(3, 'The host sees the same card'), F.chatHost(), { note: 'Same thread. Only a host books or pays.' }),
      fr('ev', 'Coordinator seat', F.chatCoord(), { dark: true, note: 'Same thread, fewer controls.' }),
      fr('ev', 'Group chat', F.chatGroup(), { note: 'Samahan wears the same thread.' }),
    ), xref([
      ['/dashboard/[eventId]/messages', 'view', 'The host\'s chats list.'], ['/dashboard/[eventId]/messages/[threadId]', 'rise', 'One chat thread.'], ['/dashboard/[eventId]/vendors/[vendorId]/workspace', 'rise', 'Booked supplier workspace.'],
      ['/vendor-dashboard/messages', 'view', 'The supplier\'s chats.'], ['/vendor-dashboard/messages/[threadId]', 'rise', 'One chat.'], ['/samahan/chat/[threadId]', 'page', 'Signed-in group chat.'], ['/samahan/chat/new', 'page', 'Hosts-only new group.'],
    ])),
    flow(4, 'W11', 'D-W11', 'One door to sign in or sign up', 'Type your email; we know if you are new. A returning person signs in. A new person gets the one "How should we call you?" card.', strip(
      fr('pub', st(1, 'Email'), F.inEmail(), { h: 560, note: '<code>/login</code> handles both. <code>/signup</code> forwards here.' }),
      fr('pub', st('2a', 'We know you'), F.inKnown(), { h: 560, note: 'Forgot and reset stay as they are.' }),
      fr('pub', st('2b', 'You are new'), F.inNew(), { h: 560, note: '<code>/signup/you</code>, the one name card.' }),
    ), xref([
      ['/login', 'page', 'Sign in; handles both.'], ['/signup', 'page', 'W11: forwards to <code>/login</code>.'], ['/signup/you', 'step', 'The name card after sign-up.'], ['/forgot-password', 'page', 'Password reset request.'], ['/reset-password', 'page', 'Password reset.'], ['/signin, /sign-in', 'fwd', 'Already forward to <code>/login</code>.'],
    ])),
    flow(5, 'W12', 'D-W12', 'One receipt look', 'A receipt for an order, a payment or a fee looks the same and prints the same. The three addresses stay, because they are in emails.', strip(
      fr('ev', 'An order, before payment', F.rcOrder(), { h: 620, note: 'One main button. Forwards to the receipt once paid.' }),
      fr('ev', 'A paid receipt', F.rcPaid(), { h: 620, note: 'Same slip. Print is the quiet button.' }),
      fr('ev', 'A payment to a supplier', F.rcPayment(), { h: 620, dark: true, note: 'Same slip, for hosts.' }),
      fr('ev', 'A failed read', F.rcFailed(), { h: 620, note: 'Never ₱0, never empty.' }),
    ), xref([
      ['/receipts/order/[orderId]', 'page', 'Same slip before payment; forwards once paid.'], ['/receipts/[receiptId]', 'page', 'Paid receipt slip.'], ['/receipts/payment/[paymentId]', 'page', 'Supplier-payment receipt for hosts.'], ['/pay/[reference]', 'page', 'The one payment page.'],
    ])),
    flow(6, 'W13', 'D-W13', 'An email link lands on the right screen', 'One tap from the email to the thing it is about, with the right sheet open. The audit\'s own example: a supplier\'s chat email lands on the Clients list today.', strip(
      fr('sup', st(1, 'The email'), F.mail(), { note: 'One button.' }),
      fr('sup', 'Today: the list', F.mailToday(), { note: 'The link goes to a forwarding stub, then the list, not the chat.' }),
      fr('sup', st(2, 'Target: the chat itself'), F.mailTarget(), { note: 'Built with <code>lib/routes.ts</code>; a guard fails a typed path.' }),
    ), xref([
      ['/vendor-dashboard/clients', 'fwd', 'Today\'s email target; a stub that forwards to the Clients tab.'], ['/vendor-dashboard/messages/[threadId]', 'rise', 'Where the email should land.'],
    ])),
  ].join('');
  const today = section('Today', 'What each flow replaces, from § 8.2 and § 8.3.', `<div class="tw"><table class="map"><thead><tr><th>Flow</th><th>Today</th><th>Target</th></tr></thead><tbody>
<tr><td>Token link</td><td>One invalid-token state drawn five ways (§ 2.10)</td><td>One token look and one resolver</td></tr>
<tr><td>Start an event</td><td>4 inserts, 3 wizards</td><td>1 creator, 1 wizard</td></tr>
<tr><td>Chat</td><td>4 thread builds</td><td>1 thread template</td></tr>
<tr><td>Sign in</td><td><code>/login</code> and <code>/signup</code> are two doors</td><td><code>/login</code> handles both</td></tr>
<tr><td>Receipt</td><td>3 receipt addresses, each its own look</td><td>One receipt template and one reader</td></tr>
<tr><td>Email link</td><td>Typed paths; some land on a list</td><td>Every link built with <code>lib/routes.ts</code></td></tr></tbody></table></div>`);
  const notes = `<h3>What this board illustrates</h3>${ul('<b>W2</b> (D-W2), <b>W9</b> (D-W9), <b>W10</b> (D-W10), <b>W11</b> (D-W11), <b>W12</b> (D-W12), <b>W13</b> (D-W13).', 'Each flow needs its own Fable drawing and the owner\'s OK before a build (§ 8.4). These frames show the shape of the flow, not the final screens.')}<h3>Drawn with care for the rules</h3>${ul('No price is typed. Every amount is a dashed slot that names its reader.', 'The event types in flow 2 are examples; the list is read from <code>event_type_vocab</code>.', 'Public and sign-in frames are light only (K2.4). Signed-in frames show light and dark across the strip.')}<h3>Not placed</h3>${ul('<code>/host/accept/[token]</code> and <code>/i/[slug]</code> are links with a token that W2 does not name. They are left off flow 1 until the owner says.', 'What a new person sees between the email and the name card (a password step, as today) is not drawn.', 'The receipt for a fee is the same slip; no separate fee address exists in SITE.draft beyond the three shown.')}<h3>Questions for the owner (yes or no)</h3>${ul('Q-F1 (W2). The ended card carries no button, only who to ask. Add "Open my invitation" (E8) when the guest is known? Yes or no.', 'Q-F2 (W2). <code>/host/accept/[token]</code> and <code>/i/[slug]</code> wear the same token look. Yes?', 'Q-F3 (W9). <code>/onboarding/wedding</code> stays as a type inside the one wizard; only <code>/onboarding/simple</code> and <code>/dashboard/create-event</code> forward. Yes?', 'Q-F4 (W11). A new person still sets a password, as today, before the name card. Yes?', 'Q-F5 (W12). Before payment the one main button is "Pay now"; after payment "Print receipt" is a quiet button. Yes?', 'Q-F6 (W10). The supplier\'s quote amount is read from the service card, not typed into the chat tool. Yes?')}`;
  return page({ file: 'flows.html', tabTitle: 'Cross-person flows', title: 'Flows across people', kind: 'Six flows', hub: true, lede: 'Six things more than one person does, each made one way: a token link, starting an event, the chat, signing in, a receipt, and an email link.',
    r0: ['Each flow exists today in several builds: 4 chat threads, 3 wizards, 2 sign-in doors, 3 receipt looks.', 'One template and one resolver per flow.', 'W2, W9, W10, W11, W12, W13. No table, reader or guard is removed.'], target, today, notes });
};

// ───────── index: the whole site on one board ─────────
const index = () => {
  const P = [
    { key: 'visitor', name: 'Visitor', then: '<b>66</b> kept public URLs today', home: '/', tabs: 'Features · Pricing · Suppliers · Articles · Help, and one Start', top: 'Each demo, from its feature', fam: 'pub', f: F.visHome },
    { key: 'guest', name: 'Guest', then: '<b>41</b> kept URLs today', home: '/[slug]', tabs: 'One link. No tabs to learn.', top: 'Reply · seat · venue · gifts · photos', fam: 'hub', f: F.guestHub },
    { key: 'host', name: 'Host', then: '<b>99</b> kept screens today', home: '/dashboard/[eventId]', tabs: 'Today · Guests · Suppliers · Hub · Memories, and Account', top: 'Every other screen', fam: 'ev', f: F.hostToday },
    { key: 'supplier', name: 'Supplier', then: '<b>78</b> kept screens today', home: '/vendor-dashboard', tabs: 'Today · Clients · Service cards · Shop · Portfolio, and Menu', top: 'Client card · card maker · settings, team, plan', fam: 'sup', f: F.supToday },
    { key: 'coordinator', name: 'Coordinator', then: 'With the photographer: a seat in the same event', home: 'The host\'s event, in a seat', tabs: 'The same event screens, fewer controls', top: 'No separate area', fam: 'ev', f: F.coordSeat },
    { key: 'admin', name: 'Admin', then: '<b>45</b> kept, <b>82</b> forward today', home: '/admin', tabs: 'Queues first. Then Work · Money · People · Catalogue · Insights, and Setup', top: 'One record at a time', fam: 'adm', f: F.admFocus },
  ];
  const person = (o) => {
    const p = placed[o.key];
    const n = (x) => (p ? p.kinds[x] || 0 : 0);
    const cls = ['app', { pub: 'pub', hub: 'hub', sup: 'sup', adm: 'adm', ev: '' }[o.fam], 'light'].filter(Boolean).join(' ');
    return `<article class="person"><header><h3>${o.name}</h3><a class="open" href="${o.key}.html" aria-label="Open the ${o.name} board">Open →</a></header><p class="then">${o.then}</p>
<div class="mini"><div class="fr" style="--w:390px;--h:700px"><div class="${cls}">${o.f()}</div></div></div>
<dl class="facts"><dt>Home</dt><dd>${o.home.startsWith('/') ? c(o.home) : o.home}</dd><dt>${o.key === 'guest' || o.key === 'coordinator' ? 'Target' : 'Tabs'}</dt><dd>${o.tabs}</dd><dt>Opens on top</dt><dd>${o.top}</dd>${p ? `<dt>As drawn</dt><dd class="n">${[['view', 'views'], ['sheet', 'sheets'], ['rise', 'full tools'], ['page', 'pages'], ['link', 'token links']].filter(([x]) => n(x)).slice(0, 3).map(([x, w]) => `${n(x)} ${w}`).join(' · ')}</dd><dt>Old addresses</dt><dd class="n">${p.counts.fwd} forward · ${p.counts.merge} merge</dd>` : '<dt>As drawn</dt><dd>Cross-references only</dd>'}</dl></article>`;
  };
  const sum = Object.values(placed).reduce((a, p) => ({ all: a.all + p.counts.all, keep: a.keep + p.counts.keep, fwd: a.fwd + p.counts.fwd, merge: a.merge + p.counts.merge }), { all: 0, keep: 0, fwd: 0, merge: 0 });
  const target = `<div class="ba"><div class="side was"><b>Today</b><div class="big">${sum.keep} kept URLs</div><span>places a person can land on, across five areas (§ 0)</span></div><div class="arr">→</div><div class="side"><b>Target <span class="est">estimate</span></b><div class="big">about 30 homes, plus sheets</div><span>Every other URL is a deep link that opens a sheet, or a forward (§ 8.3, to confirm per row).</span></div></div>
<div class="legend">
<div><div class="glyph g-home"><i></i></div><b>Home</b><span>One per person. Its tabs sit at the thumb.</span></div>
<div><div class="glyph g-sheet"><i></i></div><b>Sheet</b><span>A list or a short job opens on top. The home stays behind it.</span></div>
<div><div class="glyph g-rise"><i></i></div><b>RiseScreen</b><span>A full tool rises over the home. ✕ returns to the same place.</span></div>
<div><div class="glyph g-link"><i></i></div><b>Deep link</b><span>The old URL stays. It opens the home with that sheet already up.</span></div>
<div><div class="glyph g-fwd">301</div><b>Forward</b><span>A retired URL goes to its one new home in one hop. Never to the homepage by default.</span></div>
</div>
${section('Six people, one home each', 'The small grey line is today. Under each frame: the home, its tabs, and what opens on top.', `<div class="people">${P.map(person).join('')}</div>`)}
${section('What it adds up to', 'From § 8.3. The right column is the audit\'s estimate, to confirm per row.', `<div class="tw"><table class="map"><thead><tr><th></th><th>Today (kept)</th><th>After W1 to W14 <span class="est">estimate</span></th></tr></thead><tbody>
<tr><td>Places a person can land</td><td>329 kept URLs</td><td>about 30 homes plus sheets; every other URL is a deep link or a forward</td></tr>
<tr><td>Ways to create an event</td><td>4 inserts, 3 wizards</td><td>1 creator, 1 wizard</td></tr>
<tr><td>Chat screens</td><td>4 thread builds</td><td>1 thread template</td></tr>
<tr><td>Redirect homes</td><td>3 (config, middleware maps, stub pages)</td><td>1 list, and a generated SITE.md</td></tr>
<tr><td>Feature flags</td><td>48 modules</td><td>only real plan gates, in the plan files</td></tr>
<tr><td>Screens to draw</td><td>about 26 drawings (§ 7)</td><td>the same 26: simpler, not more</td></tr></tbody></table></div>`)}
${section('The boards', '', `<div class="idx">
<a href="visitor.html"><b>Visitor</b><i>visitor.html</i><span>One top bar, one Start</span></a>
<a href="guest.html"><b>Guest</b><i>guest.html</i><span>One link, everything on top</span></a>
<a href="host.html"><b>Host</b><i>host.html</i><span>Five tabs and Account</span></a>
<a href="supplier.html"><b>Supplier</b><i>supplier.html</i><span>Five tabs and Menu</span></a>
<a href="coordinator.html"><b>Coordinator, photographer</b><i>coordinator.html</i><span>A seat in the same event</span></a>
<a href="admin.html"><b>Admin</b><i>admin.html</i><span>Queues first, one place per job</span></a>
<a href="flows.html"><b>Flows across people</b><i>flows.html</i><span>Token link · start an event · chat · sign in · receipt · email link</span></a>
</div>`)}`;
  const tr = (n, key) => { const x = placed[key].counts; return `<tr><td>${n}</td><td class="num">${x.all}</td><td class="num">${x.keep}</td><td class="num">${x.fwd}</td><td class="num">${x.merge}</td><td class="num">0</td></tr>`; };
  const today = `${section('Today, by area', 'Counted from SITE.draft by this board\'s generator. They match § 0 of the report.', `<div class="tw"><table class="map"><thead><tr><th>Area</th><th>URLs</th><th>Keep</th><th>Forward-only</th><th>Merge</th><th>Delete</th></tr></thead><tbody>${tr('public', 'visitor')}${tr('guest', 'guest')}${tr('app/host', 'host')}${tr('supplier', 'supplier')}${tr('admin', 'admin')}<tr><td>All</td><td class="num">${sum.all}</td><td class="num">${sum.keep}</td><td class="num">${sum.fwd}</td><td class="num">${sum.merge}</td><td class="num">0</td></tr></tbody></table></div>`)}
${section('What the numbers mean', '', `<div class="notes">${ul('Of the 172 forward-only rows, about 125 already forward today. They only need to move into one redirect list (§ 0).', 'No live page is deleted. Every removal is a forward to the page that now does the job, because old links, emails and printed QR codes must keep landing.', 'Redirects live in four places today, with more than a dozen two-hop chains and three rules that send a whole tree to the homepage (§ 0).', `${site.redirects.length} more rows are redirect-only addresses with no page file. Each person's board lists its own.`)}</div>`)}`;
  const homes = Object.values(placed).reduce((a, p) => a + (p.kinds.home || 0), 0);
  const notes = `<h3>What this board illustrates</h3>${ul('<b>§ 8.1</b>: the target, one simple map per person.', '<b>W1</b> (D-W1): one home per person, tools on top.', '<b>W3</b> (D-W3): every old URL forwards in one hop.', '<b>§ 8.3</b>: the before and after. "About 30 homes" is the audit\'s estimate and is labelled so.')}<h3>How it was made</h3>${ul('Every URL on these boards is a row of <code>build-sessions/consolidation-audit-2026-12-06/SITE.draft.md</code> or a line of report § 8. The generator reads SITE.draft and fails a URL it cannot find.', `All ${sum.all} rows are placed under a home. This drawing marks ${homes} rows as a home or a tab; the top-bar pages, Menu and Setup make up the rest of the "about 30".`, 'The frames show where a thing opens and how. They are not the design of that screen: each screen wears its template or layout board from the house template set (PR #8811), whose stylesheet these boards reuse.', 'No JavaScript and no outside request: fonts are the repo\'s own files, inlined.')}<h3>Not placed, said plainly</h3>${ul('The coordinator and the photographer have no rows of their own in SITE.draft. Their board is cross-references only.', 'A guest "pass" sheet (§ 8.1) has no URL in SITE.draft.', 'W4, W5, W6 and W14 change no address, so they have no board: honest states, settled flags, fewer confirms and fewer words are applied per screen.', 'The 131 dev labs are not live URLs and are not drawn.')}<h3>Order (§ 8.4)</h3>${ul('W3, W4 and W13 first: no visible change.', 'W2, W12 and W6 with suppliers and payments.', 'W9, W10 and W11 with couples; each needs its own drawing.', 'W1, W7 and W8 with couples and guests, one area at a time.', 'W5 and W14 throughout. Admin last.')}`;
  return page({ file: 'index.html', tabTitle: 'Simplified site map', title: 'Simplified site map', kind: '6 Dec 2026 · § 8, W1 to W14', hub: true,
    lede: 'Six people. One home each. Everything else opens on top of that home, or forwards to it. The back end keeps every table, reader and guard.',
    r0: ['506 addresses in five areas: 329 kept, 172 forward-only, 5 merge, 0 delete (§ 0). The host and supplier tabs already ship.', 'One map a person can hold in their head, and one redirect list.', 'About 30 homes plus sheets (estimate). Every kept URL stays as a deep link; every retired URL forwards in one hop.'], target, today, notes });
};

export const boards = [index, visitor, guest, host, supplier, coordinator, admin, flows];
