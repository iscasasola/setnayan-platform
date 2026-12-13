/**
 * 🔒 THE TOP ROW IS `GUESTS · SEATS`; MAP IS IN SHOW & SORT; MARCH IS IN ⚙ (owner 1 Dec 2026, "Approve it", DECISION_LOG
 * "SIMPLER EVENT DASHBOARD DRAWING APPROVED"; drawing `prototypes/event_dashboard_simpler_2026-12-01/` frames G1–G4).
 * It retires the 2026-10-29 view picker and the `View ▾` part of the 2026-10-30 one top row (the row and its ⚙ stand).
 *
 *   · The row names the PLACE as two words, Guests · Seats — Seats only where the event seats anyone (owner's answer 3);
 *     March is named on it only while it is open. No place menu, no counts inside it.
 *   · Guests' List · Map left the thumb row: the List's Show & sort has "Look: List · Map"; the Map's own round lists
 *     the same two (its way back). Seats keeps its look round (List · 2D · 3D), opening upward.
 *   · March is the first row of Guests ⚙ ("Plan the day"), only where the event has a march.
 *   · Guests opens on the look used last; the March still tells its walk count.
 *
 * 📐 F (owner 12 Dec 2026, "Approve F"; drawing PR #9007): the row became `Guests 34 | Plan` and March left ⚙ for
 * Show & sort's "Show as". Tests 1 and 3 (the row's words; March in ⚙) moved, stronger, to
 * `the-top-row-is-guests-and-plan.test.ts`; this file keeps what F did not change, re-aimed to its words.
 *
 * Renamed from `the-view-menu-is-places-and-looks.test.ts` (20 Nov), which it supersedes.
 * Sabotage (each seen red, then restored): March always on the row → 1 · `look` dropped from the sheet → 2 · the
 * MarchRow's `useOpenMarch` guard removed → 3.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => stripComments(readFileSync(join(HERE, rel), 'utf8'));
const SCREEN = read('_components/guests-screen.tsx');
const PANEL = read('_components/guests-filter-panel.tsx');
const SEATS = read('../seating/_components/seating-editor.tsx');
const MARCH = read('../launch/_components/details-march.tsx');
const LENS = read('_components/guests-lens.tsx');
const SETUP = read('../_components/guest-setup/guest-setup-rows.tsx');
const ROW = stripComments(readFileSync(join(HERE, '..', '..', '..', '..', 'components', 'thumb-row.tsx'), 'utf8'));

test('1 · the row names places only — no View ▾, no counts inside the switch (F: Guests | Plan, held in the-top-row-is-guests-and-plan)', () => {
  const at = SCREEN.indexOf('const placeOptions: PillOption<GuestsTop>[] = [');
  assert.ok(at > 0, 'the place options were not found');
  const opts = SCREEN.slice(at, SCREEN.indexOf('];', at));
  assert.doesNotMatch(opts, /trail:|placeCount/, 'the place row carries counts again');
  assert.doesNotMatch(SCREEN, /pinMenuOptions|pinnedMenuWords\(gview/, 'the retired View ▾ is back');
  assert.match(SCREEN, /data="guests-places"/);
  assert.match(SCREEN, /data-guests-place-word=""/, 'an event that seats nobody does not read just "Guests" (G4)');
});

test('2 · Map is Show & sort’s "Show as"; the Map’s round lists the way back; the Plan has ONE switch, not a look round', () => {
  assert.match(SCREEN, /look=\{showAs\.length > 1 \? \{ value: gview === 'map' \|\| gview === 'march' \? gview : 'list', options: showAs, onPick: \(v\) => pickView\(v\) \} : null\}/, 'the sheet has no Show as');
  assert.match(PANEL, /<FormRow data="filter-look" name="Show as"/, 'the sheet does not draw the Show as row');
  assert.match(PANEL, /list: \{ Icon: ListIcon, word: 'List' \},\s*map: \{ Icon: Network, word: 'Map' \},/, 'Show as is not List · Map');
  assert.match(SCREEN, /extras: \[\.\.\.guestModes\.map\(\(o\) => \(\{ key: `look:\$\{o\.key\}`, label: o\.label, group: 'Show as' \}\)\), \.\.\.addWays\]/, 'the Map has no way back to the List');
  assert.match(SCREEN, /k\.startsWith\('look:'\) \? pickView\(k\.slice\(5\) as GuestsView\)/);
  /* 🎚 THE ONE SWITCH (owner 10 Dec 2026): Seats' "List · 2D · 3D" pill on the counts line and the steps "Room · Tables ·
     People" are ONE switch, Room · Tables · People · 3D, drawn by the seat plan under the row (`seat-plan-steps.tsx`).
     The look round, its lens field and the counts-line pill are gone. */
  assert.doesNotMatch(SCREEN, /lookRound|lookMenu|seatModes/, 'Guests grew a look round again');
  assert.doesNotMatch(LENS, /lookRound/, 'the lens carries a look round again');
  assert.doesNotMatch(SEATS, /lens\.lookRound|data="seat-looks"|SEAT_MODE_LABEL/, 'the seat plan grew a second switch (List · 2D · 3D) again');
  assert.doesNotMatch(MARCH, /lookRound/, 'March grew a look round');
  assert.match(ROW, /opensUp=\{r\.opensUp\}/, 'the thumb row drops the menu’s opensUp');
});

test('3 · March is not in ⚙ any more (F): it is a "Show as", held in the-top-row-is-guests-and-plan', () => {
  // (#9006, 11 Dec, had made March ⚙'s last group, "Plan the day" — F, the next day, takes it out of ⚙ altogether.)
  assert.doesNotMatch(SETUP, /MarchRow|useOpenMarch|marchHere|PLAN_THE_DAY|data="march"/, 'March is back in ⚙');
  assert.doesNotMatch(SCREEN, /OpenMarchContext/, 'the screen still hands ⚙ a way to open the March');
  assert.match(SCREEN, /const showAs: GuestsShowAs\[\] = GUESTS_SHOW_AS\.filter\(\(v\) => guestsViews\.includes\(v\)\);/, 'March is not offered in Show as');
});

test('4 · Guests opens on its last look, and the March still tells its own walk count', () => {
  assert.match(SCREEN, /if \(v === 'list' \|\| v === 'map'\) lastGuestLook\.current = v;/, 'Guests forgets its last look');
  assert.match(SCREEN, /if \(k === 'plan'\) chooseSeat\(seatMode === 'list' \? '2d' : seatMode\);/, 'the Plan does not come back on its last look');
  assert.match(SCREEN, /const openGuests = \(\) => pickView\(guestModes\.some\(\(o\) => o\.key === lastGuestLook\.current\) \? lastGuestLook\.current : 'list'\);/);
  assert.match(MARCH, /useEffect\(\(\) => \{\s*reportWalks\?\.\(walkTotal\);\s*\}, \[reportWalks, walkTotal\]\);/, 'the March does not tell its walk count');
  assert.match(SCREEN, /reportWalks: setWalkCount,/);
});

/* 🖥 + ⚙ (batch 1 Dec 2026 — the two gaps the Guests build left open, both within the approved drawing):
   the desktop frame's "Search and Show & sort sit in the top row, since there is room", and G3's sheet line. */
test('5 · from 1024 the List’s search and Show & sort sit in the top row; the ⚙ line is settings only (F)', () => {
  const CSS = readFileSync(join(HERE, '_components', 'guests-screen.module.css'), 'utf8');
  const MENU = stripComments(readFileSync(join(HERE, '..', '..', '..', '..', 'lib', 'menu-settings.ts'), 'utf8'));
  // The SAME thumb row (one field, one ≡), on the List only, from the app's one desktop switch (`useIsDesktop`, lg 1024).
  assert.match(SCREEN, /const isDesk = useIsDesktop\(\);/);
  assert.match(SCREEN, /const thumbOnTop = isDesk && gview === 'list' && !selectMode;/, 'the top-row search reaches Select, Seats, March or the Map');
  const rowAt = SCREEN.indexOf('data-first-row="" data-guests-top-row=""');
  const row = SCREEN.slice(rowAt, SCREEN.indexOf('<MenuSettingsButton menu="guests"', rowAt));
  assert.match(row, /\{thumbOnTop \? \(\s*<div className=\{styles\.topThumb\} data-guests-top-thumb="">\s*\{thumbSeat\}\s*\{listOverlays\}\s*<\/div>\s*\) : null\}/, 'the desktop top row does not seat the thumb row');
  assert.ok(row.indexOf('data-guests-top-thumb') < row.indexOf('data-guests-view-rounds'), 'search and Show & sort do not come before Select · ⓘ · ⚙ (the desktop frame)');
  // …never twice: the thumb's own seat gives it up while it is on top.
  assert.match(SCREEN, /\) : thumbOnTop \? null : \(\s*thumbSeat\s*\)\}/, 'the thumb row is drawn twice on a desk');
  assert.match(SCREEN, /\{thumbOnTop \? null : listOverlays\}/);
  // Before the width is known (the server's render), the thumb's seat is held hidden at 1024 — no jump from the bottom.
  assert.match(SCREEN, /data-desk-top=\{gview === 'list' && !selectMode \? '' : undefined\}/);
  assert.match(CSS, /@media \(min-width: 1024px\) \{\s*\.lower\[data-desk-top\] \{\s*display: none;/);
  // F: March left ⚙, so G4's no-march line (#9006's words, 11 Dec) is the only line, for every event.
  assert.match(MENU, /guests: \{\s*door: 'first-row-gear',\s*sheet: 'Guests settings',\s*line: 'Guest list, replies\.',/, 'the Guests ⚙ line names March again');
  assert.doesNotMatch(MENU, /GUESTS_SHEET_NO_MARCH/, 'a second Guests ⚙ line is back');
});
