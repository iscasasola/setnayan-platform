/**
 * 💇 Hair strips: every cut a guest can pick, grown as the look sheet's close-up draws it (`lookHairStrips`).
 *   1. every cut grows (Buzz alone stays a shell: stubble), the same every time (every guest with the cut wears the
 *      same hair), within a close-up budget, every value finite;
 *   2. the cut's shape holds: nothing hangs over the face below the fringe's line (or the hairline, with no fringe),
 *      and no strand ends below the cut's own shell (plus its spill), so the strips keep the shells' thirds lengths;
 *   3. a bun or tie is where the hair goes: the gathered cuts' strands end at it;
 *   4. the strand shadows are baked: every point carries an ambient and a key-light shade in (0, 1], the roots (under
 *      the rest of the hair) darker than the tips;
 *   5. under the strips: the cut's own shell as smooth polished hair, its fringe shells gone (one fringe, never two);
 *   6. honest without the head's proportion: no strips (null), never a guess.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { decodeCarminaFigs, lookPieces, type CarminaFigsJson } from './figs';
import { CURTAIN_FLOW_STRIPS, HAIR_STRIP_GUIDES, growHairStrips, lookHairStrips } from './hair-cards';
import { SEAT_HAIRS, SEAT_ROLES, bangsOf, defaultSeatLook, type SeatLook, type SeatLookRole } from '../seat-plan-look';

const figs = decodeCarminaFigs(JSON.parse(readFileSync(join(process.cwd(), 'public', 'seat-plan', 'carmina-figs.json'), 'utf8')) as CarminaFigsJson);
const ROLE_OF_SET: Record<keyof typeof SEAT_HAIRS, SeatLookRole> = { w: 'guestw', m: 'guestm', wc: 'flowergirl', mc: 'ringbearer' };
const looks: SeatLook[] = [];
for (const [set, role] of Object.entries(ROLE_OF_SET) as Array<[keyof typeof SEAT_HAIRS, SeatLookRole]>) {
  for (const hair of SEAT_HAIRS[set]) looks.push({ ...defaultSeatLook(role), hair, bangs: 'None' });
}
/* a bangs pick over a cut worn down and over a bun */
looks.push({ ...defaultSeatLook('guestw'), hair: 'Long straight', bangs: bangsOf('guestw')[2]![0] });
looks.push({ ...defaultSeatLook('guestw'), hair: 'Low bun', bangs: bangsOf('guestw')[1]![0] });
looks.push({ ...defaultSeatLook('guestm'), hair: 'Short crop', bangs: bangsOf('guestm')[1]![0] });
const label = (l: SeatLook) => `${l.role} · ${l.hair}${l.bangs !== 'None' ? ` · ${l.bangs}` : ''}`;
const grownOf = new Map(looks.map((l) => [l, lookHairStrips(l, figs)?.grow() ?? null]));

test('every cut grows (Buzz stays stubble), the same every time, within a close-up budget', () => {
  for (const name of new Set(Object.values(SEAT_HAIRS).flat())) assert.ok(name in HAIR_STRIP_GUIDES, `${name} has no strip guide`);
  for (const [look, geo] of grownOf) {
    if (look.hair === 'Buzz') { assert.equal(geo, null, 'Buzz is a shell (stubble)'); continue; }
    assert.ok(geo, `${label(look)}: no strips`);
    const tris = geo.index!.count / 3;
    assert.ok(tris > 0 && tris < 16000, `${label(look)}: ${tris} triangles`);
    for (const k of ['position', 'normal', 'hairUV', 'hairT', 'hairSeed', 'hairOcc']) {
      for (const v of geo.getAttribute(k).array as Float32Array) assert.ok(Number.isFinite(v), `${label(look)}: ${k} has a non-finite value`);
    }
  }
  const shell = figs.geo.get('hcap.male.flow')!;
  const a = growHairStrips(shell, figs.prop.male, CURTAIN_FLOW_STRIPS)!, b = growHairStrips(shell, figs.prop.male, CURTAIN_FLOW_STRIPS)!;
  assert.deepEqual(Array.from(a.getAttribute('position').array), Array.from(b.getAttribute('position').array));
});

test("the cut's shape holds: the face stays clear below the fringe line, nothing below the cut's own shell", () => {
  for (const [look, geo] of grownOf) {
    if (!geo) continue;
    const fig = SEAT_ROLES[look.role].fig, prop = figs.prop[fig]!;
    const ls = lookHairStrips(look, figs)!;
    /* the shells the strips grow on (and fall down): their lowest point */
    const shells = lookPieces(look, figs).filter(([g]) => g.startsWith(`hcap.${fig}.`) || g === 'drape');
    let low = 9, zMin = 9, zMax = -9;
    for (const [g, , m] of shells) {
      const p = figs.geo.get(g)!.clone().applyMatrix4(m).getAttribute('position').array as Float32Array;
      for (let i = 0; i < p.length; i += 3) low = Math.min(low, p[i + 1]!);
    }
    const V = figs.geo.get(ls.shell)!.getAttribute('position').array as Float32Array;
    for (let i = 2; i < V.length; i += 3) { zMin = Math.min(zMin, V[i]!); zMax = Math.max(zMax, V[i]!); }
    const zc = (zMin + zMax) / 2, half = (zMax - zMin) / 2, g = ls.guide, fr = g.fringe;
    /* the fringe's line (lowest at the part, out to the temples), or with no fringe the hairline */
    const cut = (x: number) => prop.top - prop.U * (fr ? fr.centre + (fr.temple - fr.centre) * Math.min(1, Math.abs(x - g.part) / 0.05) : 0.882);
    /* …or the shell's own front edge, where it turns down at the temple into the sideburn */
    const edge = (x: number) => {
      let y = 9;
      for (let j = 0; j < V.length; j += 3) if (V[j + 2]! > zc && Math.abs(V[j]! - x) < 0.008) y = Math.min(y, V[j + 1]!);
      return y;
    };
    const line = (x: number) => Math.min(cut(x), edge(x));
    const p = geo.getAttribute('position').array as Float32Array;
    let overFace = 0;
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i]!, y = p[i + 1]!, z = p[i + 2]!;
      /* a ribbon's half width and one step of slack past the line; the fringe's line is lowest at the part */
      /* the face: |x| under the grower's 58 mm less a strip's half width (a lock beside the cheek may reach 8 mm in) */
      if (z > zc + half * 0.3 && Math.abs(x) < 0.045 && y < line(x) - 0.012) overFace++;
      /* slack: a ribbon's half width and the last growing step (8 mm) past the line */
      assert.ok(y > low - prop.U * (g.hang + 0.1) - 0.03, `${label(look)}: a strand hangs to ${y.toFixed(3)}, below the cut (${low.toFixed(3)})`);
    }
    assert.equal(overFace, 0, `${label(look)}: ${overFace} points hang over the face`);
  }
});

test('the strips curtain flow keeps its exact curtain line (the original prototype guard)', () => {
  const prop = figs.prop.male!, g = CURTAIN_FLOW_STRIPS;
  const p = growHairStrips(figs.geo.get('hcap.male.flow')!, prop, g)!.getAttribute('position').array as Float32Array;
  const V = figs.geo.get('hcap.male.flow')!.getAttribute('position').array as Float32Array;
  let zMin = 1e9, zMax = -1e9;
  for (let i = 2; i < V.length; i += 3) { zMin = Math.min(zMin, V[i]!); zMax = Math.max(zMax, V[i]!); }
  const zc = (zMin + zMax) / 2, half = (zMax - zMin) / 2;
  const curtain = (x: number) => prop.top - prop.U * (g.fringe!.centre + (g.fringe!.temple - g.fringe!.centre) * Math.min(1, Math.abs(x) / 0.05));
  let over = 0;
  for (let i = 0; i < p.length; i += 3) if (p[i + 2]! > zc + half * 0.3 && Math.abs(p[i]!) < 0.05 && p[i + 1]! < curtain(p[i]!) - 0.012) over++;
  assert.equal(over, 0, `${over} points hang over the face below the curtain line`);
});

test('a bun or tie is where the hair goes: gathered strands end at it', () => {
  for (const [look, geo] of grownOf) {
    const entry = HAIR_STRIP_GUIDES[look.hair];
    if (!geo || !entry || entry.drop || entry.g.gather === null || entry.g.gather < 5) continue;
    const balls = lookPieces(look, figs).filter(([g]) => g === 'ball').map(([, , m]) => {
      const c = new THREE.Vector3(), s = new THREE.Vector3();
      m.decompose(c, new THREE.Quaternion(), s);
      return { c, r: (s.x + s.y + s.z) / 3 };
    });
    const p = geo.getAttribute('position').array as Float32Array, uv = geo.getAttribute('hairUV').array as Float32Array;
    let tips = 0, at = 0;
    const q = new THREE.Vector3();
    for (let v = 0; v < uv.length / 2; v++) {
      if (uv[v * 2 + 1] !== 1) continue;
      tips++;
      q.fromArray(p, v * 3);
      if (balls.some((b) => q.distanceTo(b.c) < b.r * 1.5)) at++;
    }
    /* a bangs pick's fringe falls instead, and a few strands rooted low at the nape run out of length */
    assert.ok(at / tips > (look.bangs === 'None' ? 0.8 : 0.6), `${label(look)}: only ${at} of ${tips} strands end at the bun`);
  }
});

test('the strand shadows are baked: shades in (0, 1], the roots darker than the tips', () => {
  for (const [look, geo] of grownOf) {
    if (!geo) continue;
    const occ = geo.getAttribute('hairOcc').array as Float32Array, uv = geo.getAttribute('hairUV').array as Float32Array;
    let roots = 0, nr = 0, tips = 0, nt = 0;
    for (let v = 0; v < occ.length / 2; v++) {
      const ao = occ[v * 2]!, key = occ[v * 2 + 1]!;
      assert.ok(ao > 0 && ao <= 1 && key > 0 && key <= 1, `${label(look)}: shade out of range: ${ao}, ${key}`);
      if (uv[v * 2 + 1] === 0) { roots += ao; nr++; }
      if (uv[v * 2 + 1] === 1) { tips += ao; nt++; }
    }
    /* a gathered cut's tips are tucked into the bun, in its shade: only a cut worn down shows the order */
    if (HAIR_STRIP_GUIDES[look.hair]!.g.gather !== null) continue;
    assert.ok(roots / nr < tips / nt, `${label(look)}: roots ${(roots / nr).toFixed(2)} should sit darker than tips ${(tips / nt).toFixed(2)}`);
  }
});

test('under the strips: the cut\'s shell as smooth hair, its fringe shells gone, nothing else touched', () => {
  for (const look of looks) {
    const ls = lookHairStrips(look, figs);
    if (!ls) continue;
    const before = lookPieces(look, figs), after = ls.pieces(before);
    const fig = SEAT_ROLES[look.role].fig;
    const fringes = after.filter(([g]) => ['curtain', 'blunt', 'fringe', 'curt2', 'frfr', 'liftfr'].some((c) => g === `hcap.${fig}.${c}`));
    assert.equal(fringes.length, 0, `${label(look)}: a fringe shell stays under the strips' fringe`);
    const outfit = before[0]!;
    assert.deepEqual(after[0], outfit, `${label(look)}: the outfit changed`);
    const darkened = after.filter(([g, mk], i) => mk === 'hairBase' && g === ls.shell && before.find(([b]) => b === g)?.[3] !== after[i]![3]);
    assert.equal(darkened.length, 1, `${label(look)}: one shell (the cut's) sits under the strips as smooth hair`);
  }
});

test('without the head proportion there are no strips (never a guess)', () => {
  assert.equal(growHairStrips(figs.geo.get('hcap.male.flow')!, null, CURTAIN_FLOW_STRIPS), null);
  const noProp = { ...figs, prop: { female: null, male: null } };
  assert.equal(lookHairStrips({ ...defaultSeatLook('guestm'), hair: 'Curtain flow', bangs: 'None' }, noProp), null);
});
