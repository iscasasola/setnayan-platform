/**
 * 🎞 A CLIP'S STILL IS NEVER BLACK (owner, 13 Dec 2026; cale-ice's stored still measured pure black). See still-frame.ts.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { STILL_BLACK_LUMA, isNearBlack, meanLuma, stillTryTimes } from './still-frame';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = (p: string) => readFileSync(join(WEB, p), 'utf8');

/** n pixels of one colour, RGBA. */
const fill = (n: number, r: number, g: number, b: number) => Array.from({ length: n }, () => [r, g, b, 255]).flat();

test('a pure black frame is near-black (cale-ice\'s still: mean 0)', () => {
  assert.equal(meanLuma(fill(16, 0, 0, 0)), 0);
  assert.equal(isNearBlack(fill(16, 0, 0, 0)), true);
});

test('a near-black lead-in (JPEG noise in the dark) is refused too', () => {
  assert.equal(isNearBlack(fill(16, 6, 5, 7)), true);
});

test('a dusk or night photo is kept — dark is not black', () => {
  assert.equal(isNearBlack(fill(16, 40, 30, 50)), false);
  // A sunset silhouette: mostly dark, a bright band.
  assert.equal(isNearBlack([...fill(12, 4, 4, 6), ...fill(4, 230, 140, 60)]), false);
  assert.ok(STILL_BLACK_LUMA > 0 && STILL_BLACK_LUMA < 30);
});

test('the moments tried: ~1 s in first, then later, never past the end, never twice', () => {
  assert.deepEqual(stillTryTimes(15), [1, 2, 3, 3.75, 7.5]);
  assert.deepEqual(stillTryTimes(4), [1, 2, 3]);
  assert.deepEqual(stillTryTimes(2), [1]);
  assert.deepEqual(stillTryTimes(1), [0.5]);
  assert.deepEqual(stillTryTimes(NaN), [0]);
  for (const d of [2.5, 3, 6, 9.4, 15]) for (const t of stillTryTimes(d)) assert.ok(t >= 0 && t < d, `${t} is outside a ${d} s clip`);
});

test('the grab tries the moments in turn, skips a near-black frame, and waits for a painted one', () => {
  const s = src('app/dashboard/[eventId]/_components/std-media-picker.tsx');
  const fn = s.slice(s.indexOf('export function extractPosterFrame'), s.indexOf('\n}\n', s.indexOf('export function extractPosterFrame')));
  assert.match(fn, /times = stillTryTimes\(video\.duration\);/);
  assert.match(fn, /if \(isNearBlack\(pctx\.getImageData\(0, 0, probe\.width, probe\.height\)\.data\)\) \{\s*firstDark \?\?= canvas;\s*return next\(\);/);
  assert.match(fn, /requestVideoFrameCallback/);
  // Refusing black is the cover's and scene's choice; any other caller still gets a still (a Save the Date film needs one).
  assert.match(fn, /if \(!opts\.refuseBlack && firstDark\) return firstDark\.toBlob/);
});

test('the cover and a scene background refuse a black still (no poster beats a black one)', () => {
  for (const f of [
    'app/dashboard/[eventId]/launch/_components/stage-panel/cover-words-background.tsx',
    'app/dashboard/[eventId]/website/editor/_components/scene-background-row.tsx',
  ]) {
    assert.match(src(f), /extractPosterFrame\(file, \{ refuseBlack: true \}\)/, `${f} may store a black still`);
  }
});
