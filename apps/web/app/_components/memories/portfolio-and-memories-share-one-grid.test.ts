/**
 * portfolio-and-memories-share-one-grid.test.ts — 🔒 ONE GRID, ONE SELECT MACHINE (owner 3 Dec 2026: *"the portfolio
 * should look similar to the grid styles of memories. it should display the similar practices"*). The event Memories
 * gallery and the supplier Portfolio draw THE SAME grid (`memories-grid.tsx`: frame, tile, heads, zoom), and the select
 * machine is ONE hook used by every selecting screen — never a fork. The Portfolio selects with it too (Move to group ·
 * Delete, `portfolio-select.tsx`), on the shared tile, row, bar and delete sheet.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const ROOT = process.cwd();
const read = (rel: string) => stripComments(readFileSync(join(ROOT, rel), 'utf8'));
const MEM = read('app/_components/memories/event-memories-gallery.tsx');
const PORT = read('app/vendor-dashboard/collections/_components/portfolio-groups.tsx');
const WALL = read('app/dashboard/(account)/library/_components/memories-wall-viewer.tsx');
const PORT_SEL = read('app/vendor-dashboard/collections/_components/portfolio-select.tsx');

test('Memories and Portfolio both draw the shared frame, tile, heads and zoom', () => {
  for (const [name, src] of [['memories', MEM], ['portfolio', PORT]] as const) {
    assert.match(src, /from '(?:\.\/|@\/app\/_components\/memories\/)memories-grid'/, `${name} does not import the shared grid`);
    for (const piece of ['<MemoriesGridFrame', '<GridTile', 'MEMORIES_GRID_CLASS', 'useGridZoom()', '<MomentHead']) {
      assert.ok(src.includes(piece), `${name} does not use ${piece}`);
    }
  }
});

test('neither screen keeps a grid of its own', () => {
  assert.doesNotMatch(PORT, /grid-cols-3 gap-\[2px\]|data-album-more/, 'Portfolio drew its old 3-across grid or its "+N" tile again');
  assert.doesNotMatch(MEM, /function (?:useScale|useColumns|MomentHead)\b|useGridPinch\(/, 'Memories forked the grid back into the gallery');
  assert.doesNotMatch(MEM, /<img\b/, 'Memories draws its own tile picture again');
  assert.doesNotMatch(PORT, /<img src=\{u\}/, 'Portfolio draws its own tile picture again');
});

test('one select machine: the gallery and the wall use the hook; nobody defines a second', () => {
  assert.match(MEM, /usePhotoSelect\(selectOrder\)/, 'Memories does not use the one select hook');
  assert.match(WALL, /usePhotoSelect\(order\)/, 'the Library wall does not use the one select hook');
  for (const src of [MEM, PORT, WALL, PORT_SEL]) assert.doesNotMatch(src, /function usePhotoSelect|setTimeout\([^)]*PHOTO_HOLD_MS/, 'a second select machine was written');
});

test('the Portfolio selects with the same machine and the same pieces (owner 3 Dec: Move to group · Delete)', () => {
  assert.match(PORT_SEL, /usePhotoSelect\(order, \{ enabled: facts !== null \}\)/, 'the Portfolio does not use the one select hook');
  for (const piece of ['<SelectBar', '<BulkDeleteSheet', '<SelectToastHost', '<PickMenu']) assert.ok(PORT_SEL.includes(piece), `the Portfolio's select does not use ${piece}`);
  assert.match(PORT_SEL, /from '@\/app\/_components\/memories\/photo-select-bar'/, 'the Portfolio draws its own select bar');
  assert.match(PORT_SEL, /from '@\/app\/_components\/memories\/memories-select-sheets'/, 'the Portfolio asks its own delete question');
  // Both Portfolio grids (an opened album and the risen groups) carry the machine onto the shared tile.
  assert.equal((PORT.match(/usePortfolioGridSelect\(/g) ?? []).length, 2, 'a Portfolio grid has no select');
  assert.match(PORT, /<GridTile[\s\S]{0,400}sel=\{id && g\.facts \? g\.select\.tile\(id, \(\) => setShowAt\(i\)\) : undefined\}/, 'the Portfolio tile does not take the select machine’s props');
  assert.match(PORT, /<SelectRow count=\{g\.select\.picked\.length\} onCancel=\{g\.select\.cancel\}/, 'the Portfolio top row is not swapped for "N selected · Cancel"');
  assert.match(PORT, /<GridZoomButtons zoom=\{zoom\} onSelect=\{g\.facts \? g\.select\.start : null\} \/>/, 'a computer has no Select button on the Portfolio grid');
});
