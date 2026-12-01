/**
 * Carmina B1 surfaces (specs PR #11, `_fabrics.html` round 3): every stock fabric has a weave family, every family
 * draws a seamless tile, the tiles are the same every time (a fixed seed: nothing reshuffles), the level of detail
 * steps with overlap (no flicker), and the shader patch finds every chunk it hooks in three as shipped.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { GOWN_FEEL } from './feel';
import { GOWN_SURF, GOWN_SURF_FAM, GOWN_SURF_WEAVE, gownSurfLevel, gownSurfMmPx, gownSurfRefl, gownSurfTile, gownSurfWeave, type GownSurfFamId } from './surf';
import { GOWN_SURF_GLSL, gownSurfShader } from './surf-shader';

// The real tile size: the finest weaves (organza) round to no thread at a small one.
const W = GOWN_SURF.W;

test('every stock fabric maps to a weave family that exists', () => {
  for (const k of Object.keys(GOWN_FEEL)) {
    const f = GOWN_SURF_WEAVE[k as keyof typeof GOWN_SURF_WEAVE];
    assert.ok(f, `${k} has a weave`);
    assert.ok(f in GOWN_SURF_FAM, `${k} → ${f} is a family`);
    assert.equal(gownSurfWeave(k), f);
  }
  assert.equal(gownSurfWeave('no-such-cloth'), null);
});

test('every family draws a full tile, the same each time', () => {
  for (const fam of Object.keys(GOWN_SURF_FAM) as GownSurfFamId[]) {
    const a = gownSurfTile(fam, W), b = gownSurfTile(fam, W);
    assert.equal(a.px.length, W * W * 4, `${fam}: W × W RGBA`);
    assert.equal(createHash('sha1').update(a.px).digest('hex'), createHash('sha1').update(b.px).digest('hex'), `${fam}: deterministic`);
    assert.ok(a.repeat[0] > 0 && a.repeat[1] > 0, `${fam}: a real-scale repeat`);
    assert.ok(Number.isFinite(a.smax) && a.smax > 0, `${fam}: a relief`);
    let lo = 255, hi = 0;
    for (let i = 0; i < a.px.length; i += 4) { lo = Math.min(lo, a.px[i]!); hi = Math.max(hi, a.px[i]!); }
    assert.ok(hi > lo, `${fam}: the slope varies`);
  }
});

test('only the sequin tile carries the disc flag; the lace tile marks its motifs', () => {
  assert.equal(gownSurfTile('sequin', W).seq, true);
  for (const fam of Object.keys(GOWN_SURF_FAM) as GownSurfFamId[]) if (fam !== 'sequin') assert.equal(gownSurfTile(fam, W).seq, false, fam);
  assert.ok(gownSurfTile('lace', W).offset[1] < -0.5, 'lace: the motif mark the shader reads');
});

test('the level of detail steps with overlap, and the weave view holds the close level', () => {
  const [a, b] = GOWN_SURF.lvlCut;
  assert.equal(gownSurfLevel(0, a * 0.5, false), 2);
  assert.equal(gownSurfLevel(2, b * 2, false), 0);
  // Inside the overlap the last level holds.
  assert.equal(gownSurfLevel(2, a * 1.04, false), 2);
  assert.equal(gownSurfLevel(1, a * 0.97, false), 1);
  assert.equal(gownSurfLevel(1, b * 1.04, false), 1);
  assert.equal(gownSurfLevel(0, b * 0.97, false), 0);
  assert.equal(gownSurfLevel(0, 0.9, true), 2);
});

test('mm a pixel: a full-body view is far, the weave view is close', () => {
  const full = gownSurfMmPx(3.2, 35, 800), near = gownSurfMmPx(GOWN_SURF.weaveNear * 2, 35, 800);
  assert.ok(full > GOWN_SURF.lvlCut[1], `full body ${full.toFixed(2)} mm/px is level 0`);
  assert.ok(near < GOWN_SURF.lvlCut[0], `weave view ${near.toFixed(2)} mm/px is level 2`);
});

test('the room reflection follows the card: satin above crepe, sequins full', () => {
  assert.ok(gownSurfRefl(GOWN_FEEL.satin) > gownSurfRefl(GOWN_FEEL.crepe));
  assert.equal(gownSurfRefl({ shine: 'sequin', gloss: 0 }), 1);
});

test('the shader patch hooks every chunk it needs and keeps the level define', () => {
  assert.match(GOWN_SURF_GLSL, /#ifndef SN_BLD/);
  const chunks = ['#include <begin_vertex>', '#include <roughnessmap_fragment>', '#include <normal_fragment_maps>', '#include <lights_fragment_maps>', '#include <color_fragment>', '#include <aomap_fragment>', '#include <opaque_fragment>'];
  const sh = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: 'void main() {\n#include <begin_vertex>\n}', fragmentShader: `void main() {\n${chunks.slice(1).join('\n')}\n}` };
  gownSurfShader(sh, 'vRest', 'vRestN', { gown: true, fill: true }, { snLvl: { value: 2 } });
  assert.ok(sh.uniforms.snLvl, 'uniforms joined');
  assert.match(sh.vertexShader, /vSnAo = snAO/);
  assert.match(sh.fragmentShader, /irradiance \*= snHemiK/);
  assert.match(sh.fragmentShader, /snDH/);
  assert.ok(sh.fragmentShader.startsWith('varying float vSnAo') || sh.fragmentShader.startsWith('#ifndef SN_BLD'), 'the surface code comes first');
});

test('no shadow map and no extra light in the surface layer', () => {
  const src = GOWN_SURF_GLSL;
  for (const bad of ['shadowMap', 'castShadow', 'receiveShadow']) assert.ok(!src.includes(bad), bad);
});
