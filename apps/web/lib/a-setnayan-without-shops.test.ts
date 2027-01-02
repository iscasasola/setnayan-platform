/**
 * A SETNAYAN WITHOUT SHOPS (walk 2 Jan 2027). Hosts opened Find before any supplier had joined and read "0 service
 * cards · free on Jun 12 · Nobody free on your date here yet." — as if shops existed and were all full. Typing "cake"
 * offered a supplier called "cake". And the small figure on a folder read like a number of suppliers.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { stripComments } from './strip-comments';
import { categoryTheWordIs, folderCountWords, type FindCategoryChip } from './find-categories';
import { ADD_OWN_PARAM, ADD_OWN_VALUE, addToCategoryWords } from './find-grid';
import { FIND_NOBODY_LISTED, findGridEmptyWords, findWordIsCategoryWords } from './supplier-find-empty';

const WEB = join(import.meta.dirname, '..');
const src = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const GRID = src('app/dashboard/[eventId]/vendors/_components/find-grid.tsx');
const chip = (tile: string, label: string, words: string[] = []) => ({ tile, label, words, booked: false, supplierCount: 0 }) as unknown as FindCategoryChip;
const CATS = [chip('cake', 'Cake', ['Wedding Cake']), chip('crepe', 'Crepe Pancake Station'), chip('florist', 'Florist', ['bulaklak']), chip('pv', 'Photo & Video')];

test('nobody listed is measured: the whole answer was read, no name narrowed it, and nobody was in it', () => {
  const read = src('lib/find-grid.server.ts');
  assert.match(read, /const noneListed = all\.length === 0 && \(rows \?\? \[\]\)\.length <= FIND_GRID_SHOPS && !args\.query\.trim\(\);/);
  // The failed read answers null long before, and the date's own filter comes after: "listed but not free" is never this.
  assert.ok(read.indexOf('return null;') < read.indexOf('const noneListed'));
  assert.ok(read.indexOf('const noneListed') < read.indexOf('readCardRefusals({'));
});

test('nobody listed: no count, no "free on", and adding one’s own is the main button', () => {
  assert.match(GRID, /\{read && !noneListed && !wordCategory \? \(\s*<p[^>]*data-find-count=""/);
  const block = GRID.slice(GRID.indexOf('data-find-nobody-listed=""'), GRID.indexOf('data-find-word-is-category=""'));
  assert.match(block, /\{FIND_NOBODY_LISTED\}/);
  assert.match(block, /<ActionButton tone="brand" main/);
  assert.equal(FIND_NOBODY_LISTED, 'No suppliers here yet.');
  // Listed and full on the day keeps its own words.
  assert.equal(findGridEmptyWords(''), 'Nobody free on your date here yet.');
});

test('a word that is a category is that category; a supplier’s name stays a name', () => {
  assert.equal(categoryTheWordIs(CATS, 'cake')?.tile, 'cake');
  assert.equal(categoryTheWordIs(CATS, ' Cakes ')?.tile, 'cake');
  assert.equal(categoryTheWordIs(CATS, 'bulaklak')?.tile, 'florist');
  assert.equal(categoryTheWordIs(CATS, 'wedding cake')?.tile, 'cake');
  for (const name of ['Rosas', 'Tita Glenda Cakes', 'ca', 'flor', '']) assert.equal(categoryTheWordIs(CATS, name), null, name);
  assert.equal(findWordIsCategoryWords('Cake'), 'Cake is a category. Pick it above, or add your own.');
  assert.equal(addToCategoryWords('Photo & Video'), 'Add your own Photo & Video supplier');
  // The walk then opens in that category, and nobody is named "cake".
  assert.match(GRID, /initialName=\{wordCategory \? '' : query\}/);
});

test('a folder counts kinds, and says so', () => {
  assert.equal(folderCountWords({ count: 6 }), '6 kinds');
  assert.equal(folderCountWords({ count: 1 }), '1 kind');
});

test('an empty My list and an empty Budget lead to the same one walk', () => {
  const list = src('app/dashboard/[eventId]/vendors/_components/my-list.tsx');
  assert.match(list, /goToBuildTab\(SUPPLIERS_MODE_TAB\.find\);\s*window\.dispatchEvent\(new CustomEvent\(ADD_OWN_EVENT\)\)/);
  assert.match(src('app/dashboard/[eventId]/budget/_components/budget-screen.tsx'), /\$\{ADD_OWN_PARAM\}=\$\{ADD_OWN_VALUE\}/);
  assert.equal(`${ADD_OWN_PARAM}=${ADD_OWN_VALUE}`, 'add=own');
  assert.match(GRID, /params\.get\(ADD_OWN_PARAM\) === ADD_OWN_VALUE/);
  // Whoever only looks at the suppliers is not offered it: the walk itself is behind the same answer as the row.
  assert.match(GRID, /const mayAdd = read !== null && !closed;/);
  assert.match(GRID, /\{walk && mayAdd \? \(/);
});
