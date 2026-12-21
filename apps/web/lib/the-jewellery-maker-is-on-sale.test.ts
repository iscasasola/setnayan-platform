/**
 * 💍 THE JEWELLERY MAKER IS ON SALE — RING_MAKER_PLAN_2026-12-12 step R5, the switch-on.
 *
 * Owner, 21 Dec 2026, verbatim: *"make ring maker and other makers live"*. The plan's R5: *"Switch on: the two stored
 * price rows are turned on, with the trial"*. §9: *"The price is read from the catalogue, never from this file."*
 *
 *   1. The registry names the tool: the Ring Maker (`jewellery`) is sold as `jewelry_tool`, a maker sold by the month or
 *      the year (MAKER_STORE_TOOLS, so the 7-day trial, renewals and emails take it with no other change).
 *   2. The migration turns ON exactly the two stored rows and writes no amount.
 *   3. The shop's set-up panel opens from the Toolkit and Shop, and a shop that has not bought it is sent to the
 *      Toolkit item (its saved library is kept), never a peso amount typed in the panel.
 *
 * SABOTAGE (21 Dec, then reverted):
 *   · `tool: 'jewelry_tool'` set back to `tool: null`                       → 1 RED.
 *   · `price_php = 999` added to the migration's UPDATE                     → 2 RED.
 *   · the panel's locked state links to the Toolkit index, not the item     → 3 RED.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import { MAKERS } from './makers';
import { MAKER_STORE_TOOLS, PAID_STORE_TOOLS, isMakerStoreTool, makerSku, storeToolSku } from './supplier-store';
import { SPECIALIZED_TOOLS } from './specialized-tools';

const WEB = process.cwd();
const MIGS = join(WEB, '../../supabase/migrations');
const read = (rel: string) => readFileSync(join(WEB, rel), 'utf8');

test('1 · the Ring Maker is sold as the Jewellery Maker, by the month or the year', () => {
  const ring = MAKERS.find((m) => m.key === 'jewellery');
  assert.equal(ring?.built, 'app');
  assert.equal(ring?.tool, 'jewelry_tool');
  assert.ok((PAID_STORE_TOOLS as readonly string[]).includes('jewelry_tool'));
  assert.ok((MAKER_STORE_TOOLS as readonly string[]).includes('jewelry_tool'));
  assert.ok(isMakerStoreTool('jewelry_tool'), 'the trial and renewals key off MAKER_STORE_TOOLS');
  assert.equal(storeToolSku('jewelry_tool'), 'vendor_tool_jewelry_tool');
  assert.equal(makerSku('jewelry_tool', 'year'), 'vendor_tool_jewelry_tool_year');
  const t = SPECIALIZED_TOOLS.find((x) => x.key === 'jewelry_tool');
  assert.equal(t?.title, 'Jewellery Maker');
  assert.equal(t?.door.kind, 'jewelry_tool');
});

test('2 · the switch-on migration turns on exactly the two stored rows and writes no amount', () => {
  const file = readdirSync(MIGS).find((f) => f.endsWith('_jewellery_maker_on_sale.sql'));
  assert.ok(file, 'the switch-on migration is missing');
  const sql = readFileSync(join(MIGS, file!), 'utf8');
  assert.match(sql, /make ring maker and other makers live/, 'the migration cites the owner');
  const code = sql.replace(/--[^\n]*/g, '');
  assert.doesNotMatch(code, /price_php|INSERT|DELETE|\b\d{3,}\b/, 'the switch-on writes no price and no row');
  const updates = [...code.matchAll(/UPDATE public\.vendor_billing_catalog[\s\S]*?WHERE sku_code = '([a-z_]+)';/g)].map((m) => m[1]);
  assert.deepEqual(updates.sort(), ['vendor_tool_jewelry_tool', 'vendor_tool_jewelry_tool_year']);
  assert.equal((code.match(/is_active = TRUE/g) ?? []).length, 2);
  // The rows it turns on are the ones the maker-prices ruling stored (f9c3ff81); their months are already known.
  const prices = readFileSync(join(MIGS, readdirSync(MIGS).find((f) => f.endsWith('_maker_prices_reset_and_four_makers_priced.sql'))!), 'utf8');
  for (const sku of updates) assert.match(prices, new RegExp(`'${sku}'`), `${sku} was never stored`);
});

test('3 · the shop panel: set up once per shop, locked to the Toolkit item, no peso typed', () => {
  const panel = read('app/vendor-dashboard/shop/_components/ring-maker-panel.tsx');
  assert.match(panel, /routes\.vendorDashboard\.shop\.store\.item\('tools', 'jewelry_tool'\)/, 'a shop without it is sent to the Toolkit item');
  assert.match(panel, /ringAction\(/, 'the panel saves through the Ring Maker op');
  assert.doesNotMatch(stripComments(panel), /₱\s*\d/, 'no peso amount typed in the panel');
  const makers = read('app/vendor-dashboard/shop/_components/shop-makers.tsx');
  assert.match(makers, /tool\.door\.kind === 'jewelry_tool'[\s\S]*?<RingMakerPanel \/>/);
});
