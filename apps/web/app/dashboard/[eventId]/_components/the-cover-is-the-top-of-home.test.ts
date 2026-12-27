/**
 * ☀ THE COVER IS THE TOP OF HOME — nothing renders above it; every prompt is a line of the Today list (owner
 * 2026-10-29, verbatim, over a phone screenshot of his Home: *"The popup for the access and other popups above the
 * header can be presented better"*).
 *
 * What he saw: above the cover band ("WEDDING · DECEMBER 18, 2026 / Indalecio & Claire / ⚙") sat a plain block —
 * "Your coordinator has joined — what can they do? ⓘ … [Limited] [Full access]" — and four prompts in all could stack
 * there (the coordinator's access, access requests, a date change, "Event day soon"). They are now `HomeTodayItem`
 * lines UNDER the cover, first in the Today list.
 *
 * Properties:
 *   1 · Home's first screen opens on the cover: `<HomeCoverBand` is the section's FIRST element, and the asks slot
 *       sits after it and before the Today line.
 *   2 · Home's page draws nothing visible before the phase branches except what has no box (tours, spotlights);
 *       the day-of console sits inside its branch (it has no cover); the four prompts live ONLY in `todayAsks`, which is
 *       handed to the first screen and otherwise drawn only where there is no cover.
 *   3 · Each prompt IS a Today line (`HomeTodayItem` / `TodaySheetItem`), never a tile of its own.
 *   4 · The coordinator's line names the SHOP that joined — never the bare word "coordinator" — and the name is
 *       sought from every couple-readable source, the shop's own access request included (the live seat has no label).
 *
 * RE-AIMED 1 Dec 2026 (owner, *"Approve it"* on the simpler event dashboard — drawing
 * `prototypes/event_dashboard_simpler_2026-12-01/` T1 · T4): the card holds no Now strip (its item is the list's first
 * row), and the event day leads with the same mast and list — so on the day the asks are ROWS of that list too, and
 * `todayAsks` is drawn as lines only after the day (no list repeats them there). Nothing renders above the cover still.
 *
 * Sabotage (each run once, each went RED): moving `<CoordinatorLevelCard … />` back above the phase branch (2) ·
 * rendering `{asks}` before `<HomeCoverBand` (1) · the line's words set to a bare "Your coordinator joined" (4).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { stripComments } from '@/lib/strip-comments';

const WEB = join(__dirname, '../../../..');
const src = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const DIR = 'app/dashboard/[eventId]/_components';

// 🔁 The coordinator's Limited · Full ask RETIRED 2026-11-21 (booked = the ruled access): three prompts remain.
const ASKS = ['AccessRequestsDoorway', 'DateChangeDoorway', 'EventDayPrepCta'] as const;

/** Drawn before the phase branch, and why each may be: none of them puts a box above the cover. */
const NO_BOX_OR_NO_COVER: Readonly<Record<string, string>> = {
  MiniTour: 'a first-visit tour — an overlay, no box in the flow',
  Spotlight: 'a spotlight tour — an overlay, no box in the flow',
  AutoPreloadOnEventDay: 'renders null (a background pre-load)',
};

test('1 · the first screen opens on the cover; the asks sit under it, as rows of the one list', () => {
  const s = src(`${DIR}/home-first-screen.tsx`);
  const body = s.slice(s.indexOf('export function HomeFirstScreen('));
  const open = body.indexOf('<section data-home-first-screen');
  assert.ok(open > -1, 'the first screen lost its section');
  // 🖥 The 1280 board's first column wrapper may open the section (owner-approved 16 Nov 2026, drawing v13): it is
  // `display: contents` below 1280 — no box in the flow — and from 1280 it is the column the cover tops. Nothing else.
  const afterOpen = body.slice(open + 1).replace(/^[^>]*>\s*(\{\s*\}\s*)?<div className="contents xl:flex[^"]*" data-home-board-col="left">/, '>');
  const firstTag = afterOpen.match(/<([A-Za-z][\w.]*)/);
  assert.equal(firstTag?.[1], 'HomeCoverBand', `something renders above Home's cover: <${firstTag?.[1]}>`);
  const cover = body.indexOf('<HomeCoverBand');
  // RE-AIMED 20 Nov 2026 (Event Today, Focus shape): the asks are rows of the ONE list now (`HomeTodayList`, handed
  // `todayList`), so "the asks" is where that list is drawn — still under the cover, never above it.
  const asks = body.indexOf('<HomeTodayList ');
  assert.ok(asks > -1, 'the first screen lost the list that holds the asks');
  assert.match(body, /<HomeTodayList [^>]*bodies=\{todayList\?\.bodies\}/, 'the list is not handed the asks’ answers');
  assert.ok(asks > cover, 'the asks render above the cover');
  // 1 Dec 2026: no Now rides the card any more — its item is the list's first row (drawing T1).
  assert.equal(body.indexOf('<HomeToday '), -1, 'a Now strip is back on the card');
  const coverEnd = body.indexOf('/>', cover);
  assert.ok(asks > coverEnd, 'the asks render inside or above the event card');
});

test('2 · Home draws nothing above the cover; the prompts live only in todayAsks', () => {
  const page = src('app/dashboard/[eventId]/page.tsx');
  const ret = page.slice(page.indexOf('<LastSeenCapture page="home"'));
  // 🖥 The phase branch opens on the day's large-screen wrapper (tablet/desktop lane 4, 2026-11-13): the day-of console
  // and its asks moved INSIDE the branch, so they sit in the wide column — still the views with no cover.
  const branch = ret.indexOf('{dayOfActive ? (\n        <div data-home-day="on"');
  assert.ok(branch > 0, 'the phase branch moved — re-aim this guard at it');
  const before = ret.slice(0, branch);
  const dayOf = ret.slice(branch, ret.indexOf(') : afterActive && afterSummary ? (', branch));
  const afterAt = ret.indexOf(') : afterActive && afterSummary ? (', branch);
  const after = ret.slice(afterAt, ret.indexOf('{homeFirstScreen}', afterAt));
  for (const m of before.matchAll(/<([A-Z]\w*)/g)) {
    const tag = m[1]!;
    if (tag === 'LastSeenCapture') continue;
    assert.ok(tag in NO_BOX_OR_NO_COVER, `<${tag}> renders above Home's cover — make it a Today line (HomeTodayItem) instead`);
  }
  for (const tag of ['ReadyForNoSignal', 'DayOfModeGrid']) {
    assert.equal(ret.split(`<${tag}`).length - 1, 1, `<${tag}> is drawn more than once`);
    assert.ok(dayOf.includes(`<${tag}`), `<${tag}> is no longer the day-of console's alone`);
  }
  // The asks: in the todayAsks block, handed to the first screen, otherwise only where there is no cover.
  const block = page.slice(page.indexOf('const todayAsks = ('), page.indexOf('const homeFirstScreen = ('));
  for (const a of ASKS) {
    assert.equal(page.split(`<${a} `).length - 1, 1, `<${a}> is drawn more than once`);
    assert.ok(block.includes(`<${a} `), `<${a}> left the Today asks`);
  }
  assert.doesNotMatch(page, /CoordinatorLevelCard|coordinatorAsks/, 'the retired Limited · Full ask is back on Home');
  // RE-AIMED 20 Nov 2026: before the day the SAME asks are rows of the first screen's one list — worded from the very
  // reads the doorways above take (`eventTodayAsks`), handed in as `todayList`; the lines themselves are drawn only
  // where there is no cover.
  assert.match(page, /todayList=\{\{ asks: todayRows\.asks, bodies: todayRows\.bodies, putOffs: todayPutOffs, todayIso, inviteNames: toInviteNames\(guests\), done: todayDone, closed: planClosed \}\}/, 'the asks are not handed to the first screen as rows');
  // Worded by the event's one Today reader (`lib/event-today-read.server.ts`); the page hands its doorways the same reads (`todayRaw`).
  assert.match(page, /const accessAsks = todayRaw\.access;/);
  assert.match(src('lib/event-today-read.server.ts'), /eventTodayAsks\(\{\s*eventId,\s*access: accessAsks,\s*mood: moodAsks,\s*dateChange,/, 'the list’s asks are not the doorways’ own reads');
  for (const [door, read] of [['AccessRequestsDoorway', 'accessAsks'], ['MoodBoardAsksDoorway', 'moodAsks'], ['DateChangeDoorway', 'dateChange']] as const) {
    assert.match(block, new RegExp(`<${door} [^>]*read=\\{${read}\\}`), `<${door}> reads again instead of taking the page's one read`);
  }
  // Drawn where there is no cover: the day-of console, the after summary, and (as before lane 4) an After phase whose
  // summary could not be read — never ahead of the phase branch.
  assert.doesNotMatch(before, /todayAsks/, 'the Today asks render above the phase branch');
  // 1 Dec 2026 (drawing T4): the day leads with the first screen — the asks are rows of its list, never lines again.
  assert.match(dayOf, /<div data-home-day-now="" [^>]*>\s*(?:\{\s*\}\s*)*\{homeFirstScreen\}/, 'the day-of console does not lead with Today');
  assert.doesNotMatch(dayOf, /\{todayAsks\}/, 'the day draws the asks twice — as lines and as rows');
  assert.match(after, /<div data-home-day-now="" [^>]*>\s*\{todayAsks\}/, 'the after summary no longer leads with the Today asks');
  assert.match(ret, /\{afterActive \? todayAsks : null\}\s*<AutoPreloadOnEventDay[^>]*\/>\s*\{homeFirstScreen\}/, 'the unread-summary After lost its asks');
  assert.equal(page.split('todayAsks').length - 1, 3, 'todayAsks is drawn somewhere else');
});

test('3 · each prompt IS a Today line, never a tile of its own', () => {
  const files: Record<string, RegExp> = {
    [`${DIR}/access-requests-doorway.tsx`]: /<HomeTodayItem\b/,
    [`${DIR}/date-change-doorway.tsx`]: /<TodaySheetItem\b/,
    'app/_components/event-day-prep-cta.tsx': /<HomeTodayItem\b/,
  };
  for (const [f, re] of Object.entries(files)) {
    const s = src(f);
    assert.match(s, re, `${f} is not a Today line`);
    assert.doesNotMatch(s, /className="sn-tile/, `${f} still draws a tile`);
  }
  // The answer opens the house Sheet — the shared one.
  assert.match(src(`${DIR}/home-parts.tsx`), /import \{ Sheet \} from '@\/app\/_components\/sheet';/);
});

test('4 · the retired coordinator ask is gone from the code, not just hidden', () => {
  for (const f of ['coordinator-level-ask.tsx', 'coordinator-level-card.tsx']) {
    assert.throws(() => readFileSync(join(WEB, DIR, f), 'utf8'), `${f} came back`);
  }
  assert.doesNotMatch(src(`${DIR}/event-today-asks.tsx`), /CoordinatorLevel|levelTodayWords/, 'the Today list asks Limited · Full again');
});
