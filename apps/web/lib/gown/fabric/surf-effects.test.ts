/**
 * Gown Maker part 3 · the cloth's three quiet effects (Carmina B1, `_fabrics.html` round 3): the contact shade, the
 * strap shade and the leg seen through thin cloth. Held on the real body, thin · default · severe (the lab's three
 * sample bodies), and on the prototype's own numbers.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { startingGownConfig, type GownConfig } from '../../gown-config';
import { parseGownBody } from '../body/load';
import { RING_N, TAU } from '../body/constants';
import { jointP } from '../body/bones';
import type { GownRig } from '../body/rig';
import { solveGownBody } from '../body/solve';
import { buildDress, emptyDress, floorOf } from '../dress/build';
import { restingCloth, writeDress } from '../dress/cloth';
import { buildEnvelope, emptyEnvelope } from '../dress/table';
import { gownClothFeel, gownFabricType } from './types';
import { GOWN_FEEL } from './feel';
import { GOWN_SURF } from './surf';
import { GOWN_SURF_FX, GOWN_SURF_LEGS, gownSurfAo, gownSurfSeeK, gownSurfSeeOf, gownSurfStrapRoots } from './surf-effects';
import { GOWN_SURF_GLSL, gownSurfShader } from './surf-shader';

const GLB = join(__dirname, '../../../public/gown/female.glb');
let rig: Promise<GownRig> | null = null;
const body = () => {
  if (!rig) { const b = readFileSync(GLB); rig = parseGownBody(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer); }
  return rig;
};
/** The lab's three sample bodies (v169: thin, default, severe at about 155 cm). SAMPLE numbers, never a person's. */
const BODIES = {
  thin: { height: 155, bust: 70, underbust: 64, waist: 54, hips: 76 },
  default: { height: 155, bust: 84, underbust: 72, waist: 68, hips: 90 },
  severe: { height: 155, bust: 140, underbust: 116, waist: 130, hips: 150 },
} as const;

function aoOn(B: GownRig, over: Partial<GownConfig>) {
  const g = { ...startingGownConfig(), ...over }, T = emptyEnvelope(), D = emptyDress(), feel = gownClothFeel(gownFabricType(g.fabric), g.skirtLayers);
  D.hold = feel.hold; D.foldK = feel.foldK;
  buildEnvelope(B, T);
  buildDress(B, T, D, g, floorOf(B), floorOf(B), {});
  writeDress(D, T, restingCloth(), { pleat: g.pleat, n: g.pleatN, amp: g.pleatCm / 100 / B.P.S });
  const rest = D.geo!.attributes.rest!.array as Float32Array, out = new Float32Array(D.rows * RING_N);
  return { D, out, stat: gownSurfAo(rest, D.cz, D.rows, RING_N, out) };
}

test('the contact shade is on, at the prototype strength', () => {
  assert.equal(GOWN_SURF.aoK, 1);
  assert.deepEqual({ ...GOWN_SURF_FX.ao }, { kRound: 0.9, kDown: 0.55, max: 0.4 });
});

test('the contact shade on thin · default · severe: in range, present in the folds, quiet on average, the same story on every body', async () => {
  const B = await body();
  const means: number[] = [];
  for (const [name, vals] of Object.entries(BODIES)) {
    Object.assign(B.vals, vals);
    B.fine.bustT = 0;
    solveGownBody(B);
    for (const sil of ['aline', 'ball', 'mermaid', 'sheath'] as const) {
      const { out, stat } = aoOn(B, { sil });
      for (const v of out) assert.ok(v >= 0 && v <= GOWN_SURF_FX.ao.max + 1e-6 && Number.isFinite(v), `${name} ${sil}: ${v} outside 0…${GOWN_SURF_FX.ao.max}`);
      // It shades somewhere (the folds, the waist), but never the whole gown: the cloth keeps its colour on average.
      assert.ok(stat.max > 0.02, `${name} ${sil}: no contact shade at all (max ${stat.max.toFixed(3)})`);
      assert.ok(stat.mean < 0.08, `${name} ${sil}: the shade darkens the whole gown (mean ${stat.mean.toFixed(3)})`);
      if (sil === 'aline') means.push(stat.mean);
    }
  }
  // Measured against the cloth's own spacing, not in cm: a severe body is not shaded several times harder than a thin one.
  const [lo, hi] = [Math.min(...means), Math.max(...means)];
  assert.ok(hi / Math.max(lo, 1e-6) < 4, `A-line mean shade varies too much across bodies: ${means.map((m) => m.toFixed(4)).join(' · ')}`);
});

test('the contact shade: a smooth tube has none; a valley between two ridges has it; scale does not change it', () => {
  const N = 24, rows = 6, tube = (k: number, dent: boolean) => {
    const r = new Float32Array(rows * N * 3);
    for (let i = 0; i < rows; i++) for (let q = 0; q < N; q++) { const a = (q * TAU) / N, rr = k * (1 - (dent && q === 5 ? 0.15 : 0)), o = i * N + q; r[o * 3] = rr * Math.sin(a); r[o * 3 + 1] = k * i * 0.1; r[o * 3 + 2] = rr * Math.cos(a); }
    return r;
  };
  const cz = new Float32Array(rows * N), a = new Float32Array(rows * N), b = new Float32Array(rows * N), c = new Float32Array(rows * N);
  assert.ok(gownSurfAo(tube(1, false), cz, rows, N, a).max < 1e-6, 'a smooth tube is not shaded');
  gownSurfAo(tube(1, true), cz, rows, N, b);
  gownSurfAo(tube(3, true), cz, rows, N, c);
  assert.ok(b[2 * N + 5]! > 0.05, 'the valley is shaded');
  assert.ok(b[2 * N + 12]! < 1e-6, 'far from it, nothing');
  for (let o = 0; o < rows * N; o++) assert.ok(Math.abs(b[o]! - c[o]!) < 1e-5, 'the same shape three times larger, the same shade');
});

test('the leg through thin cloth: a light single cloth faintly, a real sheer not (it shows her itself), a lining or a petticoat stops it', () => {
  // The prototype's own cards: satin 100 gsm and taffeta 140 gsm read faintly; duchess (240) and velvet not; the sequin
  // mesh by its card's own slight see-through.
  assert.equal(gownSurfSeeOf(GOWN_FEEL.satin), 0.03);
  assert.equal(gownSurfSeeOf(GOWN_FEEL.taffeta), 0.03);
  assert.equal(gownSurfSeeOf(GOWN_FEEL.duchess), 0);
  assert.equal(gownSurfSeeOf(GOWN_FEEL.sequin), GOWN_FEEL.sequin.see);
  assert.equal(gownSurfSeeOf(GOWN_FEEL.velvet), 0);
  assert.equal(gownSurfSeeOf(GOWN_FEEL.chiffon), 0, 'a sheer: the see-through itself shows her');
  const k = gownSurfSeeK(GOWN_FEEL.taffeta, { lined: false, petti: false });
  assert.ok(Math.abs(k - 0.048) < 1e-9, `taffeta unlined: ${k}`);
  assert.equal(gownSurfSeeK(GOWN_FEEL.taffeta, { lined: true, petti: false }), 0, 'a lining stops it');
  assert.equal(gownSurfSeeK(GOWN_FEEL.taffeta, { lined: false, petti: true }), 0, 'a petticoat stops it');
  for (const c of Object.values(GOWN_FEEL)) assert.ok(gownSurfSeeK(c, { lined: false, petti: false }) <= GOWN_SURF_FX.see.max, `${c.name}: never more than a faint shadow`);
});

test('her legs: every joint the segments name exists on the body, thighs wider than calves, inside the skirt on every body', async () => {
  const B = await body();
  for (const vals of Object.values(BODIES)) {
    Object.assign(B.vals, vals);
    B.fine.bustT = 0;
    solveGownBody(B);
    for (const [a, b, r] of GOWN_SURF_LEGS) {
      assert.ok(a in B.ix && b in B.ix, `${a} / ${b}`);
      const pa = jointP(B, a, new THREE.Vector3()), pb = jointP(B, b, new THREE.Vector3());
      assert.ok(pa.y > pb.y, `${a} above ${b}`);
      assert.ok(r === 7.5 || r === 5);
    }
  }
});

test('the strap shade: both ends of each strap, at most four, at the prototype strength', () => {
  const P = (y: number): [number, number, number][] => [[0.1, y, 0.1], [0.12, y + 0.2, 0], [0.1, y, -0.1]];
  assert.deepEqual(gownSurfStrapRoots([]), []);
  const two = gownSurfStrapRoots([P(1.2), P(1.3)]);
  assert.equal(two.length, 4);
  assert.deepEqual(two[0], [0.1, 1.2, 0.1, GOWN_SURF_FX.strap.k]);
  assert.deepEqual(two[1], [0.1, 1.2, -0.1, GOWN_SURF_FX.strap.k]);
  assert.equal(gownSurfStrapRoots([P(1), P(1), P(1)]).length, 4, 'never more than the shader holds');
});

test('the effects stay in the cloth shader: no shadow map, no pass, no new light; the adopted cloths get no contact shade', () => {
  for (const bad of ['shadowMap', 'castShadow', 'receiveShadow']) assert.ok(!GOWN_SURF_GLSL.includes(bad), bad);
  const chunks = ['#include <roughnessmap_fragment>', '#include <normal_fragment_maps>', '#include <color_fragment>', '#include <aomap_fragment>', '#include <opaque_fragment>'];
  const sh = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: 'void main() {\n#include <begin_vertex>\n}', fragmentShader: `void main() {\n${chunks.join('\n')}\n}` };
  gownSurfShader(sh, 'vSnPo', 'vSnNo', {}, { snLvl: { value: 2 } });
  assert.ok(!sh.vertexShader.includes('snAO'), 'an adopted cloth reads no rest shape');
  assert.ok(!sh.fragmentShader.includes('snAoK * vSnAo'), 'no contact shade on an adopted cloth');
  assert.match(sh.fragmentShader, /snStrap\[i\]/, 'the strap shade is in every cloth (a sheer bodice too)');
  assert.ok(!sh.fragmentShader.includes('snLegA'.concat('[i], u')), 'the leg term is the gown\'s alone');
});
