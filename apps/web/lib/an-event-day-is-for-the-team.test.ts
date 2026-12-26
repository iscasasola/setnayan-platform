/**
 * AN EVENT DAY IS SWITCHED ON FOR A TEAMMATE — the REAL `setEventAccessGrant`, its database and session answered by
 * stand-ins. The Hub's crew list can be older than the team, so the server asks who is on it now.
 *
 *  1 · a teammate, and a seat paused by the plan, can be switched on;
 *  2 · somebody with no seat, or a seat switched off for good, is refused in plain words and nothing is written;
 *  3 · a team that could not be read says so, never "not on your team";
 *  4 · the question names THIS shop and THIS person; 5 · switching OFF never asks.
 *
 * SABOTAGE: drop the check (2, 3) · drop the paused half (1) · drop either `.eq` (4) · move it above `if (grant)` (5).
 */
import test from 'node:test';
import assert from 'node:assert/strict';

type Seat = { deactivated_at: string | null; paused_by_plan_at: string | null } | null;
let seat: { data: Seat; error: { message: string } | null } = { data: null, error: null };
let asked: string[] = [];
let writes: string[] = [];

const writer = { from: (table: string) => ({
  upsert: async () => (writes.push(`on ${table}`), { error: null }),
  update: () => { writes.push(`off ${table}`); const q = { eq: () => q, then: (ok: (v: unknown) => void) => ok({ error: null }) }; return q; },
}), auth: { getUser: async () => ({ data: { user: { id: 'boss' } } }) } };
const reader = { from: (table: string) => {
  const q = { select: () => q, eq: (c: string, v: string) => (asked.push(`${table}.${c}=${v}`), q), maybeSingle: async () => seat };
  return q;
} };

{
  const Module = require('node:module') as { _load: (request: string, ...rest: unknown[]) => unknown };
  const real = Module._load;
  const stand: Record<string, unknown> = {
    'server-only': {},
    'next/cache': { revalidatePath: () => undefined },
    '@/lib/supabase/server': { createClient: async () => writer },
    '@/lib/supabase/admin': { createAdminClient: () => reader },
    '@/lib/supabase/error-detect': { logQueryError: () => undefined },
    '@/lib/vendor-profile': { fetchOwnVendorProfile: async () => ({ vendor_profile_id: 'shop' }) },
    '@/lib/vendor-room-access': { fetchVendorRoomEvents: async () => [{ eventId: 'event' }] },
    '@/lib/vendor-event-fee-access.server': { eventFeeBlocksAction: async () => null },
  };
  Module._load = function (request: string, ...rest: unknown[]) {
    return request in stand ? stand[request] : real.call(this, request, ...rest);
  };
}
const { setEventAccessGrant } = require('../app/vendor-dashboard/on-the-day/actions') as typeof import('../app/vendor-dashboard/on-the-day/actions');

const press = async (s: typeof seat, on = true) => {
  seat = s;
  asked = [];
  writes = [];
  return setEventAccessGrant('event', 'person', on);
};
const T = '2026-12-01T00:00:00Z';

test('1 + 4 · a teammate, and a seat paused by the plan, can be switched on', async () => {
  for (const data of [{ deactivated_at: null, paused_by_plan_at: null }, { deactivated_at: T, paused_by_plan_at: T }]) {
    assert.deepEqual(await press({ data, error: null }), { ok: true });
    assert.deepEqual(writes, ['on vendor_event_access_grants']);
    assert.deepEqual(asked, ['vendor_team_members.vendor_profile_id=shop', 'vendor_team_members.user_id=person']);
  }
});

test('2 · somebody who is not on the team now is refused, and nothing is written', async () => {
  for (const data of [null, { deactivated_at: T, paused_by_plan_at: null }]) {
    const r = await press({ data, error: null });
    assert.equal(r.ok, false);
    assert.match(r.error ?? '', /no longer on your team/);
    assert.deepEqual(writes, []);
  }
});

test('3 · a team that could not be read says so', async () => {
  const r = await press({ data: null, error: { message: 'down' } });
  assert.equal(r.ok, false);
  assert.match(r.error ?? '', /Couldn’t check your team/);
  assert.deepEqual(writes, []);
});

test('5 · switching off always works', async () => {
  assert.deepEqual(await press({ data: null, error: null }, false), { ok: true });
  assert.deepEqual(writes, ['off vendor_event_access_grants']);
  assert.deepEqual(asked, []);
});
