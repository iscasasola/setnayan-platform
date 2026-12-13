/**
 * the-code-step-never-bounces-to-login.test.ts — the owner's iPhone test, 13 Dec 2026.
 *
 * Google, Apple and Face ID reached "Enter your code", then the page "jumped back to the login page" before he could
 * type; email did not. Held here:
 *  · /login, opened by a session that still owes its code (factors READ), draws the code step itself, in place: no
 *    redirect (so no loop with /login/code), and a failed read still shows the form;
 *  · a Face ID sign-in always leaves by a whole-page load (the gate then decides), never the in-place seam that raced
 *    the gate;
 *  · every Face ID failure says what happened, with a Details line naming the refusal (never a token);
 *  · the code step leaves a trail and /login reports a bounce, with booleans and paths only;
 *  · the Face ID row has the same 8 px above Google · Apple as the buttons between them.
 * Pure parts executed; wiring read from source, with neutralisation cases.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { BOUNCE_WINDOW_MS, bounceReport, recentMark } from './code-step-trail';
import { PASSKEY_WORDS as W } from './passkey-words';

const read = (rel: string) => stripComments(readFileSync(join(process.cwd(), rel), 'utf8'));
const NOW = Date.UTC(2026, 11, 13, 4);

/** Fails when /login stops drawing the code step for an owed session, or starts redirecting (a loop). */
function assertLoginHoldsTheCode(src: string): void {
  const at = src.indexOf('if (twoStepSignInOn() && cookieStore.getAll().some(isLiveSessionCookie))');
  assert.ok(at > 0, 'only with two-step sign-in on and a session cookie: everyone else pays nothing');
  const block = src.slice(at, src.indexOf('const user = view.door', at));
  assert.match(block, /const a = await readAssurance\(\);/, 'the one reader');
  assert.match(block, /if \(a\.signedIn && a\.factors === 'read' && owesCode\(a\)\)/, 'a failed read shows the form');
  assert.match(block, /<CodeStepCard\s+mode="code"\s+next=\{view\.next\}/, 'the same card /login/code draws');
  assert.doesNotMatch(block, /redirect\(/, 'never a redirect: /login/code sends a signed-out read here, so a redirect could loop');
}

test('/login draws the code step for a session that still owes it, in place', () => {
  assertLoginHoldsTheCode(read('app/login/page.tsx'));
});

test('neutralisation: a redirect, or holding on a failed read, fails the guard', () => {
  const page = read('app/login/page.tsx');
  assert.throws(() => assertLoginHoldsTheCode(page.replace("a.factors === 'read' && ", '')));
  assert.throws(() =>
    assertLoginHoldsTheCode(page.replace('const a = await readAssurance();', "const a = await readAssurance();\n    redirect('/login/code');")),
  );
});

test('a Face ID sign-in always leaves by a whole-page load; the in-place seam is gone', () => {
  const face = read('app/login/_components/face-id-sign-in.tsx');
  assert.match(face, /window\.location\.assign\(landingForAccount\(safeNext\(next\), null\)\)/);
  assert.doesNotMatch(face, /onSignedIn/, 'no in-place success that races the gate');
  assert.match(read('app/login/_components/sign-in-card.tsx'), /<FaceIdSignIn next=\{next\} \/>/);
});

test('every Face ID failure says what happened, with the refusal named', () => {
  const face = read('app/login/_components/face-id-sign-in.tsx');
  assert.match(face, /W\.signInCancelled\(check\)/, 'not set up on this phone is said, with what to do');
  assert.match(face, /setDetail\(lastPasskeyDetail\(\)\)/);
  assert.match(read('app/login/_components/use-face-id-instead.tsx'), /setDetail\(lastPasskeyDetail\(\)\)/);
  assert.match(W.signInCancelled('Face ID'), /isn't on for this account on this phone yet, sign in another way, then turn it on in Profile/);
  assert.equal(W.details('auth: passkey_not_found (404)'), 'Details: auth: passkey_not_found (404)');
  const door = read('lib/auth/passkey.ts');
  for (const step of ['startAuthentication', 'verifyAuthentication', 'startRegistration', 'verifyRegistration']) {
    assert.ok(door.includes(step), step);
  }
  assert.match(door, /lastDetail = `auth: \$\{code\}/, 'the auth server\'s code');
  assert.match(door, /lastDetail = `browser: \$\{/, "the browser's error name");
  assert.doesNotMatch(door, /lastDetail = .*(token|secret|password)/i, 'never a secret');
});

test('the trail: a recent mark only; the report carries booleans and paths, never a value', () => {
  const raw = JSON.stringify({ at: NOW - 20_000, path: '/login/code?next=%2Fadmin' });
  const mark = recentMark(raw, NOW);
  assert.deepEqual(mark, { at: NOW - 20_000, path: '/login/code?next=%2Fadmin' });
  assert.equal(recentMark(JSON.stringify({ at: NOW - BOUNCE_WINDOW_MS - 1, path: '/x' }), NOW), null, 'too old');
  assert.equal(recentMark('{not json', NOW), null);
  assert.equal(recentMark(null, NOW), null);
  const r = bounceReport({
    mark: mark!,
    nowMs: NOW,
    cookieNames: ['sb-abc-auth-token.0', 'sn-theme'],
    userAgent: 'Mozilla/5.0 (iPhone) SetnayanApp/1.0.1',
    referrerPath: '/login/code',
    hasError: false,
  });
  assert.deepEqual(r, {
    code_step_path: '/login/code',
    seconds_after: 20,
    session_cookie: true,
    in_app: true,
    referrer_path: '/login/code',
    login_error: false,
  });
  assert.equal(bounceReport({ ...{ mark: mark!, nowMs: NOW, userAgent: '', referrerPath: null, hasError: true }, cookieNames: ['sn-theme'] }).session_cookie, false);
});

test('the code step marks itself and clears the mark on success; /login reports without credentials', () => {
  const step = read('app/login/_components/code-step.tsx');
  assert.match(step, /markCodeStepShown\(/);
  assert.match(step, /done\.current = \(\) => \{\s*clearCodeStepMark\(\);\s*onDone\(\);/);
  const report = read('app/login/_components/code-step-bounce-report.tsx');
  assert.match(report, /credentials: 'omit'/, 'never held by the gate, never carries the session');
  assert.match(report, /wire\('DEAD_END'/);
  assert.match(report, /import\('@\/lib\/telemetry\/fault-observer'\)/, 'fetched only when a bounce is reported');
  assert.match(read('app/login/page.tsx'), /<CodeStepBounceReport \/>/);
});

test('the Face ID row has the same 8 px above Google · Apple as the buttons between them', () => {
  const css = readFileSync(join(process.cwd(), 'app/_components/home/home-reskin.css'), 'utf8');
  assert.match(css, /\.home-reskin-ov\.sn-signin-simple \.hr-si-oauth \+ \.hr-si-oauth \{\s*margin-top: 8px;\s*\}/);
  assert.match(css, /\.home-reskin-ov\.sn-signin-simple \.hr-si-oauth :is\(form, button\) \+ :is\(form, button\) \{\s*margin-top: 8px;/);
});
