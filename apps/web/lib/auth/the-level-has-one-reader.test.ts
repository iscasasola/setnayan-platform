/**
 * 🔐 THE LEVEL HAS ONE READER (two-step sign-in, plan `auth-mfa-biometric-2026-12-08` § 3.2 and § 8).
 *
 * "Is this session strong enough" is a shared fact: the sign-in doors, the Profile row and — from PR 2 and PR 3 — the
 * admin gate and the supplier money actions all depend on it. Two readers would drift (one counting a Face ID sign-in,
 * one not), so ONLY `lib/auth/assurance.ts` may ask Supabase for the level (`getAuthenticatorAssuranceLevel`) or read
 * the JWT's `aal` / `amr` (`currentAuthenticationMethods`, `.aal`, `.amr`, `['aal']`). Everyone else imports it.
 *
 * It also holds the reader's own rules: a factor list that could not be read is `failed` (never "no factor"), a
 * failed read is never strong, a passkey sign-in counts (owner Q4), and someone who turned the code on owes it after a
 * first step while everyone else goes straight on. And because `assurance.ts` reads the server's cookies, a
 * `'use client'` file may import its TYPES only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { stripComments } from '@/lib/strip-comments';
import {
  afterFirstStep,
  assuranceFrom,
  isStrongSession,
  owesSecondStep,
  secondStepFrom,
} from '@/lib/auth/assurance';

const WEB = join(__dirname, '..', '..');
const READER = 'lib/auth/assurance.ts';
const ROOTS = ['app', 'lib', 'components'];

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.next') continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) sourceFiles(p, out);
    else if (/\.(ts|tsx|mjs)$/.test(name) && !/\.test\.tsx?$/.test(name) && !name.endsWith('.d.ts')) out.push(p);
  }
  return out;
}

/** The ways a file can read the level. */
const READS_THE_LEVEL = [
  /\bgetAuthenticatorAssuranceLevel\b/,
  /\bcurrentAuthenticationMethods\b/,
  /\.\s*(aal|amr)\b(?!\w)/,
  /\[\s*['"`](aal|amr)['"`]\s*\]/,
  /->>?\s*'(aal|amr)'/,
];

function filesReadingTheLevel(files: { path: string; src: string }[]): string[] {
  return files.filter((f) => f.path !== READER && READS_THE_LEVEL.some((re) => re.test(stripComments(f.src)))).map((f) => f.path);
}

const ALL = ROOTS.flatMap((r) => sourceFiles(join(WEB, r))).map((p) => ({
  path: relative(WEB, p).split('\\').join('/'),
  src: readFileSync(p, 'utf8'),
}));

test('only lib/auth/assurance.ts reads the session level (aal / amr)', () => {
  assert.deepEqual(filesReadingTheLevel(ALL), [], 'import readAssurance / isStrongSession from lib/auth/assurance.ts instead');
  // The reader itself does read it — the walk is looking at the right thing.
  const reader = ALL.find((f) => f.path === READER);
  assert.ok(reader && /getAuthenticatorAssuranceLevel/.test(reader.src), 'the reader exists and asks Supabase');
});

test('the walk catches a second reader (sabotage)', () => {
  const planted = [
    { path: 'app/x/page.tsx', src: 'const l = await s.auth.mfa.getAuthenticatorAssuranceLevel();' },
    { path: 'lib/y.ts', src: "if (claims.aal === 'aal2') ok();" },
    { path: 'lib/z.ts', src: "const m = jwt['amr'];" },
    { path: 'lib/ok.ts', src: "// claims.aal in a comment is prose\nconst total = 1;" },
  ];
  assert.deepEqual(filesReadingTheLevel(planted), ['app/x/page.tsx', 'lib/y.ts', 'lib/z.ts']);
});

test("a 'use client' file imports only the reader's types", () => {
  const offenders = ALL.filter((f) => /^\s*['"]use client['"]/.test(f.src))
    .filter((f) => /import\s+(?!type\b)[^;]*from\s+['"]@\/lib\/auth\/assurance['"]/.test(stripComments(f.src)))
    .map((f) => f.path);
  assert.deepEqual(offenders, []);
});

test('a failed factor read is failed — never "no factor", never strong', () => {
  const a = assuranceFrom({ currentLevel: 'aal1', amr: [{ method: 'password' }], factors: null });
  assert.equal(a.factors, 'failed');
  assert.equal(a.signedIn, true);
  assert.deepEqual(a.totp, []);
  assert.equal(isStrongSession(a), false);
});

test('the level, the reachable level and the factors', () => {
  const none = assuranceFrom({ currentLevel: 'aal1', amr: [{ method: 'password' }], factors: [] });
  assert.deepEqual([none.level, none.next, owesSecondStep(none)], ['aal1', 'aal1', false]);

  const factor = { id: 'f1', factor_type: 'totp', status: 'verified', friendly_name: 'Setnayan · a@b.c', created_at: '2026-12-08T01:00:00Z' };
  const unverified = { id: 'f0', factor_type: 'totp', status: 'unverified' };
  const owing = assuranceFrom({ currentLevel: 'aal1', amr: [{ method: 'password' }], factors: [factor, unverified] });
  assert.deepEqual([owing.level, owing.next, owesSecondStep(owing)], ['aal1', 'aal2', true]);
  assert.deepEqual(owing.totp.map((f) => f.id), ['f1'], 'an unverified factor is not listed');

  const strong = assuranceFrom({ currentLevel: 'aal2', amr: [{ method: 'totp' }], factors: [factor] });
  assert.equal(isStrongSession(strong), true);
  assert.equal(owesSecondStep(strong), false);

  const signedOut = assuranceFrom({ currentLevel: null, amr: [], factors: [] });
  assert.equal(signedOut.signedIn, false);
  assert.equal(owesSecondStep(signedOut), false);
});

test('a Face ID (passkey) sign-in counts as the second step (owner Q4)', () => {
  const viaPasskey = assuranceFrom({ currentLevel: 'aal1', amr: [{ method: 'passkey' }], factors: [] });
  assert.equal(viaPasskey.viaPasskey, true);
  assert.equal(isStrongSession(viaPasskey), true);
});

test('the code step reads the first authenticator and draws backup codes only when some are left', () => {
  const a = assuranceFrom({
    currentLevel: 'aal1',
    amr: [],
    factors: [{ id: 'f1', factor_type: 'totp', status: 'verified', created_at: '2026-12-08T01:00:00Z' }],
  });
  assert.deepEqual(secondStepFrom(a, { state: 'some', total: 10, remaining: 9 }), { factorId: 'f1', backupCodes: true });
  assert.deepEqual(secondStepFrom(a, { state: 'some', total: 10, remaining: 0 }), { factorId: 'f1', backupCodes: false });
  assert.deepEqual(secondStepFrom(a, { state: 'none' }), { factorId: 'f1', backupCodes: false });
  assert.deepEqual(secondStepFrom(a, { state: 'failed' }), { factorId: 'f1', backupCodes: false });
  const failed = assuranceFrom({ currentLevel: 'aal1', amr: [], factors: null });
  assert.equal(secondStepFrom(failed, { state: 'none' }).factorId, null, 'a failed read has no factor to check — the step says so');
});

function stubLevel(data: unknown, error: unknown = null): SupabaseClient {
  return { auth: { mfa: { getAuthenticatorAssuranceLevel: async () => ({ data, error }) } } } as unknown as SupabaseClient;
}

test('after a first step: the code for someone who turned it on, straight on for everyone else', async () => {
  const off = stubLevel({ currentLevel: 'aal1', nextLevel: 'aal1', currentAuthenticationMethods: [{ method: 'password' }] });
  assert.equal(await afterFirstStep(off, '/vendor-dashboard'), '/vendor-dashboard');

  const on = stubLevel({ currentLevel: 'aal1', nextLevel: 'aal2', currentAuthenticationMethods: [{ method: 'oauth' }] });
  assert.equal(await afterFirstStep(on, '/vendor-dashboard'), '/login/code?next=%2Fvendor-dashboard');

  const already = stubLevel({ currentLevel: 'aal2', nextLevel: 'aal2', currentAuthenticationMethods: [{ method: 'totp' }] });
  assert.equal(await afterFirstStep(already, '/x'), '/x');

  // A read that failed is not a pass: the code page reads again and decides.
  const broken = stubLevel(null, { message: 'boom' });
  assert.equal(await afterFirstStep(broken, '/x'), '/login/code?next=%2Fx');
});
