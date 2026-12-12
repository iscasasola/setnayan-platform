/**
 * 👻 MEMORIES WAITS ON ITS OWN GHOST (Phase 8 · Host 2, board `layout-photo-gallery.html`, "Memories · Loading": "Ghost:
 * “Papic”, “credits left” and the button words show at once. The grid is grey tiles, 3 across. Today the skeleton draws
 * list rows.")
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { DESK_DEFAULT, PHONE_DEFAULT } from '@/lib/gallery-zoom';

const src = stripComments(readFileSync(join(__dirname, 'loading.tsx'), 'utf8'));

test('the loading file is the page: Papic block, top row, a grid of grey tiles; no list rows', () => {
  assert.doesNotMatch(src, /ListPageSkeleton|FormPageSkeleton/, 'the list skeleton is back where a grid loads');
  assert.match(src, /<Ghost known="Papic"/);
  assert.match(src, /<Ghost known="credits left"/);
  assert.match(src, /const BUTTON_WORDS = \['Add photos', 'Get more credits'\] as const;/);
  assert.match(src, /<Ghost known="All"/);
  // The grid's columns are the gallery's own defaults, edge to edge like MemoriesGridFrame.
  assert.equal(PHONE_DEFAULT, 3, 'the gallery’s phone columns changed: move the Ghost with them');
  assert.equal(DESK_DEFAULT, 6, 'the gallery’s desktop columns changed: move the Ghost with them');
  assert.match(src, /-mx-4 grid grid-cols-3 gap-0\.5 sm:-mx-6 lg:-mx-8 lg:grid-cols-6/);
  assert.match(src, /aspect-square/);
  assert.match(src, /tab:mx-auto tab:w-full tab:max-w-3xl lg:max-w-none/, 'the Ghost left the page’s stage');
  assert.doesNotMatch(src, /<(a|button|Link|ActionButton)\b|onClick|href=|animate-pulse|animate-spin/);
});
