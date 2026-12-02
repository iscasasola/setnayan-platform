/**
 * 🔁 MAKER CARD RENEWALS — migration 20271374582595, executed against the replayed migrations (owner 2026-12-01, final:
 * "A declined renewal gets 3 days' grace with retries on the next two days, then pauses"; DECISION_LOG f22db349).
 *
 *   1 · A renewal paid within 3 days of the term it continues starts at that term's end (the 10th stays the 10th);
 *       paid later, it starts at the payment.
 *   2 · One live renewal order per term; a cancelled one makes room.
 *   3 · Grace opens the maker gate — only on Pro or Ultra, only while `grace_until` is ahead.
 *   4 · A renewal attempt is claimed once per order × attempt; its reference is unique; signed-in users read, never write.
 *
 * SABOTAGE (1 Dec, against the replayed migrations, then reverted):
 *   · the trigger's renewal case dropped                → 1 RED (the term starts at the payment).
 *   · `orders_one_renewal_per_term` dropped             → 2 RED.
 *   · the grace OR dropped from vendor_store_tool_open  → 3 RED.
 */
import { test, before, after } from 'node:test';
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

let seq = 0;
const uniq = () => `renew-${++seq}-${Date.now()}`;
const ref = () => `R${Date.now().toString(36).toUpperCase()}${Math.floor(Math.random() * 1e6)}`;
type Shop = { vpid: string; ownerId: string };

async function newShop(tier = 'pro'): Promise<Shop> {
  const u = await db.query<{ id: string }>(
    `INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`,
    [`${uniq()}@t.local`],
  );
  const ownerId = u.rows[0]!.id;
  const v = await db.query<{ vendor_profile_id: string }>(
    `INSERT INTO public.vendor_profiles
       (user_id, business_name, location_city, services, verification_state, last_verified_at, tier_state, public_visibility)
     VALUES ($1, $2, 'Manila', ARRAY['cakes']::text[], 'verified'::vendor_verification_state, NOW(),
             $3::vendor_tier_state, 'verified'::public.vendor_public_visibility)
     RETURNING vendor_profile_id`,
    [ownerId, `Shop ${uniq()}`, tier],
  );
  return { vpid: v.rows[0]!.vendor_profile_id, ownerId };
}

async function one<T>(sql: string, params: unknown[] = []): Promise<T> {
  return (await db.query<{ v: T }>(sql, params)).rows[0]!.v;
}

/** A paid month, then its end moved to `endsIn` from now. */
async function paidMonth(s: Shop, endsIn: string): Promise<string> {
  const id = await one<string>(
    `INSERT INTO public.orders (event_id, user_id, vendor_profile_id, service_key, description, requested_total_php, status, reference_code)
     VALUES (NULL, $1, $2, 'vendor_tool_cake_tool', 'Cake Maker', 1, 'paid'::order_status, $3) RETURNING order_id AS v`,
    [s.ownerId, s.vpid, ref()],
  );
  await db.query(`UPDATE public.orders SET expires_at = NOW() + $2::interval WHERE order_id = $1`, [id, endsIn]);
  return id;
}

async function renewal(s: Shop, renews: string, status = 'awaiting_payment'): Promise<string> {
  return one<string>(
    `INSERT INTO public.orders (event_id, user_id, vendor_profile_id, service_key, description, requested_total_php, status, reference_code, renews_order_id)
     VALUES (NULL, $1, $2, 'vendor_tool_cake_tool', 'Cake Maker — renewal', 1, $4::order_status, $3, $5) RETURNING order_id AS v`,
    [s.ownerId, s.vpid, ref(), status, renews],
  );
}

async function sub(s: Shop): Promise<string> {
  const card = await one<string>(
    `INSERT INTO public.vendor_payment_cards (vendor_profile_id, maya_customer_id, maya_card_token, state) VALUES ($1, 'cus', $2, 'verified') RETURNING card_id AS v`,
    [s.vpid, `tok-${uniq()}`],
  );
  return one<string>(
    `INSERT INTO public.vendor_maker_subscriptions (vendor_profile_id, tool_sku, period, card_id, agreed_price_php) VALUES ($1, 'vendor_tool_cake_tool', 'month', $2, 1) RETURNING sub_id AS v`,
    [s.vpid, card],
  );
}

test('1 · a renewal paid in grace keeps the date; paid later it starts at the payment', async () => {
  const s = await newShop();
  const prev = await paidMonth(s, '-1 day'); // ended yesterday: a retry on day 2
  const r = await renewal(s, prev);
  await db.query(`UPDATE public.orders SET status = 'paid' WHERE order_id = $1`, [r]);
  const want = await one<string>(`SELECT public.vendor_maker_term_end(expires_at, 1)::text AS v FROM public.orders WHERE order_id = $1`, [prev]);
  const got = await one<string>(`SELECT expires_at::text AS v FROM public.orders WHERE order_id = $1`, [r]);
  assert.equal(new Date(got).getTime(), new Date(want).getTime(), 'starts at the old end');

  const late = await newShop();
  const lprev = await paidMonth(late, '-4 days'); // grace is over
  const lr = await renewal(late, lprev);
  await db.query(`UPDATE public.orders SET status = 'paid' WHERE order_id = $1`, [lr]);
  const lwant = await one<string>(`SELECT public.vendor_maker_term_end(NOW(), 1)::text AS v`);
  const lgot = await one<string>(`SELECT expires_at::text AS v FROM public.orders WHERE order_id = $1`, [lr]);
  assert.ok(Math.abs(new Date(lgot).getTime() - new Date(lwant).getTime()) < 60_000, 'starts at the payment');
});

test('2 · one live renewal order per term', async () => {
  const s = await newShop();
  const prev = await paidMonth(s, '-1 hour');
  const r = await renewal(s, prev);
  await assert.rejects(renewal(s, prev), () => true, 'a second live renewal of the same term');
  await db.query(`UPDATE public.orders SET status = 'cancelled' WHERE order_id = $1`, [r]);
  await renewal(s, prev); // the cancelled one made room
});

test('3 · grace opens the maker — on Pro or Ultra, while ahead', async () => {
  const open = (s: Shop) => one<boolean>(`SELECT public.vendor_store_tool_open($1, 'cake_tool', NULL) AS v`, [s.vpid]);
  const s = await newShop('pro');
  await paidMonth(s, '-1 hour');
  const id = await sub(s);
  assert.equal(await open(s), false, 'ended, no grace: paused');
  await db.query(`UPDATE public.vendor_maker_subscriptions SET grace_until = NOW() + INTERVAL '2 days' WHERE sub_id = $1`, [id]);
  assert.equal(await open(s), true, 'in grace: open');
  await db.query(`UPDATE public.vendor_maker_subscriptions SET grace_until = NOW() - INTERVAL '1 minute' WHERE sub_id = $1`, [id]);
  assert.equal(await open(s), false, 'grace over: paused');
  const plus = await newShop('solo');
  const pid = await sub(plus);
  await db.query(`UPDATE public.vendor_maker_subscriptions SET grace_until = NOW() + INTERVAL '2 days' WHERE sub_id = $1`, [pid]);
  assert.equal(await open(plus), false, 'Plus: never');
});

test('4 · an attempt is claimed once; signed-in users only read', async () => {
  const s = await newShop();
  const prev = await paidMonth(s, '-1 hour');
  const r = await renewal(s, prev);
  const id = await sub(s);
  const claim = (n: number, rrn: string) =>
    db.query(
      `INSERT INTO public.vendor_maker_charges (sub_id, vendor_profile_id, renews_order_id, order_id, attempt_no, rrn, amount_php, started_by)
       VALUES ($1, $2, $3, $4, $5, $6, 1, 'job')`,
      [id, s.vpid, prev, r, n, rrn],
    );
  const rrn = `${uniq()}-R1`.slice(-36);
  await claim(1, rrn);
  await assert.rejects(claim(1, `${uniq()}-R1b`.slice(-36)), () => true, 'the same attempt twice');
  await assert.rejects(claim(2, rrn), () => true, 'the same reference twice');
  await claim(2, `${uniq()}-R2`.slice(-36));
  for (const p of ['INSERT', 'UPDATE', 'DELETE']) {
    assert.equal(await one<boolean>(`SELECT has_table_privilege('authenticated', 'public.vendor_maker_charges', $1) AS v`, [p]), false, p);
  }
  assert.equal(await one<boolean>(`SELECT has_table_privilege('authenticated', 'public.vendor_maker_charges', 'SELECT') AS v`), true);
  assert.equal(await one<boolean>(`SELECT has_table_privilege('anon', 'public.vendor_maker_charges', 'SELECT') AS v`), false);
});
