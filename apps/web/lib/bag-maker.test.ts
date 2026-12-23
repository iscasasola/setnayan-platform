/**
 * 👜 THE BAG MAKER'S RULES (specs BAG_MAKER_PLAN_2026-12-12, steps B2–B4).
 *
 * Owner, 21 Dec 2026, verbatim: *"make ring maker and other makers live"* — the GO on the Bag Maker's migrations and its
 * switch-on. Owner, 12 Dec 2026: *"follow your recommendations"* (plan §11: match my gown, entourage copies, Filipino
 * materials, stand and hand, the Style list gains the maker's shapes).
 *
 * Pinned here:
 *   1. The shop's library starts with NO price on anything (no peso figure is chosen in code), and refuses a bad one.
 *   2. The design is checked against the shop's offer; the three blocking rules stop it.
 *   3. The quote is figured only from the shop's list: an unpriced part is named, never guessed.
 *   4. The bride never sees a cost: the design row, the message and her read carry none.
 *   5. The chat words match the card detectors; the design message names its stored row.
 *   6. The maker is registered, sold as `bag_tool`, shown only to bridal-bag shops, and its gate goes through the one door.
 *   7. The migration: the Style list gains the six shapes, both tables have RLS, and no price row is touched.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  BAG_DESIGN_HEAD,
  BAG_INVITE_BODY,
  bagDesignRefOf,
  bagOfferOf,
  bagQuoteOf,
  bagQuotePrefill,
  bagShopTemplate,
  formatBagDesignBlock,
  isBagKind,
  sanitizeBagShopOptions,
} from './bag-maker';
import { BAG_SHAPES, bagChecks, bagDesignRows, bagFigureSpec, fullBagOffer, sanitizeBagConfig, startingBagConfig, type BagConfig } from './bag-config';
import { bagYardage } from './bag-pattern';
import { BAG_DESIGN_HEAD_WORDS, BAG_INVITE_WORDS, isBagDesign, isBagInvite } from './chat-card-lines';
import { MAKERS } from './makers';
import { MAKER_STORE_TOOLS, PAID_STORE_TOOLS } from './supplier-store';
import { SPECIALIZED_TOOLS, suggestedFor } from './specialized-tools';

const WEB = process.cwd();
const read = (p: string) => readFileSync(join(WEB, p), 'utf8');
const SAMPLE = 50_000; // a SAMPLE price in a test, never a product figure

test('1 · a fresh library has no price on anything, and saves as it is', () => {
  const t = bagShopTemplate();
  const prices = JSON.stringify(t).match(/"centavos":(null|\d+)/g) ?? [];
  assert.ok(prices.length > 10);
  assert.ok(prices.every((p) => p.endsWith('null')), 'every price starts empty — the shop types its own');
  const ok = sanitizeBagShopOptions(t);
  assert.equal(ok.ok, true);
  assert.equal(t.shapes.length, BAG_SHAPES.length);
});

test('1 · the library refuses a negative price, an unknown shape and a shape with none of its closures', () => {
  const t = bagShopTemplate();
  assert.equal(sanitizeBagShopOptions({ ...t, lining: { centavos: -1 } }).ok, false);
  assert.equal(sanitizeBagShopOptions({ ...t, shapes: [{ id: 'tote', centavos: null }] }).ok, false);
  assert.equal(sanitizeBagShopOptions({ ...t, shapes: [{ id: 'frame', centavos: null }], closures: [{ id: 'zipper', centavos: null }] }).ok, false, 'a frame purse needs its kiss-lock');
  assert.equal(sanitizeBagShopOptions({ ...t, monogram: true, initials: null }).ok, false);
  assert.equal(sanitizeBagShopOptions({ ...t, v: 0 }).ok, false);
});

test('2 · a design is checked against the shop, and the three blocking rules stop Send', () => {
  const offer = bagOfferOf(bagShopTemplate());
  const c = startingBagConfig(offer);
  assert.equal(sanitizeBagConfig(c, offer).ok, true);
  assert.deepEqual(bagChecks(c, offer).blocks, []);
  // a closure that does not fit the shape
  assert.ok(bagChecks({ ...c, shape: 'frame', closure: 'zipper' }, offer).blocks.length > 0);
  // a kiss-lock on a soft body
  assert.ok(bagChecks({ ...c, shape: 'halfmoon', closure: 'kisslock', structure: 'soft' }, offer).blocks.length > 0);
  // a size outside what the shop makes
  assert.ok(bagChecks({ ...c, size: null, dims: [44, 14, 4] }, offer).blocks.length > 0);
  // a copy without a name, when the shop needs one
  const unnamed: BagConfig = { ...c, copies: [{ role: 'Bridesmaid', name: '', initials: '', colour: null }] };
  assert.ok(bagChecks(unnamed, offer).blocks.length > 0);
  assert.equal(sanitizeBagConfig({ ...c, shape: 'tote' }, offer).ok, false);
});

test('3 · the quote reads only the shop list: unpriced parts are named, priced parts are counted per bag', () => {
  const t = bagShopTemplate();
  const offer = bagOfferOf(t);
  const c: BagConfig = { ...startingBagConfig(offer), copies: [{ role: 'Bridesmaid', name: 'A', initials: 'A', colour: null }] };
  const empty = bagQuoteOf(t, c);
  assert.equal(empty.totalCentavos, 0);
  assert.deepEqual(empty.lines, []);
  assert.ok(empty.notPriced.length >= 3, 'making, material and lining are named as not priced');
  const priced = { ...t, shapes: t.shapes.map((s) => ({ ...s, centavos: SAMPLE })) };
  const q = bagQuoteOf(priced, c);
  assert.equal(q.bags, 2);
  assert.equal(q.lines[0]!.centavos, SAMPLE * 2, 'the making line counts every bag');
  const pre = bagQuotePrefill(q, bagDesignRows(c));
  assert.equal(pre.offerCentavos, q.totalCentavos);
  assert.doesNotMatch(pre.note, /not priced/i, 'the bride reads the note');
  const y = bagYardage(c, 2);
  assert.ok(y.outer[0]!.metres > 0 && y.lining > 0);
});

test('4 · the bride never sees a cost: no price in her design, her message or her read', () => {
  const c = startingBagConfig(fullBagOffer());
  assert.doesNotMatch(JSON.stringify(c), /centavos|price|estimate/i);
  const msg = formatBagDesignBlock(c, '00000000-0000-4000-8000-000000000000');
  assert.doesNotMatch(msg, /₱|centavos/);
  const actions = read('app/_components/bag-maker/bag-actions.ts');
  assert.match(actions, /if \(viewer === 'vendor'\) \{[\s\S]{0,200}readShopBagMaker/, 'only the shop reads its own list for the quote');
  assert.match(actions, /offer: bagOfferOf\(options\.data\)/, 'the bride gets the offer (catalog ids), not the priced list');
  const server = read('lib/bag-maker.server.ts');
  assert.doesNotMatch(server.slice(server.indexOf('export async function storeBagDesign')), /estimate|centavos/, 'nothing priced is stored on the design');
  assert.doesNotMatch(read('app/_components/bag-maker/bag-designer.tsx'), /centavos|formatCentavosPhp/, 'the designer draws no price');
});

test('5 · the chat words match the card detectors, and a design names its stored row', () => {
  assert.equal(BAG_DESIGN_HEAD, BAG_DESIGN_HEAD_WORDS);
  assert.ok(BAG_INVITE_BODY.startsWith(BAG_INVITE_WORDS));
  assert.ok(isBagInvite(BAG_INVITE_BODY));
  const id = '12345678-1234-4123-8123-123456789abc';
  const msg = formatBagDesignBlock(startingBagConfig(fullBagOffer()), id);
  assert.ok(isBagDesign(msg));
  assert.equal(bagDesignRefOf(msg), id);
  assert.equal(bagDesignRefOf('👜 Bag design · Envelope\nDesign ref: not-a-uuid'), null);
  const stream = read('app/_components/chat-message-stream.tsx');
  assert.match(stream, /m\.sender_role === 'couple' && isBagDesign\(m\.body\)/);
  assert.match(stream, /m\.sender_role === 'vendor' && isBagInvite\(m\.body\)/);
});

test('6 · registered, sold as bag_tool, shown only to bridal-bag shops, gated through the one door', () => {
  const bag = MAKERS.find((m) => m.key === 'bag');
  assert.deepEqual(bag && { built: bag.built, tool: bag.tool }, { built: 'app', tool: 'bag_tool' });
  assert.ok((PAID_STORE_TOOLS as readonly string[]).includes('bag_tool'));
  assert.ok((MAKER_STORE_TOOLS as readonly string[]).includes('bag_tool'), 'a month or a year, like every maker');
  assert.equal(isBagKind('bridal_bags_clutches'), true);
  assert.equal(isBagKind('loot_bags'), false, 'giveaways are not bags');
  const tool = SPECIALIZED_TOOLS.find((t) => t.key === 'bag_tool')!;
  assert.equal(suggestedFor(tool, [], ['bridal_bags_clutches']), true);
  assert.equal(suggestedFor(tool, [], ['wedding_gown']), false);
  assert.match(read('lib/bag-maker.server.ts'), /readShopMakerOpen\(admin, vendorProfileId, 'bag'/);
  assert.match(read('app/_actions/supplier-scan-actions.ts'), /case 'bag_tool':\s*return \{ op: 'bag_tool', result: await runBagAction\(req\.input\) \};/, 'no new server action: one op on the shipped dispatcher');
});

test('6 · three.js loads only when the bag is drawn, never with the chat or the shop', () => {
  assert.match(read('app/_components/plan3d/kit/bag-view.tsx'), /dynamic\(\s*\(\) => import\('\.\/bag-figure-3d'\)[\s\S]{0,80}ssr: false/);
  for (const f of ['app/_components/bag-maker/bag-plus.tsx', 'app/_components/chat/cards/bag-invite-card.tsx', 'app/vendor-dashboard/shop/_components/bag-maker-panel.tsx', 'app/_components/chat/cards/bag-design-card.tsx']) {
    assert.doesNotMatch(read(f), /from 'three'|lib\/bag-3d'/, `${f} must not pull three.js`);
  }
  const spec = bagFigureSpec(startingBagConfig(fullBagOffer()), 'A & B');
  assert.equal(spec.monoText, 'A & B');
});

test('7 · the migration: the Style list gains the six shapes, both tables have RLS, no price row is touched', () => {
  const dir = join(WEB, '..', '..', 'supabase', 'migrations');
  const file = readdirSync(dir).find((f) => f.endsWith('_bag_maker_style_list_and_tables.sql'));
  assert.ok(file, 'the Bag Maker migration is missing');
  const sql = readFileSync(join(dir, file), 'utf8');
  for (const s of ['Box', 'Frame purse', 'Half-moon', 'Top-handle', 'Bucket', 'Mini crossbody']) assert.ok(sql.includes(`'${s}'`), s);
  assert.match(sql, /create table if not exists public\.vendor_bag_makers/i);
  assert.match(sql, /create table if not exists public\.bag_designs/i);
  assert.equal((sql.match(/enable row level security/gi) ?? []).length, 2);
  assert.doesNotMatch(sql, /vendor_billing_catalog|is_active|price_php/i, 'B6 alone turns the price rows on');
  const designTable = /create table if not exists public\.bag_designs \(([\s\S]*?)\);/i.exec(sql)?.[1] ?? '';
  assert.match(designTable, /config/);
  assert.doesNotMatch(designTable, /estimate|centavos|price/i, 'no amount on the design table');
});

test('8 · B6: the switch-on turns the two stored rows on and writes no amount', () => {
  // Owner, 21 Dec 2026: "make ring maker and other makers live" — the GO for the switch-on.
  const dir = join(WEB, '..', '..', 'supabase', 'migrations');
  const file = readdirSync(dir).find((f) => f.endsWith('_bag_maker_on_sale.sql'));
  assert.ok(file, 'the Bag Maker switch-on migration is missing');
  const sql = readFileSync(join(dir, file), 'utf8');
  const code = sql.replace(/--.*$/gm, '');
  assert.match(code, /SET is_active = TRUE[\s\S]*WHERE sku_code = 'vendor_tool_bag_tool';/);
  assert.match(code, /SET is_active = TRUE[\s\S]*WHERE sku_code = 'vendor_tool_bag_tool_year';/);
  assert.doesNotMatch(code, /price_php\s*=|INSERT INTO/i, 'no amount is written: the stored prices stay as they are');
  assert.doesNotMatch(code, /\b(999|9990|9,990)\b/, 'no peso figure typed in the switch-on');
});
