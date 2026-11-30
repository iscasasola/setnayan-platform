/**
 * 🔦 WALKTHROUGH 3 (30 Nov 2026): THE RING NEVER STAYS ON A SPOT ITS TARGET HAS LEFT.
 *
 * Guests at 820 × 1180, an event with 0 guests, first visit: step 1 "List, Map and ⚙" drew its ring on the empty place
 * under the header that the `Guests · List ▾` row had just left — the row had moved up into its pinned bar
 * (`data-pinned`, set on the holder after mount). The engine re-measured only on a 350 ms tick, and a target it could
 * not light that tick kept the OLD ring through the 1.4 s grace meant for a page still arriving.
 *
 * Properties:
 *   1 · `ringWhileUnlit`: a target on the page but unlit clears the ring at once; an absent one holds through the grace;
 *   2 · the engine uses that rule, and asks again on a scroll, a finished glide and a changed page (`data-pinned`).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { ringWhileUnlit } from './spotlight-geometry';

test('1 · a target on the page never keeps a stale ring; a page still arriving holds it through the grace', () => {
  assert.equal(ringWhileUnlit(true, 0, 1400), 'clear', 'the row moved: the old ring marks an empty spot');
  assert.equal(ringWhileUnlit(true, 5000, 1400), 'clear');
  assert.equal(ringWhileUnlit(false, 0, 1400), 'hold', 'the next page is arriving: the ring glides on from here');
  assert.equal(ringWhileUnlit(false, 1400, 1400), 'hold');
  assert.equal(ringWhileUnlit(false, 1401, 1400), 'clear');
});

test('2 · the engine asks the rule, and re-places on scroll, glide end and a pinned row', () => {
  const s = readFileSync(join(__dirname, '../app/_components/spotlight-tour.tsx'), 'utf8');
  assert.match(s, /ringWhileUnlit\(drawn\(step\.anchor\) !== null, now - missingSince\.current, GRACE_MS\) === 'clear'\) setBox\(null\)/);
  assert.doesNotMatch(s, /if \(now - missingSince\.current > GRACE_MS\) setBox\(null\);/, 'the grace holds a stale ring again');
  assert.match(s, /document\.addEventListener\('scroll', soon, \{ capture: true, passive: true \}\)/);
  assert.match(s, /document\.addEventListener\('transitionend', soon, true\)/);
  assert.match(s, /attributeFilter: \[[^\]]*'data-pinned'[^\]]*\]/, 'the pinned row no longer re-places the ring');
});
