/**
 * 🔖 A STEP TO ANOTHER ADDRESS INSIDE AN OPEN LAYER KEEPS THE LAYER OPEN (owner 15 Dec 2026: the Shop's Toolkit is one
 * full screen, *"like settings"*, and its shelves and widget pages are pages inside it). The router's push writes the
 * new entry without the layer's mark; a Back onto an unmarked entry reads as "left the layer" (`layerPopCloses`) and
 * closed the whole Toolkit from a widget's page instead of stepping back to its shelf (walked 15 Dec, both sizes).
 * The page that arrives marks its entry as the open layer's (`markEntryForOpenLayer` → `entryMarkFor`).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { entryMarkFor, layerHolder, layerPopCloses } from '@/lib/use-back-closes';

const src = stripComments(readFileSync(join(__dirname, 'use-back-closes.ts'), 'utf8'));

test('the entry a page arrived on takes the open layer’s mark, keeping the router’s own state', () => {
  const next = entryMarkFor({ __NA: true, tree: 't' }, ['layer-7']);
  assert.deepEqual(next, { __NA: true, tree: 't', snLayer: 'layer-7' });
  assert.equal(layerHolder(next), 'layer-7');
  // So a Back onto it no longer closes the layer: it is a step inside it.
  assert.equal(layerPopCloses(next, 'layer-7'), false);
  assert.equal(layerPopCloses({ __NA: true }, 'layer-7'), true, 'an unmarked entry would not have closed it — the fault this fixes is gone from the model');
  assert.deepEqual(entryMarkFor(null, ['layer-1']), { snLayer: 'layer-1' });
});

test('the layer on top takes it; an entry already marked, or no layer open, is left alone', () => {
  assert.equal(layerHolder(entryMarkFor({}, ['layer-1', 'layer-2'])), 'layer-2');
  assert.equal(entryMarkFor({ snLayer: 'layer-1' }, ['layer-2']), null, 'another layer’s entry was taken over');
  assert.equal(entryMarkFor({ __NA: true }, []), null, 'an entry was marked with no layer open');
});

test('a layer is “open” from the moment it holds its entry until it closes or unmounts', () => {
  assert.match(src, /pushed\.current = true;\s*const mine = id\.current;\s*layerUp\(mine\);/);
  assert.match(src, /pushed\.current = false;\s*layerDown\(mine\);\s*closeRef\.current\(\);/, 'a layer closed by Back still counts as open');
  assert.match(src, /window\.removeEventListener\('popstate', onPop\);\s*layerDown\(mine\);/, 'a layer that unmounted still counts as open');
  assert.match(src, /const next = entryMarkFor\(window\.history\.state, openLayers\);\s*if \(next\) window\.history\.replaceState\(next, ''\);/);
});
