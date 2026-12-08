/**
 * the-level-has-one-reader.test.ts — "how strong is this sign-in" has ONE reader (plan #8879 § 3.2, § 8).
 *
 * Only `lib/auth/assurance.ts` (the reader pages and actions ask) and `lib/auth/assurance-token.ts` (its pure,
 * edge-safe token half, shared with the middleware's two-step gate) may ask Supabase for the level or read the token's
 * `aal` / `amr`. A second reader would be a second answer to "may this person open /admin" — and the day the two
 * disagree, one of them lets a stolen password through. Every page and action asks `readAssurance()` instead.
 *
 * Both read VERIFIED sources only (review of #8896): `getClaims()` and `getUser()`, never `getSession()`.
 *
 * Also proves the reader FAILS CLOSED (Hard rule 4): a failed or strange answer is never a pass and never "no
 * authenticator". Behaviour is executed on the pure half (`assuranceFromLevels`), not just read from source.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { ASSURANCE_UNREAD, assuranceFromLevels, isStrongSession, owesCode } from './assurance';
import { hasVerifiedAuthenticator, levelsFromToken, refusedUntilTheCode, tokenIsStrong } from './assurance-token';

const WEB = join(__dirname, '..', '..');
const READER = 'lib/auth/assurance.ts';
const TOKEN_HALF = 'lib/auth/assurance-token.ts';
/** Asking Supabase for the level, or reading the token's claims for it. */
const READS_THE_LEVEL =
  /getAuthenticatorAssuranceLevel|currentAuthenticationMethods|\.aal\b|\[\s*['"`]aal['"`]\s*\]|['"`]aal['"`]|\.amr\b|\[\s*['"`]amr['"`]\s*\]|['"`]amr['"`]/;

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.next' || name.startsWith('.')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) sourceFiles(p, out);
    else if (/\.(ts|tsx|mjs)$/.test(name) && !/\.test\.(ts|tsx)$/.test(name)) out.push(p);
  }
  return out;
}

test('only lib/auth/assurance.ts reads the sign-in level (aal / amr)', () => {
  const offenders: string[] = [];
  let scanned = 0;
  for (const root of ['app', 'lib', 'components']) {
    for (const f of sourceFiles(join(WEB, root))) {
      scanned++;
      const rel = relative(WEB, f).split('\\').join('/');
      if (rel === READER || rel === TOKEN_HALF) continue;
      if (READS_THE_LEVEL.test(stripComments(readFileSync(f, 'utf8')))) offenders.push(rel);
    }
  }
  assert.ok(scanned > 500, `the walk is blind: only ${scanned} files scanned`);
  assert.deepEqual(offenders, [], `a second reader of the sign-in level — import readAssurance from ${READER} instead`);
});

test('the reader itself still reads it, from verified sources only (a guard on an empty file proves nothing)', () => {
  const src = stripComments(readFileSync(join(WEB, READER), 'utf8'));
  assert.match(src, /supabase\.auth\.getClaims\(\)/, 'the level comes from the verified token');
  assert.match(src, /supabase\.auth\.getUser\(\)/, 'the factors come from the auth server');
  assert.doesNotMatch(src, /getSession\(/, 'getSession() is the cookie as sent: never a source for the level');
  assert.match(src, /export const readAssurance = cache\(/, 'readAssurance is read once per request');
  const token = stripComments(readFileSync(join(WEB, TOKEN_HALF), 'utf8'));
  assert.match(token, /claims\.aal/);
  assert.match(token, /claims\.amr/);
  assert.doesNotMatch(token, /^import (?!type)/m, 'the token half stays pure (the middleware loads it)');
});

test('the token half: strong, "has an authenticator", and the code-first refusal', () => {
  assert.equal(tokenIsStrong({ aal: 'aal2' }), true);
  assert.equal(tokenIsStrong({ aal: 'aal1', amr: [{ method: 'passkey' }] }), true);
  assert.equal(tokenIsStrong({ aal: 'aal1', amr: [{ method: 'password' }] }), false);
  assert.equal(tokenIsStrong({}), false);
  assert.equal(hasVerifiedAuthenticator([{ factor_type: 'totp', status: 'verified' }]), true);
  assert.equal(hasVerifiedAuthenticator([{ factor_type: 'totp', status: 'unverified' }]), false);
  assert.equal(hasVerifiedAuthenticator(undefined), false);
  // A verified token + the auth server's list → the same answer as Supabase's own level reader.
  const owes = assuranceFromLevels(levelsFromToken({ aal: 'aal1', amr: [] }, [{ factor_type: 'totp', status: 'verified' }]), null);
  assert.equal(owesCode(owes), true);
  const none = assuranceFromLevels(levelsFromToken({ aal: 'aal1', amr: [] }, []), null);
  assert.equal(owesCode(none), false);
  assert.equal(refusedUntilTheCode({ code: 'insufficient_aal' }), true);
  assert.equal(refusedUntilTheCode({ code: 'weak_password' }), false);
  assert.equal(refusedUntilTheCode(null), false);
});

test('the pattern catches the shapes a second reader would take', () => {
  for (const s of [
    'await supabase.auth.mfa.getAuthenticatorAssuranceLevel()',
    'const lvl = claims.aal;',
    "if (jwt['aal'] === 'aal2') {}",
    'const m = payload.amr;',
    "select(\"auth.jwt() ->> 'aal'\")",
  ]) {
    assert.ok(READS_THE_LEVEL.test(s), s);
  }
  for (const s of ["type L = 'aal1' | 'aal2';", 'const amrita = 1;', 'paal.length']) {
    assert.ok(!READS_THE_LEVEL.test(s), s);
  }
});

test('a failed read is never a pass and never "no authenticator"', () => {
  for (const [data, error] of [
    [null, new Error('network')],
    [null, null],
    [{ currentLevel: 'aal1', nextLevel: 'aal2' }, { message: 'refused' }],
    [{ currentLevel: 'aal3', nextLevel: 'aal2' }, null],
    [{ currentLevel: 'aal2', nextLevel: 'weird' }, null],
  ] as const) {
    const a = assuranceFromLevels(data as never, error);
    assert.deepEqual(a, ASSURANCE_UNREAD);
    assert.equal(isStrongSession(a), false, 'a failed read let someone through');
    assert.equal(a.next, 'aal2', 'a failed read said "no authenticator"');
    assert.equal(owesCode(a), true, 'a failed read skipped the code step');
  }
});

test('the levels read as they are', () => {
  const plain = assuranceFromLevels({ currentLevel: 'aal1', nextLevel: 'aal1', currentAuthenticationMethods: [{ method: 'password' }] }, null);
  assert.equal(isStrongSession(plain), false);
  assert.equal(owesCode(plain), false, 'an account with no authenticator owes no code');

  const owes = assuranceFromLevels({ currentLevel: 'aal1', nextLevel: 'aal2', currentAuthenticationMethods: [{ method: 'password' }] }, null);
  assert.equal(isStrongSession(owes), false);
  assert.equal(owesCode(owes), true);

  const coded = assuranceFromLevels({ currentLevel: 'aal2', nextLevel: 'aal2', currentAuthenticationMethods: [{ method: 'totp' }] }, null);
  assert.equal(isStrongSession(coded), true);
  assert.equal(owesCode(coded), false);

  // A Face ID (passkey) sign-in counts as the second step (owner, Q4) — Supabase still marks it aal1.
  const passkey = assuranceFromLevels({ currentLevel: 'aal1', nextLevel: 'aal2', currentAuthenticationMethods: [{ method: 'passkey' }] }, null);
  assert.equal(isStrongSession(passkey), true);
  assert.equal(owesCode(passkey), false);

  const signedOut = assuranceFromLevels({ currentLevel: null, nextLevel: null }, null);
  assert.equal(signedOut.signedIn, false);
  assert.equal(isStrongSession(signedOut), false);
  assert.equal(owesCode(signedOut), false);
});
