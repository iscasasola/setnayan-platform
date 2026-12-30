/**
 * A FIRST PAYMENT THE HOSTS REMOVE IS NOT RECORDED ANY MORE — migration `a_first_payment_can_be_taken_back`, run against
 * the replayed schema, each step as the session that takes it (the hosts, the shop's owner).
 *
 * The mark on the booking and the payment's row go together: the hosts can record again, the shop has nothing to confirm,
 * the day goes back to the shop, and the booking fee has no due date until money is recorded again. A payment the shop
 * answered stays, with its mark. Without the trigger ①, ②, ③ and ⑤ are red.
 *
 * Run from apps/web: pnpm exec tsx --test tests/db/a-first-payment-can-be-taken-back.db.test.ts
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid } from './replay-migrations';

let db: PGlite;
let shop = '';
let owner = '';
let pool = '';
let n = 0;

type Row = Record<string, unknown>;
async function run(uid: string | null, sql: string, args: unknown[] = []): Promise<Row[]> {
  await db.exec('RESET ROLE');
  await setAuthUid(db, uid);
  if (uid) await db.exec('SET ROLE authenticated');
  try {
    return (await db.query<Row>(sql, args as never[])).rows;
  } finally {
    await db.exec('RESET ROLE');
    await setAuthUid(db, null);
  }
}
const id = async (sql: string, args: unknown[] = []) => String(Object.values((await run(null, sql, args))[0] ?? { x: null })[0]);
const user = (email: string) => id(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, '{"account_type":"customer"}'::jsonb) RETURNING id`, [email]);

type World = { couple: string; event: string; main: string };

/** A sourced booking the shop agreed to, with its fee opened. `ahead` = the event's day; two worlds may share one. */
async function booked(ahead = 200 + n): Promise<World> {
  const tag = `t${++n}`;
  const couple = await user(`${tag}@taken-back.test`);
  const event = await id(`INSERT INTO public.events (display_name, event_type, event_date, event_date_precision) VALUES ($1, 'birthday', (now() AT TIME ZONE 'Asia/Manila')::date + $2::int, 'day') RETURNING event_id`, [tag, ahead]);
  await run(null, `INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [event, couple]);
  await run(null, `INSERT INTO public.chat_threads (event_id, vendor_profile_id, inquiry_source) VALUES ($1, $2, 'explore')`, [event, shop]);
  const main = await id(
    `INSERT INTO public.event_vendors (event_id, vendor_name, category, status, marketplace_vendor_id, total_cost_php, lock_agreed_at)
     VALUES ($1, 'Lab Table', 'catering'::public.vendor_category, 'contracted', $2, 30000, now()) RETURNING vendor_id`,
    [event, shop],
  );
  await run(null, `SELECT public.booking_fee_open_lock_charge($1)`, [main]);
  return { couple, event, main };
}

/** As `recordDeposit` writes it: the day, then the mark, then the payment with the note that makes it the first one. */
async function hold(w: World): Promise<string> {
  return String((await run(w.couple, `SELECT public.acquire_schedule_pools($1, $2, ARRAY[$3]::uuid[]) ->> 'status' AS r`, [w.event, w.main, pool]))[0]!.r);
}
async function record(w: World): Promise<void> {
  assert.equal(await hold(w), 'ok');
  await run(w.couple, `UPDATE public.event_vendors SET deposit_recorded_at = now(), deposit_paid_php = 15000, deposit_proof_url = 'r2://thread-files/proof.jpg', deposit_method_label = 'GCash' WHERE vendor_id = $1`, [w.main]);
  await run(w.couple, `INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php, notes) VALUES ($1, $2, 15000, 'Deposit (date held · awaiting vendor confirmation)')`, [w.event, w.main]);
}
const remove = (w: World) => run(w.couple, `DELETE FROM public.event_vendor_payments WHERE vendor_id = $1 AND is_deposit_record RETURNING payment_id`, [w.main]);
const yes = async (w: World) => String((await run(owner, `SELECT public.acknowledge_vendor_deposit($1) ->> 'status' AS r`, [w.main]))[0]!.r);

async function look(w: World): Promise<Row> {
  return (
    await run(
      null,
      `SELECT ev.deposit_recorded_at IS NOT NULL AS marked, ev.deposit_acknowledged_at IS NOT NULL AS confirmed,
              ev.deposit_paid_php IS NULL AND ev.deposit_proof_url IS NULL AND ev.deposit_method_label IS NULL AS clean, ev.status::text,
              (SELECT count(*)::int FROM public.event_vendor_payments p WHERE p.vendor_id = ev.vendor_id) AS payments,
              (SELECT count(*)::int FROM public.vendor_schedule_pool_bookings b WHERE b.event_vendor_id = ev.vendor_id AND b.released_at IS NULL) AS held
         FROM public.event_vendors ev WHERE ev.vendor_id = $1`,
      [w.main],
    )
  )[0]!;
}
/** The booking's fees, each with the days until it is due (null = no due date yet). */
const fees = async (w: World) =>
  (await run(null, `SELECT status, (expires_at AT TIME ZONE 'Asia/Manila')::date - (now() AT TIME ZONE 'Asia/Manila')::date AS days FROM public.booking_fee_charges WHERE event_vendor_id = $1`, [w.main])).map((r) => [r.status, r.days]);
const gift = async () => (await run(null, `SELECT balance, held FROM public.shop_gift_pack_stock_status($1, NULL) WHERE pack_code = 'PAPIC_GUEST_150'`, [shop]))[0];

before(async () => {
  db = (await createReplayedDb()).db;
  owner = await user('shop@taken-back.test');
  shop = await id(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1, 'Lab Table', 'Manila', ARRAY['catering']::text[], 'verified', now(), 'verified') RETURNING vendor_profile_id`,
    [owner],
  );
  pool = await id(`INSERT INTO public.vendor_schedule_pools (vendor_profile_id, pool_label, daily_booking_capacity) VALUES ($1, 'Lab', 1) RETURNING pool_id`, [shop]);
  for (let i = 0; i < 5; i++) await booked(); // the free first bookings
});
after(async () => {
  await db?.close();
});

test('① removed: the mark, the picture and the day go with it, and the booking stays agreed', async () => {
  const w = await booked();
  await record(w);
  assert.deepEqual(await look(w), { marked: true, confirmed: false, clean: false, status: 'contracted', payments: 1, held: 1 });
  assert.equal((await remove(w)).length, 1);
  assert.deepEqual(await look(w), { marked: false, confirmed: false, clean: true, status: 'contracted', payments: 0, held: 0 });
  assert.equal(await yes(w), 'not_recorded', 'the shop has nothing to confirm');
  assert.equal((await look(w)).confirmed, false);
});

test('② the fee: no due date while nothing is recorded; recorded again, 7 days from then and still one fee', async () => {
  const w = await booked();
  assert.deepEqual(await fees(w), [['pending', null]]);
  await record(w);
  assert.deepEqual(await fees(w), [['pending', 7]]);
  // The first record was three days ago: the date it gave does not come back.
  await run(null, `UPDATE public.event_vendor_payments SET created_at = now() - interval '3 days' WHERE vendor_id = $1`, [w.main]);
  await remove(w);
  assert.deepEqual(await fees(w), [['pending', null]]);
  await record(w);
  assert.deepEqual(await look(w), { marked: true, confirmed: false, clean: false, status: 'contracted', payments: 1, held: 1 });
  assert.deepEqual(await fees(w), [['pending', 7]]);
  assert.equal(await yes(w), 'ok');
  assert.deepEqual(await fees(w), [['pending', 7]]);
});

test('③ a gift the shop set aside stays set aside, and is given once, when a payment is confirmed', async () => {
  const w = await booked();
  await run(null, `INSERT INTO public.shop_gift_stock_entries (vendor_profile_id, gift_kind, delta, kind, pack_code, packs) VALUES ($1, 'papic', 150, 'bought', 'PAPIC_GUEST_150', 1)`, [shop]);
  assert.equal(await id(`SELECT public.booking_gift_pick($1, ARRAY['PAPIC_GUEST_150'], 'none', false) ->> 'status'`, [w.main]), 'ok');
  assert.deepEqual(await gift(), { balance: 1, held: 1 });
  await record(w);
  await remove(w);
  assert.deepEqual(await gift(), { balance: 1, held: 1 });
  await record(w);
  assert.equal(await yes(w), 'ok');
  await run(null, `SELECT public.shop_gift_deliver_for_booking($1)`, [w.main]);
  assert.deepEqual(await gift(), { balance: 0, held: 0 });
});

test('④ answered by the shop, it stays: confirmed or "Not received", the row and the mark are both kept', async () => {
  const confirmed = await booked();
  await record(confirmed);
  assert.equal(await yes(confirmed), 'ok');
  await assert.rejects(remove(confirmed));
  assert.deepEqual(await look(confirmed), { marked: true, confirmed: true, clean: false, status: 'contracted', payments: 1, held: 1 });

  const refused = await booked();
  await record(refused);
  assert.equal(String((await run(owner, `SELECT public.reject_vendor_deposit($1, 'Nothing arrived') ->> 'status' AS r`, [refused.main]))[0]!.r), 'ok');
  await assert.rejects(remove(refused));
  const after = await look(refused);
  assert.deepEqual([after.marked, after.payments], [true, 1]);
});

test('⑤ another couple takes the free day first: the first one reads that it is gone', async () => {
  const day = 700;
  const first = await booked(day);
  const second = await booked(day);
  await record(first);
  assert.equal(await hold(second), 'full');
  await remove(first);
  await record(second);
  assert.equal(await hold(first), 'full', 'recordDeposit asks for the day before it writes, and writes nothing on this answer');
  assert.deepEqual(await look(first), { marked: false, confirmed: false, clean: true, status: 'contracted', payments: 0, held: 0 });
});

test('⑥ a payment beside it: removing that one touches nothing, removing the first leaves it', async () => {
  const w = await booked();
  await record(w);
  const later = String((await run(w.couple, `INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php, notes) VALUES ($1, $2, 5000, NULL) RETURNING payment_id`, [w.event, w.main]))[0]!.payment_id);
  await remove(w);
  const left = await look(w);
  assert.deepEqual([left.marked, left.payments, left.held], [false, 1, 0]);
  await record(w);
  assert.equal((await run(w.couple, `DELETE FROM public.event_vendor_payments WHERE payment_id = $1 RETURNING payment_id`, [later])).length, 1);
  assert.deepEqual(await look(w), { marked: true, confirmed: false, clean: false, status: 'contracted', payments: 1, held: 1 });
});

test('⑦ a day a settled booking fee holds stays held', async () => {
  const w = await booked();
  await record(w);
  await run(null, `UPDATE public.booking_fee_charges SET status = 'waived_promo' WHERE event_vendor_id = $1`, [w.main]);
  await remove(w);
  const left = await look(w);
  assert.deepEqual([left.marked, left.held], [false, 1]);
});

test('⑧ a stranger removes nothing, and deleting the whole event still works', async () => {
  const w = await booked();
  await record(w);
  const stranger = await user('stranger@taken-back.test');
  assert.equal((await run(stranger, `DELETE FROM public.event_vendor_payments WHERE vendor_id = $1 RETURNING payment_id`, [w.main])).length, 0);
  assert.equal((await look(w)).marked, true);
  await run(null, `DELETE FROM public.events WHERE event_id = $1`, [w.event]);
  assert.equal(await id(`SELECT count(*) FROM public.event_vendor_payments WHERE vendor_id = $1`, [w.main]), '0');
});
