/**
 * 🆓 THE MAKER'S FREE WEEK — migration 20271373791668, executed against the replayed migrations (owner 2026-12-01, specs
 * DECISION_LOG 4f25fbd1 · af68afbf · 723109bc; drawing prototypes/maker_free_trial_card_on_file_2026-12-01).
 *
 *   1 · A trial is a ₱0 paid order of the maker's MONTH SKU; it ends at 00:00 Manila on day 8 and opens the maker gate.
 *   2 · Once per maker per shop: a second trial of the same maker is refused (another maker, another shop: allowed).
 *   3 · A trial is only a free maker month: a priced trial, a year-SKU trial and a non-maker trial are refused.
 *   4 · A trial is never reminded as a renewal; a paid maker month still is.
 *   5 · The trial's emails: day 4 → 'trial-3d', the last day → 'trial-last', each once (the log); none once the shop
 *       pays or has a payment in review; the function is not granted to signed-in users.
 *
 * SABOTAGE (1 Dec, against the replayed migrations, then reverted):
 *   · the trigger's trial case dropped (a trial gets a calendar month)       → 1 RED.
 *   · `orders_one_trial_per_maker` dropped                                   → 2 RED.
 *   · `AND NOT o.trial` dropped from subscriptions_due_for_renewal_reminder  → 4 RED.
 *   · the trial trigger's COALESCE dropped (NULL months = a non-maker SKU passes) → 3 RED (found by this test on 1 Dec).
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
const uniq = () => `trial-${++seq}-${Date.now()}`;
const ref = () => `T${Date.now().toString(36).toUpperCase()}${Math.floor(Math.random() * 1e6)}`;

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

/** The server's trial mint (compOrderRowFor + trial): ₱0, already paid, the month SKU. */
async function trial(shop: Shop, sku = 'vendor_tool_cake_tool', total = 0): Promise<{ id: string; expires: string | null }> {
  const r = await db.query<{ order_id: string; expires_at: string | null }>(
    `INSERT INTO public.orders (event_id, user_id, vendor_profile_id, service_key, description, requested_total_php, confirmed_total_php, status, reference_code, trial)
     VALUES (NULL, $1, $2, $3, 'Cake Maker — free trial', $4, $4, 'paid'::order_status, $5, TRUE)
     RETURNING order_id, expires_at::text`,
    [shop.ownerId, shop.vpid, sku, total, ref()],
  );
  return { id: r.rows[0]!.order_id, expires: r.rows[0]!.expires_at };
}

async function paid(shop: Shop, sku = 'vendor_tool_cake_tool', status = 'paid'): Promise<string> {
  const r = await db.query<{ order_id: string }>(
    `INSERT INTO public.orders (event_id, user_id, vendor_profile_id, service_key, description, requested_total_php, status, reference_code)
     VALUES (NULL, $1, $2, $3, 'Cake Maker', 1, $4::order_status, $5) RETURNING order_id`,
    [shop.ownerId, shop.vpid, sku, status, ref()],
  );
  return r.rows[0]!.order_id;
}

async function refused(p: Promise<unknown>, why: string, code?: string) {
  await assert.rejects(p, (e: unknown) => (code ? (e as { code?: string }).code === code : true), why);
}

async function one<T>(sql: string, params: unknown[] = []): Promise<T> {
  return (await db.query<{ v: T }>(sql, params)).rows[0]!.v;
}

/** Move a trial's end so "now" falls on a given day of it (day 1 … day 7, or after). */
async function endIn(orderId: string, interval: string) {
  await db.query(`UPDATE public.orders SET expires_at = NOW() + $2::interval WHERE order_id = $1`, [orderId, interval]);
}

async function dueFor(kind: string): Promise<string[]> {
  return (await db.query<{ order_id: string }>(`SELECT order_id FROM public.maker_trials_due_for_email($1)`, [kind])).rows.map((r) => r.order_id);
}

test('1 · a trial is a ₱0 paid maker month that ends at 00:00 Manila on day 8 and opens the maker', async () => {
  const s = await newShop('pro');
  const t = await trial(s);
  const want = await one<string>(`SELECT ((((NOW() AT TIME ZONE 'Asia/Manila')::date + 7)::timestamp) AT TIME ZONE 'Asia/Manila')::text AS v`);
  assert.equal(new Date(t.expires!).getTime(), new Date(want).getTime(), 'ends at 00:00 Manila on day 8');
  const manilaTime = await one<string>(`SELECT to_char(expires_at AT TIME ZONE 'Asia/Manila', 'HH24:MI') AS v FROM public.orders WHERE order_id = $1`, [t.id]);
  assert.equal(manilaTime, '00:00');
  assert.equal(await one<boolean>(`SELECT public.vendor_store_tool_open($1, 'cake_tool', NULL) AS v`, [s.vpid]), true, 'the trial opens the maker');
  // Plus does not open a maker, trial or not.
  const plus = await newShop('solo');
  await trial(plus);
  assert.equal(await one<boolean>(`SELECT public.vendor_store_tool_open($1, 'cake_tool', NULL) AS v`, [plus.vpid]), false);
  // Its end shuts it with no write.
  await endIn(t.id, '-1 minute');
  assert.equal(await one<boolean>(`SELECT public.vendor_store_tool_open($1, 'cake_tool', NULL) AS v`, [s.vpid]), false, 'paused once it ends');
});

test('2 · once per maker per shop', async () => {
  const s = await newShop('pro');
  const t = await trial(s);
  await endIn(t.id, '-1 day');
  await refused(trial(s), 'a second cake trial, even after the first ended', '23505');
  await trial(s, 'vendor_tool_attire_tool'); // another maker: allowed
  await trial(await newShop('pro')); // another shop: allowed
});

test('3 · a trial is only a free maker month', async () => {
  const s = await newShop('pro');
  await refused(trial(s, 'vendor_tool_cake_tool', 1), 'a priced trial');
  await refused(trial(s, 'vendor_tool_cake_tool_year'), 'a year trial');
  await refused(trial(s, 'vendor_tool_song_bank'), 'a non-maker trial');
});

test('4 · a trial is never reminded as a renewal; a paid month still is', async () => {
  const s = await newShop('pro');
  const t = await trial(s);
  const p = await paid(await newShop('pro'));
  // Both end inside the 7-day reminder window: only the paid month is a renewal.
  await endIn(p, '3 days');
  await endIn(t.id, '3 days');
  const due = (await db.query<{ order_id: string }>(`SELECT order_id FROM public.subscriptions_due_for_renewal_reminder(7)`)).rows.map((r) => r.order_id);
  assert.ok(!due.includes(t.id), 'the trial is not a renewal');
  assert.ok(due.includes(p), 'a paid maker month is');
});

test('5 · the trial emails: day 4 and the last day, once each, none once kept', async () => {
  const s = await newShop('pro');
  const t = await trial(s);
  assert.deepEqual((await dueFor('trial-3d')).filter((x) => x === t.id), [], 'day 1: nothing yet');
  await endIn(t.id, '3 days 12 hours'); // day 4
  assert.ok((await dueFor('trial-3d')).includes(t.id), 'day 4 → trial-3d');
  assert.ok(!(await dueFor('trial-last')).includes(t.id));
  await db.query(`INSERT INTO public.renewal_reminder_log (order_id, reminder_window) VALUES ($1, 'trial-3d')`, [t.id]);
  assert.ok(!(await dueFor('trial-3d')).includes(t.id), 'sent once');
  await endIn(t.id, '6 hours'); // the last day
  assert.ok((await dueFor('trial-last')).includes(t.id), 'the last day → trial-last');
  assert.deepEqual(await dueFor('trial-ended'), [], 'no other kind');

  // Kept: a payment in review stops the "how to keep it" note.
  const k = await newShop('pro');
  const kt = await trial(k);
  await endIn(kt.id, '6 hours');
  await paid(k, 'vendor_tool_cake_tool_year', 'submitted');
  assert.ok(!(await dueFor('trial-last')).includes(kt.id), 'a payment in review → no note');

  const grants = await one<boolean>(`SELECT has_function_privilege('authenticated', 'public.maker_trials_due_for_email(text)', 'EXECUTE') AS v`);
  assert.equal(grants, false, 'not for signed-in users');
});
