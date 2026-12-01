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
  assert.match(SEATS, /\.\.\.\(lens\.lookRound \? \[lens\.lookRound\] : \[\]\),\s*guestsFilterMenu\(\{\s*view: 'seats'/, 'Seats does not seat the look round before Show');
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
