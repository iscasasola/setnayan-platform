/**
 * 🔒 DISCOVER IS "EVERYTHING ELSE"; SIGNED IN, IT FOLLOWS APPEARANCE (owner 2 Dec 2026 — DECISION_LOG "DISCOVER IS
 * 'EVERYTHING ELSE'; IT GETS DARK MODE" and "DISCOVER 'EVERYTHING ELSE' DRAWING APPROVED, WITH ALL THREE PICKS";
 * specs `prototypes/discover_everything_else_2026-12-02/`).
 *
 * Discover never repeats what My Home shows:
 *   1. no event the member hosts, helps with or is invited to — read by `readYoursEventIds`, the SAME cached read as
 *      Home's Yours list (`readPersonalShelves`), never a second copy;
 *   2. none of their own shops (pick 1: fully off — the Suppliers card, service cards and Inspiration photos);
 *   3. search still finds their own events (pick 2: search never reads the shelf filter);
 *   4. "Open your shop" is not asked of a shop owner (pick 3).
 * And signed-in `/` is on the dark-ready list EXACTLY (`/$`); signed out it stays Light.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import { selectDiscoverShelves, type DiscoverEventRow, type DiscoverHost, type DiscoverRelation } from './discover-events-core';
import { notInList, withoutYourShops, yourShopIds } from './discover-not-yours';
import { DARK_READY, darkApplies } from './appearance';
import { ROUTE_RESERVED_SLUGS } from './reserved-slugs';

const WEB = join(__dirname, '..');
const src = (p: string) => stripComments(readFileSync(join(WEB, p), 'utf8'));

const TODAY = '2026-12-02';
const NOW = Date.parse('2026-12-02T04:00:00Z');
let n = 0;
function ev(over: Partial<DiscoverEventRow> = {}): DiscoverEventRow {
  n += 1;
  return {
    event_id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    slug: `event-${n}`,
    display_name: `Event ${n}`,
    event_date: '2026-12-20',
    event_end_date: null,
    event_date_precision: 'day',
    event_type: 'birthday',
    region: null,
    archived: false,
    landing_page_visibility: 'public',
    scheduled_launch_at: null,
    monogram_text: null,
    rsvp_ask_config: { whoCanRsvp: 'anyone' },
    ...over,
  };
}

// SABOTAGE: let a member event through condition 6 in `isDiscoverable` → RED.
test('1 · an event in Yours (hosted, helping, invited) never lists on either shelf', () => {
  const hosted = ev();
  const helping = ev();
  const invited = ev();
  const other = ev();
  const hosts = new Map<string, DiscoverHost[]>(
    [hosted, helping, invited, other].map((e) => [e.event_id, [{ userId: 'u-ana', name: 'Ana', publicSlug: 'ana' }]]),
  );
  const s = selectDiscoverShelves({
    events: [hosted, helping, invited, other],
    hostsByEvent: hosts,
    people: new Map<string, DiscoverRelation>([['u-ana', 'follow']]),
    viewerId: 'u-me',
    memberEventIds: new Set([hosted.event_id, helping.event_id, invited.event_id]),
    viewerRegion: null,
    todayISO: TODAY,
    now: NOW,
  });
  assert.deepEqual([...s.people, ...s.world].map((c) => c.key), [other.event_id]);
});

test('1 · there is no "Your event" any more — the relation and the card line are gone', () => {
  assert.doesNotMatch(src('lib/discover-events-core.ts'), /'you'/, "DiscoverRelation still carries 'you'");
  assert.doesNotMatch(src('app/_components/frontdoor/discover-event-card.tsx'), /Your event/);
});

// SABOTAGE: read the Yours ids with a query of its own in discover-events.ts → RED.
test('1 · the loader reuses the Yours list read — never a second copy', () => {
  const loader = src('lib/discover-events.ts');
  assert.match(loader, /readYoursEventIds\(supabase, me\)/, 'the viewer graph must read Yours through readYoursEventIds');
  assert.match(loader, /memberEventIds: new Set\(\[\.\.\.yours\.ids/, 'the Yours ids must feed condition 6');
  assert.match(loader, /if \(!yours\.ok\)/, 'a failed Yours read must fail the people shelf, never list your events');
  const events = src('lib/events.ts');
  assert.match(
    events,
    /export async function readYoursEventIds[\s\S]{0,400}?await readPersonalShelves\(supabase, userId\)/,
    'readYoursEventIds must be the Yours list’s own cached read',
  );
});

// SABOTAGE: return `items` from withoutYourShops unconditionally → RED.
test('2 · your own shops leave Discover: the helpers', () => {
  const yours = yourShopIds([{ id: 'a1b2c3d4-0000-4000-8000-000000000001' }, { id: null }, { id: '' }]);
  assert.deepEqual([...yours], ['a1b2c3d4-0000-4000-8000-000000000001']);
  const items = [{ shop: 'a1b2c3d4-0000-4000-8000-000000000001' }, { shop: 'other' }, { shop: null }];
  assert.deepEqual(withoutYourShops(items, (i) => i.shop, yours), [{ shop: 'other' }, { shop: null }]);
  assert.deepEqual(withoutYourShops(items, (i) => i.shop, new Set()), items);
  assert.equal(notInList(yours), '(a1b2c3d4-0000-4000-8000-000000000001)');
  assert.equal(notInList(new Set()), null, 'nothing to leave out adds no filter');
  assert.equal(notInList(new Set(['x),(y'])), null, 'only a well-formed id is written into a filter');
});

test('2 · your own shops leave Discover: every shelf that shows a shop', () => {
  const door = src('app/_components/frontdoor/front-door.tsx');
  assert.match(door, /getSwitcherData\(/, 'the shops come from the switcher list My Home reads');
  assert.match(door, /withoutYourShops\(data\.shops, \(s\) => s\.vendorProfileId, yourShops\.ids\)/, 'the Suppliers shelf');
  const six = src('app/_components/frontdoor/discover-six-parts-data.ts');
  assert.match(six, /notShops: notInList\(yourShops\)/, 'service cards');
  assert.match(six, /\.not\('vendor_profile_id', 'in', notYours\)/, 'Inspiration photos');
  assert.match(src('lib/marketplace-service-cards.ts'), /q = q\.not\('vendor_profile_id', 'in', query\.notShops\)/);
});

// Your own events reach search through the command index (`resolveCommandItems` — the same "your things" the ⌘K list
// matches), not the Discover shelves, which leave them out. SABOTAGE: filter commandItems by your events → RED.
test('3 · search still finds your own events — through your own command items, never the shelf filter', () => {
  const door = src('app/_components/frontdoor/front-door.tsx');
  assert.match(door, /resolveShellSearchContext\(searchQuery, user\.id, commandItems\)/, 'search must match your own items');
  assert.doesNotMatch(door, /commandItems[^;\n]*(?:withoutYourShops|yourShops|readYoursEventIds)/, 'the own-things filter reached search');
  assert.doesNotMatch(src('app/_components/frontdoor/command-data.ts'), /readYoursEventIds|discover-not-yours/);
});

test('4 · "Open your shop" is not asked of a shop owner', () => {
  const feed = src('app/_components/frontdoor/front-door-feed.tsx');
  assert.match(feed, /ownsShop \?/, 'the feed must branch on ownsShop');
  assert.match(src('app/_components/frontdoor/front-door.tsx'), /ownsShop=\{yourShops\?\.owns \?\? false\}/);
});

// SABOTAGE: drop '/$' from DARK_READY → RED. SABOTAGE: make it '/' → RED (every app route at once).
test('dark · signed-in Discover follows Appearance; signed out it stays Light', () => {
  assert.ok(DARK_READY.includes('/$'));
  const SESSION = 'sb-abcdefghijklmnop-auth-token=x';
  const at = (pathname: string, cookie: string) => darkApplies({ pathname, cookie, appRoutes: ROUTE_RESERVED_SLUGS });
  assert.equal(at('/', `sn-theme=dark; ${SESSION}`), true, 'signed in, chose Dark → Discover is dark');
  assert.equal(at('/', `sn-theme=light; ${SESSION}`), false);
  assert.equal(at('/', 'sn-theme=dark'), false, 'signed out, the front door stays Light');
  assert.equal(at('/marco-marga', `sn-theme=dark; ${SESSION}`), false, 'a couple’s Hub is never dark');
  assert.equal(at('/dashboard/billing', `sn-theme=dark; ${SESSION}`), false, '"/" exactly, never a prefix');
});

// SABOTAGE: put `bg-sky-50` back in the supplier view → RED.
test('dark · the views signed-in `/` draws carry no light-only colour', () => {
  const LIGHT_ONLY = /\bbg-white\b|\b(?:bg|text|border)-(?:sky|teal|indigo|violet|slate|gray|zinc|neutral)-\d{2,3}\b/;
  for (const f of [
    'app/(shell)/explore/_lib/marketplace-view.tsx',
    'app/(shell)/explore/_components/vendor-card.tsx',
    'app/(shell)/explore/_components/vendor-badge-row.tsx',
    'app/(shell)/explore/_components/category-tile.tsx',
    'app/_components/frontdoor/front-door-feed.tsx',
    'app/_components/frontdoor/front-door-results.tsx',
    'app/_components/frontdoor/discover-six-parts.tsx',
    'app/_components/frontdoor/discover-event-card.tsx',
  ]) {
    const m = LIGHT_ONLY.exec(src(f));
    assert.equal(m, null, `${f} draws ${m?.[0]}, which stays light in dark`);
  }
});

test('5 · in dark the picture-less covers go dark too: no cream card left on a dark Discover', () => {
  const css = readFileSync(join(WEB, 'app/_components/frontdoor/front-door.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rule = (sel: string) => css.match(new RegExp(`${sel.replace(/[.]/g, '\\.')}\\s*\\{([^}]*)\\}`))?.[1] ?? '';
  assert.match(rule('.fd-thumb'), /var\(--fd-thumb-a\)/, '.fd-thumb paints from its tokens, not light literals');
  assert.match(rule('.fd-thumb-event'), /var\(--fd-event-a\)/, '.fd-thumb-event paints from its tokens, not light literals');
  const dark = [...css.matchAll(/html\.dark \.fd\s*\{([^}]*)\}/g)].map((m) => m[1]).join('\n');
  for (const t of ['--fd-thumb-a', '--fd-thumb-b', '--fd-thumb-ink', '--fd-event-a', '--fd-event-b']) {
    assert.match(dark, new RegExp(`${t}:\\s*rgb\\(var\\(--color-`), `${t} has a dark value from the colour set`);
  }
});
