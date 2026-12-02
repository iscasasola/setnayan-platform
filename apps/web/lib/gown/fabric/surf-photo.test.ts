/**
 * Gown Maker part 3 · the photo relief tile (Carmina B1 `surfPhotoTile`): her fabric photo's fine detail becomes the
 * relief, at the photo's own cm, seamless, as deep as the fabric type's yarn, the same every time, and a flat photo
 * gives a flat cloth (the photo's large-scale light is taken out).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { GOWN_SURF_PHOTO_PX, gownSurfPhotoTile } from './surf-photo';
import { GOWN_SURF } from './surf';

const W = 128;
/** A SAMPLE photo: a fine horizontal rib (every 4 px) under a broad light-to-dark sweep, W × W RGBA. */
function ribbed(sweep = true): Uint8ClampedArray {
  const px = new Uint8ClampedArray(W * W * 4);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const v = 150 + (y % 4 < 2 ? 25 : -25) + (sweep ? (x / W) * 60 : 0), o = (y * W + x) * 4;
    px[o] = px[o + 1] = px[o + 2] = v; px[o + 3] = 255;
  }
  return px;
}
const slopeY = (t: ReturnType<typeof gownSurfPhotoTile>) => { let lo = 255, hi = 0; for (let i = 1; i < t.px.length; i += 4) { lo = Math.min(lo, t.px[i]!); hi = Math.max(hi, t.px[i]!); } return hi - lo; };

test('the photo tile is the stock tile\'s size and layout, at the photo\'s own cm', () => {
  assert.equal(GOWN_SURF_PHOTO_PX, GOWN_SURF.W);
  const t = gownSurfPhotoTile(ribbed(), W, 8, 6, 'taffeta');
  assert.equal(t.px.length, W * W * 4);
  assert.equal(t.W, W);
  assert.deepEqual([t.wmm, t.hmm], [80, 60]);
  assert.deepEqual(t.repeat, [1000 / 80, 1000 / 60], 'tiles a metre from her cm');
  assert.deepEqual(t.offset, [0, 0], 'no weave jitter and no lace mark on a photo');
  assert.equal(t.seq, false);
  for (let i = 3; i < t.px.length; i += 4) assert.equal(t.px[i], 255, 'no thread-or-gap: the cover stays whole');
});

test('the fine rib becomes relief; a flat photo gives a flat cloth; the broad sweep of light is taken out', () => {
  const rib = gownSurfPhotoTile(ribbed(), W, 8, 8, 'satin');
  assert.ok(slopeY(rib) > 100, `the rib reads across the weave (green spread ${slopeY(rib)})`);
  const flat = new Uint8ClampedArray(W * W * 4).fill(200);
  const f = gownSurfPhotoTile(flat, W, 8, 8, 'satin');
  assert.ok(f.smax < 1e-3, `a flat photo is flat (smax ${f.smax})`);
  // With or without the sweep the relief is the same rib: the photo's large-scale light is not relief.
  const a = gownSurfPhotoTile(ribbed(true), W, 8, 8, 'satin'), b = gownSurfPhotoTile(ribbed(false), W, 8, 8, 'satin');
  let d = 0;
  for (let i = 1; i < a.px.length; i += 4) d = Math.max(d, Math.abs(a.px[i]! - b.px[i]!));
  assert.ok(d <= 40, `the sweep leaks into the relief (${d})`);
});

test('as deep as the fabric type\'s yarn: a coarse cloth deeper than a fine one; unknown is satin', () => {
  const fine = gownSurfPhotoTile(ribbed(), W, 8, 8, 'organza'), coarse = gownSurfPhotoTile(ribbed(), W, 8, 8, 'linen'), none = gownSurfPhotoTile(ribbed(), W, 8, 8, null), satin = gownSurfPhotoTile(ribbed(), W, 8, 8, 'satin');
  assert.ok(coarse.smax > fine.smax, 'linen deeper than organza');
  assert.equal(none.smax, satin.smax);
});

test('the same photo gives the same tile every time', () => {
  const h = (t: ReturnType<typeof gownSurfPhotoTile>) => createHash('sha1').update(t.px).digest('hex');
  assert.equal(h(gownSurfPhotoTile(ribbed(), W, 8, 8, 'jusi')), h(gownSurfPhotoTile(ribbed(), W, 8, 8, 'jusi')));
});
