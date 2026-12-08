/**
 * 🔐 THE CODE STEP IS HONEST (two-step sign-in, plan `auth-mfa-biometric-2026-12-08` § 3.5 and § 8; Hard rule 4).
 *
 * At "Enter your code" a wrong code, a rate limit and a failed check each say their OWN words — and none of them ever
 * reads as signed in. Held three ways:
 *   1. the words: three different sentences, none a success line (`lib/auth/two-step-words.ts`);
 *   2. the mapping: a Supabase answer becomes the right trouble, and anything unknown is OUR failure, never "wrong
 *      code" and never a pass; the backup-code REST answers likewise (`lib/auth/recovery-codes.ts`, stubbed fetch);
 *   3. the wiring: the step moves on ONLY after Supabase said yes, keeps the digits on a refusal, and the /login/code
 *      page never lets a failed read through to `next`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { TWO_STEP_WORDS, codeTroubleOf, codeTroubleWords } from '@/lib/auth/two-step-words';
import { makeRecoveryCodes, readRecoveryCodes, redeemRecoveryCode } from '@/lib/auth/recovery-codes';

const WEB = join(__dirname, '..', '..');
const read = (p: string) => stripComments(readFileSync(join(WEB, p), 'utf8'));

test('a wrong code, a rate limit and a failed check each have their own words, none of them success', () => {
  const words = [codeTroubleWords('wrong'), codeTroubleWords('limit'), codeTroubleWords('failed')];
  assert.equal(new Set(words).size, 3, 'three different sentences');
  assert.equal(words[0], "That code didn't work. Codes change every 30 seconds. Try the newest one.");
  assert.equal(words[1], 'Too many tries. Wait a minute, then try again.');
  for (const w of [...words, TWO_STEP_WORDS.errors.readFailed, TWO_STEP_WORDS.errors.wrongBackup, TWO_STEP_WORDS.errors.backupOff]) {
    assert.doesNotMatch(w, /signed in|welcome|you're in|\bis on\b|success|done/i, `"${w}" must not read as success`);
  }
});

test('a Supabase answer becomes the right trouble; anything unknown is a failure, never "wrong", never a pass', () => {
  assert.equal(codeTroubleOf({ code: 'mfa_verification_failed', status: 422 }), 'wrong');
  assert.equal(codeTroubleOf({ code: 'mfa_challenge_expired', status: 422 }), 'wrong');
  assert.equal(codeTroubleOf({ message: 'Invalid TOTP code entered', status: 422 }), 'wrong');
  assert.equal(codeTroubleOf({ code: 'over_request_rate_limit', status: 429 }), 'limit');
  assert.equal(codeTroubleOf({ status: 429 }), 'limit');
  assert.equal(codeTroubleOf({ code: 'mfa_recovery_codes_locked' }), 'limit');
  assert.equal(codeTroubleOf({ message: 'Failed to fetch' }), 'failed');
  assert.equal(codeTroubleOf({ code: 'insufficient_aal', status: 403 }), 'failed');
  assert.equal(codeTroubleOf(null), 'failed');
});

function stubFetch(status: number, body: unknown | 'throw'): typeof fetch {
  return (async () => {
    if (body === 'throw') throw new TypeError('Failed to fetch');
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;
}

test('backup codes over REST: every answer maps to its own state', async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL ||= 'https://example.supabase.co';
  // Redeem.
  assert.deepEqual(await redeemRecoveryCode('t', 'abcd', stubFetch(422, { error_code: 'mfa_verification_failed' })), { state: 'wrong' });
  assert.deepEqual(await redeemRecoveryCode('t', 'abcd', stubFetch(429, { error_code: 'mfa_recovery_codes_locked' })), { state: 'limit' });
  assert.deepEqual(await redeemRecoveryCode('t', 'abcd', stubFetch(422, { error_code: 'mfa_recovery_codes_verify_not_enabled' })), { state: 'off' });
  assert.deepEqual(await redeemRecoveryCode('t', 'abcd', stubFetch(0, 'throw')), { state: 'failed' });
  assert.deepEqual(await redeemRecoveryCode('t', 'abcd', stubFetch(200, {})), { state: 'failed' }, 'a 200 with no session is not a sign-in');
  assert.deepEqual(await redeemRecoveryCode('t', 'abcd', stubFetch(200, { access_token: 'a', refresh_token: 'r' })), {
    state: 'ok',
    accessToken: 'a',
    refreshToken: 'r',
  });
  // Read: none is not failed, failed is not none.
  assert.deepEqual(await readRecoveryCodes('t', stubFetch(404, { error_code: 'mfa_factor_not_found' })), { state: 'none' });
  assert.deepEqual(await readRecoveryCodes('t', stubFetch(500, {})), { state: 'failed' });
  assert.deepEqual(await readRecoveryCodes('t', stubFetch(0, 'throw')), { state: 'failed' });
  assert.deepEqual(await readRecoveryCodes('t', stubFetch(200, { total: 10, remaining: 9 })), { state: 'some', total: 10, remaining: 9 });
  // Make: the project setting is checked first — off draws no codes screen.
  assert.deepEqual(await makeRecoveryCodes('t', stubFetch(422, { error_code: 'mfa_recovery_codes_enroll_not_enabled' })), { state: 'off' });
  assert.deepEqual(await makeRecoveryCodes('t', stubFetch(500, {})), { state: 'failed' });
  assert.deepEqual(await makeRecoveryCodes('t', stubFetch(200, { codes: ['k4m9x7qp2ab8ht3z'] })), { state: 'made', codes: ['k4m9x7qp2ab8ht3z'] });
});

test('the step moves on only after Supabase said yes, and keeps the digits on a refusal', () => {
  const src = read('app/login/_components/code-step.tsx');
  // The one success path: no error from challengeAndVerify → finish().
  assert.match(src, /const \{ error \} = await createClient\(\)\.auth\.mfa\.challengeAndVerify\(\{ factorId, code: digits \}\);\s*if \(!error\) \{\s*finish\(\);/);
  assert.equal((src.match(/finish\(\);/g) ?? []).length, 2, 'finish() runs only after a right code or a redeemed backup code');
  // A redeemed backup code moves on only after its session was set without error.
  assert.match(src, /if \(set\.error\) \{[\s\S]*?return;\s*\}[\s\S]*?finish\(\);/);
  // The words shown are the trouble's own words.
  assert.match(src, /\{codeTroubleWords\(trouble\)\}/);
  // A refusal never wipes the boxes.
  assert.doesNotMatch(src, /setCode\(''\)/);
  // Five wrong in a row → too many tries.
  assert.match(src, /WRONG_TRIES_BEFORE_WAIT/);
});

test('/login/code never lets a failed read through to next', () => {
  const src = read('app/login/code/page.tsx');
  // Every redirect to `next` sits inside the branch where the factors WERE read.
  const readBranch = src.slice(src.indexOf("if (assurance.factors === 'read') {"), src.indexOf('return ('));
  assert.ok(readBranch.length > 0, 'the read branch exists');
  const outside = src.replace(readBranch, '');
  assert.doesNotMatch(outside, /redirect\(next\)/, 'no redirect to next outside the read branch');
  assert.match(readBranch, /if \(isStrongSession\(assurance\)\) redirect\(next\);/);
});
