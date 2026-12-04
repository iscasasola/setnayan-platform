/**
 * Live fault (Problems list, Dec 2026): `ACTION RETURNED ERROR · "… picked this before Today"` — "nothing".
 * Picking a row in the ⌘K box teaches it (`askTheAdmin` with `learn`); that SUCCESS came back `ok: false`, and the
 * problem observer files every `ok: false` as a failed action. "Nothing" is an answer, never an error.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { stripComments } from '@/lib/strip-comments';
import { readActionResult } from '@/lib/telemetry/fault-normalize';

const src = stripComments(readFileSync(join(process.cwd(), 'app/admin/_components/ask-actions.ts'), 'utf8'));

test('a pick, a forget and an unplaced question all answer ok: true', () => {
  assert.doesNotMatch(src, /ok: false, reason: 'nothing'/);
  assert.equal((src.match(/return \{ ok: true, answer: null, reason: 'learned' \}/g) ?? []).length, 2, 'pick + forget');
  assert.match(src, /if \(!answer\) return \{ ok: true, answer: null, reason: 'nothing' \}/);
  // Only "the assistant is not switched on" is still a refusal.
  assert.match(src, /return \{ ok: false, reason: 'unavailable' \}/);
});

test('the problem observer files none of them', () => {
  const wire = (v: unknown) => `0:{"a":"$@1","f":"","b":"x"}\n1:${JSON.stringify(v)}`;
  for (const v of [
    { ok: true, answer: null, reason: 'learned' },
    { ok: true, answer: null, reason: 'nothing' },
  ]) {
    assert.equal(readActionResult(wire(v)).failed, false, JSON.stringify(v));
  }
  assert.equal(readActionResult(wire({ ok: false, reason: 'nothing' })).failed, true, 'anti-vacuity: the old shape was filed');
});
