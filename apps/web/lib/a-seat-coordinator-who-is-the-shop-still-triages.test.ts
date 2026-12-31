/**
 * a-seat-coordinator-who-is-the-shop-still-triages.test.ts — THE HOSTS' NEW PATH INTO SEEN · DONE NEVER TAKES A
 * COORDINATOR'S OLD ONE AWAY (#8909 review 3).
 *
 * "Hosts get the list" (owner, 9 Dec 2026) let the event side — a host, or a coordinator who holds a seat — mark a
 * GUEST's message from Home, through `setDayRequestStatus`. The event-side path ran first and returned on zero rows,
 * so one person who is BOTH a seat coordinator on the event (`event_members` 'coordinator') AND the booked coordinator
 * shop could no longer clear a supplier's "Running late" from Run the day: the guest-lane update matched nothing and
 * answered "Could not update that item." Prod has exactly that person today.
 *
 * The fix reads the row's lane first: only a guest message takes the event-side path; every other lane goes on to the
 * booked-coordinator path, exactly as before. Held here against the REAL action (its session, gates and shop reads
 * answered by stand-ins):
 *   1 · seat coordinator + booked coordinator shop marks a SUPPLIER row Seen → done, through the shop path;
 *   2 · the same person marks a GUEST message Done → done, through the event-side path (guest lane only);
 *   1b · the same shop booked for something else doesn't take the shop path;
 *   3 · a host who runs no shop pressing a supplier row is refused, and nothing changes.
 *
 * Sabotage seen red: the lane read removed (the event-side path taken for every row) → 1 red.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

const EVENT = '00000000-0000-4000-8000-0000000000e1';
const ME = '00000000-0000-4000-8000-0000000000a1';
const HOST_ONLY = '00000000-0000-4000-8000-0000000000a2';

type Row = Record<string, unknown>;
const tables: Record<string, Row[]> = {};
let uid = ME;
let coordinatorBooking: string | null = 'booking-me';
let shopOf: Record<string, { vendor_profile_id: string; services: string[] } | null> = {};

/** A tiny PostgREST-shaped builder over `tables`: select · eq · in · limit · maybeSingle · update(…).select(). */
function from(table: string) {
  const filters: Array<(r: Row) => boolean> = [];
  let patch: Row | null = null;
  let single = false;
  let limit = Infinity;
  const run = () => {
    const hit = (tables[table] ?? []).filter((r) => filters.every((f) => f(r))).slice(0, limit);
    if (patch) for (const r of hit) Object.assign(r, patch);
    const data = hit.map((r) => ({ ...r }));
    return { data: single ? (data[0] ?? null) : data, error: null };
  };
  const b = {
    select: () => b,
    update: (p: Row) => ((patch = p), b),
    eq: (k: string, v: unknown) => (filters.push((r) => r[k] === v), b),
    in: (k: string, vs: unknown[]) => (filters.push((r) => vs.includes(r[k])), b),
    limit: (n: number) => ((limit = n), b),
    maybeSingle: () => ((single = true), b),
    then: (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => Promise.resolve(run()).then(ok, bad),
  };
  return b;
}
const client = {
  auth: { getUser: async () => ({ data: { user: { id: uid } } }) },
  from,
  /** The database's one fact about a booking: is it a coordinator's? */
  rpc: async (fn: string, args: { p_event_vendor_id: string }) =>
    ({ data: fn === 'booking_is_a_coordinators' ? args.p_event_vendor_id === coordinatorBooking : null, error: null }),
};

{
  const Module = require('node:module') as { _load: (request: string, ...rest: unknown[]) => unknown };
  const real = Module._load;
  Module._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only') return {};
    if (request === 'next/cache') return { revalidatePath: () => undefined };
    if (request === '@/lib/supabase/server') return { createClient: async () => client };
    if (request === '@/lib/supabase/admin') return { createAdminClient: () => client };
    if (request === '@/lib/data-privacy-controls') return { isDataPrivacyControlActive: async () => true };
    if (request === '@/lib/host-gate') return { limitedHelperRefusal: async () => null };
    if (request === '@/lib/vendor-profile') return { fetchOwnVendorProfile: async (_s: unknown, id: string) => shopOf[id] ?? null };
    if (request === '@/lib/vendor-room-access') return { fetchVendorRoomEvents: async () => [{ eventId: EVENT }] };
    if (request === '@/lib/vendor-event-fee-access.server') return { eventFeeBlocksAction: async () => null };
    return real.call(this, request, ...rest);
  };
}

const { setDayRequestStatus } = require('../app/vendor-dashboard/on-the-day/actions') as typeof import('../app/vendor-dashboard/on-the-day/actions');

function world() {
  tables.event_members = [
    { event_id: EVENT, user_id: ME, member_type: 'coordinator' },
    { event_id: EVENT, user_id: HOST_ONLY, member_type: 'couple' },
  ];
  tables.event_day_requests = [
    { request_id: 'vendor-row', event_id: EVENT, origin: 'vendor', status: 'open', resolved_by_user_id: null },
    { request_id: 'guest-row', event_id: EVENT, origin: 'guest', status: 'open', resolved_by_user_id: null },
  ];
  tables.event_vendors = [{ vendor_id: 'booking-me', event_id: EVENT, marketplace_vendor_id: 'vp-me', status: 'contracted' }];
  coordinatorBooking = 'booking-me';
  shopOf = { [ME]: { vendor_profile_id: 'vp-me', services: ['day_of_coordinator'] }, [HOST_ONLY]: null };
}
const statusOf = (id: string) => tables.event_day_requests!.find((r) => r.request_id === id)!.status;

test('1 · seat coordinator AND the booked coordinator shop marks a supplier row Seen', async () => {
  world();
  uid = ME;
  const res = await setDayRequestStatus(EVENT, 'vendor-row', 'acknowledged');
  assert.deepEqual(res, { ok: true }, 'the person running the day lost Seen on a supplier’s row');
  assert.equal(statusOf('vendor-row'), 'acknowledged');
});

test('1b · the same shop, booked for something else, leaves the supplier row as it is', async () => {
  world();
  uid = ME;
  coordinatorBooking = null;
  const res = await setDayRequestStatus(EVENT, 'vendor-row', 'acknowledged');
  assert.equal(res.ok, false);
  assert.equal(statusOf('vendor-row'), 'open');
});

test('2 · the same person marks a guest’s message Done, on the guest lane', async () => {
  world();
  uid = ME;
  const res = await setDayRequestStatus(EVENT, 'guest-row', 'resolved');
  assert.deepEqual(res, { ok: true });
  assert.equal(statusOf('guest-row'), 'resolved');
  assert.equal(tables.event_day_requests!.find((r) => r.request_id === 'guest-row')!.resolved_by_user_id, ME);
  assert.equal(statusOf('vendor-row'), 'open', 'a guest’s Done touched another row');
});

test('3 · a host who runs no shop cannot clear a supplier row from here', async () => {
  world();
  uid = HOST_ONLY;
  const res = await setDayRequestStatus(EVENT, 'vendor-row', 'resolved');
  assert.equal(res.ok, false);
  assert.equal(statusOf('vendor-row'), 'open');
});
