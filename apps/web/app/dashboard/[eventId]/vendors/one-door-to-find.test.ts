/**
 * GUARD — ONE DOOR TO FIND, AND IT SHOWS THE FIND PAGE'S OWN ROWS.
 *
 * Owner, 2026-10-21, on the couple's Suppliers page: *"Why do i have this find
 * supplier button? When we have the search bar at the bottom?"* ⇒ the big
 * "Find a supplier" button is removed; the bottom search, tapped with nothing
 * typed, shows the category list the Find page shows. And, same screen:
 * *"and typing saysay did not show?"*
 *
 * The properties held here:
 *   (a) EXECUTED — the Suppliers page's Find body draws no second door to Find:
 *       no "Find a supplier" control and no link to the Find page.
 *   (b) EXECUTED — the empty search state IS the Find page's list: one
 *       component (`FindCategoryList`) draws both, from one read
 *       (`readFindList`), so the rows, their order, their "Booked ✓ / Joining
 *       soon" and where a row goes cannot differ — and the Find page draws no
 *       category row of its own.
 *   (c) a refused booked read says so, and no row then reads "Booked ✓".
 *   (d) a typed shop name reaches a NAME search on both searches, and demo
 *       shops are hidden by ONE rule (an admin in demo mode sees them — the
 *       category search always honoured that; the name search hid them from
 *       everyone, so the owner could never find Saysay by name).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { buildFindList, type FindList } from '@/lib/supplier-find';
import { eventSearchScopeOf, shopInEventScope } from '@/lib/demo-vendor-exclusion';

(globalThis as unknown as { React: unknown }).React = React;

const DIR = join(process.cwd(), 'app', 'dashboard', '[eventId]', 'vendors');
const code = (...p: string[]) => stripComments(readFileSync(join(DIR, ...p), 'utf8'));
const FIND_PAGE_LINK = /\/vendors\/categories(?![\w/-])/;

const folders = [
  {
    tiles: [
      { tile: 'reception', label: 'Reception' },
      { tile: 'catering', label: 'Catering' },
      { tile: 'photo_video', label: 'Photo & Video' },
      { tile: 'hmua', label: 'HMUA' },
      { tile: 'live_band', label: 'Live Band' },
    ],
  },
] as unknown as Parameters<typeof buildFindList>[0]['folders'];

async function renderList(list: FindList, bookedMeasured = true): Promise<string> {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { FindCategoryList } = await import('./_components/find-category-list');
  return renderToStaticMarkup(
    React.createElement(FindCategoryList, { eventId: 'e1', list, bookedMeasured, eventType: 'wedding', solemn: false }),
  );
}

test('(a) the Find body draws no second door to Find — no button, no link to the Find page', async () => {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { ServicesTakeover } = await import('./_components/services-takeover');
  const html = renderToStaticMarkup(
    React.createElement(ServicesTakeover, {
      eventId: 'e1',
      tally: { filled: 1, total: 4, knownPhp: 0, unpriced: 0 },
      findSlot: React.createElement('i', { 'data-bench-probe': '' }),
    }),
  );
  const find = html.slice(html.indexOf('data-suppliers-body="find"'));
  assert.ok(find.includes('data-bench-probe'), 'the Find body was not drawn — this check would pass on nothing');
  assert.doesNotMatch(find, /Find a supplier/, 'a "Find a supplier" door is back on the Find body');
  assert.doesNotMatch(find, FIND_PAGE_LINK, 'the Find body links to the Find page again — a second door');
  assert.doesNotMatch(find, /data-testid="find-supplier"/);
});

test('(a) no Suppliers-page component links to the Find page except the list that IS the Find page’s', () => {
  const comps = readdirSync(join(DIR, '_components')).filter((f) => /\.tsx?$/.test(f) && !/\.test\./.test(f));
  // `plan-budget-accordion.tsx` is the legacy plan-group accordion — drawn only as the kill-switch fallback
  // (`BUDGET_BUILD_ENABLED=false`): its "Unlock N more categories" opens the Find page to add a category. It is
  // not on the one-screen page, which has no such row.
  const ALLOWED = ['find-category-list.tsx', 'plan-budget-accordion.tsx'];
  const linking = comps.filter((f) => FIND_PAGE_LINK.test(code('_components', f)));
  assert.deepEqual(linking, ALLOWED, `a second door to the Find page: ${linking.filter((f) => !ALLOWED.includes(f)).join(', ')}`);
  assert.doesNotMatch(code('page.tsx'), FIND_PAGE_LINK, 'the Suppliers page links to the Find page itself');
});

test('(b) the empty search state renders exactly the Find page’s rows — in order, with their states and targets', async () => {
  const list = buildFindList({
    folders,
    eventType: 'wedding',
    solemn: false,
    booked: new Set(['reception']),
    counts: new Map([['catering', 3], ['photo_video', 1]]),
  });
  const html = await renderList(list);
  const rows = [...html.matchAll(/<a\b([^>]*\bdata-find-tile="[^"]+"[^>]*)>([\s\S]*?)<\/a>/g)].map((m) => {
    const attrs = m[1] ?? '';
    return {
      href: (/\bhref="([^"]+)"/.exec(attrs)?.[1] ?? '').replace(/&amp;/g, '&'),
      tile: /\bdata-find-tile="([^"]+)"/.exec(attrs)?.[1] ?? '',
      text: (m[2] ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(),
    };
  });
  const expected = [...list.popular, ...list.groups.flatMap((g) => g.categories)].map((c) => c.tile);
  assert.ok(expected.length > 4, 'the fixture list is too small to say anything');
  assert.deepEqual(rows.map((r) => r.tile), expected, 'rows are not the Find list, in its order');
  for (const r of rows) {
    assert.equal(r.href, `/dashboard/e1/vendors/categories?c=${encodeURIComponent(r.tile)}`, `${r.tile} goes somewhere the Find page's row does not`);
  }
  const text = (t: string) => rows.find((r) => r.tile === t)?.text;
  assert.match(text('reception') ?? '', /Booked ✓/);
  assert.match(text('catering') ?? '', /3 suppliers/);
  assert.match(text('hmua') ?? '', /Joining soon/);
  assert.match(html, /Popular for weddings/);
});

test('(b) both readers draw the list through the ONE component, from the ONE read', () => {
  const findPage = code('categories', 'page.tsx');
  assert.match(findPage, /await readFindList\(\{/, 'the Find page builds its list some other way');
  assert.match(findPage, /<FindCategoryList\b/, 'the Find page no longer draws the shared list');
  assert.doesNotMatch(findPage, /data-find-tile=/, 'the Find page draws category rows of its own again — a second list');

  // 🛒 3 Dec 2026 (owner, DECISION_LOG 2026-12-03 "OWNER APPROVED"): the Suppliers page's Find IS the service-card
  // grid, with its own category picker — the bench and its bottom search are not on the page, so it neither starts the
  // category list's read nor draws a category list of its own (one list, the Find page's).
  const suppliers = code('page.tsx');
  assert.doesNotMatch(suppliers, /readFindList\(|<FindCategoryList\b|data-find-tile=/, 'the Suppliers page draws a second category list');
  assert.match(suppliers, /<FindGrid\b/, 'the Suppliers page lost its Find');

  const bench = code('_components', 'shortlist-categories.tsx');
  assert.match(bench, /<FindThumbRow[\s\S]{0,700}?emptyPanel=\{findPanel\}/, 'the bench does not hand the list to the bottom search');

  const row = code('_components', 'find-thumb-row.tsx');
  assert.match(row, /const showPanel = open && up && text\.trim\(\) === '';/, 'the list shows while typing, or never');
  assert.match(row, /data-find-empty=""[\s\S]{0,900}?\{emptyPanel\}/, 'the open box does not draw the list it was handed');
});

test('(c) a refused booked read says so — and no row reads "Booked ✓"', async () => {
  const list = buildFindList({ folders, eventType: 'wedding', solemn: false, booked: null, counts: null });
  const html = await renderList(list, false);
  assert.match(html, /role="alert"[^>]*>We couldn/);
  assert.doesNotMatch(html, /Booked ✓/);
  const read = stripComments(readFileSync(join(process.cwd(), 'lib', 'supplier-find-read.ts'), 'utf8'));
  assert.match(read, /const booked: Set<string> \| null = bookedMeasured \? new Set<string>\(\) : null;/);
});

test('(d) demo shops: the EVENT decides — a real event never lists one, a demo event lists only them — one rule for every couple search', () => {
  // Owner 2026-11-06 ("Demo catalogue — owner clicks"): real couples see demo shops on Explore and the front page
  // "but never inside their own event's supplier search"; demo events "can only see demo suppliers". Supersedes the
  // 2026-10-21 admin-cookie carve-out — the cookie no longer reaches inside an event.
  const real = eventSearchScopeOf({ is_demo: false }, ['demo-1']);
  const demo = eventSearchScopeOf({ is_demo: true }, ['demo-1']);
  assert.equal(shopInEventScope(real, 'demo-1'), false, 'a real event lists a demo shop');
  assert.equal(shopInEventScope(real, 'real-1'), true, 'a real event loses a real shop');
  assert.equal(shopInEventScope(demo, 'demo-1'), true, 'a demo event loses its demo shop');
  assert.equal(shopInEventScope(demo, 'real-1'), false, 'a demo event lists a real shop');
  assert.equal(shopInEventScope(eventSearchScopeOf({ is_demo: false }, null), 'real-1'), false, 'an unread demo list must keep nothing');

  const actions = readdirSync(join(DIR, '_actions')).filter((f) => /\.ts$/.test(f) && !/\.test\./.test(f));
  assert.match(code('_actions', 'category-search.ts'), /const demoScope = await demoScopeFor\(admin, eventId\);/, 'the category search does not ask the event its demo scope');
  assert.match(code('_actions', 'category-search.ts'), /fetchWizardVendorRecommendations\(admin, \{[\s\S]{0,200}?demoScope,/, 'the category search does not hand the scope to the engine');
  assert.match(code('_actions', 'bench-marketplace-search.ts'), /demoScopeFor\(admin, eventId\)/, 'the bench search does not ask the event its demo scope');
  assert.match(code('_actions', 'bench-marketplace-search.ts'), /\.filter\(\(r\) => shopInEventScope\(scope, r\.vendor_profile_id\)\)/, 'the bench search does not filter by the scope');
  const old = actions.filter((f) => /\b(fetchDemoVendorIds|demoVendorIdsHiddenFrom|demoShopsShownTo)\(/.test(code('_actions', f)));
  assert.deepEqual(old, [], `a couple search still uses the retired admin-cookie rule: ${old.join(', ')}`);
});

test('(d) a typed shop name reaches a name search on the Find page too', () => {
  const findPage = code('categories', 'page.tsx');
  // 🔌 The name search now says when it could not look (`unreadable`, dashboard-reads-are-honest.test.ts #22).
  assert.match(findPage, /const shopsRead = q && profile\.marketplaceEnabled \? await searchMarketplaceForBench\(eventId, q\) : \{ results: \[\], unreadable: false \};/);
  assert.match(findPage, /\{shops\.length > 0 \? \(/, 'the shops found by name are not drawn');
  const name = code('_actions', 'bench-marketplace-search.ts');
  assert.match(name, /business_name\.ilike\.%\$\{token\}%/, 'the name search no longer matches the shop name');
});
