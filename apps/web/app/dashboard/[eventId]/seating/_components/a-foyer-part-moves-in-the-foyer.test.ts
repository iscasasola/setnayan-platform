/**
 * a-foyer-part-moves-in-the-foyer.test.ts — owner, 6 Dec 2026, on the Cale-Ice plan: *"Still cannot move items in foyer"*.
 *
 * The foyer (the second room) sits below the hall, so its standing tables live at y 118–131 % of the canvas. The drag
 * clamped every pointer step to the hall (2–98 %) before handing it to the venue part, so a foyer standing table — and
 * a door on a foyer wall — was pulled back into the hall on every frame and never moved where the hand went.
 *
 *   1 · A dragged venue part takes the hall-and-foyer clamp (`inRooms`), not the hall-only one.
 *   2 · The save keeps a foyer position (stored places run −80…180 %).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { standingTablesOf } from '@/lib/seat-plan-engine/venue-parts';

const ed = readFileSync(join(__dirname, 'seating-editor.tsx'), 'utf8');

test('1 · a dragged venue part is clamped to the hall and the foyer, not the hall alone', () => {
  const a = ed.indexOf("} else if (d.kind === 'vpart') {");
  assert.ok(a > 0, 'the venue-part drag branch');
  const branch = ed.slice(a, ed.indexOf("} else if (d.kind === 'sign')", a));
  assert.match(branch, /const p = inRooms\(\);\s*moveVpart\(d\.id, p\.x, p\.y\);/);
  assert.doesNotMatch(branch, /moveVpart\(d\.id, x, y\)/, 'the hall-clamped x / y never reach a venue part');
});

test('2 · a standing table in the foyer keeps its place when saved', () => {
  // A live Cale-Ice foyer table.
  const [t] = standingTablesOf([{ id: 'foyer-standing-1', x: 20.823, y: 130 }]);
  assert.deepEqual({ x: t!.x, y: t!.y }, { x: 20.823, y: 130 });
});

/* 🛋 Owner, 6 Dec 2026: *"when foyer is picked, it should be editable on that area"*. */
test('3 · a picked foyer opens: every part standing in it drags at once, in any step', () => {
  assert.match(ed, /if \(selMarker\?\.kind === 'cocktail'\) setFoyerOpen\(true\);/, 'picking the foyer opens it');
  assert.match(ed, /else if \(!selMarker \|\| !standsInFoyer\(selMarker\.kind, selMarker\.id\)\) setFoyerOpen\(false\);/, 'picking a part in it keeps it open; anything else closes it');
  assert.match(ed, /const foyerHolds = \(kind: MarkerKind, id: string \| null\): boolean => roomOnly && foyerOpen && standsInFoyer\(kind, id\);/);
  assert.match(ed, /: foyerHolds\(kind, id\) \? 'drag' : press;/, 'a part in the open foyer drags without a pick first');
  const holds = ed.slice(ed.indexOf('const standsInFoyer = '), ed.indexOf('const [foyerOpen, setFoyerOpen]'));
  for (const k of ["kind === 'booth'", "kind === 'sign'", "kind === 'speakers'", "v.kind === 'door'", "v.kind === 'standing'"]) assert.ok(holds.includes(k), `the foyer holds: ${k}`);
  for (const gate of [
    "if (stepsOn && seatStep !== 'room' && !foyerHolds('booth', boothId)) return onTapDown('booth', boothId)(e);",
    "if (stepsOn && seatStep !== 'room' && !foyerHolds('sign', signId)) return onTapDown('sign', signId)(e);",
    "if (stepsOn && seatStep !== 'room' && !foyerHolds('vpart', key)) return onTapDown('vpart', key)(e);",
    // ...and outside it the press is still a tap: the wrong step's part is picked and its menu says "Edit in Room".
  ]) assert.ok(ed.includes(gate), `the step gate lets an open foyer through: ${gate}`);
});
