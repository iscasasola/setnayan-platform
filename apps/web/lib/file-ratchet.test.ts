/**
 * file-ratchet.test.ts — the shared per-file ratchet (`scripts/lib/file-ratchet.mjs`) behaves exactly like the one it
 * was lifted from (`lint-no-card.mjs`): a rise fails, holding or falling passes, a new file may hold none, the
 * baseline round-trips, the house exemptions hold, and a guard that has gone blind fails instead of passing.
 * `isEntry` still knows it is the entry when node is started through a symlinked folder (a macOS `/tmp` worktree).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { compare, fileRatchet, isExempt, parseBaseline, usesOf } from '../scripts/lib/file-ratchet.mjs';

test('the ratchet: a rise fails, holding or falling passes, a new file may hold none', () => {
  const baseline = { 'a.tsx': 3, 'b.tsx': 1 };
  assert.deepEqual(compare({ 'a.tsx': 3, 'b.tsx': 1 }, baseline), []);
  assert.deepEqual(compare({ 'a.tsx': 2 }, baseline), [], 'falling is the point');
  assert.deepEqual(compare({ 'a.tsx': 4 }, baseline), [{ rel: 'a.tsx', count: 4, allowed: 3 }]);
  assert.deepEqual(compare({ 'new.tsx': 1 }, baseline), [{ rel: 'new.tsx', count: 1, allowed: 0 }]);
});

test('the baseline format round-trips, with a header that says how it is made', () => {
  const r = fileRatchet({
    name: 'lint:example',
    baselineFile: 'example.baseline.txt',
    what: 'an example',
    hitsIn: () => [],
    fix: [],
    annotation: '',
  });
  const counts = { 'apps/web/app/x.tsx': 2, 'apps/web/app/(shell)/[slug]/y z.tsx': 5 };
  const text = r.formatBaseline(counts);
  assert.deepEqual(parseBaseline(text), counts);
  assert.match(text, /GENERATED — never hand-edit/);
  assert.match(text, /node apps\/web\/scripts\/lint-example\.mjs --update-baseline/);
  assert.match(text, /# 2 files · 7 uses/);
});

test('the house exemptions: tests, app/dev and labs are never counted', () => {
  assert.equal(isExempt('lib/x.test.ts'), true);
  assert.equal(isExempt('app/a/b.test.tsx'), true);
  assert.equal(isExempt('app/dev/anything/page.tsx'), true);
  assert.equal(isExempt('app/dashboard/x/page.lab.tsx'), true);
  assert.equal(isExempt('app/dashboard/x/page.tsx'), false);
  assert.equal(isExempt('app/developers/page.tsx'), false, 'only the dev folder, not a word starting with dev');
});

test('one hit per USE, with the line it is on', () => {
  const raw = 'a x x\nb\n  c x';
  assert.deepEqual(usesOf(raw, raw, /x/g), [
    { lineNumber: 1, text: 'a x x' },
    { lineNumber: 1, text: 'a x x' },
    { lineNumber: 3, text: 'c x' },
  ]);
});

test('a guard that has gone blind fails: too few files, or zero uses against a non-empty baseline', () => {
  const blindWalk = fileRatchet({
    name: 'lint:blind',
    baselineFile: 'no-such.baseline.txt',
    what: 'x',
    hitsIn: () => [],
    fix: [],
    annotation: '',
    scanDirs: ['no-such-dir'],
  });
  const err = console.error;
  console.error = () => {};
  try {
    assert.equal(blindWalk.main(['node', 'x']), 1, 'a walk that saw no files passed');
  } finally {
    console.error = err;
  }
});

test('isEntry holds through a symlinked folder, so a guard started there still runs', () => {
  // Node gives the entry module its real path but leaves argv[1] as typed. Before this, the two never
  // matched through a link, main() never ran, and the guard exited 0 having checked nothing.
  const real = mkdtempSync(join(tmpdir(), 'ratchet-entry-'));
  const link = `${real}-link`;
  try {
    const ratchet = pathToFileURL(resolve(__dirname, '../scripts/lib/file-ratchet.mjs')).href;
    writeFileSync(
      join(real, 'probe.mjs'),
      `import { isEntry } from ${JSON.stringify(ratchet)};\nprocess.stdout.write(String(isEntry(import.meta.url)));\n`,
    );
    symlinkSync(real, link, 'dir');
    const run = (dir: string) => execFileSync(process.execPath, [join(dir, 'probe.mjs')], { encoding: 'utf8' });
    assert.equal(run(real), 'true', 'started by its real path');
    assert.equal(run(link), 'true', 'started through the symlinked folder');
  } finally {
    rmSync(link, { force: true });
    rmSync(real, { recursive: true, force: true });
  }
});
