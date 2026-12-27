/**
 * 📸 THE PHOTOBOOTH TOOL BRINGS ITS PAPIC CREDITS (owner 27 Dec 2026: "Yes, include 1,000").
 *
 *   1 · a paid month puts 1,000 in the shop wallet, a paid year twelve of them
 *   2 · once per order, however often its status is written
 *   3 · a free trial, a ₱0 order, an unpaid order and another maker bring none
 *   4 · a refund takes back exactly what the order brought, once
 *   5 · the number is the price row's: changed there, the next order brings the new one
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createReplayedDb, type ReplayResult } from './replay-migrations';

let db: ReplayResult['db'];
before(async () => {
  db = (await createReplayedDb()).db;
});
after(async () => {
  await db?.close();
});

let seq = 0;
async function newShop() {
  const n = ++seq;
  const u = await db.query<{ id: string }>(
    `INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`,
    [`booth-${n}@t.local`],
  );
  const v = await db.query<{ id: string }>(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, tier_state)
     VALUES ($1, $2, 'Manila', ARRAY['photo_booth']::text[], 'pro'::vendor_tier_state) RETURNING vendor_profile_id AS id`,
    [u.rows[0]!.id, `Booth ${n}`],
  );
  return { user: u.rows[0]!.id, shop: v.rows[0]!.id };
}
async function order(s: { user: string; shop: string }, sku: string, status = 'paid', total = 999, trial = false) {
  const r = await db.query<{ id: string }>(
    `INSERT INTO public.orders (event_id, user_id, vendor_profile_id, service_key, description, requested_total_php, confirmed_total_php, status, reference_code, trial)
     VALUES (NULL, $1, $2, $3, 'Photobooth', $4, $4, $5::order_status, $6, $7) RETURNING order_id AS id`,
    [s.user, s.shop, sku, total, status, `BOOTH${++seq}`, trial],
  );
  return r.rows[0]!.id;
}
const set = (id: string, status: string) => db.query(`UPDATE public.orders SET status = $2::order_status WHERE order_id = $1`, [id, status]);
const balance = async (s: { shop: string }) =>
  (await db.query<{ v: number }>(`SELECT COALESCE(SUM(delta), 0)::int AS v FROM public.shop_papic_wallet_entries WHERE vendor_profile_id = $1`, [s.shop])).rows[0]!.v;

test('1 · a paid month brings 1,000; a paid year twelve of them', async () => {
  const a = await newShop();
  await order(a, 'vendor_tool_booth_tool');
  assert.equal(await balance(a), 1000);
  await order(a, 'vendor_tool_booth_tool');
  assert.equal(await balance(a), 2000, 'the next paid month adds to what is left');
  const b = await newShop();
  await order(b, 'vendor_tool_booth_tool_year', 'paid', 9990);
  assert.equal(await balance(b), 12000);
});

test('2 · once per order', async () => {
  const s = await newShop();
  const id = await order(s, 'vendor_tool_booth_tool', 'submitted');
  assert.equal(await balance(s), 0, 'nothing before it is paid');
  await set(id, 'paid');
  await set(id, 'fulfilled');
  await set(id, 'paid');
  assert.equal(await balance(s), 1000);
});

test('3 · a trial, a ₱0 order and another maker bring none', async () => {
  const s = await newShop();
  await order(s, 'vendor_tool_booth_tool', 'paid', 0, true);
  await order(s, 'vendor_tool_booth_tool', 'paid', 0);
  await order(s, 'vendor_tool_cake_tool');
  assert.equal(await balance(s), 0);
});

test('4 · a refund takes back exactly what the order brought, once', async () => {
  const s = await newShop();
  const id = await order(s, 'vendor_tool_booth_tool');
  await db.query(`UPDATE public.vendor_billing_catalog SET included_papic_credits = 400 WHERE sku_code = 'vendor_tool_booth_tool'`);
  try {
    await set(id, 'refunded');
    await set(id, 'cancelled');
    assert.equal(await balance(s), 0);
    const later = await newShop();
    await order(later, 'vendor_tool_booth_tool');
    assert.equal(await balance(later), 400, '5 · the price row’s number is the number');
  } finally {
    await db.query(`UPDATE public.vendor_billing_catalog SET included_papic_credits = 1000 WHERE sku_code = 'vendor_tool_booth_tool'`);
  }
  const never = await newShop();
  await set(await order(never, 'vendor_tool_booth_tool', 'submitted'), 'cancelled');
  assert.equal(await balance(never), 0, 'an order never paid has nothing to take back');
});
