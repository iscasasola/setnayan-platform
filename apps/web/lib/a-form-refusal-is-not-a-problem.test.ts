/**
 * Live (Problems list, Dec 2026): `ACTION RETURNED ERROR · "Check what moves"` — "Paste both seat IDs (guest
 * IDs)…". The admin typed a wrong field and was told so on the form; that is not a fault. A refusal marked
 * `rule: FORM_INVALID_RULE` is not filed; every other `ok: false` still is.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { stripComments } from './strip-comments';
import { FORM_INVALID_RULE, formRefusal } from './form-refusal';
import { readActionResult } from './telemetry/fault-normalize';

const wire = (v: unknown) => `0:{"a":"$@1","f":"","b":"x"}\n1:${JSON.stringify(v)}`;

test('a form refusal is not filed; a plain failure still is', () => {
  assert.equal(readActionResult(wire(formRefusal('Paste both seat IDs (guest IDs) as they appear in the guest list.'))).failed, false);
  assert.equal(readActionResult(wire({ ok: false, error: 'Paste both seat IDs' })).failed, true);
  assert.equal(readActionResult(wire({ ok: false, error: 'x', rule: 'something_else' })).failed, true);
  assert.equal(FORM_INVALID_RULE, 'form_invalid');
});

test('the Papic storage move form marks its field check, and only that', () => {
  const src = stripComments(readFileSync(join(process.cwd(), 'app/admin/papic-storage/move-shots-actions.ts'), 'utf8'));
  assert.match(src, /if \(typeof args === 'string'\) return formRefusal\(args\);/);
  assert.equal((src.match(/formRefusal\(/g) ?? []).length, 1, 'a broken read or write is never marked as a form refusal');
});
