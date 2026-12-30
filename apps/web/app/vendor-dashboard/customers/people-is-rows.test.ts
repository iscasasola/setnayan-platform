/**
 * people-is-rows.test.ts — Customers › Events (People until 2026-10-30 — owner 2026-10-29 "CUSTOMERS ARE EVENTS, NOT
 * PEOPLE") in the approved look, and Customers as three segments (S-PR2). The file keeps its name so its history reads.
 *
 * Record: corpus `SUPPLIER_DASHBOARD_REDESIGN_2026-10-08_fable.md` § 3 + § 6 S-PR2 · prototype frame 03 ·
 * DECISION_LOG 2026-10-12 "APPROVE ALL" look calls 3 (44 px), 7 (status chips: no border), 8 (lists = hairline rows +
 * terracotta arrow) · control templates round 2, kind 30 (search box in the thumb row ≥ 60 %).
 *
 * Each claim is held where a sabotage of it shows: the roster is RENDERED (react-dom/server, no session) for the look,
 * and the page source is read (comments stripped — `lib/strip-comments.ts`) for what only the page decides.
 *
 * 🪤 `globalThis.React` before the DYNAMIC import — tsconfig sets `"jsx": "preserve"`.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import type { RosterRow } from './_components/customers-roster';
import { CUSTOMER_SEGMENTS, customersSegmentOf, foldsOf } from './segments';

(globalThis as unknown as { React: unknown }).React = React;

const HERE = dirname(fileURLToPath(import.meta.url));
const code = (...rel: string[]) => stripComments(readFileSync(join(HERE, ...rel), 'utf8'));
const PAGE = code('page.tsx');
const ROSTER = code('_components', 'customers-roster.tsx');
const MORE = code('_components', 'people-more.tsx');
const ADD = code('_components', 'outside-client-add.tsx');
const BOX = code('..', '..', '_components', 'search-box.tsx');

/** One People function's body — from its name to the next top-level function. */
function body(src: string, name: string): string {
  const at = src.indexOf(`function ${name}(`);
  assert.ok(at > 0, `${name} is gone — the scan is blind`);
  const next = src.indexOf('\nfunction ', at + 10);
  const nextAsync = src.indexOf('\nasync function ', at + 10);
  const ends = [next, nextAsync, src.indexOf('\nexport default', at + 10)].filter((n) => n > 0);
  return src.slice(at, Math.min(...ends));
}

const NOW = Date.UTC(2026, 9, 2, 2);
const row = (over: Partial<RosterRow>): RosterRow => ({
  eventId: 'e1',
  lane: 'booked' as const,
  waitingKind: null,
  waitingSince: null,
  expiresAt: null,
  quietDays: null,
  title: 'Jun & Liza Cruz',
  identityRevealed: true,
  eventDate: '2026-10-04',
  place: 'Makati',
  threadId: 't1',
  eventVendorId: 'ev1',
  note: { text: 'Balance due', tone: 'quiet' as const },
  kind: 'Wedding',
  quoted: false,
  returning: false,
  ...over,
});

async function render(rows: RosterRow[], extra: Record<string, unknown> = {}): Promise<string> {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { CustomersRoster } = await import('./_components/customers-roster');
  return renderToStaticMarkup(
    React.createElement(CustomersRoster, {
      rows,
      paged: { items: rows, page: 1, pageCount: 1, total: rows.length, start: 1, end: rows.length } as never,
      query: '',
      incomplete: false,
      pagerKeepParams: '',
      counts: { waiting: 1, holding: 0, talking: 1, booked: rows.length - 2, finished: 0 },
      nowMs: NOW,
      holdingPerDate: new Map(),
      ...extra,
    } as never),
  );
}

const FIXTURE = [
  row({ eventId: 'a', lane: 'waiting', waitingKind: 'inquiry', waitingSince: new Date(NOW - 2 * 3_600_000).toISOString(), title: 'Ana & Miguel', note: null }),
  row({ eventId: 'k', lane: 'talking', title: 'Katrina Ocampo', quoted: true, note: null }),
  row({ eventId: 'j' }),
];

// ── 1 · THE LOOK ──────────────────────────────────────────────────────────

test('1 · rows are hairlines that OPEN — the shared fold head, its terracotta › (it rises), no tile, no box (v13 · look call 8)', async () => {
  // 🔁 v13 (owner "Approved.", 2026-10-29: "One row per event; opened = the fixed lines + For your service"): a row is
  // no longer a door to the chat — it is the shared `SupplierOpenRow` (the `Fold`), opening in place on a phone and in
  // the right column from 701. Still a hairline row, still no box.
  const html = await render(FIXTURE);
  const rows = html.match(/<div [^>]*data-customer-row="[a-z]+"[^>]*>/g) ?? [];
  assert.equal(rows.length, 3, `expected 3 rows, found ${rows.length}`);
  for (const r of rows) {
    assert.match(r, /border-t border-ink\/10/, `a row is not a hairline: ${r}`);
    assert.doesNotMatch(r, /rounded|sn-tile|shadow|bg-white|border-ink\/1[5-9]|(?:^|[\s"])border(?:[\s"]|$)|border-[blrxy]\b/, `a row is drawn as a box: ${r}`);
  }
  assert.doesNotMatch(html, /sn-tile/, 'the list sits in a tile again');
  assert.equal((html.match(/data-fold-head=""/g) ?? []).length, 3, 'a row is not the shared fold head');
  // The arrow: one per row, the accent, never grey. ⤴ Since 10 Nov a row RISES FULL SCREEN (owner: "The event did not
  // grow fullscreen as planned"), so its arrow points on — › — not ▾ (`a-client-row-rises-full-screen.test.ts`).
  const arrows = html.match(/<svg[^>]*lucide-chevron-right[^>]*>/g) ?? [];
  assert.equal(arrows.length, 3, 'a row lost its ›');
  for (const a of arrows) assert.match(a, /text-sn-accent/, `a row › is not terracotta: ${a}`);
});

test('1b · the stage is the shared Badge — soft fill, no border (look call 7)', async () => {
  const html = await render(FIXTURE);
  const badges = html.match(/<span data-badge="[a-z]+"[^>]*>[^<]*<\/span>/g) ?? [];
  // v13: each row draws its stage once, at the right of its head (the fold's `aside` — hidden while the head pins slim).
  assert.equal(badges.length, 3, `expected 3 rows × 1 badge, found ${badges.length}`);
  for (const b of badges) assert.doesNotMatch(b, /border/, `a stage badge has a border: ${b}`);
  // 2026-10-30: "Asking" — the prototype's word and its count's (was "Asked").
  assert.match(html, />Asking</);
  assert.match(html, />Quoted</, 'a talking row with a quote out does not say Quoted');
  assert.match(html, />Booked</);
  assert.doesNotMatch(ROSTER, /border:\s*`1px solid/, 'the roster hand-draws a bordered pill again');
});

test('1c · the row opens where its step is taken; its door (from 701) says its next step', async () => {
  const html = await render(FIXTURE);
  assert.doesNotMatch(html, /data-row-next/, 'the next-step pill is back inside the row');
  // 🚪 ON A PHONE THE ROW IS THE DOOR (owner 11 Nov — every-client-row-opens-the-picked-client.test.ts): pressing it opens
  // the picked client on the page its step is taken on. 2026-10-30 · a row is the EVENT — "<the event's own name> ·
  // <Kind> · <Mon D>" (`eventRowTitle`), never one person's first name; the people are inside, under Hosted by.
  const { hrefFor } = await import('./_components/customers-roster');
  for (const r of FIXTURE) {
    assert.ok(html.includes(`data-opens-to="${hrefFor(r)}"`), `${r.title} does not open where its step is taken (${hrefFor(r)})`);
  }
  // From 701 the opened row's ONE door names its next step (its accessible name) — drawn in the right column.
  assert.match(html, /aria-label="Ana &amp; Miguel · Wedding · [A-Z][a-z]{2} \d+(, \d{4})? — Reply"/);
  assert.match(html, /aria-label="Katrina Ocampo · Wedding · [A-Z][a-z]{2} \d+(, \d{4})? — See the quote"/);
  assert.match(html, /aria-label="Jun &amp; Liza Cruz · Wedding · Oct 4 — See details"/);
  assert.doesNotMatch(html, /(&#x27;|')s Wedding \(/, 'a row is named after one person again ("Jun’s Wedding (Oct 4)")');
  // No button nested in a head: the head is one button, the door lives in the opened body.
  for (const head of html.match(/<button[^>]*data-fold-head=""[\s\S]*?<\/button>/g) ?? []) {
    assert.doesNotMatch(head.slice(1), /<button\b|<a\b/, 'a control is nested inside a row head');
  }
});

test('1d · the doors filter in place — no Filter ▾ eyebrow, no Show ▾, no ⋯, no in-list search form', async () => {
  // 2026-10-28: Asking · Talking · Booked · Done are the pinned row's doors (`customers-pin.tsx`); the roster draws
  // no "Waiting first · Filter ▾" eyebrow unless a caller hands it a Filter — and the Customers page hands none.
  const html = await render(FIXTURE);
  assert.doesNotMatch(html, /data-customers-eyebrow/, 'the roster still draws the Filter eyebrow with no Filter');
  assert.doesNotMatch(PAGE, /<CustomersPick\b|filter=\{/, 'the page hands the roster a Filter ▾ again — the doors filter in place');
  assert.doesNotMatch(html, /role="search"|data-customers-more|data-customers-show/, 'a second control is back in the roster');
  assert.doesNotMatch(ROSTER, /\bshowPick\b|ROSTER_SHOW|MoreHorizontal/, 'Show ▾ or the ⋯ menu is back in the roster');
  assert.doesNotMatch(PAGE, /ROSTER_SHOW|label="Show"/, 'the page hands the roster a Show ▾ again');
});

test('1e · a search marks the matching letters and says how many it found of everyone (kind 30)', async () => {
  const html = await render([FIXTURE[0]!], { query: 'ana', otherMatches: 0, otherTotal: 2, counts: { waiting: 1, holding: 0, talking: 1, booked: 1, finished: 0 } });
  assert.match(html, /<mark data-search-hit="" class="[^"]*text-sn-accent[^"]*">Ana<\/mark>/, 'the matching letters are not terracotta');
  assert.match(html, /1 of 5 events/, 'the found line does not count against everyone (3 Setnayan + 2 outside)');
});

// ── 2 · THE THUMB ROW ─────────────────────────────────────────────────────

test('2 · Events’ thumb row = the shared Search box (≥ 60 %) + Add (brand) — and nothing searches inside the list', () => {
  // The ONE row (owner 2026-10-22): "Search events" in the field seat, ＋ Add the main verb's round — no band.
  const at = PAGE.indexOf('<SupplierThumbRow\n        name="events"');
  const thumb = PAGE.slice(at, PAGE.indexOf('\n      />', PAGE.indexOf('<OutsideClientAdd', at)));
  assert.ok(at > -1 && thumb.length > 50, 'Events has no thumb row');
  // v113 `thumb()` (Build 2 #43d): "Search clients" — the one Clients screen.
  // 18–19 Nov 2026 (owner: "our text box is search / add feature"): the search IS the add — `ClientsSearch` is the shared
  // SearchBox handed `add`, and the sheet is mounted without a button of its own.
  assert.match(thumb, /field=\{\{\s*node: \(\s*<ClientsSearch\b/, 'the thumb row lost the search box');
  assert.match(readFileSync(join(HERE, '_components', 'clients-search.tsx'), 'utf8'), /<SearchBox\s+placeholder="Search clients"[\s\S]*add=\{mayAdd \? \{ matches, onAdd: openOutsideClientAdd \} : undefined\}/, 'the Clients search is not the shared box, or cannot add');
  assert.match(thumb, /<OutsideClientAdd\s+trigger=\{false\}/, 'the add sheet is not mounted (or draws a second ＋ Add)');
  assert.doesNotMatch(thumb, /\baction=\{\{/, 'a ＋ Add is back beside the search that adds');
  assert.match(ADD, /<ActionButton tone="brand" main icon=\{Plus\} label=\{label\}/, 'Add is not the brand main button');
  assert.match(ADD, /label = 'Add',/, 'People’s Add lost its word');
  // The box is ONE shared piece: a field in the thumb row (rule 3b keeps it ≥ 60 %), a GET form with no script.
  assert.match(BOX, /role="search"[\s\S]{0,40}method="get"/, 'the search box stopped working without script');
  assert.match(BOX, /data-fit-field=""/, 'the search box is not the thumb row’s field — rule 3b would not keep it ≥ 60 %');
  assert.match(BOX, /\{value \? \(\s*<button[\s\S]{0,80}aria-label="Clear the search"/, 'the ✕ does not come with the first letter');
});

// ── 3 · THE SEGMENTS ──────────────────────────────────────────────────────

test('3 · three segments, one address each; every old landing opens the segment that draws it', () => {
  // 2026-10-30: the first view is EVENTS (owner 2026-10-29, "Customers are events, not people"); the old `?seg=people`
  // still opens it.
  assert.deepEqual([...CUSTOMER_SEGMENTS], ['events', 'dates', 'money']);
  const cases: Array<[Record<string, string>, string]> = [
    [{}, 'events'],
    [{ seg: 'people' }, 'events'],
    [{ seg: 'dates' }, 'dates'],
    [{ seg: 'nonsense' }, 'events'],
    [{ tab: 'calendar' }, 'dates'],
    [{ tab: 'clients' }, 'events'],
    [{ tab: 'messages' }, 'events'],
    [{ tab: 'bookings' }, 'money'],
    [{ tab: 'payday' }, 'money'],
    [{ tab: 'proposals' }, 'money'],
    [{ tab: 'contracts' }, 'money'],
    [{ open: 'availability' }, 'dates'],
    [{ open: 'messages' }, 'events'],
    [{ open: 'clients' }, 'events'],
    [{ seg: 'money', open: 'messages' }, 'money'],
  ];
  for (const [sp, want] of cases) assert.equal(customersSegmentOf(sp), want, `${JSON.stringify(sp)} opens ${customersSegmentOf(sp)}`);
  // Each fold sits under exactly one segment, and every fold the hub draws has one.
  const all = CUSTOMER_SEGMENTS.flatMap((s) => foldsOf(s));
  // S-PR3: Dates has no accordion fold — its tools are its own folds (Block days · Waitlist · Capacity).
  // S-PR4: the Bookings queue is a fold under Money (it alone carries "Add to prep schedule").
  // 2026-10-28: Messages is no longer a fold — the event list IS the messages (people-chats-not-a-fold.test.ts).
  assert.deepEqual([...all].sort(), ['bookings', 'contracts', 'proposals']);
  assert.match(PAGE, /const sections = CUSTOMER_SECTIONS\.filter\(\(s\) => folds\.includes\(s\.key\)\)/, 'a fold is drawn outside its segment');
  // The ids the landings name are drawn only under their segment.
  // S-PR4: Money is the last branch of the segment switch (its rows wear `#payday`); `#bookings` is drawn only on Money.
  assert.match(PAGE, /<CustomersPipeline search=\{search\} \/>[\s\S]{0,120}\) : \(\s*(?:\/\/[^\n]*\n\s*)*<div id="payday"[^>]*>\s*<CustomersMoney /, 'Payday is not Money’s');
  assert.match(PAGE, /\{seg === 'money' \? <span id="bookings"/, 'Bookings is not Money’s');
});

test('3b · the one Clients screen reads each thing ONCE (owner: "the fewest requests"; Build 2 #43a)', () => {
  const people = body(PAGE, 'CustomersPipeline');
  const month = body(PAGE, 'customersMonth');
  // The month's OWN reads start beside the list's (one round, no waterfall) — and only there.
  assert.match(people, /const monthReads = startMonthReads\(/, 'the month reads its days after the list, not beside it');
  assert.ok(people.indexOf('startMonthReads(') < people.indexOf('await Promise.all(['), 'the month reads wait behind the list');
  for (const r of ['fetchVendorDayStates', 'fetchVendorWaitlist']) {
    assert.ok(!people.includes(`${r}(`), `the list reads ${r} itself — it belongs to startMonthReads`);
  }
  // What the list already read is HANDED to the month — never read twice on one screen.
  for (const r of ['fetchVendorPools(', 'fetchVendorPoolBookings(', 'fetchVendorBlocksDetailed(', 'fetchVendorThreadsDetailed(', 'fetchVendorServices(', 'fetchVendorTeam(']) {
    assert.ok(!month.includes(r), `the month reads ${r} again — the list already has it`);
  }
  for (const r of ['customerLaneOf', 'readVendorPaydayInstallments', "from('vendor_client_notes')"]) {
    assert.ok(!month.includes(r), `the month reads ${r} — the list's data`);
  }
  const hub = body(PAGE, 'VendorCustomersHub');
  assert.match(hub, /seg === 'dates' && [^\n]*search\.day[\s\S]{0,200}<CustomersDay\b/, 'Dates › one day lost its sheet');
  assert.match(hub, /seg !== 'money' \? \([\s\S]{0,120}<CustomersPipeline\b/, 'the one Clients screen is not drawn for Events and Dates');
  assert.doesNotMatch(PAGE, /function CustomersDates\b/, 'a second Dates view is back — Clients is ONE screen');
});

test('3c · one pinned row per screen: Clients · ⚙ over the date-grouped list (five tabs); Money with its own figures', () => {
  const people = body(PAGE, 'CustomersPipeline');
  // 📇 FIVE TABS (owner 1 Dec 2026): the month and the tiles LEFT the Clients face — the month is one tap away in the
  // thumb row (`ClientsMonthSheet`), the lists the tiles opened are Show and sort's Show.
  assert.match(
    people,
    /<CustomersPin\s+seg="events"[\s\S]{0,120}title=\{\{\}\}\s+panels=\{panels\}/,
    'the one screen does not draw its title row and its lists',
  );
  assert.doesNotMatch(people, /<CustomersPin[^>]*\bmonth=\{/, 'the month is back on the Clients face');
  assert.doesNotMatch(people, /<CustomersPin[^>]*\bdoors=\{/, 'the tiles are back on the Clients face');
  assert.match(people, /<ClientsMonthSheet\b/, 'the month is not one tap away');
  assert.doesNotMatch(people, /const pinCounts\b/, 'the row repeats a count again');
  assert.match(code('_components', 'money-segment.tsx'), /<CustomersPin\s+seg="money"\s+hrefs=\{CUSTOMER_SEGMENT_HREFS\}\s+figures=/, 'Money lost its pinned row');
  assert.doesNotMatch(body(PAGE, 'VendorCustomersHub'), /<CustomersPin\b/, 'the hub draws a second pinned row over a view’s own');
});

test('3d · the view is ONE dropdown (Events ▾ · Dates · Money), 44 px — never a pill row', async () => {
  const PIN = code('_components', 'customers-pin.tsx');
  // Money's row keeps the ONE dropdown (back to Clients); the one Clients screen has no ▾ — one view (Build 2 #43b).
  assert.match(PIN, /<PickMenu\b[\s\S]{0,400}options=\{CUSTOMER_SEGMENTS\.filter\(\(s\) => s !== 'dates' \|\| seg === 'dates'\)\.map/, 'the views are not one PickMenu');
  assert.match(PIN, /if \(title\) \{[\s\S]{0,1400}data-customers-title=""[\s\S]{0,200}Clients/, 'the one screen lost its "Clients" title row');
  assert.doesNotMatch(PIN.slice(PIN.indexOf('if (title) {'), PIN.indexOf('if (title) {') + 1600), /<PickMenu\b/, 'the one Clients screen grew a ▾ again');
  assert.doesNotMatch(PIN, /<PillTrack\b|<PillLink\b/, 'the views are a pill row again');
  assert.match(PIN, /min-h-11/, 'a door is under 44 px');
});

// ── 4 · HONEST MONEY ──────────────────────────────────────────────────────

test('4 · an unread payday says "couldn’t load" on a booked row — never "No plan yet", never a figure', () => {
  const fn = body(PAGE, 'moneyNote');
  const unread = fn.indexOf("if (unread) return { text: 'couldn’t load'");
  assert.ok(unread > 0, 'an unread payday no longer says so on the row');
  assert.ok(unread < fn.indexOf("'No plan yet'"), 'a row can say "No plan yet" before asking whether payday was read');
  assert.match(PAGE, /note: !money \? null : moneyNote\(r, moneyByEvent\.get\(r\.eventId\) \?\? null, paydayIncomplete\)/, 'the rows are not told whether payday was read');
});

// ── 5 · OUTSIDE CLIENTS ───────────────────────────────────────────────────

test('5 · an outside client opens in place and its Remove asks once, posts the shipped action, and comes back to Events', () => {
  assert.match(MORE, /<Fold\b[\s\S]{0,400}data="outside-client"/, 'an outside client does not open in place');
  // It asks first and saves in place (owner 2026-10-26 "a save never resets the screen") — `StayConfirmForm`, the confirm
  // whose yes goes through the stay door.
  const remove = MORE.slice(MORE.indexOf('<StayConfirmForm'), MORE.indexOf('</StayConfirmForm>'));
  assert.ok(remove.length > 0, 'Remove no longer asks first');
  assert.match(remove, /door="supCalendar\.removeBlock"/, 'Remove does not save in place through its door');
  assert.match(remove, /action=\{removeBlock\}/);
  assert.match(remove, /name="return_to" value="events"/);
  assert.match(remove, /<SupplierSubmit tone="danger"/, 'Remove is not the delete look');
  // 2026-10-28: the row's badge is their one-time code's state (Linked / Code sent / Not linked); "booked outside" is
  // said in the row's line, and "Outside" is the badge only when the codes could not be read.
  assert.match(MORE, /<Badge tone=\{badge\.tone\} data="customer-stage">\{badge\.word\}<\/Badge>/, 'an outside client lost its stage badge');
  assert.match(MORE, /· booked outside`/, 'an outside client is not said to be booked outside');
  assert.match(MORE, /<ListPager paged=\{paged\} param="copage"/, 'the outside clients are not paged');
});

test('1f · the title owns the width — two lines before it cuts at every width, WHO first in it, never again under it', async () => {
  // Controller review 2026-10-29 (owner: "maximize the screen"; house rule "names never cut"). v13: the head is the
  // shared fold's, its title wraps to two lines (`wrap`), and the stage is the head's one badge at the right.
  const html = await render([FIXTURE[2]!]);
  const head = /<button[^>]*data-fold-head=""[\s\S]*?<\/button>/.exec(html)?.[0] ?? '';
  assert.ok(head, 'the row head is gone');
  assert.match(head, /<span class="line-clamp-2 block leading-snug">/, 'the row title cuts on one line');
  // 2026-10-30 (owner: "Customers still show people and not events"): the couple leads the TITLE — the event's whole
  // name · kind · day — and the line under it says what the event wants and its money, never the couple a second time.
  assert.match(head, /<span class="line-clamp-2 block leading-snug">Jun &amp; Liza Cruz · Wedding · Oct 4<\/span>/, 'the title does not lead with the event’s own name');
  assert.doesNotMatch(head, /data-fold-sub="">Jun &amp; Liza Cruz/, 'the line under the title repeats the couple — a person row again');
});
