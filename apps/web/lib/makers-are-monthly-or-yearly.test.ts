/**
 * 💳 THE MAKERS ARE MONTHLY OR YEARLY, AND OPEN ONLY ON PRO OR ULTRA (owner 2026-12-01, specs DECISION_LOG e3d4af51).
 *
 *   1 · Plus refused, Pro and Ultra allowed — the plan table (`TIER_CAPS[tier].makers`) and its words.
 *   2 · The Toolkit state: a paid term on Pro/Ultra opens (with the day it runs to); the same term on Plus locks with
 *       "Works again on Pro or Ultra"; a shop below Pro sees both prices and the plans door; a renewal in review shows.
 *   3 · The period lapse on the app side: a maker is owned only while a paid term covers now (`readToolOrders` reads
 *       `expires_at`), the same rule as the SQL `vendor_store_tool_open` (its DB test runs the clock).
 *   4 · A Setnayan admin still opens every built maker free (`canOpenMaker`), never through the shop's term.
 *   5 · The SKU spelling: a month row and a `_year` row per maker, the SQL list `vendor_maker_sku_months` matches.
 *   6 · No peso literal typed in any file this change touched; the migration cites the ruling beside its amounts.
 *
 * DB twin: tests/db/makers-are-monthly-or-yearly-on-pro-or-ultra.db.test.ts.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { TIER_CAPS, VENDOR_TIERS } from './vendor-tier-caps';
import { MAKER_NEEDS_PLAN_WORDS, MAKER_PLAN_WORDS, MAKER_RESUBSCRIBE_WORDS, PAID_WIDGET_PLAN_WORDS } from './special-tools';
import {
  MAKER_STORE_TOOLS,
  buyPressWords,
  isMakerStoreTool,
  makerCatalogPriceWords,
  makerPriceWords,
  makerSku,
  needsPlanWords,
  periodOfSku,
  resubscribeWords,
  storeToolSku,
  toolFootWords,
  toolOfSku,
  toolStatus,
  type ToolFacts,
} from './supplier-store';
import { MAKERS, canOpenMaker } from './makers';
import { stripComments } from './strip-comments';

const WEB = process.cwd();
const fmt = (n: number) => `P${n}`;

const facts = (over: Partial<ToolFacts> = {}): ToolFacts => ({
  freeOpen: true,
  owned: new Set(),
  pending: new Set(),
  subscribed: true,
  prices: { cake_tool: 11, attire_tool: 13, shoe_tool: 15, jewelry_tool: 17, bag_tool: 19, bouquet_tool: 21, song_bank: 7, papic_challenge: 7, plan_3d: 7 },
  makerPlan: true,
  yearPrices: { cake_tool: 110, attire_tool: 130, shoe_tool: 150, jewelry_tool: 170, bag_tool: 190, bouquet_tool: 210 },
  picked: null,
  toolsOff: [],
  categoryLabels: [],
  services: [],
  ...over,
});

test('1 · Plus refused, Pro and Ultra allowed — from the plan table, and the words are read from it', () => {
  const open = VENDOR_TIERS.filter((t) => TIER_CAPS[t].makers);
  assert.deepEqual(open, ['pro', 'enterprise'], 'a maker opens on Pro and Ultra only — Plus (solo) does not');
  assert.equal(TIER_CAPS.solo.makers, false, 'Plus no longer opens a maker');
  assert.equal(TIER_CAPS.solo.specialTools, true, 'Plus still opens the other paid widgets (Song bank · Papic challenge · 3D plan)');
  assert.equal(MAKER_PLAN_WORDS, 'Pro or Ultra');
  assert.equal(MAKER_NEEDS_PLAN_WORDS, 'Works only while your shop is on Pro or Ultra');
  assert.notEqual(MAKER_PLAN_WORDS, PAID_WIDGET_PLAN_WORDS);
});

test('2 · the Toolkit state of a maker: open on Pro/Ultra, locked on Plus, both prices below Pro, a renewal in review', () => {
  for (const k of MAKER_STORE_TOOLS) {
    // Not paid, on Pro or Ultra: the month price and the year price, no plan notice.
    const buy = toolStatus(k, facts());
    assert.equal(buy.kind, 'buy');
    if (buy.kind !== 'buy') continue;
    assert.equal(buy.needsPlan, false);
    assert.equal(typeof buy.yearPrice, 'number', `${k}: the year row is read`);
    assert.equal(buyPressWords(buy, fmt), `${fmt(buy.price)}/month`);
    assert.equal(makerPriceWords(buy, fmt), `${fmt(buy.price)}/month or ${fmt(buy.yearPrice!)}/year`);
    assert.equal(toolFootWords(buy, fmt), `${fmt(buy.price)}/month`, 'never "one-time" on a maker');

    // Not paid, on Plus (subscribed to a paid plan, but not Pro or Ultra): the plans door with the Pro-or-Ultra notice.
    const plus = toolStatus(k, facts({ subscribed: true, makerPlan: false }));
    assert.ok(plus.kind === 'buy' && plus.needsPlan, `${k}: Plus is refused`);
    assert.equal(needsPlanWords(plus), MAKER_NEEDS_PLAN_WORDS);

    // A paid term on Plus: kept, locked, "Works again on Pro or Ultra".
    const locked = toolStatus(k, facts({ owned: new Set([k]), makerPlan: false }));
    assert.deepEqual(locked, { kind: 'resubscribe', maker: true });
    assert.equal(resubscribeWords(locked), MAKER_RESUBSCRIBE_WORDS);
    assert.equal(toolFootWords(locked, fmt), MAKER_RESUBSCRIBE_WORDS);

    // A paid term on Pro or Ultra: open, with the day it runs to.
    const owned = toolStatus(k, facts({ owned: new Set([k]), heldUntil: { [k]: '2027-01-01' } }));
    assert.deepEqual(owned, { kind: 'owned', until: '2027-01-01' });
    assert.match(toolFootWords(owned, fmt), /^Runs to January 1, 2027$/);
    // The next period paid and in review while this one runs.
    assert.deepEqual(toolStatus(k, facts({ owned: new Set([k]), pending: new Set([k]), heldUntil: { [k]: '2027-01-01' } })), {
      kind: 'owned',
      until: '2027-01-01',
      renewing: true,
    });

    // Unread plan or orders: never open, never a price.
    assert.deepEqual(toolStatus(k, facts({ makerPlan: null })), { kind: 'unread' });
    assert.deepEqual(toolStatus(k, facts({ makerPlan: undefined })), { kind: 'unread' });
    assert.deepEqual(toolStatus(k, facts({ owned: null })), { kind: 'unread' });
    // No usable year row: the month alone is sold.
    const noYear = toolStatus(k, facts({ yearPrices: null }));
    assert.ok(noYear.kind === 'buy' && noYear.yearPrice === null);
  }
  // The other paid widgets are untouched: one-time, Plus, Pro or Ultra.
  assert.deepEqual(toolStatus('song_bank', facts({ makerPlan: false })), { kind: 'buy', price: 7, needsPlan: false });
  assert.deepEqual(toolStatus('song_bank', facts({ owned: new Set(['song_bank']), makerPlan: false })), { kind: 'owned' });
});

test('3 · the period lapse: the app counts a maker as owned only while a paid term covers now — the SQL rule', () => {
  const server = stripComments(readFileSync(join(WEB, 'lib/supplier-store.server.ts'), 'utf8'));
  assert.match(server, /\.select\('service_key, status, expires_at(, trial(, reference_code, requested_total_php, updated_at)?)?'\)/, 'the order read must carry the term end');
  assert.match(server, /end <= now\) continue/, 'a lapsed maker term must not count as owned');
  assert.match(server, /rpc\('vendor_maker_plan_open'/, 'the Pro-or-Ultra half is read from the database');
  const mig = readdirSync(join(WEB, '../../supabase/migrations')).find((f) => f.endsWith('_makers_are_monthly_or_yearly_on_pro_or_ultra.sql'))!;
  const sql = readFileSync(join(WEB, '../../supabase/migrations', mig), 'utf8');
  assert.match(sql, /o\.expires_at > NOW\(\)\s*\)\s*--[^\n]*\n\s*AND public\.vendor_maker_plan_open/, 'vendor_store_tool_open: a term covering now AND Pro or Ultra');
});

test('4 · a Setnayan admin still opens every built maker free — never through the shop’s paid term', () => {
  for (const m of MAKERS) {
    assert.equal(canOpenMaker({ setnayanAdmin: true }, m), m.built === 'app', `${m.key}: an admin opens every built maker`);
    assert.equal(canOpenMaker({ setnayanAdmin: false, shopHolds: false }, m), false, `${m.key}: a shop without a paid term is shut`);
  }
});

test('5 · one month row and one year row per maker; the SQL maker list says the same', () => {
  for (const k of MAKER_STORE_TOOLS) {
    assert.ok(isMakerStoreTool(k));
    assert.equal(makerSku(k, 'month'), storeToolSku(k), 'the month row is the SKU the Toolkit already sold');
    assert.equal(makerSku(k, 'year'), `${storeToolSku(k)}_year`);
    assert.equal(toolOfSku(makerSku(k, 'year')), k);
    assert.equal(periodOfSku(makerSku(k, 'month')), 'month');
    assert.equal(periodOfSku(makerSku(k, 'year')), 'year');
  }
  assert.equal(toolOfSku('vendor_tool_song_bank_year'), null, 'only a maker has a year row');
  assert.equal(periodOfSku('vendor_tool_song_bank'), null);
  // Every maker built in the app is sold by the period (the Shoe Maker joins when it is built).
  for (const m of MAKERS) if (m.tool) assert.ok(isMakerStoreTool(m.tool), `${m.key} is a maker but not sold by the period`);
  // The list as it stands: the LAST migration that (re)defines the function (the maker-prices migration of 1 Dec
  // widened it to every maker SKU; the Jewellery Maker went on sale 21 Dec 2026).
  const dir = join(WEB, '../../supabase/migrations');
  const defining = readdirSync(dir).sort().filter((f) => readFileSync(join(dir, f), 'utf8').includes('FUNCTION public.vendor_maker_sku_months(p_sku TEXT)'));
  assert.ok(defining.length > 0, 'no migration defines vendor_maker_sku_months');
  const sql = readFileSync(join(dir, defining.at(-1)!), 'utf8');
  const at = sql.lastIndexOf('FUNCTION public.vendor_maker_sku_months(p_sku TEXT)');
  const fn = sql.slice(at, sql.indexOf('$$;', sql.indexOf('AS $$', at)));
  for (const k of MAKER_STORE_TOOLS) {
    assert.match(fn, new RegExp(`'${makerSku(k, 'month')}'`), `${k}: the SQL list lacks its month row`);
    assert.match(fn, new RegExp(`'${makerSku(k, 'year')}'`), `${k}: the SQL list lacks its year row`);
  }
});

test('6 · no peso amount typed in code; the migration cites the ruling beside the amounts it writes', () => {
  const files = [
    'lib/supplier-store.ts',
    'lib/supplier-store.server.ts',
    'lib/special-tools.ts',
    'lib/daily-email-jobs.ts',
    'app/vendor-dashboard/shop/store/store-actions.ts',
    'app/vendor-dashboard/shop/store/_components/store-screens.tsx',
    'app/vendor-dashboard/shop/store/_components/store-views.tsx',
  ];
  for (const f of files) {
    const src = stripComments(readFileSync(join(WEB, f), 'utf8'));
    assert.doesNotMatch(src, /₱\s*\d|\b(?:499|999|1,?490|4,?990|9,?990|14,?900)\b/, `${f} types a maker price`);
  }
  const mig = readdirSync(join(WEB, '../../supabase/migrations')).find((f) => f.endsWith('_makers_are_monthly_or_yearly_on_pro_or_ultra.sql'))!;
  const sql = readFileSync(join(WEB, '../../supabase/migrations', mig), 'utf8');
  assert.match(sql, /Amounts: DECISION_LOG 2026-12-01 \(e3d4af51\)/, 'the month prices cite the ruling');
  assert.match(sql, /10× the month, DECISION_LOG 2026-12-01 e3d4af51/, 'the year prices cite the ruling');
});

test('7 · a maker’s Price is always the catalog price, never the day its paid term runs to', () => {
  for (const k of MAKER_STORE_TOOLS) {
    const running = facts({ owned: new Set([k]), heldUntil: { [k]: '2027-01-01' } });
    const both = `${fmt(running.prices![k]!)}/month or ${fmt(running.yearPrices![k]!)}/year`;
    // Every state of the page — paid term, renewal in review, locked on Plus, not paid — says the same price.
    for (const f of [
      running,
      facts({ owned: new Set([k]), pending: new Set([k]), heldUntil: { [k]: '2027-01-01' } }),
      facts({ owned: new Set([k]), makerPlan: false }),
      facts(),
    ]) {
      assert.equal(makerCatalogPriceWords(k, f, fmt, true), both, `${k}: the Information row`);
      assert.equal(makerCatalogPriceWords(k, f, fmt, false), `${fmt(f.prices![k]!)}/month`, `${k}: the strip cell`);
      assert.doesNotMatch(makerCatalogPriceWords(k, f, fmt, true), /Runs to|2027/);
    }
    // Honest states: an unread catalog never shows ₱0 or a date; a missing row says so.
    assert.equal(makerCatalogPriceWords(k, facts({ prices: null }), fmt, true), 'Couldn’t load');
    assert.equal(makerCatalogPriceWords(k, facts({ prices: {} }), fmt, true), 'Not set yet');
    assert.equal(makerCatalogPriceWords(k, facts({ yearPrices: null }), fmt, true), `${fmt(11 + 2 * MAKER_STORE_TOOLS.indexOf(k))}/month`, `${k}: no year row → the month alone`);
  }
  // The item page's two Price cells read the catalog for a maker; the run date is said only in the top card.
  const page = stripComments(readFileSync(join(WEB, 'app/vendor-dashboard/shop/store/_components/store-screens.tsx'), 'utf8'));
  const priceCells = page.match(/k: 'Price', v: [^}]*\}/g) ?? [];
  const makerCells = priceCells.filter((c) => c.includes('makerCatalogPriceWords(tool.key'));
  assert.equal(makerCells.length, 2, 'the strip and the Information row both read the maker catalog price');
  for (const c of priceCells) assert.doesNotMatch(c, /makerRunsToWords|until/, `a Price cell says the run date: ${c}`);
  const priceWordFn = page.slice(page.indexOf('function priceWord('), page.indexOf('function forWord('));
  assert.doesNotMatch(priceWordFn, /makerRunsToWords|\.until/, 'priceWord must never say the run date');
});
