/**
 * the-service-cards-tab-is-the-list.test.ts — 🏷 THE SERVICE CARDS TAB (five tabs, owner 1 Dec 2026, "yes to all";
 * drawing `prototypes/supplier_five_tabs_2026-12-01` frames `cards` · `cards-empty` · `cards-gear`; brief § 4.4).
 *
 * Owner: *"ONLY the list of their service cards (plus adding one). Everything else is hidden."* Held as properties:
 *   1. `/vendor-dashboard/services` is a PAGE again: the route builder returns it, the old forward to `/shop` is gone,
 *      the console knows the segment, and the page draws the title, the ⚙, the shipped manager as a list, and ONE Add
 *      that opens the shipped maker.
 *   2. Each card is the ACTUAL service card (owner 1 Dec: "service cards need to show the actual service cards
 *      template"): the couple's own `ServiceCardView` inside the shipped `ServiceCardItem`, with its one row (Edit ·
 *      Share · the shipped `toggleVendorServiceActive` switch, its gate unchanged) and swipe-to-delete — and nothing else
 *      under it: no category headings, no medals, no locked medals, no "flat · assigned to You · Full reach" line, no
 *      reach tally. Only the plan's hold line stays (an honest state).
 *   3. Every ⚙ row is a door to something that ships (a page on disk, or a maker the Shop opens from its `?maker=`).
 * Sabotage (1 Dec 2026, each run and reverted, each RED): `services: () => '/vendor-dashboard/shop'` in routes (1) ·
 * the medal row drawn on the list face (2).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { routes } from '@/lib/routes';
import { legacyRedirectTarget } from '@/lib/legacy-redirects';
import { SUPPLIER_CONSOLE_SEGMENTS } from '@/lib/supplier-console-routes';
import { serviceCardsGearRows } from '@/lib/service-cards-gear';
import { SETTINGS_ENTRY } from '@/lib/menu-settings';

const WEB = join(import.meta.dirname, '..', '..', '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

test('1 · /vendor-dashboard/services is the Service cards page — not a forward to the Shop', () => {
  assert.equal(routes.vendorDashboard.services(), '/vendor-dashboard/services');
  assert.equal(legacyRedirectTarget('/vendor-dashboard/services', '?saved=1'), null, 'the old forward to /shop is back');
  assert.ok(SUPPLIER_CONSOLE_SEGMENTS.has('services'), 'the console would 404 its own tab');
  const page = read('app/vendor-dashboard/services/page.tsx');
  assert.match(page, /export const metadata = \{ title: 'Service cards' \}/);
  assert.match(page, /<PageMasthead title=\{metadata\.title\} \/>/, 'the tab lost its (screen-reader) h1');
  assert.match(page, /gear=\{<ServiceCardsGear rows=\{gearRows\} \/>\}/, 'the tab lost its ⚙');
  assert.match(page, /<VendorServicesManager search=\{search\} face="list" \/>/, 'the tab does not draw the shipped manager as its list');
  assert.equal((page.match(/<ActionButton\b/g) ?? []).length, 1, 'the tab draws more than its one Add');
  assert.match(page, /label="Add a service card"[\s\S]*?href=\{SERVICE_MAKER_HREF\}/, 'Add does not open the shipped maker');
  assert.equal(SETTINGS_ENTRY.services.live, true, 'the ⚙ is mounted but its entry says it is not');
  assert.match(read('app/vendor-dashboard/services/_components/service-cards-gear.tsx'), /<MenuSettingsButton menu="services"/);
});

test('2 · each card is the actual service card and its row — and nothing else under it', () => {
  const m = read('app/vendor-dashboard/services/_components/services-manager.tsx');
  // The cards are drawn ONCE for both faces: the couple's own card + the shipped row.
  assert.equal((m.match(/<ServiceCardItem\b/g) ?? []).length, 1, 'the Service cards tab draws its cards with a second copy');
  assert.match(m, /<ServiceCardView\b[\s\S]*?footer=\{<ServiceCardItemFooter \/>\}/, 'the card is not the couple’s own ServiceCardView');
  assert.match(m, /action=\{toggleVendorServiceActive\}/, 'the switch is not the shipped toggle');
  assert.match(m, /remove=\{removeVendorServiceFromList\}/, 'swipe-to-delete left the cards');
  assert.match(m, /\{showCovHeader && face === 'shop' \? \(/, 'the category headings draw on the Service cards tab');
  // Under the card on the list face: only the plan's hold.
  const at = m.indexOf('below={');
  const below = m.slice(at, m.indexOf('cardBadges.kind', at));
  assert.ok(below.length > 100, 're-anchor: the list face’s "below" moved');
  for (const [bad, why] of [
    [/<CardLockedMedals\b/, 'locked-badge rows'],
    [/<CardBadgeRow\b/, 'medal rows'],
    [/data-card-meta|assigned to|paxLabel/, 'the "flat · assigned to You · Full reach" line'],
    [/reach\.label/, 'the reach line'],
  ] as const) assert.doesNotMatch(below, bad, `the Service cards tab draws ${why}`);
  assert.match(below, /data-plan-hold="held"/, 'the plan’s hold is hidden on the Service cards tab');
  assert.match(m, /if \(face === 'list'\) return null;\s*const tally = reachTally/, 'the reach tally draws on the Service cards tab');
  assert.match(m, /<EmptyState Icon=\{Tag\} title="No service cards yet" blurb="Couples book from your cards\." readPermitted \/>/);
  assert.match(read('app/vendor-dashboard/services/actions.ts'), /export async function toggleVendorServiceActive/);
});

test('3 · every ⚙ row is a door to something that ships', () => {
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

test('4 · search, Show and Sort came with the list — behind the tab’s ONE Show & sort round, never a loose row', () => {
  // Controller, 1 Dec 2026 (drawing frame `cards`: the list's filter is status and sort): the Shop thumb row's search and
  // Show/Sort were carried over, not lost — search in the thumb row's field; Show (All · Live · Hidden) and Sort (As listed
  // · Name) in the house Show & sort sheet, the Clients pattern. Narrowing stays in place: no request.
  const page = read('app/vendor-dashboard/services/page.tsx');
  // + the tab's ⚙ (owner 11 Dec 2026: no title row, so the ⚙ rides this, the tab's one control row).
  assert.match(page, /<SupplierThumbRow[\s\S]*?row=\{\s*<ServiceCardsThumb\s+gear=\{<ServiceCardsGear rows=\{gearRows\} \/>\}\s+add=\{\s*<ActionButton[\s\S]*?label="Add a service card"/, 'the tab’s thumb row is not search · Show & sort · ⚙ · Add');
  assert.match(page, /data-shop-cards-none=""/, 'a search that finds nothing says nothing');
  const t = read('app/vendor-dashboard/services/_components/service-cards-thumb.tsx');
  assert.match(t, /field=\{\{\s*placeholder: 'Search services'/, 'the search left the tab');
  assert.match(t, /<SortFace on=\{on\} \/>[\s\S]*?<ShowSortSheet\b/, 'Show and Sort are not behind the one Show & sort round');
  assert.equal((t.match(/<ChosenRow\b/g) ?? []).length, 2, 'the sheet holds more (or fewer) than Show and Sort');
  assert.match(t, /\{ key: 'all', label: 'All' \},\s*\{ key: 'live', label: 'Live' \},\s*\{ key: 'hidden', label: 'Hidden' \}/);
  assert.match(t, /\{ key: 'listed', label: 'As listed' \},\s*\{ key: 'name', label: 'Name' \}/);
  assert.match(t, /document\.querySelector<HTMLElement>\('\[data-shop-card-list\]'\)/, 'the narrowing no longer works on the drawn list');
  assert.doesNotMatch(t, /fetch\(|router\.(push|replace)|useRouter/, 'a search or a pick asks the server');
  // …and the list still carries what the narrowing reads.
  const item = read('app/vendor-dashboard/services/_components/service-card-item.tsx');
  assert.match(item, /data-shop-card-live=\{live \? '1' : '0'\}/);
  assert.match(item, /data-shop-card-name=\{nameLower\}/);
});
