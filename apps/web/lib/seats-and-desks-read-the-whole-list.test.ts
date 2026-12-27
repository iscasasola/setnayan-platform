/** Seats, the check-in desk and the souvenir desk read their lists to the END; a list that is not whole is a failed read. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { readWhole } from './read-whole';
import { fetchAssignments } from './seating';

const SEATS = Array.from({ length: 1001 }, (_, i) => ({ assignment_id: `a${i}`, table_id: `t${i % 101}`, guest_id: `g${i}`, seat_number: 1 + (i % 10), locked: null }));

/** At most 1,000 rows an answer, the true total beside them. */
function server(n: number, refuse = 0) {
  const s = { asked: 0 };
  const from = () => {
    let [a, b] = [0, 999];
    const q: Record<string, unknown> = {
      range: (x: number, y: number) => (([a, b] = [x, Math.min(y, x + 999)]), q),
      then: (ok: (v: unknown) => unknown) => {
        s.asked += 1;
        const no = { data: null, error: { message: 'refused', code: '42501' }, count: null };
        return Promise.resolve(s.asked === refuse ? no : { data: SEATS.slice(0, n).slice(a, b + 1), error: null, count: n }).then(ok);
      },
    };
    for (const k of ['select', 'eq', 'order']) q[k] = () => q;
    return q;
  };
  return { s, db: { from } as unknown as SupabaseClient };
}

test('the seat plan reads 1,001 seats; 300 are one request', async () => {
  const long = server(1001);
  const seats = await fetchAssignments(long.db, 'e');
  assert.equal(new Set(seats.map((x) => x.guest_id)).size, 1001);
  assert.equal(seats[0]!.locked, false);
  assert.equal(long.s.asked, 2);
  const usual = server(300);
  assert.equal((await fetchAssignments(usual.db, 'e')).length, 300);
  assert.equal(usual.s.asked, 1);
});

test('a second page that is refused is a failed read, with the server’s own code', async () => {
  await assert.rejects(fetchAssignments(server(1001, 2).db, 'e'), /fetchAssignments failed: refused/);
  const read = await readWhole(() => (server(1001, 1).db.from('x') as unknown as Parameters<typeof readWhole>[0] extends () => infer Q ? Q : never));
  assert.deepEqual([read.data, read.error?.code], [null, '42501']);
  const uncounted = await readWhole(() => ({ range: async () => ({ data: [], error: null, count: null }) }));
  assert.equal(uncounted.data, null, 'a query without a count proves nothing');
  assert.ok(uncounted.error);
});

test('every list a desk draws goes through it, with a count and a fixed order', () => {
  const D = 'app/dashboard/[eventId]/guests/';
  for (const [file, tables] of [
    [`${D}checkin/page.tsx`, ['guests', 'event_seat_assignments', 'guest_checkins', 'guest_souvenir_claims']],
    [`${D}souvenirs/page.tsx`, ['guests', 'event_seat_assignments', 'guest_souvenir_claims']],
    ['lib/seating.ts', ['event_seat_assignments']],
    ['lib/table-auto-name.server.ts', ['guests', 'event_seat_assignments']],
    ['lib/home-moved-lines.server.ts', ['event_seat_assignments']],
    ['lib/print-set.server.ts', ['event_seat_assignments']],
    ['lib/guest-reminder-emails.ts', ['event_seat_assignments', 'guest_checklist_ticks']],
    ['lib/guests.ts', ['guest_group_memberships']],
  ] as const) {
    const parts = readFileSync(join(process.cwd(), file), 'utf8').split('readWhole(() =>').slice(1);
    for (const t of tables) {
      const own = parts.filter((p) => new RegExp(`^\\s*(?:supabase|admin)\\s*\\.from\\('${t}'\\)`).test(p));
      assert.ok(own.length > 0, `${file}: ${t}`);
      for (const p of own) assert.ok(/count: 'exact'/.test(p.slice(0, 900)) && /\.order\('(?:assignment_id|guest_id|group_id|id)'\)/.test(p.slice(0, 1100)), `${file}: ${t} has no count or no fixed order`);
    }
  }
});
