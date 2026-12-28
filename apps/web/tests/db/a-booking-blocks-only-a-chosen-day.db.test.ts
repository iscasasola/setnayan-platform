/**
 * 📅 A booking holds a day in the shop's calendar only when the hosts chose that day. "July 2027" is stored as 1 July;
 * nobody chose the 1st, and the shop still sells it. Run against the replayed schema.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { createReplayedDb, type ReplayResult } from './replay-migrations';

let db: ReplayResult['db'];
let n = 0;
const id = async (sql: string, args: unknown[] = []) =>
  String(Object.values((await db.query<Record<string, unknown>>(sql, args as never[])).rows[0] ?? { x: null })[0]);

/** A shop with one booking at one event, and the days its calendar holds. */
async function world(date: string, precision: string, status = 'considering') {
  const tag = `chosen${++n}`;
  const owner = await id(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, '{"account_type":"customer"}'::jsonb) RETURNING id`, [`${tag}@chosen.test`]);
  const shop = await id(`INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services) VALUES ($1, $2, 'Manila', ARRAY['catering']::text[]) RETURNING vendor_profile_id`, [owner, tag]);
  const { event, booking } = await booked(shop, date, precision, status);
  return { shop, event, booking };
}
async function booked(shop: string, date: string, precision: string, status: string) {
  const event = await id(`INSERT INTO public.events (display_name, event_type, event_date, event_date_precision, timezone) VALUES ('Chosen', 'birthday', $1, $2, 'Asia/Manila') RETURNING event_id`, [date, precision]);
  const booking = await id(`INSERT INTO public.event_vendors (event_id, vendor_name, category, status, marketplace_vendor_id) VALUES ($1, 'Lab Table', 'catering', 'considering', $2) RETURNING vendor_id`, [event, shop]);
  if (status !== 'considering') await book(booking, status);
  return { event, booking };
}
const book = (booking: string, status = 'deposit_paid') => db.query(`UPDATE public.event_vendors SET status = $2::public.vendor_status WHERE vendor_id = $1`, [booking, status]);
const pick = (event: string, date: string, precision: string) => db.query(`UPDATE public.events SET event_date = $2, event_date_precision = $3 WHERE event_id = $1`, [event, date, precision]);
const held = async (shop: string) =>
  (await db.query<{ d: string }>(`SELECT (blocked_at AT TIME ZONE 'Asia/Manila')::date::text || ' ' || block_source AS d FROM public.vendor_calendar_blocks WHERE vendor_profile_id = $1 ORDER BY 1`, [shop])).rows.map((r) => r.d);
const block = (shop: string, day: string, source: string) =>
  db.query(`INSERT INTO public.vendor_calendar_blocks (vendor_profile_id, blocked_at, blocked_until, block_label, block_source) VALUES ($1, ($2 || ' 00:00+08')::timestamptz, ($2 || ' 23:30+08')::timestamptz, 'Held', $3)`, [shop, day, source]);

before(async () => {
  db = (await createReplayedDb()).db;
});
after(async () => {
  await db?.close();
});

test('a booking for a month holds no day; the picked day is held, 1 July too', async () => {
  const w = await world('2031-07-01', 'month', 'deposit_paid');
  assert.deepEqual(await held(w.shop), []);
  await pick(w.event, '2031-07-18', 'day');
  assert.deepEqual(await held(w.shop), ['2031-07-18 setnayan_booking']);
  await pick(w.event, '2031-07-01', 'month');
  assert.deepEqual(await held(w.shop), []);
  // The date stays, only what is known of it changes.
  await pick(w.event, '2031-07-01', 'day');
  assert.deepEqual(await held(w.shop), ['2031-07-01 setnayan_booking']);
});

test('a "year" booking on 1 January keeps its block: until the older rows are marked, that row is its day', async () => {
  const w = await world('2031-01-01', 'year', 'deposit_paid');
  assert.deepEqual(await held(w.shop), ['2031-01-01 setnayan_booking']);
  await freeOldBlocks();
  assert.deepEqual(await held(w.shop), ['2031-01-01 setnayan_booking']);
});

/** The migration's own last step, read from its file and run once more over rows made for it. */
async function freeOldBlocks() {
  const dir = join(import.meta.dirname, '..', '..', '..', '..', 'supabase', 'migrations');
  const file = readdirSync(dir).find((f) => f.endsWith('_a_booking_blocks_only_a_chosen_day.sql'));
  assert.ok(file, 'the migration is gone');
  const step = /DO \$\$[\s\S]*?END \$\$;/.exec(readFileSync(join(dir, file), 'utf8'))?.[0];
  assert.ok(step, 'the migration no longer frees the blocks made on a stand-in day');
  await db.exec(step);
}

test('a block made earlier on a month’s first day is freed; the shop’s own block and a chosen day stay', async () => {
  const freed = await world('2031-07-01', 'month', 'deposit_paid');
  await block(freed.shop, '2031-07-01', 'setnayan_booking');

  const own = await world('2031-07-01', 'month', 'deposit_paid');
  await block(own.shop, '2031-07-01', 'manual');

  // Another event of the same shop chose that very day.
  const shared = await world('2031-07-01', 'month', 'deposit_paid');
  await booked(shared.shop, '2031-07-01', 'day', 'deposit_paid');
  assert.deepEqual(await held(shared.shop), ['2031-07-01 setnayan_booking']);

  await freeOldBlocks();
  assert.deepEqual(await held(freed.shop), []);
  assert.deepEqual(await held(own.shop), ['2031-07-01 manual']);
  assert.deepEqual(await held(shared.shop), ['2031-07-01 setnayan_booking']);
});
