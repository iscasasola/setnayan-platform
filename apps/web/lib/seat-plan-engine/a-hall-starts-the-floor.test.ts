/**
 * a-hall-starts-the-floor.test.ts — owner, 7 Dec 2026: *"a venue can create their floor plan templates… the vendors could
 * also prefill the seatplan so the guests can just fill up the chairs"* → "Yes, build it".
 *
 *   1 · A hall table keeps its chairs in the couple type that holds them (round · long · family head · half-moon).
 *   2 · Every table lands at the venue's spot and turn, in the venue's order; an unplaced one is left for the grid.
 *   3 · The room's size and every door come across; two doors on one spot are one door; the list stays ≤ 40.
 *   4 · The wiring: the page reads the hall only on an empty floor · the editor wires both buttons · the write rides
 *       `createTable` (no new server action), is lock-gated, refuses a floor with tables, reads the hall itself.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { hallFloorForEvent, hallTablesForEvent, hallTableType } from './hall-to-event';
import type { ShopAreaPlan } from './plan';

const hall: ShopAreaPlan = {
  areaId: 'pool-1',
  name: 'Grand Ballroom',
  room: { widthM: 30, lengthM: 20 },
  tables: [
    { id: 'u1', label: 'Table 1', shape: 'round', chairs: 10, chairsAtEnds: false, x: 20, y: 30, rotationDeg: 0 },
    { id: 'u2', label: 'Family', shape: 'long', chairs: 14, chairsAtEnds: true, x: 50, y: 15, rotationDeg: 90 },
    { id: 'u3', label: '', shape: 'half_moon', chairs: 6, chairsAtEnds: false, x: null, y: null, rotationDeg: 0 },
  ],
  doors: [
    { id: 'd1', kind: 'main', wall: 'front', along: 'middle' },
    { id: 'd2', kind: 'service', wall: 'back', along: 'left' },
    { id: 'd3', kind: 'main', wall: 'front', along: 'middle' },
  ],
};

test('1 · a hall table keeps its chairs in the couple type that holds them', () => {
  assert.equal(hallTableType('round', 8, false), 'round_8');
  assert.equal(hallTableType('round', 10, false), 'round_10');
  assert.equal(hallTableType('round', 12, false), 'round_12');
  assert.equal(hallTableType('long', 6, false), 'long_banquet_6');
  assert.equal(hallTableType('long', 10, false), 'long_banquet_10');
  assert.equal(hallTableType('long', 12, false), 'family_head_12', 'more chairs than a banquet seats');
  assert.equal(hallTableType('long', 8, true), 'family_head_12', 'chairs at the ends');
  assert.equal(hallTableType('long', 16, true), 'family_head_16');
  assert.equal(hallTableType('half_moon', 6, false), 'round_8');
  const [, fam] = hallTablesForEvent(hall);
  assert.equal(fam!.capacity, 14);
  const [over] = hallTablesForEvent({ ...hall, tables: [{ ...hall.tables[0]!, chairs: 15 }] });
  assert.equal(over!.table_type, 'round_12');
  assert.equal(over!.capacity, 12, 'a count above the type is capped at its most');
});

test('2 · every table lands at the venue spot and turn, in its order', () => {
  const rows = hallTablesForEvent(hall);
  assert.deepEqual(
    rows.map((r) => [r.table_label, r.sort_order, r.x_pos, r.y_pos, r.rotation_deg]),
    [
      ['Table 1', 0, 20, 30, 0],
      ['Family', 1, 50, 15, 90],
      ['Table 3', 2, null, null, 0],
    ],
  );
  assert.equal(rows[0]!.label_is_auto, true);
  assert.equal(rows[1]!.label_is_auto, false);
});

test('3 · the room size and every door come across', () => {
  const f = hallFloorForEvent(hall);
  assert.equal(f.venue_width_m, 30);
  assert.equal(f.venue_length_m, 20);
  assert.equal(f.entrance_enabled, true);
  assert.equal(f.service_entrance_enabled, true);
  assert.deepEqual(
    f.doors.map((d) => [d.kind, d.wall, d.at]),
    [
      ['main', 'bottom', 50],
      ['service', 'top', 20],
    ],
    'two doors on one spot are one door',
  );
  const many = hallFloorForEvent({ ...hall, doors: Array.from({ length: 60 }, (_, i) => ({ id: `d${i}`, kind: 'main' as const, wall: (['front', 'back', 'left', 'right'] as const)[i % 4]!, along: 'middle' as const })) });
  assert.ok(many.doors.length <= 40);
});

test('4 · the wiring: empty floor only, both buttons, one lock-gated write that reads the hall itself', () => {
  const web = join(__dirname, '..', '..');
  const page = readFileSync(join(web, 'app/dashboard/[eventId]/seating/page.tsx'), 'utf8');
  assert.match(page, /tables\.length === 0 \? readBookedHall\(createAdminClient\(\), eventId\)/, 'the hall is read only for an empty floor');
  assert.match(page, /venueHall=\{venueHall\}/);
  const ed = readFileSync(join(web, 'app/dashboard/[eventId]/seating/_components/seating-editor.tsx'), 'utf8');
  assert.match(ed, /onStartFromHall: startFromHall,\s*onStartEmpty: \(\) => setHallSkipped\(true\),/);
  assert.match(ed, /fd\.set\('from_hall', '1'\);/);
  const act = readFileSync(join(web, 'app/dashboard/[eventId]/seating/actions.ts'), 'utf8');
  assert.match(act, /if \(formData\.get\('from_hall'\) === '1'\) return startFromBookedHall\(formData\);/, 'rides createTable');
  assert.doesNotMatch(act, /export async function startFromBookedHall/, 'no new server action (route budget)');
  const fn = act.slice(act.indexOf('async function startFromBookedHall('), act.indexOf('export async function deleteTable'));
  const lock = fn.indexOf('assertSeatingLockHeld(');
  const empty = fn.indexOf('refused: HALL_REFUSED.notEmpty');
  const read = fn.indexOf('readBookedHall(createAdminClient(), eventId)');
  const write = fn.indexOf(".from('event_tables').insert(");
  assert.ok(lock > 0 && empty > lock && read > empty && write > read, 'lock → empty floor → read the hall → write');
});
