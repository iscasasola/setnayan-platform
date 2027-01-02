/**
 * 🔁 A FIRST PAYMENT SENT AGAIN IS COUNTED ONCE (24 Dec 2026 · migration a_first_payment_sent_again_is_counted_once).
 *
 * The first payment's refusal stands on the booking, so its dispute has its own ruling. The couple logged the same money
 * again as a separate payment: the ruling must count it once AND leave the booking with its first-payment mark. The old
 * bodies are put back to show the double count, and to compare the Setnayan fee before and after, row by row.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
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
const counted = async (b: Booking): Promise<number> =>
  Number((await one<{ t: string }>(
    `SELECT COALESCE(SUM(amount_php),0) AS t FROM public.event_vendor_payments WHERE vendor_id = $1 AND vendor_confirmed_at IS NOT NULL`,
    [b.id],
  )).t);
type Mark = { marked: boolean; declined: boolean; settled: string | null };
const mark = (b: Booking) =>
  one<Mark>(
    `SELECT deposit_acknowledged_at IS NOT NULL AS marked, deposit_declined_at IS NOT NULL AS declined, deposit_dispute_outcome AS settled
       FROM public.event_vendors WHERE vendor_id = $1`,
    [b.id],
  );

const DIR = join(process.cwd(), '../../supabase/migrations');
const OLD: Array<[file: string, start: string, end: string, sig: string]> = [
  ['20271177105435_', 'CREATE OR REPLACE FUNCTION public.settle_vendor_deposit_dispute(', '$function$;', 'public.settle_vendor_deposit_dispute(uuid,text,text)'],
  ['20271384044129_', 'CREATE OR REPLACE FUNCTION public.booking_fee_due_at', '$$;', 'public.booking_fee_due_at(uuid)'],
  ['20271394152610_', 'CREATE OR REPLACE FUNCTION public.refused_payments_sent_again', '$function$;', 'public.refused_payments_sent_again(uuid[])'],
];
/** Run `f` with the bodies this migration replaced. */
async function withOldBodies<T>(f: () => Promise<T>, only?: string): Promise<T> {
  const now: string[] = [];
  for (const [file, start, end, sig] of OLD) {
    if (only && !sig.includes(only)) continue;
    now.push((await one<{ d: string }>(`SELECT pg_get_functiondef($1::regprocedure) AS d`, [sig])).d);
    const src = readFileSync(join(DIR, readdirSync(DIR).find((x) => x.startsWith(file))!), 'utf8');
    const from = src.indexOf(start);
    assert.ok(from >= 0, `${file} no longer holds ${start}`);
    await db.exec(src.slice(from, src.indexOf(end, src.indexOf('AS $', from) + 14) + end.length));
  }
  try {
    return await f();
  } finally {
    for (const d of now) await db.exec(d);
  }
}

test('sent again and confirmed: counted once, and the booking gets its first-payment mark', async () => {
  for (const seq of [0, null]) {
    const b = await booking();
    const first = await recordFirst(b);
    await refuseFirst(b);
    const second = await log(b, 7000, seq);
    await confirm(b, second);
    assert.deepEqual(await mark(b), { marked: false, declined: true, settled: null });
    const r = await rule(b);
    assert.equal(r.status, 'ok');
    assert.equal(r.later_payment_id, second);
    assert.equal(await counted(b), 7000);
    assert.deepEqual(await mark(b), { marked: true, declined: false, settled: 'payment_stands' });
    assert.deepEqual(await row(second), { is_deposit_record: true, confirmed: true, refused: false, outcome: null });
    assert.deepEqual(await row(first), { is_deposit_record: false, confirmed: false, refused: true, outcome: 'not_received' });
    assert.equal((await rule(b)).status, 'no_dispute');
    const h = await one<{ closed_by: string; replaced_payment_id: string }>(
      `SELECT closed_by, replaced_payment_id FROM public.event_vendor_deposit_refusals WHERE event_vendor_id = $1`, [b.id]);
    assert.deepEqual(h, { closed_by: 'later_payment_counts', replaced_payment_id: first });
    const plan = await db.query<{ state: string; received_php: string }>(`SELECT state, received_php FROM public.plan_settlement($1) ORDER BY seq`, [b.id]);
    assert.deepEqual(plan.rows.map((x) => [x.state, Number(x.received_php)]), [['paid', 7000], ['due', 0]]);
  }
});

test('"it did not arrive" cannot close it without the mark, and nothing moves while the later one waits', async () => {
  const b = await booking();
  const first = await recordFirst(b);
  await refuseFirst(b);
  const second = await log(b, 7000, 0);
  for (const o of ['payment_stands', 'not_received']) {
    assert.equal((await rule(b, o)).status, 'later_waits');
  }
  assert.deepEqual(await mark(b), { marked: false, declined: true, settled: null });
  assert.deepEqual(await row(first), { is_deposit_record: true, confirmed: false, refused: false, outcome: null });
  await confirm(b, second);
  assert.equal((await rule(b, 'not_received')).status, 'use_later');
  assert.deepEqual(await mark(b), { marked: false, declined: true, settled: null });
  assert.equal((await rule(b)).status, 'ok');
  assert.equal(await counted(b), 7000);
});

test('the supplier can still confirm the first payment, before the ruling and after it', async () => {
  const b = await booking();
  const first = await recordFirst(b);
  await refuseFirst(b);
  await confirm(b, await log(b, 7000, 0));
  await confirm(b, first);
  assert.deepEqual(await mark(b), { marked: true, declined: false, settled: null });
  assert.equal(await counted(b), 14000);

  const c = await booking();
  const one1 = await recordFirst(c);
  await refuseFirst(c);
  await confirm(c, await log(c, 7000, 0));
  await rule(c);
  await confirm(c, one1);
  assert.deepEqual(await row(one1), { is_deposit_record: false, confirmed: true, refused: false, outcome: null });
  assert.equal((await mark(c)).marked, true);
  assert.equal(await counted(c), 14000);

  // …and while the later one still waits.
  const d = await booking();
  const f = await recordFirst(d);
  await refuseFirst(d);
  await log(d, 7000, 0);
  await confirm(d, f);
  assert.equal((await mark(d)).marked, true);
});

test('sent again in parts, or as one bigger payment, is caught too', async () => {
  const b = await booking();
  await recordFirst(b);
  await refuseFirst(b);
  await confirm(b, await log(b, 3500, null));
  await confirm(b, await log(b, 3500, null));
  assert.equal((await rule(b)).status, 'ok');
  assert.equal(await counted(b), 7000);
  assert.equal((await mark(b)).marked, true);

  const c = await booking();
  await recordFirst(c);
  await refuseFirst(c);
  await confirm(c, await log(c, 35000, null));
  assert.equal((await rule(c)).status, 'ok');
  assert.equal(await counted(c), 35000);
});

test('nobody sent it again: both rulings are what they were', async () => {
  const b = await booking();
  const first = await recordFirst(b);
  await refuseFirst(b);
  assert.equal((await rule(b)).status, 'ok');
  assert.deepEqual(await row(first), { is_deposit_record: true, confirmed: true, refused: false, outcome: null });
  assert.deepEqual(await mark(b), { marked: true, declined: false, settled: 'payment_stands' });

  const c = await booking();
  await recordFirst(c);
  await refuseFirst(c);
  assert.equal((await rule(c, 'not_received')).status, 'ok');
  assert.deepEqual(await mark(c), { marked: false, declined: true, settled: 'not_received' });

  // Another instalment, even of the same amount, is another payment.
  const d = await booking(7000, 7000);
  await recordFirst(d);
  await refuseFirst(d);
  await confirm(d, await log(d, 7000, 1));
  assert.equal((await rule(d)).status, 'ok');
  assert.equal(await counted(d), 14000);

  // An ordinary refused payment is not "sent again" by a first payment that is itself refused.
  const e = await booking();
  await recordFirst(e);
  const other = await log(e, 7000, null);
  await as(e.supplier, `SELECT public.refuse_vendor_payment($1,'no') AS out`, [other]);
  await refuseFirst(e);
  const sent = await db.query(`SELECT 1 FROM public.refused_payments_sent_again(ARRAY[$1]::uuid[])`, [other]);
  assert.equal(sent.rows.length, 0);
});

test('only a full admin rules, and no session writes the history', async () => {
  const b = await booking();
  await recordFirst(b);
  await refuseFirst(b);
  for (const uid of [b.supplier, b.couple]) {
    await assert.rejects(as(uid, `SELECT public.settle_vendor_deposit_dispute($1,'payment_stands','x') AS out`, [b.id]), /Setnayan-only/);
    await assert.rejects(as(uid, `SELECT count(*) AS out FROM public.event_vendor_deposit_refusals`, []), /permission denied/);
  }
});

// ── the Setnayan fee ──
type Fee = { charges: Array<{ status: string; fee: number; due: string | null }>; orders: number };
/** Days in the past, so the two payments and the ruling fall on different Manila days. Its bill was dated from that day. */
const back = async (p: string, days: number) => {
  await db.query(`UPDATE public.event_vendor_payments SET created_at = date_trunc('day', NOW()) - make_interval(days => $2) WHERE payment_id = $1`, [p, days]);
  await db.query(
    `UPDATE public.booking_fee_charges c SET expires_at = public.booking_fee_due_at(p.vendor_id)
       FROM public.event_vendor_payments p WHERE p.payment_id = $1 AND c.event_vendor_id = p.vendor_id AND c.status = 'pending'`, [p]);
};
async function feeOf(b: Booking): Promise<Fee> {
  const c = await db.query<{ charge_id: string; status: string; fee: string; due: Date | null }>(
    `SELECT charge_id, status, computed_fee_centavos::text AS fee, expires_at AS due FROM public.booking_fee_charges WHERE event_vendor_id = $1 ORDER BY created_at`,
    [b.id],
  );
  const o = await one<{ n: number }>(
    `SELECT count(*)::int AS n FROM public.orders WHERE service_key = ANY (SELECT 'vendor_booking_fee__' || x FROM unnest($1::text[]) x)`,
    [c.rows.map((x) => x.charge_id)],
  );
  return { charges: c.rows.map((x) => ({ status: x.status, fee: Number(x.fee), due: x.due?.toISOString() ?? null })), orders: o.n };
}
/** One whole case. `feeAt`: the fee made at the supplier's yes, or only by the ruling's effects. */
async function feeStory(feeAt: 'yes' | 'ruling', paid: boolean, later: boolean): Promise<Fee[]> {
  const mint = async (b: Booking) => {
    const r = await one<{ r: { charge_id: string } }>(`SELECT public.booking_fee_open_lock_charge($1) AS r`, [b.id]);
    await db.query(`SELECT public.booking_fee_upsert_vendor_order($1)`, [r.r.charge_id]);
    return r.r.charge_id;
  };
  const b = await booking();
  const steps: Fee[] = [];
  let id = feeAt === 'yes' ? await mint(b) : null;
  const first = await recordFirst(b);
  await back(first, 20);
  await refuseFirst(b);
  await db.query(`UPDATE public.event_vendors SET deposit_declined_at = NOW() - INTERVAL '15 days' WHERE vendor_id = $1`, [b.id]);
  if (later) {
    const second = await log(b, 7000, 0);
    await back(second, 10);
    await confirm(b, second);
  }
  if (id && paid) {
    await db.query(`UPDATE public.orders SET status = 'paid' WHERE service_key = 'vendor_booking_fee__' || $1::text`, [id]);
    await db.query(`SELECT public.booking_fee_settle_charge($1,'manual','t')`, [id]);
  }
  steps.push(await feeOf(b));
  assert.equal((await rule(b)).status, 'ok');
  steps.push(await feeOf(b));
  // `runDepositAcknowledgedEffects`: the acknowledged booking makes its fee, or finds it made.
  assert.equal((await mark(b)).marked, true, 'the effects run on the mark');
  id = await mint(b);
  steps.push(await feeOf(b));
  // The supplier confirming the first record afterwards moves nothing either.
  if (!(await row(first)).confirmed) await confirm(b, first);
  await db.query(`SELECT public.booking_fee_restamp_due($1)`, [b.id]);
  steps.push(await feeOf(b));
  return steps;
}

const dayless = (f: Fee) => ({ ...f, charges: f.charges.map(({ due: _due, ...c }) => c) });
/** Whole Manila days from today to each step's due day; null = no date, undefined = no bill yet. */
const days = async (fees: Fee[]) => {
  const today = (await one<{ d: string }>(`SELECT (NOW() AT TIME ZONE 'Asia/Manila')::date::text AS d`)).d;
  return fees.map((f) => (f.charges[0] ? (f.charges[0].due === null ? null : Math.round((Date.parse(f.charges[0].due) - Date.parse(`${today}T04:00:00Z`)) / 86_400_000)) : undefined));
};
/** The due day of a payment `back(…, 10)` logged, from today in Manila. */
const tenDaysAgo = async () =>
  (await one<{ d: number }>(`SELECT ((date_trunc('day', NOW()) - INTERVAL '10 days') AT TIME ZONE 'Asia/Manila')::date + 7 - (NOW() AT TIME ZONE 'Asia/Manila')::date AS d`)).d;
test('THE FEE DOES NOT MOVE · same fee, amount, status and bills as before; its day follows the money that arrived', async () => {
  for (const feeAt of ['yes', 'ruling'] as const) {
    for (const paid of feeAt === 'yes' ? [false, true] : [false]) {
      for (const later of [true, false]) {
        const now = await feeStory(feeAt, paid, later);
        const was = await withOldBodies(() => feeStory(feeAt, paid, later));
        assert.deepEqual(now.map(dayless), was.map(dayless), `fee moved: ${feeAt}/${paid ? 'paid' : 'unpaid'}/${later ? 'sent again' : 'alone'}`);
        // Sent again: the later payment's own day (logged 10 days ago). Alone: none while refused, 7 days from the ruling.
        const day = later ? await tenDaysAgo() : 7;
        const story = feeAt === 'ruling' ? [undefined, undefined, day, day] : paid ? Array(4).fill(later ? day : null) : [later ? day : null, day, day, day];
        assert.deepEqual(await days(now), story, `day: ${feeAt}/${paid}/${later}`);
        const last = now[3]!;
        assert.equal(last.charges.length, 1, 'one fee, never two');
        assert.ok(last.charges[0]!.fee > 0, 'a real fee, or this proves nothing');
        assert.equal(last.orders, 1);
      }
    }
  }
});

test('THE FEE · a ruling that waits for the supplier ends on the same fee; its day is the later payment’s', async () => {
  const story = async (feeAtYes: boolean, waits: boolean) => {
    const mint = async (b: Booking) => {
      const r = await one<{ r: { charge_id: string } }>(`SELECT public.booking_fee_open_lock_charge($1) AS r`, [b.id]);
      await db.query(`SELECT public.booking_fee_upsert_vendor_order($1)`, [r.r.charge_id]);
    };
    const b = await booking();
    if (feeAtYes) await mint(b);
    await back(await recordFirst(b), 20);
    await refuseFirst(b);
    const second = await log(b, 7000, 0);
    assert.equal((await rule(b)).status, waits ? 'later_waits' : 'ok');
    await confirm(b, second);
    if (waits) assert.equal((await rule(b)).status, 'ok');
    assert.equal((await mark(b)).marked, true);
    await mint(b);
    return feeOf(b);
  };
  for (const feeAtYes of [true, false]) {
    const now = await story(feeAtYes, true);
    assert.deepEqual(dayless(now), dayless(await withOldBodies(() => story(feeAtYes, false))));
    assert.deepEqual(await days([now]), [7]);
  }
});

test('…and the ruling itself does not move the day: the first payment, ruled not received, counts for nothing', async () => {
  const now = await feeStory('yes', false, true);
  const day = await tenDaysAgo();
  assert.deepEqual(await days(now), [day, day, day, day]);
});

test('THE PROOF BITES · the old body counts the money twice', async () => {
  await withOldBodies(async () => {
    const b = await booking();
    await recordFirst(b);
    await refuseFirst(b);
    await confirm(b, await log(b, 7000, 0));
    assert.equal((await rule(b)).status, 'ok');
    assert.equal(await counted(b), 14000, 'the old body no longer shows the fault this file is about');
  });
});
