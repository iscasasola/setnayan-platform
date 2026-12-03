/**
 * 🔎 WHEN THE SHORTLIST HAS NO MATCH (walk 13 Nov 2026) — "SetnaProd" (a marketplace shop) and "Mobile bar" (a
 * category not yet on the event) offered only "Add … as your own supplier", and the no-match line outlived the cleared
 * box. See `./bench-search-fallback.ts`.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { categoryHitsFor, shopHitTile, CATEGORY_HITS_MAX } from './bench-search-fallback';
import { stripComments } from '@/lib/strip-comments';

const HERE = import.meta.dirname;
const THUMB = stripComments(readFileSync(join(HERE, 'find-thumb-row.tsx'), 'utf8'));

test('a category name matches every typed word, in order, capped', () => {
  const rows = [{ label: 'Mobile Bar' }, { label: 'Photo Booth' }, { label: 'Coffee bar' }];
  assert.deepEqual(categoryHitsFor('mobile bar', rows).map((r) => r.label), ['Mobile Bar']);
  assert.deepEqual(categoryHitsFor('  BAR ', rows).map((r) => r.label), ['Mobile Bar', 'Coffee bar']);
  assert.deepEqual(categoryHitsFor('', rows), []);
  assert.equal(categoryHitsFor('a', Array.from({ length: 9 }, () => ({ label: 'a' }))).length, CATEGORY_HITS_MAX);
});

test('a shop hit opens its service already on the event, else one the page draws, else nothing', () => {
  assert.equal(shopHitTile(['photobooth', 'mobile_bar'], new Set(['mobile_bar']), new Set(['photobooth', 'mobile_bar'])), 'mobile_bar');
  assert.equal(shopHitTile(['mobile_bar'], new Set(), new Set(['mobile_bar'])), 'mobile_bar');
  assert.equal(shopHitTile(['nope'], new Set(), new Set(['mobile_bar'])), null);
  assert.equal(shopHitTile(null, new Set(), new Set()), null);
});

// owner 3 Dec: retire the old bench — its shortlist search and no-match offers went with shortlist-categories.tsx.
// Find searches the marketplace by address (`?q=`); this file's pure helpers stay tested until PR 3 removes them.

test('the ✕ empties the list at once, so the no-match line goes with the words', () => {
  assert.match(THUMB, /onClear: \(\) => \{\s*said\.current = '';\s*setText\(''\);\s*onSearch\(''\);/);
});
