/**
 * the-guest-list-reads-to-its-end.test.ts — the one read behind the guest list, the seat plan, the invitations, the
 * exports and the counts carries every guest, and still asks once for an ordinary list.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { SupabaseClient } from '@supabase/supabase-js';
import { fetchGuestsByEvent, fetchGuestsByEventMeasured } from './guests';

/** Answers as the server does: at most 1,000 rows at a time, and the true total beside them. */
function server(howMany: number, opts: { refuseRequest?: number; goneAfter?: number } = {}) {
  const guests = Array.from({ length: howMany }, (_, i) => ({ guest_id: `g${i}`, first_name: 'Ana', last_name: 'Reyes', rsvp_status: 'attending' }));
  const asked: { orders: string[]; count: unknown }[] = [];
  const from = () => {
    let [a, b] = [0, 999];
    const seen = { orders: [] as string[], count: null as unknown };
    const q: Record<string, unknown> = {
      select: (_: string, o?: { count?: string }) => ((seen.count = o?.count), q),
      order: (col: string) => (seen.orders.push(col), q),
      range: (x: number, y: number) => (([a, b] = [x, Math.min(y, x + 999)]), q),
      then: (ok: (v: unknown) => unknown, no?: (e: unknown) => unknown) => {
        asked.push(seen);
        if (opts.refuseRequest === asked.length) return Promise.resolve({ data: null, error: { message: 'no' }, count: null }).then(ok, no);
        const rows = guests.slice(0, opts.goneAfter ?? howMany).slice(a, b + 1);
        return Promise.resolve({ data: rows, error: null, count: howMany }).then(ok, no);
      },
    };
    for (const k of ['eq', 'neq', 'is']) q[k] = () => q;
    return q;
  };
  return { db: { from } as unknown as SupabaseClient, asked };
}

test('1,001 guests are 1,001 guests, each of them once', async () => {
  const { db, asked } = server(1001);
  const list = await fetchGuestsByEventMeasured(db, 'e');
  assert.equal(list.measured, true);
  assert.equal(list.rows.length, 1001);
  assert.equal(new Set(list.rows.map((g) => g.guest_id)).size, 1001);
  assert.equal(list.stats.total, 1001);
  assert.equal(asked.length, 2);
  for (const a of asked) assert.deepEqual(a.orders, ['last_name', 'first_name', 'guest_id'], 'two pages need one fixed order');
});

test('an ordinary list is one request', async () => {
  for (const n of [0, 1, 300, 1000]) {
    const { db, asked } = server(n);
    assert.equal((await fetchGuestsByEventMeasured(db, 'e')).rows.length, n);
    assert.equal(asked.length, 1, `${n} guests`);
  }
});

test('a list that is not read to its end is an unread list, never a shorter one', async () => {
  for (const s of [server(1500, { refuseRequest: 2 }), server(1500, { goneAfter: 1000 }), server(3, { refuseRequest: 1 })]) {
    const list = await fetchGuestsByEventMeasured(s.db, 'e');
    assert.equal(list.measured, false);
    assert.deepEqual(list.rows, []);
  }
  assert.deepEqual(await fetchGuestsByEvent(server(1500, { refuseRequest: 2 }).db, 'e'), []);
});
