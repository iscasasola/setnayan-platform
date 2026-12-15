/**
 * the-plan-chairs-take-a-tap.test.ts — 🪑 GUESTS › PLAN: ADD, SWAP AND REMOVE AT A TABLE (owner, 14 Dec 2026: *"how do
 * hosts add, swap and remove guests at a table?"*). The R4 pieces — the guest's card (Remove · Swap), "Pick a guest", the
 * "Swap A (Table x) with B (Table y)?" question and "Clear this table" — were built and could NOT be reached from
 * Guests › Plan: there `roomOnly` is true, the chairs step aside, and nothing called `tapFace` / `tapBlank`.
 *
 *   1 · A chair's TAP reaches `tapFace` / `tapBlank`: every drawn chair (the far picture and the named chairs) carries
 *       `data-plan-chair-at`; the room reads a press that lifts where it went down on a chair (`chairUnder`) and hands it
 *       to `tapChair` → `planSeatAct` → `runPlanSeatAct` → `tapFace(guest)` / `tapBlank(table, seat)` — before the table
 *       under it. In view it takes Edit first (as "＋ Seat a guest" does) and lands once the plan is this person's.
 *   2 · The open table's sheet: Take off (✕) and Move (⇄) per seated guest, and "Clear this table" (its own ask).
 *   3 · A guest picked up: "Move to table…" (the shipped table picker), and a table tap moves them there.
 *   4 · A finger's lift: the click that follows is swallowed once, so it never closes the sheet the tap just opened
 *       (the serpentine's "touch tap missed"). The serpentine is named like a round table ("Open Table 2, 5 of 5 seated").
 *   5 · "Locked · Unlock to move" is said as a REFUSAL (`sayRefused` → the toast's bad tone), never with a ✓.
 *
 * SABOTAGE (each seen RED on origin/main, which has none of this, then GREEN here): `tapChair(chairHit)` removed from the
 * lift → 1 · `data-plan-chair-at` dropped from the far chairs → 1 · `onMove` dropped from the open table → 2 ·
 * `swallowTapClick()` removed → 4 · `sayRefused(SEAT_LOCKED_WORDS)` back to `setNotice(...)` → 5.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { stripComments } from './strip-comments';

const SEATING = join(dirname(fileURLToPath(import.meta.url)), '..', 'app', 'dashboard', '[eventId]', 'seating', '_components');
const ED = stripComments(readFileSync(join(SEATING, 'seating-editor.tsx'), 'utf8'));
const OPEN = stripComments(readFileSync(join(SEATING, 'seat-open-table.tsx'), 'utf8'));
const between = (from: string, to: string) => {
  const a = ED.indexOf(from);
  assert.ok(a > 0, `${from} is gone`);
  const b = ED.indexOf(to, a + from.length);
  assert.ok(b > a, `${to} is gone (after ${from})`);
  return ED.slice(a, b);
};

test('1 · a chair tapped on the plan reaches tapFace / tapBlank in Guests › Plan', () => {
  assert.match(ED, /const roomOnly = inGuests && !in3d && view === 'plan';/);
  // Every drawn chair says which seat it is: the far picture's chair AND the named chair.
  assert.match(ED, /<g key=\{i\} data-plan-chair-at=\{i\}>/, 'the far chairs do not say their seat');
  assert.equal((ED.match(/data-plan-chair-at=\{i\}/g) ?? []).length, 2, 'a chair drawing does not say its seat');
  // The room finds the chair under the tap — in 2D only, never while a whole table is armed, never in the Room step.
  const under = between('const chairUnder = ', 'const nearMissAt = ');
  assert.match(under, /if \(!roomOnly \|\| pickedGroupId \|\| linkFrom \|\| swapFrom \|\| addingTable\) return null;/);
  assert.match(under, /if \(stepsOn && !planLook && seatStep === 'room'\) return null;/, 'a chair takes a tap in the Room step');
  assert.match(under, /querySelectorAll\('\[data-plan-chair-at\]'\)/);
  assert.match(under, /guestId: occupantsFor\(t\)\[seat\]\?\.guest_id \?\? null/, 'the chair does not know who sits on it');
  // On the lift: a press that stayed put on a chair is the chair's, before the table's tap.
  const lift = between('const cp = chairPressRef.current;', 'const ft = floorTapRef.current;');
  assert.match(lift, /const chairHit =[\s\S]*?chairUnder\(e\.clientX, e\.clientY\)/);
  assert.match(lift, /if \(chairHit\) \{[\s\S]*?tapChair\(chairHit\);\s*\} else if \(tap && e[\s\S]*?runTap\(tap\)/, 'the table under a chair takes its tap');
  assert.match(ED, /chairPressRef\.current = pointersRef\.current\.size === 1 \? \{/, 'the press is not remembered');
  // A press on a chair lifts no table (no hold, no desktop drag of the table under it).
  assert.equal((ED.match(/if \(roomOnly && chairUnder\(e\.clientX, e\.clientY\)\) return;/g) ?? []).length, 2, 'a chair press lifts the table under it');
  // tapChair → planSeatAct → runPlanSeatAct → tapFace / tapBlank.
  const run = between('const runPlanSeatAct = ', 'function offWords(');
  assert.match(run, /if \(a\.kind === 'chair'\) return a\.guestId \? tapFace\(a\.guestId\) : tapBlank\(a\.tableId, a\.seat\);/);
  const chair = between('const tapChair = ', 'const moveToTable = ');
  assert.match(chair, /planSeatAct\(\{ kind: 'chair', \.\.\.c \}\)/);
  // In view: Edit first (the lock), then the act; refused → the shipped words, nothing waits.
  const act = between('const planSeatAct = ', 'const tapChair = ');
  assert.match(act, /if \(canEdit\) \{[\s\S]*?runPlanSeatAct\(a\);/);
  assert.match(act, /if \(!lockTakeable\(\)\) \{\s*sayEditFirst\(\);\s*return false;\s*\}\s*setEditThen\(a\);[\s\S]*?lock\.acquire\(\);/);
  assert.match(act, /runPlanSeatActRef\.current\(a\)/, 'the waiting act never lands once Edit is taken');
});

test('2 · the open table: Take off and Move per guest, and Clear this table', () => {
  const sheet = between('const lookTableSheet =', 'const onSelectViewRef');
  assert.match(sheet, /onUnseat: \(id\) => void planSeatAct\(\{ kind: 'off', guestId: id \}\)/);
  assert.match(sheet, /onMove: \(id\) => void planSeatAct\(\{ kind: 'move', guestId: id \}\)/);
  assert.match(sheet, /\{clearTablePart\(lookTableUnit\.lead\.table_id, \(\) => setLookTableKey\(null\), \(id\) => void planSeatAct\(\{ kind: 'clear', tableId: id \}\)\)\}/);
  // Take off is the People bar's own (`dropSeat` → unseated), and Clear is the shipped clearTable — nothing new on the server.
  const run = between('const runPlanSeatAct = ', 'function offWords(');
  assert.match(run, /dropSeat\(a\.guestId, \{ kind: 'unseated' \}\)/);
  assert.match(run, /if \(a\.kind === 'clear'\) return clearTable\(a\.tableId\);/);
  assert.match(run, /if \(refuseLocked\(a\.guestId\)\) return;[\s\S]*?setPickedId\(a\.guestId\);/, 'Move picks up a locked guest');
  // The shipped row draws the Move button with its name.
  assert.match(OPEN, /onMove\?: \(\(guestId: string\) => void\) \| null;/);
  assert.match(OPEN, /aria-label=\{`Move \$\{c\.guest\.name\}`\}/);
});

test('3 · a picked guest: Move to table… and a table tap move them', () => {
  assert.match(ED, /label="Move to table…" aria-haspopup="dialog" onClick=\{\(\) => openTablePicker\(pickedGuest\.guest_id\)\}/);
  assert.match(ED, /const tablePicker = peopleOn \|\| roomOnly \? \(/, 'the table picker is not drawn on the plan');
  assert.match(ED, /if \(roomOnly && pickedId\) return moveToTable\(t\.table_id\);/, 'a table tap does not move the picked guest');
  const move = between('const moveToTable = ', 'const comingUnseated = ');
  // The first free chair in walking order — the ONE chair order (lib/seat-plan-engine/chair-order.ts), never our own.
  assert.match(move, /freeChairsOf\(u\)\[0\]/, 'Move to table picks its chair in an order of its own');
  assert.match(move, /floorDrop\(\{ kind: 'guest', id: g\.guest_id, name: g\.name \}, \{ tableId: free\?\.tableId \?\? tableId, seat: null \}\)/);
  // …and the line it says numbers the chair the same way ("Ben → Table 3 · seat 10").
  const said = between('function noteSeated(', 'const runPlanSeatActRef = ');
  assert.match(said, /chairNo\(t\.table_id, seat\)/, 'the seat-here line numbers the chair its own way');
});

test('4 · a finger’s tap is not closed by its own click; the serpentine is named like a round table', () => {
  assert.match(ED, /if \(cp && e && e\.type === 'pointerup' && e\.pointerType !== 'mouse'\) swallowTapClick\(\);/);
  const eat = between('const swallowTapClick = ', 'const chairPressRef = ');
  assert.match(eat, /if \(!ev\.isTrusted\) return;\s*ev\.stopImmediatePropagation\(\);/);
  assert.match(ED, /return planLook \? `Open \$\{nm\}, \$\{formatCount\(shownFilled\)\} of \$\{formatCount\(shownCap\)\} seated` : `\$\{nm\} — drag to move`;/);
});

test('5 · Locked · Unlock to move is said as a refusal', () => {
  assert.doesNotMatch(ED, /setNotice\(SEAT_LOCKED_WORDS\)/, 'the locked line is said as a plain notice (it wears a ✓)');
  assert.ok((ED.match(/sayRefused\(SEAT_LOCKED_WORDS\)/g) ?? []).length >= 3, 'a locked refusal is not said as one');
  assert.match(ED, /const sayRefused = \(text: string\) => \{\s*setRefusedNotice\(text\);\s*setNotice\(text\);\s*setMoveNote\(null\);\s*setFloorNote\(null\);/);
});
