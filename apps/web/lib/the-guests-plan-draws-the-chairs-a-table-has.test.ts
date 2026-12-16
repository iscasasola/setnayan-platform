/**
 * the-guests-plan-draws-the-chairs-a-table-has.test.ts — A CHAIR TAKEN AWAY IS NOT DRAWN FOR THE GUEST (QA walk,
 * 16 Dec 2026). A round of 12 set to 10 chairs keeps `capacity` 12 and two `removed_seats`. The plan a guest sees on
 * the event hub ("Your table") and the Prints thumbnail (`seatPlanPreviewSvg`) drew a chair for every seat of the
 * table's SHAPE — 12 — while find-seat (`chairsAtTable`), the editor, the A3 print and both 3D rooms showed 10.
 *
 *   1 · THE PLAN DRAWS THE CHAIRS THE TABLE HAS — the same count find-seat says, each at its own seat's spot (a seat's
 *       number is its place; the chairs left do not move round to close the gap).
 *   2 · A FILLED CHAIR IS STILL ONE PER SEATED GUEST — a full table of 10 draws 10 filled chairs, none lost to a gap.
 *   3 · NO CHAIR REMOVED → THE PLAN IS WHAT IT WAS.
 *   4 · THE 3D ROOMS ALREADY READ THEM — the guests' room and the couple's hand `removedSeats` to the chairs, and the
 *       published scene carries them (checked here so the three pictures stay one count).
 *
 * Sabotage (each goes red): draw `g.seats` without the removed set · fill by the seat's index (`k < taken`).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_FLOOR_PLAN, shapeHintFor, tableGeometry, type EventTableRow } from '@/lib/seating';
import { chairsAtTable } from '@/lib/find-your-seat';
import { seatPlanPreviewSvg } from '@/lib/seat-plan-preview-svg';

const round12 = (removed: number[]): EventTableRow =>
  ({ table_id: 't1', public_id: 'S89T-T1', event_id: 'e', table_label: 'Table 1', table_type: 'round_12', capacity: 12, removed_seats: removed, sort_order: 0, x_pos: 50, y_pos: 50, rotation_deg: 0 }) as EventTableRow;
const INK = '#1e2229';
const draw = (t: EventTableRow, seated: number) =>
  seatPlanPreviewSvg({ tables: [t], floorPlan: { ...DEFAULT_FLOOR_PLAN, entrance_enabled: false, dance_enabled: false }, seatedByTable: new Map([[t.table_id, seated]]), mode: 'moodboard', palette: [] });
/** The chairs of the one table: its small circles (the table's own top is the one circle with a fill-opacity). */
const chairs = (svg: string) => [...svg.matchAll(/<circle cx="([\d.-]+)" cy="([\d.-]+)" r="[\d.]+" fill="(#[0-9a-f]+)" stroke="#[0-9a-f]+" stroke-width="0\.5"\/>/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]), filled: m[3] === INK }));

test('1 · a round of 12 set to 10 chairs draws 10, each where its seat is', () => {
  const capped = round12([5, 11]);
  const whole = chairs(draw(round12([]), 0));
  const drawn = chairs(draw(capped, 0));
  assert.equal(whole.length, 12);
  assert.equal(drawn.length, chairsAtTable(capped), 'the plan and find-seat say one count');
  assert.equal(drawn.length, 10);
  assert.deepEqual(drawn, whole.filter((_, k) => k !== 5 && k !== 11), 'the ten chairs left stand at their own seats');
});

test('2 · a full table of 10 draws 10 filled chairs', () => {
  const drawn = chairs(draw(round12([5, 11]), 10));
  assert.equal(drawn.filter((c) => c.filled).length, 10);
  assert.equal(chairs(draw(round12([5, 11]), 7)).filter((c) => c.filled).length, 7);
});

test('3 · no chair removed: the plan is what it was; chairs that are not the table\'s are ignored', () => {
  const g = tableGeometry(shapeHintFor('round_12'), 12, false);
  assert.equal(chairs(draw(round12([]), 4)).length, g.seats.length);
  assert.equal(draw(round12([]), 4), draw({ ...round12([]), removed_seats: undefined } as EventTableRow, 4));
  assert.equal(draw(round12([]), 4), draw(round12([12, 40, -1]), 4), 'a seat the table never had removes nothing');
});

test('4 · the 3D rooms hand the removed chairs to the chairs they draw', () => {
  const WEB = process.cwd();
  const read = (...p: string[]) => readFileSync(join(WEB, ...p), 'utf8');
  for (const f of [['app', '[slug]', 'venue', '_components', 'guest-venue-3d.tsx'], ['app', '_components', 'plan3d', 'plan3d-scene.tsx'], ['app', 'dashboard', '[eventId]', 'seating', 'lab', '_components', 'seating-lab-3d.tsx']]) {
    assert.match(read(...f), /<InstancedChairs[\s\S]{0,400}removedSeats=\{table\.removedSeats\}/, `${f.at(-1)} draws no removed chair`);
  }
  assert.match(read('app', '_components', 'plan3d', 'instanced-chairs.tsx'), /const hidden = removedSet\.has\(i\)/);
  assert.match(read('lib', 'seating-3d.ts'), /removedSeats: t\.removedSeats \?\? \[\]/, 'the published scene\'s removed chairs reach the room');
  assert.match(read('app', 'dashboard', '[eventId]', 'seating', 'lab', '_components', 'seating-room.tsx'), /removedSeats: t\.removed_seats \?\? \[\]/, 'the couple\'s room reads them from the table');
});
