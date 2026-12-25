/**
 * 🔒 PAPERS PICKED TOGETHER ARE CHECKED TOGETHER (shop walk, 25 Dec 2026).
 *
 * "You can pick all four photos at once" — but the first file to land started the check, which draws the picker again
 * while the others were still on their way: some papers were never read and nobody was told. The landed files now wait
 * until nothing is on its way, and go once.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const read = (rel: string) => stripComments(readFileSync(join(process.cwd(), rel), 'utf8'));
const PLACE = read('app/vendor-dashboard/shop/_components/paper-upload-place.tsx');

test('a landed file waits for the others, then all go in one check', () => {
  assert.match(PLACE, /onBusy=\{setArriving\}\s*onChange=\{\(val\) => setLanded\(/, 'the picker starts the check on the first file again');
  assert.match(PLACE, /if \(arriving \|\| landed\.length === 0\) return;\s*setLanded\(\[\]\);\s*save\(landed\);/);
  assert.equal(PLACE.match(/\bsave\(/g)?.length, 1, 'something else starts a check');
});

test('the picker says it is busy until the last file has landed, and lands it in the same step', () => {
  const upload = read('app/_components/file-upload.tsx');
  assert.match(upload, /const onItsWay = preparing \|\| inFlight\.length > 0;/);
  assert.match(upload, /tellBusy\.current\?\.\(onItsWay\);/);
});
