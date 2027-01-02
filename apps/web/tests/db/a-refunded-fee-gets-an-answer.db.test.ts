/**
 * A REFUNDED FEE GETS AN ANSWER (owner, 2 Jan 2027 · migration a_refunded_fee_gets_an_answer).
 *
 * The whole fee given back while the booking goes on: "Forgive it" or "Bill it again". Until somebody answers it waits and
 * nobody is held. A part refund leaves the fee paid. Every case reads the bill, the order and the shop's gate themselves.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { asRaisedBeforeTheRetirement } from './a-charge-from-before-the-photo-gift-retired';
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
  await db.query(`UPDATE public.platform_settings SET booking_fee_minting_live = TRUE, fee_unlocks_event_enforced = TRUE WHERE id = 1`);
});
after(async () => {
  await db?.close();
});

type Booking = { event: string; id: string; supplier: string; couple: string };
/** A sourced booking of two instalments (0 = `first`, 1 = `last`), on an event with no free path: it carries a real fee. */
async function booking(first = 7000, last = 28000, forWhom = 'someone'): Promise<Booking> {
  const supplier = await user();
  const couple = await user();
  const shop = (await one<{ id: string }>(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1,'Test Studio','Manila',ARRAY['photography']::text[],'verified',NOW(),'verified') RETURNING vendor_profile_id AS id`,
    [supplier],
  )).id;
  const event = (await one<{ id: string }>(
    `INSERT INTO public.events (for_whom, display_name, event_type, event_date) VALUES ($1,'A celebration','birthday','2030-05-15') RETURNING event_id AS id`,
    [forWhom],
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

type Fee = { status: string; amount: number; credit: number; waiting: number; choice: string | null; given: boolean; ended: boolean };
const fee = (id: string) =>
  one<Fee>(
    `SELECT status, amount_charged_centavos::int amount, carried_in_centavos::int credit, (carry_over_centavos - carry_used_centavos)::int waiting,
            given_back_choice choice, given_back_at IS NOT NULL given, booking_ended_at IS NOT NULL ended FROM public.booking_fee_charges WHERE charge_id=$1`, [id]);
type Order = { order_id: string; status: string; requested: number; asks: number };
const orders = async (id: string) =>
  (await db.query<Order>(
    `SELECT order_id, status, requested_total_php::float requested, COALESCE(confirmed_total_php, requested_total_php)::float asks
       FROM public.orders WHERE service_key = 'vendor_booking_fee__' || $1::text`, [id])).rows;
const gate = async (b: Booking) =>
  (await one<{ g: string }>(`SELECT public.vendor_event_fee_gate_stage_for_shop(event_id, marketplace_vendor_id, TRUE) g FROM public.event_vendors WHERE vendor_id=$1`, [b.id])).g;
/** The payment of the open bill arrives, in full: the order is paid and the fee settled. */
const pay = async (id: string) => {
  const o = (await orders(id))[0]!;
  await db.query(`UPDATE public.payments SET status='matched', reference_number=$2 WHERE order_id=$1`, [o.order_id, `R${++n}`]);
  await db.query(`UPDATE public.orders SET status='paid' WHERE order_id=$1`, [o.order_id]);
  await db.query(`SELECT public.booking_fee_settle_charge($1,'manual','t')`, [id]);
  return o;
};
/** What the refund press does in the database, in its order. */
const refund = async (id: string, centavos?: number) => {
  const o = (await orders(id))[0]!;
  const back = centavos ?? Math.round(o.asks * 100);
  const asks = (await one<{ a: string }>(`SELECT public.booking_fee_refund_asks($1,$2)->>'asks' a`, [o.order_id, back])).a;
  await db.query(`UPDATE public.orders SET status='refunded' WHERE order_id=$1`, [o.order_id]);
  if (asks !== 'part') await db.query(`SELECT public.booking_fee_reverse_charge($1,'refunded')`, [id]);
  await db.query(
    `INSERT INTO public.order_refunds (order_id, refund_amount_centavos, reason, refunded_by_admin_id) VALUES ($1,$2,'The shop asked for it back in writing',$3)`,
    [o.order_id, back, admin]);
  return asks;
};
type Said = { result: string; amount_centavos?: number };
const answer = async (id: string, choice: string, by: string | null = admin) =>
  (await one<{ r: Said }>(`SELECT public.booking_fee_answer_given_back($1,$2,$3) r`, [id, choice, by])).r;
const logged = async (id: string) =>
  (await one<{ n: number }>(`SELECT count(*)::int n FROM public.admin_audit_log WHERE action='booking_fee_given_back_answer' AND target_id=$1`, [id])).n;
const cancel = (b: Booking) => db.query(`UPDATE public.event_vendors SET status='considering' WHERE vendor_id=$1`, [b.id]);
const paidFee = async () => {
  const b = await booking(); const id = await mint(b); const before = await fee(id); await pay(id);
  assert.equal((await fee(id)).status, 'paid');
  return { b, id, amount: before.amount };
};
/** A fee of which `credit` centavos were paid by a credit and the rest in cash. */
const withCredit = async (credit: number) => {
  const b = await booking(); const id = await mint(b); const whole = (await fee(id)).amount;
  await db.query(`UPDATE public.booking_fee_charges SET amount_charged_centavos = amount_charged_centavos - $2, carried_in_centavos = $2 WHERE charge_id=$1`, [id, credit]);
  await db.query(`SELECT public.booking_fee_upsert_vendor_order($1)`, [id]);
  await pay(id);
  return { b, id, whole, cash: whole - credit };
};

test('a whole refund waits for an answer: nothing is due, nobody is held', async () => {
  const { b, id } = await paidFee();
  assert.equal(await refund(id), 'choose');
  const f = await fee(id);
  assert.equal(f.status, 'waived_import'); assert.equal(f.given, true); assert.equal(f.choice, null);
  assert.equal(await due(b), null); assert.equal(await overdue(b), false); assert.notEqual(await gate(b), 'booked_fee_due');
});
test('"Forgive it": nothing is owed, no new bill, one log line, and a new price bills nothing', async () => {
  const { b, id } = await paidFee(); await refund(id);
  assert.equal((await answer(id, 'forgiven')).result, 'forgiven');
  assert.equal((await fee(id)).status, 'waived_import'); assert.deepEqual((await orders(id)).map((o) => o.status), ['refunded']);
  assert.equal(await logged(id), 1); assert.notEqual(await gate(b), 'booked_fee_due');
  await db.query(`UPDATE public.event_vendors SET total_cost_php = 90000 WHERE vendor_id=$1`, [b.id]);
  await db.query(`SELECT public.booking_fee_rederive_lock_fee($1)`, [b.id]);
  assert.equal((await one<{ n: number }>(`SELECT count(*)::int n FROM public.booking_fee_charges WHERE event_vendor_id=$1 AND status='pending'`, [b.id])).n, 0);
});
test('"Bill it again": one new bill of the same amount, due in 7 days; the old one and its refund stay on record', async () => {
  const { b, id, amount } = await paidFee(); await refund(id);
  const said = await answer(id, 'billed_again');
  assert.equal(said.result, 'billed_again'); assert.equal(said.amount_centavos, amount);
  assert.equal(await due(b), 7); assert.equal(await overdue(b), false); assert.equal(await gate(b), 'booked_fee_due');
  const open = await orders(id); assert.equal(open.length, 1); assert.equal(open[0]!.status, 'submitted'); assert.equal(open[0]!.asks * 100, amount);
  assert.equal((await one<{ n: number }>(`SELECT count(*)::int n FROM public.orders o JOIN public.order_refunds r USING (order_id) WHERE o.service_key = 'vendor_booking_fee_returned__' || $1::text`, [id])).n, 1);
  await pay(id); assert.equal((await fee(id)).status, 'paid'); assert.notEqual(await gate(b), 'booked_fee_due');
});
test('two presses make one bill, and a date Setnayan gave stays when the first payment did not arrive', async () => {
  const { b, id } = await paidFee(); await refund(id);
  await answer(id, 'billed_again'); assert.equal((await answer(id, 'billed_again')).result, 'already');
  assert.equal((await orders(id)).length, 1); assert.equal(await logged(id), 1);
  await db.query(`SELECT public.booking_fee_restamp_due($1)`, [b.id]); assert.equal(await due(b), 7);
});
test('the answer can change until the new bill is paid, each time with a log line', async () => {
  const { b, id } = await paidFee(); await refund(id);
  await answer(id, 'billed_again'); assert.equal((await answer(id, 'forgiven')).result, 'forgiven');
  assert.deepEqual((await orders(id)).map((o) => o.status), ['cancelled']); assert.equal(await due(b), null);
  assert.equal((await answer(id, 'billed_again')).result, 'billed_again'); assert.equal(await logged(id), 3);
  const o = (await orders(id))[0]!;
  await db.query(`UPDATE public.payments SET reference_number='R2' WHERE order_id=$1`, [o.order_id]);
  assert.equal((await answer(id, 'forgiven')).result, 'payment_being_checked');
  await pay(id); assert.equal((await answer(id, 'forgiven')).result, 'already_paid'); assert.equal((await fee(id)).status, 'paid');
});
test('part paid by a credit: the new bill asks for the cash only and the credit stays used; forgiven, it waits for the next fee', async () => {
  const a = await withCredit(30000); assert.equal(await refund(a.id), 'choose');
  assert.deepEqual([(await fee(a.id)).credit, (await fee(a.id)).waiting], [30000, 0], 'not moved before the answer');
  await answer(a.id, 'billed_again'); let f = await fee(a.id);
  assert.deepEqual([f.amount, f.credit, f.waiting], [a.cash, 30000, 0]); assert.equal((await orders(a.id))[0]!.asks * 100, a.cash);
  await answer(a.id, 'forgiven'); f = await fee(a.id); assert.deepEqual([f.credit, f.waiting], [0, 30000]);
  await answer(a.id, 'billed_again'); f = await fee(a.id);
  assert.deepEqual([f.amount, f.credit, f.waiting], [a.cash, 30000, 0], 'taken back, never counted twice');
});
test('forgiven, its credit used by another fee, then billed again: the bill asks for the cash and for that credit', async () => {
  const a = await withCredit(30000); await refund(a.id); await answer(a.id, 'forgiven');
  await db.query(`UPDATE public.booking_fee_charges SET carry_used_centavos = 10000 WHERE charge_id=$1`, [a.id]);
  await answer(a.id, 'billed_again'); const f = await fee(a.id);
  assert.deepEqual([f.amount, f.credit, f.waiting], [a.cash + 10000, 20000, 0]); assert.equal(f.amount + f.credit, a.whole);
  assert.equal((await orders(a.id))[0]!.asks * 100, a.cash + 10000);
});
test('a bill paid with a code: the new one asks for what was paid, not for more', async () => {
  const b = await booking(); const id = await mint(b); const o = (await orders(id))[0]!;
  await db.query(`UPDATE public.orders SET confirmed_total_php = requested_total_php - 100 WHERE order_id=$1`, [o.order_id]);
  await db.query(`UPDATE public.payments SET amount_php = amount_php - 100 WHERE order_id=$1`, [o.order_id]);
  await pay(id); assert.equal(await refund(id), 'choose'); await answer(id, 'billed_again');
  assert.equal((await orders(id))[0]!.asks, o.requested - 100);
});
test('a part refund asks nothing: the fee stays paid, and a credit later is what was kept', async () => {
  const { b, id, amount } = await paidFee(); assert.equal(await refund(id, amount - 1), 'part');
  assert.equal((await fee(id)).status, 'paid'); assert.notEqual(await gate(b), 'booked_fee_due');
  assert.equal((await answer(id, 'billed_again')).result, 'not_given_back');
  const c = await paidFee(); await refund(c.id, 5000);
  await db.query(`SELECT public.booking_fee_end_booking($1,TRUE,TRUE,TRUE,TRUE)`, [c.b.id]);
  const f = await fee(c.id); assert.equal(f.status, 'carried_over'); assert.equal(f.waiting, c.amount - 5000);
  const d = await paidFee(); await refund(d.id, 5000);
  const off = (await one<{ r: { carried_centavos: number } }>(`SELECT public.booking_fee_booking_off_preview($1) r`, [d.id])).r;
  assert.equal(off.carried_centavos, d.amount - 5000);
  const done = (await one<{ r: { carried_centavos: number } }>(`SELECT public.booking_fee_confirm_booking_off($1) r`, [d.id])).r;
  assert.equal(done.carried_centavos, d.amount - 5000); assert.equal((await fee(d.id)).waiting, d.amount - 5000);
});
test('several part refunds that add up to all of it: the last one asks', async () => {
  const { id, amount } = await paidFee(); const o = (await orders(id))[0]!;
  const asks = async (c: number) => (await one<{ a: string }>(`SELECT public.booking_fee_refund_asks($1,$2)->>'asks' a`, [o.order_id, c])).a;
  assert.equal(await asks(amount), 'choose'); assert.equal(await asks(amount - 1), 'part');
  await db.query(`INSERT INTO public.order_refunds (order_id, refund_amount_centavos, reason, refunded_by_admin_id) VALUES ($1,$2,'The shop asked for it back in writing',$3)`, [o.order_id, 5000, admin]);
  assert.equal(await asks(amount - 5001), 'part'); assert.equal(await asks(amount - 5000), 'choose');
});
test('cancelled between the request and the answer: the cancelled case, no bill, and the credit waits again', async () => {
  const a = await withCredit(30000); await refund(a.id); await cancel(a.b);
  assert.equal((await answer(a.id, 'billed_again')).result, 'booking_off');
  const f = await fee(a.id); assert.equal(f.status, 'cancelled_unbilled'); assert.equal(f.waiting, 30000);
  assert.deepEqual((await orders(a.id)).map((o) => o.status), ['refunded']);
});
test('a booking that is off is not asked about, and its refund is as before', async () => {
  const { b, id } = await paidFee(); await cancel(b); const was = (await fee(id)).status;
  assert.equal(await refund(id), 'no_question'); assert.ok(['paid', 'carried_over'].includes(was));
  const f = await fee(id); assert.equal(f.given, false); assert.equal(f.status, 'cancelled_unbilled');
});
test('a payment taken back without a refund is a bill to pay again, as before', async () => {
  const { id } = await paidFee(); await db.query(`UPDATE public.orders SET status='submitted' WHERE service_key='vendor_booking_fee__' || $1::text`, [id]);
  await db.query(`SELECT public.booking_fee_reverse_charge($1,'un-approved')`, [id]);
  const f = await fee(id); assert.equal(f.status, 'pending'); assert.equal(f.given, false);
});
test('refunded once more after the new bill was paid: it asks again', async () => {
  const { id } = await paidFee(); await refund(id); await answer(id, 'billed_again'); await pay(id);
  assert.equal(await refund(id), 'choose'); assert.equal((await fee(id)).choice, null);
  assert.equal((await answer(id, 'forgiven')).result, 'forgiven');
});
const billsOpen = async (id: string) => (await orders(id)).filter((o) => o.status === 'submitted').length;
const oldBills = async (id: string) =>
  (await one<{ n: number }>(`SELECT count(*)::int n FROM public.orders o JOIN public.order_refunds r USING (order_id) WHERE o.service_key = 'vendor_booking_fee_returned__' || $1::text`, [id])).n;
test('forgiven, billed, forgiven, billed: one open bill each time, the old one stays, and the credit ends the same', async () => {
  const a = await withCredit(30000); await refund(a.id);
  for (let round = 0; round < 2; round++) {
    assert.equal((await answer(a.id, 'forgiven')).result, 'forgiven');
    assert.deepEqual([await billsOpen(a.id), (await fee(a.id)).waiting], [0, 30000]);
    assert.equal((await answer(a.id, 'billed_again')).result, 'billed_again');
    const f = await fee(a.id);
    assert.deepEqual([f.amount, f.credit, f.waiting, await billsOpen(a.id)], [a.cash, 30000, 0, 1]);
    assert.equal((await orders(a.id)).find((o) => o.status === 'submitted')!.asks * 100, a.cash);
    assert.equal(await oldBills(a.id), 1);
  }
  assert.equal(await logged(a.id), 4);
});
test('the price goes up while it waits, after "Forgive it", and after "Bill it again"', async () => {
  const price = async (b: Booking, php: number) => {
    await db.query(`UPDATE public.event_vendors SET total_cost_php = $2 WHERE vendor_id=$1`, [b.id, php]);
    await db.query(`SELECT public.booking_fee_rederive_lock_fee($1)`, [b.id]);
  };
  const pending = async (b: Booking) =>
    (await db.query<{ kind: string; c: number }>(`SELECT kind, amount_charged_centavos::int c FROM public.booking_fee_charges WHERE event_vendor_id=$1 AND status='pending'`, [b.id])).rows;
  const { b, id, amount } = await paidFee(); await refund(id);
  await price(b, 45000); assert.deepEqual(await pending(b), [], 'nothing is billed while it waits');
  await answer(id, 'forgiven');
  await price(b, 50000); assert.deepEqual(await pending(b), [], 'nor after it was forgiven');
  await answer(id, 'billed_again');
  assert.deepEqual(await pending(b), [{ kind: 'primary', c: amount }], 'the bill is for what was given back');
  const before = (await orders(id)).length;
  await price(b, 60000);
  const open = await pending(b);
  assert.equal(open.length, 1, 'one open bill'); assert.equal(open[0]!.kind, 'primary'); assert.ok(open[0]!.c >= amount);
  assert.equal((await orders(id)).length, before); assert.equal((await orders(id))[0]!.asks * 100, open[0]!.c, 'the bill asks for what the fee says');
});
test('a refunded top-up that is forgiven is not billed again by a new price, also when a credit paid part of it', async () => {
  const { b, id } = await paidFee();
  await db.query(`UPDATE public.event_vendors SET total_cost_php = 50000 WHERE vendor_id=$1`, [b.id]);
  await db.query(`SELECT public.booking_fee_rederive_lock_fee($1)`, [b.id]);
  const up = (await one<{ id: string; c: number }>(`SELECT charge_id id, amount_charged_centavos::int c FROM public.booking_fee_charges WHERE event_vendor_id=$1 AND kind='amendment_delta'`, [b.id]));
  assert.ok(up.c > 1000); assert.notEqual(up.id, id);
  await db.query(`UPDATE public.booking_fee_charges SET amount_charged_centavos = amount_charged_centavos - 1000, carried_in_centavos = 1000 WHERE charge_id=$1`, [up.id]);
  await db.query(`SELECT public.booking_fee_upsert_vendor_order($1)`, [up.id]);
  await pay(up.id); assert.equal(await refund(up.id), 'choose'); await answer(up.id, 'forgiven');
  const again = async () => {
    await db.query(`SELECT public.booking_fee_rederive_lock_fee($1)`, [b.id]);
    return (await one<{ n: number }>(`SELECT count(*)::int n FROM public.booking_fee_charges WHERE event_vendor_id=$1 AND status='pending'`, [b.id])).n;
  };
  assert.equal(await again(), 0); assert.equal(await again(), 0);
});
test('a fee with a gift: refunded it reads as a waived fee, never as a client the shop brought; billed again it is the same bill with the same gift', async () => {
  const b = await booking();
  const shop = (await one<{ s: string }>(`SELECT marketplace_vendor_id s FROM public.event_vendors WHERE vendor_id=$1`, [b.id])).s;
  const card = (await one<{ id: string }>(
    `INSERT INTO public.vendor_services (vendor_profile_id, category, includes_setnayan_gift, is_active) VALUES ($1,'photographer',TRUE,FALSE) RETURNING vendor_service_id id`, [shop])).id;
  await db.query(`UPDATE public.event_vendors SET service_id=$2 WHERE vendor_id=$1`, [b.id, card]);
  const id = await mint(b);
  await asRaisedBeforeTheRetirement(db, id);
  await db.query(`SELECT public.booking_fee_upsert_vendor_order($1)`, [id]);
  const size = () => one<{ n: number; c: number; a: number }>(`SELECT gift_credits::int n, gift_centavos::int c, amount_charged_centavos::int a FROM public.booking_fee_charges WHERE charge_id=$1`, [id]);
  const gift = async () => (await one<{ g: string }>(`SELECT public.setnayan_gift_quote_applies($1,$2) g`, [b.event, shop])).g;
  const was = await size(); assert.ok(was.n > 0);
  const asked = (await orders(id))[0]!.asks;
  assert.equal(await gift(), 'applies');
  await pay(id); assert.equal(await refund(id), 'choose'); assert.equal(await gift(), 'fee_waived');
  await answer(id, 'forgiven'); assert.equal(await gift(), 'fee_waived');
  await answer(id, 'billed_again'); assert.equal(await gift(), 'applies');
  assert.deepEqual(await size(), was); assert.equal((await orders(id))[0]!.asks, asked);
});
/** "Is the booking off?" is open on a fee that was paid while it waited, as `booking_end_release` leaves it. */
const offCheck = (id: string) => db.query(`UPDATE public.booking_fee_charges SET off_check_at = NOW(), off_check_answer = NULL WHERE charge_id=$1`, [id]);
test('while "is the booking off?" is open the refund asks nothing; "it is off" closes it', async () => {
  const { id } = await paidFee(); await offCheck(id);
  assert.equal(await refund(id), 'no_question');
  assert.deepEqual([(await fee(id)).status, (await fee(id)).given], ['pending', false]);
  for (const c of ['forgiven', 'billed_again']) assert.equal((await answer(id, c)).result, 'off_check_open');
  assert.equal((await fee(id)).status, 'pending'); assert.equal(await logged(id), 0);
  assert.equal((await one<{ r: Said }>(`SELECT public.booking_fee_confirm_booking_off($1) r`, [id])).r.result, 'closed');
});
test('"it is not off" on a refunded fee bills nothing yet: it asks "Forgive it" or "Bill it again", also when the line is not booked', async () => {
  for (const booked of [true, false]) {
    const { b, id, amount } = await paidFee(); await offCheck(id); await refund(id);
    if (!booked) {
      // As an agreed ending leaves it: the line is not booked, and the fee waits for Setnayan.
      await db.exec(`SET session_replication_role = replica`);
      await db.query(`UPDATE public.event_vendors SET status='considering' WHERE vendor_id=$1`, [b.id]);
      await db.exec(`SET session_replication_role = origin`);
      await db.query(`UPDATE public.booking_fee_charges SET booking_ended_at = NOW() WHERE charge_id=$1`, [id]);
    }
    // "Make a new bill" is for a cancelled order: on a refunded one it changes nothing about the question.
    const said = (await one<{ r: Said & { bills: number; refunds: number } }>(`SELECT public.booking_fee_confirm_not_off($1,$2) r`, [id, !booked])).r;
    assert.deepEqual([said.result, said.bills, said.refunds], ['refund_waits', 0, 1]);
    const f = await fee(id); assert.deepEqual([f.status, f.given, f.choice, f.ended], ['waived_import', true, null, false]); assert.equal(await due(b), null);
    const again = await answer(id, 'billed_again'); assert.deepEqual([again.result, again.amount_centavos], ['billed_again', amount]);
    assert.deepEqual([await billsOpen(id), await due(b)], [1, 7]);
    assert.equal((await answer(id, 'forgiven')).result, 'forgiven'); assert.equal(await billsOpen(id), 0);
  }
});
test('one answer for a refunded bill and a cancelled one: the new bill is for the cancelled one only', async () => {
  const { b, id } = await paidFee();
  await db.query(`UPDATE public.event_vendors SET total_cost_php = 50000 WHERE vendor_id=$1`, [b.id]);
  await db.query(`SELECT public.booking_fee_rederive_lock_fee($1)`, [b.id]);
  const up = (await one<{ id: string }>(`SELECT charge_id id FROM public.booking_fee_charges WHERE event_vendor_id=$1 AND kind='amendment_delta'`, [b.id])).id;
  await db.query(`UPDATE public.orders SET status='cancelled' WHERE service_key='vendor_booking_fee__' || $1::text`, [up]);
  await db.query(`UPDATE public.payments SET status='rejected' WHERE order_id IN (SELECT order_id FROM public.orders WHERE service_key='vendor_booking_fee__' || $1::text)`, [up]);
  await offCheck(id); await offCheck(up); await refund(id);
  const notOff = async (bill: boolean) => (await one<{ r: Said & { bills: number; refunds: number } }>(`SELECT public.booking_fee_confirm_not_off($1,$2) r`, [id, bill])).r;
  assert.equal((await notOff(false)).result, 'order_closed');
  assert.deepEqual([(await fee(id)).status, (await fee(id)).given, (await fee(up)).status], ['pending', false, 'pending'], 'a refused answer changes nothing');
  const said = await notOff(true);
  assert.deepEqual([said.result, said.bills, said.refunds], ['due_again', 1, 1]);
  assert.deepEqual([(await fee(up)).status, await billsOpen(up)], ['pending', 1]);
  assert.deepEqual([(await fee(id)).status, (await fee(id)).choice, await billsOpen(id)], ['waived_import', null, 0]);
  assert.equal((await answer(id, 'forgiven')).result, 'forgiven');
});
test('a payment confirmed after the booking ended is a credit, and an unpaid or a free fee is never an empty sum', async () => {
  const partBack = async (id: string) => (await one<{ n: string | null }>(`SELECT public.booking_fee_part_given_back($1)::text n`, [id])).n;
  const b = await booking(); const id = await mint(b); const before = await fee(id);
  assert.equal(await partBack(id), '0', 'not paid yet');
  await db.query(`UPDATE public.payments SET reference_number='GC-1' WHERE order_id=$1`, [(await orders(id))[0]!.order_id]);
  await cancel(b);
  assert.deepEqual([(await fee(id)).status, (await fee(id)).ended], ['pending', true], 'money was sent, so it is looked at first');
  await pay(id);
  assert.deepEqual([(await fee(id)).status, (await fee(id)).waiting], ['carried_over', before.amount]);
  // Free by a badge: nothing was paid, so nothing moves on, and the badge comes back.
  const f = await booking(7000, 28000, 'self'); // a badge pays only on an event for the host
  await db.query(
    `INSERT INTO public.shop_badge_rewards (vendor_profile_id, reward_key, badge, reward_kind, units, stock_delta)
     SELECT marketplace_vendor_id, 'gifts_given:tier3', 'gifts_given', 'fee_waiver', 1, 0 FROM public.event_vendors WHERE vendor_id=$1`, [f.id]);
  const free = (await one<{ r: { charge_id: string } }>(`SELECT public.booking_fee_open_lock_charge($1) AS r`, [f.id])).r.charge_id;
  assert.equal((await one<{ b: boolean }>(`SELECT badge_reward_id IS NOT NULL b FROM public.booking_fee_charges WHERE charge_id=$1`, [free])).b, true, 'the badge paid');
  assert.equal(await partBack(free), '0');
  await cancel(f);
  assert.deepEqual([(await fee(free)).status, (await fee(free)).waiting, await partBack(free)], ['cancelled_unbilled', 0, '0']);
  assert.equal((await one<{ n: number }>(`SELECT count(*)::int n FROM public.booking_fee_charges WHERE public.booking_fee_part_given_back(charge_id) IS NULL`)).n, 0);
});
test('only an admin door answers, with a name on it; a shop reads none of it', async () => {
  const { b, id } = await paidFee(); await refund(id);
  assert.equal((await answer(id, 'forgiven', null)).result, 'not_an_answer'); assert.equal((await answer(id, 'later')).result, 'not_an_answer');
  for (const f of ['booking_fee_answer_given_back(uuid,text,uuid)', 'booking_fee_refund_asks(uuid,bigint)', 'booking_fee_part_given_back(uuid)', 'booking_fee_booking_goes_on(uuid)'])
    for (const role of ['anon', 'authenticated'])
      assert.equal((await one<{ h: boolean }>(`SELECT has_function_privilege($1, 'public.' || $2, 'EXECUTE') h`, [role, f])).h, false, `${role} ${f}`);
  await setAuthUid(db, b.supplier); await db.exec('BEGIN'); await db.exec('SET LOCAL ROLE authenticated');
  await assert.rejects(db.query(`SELECT given_back_choice FROM public.booking_fee_charges`)); await db.exec('ROLLBACK'); await setAuthUid(db, null);
});
