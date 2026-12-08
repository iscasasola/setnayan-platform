/**
 * two-step-gate.test.ts — a sign-in that owes its code opens nothing but the code step (review of #8896).
 *
 * Holds, by running the gate (not by reading it):
 *   · THE OPEN LIST, word for word: the code step, `/auth/*` (sign-out included), help, the health probe, files.
 *     Anything added to it is a door around the code, so adding one means changing this test on purpose.
 *   · aal1 + a verified authenticator → owed → the middleware redirects to `/login/code?next=…`.
 *   · aal2, a passkey sign-in, a guest's anonymous session, nobody signed in → nothing owed.
 *   · FAILS CLOSED: the factor list cannot be read, or belongs to someone else → owed; the session check timed out →
 *     owed unless a seal for that same account and session is held.
 *   · THE SEAL cannot be forged, moved to another account or session, or kept past 10 minutes, and while it holds the
 *     auth server is not asked (the middleware's no-round-trip rule).
 * And, from source, that the middleware actually calls it on the verified claims and redirects on its answer.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { routes } from '@/lib/routes';
import {
  OPEN_TO_AN_OWED_SESSION,
  TWO_STEP_SEAL_TTL_S,
  codeStepAddress,
  isOpenToAnOwedSession,
  makeSeal,
  twoStepSealSecret,
  sealHolds,
  sessionNamedByCookies,
  twoStepVerdict,
  verdictWhenUnchecked,
  type FactorsRead,
} from './two-step-gate';

const WEB = join(__dirname, '..', '..');
const SECRET = 'test-secret-0123456789abcdef-0123456789';
const NOW = 1_765_000_000;
const SUB = '11111111-2222-3333-4444-555555555555';
const SID = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';

const TOTP_ON = [{ id: 'f1', factor_type: 'totp', status: 'verified' }];
const TOTP_HALF = [{ id: 'f1', factor_type: 'totp', status: 'unverified' }];

function claims(extra: Record<string, unknown> = {}) {
  return { sub: SUB, session_id: SID, aal: 'aal1', amr: [{ method: 'password', timestamp: NOW }], ...extra };
}

/** A factor reader that records whether the auth server was asked. */
function reader(answer: FactorsRead) {
  const calls = { n: 0 };
  return { calls, read: async () => (calls.n++, answer) };
}

async function verdict(c: Record<string, unknown> | null, read: () => Promise<FactorsRead>, sealCookie?: string) {
  return twoStepVerdict({ claims: c, sealCookie, secret: SECRET, nowS: NOW, readFactors: read });
}

test('THE OPEN LIST: only the code step, /auth/*, help and the health probe (change this test on purpose)', () => {
  assert.deepEqual([...OPEN_TO_AN_OWED_SESSION], ['/login/code', '/auth', '/help', '/api/health']);
});

test('open paths: the code step, sign-out and the other /auth routes, help, files', () => {
  for (const p of [
    '/login/code',
    '/auth/sign-out',
    '/auth/callback',
    '/auth/confirm',
    '/auth/door/native',
    '/help',
    '/help/topics/account',
    '/api/health',
    '/robots.txt',
    '/sitemap.xml',
    '/sitemap-help.xml',
    '/manifest.webmanifest',
    '/sw.js',
    '/_next/webpack-hmr',
  ]) {
    assert.ok(isOpenToAnOwedSession(p), `${p} should stay open to a session owing its code`);
  }
});

test('gated paths: every page and API a signed-in person uses, and look-alikes of the open ones', () => {
  for (const p of [
    '/',
    '/dashboard',
    '/dashboard/profile',
    '/dashboard/S89E-0000000000/budget',
    '/vendor-dashboard',
    '/admin',
    '/reset-password',
    '/login',
    '/login/codex',
    '/authx',
    '/helpdesk',
    '/api/events',
    '/api/export.json',
    '/onboarding',
    '/pay/S89P-0000000000',
  ]) {
    assert.ok(!isOpenToAnOwedSession(p), `${p} must be held for a session owing its code`);
  }
});

test('aal1 + a verified authenticator → owed (a sure answer, not a failed read)', async () => {
  const r = reader({ userId: SUB, factors: TOTP_ON });
  assert.deepEqual(await verdict(claims(), r.read), { owed: true, unsure: false, seal: null });
  assert.equal(r.calls.n, 1);
});

test('owed → the middleware sends it to /login/code?next=… (kept), and marks a check that could not run', () => {
  assert.equal(codeStepAddress('/dashboard/profile?tab=security', false), routes.loginCode('/dashboard/profile?tab=security'));
  assert.equal(codeStepAddress('/dashboard', false), '/login/code?next=%2Fdashboard');
  assert.equal(codeStepAddress('/dashboard', true), '/login/code?check=1&next=%2Fdashboard');
  assert.equal(codeStepAddress('/', false), '/login/code');
});

test('nothing owed: aal2, a passkey sign-in, a guest, nobody, and the auth server is not asked', async () => {
  for (const c of [
    claims({ aal: 'aal2', amr: [{ method: 'totp', timestamp: NOW }] }),
    claims({ amr: [{ method: 'passkey', timestamp: NOW }] }),
    claims({ is_anonymous: true }),
    null,
    { aal: 'aal1' },
  ]) {
    const r = reader({ userId: SUB, factors: TOTP_ON });
    const v = await verdict(c, r.read);
    assert.equal(v.owed, false, JSON.stringify(c));
    assert.equal(r.calls.n, 0, 'answered from the verified token alone');
  }
});

test('no authenticator (or only a half-set-up one) → nothing owed, and a seal is handed back', async () => {
  for (const factors of [[], TOTP_HALF, [{ factor_type: 'phone', status: 'unverified' }]]) {
    const v = await verdict(claims(), reader({ userId: SUB, factors }).read);
    assert.equal(v.owed, false);
    assert.match(v.seal ?? '', /^\d+\.[A-Za-z0-9_-]{22}$/);
  }
});

test('FAILS CLOSED: an unreadable factor list, or one that is not this account’s → owed, unsure', async () => {
  assert.deepEqual(await verdict(claims(), reader(null).read), { owed: true, unsure: true, seal: null });
  assert.deepEqual(await verdict(claims(), reader({ userId: 'someone-else', factors: [] }).read), {
    owed: true,
    unsure: true,
    seal: null,
  });
});

test('THE SEAL: while it holds, the auth server is not asked; it never outlives 10 minutes', async () => {
  const seal = await makeSeal(SECRET, SUB, SID, NOW);
  const r = reader({ userId: SUB, factors: TOTP_ON });
  assert.equal((await verdict(claims(), r.read, seal)).owed, false);
  assert.equal(r.calls.n, 0, 'a held seal costs no round trip');

  assert.equal(await sealHolds(seal, SECRET, SUB, SID, NOW + TWO_STEP_SEAL_TTL_S - 1), true);
  assert.equal(await sealHolds(seal, SECRET, SUB, SID, NOW + TWO_STEP_SEAL_TTL_S), false, 'expired');
});

test('THE SEAL cannot be forged, stretched, or moved to another account or session', async () => {
  const seal = await makeSeal(SECRET, SUB, SID, NOW);
  const [exp, mac] = seal.split('.');
  const flipped = (mac![0] === 'A' ? 'B' : 'A') + mac!.slice(1);
  assert.equal(await sealHolds(`${exp}.${flipped}`, SECRET, SUB, SID, NOW), false, 'a changed mac');
  assert.equal(await sealHolds(`${Number(exp) + 60}.${mac}`, SECRET, SUB, SID, NOW), false, 'a stretched expiry');
  assert.equal(await sealHolds(seal, 'another-secret-0123456789-0123456789', SUB, SID, NOW), false, 'another secret');
  assert.equal(await sealHolds(seal, SECRET, '99999999-2222-3333-4444-555555555555', SID, NOW), false, 'another account');
  assert.equal(await sealHolds(seal, SECRET, SUB, 'another-session', NOW), false, 'another session');
  assert.equal(await sealHolds(seal, undefined, SUB, SID, NOW), false, 'no secret, no seal');
  for (const junk of ['', 'none', '1.2', `${NOW + 600}.${'a'.repeat(22)}`, `${NOW + 9999}.${mac}`]) {
    assert.equal(await sealHolds(junk, SECRET, SUB, SID, NOW), false, junk);
  }
  // Another session's seal does not clear this one: the auth server is asked, and the authenticator is found.
  const other = await makeSeal(SECRET, SUB, 'another-session', NOW);
  const r = reader({ userId: SUB, factors: TOTP_ON });
  assert.equal((await verdict(claims(), r.read, other)).owed, true);
  assert.equal(r.calls.n, 1);
});

function b64url(s: string): string {
  return Buffer.from(s).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function sessionCookie(sub: string, sid: string) {
  const token = `${b64url('{"alg":"ES256"}')}.${b64url(JSON.stringify({ sub, session_id: sid, aal: 'aal1' }))}.sig`;
  return { name: 'sb-abcdefgh-auth-token', value: `base64-${b64url(JSON.stringify({ access_token: token }))}` };
}

test('THE KEY: only the server env GUEST_SESSION_SECRET, never a fallback, never a weak value', () => {
  assert.equal(twoStepSealSecret({}), undefined, 'missing → no key (every check asks the auth server)');
  assert.equal(twoStepSealSecret({ GUEST_SESSION_SECRET: '' }), undefined);
  assert.equal(twoStepSealSecret({ GUEST_SESSION_SECRET: ' '.repeat(40) }), undefined, 'whitespace is no key');
  assert.equal(twoStepSealSecret({ GUEST_SESSION_SECRET: 'x'.repeat(31) }), undefined, 'too short to be a secret');
  assert.equal(twoStepSealSecret({ SUPABASE_SERVICE_ROLE_KEY: 'y'.repeat(64) }), undefined, 'no other secret stands in');
  assert.equal(twoStepSealSecret({ GUEST_SESSION_SECRET: 'z'.repeat(64) }), 'z'.repeat(64));
  const gate = stripComments(readFileSync(join(WEB, 'lib', 'auth', 'two-step-gate.ts'), 'utf8'));
  assert.equal((gate.match(/process\.env/g) ?? []).length, 1, 'the key is read in ONE place');
});

test('a session cookie names its account and session (chunked or whole), and garbage names nobody', () => {
  const whole = sessionCookie(SUB, SID);
  assert.deepEqual(sessionNamedByCookies([whole]), { sub: SUB, sessionId: SID });
  const v = whole.value;
  const chunks = [
    { name: 'sb-abcdefgh-auth-token.1', value: v.slice(40) },
    { name: 'sb-abcdefgh-auth-token.0', value: v.slice(0, 40) },
  ];
  assert.deepEqual(sessionNamedByCookies(chunks), { sub: SUB, sessionId: SID });
  assert.equal(sessionNamedByCookies([{ name: 'sb-abcdefgh-auth-token', value: 'base64-!!!' }]), null);
  assert.equal(sessionNamedByCookies([]), null);
});

test('FAILS CLOSED when the session check timed out: a live session is owed unless its own seal is held', async () => {
  const live = sessionCookie(SUB, SID);
  const base = { secret: SECRET, nowS: NOW };
  assert.equal((await verdictWhenUnchecked({ ...base, cookies: [], sealCookie: undefined })).owed, false, 'nobody signed in');
  assert.equal((await verdictWhenUnchecked({ ...base, cookies: [{ name: live.name, value: '' }], sealCookie: undefined })).owed, false, 'an emptied cookie is signed out');
  assert.deepEqual(await verdictWhenUnchecked({ ...base, cookies: [live], sealCookie: undefined }), { owed: true, unsure: true, seal: null });
  const own = await makeSeal(SECRET, SUB, SID, NOW);
  assert.equal((await verdictWhenUnchecked({ ...base, cookies: [live], sealCookie: own })).owed, false);
  const someoneElses = await makeSeal(SECRET, '99999999-2222-3333-4444-555555555555', SID, NOW);
  assert.equal((await verdictWhenUnchecked({ ...base, cookies: [live], sealCookie: someoneElses })).owed, true, 'another account’s seal');
  assert.equal(
    (await verdictWhenUnchecked({ ...base, cookies: [{ name: live.name, value: 'garbage' }], sealCookie: own })).owed,
    true,
    'an unreadable session cookie',
  );
});

test('the middleware runs the gate on the VERIFIED claims, fails closed on a timeout, and redirects when owed', () => {
  const session = stripComments(readFileSync(join(WEB, 'lib', 'supabase', 'middleware.ts'), 'utf8'));
  assert.match(session, /twoStepVerdict\(\{\s*claims: data\?\.claims,/, 'the verdict reads the claims getClaims() verified');
  assert.match(session, /verdictWhenUnchecked\(/, 'the timed-out path still asks the gate (fail closed)');
  assert.match(session, /const gated = !isOpenToAnOwedSession\(request\.nextUrl\.pathname\)/);

  const mw = stripComments(readFileSync(join(WEB, 'middleware.ts'), 'utf8'));
  assert.match(mw, /const \{ response, user, twoStep \} = await updateSession\(request\);/);
  assert.match(mw, /if \(twoStep\.owed\) \{[\s\S]{0,400}codeStepAddress\(requestPathOf\(request\.nextUrl\), twoStep\.unsure\)/);

  const gate = stripComments(readFileSync(join(WEB, 'lib', 'auth', 'two-step-gate.ts'), 'utf8'));
  assert.doesNotMatch(gate, /getSession\(/, 'the gate never reads the unverified cookie session for its verdict');
});

test('/login/code never forwards on its own after a check that could not run (no redirect loop)', () => {
  const page = stripComments(readFileSync(join(WEB, 'app', 'login', 'code', 'page.tsx'), 'utf8'));
  assert.match(page, /const unsure = params\.check === '1';/);
  assert.match(page, /if \(!unsure\) redirect\(next\);/);
});
