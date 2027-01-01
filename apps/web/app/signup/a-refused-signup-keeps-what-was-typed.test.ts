/**
 * A refused sign-up keeps what the person typed (walk, 1 Jan 2027): the email, their own Terms tick, "Stay signed in",
 * and who invited them. Never the password, never in the URL, and never for the next person on the phone.
 */
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { recallTypedSignup, rememberTypedSignup } from '@/lib/sign-in-typed-email';
import { stripComments } from '@/lib/strip-comments';

const code = (p: string) => stripComments(readFileSync(p, 'utf8'));
const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  (globalThis as { sessionStorage?: unknown }).sessionStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
});

test('what was typed comes back once, then it is gone', () => {
  rememberTypedSignup({ email: 'a@example.test', termsVersion: '2026-10-23', remember: false });
  assert.deepEqual(recallTypedSignup(), { email: 'a@example.test', termsVersion: '2026-10-23', remember: false });
  assert.equal(recallTypedSignup(), null);
  assert.equal(store.size, 0);
});

test('a broken or blocked store is an empty form, never a throw', () => {
  for (const bad of ['{', 'null', '3', '{"email":4}']) {
    store.set('sn-signup-typed', bad);
    assert.equal(recallTypedSignup(), null, bad);
  }
  delete (globalThis as { sessionStorage?: unknown }).sessionStorage;
  assert.doesNotThrow(() => rememberTypedSignup({ email: 'a', termsVersion: null, remember: null }));
  assert.equal(recallTypedSignup(), null);
});

// SABOTAGE: drop `!refusedNow.current ||` → RED (the next visitor would meet somebody else's email and tick).
test('only a refused page puts it back, and a tick only for the Terms in force', () => {
  const keep = code('app/_components/auth/keep-typed.tsx');
  assert.match(keep, /if \(!refusedNow\.current \|\| !typed\) return;/);
  assert.match(keep, /typed\.termsVersion === TERMS_VERSION\) press\(t, true\)/);
  assert.match(keep, /termsVersion: terms\(\)\?\.checked \? TERMS_VERSION : null/);
  assert.doesNotMatch(keep, /password/i, 'the password is never kept');
  assert.match(code('app/signup/page.tsx'), /<KeepTyped refused=\{Boolean\(errorMessage\)\} termsBoxId=\{TERMS_BOX_ID\} \/>/);
});

// SABOTAGE: drop `${refc}` from signupRetryPath → RED (a retry would lose the couple's referral).
test('a retry keeps who invited them, and never carries the email in the URL', () => {
  const body = code('app/signup/actions.ts').match(/function signupRetryPath\([\s\S]*?\n\}/)?.[0] ?? '';
  assert.match(body, /\$\{ref\}\$\{src\}\$\{refc\}\$\{as\}`/);
  assert.doesNotMatch(body, /email/i);
});

test('the sign-in card puts the address back in its box only beside the refusal', () => {
  assert.match(code('app/login/_components/sign-in-card.tsx'), /if \(errorMessage && box && !box\.value\) \{\s*box\.value = back;/);
});
