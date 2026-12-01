/**
 * GUARD — TODAY'S SIDE PANE ON A COMPUTER (owner 17 Nov audit of #7902, item 1; P1 drawing
 * `prototypes/supplier_desktop_main_2026-11-16/`, `.rp`).
 *
 *   1. The side pane holds, in the drawing's order: Next events → the numbers → the Shop block (with its three small
 *      cards after How is business) → Setnayan Verified — and comes after the work pane, so the phone's order is kept.
 *   2. The side pane's Next events and numbers are the SAME props the top draws (no second read), and the phone's copy
 *      sits in `data-today-top-only`.
 *   3. Below 1280 the pane draws nothing of its own and its computer-only parts are hidden; from 1280 it is column 2,
 *      sticky, and the top copy steps aside.
 *   4. Verified is claimed only once Setnayan has checked the papers (never while the pill says Checking), and links to
 *      the one paper place.
 *   5. The small cards come from the stats Today already read (`todayStatsOf`) — never a new request, never a 0 for an
 *      unread figure.
 *
 * Sabotage: move Verified above the Shop block (1 red) · hand the pane a different node than `nextEvents` (2 red) · drop
 * `position: sticky` (3 red) · show Verified while Checking (4 red) · type a figure into a small card (5 red).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const TSX = stripComments(readFileSync(join(import.meta.dirname, 'supplier-today-first-screen.tsx'), 'utf8'));
const STATS = stripComments(readFileSync(join(import.meta.dirname, 'today-stats.tsx'), 'utf8'));
const HOST = stripComments(readFileSync(join(import.meta.dirname, 'supplier-today-screen.tsx'), 'utf8'));
const CSS = stripComments(readFileSync(join(import.meta.dirname, 'supplier-frame.css'), 'utf8'));

const at = (s: string) => TSX.indexOf(s);

// Five tabs (owner 1 Dec 2026): Today is ONE list — it has no side pane, no Next events, no numbers, no Shop block and no
// Verified row (Next events → Clients · numbers and How is business → Shop › Business · Verified → Settings › Papers).
// What each test held is now held as "not drawn on Today"; the CSS rules (test 3) are left standing and still hold.

test('1 · there is no side pane on Today — no aside, no Next events, no numbers, no Shop block, no Verified row', () => {
  for (const gone of ['<aside data-today-side=""', 'data-today-side-only=""', 'data-today-coming-up', 'data-today-shop', 'label="How is business"', 'data-today-side-verified=""', 'data-today-top-only']) {
    assert.equal(at(gone), -1, `${gone} is drawn on Today again`);
  }
  assert.ok(at('data-today-needs=""') > 0, 'anti-vacuity: the one list is not drawn');
});

test('2 · the first screen takes no Next events and no numbers — nothing to copy into a side pane', () => {
  assert.doesNotMatch(TSX, /\bnextEvents\b|\bstats\b/, 'the first screen takes the Next events or the stats again');
  assert.doesNotMatch(HOST, /\bnextEvents\b|<TodayStats\b|<TodayNextEvents\b/, 'the host hands the screen Next events or the stats again');
});

test('3 · below 1280 the pane is contents and its own parts hidden; from 1280 it is column 2, sticky', () => {
  const depth = (i: number) => {
    const before = CSS.slice(0, i);
    return (before.match(/\{/g) ?? []).length - (before.match(/\}/g) ?? []).length;
  };
  const contents = CSS.search(/\[data-today-top-only\],\s*\[data-today-side\]\s*\{\s*display:\s*contents;/);
  const hidden = CSS.search(/\[data-today-side-only\],\s*\[data-today-side-verified\]\s*\{\s*display:\s*none;/);
  assert.ok(contents > 0 && depth(contents) === 0, 'the pane must be `display: contents` outside any media query');
  assert.ok(hidden > 0 && depth(hidden) === 0, 'the pane’s computer-only parts must be hidden outside any media query');
  const wide = CSS.slice(CSS.indexOf('@media (min-width: 1280px)'));
  const rule = wide.match(/\[data-today-first-screen\] > \[data-today-side\]\s*\{([^}]*)\}/);
  assert.ok(rule, 'no 1280 rule for the side pane');
  assert.match(rule[1] ?? '', /grid-column:\s*2/);
  assert.match(rule[1] ?? '', /position:\s*sticky/);
  assert.match(rule[1] ?? '', /top:\s*0/);
  // RE-AIMED ON PURPOSE (owner 19 Nov, on live Today: "remove the photo of that header" · "it was suppose to look like focus"; Today v3 part 1): the phone's copy moved UNDER the list, so it is
  // no longer a direct child of the first screen — the rule that steps it aside from 1280 matches it wherever it sits.
  assert.match(wide, /\[data-today-first-screen\] \[data-today-top-only\]\s*\{\s*display:\s*none;/, 'the top copy must step aside from 1280');
});

test('4 · Verified is not drawn on Today — its one home is Settings › Papers', () => {
  assert.doesNotMatch(TSX, /Setnayan Verified|RENEW_PAPERS_HREF|shop\.pill/, 'a Verified row (or the Shop pill it hangs on) is back on Today');
  assert.doesNotMatch(HOST, /Setnayan Verified|RENEW_PAPERS_HREF/);
});

test('5 · the counts are shown once, and not on Today: no second Opened · Asked · Booked, no How is business row (final check B4)', () => {
  assert.doesNotMatch(HOST, /TodayShopMinis|minis=/, 'the host still hands a second copy of the counts');
  assert.doesNotMatch(TSX, /data-today-side-minis|\bminis\b/, 'the side pane still draws the small cards');
  assert.doesNotMatch(STATS, /TodayShopMinis/);
  assert.doesNotMatch(CSS, /data-today-side-minis/);
  // How is business moved to Shop › Business — Today no longer opens it.
  assert.doesNotMatch(TSX, /How is business|shop#analytics/);
});
