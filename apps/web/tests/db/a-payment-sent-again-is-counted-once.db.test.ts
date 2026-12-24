/**
 * 🔁 A PAYMENT SENT AGAIN IS COUNTED ONCE (walk, 24 Dec 2026 · migration 20271394152610).
 *
 * Refused, sent again as a new row, confirmed: "The payment stands" on the first one used to confirm both. Asserted by
 * behaviour on the replayed schema, and the old body is put back once to show the double count it made.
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

const user = async (): Promise<string> =>
  (await db.query<{ id: string }>(
    `INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`,
    [`again-${++n}@test.local`],
  )).rows[0]!.id;

before(async () => {
  db = (await createReplayedDb()).db;
  admin = await user();
  await db.query(
    `INSERT INTO public.users (user_id, email, account_type) VALUES ($1,'again-admin@test.local','admin')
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
/** A booking of two instalments: 0 = `first`, 1 = `last`. */
async function booking(first = 7000, last = 28000): Promise<Booking> {
  const supplier = await user();
  const couple = await user();
  const shop = (await db.query<{ id: string }>(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1,'Test Studio','Manila',ARRAY['photography']::text[],'verified',NOW(),'verified') RETURNING vendor_profile_id AS id`,
    [supplier],
  )).rows[0]!.id;
  const event = (await db.query<{ id: string }>(
    `INSERT INTO public.events (display_name, event_type, event_date) VALUES ('A celebration','birthday','2030-05-15') RETURNING event_id AS id`,
  )).rows[0]!.id;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1,$2,'couple')`, [event, couple]);
  const id = (await db.query<{ id: string }>(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id, total_cost_php)
     VALUES ($1,'photographer','Test Studio','contracted',$2,$3) RETURNING vendor_id AS id`,
    [event, shop, first + last],
  )).rows[0]!.id;
  await db.query(
    `INSERT INTO public.event_vendor_payment_plan (event_id, event_vendor_id, instances_json) VALUES ($1,$2,$3::jsonb)`,
    [event, id, JSON.stringify([{ seq: 0, label: 'First', amount_php: first }, { seq: 1, label: 'Final', amount_php: last }])],
  );
  return { event, id, supplier, couple };
}
const log = (b: Booking, amount: number, seq: number | null) =>
  as<string>(
    b.couple,
    `INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php, schedule_instance_seq) VALUES ($1,$2,$3,$4) RETURNING payment_id AS out`,
    [b.event, b.id, amount, seq],
  );
const refuse = (b: Booking, p: string) => as(b.supplier, `SELECT public.refuse_vendor_payment($1,'never came') AS out`, [p]);
const confirm = (b: Booking, p: string) => as(b.supplier, `SELECT public.confirm_vendor_payment($1) IS NULL AS out`, [p]);
type Env = { status: string; outcome?: string; again?: { payment_id: string; confirmed: boolean; amount_php: number } };
const settle = (p: string, outcome = 'payment_stands') =>
  as<Env>(admin, `SELECT public.settle_vendor_payment_dispute($1,$2,'checked the bank') AS out`, [p, outcome]);
const counted = async (b: Booking): Promise<number> =>
  Number((await db.query<{ t: string }>(
    `SELECT COALESCE(SUM(amount_php),0) AS t FROM public.event_vendor_payments WHERE vendor_id = $1 AND vendor_confirmed_at IS NOT NULL`,
    [b.id],
  )).rows[0]!.t);

test('refused, sent again and confirmed: the first cannot stand too, and "it did not arrive" closes it', async () => {
  const b = await booking();
  const first = await log(b, 7000, 0);
  await refuse(b, first);
  const second = await log(b, 7000, 0);
  await confirm(b, second);
  const r = await settle(first);
  assert.equal(r.status, 'paid_again');
  assert.equal(r.again?.payment_id, second);
  assert.equal(r.again?.confirmed, true);
  assert.equal(await counted(b), 7000);
  assert.equal((await settle(first, 'not_received')).status, 'ok');
  assert.equal(await counted(b), 7000);
});

test('the same when the payments name no instalment, and while the second still waits', async () => {
  const b = await booking();
  const first = await log(b, 7000, null);
  await refuse(b, first);
  const second = await log(b, 7000, null);
  const r = await settle(first);
  assert.deepEqual([r.status, r.again?.confirmed], ['paid_again', false]);
  await confirm(b, second);
  assert.equal((await settle(first)).status, 'paid_again');
  assert.equal(await counted(b), 7000);
});

test('sent again in another amount for the same instalment: blocked once the instalment cannot hold both', async () => {
  const b = await booking();
  const first = await log(b, 7000, 0);
  await refuse(b, first);
  await confirm(b, await log(b, 5000, 0));
  assert.equal((await settle(first)).status, 'paid_again');
  assert.equal(await counted(b), 5000);
});

test('two refused copies: only one can stand', async () => {
  const b = await booking();
  const first = await log(b, 7000, null);
  await refuse(b, first);
  const second = await log(b, 7000, null);
  await refuse(b, second);
  assert.equal((await settle(first)).status, 'ok');
  assert.equal((await settle(second)).status, 'paid_again');
  assert.equal(await counted(b), 7000);
});

test('a refused payment nobody sent again still stands', async () => {
  const b = await booking();
  const alone = await log(b, 7000, 0);
  await refuse(b, alone);
  assert.equal((await settle(alone)).status, 'ok');
  assert.equal(await counted(b), 7000);

  // Another instalment of the same amount is another payment.
  const c = await booking(7000, 7000);
  const one = await log(c, 7000, 0);
  await refuse(c, one);
  await confirm(c, await log(c, 7000, 1));
  assert.equal((await settle(one)).status, 'ok');
  assert.equal(await counted(c), 14000);

  // Two parts of one instalment that fit in it.
  const d = await booking(7000, 28000);
  const part = await log(d, 3000, 0);
  await refuse(d, part);
  await confirm(d, await log(d, 4000, 0));
  assert.equal((await settle(part)).status, 'ok');
  assert.equal(await counted(d), 7000);
});

test('both really arrived: the supplier says so, and only they', async () => {
  const b = await booking();
  const first = await log(b, 7000, 0);
  await refuse(b, first);
  await confirm(b, await log(b, 7000, 0));
  await confirm(b, first);
  assert.equal(await counted(b), 14000);
});

test('who may settle is unchanged, and no session reads the helper', async () => {
  const b = await booking();
  const first = await log(b, 7000, 0);
  await refuse(b, first);
  const member = await user();
  await db.query(`UPDATE public.users SET is_team_member = TRUE WHERE user_id = $1`, [member]);
  for (const uid of [member, b.supplier, b.couple]) {
    await assert.rejects(as(uid, `SELECT public.settle_vendor_payment_dispute($1,'payment_stands','x') AS out`, [first]), /Setnayan-only/);
    await assert.rejects(as(uid, `SELECT count(*) AS out FROM public.refused_payments_sent_again(ARRAY[$1]::uuid[])`, [first]), /permission denied/);
  }
});

test('THE PROOF BITES · the old body counts the money twice', async () => {
  const dir = join(process.cwd(), '../../supabase/migrations');
  const src = readFileSync(join(dir, readdirSync(dir).find((f) => f.startsWith('20271222394035_'))!), 'utf8');
  const from = src.indexOf('CREATE OR REPLACE FUNCTION public.settle_vendor_payment_dispute(');
  const now = (await db.query<{ d: string }>(`SELECT pg_get_functiondef('public.settle_vendor_payment_dispute(uuid,text,text)'::regprocedure) AS d`)).rows[0]!.d;
  await db.exec(src.slice(from, src.indexOf('$function$;', from) + 11));
  try {
    const b = await booking();
    const first = await log(b, 7000, 0);
    await refuse(b, first);
    await confirm(b, await log(b, 7000, 0));
    assert.equal((await settle(first)).status, 'ok');
    assert.equal(await counted(b), 14000, 'the old body no longer shows the fault this file is about');
  } finally {
    await db.exec(now);
  }
});
