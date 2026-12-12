/**
 * the-seat-plan-is-the-whole-phone.test.ts — owner, 10 Dec 2026: while Seats is open (every step) the app's top bar and
 * bottom nav step away on a phone; ✕ leaves and they come back; the desk is unchanged.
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

test('✕ is always on the Seats row — the way out while the bars are away', () => {
  const rounds = ED.slice(ED.indexOf('const seatToolRounds ='), ED.indexOf('const partsOnFloor ='));
  const x = rounds.indexOf('<LeaveClose onClick={lens.leaveSeats} />');
  const editGate = rounds.indexOf('canEdit && !isVenue');
  assert.ok(x > 0 && x < editGate, '✕ shows only while editing (no way out with the bars away)');
});

test('on a phone in Seats the row is ✕ · changes · Done · ⚙ — the menu and the counts leave it; the desk keeps its bar', () => {
  // Controller ruling 10 Dec 2026 (the six did not fit at 390: the menu slid under the counts and the ✕).
  assert.match(
    ROW_CSS,
    /@media \(max-width: 700\.98px\) \{\s*\.screen\[data-guests-screen='seats'\] \.face \{\s*display: none;\s*\}\s*\.screen\[data-guests-screen='seats'\] \.topRow \[data-guests-view-rounds\] \{\s*margin-left: auto;/,
    'the phone Seats row still carries the menu and the count doors',
  );
  // Owner, 10 Dec 2026 (DECISION_LOG 00ca91e8): a computer keeps the Setnayan app bar — full screen is phone-only. The bar
  // steps away only below 701, and nothing else hides it.
  assert.doesNotMatch(CSS, /@media \(min-width: (?:7\d\d|[89]\d\d|1\d{3})[^)]*\) \{\s*html\[data-chrome-away\] [^{]*fd-topwrap/, 'the app bar steps away on a computer');
  assert.doesNotMatch(SCREEN, /useChromeAway\(true\)/);
});
