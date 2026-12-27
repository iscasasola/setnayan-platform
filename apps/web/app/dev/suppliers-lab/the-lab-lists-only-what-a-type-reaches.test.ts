/**
 * the-lab-lists-only-what-a-type-reaches.test.ts — owner 2026-12-27: "fix the wedding rows in Find for non-weddings" →
 * "Fix the lab". The lab has no database, so its Find listed every category for every type (a wake's showed Gowns,
 * Bridal Spa, Wedding Singer). It now filters by the scope the migrations write (`category-scope.ts`).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildShortlistFolders } from '@/lib/shortlist-taxonomy';
import { buildFindList } from '@/lib/supplier-find';
import { fallbackSnapshot } from '@/lib/taxonomy-snapshot';
import { LAB_CATEGORY_SCOPE, labScopedTaxonomy, labTileReaches } from './category-scope';

const tilesFor = (eventType: string) =>
  buildFindList({
    folders: buildShortlistFolders({ vendorRows: [], eventType, faithSet: new Set(), taxonomy: labScopedTaxonomy(), eventId: 'lab' }),
    eventType,
    solemn: eventType === 'wake',
    booked: new Set(),
  }).groups.flatMap((g) => g.categories.map((c) => c.tile as string));

test('the fixture names every category the constant taxonomy draws — none falls through to "every type"', () => {
  const missing = fallbackSnapshot().tileOrder.filter((t) => !(t in LAB_CATEGORY_SCOPE));
  assert.deepEqual(missing, []);
  assert.deepEqual(Object.entries(LAB_CATEGORY_SCOPE).filter(([, v]) => v === null).map(([k]) => k).sort(), ['everything_else', 'livestream']);
});

test('a non-wedding lists no wedding-only category; a wedding still lists them', () => {
  const weddingOnly = Object.entries(LAB_CATEGORY_SCOPE).filter(([, v]) => v?.length === 1 && v[0] === 'wedding').map(([k]) => k);
  assert.ok(weddingOnly.includes('wedding_singer') && weddingOnly.includes('brides_attire'), weddingOnly.join(', '));
  for (const type of ['wake', 'debut', 'birthday', 'christening', 'corporate', 'gender_reveal']) {
    const leaked = tilesFor(type).filter((t) => weddingOnly.includes(t));
    assert.deepEqual(leaked, [], `${type} lists ${leaked.join(', ')}`);
    assert.ok(tilesFor(type).every((t) => labTileReaches(t, type)), `${type} lists a category outside its scope`);
  }
  assert.ok(tilesFor('wedding').includes('brides_attire'));
  assert.ok(tilesFor('wake').includes('funeral_home'));
  assert.ok(!tilesFor('wedding').includes('funeral_home'), 'a wedding lists a wake’s Funeral home');
});

test('wired: both of the lab’s Find views read the scoped taxonomy, and the main page honours ?type', () => {
  const src = readFileSync(join(__dirname, 'page.lab.tsx'), 'utf8');
  assert.equal(src.match(/labScopedTaxonomy\(\)/g)?.length, 2);
  assert.match(src, /eventType: mainType,/);
  assert.match(src, /labTileReaches\(t\.tile, mainType\)/);
});
