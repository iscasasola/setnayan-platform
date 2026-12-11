/**
 * 🔒 SHOP › YOUR SERVICES IS ONE LIST (Build 3 Lane E items 5–7; owner 9 Nov).
 *   1 · No Coverage · Service cards · Tools picker (`ManagerTabs` is gone) — *"They are all services"*.
 *   2 · Bundles FIRST, then the cards grouped Group › Category (the one taxonomy's path, never typed).
 *   3 · ONE add control with exactly two choices — New bundle · New service — in the head and in the thumb row; no
 *       "Add a service or coverage" dropdown, no "+ Add a service" link.
 *   4 · The head compresses into one sticky row, on the house 0.7 s motion token (no hand-typed duration).
 *   5 · Every tool the old Tools view held keeps a home (the ledger is the PR's; here: none is left drawn on this page).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const SUPPLIER = join(process.cwd(), 'app/vendor-dashboard');
const read = (rel: string) => stripComments(readFileSync(join(SUPPLIER, rel), 'utf8'));
const MANAGER = read('services/_components/services-manager.tsx');
// RE-AIMED (five tabs, 1 Dec 2026): the list left the Shop face for the Service cards tab (builder A's page). What the
// list itself holds stays pinned here; the order on its page (bundles first, the Add a service tile) is that page's to pin.
const PAGE = read('shop/page.tsx');
const FACE = read('shop/_components/shop-cover.tsx');
// 🔁 RE-AIMED (five tabs, owner 1 Dec 2026; drawing `supplier_five_tabs_2026-12-01` frames `cards` · `cards-gear`): the
// Shop's services head (sticky "Your bundles and services" + its New bundle · New service menu) and its thumb row were
// retired with the list's move — the Service cards tab is the house masthead + ⚙ in one row, the list, and ONE Add in
// the thumb row. New bundle is the ⚙'s Bundles door (Build a package) and the bundles' own empty state.
const TAB = read('services/page.tsx');
const EXISTS = (rel: string) => existsSync(join(SUPPLIER, rel));

test('1 · no section picker — one list', () => {
  assert.ok(!existsSync(join(SUPPLIER, 'services/_components/manager-tabs.tsx')), 'the Coverage · Service cards · Tools picker is back');
  assert.doesNotMatch(MANAGER, /<ManagerTabs\b|label: 'Coverage'|label: 'Tools'|label: 'Service cards'/);
  assert.doesNotMatch(MANAGER, /specialistToolsForCategories|Specialist tools/, 'the per-shop Tools view is back on Shop');
});

test('2 · bundles first, then services grouped Group › Category', () => {
  const at = (re: RegExp) => PAGE.search(re);
  assert.ok(at(/<ShopServicesHead\b|<ShopBundles\b|<VendorServicesManager\b/) < 0, 'the list is back on the Shop face');
  assert.match(MANAGER, /const groupLabelOf = /);
  assert.match(MANAGER, /coverageLabels\.pathLabel\(/, 'the group is not read from the one taxonomy');
  assert.match(MANAGER, /data-shop-card-group-label=""/);
});

// Store drawing v10 (owner 23 Nov 2026): the thumb row's ＋ left; Services ends in its own "Add a service" tile instead.
test('3 · one Add a service card on the tab; New bundle stays reachable; the old add doors stay gone', () => {
  assert.ok(!EXISTS('shop/_components/shop-services-head.tsx') && !EXISTS('shop/_components/shop-services-thumb.tsx'), 'a second add door (the old head / thumb) is back');
  assert.equal((TAB.match(/<ActionButton\b/g) ?? []).length, 1, 'the tab draws more than one Add');
  assert.match(TAB, /label="Add a service card"[\s\S]*?href=\{SERVICE_MAKER_HREF\}/, 'the tab’s Add does not open the shipped maker');
  // New bundle: the ⚙'s Bundles door lands on Your packages and its "Build a package"; an empty Bundles section offers it too.
  const GEAR = stripComments(readFileSync(join(process.cwd(), 'lib/service-cards-gear.ts'), 'utf8'));
  assert.match(GEAR, /key: 'bundles', label: 'Bundles', href: '\/vendor-dashboard\/packages'/, 'the ⚙ lost its Bundles door');
  assert.match(read('packages/page.tsx'), /label="Build a package"\s*href="\/vendor-dashboard\/packages\/new\?from=packages"/, 'Your packages lost its Build a package');
  assert.match(read('shop/_components/shop-bundles.tsx'), /label="New bundle" href=\{NEW_BUNDLE_HREF\}/, 'an empty Bundles section lost its New bundle');
  // The tile is the house's NewThingTile, ghost layout (collection-card.tsx): the dashed frame drawn once, not by hand.
  assert.doesNotMatch(PAGE + FACE, /data-shop-service-add=""/, 'the Add a service tile is back on the Shop face');
  assert.doesNotMatch(MANAGER + PAGE, /Add a service or coverage|data-shop-add-service=""/, 'the old add doors are back');
  assert.doesNotMatch(MANAGER, />\s*Add a service\s*</, 'the "+ Add a service" link is back in the list');
});

test('4 · the list has no title row and no hand-made sticky head — the ⚙ rides the thumb row', () => {
  // RE-AIMED (five tabs): the compressing sticky head was the Shop's way to title a list mid-page. RE-AIMED again (owner
  // 11 Dec 2026, his 21 Aug rule): no title row at all — the h1 is screen-reader-only and the ⚙ rides the tab's one
  // control row, the thumb row.
  const head = TAB.slice(0, TAB.indexOf('<VendorServicesManager'));
  assert.match(head, /<PageMasthead title=\{metadata\.title\} \/>/, 'the tab lost its (screen-reader) h1');
  assert.doesNotMatch(head, /data-first-row=""/, 'a title row is back');
  assert.match(TAB, /<ServiceCardsThumb\s+gear=\{<ServiceCardsGear rows=\{gearRows\} \/>\}/, 'the ⚙ does not ride the thumb row');
  assert.doesNotMatch(TAB + MANAGER, /data-shop-services-head|sticky top-11/, 'a hand-made sticky services head is back');
  assert.doesNotMatch(TAB, /\b\d{3,4}ms\b/, 'a hand-typed duration');
});

test('5 · the services list draws its "Tools on every event" line, and the Tools view is gone', () => {
  assert.match(MANAGER, /Tools on every event · /);
  assert.match(MANAGER, /toolsByCoverage\?: Readonly<Record<number, string>>;/, 'the list no longer takes its tools line');
});
