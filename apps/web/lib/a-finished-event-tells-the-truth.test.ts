import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { sortScheduleBlocks } from './schedule';
import { checklistPhaseLabel, CHECKLIST_PHASES, CHECKLIST_PHASES_SHORT } from './checklist';
import { buildCustomerMenuTree } from './customer-menu';

/**
 * a-finished-event-tells-the-truth.test.ts
 *
 * Four things a celebration that has already happened used to say, and no
 * longer does:
 *   1. an empty schedule on its very first open, because the page asked the
 *      database the SAME question twice in one render and Next answered the
 *      second one from memory;
 *   2. "This week" over a column of dates in the past, every one of them red;
 *   3. a menu entry called "Review" that opened a shop directory;
 *   4. a "7-day review window" that exists nowhere in the product.
 *
 * 🛡 Every source assertion below was mutation-checked BY OCCURRENCE COUNT —
 * the count is printed before and after in the PR body. Comments are stripped
 * before matching, because each fix carries a note quoting the string it
 * removed and a raw-source guard would pass on its own explanation.
 */

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..');
const code = (p: string) =>
  readFileSync(join(WEB, p), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '');

const SCHEDULE_PAGE = 'app/dashboard/[eventId]/schedule/page.tsx';
const SEED = 'lib/schedule-seed.server.ts';
const PLANNING_VIEW = 'app/dashboard/[eventId]/schedule/_components/preparation-agenda.tsx';
const TEAM_ROWS = 'lib/your-team-rows.ts';
const BOOKED_ROWS = 'lib/booked-rows.ts';
const VENDORS_PAGE = 'app/dashboard/[eventId]/vendors/page.tsx';
const SUMMARY = 'app/dashboard/[eventId]/_components/after/finished-event-summary.tsx';

// ── 1 · the schedule asks once ───────────────────────────────────────────────

test('the schedule page reads its blocks exactly once per render', () => {
  const page = code(SCHEDULE_PAGE);
  assert.equal(
    (page.match(/fetchScheduleBlocks\(/g) || []).length,
    1,
    'two identical reads in one render are ONE read — Next memoises the second, ' +
      'so the post-seed re-read is served the pre-seed answer',
  );
});

test('the seed hands back the rows it wrote, rather than a count to re-read', () => {
  const seed = code(SEED);
  assert.match(seed, /Promise<ScheduleBlockRow\[\]>/, 'it returns blocks, not a number');
  assert.match(seed, /insertScheduleBlocks\(admin, rows\)/, 'INSERT … RETURNING, via the module that owns the columns');
  assert.ok(
    !/fetchScheduleBlocks/.test(seed),
    'the seed must not re-read either — that is the same trap one file along',
  );
});

test('the column list stays PRIVATE — an exported one becomes a canonical list', () => {
  /*
    🪤 THE FIRST CUT EXPORTED IT AS `SCHEDULE_BLOCK_SELECT` so the seeder could
    name the same columns. `scripts/lint-dup-rule.ts` treats every exported
    `*_SELECT` / `*_COLUMNS` constant as the CANONICAL list for its table and
    reports narrower hand-typed selects against it — **108 findings in one CI
    run**, none of them defects. A guard that cries wolf 108 times teaches its
    reader to skim past the one time it is right. The list is private again and
    the seeder calls a function instead, so there is still exactly one copy.
  */
  const lib = code('lib/schedule.ts');
  assert.ok(!/export const \w*SELECT\b/.test(lib), 'do not export a *_SELECT constant from here');
  assert.match(lib, /export async function insertScheduleBlocks/, 'the writer is the shared thing');
  assert.match(lib, /\.select\(SELECT\)/, 'and it uses the one private list');
});

test('the seeded order is the order the database would have returned', () => {
  // Mirrors fetchScheduleBlocks: start_at ascending, then sort_order ascending.
  const rows = [
    { start_at: '2026-05-02T10:00:00Z', sort_order: 300 },
    { start_at: null, sort_order: 100 },
    { start_at: '2026-05-01T10:00:00Z', sort_order: 200 },
    { start_at: '2026-05-01T10:00:00Z', sort_order: 100 },
  ];
  assert.deepEqual(
    sortScheduleBlocks(rows).map((r) => [r.start_at, r.sort_order]),
    [
      ['2026-05-01T10:00:00Z', 100],
      ['2026-05-01T10:00:00Z', 200],
      ['2026-05-02T10:00:00Z', 300],
      [null, 100], // PostgREST puts NULLs last on an ascending order
    ],
  );
});

test('the comparator and the query still name the same two columns', () => {
  const lib = code('lib/schedule.ts');
  const fetchBody = lib.slice(lib.indexOf('export async function fetchScheduleBlocks'));
  assert.match(fetchBody.slice(0, 500), /\.order\('start_at', \{ ascending: true \}\)/);
  assert.match(fetchBody.slice(0, 500), /\.order\('sort_order', \{ ascending: true \}\)/);
});

// ── 2 · the checklist knows the day happened ────────────────────────────────

test('the to-do list asks the ONE lifecycle resolver, not a date comparison of its own', () => {
  // The Checklist merged into Planning Stage (owner 2026-11-01): the schedule page answers "did this happen" for it.
  const page = code(SCHEDULE_PAGE);
  // ⏱ The one clock (owner ruling, 10 Nov 2026): `eventClockNow(eventRow)` asks `getMenuLifecyclePhase` with the
  // venue's zone and the row's LAST day (`event_end_date` is in the row it is handed).
  assert.match(page, /const clock = eventClockNow\(eventRow \?\? \{ event_date: null \}\);/, 'one resolver decides "did this happen", app-wide');
  assert.match(page, /\.select\('event_id, event_date, event_date_precision, event_end_date,/, 'a celebration spanning days is over after its LAST day');
  assert.match(page, /eventIsOver=\{\s*clock\.menu === 'after'/, 'and the answer must reach the list');
});

test('"This week" is the only caption a finished event re-words — and it does', () => {
  const s1 = CHECKLIST_PHASES_SHORT.find((p) => p.id === 's1')!;
  assert.equal(checklistPhaseLabel(s1, 'hangout', false).label, 'This week');
  assert.equal(checklistPhaseLabel(s1, 'hangout', true).label, 'The week before');
});

test('every OTHER caption is event-relative and is left alone', () => {
  // "9–6 months before" is as true a year later as it was on the day it was
  // written. Re-wording those would be churn, not a fix.
  for (const p of [...CHECKLIST_PHASES, ...CHECKLIST_PHASES_SHORT]) {
    if (p.id === 's1') continue;
    assert.equal(
      checklistPhaseLabel(p, 'birthday', true).label,
      checklistPhaseLabel(p, 'birthday', false).label,
      `${p.id} changed wording after the event and had no reason to`,
    );
  }
});

test('a finished list drops the deadline word and the alarm colours', () => {
  const view = code(PLANNING_VIEW);
  const row = view.slice(view.indexOf('function PreparationRow'), view.indexOf('function preparationLegendWords') > 0 ? view.indexOf('function preparationLegendWords') : undefined);
  assert.match(row, /const overdue = !eventIsOver && /, 'nothing on a finished celebration is overdue');
  assert.match(row, /eventIsOver \? '' : relativeTag\(item\.daysFromNow\)/, 'the date, plainly — no "Nd overdue"');
  assert.match(row, /done \|\| eventIsOver \? 'text-ink\/40'/, 'no alarm colour after the day');
});

// ── 3 · "Review" has a destination ──────────────────────────────────────────

test('after the day, the Your Team tab lands on the team, not the bench', () => {
  // 🔄 Stage D (2026-09-29): the bar is the same five in every phase, so the
  // after-phase "Review" tab is the Your Team tab (key `explore`) — which,
  // after the day, still opens the team with its review chips.
  const after = buildCustomerMenuTree('EVT1', { phase: 'after' });
  const team = after.find((m) => m.key === 'explore');
  assert.ok(team, 'the after phase carries a Your Team entry');
  assert.equal(team!.href, '/dashboard/EVT1/vendors?tab=build');
});

test('the finished-event summary card lands there too, unless there is nobody', () => {
  const summary = code(SUMMARY);
  assert.match(summary, /summary\.suppliers === 0 \? `\$\{base\}\/vendors` : `\$\{base\}\/vendors\?tab=build`/);
});

test('the team list actually offers the review it invites — on the LIVE path', () => {
  // The chip used to exist ONLY on plan-budget-accordion.tsx, which renders
  // solely with BUDGET_BUILD_ENABLED=false. It had never been seen. 3 Dec 2026
  // (the Build tab left with the simplest-Suppliers drawing): the live path is
  // My list's Booked row → the shipped booked rows (`BookedSlot` → `bookedView`),
  // which read the review window off `teamRowOf` — the page's ONE review map.
  const team = code(TEAM_ROWS);
  assert.match(team, /if \(f\.reviewStatus === 'open'\)/);
  assert.match(team, /vendors\/\$\{f\.vendorId\}\/review/);
  const booked = code(BOOKED_ROWS);
  assert.match(booked, /team\.action\?\.kind === 'review'\) return withVerbs\(said\(team\.next, true\), verb\('review', \{ main: true \}\)\)/);
  /*
    🪤 SCOPED TO THE ROWS THE PAGE ACTUALLY HANDS MY LIST — a file-level match
    on `reviewStatus` would stay green while the page fed the booked rows a
    list built without it. The page's team rows carry the map, and those rows
    are the ones the Booked row opens.
  */
  const page = code(VENDORS_PAGE);
  assert.match(page, /reviewStatus: reviewStatusByVendorId\.get\(row\.vendor_id\) \?\? null/, 'a map nothing passes is a chip nobody sees');
  const slot = page.slice(page.indexOf('const teamSlotWith'));
  assert.match(slot.slice(0, slot.indexOf('/>')), /rows=\{teamRowList\}/);
  assert.match(page, /bookedSlot=\{teamSlotWith\(null\)\}/, 'My list no longer opens the booked rows');
});

test('the chip never uses the gold slot for text', () => {
  // `text-terracotta` is the atelier GOLD in this repo — 3.37:1 on the page,
  // below the 4.5:1 floor. The action colour lives in the `mulberry` slot.
  // The review verb is the 'brand' tone (`--color-mulberry`), never the gold.
  const booked = code(BOOKED_ROWS);
  const own = booked.slice(booked.indexOf('const OWN_WORDS'), booked.indexOf('};', booked.indexOf('const OWN_WORDS')));
  assert.match(own, /review: \{ label: 'Review', tone: 'brand' \}/, 'the review verb left the action colour');
  assert.ok(!/text-terracotta/.test(own), 'gold is not a text colour');
});

// 4 · the journey rail's After stage left with the rail itself (owner 2026-10-03: the
// stage line is dropped — the countdown is on the first screen).
