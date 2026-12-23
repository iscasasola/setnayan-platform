/**
 * each-widget-opens-its-own-maker.test.ts — 🔒 EVERY WIDGET'S "OPEN" LANDS ON ITS OWN HOME, NEVER BACK ON THE TOOLKIT.
 *
 * The same loop as B4 (`the-scanner-door-opens-the-scanner.test.ts`), for every widget: Toolkit › <widget> › Open and
 * the item page's Where it works › On its own went to `/vendor-dashboard/shop?tool=<key>#tools`. Shop's old `#tools`
 * anchor (`OLD_SHOP_ANCHORS.tools`) lands on the Toolkit, and the Shop face no longer draws Your widgets, so the panel
 * the `?tool=` asked for was never mounted: Open went round in a circle (controller, 9 Dec 2026).
 *
 * Now each widget's home comes from its own door (`widgetOwnHref`):
 *   · Scanner · Cake Maker · Attire Maker, and every widget that runs on booked events (`per_event`: Song Desk, Run of
 *     show, Headcount…; `client_page`: Production sheet, Hand over, Seat plan) → `/vendor-dashboard/shop?maker=<key>`:
 *     Shop mounts that widget's panel over its face, open on arrival. The booked-events panels get the shop's booked
 *     days, read in `shop-maker-over.tsx` (before this, nothing passed `booked`, so they could only say "Couldn't load");
 *   · a `page` widget (Song bank, Spaces, Papic challenge, 3D plan) → its own page;
 *   · a `day_console` widget (Shot list, Issues log) → On the day, where it sits with each booked event.
 *
 * Each href is checked against a route that exists on disk, is not forwarded by Shop's old-address doors, and opens
 * that widget. SABOTAGE (seen red, 9 Dec): `widgetOwnHref` put back to `?tool=<key>#tools` → every widget's test fails;
 * `per_event`/`client_page` dropped from the over-Shop doors → their tests fail; the booked read taken out of
 * `shop-maker-over.tsx` → "the booked-events panels get the booked days" fails; `opensOverShop(inUrl)` put back to
 * `inUrl === 'scanner'` in `shop-makers.tsx` → "opens on arrival" fails.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { routes } from '@/lib/routes';
import { SPECIALIZED_TOOLS } from '@/lib/specialized-tools';
import { WIDGETS_OPEN_OVER_SHOP, needsBookedDays, storeToolOf, widgetOwnHref, widgetPlaces } from '@/lib/supplier-store';
import { OLD_SHOP_ANCHORS, oldShopDoor } from './_components/shop-sections';

const here = dirname(fileURLToPath(import.meta.url));
const APP = join(here, '..', '..');
const read = (...p: string[]) => stripComments(readFileSync(join(here, ...p), 'utf8'));
const makers = read('_components', 'shop-makers.tsx');
const views = read('store', '_components', 'store-views.tsx');
const over = read('_components', 'shop-maker-over.tsx');
const page = read('page.tsx');

/** Shop's own "is a maker asked?" (`shopMakerAsked`, a server file), held here by its source and run on its keys. */
const MAKER_KEYS = ['forms', 'offers', 'templates', ...WIDGETS_OPEN_OVER_SHOP] as readonly string[];
const shopMakerAsked = (sp: Record<string, string>) => typeof sp.maker === 'string' && MAKER_KEYS.includes(sp.maker);
test('Shop’s maker keys are the forms, offers, templates and every widget that opens over Shop', () => {
  assert.match(over, /export const SHOP_MAKER_KEYS = \['forms', 'offers', 'templates', \.\.\.WIDGETS_OPEN_OVER_SHOP\] as const;/);
  assert.match(over, /return typeof sp\.maker === 'string' && \(SHOP_MAKER_KEYS as readonly string\[\]\)\.includes\(sp\.maker\);/);
  assert.match(page, /shopMakerAsked\(sp\) \? \(\s*<Suspense fallback=\{null\}>\s*<ShopMakerOver sp=\{sp\} \/>/, 'Shop no longer mounts the maker');
});

/** The page file a `/vendor-dashboard/...` path is served from (no widget's home has a dynamic segment). */
const pageOf = (href: string) => join(APP, new URL(href, 'https://x').pathname.replace(/^\//, ''), 'page.tsx');
const queryOf = (href: string) => Object.fromEntries(new URL(href, 'https://x').searchParams);

/** Every widget's Open, both doors: the Toolkit's row, and the item page's Where it works › On its own (a widget that
 *  lives on On the day has no separate "own" row — its one row IS its home). */
function doorsOf(key: string) {
  const places = widgetPlaces(storeToolOf(key as never)!);
  const own = places.find((p) => p.key === 'own') ?? places.find((p) => p.key === 'hub');
  assert.ok(own, `${key} has no place of its own on its item page`);
  return [widgetOwnHref(key), own.href];
}

const toolBody = makers.slice(makers.indexOf('function ToolBody('));
const OVER_SHOP_KINDS = ['scanner', 'cake_tool', 'attire_tool', 'shoe_tool', 'jewelry_tool', 'bag_tool', 'bouquet_tool', 'per_event', 'client_page'];

for (const tool of SPECIALIZED_TOOLS) {
  test(`${tool.title} (${tool.door.kind}) › Open lands on its own home, never back on the Toolkit`, () => {
    const door = tool.door;
    const want = OVER_SHOP_KINDS.includes(door.kind)
      ? routes.vendorDashboard.shop.maker(tool.key)
      : door.kind === 'page'
        ? door.href
        : routes.vendorDashboard.onTheDay();
    for (const href of doorsOf(tool.key)) {
      assert.equal(href, want, `${tool.title}'s Open is not its own home`);
      assert.doesNotMatch(href, /#tools|[?&]tool=/, `${tool.title}'s Open is the old address that loops to the Toolkit`);
      assert.ok(existsSync(pageOf(href)), `${href} has no page`);
      const sp = queryOf(href);
      assert.equal(oldShopDoor(sp), null, `Shop forwards ${href} away`);
      if (OVER_SHOP_KINDS.includes(door.kind)) assert.ok(shopMakerAsked(sp), `Shop mounts nothing over its face for ${href}`);
    }
    // Over Shop, the panel that opens draws this widget's door (ToolBody has a branch for its kind, or the booked list).
    if (OVER_SHOP_KINDS.includes(door.kind)) {
      const handled = door.kind === 'per_event' || door.kind === 'client_page' ? /door\.kind === 'client_page' \? routes\.vendorDashboard\.clients\[door\.page\]\(eventId\) : onTheDayHref\(eventId\)/ : new RegExp(`tool\\.door\\.kind === '${door.kind}'`);
      assert.match(toolBody, handled, `the panel over Shop draws nothing for ${door.kind}`);
    }
  });
}

test('the booked-events panels get the shop’s booked days (read on the server, the On the day rule)', () => {
  for (const t of SPECIALIZED_TOOLS) {
    assert.equal(needsBookedDays(t.key), t.door.kind === 'per_event' || t.door.kind === 'client_page', t.key);
  }
  assert.ok(SPECIALIZED_TOOLS.some((t) => needsBookedDays(t.key)), 'no widget runs on booked events — this guard is blind');
  assert.match(over, /needsBookedDays\(typeof sp\.maker === 'string' \? sp\.maker : null\)/, 'Shop does not ask which widget needs the days');
  assert.match(over, /fetchVendorRoomEventsDetailed\(supabase, vendorId\)/, 'the booked days are not the shop’s room events');
  assert.match(over, /collapseToPickerDays\(events, phTodayIso\(\)\)\s*\.filter\(\(b\) => b\.when !== 'past'\)/, 'not the On the day rule');
  assert.match(over, /if \(!complete && events\.length === 0\) return null;/, 'an unfinished empty read would say "no events"');
  assert.match(over, /const \[own, app, scanners, booked\] = await Promise\.all\(/, 'the booked read is not in the one wait');
  assert.match(over, /<ShopMakers overOnly scanners=\{scanners\} booked=\{booked\}/, 'the booked days never reach the panel');
  // The panel's three honest states: unread · none yet · one door per booked event.
  assert.match(toolBody, /booked === null \?[\s\S]*?Couldn&rsquo;t load your booked events/);
  assert.match(toolBody, /<Link href=\{eventHref\(b\.eventId\)\}/);
});

for (const [key, title, panel] of [
  ['cake_tool', 'Cake Maker', 'CakeMakerPanel'],
  ['attire_tool', 'Attire Maker', 'GownMakerPanel'],
  ['jewelry_tool', 'Jewellery Maker', 'RingMakerPanel'],
  // 👜 Owner 21 Dec 2026: "make ring maker and other makers live".
  ['bag_tool', 'Bag Maker', 'BagMakerPanel'],
  // 💐 Owner 23 Dec 2026: "Put Bouquet on sale".
  ['bouquet_tool', 'Bouquet Maker', 'BouquetMakerPanel'],
] as const) {
  test(`${title} › Open lands on ?maker=${key}: Shop mounts it and opens ${panel}`, () => {
    const want = routes.vendorDashboard.shop.maker(key);
    assert.equal(want, `/vendor-dashboard/shop?maker=${key}`);
    for (const door of doorsOf(key)) {
      assert.equal(door, want, `${title}'s Open is not its own maker`);
      assert.doesNotMatch(door, /#tools|[?&]tool=/, `${title}'s Open is the old address that loops to the Toolkit`);
      assert.ok(existsSync(pageOf(door)), `${door} has no page`);
      const sp = queryOf(door);
      assert.equal(oldShopDoor(sp), null, `Shop forwards ${door} away`);
      assert.ok(shopMakerAsked(sp), `Shop mounts nothing over its face for ${door}`);
    }
    // The panel the maker opens is that widget's own set-up.
    const tool = SPECIALIZED_TOOLS.find((t) => t.key === key)!;
    const body = makers.slice(makers.indexOf('function ToolBody('));
    assert.match(body, new RegExp(`tool\\.door\\.kind === '${tool.door.kind}'[\\s\\S]*?<${panel} />`), `${key} does not open ${panel}`);
  });
}

test('Song bank › Open lands on its own page (Your songs), never a Shop panel', () => {
  const want = routes.vendorDashboard.repertoire();
  for (const door of doorsOf('song_bank')) {
    assert.equal(door, want, 'the Song bank’s Open is not its page');
    assert.doesNotMatch(door, /#tools|[?&]tool=/);
    assert.ok(existsSync(pageOf(door)), `${door} has no page`);
  }
  const tool = SPECIALIZED_TOOLS.find((t) => t.key === 'song_bank')!;
  assert.deepEqual(tool.door, { kind: 'page', href: want }, 'the Song bank’s own door moved; re-aim this guard');
  const songs = read('..', 'repertoire', 'page.tsx');
  assert.match(songs, /readPaidWidgetStatus\(admin, profile\.vendor_profile_id, 'song_bank'\)/, 'the page no longer holds the Song bank');
  assert.match(songs, /<RepertoireView/);
});

test('why the old address looped, and that both doors read one place', () => {
  assert.equal(OLD_SHOP_ANCHORS.tools, routes.vendorDashboard.shop.store.index(), 'Shop’s #tools lands on the Toolkit');
  assert.match(views, /export function toolOpenHref\(key: string\): string \{\s*return widgetOwnHref\(key\);/);
  assert.deepEqual(
    [...WIDGETS_OPEN_OVER_SHOP],
    SPECIALIZED_TOOLS.filter((t) => OVER_SHOP_KINDS.includes(t.door.kind)).map((t) => t.key),
    'the over-Shop widgets are read from their doors, not a list kept by hand',
  );
});

test('over Shop, the asked widget’s panel opens on arrival, and closing clears the address', () => {
  assert.match(makers, /opensOverShop\(inUrl\) \? inUrl :/, '?maker=<widget> does not open its panel on arrival');
  assert.match(makers, /if \(opensOverShop\(inUrl\)\) go\(null\)/, 'closing leaves ?maker=<widget> in the address');
});

/**
 * 🔒 THE FEE GATE STAYS WHERE IT WAS (controller, 9 Dec 2026). The over-Shop panels list the shop's booked days for the
 * booked-events widgets, including events whose booking fee is not settled. The panel may say WHICH event (its name and
 * date, the same facts On the day lists); it may not show the event's locked detail (the stage-3 brief, the seat plan,
 * the catering numbers). Opening a row lands on the widget's own page, which still runs the fee gate before it draws.
 */
test('🔒 a booked-events panel shows only the event’s name and date; each door still runs the fee gate', () => {
  // What the panel holds per booked day: three fields, no brief, no plan, no counts.
  assert.match(makers, /export type BookedDay = \{ eventId: string; eventName: string; bookedDate: string \};/, 'a booked day carries more than its name and date');
  assert.match(over, /\.map\(\(b\) => \(\{ eventId: b\.eventId, eventName: b\.eventName, bookedDate: b\.bookedDate \}\)\)/, 'the server hands the panel more than the name and date');
  // What the panel draws per row: the name and the date, as a door — nothing else read from the row.
  const list = toolBody.slice(toolBody.indexOf('booked.map((b) =>'));
  const row = list.slice(list.indexOf('=>') + 2, list.indexOf('</li>'));
  assert.deepEqual([...new Set(row.match(/\bb\.\w+/g))].sort(), ['b.bookedDate', 'b.eventId', 'b.eventName'], 'a panel row draws a field beyond the name and date');
  assert.doesNotMatch(row, /\bb\b(?!\.(?:eventId|eventName|bookedDate)\b)/, 'a panel row reads the booked day some other way (a cast, a spread)');
  // Every door a row opens runs the fee gate first: the workrooms return the locked page; the client page redacts the
  // brief by the same stage (its chat and payments are always open — owner, 2026-09-20).
  const LOCKED = /const feeGate = await resolveEventFeeGate\(profile\.vendor_profile_id, eventId\);\s*if \(feeGate\.stage !== 'unlocked'\) \{\s*return \(?\s*<EventLockedPage/;
  for (const p of ['../clients/[eventId]/production-sheet/page.tsx', '../clients/[eventId]/seat-plan/page.tsx', '../on-the-day/live/[eventId]/page.tsx']) {
    assert.match(read(p), LOCKED, `${p} no longer shows the locked page to an unsettled fee`);
  }
  assert.match(read('../clients/[eventId]/page.tsx'), /const \{ brief, withheld: feeWithheld \} = redactBriefForStage\(rawBrief, feeGate\.stage\);/, 'the client page no longer redacts the brief by the fee stage');
  // And the rows' doors are exactly those pages.
  assert.match(toolBody, /door\.kind === 'client_page' \? routes\.vendorDashboard\.clients\[door\.page\]\(eventId\) : onTheDayHref\(eventId\)/);
  for (const t of SPECIALIZED_TOOLS) if (t.door.kind === 'client_page') assert.ok(['detail', 'productionSheet', 'seatPlan'].includes(t.door.page), `${t.key} opens a client page this guard does not check`);
});
