/**
 * oauth-failure.test.ts — a Google / Apple sign-in that fails says WHICH door failed (owner, 13 Dec 2026: Apple came
 * back as "Check your email and password", the generic fallback, while the real answer was hidden in the URL).
 * Held: the words never mention a password; the Details line is a machine code only (never URL free text: the
 * 2026-09-30 phishing rule); the start stamps the provider; the callback carries it, logs the full words, and lets a
 * sign-in from the last few minutes through instead of showing an error. Neutralisation cases included.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { oauthFailedWords, oauthFailureDetail, parseFailedProvider } from './oauth-failure';
import { GENERIC_SIGN_IN_ERROR, humanAuthError } from './human-auth-error';

const read = (rel: string) => stripComments(readFileSync(join(process.cwd(), rel), 'utf8'));

test('the words name the door that failed and never mention a password', () => {
  assert.equal(oauthFailedWords('apple'), "Apple sign-in didn't go through. Try again, or sign in with Google or your email.");
  assert.equal(oauthFailedWords('google'), "Google sign-in didn't go through. Try again, or sign in with Apple or your email.");
  for (const p of ['apple', 'google'] as const) {
    assert.doesNotMatch(oauthFailedWords(p), /password/i);
    assert.equal(humanAuthError(oauthFailedWords(p)), oauthFailedWords(p), 'the card shows it as written');
  }
  assert.equal(parseFailedProvider('apple'), 'apple');
  assert.equal(parseFailedProvider('facebook'), null);
  assert.equal(parseFailedProvider(['google']), 'google');
});

test('Details is a machine code only, never free text from the URL', () => {
  assert.equal(oauthFailureDetail('unexpected_failure'), 'unexpected_failure');
  assert.equal(oauthFailureDetail('bad_oauth_callback'), 'bad_oauth_callback');
  for (const bad of ['Your account is locked, call 0917', 'x', 'UPPER_CASE', 'a'.repeat(41), '<b>', '', null, undefined]) {
    assert.equal(oauthFailureDetail(bad as string | null | undefined), null, String(bad));
  }
});

test('the login view uses the provider words only in place of the generic fallback', () => {
  const view = read('app/login/_components/login-data.ts');
  assert.match(view, /failedProvider && errorMessage === GENERIC_SIGN_IN_ERROR \? oauthFailedWords\(failedProvider\) : errorMessage;/);
  assert.match(view, /errorMessage: shownErrorMessage,/);
  assert.match(view, /const errorDetail = failedProvider \? oauthFailureDetail\(params\.error_code\) : null;/);
  assert.ok(GENERIC_SIGN_IN_ERROR.includes('password'), 'the fallback this replaces is the password sentence');
});

test('the start stamps the provider; the callback carries it, logs the words, and forgets it', () => {
  const start = read('app/auth/oauth-actions.ts');
  assert.match(start, /\.set\(OAUTH_PROVIDER_COOKIE, provider, \{\s*httpOnly: true/);
  assert.ok(start.indexOf('.set(OAUTH_PROVIDER_COOKIE') < start.indexOf('return redirect(data.url)'));
  const cb = read('app/auth/callback/route.ts');
  assert.match(cb, /back\.searchParams\.set\(OAUTH_FAILED_PARAM, failedProvider\)/);
  assert.match(cb, /const detail = oauthFailureDetail\(errorCode \?\? null\);/);
  assert.match(cb, /console\.error\('\[auth\/callback\] sign-in failed'/, 'the full words reach the server log');
  assert.match(cb, /return failedSignIn\(error\.message,/);
  assert.match(cb, /return spend\(failedSignIn\(oauthError, url\.searchParams\.get\('error_code'\), true\)\);/);
  assert.match(cb, /return forgetProvider\(spendSignupTerms\(spend\(NextResponse\.redirect\(new URL\(landing, url\.origin\)\)\)\)\);/);
});

/** Fails when an error can be shown over a fresh sign-in, or an OLD session can pass for this one. */
function assertFreshOnly(cb: string): void {
  assert.match(cb, /Date\.now\(\) - at < NATIVE_SESSION_FRESH_MS/, 'only a sign-in from the last few minutes');
  assert.match(cb, /!data\.user\.is_anonymous/);
  assert.match(cb, /if \(await justSignedIn\(supabase\)\) return forgetProvider\(NextResponse\.redirect\(new URL\(fallbackNext/);
}

test('a sign-in that already worked goes on instead of showing an error; another account never passes', () => {
  assertFreshOnly(read('app/auth/callback/route.ts'));
});

test('neutralisation: dropping the freshness rule fails the guard', () => {
  const cb = read('app/auth/callback/route.ts');
  assert.throws(() => assertFreshOnly(cb.replace('Date.now() - at < NATIVE_SESSION_FRESH_MS', 'true')));
});

test('the owner can make Apple\'s client secret locally (ES256, at most 180 days)', () => {
  const s = readFileSync(join(process.cwd(), '../../scripts/apple-client-secret.mjs'), 'utf8');
  assert.match(s, /alg: 'ES256'/);
  assert.match(s, /export const APPLE_AUDIENCE = 'https:\/\/appleid\.apple\.com';/);
  assert.match(s, /aud: APPLE_AUDIENCE/);
  assert.match(s, /export const APPLE_MAX_DAYS = 180;/);
  assert.match(s, /Math\.min\(APPLE_MAX_DAYS,/);
  assert.match(s, /dsaEncoding: 'ieee-p1363'/);
  assert.doesNotMatch(s, /fetch\(|https\.request|http\.request/, 'the minter sends nothing anywhere (the renewal script does the sending)');
});
