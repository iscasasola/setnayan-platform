/**
 * Guest walk, 25 Dec 2026: six photos on a five-column venue screen filled three columns and left the rest empty on one
 * side, because the browser balances few tiles into fewer columns.
 * Sabotage: return `wide` from wallMosaicColumns · put `xl:columns-5` back on the mosaic.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { wallMosaicColumns } from './live-wall-logic';

test('the mosaic knows how many columns its photos fill', () => {
  assert.deepEqual([1, 2, 5, 6, 8, 10, 11, 40].map((n) => wallMosaicColumns(n, 5)), [1, 2, 5, 3, 4, 5, 4, 5]);
  assert.equal(wallMosaicColumns(0, 5), 5);
});

test('and the mosaic uses that count, centred, at every width', () => {
  const src = readFileSync(new URL('../app/wall/[eventId]/_components/wall-projection.tsx', import.meta.url), 'utf8');
  const mosaic = src.slice(src.indexOf('// mosaic (default)'));
  assert.match(mosaic, /style=\{mosaicVars\(tiles\.length\)\}/);
  assert.match(mosaic, /mx-auto/);
  assert.doesNotMatch(mosaic.slice(0, 700), /\bcolumns-[2-5]\b/);
});
