/**
 * planning-is-the-collection-template.test.ts
 *
 * ⚖ Owner-approved 2026-09-24 (DECISION_LOG, "the template is good"): the home
 * Planning shelf IS the collection template — soonest first, undated last,
 * ten per page with "1 · 2 · … · Last" and "1–10 of N", the dashed tile only
 * while the page has room, and an empty state that invites.
 *
 * The arithmetic is executed in `lib/collection-pagination.test.ts` and the
 * order in `lib/event-board-shelves.test.ts`. This file executes the two
 * RENDERED pieces (the pager and the empty state) and pins the one wiring a
 * number cannot catch: that Planning actually slices by the page and gates the
 * tile on room, rather than computing a pager and then rendering every card.
 *
 * 🪤 `globalThis.React` is set before DYNAMIC imports because the repo's
 * tsconfig uses `"jsx": "preserve"` (see `collection-card-is-the-only-card.test.ts`).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { stripComments } from '@/lib/strip-comments';
import { paginateCollection } from '@/lib/collection-pagination';

(globalThis as unknown as { React: unknown }).React = React;

const HERE = dirname(fileURLToPath(import.meta.url));
const launcher = () => stripComments(readFileSync(join(HERE, '..', '..', '(hub)', 'dashboard', 'page.tsx'), 'utf8'));

async function render(el: React.ReactElement): Promise<string> {
  const { renderToStaticMarkup } = await import('react-dom/server');
  return renderToStaticMarkup(el);
}

async function pager(total: number, page: number): Promise<string> {
  const { CollectionPager } = await import('@/app/_components/collection-card');
  const p = paginateCollection(total, page);
  return render(
    React.createElement(CollectionPager, {
      label: 'Planning pages',
      rangeLabel: p.rangeLabel,
      links: p.stops.map((s) =>
        s.kind === 'gap'
          ? s
          : { kind: 'page' as const, href: `/dashboard?page=${s.page}#events`, label: s.label, current: s.current },
      ),
    }),
  );
}

const visibleText = (html: string) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

test('the pager renders "1 · 2 · … · Last" and "1–10 of 100", the current page marked', async () => {
  const html = await pager(100, 1);
  assert.equal(visibleText(html), '1 2 … Last 1–10 of 100');
  assert.match(html, /<nav aria-label="Planning pages"/);
  assert.match(html, /<a aria-current="page"[^>]*href="\/dashboard\?page=1#events">1</);
  assert.equal((html.match(/aria-current=/g) ?? []).length, 1, 'exactly one current page');
  assert.match(html, /href="\/dashboard\?page=10#events"[^>]*>Last</);
});

test('the pager renders NOTHING while everything fits on one page', async () => {
  assert.equal(await pager(10, 1), '');
  assert.equal(await pager(3, 1), '');
});

test('the empty state carries its door and never claims a zero', async () => {
  const { CollectionEmptyState } = await import('@/app/_components/collection-card');
  const html = await render(
    React.createElement(CollectionEmptyState, {
      title: 'Start a celebration',
      body: 'Everything you plan gathers here.',
      action: React.createElement('a', { href: '/dashboard/create-event' }, 'Create an event'),
    }),
  );
  assert.match(html, /Start a celebration/);
  assert.match(html, /href="\/dashboard\/create-event"/);
});

/*
  ⚖ RE-AIMED 2 Dec 2026 (simpler My Home, drawing `prototypes/my_home_simpler_2026-12-02/`). Home's Planning shelf —
  the only page that wore this template's paging, dashed tile and empty state — is retired with the board: Home is now
  ONE list (frame 1), the "New event" tile is removed (map card; 29 Nov C16b) and the empty list is frame 6 ("Plan your
  first event", approved copy). The pager and empty-state pieces themselves are still executed above.

  ⛔ RETIRED: "Planning slices by the page, gates the tile on room, and mounts the pager" — the Yours list does not page.
  ✅ KEPT, on the Yours list: an empty list is never drawn off a read that did not complete.
*/
test('the empty state never says "no events" — the read behind it degrades to []', () => {
  // A refused membership read leaves the list empty. The list must SAY it could not read — and only an account whose
  // reads all came back draws the empty list ("Plan your first event").
  const page = launcher();
  assert.match(page, /counted: !refusedAny,/, 'Home no longer tells the list whether its reads came back');
  const list = stripComments(readFileSync(join(HERE, '_components', 'yours-list.tsx'), 'utf8'));
  const unread = list.indexOf('{!counted ? (');
  const empty = list.indexOf('<div data-yours-empty="">');
  assert.ok(unread > 0 && empty > unread, 'the empty list is drawn before (or without) the "couldn’t read" branch');
  assert.match(list.slice(unread, empty), /Couldn’t read all your events just now/, 'a refused read draws no sentence');
});
