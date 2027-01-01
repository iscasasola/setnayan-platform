import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

/** A fixed line has no event to ask for its words, so who decides is "the hosts": right for a wedding and a debut. */
const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name)]));

test('no fixed line says that only the couple may do something, or sends somebody to ask the couple', () => {
  const files = ['app', 'lib', 'components'].flatMap(walk).filter((f) => /\.tsx?$/.test(f) && !/\.test\.|^app\/dev\//.test(f));
  assert.ok(files.length > 1000, 'the folders were read');
  const left = files.filter((f) => /\b(?:Only|Ask) the couple\b/.test(stripComments(readFileSync(f, 'utf8'))));
  assert.deepEqual(left, []);
});
