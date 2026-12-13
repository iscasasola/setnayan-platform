/**
 * the-scanner-door-opens-the-scanner.test.ts — B4 from the live walk (testnayan4, prod 9 Dec 2026): NO supplier could
 * turn the scanner on. Toolkit › Scanner › Open and Where it works › On its own both went to `/vendor-dashboard/shop?
 * tool=scanner#tools`, and Shop's old `#tools` anchor sends that to the Toolkit — a loop. The only mount of the
 * Scanner's lines (`ToolBody` in `shop-makers.tsx`, through `ShopMakerOver`) passed `scanners={null}`, so even a
 * reached panel said "Couldn't load". `supplier_scan_settings` had 0 rows in production.
 *
 * The door now is `?maker=scanner`: Shop mounts the shipped maker over its face, the lines are READ ON THE SERVER
 * (`readShopScannerLines`: the shop's services + their saved settings, a refused read = null, said so), and the panel
 * opens on arrival with one `ServiceScannerPick` per service — Off · Once · Ordered → Received … plus the stub line,
 * saved by the shipped `supplierScan` op under the shop's own RLS (`tests/db/a-shop-turns-its-scanner-on.db.test.ts`).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { routes } from '@/lib/routes';
import { WIDGETS_OPEN_OVER_SHOP, storeToolOf, widgetOwnHref, widgetPlaces } from '@/lib/supplier-store';
import { scannerLinesOf } from '@/lib/supplier-scan';
import { OLD_SHOP_ANCHORS, oldShopDoor } from './_components/shop-sections';

const here = dirname(fileURLToPath(import.meta.url));
const read = (...p: string[]) => stripComments(readFileSync(join(here, ...p), 'utf8'));
const page = read('page.tsx');
const over = read('_components', 'shop-maker-over.tsx');
const makers = read('_components', 'shop-makers.tsx');
const views = read('store', '_components', 'store-views.tsx');
const serverRead = stripComments(readFileSync(join(here, '..', '..', '..', 'lib', 'supplier-scan.server.ts'), 'utf8'));

test('both Scanner doors land on ?maker=scanner — never the #tools anchor that loops to the Toolkit', () => {
  const door = widgetOwnHref('scanner');
  assert.equal(door, routes.vendorDashboard.shop.maker('scanner'));
  assert.equal(door, '/vendor-dashboard/shop?maker=scanner');
  assert.doesNotMatch(door, /#tools|tool=/, 'the Scanner door is the old looping address again');
  // Why the old one looped: Shop's `#tools` is an old anchor that lands on the Toolkit.
  assert.equal(OLD_SHOP_ANCHORS.tools, routes.vendorDashboard.shop.store.index());
  // Shop does not forward ?maker=scanner anywhere (it is not an old address).
  assert.equal(oldShopDoor({ maker: 'scanner' }), null);
  // Toolkit › Your widgets › Open and the item page's Where it works › On its own read the same door.
  assert.match(views, /export function toolOpenHref\(key: string\): string \{\s*return widgetOwnHref\(key\);/);
  const own = widgetPlaces(storeToolOf('scanner')!).find((p) => p.key === 'own');
  assert.equal(own?.href, door);
});

test('Shop mounts the maker for ?maker=scanner and reads the real lines on the server — never null by hand', () => {
  // 9 Dec 2026: the keys spread `WIDGETS_OPEN_OVER_SHOP` (every widget whose panel opens over Shop, `each-widget-opens-its-own-maker`).
  assert.match(over, /SHOP_MAKER_KEYS = \[[^\]]*\.\.\.WIDGETS_OPEN_OVER_SHOP\] as const/, '?maker=scanner opens nothing over Shop');
  assert.ok((WIDGETS_OPEN_OVER_SHOP as readonly string[]).includes('scanner'));
  assert.match(page, /shopMakerAsked\(sp\) \? \(\s*<Suspense fallback=\{null\}>\s*<ShopMakerOver sp=\{sp\} \/>/);
  assert.match(over, /sp\.maker === 'scanner' \? readShopScannerLines\(supabase, vendorId\)/, 'the Scanner lines are not read');
  assert.match(over, /const \[own, app, scanners, booked\] = await Promise\.all\(\[ownRead, appRead, scannersRead, bookedRead\]\)/, 'one wait for every read');
  assert.match(over, /<ShopMakers overOnly scanners=\{scanners\}/, 'the lines never reach the panel');
  assert.doesNotMatch(over, /scanners=\{null\}/, 'the Scanner is handed null again: no shop can turn it on');
});

test('the panel opens on arrival with one ServiceScannerPick per service; closing clears the address', () => {
  assert.match(makers, /opensOverShop\(inUrl\) \? inUrl :/, '?maker=scanner does not open the Scanner panel');
  assert.match(makers, /if \(opensOverShop\(inUrl\)\) go\(null\)/, 'closing leaves ?maker=scanner in the address');
  const body = makers.slice(makers.indexOf('function ToolBody('));
  assert.match(body, /tool\.door\.kind === 'scanner'/);
  assert.match(body, /scanners === null \?[\s\S]*Couldn&rsquo;t load your scanners/, 'a refused read must say so');
  assert.match(
    body,
    /<ServiceScannerPick coverageId=\{s\.coverageId\} serviceLabel=\{s\.label\} initial=\{s\.choice\} initialLine=\{s\.stubLine\} \/>/,
  );
});

test('the server read is honest and builds the lines from the shop’s services and saved settings', () => {
  const fn = serverRead.slice(serverRead.indexOf('export async function readShopScannerLines('));
  assert.match(fn, /\.from\('vendor_coverages'\)\.select\('id, canonical_service'\)\.eq\('vendor_profile_id', vendorProfileId\)/);
  assert.match(fn, /readShopScanSettings\(supabase, vendorProfileId\)/);
  assert.match(fn, /if \(cov\.error\) \{[\s\S]*?return null;/, 'a refused services read must be null');
  assert.match(fn, /if \(settings === null\) return null;/, 'a refused settings read must be null, never a list of Offs');

  const lines = scannerLinesOf(
    [
      { id: 7, label: 'Photo booth' },
      { id: 9, label: 'Catering' },
      { id: 11, label: 'Lights' },
    ],
    new Map([
      [7, { enabled: true, mode: 'once', stubLine: 'Smile wide!' }],
      [9, { enabled: true, mode: 'ordered_received', stubLine: null }],
      [11, { enabled: false, mode: 'once', stubLine: null }],
    ]),
  );
  assert.deepEqual(lines, [
    { coverageId: 7, label: 'Photo booth', choice: 'once', stubLine: 'Smile wide!' },
    { coverageId: 9, label: 'Catering', choice: 'ordered_received', stubLine: null },
    { coverageId: 11, label: 'Lights', choice: 'off', stubLine: null },
  ]);
  // A service with nothing saved yet (prod had 0 rows): Off, an empty line the supplier can fill.
  assert.deepEqual(scannerLinesOf([{ id: 3, label: 'Mobile bar' }], new Map()), [{ coverageId: 3, label: 'Mobile bar', choice: 'off', stubLine: null }]);
});

test('🍩 a dead end names its way out: the day-of "No scanner" line opens the Scanner, and no service opens Your services', () => {
  // Day-of stubs walk (13 Dec 2026): the Hub's Scanner view said "set once per service, under Shop › Services" with
  // nothing to press, and the Scanner panel's empty list said "Add a service first" with nothing to press.
  const hub = stripComments(
    readFileSync(join(here, '..', 'on-the-day', 'live', '[eventId]', '_components', 'event-hub-views.tsx'), 'utf8'),
  );
  const empty = hub.slice(hub.indexOf('data-event-hub-no-scanner'));
  assert.match(empty, /<HubDoorRow href=\{widgetOwnHref\('scanner'\)\}/, 'the "No scanner" line has no door to the Scanner');
  const noService = makers.slice(makers.indexOf('data-scanner-no-service'));
  assert.match(noService.slice(0, 600), /href=\{routes\.vendorDashboard\.services\(\)\}/, '"Add a service first" has no door');
});
