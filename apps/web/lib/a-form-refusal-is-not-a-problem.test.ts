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
import { FORM_INVALID_RULE, formRefusal, isWrongCredentials } from './form-refusal';
import { SIGN_IN_DOOR_MESSAGES } from './sign-in-door';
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

/**
 * Live (Problems list, Dec 2026): `ACTION RETURNED ERROR · app/login/actions.ts#signInInPlace` on `/` — "Invalid login
 * credentials", 6 times. A wrong password is the person's to fix. Only GoTrue's exact credentials refusal is marked;
 * a lookup that could not run, a network or server failure, a rate limit or a held account is still filed.
 */
test('a wrong email or password is a refusal; every other sign-in failure is still a fault', () => {
  const wrong = 'Invalid login credentials';
  assert.equal(isWrongCredentials(wrong, wrong), true);
  assert.equal(isWrongCredentials(wrong, SIGN_IN_DOOR_MESSAGES.google), true);
  assert.equal(isWrongCredentials(wrong, SIGN_IN_DOOR_MESSAGES.couldNotTell), false, 'our own lookup failed: still filed');
  for (const real of ['fetch failed', 'Database error querying schema', 'Request rate limit reached', 'User is banned', 'captcha verification process failed']) {
    assert.equal(isWrongCredentials(real, real), false, real);
  }
});

test('signInInPlace marks only the person-typed refusal, and the observer then skips it', () => {
  const src = stripComments(readFileSync(join(process.cwd(), 'app/login/actions.ts'), 'utf8'));
  assert.match(src, /typed: isWrongCredentials\(error\.message, explained\.message\)/);
  assert.match(src, /\.\.\.\(result\.typed \? \{ rule: FORM_INVALID_RULE \} : \{\}\)/);
  assert.equal(
    readActionResult(wire({ error: 'Invalid login credentials', provider: null, ok: false, resetSent: false, attempt: 1, rule: FORM_INVALID_RULE })).failed,
    false,
  );
  assert.equal(readActionResult(wire({ error: 'fetch failed', provider: null, ok: false, resetSent: false, attempt: 1 })).failed, true);
});
