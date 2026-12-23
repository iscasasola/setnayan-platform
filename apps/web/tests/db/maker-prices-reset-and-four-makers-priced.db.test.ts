/**
 * 💳 THE MAKER PRICES ARE RESET, AND FOUR MORE MAKERS ARE PRICED — migration 20271373136246, run against the replayed
 * migrations (owner 2026-12-01, specs DECISION_LOG f9c3ff81).
 *
 *   1 · Each maker's month and year row holds the owner's price, read from the ruling's table below (the test pins the
 *       ruling, the code never types it). The year is 10× the month.
 *   2 · Cake and Attire are on sale, and Jewellery, Shoe and Bag since each was built (21 Dec 2026; the Bag's two rows
 *       are turned on by 20271387797192), and Bouquet since 23 Dec 2026 (owner: "Put Bouquet on sale";
 *       20271390968424). Stylist stays INACTIVE until it is built.
 *   3 · `vendor_maker_sku_months` knows every maker SKU: 1 for the month row, 12 for the year row.
 *   4 · Re-running the migration keeps the prices and never turns a row on or off.
 *
 * SABOTAGE (1 Dec, against the replayed migrations, then reverted):
 *   · the upsert's `DO UPDATE SET price_php` changed to `DO NOTHING`   → 1 RED (cake still at the old price).
 *   · the Bag row inserted active                                      → 2 RED.
 *   · `vendor_tool_styling_tool_year` dropped from the 12-month list   → 3 RED.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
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

/** The ruling (DECISION_LOG f9c3ff81): tool key → [month, year, on sale]. */
const RULING: Record<string, [number, number, boolean]> = {
  cake_tool: [999, 9990, true],
  attire_tool: [1990, 19900, true],
  shoe_tool: [999, 9990, true], // S6, owner 21 Dec 2026 "make ring maker and other makers live" — 20271388628040
  bag_tool: [999, 9990, true], // B6, owner 21 Dec 2026 "make ring maker and other makers live" — 20271387797192
  styling_tool: [2490, 24900, false],
  bouquet_tool: [999, 9990, true], // B3, owner 23 Dec 2026 "Put Bouquet on sale" — 20271390968424
  jewelry_tool: [999, 9990, true], // on sale since the Ring Maker was built (owner 21 Dec 2026, migration *_jewellery_maker_on_sale)
};

async function rows(): Promise<Map<string, { price: number; active: boolean }>> {
  const r = await db.query<{ sku_code: string; price_php: string; is_active: boolean }>(
    `SELECT sku_code, price_php::text, is_active FROM public.vendor_billing_catalog WHERE sku_code LIKE 'vendor_tool_%_tool%'`,
  );
  return new Map(r.rows.map((x) => [x.sku_code, { price: Number(x.price_php), active: x.is_active }]));
}

test('1 · each maker month and year row holds the owner’s price; the year is 10× the month', async () => {
  const got = await rows();
  for (const [tool, [month, year]] of Object.entries(RULING)) {
    assert.equal(got.get(`vendor_tool_${tool}`)?.price, month, `${tool}: the month price`);
    assert.equal(got.get(`vendor_tool_${tool}_year`)?.price, year, `${tool}: the year price`);
    assert.equal(year, month * 10, `${tool}: the ruling's year is 10× the month`);
  }
});

test('2 · only the built makers are on sale; the unbuilt makers stay inactive', async () => {
  const got = await rows();
  for (const [tool, [, , onSale]] of Object.entries(RULING)) {
    for (const sku of [`vendor_tool_${tool}`, `vendor_tool_${tool}_year`]) {
      assert.equal(got.get(sku)?.active, onSale, `${sku} ${onSale ? 'is on sale' : 'waits until its maker is built'}`);
    }
  }
});

test('3 · vendor_maker_sku_months knows every maker SKU', async () => {
  for (const tool of Object.keys(RULING)) {
    const m = await db.query<{ a: number; b: number }>(
      `SELECT public.vendor_maker_sku_months($1) AS a, public.vendor_maker_sku_months($2) AS b`,
      [`vendor_tool_${tool}`, `vendor_tool_${tool}_year`],
    );
    assert.deepEqual([m.rows[0]!.a, m.rows[0]!.b], [1, 12], `${tool}: a month row buys 1, a year row 12`);
  }
  const other = await db.query<{ v: number | null }>(`SELECT public.vendor_maker_sku_months('vendor_tool_song_bank') AS v`);
  assert.equal(other.rows[0]!.v, null, 'a one-time widget is not a maker');
});

test('4 · a re-run keeps the prices and never turns a row on or off', async () => {
  const dir = join(process.cwd(), '../../supabase/migrations');
  const file = readdirSync(dir).find((f) => f.endsWith('_maker_prices_reset_and_four_makers_priced.sql'))!;
  const sql = readFileSync(join(dir, file), 'utf8');
  assert.match(sql, /Amounts: DECISION_LOG 2026-12-01 \(f9c3ff81\)/, 'the amounts cite the ruling');
  // Someone turned the Cake month row off and a new maker on by hand; the re-run must leave both as they are.
  await db.query(`UPDATE public.vendor_billing_catalog SET is_active = FALSE WHERE sku_code = 'vendor_tool_cake_tool'`);
  await db.query(`UPDATE public.vendor_billing_catalog SET is_active = TRUE WHERE sku_code = 'vendor_tool_styling_tool'`);
  await db.exec(sql);
  const got = await rows();
  assert.equal(got.get('vendor_tool_cake_tool')?.active, false, 'a re-run never turns a row back on');
  assert.equal(got.get('vendor_tool_styling_tool')?.active, true, 'a re-run never turns a row off');
  assert.equal(got.get('vendor_tool_cake_tool')?.price, RULING.cake_tool![0]);
  assert.equal(got.get('vendor_tool_styling_tool_year')?.price, RULING.styling_tool![1]);
});
