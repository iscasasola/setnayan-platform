/** A list read to its end keeps the order a couple knows: people as they were added, never by a random id. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { readWhole } from './read-whole';
import { fetchGroupMembershipsByEventMeasured } from './guests';
import { fetchAssignments } from './seating';
import { occupantsByChair } from './seat-plan-print';

type Row = Record<string, unknown>;
const cmp = (a: unknown, b: unknown) => (typeof a === 'number' && typeof b === 'number' ? a - b : String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0);

/** Sorts by the orders it is asked for, and by nothing else; at most 1,000 rows an answer. */
function server(rows: Row[]) {
  const from = () => {
    const by: string[] = [];
    let [a, b] = [0, 999];
    const q: Record<string, unknown> = {
      order: (c: string) => (by.push(c), q),
      range: (x: number, y: number) => (([a, b] = [x, Math.min(y, x + 999)]), q),
      then: (ok: (v: unknown) => unknown) => {
        const sorted = [...rows].sort((x, y) => by.reduce((r, c) => r || cmp(x[c], y[c]), 0));
        return Promise.resolve({ data: sorted.slice(a, b + 1), error: null, count: rows.length }).then(ok);
      },
    };
    for (const k of ['select', 'eq', 'is', 'neq']) q[k] = () => q;
    return q;
  };
  return { from } as unknown as SupabaseClient;
}

test('a guest’s first group is the one they were added to first', async () => {
  const m = (group_id: string, added_at: string, label: string) => ({ guest_id: 'g', group_id, added_at, guest_groups: { label } });
  const { memberships } = await fetchGroupMembershipsByEventMeasured(
    server([m('a9', '2026-01-03T00:00:00+00:00', 'Office'), m('z1', '2026-01-01T00:00:00+00:00', 'Reyes family'), m('b5', '2026-01-02T00:00:00.5+00:00', 'Batch 2010')]),
    'e',
  );
  assert.deepEqual(memberships.get('g'), ['z1', 'b5', 'a9']);
  const same = '2026-01-01T00:00:00+00:00';
  const once = await fetchGroupMembershipsByEventMeasured(server([m('a9', same, 'Office'), m('z1', same, 'Cousins')]), 'e2');
  assert.deepEqual(once.memberships.get('g'), ['z1', 'a9'], 'two groups ticked in one save follow the card’s list');
});

test('guests without a chair number take the free chairs in the order they were seated', async () => {
  const seat = (guest_id: string, assignment_id: string, day: number) => ({ guest_id, assignment_id, table_id: 't', seat_number: null, created_at: `2026-01-0${day}T00:00:00+00:00` });
  const seats = await fetchAssignments(server([seat('C', 'b', 3), seat('A', 'c', 1), seat('B', 'a', 2)]), 'e');
  const people = new Map(['A', 'B', 'C'].map((guest_id) => [guest_id, { guest_id }]));
  assert.deepEqual(occupantsByChair({ table_id: 't', capacity: 3, removed_seats: null } as never, seats, people).map((g) => g?.guest_id), ['A', 'B', 'C']);
});

/** The orders a screen's own guest list asks for, read off its source. */
function guestOrders(file: string, start: string): string[] {
  const src = readFileSync(join(process.cwd(), file), 'utf8');
  const at = src.indexOf(".from('guests')", src.indexOf(start));
  assert.ok(at > 0, file);
  return [...src.slice(at, src.indexOf('\n    ),', at)).matchAll(/\.order\('(\w+)'/g)].map((m) => m[1]!);
}

const LISTS = [
  ['app/dashboard/[eventId]/guests/checkin/page.tsx', 'export default'],
  ['app/dashboard/[eventId]/guests/souvenirs/page.tsx', 'export default'],
] as const;

for (const [file, start] of LISTS) {
  test(`${file}: one surname stays in the order it was added, over two pages too`, async () => {
    const orders = guestOrders(file, start);
    assert.deepEqual(orders, ['last_name', 'id']);
    const read = async (rows: Row[]) => {
      const { data } = await readWhole<Row>(() => orders.reduce((q, c) => q.order(c), server(rows).from('guests') as unknown as { order: (c: string) => never }) as never);
      return data!;
    };
    // Added A, B, C in one save (one time for all three); their guest ids sort C, A, B.
    const [A, B, C] = [['A', 'g2'], ['B', 'g3'], ['C', 'g1']].map(([first_name, guest_id], i) => ({ id: i + 1, guest_id, first_name, last_name: 'Santos', created_at: 'same' }));
    assert.deepEqual((await read([C!, B!, A!])).map((g) => g.first_name), ['A', 'B', 'C']);
    const many = Array.from({ length: 1001 }, (_, i) => ({ id: i, guest_id: `g${(i * 7919) % 1001}`, last_name: 'Santos', created_at: 'same' }));
    assert.deepEqual((await read([...many].reverse())).map((g) => g.id), many.map((g) => g.id), 'a row repeated or lost between two pages');
  });
}

test('the prints go by surname, then first name, as the parts of a long list are named, and end in the order added', () => {
  assert.deepEqual(guestOrders('lib/print-set.server.ts', 'export async function passGuestRows'), ['last_name', 'first_name', 'id']);
});
