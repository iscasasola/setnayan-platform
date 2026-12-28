/**
 * THE SERVER MAY HOLD A DAY, AND GIVE IT BACK (migration `the_server_may_hold_a_day`). Six people ask both functions of one
 * booking. The couple, the shop, an admin and the app's server hold; a signed-in coordinator and a stranger do not. To
 * give back: the couple, the shop's owner of the seat and the server. Asked twice, one seat; a full day holds nothing.
 *
 * Run: pnpm --filter @setnayan/web test:db
 */
import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: PGlite;
const F = { couple: '', shop: '', admin: '', coordinator: '', stranger: '', vpid: '', pool: '', event: '', booking: '', event2: '', other: '' };
type Who = 'couple' | 'shop' | 'admin' | 'server' | 'coordinator' | 'stranger';

const one = async (sql: string, args: unknown[] = []): Promise<string> => (await db.query<{ v: string }>(sql, args)).rows[0]!.v;
const role = (r: string) => db.query(`SELECT set_config('request.jwt.claim.role', $1, false)`, [r]);

async function as<T>(who: Who, fn: () => Promise<T>): Promise<T> {
  const r = who === 'server' ? 'service_role' : 'authenticated';
  await setAuthUid(db, who === 'server' ? null : F[who]);
  await role(r);
  await db.exec(`SET ROLE ${r}`);
  try {
    return await fn();
  } finally {
    await db.exec('RESET ROLE');
    await setAuthUid(db, null);
    await role('');
  }
}
const hold = (who: Who, event = F.event, booking = F.booking) =>
  as(who, async () => (await db.query<{ o: { status: string } }>(`SELECT public.acquire_schedule_pools($1, $2, ARRAY[$3]::uuid[]) AS o`, [event, booking, F.pool])).rows[0]!.o.status);
const giveBack = (who: Who) =>
  as(who, async () => (await db.query<{ o: { status: string } }>(`SELECT public.release_schedule_pools($1, 'host_cancelled') AS o`, [F.booking])).rows[0]!.o.status);
const seats = async () => Number(await one(`SELECT count(*) AS v FROM public.vendor_schedule_pool_bookings WHERE released_at IS NULL`));

async function user(label: string, type: string): Promise<string> {
  return one(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type', $2::text)) RETURNING id AS v`, [`${label}@server-holds.test`, type]);
}
const booking = (event: string) =>
  one(`INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id) VALUES ($1, 'misc', 'Studio', 'contracted', $2) RETURNING vendor_id AS v`, [event, F.vpid]);
const event = () =>
  one(`INSERT INTO public.events (display_name, event_type, event_date, event_date_precision) VALUES ('Lab', 'birthday', '2027-12-18', 'day') RETURNING event_id AS v`);

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  for (const p of ['couple', 'admin', 'coordinator', 'stranger'] as const) F[p] = await user(p, 'customer');
  F.shop = await user('shop', 'vendor');
  await db.query(`UPDATE public.users SET account_type = 'admin' WHERE user_id = $1`, [F.admin]);
  F.vpid =
    (await db.query<{ v: string }>(`SELECT vendor_profile_id AS v FROM public.vendor_profiles WHERE user_id = $1`, [F.shop])).rows[0]?.v ??
    (await one(`INSERT INTO public.vendor_profiles (user_id, business_name) VALUES ($1, 'Studio') RETURNING vendor_profile_id AS v`, [F.shop]));
  F.pool = await one(
    `INSERT INTO public.vendor_schedule_pools (vendor_profile_id, pool_label, calendar_name, daily_booking_capacity, is_active) VALUES ($1, 'Crew', 'Crew', 1, TRUE) RETURNING pool_id AS v`,
    [F.vpid],
  );
  F.event = await event();
  F.event2 = await event();
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple'), ($1, $3, 'coordinator')`, [F.event, F.couple, F.coordinator]);
  F.booking = await booking(F.event);
  F.other = await booking(F.event2);
});
beforeEach(() => db.query(`UPDATE public.vendor_schedule_pool_bookings SET released_at = now() WHERE released_at IS NULL`));
after(() => replay?.db.close());

for (const [who, may] of [['couple', true], ['shop', true], ['admin', true], ['server', true], ['coordinator', false], ['stranger', false]] as const) {
  test(`${who}: the day is ${may ? 'held, once' : 'not held'}`, async () => {
    assert.equal(await hold(who), may ? 'ok' : 'not_authorized');
    assert.equal(await hold(who), may ? 'ok' : 'not_authorized');
    assert.equal(await seats(), may ? 1 : 0);
  });
}

for (const [who, may] of [['couple', true], ['shop', true], ['admin', false], ['server', true], ['coordinator', false], ['stranger', false]] as const) {
  test(`${who}: a held day is ${may ? 'given back' : 'kept'}`, async () => {
    assert.equal(await hold('server'), 'ok');
    assert.equal(await giveBack(who), may ? 'ok' : 'not_authorized');
    assert.equal(await seats(), may ? 0 : 1);
  });
}

test('a seat goes with its booking’s row', async () => {
  assert.equal(
    await one(`SELECT confdeltype AS v FROM pg_constraint WHERE conrelid = 'public.vendor_schedule_pool_bookings'::regclass AND confrelid = 'public.event_vendors'::regclass AND contype = 'f'`),
    'c',
    'ON DELETE CASCADE',
  );
});

test('the server holds nothing over a day that is full', async () => {
  assert.equal(await hold('server'), 'ok');
  assert.equal(await hold('server', F.event2, F.other), 'full');
  assert.equal(await seats(), 1);
});
