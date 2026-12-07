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
const SETUP = read('../_components/guest-setup/guest-setup-rows.tsx');
const ROW = stripComments(readFileSync(join(HERE, '..', '..', '..', '..', 'components', 'thumb-row.tsx'), 'utf8'));

test('1 · the row is Guests · Seats — Seats where the event has it, March only while open, no View ▾', () => {
  const at = SCREEN.indexOf('const placeOptions: PillOption<GuestsTop>[] = [');
  const opts = SCREEN.slice(at, SCREEN.indexOf('];', at));
  assert.ok(at > 0, 'the place options were not found');
  assert.match(opts, /\{ key: 'guests', label: GUESTS_TOP_LABEL\.guests \}/);
  assert.match(opts, /tops\.includes\('seats'\) && placeValue !== 'march' \? \[\{ key: 'seats' as const/, 'Seats is not on the row where the event seats anyone');
  assert.match(opts, /placeValue === 'march' \? \[\{ key: 'march' as const/, 'March is on the row while closed (it lives in ⚙)');
  assert.doesNotMatch(opts, /trail:|placeCount/, 'the place row carries counts again');
  assert.match(SCREEN, /const placeValue = topOfView\(gview\);/, 'the pressed word is not the place you are in');
  assert.doesNotMatch(SCREEN, /pinMenuOptions|pinnedMenuWords\(gview/, 'the retired View ▾ is back');
  assert.match(SCREEN, /data="guests-places"/);
  assert.match(SCREEN, /data-guests-place-word=""/, 'an event that seats nobody does not read just "Guests" (G4)');
});

test('2 · Map is Show & sort’s "Look"; the Map’s round lists the way back; Seats keeps its look round', () => {
  assert.match(SCREEN, /look=\{guestModes\.length > 1 \? \{ value: gview === 'map' \? 'map' : 'list', onPick: \(v\) => pickView\(v\) \} : null\}/, 'the sheet has no Look');
  assert.match(PANEL, /<FormRow data="filter-look" name="Look"/, 'the sheet does not draw the Look row');
  assert.match(PANEL, /\{ key: 'list', label:[^]*?\{ key: 'map', label:/, 'Look is not List · Map');
  assert.match(SCREEN, /extras: \[\.\.\.guestModes\.map\(\(o\) => \(\{ key: `look:\$\{o\.key\}`, label: o\.label, group: 'Look' \}\)\), \.\.\.addWays\]/, 'the Map has no way back to the List');
  assert.match(SCREEN, /k\.startsWith\('look:'\) \? pickView\(k\.slice\(5\) as GuestsView\)/);
  assert.match(SCREEN, /const lookKeys = gview === 'seats' \? seatModes\.map\(\(o\) => o\.key\)\.join\(\) : '';/, 'Guests grew a look round again');
  assert.match(SCREEN, /mark: 'data-guests-look',\s*opensUp: true,/, 'the Seats look round does not open upward');
  assert.match(SCREEN, /lookRound: lookMenu,/, 'the lens does not carry the look round');
  // 🎚 owner 6 Dec 2026: "don't make this a drop down. make this a 3-way selector" — the look is the house pill at the end
  // of the counts' line, never a dropdown round in the thumb row.
  assert.doesNotMatch(SEATS, /\.\.\.\(lens\.lookRound \? \[lens\.lookRound\] : \[\]\)/, 'the look is a dropdown round in the thumb row again');
  const looks = SEATS.slice(SEATS.indexOf('const seatCountsSlot ='), SEATS.indexOf('lens.countsSlot,', SEATS.indexOf('const seatCountsSlot =')));
  assert.match(looks, /<PillSelector\s+label=\{lens\.lookRound\.label\}\s+value=\{lens\.lookRound\.value\}/, 'the look is not the 3-way pill on the counts line');
  assert.match(looks, /label: SEAT_MODE_LABEL\[o\.key as SeatMode\]/, 'the pill does not wear the short words (List · 2D · 3D)');
  assert.doesNotMatch(MARCH, /lookRound/, 'March grew a look round');
  assert.match(ROW, /opensUp=\{r\.opensUp\}/, 'the thumb row drops the menu’s opensUp');
});

test('3 · March is the first row of Guests ⚙, only where the event has one; it opens the shipped March in place', () => {
  assert.match(SETUP, /<MarchRow \/>\s*(?:\{\s*\}\s*)?<ClusterHead name=\{GUESTS_SETTINGS_CLUSTERS\[0\]\} first=\{!marchHere\} \/>/, 'March is not at the top of ⚙');
  const row = SETUP.slice(SETUP.indexOf('function MarchRow('), SETUP.indexOf('function ClusterHead('));
  assert.match(row, /const openMarch = useOpenMarch\(\);\s*if \(!openMarch\) return null;/, 'the March row is drawn with no march to open');
  assert.match(row, /onClick=\{openMarch\}/);
  assert.match(SCREEN, /<OpenMarchContext\.Provider value=\{guestsViews\.includes\('march'\) \? openMarch : null\}>/);
  const open = SCREEN.match(/const openMarch = \(\) => \{([\s\S]*?)\n {2}\};/)?.[1] ?? '';
  assert.match(open, /openSettings\(false\);\s*pickView\('march'\);/, '⚙ › March does not close the sheet and open the March');
});

test('4 · Guests opens on its last look, and the March still tells its own walk count', () => {
  assert.match(SCREEN, /if \(v === 'list' \|\| v === 'map'\) lastGuestLook\.current = v;/, 'Guests forgets its last look');
  assert.match(SCREEN, /else if \(k === 'seats'\) chooseSeat\(seatMode\);/, 'Seats does not come back on its last look');
  assert.match(SCREEN, /const openGuests = \(\) => pickView\(guestModes\.some\(\(o\) => o\.key === lastGuestLook\.current\) \? lastGuestLook\.current : 'list'\);/);
  assert.match(MARCH, /useEffect\(\(\) => \{\s*reportWalks\?\.\(walkTotal\);\s*\}, \[reportWalks, walkTotal\]\);/, 'the March does not tell its walk count');
  assert.match(SCREEN, /reportWalks: setWalkCount,/);
});

/* 🖥 + ⚙ (batch 1 Dec 2026 — the two gaps the Guests build left open, both within the approved drawing):
   the desktop frame's "Search and Show & sort sit in the top row, since there is room", and G3's sheet line. */
test('5 · from 1024 the List’s search and Show & sort sit in the top row; the ⚙ line names March only where there is one', () => {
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
  // G3: "March, how guests get in, replies" — and without the word March where the event has no march (G4).
  assert.match(MENU, /guests: \{\s*door: 'first-row-gear',\s*sheet: 'Guests settings',\s*line: 'March, how guests get in, replies\.',/, 'the Guests ⚙ line is not the drawing’s');
  assert.match(MENU, /export const GUESTS_SHEET_NO_MARCH = \{\s*line: 'How guests get in, replies\.',/);
  assert.match(SCREEN, /<MenuSettingsButton menu="guests"[^>]*line=\{guestsViews\.includes\('march'\) \? undefined : GUESTS_SHEET_NO_MARCH\}/, 'an event with no march is told its ⚙ holds one');
});
