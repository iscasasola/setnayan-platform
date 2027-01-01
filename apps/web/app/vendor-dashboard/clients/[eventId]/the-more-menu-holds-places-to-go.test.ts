/**
 * ⋯ THE MORE MENU HOLDS PLACES TO GO, AND A PAGE OPENS BESIDE THE CHAT ON A COMPUTER (Unichat part G, owner 20 Nov
 * 2026 — *"build it now, I am happy with the design"*; drawing `build-sessions/UNICHAT-LIVE-2026-11-19.html`, plan row G
 * in `UNICHAT-BUILD-PLAN-2026-11-20.md`).
 *
 * What would silently undo it:
 *   1. a row drifts: Report a problem is no longer LAST, a strip page (Book & Budget · Schedule) comes back as a row
 *      (a duplicate of the strip), or a "Mute" row is drawn with nothing stored behind it;
 *   2. a trade page shows for a shop whose service does not have it — or greyed — or its gate becomes a new flag
 *      instead of the shipped desk entitlement (`holdsSpecialization`);
 *   3. Crew or the calendar file is offered where it leads nowhere (before booking · a day with no timed moment);
 *   4. on a computer the page covers the chat again (a full-screen rise), the tab row comes back, or the column loses
 *      its own ←;
 *   6. the HOST loses Report a problem under ⋯ (it left the (+) on both sides), or gains it by becoming a one-chat page
 *      before its own build;
 *   7. the head's search door is turned on while nothing listens (a dead magnifier), or stops firing inside the tap.
 *   5. Details stops drawing the six agreed facts as drawn, or draws an unread one as empty.
 *   8. (parity pass, 20 Nov) ⋯ turns back into a bottom sheet, regains a Details row, or Crew loses its day.
 *  10. (Unichat v3, 21 Nov) Call · Viber under ⋯ is drawn for an UNBOOKED shop or with no saved number (a dead row),
 *      leaves its place (after Crew, before the calendar · before Report on the host), or its booking check stops being
 *      the ONE `shopIsBookedOnEvent` read.
 *
 * SABOTAGE (20 Nov 2026, each seen RED then restored): `rows.push({ id: 'report'…` moved above `'details'` (1) ·
 * `if (songs)` → `if (true)` (2) · `'song_desk'` → `'stage_script'` in the page's `showSongs` (2) · `isBooked ?` dropped
 * from `crewHref` (3) · `&& !paneOn` dropped from the risen screen (4) · `if (Array.isArray(i.roster))` dropped (5).
 *
 * Run: cd apps/web && npx tsx --test "app/vendor-dashboard/clients/*\/the-more-menu-holds-places-to-go.test.ts"
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '../../../../lib/strip-comments';
import { agreedEventFact, agreedFacts } from '../../../../lib/agreed-facts';
import { COORDINATOR_TRADE_SERVICES } from '../../../../lib/coordinator-trade';
import { clientMoreRows } from './_components/picked-client-more';
import { hostMoreRows } from '../../../dashboard/[eventId]/vendors/[vendorId]/workspace/_components/picked-supplier-shell';
import { bookedCallReachable } from '../../../_components/chat/booked-call-choices';
import { bookedTelHref, bookedViberHref } from '../../../../lib/booked-handoff';

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = join(HERE, '..', '..', '..', '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const SHELL = read('app/_components/picked/picked-shell.tsx');
const CLIENT_SHELL = read('app/vendor-dashboard/clients/[eventId]/_components/picked-client-shell.tsx');
const PAGE = read('app/vendor-dashboard/clients/[eventId]/page.tsx');
const AGREED = read('app/_components/chat/agreed-now.tsx');
const HOST_SHELL = read('app/dashboard/[eventId]/vendors/[vendorId]/workspace/_components/picked-supplier-shell.tsx');
const NAV = read('app/_components/picked/picked-nav.ts');

const idOf = (r: ReturnType<typeof clientMoreRows>[number]) => (typeof r === 'string' ? r : r.id);
const hostIdOf = (r: ReturnType<typeof hostMoreRows>[number]) => (typeof r === 'string' ? r : r.id);
const BODY = 'a page body';

test('1 · the rows, in the drawn order — Report a problem last, nothing the strip already opens, no Mute', () => {
  assert.deepEqual(clientMoreRows({}).map(idOf), ['files', 'hub', 'report']);
  const all = clientMoreRows({ songs: BODY, crewHref: '/hub', crewDay: '18 Dec', calendar: { href: '/c.ics', filename: 'c.ics' } });
  assert.deepEqual(all.map(idOf), ['songs', 'files', 'hub', 'crew', 'calendar', 'report']);
  // Details is the name in the head's door, never a second way in from ⋯ (the drawing draws none).
  assert.ok(!all.some((r) => (typeof r === 'string' ? r : 'page' in r ? r.page : null) === 'details'), '⋯ repeats the head’s name: Details');
  const crew = all.find((r) => idOf(r) === 'crew')!;
  assert.ok(typeof crew !== 'string' && crew.label === 'Crew for 18 Dec', 'the Crew row lost the event’s day');
  const last = all[all.length - 1]!;
  assert.ok(typeof last !== 'string' && last.label === 'Report a problem' && 'page' in last && last.page === 'report', 'Report a problem is not the last row, on the Report page');
  // The strip's four boxes open Book & Budget · Schedule · Forms · Decisions — never a second way in from ⋯.
  for (const r of all) {
    const page = typeof r === 'string' ? r : 'page' in r ? r.page : null;
    assert.ok(page === null || !['quote', 'schedule', 'payments', 'forms', 'chat'].includes(page), `⋯ repeats the strip: ${page}`);
  }
  assert.equal(new Set(all.map(idOf)).size, all.length, 'a row is drawn twice');
  assert.ok(!all.some((r) => /mute/i.test(typeof r === 'string' ? r : r.label)), 'a Mute row with nothing stored behind it');
  assert.match(CLIENT_SHELL, /more: clientMoreRows\(more\), titleTour: 'client-chat', pane: true \}/);
});

test('2 · a trade page shows only when the shop’s service has it — the shipped desk entitlement, never a new flag', () => {
  const none = clientMoreRows({ songs: null, script: null });
  assert.ok(!none.some((r) => ['songs', 'script'].includes(idOf(r))), 'a trade row with no page behind it');
  const act = clientMoreRows({ songs: BODY })[0]!;
  assert.ok(typeof act !== 'string' && act.label === 'Song list' && act.heading === 'For your trade' && 'body' in act);
  const emcee = clientMoreRows({ script: BODY })[0]!;
  assert.ok(typeof emcee !== 'string' && emcee.label === 'Script' && emcee.heading === 'For your trade' && 'body' in emcee);
  // The page's two gates are the desks' own (`song_desk` · `stage_script`), on the access it already resolved.
  assert.match(PAGE, /const showSongs = isBooked && feeUnlocked && holdsAnySpecialization\(scriptAccess, 'song_desk'\);/);
  assert.match(PAGE, /const showScript = holdsAnySpecialization\(scriptAccess, 'stage_script'\);/);
  assert.match(PAGE, /songs: songsNode,\s*script: showScript \? gated\(scriptNode\) : null,/, 'the Script page lost its fee gate or its entitlement');
  assert.match(PAGE, /const songsNode = showSongs \? \([\s\S]{0,400}<SongDesk eventId=\{eventId\} vendorProfileId=\{profile\.vendor_profile_id\} coupleName=\{eventName\} \/>/, 'the Song list is not the shipped desk');
  // A page of its own rises like any other on a phone, and closes onto the chat.
  assert.match(SHELL, /\{extra !== null && chatHome && !paneOn \? \(\s*<RiseScreen title=\{extra\.label\} line=\{chatHome\.line\} data="picked-more-page" onClose=\{\(\) => setExtraId\(null\)\}>/);
});

test('3 · Crew and the calendar file are offered only where they lead somewhere', () => {
  assert.match(PAGE, /crewHref: isBooked \? hubHref\(eventId, 'crew'\) : null,\s*crewDay: dayMonth\(saidDate\),/, 'Crew is offered before booking (the Hub has no such event yet)');
  assert.match(PAGE, /calendar: feeUnlocked && allBlocks\.length > 0 \? \{ href: `\/vendor-dashboard\/clients\/\$\{eventId\}\/calendar\.ics`/, 'the calendar file is offered while it would be a 404');
  assert.ok(!clientMoreRows({ crewHref: null, calendar: null }).some((r) => ['crew', 'calendar'].includes(idOf(r))));
  // A place is a link, a file is the app's one save — never a button that does nothing.
  assert.match(SHELL, /<Link href=\{m\.href\} role="menuitem" onClick=\{\(\) => setMoreOpen\(false\)\} className=\{row\} data-picked-more-row=\{m\.id\}>/);
  assert.match(SHELL, /<SaveFileLink href=\{m\.file\.href\} filename=\{m\.file\.filename\}/);
});

test('4 · on a computer a page opens in its own 420 px column beside the chat — never over it — with its own ←', () => {
  assert.match(SHELL, /const panes = chatHome\?\.pane === true;/);
  assert.match(SHELL, /const split = wide && sideChat !== null && !panes;/, 'the work column is back beside a side chat');
  assert.match(SHELL, /const paneOn = wide && panes;/);
  assert.match(SHELL, /\{risenPage !== null && chatHome && !paneOn \? \(\s*<RiseScreen/, 'a page covers the chat on a computer again');
  const pane = SHELL.slice(SHELL.indexOf('{paneKey !== null && chatHome ? ('));
  assert.match(pane, /<aside[\s\S]{0,200}className="absolute inset-y-0 right-0 hidden w-\[420px\] flex-col[^"]*lg:flex"/, 'the column is not 420 px on the right');
  assert.match(pane, /icon=\{ArrowLeft\} label="Back to chat" onClick=\{closePane\}/, 'the column lost its own ←');
  assert.match(pane, /\{extra \? extra\.body : risenPage !== null \? bodies\[risenPage\] : null\}/, 'the column draws a second copy of a page');
  // The chat narrows by exactly the column (and is on show, so it may mark itself read).
  assert.match(SHELL, /lg:data-\[picked-pane-open\]:pr-\[420px\]/);
  assert.match(SHELL, /<PickedCoveredContext\.Provider value=\{!paneOn && \(risenPage !== null \|\| extra !== null\)\}>/);
  // One page at a time: the key is ONE value, and a ⋯ page of its own takes the place of the page that was open.
  assert.match(SHELL, /const paneKey = !paneOn \? null : extra \? `more:\$\{extra\.id\}` : risenPage;/);
  assert.match(SHELL, /if \(homePage !== null && page !== homePage\) landHome\(\);\s*setExtraId\(id\);/);
  // No tab row at any width, and ⋯ shows on a computer too.
  assert.match(SHELL, /\$\{chatHome \? \(panes \? 'hidden' : 'hidden lg:flex'\) : 'flex'\}/);
  assert.match(SHELL, /className=\{panes \|\| !chatHome \? 'inline-flex shrink-0' : 'inline-flex shrink-0 lg:hidden'\} data-picked-more=""/);
  // The house motion: in at Move on the settle curve, out at 80 % of it; reduced motion moves nothing.
  assert.match(SHELL, /const PANE_OUT_MS = MOVE_MS \* 0\.8;/);
  assert.match(SHELL, /\{ duration: MOVE_MS, easing: EASE_SETTLE \}/);
});

test('5 · Details › Agreed now draws the six facts as drawn — and never an unread one as empty', () => {
  const rows = agreedFacts({
    venue: 'Fernwood Gardens, QC',
    hosts: ['Claire', 'Indalecio'],
    roster: [{ vendor_name: 'Liza Ramos Events', category: 'coordinator' }, { vendor_name: 'Kusina Grace', category: 'catering' }, { bad: 1 }],
    coordinatorTrade: COORDINATOR_TRADE_SERVICES,
    supplier: 'Lumina Lights & Sound',
    stage: 'Quoted',
  });
  assert.deepEqual([agreedEventFact('wedding', '2026-12-18'), ...rows], [
    { label: 'Event', value: 'Wedding · 18 Dec' },
    { label: 'Venue', value: 'Fernwood Gardens, QC' },
    { label: 'Hosts', value: 'Claire & Indalecio' },
    { label: 'Coordinator', value: 'Liza Ramos Events' },
    { label: 'Supplier', value: 'Lumina Lights & Sound' },
    { label: 'Stage', value: 'Quoted' },
  ]);
  // Unread is not empty: no hosts key, no roster (not booked yet), a refused quotes read → no row, never "None".
  const unread = agreedFacts({ venue: null, hosts: undefined, roster: undefined, coordinatorTrade: COORDINATOR_TRADE_SERVICES, supplier: 'Lumina', stage: null });
  assert.deepEqual(unread.map((r) => r.label), ['Venue', 'Supplier']);
  assert.equal(unread[0]!.value, 'Not set yet');
  // Read and none is said.
  const none = agreedFacts({ venue: 'X', hosts: [], roster: [], coordinatorTrade: COORDINATOR_TRADE_SERVICES, supplier: 'Lumina', stage: 'Booked' });
  assert.equal(none.find((r) => r.label === 'Coordinator')!.value, 'None booked');
  // The roster names the others: a shop that coordinates this event is named by itself.
  const mine = agreedFacts({ venue: 'X', hosts: [], roster: [], coordinatorTrade: COORDINATOR_TRADE_SERVICES, supplierCoordinates: true, supplier: 'Lumina', stage: 'Booked' });
  assert.equal(mine.find((r) => r.label === 'Coordinator')!.value, 'Lumina');
  assert.match(PAGE, /supplierCoordinates: theBookedCoordinator,/);
  assert.equal(agreedEventFact(null, null).value, 'Event · no date yet');
  // The page hands only what it already read; the card adds the Event row from its own event read.
  assert.match(PAGE, /roster: isBooked \? \(brief as \{ vendor_roster\?: unknown \}\)\.vendor_roster : undefined,/);
  assert.match(PAGE, /proposalRowsError \|\| !money \? null : isQuoted \? 'Quoted' : 'Inquiry'/, 'a refused quotes read is worded "Inquiry"');
  assert.match(AGREED, /facts=\{facts \? \[agreedEventFact\(event\.event_type, knownEventDate\(event\.event_date, event\.event_date_precision\)\), \.\.\.facts\] : undefined\}/);
  assert.match(AGREED, /const EVENT_COLS = 'event_date, estimated_pax, final_pax\b[^']*\bevent_type';/);
});

test('6 · the host has Report a problem under ⋯ too — without becoming a one-chat page before its own build', () => {
  const host = hostMoreRows();
  assert.deepEqual(host.map(hostIdOf), ['report']);
  const report = host[0]!;
  assert.ok(typeof report !== 'string' && report.label === 'Report a problem' && 'page' in report && report.page === 'report');
  assert.match(HOST_SHELL, /more=\{hostMoreRows\(call, mute \? <MuteChatRow threadId=\{mute\.threadId\} muted=\{mute\.muted\} \/> : null\)\}/);
  assert.doesNotMatch(HOST_SHELL, /chatHome/, 'the host’s picked supplier lost its tabs before its own build');
  // The shell draws ⋯ from either list, hides a row whose page the menu lacks, and never offers a page of its own
  // (`body`) where there is no chat-as-home for it to open over.
  assert.match(SHELL, /\(chatHome \? chatHome\.more : more\)\.flatMap\(/);
  assert.match(SHELL, /if \('body' in row && !chatHome\) return \[\];/);
  // ⋯ is a menu under its own button, as drawn (`.menu.top`, 232 px, top right) — not a sheet from the bottom.
  assert.match(SHELL, /\{moreOpen \? \([\s\S]{0,600}role="menu"[\s\S]{0,200}className="absolute right-2 top-full z-\[var\(--sn-z-pop\)\] mt-1 w-\[232px\]/, 'the ⋯ menu is no longer the drawn top-right menu');
  assert.doesNotMatch(SHELL, /<Sheet open=\{moreOpen\}/, 'the ⋯ menu went back to a bottom sheet');
  // The scrim covers the thumb row (the composer dims under it, as drawn): above `--sn-z-thumb`, the menu above it.
  assert.match(SHELL, /<OverlayBackdrop onClose=\{closeMore\} tabIndex=\{-1\} className="z-\[var\(--sn-z-nav\)\]" data-picked-more-scrim="" \/>/, 'the composer floats over the ⋯ scrim again');
  // Esc peels one layer: the menu, not the whole client under it.
  assert.match(SHELL, /const escClose = useCallback\(\(\) => \(moreOpen \? closeMore\(\) : close\(\)\)/);
});

test('7 · the head’s search door is a marked slot: it asks the chat inside the tap, and is off until the chat listens', () => {
  assert.match(NAV, /export const PICKED_CHAT_SEARCH_EVENT = 'sn:picked-chat-search';/);
  assert.match(SHELL, /\{headSearch && \(workPage === headSearch\.page \|\| split\) \? \(/, 'the magnifier shows while the chat is not on show');
  assert.match(SHELL, /onClick=\{\(\) => window\.dispatchEvent\(new CustomEvent\(PICKED_CHAT_SEARCH_EVENT, \{ detail: \{ pickedId \} \}\)\)\}/, 'the ask leaves the tap (a phone would not raise its keyboard)');
  assert.match(SHELL, /headSearch = null,/);
  // 🔌 Turn it on (and delete these two lines) in the SAME change that makes the chat listen for the event.
  const listens = read('app/_components/chat-message-stream.tsx').includes('PICKED_CHAT_SEARCH_EVENT');
  for (const [name, src] of [['supplier', CLIENT_SHELL], ['host', HOST_SHELL]] as const) assert.ok(listens || !/headSearch=/.test(src), `the ${name} side draws a magnifier nothing answers`);
});

test('9 · Report a problem left the (+) on both sides — and every chat still reaches it through its head menu', async () => {
  const { supplierPlusRows, hostPlusRows } = await import('../../../../lib/chat-plus');
  for (const rows of [supplierPlusRows({ paid: false }), supplierPlusRows({ paid: true, booked: true }), hostPlusRows({ canLogPayment: true }), hostPlusRows({ canLogPayment: false })]) {
    assert.ok(!rows.some((r) => r.key === 'report'), 'Report a problem is back in the (+)');
  }
  // The supplier's client page: ⋯ (rule 1). The standalone thread (inbox pane, a return with a notice): ⋮ links to the
  // client's Report page wherever the client page opens.
  const thread = read('app/vendor-dashboard/messages/[threadId]/page.tsx');
  assert.match(thread, /\.\.\.\(clientAdmits \? \[\{ href: `\/vendor-dashboard\/clients\/\$\{thread\.event_id\}\?tab=report`, label: 'Report a problem', icon: 'problem' as const \}\] : \[\]\),/, 'the supplier’s thread lost its way to Report');
  // The host: the picked supplier's ⋯ (rule 6), and the host's thread ⋮ → the workspace's Report page.
  const hostThread = read('app/dashboard/[eventId]/messages/[threadId]/page.tsx');
  assert.match(hostThread, /\{ href: `\$\{workspaceHref\}\?tab=report`, label: 'Report a problem', icon: 'problem' \}/, 'the host’s thread lost its way to Report');
  assert.match(read('app/_components/chat-thread-menu.tsx'), /problem: TriangleAlert,/);
});

test('10 · Call · Viber under ⋯ only once booked and with a number — after Crew, before Report — on both sides', () => {
  // Supplier: one row with its own page, in the drawn place.
  const all = clientMoreRows({ crewHref: '/hub', crewDay: '18 Dec', call: BODY, calendar: { href: '/c.ics', filename: 'c.ics' } });
  assert.deepEqual(all.map(idOf), ['files', 'hub', 'crew', 'call', 'calendar', 'report']);
  const call = all.find((r) => idOf(r) === 'call')!;
  assert.ok(typeof call !== 'string' && call.label === 'Call · Viber' && 'body' in call, 'the Call · Viber row lost its words or its page');
  assert.ok(!clientMoreRows({ call: null }).some((r) => idOf(r) === 'call'), 'a Call row with nothing behind it');
  // Host: the two hand-offs as links (its ⋯ has no chat-as-home to open a page over), before Report.
  const tel = bookedTelHref(true, '0917 000 0000');
  const viber = bookedViberHref(true, '0917 000 0000');
  assert.ok(tel && viber);
  assert.deepEqual(hostMoreRows({ tel, viber }).map(hostIdOf), ['call', 'viber', 'report']);
  assert.deepEqual(hostMoreRows({ tel: null, viber: null }).map(hostIdOf), ['report']);
  // The gate is the hand-off's own: unbooked or no number → no row, never a dead one.
  assert.equal(bookedCallReachable(false, '0917 000 0000'), false);
  assert.equal(bookedCallReachable(true, null), false);
  assert.equal(bookedCallReachable(true, '0917 000 0000'), true);
  assert.deepEqual(hostMoreRows({ tel: bookedTelHref(false, '0917 000 0000'), viber: bookedViberHref(false, '0917 000 0000') }).map(hostIdOf), ['report']);
  // Both pages ask the ONE booking check, and hand the result through the hand-off's gate.
  assert.match(PAGE, /shopIsBookedOnEvent\(eventId, profile\.vendor_profile_id\)[\s\S]{0,200}bookedCounterpartyPhone\(\{ booked, viewer: 'vendor', eventId, vendorProfileId: profile\.vendor_profile_id \}\)/);
  assert.match(PAGE, /call: bookedCallReachable\(bookedCall\.booked, bookedCall\.phone\) \? \(\s*<BookedCallChoices booked=\{bookedCall\.booked\} phone=\{bookedCall\.phone\} who=\{eventName\} \/>/);
  const HOST_PAGE = read('app/dashboard/[eventId]/vendors/[vendorId]/workspace/page.tsx');
  assert.match(HOST_PAGE, /shopIsBookedOnEvent\(eventId, shopId\)[\s\S]{0,200}bookedCounterpartyPhone\(\{ booked, viewer: 'couple', eventId, vendorProfileId: shopId \}\)/);
  assert.match(HOST_PAGE, /call=\{\{ tel: bookedTelHref\(bookedCall\.booked, bookedCall\.phone\), viber: bookedViberHref\(bookedCall\.booked, bookedCall\.phone\) \}\}/);
});
