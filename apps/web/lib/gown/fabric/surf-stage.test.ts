/**
 * Gown Maker part 3 · source guard: the stage wires the four follow-ups of part 2 (#8605) for real.
 *   1. the effects' inputs are fed (contact shade on a rebuild, strap roots, her legs);
 *   2. the quality setting reaches `Body` and caps the surface level; the still is supersampled and measured in stage pixels;
 *   3. a fabric photo is printed and gives its own relief;
 *   4. the veil, the illusion tulle, sheer sleeves, the overlay, a sheer cape and accent straps take the surface and
 *      follow its level of detail.
 * The surface code stays in the stage's lazy chunk (`gown-view.tsx` loads it with next/dynamic), never a page's bundle.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const KIT = join(__dirname, '../../../app/_components/plan3d/kit');
const FIG = stripComments(readFileSync(join(KIT, 'gown-figure-3d.tsx'), 'utf8'));
const SURF = stripComments(readFileSync(join(KIT, 'gown-surf.ts'), 'utf8'));
const VIEW = stripComments(readFileSync(join(KIT, 'gown-view.tsx'), 'utf8'));

test('1 · the effects are fed: contact shade after the dress is written, strap roots after the straps, her legs from the skirt card', () => {
  const dress = FIG.indexOf('if (gownClearArms(rig, S, cloth.T, heel)) dress();'), ao = FIG.indexOf('gownSurfAoOn(cloth.D);');
  assert.ok(dress > 0 && ao > dress, 'the contact shade is worked out after the dress is written (its rest shape)');
  assert.ok(FIG.indexOf('gownSurfStrapsOn(cloth.surfU,') > FIG.indexOf('const strapsOn = buildGownStraps('), 'strap roots after the straps are laid');
  assert.match(FIG, /gownSurfLegsOn\(cloth\.surfU, inside \? null : rig, gownSurfSeeK\(card, \{ lined: design\.lining !== 'none', petti: design\.petti !== 'none' \}\)\)/);
  assert.match(SURF, /g\.setAttribute\('snAO', a\)/, 'the contact shade reaches the shader as its own attribute');
});

test('2 · Battery saver reaches Body and caps the level; a still is measured in the stage\'s own pixels', () => {
  assert.match(FIG, /quality = 'auto', fabricPhoto = null, pxK = 1 \}/, 'Body reads the quality');
  assert.match(FIG, /Math\.min\(gownSurfMaxLevel\(quality\), gownSurfLevel\(/, 'the level is capped by the quality');
  assert.match(FIG, /state\.gl\.domElement\.height \/ pxK/, 'the level is measured in stage pixels');
  assert.match(FIG, /cloth\.surfU\.snPxK\.value = pxK/, 'the fade is measured in stage pixels');
  assert.match(FIG, /props\.still \? gownStillDpr\(/, 'the still is supersampled');
});

test('3 · a fabric photo is printed at its cm and gives its own relief', () => {
  assert.match(FIG, /cloth\.su\.fabOn\.value = ph && pr\.tex \? 1 : 0/);
  assert.match(FIG, /photo: ph \? gownSurfPhotoSoon\(ph, gownSurfWeave\(k\), aniso, ready\) : null/);
  assert.match(SURF, /gownSurfPhotoTile\(g\.getImageData\(0, 0, W, W\)\.data, W, p\.wcm, p\.hcm, fam\)/);
});

test('4 · the other cloths take the surface and follow its level', () => {
  const m = FIG.match(/\(\[\[vm, 'veil'\], \[ilMat, 'illu'\], \[sm, 'sleeve'\], \[om, 'overlay'\], \[capeSheer, 'cape'\], \[strapMat, 'strap'\]\] as const\)\.map\(\(\[mm, slot\]\) => adoptGownSurf\(mm, slot, surfU, 2\)\)/);
  assert.ok(m, 'all six adopted');
  for (const [mat, k] of [['cloth.om', 'k'], ['cloth.sm', "chiffon ? 'chiffon' : ft.drawAs"], ['cs', 'ck'], ['cloth.strapMat', 'ak'], ['cloth.vm', "'tulle'"], ['cloth.ilMat', "'tulle'"]] as const) assert.ok(FIG.includes(`others.push([${mat}, ${k}])`), `${mat} takes its tile`);
  assert.match(FIG, /setGownSurfLevel\(\[cloth\.m, cloth\.backMat, \.\.\.cloth\.adopted\], cloth\.surfU, lvl\)/);
  assert.match(SURF, /m\.customProgramCacheKey = \(\) => `\$\{key\}\|surf\|\$\{slot\}`/, 'each adopted cloth compiles its own program');
});

test('the surface stays in the lazy stage chunk', () => {
  assert.match(VIEW, /dynamic\(\(\) => import\('\.\/gown-figure-3d'\)/);
  assert.ok(!VIEW.includes("from './gown-surf'"), 'gown-view does not import the surface directly');
});
