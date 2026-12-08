/**
 * 🔐 THE CODE STEP IS HONEST (plan `build-sessions/auth-mfa-biometric-2026-12-08/PLAN.md` § 3.5, § 8; Hard rule 4).
 *
 * A wrong code, too many tries, a read that failed and a lost connection each show their OWN words; none of them
 * reads as success, and success is only ever Supabase's answer — never the press, never a first step alone.
 *
 *   1. Supabase's refusals map to our refusals: a wrong code is `wrong`, a rate limit is `too_many`, and an error with
 *      no status (the network) is `failed` — never `wrong`, so nobody retypes a right code because the line dropped.
 *   2. Every refusal has its own sentence, and no sentence says the thing worked.
 *   3. The card: a first step that owes its code is NOT a sign-in (`ok` stays false); the code step finishes only
 *      after `challengeAndVerify` came back without an error; every refusal renders in a `role="alert"`.
 *
 * Sabotage (must go red): map a network error to `wrong`; or have `signInInPlace` return `ok: true` with a
 * `secondStep`; or call `finish(null)` before checking `error`.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import {
  CODE_REFUSAL_WORDS,
  backupRefusal,
  codeRefusal,
  lostPhoneHelpHref,
  type CodeRefusal,
} from '@/lib/auth/code-step-words';
import { recoveryRefusal } from '@/lib/auth/recovery-codes';

const WEB = join(__dirname, '..', '..');
const code = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

test("Supabase's refusals become our own, each the right one", () => {
  assert.equal(codeRefusal({ status: 422, code: 'mfa_verification_failed', message: 'Invalid TOTP code entered' }), 'wrong');
  assert.equal(codeRefusal({ status: 422, code: 'mfa_challenge_expired', message: 'expired' }), 'wrong');
  assert.equal(codeRefusal({ status: 429, code: 'over_request_rate_limit', message: 'slow down' }), 'too_many');
  assert.equal(codeRefusal({ status: 401, code: 'session_not_found', message: 'gone' }), 'signed_out');
  // The network, or anything we cannot name, is a failure to reach Setnayan — never "that code didn't work".
  assert.equal(codeRefusal({ message: 'Failed to fetch' }), 'failed');
  assert.equal(codeRefusal({ status: 500, message: 'oops' }), 'failed');
  assert.equal(codeRefusal(null), 'failed');

  assert.equal(recoveryRefusal(422, 'mfa_verification_failed'), 'wrong');
  assert.equal(recoveryRefusal(422, 'mfa_recovery_codes_verify_not_enabled'), 'off');
  assert.equal(recoveryRefusal(422, 'mfa_recovery_codes_enroll_not_enabled'), 'off');
  assert.equal(recoveryRefusal(403, 'insufficient_aal'), 'needs_code');
  assert.equal(recoveryRefusal(429, 'mfa_recovery_codes_locked'), 'locked');
  assert.equal(recoveryRefusal(500, null), 'failed');

  assert.equal(backupRefusal('wrong'), 'backup_wrong');
  assert.equal(backupRefusal('off'), 'backup_off');
  assert.equal(backupRefusal('locked'), 'too_many');
  assert.equal(backupRefusal('failed'), 'failed');
});

test('every refusal has its own words, and none of them says it worked', () => {
  const all = Object.entries(CODE_REFUSAL_WORDS) as [CodeRefusal, string][];
  const words = all.map(([, w]) => w);
  assert.equal(new Set(words).size, words.length, 'two refusals share one sentence');
  for (const [why, w] of all) {
    assert.ok(w.trim().length > 10, `${why} says nothing`);
    assert.doesNotMatch(w, /\b(signed in|is on|done|success|welcome)\b/i, `${why} reads like success: "${w}"`);
  }
  assert.match(CODE_REFUSAL_WORDS.wrong, /Codes change every 30 seconds/);
  assert.match(CODE_REFUSAL_WORDS.too_many, /Wait a minute/);
  assert.match(CODE_REFUSAL_WORDS.unread, /Couldn't check your sign-in/);
});

test('no SMS, no "2FA" / "MFA" in a word a person reads (locked decision; the drawing\'s Words)', () => {
  const words = code('lib/auth/code-step-words.ts');
  assert.doesNotMatch(words, /\bSMS\b|text message|\b2FA\b|\bMFA\b/);
});

test('a first step that owes its code is not a sign-in', () => {
  const actions = code('app/login/actions.ts');
  assert.match(
    actions,
    /if \(result\.secondStep\) \{\s*return \{ error: null, provider: null, ok: false, resetSent: false, attempt, landing, secondStep: result\.secondStep \};/,
    'signInInPlace must hand back the code step with ok: false',
  );
  // With nothing behind the card (`next` is `/`), the action's cookie makes Next redraw `/`, which sends a signed-in
  // person to Home over the code step — so that one case goes to /login/code, deterministically, on the server.
  assert.match(actions, /if \(result\.secondStep && landing\) redirect\(routes\.loginCode\(landing\)\);\s*if \(result\.secondStep\) \{/);
  const card = code('app/login/_components/sign-in-card.tsx');
  assert.match(card, /if \(owed\) \{/, 'the card swaps to the code step when one is owed');
  assert.match(card, /state\.attempt > 0 && state\.ok && onSignedIn/, 'the in-place success still waits for ok');
});

test('the code step finishes only on Supabase\'s answer, and says every refusal out loud', () => {
  const step = code('app/login/_components/code-step.tsx');
  assert.match(
    step,
    /const \{ error \} = await createClient\(\)\.auth\.mfa\.challengeAndVerify\(\{ factorId, code: digits \}\);\s*if \(!error\) \{\s*setRefusal\(null\);\s*finish\(null\);/,
  );
  assert.equal((step.match(/finish\(/g) ?? []).length, 3, 'finish() is called from the code, the backup code, and "no authenticator after all" only');
  assert.match(step, /role="alert" className="hr-si-banner hr-si-banner--error" data-code-refusal=\{refusal\}/);
  assert.match(step, /role="alert"[^>]*data-backup-refusal=\{backupRefused\}/);
  assert.match(step, /useState<CodeRefusal \| null>\(step\.factorId \? null : 'unread'\)/, 'an unread factor list starts on "Couldn\'t check"');
});

test('"Message Setnayan" opens the shipped Talk to Setnayan form, prefilled', () => {
  assert.equal(lostPhoneHelpHref(), '/help?topic=other&subject=Reset%20my%20two-step%20sign-in#contact');
});
