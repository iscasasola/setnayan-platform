/** Tickets, passes and the QR sheet: the guest list behind them is read to its END, and a list that is not whole is a failed read. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { SupabaseClient } from '@supabase/supabase-js';

const guest = (n: number) => ({
  guest_id: `g${String(n).padStart(5, '0')}`, event_id: 'e', first_name: 'Ana', last_name: `L${String(n).padStart(5, '0')}`, qr_token: `t${n}`, role: 'guest',
  rsvp_status: 'attending', plus_one_of_guest_id: null, plus_one_name_confirmed_at: null, entry_source: 'host_seeded', passed_away: false, deleted_at: null,
});
const GUESTS = Array.from({ length: 1001 }, (_, i) => guest(i));

/** At most 1,000 rows an answer, the count when it is asked for, and no more than 600 ids in one address. */
const world = { asked: 0, refuse: 0, longest: 0, standIns: [] as unknown[] };
const db = {
  from: () => {
    let [a, b] = [0, 999];
    let counted = false;
    let ids: string[] | null = null;
    const q: Record<string, unknown> = {
      select: (_c: string, o?: { count?: string }) => ((counted = o?.count === 'exact'), q),
      range: (x: number, y: number) => (([a, b] = [x, Math.min(y, x + 999)]), q),
      in: (_c: string, v: string[]) => ((ids = v), (world.longest = Math.max(world.longest, v.length)), q),
      then: (ok: (v: unknown) => unknown) => {
        world.asked += 1;
        const no = { data: null, error: { message: 'refused' }, count: null };
        const all = ids ? world.standIns.filter((r) => ids!.includes((r as { represented_by_guest_id: string }).represented_by_guest_id)) : GUESTS;
        const refused = world.asked === world.refuse || (ids !== null && ids.length > 600);
        return Promise.resolve(refused ? no : { data: all.slice(a, b + 1), error: null, count: counted ? all.length : null }).then(ok);
      },
    };
    for (const k of ['eq', 'neq', 'is', 'not', 'order']) q[k] = () => q;
    return q;
  },
} as unknown as SupabaseClient;

const Mod = require('node:module');
const load = Mod._load;
Mod._load = function (request: string, ...rest: unknown[]) {
  if (request === 'server-only') return {};
  if (request === '@/lib/supabase/admin') return { createAdminClient: () => db };
  return load.call(this, request, ...rest);
};
const quiet = async <T,>(run: () => Promise<T>): Promise<T> => {
  const { error } = console;
  console.error = () => {};
  try {
    return await run();
  } finally {
    console.error = error;
  }
};
const reset = (refuse = 0) => Object.assign(world, { asked: 0, refuse, longest: 0 });

test('the 1,001st guest has a printed ticket and a code on the sheet', async () => {
  const { passGuestRows } = await import('./print-set.server');
  for (const ticketsOnly of [true, false]) {
    reset();
    const read = await passGuestRows(`e-${ticketsOnly}`, ticketsOnly);
    assert.equal(read.measured, true);
    assert.equal(new Set(read.rows.map((r) => r.guest_id)).size, 1001);
    assert.equal(world.asked, 2);
  }
  reset(2);
  assert.deepEqual(await quiet(() => passGuestRows('e-refused', true)), { rows: [], measured: false });
});

test('…and a digital one, in the role they stand in for, however many guests there are', async () => {
  const { eligiblePassCardGuests } = await import('./pass-card.server');
  world.standIns = [{ represented_by_guest_id: 'g01000', role: 'principal_sponsor', extra_roles: null }];
  reset();
  const read = await eligiblePassCardGuests(db, 'e');
  assert.equal(read.measured, true);
  assert.equal(read.guests.length, 1001);
  assert.notEqual(read.guests.find((g) => g.guest_id === 'g01000')?.role, 'guest', 'the last guest lost the role they stand in for');
  assert.ok(world.longest <= 100, `${world.longest} ids in one address`);
  reset(2);
  assert.deepEqual(await quiet(() => eligiblePassCardGuests(db, 'e')), { guests: [], measured: false });
});
