/**
 * no-spinner-guard.test.ts — `lint:no-spinner` counts every `animate-spin`, `animate-pulse` and USED `Loader2`,
 * spares the import line and prose, and the committed baseline agrees with the tree (Phase 4 of the consolidation
 * plan, owner 8 Dec 2026). The repo-wide run is the CI step itself (`Lint no spinner`).
 *
 * 🛡 Sabotage, both directions (watched before this shipped, and in the PR body): one `animate-spin` added to a
 * component turned the CLI red (exit 1) naming that file and line; removing it turned it green (exit 0).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { guard, spinners } from '../scripts/lint-no-spinner.mjs';

const n = (src: string) => spinners(src).length;

test('spin and pulse classes count, through variants, one per use', () => {
  assert.equal(n('<span className="animate-spin h-4 w-4" />'), 1);
  assert.equal(n('<div className="motion-safe:animate-pulse bg-frame" />'), 1);
  assert.equal(n("cn(busy && 'animate-spin', 'x animate-pulse')"), 2);
});

test('Loader2 counts where it is drawn, not where it is imported', () => {
  const src = [
    "import { Check, Loader2 } from 'lucide-react';",
    'export const A = () => <Loader2 className="h-4 w-4" />;',
    'export const B = () => <Icon icon={Loader2} />;',
  ].join('\n');
  assert.deepEqual(
    spinners(src).map((h) => h.lineNumber),
    [2, 3],
  );
});

test('a longer word, a token and prose are not counted', () => {
  assert.equal(n('<div className="animate-spin-slow animate-pulse-soft sn-skeleton" />'), 0);
  assert.equal(n('const Loader2x = 1; myLoader2(); obj.Loader2;'), 0);
  assert.equal(n('// no animate-spin, no Loader2 here\n/* animate-pulse */'), 0, 'comments are stripped first');
});

test('the committed baseline matches the tree, and the walk is not blind', () => {
  const { files, counts } = guard.scan();
  assert.ok(files >= guard.MIN_FILES, `scanned ${files} files — the walk has gone blind`);
  const baseline = guard.parseBaseline(readFileSync(guard.BASELINE_PATH, 'utf8'));
  assert.ok(Object.keys(baseline).length > 20, 'the baseline is suspiciously empty');
  assert.deepEqual(guard.compare(counts, baseline), [], 'a file holds more spinners than the baseline allows');
});
