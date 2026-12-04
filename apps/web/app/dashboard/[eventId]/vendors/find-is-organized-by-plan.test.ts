/**
 * find-is-organized-by-plan.test.ts — 📋 FIND IS ORGANIZED AROUND WHAT THE COUPLE IS PLANNING.
 *
 * Owner 2026-11-12, verbatim: "Yes, build it" — on the approved prototype `suppliers-one-prototype-2026-11-12`
 * (Fable), with four answers: "Ask for a quote" is the ONE verb on cards and liked photos · the covered count counts
 * *"only the ones listed"* · 3 suggested cards and 4 idea photos · asking is never automatic (*"needs to press"*).
 *
 *   1  (superseded 2026-11-17 — the row is Find · Build · Book, held by lib/suppliers-one-dropdown.test.ts)
 *   2  Find lists only the categories with someone in them (`listedOnly`), and the shell's Build N/M counts the same rows
 *   3  an opened category reads Booked → Asked → Liked ideas → Suggested for you → Ideas; booked → "✓ Done · Search again"
 *   4  "Suggested for you" is three cards and ONE "Search all <Category> (N) ›"; Ideas is four part tiles + "More ideas"
 *   5  a liked photo links to its shop and card, and its "Ask for a quote" is the card's own words — only on a press
 *   6  a brand-new event says so, with the way in
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { buildFindInspiration, likedFromLine } from '@/lib/find-inspiration';
import type { InspirationPart } from '@/lib/inspiration-parts';

const read = (p: string) => stripComments(readFileSync(join(__dirname, p), 'utf8'));
const SHELL = read('_components/services-takeover.tsx');
// owner 3 Dec: retire the old bench — shortlist-categories.tsx (the opened-category list) is gone.
const INSP = read('_components/find-inspiration.tsx');
const PAGE = read('page.tsx');

// 1 · SUPERSEDED 2026-11-17 (owner: "the find build book" — search · cart · orders, drawing v15): the pinned row's
// Find ▾ with meanings, its fraction and the ▶ next page are gone; the row is three plain steps with read badges.
// That rule is held in ONE place, `lib/suppliers-one-dropdown.test.ts` (tests 1–2), so it is not re-asserted here.
test('1 · the pinned row is the switch alone (no steps since 1 Dec 2026; no way back since Builds left, 3 Dec 2026)', () => {
  const at = SHELL.indexOf('data-suppliers-stick=""');
  const row = SHELL.slice(SHELL.lastIndexOf('<div', at), SHELL.indexOf('{/* ── ONE BODY', at));
  assert.ok(row.length > 0, 'the pinned row moved — re-anchor');
  assert.match(row, /<PillSelector\b/, 'the Find | My list switch left the pinned row');
  assert.doesNotMatch(row, /data-sup-back=""/, 'a way back is on the row again — there is no third body to come back from');
  assert.doesNotMatch(row, /data-sup-steps=""/, 'the retired Find · Build · Book steps are back');
});

test('2 · Build N/M and Build\'s lines count ONE ring, resolved once with listedOnly', () => {
  // owner 3 Dec: retire the old bench — its own listedOnly ring went with it; Build's one ring is held below.
  // 📋 One ring for Build's lines AND Build N/M (walkthrough 29 Nov, item 4): it is resolved once with `listedOnly`.
  assert.match(PAGE, /const buildRing = resolveBenchRing\(\{[^}]*pinnedTile: sp\.open \?\? null,\s*starterTiles: \[[^\]]*\],\s*listedOnly: true,\s*\}\);/, 'Build counts rows Find does not list');
  assert.match(PAGE, /const ringTiles = buildRingTiles;\s*const ring = buildRing;\s*liveTallyBase\.ring/, 'Build N/M resolves a ring of its own again');
  assert.match(PAGE, /const ring = buildRing;\s*const priceByVendorId/, 'Build’s lines resolve a ring of their own again (the "Nobody yet" fold grew categories Home never counts)');
  assert.equal((PAGE.match(/resolveBenchRing\(/g) ?? []).length, 1, 'a second ring on the page');
});

// owner 3 Dec: retire the old bench — test 3 held the old opened category's order (Booked → Asked → Liked → Suggested →
// Ideas); Find is a grid of cards under the category's inspiration now.

test('4 · Find draws four idea tiles over a category', () => {
  // owner 3 Dec: retire the old bench — "Suggested for you" (three cards, one Search all) went with it; the four idea
  // tiles on an opened category remain, now drawn by the page into Find.
  assert.match(PAGE, /<FindInspirationStrip board=\{findInspiration\} tile=\{findTile\} href=\{findBoardHref\(eventId\)\} max=\{4\} \/>/);
  assert.match(INSP, /\(board\.byTile\[tile\] \?\? \[\]\)\.slice\(0, max \?\? Infinity\)/);
});

test('5 · a liked photo links to its card; its Ask is the card’s own words, and only a press asks', () => {
  const part: InspirationPart = {
    slotKey: 'table',
    label: 'Table setting',
    kind: 'part',
    homeCategoryId: 'catering',
    alsoCategoryIds: [],
    services: null,
    hidden: false,
    sortOrder: 0,
  };
  const board = buildFindInspiration(
    [part],
    [
      { slotKey: 'table', imageUrl: 'a.jpg', fromSupplier: true, vendorProfileId: 'p1', vendorServiceId: 's1' },
      { slotKey: 'table', imageUrl: 'b.jpg', fromSupplier: true, vendorProfileId: 'p2', vendorServiceId: null },
      { slotKey: 'table', imageUrl: 'c.jpg', fromSupplier: false, vendorProfileId: null },
    ],
    new Set(['p1']),
    { shops: new Map([['p1', 'Kusina ni Lola'], ['p2', 'Hizon’s Catering']]), cards: new Map([['s1', 'Full buffet']]) },
  );
  assert.equal(board.read, 'ok');
  if (board.read !== 'ok') return;
  const liked = board.liked.catering ?? [];
  assert.equal(liked.length, 3);
  assert.equal(likedFromLine(liked[0]!), 'From Kusina ni Lola · Full buffet');
  assert.equal(liked[0]!.onList, true);
  assert.equal(likedFromLine(liked[1]!), 'From Hizon’s Catering', 'a photo with no card names its shop alone');
  assert.equal(liked[1]!.onList, false);
  assert.equal(likedFromLine(liked[2]!), null, 'a community photo names a shop');
  // A shop whose name could not be read is never named — the photo falls back to "Find who does this".
  const unread = buildFindInspiration([part], [{ slotKey: 'table', imageUrl: 'a.jpg', fromSupplier: true, vendorProfileId: 'p1', vendorServiceId: 's1' }], new Set(), null);
  if (unread.read === 'ok') assert.equal(likedFromLine(unread.liked.catering![0]!), null);
  // The words and control are the card's: cardVerbWords('ask') on an ActionButton.
  assert.match(INSP, /const ask = cardVerbWords\('ask'\);[\s\S]*?<ActionButton[\s\S]*?label=\{ask\.label\}[\s\S]*?onClick=\{\(\) => onAsk\(p\)\}/);
  // owner 3 Dec: retire the old bench — its askLiked (the only press) went with it; nothing asks automatically.
  assert.doesNotMatch(PAGE, /askLiked\(/);
});

// owner 3 Dec: retire the old bench — test 6 held the bench's own empty line; My list's empty is held by its own test.
