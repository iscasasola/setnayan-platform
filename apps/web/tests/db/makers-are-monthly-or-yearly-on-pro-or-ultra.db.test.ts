/**
 * 💳 THE MAKERS ARE MONTHLY OR YEARLY, ON PRO OR ULTRA — migration 20271372611358, executed against the replayed
 * migrations (owner 2026-12-01, specs DECISION_LOG e3d4af51).
 *
 *   1 · Plus refused, Pro and Ultra allowed, Verified refused — a paid maker month on each plan.
 *   2 · The period lapse: a paid month opens until its end, then shuts with no write; a submitted order is not stamped,
 *       and its approval stamps the term.
 *   3 · The calendar month (the supplier plans' `vendor_plan_term_end`): 31 Jan → 28/29 Feb; a year = 12 months.
 *   4 · A renewal paid while a term runs starts at that term's end; one paid after the end starts now.
 *   5 · The other paid widgets are untouched (Song bank: one-time, opens on Plus); the catalog holds the month and year
 *       rows (Shoe inactive); the new functions are not granted to signed-in users.
 *
 * SABOTAGE (1 Dec, against the replayed migrations, then reverted):
 *   · `vendor_maker_plan_open` widened to 'solo'                     → 1 RED (Plus opens a maker).
 *   · `AND o.expires_at > NOW()` dropped from the maker arm          → 2 RED (a lapsed month still opens).
 *   · the trigger's running-term lookup dropped                      → 4 RED (a renewal eats the paid days).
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
const uniq = () => `makers-${++seq}-${Date.now()}`;

async function newShop(tier: string, tierExpires: string | null = null): Promise<{ vpid: string; ownerId: string }> {
  const u = await db.query<{ id: string }>(
    `INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`,
    [`${uniq()}@t.local`],
  );
  const ownerId = u.rows[0]!.id;
  const v = await db.query<{ vendor_profile_id: string }>(
    `INSERT INTO public.vendor_profiles
       (user_id, business_name, location_city, services, verification_state, last_verified_at, tier_state, tier_expires_at, public_visibility)
     VALUES ($1, $2, 'Manila', ARRAY['cakes']::text[], 'verified'::vendor_verification_state, NOW(),
             $3::vendor_tier_state, $4, 'verified'::public.vendor_public_visibility)
     RETURNING vendor_profile_id`,
    [ownerId, `Shop ${uniq()}`, tier, tierExpires],
  );
  return { vpid: v.rows[0]!.vendor_profile_id, ownerId };
}

async function order(shop: { vpid: string; ownerId: string }, sku: string, status = 'paid'): Promise<{ id: string; expires: string | null }> {
  const r = await db.query<{ order_id: string; expires_at: string | null }>(
    `INSERT INTO public.orders (event_id, user_id, vendor_profile_id, service_key, description, requested_total_php, status, reference_code)
     VALUES (NULL, $1, $2, $3, 'Maker', 1, $4::order_status, $5)
     RETURNING order_id, expires_at::text`,
    [shop.ownerId, shop.vpid, sku, status, `M${Date.now().toString(36).toUpperCase()}${Math.floor(Math.random() * 1e6)}`],
  );
  return { id: r.rows[0]!.order_id, expires: r.rows[0]!.expires_at };
}

async function open(vpid: string, tool: string): Promise<boolean> {
  return (await db.query<{ ok: boolean }>(`SELECT public.vendor_store_tool_open($1, $2, NULL) AS ok`, [vpid, tool])).rows[0]!.ok;
}

/** Two timestamps within a few seconds (each query here is its own transaction, so NOW() moves between them). */
function near(a: string | null, b: string, why: string) {
  assert.ok(a, why);
  assert.ok(Math.abs(new Date(a!).getTime() - new Date(b).getTime()) < 5_000, `${why}: ${a} vs ${b}`);
}

async function one<T>(sql: string, params: unknown[] = []): Promise<T> {
  return (await db.query<{ v: T }>(sql, params)).rows[0]!.v;
}

test('1 · Plus refused, Pro and Ultra allowed, Verified refused — a paid maker month on each plan', async () => {
  for (const [tier, want] of [['solo', false], ['pro', true], ['enterprise', true], ['verified', false]] as const) {
    const s = await newShop(tier);
    await order(s, 'vendor_tool_cake_tool');
    await order(s, 'vendor_tool_attire_tool_year');
    assert.equal(await open(s.vpid, 'cake_tool'), want, `${tier}: Cake Maker month`);
    assert.equal(await open(s.vpid, 'attire_tool'), want, `${tier}: Attire Maker year`);
    assert.equal(await one<boolean>(`SELECT public.vendor_maker_plan_open($1) AS v`, [s.vpid]), want, `${tier}: the plan half`);
  }
  const lapsedPro = await newShop('pro', new Date(Date.now() - 60_000).toISOString());
  await order(lapsedPro, 'vendor_tool_cake_tool');
  assert.equal(await open(lapsedPro.vpid, 'cake_tool'), false, 'a lapsed Pro plan shuts the maker');
  const noTerm = await newShop('pro');
  assert.equal(await open(noTerm.vpid, 'cake_tool'), false, 'Pro alone opens no maker');
});

test('2 · the period lapse — open until the paid term ends, then shut with no write; approval stamps the term', async () => {
  const s = await newShop('pro');
  const pending = await order(s, 'vendor_tool_cake_tool', 'submitted');
  assert.equal(pending.expires, null, 'an order in review has no term yet');
  assert.equal(await open(s.vpid, 'cake_tool'), false, 'in review: shut');
  await db.query(`UPDATE public.orders SET status = 'paid'::order_status WHERE order_id = $1`, [pending.id]);
  const stamped = await one<string | null>(`SELECT expires_at::text AS v FROM public.orders WHERE order_id = $1`, [pending.id]);
  assert.ok(stamped, 'approval stamps the term end');
  const expected = await one<string>(`SELECT public.vendor_maker_term_end(NOW(), 1)::text AS v`);
  near(stamped, expected, 'one calendar month from the approval');
  assert.equal(await open(s.vpid, 'cake_tool'), true, 'paid: open');

  await db.query(`UPDATE public.orders SET expires_at = NOW() - INTERVAL '1 second' WHERE order_id = $1`, [pending.id]);
  assert.equal(await open(s.vpid, 'cake_tool'), false, 'the month ended: shut (no auto-renew)');
  await db.query(`UPDATE public.orders SET status = 'paid'::order_status, admin_notes = 'touched' WHERE order_id = $1`, [pending.id]);
  assert.ok(
    new Date(await one<string>(`SELECT expires_at::text AS v FROM public.orders WHERE order_id = $1`, [pending.id])).getTime() < Date.now(),
    'a paid order is never re-stamped',
  );
});

test('3 · the calendar month on the Manila calendar — the plans’ rule; a year is 12 of those months', async () => {
  const at = (iso: string, months: number) => one<string>(`SELECT to_char(public.vendor_maker_term_end($1::timestamptz, $2) AT TIME ZONE 'Asia/Manila', 'YYYY-MM-DD HH24:MI') AS v`, [iso, months]);
  assert.equal(await at('2027-01-31 10:00+08', 1), '2027-02-28 10:00', '31 Jan → 28 Feb (clamped)');
  assert.equal(await at('2028-01-31 10:00+08', 1), '2028-02-29 10:00', 'a leap year → 29 Feb');
  assert.equal(await at('2027-01-31 10:00+08', 2), '2027-03-31 10:00', 'the anchor day comes back in March');
  assert.equal(await at('2026-12-01 09:30+08', 1), '2027-01-01 09:30');
  assert.equal(await at('2026-12-01 09:30+08', 12), '2027-12-01 09:30', 'a year = 12 calendar months');
  assert.equal(await at('2026-12-31 23:30+08', 1), '2027-01-31 23:30', 'the Manila day, not the UTC one');
});

test('4 · a renewal paid while a term runs starts at its end; one paid after the end starts now', async () => {
  const s = await newShop('enterprise');
  const first = await order(s, 'vendor_tool_cake_tool');
  const second = await order(s, 'vendor_tool_cake_tool_year');
  const want = await one<string>(`SELECT public.vendor_maker_term_end($1::timestamptz, 12)::text AS v`, [first.expires]);
  assert.equal(second.expires, want, 'the year starts where the paid month ends — no paid day is lost');

  const t = await newShop('pro');
  const old = await order(t, 'vendor_tool_attire_tool');
  await db.query(`UPDATE public.orders SET expires_at = NOW() - INTERVAL '3 days' WHERE order_id = $1`, [old.id]);
  const back = await order(t, 'vendor_tool_attire_tool');
  const now = await one<string>(`SELECT public.vendor_maker_term_end(NOW(), 1)::text AS v`);
  near(back.expires, now, 'after the end, a renewal starts at the payment (no back-dating)');
  const other = await order(t, 'vendor_tool_cake_tool');
  near(other.expires, now, 'another maker’s term never moves this one');
});

test('5 · other paid widgets untouched; the catalog rows; nothing granted to signed-in users', async () => {
  const plus = await newShop('solo');
  const song = await order(plus, 'vendor_tool_song_bank');
  assert.equal(song.expires, null, 'a one-time widget gets no term');
  assert.equal(await open(plus.vpid, 'song_bank'), true, 'the Song bank still opens on Plus');

  const rows = (
    await db.query<{ sku_code: string; is_active: boolean; price_php: string }>(
      `SELECT sku_code, is_active, price_php::text FROM public.vendor_billing_catalog WHERE sku_code LIKE 'vendor_tool_%_tool%' ORDER BY sku_code`,
    )
  ).rows;
  const active = Object.fromEntries(rows.map((r) => [r.sku_code, r.is_active]));
  for (const sku of ['vendor_tool_cake_tool', 'vendor_tool_cake_tool_year', 'vendor_tool_attire_tool', 'vendor_tool_attire_tool_year']) {
    assert.equal(active[sku], true, `${sku} is on sale`);
  }
  // S6, owner 21 Dec 2026: the Shoe Maker is built and on sale (20271388628040).
  for (const sku of ['vendor_tool_shoe_tool', 'vendor_tool_shoe_tool_year']) {
    assert.equal(active[sku], true, `${sku} is on sale`);
  }
  for (const r of rows) assert.ok(Number(r.price_php) > 0, `${r.sku_code} has a price`);
  const monthOf = (k: string) => Number(rows.find((r) => r.sku_code === k)!.price_php);
  for (const k of ['cake', 'attire', 'shoe']) {
    assert.equal(monthOf(`vendor_tool_${k}_tool_year`), monthOf(`vendor_tool_${k}_tool`) * 10, `${k}: the year is 10× the month (owner)`);
  }
  const desc = await one<string>(`SELECT string_agg(description, ' ') AS v FROM public.vendor_billing_catalog WHERE sku_code IN ('vendor_tool_cake_tool','vendor_tool_attire_tool')`);
  assert.doesNotMatch(desc, /one-time|forever|never renews/i, 'the month rows no longer say one-time');

  for (const fn of ['vendor_maker_plan_open(uuid)', 'vendor_maker_term_end(timestamptz,integer)', 'vendor_maker_sku_months(text)', 'orders_stamp_maker_term()']) {
    for (const role of ['anon', 'authenticated']) {
      assert.equal(await one<boolean>(`SELECT has_function_privilege($1, $2, 'EXECUTE') AS v`, [role, `public.${fn}`]), false, `${role} may run ${fn}`);
    }
  }
});
