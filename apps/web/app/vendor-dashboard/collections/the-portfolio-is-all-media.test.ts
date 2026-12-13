/**
 * 🔒 THE PORTFOLIO IS ALL MEDIA (THE ONE BUILD, lane C4 — A3 §5 guard 6 + spec §10 #24).
 *   1 · Its sections are the shipped collections (`collectionRows`) — never rows named after clients; no "Search
 *       portfolio". (Since the approved Portfolio, owner 9 Nov: the "Everything" filter is dropped and who-sees-it is
 *       in the ⚙ — `the-portfolio-is-collections.test.ts`.)
 *   2 · An album OPENS INTO THE BODY (the one panel) with the "+N" tile past what was loaded; the pick for Show is its
 *       own control — one dropdown in the ⚙, no longer a ✓ per row (approved (5)).
 *   3 · Show is greyed until an album is picked, and draws no price, edit or delete control.
 *   4 · The portfolio and logo uploaders compress in the browser; the ⚙ shows no storage price.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => stripComments(readFileSync(join(HERE, rel), 'utf8'));
const VIEW = read('_components/portfolio-view.tsx');
const LIST = read('_components/collections-list.tsx');
const SHOW = read('_components/portfolio-show.tsx');
const SETTINGS = read('_components/portfolio-settings.tsx');
const GROUPS = read('_components/portfolio-groups.tsx');
const DATA = read('collections-data.ts');

test('1 · the shipped collections, no search', () => {
  assert.match(LIST, /Object\.fromEntries\(collectionRows\(input\)/, 'the sections are not the shipped collections');
  assert.doesNotMatch(VIEW + LIST, /Search portfolio/);
  assert.match(VIEW, /<CollectionsList\b/);
});

test('2 · an album opens into the body, every photo on the Memories grid; the pick for Show is its own control (the ⚙ dropdown)', () => {
  assert.match(DATA, /export const ALBUM_PREVIEW = 9;/);
  // 3 Dec 2026 (long-press select answer 8): no "+N" tile — every photo on the Memories grid, loading as it scrolls in.
  assert.match(GROUPS, /MEMORIES_GRID_CLASS/);
  assert.doesNotMatch(GROUPS, /data-album-more|\+\{formatCount\(more\)\}/, 'the "+N" tile came back');
  assert.match(read('../../../app/_components/memories/memories-grid.tsx'), /loading="lazy"/, 'the shared tile no longer loads as it scrolls in');
  assert.match(SETTINGS, /dataAttr="data-portfolio-show-pick"/, 'the pick for Show is not its own control');
});

test('3 · Show is greyed until a pick, and draws nothing but the photos', () => {
  assert.match(VIEW, /const canShow = Boolean\(album && album\.urls\.length > 0\);/);
  // UPDATED ON PURPOSE (owner 2026-11-19, "portfolio simpler approved" · "just one: show and sort"): the pinned row is
  // gone with the header, and the thumb row's one dropdown is Show (a FILTER) + Sort — so the ONE Show ▶ door moved into
  // the ⚙, beside the album pick. It is still greyed until an album is picked, and still says to pick one first.
  assert.match(VIEW, /onPlay=\{canShow \? \(\) => setShowing\(true\) : null\}/, 'Show ▶ opens before an album is picked');
  assert.equal([...SETTINGS.matchAll(/disabled=\{!onPlay\}/g)].length, 1, 'the ⚙’s Show ▶ is live before an album is picked');
  assert.match(SETTINGS, /'Pick an album first\.'/);
  assert.doesNotMatch(SHOW, />[^<{]*(₱|price|Edit|Delete|Remove|caption)[^<]*</i, 'Show draws a price, an edit or a caption');
  assert.doesNotMatch(SHOW, /<(form|input|ActionButton)\b|formatPhp|priceText/, 'Show carries a control or a price');
});

test('4 · uploads compress; the ⚙ types no storage price', () => {
  assert.match(read('../shop/_components/portfolio-form.tsx'), /\n\s*compressImage\n/);
  assert.match(read('../shop/_components/editable-row.tsx'), /\n\s*compressImage\n/);
  // Storage plans are not drawn while none is on sale (simpler pop-ups, 8 Dec 2026: a row that can't be used isn't shown).
  assert.doesNotMatch(SETTINGS, /Not on sale yet/);
  assert.doesNotMatch(SETTINGS, /₱\s?\d|\b\d+\s?GB\b/, 'a storage price or size is typed into the ⚙');
});
