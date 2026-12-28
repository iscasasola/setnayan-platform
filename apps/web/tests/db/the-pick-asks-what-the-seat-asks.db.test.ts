/**
 * 📅 `booked_lines_refused_on` against the replayed schema: the answers of the seat gate (`acquire_schedule_pools`), read
 * only, and the event's own seat and block never in its own way.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { createReplayedDb, type ReplayResult } from './replay-migrations';

let db: ReplayResult['db'];
let n = 0;
const id = async (sql: string, args: unknown[] = []) =>
  String(Object.values((await db.query<Record<string, unknown>>(sql, args as never[])).rows[0] ?? { x: null })[0]);

type World = { shop: string; pool: string; event: string; booking: string };

async function eventAt(shop: string, date: string, precision: string): Promise<{ event: string; booking: string }> {
  const event = await id(`INSERT INTO public.events (display_name, event_type, event_date, event_date_precision, timezone) VALUES ('Pick', 'birthday', $1, $2, 'Asia/Manila') RETURNING event_id`, [date, precision]);
  const booking = await id(`INSERT INTO public.event_vendors (event_id, vendor_name, category, status, marketplace_vendor_id) VALUES ($1, 'Lab Table', 'catering', 'considering', $2) RETURNING vendor_id`, [event, shop]);
  return { event, booking };
}
const status = (booking: string, to: string) => db.query(`UPDATE public.event_vendors SET status = $2::public.vendor_status WHERE vendor_id = $1`, [booking, to]);

/** A shop with one schedule of `places` a day, and an event in July 2031 that booked it. */
async function world(places: number): Promise<World> {
  const tag = `pick${++n}`;
  const owner = await id(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, '{"account_type":"customer"}'::jsonb) RETURNING id`, [`${tag}@pick.test`]);
  const shop = await id(`INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services) VALUES ($1, $2, 'Manila', ARRAY['catering']::text[]) RETURNING vendor_profile_id`, [owner, tag]);
  const pool = await id(`INSERT INTO public.vendor_schedule_pools (vendor_profile_id, pool_label, daily_booking_capacity) VALUES ($1, 'Lab', $2) RETURNING pool_id`, [shop, places]);
  const mine = await eventAt(shop, '2031-07-01', 'month');
  await status(mine.booking, 'deposit_paid');
  return { shop, pool, ...mine };
}
const DAYS = ['2031-07-01', '2031-07-05', '2031-07-06'];
const refused = async (w: World, pools: string[] = [w.pool]) =>
  (
    await db.query<{ d: string }>(`SELECT refused_on::text || ' ' || why AS d FROM public.booked_lines_refused_on($1, $2::jsonb, $3::date[]) ORDER BY 1`, [w.event, JSON.stringify([{ line: w.booking, pools }]), DAYS])
  ).rows.map((r) => r.d);
const block = (shop: string, day: string, source: string) =>
  db.query(`INSERT INTO public.vendor_calendar_blocks (vendor_profile_id, blocked_at, blocked_until, block_label, block_source) VALUES ($1, ($2 || ' 00:00+08')::timestamptz, ($2 || ' 23:30+08')::timestamptz, 'Held', $3)`, [shop, day, source]);
const seat = (w: World, b: { event: string; booking: string }, day: string) =>
  db.query(`INSERT INTO public.vendor_schedule_pool_bookings (pool_id, vendor_profile_id, event_vendor_id, event_id, booked_date) VALUES ($1, $2, $3, $4, $5)`, [w.pool, w.shop, b.booking, b.event, day]);

before(async () => {
  db = (await createReplayedDb()).db;
});
after(async () => {
  await db?.close();
});

test('an open calendar refuses nothing; a full, closed, held or own-approval day is refused with its reason', async () => {
  const w = await world(1);
  assert.deepEqual(await refused(w), []);
  await block(w.shop, '2031-07-05', 'manual');
  await seat(w, await eventAt(w.shop, '2031-07-06', 'day'), '2031-07-06');
  await db.query(`INSERT INTO public.vendor_calendar_day_states (vendor_profile_id, state_date, day_state) VALUES ($1, '2031-07-01', 'locked')`, [w.shop]);
  assert.deepEqual(await refused(w), ['2031-07-01 locked', '2031-07-05 blocked', '2031-07-06 full']);
  await db.query(`UPDATE public.vendor_calendar_day_states SET day_state = 'whitelist' WHERE vendor_profile_id = $1`, [w.shop]);
  assert.equal((await refused(w))[0], '2031-07-01 whitelist');
});

test('one place a day: another event’s blocked day is full without a seat; its own blocked day is not', async () => {
  const w = await world(1);
  const other = await eventAt(w.shop, '2031-07-05', 'day');
  await status(other.booking, 'deposit_paid');
  assert.deepEqual(await refused(w), ['2031-07-05 full']);

  const own = await world(1);
  await db.query(`UPDATE public.events SET event_date = '2031-07-06', event_date_precision = 'day' WHERE event_id = $1`, [own.event]);
  assert.equal(await id(`SELECT count(*) FROM public.vendor_calendar_blocks WHERE vendor_profile_id = $1`, [own.shop]), '1', 'its own day is blocked');
  await seat(own, own, '2031-07-06');
  assert.deepEqual(await refused(own), []);
  assert.deepEqual(await refused(own, []), [], 'nor for a shop without a schedule');
});

test('three places a day: one other event does not stand in the way', async () => {
  const w = await world(3);
  const other = await eventAt(w.shop, '2031-07-05', 'day');
  await status(other.booking, 'deposit_paid');
  await seat(w, other, '2031-07-05');
  assert.deepEqual(await refused(w), []);
});

test('July, then July 1: the event does not meet a block of its own', async () => {
  const w = await world(1);
  assert.equal(await id(`SELECT count(*) FROM public.vendor_calendar_blocks WHERE vendor_profile_id = $1`, [w.shop]), '0');
  assert.deepEqual(await refused(w), []);
  assert.deepEqual(await refused(w, []), []);
});

test('the lines of one package need one place', async () => {
  const w = await world(1);
  const event = await id(`INSERT INTO public.events (display_name, event_type, event_date, event_date_precision, timezone) VALUES ('Pack', 'birthday', '2031-07-01', 'month', 'Asia/Manila') RETURNING event_id`);
  const pkg = await id(`INSERT INTO public.vendor_packages (vendor_profile_id, package_name, total_price_centavos, primary_canonical_service) VALUES ($1, 'Garden table', 8000000, 'catering') RETURNING package_id`, [w.shop]);
  const booked = await id(`INSERT INTO public.event_vendor_packages (event_id, package_id, status, locked_at, total_locked_centavos) VALUES ($1, $2, 'locked', now(), 8000000) RETURNING booking_id`, [event, pkg]);
  const line = (category: string, role: string) =>
    id(`INSERT INTO public.event_vendors (event_id, vendor_name, category, status, marketplace_vendor_id, event_vendor_package_id, package_role) VALUES ($1, 'Lab Table', $2::public.vendor_category, 'contracted', $3, $4, $5) RETURNING vendor_id`, [event, category, w.shop, booked, role]);
  const lines = [await line('catering', 'anchor'), await line('photobooth', 'covered')];
  const refusedLines = async () =>
    Number(await id(`SELECT count(*) FROM public.booked_lines_refused_on($1, $2::jsonb, ARRAY['2031-07-05']::date[])`, [event, JSON.stringify(lines.map((l) => ({ line: l, pools: [w.pool] })))]));
  assert.equal(await refusedLines(), 0);
  await seat(w, await eventAt(w.shop, '2031-07-05', 'day'), '2031-07-05');
  assert.equal(await refusedLines(), 2, 'anti-vacuity: with the place taken both lines are refused');
});

test('only the server may ask', async () => {
  for (const role of ['anon', 'authenticated'])
    assert.equal(await id(`SELECT has_function_privilege($1, 'public.booked_lines_refused_on(uuid, jsonb, date[])', 'EXECUTE')`, [role]), 'false', role);
});
