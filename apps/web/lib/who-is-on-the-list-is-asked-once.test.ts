/**
 * WHO IS ON THE LIST — one answer wherever an account or a pass is recognised: a live guest row that was accepted.
 * A request "counts for nothing until kept" (`REQUEST_ENTRY_SOURCE`, lib/guests.ts), so it is not on the list yet; accepted, it
 * is at once; declined, removed or taken back, it is not. A read that failed never says yes to an account.
 *
 * Executed: `isInvitedAccount` (lib/slug-access.ts), `readGuestSeatForUser` (lib/guest-seat-read.ts) and
 * `guestSessionTokenStillCurrent` (lib/guest-session.ts), over a small table that applies the filters it is given.
 */
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';

type Row = Record<string, unknown>;
const db: Record<string, Row[]> = {};
let refused: string | null = null;

/** The few filters these reads use, applied to rows. */
function from(table: string) {
  let rows = [...(db[table] ?? [])];
  const q = {
    select: () => q,
    eq: (c: string, v: unknown) => ((rows = rows.filter((r) => r[c] === v)), q),
    neq: (c: string, v: unknown) => ((rows = rows.filter((r) => r[c] !== v)), q),
    in: (c: string, v: unknown[]) => ((rows = rows.filter((r) => v.includes(r[c]))), q),
    is: (c: string, v: unknown) => ((rows = rows.filter((r) => (r[c] ?? null) === v)), q),
    not: (c: string, _op: string, v: unknown) => ((rows = rows.filter((r) => (r[c] ?? null) !== v)), q),
    limit: (n: number) => ((rows = rows.slice(0, n)), q),
    maybeSingle: async () => (refused === table ? { data: null, error: { message: 'refused' } } : { data: rows[0] ?? null, error: null }),
    then: (ok: (v: unknown) => unknown) => ok(refused === table ? { data: null, error: { message: 'refused' } } : { data: rows, error: null }),
  };
  return q;
}
{
  const Mod = require('node:module');
  const load = Mod._load;
  const stubs: Record<string, unknown> = {
    'server-only': {},
    '@/lib/supabase/admin': { createAdminClient: () => ({ from }) },
    '@/lib/supabase/server': { createClient: async () => ({ auth: { getUser: async () => ({ data: { user: null } }) } }) },
  };
  Mod._load = function (request: string, ...rest: unknown[]) {
    return request in stubs ? stubs[request] : load.call(this, request, ...rest);
  };
}

const EVENT = 'event-1';
const ME = 'account-1';
const guest = (): Row => db.guests![0]!;

beforeEach(() => {
  refused = null;
  db.guests = [{ guest_id: 'g1', event_id: EVENT, person_id: 'p1', qr_token: 'token-1', entry_source: 'host_seeded', deleted_at: null, events: { slug: 'lab-event' } }];
  db.people = [{ person_id: 'p1', claimed_by_user_id: ME, deleted_at: null }];
  db.event_members = [];
});
const seated = () => (db.event_members = [{ id: 1, event_id: EVENT, user_id: ME, member_type: 'guest', guest_id: 'g1', hidden_at: null }]);

const invited = async () => (await import('./slug-access')).isInvitedAccount(EVENT, ME);
const seat = async () => (await import('./guest-seat-read')).readGuestSeatForUser({ from } as never, EVENT, ME);
const pass = async () => (await import('./guest-session')).guestSessionTokenStillCurrent('g1', 'token-1');

test('an account whose person is on the list is recognised; before it is accepted, and once it is not, it is not', async () => {
  assert.equal(await invited(), true, 'a listed guest');
  guest().entry_source = 'self_added_unlisted';
  assert.equal(await invited(), false, 'a request');
  guest().entry_source = 'host_seeded';
  assert.equal(await invited(), true, 'accepted: at once');
  guest().deleted_at = '2026-12-27T00:00:00Z';
  assert.equal(await invited(), false, 'removed');
});

test('an account bound to a seat: the same answers, from the list and from the seat', async () => {
  seated();
  db.people = [];
  assert.equal(await invited(), true);
  assert.equal((await seat()).seat?.guestId, 'g1');
  guest().entry_source = 'self_added_unlisted';
  assert.equal(await invited(), false);
  assert.deepEqual(await seat(), { seat: null, measured: true });
  guest().entry_source = 'host_seeded';
  assert.equal(await invited(), true);
  guest().deleted_at = '2026-12-27T00:00:00Z';
  assert.equal(await invited(), false);
  assert.deepEqual(await seat(), { seat: null, measured: true });
});

test('a pass is current for a listed guest only', async () => {
  assert.equal(await pass(), true);
  guest().entry_source = 'self_added_unlisted';
  assert.equal(await pass(), false);
  guest().entry_source = 'host_seeded';
  assert.equal(await pass(), true);
});

test('a read that failed is not a yes', async () => {
  seated();
  for (const table of ['guests', 'people']) {
    refused = table;
    if (table === 'people') db.event_members = [];
    assert.equal(await invited(), false, table);
  }
  seated();
  refused = 'event_members';
  assert.equal(await invited(), true, 'the seat was not read, and the person on the list still answers');
  assert.equal((await seat()).measured, false);
});
