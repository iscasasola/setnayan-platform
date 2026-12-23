/**
 * 🧵 WHICH SUPPLIER SERVICES EACH MAKER IS FOR — owner 2026-12-01, specs DECISION_LOG (approved: "yes apply them
 * accordingly"). Cake and Gown keep their own lists; Shoe, Bag, Bouquet and Jewellery read `PLANNED_MAKER_SERVICES`. All six
 * are on sale. There is no Stylist Maker and no hair-and-makeup maker (owner 23 Dec 2026, below).
 *
 * What this holds, per live kind, end to end:
 *   · the Toolkit suggests the maker to a shop that offers the service, and a card of that service serves it;
 *   · CAKE: a card of that service is one of the shop's cake cards, so a design is priced from it and Make a quote opens
 *     with its one price as the first line, then the priced picks (`cakeQuoteLines`);
 *   · GOWN: the Make a quote pre-fill (`gownQuotePrefill`) is built from the design alone, never the card's service, so
 *     every gown kind the gate lets in gets the same pre-fill. Held here by reading the quote path for a kind gate.
 * And: no rental is on the gown list; the listed services are real taxonomy keys (or the new bag service).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { CAKE_KINDS, cakeDesignOf, cakeOfferOf, cakeQuoteLines, cakeShopTemplate, isCakeKind, shopCakeCardsOf, type CakeShopOptions } from './cake-maker';
import { GOWN_KINDS, isGownKind } from './gown-maker';
import { JEWELLERY_KINDS, isJewelleryKind } from './ring-maker';
import { BOUQUET_KINDS, isBouquetKind } from './bouquet-maker';
import { MAKERS, PLANNED_MAKER_SERVICES } from './makers';
import { SPECIALIZED_TOOLS, suggestedFor } from './specialized-tools';
import { toolServedByCards } from './supplier-store';
import { TAXONOMY_MAP } from './taxonomy';
import { startingCakeConfig } from './cake-config';

const WEB = process.cwd();
const read = (p: string) => readFileSync(join(WEB, p), 'utf8');

const RULED_CAKE = ['wedding_cake', 'dessert_table'];
const RULED_GOWN = [
  'bridal_gown_custom',
  'debutante_gown',
  'mother_of_bride_gown',
  'bridesmaid_dress',
  'ninang_attire',
  'flower_girl_dress',
  'filipiniana_terno',
  'filipiniana_maria_clara',
  'filipiniana_balintawak',
];

const tool = (key: string) => {
  const t = SPECIALIZED_TOOLS.find((x) => x.key === key);
  assert.ok(t, `${key} is not a specialized tool`);
  return t!;
};

test('the live lists are the ruling, nothing more (cake keeps its category key, not a service)', () => {
  assert.deepEqual([...CAKE_KINDS].filter((k) => k !== 'cake').sort(), [...RULED_CAKE].sort());
  assert.deepEqual([...GOWN_KINDS].sort(), [...RULED_GOWN].sort());
  // `cake` is the category (tile) the cake services sit in, matched by the Toolkit's tile and hub-row checks.
  assert.equal(TAXONOMY_MAP.wedding_cake?.tile, 'cake');
  assert.equal(TAXONOMY_MAP.dessert_table?.tile, 'cake');
  assert.equal((TAXONOMY_MAP as Record<string, unknown>).cake, undefined, 'cake became a service key');
  for (const k of [...RULED_CAKE, ...RULED_GOWN]) assert.ok(TAXONOMY_MAP[k], `${k} is not a taxonomy service`);
  // "No rentals": no rental service is on the list. `debutante_gown` carries the taxonomy's rental flag (a debut gown is
  // often rented OR made), but the owner named it in the ruling, so it is the one flagged key kept on purpose.
  for (const k of GOWN_KINDS) assert.ok(!/rental/.test(k), `${k} is a rental service — rentals are not designed`);
  assert.deepEqual([...GOWN_KINDS].filter((k) => TAXONOMY_MAP[k]?.rental), ['debutante_gown']);
});

test('🎂 every cake service: suggested, served, and Make a quote opens with its card price', () => {
  const cake = tool('cake_tool');
  for (const kind of RULED_CAKE) {
    assert.ok(isCakeKind(kind), kind);
    assert.ok(suggestedFor(cake, [], [kind]), `${kind}: the Cake Maker is not suggested`);
    assert.ok(toolServedByCards(cake, [], [kind]), `${kind}: a card of this service does not serve the Cake Maker`);
    const ONE = 12_000 * 100; // SAMPLE card price
    const cards = shopCakeCardsOf([
      { vendor_service_id: 'svc-1', title: 'Our cakes', category: kind, starting_price_php: ONE / 100, usual_prep_days: 7 },
      { vendor_service_id: 'svc-2', title: 'Catering', category: 'catering', starting_price_php: 1, usual_prep_days: null },
    ]);
    assert.deepEqual(cards.map((c) => c.id), ['svc-1'], `${kind}: not read as a cake card`);
    const one = cards[0]!.oneCentavos;
    assert.equal(one, ONE, `${kind}: the card's one price was not read`);
    const shopOptions = cakeShop();
    const d = cakeDesignOf(shopOptions, startingCakeConfig(cakeOfferOf(shopOptions), shopOptions.standardSize), { name: cards[0]!.name, oneCentavos: one! });
    const lines = cakeQuoteLines(d);
    assert.deepEqual(lines[0], { label: 'Our cakes · one price', centavos: ONE }, `${kind}: Make a quote does not open with the card price`);
    assert.equal(lines.reduce((a, l) => a + l.centavos, 0), d.estimateCentavos, `${kind}: the pre-filled lines do not add up`);
  }
});

test('👗 every gown service: suggested and served; the quote pre-fill reads no service', () => {
  const attire = tool('attire_tool');
  for (const kind of RULED_GOWN) {
    assert.ok(isGownKind(kind), kind);
    assert.ok(suggestedFor(attire, [], [kind]), `${kind}: the Attire Maker is not suggested`);
    assert.ok(toolServedByCards(attire, [], [kind]), `${kind}: a card of this service does not serve the Attire Maker`);
  }
  assert.ok(!suggestedFor(attire, [], ['gown_rental']) && !toolServedByCards(attire, [], ['gown_rental']));
  // The pre-fill: design in, quote out. A kind gate on this path would shut out some of the kinds above.
  const lib = read('lib/gown-maker.ts');
  const prefill = lib.slice(lib.indexOf('export function gownQuotePrefill'), lib.indexOf('export function gownDesignRefOf'));
  assert.ok(prefill.length > 100, 'gownQuotePrefill moved — re-point this check');
  assert.doesNotMatch(prefill, /isGownKind|GOWN_KINDS|category/);
  assert.doesNotMatch(read('app/_components/gown-maker/gown-actions.ts'), /isGownKind|GOWN_KINDS/);
  assert.match(read('app/_components/gown-maker/gown-actions.ts'), /quote: isShop \? gownQuotePrefill\(/);
});

test('the four makers read from the ruled list carry the ruled services, each with its own row in the app', () => {
  assert.deepEqual(PLANNED_MAKER_SERVICES.shoe, ['custom_made_shoes']);
  assert.deepEqual(PLANNED_MAKER_SERVICES.bag, ['bridal_bags_clutches']);
  // + headpiece and tiara: owner 2026-12-01, "include headpiece and tiara too" (via the controller).
  assert.deepEqual(PLANNED_MAKER_SERVICES.jewellery, ['engagement_ring', 'wedding_ring', 'bridal_jewellery', 'bridal_headpiece', 'flower_girl_tiara']);
  assert.equal(PLANNED_MAKER_SERVICES.bouquet.length, 4);
  for (const no of ['wedding_veil', 'wedding_garter', 'sponsor_corsage']) {
    assert.ok(!PLANNED_MAKER_SERVICES.jewellery.includes(no), `${no} is not on the Jewellery Maker`);
  }
  // Every key is a taxonomy service: the code fallback, or (custom_made_shoes) a seeded database row.
  const sql = readdirSync(join(WEB, '../../supabase/migrations')).map((f) => readFileSync(join(WEB, '../../supabase/migrations', f), 'utf8')).join('\n');
  for (const k of Object.values(PLANNED_MAKER_SERVICES).flat()) {
    assert.ok(TAXONOMY_MAP[k] || sql.includes(`'${k}'`), `${k} is not a service anywhere`);
  }
  // 💐 The Bouquet Maker is built (owner 22 Dec 2026, "keep building the next versions of the makers"; specs
  // BOUQUET_MAKER_PLAN_2026-12-22) and ON SALE since B3 (owner 23 Dec 2026, "Put Bouquet on sale"): its row is the app's
  // own and names its Toolkit tool. Its four services stay listed here — `BOUQUET_KINDS` reads them (as the Ring does).
  assert.ok(MAKERS.some((m) => m.key === 'bouquet' && m.built === 'app' && m.tool === 'bouquet_tool'), 'the Bouquet Maker row is in the app and on sale');
  // 👜 The Bag Maker is built (owner 21 Dec 2026, "make ring maker and other makers live"): its row is the app's own.
  assert.ok(MAKERS.some((m) => m.key === 'bag' && m.built === 'app' && m.tool === 'bag_tool'), 'the Bag Maker row is built in the app');
});

// ⛔ Owner, 23 Dec 2026, on the Stylist Maker: "i don't think this is a feasible maker for us" · "each stylist has a unique
// approach of designing"; and on hair and makeup: "we do not need HMUA maker". Neither is planned, built or sold.
test('⛔ no Stylist Maker and no hair-and-makeup maker: not planned, not in the Toolkit', () => {
  assert.deepEqual(Object.keys(PLANNED_MAKER_SERVICES).sort(), ['bag', 'bouquet', 'jewellery', 'shoe']);
  assert.deepEqual(MAKERS.map((m) => m.key), ['cake', 'gown', 'shoe', 'jewellery', 'bag', 'bouquet'], 'the six makers are the whole set');
  const named = /(styl(e|ist|ing)|hair|make-?up|hmua)[\s_-]*(and[\s_-]*make-?up[\s_-]*)?(maker|tool)/i;
  for (const m of MAKERS) assert.doesNotMatch(`${m.title} ${m.toolkitTitle ?? ''} ${m.tool ?? ''}`, named);
  for (const t of SPECIALIZED_TOOLS) assert.doesNotMatch(`${t.key} ${t.title}`, named, `${t.key} promises a maker the owner ruled out`);
});

// 💍 Owner, 21 Dec 2026: "make ring maker and other makers live". The Ring (Jewellery) Maker is in the app now; its
// door opens on exactly the five ruled jewellery services, and no others.
test('the Ring Maker is in MAKERS and serves exactly the ruled jewellery services', () => {
  const ring = MAKERS.find((m) => m.key === 'jewellery');
  assert.equal(ring?.built, 'app');
  assert.deepEqual([...JEWELLERY_KINDS], PLANNED_MAKER_SERVICES.jewellery);
  for (const k of PLANNED_MAKER_SERVICES.jewellery) assert.ok(isJewelleryKind(k), `${k} opens the Ring Maker`);
  for (const no of ['wedding_veil', 'wedding_garter', 'bridal_bags_clutches', 'custom_made_shoes', 'wedding_cake', null, undefined, '']) {
    assert.ok(!isJewelleryKind(no as string | null), `${String(no)} does not open the Ring Maker`);
  }
});

test('🛍 the new bag service is a real Jewellers & Accessories service, in the seed and the code fallback', () => {
  assert.deepEqual(TAXONOMY_MAP.bridal_bags_clutches, { folder: 'look', tile: 'jewelleries_accessories', phase: 'V1.2' });
  const f = readdirSync(join(WEB, '../../supabase/migrations')).find((x) => x.endsWith('_bridal_bags_and_clutches_service.sql'));
  assert.ok(f, 'the bag service migration is missing');
  const mig = readFileSync(join(WEB, '../../supabase/migrations', f!), 'utf8');
  assert.match(mig, /\('bridal_bags_clutches', 'look', 'jewelleries_accessories', 'V1\.2', NULL, FALSE, FALSE, FALSE, NULL, FALSE, FALSE, '\{\}'::TEXT\[\], 0\)/);
  assert.match(mig, /\('bridal_bags_clutches', 'Bridal bags & clutches'\)/);
  const code = mig.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');
  assert.doesNotMatch(code, /₱|price|centavos/i, 'a price was written into the taxonomy');
});

/** The fresh Cake Maker with one priced pick, so the quote has a line after the one price. */
function cakeShop(): CakeShopOptions {
  const o = cakeShopTemplate();
  o.display = { extraCentavos: 1_000 * 100 }; // SAMPLE extra
  return o;
}

// 💍 R5, the switch-on: the Toolkit's Jewellery Maker is the Ring Maker's tool, suggested to and served by exactly the
// five ruled jewellery services, and the registry names it (so readShopMakerOpen reads the shop's bought tool).
test('💍 every jewellery service: the Jewellery Maker is suggested and served; nothing else is', () => {
  const ring = MAKERS.find((m) => m.key === 'jewellery');
  assert.equal(ring?.tool, 'jewelry_tool', 'the Ring Maker is on sale as the Toolkit’s Jewellery Maker');
  const jewellery = tool('jewelry_tool');
  for (const kind of PLANNED_MAKER_SERVICES.jewellery) {
    assert.ok(suggestedFor(jewellery, [], [kind]), `${kind}: the Jewellery Maker is not suggested`);
    assert.ok(toolServedByCards(jewellery, [], [kind]), `${kind}: a card of this service does not serve the Jewellery Maker`);
  }
  for (const no of ['wedding_veil', 'bridal_bags_clutches', 'custom_made_shoes', 'wedding_cake', 'wedding_gown']) {
    assert.ok(!suggestedFor(jewellery, [], [no]) && !toolServedByCards(jewellery, [], [no]), `${no} does not get the Jewellery Maker`);
  }
});

// 💐 B3, owner 23 Dec 2026: "Put Bouquet on sale". The Toolkit's Bouquet Maker is suggested to, and served by, exactly
// the four ruled florist services, read from the one ruled list; nothing else gets it.
test('💐 every florist service: the Bouquet Maker is suggested and served; nothing else is', () => {
  assert.deepEqual([...BOUQUET_KINDS], PLANNED_MAKER_SERVICES.bouquet);
  const bouquet = SPECIALIZED_TOOLS.find((t) => t.key === 'bouquet_tool');
  assert.ok(bouquet, 'the Bouquet Maker is a widget');
  for (const kind of PLANNED_MAKER_SERVICES.bouquet) {
    assert.ok(isBouquetKind(kind), `${kind} opens the Bouquet Maker`);
    assert.ok(suggestedFor(bouquet!, [], [kind]), `${kind}: the Bouquet Maker is not suggested`);
    assert.ok(toolServedByCards(bouquet!, [], [kind]), `${kind}: a card of this service does not serve the Bouquet Maker`);
  }
  for (const no of ['wedding_cake', 'bridal_bags_clutches', 'custom_made_shoes', 'wedding_ring', 'stylist_decorator', null, undefined, '']) {
    assert.ok(!isBouquetKind(no as string | null), `${String(no)} does not open the Bouquet Maker`);
    if (no) assert.ok(!suggestedFor(bouquet!, [], [no]) && !toolServedByCards(bouquet!, [], [no]), `${no} does not get the Bouquet Maker`);
  }
});
