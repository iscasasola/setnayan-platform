/**
 * 🛡 THE BAG'S HARDWARE AND INITIALS LOOK MADE, NOT PRINTED — AND COST NOTHING EXTRA TO DRAW.
 *
 * Controller, 22 Dec 2026 ("keep building the next versions of the makers"): the Bag Maker plan (§4.4, §4.5, §8) asks for a
 * kiss-lock frame, a box clasp and embroidered initials "true to the material". V2 adds what a maker would see on the
 * real thing:
 *
 *   1. A kiss-lock frame's rails carry small domed rivets, evenly spaced along each rail, clear of the clasp.
 *   2. A box (minaudière) push clasp carries a stone: a metal bezel with a pearl cabochon set in it.
 *   3. Initials and the monogram are EMBROIDERED: a padded underlay and a satin-stitch ridge in their own bump picture,
 *      with a split-stitch edge, so they rise off the cloth and catch the light thread by thread.
 *   4. All the new metal is baked into the bag's one metal mesh per part (`hw`), so the draw cost does not grow.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const src = stripComments(readFileSync(join(process.cwd(), 'lib/bag-3d/engine.ts'), 'utf8'));

test('a kiss-lock frame is riveted along its rails, baked into the metal', () => {
  assert.match(src, /nR = Math\.max\(2, Math\.round\(tot \/ 2\.3\)\)/, 'rivets are spaced along the rail');
  assert.match(src, /hw\(HW\.rivet, x, y, sg \* \.41, sg \* PI \/ 2, 0, 0, \.55, key\)/, 'each rivet is baked through hw()');
});

test('the box clasp carries a pearl cabochon in a bezel', () => {
  assert.match(src, /const JEWEL = new THREE\.SphereGeometry\(/);
  assert.match(src, /new THREE\.Mesh\(JEWEL, keepG\(pearlMat\(\)\)\)/);
  assert.match(src, /groups\.lidF\.add\(jw\)/, 'the stone opens with the front shell');
});

test('initials are embroidered: their own bump picture for the padding and the stitches', () => {
  assert.match(src, /map\.userData\.bump = bump/);
  assert.match(src, /bumpMap: keepG\(tex\.userData\.bump\)/, 'the material reads the padding, not the colour picture');
  assert.match(src, /g\.strokeText\(text,/, 'the letters have a split-stitch edge');
});
