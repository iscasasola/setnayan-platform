/** A couple who cannot lock a package reads what stands and what to do, never the database's own sentence. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { whyPackageNotLocked } from './why-package-not-locked';

const root = join(import.meta.dirname, '..');
const lock = (() => {
  const src = readFileSync(join(root, 'app/dashboard/[eventId]/vendors/packages/actions.ts'), 'utf8');
  return src.slice(src.indexOf('export async function lockPackage'), src.indexOf('/* releasePackage   '));
})();

test('each answer about the supplier names what stands and the next step', () => {
  const words = readFileSync(join(root, 'lib/why-package-not-locked.ts'), 'utf8');
  const said = [...words.matchAll(/case '(\w+)'/g)].map((m) => m[1]!);
  assert.equal(said.length, 10);
  for (const s of said) assert.match(whyPackageNotLocked(s, 'Lab Table')!, /(then book this (package|one)|report a problem|Message them about it|if they say it was not received)\.$/, s);
  for (const s of ['asked', 'booked', 'already_locked', undefined]) assert.equal(whyPackageNotLocked(s, 'Lab Table'), null);
});

test('no answer of the lock carries an error’s own message', () => {
  assert.doesNotMatch(lock, /message: [\w?.]*(?:[eE]rr|error)\w*\??\.message/);
  assert.doesNotMatch(lock, /\.insert\(/, 'a row of a package is written outside its one step');
});
