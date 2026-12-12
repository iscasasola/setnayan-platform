/**
 * ⏳ THE FEE IS DUE A WEEK AFTER THE FIRST PAYMENT, AND AN OVERDUE FEE STOPS THE NEXT YES — the SQL half, against the
 * replayed migrations. Covers 20271384044129_the_fee_is_due_a_week_after_the_first_payment.sql.
 *
 * Owner, 9 Dec 2026 (specs DECISION_LOG cb0e43d2 #4, d6c0c64f "Yes, both"):
 *   a · a fee made at the yes has NO due date until the couple's first payment; then it is due 7 days later;
 *   a · the couple's own record starts the clock, and so does the supplier's confirmation, whichever is first;
 *   b · while a fee is overdue the shop's next yes is refused by the database; an agreed booking keeps working.
 *
 * Run: pnpm --filter @setnayan/web test:db
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';

import { createReplayedDb, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: PGlite;
let n = 0;
const uniq = () => `due-${Date.now()}-${++n}`;

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  await db.query(`UPDATE public.platform_settings SET booking_fee_minting_live = TRUE WHERE id = 1`);
});

after(async () => {
  await db?.close();
});

async function manilaDay(days: number): Promise<string> {
  const r = await db.query<{ d: string }>(
    `SELECT to_char((NOW() AT TIME ZONE 'Asia/Manila')::date + $1::int, 'YYYY-MM-DD') AS d`,
    [days],
  );
  return r.rows[0]!.d;
}

async function newVendor(): Promise<string> {
  const u = await db.query<{ id: string }>(
    `INSERT INTO auth.users (email, raw_user_meta_data)
     VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`,
    [`${uniq()}@fee.test`],
  );
  const v = await db.query<{ vendor_profile_id: string }>(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1, 'Due Date Caterer', 'Manila', ARRAY['photography']::text[], 'verified', NOW(), 'verified')
     RETURNING vendor_profile_id`,
    [u.rows[0]!.id],
  );
  return v.rows[0]!.vendor_profile_id;
}

/** A Setnayan-sourced booking. `status` 'contracted' = agreed; 'considering' = an ask not answered yet. */
async function newBooking(vendorProfileId: string, status: 'contracted' | 'considering' = 'contracted') {
  const e = await db.query<{ event_id: string }>(
    `INSERT INTO public.events (display_name, event_type) VALUES ($1, 'birthday') RETURNING event_id`,
    [uniq()],
  );
  const eventId = e.rows[0]!.event_id;
  const r = await db.query<{ vendor_id: string }>(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, total_cost_php, marketplace_vendor_id, lock_agreed_at)
     VALUES ($1, 'photographer', 'Due Date Caterer', $2::public.vendor_status, 100000, $3,
             CASE WHEN $2 = 'contracted' THEN NOW() END) RETURNING vendor_id`,
    [eventId, status, vendorProfileId],
  );
  await db.query(
    `INSERT INTO public.chat_threads (event_id, vendor_profile_id, inquiry_source) VALUES ($1, $2, 'explore')`,
    [eventId, vendorProfileId],
  );
  return { eventId, evId: r.rows[0]!.vendor_id };
}

async function openLockCharge(evId: string): Promise<{ charge_id?: string; status?: string }> {
  const r = await db.query<{ result: { charge_id?: string; status?: string } }>(
    `SELECT public.booking_fee_open_lock_charge($1) AS result`,
    [evId],
  );
  return r.rows[0]!.result;
}

/** The first billed (pending, non-zero) primary charge this shop gets — warming past any free courtesy first. */
async function billedBooking(vendorProfileId: string) {
  for (let i = 0; i < 8; i++) {
    const b = await newBooking(vendorProfileId);
    const c = await openLockCharge(b.evId);
    const row = await db.query<{ status: string; amount_charged_centavos: string }>(
      `SELECT status, amount_charged_centavos FROM public.booking_fee_charges WHERE charge_id = $1`,
      [c.charge_id ?? null],
    );
    const ch = row.rows[0];
    if (ch && ch.status === 'pending' && Number(ch.amount_charged_centavos) > 0) return { ...b, chargeId: c.charge_id! };
  }
  throw new Error('no billed booking after 8 tries — the fixture no longer reaches a billed fee');
}

async function dueOf(chargeId: string): Promise<string | null> {
  const r = await db.query<{ due: string | null }>(
    `SELECT to_char((expires_at AT TIME ZONE 'Asia/Manila')::date, 'YYYY-MM-DD') AS due
       FROM public.booking_fee_charges WHERE charge_id = $1`,
    [chargeId],
  );
  return r.rows[0]!.due;
}

async function overdue(vendorProfileId: string): Promise<boolean> {
  const r = await db.query<{ o: boolean }>(`SELECT public.booking_fee_shop_overdue($1) AS o`, [vendorProfileId]);
  return r.rows[0]!.o;
}

async function couplePays(eventId: string, evId: string): Promise<string> {
  const r = await db.query<{ payment_id: string }>(
    `INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php) VALUES ($1, $2, 5000) RETURNING payment_id`,
    [eventId, evId],
  );
  return r.rows[0]!.payment_id;
}

test('a · made at the yes, the fee has no due date until the couple pays — and nothing is overdue', async () => {
  const shop = await newVendor();
  const b = await billedBooking(shop);
  assert.equal(await dueOf(b.chargeId), null, 'a fee with no payment yet must not carry a due date');
  assert.equal(await overdue(shop), false);
});

test('a · the couple’s own record starts the clock: due 7 days later (Manila)', async () => {
  const shop = await newVendor();
  const b = await billedBooking(shop);
  await couplePays(b.eventId, b.evId);
  assert.equal(await dueOf(b.chargeId), await manilaDay(7));
  assert.equal(await overdue(shop), false, 'a fee due in 7 days is not overdue');
});

test('a · the supplier’s confirmation starts it too; a refused record does not', async () => {
  const shop = await newVendor();
  const b = await billedBooking(shop);
  const p = await couplePays(b.eventId, b.evId);
  await db.query(`UPDATE public.event_vendor_payments SET payment_refused_at = NOW() WHERE payment_id = $1`, [p]);
  assert.equal(await dueOf(b.chargeId), null, 'a refused payment is not a payment');
  await db.query(`UPDATE public.event_vendors SET deposit_acknowledged_at = NOW() WHERE vendor_id = $1`, [b.evId]);
  assert.equal(await dueOf(b.chargeId), await manilaDay(7));
});

test('b · an overdue fee refuses the shop’s NEXT yes in the database; an agreed booking keeps working', async () => {
  const shop = await newVendor();
  const b = await billedBooking(shop);
  await couplePays(b.eventId, b.evId);
  // Seven days pass: the due day is yesterday.
  await db.query(
    `UPDATE public.booking_fee_charges
        SET expires_at = (((NOW() AT TIME ZONE 'Asia/Manila')::date - 1) + TIME '12:00') AT TIME ZONE 'Asia/Manila'
      WHERE charge_id = $1`,
    [b.chargeId],
  );
  assert.equal(await overdue(shop), true);

  const next = await newBooking(shop, 'considering');
  await assert.rejects(
    db.query(`UPDATE public.event_vendors SET lock_agreed_at = NOW() WHERE vendor_id = $1`, [next.evId]),
    /booking_fee_overdue/,
    'the yes went through while a fee was overdue',
  );

  // The booking it already has keeps working: a later write to an agreed row is never re-checked.
  await db.query(`UPDATE public.event_vendors SET lock_agreed_at = NOW() - INTERVAL '1 minute' WHERE vendor_id = $1`, [b.evId]);
  await db.query(`UPDATE public.event_vendors SET deposit_acknowledged_at = NOW() WHERE vendor_id = $1`, [b.evId]);

  // Paid → the stop lifts.
  await db.query(`SELECT public.booking_fee_settle_charge($1,'manual','ORD-DUE')`, [b.chargeId]);
  assert.equal(await overdue(shop), false);
  await db.query(`UPDATE public.event_vendors SET lock_agreed_at = NOW() WHERE vendor_id = $1`, [next.evId]);
});

test('b · a fee under dispute does not stop the yes', async () => {
  const shop = await newVendor();
  const b = await billedBooking(shop);
  await db.query(
    `UPDATE public.booking_fee_charges SET expires_at = NOW() - INTERVAL '3 days' WHERE charge_id = $1`,
    [b.chargeId],
  );
  assert.equal(await overdue(shop), true);
  await db.query(
    `INSERT INTO public.booking_fee_disputes (charge_id, vendor_profile_id, reason, status)
     VALUES ($1, $2, 'not my booking', 'under_review')`,
    [b.chargeId, shop],
  );
  assert.equal(await overdue(shop), false);
});
