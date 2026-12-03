/**
 * the-update-card-rests-under-the-bar.test.ts — "SETNAYAN WAS UPDATED" RESTS UNDER THE TOP BAR, CENTRED ON THE PAGE
 * AREA, AND ITS ENTRANCE NEVER STARTS ABOVE THE SCREEN (owner approved 3 Dec 2026, corpus
 * `prototypes/floating_notice_card_2026-12-03/` § 5).
 *
 * It was fixed 8 px from the window's top edge: over the top bar and the event's name, centred on the WHOLE window (so
 * off-centre over the page beside the rail), and it dropped in from 16 px higher — 8 − 16 put its top edge above the
 * screen while it was already opaque.
 *
 *   1 · at 1280 (the rail beside the page) the card's top is at or below the bar's bottom, and its box is the page area,
 *       so it is centred on the page, not the window; with no bar it keeps the safe-area place; with no page, the window;
 *   2 · the entrance travels no further up than the gap it rests in;
 *   3 · the component measures the real bar (`.shell-topbar`) and the real page (`<main>`) and places the card with it.
 *
 * SABOTAGE (each seen red, then restored): `+ UNDER_THE_BAR_GAP` → `- UNDER_THE_BAR_GAP` (1 red) · the drop back to
 * `-16px` (2 red) · the `style={place …}` dropped from the place (3 red).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { UNDER_THE_BAR_GAP, updateCardPlace } from '@/lib/build-version';

const WEB = join(__dirname, '..');
const read = (rel: string) => readFileSync(join(WEB, rel), 'utf8');

test('1 · at 1280 the card rests under the bar, centred on the page area', () => {
  // The event dashboard at 1280: the top bar ends at 61 px, the rail takes 240 px, the page is the rest.
  const bar = 61;
  const page = { left: 240, width: 1040 };
  const p = updateCardPlace({ barBottom: bar, pageLeft: page.left, pageWidth: page.width, viewport: 1280 });
  assert.ok(p.top !== null && p.top >= bar, `the card's top (${p.top}) is above the bar's bottom (${bar})`);
  assert.equal(p.top, bar + UNDER_THE_BAR_GAP);
  assert.equal(p.left + p.width / 2, page.left + page.width / 2, 'centred on the window, not the page area');
  // A phone: no rail, the bar 56 px.
  const phone = updateCardPlace({ barBottom: 56, pageLeft: 0, pageWidth: 390, viewport: 390 });
  assert.deepEqual(phone, { top: 64, left: 0, width: 390 });
  // The bar slid away (phone scroll): the class's safe-area place.
  assert.equal(updateCardPlace({ barBottom: null, pageLeft: 0, pageWidth: 390, viewport: 390 }).top, null);
  assert.equal(updateCardPlace({ barBottom: -40, pageLeft: 0, pageWidth: 390, viewport: 390 }).top, null);
  // No page area measured: the whole window.
  assert.deepEqual(updateCardPlace({ barBottom: 61, pageLeft: 0, pageWidth: 0, viewport: 1280 }), { top: 69, left: 0, width: 1280 });
  // A page wider than the window is clamped to it.
  assert.deepEqual(updateCardPlace({ barBottom: 61, pageLeft: 240, pageWidth: 4000, viewport: 1280 }), { top: 69, left: 240, width: 1040 });
});

test('2 · the entrance never starts above the screen edge', () => {
  const css = read('app/_components/stale-tab-notice.module.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const start = /@starting-style\s*\{\s*\.drop\s*\{\s*translate:\s*0\s+(-?\d+)px;/.exec(css);
  assert.ok(start, 'the drop’s starting place was not found');
  const up = -Number(start[1]);
  assert.ok(up <= UNDER_THE_BAR_GAP, `it starts ${up} px up from a ${UNDER_THE_BAR_GAP} px gap — its top edge leaves the screen`);
  const place = /const FLOATING_NOTICE_PLACE =\s*'([^']+)'/.exec(stripComments(read('app/_components/stale-tab-notice.tsx')))?.[1] ?? '';
  const fallback = Number(/top-\[calc\((\d+)px\+env\(safe-area-inset-top\)\)\]/.exec(place)?.[1]);
  assert.equal(fallback, UNDER_THE_BAR_GAP, 'the no-bar place is not the same gap the entrance is sized to');
});

test('3 · the component measures the real bar and page and places the card with them', () => {
  const src = stripComments(read('app/_components/stale-tab-notice.tsx'));
  assert.match(src, /document\.querySelector<HTMLElement>\('\.shell-topbar'\)/);
  assert.match(src, /document\.querySelector\('main'\)\?\.getBoundingClientRect\(\)/);
  assert.match(src, /const next = updateCardPlace\(\{/);
  assert.match(src, /style=\{place \? \{ top: place\.top \?\? undefined, left: place\.left, width: place\.width, right: 'auto' \} : undefined\}/);
});
