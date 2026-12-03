/**
 * bench-deep-link-anchor.test.ts — guards the "Still needs your decision" jump.
 *
 * OWNER REPORT 2026-07-29: *"still needs your decision doesn't jump to the exact
 * accordion cell."* Root cause: the bench rendered ONE anchor,
 * `#slfold-<folderSlug>` (the folder card). The leaf category row had none, so
 * the exact cell was not mis-targeted — it was unreachable. Second defect, same
 * handler: the doorway guessed a fixed `setTimeout` after a `router.push` that
 * REMOUNTS the bench (`page.tsx` keys it on `?open=`), and lost the race
 * silently because it ended in `?.scrollIntoView()` on a null.
 *
 * ── WHY SOURCE ASSERTIONS ────────────────────────────────────────────────────
 * The regression is "an id disappeared from a JSX tree" / "a mount effect
 * stopped firing". There is no DOM in this runner (`tsx --test`, no jsdom, no
 * testing-library in the workspace) and `shortlist-categories.tsx` is a 1900-line
 * client component whose imports reach the Supabase client and the live SKU
 * catalog — rendering it here is not on the table.
 *
 * So the derivation is tested for real (pure functions, both directions) and the
 * two WIRING facts a future edit could silently undo are pinned against the
 * source, in the shape `lib/live-studio-wave8-layout.test.ts` already uses. Each
 * assertion names one regression that would put the owner's bug straight back.
 *
 * MUTATION-CHECKED: deleting `id={... benchTileAnchorId(t.tile) ...}` from
 * `shortlist-categories.tsx` turns
 * "the bench renders the LEAF anchor on every category row" red.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  benchFolderAnchorId,
  benchTileAnchorId,
  benchScrollBehavior,
  scrollBenchAnchor,
} from './bench-anchors';

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = resolve(HERE, '..');
const read = (rel: string) => readFileSync(resolve(WEB, rel), 'utf8');

/** Source with comments stripped — these files document the very strings the
 *  "must NOT appear" assertions forbid, so a raw substring check would read the
 *  documentation as the violation. */
const code = (rel: string) =>
  read(rel)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((l) => !/^\s*(\/\/|\*)/.test(l))
    .join('\n');

const DOORWAY = 'app/dashboard/[eventId]/vendors/_components/team-controls.tsx';
const PAGE = 'app/dashboard/[eventId]/vendors/page.tsx';

/* ═══════════════════════════════════════════════════════════════════════════
   1 · THE IDS — derived in one place, so a caller can't hand-roll a drifting one
   ═══════════════════════════════════════════════════════════════════════════ */

test('anchor ids — leaf and folder are distinct namespaces', () => {
  assert.equal(benchTileAnchorId('reception'), 'sltile-reception');
  assert.equal(benchFolderAnchorId('venue'), 'slfold-venue');
  // The prefixes must not be able to collide: a folder slug can equal a tile id
  // (e.g. 'venue'), and the two anchors would then be the same element.
  assert.notEqual(benchTileAnchorId('venue'), benchFolderAnchorId('venue'));
});

test('anchor ids — the owner-reported categories all resolve', () => {
  // Prod event 044f7e64… lists Reception venue ·
  // Ceremony venue · Catering · Photo & Video. `deepLinkTileForGroup` maps those
  // plan groups onto these catalogue tiles (see your-team.test.ts).
  assert.deepEqual(
    ['reception', 'ceremony_venue', 'catering', 'photo_video'].map(benchTileAnchorId),
    ['sltile-reception', 'sltile-ceremony_venue', 'sltile-catering', 'sltile-photo_video'],
  );
});

/* ═══════════════════════════════════════════════════════════════════════════
   2 · THE LEAF ANCHOR — the whole fix. Remove it and the exact cell is gone.
   ═══════════════════════════════════════════════════════════════════════════ */

// Owner 3 Dec 2026: retire the old bench — the leaf and folder anchors it drew, their scroll offsets and its mount
// scroll left with it. The deep link's job ("land on that category") is now Find's own pick, held just below.

test('?open=<tile> still lands on that category — now Find’s own pick, read from the URL (owner 3 Dec 2026)', () => {
  // The bench (and the remount it rode) retired with the 3 Dec drawing. ?open= now names Find's category, and Find
  // takes it as a prop on every render, so a new ?open= re-draws it without a remount.
  const page = code(PAGE);
  assert.match(page, /\(typeof sp\.c === 'string' && sp\.c\) \|\| \(typeof sp\.open === 'string' && sp\.open\)/);
  assert.match(page, /<FindGrid[\s\S]{0,200}tile=\{findTile\}/);
  assert.doesNotMatch(code('app/dashboard/[eventId]/vendors/_components/find-grid.tsx'), /useState\([^)]*tile/, 'Find copied the category into state — a new ?open= would be ignored');
});

test('the doorway no longer guesses a delay', () => {
  const src = code(DOORWAY);
  assert.doesNotMatch(
    src,
    /setTimeout/,
    'TeamDecisionDoorway must not race the bench remount with a fixed delay — it lost that ' +
      'race silently (it ended in ?.scrollIntoView() on a null).',
  );
  // It hands off to the bench when a remount is coming…
  assert.match(src, /if \(tile && willRemount\) return;/);
  // …and keeps a direct scroll for the two cases a remount cannot cover:
  // a tile-less group, and the same row tapped twice.
  assert.match(
    src,
    /scrollBenchAnchor\(tile \? benchTileAnchorId\(tile\) : benchFolderAnchorId\(folderSlug\)\)/,
  );
});

test('the tile-less doorway carries ?open= through instead of dropping it', () => {
  // Dropping it re-keys the bench, which collapses every folder out from under
  // the folder scroll this branch is in the middle of performing.
  assert.match(code(DOORWAY), /const nextOpen = tile \?\? currentOpen;/);
});

/* ═══════════════════════════════════════════════════════════════════════════
   4 · REDUCED MOTION — CSS cannot reach a programmatic scroll
   ═══════════════════════════════════════════════════════════════════════════ */

test('benchScrollBehavior — reduced motion degrades to an instant jump', () => {
  const original = (globalThis as { window?: unknown }).window;
  const withQuery = (matches: boolean) => {
    (globalThis as { window?: unknown }).window = {
      matchMedia: (q: string) => ({ matches: q.includes('reduce') ? matches : false }),
    };
  };
  try {
    withQuery(true);
    assert.equal(benchScrollBehavior(), 'auto');
    withQuery(false);
    assert.equal(benchScrollBehavior(), 'smooth');
    // matchMedia absent (SSR, old WebView) → the shipped default, never a throw.
    (globalThis as { window?: unknown }).window = {};
    assert.equal(benchScrollBehavior(), 'smooth');
  } finally {
    if (original === undefined) delete (globalThis as { window?: unknown }).window;
    else (globalThis as { window?: unknown }).window = original;
  }
});

test('scrollBenchAnchor reports a miss instead of throwing', () => {
  // No `document` in this runner — a doorway must be able to call it during SSR
  // teardown / on a tile the couple removed from their plan without exploding,
  // and must SAY it missed so the caller can fall back.
  assert.equal(scrollBenchAnchor('sltile-nope'), false);
});
