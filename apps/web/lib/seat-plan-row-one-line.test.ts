/**
 * 📏 THE GUESTS › SEATS TOP ROW IS ONE LINE AT 390 PX WHILE EDITING (controller ruling, 3 Dec 2026, seat plan PR B).
 * While the plan is edited the row holds only Guests|Seats · the save chip · Done · the seat-plan ⚙. Share, the Guests ⓘ
 * and the Guests ⚙ step aside, and Done brings them back. Live walk at 390 px: the row was two lines with all seven.
 * 🏪 Same ruling: in the Room step while editing, a booked supplier's booth is selected by a tap (size, move), and its
 * card is one press from the selection. Outside editing a tap still opens the card.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');
const ed = read('../app/dashboard/[eventId]/seating/_components/seating-editor.tsx');
const gs = read('../app/dashboard/[eventId]/guests/_components/guests-screen.tsx');

test('while editing, Share steps aside and the seat-plan ⚙ stays', () => {
  assert.match(ed, /const stepEditing = stepsOn && canEdit && !isVenue;/);
  // 📐 F (owner 12 Dec 2026; the controller's ruling on E): Share & print is the seat-plan ⚙'s last group, so no round
  // ever stands beside ⚙ — the row is one line while editing and at rest.
  assert.match(ed, /<SeatPlanToolRounds\s+settings=\{\s*<>\s*\{seatSettings\}\s*<MenuDivider \/>\s*\{seatShare\}\s*<\/>\s*\}\s*\/>/);
  assert.doesNotMatch(ed, /share=\{[^}]*seatShare\}/, 'Share is a second round beside ⚙ again');
});

test('the plan tells the Guests row it is being edited, and the ⓘ and Guests ⚙ step aside until Done', () => {
  assert.match(ed, /registerSeats\(\{ mode: studioView, setMode: [^}]*\}?[^)]*editing: stepEditing, confirmLeave: \(go\) => askLeaveRef\.current\(go, \{ view: true \}\) \}\);/);
  assert.match(ed, /\}, \[registerSeats, studioView, show3D, stepEditing\]\);/, 'Done would not bring them back');
  assert.match(gs, /setSeatEditing\(api\.editing === true\);/);
  assert.match(gs, /if \(!api\) \{\s*setSeatEditing\(false\);/, 'leaving the plan would keep them hidden');
  assert.match(gs, /const editingSeats = gview === 'seats' && seatEditing;/, 'another view would lose its ⓘ and ⚙');
  assert.match(gs, /\{props\.info && !setup && !selectMode && !editingSeats \?/);
  // (📐 F: on the Plan the Guests ⚙ steps aside for the plan's own, editing or not.)
  assert.match(gs, /\{setup && !editingSeats && !onPlan \? \(/);
});

test('a booked supplier’s booth: selected in the Room step while editing, its card otherwise', () => {
  assert.match(ed, /const roomPartsEditing = stepsOn && seatStep === 'room' && canEdit;/);
  assert.equal((ed.match(/roomOnly && !roomPartsEditing && (?:tap|d)\.kind === 'booth'/g) ?? []).length, 2, 'a tap and a drop-tap both decide');
  assert.match(ed, /roomOnly && boothHasSupplier\(b\) \? \(\s*<ActionButton tone="neutral" icon=\{Store\} label="Supplier"[^>]*onClick=\{\(\) => setBoothCardId\(b\.booth_id\)\}/);
});
