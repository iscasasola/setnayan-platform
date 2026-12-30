/**
 * THE PAYDAY FUNCTIONS PAY A PLAN DOWN BY THE MONEY · migration 20271394938812 (walk, 24 Dec 2026).
 *
 * A shop confirmed ₱7,000 on a booking made from an accepted quote. The payment named no instalment, and
 * `vendor_payday_installments` and `clear_vendor_payment_plan` matched by that name alone: "₱0 received", and a plan paid
 * in full that could not be marked cleared. PR 9301 folded the payments in the app; here the database does the same.
 *
 *   1 · THE TWINS. `settle_plan_installments` (SQL) and `settleInstallments` (the app) give the same answer on the same
 *       cases, the walk's own and 400 made-up ones.
 *   2 · THE TIMELINE, as the supplier: which instalments read as received, and the same totals through the app's reader.
 *   3 · THE CLEAR GATE opens when the money covers the plan, and not before.
 *
 *   4 · THE PROOF BITES. The two old bodies, put back, fail the walk's own case.
 *
 * Run: npx tsx --test tests/db/payday-pays-the-plan-down-by-the-money.db.test.ts
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';
import { canClearPlan, computeStepper, settleInstallments, type PlanInstance } from '../../lib/vendor-service-payment-schedules';
import { planPaymentOf, type PlanPaymentRow } from '../../lib/plan-payments';
import { paydayRowsSettled } from '../../lib/vendor-payday-read';
import { buildPaydayTimeline, type PaydayInstallmentRow } from '../../lib/vendor-cashflow';

let replay: ReplayResult;
let db: PGlite;
const MIGRATION_FILE = '20271394938812_payday_pays_the_plan_down_by_the_money.sql';
const DEPOSIT_NOTE = 'Deposit (date held · awaiting vendor confirmation)';

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
});
after(async () => {
  await db?.close();
});

type Inst = { seq: number; label: string; amount_php: number | null; due_date: string | null };
type Pay = { amount: number; seq?: number | null; confirmed?: boolean; refused?: boolean };
const inst = (seq: number, amount: number | null, due: string | null = null): Inst => ({ seq, label: `P${seq}`, amount_php: amount, due_date: due });
const PLAN = [inst(0, 7000, '2026-12-25'), inst(1, 28000, '2028-10-31')];

const CASES: Array<[string, Inst[], Pay[]]> = [
  ['the walk: one confirmed payment, no name', PLAN, [{ amount: 7000 }]],
  ['logged, not confirmed', PLAN, [{ amount: 7000, confirmed: false }]],
  ['refused', PLAN, [{ amount: 7000, confirmed: false, refused: true }]],
  ['refused, then sent again and confirmed', PLAN, [{ amount: 7000, confirmed: false, refused: true, seq: 0 }, { amount: 7000, seq: 0 }]],
  ['part of the balance', PLAN, [{ amount: 7000 }, { amount: 5000 }]],
  ['part confirmed, the rest logged', PLAN, [{ amount: 7000 }, { amount: 5000 }, { amount: 23000, confirmed: false }]],
  ['one payment for the whole plan', PLAN, [{ amount: 35000 }]],
  ['more than the price', PLAN, [{ amount: 50000 }]],
  ['each payment names its instalment', PLAN, [{ amount: 7000, seq: 0 }, { amount: 28000, seq: 1 }]],
  ['a named one is only part of it', PLAN, [{ amount: 1, seq: 0 }]],
  ['the second is paid first', [inst(0, 10000), inst(1, 10000), inst(2, 10000)], [{ amount: 10000, seq: 1 }]],
  ['a named one carries on', [inst(0, 10000), inst(1, 10000), inst(2, 10000)], [{ amount: 15000, seq: 0 }, { amount: 5000 }]],
  ['a name the plan does not have', PLAN, [{ amount: 7000, seq: 9 }]],
  ['an instalment with no amount yet', [inst(0, null), inst(1, 10000)], [{ amount: 50000 }]],
  ['the same, named', [inst(0, null), inst(1, 10000)], [{ amount: 50000, seq: 0 }]],
  ['dates that disagree with the order', [inst(0, 7000, '2027-11-15'), inst(1, 28000, '2027-11-02')], [{ amount: 7000 }]],
  ['centavos', [inst(0, 33.33), inst(1, 33.33), inst(2, 33.34)], [{ amount: 66.66 }, { amount: 33.33, confirmed: false }]],
  ['no payments', PLAN, []],
  ['no plan', [], [{ amount: 7000 }]],
];

/** 400 more, the same every run. */
function madeUp(): typeof CASES {
  let x = 7;
  const rnd = (n: number) => (x = (x * 1103515245 + 12345) % 2147483648) % n;
  return Array.from({ length: 400 }, (_, k) => {
    const plan = Array.from({ length: 1 + rnd(4) }, (_i, i) => inst(i, rnd(12) === 0 ? null : rnd(15) === 0 ? 0 : (1 + rnd(40)) * 250.25));
    const pays = Array.from({ length: rnd(6) }, () => ({
      amount: (1 + rnd(40)) * 250.25,
      seq: rnd(2) ? null : rnd(5),
      confirmed: rnd(3) > 0,
      refused: rnd(4) === 0,
    })).map((p) => ({ ...p, refused: p.refused && !p.confirmed }));
    return [`made up ${k}`, plan, pays];
  });
}

const rowOf = (p: Pay): PlanPaymentRow => ({
  schedule_instance_seq: p.seq ?? null,
  amount_php: p.amount,
  is_deposit_record: false,
  vendor_confirmed_at: p.confirmed === false ? null : 'x',
  payment_refused_at: p.refused ? 'x' : null,
});
const appSays = (plan: Inst[], pays: Pay[]) =>
  [...settleInstallments(plan, pays.map((p) => planPaymentOf(rowOf(p), null)))]
    .map(([seq, s]) => ({ seq, state: s.state, received: s.receivedPhp, pending: s.pendingPhp }))
    .sort((a, b) => a.seq - b.seq);

test('the migration applied on top of the full corpus (not skipped)', () => {
  assert.ok(!replay.skipped.some((s) => s.file === MIGRATION_FILE), JSON.stringify(replay.skipped));
});

test('1 · the database and the app give the same answer, case for case', async () => {
  const all = [...CASES, ...madeUp()];
  for (const [name, plan, pays] of all) {
    const r = await db.query<{ seq: number; state: string; received: string; pending: string }>(
      `SELECT seq, state, received_php::text AS received, pending_php::text AS pending
         FROM public.settle_plan_installments($1::jsonb, $2::jsonb) ORDER BY seq`,
      [JSON.stringify(plan), JSON.stringify(pays.map((p) => ({ seq: p.seq ?? null, amount: p.amount, confirmed: p.confirmed !== false, refused: !!p.refused })))],
    );
    const sql = r.rows.map((x) => ({ seq: x.seq, state: x.state, received: Number(x.received), pending: Number(x.pending) }));
    assert.deepEqual(sql, appSays(plan, pays), `${name}: ${JSON.stringify({ plan, pays })}`);
  }
});

let n = 0;
async function newUser(): Promise<string> {
  const r = await db.query<{ id: string }>(
    `INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`,
    [`payday-money-${++n}@test.local`],
  );
  return r.rows[0]!.id;
}
type Booking = { eventId: string; id: string; supplier: string; couple: string };
async function booking(plan: Inst[]): Promise<Booking> {
  const supplier = await newUser();
  const couple = await newUser();
  const shop = await db.query<{ id: string }>(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1, $2, 'Manila', ARRAY['band_dj']::text[], 'verified', NOW(), 'verified') RETURNING vendor_profile_id AS id`,
    [supplier, `Money Test Band ${n}`],
  );
  const e = await db.query<{ id: string }>(
    `INSERT INTO public.events (display_name, event_type, event_date) VALUES ('Sample Event', 'birthday', DATE '2028-11-01') RETURNING event_id AS id`,
  );
  const eventId = e.rows[0]!.id;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1,$2,'couple')`, [eventId, couple]);
  const ev = await db.query<{ id: string }>(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id, total_cost_php)
     VALUES ($1,'band_dj','Money Test Band','contracted',$2,35000) RETURNING vendor_id AS id`,
    [eventId, shop.rows[0]!.id],
  );
  await db.query(`INSERT INTO public.event_vendor_payment_plan (event_id, event_vendor_id, instances_json) VALUES ($1,$2,$3::jsonb)`, [
    eventId,
    ev.rows[0]!.id,
    JSON.stringify(plan),
  ]);
  return { eventId, id: ev.rows[0]!.id, supplier, couple };
}
async function pay(b: Booking, p: Pay): Promise<void> {
  await db.query(
    `INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php, schedule_instance_seq, vendor_confirmed_at, payment_refused_at)
     VALUES ($1,$2,$3,$4, ${p.confirmed === false ? 'NULL' : 'now()'}, ${p.refused ? 'now()' : 'NULL'})`,
    [b.eventId, b.id, p.amount, p.seq ?? null],
  );
}
async function as<T>(uid: string, fn: () => Promise<T>): Promise<{ value?: T; error?: string }> {
  await setAuthUid(db, uid);
  await db.exec('BEGIN');
  try {
    await db.exec('SET LOCAL ROLE authenticated');
    const value = await fn();
    await db.exec('COMMIT');
    return { value };
  } catch (e) {
    await db.exec('ROLLBACK');
    return { error: (e as Error).message };
  } finally {
    await setAuthUid(db, null);
  }
}
async function timeline(b: Booking): Promise<PaydayInstallmentRow[]> {
  const r = await as(b.supplier, async () =>
    (
      await db.query<PaydayInstallmentRow>(
        `SELECT event_vendor_id, event_id, event_name, event_date::text AS event_date, seq, label, amount_php::float8 AS amount_php,
                due_date::text AS due_date, confirmed
           FROM public.vendor_payday_installments() WHERE event_vendor_id = $1 ORDER BY seq`,
        [b.id],
      )
    ).rows,
  );
  assert.equal(r.error, undefined);
  return r.value!;
}
async function ledgerOf(b: Booking) {
  const r = await db.query<PlanPaymentRow & { vendor_id: string }>(
    `SELECT vendor_id, schedule_instance_seq, amount_php, is_deposit_record, vendor_confirmed_at::text, payment_refused_at::text
       FROM public.event_vendor_payments WHERE vendor_id = $1`,
    [b.id],
  );
  const d = await db.query<{ at: string | null }>(`SELECT deposit_declined_at::text AS at FROM public.event_vendors WHERE vendor_id = $1`, [b.id]);
  return { rows: r.rows, declinedAt: d.rows[0]!.at };
}
const clear = (b: Booking, uid = b.supplier) => as(uid, () => db.query(`SELECT public.clear_vendor_payment_plan($1)`, [b.id]));

test('2 · the timeline reads a payment that names no instalment, as the app does', async () => {
  for (const [name, plan, pays] of CASES.filter(([, p]) => p.length > 0)) {
    const b = await booking(plan);
    for (const p of pays) await pay(b, p);
    const rows = await timeline(b);
    const want = appSays(plan, pays);
    assert.deepEqual(rows.map((r) => [r.seq, r.confirmed]), want.map((w) => [w.seq, w.state === 'paid']), name);
    // The app's own pass on top of it (every screen runs it) finds nothing to disagree with.
    const { rows: ledger, declinedAt } = await ledgerOf(b);
    const settled = paydayRowsSettled(rows, { planned: new Set([b.id]), payments: ledger, declinedAt: new Map([[b.id, declinedAt]]) });
    const received = want.reduce((s, w) => s + w.received, 0);
    if (plan.every((i) => i.amount_php !== null)) {
      assert.equal(buildPaydayTimeline(settled, '2026-12-24').totals.confirmedPhp, received, name);
    }
    for (const r of rows.filter((x) => x.confirmed)) assert.ok(settled.some((s) => s.seq === r.seq && s.confirmed), name);
  }
});

test('2 · THE WALK: ₱7,000 of ₱35,000 confirmed reads ₱7,000 received straight from the database', async () => {
  const b = await booking(PLAN);
  await pay(b, { amount: 7000 });
  const totals = buildPaydayTimeline(await timeline(b), '2026-12-24').totals;
  assert.equal(totals.confirmedPhp, 7000);
  assert.equal(totals.expectedPhp, 35000);
});

test("2 · a first payment refused on the booking pays nothing", async () => {
  const b = await booking(PLAN);
  await db.query(`UPDATE public.event_vendors SET deposit_recorded_at = now() WHERE vendor_id = $1`, [b.id]);
  await db.query(
    `INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php, notes) VALUES ($1,$2,7000,$3)`,
    [b.eventId, b.id, DEPOSIT_NOTE],
  );
  const state = async () =>
    (await db.query<{ state: string }>(`SELECT state FROM public.plan_settlement($1) WHERE seq = 0`, [b.id])).rows[0]!.state;
  assert.equal(await state(), 'pending');
  const refused = await as(b.supplier, () => db.query(`SELECT public.reject_vendor_deposit($1, 'No')`, [b.id]));
  assert.equal(refused.error, undefined);
  assert.equal(await state(), 'due');
  assert.equal((await timeline(b))[0]!.confirmed, false);
});

test('3 · the clear gate opens exactly when the app offers the button', async () => {
  for (const [name, plan, pays] of CASES.filter(([, p]) => p.length > 0)) {
    const b = await booking(plan);
    for (const p of pays) await pay(b, p);
    const { rows: ledger } = await ledgerOf(b);
    const offered = canClearPlan(computeStepper(plan as unknown as PlanInstance[], ledger.map((p) => planPaymentOf(p, null))));
    const r = await clear(b);
    if (offered) assert.equal(r.error, undefined, name);
    else assert.match(r.error ?? 'cleared', /still need a confirmed payment/, name);
    const at = await db.query<{ cleared: boolean }>(`SELECT cleared_at IS NOT NULL AS cleared FROM public.event_vendor_payment_plan WHERE event_vendor_id = $1`, [b.id]);
    assert.equal(at.rows[0]!.cleared, offered, name);
  }
});

test('3 · nobody but the shop clears it, and no session may ask for another booking’s settlement', async () => {
  const b = await booking(PLAN);
  await pay(b, { amount: 35000 });
  assert.match((await clear(b, b.couple)).error ?? '', /not_your_booking/);
  for (const uid of [b.couple, b.supplier]) {
    assert.match((await as(uid, () => db.query(`SELECT * FROM public.plan_settlement($1)`, [b.id]))).error ?? '', /permission denied/);
  }
  assert.deepEqual(await timelineOfStranger(b), []);
});
async function timelineOfStranger(b: Booking): Promise<PaydayInstallmentRow[]> {
  return timeline({ ...b, supplier: await newUser() });
}

test('4 · THE PROOF BITES: with the old bodies the walk reads ₱0 received, and a plan paid in full cannot be cleared', async () => {
  const dir = join(process.cwd(), '../../supabase/migrations');
  const LIST = 'public.vendor_payday_installments(uuid)';
  const old: Array<[string, string, string]> = [
    ['20271233896417_', 'vendor_payday_installments', LIST],
    ['20270202160007_', 'clear_vendor_payment_plan', 'public.clear_vendor_payment_plan(uuid)'],
  ];
  const now: string[] = [];
  for (const [file, name, sig] of old) {
    now.push((await db.query<{ d: string }>(`SELECT pg_get_functiondef($1::regprocedure) AS d`, [sig])).rows[0]!.d);
    const src = readFileSync(join(dir, readdirSync(dir).find((f) => f.startsWith(file))!), 'utf8');
    // The old list had no shop to name: beside the new one a call without a shop would have two meanings.
    if (sig === LIST) await db.exec(`DROP FUNCTION ${LIST}`);
    const from = src.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`);
    assert.ok(from >= 0, `${file} no longer holds ${name}`);
    const tag = /AS\s+(\$\w*\$)/.exec(src.slice(from))![1]!;
    const body = src.indexOf(tag, from) + tag.length;
    await db.exec(src.slice(from, src.indexOf(';', src.indexOf(tag, body)) + 1));
  }
  try {
    const walk = await booking(PLAN);
    await pay(walk, { amount: 7000 });
    assert.equal(buildPaydayTimeline(await timeline(walk), '2026-12-24').totals.confirmedPhp, 0, 'the old timeline no longer shows the fault');
    const full = await booking(PLAN);
    await pay(full, { amount: 35000 });
    assert.ok((await clear(full)).error, 'the old clear gate no longer shows the fault');
  } finally {
    await db.exec('DROP FUNCTION IF EXISTS public.vendor_payday_installments()');
    for (const d of now) await db.exec(d);
  }
  const again = await booking(PLAN);
  await pay(again, { amount: 35000 });
  assert.equal((await clear(again)).error, undefined, 'the new bodies are back');
});
