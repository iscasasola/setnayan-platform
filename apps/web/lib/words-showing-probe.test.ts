/**
 * 👁 The words-showing probe stays a probe a walk can paste (see `words-showing-probe.ts`).
 * The browser part is proven by `tests/e2e/every-word-is-showing.spec.ts`; this holds the shape.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WORDS_SHOWING_PROBE_SOURCE, wordsShowingProbe } from './words-showing-probe';

test('the pasteable source parses on its own, with no imports', () => {
  assert.doesNotThrow(() => new Function(`return ${WORDS_SHOWING_PROBE_SOURCE}`));
  assert.doesNotMatch(WORDS_SHOWING_PROBE_SOURCE, /\brequire\(|\bimport\(/);
});

test('it reports both faults the owner sees: words cut by something in front, and words half clipped', () => {
  const src = wordsShowingProbe.toString();
  assert.match(src, /kind:\s*["']cut["']/);
  assert.match(src, /kind:\s*["']clipped["']/);
  assert.match(src, /elementsFromPoint/);
  // a sheet or dialog over the WHOLE line is on purpose; only a part-covered line is a fault
  assert.match(src, /ok\s*>\s*0\s*&&\s*covered\s*>\s*0/);
});
