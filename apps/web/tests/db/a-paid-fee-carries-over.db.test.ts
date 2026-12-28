/**
 * A PAID BOOKING FEE CARRIES OVER WHEN ITS BOOKING IS CANCELLED — the SQL half, against replayed migrations.
 *
 * ⚖ Owner 9 Dec 2026 (DECISION_LOG "all nine approved", 6): "A paid fee on a booking that never happens carries to that
 * shop's next booking fee. Not a refund." Owner 24 Dec 2026 ("Build both"): before the couple has paid the supplier it
 * carries by itself; after, only once an admin confirms the booking is off.
 *
 * Money code, so every rule is executed. `conserved()` runs after every test: whatever happened, the money handed on is
 * never more than the cash suppliers paid.
 *
 * Run: pnpm --filter @setnayan/web test:db
 */
import { test, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: PGlite;
before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
});
after(async () => {
  await db?.close();
});

const FUTURE = '2030-05-15';
const PAST = '2020-05-15';
let seq = 0;

type Charge = {
  charge_id: string;
  status: string;
  event_vendor_id: string | null;
  computed: number;
  cash: number;
  carried_in: number;
  carry_over: number;
  carry_used: number;
  ended: boolean;
};

async function one<T>(sql: string, args: unknown[] = []): Promise<T> {
  return (await db.query<T>(sql, args)).rows[0]!;
}

async function shop(): Promise<string> {
  const u = await one<{ id: string }>(
    `INSERT INTO auth.users (email, raw_user_meta_data)
     VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`,
    [`carry-${++seq}-${Date.now()}@t.local`],
  );
  return (
    await one<{ vendor_profile_id: string }>(
      `INSERT INTO public.vendor_profiles
         (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
       VALUES ($1,'Carry Studio','Manila',ARRAY['photography']::text[],'verified',NOW(),'verified')
       RETURNING vendor_profile_id`,
      [u.id],
    )
  ).vendor_profile_id;
}

/** A booking the couple found on Setnayan, on an event made for someone else: no free path, so it carries a real fee. */
async function book(vpid: string, totalPhp: number, date: string | null = FUTURE) {
  const e = await one<{ event_id: string }>(
    `INSERT INTO public.events (for_whom, display_name, event_type, event_date)
     VALUES ('someone','A celebration','birthday',$1::date) RETURNING event_id`,
    [date],
  );
  const ev = await one<{ vendor_id: string }>(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id, total_cost_php)
     VALUES ($1,'photographer','Carry Studio','contracted',$2,$3) RETURNING vendor_id`,
    [e.event_id, vpid, totalPhp],
  );
  await db.query(
    `INSERT INTO public.chat_threads (event_id, vendor_profile_id, inquiry_source) VALUES ($1,$2,'explore')`,
    [e.event_id, vpid],
  );
  return { eventId: e.event_id, evId: ev.vendor_id };
}

async function charge(id: string): Promise<Charge> {
  const r = await one<Record<string, unknown>>(
    `SELECT charge_id, status, event_vendor_id, computed_fee_centavos, amount_charged_centavos,
            carried_in_centavos, carry_over_centavos, carry_used_centavos, booking_ended_at
       FROM public.booking_fee_charges WHERE charge_id = $1`,
    [id],
  );
  return {
    charge_id: String(r.charge_id),
    status: String(r.status),
    event_vendor_id: r.event_vendor_id as string | null,
    computed: Number(r.computed_fee_centavos),
    cash: Number(r.amount_charged_centavos),
    carried_in: Number(r.carried_in_centavos),
    carry_over: Number(r.carry_over_centavos),
    carry_used: Number(r.carry_used_centavos),
    ended: r.booking_ended_at !== null,
  };
}

/** The supplier says yes: the fee is made, and its bill if there is cash to pay. */
async function yes(evId: string): Promise<Charge> {
  const r = await one<{ r: { charge_id?: string } }>(`SELECT public.booking_fee_open_lock_charge($1) AS r`, [evId]);
  assert.ok(r.r.charge_id, `no charge: ${JSON.stringify(r.r)}`);
  await db.query(`SELECT public.booking_fee_upsert_vendor_order($1)`, [r.r.charge_id]);
  return charge(r.r.charge_id!);
}

/** The supplier's payment is approved: the bill is paid, then the fee settles (`activateOrderSku`). */
async function pay(id: string) {
  await db.query(`UPDATE public.orders SET status = 'paid' WHERE service_key = 'vendor_booking_fee__' || $1::text`, [id]);
  return (await one<{ r: { settled: boolean; status: string } }>(`SELECT public.booking_fee_settle_charge($1,'manual','t') AS r`, [id])).r;
}

const sendProof = (id: string) =>
  db.query(
    `UPDATE public.payments p SET reference_number = 'GC-1' FROM public.orders o
      WHERE o.order_id = p.order_id AND o.service_key = 'vendor_booking_fee__' || $1::text`,
    [id],
  );
const setStatus = (evId: string, s: string) =>
  db.query(`UPDATE public.event_vendors SET status = $2::vendor_status WHERE vendor_id = $1`, [evId, s]);
const removeBooking = (evId: string) => db.query(`DELETE FROM public.event_vendors WHERE vendor_id = $1`, [evId]);
const waiting = async (vpid: string) =>
  Number((await one<{ n: string }>(`SELECT public.booking_fee_carry_available($1)::text AS n`, [vpid])).n);
const orderStatus = async (id: string) =>
  (await one<{ status: string } | undefined>(`SELECT status FROM public.orders WHERE service_key = 'vendor_booking_fee__' || $1::text`, [id]))?.status;
const confirmOff = async (id: string) =>
  (await one<{ r: { result: string; carried_centavos?: number } }>(`SELECT public.booking_fee_confirm_booking_off($1) AS r`, [id])).r;

async function paidBooking(vpid: string, totalPhp = 50_000, date: string | null = FUTURE) {
  const b = await book(vpid, totalPhp, date);
  const c = await yes(b.evId);
  assert.equal(c.status, 'pending', 'fixture: this booking must carry a real fee');
  await pay(c.charge_id);
  return { ...b, id: c.charge_id };
}

afterEach(async function conserved() {
  // Per shop: carry still waiting + carry sitting in live fees ≤ cash ever paid on fees.
  const bad = await db.query(
    `SELECT vendor_profile_id,
            SUM(carry_over_centavos - carry_used_centavos) AS waiting,
            SUM(CASE WHEN status IN ('paid','carried_over') THEN amount_charged_centavos ELSE 0 END) AS cash
       FROM public.booking_fee_charges GROUP BY 1
     HAVING SUM(carry_over_centavos - carry_used_centavos)
            > SUM(CASE WHEN status IN ('paid','carried_over') THEN amount_charged_centavos ELSE 0 END)`,
  );
  assert.deepEqual(bad.rows, [], 'a shop has more waiting than it ever paid: money was created');
});

/* ── It carries ────────────────────────────────────────────────────────── */

test('un-booked before the couple paid: the whole fee waits, and the next fee uses it', async () => {
  const v = await shop();
  const a = await paidBooking(v);
  assert.equal((await charge(a.id)).cash, 250_000, 'fixture: 5% of ₱50,000');
  await setStatus(a.evId, 'considering');
  const old = await charge(a.id);
  assert.deepEqual([old.status, old.carry_over, old.ended], ['carried_over', 250_000, true]);
  assert.equal(await waiting(v), 250_000);
  assert.equal(await orderStatus(a.id), 'paid', 'the bill the supplier paid was rewritten');

  const next = await yes((await book(v, 80_000)).evId);
  assert.deepEqual([next.status, next.computed, next.carried_in, next.cash], ['pending', 400_000, 250_000, 150_000]);
  assert.equal(await waiting(v), 0);
  const bill = await one<{ php: string }>(
    `SELECT requested_total_php::text AS php FROM public.orders WHERE service_key = 'vendor_booking_fee__' || $1::text`,
    [next.charge_id],
  );
  assert.equal(Number(bill.php), 1500, 'the bill asks for more than what is left');
});

test('the couple’s cancel DELETES the booking: the paid fee is kept and carries', async () => {
  const v = await shop();
  const a = await paidBooking(v);
  await removeBooking(a.evId);
  const c = await charge(a.id);
  assert.deepEqual([c.status, c.event_vendor_id, c.carry_over], ['carried_over', null, 250_000]);
});

test('a bigger carry than the next fee: that fee is fully paid, and the rest waits for the one after', async () => {
  const v = await shop();
  const a = await paidBooking(v);
  await setStatus(a.evId, 'considering');
  const b = await yes((await book(v, 20_000)).evId);
  assert.deepEqual([b.status, b.cash, b.carried_in], ['paid', 0, 100_000]);
  assert.equal(await orderStatus(b.charge_id), undefined, 'a bill was made for ₱0');
  assert.equal(await waiting(v), 150_000);
  const c = await yes((await book(v, 50_000)).evId);
  assert.deepEqual([c.status, c.cash, c.carried_in], ['pending', 100_000, 150_000]);
});

test('a second cancel hands the same money on again, once', async () => {
  const v = await shop();
  const a = await paidBooking(v);
  await setStatus(a.evId, 'considering');
  const nb = await book(v, 50_000);
  const b = await yes(nb.evId);
  assert.equal(b.status, 'paid');
  await setStatus(nb.evId, 'considering');
  assert.equal(await waiting(v), 250_000);
  await setStatus(nb.evId, 'shortlisted').catch(() => undefined);
  assert.equal(await waiting(v), 250_000);
});

test('the same booking agreed again gets a fresh fee, and the carry pays it', async () => {
  const v = await shop();
  const a = await paidBooking(v);
  await setStatus(a.evId, 'considering');
  await setStatus(a.evId, 'contracted');
  const again = await yes(a.evId);
  assert.notEqual(again.charge_id, a.id);
  assert.deepEqual([again.status, again.cash, again.carried_in], ['paid', 0, 250_000]);
  assert.equal(await waiting(v), 0);
});

test('one shop’s carry never pays another shop’s fee', async () => {
  const v = await shop();
  await setStatus((await paidBooking(v)).evId, 'considering');
  const other = await yes((await book(await shop(), 50_000)).evId);
  assert.deepEqual([other.status, other.carried_in], ['pending', 0]);
  assert.equal(await waiting(v), 250_000);
});

test('the event is deleted before its day: the fee carries', async () => {
  const v = await shop();
  const a = await paidBooking(v);
  await db.query(`DELETE FROM public.events WHERE event_id = $1`, [a.eventId]);
  assert.equal((await charge(a.id)).status, 'carried_over');
  assert.equal(await waiting(v), 250_000);
});

/* ── It waits for an admin ─────────────────────────────────────────────── */

test('the couple had paid: nothing moves until an admin confirms, and only once', async () => {
  for (const paidBy of ['status', 'recorded', 'logged'] as const) {
    const v = await shop();
    const a = await paidBooking(v);
    if (paidBy === 'status') await setStatus(a.evId, 'deposit_paid');
    if (paidBy === 'recorded')
      await db.query(`UPDATE public.event_vendors SET deposit_recorded_at = NOW() WHERE vendor_id = $1`, [a.evId]);
    if (paidBy === 'logged')
      await db.query(
        `INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php, paid_at)
         VALUES ($1,$2,5000,CURRENT_DATE)`,
        [a.eventId, a.evId],
      );
    await setStatus(a.evId, 'considering');
    const c = await charge(a.id);
    assert.deepEqual([c.status, c.ended, await waiting(v)], ['paid', true, 0], paidBy);
    assert.deepEqual(await confirmOff(a.id), { result: 'carried', carried_centavos: 250_000, bills: [], waiting_centavos: 250_000 });
    assert.equal(await waiting(v), 250_000);
    assert.equal((await confirmOff(a.id)).result, 'already_carried');
    assert.equal(await waiting(v), 250_000);
  }
});

test('confirmed while the booking still reads as booked: it is not billed again, and un-booking later adds nothing', async () => {
  const v = await shop();
  const a = await paidBooking(v);
  await setStatus(a.evId, 'deposit_paid');
  assert.equal((await confirmOff(a.id)).result, 'carried');
  assert.equal((await charge(a.id)).status, 'paid');
  assert.equal((await yes(a.evId)).charge_id, a.id, 'the called-off booking was billed a second fee');
  await db.query(`UPDATE public.event_vendors SET total_cost_php = 90000 WHERE vendor_id = $1`, [a.evId]);
  const re = await one<{ r: { action: string } }>(`SELECT public.booking_fee_rederive_lock_fee($1) AS r`, [a.evId]);
  assert.equal(re.r.action, 'booking_off_noop');
  await setStatus(a.evId, 'considering');
  assert.deepEqual([(await charge(a.id)).status, await waiting(v)], ['carried_over', 250_000]);
});

test('once the event day has come nothing carries by itself', async () => {
  const v = await shop();
  const a = await paidBooking(v);
  await db.query(`ALTER TABLE public.events DISABLE TRIGGER USER`);
  await db.query(`UPDATE public.events SET event_date = $2::date WHERE event_id = $1`, [a.eventId, PAST]);
  await db.query(`ALTER TABLE public.events ENABLE TRIGGER USER`);
  await removeBooking(a.evId);
  const c = await charge(a.id);
  assert.deepEqual([c.status, c.ended, await waiting(v)], ['paid', true, 0]);
  assert.equal((await confirmOff(a.id)).result, 'carried');
});

test('booked again before an admin looked: the paid fee simply stands', async () => {
  const v = await shop();
  const a = await paidBooking(v);
  await setStatus(a.evId, 'deposit_paid');
  await setStatus(a.evId, 'considering');
  await setStatus(a.evId, 'contracted');
  const c = await yes(a.evId);
  assert.deepEqual([c.charge_id, c.status, c.ended], [a.id, 'paid', false]);
});

test('an admin cannot carry a fee nobody paid', async () => {
  const c = await yes((await book(await shop(), 50_000)).evId);
  assert.equal((await confirmOff(c.charge_id)).result, 'not_paid');
});

/* ── Unpaid bills, and money in flight ─────────────────────────────────── */

test('an unpaid bill closes when its booking is deleted, and hands on nothing', async () => {
  const v = await shop();
  const b = await book(v, 50_000);
  const c = await yes(b.evId);
  await removeBooking(b.evId);
  assert.deepEqual([(await charge(c.charge_id)).status, await orderStatus(c.charge_id), await waiting(v)], ['cancelled_unbilled', 'cancelled', 0]);
});

test('a part-carried bill that closes unpaid gives its carried part back', async () => {
  const v = await shop();
  await setStatus((await paidBooking(v)).evId, 'considering');
  const nb = await book(v, 80_000);
  const c = await yes(nb.evId);
  assert.equal(c.carried_in, 250_000);
  await setStatus(nb.evId, 'considering');
  assert.equal((await charge(c.charge_id)).status, 'cancelled_unbilled');
  assert.equal(await waiting(v), 250_000);
});

test('money already sent when the booking ends: approved it carries, refused the bill closes', async () => {
  for (const verdict of ['approved', 'refused'] as const) {
    const v = await shop();
    const b = await book(v, 50_000);
    const c = await yes(b.evId);
    await sendProof(c.charge_id);
    await setStatus(b.evId, 'considering');
    assert.deepEqual([(await charge(c.charge_id)).status, await orderStatus(c.charge_id)], ['pending', 'submitted'], 'a sent payment was rejected');
    if (verdict === 'approved') {
      assert.equal((await pay(c.charge_id)).status, 'carried_over');
      assert.equal(await waiting(v), 250_000);
    } else {
      await db.query(
        `UPDATE public.payments p SET status = 'rejected' FROM public.orders o
          WHERE o.order_id = p.order_id AND o.service_key = 'vendor_booking_fee__' || $1::text`,
        [c.charge_id],
      );
      assert.deepEqual([(await charge(c.charge_id)).status, await orderStatus(c.charge_id), await waiting(v)], ['cancelled_unbilled', 'cancelled', 0]);
    }
  }
});

test('a rejected payment of a booking that stands: the fee stays owed, its bill open, and it is paid again', async () => {
  const c = await yes((await book(await shop(), 50_000)).evId);
  await sendProof(c.charge_id);
  const reject = () =>
    db.query(
      `UPDATE public.payments p SET status = 'rejected' FROM public.orders o
        WHERE o.order_id = p.order_id AND p.status = 'pending' AND o.service_key = 'vendor_booking_fee__' || $1::text RETURNING p.payment_id`,
      [c.charge_id],
    );
  assert.equal((await reject()).rows.length, 1);
  // What the desk then writes (`rejectPayment`): the order is closed unless it is a booking fee bill.
  const close = (where: string, args: unknown[]) =>
    db.query(
      `UPDATE public.orders SET status = 'cancelled' WHERE ${where} AND status IN ('draft','submitted','awaiting_payment')
          AND (service_key IS NULL OR service_key NOT LIKE 'vendor_booking_fee__%') RETURNING order_id`,
      args,
    );
  assert.equal((await close(`service_key = 'vendor_booking_fee__' || $1::text`, [c.charge_id])).rows.length, 0);
  assert.deepEqual([(await charge(c.charge_id)).status, await orderStatus(c.charge_id)], ['pending', 'submitted']);
  const after = await charge(c.charge_id);
  assert.deepEqual([after.computed, after.cash], [c.computed, c.cash], 'the fee moved');
  assert.equal((await reject()).rows.length, 0, 'a second press finds nothing to reject');

  const o = await one<{ order_id: string; event_id: string; user_id: string }>(
    `SELECT order_id, event_id, user_id FROM public.orders WHERE service_key = 'vendor_booking_fee__' || $1::text`, [c.charge_id]);
  await db.query(
    `INSERT INTO public.payments (order_id, user_id, amount_php, channel, paid_at, reference_number) VALUES ($1,$2,2500,'bdo',CURRENT_DATE,'GC-2')`,
    [o.order_id, o.user_id],
  );
  assert.equal((await pay(c.charge_id)).settled, true);
  assert.deepEqual([(await charge(c.charge_id)).status, await orderStatus(c.charge_id)], ['paid', 'paid']);

  // A customer's order is closed as before, with a service key or without one.
  for (const key of ['papic_pack', null]) {
    const id = (
      await one<{ order_id: string }>(
        `INSERT INTO public.orders (event_id, user_id, service_key, description, requested_total_php, status, reference_code)
         VALUES ($1,$2,$3,'A pack',500,'submitted',$4) RETURNING order_id`,
        [o.event_id, o.user_id, key, `LAB${++seq}`],
      )
    ).order_id;
    assert.equal((await close('order_id = $1', [id])).rows.length, 1);
  }
});

test('a payment that lands after the bill closed is not lost', async () => {
  const v = await shop();
  const b = await book(v, 50_000);
  const c = await yes(b.evId);
  await removeBooking(b.evId);
  assert.equal((await pay(c.charge_id)).status, 'carried_over');
  assert.equal(await waiting(v), 250_000);
  assert.equal((await pay(c.charge_id)).settled, false, 'a second approval settled it twice');
  assert.equal(await waiting(v), 250_000);
});

/* ── Refunds and price changes ─────────────────────────────────────────── */

test('a refund takes the waiting carry back: never both', async () => {
  const v = await shop();
  const a = await paidBooking(v);
  await setStatus(a.evId, 'considering');
  const r = await one<{ r: { reversed: boolean; carry_already_used_centavos: number } }>(
    `SELECT public.booking_fee_reverse_charge($1,'refund') AS r`, [a.id]);
  assert.deepEqual([r.r.reversed, r.r.carry_already_used_centavos], [true, 0]);
  assert.deepEqual([(await charge(a.id)).status, await waiting(v)], ['cancelled_unbilled', 0]);
});

test('a refund after part was used takes back only what is left, and says how much was used', async () => {
  const v = await shop();
  const a = await paidBooking(v);
  await setStatus(a.evId, 'considering');
  await yes((await book(v, 20_000)).evId);
  const r = await one<{ r: { carry_already_used_centavos: number } }>(
    `SELECT public.booking_fee_reverse_charge($1,'refund') AS r`, [a.id]);
  assert.equal(r.r.carry_already_used_centavos, 100_000);
  assert.equal(await waiting(v), 0);
});

test('a live booking’s refund still re-opens its bill, as before', async () => {
  const a = await paidBooking(await shop());
  await db.query(`SELECT public.booking_fee_reverse_charge($1,'refund')`, [a.id]);
  assert.equal((await charge(a.id)).status, 'pending');
});

test('a price change re-prices only the cash part, and frees carry it no longer needs', async () => {
  const v = await shop();
  await setStatus((await paidBooking(v)).evId, 'considering');
  const nb = await book(v, 80_000);
  const c = await yes(nb.evId);
  const reprice = async (php: number) => {
    await db.query(`UPDATE public.event_vendors SET total_cost_php = $2 WHERE vendor_id = $1`, [nb.evId, php]);
    return (await one<{ r: { action: string } }>(`SELECT public.booking_fee_rederive_lock_fee($1) AS r`, [nb.evId])).r.action;
  };
  assert.equal(await reprice(80_000), 'pending_noop');
  await reprice(60_000);
  assert.deepEqual([(await charge(c.charge_id)).cash, (await charge(c.charge_id)).carried_in], [50_000, 250_000]);
  await reprice(20_000);
  const low = await charge(c.charge_id);
  assert.deepEqual([low.status, low.cash, low.carried_in, await waiting(v)], ['paid', 0, 100_000, 150_000]);
  // Paid by carry, then the quote rises: the top-up is only the difference.
  assert.match(await reprice(50_000), /^delta_/);
  const d = await one<{ n: string }>(
    `SELECT amount_charged_centavos::text AS n FROM public.booking_fee_charges WHERE event_vendor_id = $1 AND kind = 'amendment_delta' AND status = 'pending'`,
    [nb.evId]);
  assert.equal(Number(d.n), 150_000);
});

test('a paid top-up carries with its fee', async () => {
  const v = await shop();
  const a = await paidBooking(v);
  await db.query(`UPDATE public.event_vendors SET total_cost_php = 80000 WHERE vendor_id = $1`, [a.evId]);
  await db.query(`SELECT public.booking_fee_rederive_lock_fee($1)`, [a.evId]);
  const d = await one<{ charge_id: string }>(
    `SELECT charge_id FROM public.booking_fee_charges WHERE event_vendor_id = $1 AND kind = 'amendment_delta'`, [a.evId]);
  await pay(d.charge_id);
  await removeBooking(a.evId);
  assert.equal(await waiting(v), 400_000);
});

test('an event freed of fees gives a part-carried bill its carry back', async () => {
  const v = await shop();
  await setStatus((await paidBooking(v)).evId, 'considering');
  const nb = await book(v, 80_000);
  await yes(nb.evId);
  await db.query(`SELECT public.booking_fee_event_waive($1, NULL, 'test')`, [nb.eventId]);
  assert.equal(await waiting(v), 250_000);
});

/* ── The booking around it ─────────────────────────────────────────────── */

test('the day the paid fee held is given back, by un-booking and by deleting', async () => {
  for (const how of ['unbook', 'delete'] as const) {
    const v = await shop();
    const a = await paidBooking(v);
    await db.query(`SELECT public.vendor_hold_date_on_fee_settled($1)`, [a.id]);
    const held = async () =>
      Number((await one<{ n: string }>(
        `SELECT count(*)::text AS n FROM public.vendor_calendar_blocks WHERE vendor_profile_id = $1 AND block_source = 'setnayan_booking'`, [v])).n);
    assert.equal(await held(), 1, 'fixture: the fee must hold the day first');
    if (how === 'unbook') await setStatus(a.evId, 'considering');
    else await removeBooking(a.evId);
    assert.equal(await held(), 0, `${how}: the supplier's day stayed closed for a cancelled booking`);
  }
});

test('a moved-on fee does not open the event for the shop, nor block its next yes', async () => {
  const v = await shop();
  const a = await paidBooking(v);
  await db.query(`UPDATE public.platform_settings SET booking_fee_minting_live = TRUE, fee_unlocks_event_enforced = TRUE WHERE id = 1`);
  await setStatus(a.evId, 'considering');
  const g = await one<{ s: string }>(`SELECT public.vendor_event_fee_gate_stage_for_shop($1,$2,FALSE) AS s`, [a.eventId, v]);
  assert.equal(g.s, 'quoting');
  assert.equal((await one<{ o: boolean }>(`SELECT public.booking_fee_shop_overdue($1) AS o`, [v])).o, false);
});

test('a waived fee still goes with its deleted booking', async () => {
  const v = await shop();
  const b = await book(v, 50_000);
  const c = await yes(b.evId);
  await db.query(`SELECT public.booking_fee_waive_for_dispute($1)`, [c.charge_id]);
  await db.query(`UPDATE public.booking_fee_charges SET amount_charged_centavos = 0 WHERE charge_id = $1`, [c.charge_id]);
  await removeBooking(b.evId);
  assert.equal((await db.query(`SELECT 1 FROM public.booking_fee_charges WHERE charge_id = $1`, [c.charge_id])).rows.length, 0);
});

test('only the server may read, take or confirm a carry', async () => {
  const r = await db.query<{ f: string; role: string }>(
    `SELECT p.proname AS f, r.role FROM pg_proc p CROSS JOIN (VALUES ('anon'),('authenticated')) r(role)
      WHERE p.pronamespace = 'public'::regnamespace
        AND p.proname IN ('booking_fee_carry_available','booking_fee_take_carry','booking_fee_confirm_booking_off',
                          'booking_fee_end_booking','booking_fee_couple_has_paid','booking_fee_settle_charge','booking_fee_reverse_charge')
        AND has_function_privilege(r.role, p.oid, 'EXECUTE')`);
  assert.deepEqual(r.rows, []);
});

test('a signed-in shop reads the columns it always could, never the carry, and writes nothing', async () => {
  const can = async (role: string, col: string, priv: string) =>
    (await one<{ ok: boolean }>(`SELECT has_column_privilege($1,'public.booking_fee_charges',$2,$3) AS ok`, [role, col, priv])).ok;
  assert.equal(await can('authenticated', 'gift_centavos', 'SELECT'), true, 'the pay page reads this through the session');
  for (const col of ['carry_over_centavos', 'carry_used_centavos', 'carried_in_centavos', 'carried_over_at', 'booking_ended_at', 'status'])
    for (const role of ['anon', 'authenticated']) {
      assert.equal(await can(role, col, 'UPDATE'), false, `${role} may write ${col}`);
      if (col !== 'status') assert.equal(await can(role, col, 'SELECT'), false, `${role} may read ${col}`);
    }
});

/* ── A late confirmation comes off the open bills (owner 25 Dec 2026) ──── */

type Off = { result: string; carried_centavos?: number; waiting_centavos?: number; bills?: Array<{ charge_id: string; taken_off_centavos: number; left_to_pay_centavos: number }> };
const confirmFull = async (id: string) => (await one<{ r: Off }>(`SELECT public.booking_fee_confirm_booking_off($1) AS r`, [id])).r;
const look = async (id: string) => (await one<{ r: Off }>(`SELECT public.booking_fee_booking_off_preview($1) AS r`, [id])).r;
const strip = (r: Off) => r.bills!.map((b) => [b.charge_id, b.taken_off_centavos, b.left_to_pay_centavos]);
const due = (id: string, day: string) =>
  db.query(`UPDATE public.booking_fee_charges SET expires_at = $2::timestamptz WHERE charge_id = $1`, [id, day]);
const billAsks = async (id: string) =>
  one<{ order: number; placeholder: number | null; status: string }>(
    `SELECT o.requested_total_php::float8 AS "order", o.status,
            (SELECT p.amount_php::float8 FROM public.payments p WHERE p.order_id = o.order_id AND p.status = 'pending') AS placeholder
       FROM public.orders o WHERE o.service_key = 'vendor_booking_fee__' || $1::text`, [id]);
/** A paid fee an admin must confirm: the couple had paid, then the booking ended. */
async function waitingForAdmin(vpid: string, totalPhp = 50_000) {
  const a = await paidBooking(vpid, totalPhp);
  await setStatus(a.evId, 'deposit_paid');
  await setStatus(a.evId, 'considering');
  return a;
}

test('the credit comes off the bill already open, and the bill asks for what is left', async () => {
  const v = await shop();
  const a = await waitingForAdmin(v);
  const open = await yes((await book(v, 80_000)).evId);
  assert.deepEqual([open.status, open.cash, open.carried_in], ['pending', 400_000, 0]);
  const before = await look(a.id);
  assert.deepEqual([strip(before), before.waiting_centavos], [[[open.charge_id, 250_000, 150_000]], 0]);
  assert.equal((await charge(open.charge_id)).cash, 400_000, 'looking changed the bill');
  assert.deepEqual(strip(await confirmFull(a.id)), strip(before), 'the admin was told something else than what happened');
  const c = await charge(open.charge_id);
  assert.deepEqual([c.status, c.computed, c.cash, c.carried_in, await waiting(v)], ['pending', 400_000, 150_000, 250_000, 0]);
  assert.deepEqual(await billAsks(open.charge_id), { order: 1500, placeholder: 1500, status: 'submitted' });
  // Pressed again: nothing more comes off.
  assert.equal((await confirmFull(a.id)).result, 'already_carried');
  assert.equal((await look(a.id)).result, 'already_carried');
  assert.equal((await charge(open.charge_id)).cash, 150_000);
  assert.equal((await pay(open.charge_id)).status, 'paid');
});

test('several open bills: the oldest due first, then the next, and the rest waits for the next new fee', async () => {
  const v = await shop();
  const a = await waitingForAdmin(v, 80_000); // ₱4,000
  const late = await yes((await book(v, 20_000)).evId); // made first, due later
  const soon = await yes((await book(v, 40_000)).evId);
  const undated = await yes((await book(v, 10_000)).evId); // the couple has not paid yet: no due day
  await due(late.charge_id, '2029-02-02');
  await due(soon.charge_id, '2029-01-01');
  await db.query(`UPDATE public.booking_fee_charges SET expires_at = NULL WHERE charge_id = $1`, [undated.charge_id]);
  const r = await confirmFull(a.id);
  assert.deepEqual(strip(r), [[soon.charge_id, 200_000, 0], [late.charge_id, 100_000, 0], [undated.charge_id, 50_000, 0]]);
  assert.deepEqual([r.waiting_centavos, await waiting(v)], [50_000, 50_000]);
  const next = await yes((await book(v, 50_000)).evId);
  assert.deepEqual([next.carried_in, next.cash], [50_000, 200_000]);
});

test('a bill the credit pays in full closes exactly as a new fee a credit pays in full', async () => {
  const shape = (id: string) =>
    one<Record<string, unknown>>(
      `SELECT status, amount_charged_centavos::int AS cash, computed_fee_centavos::int AS fee, carried_in_centavos::int AS carried,
              paid_at IS NOT NULL AS paid, expires_at IS NULL AS no_due, gateway, badge_reward_id, gift_credits::int AS gift
         FROM public.booking_fee_charges WHERE charge_id = $1`, [id]);
  const v1 = await shop();
  const nb = await book(v1, 20_000);
  const a = await waitingForAdmin(v1);
  const open = await yes(nb.evId);
  await confirmFull(a.id);
  const v2 = await shop();
  await setStatus((await paidBooking(v2)).evId, 'considering');
  const fresh = await yes((await book(v2, 20_000)).evId);
  assert.deepEqual(await shape(open.charge_id), await shape(fresh.charge_id));
  assert.equal(await orderStatus(open.charge_id), 'cancelled');
  assert.equal((await billAsks(open.charge_id)).placeholder, null, 'an empty payment row is still waiting on a closed bill');
  const held = await one<{ n: number }>(
    `SELECT count(*)::int AS n FROM public.vendor_calendar_blocks WHERE vendor_profile_id = $1 AND block_source = 'setnayan_booking'`,
    [v1]);
  assert.ok(held.n > 0, 'a settled fee holds the day');
  // Its booking then ends too: the credit is handed on once more, not lost and not doubled.
  await setStatus(nb.evId, 'considering');
  assert.equal(await waiting(v1), 250_000);
});

test('left alone: a payment already sent, a refused look at it, a Maya page open, a dispute, a code, a top-up, a paid bill', async () => {
  const cases: Record<string, (id: string) => Promise<unknown>> = {
    sent: sendProof,
    'clearer picture asked': (id) =>
      db.query(`UPDATE public.payments p SET status = 'resubmit_requested' FROM public.orders o WHERE o.order_id = p.order_id AND o.service_key = 'vendor_booking_fee__' || $1::text`, [id]),
    'approved this moment': (id) =>
      db.query(`UPDATE public.payments p SET status = 'matched' FROM public.orders o WHERE o.order_id = p.order_id AND o.service_key = 'vendor_booking_fee__' || $1::text`, [id]),
    maya: (id) =>
      db.query(
        `INSERT INTO public.maya_checkouts (checkout_id, order_id, user_id, request_reference_number, amount_php, environment)
         SELECT 'co-' || o.order_id, o.order_id, o.user_id, o.reference_code, o.requested_total_php, 'sandbox'
           FROM public.orders o WHERE o.service_key = 'vendor_booking_fee__' || $1::text`, [id]),
    dispute: (id) =>
      db.query(
        `INSERT INTO public.booking_fee_disputes (charge_id, vendor_profile_id, opened_by_user_id, reason, status)
         SELECT c.charge_id, c.vendor_profile_id, p.user_id, 'x', 'under_review'
           FROM public.booking_fee_charges c JOIN public.vendor_profiles p USING (vendor_profile_id) WHERE c.charge_id = $1`, [id]),
    code: (id) => db.query(`UPDATE public.orders SET voucher_discount_centavos = 5000, voucher_code_applied = 'TESTCODE' WHERE service_key = 'vendor_booking_fee__' || $1::text`, [id]),
    paid: pay,
  };
  for (const [name, act] of Object.entries(cases)) {
    const v = await shop();
    const a = await waitingForAdmin(v);
    const open = await yes((await book(v, 80_000)).evId);
    await act(open.charge_id);
    const was = await charge(open.charge_id);
    assert.deepEqual((await look(a.id)).bills, [], name);
    assert.deepEqual([(await confirmFull(a.id)).bills, await waiting(v)], [[], 250_000], name);
    assert.deepEqual(await charge(open.charge_id), was, `${name}: the bill was touched`);
  }
  // A payment we refused is not a payment: the bill takes the credit again.
  const v = await shop();
  const a = await waitingForAdmin(v);
  const open = await yes((await book(v, 80_000)).evId);
  await sendProof(open.charge_id);
  await db.query(
    `UPDATE public.payments p SET status = 'rejected' FROM public.orders o WHERE o.order_id = p.order_id AND o.service_key = 'vendor_booking_fee__' || $1::text`, [open.charge_id]);
  await confirmFull(a.id);
  assert.equal((await charge(open.charge_id)).cash, 150_000);
});

test('an open top-up is not a bill the credit pays; the fee of the next booking is', async () => {
  const v = await shop();
  const other = await paidBooking(v);
  await db.query(`UPDATE public.event_vendors SET total_cost_php = 80000 WHERE vendor_id = $1`, [other.evId]);
  await db.query(`SELECT public.booking_fee_rederive_lock_fee($1)`, [other.evId]);
  const a = await waitingForAdmin(v);
  assert.deepEqual([(await confirmFull(a.id)).bills, await waiting(v)], [[], 250_000]);
});

test('another shop’s bill is never touched', async () => {
  const v = await shop();
  const a = await waitingForAdmin(v);
  const theirs = await yes((await book(await shop(), 80_000)).evId);
  await confirmFull(a.id);
  assert.deepEqual([(await charge(theirs.charge_id)).cash, await waiting(v)], [400_000, 250_000]);
});

test('what a credit leaves may be under the minimum, on an open bill as on a new fee', async () => {
  // ₱2,500 of credit against a ₱2,520 fee leaves ₱20 on both: the minimum prices the fee, not the part left to pay.
  const v1 = await shop();
  const a = await waitingForAdmin(v1);
  const open = await yes((await book(v1, 50_400)).evId);
  await confirmFull(a.id);
  const v2 = await shop();
  await setStatus((await paidBooking(v2)).evId, 'considering');
  const fresh = await yes((await book(v2, 50_400)).evId);
  assert.deepEqual([(await charge(open.charge_id)).cash, fresh.cash], [2_000, 2_000]);
  assert.equal((await charge(open.charge_id)).status, 'pending');
});

test('a cash refund after a credit was used on an open bill takes back only the unused part', async () => {
  const v = await shop();
  const a = await waitingForAdmin(v);
  const open = await yes((await book(v, 20_000)).evId);
  await confirmFull(a.id);
  const r = await one<{ r: { carry_already_used_centavos: number } }>(`SELECT public.booking_fee_reverse_charge($1,'refund') AS r`, [a.id]);
  assert.equal(r.r.carry_already_used_centavos, 100_000);
  assert.deepEqual([await waiting(v), (await charge(open.charge_id)).status], [0, 'paid']);
});

test('the price of a credited bill changes: only the cash part moves, and freed credit waits', async () => {
  const v = await shop();
  const a = await waitingForAdmin(v);
  const nb = await book(v, 80_000);
  const open = await yes(nb.evId);
  await confirmFull(a.id);
  await db.query(`UPDATE public.event_vendors SET total_cost_php = 20000 WHERE vendor_id = $1`, [nb.evId]);
  await db.query(`SELECT public.booking_fee_rederive_lock_fee($1)`, [nb.evId]);
  const c = await charge(open.charge_id);
  assert.deepEqual([c.status, c.cash, c.carried_in, await waiting(v)], ['paid', 0, 100_000, 150_000]);
});

/* Each case below is run twice: on an open bill the credit came off, and on a new fee that used the same credit. The
   two must end the same, so the open bill never follows a rule of its own. */
type Credited = { v: string; first: string; bill: string; evId: string };
const CREDITED: Record<string, (billPhp: number) => Promise<Credited>> = {
  'an open bill': async (billPhp) => {
    const v = await shop();
    const a = await waitingForAdmin(v);
    const nb = await book(v, billPhp);
    const open = await yes(nb.evId);
    await confirmFull(a.id);
    return { v, first: a.id, bill: open.charge_id, evId: nb.evId };
  },
  'a new fee': async (billPhp) => {
    const v = await shop();
    const a = await waitingForAdmin(v);
    await confirmFull(a.id);
    const nb = await book(v, billPhp);
    return { v, first: a.id, bill: (await yes(nb.evId)).charge_id, evId: nb.evId };
  },
};
const refund = async (id: string) =>
  (await one<{ r: { amount_centavos: number; carry_already_used_centavos: number } }>(`SELECT public.booking_fee_reverse_charge($1,'refund') AS r`, [id])).r;

test('the bill a credit came off is then closed: the credit waits again, once, and is spent once', async () => {
  const closes: Record<string, (c: Credited) => Promise<unknown>> = {
    'its booking is un-booked': (c) => setStatus(c.evId, 'considering'),
    'its booking is deleted': (c) => removeBooking(c.evId),
    'the shop wins its first dispute': (c) =>
      db.query(`SELECT public.booking_fee_open_dispute($1, (SELECT user_id FROM public.vendor_profiles WHERE vendor_profile_id = $2), 'not ours')`, [c.bill, c.v]),
    'an admin accepts a dispute': (c) => db.query(`SELECT public.booking_fee_waive_for_dispute($1)`, [c.bill]),
  };
  for (const [how, close] of Object.entries(closes)) {
    for (const [lane, make] of Object.entries(CREDITED)) {
      const c = await make(80_000);
      assert.deepEqual([(await charge(c.bill)).carried_in, (await charge(c.bill)).cash, await waiting(c.v)], [250_000, 150_000, 0], `${lane}: ${how}`);
      await close(c);
      const b = await charge(c.bill);
      assert.deepEqual([b.carried_in, b.carry_over, await waiting(c.v), await orderStatus(c.bill)], [0, 250_000, 250_000, 'cancelled'], `${lane}: ${how}`);
      await close(c).catch(() => undefined); // pressed again
      assert.equal(await waiting(c.v), 250_000, `${lane}: ${how}: handed back twice`);
      const next = await yes((await book(c.v, 50_000)).evId);
      assert.deepEqual([next.status, next.carried_in, await waiting(c.v)], ['paid', 250_000, 0], `${lane}: ${how}`);
    }
  }
});

test('the first fee refunded after its credit went back to waiting: cash out plus credit left is never more than was paid', async () => {
  for (const [lane, make] of Object.entries(CREDITED)) {
    // ₱2,500 paid; ₱1,000 of it covered a small bill, ₱1,500 never used.
    const c = await make(20_000);
    await setStatus(c.evId, 'considering');
    assert.equal(await waiting(c.v), 250_000, lane);
    const r = await refund(c.first);
    // The ₱1,000 that had been used stays as credit, and the refund says it is not cash to send back.
    assert.deepEqual([r.amount_centavos, r.carry_already_used_centavos, await waiting(c.v)], [250_000, 100_000, 100_000], lane);
    assert.equal(r.amount_centavos - r.carry_already_used_centavos + (await waiting(c.v)), 250_000, lane);
    const next = await yes((await book(c.v, 80_000)).evId);
    assert.deepEqual([next.carried_in, await waiting(c.v)], [100_000, 0], lane);
  }
});

test('the price then falls below the credit already on the bill: covered, never below zero, the rest waits, on both', async () => {
  for (const [lane, make] of Object.entries(CREDITED)) {
    const c = await make(80_000);
    await db.query(`UPDATE public.event_vendors SET total_cost_php = 20000 WHERE vendor_id = $1`, [c.evId]);
    await db.query(`SELECT public.booking_fee_rederive_lock_fee($1)`, [c.evId]);
    await db.query(`SELECT public.booking_fee_rederive_lock_fee($1)`, [c.evId]);
    const b = await charge(c.bill);
    assert.deepEqual([b.status, b.computed, b.cash, b.carried_in, await waiting(c.v), await orderStatus(c.bill)],
      ['paid', 100_000, 0, 100_000, 150_000, 'cancelled'], lane);
  }
});

test('nobody signed in can look, spend or list any of it', async () => {
  for (const fn of ['booking_fee_booking_off_preview(uuid)', 'booking_fee_confirm_booking_off(uuid)', 'booking_fee_credit_open_bills(uuid,uuid[])',
    'booking_fee_bills_a_credit_may_pay(uuid)', 'booking_fee_paid_for_the_booking_of(uuid)'])
    for (const role of ['anon', 'authenticated'])
      assert.equal((await one<{ ok: boolean }>(`SELECT has_function_privilege($1, 'public.' || $2, 'EXECUTE') AS ok`, [role, fn])).ok, false, `${role} ${fn}`);
});

test('the bill is locked before it is looked at, and a new fee and a confirmation take the same lock', async () => {
  const src = async (fn: string) =>
    (await one<{ s: string }>(`SELECT pg_get_functiondef(p.oid) AS s FROM pg_proc p WHERE p.proname = $1 AND p.pronamespace = 'public'::regnamespace`, [fn])).s;
  const credit = await src('booking_fee_credit_open_bills');
  const at = (t: string) => credit.indexOf(t);
  assert.ok(at('charge_id = b.charge_id FOR UPDATE') > 0);
  assert.ok(at('charge_id = b.charge_id FOR UPDATE') < at('order_id = b.order_id FOR UPDATE'));
  assert.ok(at('p.order_id = b.order_id FOR UPDATE') < at('INTO v_owed'), 'looked before the lock');
  for (const fn of ['booking_fee_confirm_booking_off', 'booking_fee_open_lock_charge']) assert.match(await src(fn), /pg_advisory_xact_lock\(hashtextextended/);
  assert.match(await src('booking_fee_rederive_lock_fee'), /LIMIT 1\s+FOR UPDATE/);
});
