/**
 * people-is-the-list.test.ts — THE SEAT PLAN HAS ONE SWITCH, AND PEOPLE IS THE LIST (owner, 10 Dec 2026).
 *
 *   1 · ONE SWITCH: Room · Tables · People · 3D, the house pill, no ✓ ticks, opening on the first step not done. The old
 *       "List · 2D · 3D" pill on the counts line and the Guests look round are gone; old links still land
 *       (`seat=list` → People, `seat=3d` → 3D, the bare address → the first step not done).
 *   2 · PEOPLE LEFT THE 2D PLAN: every way into People is the List; the 2D plan never draws the People step, never seats,
 *       and a guest picked in the List is not carried onto it. "Seat everyone for me" lands on the List.
 *   3 · 3D IS FOR LOOKING: no ＋, no filter and nothing over the thumb row on 3D; the side column cannot seat there (a
 *       name shows where they sit — the room's own Guide me); Done rides along only while 2D changes wait.
 *   4 · THE RAIL RULE: the place column goes on People and stays on Room, Tables and 3D; a row there only points (it
 *       opens the step that moves the piece) and never seats.
 *
 * Sabotage (each goes red): a second switch · a ✓ on the switch · People drawn on 2D · a table tap that seats on 2D ·
 * "Seat at…" or a group's seat button on 3D · ＋ on 3D · the place column on People · a place row that seats.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const here = join(process.cwd(), 'app/dashboard/[eventId]/seating/_components');
const ED = stripComments(readFileSync(join(here, 'seating-editor.tsx'), 'utf8'));
const STEPS = stripComments(readFileSync(join(here, 'seat-plan-steps.tsx'), 'utf8'));
const LIB = stripComments(readFileSync(join(process.cwd(), 'lib/seat-plan-steps.ts'), 'utf8'));
const between = (from: string, to: string) => ED.slice(ED.indexOf(from), ED.indexOf(to, ED.indexOf(from)));

test('1 · one switch, Room · Tables · People · 3D, no ticks, opening on the first step not done', () => {
  assert.match(STEPS, /<PillSelector label="Seat plan" value=\{stop\} options=\{options\} onPick=\{onStop\}/, 'the switch is not the house pill');
  assert.match(STEPS, /SEAT_STOPS\.map/);
  assert.doesNotMatch(STEPS, /Check|done\(|tick/, 'the switch wears ✓ ticks again');
  assert.match(LIB, /\{ key: '3d', label: '3D' \}/);
  // The second switch is gone from the counts line.
  assert.doesNotMatch(ED, /data="seat-looks"|lens\.lookRound|SEAT_MODE_LABEL/, 'the List · 2D · 3D pill is back');
  // It opens on the first step not done, keeping a look the address names.
  assert.match(ED, /seatStopFromLink\(details\?\.open3d \? '3d' : initialView === 'list' \? 'list' : null, \{/);
  assert.match(ED, /useState<'plan' \| 'list'>\(\(\) => \(stepsOn && openStop === 'people' \? 'list' : initialView\)\)/, 'opening on People does not open the List');
  assert.match(ED, /<SeatPlanSteps\s+chapter=\{chapterLine\(seatChapter\)\}\s+stop=\{seatStop\}\s+onStop=\{goStop\}/);
  const go = between('const goStop = ', 'const pickPlanView = ');
  assert.match(go, /if \(to === '3d'\) return onSelectView\('3d'\);\s*goStep\(to\);/);
});

test('2 · People is the List: the 2D plan never draws People, never seats, and Seat everyone lands on the List', () => {
  const sel = between('const onSelectView = ', 'const openTablePeople = ');
  assert.match(sel, /if \(target === 'list'\) setSeatStep\('people'\);/, 'the List is not People');
  assert.match(sel, /if \(seatStep === 'people'\) setSeatStep\('tables'\);\s*setPickedId\(null\);\s*setPickedGroupId\(null\);/, 'the 2D plan can show People, or carries a pick onto it');
  const step = between('const goStep = ', 'const goStepOrView = ');
  assert.match(step, /if \(to === 'people'\) onSelectView\('list'\);/, 'People is not the List');
  // The view goes first, so the step picked here has the last word.
  assert.ok(step.indexOf("onSelectView('list')") < step.indexOf('setSeatStep(to)'));
  const run = between('const runTap = ', 'const onHubPointerDown = ');
  assert.doesNotMatch(run, /seatStep === 'people'/, 'the 2D plan has a People branch again');
  assert.match(run, /if \(!stepsOn && pickedGroupId\) return seatGroupAt/, 'a table tap seats a group on the steps plan');
  assert.match(run, /if \(!stepsOn && pickedId\) \{/, 'a table tap seats a guest on the steps plan');
  const hub = between('const onHubPointerDown = ', 'const onMarkerPointerDown');
  assert.match(hub, /if \(stepsOn && seatStep !== 'tables'\) \{/, 'a picked guest lets a table press seat on the steps plan');
  assert.match(ED, /const tableFaded = stepsOn && roomOnly && seatStep === 'room';/, 'People still fades full tables on 2D');
  const draft = between('const buildDraft = ', 'const cyclePriority = ');
  assert.match(draft, /if \(stepsOn\) onSelectViewRef\.current\('list'\);/, '"Seat everyone for me" does not land on the List');
});

test('3 · 3D is for looking: only the search, nothing over the thumb row, no seating beside it', () => {
  assert.match(ED, /right=\{in3d \? \[\] : \[/, '3D grew ＋ or the filter');
  assert.match(ED, /const overThumb = in3d \? null : /, 'a bar rides over the 3D room');
  assert.match(ED, /canEdit && !isVenue && \(!in3d \|\| saveState !== 'saved'\) \?/, 'Done shows on 3D with nothing waiting');
  assert.match(ED, /onPick=\{\(\) => \(in3d \? showSeatIn3d\(g\) : togglePick\(g\)\)\}/, 'a name on 3D picks to seat');
  assert.match(ED, /trailing=\{!g\.seated_table_id && canEdit && !in3d \? seatAtMenu\(g\) : undefined\}/, '"Seat at…" on 3D');
  assert.match(between('const groupVerbs = ', 'setHiddenGroups'), /\{in3d \? null : \(/, 'a group can be seated from 3D');
  assert.match(between('const showSeatIn3d = ', 'const seatAtMenu = '), /setRoomGuide\(/, 'a name on 3D does not show where they sit');
});

test('4 · the rail rule: the place column goes on People; its rows only point', () => {
  assert.match(ED, /<SeatPlanPortal name="place" on=\{!\(stepsOn && seatStop === 'people'\)\}>/, 'the place column shows on People');
  // …and its column takes no room while it is empty (Guests › Seats draws the slot; seen at 1280 as a blank 240 px strip).
  const IN_GUESTS = stripComments(readFileSync(join(here, 'seat-plan-in-guests.tsx'), 'utf8'));
  assert.match(IN_GUESTS, /<SeatPlanSlot name="place" className=\{`hidden [^`]*lg:\[&:not\(:empty\)\]:flex /, 'an empty place column still takes room on People');
  const pick = between('const pickPlace = ', 'const placeList = ');
  const steps = pick.slice(pick.indexOf('if (stepsOn) {'), pick.indexOf('return;', pick.indexOf('if (stepsOn) {')));
  assert.match(steps, /onSelectView\('2d'\);\s*setSeatStep\(sel\.table \? 'tables' : 'room'\);/, 'a place row does not open the step that moves it');
  assert.doesNotMatch(steps, /seatGuestAtUnit|seatGroupAt/, 'a place row seats on the steps plan');
});
