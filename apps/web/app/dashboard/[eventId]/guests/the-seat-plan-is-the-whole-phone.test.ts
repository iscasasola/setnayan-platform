/**
 * the-seat-plan-is-the-whole-phone.test.ts — owner, 10 Dec 2026: while Seats is open (every step) the app's top bar and
 * bottom nav step away on a phone; leaving (since F, 12 Dec 2026: the Guests half of the switch) brings them back; the
 * desk is unchanged.
 *
 * It reuses the shipped `useChromeAway` (`html[data-chrome-away]`, drawn by `front-door.css` below 1024 / 701), and the
 * pinned row's offset (`shellBarShows`) learns that the bar is gone, so no 60 px gap is left where it was. ✕ is always on
 * the Seats row (the bars are the other way out, and they are away).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const root = process.cwd();
const read = (rel: string) => stripComments(readFileSync(join(root, rel), 'utf8'));
const SCREEN = read('app/dashboard/[eventId]/guests/_components/guests-screen.tsx');
const OFFSET = read('app/dashboard/[eventId]/guests/_components/use-shell-bar-offset.ts');
const ED = read('app/dashboard/[eventId]/seating/_components/seating-editor.tsx');
const CSS = readFileSync(join(root, 'app/_components/frontdoor/front-door.css'), 'utf8');
const ROW_CSS = readFileSync(join(root, 'app/dashboard/[eventId]/guests/_components/guests-screen.module.css'), 'utf8');

test('Seats steps the chrome away with the shipped hook, on every step', () => {
  assert.match(SCREEN, /import \{ useChromeAway \} from '@\/app\/_components\/nav\/use-chrome-away';/);
  assert.match(SCREEN, /useChromeAway\(gview === 'seats'\);/, 'Seats does not step the bars away');
  // The drawing stays the shipped one: below 1024 the bottom bar, below 701 the top bar; the desk keeps both.
  assert.match(CSS, /@media \(max-width: 1023\.98px\) \{\s*html\[data-chrome-away\] \[data-bottom-dock\]/);
  assert.match(CSS, /@media \(max-width: 700\.98px\) \{\s*html\[data-chrome-away\] \.fd\[data-chrome='app'\] \.fd-topwrap/);
});

test('the pinned row knows the bar is away (no gap where it was), and hears it change', () => {
  const shows = OFFSET.slice(OFFSET.indexOf('export function shellBarShows'), OFFSET.indexOf('export function lineShowingPx'));
  assert.match(shows, /document\.documentElement\?\.hasAttribute\('data-chrome-away'\) &&\s*bar\.closest\("\[data-chrome='app'\]"\) &&\s*window\.matchMedia\('\(max-width: 700\.98px\)'\)\.matches\s*\)\s*return false;/);
  assert.equal((OFFSET.match(/observe\(document\.documentElement, \{ attributes: true, attributeFilter: \['data-chrome-away'\] \}\)/g) ?? []).length, 2, 'a branch does not hear the bars go and come back');
});

/* 📐 F (owner 12 Dec 2026, "Approve F"; drawing PR #9007): the way out while the bars are away is the row's own switch —
   Guests | Plan stays on row 1 on every view and width, so the ✕ retired (and with it the 10 Dec phone row "✕ · changes ·
   Done · ⚙"): the changes chip and Done ride the Plan's row 2. */
test('a way out is always on the Plan’s row — the Guests half of the switch — while the bars are away', () => {
  assert.doesNotMatch(ROW_CSS, /\[data-guests-screen='seats'\] \.face \{\s*display: none;/, 'the switch is hidden on the Plan (no way out with the bars away)');
  assert.match(SCREEN, /else if \(gview === 'seats' \|\| gview === 'list' \|\| gview === 'map'\) openGuests\(\);/, 'the Guests half does not leave the Plan');
  const rounds = ED.slice(ED.indexOf('const seatToolRounds ='), ED.indexOf('const partsOnFloor ='));
  assert.doesNotMatch(rounds, /<LeaveClose /, 'a second way out (✕) is back beside the switch');
});
test('on a phone the Plan’s row is Guests | Plan · ⚙ — the counts leave it for row 2; the desk keeps its bar', () => {
  assert.match(ED, /const seatCountsSlot =\s*inGuests && lens\?\.countsSlot && !stepsOn/, 'the Plan portals its count doors into row 1 again');
  assert.match(ROW_CSS, /\.pinCounts:empty \{\s*display: none;/, 'an empty counts seat still takes the switch’s width');
  // Owner, 10 Dec 2026 (DECISION_LOG 00ca91e8): a computer keeps the Setnayan app bar — full screen is phone-only. The bar
  // steps away only below 701, and nothing else hides it.
  assert.doesNotMatch(CSS, /@media \(min-width: (?:7\d\d|[89]\d\d|1\d{3})[^)]*\) \{\s*html\[data-chrome-away\] [^{]*fd-topwrap/, 'the app bar steps away on a computer');
  assert.doesNotMatch(SCREEN, /useChromeAway\(true\)/);
});
