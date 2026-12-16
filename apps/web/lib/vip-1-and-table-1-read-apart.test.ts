/**
 * 🏷 "VIP 1" AND "TABLE 1" NEVER WEAR THE SAME SHORT NAME (full seating QA before the first wedding, 16 Dec 2026).
 * The room: six rounds "VIP 1" to "VIP 6" and sixteen "Table 1" to "Table 16". On the couple's 2D plan the two tables
 * that hold a 1 read "1A" and "1B" (Table 1 looked like a table called 1B); on the printed plan and the blank seating
 * sheet both read "1". Two different names that hold the same number now keep their own words: "V1" and "1".
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { planBadgeWorded, planTableBadges, type PlanBadgeTable } from '@/lib/plan-table-badges';
import { seatPlanPrintModel, unitPlanNames } from '@/lib/seat-plan-print';
import { blankSeatingUnits } from '@/lib/print-blank-seating';
import type { EventTableRow } from '@/lib/seating';

const row = (id: string, label: string, n: number): EventTableRow =>
  ({ table_id: id, public_id: id, event_id: 'e', table_label: label, table_type: 'round_10', capacity: 10, sort_order: n, x_pos: 10 + n, y_pos: 20, rotation_deg: 0, removed_seats: [], link_group_id: null, link_group_label: null }) as EventTableRow;
const ROOM: EventTableRow[] = [
  ...[1, 2, 3, 4, 5, 6].map((n) => row(`v${n}`, `VIP ${n}`, n - 1)),
  ...Array.from({ length: 16 }, (_, i) => row(`t${i + 1}`, `Table ${i + 1}`, 6 + i)),
];

test('the 2D plan: Table 1 is "1" and VIP 1 is "V1", every table its own', () => {
  const b = planTableBadges(ROOM as PlanBadgeTable[]);
  assert.equal(b.get('t1'), '1');
  assert.equal(b.get('v1'), 'V1');
  assert.equal(b.get('t6'), '6');
  assert.equal(b.get('v6'), 'V6');
  assert.equal(b.get('t16'), '16');
  assert.equal(new Set(b.values()).size, ROOM.length, `two tables read alike: ${[...b.values()].join(' ')}`);
});

test('a name that is only its number stays the number; a worded one keeps its initials', () => {
  assert.equal(planBadgeWorded('Table 1'), '1');
  assert.equal(planBadgeWorded('1'), '1');
  assert.equal(planBadgeWorded('VIP 1'), 'V1');
  assert.equal(planBadgeWorded('Principal Sponsors 9'), 'PS9');
  assert.equal(planBadgeWorded('Entourage'), 'E');
});

test('two tables under ONE name still take part letters, and a lone numbered name is left alone', () => {
  const b = planTableBadges([
    { table_id: 'a', table_label: 'Table 9', link_group_label: 'Table 9', sort_order: 0 },
    { table_id: 'b', table_label: 'Table 11', link_group_label: 'Table 9', sort_order: 1 },
    { table_id: 'c', table_label: 'Principal Sponsors 2', sort_order: 2 },
  ]);
  assert.equal(b.get('a'), '9A');
  assert.equal(b.get('b'), '9B');
  assert.equal(b.get('c'), '2');
});

test('the printed plan and the blank seating sheet: "V1" and "1", never "1" twice', () => {
  const model = seatPlanPrintModel({ tables: ROOM, assignments: [], guests: [], coupleRoles: new Set() });
  const label = new Map(ROOM.map((t) => [t.table_id, t.table_label]));
  const names = unitPlanNames(model.units, (id) => label.get(id) ?? '');
  const byLabel = new Map(model.units.map((u) => [u.label, names.get(u.key)]));
  assert.equal(byLabel.get('VIP 1'), 'V1');
  assert.equal(byLabel.get('Table 1'), '1');
  assert.equal(new Set(names.values()).size, ROOM.length);
  const shorts = blankSeatingUnits(model, ROOM, false).map((u) => u.short);
  assert.equal(new Set(shorts).size, ROOM.length, `the blank sheet's index reads alike: ${shorts.join(' ')}`);
  assert.ok(shorts.includes('V1') && shorts.includes('1'));
});

test('two units that still read alike print their full names', () => {
  const twins = [row('a', 'VIP 1', 0), row('b', 'Very 1', 1), row('c', 'Table 1', 2)];
  const model = seatPlanPrintModel({ tables: twins, assignments: [], guests: [], coupleRoles: new Set() });
  const label = new Map(twins.map((t) => [t.table_id, t.table_label]));
  const names = [...unitPlanNames(model.units, (id) => label.get(id) ?? '').values()];
  assert.deepEqual(names, ['VIP 1', 'Very 1', '1']);
});
