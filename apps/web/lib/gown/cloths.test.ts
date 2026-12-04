/**
 * 👗 The shop's own cloths on the bride's Fabric step (approved drawing build-sessions/gown-fabric-picker/drawing.html):
 *   1. the second menu lists only the cloths of the chosen type; none of that type → not drawn; a failed read → said so;
 *   2. a pattern is asked for only with a tile and its true size; "Try again" asks afresh;
 *   3. the wiring: the "open" read hands the cloths over with no price, the step sets `fabricRef`, the stage gets the tile.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { GOWN_CLOTHS_UNREAD, gownClothPatterned, gownClothStep, gownClothTile, gownClothTileNote, type GownShopCloth } from './cloths';

const cloth = (over: Partial<GownShopCloth>): GownShopCloth => ({ id: 'a', kind: 'fabric', name: 'A', code: null, typeId: 'satin', thumbUrl: null, tileUrl: null, tileCm: null, colours: [], ...over });
const CLOTHS = [cloth({ id: 'plain' }), cloth({ id: 'pat', tileUrl: 'https://m/t.webp', tileCm: 12 }), cloth({ id: 'old', tileUrl: 'https://m/o.webp', tileCm: null }), cloth({ id: 'tulle', typeId: 'tulle' }), cloth({ id: 'lace', kind: 'lace' })];

test('1 · the menu lists the chosen type\'s cloths only; none → not drawn; a failed read is never an empty list', () => {
  assert.deepEqual(gownClothStep(undefined, 'satin', null), { view: 'none' }, 'no shop read (the admin preview): the types only');
  assert.deepEqual(gownClothStep({ status: 'unread' }, 'satin', 'pat'), { view: 'unread' });
  assert.match(GOWN_CLOTHS_UNREAD, /^Couldn’t read/);
  assert.deepEqual(gownClothStep({ status: 'ok', cloths: [] }, 'satin', null), { view: 'none' });
  assert.deepEqual(gownClothStep({ status: 'ok', cloths: CLOTHS }, 'mikado', null), { view: 'none' }, 'no cloth of that type: the second menu is not drawn');
  const s = gownClothStep({ status: 'ok', cloths: CLOTHS }, 'satin', 'pat');
  assert.ok(s.view === 'pick');
  assert.deepEqual(s.cloths.map((c) => c.id), ['plain', 'pat', 'old'], 'another type and a lace row are left out');
  assert.equal(s.picked?.id, 'pat');
  const other = gownClothStep({ status: 'ok', cloths: CLOTHS }, 'satin', 'tulle');
  assert.ok(other.view === 'pick' && other.picked === null, 'a pick of another type reads as Any');
});

test('2 · a pattern needs its tile and its true size; Try again asks afresh; the lines are honest', () => {
  assert.equal(gownClothPatterned(CLOTHS[0]!), false);
  assert.equal(gownClothPatterned(CLOTHS[1]!), true);
  assert.equal(gownClothPatterned(CLOTHS[2]!), false, 'an old tile with no size on record is shown as plain');
  assert.equal(gownClothTile(null, 0), null);
  assert.equal(gownClothTile(CLOTHS[0]!, 0), null, 'a plain cloth asks for no tile');
  assert.equal(gownClothTile(CLOTHS[2]!, 0), null, 'never a guessed size');
  assert.deepEqual(gownClothTile(CLOTHS[1]!, 0), { url: 'https://m/t.webp', cm: 12, n: 0 });
  assert.deepEqual(gownClothTile(CLOTHS[1]!, 2), { url: 'https://m/t.webp', cm: 12, n: 2 });
  assert.equal(gownClothTileNote('none'), null);
  assert.equal(gownClothTileNote('on'), null);
  assert.equal(gownClothTileNote('loading')?.kind, 'loading');
  assert.equal(gownClothTileNote('failed')?.kind, 'failed');
});

test('3 · wired end to end: open read (no price) → the step sets fabricRef → the stage gets the tile and reports back', () => {
  const WEB = join(__dirname, '../..'), read = (p: string) => stripComments(readFileSync(join(WEB, p), 'utf8'));
  const SERVER = read('lib/gown-maker.server.ts'), ACTIONS = read('app/_components/gown-maker/gown-actions.ts'), DESIGNER = read('app/_components/gown-maker/gown-designer.tsx');
  const PICK = read('app/_components/gown-maker/gown-cloth-pick.tsx'), HOOK = read('app/_components/plan3d/kit/gown-shop-tile.ts'), FIG = read('app/_components/plan3d/kit/gown-figure-3d.tsx');
  // 🔒 the bride's cloths never carry a price
  const mapper = SERVER.slice(SERVER.indexOf('export function brideGownCloths'), SERVER.indexOf('export async function readShopGownLooks'));
  assert.ok(mapper.length > 0 && !/price/i.test(mapper), 'brideGownCloths maps no price');
  assert.match(ACTIONS, /cloths: brideGownCloths\(fabrics\.data\)/);
  assert.match(ACTIONS, /fabrics: fabrics\.data\.map\(\(\{ pricePerMetreCentavos: _price, \.\.\.publicCols \}\) => publicCols\)/, 'the public-columns rule is unchanged');
  assert.doesNotMatch(PICK, /price|formatPhp|₱/i, 'the picker draws no price');
  // the step → the design → the stage
  assert.match(DESIGNER, /gownClothStep\(shopCloths\?\.read, config\.fabric, config\.fabricRef\)/);
  assert.match(DESIGNER, /setConfig\(\{ \.\.\.config, fabricRef: id \}\)/, 'the pick sets fabricRef');
  assert.match(DESIGNER, /v === config\.fabric \? undefined : \{ fabricRef: null \}/, 'another type drops the old cloth');
  assert.match(DESIGNER, /fabricTile=\{tab !== 'meas' \? clothTile : null\} onTile=\{setTileState\}/);
  assert.match(DESIGNER, /onRetryTile=\{\(\) => setTileTry\(\(n\) => n \+ 1\)\}/);
  assert.match(HOOK, /`\$\{url\}\|\$\{cm\}\|\$\{n\}`/, 'a new try is a new ask');
  assert.match(FIG, /onTile\?\.\(tileState\)/);
  // every drawn state is real, with the house pieces
  for (const mark of ['data-gown-cloths="unread"', 'data-gown-cloths-retry', 'data-gown-cloth-tile="loading"', 'data-gown-cloth-tile="failed"', 'data-gown-cloth-tile-retry', '<Sheet open={open}', '<Sk ', "if (step.view === 'none') return null;"]) assert.ok(PICK.includes(mark), mark);
  assert.doesNotMatch(PICK, /animate-pulse|animate-spin/, 'no spinner');
});
