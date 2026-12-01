/**
 * the-service-cards-tab-is-the-list.test.ts — 🏷 THE SERVICE CARDS TAB (five tabs, owner 1 Dec 2026, "yes to all";
 * drawing `prototypes/supplier_five_tabs_2026-12-01` frames `cards` · `cards-empty` · `cards-gear`; brief § 4.4).
 *
 * Owner: *"ONLY the list of their service cards (plus adding one). Everything else is hidden."* Held as properties:
 *   1. `/vendor-dashboard/services` is a PAGE again: the route builder returns it, the old forward to `/shop` is gone,
 *      the console knows the segment, and the page draws the title, the ⚙, the shipped manager as a list, and ONE Add
 *      that opens the shipped maker.
 *   2. The list face is the shipped pieces: `ServiceCardItem layout="row"` + the shipped `toggleVendorServiceActive`
 *      switch (its gate unchanged), swipe-to-delete kept — and nothing else on the face: no medals, no locked medals,
 *      no "flat · assigned to You · Full reach" meta line, no reach tally.
 *   3. The row's one line: "From ₱…" from the search's own pricing function through `formatPhp`; an offline card says
 *      the first thing going online needs; never "₱0".
 *   4. Every ⚙ row is a door to something that ships (a page on disk, or a maker the Shop opens from its `?maker=`).
 *   5. The switch-only row draws no Edit and no Share — the row itself opens the maker.
 * Sabotage (1 Dec 2026, each run and reverted, each RED): `services: () => '/vendor-dashboard/shop'` in routes (1) ·
 * `<CardLockedMedals` dropped into the list face (2) · `From ${fromPhp}` without formatPhp (3) · a ⚙ row to
 * `/vendor-dashboard/nowhere` (4).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { routes } from '@/lib/routes';
import { legacyRedirectTarget } from '@/lib/legacy-redirects';
import { SUPPLIER_CONSOLE_SEGMENTS } from '@/lib/supplier-console-routes';
import { serviceCardListLine } from '@/lib/service-card-list-line';
import { serviceCardsGearRows } from '@/lib/service-cards-gear';
import { formatPhp } from '@/lib/php';
import { SETTINGS_ENTRY } from '@/lib/menu-settings';

const WEB = join(import.meta.dirname, '..', '..', '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

test('1 · /vendor-dashboard/services is the Service cards page — not a forward to the Shop', () => {
  assert.equal(routes.vendorDashboard.services(), '/vendor-dashboard/services');
  assert.equal(legacyRedirectTarget('/vendor-dashboard/services', '?saved=1'), null, 'the old forward to /shop is back');
  assert.ok(SUPPLIER_CONSOLE_SEGMENTS.has('services'), 'the console would 404 its own tab');
  const page = read('app/vendor-dashboard/services/page.tsx');
  assert.match(page, /export const metadata = \{ title: 'Service cards' \}/);
  assert.match(page, /<PageMasthead title=\{metadata\.title\} shown \/>/, 'the tab lost its title');
  assert.match(page, /<ServiceCardsGear rows=\{gearRows\} \/>/, 'the tab lost its ⚙');
  assert.match(page, /<VendorServicesManager search=\{search\} face="list" \/>/, 'the tab does not draw the shipped manager as its list');
  assert.equal((page.match(/<ActionButton\b/g) ?? []).length, 1, 'the tab draws more than its one Add');
  assert.match(page, /label="Add a service card"[\s\S]*?href=\{SERVICE_MAKER_HREF\}/, 'Add does not open the shipped maker');
  assert.equal(SETTINGS_ENTRY.services.live, true, 'the ⚙ is mounted but its entry says it is not');
  assert.match(read('app/vendor-dashboard/services/_components/service-cards-gear.tsx'), /<MenuSettingsButton menu="services"/);
});

test('2 · the list face is the shipped card pieces, and nothing else', () => {
  const m = read('app/vendor-dashboard/services/_components/services-manager.tsx');
  const list = m.slice(m.indexOf("{face === 'list' ? ("), m.indexOf(') : services.length === 0 ? ('));
  assert.ok(list.length > 500, 're-anchor: the list face moved');
  assert.match(list, /<ServiceCardItem[\s\S]*?layout="row"/, 'the list stopped using the shipped card item');
  assert.match(list, /action=\{toggleVendorServiceActive\}/, 'the switch is not the shipped toggle');
  assert.match(list, /remove=\{removeVendorServiceFromList\}/, 'swipe-to-delete left the list');
  assert.match(list, /<EmptyState Icon=\{Tag\} title="No service cards yet" blurb="Couples book from your cards\." readPermitted \/>/);
  for (const [bad, why] of [
    [/<CardLockedMedals\b/, 'locked-badge rows'],
    [/<CardBadgeRow\b/, 'medal rows'],
    [/data-card-meta|assigned to|paxLabel/, 'the "flat · assigned to You · Full reach" line'],
    [/reach\.label|reachTally/, 'the reach line'],
  ] as const) assert.doesNotMatch(list, bad, `the Service cards list draws ${why}`);
  // The reach tally is the Shop face's alone.
  assert.match(m, /if \(face === 'list'\) return null;\s*const tally = reachTally/, 'the reach tally draws on the list face');
  // The switch's gate is unchanged: going online still asks the publish gate.
  assert.match(read('app/vendor-dashboard/services/actions.ts'), /export async function toggleVendorServiceActive/);
});

test('3 · the row’s one line: From ₱ through formatPhp, an offline card says what it needs, never ₱0', () => {
  assert.equal(serviceCardListLine({ isActive: true, hasPhoto: true, fromPhp: 12000 }), `From ${formatPhp(12000)}`);
  assert.equal(serviceCardListLine({ isActive: false, hasPhoto: false, fromPhp: 12000 }), 'Add a photo to go online');
  assert.equal(serviceCardListLine({ isActive: false, hasPhoto: true, fromPhp: null }), 'Add a price to go online');
  assert.equal(serviceCardListLine({ isActive: true, hasPhoto: true, fromPhp: null }), 'No price set');
  assert.doesNotMatch(serviceCardListLine({ isActive: true, hasPhoto: true, fromPhp: null }), /₱\s*0/);
  const m = read('app/vendor-dashboard/services/_components/services-manager.tsx');
  assert.match(m, /fromPhp: serviceReach\(svc\)\.startsAtPhp/, 'the from-price is not the search’s own pricing function');
});

test('4 · every ⚙ row is a door to something that ships', () => {
  const pageOf = (href: string) => join(WEB, 'app', href.split(/[?#]/)[0]!.replace(/^\//, ''), 'page.tsx');
  const shopMakers = read('app/vendor-dashboard/shop/_components/shop-makers.tsx');
  const rows = serviceCardsGearRows({ bundles: true });
  assert.deepEqual(rows.map((r) => r.label), ['Bundles', 'Offers', 'Card forms', 'Payment plans', 'Categories', 'Trade requests', 'Tools']);
  for (const r of rows) {
    const maker = /\?maker=([a-z]+)/.exec(r.href)?.[1];
    if (maker) {
      assert.match(shopMakers, /params\.get\('maker'\)/, `${r.label}: the Shop no longer opens a maker from ?maker=`);
      assert.match(shopMakers, new RegExp(`'${maker}'`), `${r.label}: the Shop has no "${maker}" maker`);
      continue;
    }
    const store = /\/vendor-dashboard\/shop\/store\/([a-z_]+)$/.exec(r.href);
    if (store) {
      assert.ok(existsSync(join(WEB, 'app/vendor-dashboard/shop/store/[shelf]/page.tsx')), `${r.label}: no Toolkit shelf page`);
      continue;
    }
    assert.ok(existsSync(pageOf(r.href)), `${r.label} goes to ${r.href}, which has no page`);
  }
  // Categories opens the shipped panel under the list (the manager draws it for `?show=categories`, open, at #categories).
  const m = read('app/vendor-dashboard/services/_components/services-manager.tsx');
  assert.match(m, /face === 'shop' \|\| search\.show === 'categories'/, 'the Categories door opens nothing');
  assert.match(m, /id="categories"/);
  // Bundles only while bundles are on (the page answers 404 otherwise) — never a door to nothing.
  assert.ok(!serviceCardsGearRows({ bundles: false }).some((r) => r.key === 'bundles'), 'Bundles is a door with bundles off');
  assert.match(read('app/vendor-dashboard/services/page.tsx'), /serviceCardsGearRows\(\{ bundles: packageAuthoringEnabled\(\) \}\)/);
});

test('5 · the switch-only row draws no Edit and no Share — the row itself opens the maker', () => {
  const row = read('app/vendor-dashboard/services/_components/service-card-menu-row.tsx');
  assert.match(row, /\{switchOnly \? null : \(\s*<>\s*<ActionButton tone="neutral" icon=\{Pencil\}/, 'Edit draws on the switch-only row');
  assert.match(row, /\{share && !switchOnly \? \(/, 'the Share sheet mounts on the switch-only row');
  const item = read('app/vendor-dashboard/services/_components/service-card-item.tsx');
  assert.match(item, /<ServiceCardMenuRow \{\.\.\.row\} action=\{action\} save=\{save\} switchOnly \/>/);
  assert.match(read('app/vendor-dashboard/services/_components/service-card-list-face.tsx'), /<Link href=\{href\}/, 'the row face opens nothing');
});
