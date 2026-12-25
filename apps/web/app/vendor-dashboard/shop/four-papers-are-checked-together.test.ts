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
import { PAPER_MAX_BYTES } from '@/lib/paper-max-bytes';
import { stripComments } from '@/lib/strip-comments';

const read = (rel: string) => stripComments(readFileSync(join(process.cwd(), rel), 'utf8'));
const PLACE = read('app/vendor-dashboard/shop/_components/paper-upload-place.tsx');

test('a landed file waits for the others, then all go in one check', () => {
  assert.match(PLACE, /onBusy=\{setArriving\}[\s\S]{0,200}?onChange=\{\(val\) => setLanded\(/, 'the picker starts the check on the first file again');
  assert.match(PLACE, /if \(arriving \|\| landed\.length === 0\) return;\s*setLanded\(\[\]\);\s*save\(landed, refused\.current\);/);
  assert.equal(PLACE.match(/\bsave\(/g)?.length, 1, 'something else starts a check');
});

test('the picker says it is busy until the last file has landed, and lands it in the same step', () => {
  const upload = read('app/_components/file-upload.tsx');
  assert.match(upload, /const onItsWay = preparing \|\| inFlight\.length > 0;/);
  assert.match(upload, /tellBusy\.current\?\.\(onItsWay\);/);
});

test('a paper that did not go up is still named once the good ones are in — every one of them', () => {
  assert.match(PLACE, /onRefused=\{\(says\) => \{\s*refused\.current = says;/);
  assert.match(PLACE, /setPickerKey\(\(k\) => k \+ 1\);\s*setNotSent\(turnedBack\);/, 'the picker is drawn again and its refusals with it');
  assert.match(PLACE, /notSent\.map\(/);
  const upload = read('app/_components/file-upload.tsx');
  assert.match(upload, /refused\.current = \[\.\.\.refused\.current, says\];\s*setError\(refused\.current\.join\(' '\)\);/, 'the second refusal replaces the first again');
  assert.match(upload, /which && !says\.includes\(which\) \? `\$\{which\}: \$\{says\}` : says/, 'a refusal without the file’s name');
  const gate = upload.slice(upload.indexOf('if (!willCompress && file.size > maxBytes)'), upload.indexOf('onFilePicked?.(file);'));
  assert.equal(gate.match(/\brefuse\(/g)?.length, 3, 'too big, wrong kind, will not open: each is said');
  assert.doesNotMatch(gate, /\bsetError\(/);
});

test('the size a paper may be is one number: the picker, its words and the check', () => {
  assert.match(PLACE, /const PAPER_MAX_MB = PAPER_MAX_BYTES \/ \(1024 \* 1024\);/);
  assert.match(PLACE, /maxSizeMB=\{PAPER_MAX_MB\}/);
  const mb = PAPER_MAX_BYTES / (1024 * 1024);
  for (const f of ['app/vendor-dashboard/shop/_components/paper-upload-place.tsx', 'app/vendor-dashboard/_components/setup-paper-place.tsx']) {
    for (const m of read(f).matchAll(/up to (\d+) MB/g)) assert.equal(Number(m[1]), mb, f);
  }
  const help = read('lib/help/topics-existing.ts');
  for (const m of help.matchAll(/PDF, JPG, or PNG, up to (\d+) MB/g)) assert.equal(Number(m[1]), mb, 'Help names another size');
});
