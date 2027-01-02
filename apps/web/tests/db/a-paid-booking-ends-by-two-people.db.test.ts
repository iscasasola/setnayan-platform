/**
 * ENDING A BOOKING THAT HAS A CONFIRMED PAYMENT, and what becomes of its booking fee.
 *
 * One side asks, somebody on the other side agrees; if not, Setnayan decides. The unpaid fee is held until an admin says
 * whether the booking is off (owner, 30 Dec 2026): off, it closes; not off, it is due again 7 days from that answer.
 *
 * Run (from apps/web): tsx --test tests/db/a-paid-booking-ends-by-two-people.db.test.ts
 */
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid } from './replay-migrations';

let db: PGlite;
before(async () => {
  db = (await createReplayedDb()).db;

});
after(async () => {
  await db?.close();
});
beforeEach(reset);

async function reset(): Promise<void> {
  await db.exec(`RESET ROLE`);
  await setAuthUid(db, null);
}
const q = <T>(sql: string, args: unknown[] = []) => db.query<T>(sql, args).then((r) => r.rows);
const v = async <T = string>(sql: string, args: unknown[] = []) => (await q<{ v: T }>(sql, args))[0]?.v as T;
async function as<T>(uid: string, fn: () => Promise<T>): Promise<T> {
  await setAuthUid(db, uid);
  await db.exec(`SET ROLE authenticated`);
  try {
    return await fn();
  } finally {
    await reset();
  }
}
type R = { result: string; ask_id?: string; day_is_free?: boolean; [k: string]: unknown };

let n = 0;
const person = () =>
  v(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id AS v`, [`end-${++n}-${Date.now()}@t.local`]);
const seat = (shop: string, user: string, role: string) =>
  v(`INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role) VALUES ($1,$2,$3::public.vendor_team_role) RETURNING vendor_team_member_id AS v`, [shop, user, role]);

async function newShop() {
  const owner = await person();
  const shop = await v(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1,'End Studio','Manila',ARRAY['photography']::text[],'verified',NOW(),'verified') RETURNING vendor_profile_id AS v`,
    [owner],
  );
  return { owner, shop };
}
/** A booked client who paid the shop ₱15,000 of ₱50,000, so the fee is ₱2,500 and is not paid yet. */
async function booked(s: { owner: string; shop: string }, day: string | null = '2030-05-15') {
  const host = await person();
  const partner = await person();
  const event = await v(`INSERT INTO public.events (for_whom, display_name, event_type, event_date) VALUES ('someone','A celebration','birthday',$1::date) RETURNING event_id AS v`, [day]);
  for (const u of [host, partner]) await q(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1,$2,'couple')`, [event, u]);
  const line = await v(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id, total_cost_php)
     VALUES ($1,'photographer','End Studio','contracted',$2,50000) RETURNING vendor_id AS v`,
    [event, s.shop],
  );
  await q(`INSERT INTO public.chat_threads (event_id, vendor_profile_id, inquiry_source, inquiry_status) VALUES ($1,$2,'explore','accepted')`, [event, s.shop]);
  const fee = (await v<{ charge_id: string }>(`SELECT public.booking_fee_open_lock_charge($1) AS v`, [line])).charge_id;
  await q(`SELECT public.booking_fee_upsert_vendor_order($1)`, [fee]);
  await q(`INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php, paid_at, vendor_confirmed_at) VALUES ($1,$2,15000,CURRENT_DATE,now())`, [event, line]);
  assert.equal((await charge(fee)).status, 'pending', 'fixture: a real, unpaid fee');
  return { ...s, host, partner, event, line, fee };
}
type B = Awaited<ReturnType<typeof booked>>;
type C = { status: string; ended: boolean; answer: string | null; waits: boolean; cash: number; due_days: number | null };
const charge = async (id: string) =>
  (
    await q<C>(
      `SELECT status, booking_ended_at IS NOT NULL AS ended, off_check_answer AS answer, amount_charged_centavos::int AS cash,
              off_check_at IS NOT NULL AND off_check_answer IS NULL AND status = 'pending' AS waits,
              (expires_at AT TIME ZONE 'Asia/Manila')::date - (now() AT TIME ZONE 'Asia/Manila')::date AS due_days
         FROM public.booking_fee_charges WHERE charge_id = $1`,
      [id],
    )
  )[0]!;
const order = (fee: string) => v(`SELECT status::text AS v FROM public.orders WHERE service_key = 'vendor_booking_fee__' || $1::text`, [fee]);
const overdue = (shop: string) => v<boolean>(`SELECT public.booking_fee_shop_overdue($1) AS v`, [shop]);
const ask = (line: string, why = 'We called it off') => v<R>(`SELECT public.booking_end_ask($1,$2) AS v`, [line, why]);
const answer = (id: string, yes: boolean, why: string | null = null) => v<R>(`SELECT public.booking_end_answer($1,$2,$3) AS v`, [id, yes, why]);
const off = (fee: string) => v<R>(`SELECT public.booking_fee_confirm_booking_off($1) AS v`, [fee]);
const notOff = (fee: string) => v<R>(`SELECT public.booking_fee_confirm_not_off($1) AS v`, [fee]);
/** "Not off" on a refunded fee, then the admin's "Bill it again". */
const notOffBilledAgain = async (fee: string) => {
  assert.equal((await v<R>(`SELECT public.booking_fee_confirm_not_off($1, TRUE) AS v`, [fee])).result, 'refund_waits');
  const r = await v<R>(`SELECT public.booking_fee_answer_given_back($1,'billed_again',(SELECT user_id FROM public.users ORDER BY created_at LIMIT 1)) AS v`, [fee]);
  assert.equal(r.result, 'billed_again');
};
const settle = async (fee: string) => {
  await q(`UPDATE public.orders SET status = 'paid' WHERE service_key = 'vendor_booking_fee__' || $1::text`, [fee]);
  return v<R>(`SELECT public.booking_fee_settle_charge($1,'manual','t') AS v`, [fee]);
};
const send = (fee: string) =>
  q(`UPDATE public.payments p SET reference_number = 'GC-1' FROM public.orders o WHERE o.order_id = p.order_id AND o.service_key = 'vendor_booking_fee__' || $1::text`, [fee]);
const ends = async (b: B) => {
  const a = (await as(b.host, () => ask(b.line))).ask_id!;
  assert.equal((await as(b.owner, () => answer(a, true))).result, 'ended');
  return a;
};
const lineStatus = (line: string) => v(`SELECT status::text AS v FROM public.event_vendors WHERE vendor_id = $1`, [line]);
const askState = (id: string) => v(`SELECT state AS v FROM public.booking_end_asks WHERE ask_id = $1`, [id]);
const late = (fee: string) => q(`UPDATE public.booking_fee_charges SET expires_at = now() - interval '3 days' WHERE charge_id = $1`, [fee]);

/* ── The ask ───────────────────────────────────────────────────────────── */

test('one side asks, somebody on the other side agrees: the booking ends, its payment stays', async () => {
  const b = await booked(await newShop());
  const a = await as(b.host, () => ask(b.line));
  assert.equal(a.result, 'asked');
  assert.equal((await as(b.owner, () => ask(b.line, 'We are full'))).ask_id, a.ask_id, 'the second to ask reads the first ask');
  await assert.rejects(as(b.partner, () => answer(a.ask_id!, true)), /not yours to answer/);
  assert.equal(await lineStatus(b.line), 'contracted', 'an ask ends nothing');
  assert.deepEqual(await as(b.owner, () => answer(a.ask_id!, true)), { result: 'ended', day_is_free: true });
  assert.equal(await lineStatus(b.line), 'considering');
  assert.equal(await v<number>(`SELECT count(*)::int AS v FROM public.event_vendor_payments WHERE vendor_id = $1 AND vendor_confirmed_at IS NOT NULL`, [b.line]), 1);
  assert.equal((await as(b.owner, () => answer(a.ask_id!, true))).result, 'already_closed');
});

test('A PACKAGE is one booking: an ask on a covered line reads the open one on the main line, and all its lines end together', async () => {
  const b = await booked(await newShop());
  const pkg = await v(
    `INSERT INTO public.vendor_packages (vendor_profile_id, package_name, total_price_centavos, primary_canonical_service) VALUES ($1,'Photo and booth',5000000,'photography') RETURNING package_id AS v`,
    [b.shop],
  );
  const booking = await v(
    `INSERT INTO public.event_vendor_packages (event_id, package_id, status, locked_at, total_locked_centavos) VALUES ($1,$2,'locked',now(),5000000) RETURNING booking_id AS v`,
    [b.event, pkg],
  );
  // Fixture only: a line is booked as part of its package from the start.
  await db.exec(`SET session_replication_role = replica`);
  await q(`UPDATE public.event_vendors SET event_vendor_package_id = $2, package_role = 'anchor' WHERE vendor_id = $1`, [b.line, booking]);
  await db.exec(`SET session_replication_role = origin`);
  const covered = await v(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id, event_vendor_package_id, package_role)
     VALUES ($1,'photobooth','End Studio','contracted',$2,$3,'covered') RETURNING vendor_id AS v`,
    [b.event, b.shop, booking],
  );
  const first = await as(b.host, () => ask(b.line));
  const second = await as(b.owner, () => ask(covered, 'We are full'));
  assert.deepEqual([second.result, second.ask_id], ['already_asked', first.ask_id]);
  assert.equal(await v<number>(`SELECT count(*)::int AS v FROM public.booking_end_asks WHERE event_id = $1`, [b.event]), 1);
  assert.equal((await as(b.owner, () => answer(first.ask_id!, true))).result, 'ended');
  assert.deepEqual([await lineStatus(b.line), await lineStatus(covered)], ['considering', 'considering']);
  // As a package that is let go today: its main line is a supplier on their own, the package keeps its record.
  const [now] = await q<{ own: boolean; total: number | null; pkg: string }>(
    `SELECT ev.event_vendor_package_id IS NULL AND ev.package_role IS NULL AS own, ev.total_cost_php AS total,
            (SELECT status FROM public.event_vendor_packages WHERE booking_id = $2) AS pkg
       FROM public.event_vendors ev WHERE ev.vendor_id = $1`,
    [b.line, booking],
  );
  assert.deepEqual(now, { own: true, total: null, pkg: 'released' });
  const facts = await as(b.owner, () => v<{ agreed_php: number; paid_php: number; lines: string[] }>(`SELECT public.booking_end_facts($1) AS v`, [first.ask_id]));
  assert.deepEqual([facts.agreed_php, facts.paid_php, facts.lines.length], [50000, 15000, 2]);
  assert.equal((await charge(b.fee)).waits, true);
});

test('one person on both sides cannot end it alone', async () => {
  const b = await booked(await newShop());
  await seat(b.shop, b.host, 'admin');
  const a = (await as(b.host, () => ask(b.line))).ask_id!;
  assert.equal((await as(b.host, () => answer(a, true))).result, 'you_asked');
  assert.equal(await lineStatus(b.line), 'contracted');
  assert.equal((await as(b.owner, () => answer(a, true))).result, 'ended');
});

test('whoever has the client may ask and take it back, but does not answer; a stranger can do nothing', async () => {
  const b = await booked(await newShop());
  const agent = await person();
  const s = await seat(b.shop, agent, 'agent');
  await q(`UPDATE public.chat_threads SET handled_by_member_id = $2 WHERE event_id = $1`, [b.event, s]);
  const byHost = (await as(b.host, () => ask(b.line))).ask_id!;
  await assert.rejects(as(agent, () => answer(byHost, true)), /not yours to answer/);
  await assert.rejects(as(agent, () => v(`SELECT public.booking_end_take_back($1) AS v`, [byHost])), /not your ask/);
  assert.equal((await as(b.partner, () => v<R>(`SELECT public.booking_end_take_back($1) AS v`, [byHost]))).result, 'taken_back');
  assert.equal((await as(agent, () => ask(b.line))).result, 'asked');
  const stranger = await person();
  await assert.rejects(as(stranger, () => ask(b.line)), /not your booking/);
  await assert.rejects(as(stranger, () => ask('00000000-0000-4000-8000-000000000000')), /not your booking/);
});

test('no confirmed payment, or the event day on: this is not the way', async () => {
  const s = await newShop();
  const b = await booked(s);
  await q(`UPDATE public.event_vendor_payments SET vendor_confirmed_at = NULL WHERE vendor_id = $1`, [b.line]);
  assert.equal((await as(b.host, () => ask(b.line))).result, 'no_confirmed_payment');
  const c = await booked(s, '2020-05-15');
  assert.equal((await as(c.host, () => ask(c.line))).result, 'day_came');
});

test('a coordinator reads that it ended, never the amounts when money is hidden from them', async () => {
  const b = await booked(await newShop());
  const coordinator = await person();
  await q(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1,$2,'coordinator')`, [b.event, coordinator]);
  const a = await ends(b);
  const read = () => as(coordinator, () => v<string>(`SELECT state AS v FROM public.booking_end_asks WHERE ask_id = $1`, [a]));
  assert.equal(await read(), 'agreed');
  assert.equal(await as(coordinator, () => v(`SELECT public.booking_end_facts($1) AS v`, [a])), null);
  for (const who of [coordinator, b.host, b.owner]) await assert.rejects(as(who, () => q(`SELECT ended_facts FROM public.booking_end_asks`)), /permission denied/);
  for (const who of [b.partner, b.owner]) assert.equal((await as(who, () => v<{ paid_php: number }>(`SELECT public.booking_end_facts($1) AS v`, [a]))).paid_php, 15000);
});

test('another booked shop with a seat on the event reads nothing of it, until the hosts open Suppliers to that seat', async () => {
  const b = await booked(await newShop());
  const other = await newShop();
  await q(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id) VALUES ($1,'catering','Other','contracted',$2)`,
    [b.event, other.shop],
  );
  const open = (areas: object) =>
    q(
      `INSERT INTO public.event_moderators (event_id, user_id, role_subtype, accepted_at, permissions_json)
       VALUES ($1,$2,'wedding_planner_external',now(),jsonb_build_object('areas',$3::jsonb))
       ON CONFLICT (event_id, user_id) DO UPDATE SET permissions_json = EXCLUDED.permissions_json`,
      [b.event, other.owner, JSON.stringify(areas)],
    );
  const a = await ends(b);
  const read = () => as(other.owner, () => v<string | undefined>(`SELECT state AS v FROM public.booking_end_asks WHERE ask_id = $1`, [a]));
  const facts = () => as(other.owner, () => v(`SELECT public.booking_end_facts($1) AS v`, [a]));
  await open({ seat_plan: 'view' });
  assert.equal(await read(), undefined);
  assert.equal(await facts(), null);
  await open({ vendors: 'view' });
  assert.equal(await read(), 'agreed');
});

test('the daily step: late goes to Setnayan once, the day closes it, a booking gone another way closes it; no booking changes', async () => {
  const s = await newShop();
  const [x, y, z] = [await booked(s), await booked(s), await booked(s)];
  const ids = [] as string[];
  for (const b of [x, y, z]) ids.push((await as(b.host, () => ask(b.line))).ask_id!);
  await q(`UPDATE public.booking_end_asks SET answer_until = now() - interval '1 hour' WHERE ask_id = ANY($1::uuid[])`, [ids]);
  await q(`UPDATE public.events SET event_date = CURRENT_DATE - 1 WHERE event_id = $1`, [y.event]);
  await q(`UPDATE public.event_vendors SET status = 'considering' WHERE vendor_id = $1`, [z.line]);
  const step = () => q<{ ask_id: string; moved: string }>(`SELECT * FROM public.booking_end_asks_step()`);
  const moved = new Map((await step()).map((r) => [r.ask_id, r.moved]));
  assert.deepEqual(ids.map((i) => moved.get(i)), ['with_setnayan', 'day_came', 'booking_gone']);
  assert.deepEqual(await step(), []);
  assert.deepEqual([await lineStatus(x.line), await lineStatus(y.line)], ['contracted', 'contracted']);
  await assert.rejects(as(x.host, step), /permission denied/);
});

test('nothing waits for an answer on an ended booking; the quote stays while the shop has another booking there', async () => {
  const b = await booked(await newShop());
  await q(`INSERT INTO public.vendor_change_orders (event_vendor_id, event_id, vendor_profile_id, raised_by, title, delta_amount_php) VALUES ($1,$2,$3,'vendor','More hours',500)`, [b.line, b.event, b.shop]);
  await q(`INSERT INTO public.vendor_payment_asks (event_vendor_id, event_id, vendor_profile_id, amount_php, status) VALUES ($1,$2,$3,1000,'open')`, [b.line, b.event, b.shop]);
  const req = await v(`INSERT INTO public.event_date_change_requests (event_id, proposed_date, proposed_precision, state) VALUES ($1,'2030-06-06','day','open') RETURNING request_id AS v`, [b.event]);
  await q(`INSERT INTO public.event_date_change_answers (request_id, event_id, event_vendor_id, vendor_profile_id, answer, due_at) VALUES ($1,$2,$3,$4,'asked',now() + interval '3 days')`, [req, b.event, b.line, b.shop]);
  await q(`INSERT INTO public.vendor_proposals (vendor_profile_id, event_id, title, status, valid_until) VALUES ($1,$2,'Q','sent','2030-01-01'),($1,$2,'D','draft',NULL)`, [b.shop, b.event]);
  await ends(b);
  assert.deepEqual(
    [
      await v(`SELECT status AS v FROM public.vendor_change_orders WHERE event_vendor_id = $1`, [b.line]),
      await v(`SELECT status AS v FROM public.vendor_payment_asks WHERE event_vendor_id = $1`, [b.line]),
      await v(`SELECT answer AS v FROM public.event_date_change_answers WHERE request_id = $1`, [req]),
      await v(`SELECT string_agg(title || ' ' || status, ', ' ORDER BY title) AS v FROM public.vendor_proposals WHERE event_id = $1`, [b.event]),
    ],
    ['withdrawn', 'withdrawn', 'ended', 'D draft, Q superseded'],
  );
});

/* ── The fee ───────────────────────────────────────────────────────────── */

test('HELD: the unpaid fee is not closed, not overdue, stops no yes, and time closes nothing', async () => {
  const b = await booked(await newShop());
  await late(b.fee);
  assert.equal(await overdue(b.shop), true, 'fixture: overdue before it ended');
  await ends(b);
  const c = await charge(b.fee);
  assert.deepEqual([c.status, c.waits, c.ended, c.cash], ['pending', true, true, 250_000]);
  assert.notEqual(await order(b.fee), 'cancelled');
  assert.equal(await overdue(b.shop), false);
  // Meanwhile the shop books another client: their yes goes through, and their own fee is a bill of its own.
  const next = await booked({ owner: b.owner, shop: b.shop });
  await q(`UPDATE public.event_vendors SET lock_agreed_at = now() WHERE vendor_id = $1`, [next.line]);
  assert.deepEqual([(await charge(next.fee)).status, (await charge(next.fee)).waits, (await charge(b.fee)).waits], ['pending', false, true]);
});

test('OFF: the admin’s answer closes it; nothing was paid, so nothing carries over', async () => {
  const b = await booked(await newShop());
  await ends(b);
  const p = await v<R>(`SELECT public.booking_fee_booking_off_preview($1) AS v`, [b.fee]);
  assert.deepEqual([p.result, p.closed_centavos, p.carried_centavos], ['ready', 250_000, 0]);
  assert.deepEqual(await off(b.fee), { result: 'closed', closed_centavos: 250_000 });
  const c = await charge(b.fee);
  assert.deepEqual([c.status, c.answer, c.cash, await order(b.fee)], ['cancelled_unbilled', 'off', 250_000, 'cancelled']);
  assert.equal(await v<number>(`SELECT public.booking_fee_carry_available($1)::int AS v`, [b.shop]), 0);
  assert.equal((await off(b.fee)).result, 'already_answered');
  assert.equal((await notOff(b.fee)).result, 'not_waiting');
});

test('NOT OFF: due again in 7 days, the same amount, the booking stays ended; overdue after that', async () => {
  const b = await booked(await newShop());
  await late(b.fee);
  await ends(b);
  assert.equal((await notOff(b.fee)).result, 'due_again');
  const c = await charge(b.fee);
  assert.deepEqual([c.status, c.waits, c.ended, c.answer, c.cash, c.due_days], ['pending', false, false, 'not_off', 250_000, 7]);
  assert.equal(await lineStatus(b.line), 'considering');
  assert.equal(await overdue(b.shop), false);
  await late(b.fee);
  assert.equal(await overdue(b.shop), true);
  assert.equal((await off(b.fee)).result, 'already_answered');
  assert.equal((await settle(b.fee)).status, 'paid');
});

test('the ended line is taken off the list while the bill waits: it goes on waiting, and both answers still work', async () => {
  const s = await newShop();
  for (const [say, status] of [[off, 'cancelled_unbilled'], [notOff, 'pending']] as const) {
    const b = await booked(s);
    await ends(b);
    await q(`DELETE FROM public.event_vendor_payments WHERE vendor_id = $1`, [b.line]);
    await q(`DELETE FROM public.event_vendors WHERE vendor_id = $1`, [b.line]);
    assert.equal((await charge(b.fee)).waits, true);
    await say(b.fee);
    assert.deepEqual([(await charge(b.fee)).status, (await charge(b.fee)).waits], [status, false]);
  }
  const later = await booked(s); // answered first, the line taken off after
  await ends(later);
  await notOff(later.fee);
  await q(`DELETE FROM public.event_vendor_payments WHERE vendor_id = $1`, [later.line]);
  await q(`DELETE FROM public.event_vendors WHERE vendor_id = $1`, [later.line]);
  assert.equal((await charge(later.fee)).status, 'pending');
});

test('PAID WHILE HELD: checked first, then it is a paid fee, and "off" hands it on', async () => {
  const b = await booked(await newShop());
  await ends(b);
  await send(b.fee);
  for (const r of [await off(b.fee), await notOff(b.fee)]) assert.equal(r.result, 'payment_being_checked');
  // Refused: it goes on waiting, it does not close.
  await q(`UPDATE public.payments p SET status = 'rejected' FROM public.orders o WHERE o.order_id = p.order_id AND o.service_key = 'vendor_booking_fee__' || $1::text`, [b.fee]);
  assert.equal((await charge(b.fee)).waits, true);
  assert.equal((await settle(b.fee)).status, 'paid');
  assert.equal(await v<number>(`SELECT public.booking_fee_carry_available($1)::int AS v`, [b.shop]), 0, 'paid is not handed on before the answer');
  assert.deepEqual([(await off(b.fee)).result, (await charge(b.fee)).status], ['carried', 'carried_over']);
});

test('PAID WHILE HELD and taken back again: the bill waits again', async () => {
  const b = await booked(await newShop());
  await ends(b);
  await settle(b.fee);
  await q(`SELECT public.booking_fee_reverse_charge($1,'refunded')`, [b.fee]);
  assert.equal((await charge(b.fee)).waits, true);
});

test('PAID BEFORE: as decided on 24 December, it waits for the admin and then carries over', async () => {
  const b = await booked(await newShop());
  await settle(b.fee);
  await ends(b);
  const c = await charge(b.fee);
  assert.deepEqual([c.status, c.ended, c.waits], ['paid', true, false]);
  const r = await off(b.fee);
  assert.deepEqual([r.result, r.carried_centavos, r.closed_centavos], ['carried', 250_000, undefined]);
});

test('A TOP-UP that is still open is held with it; one answer for both', async () => {
  const b = await booked(await newShop());
  await settle(b.fee);
  await q(`UPDATE public.event_vendors SET total_cost_php = 80000 WHERE vendor_id = $1`, [b.line]);
  const top = await v(`SELECT charge_id AS v FROM public.booking_fee_charges WHERE event_vendor_id = $1 AND kind = 'amendment_delta' AND status = 'pending'`, [b.line]);
  assert.ok(top, 'fixture: the higher price made a top-up');
  await q(`UPDATE public.platform_settings SET booking_fee_minting_live = TRUE, fee_unlocks_event_enforced = TRUE WHERE id = 1`);
  await ends(b);
  assert.equal((await charge(top)).waits, true);
  await q(`UPDATE public.booking_fee_charges SET expires_at = now() - interval '3 days' WHERE charge_id = $1`, [top]);
  assert.equal(await v<boolean>(`SELECT public.booking_fee_top_up_overdue($1,$2) AS v`, [b.shop, b.event]), false);
  const cash = (await charge(top)).cash;
  const r = await off(b.fee);
  assert.deepEqual([r.result, r.carried_centavos, r.closed_centavos], ['carried', 250_000, cash]);
  assert.deepEqual([(await charge(top)).status, (await charge(b.fee)).status], ['cancelled_unbilled', 'carried_over']);
});

test('A WAIVED EVENT owes nothing, so nothing is held; waived later, the held bill goes too', async () => {
  const s = await newShop();
  const b = await booked(s);
  await q(`SELECT public.booking_fee_event_waive($1,NULL,'test')`, [b.event]);
  await ends(b);
  assert.deepEqual([(await charge(b.fee)).waits, (await off(b.fee)).result], [false, 'not_paid']);
  const c = await booked(s);
  await ends(c);
  await q(`SELECT public.booking_fee_event_waive($1,NULL,'test')`, [c.event]);
  assert.deepEqual([(await charge(c.fee)).status, (await charge(c.fee)).waits], ['waived_import', false]);
});

test('BOOKED AGAIN while it waits: the same bill stands for the new booking, and is not overdue at once', async () => {
  const b = await booked(await newShop());
  await late(b.fee);
  await ends(b);
  await q(`UPDATE public.event_vendors SET status = 'contracted' WHERE vendor_id = $1`, [b.line]);
  const c = await charge(b.fee);
  assert.deepEqual([c.status, c.waits, c.ended, c.due_days], ['pending', false, false, 7]);
  assert.equal((await off(b.fee)).result, 'not_paid');
  // Paid while it waited, then booked again: from there it is an ordinary paid fee, also when that payment is taken back.
  const p = await booked(await newShop());
  await ends(p);
  await settle(p.fee);
  await q(`UPDATE public.event_vendors SET status = 'contracted' WHERE vendor_id = $1`, [p.line]);
  await q(`SELECT public.booking_fee_reverse_charge($1,'refunded')`, [p.fee]);
  const r = await charge(p.fee);
  assert.deepEqual([r.status, r.waits, r.ended], ['pending', false, false]);
});

test('NOT OFF, then the same two book again: one bill for that booking, no second one, its due day kept', async () => {
  const b = await booked(await newShop());
  await ends(b);
  await notOff(b.fee);
  await q(`UPDATE public.booking_fee_charges SET expires_at = expires_at - interval '4 days' WHERE charge_id = $1`, [b.fee]);
  await q(`UPDATE public.event_vendors SET total_cost_php = 50000 WHERE vendor_id = $1`, [b.line]);
  await q(`UPDATE public.event_vendors SET status = 'contracted' WHERE vendor_id = $1`, [b.line]);
  const again = await v<{ charge_id?: string }>(`SELECT public.booking_fee_open_lock_charge($1) AS v`, [b.line]);
  const bills = await q<{ charge_id: string; status: string; kind: string }>(
    `SELECT charge_id, status, kind FROM public.booking_fee_charges WHERE event_id = $1 AND vendor_profile_id = $2`,
    [b.event, b.shop],
  );
  assert.deepEqual(bills.map((x) => [x.charge_id, x.status, x.kind]), [[b.fee, 'pending', 'primary']], JSON.stringify(again));
  assert.equal(await v<number>(`SELECT count(*)::int AS v FROM public.orders WHERE service_key = 'vendor_booking_fee__' || $1::text`, [b.fee]), 1);
  assert.equal((await charge(b.fee)).due_days, 3);
});

test('PAID WHILE HELD and refunded by the admin: the order says refunded, its payment stays matched, "off" works at once and "not off" once the bill is open again', async () => {
  const refunded = async () => {
    const b = await booked(await newShop());
    await ends(b);
    await send(b.fee);
    await q(`UPDATE public.payments p SET status = 'matched' FROM public.orders o WHERE o.order_id = p.order_id AND o.service_key = 'vendor_booking_fee__' || $1::text`, [b.fee]);
    await settle(b.fee);
    // As `applyRefund` does it: the order first, then the charge.
    await q(`UPDATE public.orders SET status = 'refunded' WHERE service_key = 'vendor_booking_fee__' || $1::text AND status IN ('paid','fulfilled')`, [b.fee]);
    await q(`SELECT public.booking_fee_reverse_charge($1,'refunded')`, [b.fee]);
    assert.deepEqual([await order(b.fee), (await charge(b.fee)).waits], ['refunded', true]);
    return b;
  };
  const x = await refunded();
  assert.equal((await off(x.fee)).result, 'closed');
  const y = await refunded();
  // The one writer of bills leaves a refunded order as it is, so a fee due again could not be paid: the answer waits.
  await q(`SELECT public.booking_fee_upsert_vendor_order($1)`, [y.fee]);
  assert.equal(await order(y.fee), 'refunded');
  // Without a word about a new bill nothing is due: the refund waits for its own answer (a-refunded-fee-gets-an-answer).
  await db.exec('BEGIN');
  assert.equal((await notOff(y.fee)).result, 'refund_waits');
  assert.deepEqual([(await charge(y.fee)).status, await order(y.fee)], ['waived_import', 'refunded']);
  await db.exec('ROLLBACK');
  // A cancelled order has no refund to answer for: the answer is refused and changes nothing.
  await q(`UPDATE public.orders SET status = 'cancelled' WHERE service_key = 'vendor_booking_fee__' || $1::text`, [y.fee]);
  const before = await charge(y.fee);
  assert.equal((await notOff(y.fee)).result, 'order_closed');
  assert.deepEqual(await charge(y.fee), before, 'an answer that was refused changed the bill');
  await q(`UPDATE public.orders SET status = 'refunded' WHERE service_key = 'vendor_booking_fee__' || $1::text`, [y.fee]);
  // With a new bill, in one step: the old order keeps its payment and its refund, the new one can be paid.
  await notOffBilledAgain(y.fee);
  assert.deepEqual([await order(y.fee), (await charge(y.fee)).due_days], ['submitted', 7]);
  assert.equal(await v<string>(`SELECT o.status || ' ' || p.status AS v FROM public.orders o JOIN public.payments p USING (order_id) WHERE o.service_key = 'vendor_booking_fee_returned__' || $1::text`, [y.fee]), 'refunded matched');
  await settle(y.fee);
  assert.equal((await charge(y.fee)).status, 'paid');
  // Given back once more, before the next ending is answered: a second round works, and two old orders share the old key.
  await q(`UPDATE public.booking_fee_charges SET booking_ended_at = now(), off_check_at = now(), off_check_answer = NULL WHERE charge_id = $1`, [y.fee]);
  await q(`UPDATE public.orders SET status = 'refunded' WHERE service_key = 'vendor_booking_fee__' || $1::text`, [y.fee]);
  await q(`SELECT public.booking_fee_reverse_charge($1,'refunded')`, [y.fee]);
  await notOffBilledAgain(y.fee);
  assert.equal(await v<number>(`SELECT count(*)::int AS v FROM public.orders WHERE service_key = 'vendor_booking_fee_returned__' || $1::text`, [y.fee]), 2);
  // Whoever could read the orders reads all three.
  assert.equal(await as(y.owner, () => v<number>(`SELECT count(*)::int AS v FROM public.my_shops_fee_order_ids() x JOIN public.orders o ON o.order_id = x WHERE o.service_key LIKE '%' || $1::text`, [y.fee])), 3);
  // The same two book again before anybody answered: the bill of that booking can be paid too.
  const w = await refunded();
  await q(`UPDATE public.event_vendors SET status = 'deposit_paid', archived_at = NULL WHERE vendor_id = $1`, [w.line]);
  assert.deepEqual([await order(w.fee), (await charge(w.fee)).waits], ['submitted', false]);
  // The desk opens the order once more (`confirmOrderTotal`), beside the old payment: that payment was given back, so it
  // does not stand in the way; a new one does until it is answered.
  const z = await refunded();
  const admin = await person();
  await q(
    `INSERT INTO public.order_refunds (order_id, refund_amount_centavos, reason, refunded_by_admin_id)
     SELECT order_id, 250000, 'The shop asked for it back in writing', $2 FROM public.orders WHERE service_key = 'vendor_booking_fee__' || $1::text`,
    [z.fee, admin],
  );
  await q(`UPDATE public.orders SET status = 'awaiting_payment' WHERE service_key = 'vendor_booking_fee__' || $1::text`, [z.fee]);
  await q(
    `INSERT INTO public.payments (order_id, user_id, amount_php, channel, paid_at, reference_number)
     SELECT order_id, user_id, 2500, 'manual', CURRENT_DATE, 'GC-2' FROM public.orders WHERE service_key = 'vendor_booking_fee__' || $1::text`,
    [z.fee],
  );
  assert.equal((await off(z.fee)).result, 'payment_being_checked');
  await q(`UPDATE public.payments SET status = 'rejected' WHERE reference_number = 'GC-2'`);
  assert.equal((await off(z.fee)).result, 'closed');
});

test('THE GIFT on a bill paid, given back and paid again on a new order reaches the couple once', async () => {
  const b = await booked(await newShop());
  // The size of a gift is the billing's own subject; here it is simply 300 photos on the bill.
  const pay = async () => {
    await settle(b.fee);
    await db.exec(`SET session_replication_role = replica`);
    await q(`UPDATE public.booking_fee_charges SET gift_credits = 300 WHERE charge_id = $1`, [b.fee]);
    await db.exec(`SET session_replication_role = origin`);
  };
  const orderId = () => v<string>(`SELECT order_id AS v FROM public.orders WHERE service_key = 'vendor_booking_fee__' || $1::text`, [b.fee]);
  const grant = async (id: string) => (await v<{ granted: boolean; reason?: string }>(`SELECT public.booking_fee_grant_setnayan_gift($1,$2) AS v`, [b.fee, id]));
  const photos = () => v<number>(`SELECT COALESCE(sum(points),0)::int AS v FROM public.papic_event_point_grants WHERE event_id = $1 AND source = 'comp' AND order_id IS NOT NULL`, [b.event]);
  await ends(b);
  await pay();
  const first = await orderId();
  assert.equal((await grant(first)).granted, true);
  // As the refund does it: the photos of this order go back, then the charge.
  await q(`UPDATE public.orders SET status = 'refunded' WHERE order_id = $1`, [first]);
  await q(`DELETE FROM public.papic_event_point_grants WHERE order_id = $1`, [first]);
  await q(`SELECT public.booking_fee_reverse_charge($1,'refunded')`, [b.fee]);
  await notOffBilledAgain(b.fee);
  assert.equal(await photos(), 0);
  await pay();
  // A late word about the old order brings nothing: it is not this bill's order any more.
  assert.equal((await grant(first)).reason, 'order_not_paid');
  assert.equal((await grant(await orderId())).granted, true);
  assert.equal((await grant(await orderId())).reason, 'already_granted');
  assert.equal(await photos(), 300);
});

test('a gift that was offered and not confirmed goes with the booking; a given one stays the couple’s', async () => {
  for (const given of [false, true]) {
    const b = await booked(await newShop());
    await db.exec(`SET session_replication_role = replica`);
    await q(
      `UPDATE public.event_vendors SET setnayan_gift_locked_at = now(), setnayan_gift_offered_at_lock = true, setnayan_gift_credits_at_lock = 150,
              setnayan_gift_confirmed_at = CASE WHEN $2::boolean THEN now() END WHERE vendor_id = $1`,
      [b.line, given],
    );
    await db.exec(`SET session_replication_role = origin`);
    await ends(b);
    await q(`SELECT * FROM public.booking_end_asks_step()`);
    assert.equal(await v<boolean>(`SELECT setnayan_gift_locked_at IS NOT NULL AS v FROM public.event_vendors WHERE vendor_id = $1`, [b.line]), given);
  }
});

test('ONLY THIS WAY: every other ending closes an unpaid bill at once, as today', async () => {
  const s = await newShop();
  const undo = await booked(s);
  await as(undo.host, () => ask(undo.line)); // an open ask alone changes nothing
  await q(`UPDATE public.event_vendors SET status = 'considering' WHERE vendor_id = $1`, [undo.line]);
  assert.equal((await charge(undo.fee)).status, 'cancelled_unbilled');
  const gone = await booked(s);
  await ends(gone);
  await q(`DELETE FROM public.event_vendor_payments WHERE event_id = $1`, [gone.event]);
  await q(`DELETE FROM public.events WHERE event_id = $1`, [gone.event]);
  assert.equal((await charge(gone.fee)).status, 'cancelled_unbilled', 'a deleted event closes it, as today');
});

test('SETNAYAN ENDS IT: that is not yet the fee’s answer; a side of the booking cannot decide it', async () => {
  const b = await booked(await newShop());
  const admin = await person();
  await q(`UPDATE public.users SET is_internal = TRUE, account_type = 'admin' WHERE user_id = $1`, [admin]).catch(() => {});
  const isAdmin = await as(admin, () => v<boolean>(`SELECT public.is_admin() AS v`));
  assert.equal(isAdmin, true, 'fixture: an admin');
  const a = (await as(b.host, () => ask(b.line))).ask_id!;
  const decide = (why: string) => as(admin, () => v<R>(`SELECT public.booking_end_decide($1,true,$2) AS v`, [a, why]));
  assert.equal((await decide('Both agree')).result, 'still_with_them');
  assert.equal((await as(b.owner, () => answer(a, false, 'We already bought the film'))).result, 'with_setnayan');
  assert.equal((await decide(' ')).result, 'reason_needed');
  await assert.rejects(as(b.owner, () => v(`SELECT public.booking_end_decide($1,true,'x y z') AS v`, [a])), /admin only/);
  assert.equal((await decide('The venue closed')).result, 'ended');
  assert.deepEqual([await askState(a), (await charge(b.fee)).waits], ['ended_by_setnayan', true]);
  await assert.rejects(as(b.owner, () => notOff(b.fee)), /permission denied/);
});
