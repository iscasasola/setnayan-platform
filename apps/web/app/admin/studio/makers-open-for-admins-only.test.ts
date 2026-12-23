/**
 * 🛡 THE MAKERS OPEN FOR A SETNAYAN ADMIN AT ANY TIME, AND FOR NOBODY ELSE THROUGH THIS DOOR.
 *
 * Owner, 30 Nov 2026: *"allow admin account to access these makers anytime. Cake maker, Gown maker, shoe maker"* ·
 * *"setnayan Admin accounts. not supplier admin accounts. suppliers need to purchase these"* · *"and all future makers"*.
 *
 *   1. Admin › Studio › Makers is a wired Studio tab, and the Studio page asks `requireAdmin()` before it reads a thing.
 *   2. The gate itself: a staff admin profile passes; a supplier's shop admin (an ordinary account) does not, and is
 *      sent Home.
 *   3. The tab grants nothing to any shop: it calls no maker action, and the Cake Maker opens in `preview` (Send is
 *      off, and the send never leaves even if pressed), the Gown Maker without `send`.
 *   4. Suppliers still buy the makers: the Toolkit gate (`readShopSpecialToolOpen`) and `PAID_STORE_TOOLS` carry no
 *      admin bypass.
 *   5. The sample shop invents no price (no cake card). The Shoe Maker (owner, 20 Dec 2026) is in the app and opens
 *      for an admin, but is not on sale: no shop holds it, and its row says so. A prototype still has no door.
 *   6. ONE RULE FOR EVERY MAKER, NOW AND LATER: `canOpenMaker` (lib/makers.ts) lets a Setnayan admin into every maker
 *      built in the app — including one that is only just registered — and a shop only when it holds it.
 *   7. ONE DOOR: a maker's Toolkit gate is read nowhere except `readShopMakerOpen` (lib/makers.server.ts), and the
 *      admin tab draws its rows from `MAKERS` through `canOpenMaker` — no maker is hard-coded around the rule.
 *   8. THE BAG MAKER (owner, 21 Dec 2026: "make ring maker and other makers live"): in the app and sold as `bag_tool`;
 *      its admin preview is seeded with every pick in the catalog, in `preview`, and shows no price.
 *   9. THE BOUQUET MAKER, PHASE B1 (owner, 22 Dec 2026: "keep building the next versions of the makers"; specs
 *      BOUQUET_MAKER_PLAN_2026-12-22): in the app for a Setnayan admin ONLY — `tool: null`, so no shop can hold it,
 *      no Toolkit tool, no price row and no migration names it; its row says "Not on sale"; it opens on the sample
 *      florist in `preview`, sends and saves nothing, and shows no price.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { stripComments } from '@/lib/strip-comments';
import { isAdminProfile } from '@/lib/admin/admin-predicate';
import { PAID_STORE_TOOLS } from '@/lib/supplier-store';
import { MAKERS, canOpenMaker, type Maker } from '@/lib/makers';

const here = dirname(fileURLToPath(import.meta.url));
const web = join(here, '..', '..', '..');
const read = (rel: string) => stripComments(readFileSync(join(web, rel), 'utf8'));

const page = read('app/admin/studio/page.tsx');
const surface = read('app/admin/studio/_surfaces/makers-surface.tsx');
const designer = read('app/_components/cake-maker/cake-designer.tsx');

test('1 · Makers is a wired Studio tab behind requireAdmin', () => {
  assert.match(page, /'makers',/, 'makers is one of the Studio TABS');
  assert.match(page, /key: 'makers'[^}]*wired: true/, 'the rail draws the Makers tab, wired');
  assert.match(page, /tab === 'makers' \? \(\s*<MakersSurface viewer=\{\{ setnayanAdmin: true \}\} \/>/, 'the tab renders the Makers surface, as an admin');
  const gate = page.indexOf('await requireAdmin()');
  assert.ok(gate > 0, 'the Studio page asks requireAdmin');
  assert.ok(gate < page.indexOf('await searchParams'), 'requireAdmin runs before the page reads anything');
});

test('2 · a staff admin passes; a supplier shop admin does not and goes Home', () => {
  assert.equal(isAdminProfile({ account_type: 'admin' }), true);
  assert.equal(isAdminProfile({ is_internal: true }), true);
  assert.equal(isAdminProfile({ is_team_member: true }), true);
  // A supplier who is the "admin" of their own shop is an ordinary account to Setnayan.
  assert.equal(isAdminProfile({ account_type: 'vendor', is_internal: false, is_team_member: false }), false);
  assert.equal(isAdminProfile({ account_type: 'couple' }), false);
  assert.equal(isAdminProfile(null), false);
  const gate = read('lib/admin/require-admin.ts');
  assert.match(gate, /if \(!gate\.isAdmin\) redirect\(NOT_ADMIN_LANDING\)/, 'requireAdmin sends a non-admin away');
});

test('3 · the tab sends and saves nothing', () => {
  assert.doesNotMatch(surface, /cakeAction|gownAction|ringAction|cake-call|gown-call|ring-call|bagAction|bag-call|<ShoeDesigner[^>]*\bsend=|<RingDesigner[^>]*\bsend=/, 'no maker action from the admin tab');
  assert.match(surface, /<RingDesigner[^>]*\bpreview\b/, 'the Ring Maker opens in preview');
  assert.match(surface, /<CakeDesigner[^>]*\bseed=\{cakeSeed\}[^>]*\bpreview\b/, 'the Cake Maker opens seeded, in preview');
  assert.doesNotMatch(surface, /<GownDesigner[^>]*\bsend=/, 'the Gown Maker opens without send');
  assert.match(designer, /if \(preview \|\| overCap/, 'a preview press never sends');
  assert.match(designer, /\{preview \? \(\s*<ActionButton[^>]*label="Preview: sending is off"[^>]*disabled/, 'preview shows no Send');
});

test('4 · suppliers still buy the makers (no admin bypass in their gate)', () => {
  assert.ok((PAID_STORE_TOOLS as readonly string[]).includes('cake_tool'));
  assert.ok((PAID_STORE_TOOLS as readonly string[]).includes('attire_tool'));
  const gate = read('lib/paid-widget-open.server.ts');
  assert.doesNotMatch(gate, /is_admin|isAdmin|requireAdmin/, 'the Toolkit gate stays a purchase gate');
});

test('5 · the sample shop invents no price; the Shoe Maker opens for an admin and is on sale', async () => {
  const { cakePreviewRead, MAKER_PROTOTYPE_LINE, MAKER_NOT_ON_SALE_LINE } = await import('./_surfaces/makers-surface');
  const r = cakePreviewRead();
  assert.deepEqual(r.cards, [], 'no cake card, so no price');
  assert.deepEqual(r.photos, []);
  assert.equal(r.guests, null);
  assert.match(MAKER_PROTOTYPE_LINE, /Prototype only/);
  // Owner, 20 Dec 2026: "gown, cake, shoemaker, ring maker, bag maker" — the Shoe Maker is in the app, so an admin
  // opens it. Owner, 21 Dec 2026: "make ring maker and other makers live" — it is ON SALE (`tool: 'shoe_tool'`, its
  // price rows switched on by migration 20271388628040): a shop opens it only while it holds it. A prototype still has
  // no door.
  const shoe = MAKERS.find((m) => m.key === 'shoe');
  assert.equal(shoe?.built, 'app');
  assert.equal(shoe?.tool, 'shoe_tool', 'the Shoe Maker is on sale in the Toolkit');
  assert.equal(canOpenMaker({ setnayanAdmin: true }, shoe!), true);
  assert.equal(canOpenMaker({ setnayanAdmin: false, shopHolds: false }, shoe!), false);
  assert.equal(canOpenMaker({ setnayanAdmin: false, shopHolds: true }, shoe!), true, 'a shop that holds it opens it');
  const onSale = readFileSync(join(web, '..', '..', 'supabase', 'migrations', '20271388628040_shoe_maker_on_sale.sql'), 'utf8').replace(/--.*$/gm, '');
  for (const sku of ['vendor_tool_shoe_tool', 'vendor_tool_shoe_tool_year']) {
    assert.match(onSale, new RegExp(`SET is_active = TRUE,[\\s\\S]*?WHERE sku_code = '${sku}';`), `${sku} is switched on`);
  }
  assert.doesNotMatch(onSale, /price_php/, 'switching the Shoe Maker on names no price');
  assert.match(MAKER_NOT_ON_SALE_LINE, /Not on sale to shops yet/);
  assert.equal(canOpenMaker({ setnayanAdmin: true }, { ...shoe!, built: 'prototype' }), false, 'a prototype has no door, even for an admin');
  assert.match(surface, /m\.built === 'prototype' \? MAKER_PROTOTYPE_LINE/);
});

test('6 · one rule: an admin opens every in-app maker, and any maker registered later', () => {
  assert.ok(MAKERS.length >= 3);
  for (const m of MAKERS) {
    const inApp = m.built === 'app';
    assert.equal(canOpenMaker({ setnayanAdmin: true }, m), inApp, `${m.title}: an admin opens it iff it is in the app`);
    assert.equal(canOpenMaker({ setnayanAdmin: false }, m), false, `${m.title}: nobody else without the shop holding it`);
    assert.equal(canOpenMaker({ setnayanAdmin: false, shopHolds: false }, m), false, `${m.title}: a shop that has not bought it`);
    assert.equal(canOpenMaker({ setnayanAdmin: false, shopHolds: true }, m), inApp, `${m.title}: a shop that bought it`);
  }
  // A maker nobody has built yet: registering it is all it takes for an admin to get in.
  const future = { key: 'cake', title: 'Some future maker', built: 'app', tool: null } as unknown as Maker;
  assert.equal(canOpenMaker({ setnayanAdmin: true }, future), true);
  assert.equal(canOpenMaker({ setnayanAdmin: false }, future), false);
});

function sources(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(join(web, dir))) {
    const rel = `${dir}/${name}`;
    if (name === 'node_modules' || name === '.next' || rel === 'app/dev') continue;
    if (statSync(join(web, rel)).isDirectory()) sources(rel, out);
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(rel);
  }
  return out;
}

test('7 · one door: no maker gate is read around the shared rule', () => {
  const makerTools = MAKERS.map((m) => m.tool).filter((t): t is NonNullable<typeof t> => t != null);
  const offenders: string[] = [];
  for (const rel of [...sources('app'), ...sources('lib')]) {
    if (rel === 'lib/makers.server.ts' || rel === 'lib/paid-widget-open.server.ts') continue;
    const src = read(rel);
    for (const call of src.matchAll(/readShopSpecialToolOpen\(([^)]*)\)/g)) {
      const args = call[1]!;
      // A literal tool that is not a maker is some other paid widget (the Song bank) — not ours to route.
      const literal = args.match(/'([a-z_0-9]+)'/g)?.map((x) => x.slice(1, -1)) ?? [];
      if (literal.some((t) => (makerTools as string[]).includes(t)) || !literal.some((t) => (PAID_STORE_TOOLS as readonly string[]).includes(t))) {
        offenders.push(`${rel}: readShopSpecialToolOpen(${args.trim()})`);
      }
    }
    for (const t of makerTools) if (new RegExp(`vendor_store_tool_open[\\s\\S]{0,200}'${t}'`).test(src)) offenders.push(`${rel}: vendor_store_tool_open with '${t}'`);
  }
  assert.deepEqual(offenders, [], 'read a maker\'s gate through readShopMakerOpen (lib/makers.server.ts), never around it');

  assert.match(read('lib/makers.server.ts'), /canOpenMaker\(/, 'the shop door asks the one rule');
  assert.match(read('lib/cake-maker.server.ts'), /readShopCakeToolOpen[\s\S]{0,200}readShopMakerOpen\(admin, vendorProfileId, 'cake'/);
  assert.match(read('lib/gown-maker.server.ts'), /readShopGownToolOpen[\s\S]{0,200}readShopMakerOpen\(admin, vendorProfileId, 'gown'/);
  assert.match(read('lib/ring-maker.server.ts'), /readShopRingToolOpen[\s\S]{0,200}readShopMakerOpen\(admin, vendorProfileId, 'jewellery'/);
  assert.match(read('lib/bag-maker.server.ts'), /readShopBagToolOpen[\s\S]{0,200}readShopMakerOpen\(admin, vendorProfileId, 'bag'/);
  assert.match(surface, /MAKERS\.map\(/, 'the admin tab draws every registered maker');
  assert.match(surface, /const can = canOpenMaker\(viewer, m\)/, 'and opens each through the one rule');
  assert.doesNotMatch(surface, /title="(Cake|Gown|Shoe|Ring|Jewellery|Bag) Maker"/, 'no maker hard-coded beside the registry');
});

test('8 · the Bag Maker is in the app, sold as bag_tool, and its admin preview shows no price and sends nothing', async () => {
  // Owner, 21 Dec 2026: "make ring maker and other makers live".
  const bag = MAKERS.find((m) => m.key === 'bag');
  assert.equal(bag?.built, 'app');
  assert.equal(bag?.tool, 'bag_tool');
  assert.ok((PAID_STORE_TOOLS as readonly string[]).includes('bag_tool'));
  assert.equal(canOpenMaker({ setnayanAdmin: true }, bag!), true);
  assert.equal(canOpenMaker({ setnayanAdmin: false, shopHolds: false }, bag!), false);
  const { bagPreviewRead } = await import('./_surfaces/makers-surface');
  const r = bagPreviewRead();
  assert.equal(r.gown, null);
  assert.deepEqual(r.mood, []);
  assert.doesNotMatch(JSON.stringify(r), /centavos/, 'the preview read carries no price');
  assert.match(surface, /<BagDesigner[^>]*\bseed=\{bagSeed\}[^>]*\bpreview\b/, 'the Bag Maker opens seeded, in preview');
  const bagDesigner = read('app/_components/bag-maker/bag-designer.tsx');
  assert.match(bagDesigner, /if \(preview \|\| checks\.blocks\.length/, 'a preview press never sends');
  assert.match(bagDesigner, /\{preview \? \(\s*<ActionButton[^>]*label="Preview: sending is off"[^>]*disabled/, 'preview shows no Send');
});

test('9 · the Bouquet Maker is on sale (B3): an admin opens it, a shop opens it only while it holds it', async () => {
  // Owner, 22 Dec 2026: "keep building the next versions of the makers" — B1/B2 built the designer, the florist's
  // library and the chat doors. Owner, 23 Dec 2026: "Put Bouquet on sale" — B3 names its Toolkit tool and switches on
  // its two stored price rows (the Shoe, Bag and Jewellery makers' way), naming no amount.
  const bouquet = MAKERS.find((m) => m.key === 'bouquet');
  assert.equal(bouquet?.built, 'app');
  assert.equal(bouquet?.tool, 'bouquet_tool', 'B3: the Bouquet Maker is on sale in the Toolkit');
  assert.equal(canOpenMaker({ setnayanAdmin: true }, bouquet!), true, 'a Setnayan admin opens it');
  assert.equal(canOpenMaker({ setnayanAdmin: false, shopHolds: true }, bouquet!), true, 'a shop that holds it opens it');
  assert.equal(canOpenMaker({ setnayanAdmin: false, shopHolds: false }, bouquet!), false, 'a shop that does not hold it does not');
  assert.ok((PAID_STORE_TOOLS as readonly string[]).includes('bouquet_tool'), 'the Toolkit sells the Bouquet Maker');
  // Its two price rows were stored OFF on 1 Dec 2026 (migration 20271373136246); 20271390968424 switches them on and
  // names no price, so the stored amounts stand.
  const dir = join(web, '..', '..', 'supabase', 'migrations');
  const stored = readFileSync(join(dir, '20271373136246_maker_prices_reset_and_four_makers_priced.sql'), 'utf8');
  for (const sku of ['vendor_tool_bouquet_tool', 'vendor_tool_bouquet_tool_year']) {
    assert.match(stored, new RegExp(`\\('${sku}',[^\\n]*'custom_addon', FALSE,`), `${sku} was stored off`);
  }
  const onSale = readFileSync(join(dir, '20271390968424_bouquet_maker_on_sale.sql'), 'utf8').replace(/--.*$/gm, '');
  for (const sku of ['vendor_tool_bouquet_tool', 'vendor_tool_bouquet_tool_year']) {
    assert.match(onSale, new RegExp(`SET is_active = TRUE,[\\s\\S]*?WHERE sku_code = '${sku}';`), `${sku} is switched on`);
  }
  assert.doesNotMatch(onSale, /price_php/, 'switching the Bouquet Maker on names no price');
  // The admin row's line follows `tool`, and the preview sends nothing and carries no price.
  assert.match(surface, /m\.tool \? MAKERS_PREVIEW_LINE : MAKER_NOT_ON_SALE_LINE/);
  const { bouquetPreviewRead } = await import('./_surfaces/makers-surface');
  const r = bouquetPreviewRead();
  assert.equal(r.logoUrl, null);
  assert.deepEqual(r.mood, [], 'the preview reads no couple');
  assert.ok(r.offer.flowers.length > 0 && r.offer.shapes.length > 0, 'the sample library is the whole catalogue');
  assert.doesNotMatch(JSON.stringify(r), /centavos|price|₱/i, 'the preview read carries no price');
  assert.match(surface, /<BouquetDesigner[^>]*\bseed=\{bouquetSeed\}[^>]*\bpreview\b/, 'the Bouquet Maker opens seeded, in preview');
  // The designer: Send is off in a preview; it reaches the server only through the one action (no direct writes).
  const designer = read('app/_components/bouquet-maker/bouquet-designer.tsx');
  assert.match(designer, /<ActionButton[^>]*label="Preview: sending is off"[^>]*disabled/, 'its preview shows Send off');
  assert.match(designer, /if \(preview \|\| checks\.blocks\.length/, 'a preview sends');
  assert.match(designer, /off: preview \|\| seed != null/, 'a preview keeps a draft');
  assert.doesNotMatch(designer, /supabase|fetch\(|localStorage|sendChatMessage/, 'the designer writes around the action');
  // Every chat door asks the server, and the server's one gate says yes only while the shop holds the tool.
  assert.match(read('lib/bouquet-maker.server.ts'), /readShopMakerOpen\(admin, vendorProfileId, 'bouquet', eventId\)/);
});
