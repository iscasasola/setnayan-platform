/**
 * 🧹 THE SHOP'S SIX TILES, DRAWN PROPERLY (owner 15 Dec 2026: *"no keep it. but just make sure the interface is
 * proper"* — keep Promote's "Shop · Promote ▾" row and Badges' "Choose what shows on your Shop"). Each screen was drawn
 * in its full-screen frame at 390 × 844 and 1280 × 800 and looked at. Held here:
 *
 *   1 · NO SECOND TITLE BAR — a page's pinned row (the Toolkit's count, Badges' line, Promote's ▾ row) wore the page's
 *       tinted ground and a hairline straight under the screen's head. In the tile it is a plain row on the screen's
 *       ground; Promote's ⚙ (a second settings door, two rows from the Settings tile) is not drawn there.
 *   2 · ONE NAME, ONCE — Business no longer prints "Business" under a head that says Business (the heading stays for
 *       a screen reader; the count says "5 graphs"); Plan no longer prints "Your plan" under "Plan".
 *   3 · A ROW'S LINE IS NOT CUT — in the six screens a row's line wraps instead of ending in "…".
 *   4 · BUSINESS OPENS ON ITS FIRST GRAPH ON A COMPUTER — the carousel read its slides' place against the page, so in a
 *       centred column it opened one card off.
 *   5 · PROMOTE'S THREE SCREENS HAVE SIDE ROOM — My QRs · Prints · Gifts were drawn flush to the screen's edge.
 *   6 · "CHOOSE WHAT SHOWS ON YOUR SHOP" DOES SOMETHING, AND CAN BE UNDONE — the pick is what the Shop tab's Badges card
 *       draws; a badge on the Shop has Remove; the picker says what it is (the supplier's own card, not couples').
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { awardsOnShop, type Award, type AwardsModel } from '@/lib/shop-awards';
import { shopBadgesShown } from '@/lib/supplier-store';
import type { ShelfTile } from '@/lib/shop-badge-shelf';

const code = (rel: string) => stripComments(readFileSync(join(process.cwd(), rel), 'utf8'));
const SHOP = 'app/vendor-dashboard/shop';
const css = code('app/vendor-dashboard/_components/supplier-panel.css');
const FOUR = `:is([data-rise-screen^='supplier-panel-shop-business'], [data-rise-screen^='supplier-panel-shop-promote'], [data-rise-screen^='supplier-panel-shop-store'], [data-rise-screen^='supplier-panel-shop-badges'])`;
const SIX = `${FOUR.slice(0, -1)}, [data-rise-screen='avatar-settings'], [data-rise-screen='avatar-plan'])`;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

test('1 · a pinned row in a tile is a plain row, and Promote keeps its ▾ without a second ⚙', () => {
  assert.match(css, new RegExp(`${esc(FOUR)}\\s+\\[data-panel-body\\]\\s+:is\\(\\[data-tool-pin\\], \\[data-shop-pin\\]\\) \\{\\s*position: static;\\s*background: transparent !important;\\s*box-shadow: none;`), 'a pinned row is a tinted band under the head again');
  const seg = code(`${SHOP}/_components/shop-segments.tsx`);
  assert.match(seg, /const risen = useRiseClose\(\) !== null;/);
  // Details and Your page, risen by their own address, keep the ⚙'s sheet with NO button (25 Dec 2026: a link to the
  // papers landed there on nothing). Promote's tile still gets neither.
  assert.match(seg, /const rises = on === 'details' \|\| on === 'page';[\s\S]*\{risen && !rises \? null : <ShopSettings body=\{gearBody\} local=\{rises\} bare=\{risen\} \/>\}/, 'Promote’s tile draws a second ⚙');
  // The row itself is kept (owner: "no keep it"), on the page and so in the tile.
  assert.match(code(`${SHOP}/promote/page.tsx`), /<ShopSegments on="promote"/);
  assert.match(seg, /data-shop-pin=\{on\}/);
});

test('2 · Business and Plan are named once', () => {
  const carousel = code('app/vendor-dashboard/performance/_components/analytics-carousel.tsx');
  assert.match(carousel, /<h2 id="shop-analytics-h" className=\{props\.addHref \? 'sr-only' : 'home-k2 !my-0'\}>/, 'Business prints its name under the head again');
  assert.match(carousel, /\{formatCount\(graphCount\)\} \{graphCount === 1 \? 'graph' : 'graphs'\}/, 'the count no longer says what it counts');
  assert.match(css, /\[data-rise-screen='avatar-plan'\] \[data-plan-screen\] > h1 \{\s*position: absolute;\s*width: 1px;/, 'Plan prints "Your plan" under "Plan" again');
  assert.match(code('app/vendor-dashboard/subscription/_components/plan-screen.tsx'), /data-plan-screen=""/);
});

test('3 · a row’s line wraps in the six screens', () => {
  assert.match(code('app/vendor-dashboard/customers/_components/dates-row.tsx'), /data-dates-row-line=""/, 'a row’s line lost its mark');
  assert.match(css, new RegExp(`${esc(SIX)}\\s+\\[data-dates-row-line\\] \\{[^}]*white-space: normal;`), 'a row’s line is cut at one line in the tiles');
});

test('4 · the carousel reads its slides against its own track', () => {
  const track = /\.track \{([^}]*)\}/.exec(code('components/snap-carousel.module.css'))?.[1] ?? '';
  assert.match(track, /position: relative;/, 'offsetLeft is read against the page: in a centred column the carousel opens one card off');
});

test('5 · Promote’s My QRs · Prints · Gifts screens have side room', () => {
  const rows = code(`${SHOP}/promote/_components/promote-rows.tsx`);
  assert.match(rows, /<div className="px-4 pt-3 sm:px-6[^"]*" data-promote-screen=\{cur\.key\}>\s*\{body\[cur\.key\]\}/, 'the three screens are drawn flush to the edge');
});

const award = (id: string, kind: 'badge' | 'seal', lit: boolean) => ({ id, kind, lit }) as unknown as Award;
const MODEL = {
  badges: [award('completed_bookings', 'badge', true), award('five_star_reviews', 'badge', false), award('gifts_given', 'badge', true), award('trusted_by', 'badge', true), award('invites', 'badge', false)],
  seals: [award('verified', 'seal', true), award('top10', 'seal', false)],
} as unknown as AwardsModel;
const ids = (a: Award[]) => a.map((x) => x.id);

test('6 · the pick is what the Shop tab’s Badges card draws, and it can be undone', () => {
  // Never picked: every earned badge, as before. Picked: those, in the shop's order. None: the seals alone.
  assert.deepEqual(ids(awardsOnShop(MODEL, null)), ['completed_bookings', 'gifts_given', 'trusted_by', 'verified']);
  assert.deepEqual(ids(awardsOnShop(MODEL, ['trusted_by', 'completed_bookings'])), ['trusted_by', 'completed_bookings', 'verified']);
  assert.deepEqual(ids(awardsOnShop(MODEL, ['five_star_reviews', 'trusted_by', 'trusted_by'])), ['trusted_by', 'verified'], 'a badge not earned yet draws nothing; one picked twice draws once');
  assert.deepEqual(ids(awardsOnShop(MODEL, [])), ['verified']);

  // The picker lists what the card draws.
  const tiles = [
    { key: 'completed_bookings', state: 'earned' },
    { key: 'five_star_reviews', state: 'locked' },
    { key: 'gifts_given', state: 'earned' },
    { key: 'verified', state: 'earned' },
  ] as unknown as ShelfTile[];
  assert.deepEqual(shopBadgesShown(null, tiles), ['completed_bookings', 'gifts_given']);
  assert.deepEqual(shopBadgesShown(['gifts_given', 'nonsense'], tiles), ['gifts_given']);
  assert.deepEqual(shopBadgesShown([], tiles), []);

  // The wiring: the Shop reads the pick and hands it to the card; the card draws through `awardsOnShop`.
  assert.match(code(`${SHOP}/page.tsx`), /readStoreLayout\(supabase, vendorId\)\s*\.then\(\(l\) => l\?\.badges \?\? null\)/);
  assert.match(code(`${SHOP}/_components/shop-cover.tsx`), /<AwardsCard model=\{d\.awards\} picked=\{d\.awardPicks \?\? null\} \/>/);
  assert.match(code(`${SHOP}/_components/badges-list.tsx`), /const lit = model \? awardsOnShop\(model, picked\) : \[\];/);

  // Remove on each badge on the Shop, and words that say what the pick does.
  const screens = code(`${SHOP}/store/_components/store-screens.tsx`);
  assert.match(screens, /fields=\{\{ row: 'badges', intent: 'remove', key: shown\.filter\(\(k\) => k !== t\.key\) \}\}/, 'a badge on the Shop cannot be taken off');
  assert.match(screens, /fields=\{\{ row: 'badges', intent: 'add', key: \[\.\.\.shown, t\.key\] \}\}/);
  assert.match(screens, /BADGE_PICK_WHAT = 'These show on the Badges card of your Shop tab once you have earned them\. Your seals always show\. Couples do not see this card\.'/);
  assert.doesNotMatch(code(`${SHOP}/_components/badges-list.tsx`), /couples see on your Shop/, 'the picker says couples see it; they do not');
});
