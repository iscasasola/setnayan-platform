/**
 * 🧽 THE W3-C POLISH HOLDS (walkthrough 29 Nov 2026, version 2c3128b — copy and polish).
 *
 * Each fix is small and easy to undo by accident, so each is pinned by its shape. Pinned elsewhere, in the test that
 * already owned the shape:
 *   · C12a — the guest card's More row says nothing on its right: `the-guest-card-is-the-20-nov-card.test.ts` (4).
 *   · item 13 — Find's rows draw their true count at load (`atOnceOnLoad`): `find-rows.test.ts`,
 *     `the-build-count-moves-at-the-press.test.ts`.
 *   · pass 3 — the bench card hides with no data: `every-graph-is-a-tile.test.ts`.
 * Pinned here:
 *   1 · item 23 — one ticket reads "1 ticket": the writer counts through `countNoun`, and the data fix rewrites the rows
 *       written before it; the admin "files" / "services" counts are singular at 1.
 *   2 · pass 2 #14 — Supplier contracts draws its title: `PageMasthead shown` renders the ONE h1 visibly.
 *   3 · pass 3 — "Not enough prices near you yet" is not a card.
 *   4 · N6 — Clients has its own skeleton, and its month carries `#calendar`, where "All dates" lands.
 *
 * Source-reading, comments stripped, so a docblock that MENTIONS a symbol never satisfies a pin.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';
import { stripComments } from '@/lib/strip-comments';

// The masthead is compiled with the classic JSX runtime under tsx; it reads `React` off the global.
(globalThis as { React?: typeof React }).React = React;

const WEB = join(__dirname, '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

// SABOTAGE: write `${summary.tickets} tickets` back in the pack writer → RED.
test('1 · one ticket reads "1 ticket" — the writer, the old rows and the admin counts', () => {
  const pack = read('app/vendor-dashboard/on-the-day/live/[eventId]/papic/portfolio-pack-actions.ts');
  assert.match(pack, /countNoun\(summary\.tickets, 'ticket', 'tickets'\)/, 'the gift-pack order no longer counts its tickets through countNoun');
  const migrations = join(WEB, '..', '..', 'supabase', 'migrations');
  const fix = readdirSync(migrations).find((f) => f.endsWith('_one_ticket_order_words.sql'));
  assert.ok(fix, 'the data fix for the "1 tickets" orders is gone');
  const sql = readFileSync(join(migrations, fix!), 'utf8');
  assert.match(sql, /replace\(description, '— 1 tickets \(', '— 1 ticket \('\)/);
  assert.doesNotMatch(sql, /_php|_centavos|status\s*=/, 'the wording fix touches a money or status column');

  const media = read('app/admin/website-media/page.tsx');
  assert.doesNotMatch(media, /\$\{summary\.(reclaimableCount|unknownCount)\} files/, 'Website media says "1 files" again');
  assert.match(read('app/admin/categories/_components/four-level-model.ts'), /p\.services\.length === 1 \? 'its one service'/);
  assert.match(read('app/admin/categories/_components/taxonomy-writes.ts'), /rows\.length === 1 \? 'its one service'/);
});

// SABOTAGE: drop `shown` from the contracts masthead → RED.
test('2 · Supplier contracts draws its title — the ONE h1, shown', async () => {
  assert.match(read('app/dashboard/[eventId]/contracts/page.tsx'), /<PageMasthead\s+title="Supplier contracts"\s+shown\b/, 'the contracts page has no visible title again');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { PageMasthead } = await import('@/app/_components/page-masthead');
  const shown = renderToStaticMarkup(React.createElement(PageMasthead, { title: 'Supplier contracts', shown: true }));
  assert.match(shown, /<h1 class="text-sn-title text-ink" data-masthead-shown="">Supplier contracts<\/h1>/);
  const quiet = renderToStaticMarkup(React.createElement(PageMasthead, { title: 'Budget' }));
  assert.match(quiet, /<h1 class="sr-only">Budget<\/h1>/, 'every other page lost its screen-reader-only title');
  assert.equal((shown.match(/<h1\b/g) ?? []).length, 1, 'a shown title must still be the ONE h1');
});

// SABOTAGE: delete `priceNoData ? null :` → RED.
test('3 · "Not enough prices near you yet" is not drawn as a card; a refused read and "set a price" still are', () => {
  const tree = read('app/vendor-dashboard/performance/_components/analytics-growing.tsx');
  assert.match(tree, /const priceNoData = priceEmpty && !view\.price\.unread && view\.price\.emptyWhy === 'no_data';/);
  assert.match(tree, /const priceRail = priceNoData \? null : view\.price\.show \?/);
  assert.match(tree, /bench: view\.bench\.show && \(view\.bench\.unread \|\| !benchEmpty\) \? bench : null/);
});

// SABOTAGE: delete customers/loading.tsx, or its id → RED.
test('4 · Clients loads in its own shape, and "All dates" has its #calendar from the first frame', () => {
  const loading = read('app/vendor-dashboard/customers/loading.tsx');
  assert.match(loading, /id=\{CALENDAR_ANCHOR\.slice\(1\)\}/, 'the loading month does not carry the #calendar anchor');
  assert.match(loading, /import \{ CALENDAR_ANCHOR \} from '\.\/anchors';/);
  assert.doesNotMatch(loading, /Needs you today/, 'Clients borrows Today’s shimmer again');
  assert.match(read('lib/routes.ts'), /customersWholeMonth: \(\) => `[^`]*#calendar`/, '"All dates" no longer lands on #calendar');
});
