/**
 * type-scale-guard.test.ts — `lint:type-scale` counts every hand-typed font size `text-[Npx]`, spares tokens and
 * prose, and the committed baseline agrees with the tree (Phase 4 of the consolidation plan, owner 8 Dec 2026).
 *
 * The repo-wide run is the CI step itself (`Lint type scale`, in the blocking-guards aggregator of ci.yml).
 *
 * 🛡 Sabotage, both directions (watched before this shipped, and in the PR body): one `text-[13px]` added to a
 * component turned the CLI red (exit 1) naming that file and line; removing it turned it green (exit 0).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { guard, halfPixelCount, typedSizes } from '../scripts/lint-type-scale.mjs';

const n = (src: string) => typedSizes(src).length;

test('a hand-typed size counts, through variants and !, one per use', () => {
  assert.equal(n('<p className="text-[13px] font-medium">'), 1);
  assert.equal(n('<p className="text-[11px] sm:text-[13px] md:!text-[15px]">'), 3);
  assert.equal(n("cn('text-[10.5px]', x)"), 1);
  assert.equal(n('const SIZE = { s: "text-[9px]" };'), 1, 'a class map in lib/ is a size too');
});

test('tokens, formulas and prose are not counted', () => {
  assert.equal(n('<p className="text-sn-13 text-ink">'), 0);
  assert.equal(n('<p className="text-[var(--hub-size)]">'), 0);
  assert.equal(n('<p className="text-[length:var(--x)] text-[clamp(1rem,2vw,2rem)] text-[1.2rem]">'), 0);
  assert.equal(n('<p className="context-[13px]">'), 0, 'a longer word ending in text');
  assert.equal(n('// never write text-[13px]\n/* text-[9.5px] */'), 0, 'comments are stripped first');
});

test('half pixels are counted and reported', () => {
  assert.equal(halfPixelCount('<p className="text-[10.5px] text-[12px] text-[9.5px]">'), 2);
});

test('the committed baseline matches the tree, and the walk is not blind', () => {
  const { files, counts } = guard.scan();
  assert.ok(files >= guard.MIN_FILES, `scanned ${files} files — the walk has gone blind`);
  const baseline = guard.parseBaseline(readFileSync(guard.BASELINE_PATH, 'utf8'));
  assert.ok(Object.keys(baseline).length > 100, 'the baseline is suspiciously empty');
  assert.deepEqual(guard.compare(counts, baseline), [], 'a file holds more hand-typed sizes than the baseline allows');
});
