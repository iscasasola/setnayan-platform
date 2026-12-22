/**
 * 🛡 THE BAG'S SECOND REALISM PASS STAYS IN — AND STAYS AS CHEAP ON A PHONE.
 *
 * Controller, 22 Dec 2026 ("keep building the next versions of the makers"): the Bag Maker's in-app 3D gets the
 * fixes its B4 review left open. Each one is a shape in the engine that is easy to "tidy" back into the old look,
 * so this pins the shape, not the numbers around it:
 *
 *   1. Rose petals have a ROUND top (their width falls off near the tip) and their roll eases off at the very edge,
 *      so a corner never curls into a pointed shard; the satin sheen is a broad soft band, not a thin crescent.
 *   2. A leaf has a midrib and side veins and a curled edge — it is drawn from its own index (`k`), not one plain
 *      triangle repeated.
 *   3. A finger's joint is a bar across the finger (the two condyles), not one round ball.
 *   4. On a handle the thumb lies ALONG the handle over the fingers, and the held view looks from the thumb's side,
 *      so the whole thumb shows — not just its tip.
 *   5. The handle's stitches sit on the handle's skin.
 *   6. The pouch's tassels are threads (a head and a skirt of strands), and its casing is stitched above and below
 *      the cord.
 *   7. Beads on a round bag keep clear of the roses and the initials.
 *   8. No debugging hook is left on `globalThis`, and the phone rule holds: one hemisphere + one key + one fill light.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const src = stripComments(readFileSync(join(process.cwd(), 'lib/bag-3d/engine.ts'), 'utf8'));

test('rose petals are round-topped and their roll eases off at the edge', () => {
  assert.match(src, /Math\.sqrt\(1 - \.78 \* sstep\(\.5, 1, t\) \*\* 2\)/, 'the petal narrows to a round top');
  assert.match(src, /\(1 - \.6 \* sstep\(\.62, 1, t\)\)/, 'the side roll eases off near the tip');
  assert.match(src, /userData\.band = \[\.3, 12\]/, 'the satin sheen is a broad soft band');
});

test('leaves have veins and an edge curl, each its own', () => {
  assert.match(src, /function leafGeo\(L, Wd, ang, at, zOf, z0, k = 0\)/);
  assert.match(src, /zOf, \.07, a \* 3 \+ rot\)\)/, 'each leaf is drawn from its own index');
  assert.match(src, /cu = \.2 \+ \.12 \* Math\.sin\(k/, 'the edge curl varies by leaf');
});

test('a knuckle is a condyle bar, not a ball', () => {
  assert.match(src, /if \(!thumb\) FL\.push\(/, 'the fingers carry the bar across the joint');
});

test('the thumb lies along the handle and the held view shows it', () => {
  const m = src.match(/HAND_THUMB = \{ d: \[([^\]]+)\]/);
  assert.ok(m, 'HAND_THUMB is declared');
  const d = (m[1] ?? '').split(',').map(Number);
  const [x = 0, y = 0] = d;
  assert.equal(d.length, 3);
  assert.ok(y > .7 && x > .4, `the thumb points along the handle (d=${d})`);
  assert.match(src, /thumbSide \? -\.6 : \.5/, 'the held view turns to the thumb side');
});

test('handle stitches sit on the handle', () => {
  assert.match(src, /ty \/ l \* \.385, p\[1\] \+ tx \/ l \* \.385/);
  assert.doesNotMatch(src, /ty \/ l \* \.43,/);
});

test('pouch tassels are strands and the casing is stitched', () => {
  assert.match(src, /function tasselAt\(/);
  assert.match(src, /TASSEL_STRAND = new THREE\.CylinderGeometry/);
  assert.doesNotMatch(src, /HW\.tassel/, 'the old solid lathe tassel is gone');
  assert.match(src, /if \(pouch\) for \(const dv of \[-\.035, \.03\]\)/);
});

test('beads on a round bag keep clear of roses and initials', () => {
  assert.match(src, /front = p => !\(p\[2\] > 0 && !clear\(p\[0\], p\[1\]\)\)/);
});

test('no debug hooks, and the phone rule holds', () => {
  assert.doesNotMatch(src, /globalThis\.__/, 'no globalThis debug hook');
  const lights = src.match(/new THREE\.\w+Light\(/g) ?? [];
  assert.ok(lights.length > 0 && lights.length <= 3, `lights: ${lights.length}`);
});
