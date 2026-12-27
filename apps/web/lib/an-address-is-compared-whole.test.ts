/**
 * AN EMAIL ADDRESS IS COMPARED WHOLE (`lib/same-address.ts`): the signs `_`, `%` and `*` are letters of the address, the
 * right row is never hidden behind others, and nothing asks round the helper.
 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { addressPattern, rowsAtAddress, sameAddress, theOnly } from './same-address';
import { stripComments } from './strip-comments';

type Row = { id: string; email: string | null };

/** The table as the database answers it: `*` becomes `%` at the web door, then `ilike` with its backslash. */
function table(rows: Row[], error: { message: string } | null = null) {
  return {
    async ilike(_column: string, pattern: string) {
      if (error) return { data: null, error };
      let source = '';
      const asked = pattern.replace(/\*/g, '%');
      for (let i = 0; i < asked.length; i += 1) {
        const c = asked[i]!;
        if (c === '\\') source += asked[(i += 1)]!.replace(/[^\w]/g, '\\$&');
        else source += c === '%' ? '.*' : c === '_' ? '.' : c.replace(/[^\w]/g, '\\$&');
      }
      return { data: rows.filter((r) => new RegExp(`^${source}$`, 'i').test(r.email ?? '')), error: null };
    },
  };
}
const ids = async (rows: Row[], address: string) => (await rowsAtAddress(table(rows), 'email', address)).rows.map((r) => r.id);

const near: Row[] = [
  { id: 'plain', email: 'anaxlab@join.test' },
  { id: 'under', email: 'Ana_Lab@join.test' },
  { id: 'star', email: 'ana*lab@join.test' },
  { id: 'percent', email: 'ana%lab@join.test' },
  { id: 'long', email: 'ana.maria.lab@join.test' },
  { id: 'none', email: null },
];

test('1 · each sign finds its own address and no other, in any capitals', async () => {
  assert.deepEqual(await ids(near, 'ana_lab@join.test'), ['under']);
  assert.deepEqual(await ids(near, ' ANA*lab@join.test '), ['star']);
  assert.deepEqual(await ids(near, 'ana%lab@join.test'), ['percent']);
  assert.deepEqual(await ids(near, 'AnaXLab@join.test'), ['plain']);
  assert.deepEqual(await ids(near.filter((r) => r.id !== 'under'), 'ana_lab@join.test'), [], 'a near one is not it');
});

test('2 · an empty address finds nobody, and is the same as no other', async () => {
  assert.deepEqual(await ids([{ id: 'blank', email: '' }, ...near], '  '), []);
  assert.equal(sameAddress('', ''), false);
  assert.equal(sameAddress(null, null), false);
  assert.equal(addressPattern('a\\b_c%d*e@x'), 'a\\\\b\\_c\\%d_e@x');
});

test('3 · a refused read hands back its error and no rows; two on one address pick nobody', async () => {
  const refused = await rowsAtAddress(table(near, { message: 'refused' }), 'email', 'ana_lab@join.test');
  assert.deepEqual(refused, { rows: [], error: { message: 'refused' } });
  // One answer stops at 1,000 rows: a full one may have cut the right row off, so it is a read that failed.
  const crowd = Array.from({ length: 1_000 }, (_, i) => ({ id: `c${i}`, email: 'ana*lab@join.test' }));
  const full = await rowsAtAddress(table(crowd), 'email', 'ana*lab@join.test');
  assert.deepEqual([full.rows, Boolean(full.error)], [[], true]);
  assert.equal(theOnly([1, 2]), null);
  assert.equal(theOnly([]), null);
  assert.equal(theOnly([7]), 7);
});

test('4 · no read by email address goes round the helper', () => {
  const files = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.name === 'node_modules' || e.name.startsWith('.') ? [] : e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [join(dir, e.name)] : [],
    );
  // A search box is meant to be loose, and says so: its pattern opens with `%`.
  const round = /\.i?like\(\s*['"`]\w*email\w*['"`]\s*,(?!\s*`%)|\bemail\w*\.i?like\.(?!%|\$\{like\})/;
  const found = ['app', 'lib', 'scripts'].flatMap(files).filter((f) => f !== join('lib', 'same-address.ts') && round.test(stripComments(readFileSync(f, 'utf8'))));
  assert.deepEqual(found, [], 'read it with rowsAtAddress (lib/same-address.ts)');
});
