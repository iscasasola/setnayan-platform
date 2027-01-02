/**
 * search-or-add.test.ts — SEARCH OR ADD on Suppliers (owner 2026-10-24, verbatim: *"we will show the result on the
 * page itself. not a new screen. So it searches what we already have on the shortlist, what service card has that,
 * or add my own new supplier's service card manually that i can give the supplier itself."*; *"the add manually is
 * the one with QR"*).
 *
 * The bench has no render harness (its search text is typed into the thumb row, which a static render cannot type
 * into), so this guard holds three properties at the grain each can be held:
 *
 *   1. NOTHING ON THE BENCH LEAVES FOR A SEARCH — the bench and the thumb row, comments stripped, hold no link to
 *      `/explore` or `/v/` at all (the whole-marketplace rows and the "See all results" door are gone), and the bench
 *      no longer calls the whole-marketplace name search;
 *   2. WHILE SEARCHING, THE LAST ROW IS THE ADD — the bench draws `SearchAddRow` under `searching`, AFTER the
 *      category rows, wired to the thumb row's own ＋ door (`addYourOwn`), which opens the shipped `AddYourOwnWalk`
 *      (its step 4 is the link + QR); and the row itself renders its words (rendered here);
 *   3. the empty line points at that row, never at the marketplace.
 *
 * Owner 3 Dec: retire the old bench. The bench and its thumb row are gone; the approved Find
 * (`prototypes/suppliers_simplest_2026-12-02/` S1 · S3) searches with the shipped `SearchBox` over the grid and ends
 * every search with "Add “Rosas” yourself" into the same `AddYourOwnWalk`. The three properties are re-pointed to
 * `_components/find-grid.tsx`; the bench's marketplace-fallback and "Nothing in your shortlist matches" wording went
 * with the bench and are retired.
 *
 * The Guests half is `guests/_components/search-or-add.test.ts`.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';
import { stripComments } from '@/lib/strip-comments';

(globalThis as unknown as { React: unknown }).React = React;

const HERE = import.meta.dirname;
const GRID = stripComments(readFileSync(join(HERE, '_components/find-grid.tsx'), 'utf8'));

test('nothing the Suppliers search draws leaves the page — no /explore, no /v/', () => {
  assert.doesNotMatch(GRID, /['"`]\/explore\b/, 'find-grid.tsx links to /explore');
  assert.doesNotMatch(GRID, /['"`]\/v\//, 'find-grid.tsx links to a /v/ shop page');
  // The search is the page's own address (`?q=`), kept by the shipped SearchBox — never a new screen.
  assert.match(GRID, /<SearchBox\b[\s\S]*?keep=\{keepWithout\('q'\)\}/);
});

test('every search ends with the Add — "Add “…” yourself", into the shipped AddYourOwnWalk', () => {
  const cards = GRID.indexOf('data-find-cards=""');
  const add = GRID.indexOf('data-find-add-yourself=""');
  assert.ok(cards > 0 && add > cards, 'the Add row comes AFTER the cards');
  assert.match(GRID, /\{wordCategory \? addToCategoryWords\(wordCategory\.label\) : addYourselfWords\(query\)\}/, 'the Add row does not carry the typed name');
  assert.match(GRID, /data-find-add-yourself=""\s+onClick=\{\(\) => setWalk\(true\)\}/);
  assert.match(GRID, /\{walk && mayAdd \? \(\s*<AddYourOwnWalk\b[\s\S]*?initialName=\{wordCategory \? '' : query\}/, 'the door opens the shipped walk with the typed name');
});

test('the empty line points at the Add row, not the marketplace', () => {
  // The words live in the one copy source (`findGridEmptyWords`); the grid draws them and nothing else.
  assert.match(GRID, /\{findGridEmptyWords\(query\)\}/);
  const words = stripComments(readFileSync(join(HERE, '../../../../lib/supplier-find-empty.ts'), 'utf8'));
  assert.match(words, /Nobody called “\$\{q\}” yet\./);
  for (const src of [GRID, words]) assert.doesNotMatch(src, /try the whole marketplace|See all results|From the whole marketplace/);
});

test('the row draws its words and adds the typed name', async () => {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { SearchAddRow } = await import('@/components/search-add-row');
  const html = renderToStaticMarkup(
    React.createElement(SearchAddRow, { query: '  Seda  ', as: 'your own supplier', onAdd: () => {} }),
  );
  assert.match(html, /data-search-add=""/);
  assert.match(html, /aria-label="Add “Seda” as your own supplier"/);
  assert.doesNotMatch(html, /href=/, 'the row is a button, never a link');
  assert.equal(renderToStaticMarkup(React.createElement(SearchAddRow, { query: '  ', as: 'a guest', onAdd: () => {} })), '');
});
