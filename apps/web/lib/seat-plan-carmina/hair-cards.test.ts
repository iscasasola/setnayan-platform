/**
 * 💇 Hair strips (prototype): the curtain flow grown as strips over its own shell.
 *   1. deterministic: the same strips every time (every guest with the cut wears the same hair);
 *   2. a close-up budget: ~360 strips, under 10k triangles, every value finite;
 *   3. the cut's shape holds: nothing hangs over the face below the curtain line (the part shows the forehead), and
 *      no strand ends below the nape line (the thirds lengths of the shell it grows on);
 *   4. honest without the head's proportion: no strips (null), never a guess.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodeCarminaFigs, type CarminaFigsJson } from './figs';
import { CURTAIN_FLOW_STRIPS, growHairStrips } from './hair-cards';

const figs = decodeCarminaFigs(JSON.parse(readFileSync(join(process.cwd(), 'public', 'seat-plan', 'carmina-figs.json'), 'utf8')) as CarminaFigsJson);
const shell = figs.geo.get('hcap.male.flow')!;
const prop = figs.prop.male!;
const g = CURTAIN_FLOW_STRIPS;

test('the strips are the same every time, within a close-up budget', () => {
  const a = growHairStrips(shell, prop, g)!, b = growHairStrips(shell, prop, g)!;
  assert.deepEqual(Array.from(a.getAttribute('position').array), Array.from(b.getAttribute('position').array));
  const tris = a.index!.count / 3;
  assert.ok(tris > 0 && tris < 10000, `${tris} triangles`);
  for (const k of ['position', 'normal', 'hairUV', 'hairT', 'hairSeed']) {
    for (const v of a.getAttribute(k).array as Float32Array) assert.ok(Number.isFinite(v), `${k} has a non-finite value`);
  }
});

test("the cut's shape holds: the face stays clear below the curtain line, nothing below the nape", () => {
  const p = growHairStrips(shell, prop, g)!.getAttribute('position').array as Float32Array;
  let zMin = 1e9, zMax = -1e9;
  const V = shell.getAttribute('position').array as Float32Array;
  for (let i = 2; i < V.length; i += 3) { zMin = Math.min(zMin, V[i]!); zMax = Math.max(zMax, V[i]!); }
  const zc = (zMin + zMax) / 2, half = (zMax - zMin) / 2;
  const curtain = (x: number) => prop.top - prop.U * (g.fringe.centre + (g.fringe.temple - g.fringe.centre) * Math.min(1, Math.abs(x) / 0.05));
  let overFace = 0;
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i]!, y = p[i + 1]!, z = p[i + 2]!;
    /* a ribbon's half width and one step of slack past the line */
    if (z > zc + half * 0.3 && Math.abs(x) < 0.05 && y < curtain(x) - 0.012) overFace++;
    assert.ok(y > prop.top - prop.U * (g.b + 0.6), `a strand hangs to ${y.toFixed(3)}, below the nape line`);
  }
  assert.equal(overFace, 0, `${overFace} points hang over the face below the curtain line`);
});

test('without the head proportion there are no strips (never a guess)', () => {
  assert.equal(growHairStrips(shell, null, g), null);
});
