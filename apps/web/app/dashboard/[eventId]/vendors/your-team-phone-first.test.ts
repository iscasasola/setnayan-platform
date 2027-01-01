/**
 * your-team-phone-first.test.ts — THE ORDER OF THE SUPPLIERS SCREEN.
 *
 * Re-pointed 2026-10-08 at the one-screen shell (owner 2026-10-07; corpus
 * `SUPPLIERS_HANDOFF_2026-10-07_fable.md` PR1; prototype
 * `prototypes/suppliers_page_2026-10-07_fable.html`). It used to hold the
 * 2026-10-01 phone order — team → Find a supplier → "Your planning" → a hidden
 * find area. That order is retired; what it protected is kept, restated:
 *
 *   (a) the screen is: the date · place line, then ONE segmented control —
 *       Find · Build · Booked — pinned together, then ONE body. Every shipped
 *       section still has a home (Find: the bench + the marketplace door ·
 *       Build: the picks + the saved builds · Booked: the team + the
 *       payments), so nothing is unreachable, and nothing is drawn twice;
 *       the five-row menu, the hidden find area and the second chat icon are
 *       gone and stay gone;
 *   (b) each booked row's one next step comes from real state — executed in
 *       `lib/your-team-rows.test.ts` and `lib/booked-rows.test.ts`; here, that
 *       the page feeds the rows from the SAME maps the Picks list and the
 *       bench already read, and that a row's verbs (the Booked body, owner
 *       2026-10-07) call the actions that already ship — never a second
 *       writer, never a second booking path;
 *   (c) a refused team read says "Couldn't load your suppliers" — never an
 *       empty team (the read itself is executed in
 *       `your-team-read-is-honest.test.ts`) — and a refused EVENT read says
 *       the date and place could not load, never "Pick your date".
 *
 * Source assertions, comments stripped (a docblock naming a pattern is not the
 * pattern), each scoped to the component it is about; the first paint itself
 * is EXECUTED in `suppliers-opens-fast.test.ts`. Sabotage-checked: see the PR
 * body for the before → after of every assertion.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const DIR = join(process.cwd(), 'app', 'dashboard', '[eventId]', 'vendors');
const code = (...p: string[]) => stripComments(readFileSync(join(DIR, ...p), 'utf8'));

const TAKEOVER = code('_components', 'services-takeover.tsx');
const PAGE = code('page.tsx');
const BODY = code('_components', 'booked-body.tsx');
const ROW = code('_components', 'booked-row.tsx');
const SLOT = code('_components', 'booked-slot.tsx');
const LINE = code('_components', 'date-place-line.tsx');

/** The takeover's own render — from `export function ServicesTakeover(` to the next top-level `}`. */
function takeoverBody(): string {
  const start = TAKEOVER.indexOf('export function ServicesTakeover(');
  assert.notEqual(start, -1, 'ServicesTakeover moved — re-anchor this test');
  // Its own `}: {` props type sits at column 0, so the body ends at the first
  // column-0 `}` AFTER the render's `return (`.
  const end = TAKEOVER.indexOf('\n}\n', TAKEOVER.indexOf('\n  return (', start));
  assert.notEqual(end, -1, 'ServicesTakeover lost its render — re-anchor this test');
  return TAKEOVER.slice(start, end);
}

/** One body's markup — from its `data-suppliers-body` to the next body (or the cart). */
function bodyOf(mode: 'find' | 'list'): string {
  const body = takeoverBody();
  const start = body.indexOf(`data-suppliers-body="${mode}"`);
  assert.notEqual(start, -1, `the ${mode} body is gone`);
  const next = [body.indexOf('data-suppliers-body="', start + 1), body.indexOf('<BuildCart', start)].filter((i) => i > -1);
  return body.slice(start, Math.min(...next));
}

/* ── (a) the line, the control, one body ─────────────────────────────────── */

test('(a) the order: the date · place line, the ONE pinned row (Find | My list), then the two bodies', () => {
  // 🛒 3 Dec 2026 (owner, DECISION_LOG 2026-12-03 "OWNER APPROVED", drawing `suppliers_simplest_2026-12-02` S1).
  // PR 2: the Build body left — "Builds" are Sets now, a sheet inside My list (S11) — so the ‹ Suppliers way back left too.
  const body = takeoverBody();
  const stick = body.indexOf('data-suppliers-stick=""');
  const facts = body.indexOf('{factsSlot}');
  const seg = body.indexOf('<PillSelector', stick);
  const find = body.indexOf('data-suppliers-body="find"');
  const list = body.indexOf('data-suppliers-body="list"');
  for (const [name, at] of Object.entries({ stick, facts, seg, find, list })) {
    assert.ok(at > -1, `the ${name} piece is gone`);
  }
  assert.equal(body.indexOf('data-suppliers-body="build"'), -1, 'a third body is back');
  // 📌 2026-10-27: the date · place line sits ABOVE the control, OUTSIDE the pinned block — only the control pins.
  assert.ok(facts < stick && stick < seg, 'the date · place line sits ABOVE the switch, outside the pinned block');
  assert.ok(seg < find && find < list, 'the bodies follow the row, in the order Find · My list');
  // ONE navigator on the row: the switch — never a dropdown, steps, a way back or a segmented twin.
  assert.equal((body.match(/<ISegmented\b|<ISeg\b/g) ?? []).length, 0, 'a segmented row is back');
  const row = body.slice(stick, body.indexOf('{/* ── ONE BODY', stick));
  assert.equal((row.match(/<PickMenu\b|data-sup-steps=""|data-sup-back=""/g) ?? []).length, 0, 'a second navigator');
  assert.equal((row.match(/<PillSelector\b/g) ?? []).length, 1, 'not ONE switch');
  // One h1, at every width (walkthrough 5 § 2d) — no Jump bar, no desktop-only name row.
  // No title row (owner 11 Dec 2026): the one h1 is the masthead's screen-reader-only one; the ⚙ ends the date · place line.
  assert.match(body, /<PageMasthead title="Suppliers" \/>/, 'the Suppliers h1 is gone (or drawn as a big title again)');
  assert.doesNotMatch(body, /data-sup-title=""/, 'the Suppliers title row is back');
  const factsRow = body.slice(body.indexOf('data-suppliers-facts-row=""'), stick);
  assert.match(factsRow, /data-suppliers-facts=""[\s\S]*\{gear\}/, 'the ⚙ is not at the right end of the date · place line');
  assert.doesNotMatch(body, /<p aria-hidden[^>]*>\s*Suppliers\s*<\/p>/, 'a second, desktop-only name row is back');
  assert.doesNotMatch(body, /Jump to|<select\b/);
});

test('(a) every shipped section has ONE home — Find or My list (the saved builds are Sets, inside My list)', () => {
  const find = bodyOf('find');
  const list = bodyOf('list');
  // Find: the service-card grid (`find-grid.tsx`). No "Find a supplier" door on it (`one-door-to-find.test.ts`).
  assert.equal((takeoverBody().match(/label="Find a supplier"/g) ?? []).length, 0, 'a "Find a supplier" button is back on the Find body');
  assert.match(find, /\{findSlot \?\?/);
  assert.match(find, /id=\{sectionId\('shortlist'\)\}/, 'Find lost #svc-shortlist — its old doorways land nowhere');
  // My list: the cart; the booked suppliers are its Booked row (`my-list.tsx`), so `?tab=budget` lands here.
  assert.match(list, /\{listSlot \?\?/);
  assert.match(list, /id=\{sectionId\('budget'\)\}/, 'My list lost #svc-budget — the booked doorways land nowhere');
  // The saved builds: Sets ▾ on My list's set strip (`setsSlot`), handed in by the page — never a body of their own.
  assert.match(PAGE, /setsSlot=\{\s*buildView \? \(?\s*<SetsControl\b/, 'Sets ▾ is not on My list');
  assert.doesNotMatch(takeoverBody(), /buildSlot|compareSlot/, 'a Build or Compare body is back');
  // …and each is mounted ONCE on the whole screen (no display-toggled twin).
  const body = takeoverBody();
  for (const slot of ['findSlot ??', 'listSlot ??']) {
    assert.equal(body.split(slot).length - 1, 1, `${slot} is mounted more than once`);
  }
  for (const tab of ['shortlist', 'budget']) {
    assert.equal(body.split(`id={sectionId('${tab}')}`).length - 1, 1, `#svc-${tab} would be a duplicate id`);
  }
});

test('(a) the switch drives the shipped bus, and the bus drives the control', () => {
  const body = takeoverBody();
  // A press dispatches the view's own tab key on the SHIPPED bus — no second channel.
  assert.match(body, /onPick=\{\(m\) => goToSection\(SUPPLIERS_MODE_TAB\[m\]\)\}/);
  // The listener is unchanged for every caller, and resolves a key to its body (`?tab=build|compare` → My list).
  assert.match(body, /window\.addEventListener\(BB_TAB_EVENT, onTab\)/);
  const goTo = body.slice(body.indexOf('const goToSection'), body.indexOf('}, []);', body.indexOf('const goToSection')));
  assert.match(goTo, /const nextMode = suppliersModeOfTab\(next\);/);
  assert.match(goTo, /url\.searchParams\.set\('tab', next\)/, '?tab= is no longer mirrored');
  // A body opens at its top; only a section INSIDE a body is scrolled to.
  // (A section that is not on the page — `?tab=compare` now opens a sheet — lands at the top, never nowhere.)
  assert.match(goTo, /const section = isModeTab\(next\) \? null : document\.getElementById\(sectionId\(next\)\);\s*if \(!section\) \{\s*window\.scrollTo\(\{ top: 0 \}\);/);
  assert.match(goTo, /section\.scrollIntoView\(/);
  // The page hands the first body in with the request, so the first paint is already it.
  assert.match(PAGE, /initialTab=\{initialTab\}/);
  assert.match(body, /const firstMode = suppliersModeOfTab\(initialTab\);/);
});

test('(a) retired and gone: the five-row menu, the hidden find area, the second chat icon', () => {
  assert.doesNotMatch(TAKEOVER, /PlanningList|data-planning-list|Your planning/, 'the planning menu is back');
  assert.doesNotMatch(TAKEOVER, /team-find-area|data-find-area|findOpen|findMounted/, 'the hidden find area is back');
  assert.doesNotMatch(TAKEOVER, /chatSlot|ChatsDoor|data-chats-door/, 'a second chat icon is back on Suppliers');
  assert.doesNotMatch(PAGE, /ChatsDoor|chatSlot=|initialFindOpen=|teamParts=\{teamParts\}/);
  assert.doesNotMatch(TAKEOVER, /TeamMoreMenu|SectionChips|data-team-more/, 'the ⋯ menu is back');
  for (const gone of ['_components/planning-list.tsx', 'planning-list.test.ts', '_components/chats-door.tsx']) {
    assert.equal(existsSync(join(DIR, ...gone.split('/'))), false, `${gone} is back`);
  }
});

test('(a) the date · place line: the page’s own facts, each opening its sheet on this page (PR5)', () => {
  // Server-rendered by the page, only placed by the shell.
  assert.match(PAGE, /factsSlot=\{\s*<DatePlaceLine\s+eventId=\{eventId\}\s+facts=\{shellFacts\}/);
  // PR5 (re-pointed 2026-10-13): no link away — each value opens its sheet here (`fact-line.tsx` → the lazy
  // `fact-sheets.tsx`, whose writes are the one draft door — `the-date-and-place-open-here.test.ts`). The line itself
  // still writes nothing: no input, no form, no action.
  assert.match(LINE, /<FactLine\b/);
  assert.doesNotMatch(LINE, /'use client'|'use server'|<input\b|<form\b|onClick=/);
  // Date and place appear ONCE in the shell — the line.
  assert.equal(takeoverBody().split('{factsSlot}').length - 1, 1);
  // The words come from the one pure module, from facts the page already read (the drafted date is planned on).
  const facts = PAGE.slice(PAGE.indexOf('const shellFacts'), PAGE.indexOf('const buildDayLabel'));
  assert.ok(facts.length > 0, 'shellFacts moved — re-anchor');
  // 📅 2026-11-13: the same event date, with its own last day and options (`event_dates_edit_2026-11-13`).
  assert.match(facts, /suppliersDateFact\(planDate, planPrecision, \{\s*endDate: ev\.event_end_date/);
  assert.match(facts, /pickVenueBookingRows\(venueRows\)/, 'the venue is no longer picked by the Event Hub’s own rule');
  assert.doesNotMatch(facts, /await |\.from\(/, 'the line grew a read of its own');
});

/* ── (b) one next step, from the state the page already read ──────────────── */

test('(b) the rows are derived by the one pure module from the page’s existing maps', () => {
  const block = PAGE.slice(PAGE.indexOf('const teamRowList'), PAGE.indexOf('const teamSlot'));
  assert.ok(block.length > 0, 'teamRowList moved — re-anchor');
  for (const source of [
    'depositStepByVendorId.get(',
    'reviewStatusByVendorId.get(',
    'lockBlockedByVendorId.get(',
    'standingsByVendorId[',
    'resolveBenchCardActions(',
    'row.lock_request_state',
    'row.status',
  ]) {
    assert.ok(block.includes(source), `the rows no longer read ${source} — a row would be guessing`);
  }
  assert.match(block, /teamRows\(facts, \{ eventId, lockHandshakeEnabled: isLockHandshakeEnabled\(\) \}\)/);
  // No row state is typed here: no literal action kinds in the page.
  assert.doesNotMatch(block, /kind: '(pay|lock|nudge|review)'/);
});

test('(b) the Booked body draws the rows the one module decided, and a verb calls the action that already ships', () => {
  // The page hands the body its own rows and facts; the slot makes the money reads.
  assert.match(PAGE, /const teamSlotWith = \([^)]*\) => \(\s*<BookedSlot\s+eventId=\{eventId\}\s+rows=\{teamRowList\}\s+facts=\{bookedFacts\}/);
  // …and it IS My list's Booked row (3 Dec 2026, drawing S7): mounted once, inside the list, nothing beside it.
  assert.match(PAGE, /bookedSlot=\{teamSlotWith\(null\)\}/);
  assert.doesNotMatch(PAGE, /MerkadoBudgetLens|budgetSlot=|\bteamSlot=\{/, 'the old lens or a second Booked mount is back on the page');
  assert.equal(PAGE.split('bookedSlot={').length - 1, 1, 'the booked rows are handed down more than once');
  const LIST = code('_components', 'my-list.tsx');
  // Drawn once, the first time the Booked row opens (its rows ask their own questions — never over the Find).
  assert.equal(LIST.split('{bookedSeen ? bookedSlot : null}').length - 1, 1, 'the Booked row draws the booked rows more than once, or before it is opened');
  assert.equal(LIST.split('bookedSlot').length - 1, 3, 'the booked rows are drawn somewhere else in My list');
  assert.equal(takeoverBody().split('{bookedSlot}').length - 1, 0, 'the shell draws a second booked body beside My list');
  // Booked is just the team (owner 2026-11-02): the body is handed no parts, and the Budget is Home's own page — the
  // small block no longer sits under the rows.
  assert.doesNotMatch(PAGE, /parts=\{bookedPartList\}|bookedParts\(/, 'Booked is handed its old parts again');
  assert.match(
    SLOT,
    // 📍 the call times and the chapters (Where) come from ONE Schedule read (owner 2026-11-01).
    /bookedView\(\{\s*rows,\s*facts,\s*money: list\.suppliers,\s*moneyHidden,\s*plans,\s*rooms,\s*dateChange: dateChange\.ok \? dateChange\.view : null,\s*callTimes: schedule === undefined \? undefined : schedule === null \? null : schedule\.callTimes,\s*(?:marks,\s*)?(?:crewCalls,\s*)?chapters: scheduleChapters,\s*(?:tradeChapters: trade\.ok \? trade\.byCategory : null,\s*)?\}\)/,
  );
  assert.match(SLOT, /buildBudgetList\(money\)/, 'the body totals money itself instead of reading the one list');
  // A SERVER body around client rows; which verbs a row has is the module's answer.
  assert.doesNotMatch(BODY, /'use client'/, 'the Booked body became a client component');
  assert.match(ROW, /\{verbs\.map\(draw\)\}/);
  assert.match(ROW, /data-booked-verbs=\{verbs\.map\(\(v\) => v\.key\)\.join\(' '\)\}/);
  // Every write is somebody else's shipped action — nothing is written here.
  for (const shipped of ['contactShortlistVendor(', '<WithdrawAskButton', '<CancelBookingButton', 'loadSelfAddedSupplier(', '<NewManualVendorModal']) {
    assert.ok(ROW.includes(shipped), `the row no longer goes through ${shipped}`);
  }
  for (const src of [BODY, ROW, SLOT]) {
    assert.doesNotMatch(
      src,
      /finalizeVendor|recordDeposit|logPayment|logScheduledPayment|cancelBookingAsHost|withdrawVendorLockRequest|revertVendorToConsidering|\.insert\(|\.update\(|\.delete\(/,
      'a second booking path, or a second writer of a payment / a cancellation',
    );
  }
  // Nothing opens before their yes: a waiting row is never handed a row's own verbs.
  const waiting = ROW.slice(ROW.indexOf('export function WaitingRowItem('));
  assert.ok(waiting.length > 0, 'WaitingRowItem moved — re-anchor');
  assert.match(waiting, /verbs=\{row\.verbs\}/);
  assert.doesNotMatch(waiting, /depositStepHref|workspace|CreditCard/);
});

/* ── (c) a refused read is said, not drawn as nobody ─────────────────────── */

test('(c) the page reads the team MEASURED and stops on a refusal with "Couldn’t load"', () => {
  assert.match(PAGE, /readEventVendorsMeasured\(supabase, eventId\)/);
  assert.doesNotMatch(PAGE, /fetchEventVendors\(/, 'the throwing reader is back on this page');
  const guard = PAGE.indexOf('if (!vendorsRead.measured)');
  assert.ok(guard > -1, 'no refusal branch');
  const branch = PAGE.slice(guard, PAGE.indexOf('const vendors = vendorsRead.rows;'));
  assert.match(branch, /kind: 'unreadable'/);
  assert.match(branch, /return \(/, 'the refusal must RETURN before anything is built from zero rows');
  // Nothing on the page may be built from the rows before the refusal is checked.
  assert.ok(
    PAGE.indexOf('buildPlanBudgetModel(') > guard && PAGE.indexOf('teamRows(') > guard,
    'a surface is built from the rows before the refusal branch',
  );
});

test('(c) a refused EVENT read says so on the line — never "Pick your date"', () => {
  const facts = PAGE.slice(PAGE.indexOf('const shellFacts'), PAGE.indexOf('const buildDayLabel'));
  assert.match(facts, /if \(eventCtx\.error \|\| !ev\) return null;/, 'a refused read would be drawn as an unset date');
  const unreadable = LINE.slice(LINE.indexOf('if (!facts)'), LINE.indexOf('const { date, place } = facts;'));
  assert.match(unreadable, /Couldn’t load your date and place\./);
  assert.doesNotMatch(unreadable, /Pick your date|Pick the place|recordFieldHref/);
});

test('(c) the Booked body says "Couldn’t load your suppliers" for unreadable, and "nothing booked" only for a measured zero', () => {
  const split = BODY.indexOf('const { waiting, booked, unpriced, needWhere = 0 } = state.view;');
  assert.ok(split > -1, 'the body no longer splits the refused read from the view — re-anchor');
  const unreadable = BODY.slice(BODY.indexOf("state.kind === 'unreadable'"), split);
  assert.match(unreadable, /Couldn’t load your suppliers/);
  assert.match(unreadable, /retryHref/);
  assert.match(unreadable, /return \(/, 'the refusal must RETURN before a list is drawn from nothing');
  assert.doesNotMatch(unreadable, /BOOKED_EMPTY|Nothing booked/);
  const view = BODY.slice(split);
  assert.match(view, /booked\.length === 0 \? \([\s\S]{0,200}\{BOOKED_EMPTY\}/);
  // A count a person reads is printed through formatCount.
  // 📌 Booked is one set (walkthrough 29 Nov, item 4): the count is every booked row, as Home and Build count; a yes
  // still owed its first payment keeps its "Pay" pill (Q10) and is said beside it.
  assert.match(view, /\{formatCount\(booked\.length\)\} booked/);
  assert.doesNotMatch(view, /booked\.filter\(\(r\) => r\.pill\.text === BOOK_STATUS_BOOKED\)\.length\)\} booked/);
  assert.match(view, /\{formatCount\(waiting\.length\)\} asked/);
});
