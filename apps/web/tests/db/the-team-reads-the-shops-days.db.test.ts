/**
 * The whole team reads the same days: booked, closed and held stand for every live seat, as for the owner. A client's
 * name and event go only to the people the client opens for, and somebody outside the shop is refused, never answered
 * with an empty calendar. A yes on a full day is refused for a manager as for the owner. Migrations replayed, real sessions.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { admitRoomBookings, dedupe, type VendorRoomEvent } from '../../lib/vendor-room-access-rule';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: ReplayResult['db'];
type Who = 'owner' | 'manager' | 'agent' | 'theirs' | 'helper' | 'paused' | 'stranger' | 'host';
const U = {} as Record<Who, string>;
const DAY = '2099-12-18';
let shop = '';
let pool = '';
let eventId = '';
let booked = '';
let asked = { ev: '', row: '' };

type Asker = Who | 'server' | 'nobody';
async function asWho<T>(who: Asker, fn: () => Promise<T>): Promise<T | string> {
  const role = who === 'server' ? 'service_role' : 'authenticated';
  await setAuthUid(db, who === 'server' || who === 'nobody' ? null : U[who]);
  await db.query(`SELECT set_config('request.jwt.claim.role', $1, false)`, [role]);
  await db.exec(`SET ROLE ${role}`);
  try {
    return await fn();
  } catch (e) {
    return (e as Error).message;
  } finally {
    await db.exec(`RESET ROLE`);
    await setAuthUid(db, null);
    await db.query(`SELECT set_config('request.jwt.claim.role', '', false)`);
  }
}
const rows = (who: Asker, sql: string) => asWho(who, async () => (await db.query(sql, [shop])).rows as Record<string, unknown>[]);
const bookedDays = (who: Asker) => rows(who, `SELECT booked_date::text AS day, event_id, event_vendor_id, takes_seat FROM public.shop_booked_days($1) ORDER BY booked_date`);
const closedDays = (who: Asker) =>
  rows(who, `SELECT block_source AS source, block_label AS label, client_name AS client, client_contact AS contact, client_note AS note FROM public.shop_closed_days($1) WHERE block_source <> 'setnayan_booking' ORDER BY block_source`);
const heldDays = (who: Asker) => rows(who, `SELECT state_date::text AS day, day_state AS state, note FROM public.shop_held_days($1)`);

const one = async (sql: string, params: unknown[]) => (await db.query<{ id: string }>(sql, params)).rows[0]!.id;

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  await db.exec(`RESET ROLE`).catch(() => {});
  for (const k of ['owner', 'manager', 'agent', 'theirs', 'helper', 'paused', 'stranger', 'host'] as const) {
    U[k] = await one(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`, [`${k}@days.test`]);
  }
  shop = await one(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility, tier_state)
     VALUES ($1,'Sample shop','Manila',ARRAY['photography'],'verified', NOW(), 'verified', 'pro') RETURNING vendor_profile_id AS id`,
    [U.owner],
  );
  const seat = {} as Record<string, string>;
  for (const [who, role] of [['manager', 'admin'], ['agent', 'agent'], ['theirs', 'agent'], ['helper', 'viewer'], ['paused', 'admin']] as const) {
    seat[who] = await one(`INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role) VALUES ($1,$2,$3) RETURNING vendor_team_member_id AS id`, [shop, U[who], role]);
  }
  await db.query(`UPDATE public.vendor_team_members SET deactivated_at = NOW() WHERE vendor_team_member_id = $1`, [seat.paused]);
  const card = await one(`INSERT INTO public.vendor_services (vendor_profile_id, category, is_active) VALUES ($1,'photography',false) RETURNING vendor_service_id AS id`, [shop]);
  await db.query(`INSERT INTO public.vendor_service_agents (vendor_service_id, vendor_team_member_id) VALUES ($1,$2)`, [card, seat.theirs]);
  pool = await one(
    `INSERT INTO public.vendor_schedule_pools (vendor_profile_id, pool_label, calendar_name, daily_booking_capacity, is_active) VALUES ($1,'Crew A','Crew A',1,TRUE) RETURNING pool_id AS id`,
    [shop],
  );
  const mk = async (name: string, status: string, pending: boolean) => {
    const ev = await one(`INSERT INTO public.events (display_name, event_type, event_date, event_date_precision) VALUES ($1,'birthday',$2::date,'day') RETURNING event_id AS id`, [name, DAY]);
    const row = await one(
      `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id, service_id, lock_request_state, lock_requested_at)
       VALUES ($1,'misc','Sample shop',$2,$3,$4, CASE WHEN $5 THEN 'pending' END, CASE WHEN $5 THEN NOW() END) RETURNING vendor_id AS id`,
      [ev, status, shop, card, pending],
    );
    return { ev, row };
  };
  const first = await mk('Booked first', 'deposit_paid', false);
  eventId = first.ev;
  booked = first.row;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1,$2,'couple')`, [eventId, U.host]);
  await db.query(`INSERT INTO public.vendor_schedule_pool_bookings (pool_id, vendor_profile_id, event_vendor_id, event_id, booked_date) VALUES ($1,$2,$3,$4,$5::date)`, [pool, shop, booked, eventId, DAY]);
  asked = await mk('Asked second', 'considering', true);
  await db.query(
    `INSERT INTO public.vendor_calendar_blocks (vendor_profile_id, blocked_at, blocked_until, block_label, block_source) VALUES ($1,'2099-12-19 00:00+08','2099-12-19 23:30+08','Family day','manual')`,
    [shop],
  );
  await db.query(
    `INSERT INTO public.vendor_calendar_blocks (vendor_profile_id, pool_id, blocked_at, blocked_until, block_label, block_source, client_name, client_contact, client_note)
     VALUES ($1,$2,'2099-12-20 00:00+08','2099-12-20 23:30+08','Outside client','external_client','Outside client','a contact','a note')`,
    [shop, pool],
  );
  await db.query(`INSERT INTO public.vendor_calendar_day_states (vendor_profile_id, state_date, day_state, note) VALUES ($1,'2099-12-21','locked','why it is held')`, [shop]);
});
after(async () => {
  await replay?.db.close();
});

test('a booked day stands for everybody on the team; its event only for whom the client opens', async () => {
  const whole = [{ day: DAY, event_id: eventId, event_vendor_id: booked, takes_seat: true }];
  for (const who of ['owner', 'manager', 'helper', 'theirs', 'server'] as const) assert.deepEqual(await bookedDays(who), whole, who);
  assert.deepEqual(await bookedDays('agent'), [{ day: DAY, event_id: null, event_vendor_id: null, takes_seat: true }]);
});

test('a closed day and a booking from outside stand for everybody; names, contact and reason by who may read them', async () => {
  const out = { source: 'external_client', label: 'Outside client', client: 'Outside client', contact: 'a contact', note: 'a note' };
  const off = { source: 'manual', label: 'Family day', client: null, contact: null, note: null };
  for (const who of ['owner', 'manager', 'server'] as const) assert.deepEqual(await closedDays(who), [out, off], who);
  assert.deepEqual(await closedDays('helper'), [{ ...out, contact: null, note: null }, off]);
  for (const who of ['agent', 'theirs'] as const) {
    assert.deepEqual(await closedDays(who), [{ ...out, label: 'Unavailable', client: null, contact: null, note: null }, { ...off, label: 'Unavailable' }], who);
  }
});

test('a held day stands for everybody; its private note for the owner and the managers', async () => {
  for (const who of ['owner', 'manager', 'server'] as const) assert.deepEqual(await heldDays(who), [{ day: '2099-12-21', state: 'locked', note: 'why it is held' }], who);
  for (const who of ['agent', 'helper'] as const) assert.deepEqual(await heldDays(who), [{ day: '2099-12-21', state: 'locked', note: null }], who);
});

test('somebody outside the team is refused, a paused seat and the client included, never told there is nothing', async () => {
  for (const who of ['stranger', 'paused', 'host', 'nobody'] as const) {
    for (const read of [bookedDays, closedDays, heldDays]) assert.equal(await read(who), 'not_your_shop', who);
  }
  for (const fn of ['shop_booked_days', 'shop_closed_days', 'shop_held_days', 'assert_reads_shop_days']) {
    const may = (await db.query<{ anon: boolean; signed: boolean }>(
      `SELECT has_function_privilege('anon', 'public.${fn}(uuid)', 'EXECUTE') AS anon, has_function_privilege('authenticated', 'public.${fn}(uuid)', 'EXECUTE') AS signed`,
    )).rows[0]!;
    assert.deepEqual(may, { anon: false, signed: fn !== 'assert_reads_shop_days' }, fn);
  }
});

test('on the day, an event booked only on the schedule is the same event as one with an agreed ask', async () => {
  const other = await one(`INSERT INTO public.events (display_name, event_type, event_date, event_date_precision) VALUES ('Agreed ask','birthday',DATE '2099-12-22','day') RETURNING event_id AS id`, []);
  const card = await one(`SELECT service_id AS id FROM public.event_vendors WHERE vendor_id = $1`, [booked]);
  await db.query(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id, service_id, lock_request_state, lock_requested_at, lock_agreed_at) VALUES ($1,'misc','Sample shop','contracted',$2,$3,'agreed',NOW(),NOW())`,
    [other, shop, card],
  );
  // The page: which events the shop may enter, by the rule every day-of page and action asks (`vendor-room-access.ts`).
  const agreedRows = (await db.query<{ vendor_id: string; event_id: string; lock_request_state: string }>(`SELECT vendor_id, event_id, lock_request_state FROM public.event_vendors WHERE lock_request_state = 'agreed'`)).rows;
  const facts = new Map([[other, { display_name: 'Agreed ask', event_date: '2099-12-22', event_date_precision: 'day' }]]);
  const enters = async (who: Who) => {
    const held = ((await bookedDays(who)) as { day: string; event_id: string | null }[]).filter((r) => r.event_id);
    const pooled = held.map((r) => ({ eventId: r.event_id!, bookedDate: r.day, eventName: '', threadId: null, poolBookingId: null, poolId: pool, via: 'schedule_pool', eventVendorId: null }) satisfies VendorRoomEvent);
    return dedupe([...pooled, ...admitRoomBookings(agreedRows, new Set(), facts, new Map())]).map((e) => e.eventId);
  };
  for (const who of ['owner', 'manager', 'helper'] as const) assert.deepEqual(await enters(who), [eventId, other], who);
  // The page's own facts of the event, and an action a Helper may not do: giving somebody the day.
  const brief = (who: Who, ev: string) => asWho(who, async () => (await db.query<{ s: string }>(`SELECT public.get_vendor_event_brief($1) ->> 'stage' AS s`, [ev])).rows[0]!.s);
  const give = (who: Who, ev: string) =>
    asWho(who, async () => (await db.query(`INSERT INTO public.vendor_event_access_grants (vendor_profile_id, event_id, grantee_user_id, granted_by) VALUES ($1,$2,$3,$4)`, [shop, ev, U.theirs, U[who]])).affectedRows);
  assert.equal(await brief('helper', eventId), await brief('helper', other));
  const refused = await give('helper', eventId);
  assert.match(String(refused), /row-level security/);
  assert.equal(refused, await give('helper', other));
  assert.deepEqual([await give('manager', eventId), await give('manager', other)], [1, 1]);
});

test('an owner who has no seat of their own on the team reads everything', async () => {
  const seats = () => db.query(`SELECT 1 FROM public.vendor_team_members WHERE vendor_profile_id = $1 AND user_id = $2`, [shop, U.owner]);
  await db.query(`BEGIN`);
  await db.query(`ALTER TABLE public.vendor_team_members DISABLE TRIGGER USER`);
  await db.query(`DELETE FROM public.vendor_team_members WHERE vendor_profile_id = $1 AND user_id = $2`, [shop, U.owner]);
  assert.equal((await seats()).rows.length, 0);
  assert.deepEqual(await bookedDays('owner'), [{ day: DAY, event_id: eventId, event_vendor_id: booked, takes_seat: true }]);
  assert.equal(((await closedDays('owner')) as Record<string, unknown>[])[0]!.contact, 'a contact');
  assert.deepEqual(await heldDays('owner'), [{ day: '2099-12-21', state: 'locked', note: 'why it is held' }]);
  await db.query(`ROLLBACK`);
});

test('the open schedules of a shop not published yet are read by its team; one put away stays with the owner and a Shop Manager', async () => {
  await db.query(`INSERT INTO public.vendor_schedule_pools (vendor_profile_id, pool_label, calendar_name, is_active) VALUES ($1,'Put away','Put away',FALSE)`, [shop]);
  await db.query(`UPDATE public.vendor_profiles SET public_visibility = 'hidden' WHERE vendor_profile_id = $1`, [shop]);
  await db.query(`UPDATE public.vendor_profiles SET is_published = FALSE WHERE vendor_profile_id = $1`, [shop]);
  const pools = (who: Who) => rows(who, `SELECT pool_id FROM public.vendor_schedule_pools WHERE vendor_profile_id = $1`);
  for (const who of ['agent', 'helper'] as const) assert.deepEqual(await pools(who), [{ pool_id: pool }], who);
  // Whoever sets the schedules reads the one put away too (migration 20271417500476).
  assert.equal((await pools('owner')).length, 2);
  assert.deepEqual(await pools('manager'), await pools('owner'));
  for (const who of ['stranger', 'paused'] as const) assert.deepEqual(await pools(who), [], who);
});

test('a yes on the full day is refused, for a manager as for the owner', async () => {
  for (const who of ['owner', 'manager', 'theirs'] as const) {
    const checked = await asWho(who, async () => (await db.query<{ r: { status: string } }>(`SELECT public.vendor_card_schedules_on($1, $2::uuid[]) AS r`, [asked.row, [pool]])).rows[0]!.r.status);
    assert.equal(checked, 'schedule_full', who);
  }
  const seat = await asWho('manager', async () => (await db.query<{ r: { status: string } }>(`SELECT public.acquire_schedule_pools($1, $2, $3::uuid[]) AS r`, [asked.ev, asked.row, [pool]])).rows[0]!.r.status);
  assert.equal(seat, 'full');
  assert.equal((await db.query(`SELECT 1 FROM public.vendor_schedule_pool_bookings WHERE released_at IS NULL`)).rows.length, 1);
});
