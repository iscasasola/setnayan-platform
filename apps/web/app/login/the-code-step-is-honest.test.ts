/**
 * the-code-step-is-honest.test.ts — the sign-in code step says what happened (plan #8879 § 3.5, § 8; drawing P4e).
 *
 * A wrong code, too many tries and a check that failed are three different things to the person — try the newest
 * code · wait · try again — so each has its own words, none of them shares a line with another, and none of them
 * ever looks like success. A factor list that could not be read says "Couldn't check your sign-in", never "you have
 * no authenticator" and never a pass. Backup codes: a project with them switched off says so and shows no code;
 * the codes shown are only ever the server's.
 *
 * Pattern from lib/guests-read-is-honest.test.ts: behaviour on stubbed answers first, then the render, then the
 * source seams, each mutation-checked by what it asserts.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { codeOutcome, codeWords, TWO_STEP_WORDS as W } from '@/lib/auth/two-step-words';
import { makeRecoveryCodes, recoveryCodesStatus, signInWithRecoveryCode } from '@/lib/auth/recovery-codes';

const WEB = join(__dirname, '..', '..');
const read = (p: string) => stripComments(readFileSync(join(WEB, p), 'utf8'));

/* ── 1 · Supabase's answer → one outcome each ─────────────────────────────── */

test('a wrong code, a rate limit and a failed check are three outcomes', () => {
  assert.equal(codeOutcome(null), 'ok');
  assert.equal(codeOutcome({ code: 'mfa_verification_failed', status: 422 }), 'wrong');
  assert.equal(codeOutcome({ code: 'mfa_challenge_expired', status: 422 }), 'wrong');
  assert.equal(codeOutcome({ code: 'over_request_rate_limit', status: 429 }), 'rate');
  assert.equal(codeOutcome({ status: 429 }), 'rate');
  assert.equal(codeOutcome(new TypeError('Failed to fetch')), 'failed');
  assert.equal(codeOutcome({ code: 'unexpected_failure', status: 500 }), 'failed');
  assert.equal(codeOutcome({ code: 'insufficient_aal', status: 403 }), 'failed', 'only a real wrong code is "wrong"');
});

test('each outcome has its own words, and none of them reads as success', () => {
  const words = [codeWords('wrong'), codeWords('rate'), codeWords('failed'), W.unread];
  assert.equal(new Set(words).size, words.length, 'two outcomes share one line');
  assert.equal(codeWords('wrong'), "That code didn't work. Codes change every 30 seconds. Try the newest one.");
  assert.equal(codeWords('rate'), 'Too many tries. Wait a minute, then try again.');
  for (const w of words) {
    assert.doesNotMatch(w, /\b(signed in|welcome|success|done|is on)\b/i, `reads as success: ${w}`);
  }
  assert.doesNotMatch(W.unread, /no (authenticator|code|factor)/i, 'a failed read must never say there is none');
});

/* ── 2 · Backup codes: honest when switched off, never made up ────────────── */

function stubFetch(status: number, body: unknown): typeof fetch {
  return (async () => new Response(body === undefined ? null : JSON.stringify(body), { status })) as typeof fetch;
}
const throwing = (async () => {
  throw new TypeError('Failed to fetch');
}) as typeof fetch;

test('backup-code status: some · none · switched off · failed', async () => {
  assert.deepEqual(await recoveryCodesStatus('t', stubFetch(200, { id: 'f', type: 'recovery_code', total: 10, remaining: 9 })), {
    kind: 'some',
    total: 10,
    remaining: 9,
  });
  assert.deepEqual(await recoveryCodesStatus('t', stubFetch(404, { error_code: 'mfa_factor_not_found' })), { kind: 'none' });
  // A 404 is "none" only in the auth server's own words; a missing route (an older auth server) means not available.
  assert.deepEqual(await recoveryCodesStatus('t', stubFetch(404, { message: 'Not Found' })), { kind: 'off' }, 'a missing route is not "none"');
  assert.deepEqual(await recoveryCodesStatus('t', stubFetch(404, undefined)), { kind: 'off' }, 'an empty 404 is not "none"');
  assert.deepEqual(await recoveryCodesStatus('t', stubFetch(500, { error_code: 'unexpected_failure' })), { kind: 'failed' });
  assert.deepEqual(await recoveryCodesStatus('t', stubFetch(200, { total: 'ten' })), { kind: 'failed' }, 'a strange body is not a count');
  assert.deepEqual(await recoveryCodesStatus('t', throwing), { kind: 'failed' });
});

test('making codes: switched off says off, and no code is ever made up', async () => {
  assert.deepEqual(await makeRecoveryCodes('t', false, stubFetch(422, { error_code: 'mfa_recovery_codes_enroll_not_enabled' })), { kind: 'off' });
  assert.deepEqual(await makeRecoveryCodes('t', false, stubFetch(403, { error_code: 'insufficient_aal' })), { kind: 'failed' });
  assert.deepEqual(await makeRecoveryCodes('t', false, stubFetch(200, { id: 'f', codes: [] })), { kind: 'failed' }, 'an empty set is not a set');
  assert.deepEqual(await makeRecoveryCodes('t', true, throwing), { kind: 'failed' });
  assert.deepEqual(await makeRecoveryCodes('t', false, stubFetch(200, { id: 'f', codes: ['aaaa-bbbb', 'cccc-dddd'] })), {
    kind: 'made',
    codes: ['aaaa-bbbb', 'cccc-dddd'],
  });
});

test('signing in with a backup code: wrong · locked · off · failed each apart', async () => {
  assert.deepEqual(await signInWithRecoveryCode('t', 'x', stubFetch(422, { error_code: 'mfa_verification_failed' })), { kind: 'wrong' });
  assert.deepEqual(await signInWithRecoveryCode('t', 'x', stubFetch(429, { error_code: 'mfa_recovery_codes_locked' })), { kind: 'locked' });
  assert.deepEqual(await signInWithRecoveryCode('t', 'x', stubFetch(422, { error_code: 'mfa_recovery_codes_verify_not_enabled' })), { kind: 'off' });
  assert.deepEqual(await signInWithRecoveryCode('t', 'x', stubFetch(200, { access_token: 'a' })), { kind: 'failed' }, 'no refresh token, no sign-in');
  assert.deepEqual(await signInWithRecoveryCode('t', 'x', throwing), { kind: 'failed' });
});

/* ── 3 · The drawn states (read from source: the card's mark is a CSS module, which node cannot load) ── */

test('an unread sign-in draws "Couldn\'t check" and a Try again, never the boxes', () => {
  const src = read('app/login/_components/code-step.tsx');
  const unread = src.slice(src.indexOf("{load.state === 'failed' ? ("), src.indexOf(') : (\n        <form'));
  assert.ok(unread.length > 0, 'the failed-read branch is gone');
  assert.match(unread, /role="alert"/);
  assert.match(unread, /\{W\.unread\}/);
  assert.match(unread, /onClick=\{\(\) => void readFactors\(\)\}/, 'Try again must read again');
  assert.doesNotMatch(unread, /CodeBoxes|W\.continue/, 'code boxes with nothing to check against');
  assert.match(src, /useState<Load>\(unread \? \{ state: 'failed' \}/, 'the server\'s failed read must reach the render');
});

test('the boxes are one real code field, and "Use a backup code" waits for a real count', () => {
  const boxes = read('app/_components/auth/code-boxes.tsx');
  assert.match(boxes, /autoComplete="one-time-code"/);
  assert.match(boxes, /inputMode="numeric"/);
  assert.equal((boxes.match(/<input\b/g) ?? []).length, 1, 'one input, drawn as six boxes');
  const src = read('app/login/_components/code-step.tsx');
  assert.match(src, /b\.kind === 'some' && b\.remaining > 0 \? 'some'/);
  assert.match(src, /\{backups === 'some' \? \(\s*<button[^\n]*data-code-door="backup"/);
});

/* ── 4 · The seams ───────────────────────────────────────────────────────── */

test('the code step moves on only after the server said ok', () => {
  const src = read('app/login/_components/code-step.tsx');
  assert.match(src, /if \(r === 'ok'\) done\.current\(\);\s*else setOutcome\(r\);/);
  assert.equal((src.match(/done\.current\(\)/g) ?? []).length, 4, 'a new way to finish the step appeared: is it honest?');
  // The fourth is Face ID (PR 4): a passkey sign-in counts as the second step (owner Q4), and it finishes only on ok.
  assert.match(src, /<UseFaceIdInstead onDone=\{\(\) => done\.current\(\)\} \/>/);
  const faceId = read('app/login/_components/use-face-id-instead.tsx');
  // 13 Dec 2026: the failure branch also keeps the Details line (lastPasskeyDetail), so it is a block now.
  assert.match(faceId, /if \(r === 'ok'\) onDone\(\);\s*else \{\s*setSaid\(/, 'Face ID finishes the code step only after Supabase said ok');
  assert.equal((faceId.match(/onDone\(\)/g) ?? []).length, 1, 'a second way for Face ID to finish the step appeared');
  assert.match(src, /if \(!f\.ok\) \{\s*setLoad\(\{ state: 'failed' \}\)/, 'a failed factor read must draw as failed');
});

test('both sign-in surfaces send an account with an authenticator to the code step', () => {
  const actions = read('app/login/actions.ts');
  // Only while two-step sign-in is on; off, sign-in makes no extra auth-server read (review 4 of #8896 › B3).
  assert.match(actions, /const secondStep = twoStepSignInOn\(\) \? owesCode\(await assuranceOf\(supabase\)\) : false;/);
  assert.match(actions, /if \(result\.secondStep\) return redirect\(routes\.loginCode\(result\.destination\)\);/);
  assert.match(actions, /secondStep: result\.secondStep/);
  const card = read('app/login/_components/sign-in-card.tsx');
  assert.match(card, /!state\.secondStep && onSignedIn/, 'the in-place card signed in before the code');
  assert.match(card, /<CodeStep pageHeading=\{pageHeading\} onDone=/);
});
