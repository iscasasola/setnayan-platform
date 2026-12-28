/**
 * Payment dates come with the chosen day (migration payment_dates_come_with_the_chosen_day). A plan made while only a
 * month is known keeps the rule and no date; the date is filled once, when the day is chosen.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb } from './replay-migrations';
import { knownEventDay } from '../../lib/event-date-words';
import { acceptedQuoteTerms, withAgreedDueDates, type AcceptedQuoteRow, type AgreedPlanDates } from '../../lib/accepted-quote-terms';
import { computePlanInstances, computeStepper, type PaymentScheduleItemRow } from '../../lib/vendor-service-payment-schedules';
import { priceSummaryOf } from '../../lib/price-summary';

let db: PGlite;
let n = 0;
before(async () => { db = (await createReplayedDb()).db; });
after(async () => { await db?.close(); });

const one = async <T>(sql: string, args: unknown[] = []): Promise<T> => (await db.query<T>(sql, args)).rows[0]!;
const user = async () =>
  (await one<{ id: string }>(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, '{"account_type":"customer"}') RETURNING id`, [`pay-day-${++n}@test.local`])).id;
const shift = async (days: number) => (await one<{ d: string }>(`SELECT ((now() AT TIME ZONE 'Asia/Manila')::date + $1::int)::text AS d`, [days])).d;

type Inst = Record<string, unknown> & { seq: number; due_date: string | null };
const row = (seq: number, extra: Record<string, unknown> = {}): Inst =>
  ({ seq, label: `Payment ${seq}`, amount_php: 1000, due_date: null, amount_kind: 'fixed', percent_bps: null, ...extra });
const before30 = (seq: number) => row(seq, { due_anchor: 'before_event', due_offset_days: 30 });

async function monthEvent(date = '2030-07-01'): Promise<{ event: string; host: string }> {
  const host = await user();
  const event = (await one<{ id: string }>(
    `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision) VALUES ('A celebration','birthday',$1,'month') RETURNING event_id AS id`, [date])).id;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1,$2,'couple')`, [event, host]);
  return { event, host };
}
async function booking(event: string, plan: Inst[]): Promise<string> {
  const id = (await one<{ id: string }>(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, total_cost_php) VALUES ($1,'catering',$2,'contracted',5000) RETURNING vendor_id AS id`, [event, `Sample ${++n}`])).id;
  await db.query(
    `INSERT INTO public.event_vendor_payment_plan (event_id, event_vendor_id, instances_json) VALUES ($1,$2,$3::jsonb)
     ON CONFLICT (event_id, event_vendor_id) DO UPDATE SET instances_json = EXCLUDED.instances_json`, [event, id, JSON.stringify(plan)]);
  return id;
}
const choose = (event: string, date: string, precision = 'day') =>
  db.query(`UPDATE public.events SET event_date=$2, event_date_precision=$3 WHERE event_id=$1`, [event, date, precision]);
const dates = async (id: string) =>
  (await one<{ i: Inst[] }>(`SELECT instances_json AS i FROM public.event_vendor_payment_plan WHERE event_vendor_id=$1`, [id])).i.map((i) => i.due_date);

test('chosen from a month: only the empty payment with a rule gets a date', async () => {
  const { event } = await monthEvent();
  const id = await booking(event, [
    row(0, { due_date: '2030-01-02' }), before30(1), row(2),
    row(3, { due_date: '2030-05-05', due_anchor: 'before_event', due_offset_days: 30 }),
    row(4, { authored: { due_anchor: 'before_event', due_offset_days: '7', value: '1000' } }),
    row(5, { authored: { due_anchor: 'on_lock', due_offset_days: '7' } }),
  ]);
  await choose(event, '2030-07-18');
  assert.deepEqual(await dates(id), ['2030-01-02', '2030-06-18', null, '2030-05-05', '2030-07-11', null]);
});

test('the 1st of the month chosen: only the precision changes, and the dates come', async () => {
  const { event } = await monthEvent();
  const id = await booking(event, [before30(1)]);
  await choose(event, '2030-07-01');
  assert.deepEqual(await dates(id), ['2030-06-01']);
});

test('filled once: a later move, or back to a month and chosen again, changes nothing', async () => {
  const { event } = await monthEvent();
  const id = await booking(event, [before30(1)]);
  await choose(event, '2030-07-18');
  await choose(event, '2030-09-20');
  assert.deepEqual(await dates(id), ['2030-06-18']);
  await choose(event, '2030-10-01', 'month');
  assert.deepEqual(await dates(id), ['2030-06-18']);
  await choose(event, '2030-10-12');
  assert.deepEqual(await dates(id), ['2030-06-18']);
});

test('another month is still a month: nothing is filled', async () => {
  const { event } = await monthEvent();
  const id = await booking(event, [before30(1)]);
  await choose(event, '2030-08-01', 'month');
  assert.deepEqual(await dates(id), [null]);
});

test('already past: an open payment is due today in Manila, a paid one keeps its true date', async () => {
  const day = await shift(10);
  const { event } = await monthEvent(`${day.slice(0, 7)}-01`);
  const id = await booking(event, [before30(1), before30(2)]);
  await db.query(
    `INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php, method, schedule_instance_seq, vendor_confirmed_at) VALUES ($1,$2,1000,'cash',1,NOW())`, [event, id]);
  const paid = await db.query<{ seq: number }>(`SELECT seq FROM public.plan_settlement($1) WHERE state='paid'`, [id]);
  assert.deepEqual(paid.rows.map((r) => r.seq), [1], 'the first one is paid');
  await choose(event, day);
  assert.deepEqual(await dates(id), [await shift(-20), await shift(0)]);
});

// The quote's card and pay sheet (`withAgreedDueDates`, what `readBookedMoney` hands every screen) beside the plan's own rows.
const quoteBesidePlan = async (event: string, id: string) => {
  const ev = await one<{ d: string; p: string }>(`SELECT event_date::text AS d, event_date_precision AS p FROM public.events WHERE event_id=$1`, [event]);
  const plan = (await one<{ i: Inst[] }>(`SELECT instances_json AS i FROM public.event_vendor_payment_plan WHERE event_vendor_id=$1`, [id])).i;
  const installments = [
    { seq: 0, label: 'First payment', due: 'on_lock', offset_days: 0, is_downpayment: true },
    { seq: 1, label: 'Final balance', due: 'before_event', offset_days: 30, is_downpayment: false },
  ].map((r) => ({ ...r, kind: 'fixed', value: 1000, amount_centavos: 100_000, is_auto_balance: false }));
  const quote = { status: 'accepted', public_id: 'q', title: 'Food', total_centavos: 200_000, line_items: [], payment_schedule: { version: 1, total_centavos: 200_000, installments } };
  const terms = withAgreedDueDates(acceptedQuoteTerms([quote as unknown as AcceptedQuoteRow], knownEventDay(ev.d, ev.p))!, plan as unknown as AgreedPlanDates);
  const rows = priceSummaryOf(computeStepper(plan as never, []), 'couple', { today: '2030-01-03' });
  return {
    quote: terms.schedule.map((r) => [r.dueOnISO, r.dueText]), quoteWaits: terms.datesWait,
    plan: rows.rows.map((r) => [r.dueDate, r.badge.text]), planWaits: rows.datesWait,
  };
};
const frozenWithAMonth = () =>
  computePlanInstances({
    scheduleRows: [['First payment', 'on_lock', 0], ['Final balance', 'before_event', 30]].map(([label, due_anchor, due_offset_days], seq) =>
      ({ seq, label, amount_kind: 'percent', percent_bps: 5000, amount_centavos: null, due_anchor, due_offset_days }) as unknown as PaymentScheduleItemRow),
    totalCostPhp: 2000, lockDateIso: '2030-01-02', eventDateIso: null,
  }) as unknown as Inst[];

test('the quote and the plan say the same: the rule with a month, one day once it is chosen, and that day after a move', async () => {
  const { event } = await monthEvent();
  const id = await booking(event, frozenWithAMonth());
  const month = await quoteBesidePlan(event, id);
  assert.deepEqual(month.quote[1], [null, '30 days before the event'], 'never a day counted from the 1st');
  assert.deepEqual(month.plan[1], [null, '30 days before the event']);
  assert.ok(month.quoteWaits);
  assert.equal(month.quoteWaits, month.planWaits);

  await choose(event, '2030-07-18');
  const day = await quoteBesidePlan(event, id);
  assert.deepEqual([day.quote[1]![0], day.plan[1]![0]], ['2030-06-18', '2030-06-18']);
  assert.deepEqual([day.quoteWaits, day.planWaits], [null, null]);

  for (const [date, precision] of [['2030-09-20', 'day'], ['2030-10-01', 'month']] as const) {
    await choose(event, date, precision);
    const later = await quoteBesidePlan(event, id);
    assert.deepEqual([later.quote[1]![0], later.plan[1]![0]], ['2030-06-18', '2030-06-18'], `${date} ${precision}: the agreed day stays`);
    assert.deepEqual([later.quoteWaits, later.planWaits], [null, null], 'and nothing says it still waits');
  }
  for (const seen of [month, day]) {
    assert.deepEqual(seen.quote[0], [null, 'on booking']);
    assert.equal(seen.plan[0]![0], '2030-01-02', 'the first payment keeps its day');
  }
});

test('a cancelled booking is left alone', async () => {
  const { event } = await monthEvent();
  const gone = await booking(event, [before30(1)]);
  const open = await booking(event, [before30(1)]);
  await db.query(`UPDATE public.event_vendors SET status='considering' WHERE vendor_id=$1`, [gone]);
  await choose(event, '2030-07-18');
  assert.deepEqual([await dates(gone), await dates(open)], [[null], ['2030-06-18']]);
});

test('two plans on one event; one that cannot be filled holds up neither the other nor the day', async () => {
  const { event } = await monthEvent();
  const a = await booking(event, [before30(1)]);
  const broken = await booking(event, [row(1, { due_anchor: 'before_event', due_offset_days: 'soon' })]);
  const b = await booking(event, [before30(1), before30(2)]);
  await choose(event, '2030-07-18');
  assert.deepEqual(await one(`SELECT event_date::text AS d, event_date_precision AS p FROM public.events WHERE event_id=$1`, [event]), { d: '2030-07-18', p: 'day' });
  assert.deepEqual([await dates(a), await dates(b), await dates(broken)], [['2030-06-18'], ['2030-06-18', '2030-06-18'], [null]]);
  // Put right, the same call fills it later; asked again, nothing is left to do.
  await db.query(`UPDATE public.event_vendor_payment_plan SET instances_json=$2::jsonb WHERE event_vendor_id=$1`, [broken, JSON.stringify([before30(1)])]);
  const fill = async () => (await one<{ n: number }>(`SELECT count(*)::int AS n FROM public.fill_payment_dates_from_the_day($1)`, [event])).n;
  assert.equal(await fill(), 1);
  assert.deepEqual(await dates(broken), ['2030-06-18']);
  assert.equal(await fill(), 0);
});

test('the date\'s one chat line ends with the booking\'s own payment dates; another shop reads the plain line', async () => {
  const { event, host } = await monthEvent();
  const shops: string[] = [];
  const by = (seq: number, days: number) => row(seq, { due_anchor: 'before_event', due_offset_days: days });
  for (const plan of [[before30(1), by(2, 7), row(3)], null, [by(1, 60), by(2, 30), by(3, 7)], [before30(1), before30(2)]]) {
    const owner = await user();
    const shop = (await one<{ id: string }>(
      `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
       VALUES ($1,$2,'Manila',ARRAY['catering']::text[],'verified',NOW(),'verified') RETURNING vendor_profile_id AS id`, [owner, `Sample Shop ${n}`])).id;
    await db.query(`INSERT INTO public.chat_threads (event_id, vendor_profile_id, created_by_user_id, inquiry_status, inquiry_source) VALUES ($1,$2,$3,'accepted','explore')`, [event, shop, host]);
    if (plan) {
      const id = await booking(event, plan);
      await db.query(`UPDATE public.event_vendors SET marketplace_vendor_id=$2 WHERE vendor_id=$1`, [id, shop]);
    }
    shops.push(shop);
  }
  const lines = async (shop: string) =>
    (await db.query<{ body: string }>(`SELECT body FROM public.chat_messages WHERE event_id=$1 AND vendor_profile_id=$2 AND sender_role='system' AND body LIKE 'Event date%' ORDER BY created_at, message_id`, [event, shop])).rows.map((l) => l.body);
  await choose(event, '2030-07-18');
  assert.deepEqual(await lines(shops[0]!), ['Event date changed · July 2030 → Jul 18, 2030 · Payments due Jun 18, 2030 and Jul 11, 2030']);
  assert.deepEqual(await lines(shops[1]!), ['Event date changed · July 2030 → Jul 18, 2030']);
  assert.deepEqual(await lines(shops[2]!), ['Event date changed · July 2030 → Jul 18, 2030 · The payment dates are set']);
  assert.deepEqual(await lines(shops[3]!), ['Event date changed · July 2030 → Jul 18, 2030 · Payment due Jun 18, 2030'], 'two payments on one day: one date');
  await choose(event, '2030-07-20');
  assert.equal((await lines(shops[0]!)).filter((l) => l === 'Event date changed · Jul 18, 2030 → Jul 20, 2030').length, 1, 'a later move is the plain line');
});

/** The shop's Booked QR, scanned by the host. */
async function claim(event: string, host: string, codeDate: string | null): Promise<string> {
  const owner = await user();
  const shop = (await one<{ id: string }>(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1,$2,'Manila',ARRAY['catering']::text[],'verified',NOW(),'verified') RETURNING vendor_profile_id AS id`, [owner, `Sample Kitchen ${n}`])).id;
  const token = (await one<{ token: string }>(
    `INSERT INTO public.vendor_locked_qr_tokens (vendor_profile_id, created_by_user_id, category, total_php, event_date, schedule_json)
     VALUES ($1,$2,'catering',2000,$3,'[{"seq":1,"label":"Down","amount_kind":"fixed","amount_value":1000,"due_anchor":"on_lock","due_offset_days":0},{"seq":2,"label":"Balance","amount_kind":"fixed","amount_value":1000,"due_anchor":"before_event","due_offset_days":14}]') RETURNING token`,
    [shop, owner, codeDate])).token;
  await db.query(`SELECT set_config('request.jwt.claims', $1, false), set_config('request.jwt.claim.sub', $2, false)`, [JSON.stringify({ sub: host, role: 'authenticated' }), host]);
  const said = await one<{ r: { status: string } }>(`SELECT public.vendor_claim_locked_qr($1, $2) AS r`, [token, event]);
  await db.query(`SELECT set_config('request.jwt.claims', '', false), set_config('request.jwt.claim.sub', '', false)`);
  assert.ok(!['taken', 'invalid', 'error', 'date_full', 'forbidden'].includes(said.r.status), JSON.stringify(said.r));
  return (await one<{ id: string }>(`SELECT vendor_id AS id FROM public.event_vendors WHERE event_id=$1 AND marketplace_vendor_id=$2`, [event, shop])).id;
}

test('a Booked QR with a date chooses the day, and the dates of the plans already waiting come with it', async () => {
  const { event, host } = await monthEvent();
  const waiting = await booking(event, [before30(1)]);
  const id = await claim(event, host, '2030-07-18');
  assert.equal((await dates(id))[1], '2030-07-04');
  assert.deepEqual(await dates(waiting), ['2030-06-18']);
});

test('a Booked QR without a date on a month keeps the rule, and is filled when the day is chosen', async () => {
  const { event, host } = await monthEvent();
  const id = await claim(event, host, null);
  const first = await dates(id);
  assert.ok(first[0], 'the payment due at booking has its date');
  assert.equal(first[1], null);
  await choose(event, '2030-07-18');
  assert.deepEqual(await dates(id), [first[0], '2030-07-04']);
});

test('all paid early, then the price rises: the new balance waits for the day by the last payment\'s rule', async () => {
  const deposit = row(1, { label: 'Deposit', due_date: '2026-01-05' });
  for (const last of [
    before30(2),
    row(2, { authored: { label: 'Payment 2', amount_kind: 'fixed', value: '1000', due_anchor: 'before_event', due_offset_days: '30' } }),
  ]) {
    const { event } = await monthEvent();
    const id = await booking(event, [deposit, last]);
    const next = (await one<{ i: Inst[] }>(`SELECT public.plan_replot_instances($1::jsonb, ARRAY[1,2], 2500) AS i`, [JSON.stringify([deposit, last])])).i;
    assert.equal(next.length, 3);
    assert.deepEqual([next[2]!.amount_php, next[2]!.due_date], [500, null]);
    await db.query(`UPDATE public.event_vendor_payment_plan SET instances_json=$2::jsonb WHERE event_vendor_id=$1`, [id, JSON.stringify(next)]);
    await choose(event, '2030-07-18');
    assert.deepEqual(await dates(id), ['2026-01-05', '2030-06-18', '2030-06-18']);
  }
});

test('nobody but the server may ask for the dates to be filled', async () => {
  const may = async (role: string) =>
    (await one<{ y: boolean }>(`SELECT has_function_privilege($1,'public.fill_payment_dates_from_the_day(uuid)','EXECUTE') AS y`, [role])).y;
  assert.deepEqual([await may('anon'), await may('authenticated'), await may('service_role')], [false, false, true]);
});
