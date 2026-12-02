/**
 * 👗 A shop's cloth tile on the stage (Gown Maker · the shop tile):
 *   1. a tile is asked for only with a picture AND a true size (a plain cloth makes no request; never a guessed size);
 *   2. a tile that arrives is printed at that size; one that does not leaves the stock weave and never throws;
 *   3. the loader lives in the stage's lazy chunk only, and the stage feeds the tile through the fabric-photo path.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { GOWN_SHOP_TILE_CM, gownShopTileLoad, gownShopTileOf } from './shop-tile';
import { gownSwatchCm } from '@/lib/gown-swatch/scan';

const WEB = join(__dirname, '../../..');
const KIT = join(WEB, 'app/_components/plan3d/kit');
const read = (p: string) => stripComments(readFileSync(p, 'utf8'));

test('1 · a tile is asked for only with a picture and a true size', () => {
  assert.equal(gownShopTileOf(null), null);
  assert.equal(gownShopTileOf({ tileUrl: null, tileCm: 12 }), null, 'a plain cloth: no tile, no request');
  assert.equal(gownShopTileOf({ tileUrl: 'https://media.example/t.webp', tileCm: null }), null, 'no true size on record: not printed, never a guessed size');
  for (const cm of [0, -3, Number.NaN, Number.POSITIVE_INFINITY, GOWN_SHOP_TILE_CM.max + 1]) assert.equal(gownShopTileOf({ tileUrl: 'u', tileCm: cm }), null, `cm ${cm}`);
  assert.deepEqual(gownShopTileOf({ tileUrl: 'https://media.example/t.webp', tileCm: 12.5 }), { url: 'https://media.example/t.webp', cm: 12.5 });
  // The span is the scan's own: whatever a scanned swatch measures is a size the stage accepts.
  assert.equal(gownSwatchCm(1, 1e9, 1), GOWN_SHOP_TILE_CM.min);
  assert.equal(gownSwatchCm(1e9, 1, 1), GOWN_SHOP_TILE_CM.max);
});

test('2 · it arrives → printed at its cm; it fails → the stock weave stays; a stale answer is dropped', async () => {
  const urls: string[] = [];
  const ok = await gownShopTileLoad({ url: 'a', cm: 9 }, async (u) => { urls.push(u); return 'IMG'; }, () => true);
  assert.deepEqual(ok, { state: 'on', tile: 'IMG', wcm: 9, hcm: 9 });
  assert.deepEqual(urls, ['a'], 'one request');
  assert.deepEqual(await gownShopTileLoad({ url: 'a', cm: 9 }, async () => { throw new Error('404'); }, () => true), { state: 'failed' });
  assert.equal(await gownShopTileLoad({ url: 'a', cm: 9 }, async () => 'IMG', () => false), null);
  assert.equal(await gownShopTileLoad({ url: 'a', cm: 9 }, async () => { throw new Error('x'); }, () => false), null);
});

function files(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    if (n === 'node_modules' || n === '.next' || n.startsWith('.')) continue;
    const p = join(dir, n), s = statSync(p);
    if (s.isDirectory()) files(p, out);
    else if (/\.(ts|tsx)$/.test(n) && !/\.test\.tsx?$/.test(n)) out.push(p);
  }
  return out;
}

test('3 · the loader stays in the stage\'s lazy chunk and feeds the fabric-photo path', () => {
  const FIG = read(join(KIT, 'gown-figure-3d.tsx')), HOOK = read(join(KIT, 'gown-shop-tile.ts')), VIEW = read(join(KIT, 'gown-view.tsx'));
  // Only the stage imports the loader, and the stage itself is loaded with next/dynamic.
  const users = [...files(join(WEB, 'app')), ...files(join(WEB, 'components')), ...files(join(WEB, 'lib'))]
    .filter((f) => /from\s+['"][^'"]*gown-shop-tile['"]/.test(read(f)))
    .map((f) => relative(WEB, f));
  assert.deepEqual(users, ['app/_components/plan3d/kit/gown-figure-3d.tsx']);
  assert.match(VIEW, /dynamic\(\(\) => import\('\.\/gown-figure-3d'\)/);
  // No ask → no load; her own photo wins; the tile is printed through the same input as a fabric photo.
  assert.match(FIG, /useGownShopTile\(props\.fabricPhoto \? null : \(props\.fabricTile \?\? null\)\)/);
  assert.match(FIG, /fabricPhoto=\{props\.fabricPhoto \?\? shopTile\.photo\}/);
  assert.match(HOOK, /if \(!url \|\| !cm\) return;/, 'nothing is fetched without a tile and its size');
  assert.match(HOOK, /photo: null, state: 'failed'/, 'a failed tile gives no photo: the stock weave stays');
  assert.match(HOOK, /crossOrigin = 'anonymous'/, 'the canvas must be able to read the tile for its relief');
});
