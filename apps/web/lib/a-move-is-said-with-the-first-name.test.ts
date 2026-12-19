/**
 * 🪪 A MOVE IS SAID WITH THE GUEST'S FIRST NAME, NEVER THEIR TITLE (full seating QA before the first wedding, 16 Dec 2026).
 * The couple keep their guests' titles. A guest shown as "Mr. Dennis Salazar" moved as "Mr. → Table 2 · seat 7", two
 * swapped as "Swap Mr. (VIP 1) with Mr. (Table 3)?" then "Swapped Mr. and Mr.", and the table sheet said "Move Mr.
 * here". The first word was read as the first name.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { assessSeatMove, movedFirstName } from '@/lib/seat-move-assess';

test('a title the name parser knows is skipped', () => {
  assert.equal(movedFirstName('Mr. Dennis Salazar'), 'Dennis');
  assert.equal(movedFirstName('Atty. Ana Cruz'), 'Ana');
  assert.equal(movedFirstName('Rev. Fr. Jose Cruz'), 'Jose');
  assert.equal(movedFirstName('Mrs.Yolanda Brondial'), 'Yolanda');
});

test('a name with no title is said as before', () => {
  assert.equal(movedFirstName('Dennis Salazar'), 'Dennis');
  assert.equal(movedFirstName('Maria Clara Santos'), 'Maria');
  assert.equal(movedFirstName('Tita Odette'), 'Tita');
  assert.equal(movedFirstName('Judge'), 'Judge');
  assert.equal(movedFirstName('Dr. and Mrs. Cruz'), 'Dr. and Mrs. Cruz');
});

test('a swap of two titled guests names them both', () => {
  const g = (id: string, name: string, table: string, seat: number) => ({ guest_id: id, name, seated_table_id: table, seat_number: seat, seat_locked: false, plus_one_of: null, seat_placed_by: null, seat_placed_at: null, group_id: null, seating_priority: null });
  const a = g('a', 'Mr. Dennis Salazar', 'v1', 0);
  const b = g('b', 'Mr. Bea Cruz', 't3', 0);
  const tables = new Map([
    ['v1', { table_id: 'v1', label: 'VIP 1', capacity: 10, removed_seats: [] }],
    ['t3', { table_id: 't3', label: 'Table 3', capacity: 10, removed_seats: [] }],
  ]);
  const res = assessSeatMove({ mover: a, target: { tableId: 't3', seat: 0 }, other: b, guests: [a, b], tables, keepApart: [], tierLabel: () => 'Family', now: new Date('2026-12-16T00:00:00Z') } as never);
  assert.equal(res.title, 'Swap Dennis (VIP 1) with Bea (Table 3)?');
});

test('the table sheet’s "Move … here" reads the same name', () => {
  const src = stripComments(readFileSync(join(process.cwd(), 'app/dashboard/[eventId]/seating/_components/seat-open-table.tsx'), 'utf8'));
  assert.match(src, /const firstOf = movedFirstName;/);
});
