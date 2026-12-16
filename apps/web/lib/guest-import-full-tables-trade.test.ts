/**
 * guest-import-full-tables-trade.test.ts — 🔁 TWO GUESTS WHO TRADE FULL TABLES ARE BOTH MOVED (15 Dec 2026, building the
 * Cale-Ice upload from the venue's chart: 223 guests on 228 chairs, most tables full).
 *
 * The preview counts room after the WHOLE file's moves (`planSeatChanges`), so it says "Move from Table 1 to Table 2" and
 * "Move from Table 2 to Table 1" for two full tables. The writes then ran one guest at a time into an open chair
 * (`assignGroup` never evicts), so neither could go first: both were skipped, on every upload of the same file.
 * `writeSeatMoves` trades them through the seat plan's own swap.
 *
 *   1 · two full tables, one guest each way → both land, nobody is taken off a seat on the way;
 *   2 · three full tables in a ring → all three land;
 *   3 · a trade behind a move that has a chair: the chair first, no swap asked for;
 *   4 · the swap refused (a locked seat) → both stay exactly where they were, counted as skipped;
 *   5 · a guest who brings a +1 does not trade (the swap moves one chair for one) → left, counted;
 *   6 · the import action writes its seats through `writeSeatMoves`, with `assignGroup` and `swapSeats`.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { planSeatChanges, writeSeatMoves, type SeatChange, type SeatFileRow, type SeatWorld } from './guest-import-seats';

/** A room of full tables of `size`, table k holding guests `k-0 … k-(size-1)`. */
function room(tables: number, size: number) {
  const seats = new Map<string, { table: string; chair: number }>();
  for (let t = 1; t <= tables; t++) for (let i = 0; i < size; i++) seats.set(`${t}-${i}`, { table: `t${t}`, chair: i });
  const world = (): SeatWorld => ({
    tables: Array.from({ length: tables }, (_, k) => ({ table_id: `t${k + 1}`, shown: `Table ${k + 1}`, label: `Table ${k + 1}`, capacity: size })),
    seats: [...seats].map(([guest_id, s]) => ({ guest_id, table_id: s.table, seat_number: s.chair })),
    people: [...seats.keys()].map((guest_id) => ({ guest_id, name: guest_id, rsvp_status: 'attending' })),
  });
  let swaps = 0;
  let everUnseated = false;
  /** `assignGroup`, as the action calls it: the lowest open chair of that table, or nothing (it never evicts). */
  const seat = async (c: SeatChange) => {
    const unit = [c.guestId!, ...c.along].filter((id) => seats.get(id)?.table !== c.toTableId);
    const taken = new Set([...seats.values()].filter((s) => s.table === c.toTableId).map((s) => s.chair));
    if (size - taken.size < unit.length) return 'wait' as const;
    for (const id of unit) {
      let chair = 0;
      while (taken.has(chair)) chair++;
      taken.add(chair);
      seats.set(id, { table: c.toTableId!, chair });
    }
    return 'done' as const;
  };
  /** `swapSeats`: both chairs change hands in one write. */
  const swap = (ok: boolean) => async (a: string, b: string) => {
    if (!ok) return false;
    const sa = seats.get(a);
    const sb = seats.get(b);
    if (!sa || !sb) {
      everUnseated = true;
      return false;
    }
    seats.set(a, sb);
    seats.set(b, sa);
    swaps += 1;
    return true;
  };
  const row = (line: number, guest: string, cell: string): SeatFileRow => ({ line, name: guest, cell, guestId: guest });
  const chairsOk = () => {
    const seen = new Set<string>();
    for (const s of seats.values()) {
      const k = `${s.table}#${s.chair}`;
      if (seen.has(k) || s.chair >= size) return false;
      seen.add(k);
    }
    return seats.size === tables * size && !everUnseated;
  };
  return { seats, world, seat, swap, row, swapsDone: () => swaps, chairsOk };
}
const seatedAt = (w: SeatWorld) => new Map(w.seats.map((s) => [s.guest_id, s.table_id] as const));

test('1 · two guests who trade two full tables both land, and nobody loses a seat', async () => {
  const r = room(2, 10);
  const plan = planSeatChanges([r.row(2, '1-0', 'Table 2'), r.row(3, '2-0', 'Table 1')], r.world());
  assert.equal(plan.changes.length, 2, 'the preview accepts both moves');
  assert.equal(plan.problems.length, 0);
  const res = await writeSeatMoves(plan.changes, seatedAt(r.world()), { seat: r.seat, swap: r.swap(true) });
  assert.deepEqual(res, { done: 2, skipped: 0 });
  assert.equal(r.seats.get('1-0')!.table, 't2');
  assert.equal(r.seats.get('2-0')!.table, 't1');
  assert.ok(r.chairsOk(), 'every guest still holds one chair of their own');
});

test('2 · three full tables in a ring all land', async () => {
  const r = room(3, 10);
  const plan = planSeatChanges([r.row(2, '1-3', 'Table 2'), r.row(3, '2-4', 'Table 3'), r.row(4, '3-5', 'Table 1')], r.world());
  assert.equal(plan.changes.length, 3);
  const res = await writeSeatMoves(plan.changes, seatedAt(r.world()), { seat: r.seat, swap: r.swap(true) });
  assert.deepEqual(res, { done: 3, skipped: 0 });
  assert.deepEqual(['1-3', '2-4', '3-5'].map((g) => r.seats.get(g)!.table), ['t2', 't3', 't1']);
  assert.ok(r.chairsOk());
});

test('3 · an open chair is used first: no swap is asked for when the moves can go in order', async () => {
  const r = room(3, 10);
  r.seats.delete('3-9'); // Table 3 has one open chair
  const plan = planSeatChanges([r.row(2, '1-0', 'Table 2'), r.row(3, '2-0', 'Table 3')], r.world());
  const res = await writeSeatMoves(plan.changes, seatedAt(r.world()), { seat: r.seat, swap: r.swap(true) });
  assert.deepEqual(res, { done: 2, skipped: 0 });
  assert.equal(r.swapsDone(), 0);
  assert.deepEqual(['1-0', '2-0'].map((g) => r.seats.get(g)!.table), ['t2', 't3']);
});

test('4 · a refused swap leaves both where they were, counted as skipped', async () => {
  const r = room(2, 10);
  const before = JSON.stringify([...r.seats]);
  const plan = planSeatChanges([r.row(2, '1-0', 'Table 2'), r.row(3, '2-0', 'Table 1')], r.world());
  const res = await writeSeatMoves(plan.changes, seatedAt(r.world()), { seat: r.seat, swap: r.swap(false) });
  assert.deepEqual(res, { done: 0, skipped: 2 });
  assert.equal(JSON.stringify([...r.seats]), before);
});

test('5 · a guest who brings a +1 does not trade', async () => {
  const r = room(2, 10);
  const before = JSON.stringify([...r.seats]);
  const change = (guestId: string, from: string, to: string, along: string[]): SeatChange => ({ line: 2, name: guestId, kind: 'move', guestId, fromTableId: from, toTableId: to, along, words: '' });
  const res = await writeSeatMoves([change('1-0', 't1', 't2', ['1-1']), change('2-0', 't2', 't1', ['2-1'])], seatedAt(r.world()), { seat: r.seat, swap: r.swap(true) });
  assert.deepEqual(res, { done: 0, skipped: 2 });
  assert.equal(r.swapsDone(), 0);
  assert.equal(JSON.stringify([...r.seats]), before);
});

test('6 · the import action writes its seats through writeSeatMoves, with the seat plan’s own writes', () => {
  const src = readFileSync(join(process.cwd(), 'app/dashboard/[eventId]/guests/import/actions.ts'), 'utf8');
  const part = src.slice(src.indexOf('async function writeSeatPart('), src.indexOf('export async function importGuestsCsv('));
  assert.match(part, /await writeSeatMoves\(/);
  assert.match(part, /await assignGroup\(/);
  assert.match(part, /await swapSeats\(form\(\{ guest_a_id: guestA, guest_b_id: guestB \}\)\)/);
  assert.doesNotMatch(part, /\.from\('event_seat_assignments'\)/, 'the import never writes a seat row itself');
});
