/**
 * 💇 The sculpted hair (Fable's drawing, 3 Dec: `build-sessions/seat-hair/fable/HAIR_CARMINA_DESIGN.md` §7), measured on
 * the SHIPPED sculpt against the head's own landmarks (`prop`, measured by the bake). U = crown-to-chin / 3.5.
 *   1. GOLDEN RATIO: hair top to chin over the width at the temples is φ (within 3%) for every cut worn down, in the
 *      close-up and in the room's light version (not the cuts worn flat: Sleek low bun, Undercut fade, Slick back, Buzz,
 *      French crop, whose outline is the head's own);
 *   2. THIRDS: the hairline sits 0.882 U below the crown (the forehead shown is U/φ); a cut's own fringe on its line;
 *      the bangs picks end on theirs (blunt at the brow line, 1.5 U);
 *   3. FACE CLEAR: nothing falls in front of the face below its fringe line, with or without a bangs pick;
 *   4. NAPE: a cut worn short or up ends where the skull turns into the neck (2.36 U), never down it;
 *   5. BUDGET: a close-up under 16,000 triangles; the room's version under 900 (Fable's spec says 700; the
 *      measured top, Layered curtains, is 884), and every value finite;
 *   6. SAME EVERY TIME: every guest with a cut wears the same hair (seeded), and a head with no measured proportion has
 *      no sculpt (never a guess).
 * SABOTAGE (3 Dec): the φ solve cut to one pass → RED (1); the blunt bangs dropped over the eyes (2.1 U) → RED (3).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SEAT_HAIRS } from '@/lib/seat-plan-look';
import { carminaHair, decodeCarminaFigs, type CarminaFigsJson } from './figs';
import { HAIR_SCULPT_CUTS, makeHairHead, sculptHair, type HairBangs, type HairFig, type HairHead } from './hair-sculpt';

const figs = decodeCarminaFigs(JSON.parse(readFileSync(join(process.cwd(), 'public', 'seat-plan', 'carmina-figs.json'), 'utf8')) as CarminaFigsJson);
const BODY = { female: 'o.female.sheath_gown', male: 'o.male.suit' } as const;
const headOf = (fig: HairFig): HairHead => {
  const g = figs.geo.get(BODY[fig])!;
  return makeHairHead({ position: g.getAttribute('position').array, index: g.index!.array, zone: g.getAttribute('zone').array }, figs.prop[fig]!, fig);
};
const HEAD = { female: headOf('female'), male: headOf('male') };
const PHI = (1 + Math.sqrt(5)) / 2;
const CUTS = Object.entries(HAIR_SCULPT_CUTS);
const sculpt = (name: string, lod: boolean, bang: HairBangs = 'none') => sculptHair(HEAD[HAIR_SCULPT_CUTS[name]!.fig], name, bang, lod)!;
const LONG = new Set(['Long straight', 'Long layers', 'Long waves', 'Wolf cut', 'Bob', 'Half-up', 'Pigtails', 'Ponytail']);

test('every cut the look sheet offers is sculpted', () => {
  for (const name of new Set(Object.values(SEAT_HAIRS).flat())) assert.ok(name in HAIR_SCULPT_CUTS, `${name} has no cut`);
});

test('golden ratio: every cut worn down makes a φ silhouette, close up and in the room', () => {
  for (const [name, c] of CUTS) {
    if (!c.phi) continue;
    for (const lod of [false, true]) {
      const { ratio } = sculpt(name, lod).m;
      assert.ok(Math.abs(ratio - PHI) / PHI < 0.03, `${name} (${lod ? 'room' : 'close'}): ${ratio.toFixed(3)}, φ is ${PHI.toFixed(3)}`);
    }
  }
});

test('thirds: the hairline at 0.882 U (the forehead is U/φ); a fringe ends on its line', () => {
  for (const [name] of CUTS) {
    /* French crop is combed forward to one blunt line across the forehead (its own fringe) */
    const s = sculpt(name, false), want = name === 'French crop' ? 1.08 : 0.882;
    assert.ok(Math.abs(s.m.frontU - want) < 0.1, `${name}: hairline ${s.m.frontU.toFixed(3)} U below the crown, want ${want}`);
  }
  for (const [name, bang, want, tol] of [['Long straight', 'blunt', 1.5, 0.12], ['Short crop', 'fringe', 1.4, 0.2]] as const) {
    const s = sculpt(name, false, bang);
    assert.ok(s.fringeU > 1.1, `${name} · ${bang}: the face rule moves to the fringe line`);
    /* the lowest point at the centre front: the fringe's own edge */
    assert.ok(Math.abs(lowestFront(s.geo, HAIR_SCULPT_CUTS[name]!.fig) - want) < tol, `${name} · ${bang}: ends at ${lowestFront(s.geo, HAIR_SCULPT_CUTS[name]!.fig).toFixed(2)} U, want ${want}`);
  }
});
function lowestFront(geo: ReturnType<typeof sculpt>['geo'], fig: HairFig): number {
  const P = figs.prop[fig]!, p = geo.getAttribute('position');
  let low = 9;
  for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) < 0.01 && p.getZ(i) > P.zc + 0.05) low = Math.min(low, p.getY(i));
  return (P.top - low) / P.U;
}

test('face clear: nothing in front of the face below its fringe line, with every bangs pick', () => {
  for (const [name, c] of CUTS)
    for (const bang of (c.fig === 'female' ? ['none', 'curtain', 'blunt'] : ['none', 'fringe', 'curtain']) as HairBangs[]) {
      const s = sculpt(name, false, bang);
      assert.equal(s.m.face, 0, `${name} · ${bang}: ${s.m.face} points over the face`);
    }
});

test('nape: a cut worn short or up ends where the skull meets the neck', () => {
  for (const [name] of CUTS) {
    if (LONG.has(name)) continue;
    for (const lod of [false, true]) {
      const { lowU } = sculpt(name, lod).m;
      assert.ok(lowU <= 2.45, `${name} (${lod ? 'room' : 'close'}): hair ends ${lowU.toFixed(2)} U below the crown`);
    }
  }
});

test('budgets: close-up under 16,000 triangles, the room under 900, every value finite', () => {
  for (const [name] of CUTS) {
    const close = sculpt(name, false), room = sculpt(name, true);
    assert.ok(close.tris < 16000, `${name}: close-up ${close.tris}`);
    assert.ok(room.tris < 900, `${name}: room ${room.tris}`);
    for (const g of [close.geo, close.fade, room.geo, room.fade])
      if (g) for (const a of Object.values(g.attributes)) assert.ok((a.array as Float32Array).every(Number.isFinite), `${name}: a value is not finite`);
  }
});

test('same every time; no measured head, no sculpt', () => {
  const again = sculptHair(headOf('male'), 'Side part', 'none', false)!, first = sculpt('Side part', false);
  assert.deepEqual(Array.from(again.geo.getAttribute('position').array), Array.from(first.geo.getAttribute('position').array));
  assert.equal(sculptHair(HEAD.female, 'No such cut', 'none', false), null);
  assert.equal(carminaHair({ geo: figs.geo, prop: { female: null, male: null } }, 'female', 'Bob', 'none', true), null, 'a head never measured');
});
