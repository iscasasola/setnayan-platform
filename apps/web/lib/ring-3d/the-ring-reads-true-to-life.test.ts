/**
 * 💎 THE 3D RING READS TRUE TO LIFE — the R4 prototype review's four realism notes, held.
 *
 * Owner, 22 Dec 2026: *"keep building the next versions of the makers"*. The R4 review (RING_MAKER_PLAN_2026-12-12)
 * left four things that made the live ring read false:
 *
 *   1. A big soft white glare across a diamond's or sapphire's table at a low angle: the crown's mirror is held to what
 *      a polished crown shows (Fresnel capped a little above its straight-on value) and the brightest panels roll off.
 *   2. An emerald's edges breaking into "broken glass": its facet edges are a thread, its contrast softer.
 *   3. White gold reading gunmetal-dark: rhodium reflects about three quarters of the light, evenly, and takes a little
 *      more of the room's light than the golds.
 *   4. A ruby turning pink in flashes: green and blue are soaked up hard enough that a short path stays red.
 *
 * And it stays quick on a phone: none of this adds a bounce or a texture (the bounce counts are pinned here).
 *
 * SABOTAGE (22 Dec, then reverted): white gold f0 back to .6 → 3 RED; `vec3 col = F0 *` → 1 RED.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const src = readFileSync(join(process.cwd(), 'lib/ring-3d/engine.ts'), 'utf8');
const nums = (re: RegExp) => {
  const m = src.match(re);
  assert.ok(m, `not found: ${re}`);
  return m[1]!.split(',').map(Number);
};

test('1 · the crown’s mirror is capped and rolled off', () => {
  assert.match(src, /float Fs = min\(F0, r0 \+ \.\d+\);/);
  assert.match(src, /er = er \/ \(1\. \+ [.\d]+ \* max\(er\.r, max\(er\.g, er\.b\)\)\);/);
  assert.match(src, /vec3 col = Fs \* er \*/);
  assert.doesNotMatch(src, /vec3 col = F0 \* env\(/);
});

test('2 · an emerald’s edges are a thread', () => {
  const m = src.match(/emerald: \{[^}]*edge: ([.\d]+)/);
  assert.ok(m && Number(m[1]) <= 0.15);
});

test('3 · white gold reads bright', () => {
  const f0 = nums(/white: \{ n: 'White gold', c: '#[0-9a-f]+', f0: \[([^\]]+)\]/);
  for (const v of f0) assert.ok(v >= 0.75, `white gold f0 ${v}`);
  assert.ok(Math.max(...f0) - Math.min(...f0) < 0.03, 'evenly, a cool white, not a tint');
  assert.match(src, /if \(metal === 'white'\) m\.envMapIntensity = [.\d]+;/);
});

test('4 · a ruby stays red', () => {
  const [r, g, b] = nums(/ruby: \{ ior: \[[^\]]+\], ab: \[([^\]]+)\]/);
  assert.ok(g! / r! >= 12 && b! / r! >= 10, 'green and blue soaked up far harder than red');
});

test('5 · it stays quick on a phone', () => {
  assert.match(src, /const GEMU = \{ nb: \{ value: 12 \}, nbS: \{ value: 4 \}/);
  assert.match(src, /NB: small \? 4 : 12/);
});
