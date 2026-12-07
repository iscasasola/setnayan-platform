/**
 * ⌘K FINDS A PLACE BY THE WORDS PEOPLE TYPE — read from ONE list, hung on the ONE menu.
 *
 * History: the palette and the phone's "All surfaces" grid once kept two alias tables and drifted. On 6 Dec 2026 the
 * grid and the legacy shadow menu (`admin-nav-groups.tsx`) retired (consolidation audit § 2.5); ⌘K reads the live menu
 * (`ADMIN_MERGED_PAGES`) and the hand-picked words ride along by address (`admin-search-words.ts`). This guard holds
 * that the words still exist, still reach a destination, and are never re-declared beside the palette.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ADMIN_MERGED_PAGES } from '@/lib/admin/admin-pages';
import { buildDestinations } from './admin-destinations';
import { ADMIN_SEARCH_EXTRAS, ADMIN_SEARCH_WORDS } from './admin-search-words';

const HERE = join(process.cwd(), 'app/admin/_components');
const PALETTE = readFileSync(join(HERE, 'admin-command-palette.tsx'), 'utf8');
const DESTS = readFileSync(join(HERE, 'admin-destinations.ts'), 'utf8');

test('the palette reads the shared words, never a local copy', () => {
  assert.match(DESTS, /ADMIN_SEARCH_WORDS\.get\(/, 'the destinations no longer read the shared words');
  assert.doesNotMatch(PALETTE, /const ALIASES\s*[:=]/, 'the palette re-declared its own alias table');
  assert.doesNotMatch(DESTS, /const ALIASES\s*[:=]/, 'the destinations re-declared their own alias table');
});

test('the words the owner actually typed resolve to a page', () => {
  const dests = buildDestinations();
  for (const word of ['pending', 'refund', 'proof', 'screenshot', 'gcash', 'erasure', 'scam']) {
    assert.ok(
      dests.some((d) => d.source === 'menu' && d.hay.includes(word)),
      `typing "${word}" would find nothing — no admin place's words contain it`,
    );
  }
});

test('every address the words are filed under is a place the live menu answers to', () => {
  const addresses = new Set([
    ...ADMIN_MERGED_PAGES.flatMap((p) => p.views.flatMap((v) => [v.href, ...(v.match ?? []), ...(v.olds ?? [])])),
    ...ADMIN_SEARCH_EXTRAS.map((x) => x.href),
  ]);
  const pathOf = (h: string) => h.split(/[?#]/)[0];
  const paths = new Set([...addresses].map(pathOf));
  const orphans = [...ADMIN_SEARCH_WORDS.keys()].filter((h) => !addresses.has(h) && !paths.has(pathOf(h)));
  assert.deepEqual(orphans, [], `these words are filed under addresses no menu place answers to: ${orphans.join(', ')}`);
});
