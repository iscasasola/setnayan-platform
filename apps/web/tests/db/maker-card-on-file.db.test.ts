/**
 * 💳 A MAKER KEPT BY CARD — migration 20271374141552, executed against the replayed migrations (owner 2026-12-01, specs
 * DECISION_LOG 723109bc · f22db349; scope MAKER_FREE_TRIAL_CARD_ON_FILE_SCOPE_2026-12-01.md §2.2–§2.6).
 *
 *   1 · Maya's ids on a saved card are never readable by a signed-in user (column grant); the safe columns are; nobody
 *       but the service role writes a card, a subscription or a notice.
 *   2 · One verified card per shop.
 *   3 · A subscription names the maker's MONTH SKU (a year SKU or a non-maker is refused), once per shop per maker.
 *   4 · A maker price RISE writes one notice effective 30 days later; a fall, a same price and a non-maker write none.
 *   5 · The Vault switch defaults OFF; the Vault key columns exist.
 *
 * SABOTAGE (1 Dec, against the replayed migrations, then reverted):
 *   · the column grant widened to the whole table (GRANT SELECT ON vendor_payment_cards TO authenticated) → 1 RED.
 *   · `vendor_payment_cards_one_verified` dropped                                                          → 2 RED.
 *   · the trigger's `NEW.price_php > OLD.price_php` dropped                                                → 4 RED.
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
const uniq = () => `card-${++seq}-${Date.now()}`;

async function newShop(): Promise<string> {
  const u = await db.query<{ id: string }>(
    `INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`,
    [`${uniq()}@t.local`],
  );
  const v = await db.query<{ vendor_profile_id: string }>(
    `INSERT INTO public.vendor_profiles
       (user_id, business_name, location_city, services, verification_state, last_verified_at, tier_state, public_visibility)
     VALUES ($1, $2, 'Manila', ARRAY['cakes']::text[], 'verified'::vendor_verification_state, NOW(),
             'pro'::vendor_tier_state, 'verified'::public.vendor_public_visibility)
     RETURNING vendor_profile_id`,
    [u.rows[0]!.id, `Shop ${uniq()}`],
  );
  return v.rows[0]!.vendor_profile_id;
}

async function card(shop: string, state = 'verified'): Promise<string> {
  const r = await db.query<{ card_id: string }>(
    `INSERT INTO public.vendor_payment_cards (vendor_profile_id, maya_customer_id, maya_card_token, masked_pan, card_type, state)
     VALUES ($1, 'cus_1', $2, '4242', 'visa', $3) RETURNING card_id`,
    [shop, `tok_${uniq()}`, state],
  );
  return r.rows[0]!.card_id;
}

async function one<T>(sql: string, params: unknown[] = []): Promise<T> {
  return (await db.query<{ v: T }>(sql, params)).rows[0]!.v;
}

async function refused(p: Promise<unknown>, why: string) {
  await assert.rejects(p, () => true, why);
}

test('1 · Maya ids stay server-side; only the service role writes', async () => {
  for (const col of ['maya_customer_id', 'maya_card_token', 'link_rrn']) {
    assert.equal(await one<boolean>(`SELECT has_column_privilege('authenticated', 'public.vendor_payment_cards', $1, 'SELECT') AS v`, [col]), false, `${col} hidden`);
  }
  for (const col of ['masked_pan', 'card_type', 'state']) {
    assert.equal(await one<boolean>(`SELECT has_column_privilege('authenticated', 'public.vendor_payment_cards', $1, 'SELECT') AS v`, [col]), true, `${col} readable`);
  }
  for (const t of ['vendor_payment_cards', 'vendor_maker_subscriptions', 'vendor_maker_price_notices']) {
    for (const p of ['INSERT', 'UPDATE', 'DELETE']) {
      assert.equal(await one<boolean>(`SELECT has_table_privilege('authenticated', $1, $2) AS v`, [`public.${t}`, p]), false, `${t} ${p}`);
    }
    assert.equal(await one<boolean>(`SELECT has_table_privilege('anon', $1, 'SELECT') AS v`, [`public.${t}`]), false, `${t} anon`);
    assert.equal(await one<boolean>(`SELECT relrowsecurity AS v FROM pg_class WHERE oid = $1::regclass`, [`public.${t}`]), true, `${t} RLS on`);
  }
});

test('2 · one verified card per shop', async () => {
  const shop = await newShop();
  await card(shop);
  await refused(card(shop), 'a second verified card');
  await card(shop, 'removed'); // a removed one beside it: fine
  await card(await newShop()); // another shop: fine
});

test('3 · a subscription is the maker month SKU, once per shop per maker', async () => {
  const shop = await newShop();
  const c = await card(shop);
  const sub = (sku: string, period = 'month') =>
    db.query(
      `INSERT INTO public.vendor_maker_subscriptions (vendor_profile_id, tool_sku, period, card_id, agreed_price_php) VALUES ($1, $2, $3, $4, 1)`,
      [shop, sku, period, c],
    );
  await sub('vendor_tool_cake_tool', 'year');
  await refused(sub('vendor_tool_cake_tool'), 'the same maker twice');
  await refused(sub('vendor_tool_attire_tool_year'), 'a year SKU');
  await refused(sub('vendor_tool_song_bank'), 'not a maker');
  await sub('vendor_tool_attire_tool');
});

test('4 · a maker price rise gives 30 days notice; nothing else does', async () => {
  const sku = 'vendor_tool_cake_tool';
  const count = () => one<number>(`SELECT count(*)::int AS v FROM public.vendor_maker_price_notices WHERE sku_code = $1`, [sku]);
  const price = await one<string>(`SELECT price_php::text AS v FROM public.vendor_billing_catalog WHERE sku_code = $1`, [sku]);
  assert.ok(price !== null && Number(price) > 0, 'the cake maker has a catalog price in the replay');
  const before = await count();
  await db.query(`UPDATE public.vendor_billing_catalog SET price_php = price_php WHERE sku_code = $1`, [sku]);
  await db.query(`UPDATE public.vendor_billing_catalog SET price_php = price_php - 1 WHERE sku_code = $1`, [sku]);
  assert.equal(await count(), before, 'same price and a fall: no notice');
  await db.query(`UPDATE public.vendor_billing_catalog SET price_php = price_php + 2 WHERE sku_code = $1`, [sku]);
  assert.equal(await count(), before + 1, 'a rise: one notice');
  const days = await one<number>(
    `SELECT EXTRACT(DAY FROM (effective_at - noticed_at))::int AS v FROM public.vendor_maker_price_notices WHERE sku_code = $1 ORDER BY noticed_at DESC LIMIT 1`,
    [sku],
  );
  assert.equal(days, 30);
  const other = await one<number>(`SELECT count(*)::int AS v FROM public.vendor_maker_price_notices WHERE sku_code = 'vendor_tool_song_bank'`);
  await db.query(`UPDATE public.vendor_billing_catalog SET price_php = price_php + 1 WHERE sku_code = 'vendor_tool_song_bank'`);
  assert.equal(await one<number>(`SELECT count(*)::int AS v FROM public.vendor_maker_price_notices WHERE sku_code = 'vendor_tool_song_bank'`), other, 'not a maker: none');
  // Put the catalog back (other tests read it).
  await db.query(`UPDATE public.vendor_billing_catalog SET price_php = $2::numeric WHERE sku_code = $1`, [sku, price]);
});

test('5 · the Vault switch defaults off; its key columns exist', async () => {
  assert.equal(await one<boolean>(`SELECT maya_vault_enabled AS v FROM public.platform_settings WHERE id = 1`), false);
  const cols = await db.query<{ column_name: string }>(
    `SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'platform_integration_secrets' AND column_name LIKE 'maya_vault_%'`,
  );
  assert.deepEqual(cols.rows.map((r) => r.column_name).sort(), ['maya_vault_public_key_enc', 'maya_vault_secret_key_enc']);
});
