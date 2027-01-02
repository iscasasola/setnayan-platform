/**
 * THE FEE WAITS FOR A PAYMENT THAT CAME (owner, 2 Jan 2027 · migration the_fee_waits_for_a_payment_that_came).
 *
 * "It never arrived" takes the booking fee's due date away the first time. Recorded again, or decided by Setnayan: 7 days
 * from then. The shop's own "it arrived after all": the days that were left, at least 2. A second answer moves nothing
 * until Setnayan decides. Every case reads the date off the bill itself, in whole Manila days from today.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid } from './replay-migrations';

let db: PGlite;
let admin: string;
let n = 0;

const one = async <T>(sql: string, args: unknown[] = []): Promise<T> => (await db.query<T>(sql, args)).rows[0]!;
const user = async (): Promise<string> =>
  (await one<{ id: string }>(
    `INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`,
    [`first-again-${++n}@test.local`],
  )).id;

before(async () => {
  db = (await createReplayedDb()).db;
  admin = await user();
  await db.query(
    `INSERT INTO public.users (user_id, email, account_type) VALUES ($1,'first-again-admin@test.local','admin')
     ON CONFLICT (user_id) DO UPDATE SET account_type = 'admin'`,
    [admin],
  );
});
after(async () => {
  await db?.close();
});

async function as<T>(uid: string, sql: string, params: unknown[]): Promise<T> {
  await setAuthUid(db, uid);
  await db.exec('BEGIN');
  try {
    await db.exec('SET LOCAL ROLE authenticated');
    const out = (await db.query<{ out: T }>(sql, params)).rows[0]!.out;
    await db.exec('COMMIT');
    return out;
  } catch (e) {
    await db.exec('ROLLBACK');
    throw e;
  } finally {
    await setAuthUid(db, null);
  }
}

type Booking = { event: string; id: string; supplier: string; couple: string };
/** A sourced booking of two instalments (0 = `first`, 1 = `last`), on an event with no free path: it carries a real fee. */
async function booking(first = 7000, last = 28000): Promise<Booking> {
  const supplier = await user();
  const couple = await user();
  const shop = (await one<{ id: string }>(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1,'Test Studio','Manila',ARRAY['photography']::text[],'verified',NOW(),'verified') RETURNING vendor_profile_id AS id`,
    [supplier],
  )).id;
  const event = (await one<{ id: string }>(
    `INSERT INTO public.events (for_whom, display_name, event_type, event_date) VALUES ('someone','A celebration','birthday','2030-05-15') RETURNING event_id AS id`,
  )).id;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1,$2,'couple')`, [event, couple]);
  const id = (await one<{ id: string }>(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id, total_cost_php)
     VALUES ($1,'photographer','Test Studio','contracted',$2,$3) RETURNING vendor_id AS id`,
    [event, shop, first + last],
  )).id;
  await db.query(`INSERT INTO public.chat_threads (event_id, vendor_profile_id, inquiry_source) VALUES ($1,$2,'explore')`, [event, shop]);
  await db.query(
    `INSERT INTO public.event_vendor_payment_plan (event_id, event_vendor_id, instances_json) VALUES ($1,$2,$3::jsonb)`,
    [event, id, JSON.stringify([{ seq: 0, label: 'First', amount_php: first }, { seq: 1, label: 'Final', amount_php: last }])],
  );
  return { event, id, supplier, couple };
}
/** The couple's "Record deposit": its row names no instalment. */
async function recordFirst(b: Booking, amount = 7000): Promise<string> {
  await as(b.couple, `UPDATE public.event_vendors SET deposit_recorded_at = NOW(), deposit_method_label = 'GCash' WHERE vendor_id = $1 RETURNING 1 AS out`, [b.id]);
  const p = await as<string>(
    b.couple,
    `INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php, method, notes)
     VALUES ($1,$2,$3,'GCash','Downpayment (lock · awaiting vendor confirmation)') RETURNING payment_id AS out`,
    [b.event, b.id, amount],
  );
  assert.equal((await row(p)).is_deposit_record, true);
  return p;
}
const log = (b: Booking, amount: number, seq: number | null) =>
  as<string>(
    b.couple,
    `INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php, schedule_instance_seq) VALUES ($1,$2,$3,$4) RETURNING payment_id AS out`,
    [b.event, b.id, amount, seq],
  );
const refuseFirst = (b: Booking) => as(b.supplier, `SELECT public.reject_vendor_deposit($1,'never came') AS out`, [b.id]);
const confirm = (b: Booking, p: string) => as(b.supplier, `SELECT public.confirm_vendor_payment($1) IS NULL AS out`, [p]);
type Env = { status: string; later_payment_id?: string };
const rule = (b: Booking, outcome = 'payment_stands') =>
  as<Env>(admin, `SELECT public.settle_vendor_deposit_dispute($1,$2,'checked the bank') AS out`, [b.id, outcome]);
type Row = { is_deposit_record: boolean; confirmed: boolean; refused: boolean; outcome: string | null };
const row = (p: string) =>
  one<Row>(
    `SELECT is_deposit_record, vendor_confirmed_at IS NOT NULL AS confirmed, payment_refused_at IS NOT NULL AS refused, payment_dispute_outcome AS outcome
       FROM public.event_vendor_payments WHERE payment_id = $1`,
    [p],
  );
const mint = async (b: Booking) => {
  const r = await one<{ r: { charge_id: string } }>(`SELECT public.booking_fee_open_lock_charge($1) AS r`, [b.id]);
  await db.query(`SELECT public.booking_fee_upsert_vendor_order($1)`, [r.r.charge_id]);
  return r.r.charge_id;
};
/** The whole days from today (Manila) to the due day; null = no date. */
const due = async (b: Booking) =>
  (await one<{ d: number | null }>(
    `SELECT ((expires_at AT TIME ZONE 'Asia/Manila')::date - (NOW() AT TIME ZONE 'Asia/Manila')::date) AS d FROM public.booking_fee_charges WHERE event_vendor_id=$1`, [b.id])).d;
const overdue = async (b: Booking) =>
  (await one<{ o: boolean }>(`SELECT public.booking_fee_shop_overdue(marketplace_vendor_id) AS o FROM public.event_vendors WHERE vendor_id=$1`, [b.id])).o;
/** The payment was logged so many days ago, and its bill was dated from that day. */
const ago = async (p: string, days: number) => {
  await db.query(`UPDATE public.event_vendor_payments SET created_at = NOW() - make_interval(days => $2) WHERE payment_id=$1`, [p, days]);
  await db.query(
    `UPDATE public.booking_fee_charges c SET expires_at = c.expires_at - make_interval(days => $2)
       FROM public.event_vendor_payments p WHERE p.payment_id = $1 AND c.event_vendor_id = p.vendor_id AND c.status = 'pending'`, [p, days]);
};
/** So many days later: everything on the booking is that much older. */
const later = async (b: Booking, days: number) => {
  await db.exec(`SET session_replication_role = replica`);
  for (const sql of [
    `UPDATE public.event_vendor_payments SET created_at = created_at - make_interval(days => $2), payment_refused_at = payment_refused_at - make_interval(days => $2) WHERE vendor_id=$1`,
    `UPDATE public.event_vendors SET deposit_declined_at = deposit_declined_at - make_interval(days => $2) WHERE vendor_id=$1`,
    `UPDATE public.event_vendor_deposit_refusals SET refused_at = refused_at - make_interval(days => $2), closed_at = closed_at - make_interval(days => $2) WHERE event_vendor_id=$1`,
    `UPDATE public.booking_fee_charges SET expires_at = expires_at - make_interval(days => $2) WHERE event_vendor_id=$1`,
  ]) await db.query(sql, [b.id, days]);
  await db.exec(`SET session_replication_role = origin`);
};
const resend = (b: Booking) => db.query(`SELECT public.resend_vendor_deposit($1,$2)`, [b.id, b.couple]);

test('none → 7 days → none on the refusal → 7 days from the resend, one date', async () => {
  const b = await booking(); await mint(b);
  assert.equal(await due(b), null);
  const p = await recordFirst(b); assert.equal(await due(b), 7);
  await ago(p, 5); await refuseFirst(b); assert.equal(await due(b), null);
  await resend(b); assert.equal(await due(b), 7);
  assert.equal((await one<{ n: number }>(`SELECT count(*)::int n FROM public.booking_fee_charges WHERE event_vendor_id=$1`, [b.id])).n, 1);
});
test('disputed: it stands → 7 days from the ruling; it did not arrive → no date', async () => {
  const b = await booking(); await mint(b); await ago(await recordFirst(b), 5); await refuseFirst(b);
  assert.equal((await rule(b)).status, 'ok'); assert.equal(await due(b), 7);
  const c = await booking(); await mint(c); await ago(await recordFirst(c), 5); await refuseFirst(c);
  assert.equal((await rule(c, 'not_received')).status, 'ok'); assert.equal(await due(c), null);
});
test('the shop confirms after all → the days it had left, at least 2; a separate later payment → from that one', async () => {
  const b = await booking(); await mint(b); const p = await recordFirst(b); await ago(p, 5); await refuseFirst(b);
  await confirm(b, p); assert.equal(await due(b), 2);
  const c = await booking(); await mint(c); await ago(await recordFirst(c), 5); await refuseFirst(c);
  await log(c, 7000, 0); assert.equal(await due(c), 7);
});
/** Logged, answered, sent again 3 days ago, answered again now: 4 days are left. */
const second = async () => {
  const b = await booking(); await mint(b); const p = await recordFirst(b); await ago(p, 20); await refuseFirst(b); await resend(b);
  assert.equal(await due(b), 7); await later(b, 3); await refuseFirst(b);
  return { b, p };
};
test('the second refusal: the date stays, and sending again does not move it', async () => {
  const { b } = await second(); assert.equal(await due(b), 4);
  await resend(b); assert.equal(await due(b), 4);
  await refuseFirst(b); assert.equal(await due(b), 4, 'nor a third one');
});
test('the second refusal: it stands → the date stays; the shop confirms → the date stays', async () => {
  const a = await second(); assert.equal((await rule(a.b)).status, 'ok'); assert.equal(await due(a.b), 4);
  const c = await second(); await confirm(c.b, c.p); assert.equal(await due(c.b), 4);
});
test('the second refusal: Setnayan rules it did not arrive → no date; confirmed after that → the days left; sent again → 7', async () => {
  const a = await second(); assert.equal((await rule(a.b, 'not_received')).status, 'ok'); assert.equal(await due(a.b), null);
  await confirm(a.b, a.p); assert.equal(await due(a.b), 4);
  const c = await second(); await rule(c.b, 'not_received'); await resend(c.b); assert.equal(await due(c.b), 7);
});
/** Logged `logged` days ago, "never arrived" `refused` days ago, "it arrived" now. */
const takenBack = async (logged: number, refused: number) => {
  const b = await booking(); await mint(b); const p = await recordFirst(b); await ago(p, logged); await refuseFirst(b);
  await db.exec(`SET session_replication_role = replica`);
  await db.query(`UPDATE public.event_vendors SET deposit_declined_at = NOW() - make_interval(days => $2) WHERE vendor_id=$1`, [b.id, refused]);
  await db.exec(`SET session_replication_role = origin`);
  await confirm(b, p); const d = await due(b);
  assert.equal(await overdue(b), false);
  return d;
};
test('never arrived on day 6, arrived three weeks later → 2 days; on day 1 → the 6 it had; on day 0 → 7; past due → 2', async () => {
  assert.equal(await takenBack(27, 21), 2);
  assert.equal(await takenBack(22, 21), 6);
  assert.equal(await takenBack(21, 21), 7);
  assert.equal(await takenBack(40, 21), 2);
});
test('a later payment ruled to be the first one keeps its own date', async () => {
  const b = await booking(); await mint(b); const first = await recordFirst(b); await ago(first, 20); await refuseFirst(b);
  await db.query(`UPDATE public.event_vendors SET deposit_declined_at = NOW() - INTERVAL '15 days' WHERE vendor_id=$1`, [b.id]);
  const l = await log(b, 7000, 0); await ago(l, 2); await confirm(b, l);
  await db.query(`SELECT public.booking_fee_restamp_due($1)`, [b.id]); assert.equal(await due(b), 5);
  assert.equal((await rule(b)).status, 'ok'); assert.equal(await due(b), 5);
  await confirm(b, first); assert.equal(await due(b), 5, 'the first one arriving after all brings no old day back');
});
test('an earlier booking set aside does not count as a first refusal', async () => {
  const b = await booking(); await mint(b); await ago(await recordFirst(b), 20); await refuseFirst(b);
  await db.query(`SELECT public.set_aside_first_payment_not_received($1)`, [b.id]); assert.equal(await due(b), null);
  await recordFirst(b); assert.equal(await due(b), 7);
  await refuseFirst(b); assert.equal(await due(b), null);
});

const refuse = (b: Booking, p: string) => as(b.supplier, `SELECT public.refuse_vendor_payment($1,'never came') AS out`, [p]);
const rulePayment = (p: string, outcome: string) => as<Env>(admin, `SELECT public.settle_vendor_payment_dispute($1,$2,'checked') AS out`, [p, outcome]);

test('after the first answer, "never arrived" on a later payment is the second one: the date stays until Setnayan decides', async () => {
  const b = await booking(); await mint(b); await recordFirst(b); await refuseFirst(b); assert.equal(await due(b), null);
  const l = await log(b, 7000, 0); assert.equal(await due(b), 7);
  await later(b, 3); await refuse(b, l); assert.equal(await due(b), 4);
  await confirm(b, l); assert.equal(await due(b), 4);
  const c = await booking(); await mint(c); await recordFirst(c); await refuseFirst(c);
  const m = await log(c, 7000, 0); await later(c, 3); await refuse(c, m); assert.equal(await due(c), 4);
  assert.equal((await rulePayment(m, 'not_received')).status, 'ok'); assert.equal(await due(c), null, 'Setnayan decided');
  await later(c, 30); await confirm(c, m); assert.equal(await due(c), 4, 'its own "it arrived": the days that were left');
  await log(c, 1000, 1); assert.equal(await due(c), 4, 'and another payment does not move it');
});
test('a payment logged before any first payment was marked: the same rule', async () => {
  const fresh = async () => { const b = await booking(); await mint(b); const p = await log(b, 7000, 0); assert.equal(await due(b), 7); await later(b, 1); await refuse(b, p); assert.equal(await due(b), null); return { b, p }; };
  const a = await fresh(); await later(a.b, 10); await confirm(a.b, a.p); assert.equal(await due(a.b), 6);
  const r = await fresh(); await later(r.b, 10); await rulePayment(r.p, 'payment_stands'); assert.equal(await due(r.b), 7);
  const n = await fresh(); await rulePayment(n.p, 'not_received'); await later(n.b, 10); await confirm(n.b, n.p); assert.equal(await due(n.b), 6);
});
test('the shop’s own presses never add a day: every order of them ends at or before the day it had', async () => {
  for (const day of [0, 1, 4, 6, 9]) {
    const b = await booking(); await mint(b); const p = await recordFirst(b); await later(b, day);
    await refuseFirst(b); await confirm(b, p);
    assert.equal(await due(b), Math.max(2, 7 - day));
    await refuseFirst(b); assert.equal(await due(b), Math.max(2, 7 - day), 'a confirmed payment is not answered again');
    await confirm(b, p); assert.equal(await due(b), Math.max(2, 7 - day));
  }
  const r = await booking(); await mint(r); await recordFirst(r); await later(r, 6); await refuseFirst(r); await resend(r);
  for (let i = 0, left = 7; i < 5; i++) { await later(r, 1); left -= 1; await refuseFirst(r); assert.equal(await due(r), left); await resend(r); assert.equal(await due(r), left); }
});
test('a date is never written into the past, and one that is over stays as it was', async () => {
  const b = await booking(); await mint(b); await recordFirst(b); await log(b, 1000, 1); await later(b, 9); assert.equal(await due(b), -2);
  await refuseFirst(b); assert.equal(await due(b), -2, 'another payment stands, so the fee is due as before');
  assert.equal(await overdue(b), true);
});
type Bill = { charge: string; order: string };
const bill = async (b: Booking): Promise<Bill> => {
  const charge = await mint(b);
  return { charge, order: (await one<{ id: string }>(`SELECT order_id AS id FROM public.orders WHERE service_key='vendor_booking_fee__'||$1::text`, [charge])).id };
};
const feeSnapshot = (charge: string) =>
  one(`SELECT status, expires_at, amount_charged_centavos, computed_fee_centavos, paid_at, updated_at FROM public.booking_fee_charges WHERE charge_id=$1`, [charge]);
test('a paid fee is not touched, and one being checked stands still until its payment is refused', async () => {
  const paid = await booking(); const f = await bill(paid); const p = await recordFirst(paid); await ago(p, 3);
  await db.query(`UPDATE public.orders SET status='paid' WHERE order_id=$1`, [f.order]);
  await db.query(`SELECT public.booking_fee_settle_charge($1,'manual','t')`, [f.charge]);
  const was = await feeSnapshot(f.charge); assert.equal((was as { status: string }).status, 'paid');
  await refuseFirst(paid); await resend(paid); await confirm(paid, p);
  assert.deepEqual(await feeSnapshot(f.charge), was);

  const b = await booking(); const g = await bill(b); await ago(await recordFirst(b), 3);
  const sent = (await one<{ id: string }>(
    `INSERT INTO public.payments (order_id, user_id, channel, amount_php, reference_number, status)
     SELECT order_id, user_id, 'bdo', 100, 'REF-1', 'pending' FROM public.orders WHERE order_id=$1 RETURNING payment_id AS id`, [g.order])).id;
  const before = await feeSnapshot(g.charge);
  await refuseFirst(b); assert.deepEqual(await feeSnapshot(g.charge), before); assert.equal(await due(b), 4);
  await db.query(`UPDATE public.payments SET status='rejected' WHERE payment_id=$1`, [sent]);
  assert.equal(await due(b), null, 'the payment of the fee did not go through: the rule is read again');
  await resend(b); assert.equal(await due(b), 7);
});
test('the amount of the bill never moves', async () => {
  const b = await booking(); const f = await bill(b); const p = await recordFirst(b);
  const amount = async () => one(`SELECT amount_charged_centavos, computed_fee_centavos, status FROM public.booking_fee_charges WHERE charge_id=$1`, [f.charge]);
  const was = await amount();
  await refuseFirst(b); assert.deepEqual(await amount(), was); await resend(b); await refuseFirst(b); await rule(b, 'not_received'); await confirm(b, p);
  assert.deepEqual(await amount(), was);
});
test('a date Setnayan gave ("the booking is not off") never goes away and never moves to an earlier day', async () => {
  const given = async () => {
    const b = await booking(); const f = await bill(b); const p = await recordFirst(b); await ago(p, 20);
    await db.query(`UPDATE public.booking_fee_charges SET off_check_at = NOW() WHERE charge_id=$1`, [f.charge]);
    assert.equal((await one<{ r: { result: string } }>(`SELECT public.booking_fee_confirm_not_off($1) AS r`, [f.charge])).r.result, 'due_again');
    assert.equal(await due(b), 7); // the bill still belongs to its booking, so every answer there reaches it
    return { b, p };
  };
  const a = await given(); await refuseFirst(a.b); assert.equal(await due(a.b), 7);
  await rule(a.b, 'not_received'); assert.equal(await due(a.b), 7);
  await confirm(a.b, a.p); assert.equal(await due(a.b), 7, 'the days left are fewer, the given date stays');
  const c = await given(); await refuseFirst(c.b);
  await db.query(`SELECT public.set_aside_first_payment_not_received($1)`, [c.b.id]); assert.equal(await due(c.b), 7, 'an answer that ends late');
  await db.query(`SELECT public.booking_fee_restamp_due($1)`, [c.b.id]); assert.equal(await due(c.b), 7);
  const d = await given(); await later(d.b, 5); await refuseFirst(d.b); assert.equal(await due(d.b), 2);
  await resend(d.b); assert.equal(await due(d.b), 7, 'recorded again: the 7 days of that moment, which is later');
});
test('the first payment was confirmed: "never arrived" on a later one leaves the date', async () => {
  const b = await booking(); await mint(b); const p = await recordFirst(b); await later(b, 2); await confirm(b, p); assert.equal(await due(b), 5);
  const l = await log(b, 28000, 1); await refuse(b, l); assert.equal(await due(b), 5);
  await rulePayment(l, 'not_received'); assert.equal(await due(b), 5);
  await confirm(b, l); assert.equal(await due(b), 5);
});
test('overdue for days: the hold on new bookings goes with the date, and comes back with it', async () => {
  const b = await booking(); await mint(b); const p = await recordFirst(b); await later(b, 12);
  assert.equal(await due(b), -5); assert.equal(await overdue(b), true);
  await refuseFirst(b); assert.equal(await due(b), null); assert.equal(await overdue(b), false);
  await later(b, 30); await confirm(b, p); assert.equal(await due(b), 2); assert.equal(await overdue(b), false);
  await later(b, 2); assert.equal(await overdue(b), false, 'the last day');
  await later(b, 1); assert.equal(await due(b), -1); assert.equal(await overdue(b), true);
});
