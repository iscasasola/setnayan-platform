import test from 'node:test';
import assert from 'node:assert/strict';
import { filesInsideLinks } from './check-traced-symlinks.mjs';

const LINK = '/r/apps/web/node_modules/@t/wasm';
const REAL = '/r/node_modules/.pnpm/@t+wasm@1/node_modules/@t/wasm';
const isLink = (p) => p === LINK;

test('a linked folder and a file inside it, in one function, is the release Vercel refused', () => {
  assert.deepEqual(filesInsideLinks([LINK, `${LINK}/dist/a.wasm`, `${REAL}/dist/a.wasm`], isLink), [{ file: `${LINK}/dist/a.wasm`, link: LINK }]);
});

test('the link with the real files is fine, and so are files with no link beside them', () => {
  assert.deepEqual(filesInsideLinks([LINK, `${REAL}/dist/a.wasm`], isLink), []);
  assert.deepEqual(filesInsideLinks([`${LINK}/dist/a.wasm`], isLink), []);
});

test('a plain folder in the list is not a link', () => {
  assert.deepEqual(filesInsideLinks(['/r/x', '/r/x/a.js'], isLink), []);
});
