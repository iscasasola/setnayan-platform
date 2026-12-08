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

test('THE OPEN LIST: sign-in and the code step, /auth/*, help and the health probe (change this test on purpose)', () => {
  // `/login` joined in review 3 (B1): a session signed out elsewhere must never bounce between it and the code step.
  assert.deepEqual([...OPEN_TO_AN_OWED_SESSION], ['/login/code', '/login', '/auth', '/help', '/api/health']);
});

test('open paths: the code step, sign-out and the other /auth routes, help, files', () => {
  for (const p of [
    '/login/code',
    '/login',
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
    '/loginx',
    '/logins',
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
function sessionCookie(sub: string, sid: string, extra: Record<string, unknown> = {}) {
  const token = `${b64url('{"alg":"ES256"}')}.${b64url(JSON.stringify({ sub, session_id: sid, aal: 'aal1', ...extra }))}.sig`;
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
  assert.deepEqual(sessionNamedByCookies([whole]), { sub: SUB, sessionId: SID, anonymous: false });
  const v = whole.value;
  const chunks = [
    { name: 'sb-abcdefgh-auth-token.1', value: v.slice(40) },
    { name: 'sb-abcdefgh-auth-token.0', value: v.slice(0, 40) },
  ];
  assert.deepEqual(sessionNamedByCookies(chunks), { sub: SUB, sessionId: SID, anonymous: false });
  assert.equal(sessionNamedByCookies([{ name: 'sb-abcdefgh-auth-token', value: 'base64-!!!' }]), null);
  assert.equal(sessionNamedByCookies([]), null);
  assert.deepEqual(sessionNamedByCookies([sessionCookie(SUB, SID, { is_anonymous: true })]), { sub: SUB, sessionId: SID, anonymous: true });
});

test('B2 (review 4) · an anonymous guest is never owed, even unchecked; an account is, as before', async () => {
  const base = { secret: SECRET, nowS: NOW, sealCookie: undefined };
  assert.deepEqual(await verdictWhenUnchecked({ ...base, cookies: [sessionCookie(SUB, SID, { is_anonymous: true })] }), {
    owed: false,
    unsure: false,
    seal: null,
  });
  // Only the literal true counts: a string or a missing flag is an account.
  assert.equal((await verdictWhenUnchecked({ ...base, cookies: [sessionCookie(SUB, SID, { is_anonymous: 'true' })] })).owed, true);
  assert.equal((await verdictWhenUnchecked({ ...base, cookies: [sessionCookie(SUB, SID)] })).owed, true);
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

test('the session check runs on the VERIFIED claims, and fails closed when nothing was verified', () => {
  const session = stripComments(readFileSync(join(WEB, 'lib', 'supabase', 'middleware.ts'), 'utf8'));
  assert.match(session, /twoStepVerdict\(\{\s*claims: data\?\.claims,/, 'the verdict reads the claims getClaims() verified');
  // Open paths skip the check, except a server action posted there (its id can name any action: review 3 › F1).
  // …and only when two-step sign-in is ON: off, the gate does nothing at all (review 4 › B3).
  assert.match(session, /const gated = twoStepSignInOn\(\) && \(!isOpenToAnOwedSession\(request\.nextUrl\.pathname\) \|\| action\);/);
  // A timeout AND a getClaims() error with a live cookie both go the fail-closed way, on private paths and actions.
  assert.match(session, /const holdUnchecked = gated && \(isPrivatePath\(request\.nextUrl\.pathname\) \|\| action\);/);
  // The auth server saying the session is gone is SIGNED OUT, never "unsure" (review 3 › B1).
  assert.match(session, /user: twoStep\.signedOut \? null : authedUser/);
  // One rule decides what is held, for the fast and the slow failure alike.
  assert.match(session, /else if \(holdsTheRequest\(session\.twoStep, request\)\)/);
  assert.match(session, /: claimsError\s*\? await unchecked\(\)/, 'a getClaims() error must not read as "nobody signed in"');
  assert.match(session, /if \(!outcome\.ok\) \{[\s\S]{0,900}const twoStep = await unchecked\(\);/, 'a timeout must not read as "clear"');

  const gate = stripComments(readFileSync(join(WEB, 'lib', 'auth', 'two-step-gate.ts'), 'utf8'));
  assert.doesNotMatch(gate, /getSession\(/, 'the gate never reads the unverified cookie session for its verdict');
});

test('NO REWRITE OR REDIRECT RUNS BEFORE THE GATE: the middleware checks the session first, then routes', () => {
  const mw = stripComments(readFileSync(join(WEB, 'middleware.ts'), 'utf8'));
  const entry = mw.indexOf('export async function middleware(request: NextRequest) {');
  const gate = mw.indexOf('const response = await sessionFirst(request, middlewareCore);', entry);
  assert.ok(entry > 0 && gate > entry, 'middleware() no longer hands routing to sessionFirst');
  const before = mw.slice(entry, gate);
  assert.doesNotMatch(before, /NextResponse\.|return\b/, 'something answers the request before the gate');
  // The only thing before it touches the request's cookies, never answers.
  const activate = mw.slice(mw.indexOf('async function activatePassForEvent('), mw.indexOf('export async function middleware('));
  assert.doesNotMatch(activate, /NextResponse\.(rewrite|redirect|next|json)|new NextResponse/);
  // Routing (every rewrite and redirect) lives in middlewareCore, which is reached ONLY through sessionFirst, and
  // never runs a session check of its own.
  const core = mw.slice(mw.indexOf('async function middlewareCore('));
  assert.doesNotMatch(core, /updateSession\(/, 'middlewareCore asks for the session itself again');
  assert.equal((mw.match(/middlewareCore\b/g) ?? []).length, 2, 'middlewareCore is defined once and passed once');
  // And the rewrites the review named are in it (so they are behind the gate).
  for (const branch of ['userNestingRewritePath(pathname)', 'shopSubPageRewrite(', 'bareNestingRewrite(pathname, reservedWord)']) {
    assert.ok(core.includes(branch), `${branch} is no longer behind the gate`);
  }
});

test('BEHAVIOUR: /u/x/dashboard at aal1 + an authenticator goes to the code step, and the route never runs', async () => {
  const { NextRequest, NextResponse } = await import('next/server');
  const { sessionFirst } = await import('@/lib/supabase/middleware');
  const owedSession = async () => ({
    response: NextResponse.next(),
    user: { id: SUB },
    twoStep: { owed: true, unsure: false },
  });
  let routed = 0;
  // The route stands for middlewareCore's `/u/` branch: it would rewrite straight to the dashboard.
  const route = async (req: InstanceType<typeof NextRequest>) => {
    routed++;
    const to = req.nextUrl.clone();
    to.pathname = '/dashboard';
    return NextResponse.rewrite(to);
  };
  const page = await sessionFirst(new NextRequest('https://www.setnayan.com/u/x/dashboard'), route, owedSession);
  assert.equal(page.status, 307);
  assert.equal(page.headers.get('location'), 'https://www.setnayan.com/login/code?next=%2Fu%2Fx%2Fdashboard');
  const api = await sessionFirst(new NextRequest('https://www.setnayan.com/u/x/api/events', { method: 'POST' }), route, owedSession);
  assert.equal(api.status, 401, 'an API path behind a rewrite answers 401');
  const write = await sessionFirst(new NextRequest('https://www.setnayan.com/u/x/dashboard', { method: 'POST' }), route, owedSession);
  assert.equal(write.status, 303, 'a write is sent to the code step as a GET');
  assert.equal(routed, 0, 'a request that owes its code reached the routing');

  // Not owed → routed as before, and the session check's cookies ride on whatever routing answered.
  const fresh = NextResponse.next();
  fresh.cookies.set('sb-abcdefgh-auth-token', 'refreshed');
  const clear = async () => ({ response: fresh, user: { id: SUB }, twoStep: { owed: false, unsure: false } });
  const routedPage = await sessionFirst(new NextRequest('https://www.setnayan.com/u/x/dashboard'), route, clear);
  assert.equal(routed, 1);
  assert.equal(routedPage.cookies.get('sb-abcdefgh-auth-token')?.value, 'refreshed', 'a refreshed token was dropped by a rewrite');
});

test('PRIVATE PATHS (held when the check could not run): a segment anywhere, so a rewrite source counts', async () => {
  const { isPrivatePath } = await import('./two-step-gate');
  for (const p of ['/dashboard', '/u/x/dashboard', '/u/x/vendor-dashboard/settings', '/admin', '/u/x/admin', '/api/events', '/u/x/api/y', '/pay/S89P-1', '/reset-password', '/onboarding']) {
    assert.ok(isPrivatePath(p), p);
  }
  for (const p of ['/', '/maria-and-jose', '/v/setnaprod', '/for-suppliers', '/help', '/login', '/u/maria']) {
    assert.ok(!isPrivatePath(p), `${p} is public: it renders signed-out when the check could not run`);
  }
});

test('THE KEY IS DERIVED (HKDF, own label): a seal made with the raw secret is refused', async () => {
  const { SEAL_KEY_LABEL } = await import('./two-step-gate');
  assert.equal(SEAL_KEY_LABEL, 'setnayan/two-step-seal/v1');
  const seal = await makeSeal(SECRET, SUB, SID, NOW);
  const [exp] = seal.split('.');
  // HMAC under the RAW secret over the same text: what the seal would be without the derived key.
  const enc = new TextEncoder();
  const raw = await crypto.subtle.importKey('raw', enc.encode(SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', raw, enc.encode(`two-step-v1|none|${SUB}|${SID}|${exp}`)));
  const rawMac = Buffer.from(sig.slice(0, 16)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  assert.equal(await sealHolds(`${exp}.${rawMac}`, SECRET, SUB, SID, NOW), false, 'the raw secret signs seals');
  assert.equal(await sealHolds(seal, SECRET, SUB, SID, NOW), true);
});

test('/login/code never forwards on its own after a check that could not run (no redirect loop)', () => {
  const page = stripComments(readFileSync(join(WEB, 'app', 'login', 'code', 'page.tsx'), 'utf8'));
  assert.match(page, /const unsure = params\.check === '1';/);
  assert.match(page, /if \(!unsure\) redirect\(next\);/);
});

test('ENROLMENT WAITS FOR THE DATABASE: the switch is off by default, and the copy promises only what is true', async () => {
  const { twoStepSignInOn } = await import('./two-step-flag');
  const { TWO_STEP_WORDS } = await import('./two-step-words');
  assert.equal(twoStepSignInOn(undefined), false, 'unset is off');
  assert.equal(twoStepSignInOn(''), false);
  assert.equal(twoStepSignInOn('false'), false);
  assert.equal(twoStepSignInOn('true'), true);
  const profile = stripComments(readFileSync(join(WEB, 'app', 'dashboard', '(account)', 'profile', 'page.tsx'), 'utf8'));
  assert.match(profile, /const showTwoStep = twoStepSignInOn\(\) \|\| twoStepFactors\.length > 0;/, 'the row is offered only when on, or to remove one');
  assert.match(profile, /\{showTwoStep \? \(\s*<TwoStepRow/);
  assert.match(profile, /isAnon \|\| !showTwoStep \? null : await readAssurance\(\)/, 'flag off: the level is not read');
  const signIn = readFileSync(join(WEB, 'app/login/actions.ts'), 'utf8');
  assert.match(signIn, /const secondStep = twoStepSignInOn\(\) \? owesCode\(await assuranceOf\(supabase\)\) : false;/, 'flag off: sign-in makes no extra auth-server read');
  const code = stripComments(readFileSync(join(WEB, 'app', 'login', 'code', 'page.tsx'), 'utf8'));
  assert.match(code, /if \(params\.setup === '1' && noAuthenticator && !twoStepSignInOn\(\)\) redirect\(next\);/);
  for (const words of Object.values(TWO_STEP_WORDS)) {
    assert.doesNotMatch(String(words), /whole account|everywhere|every device|can't get in/i, `${words} promises more than the database keeps`);
  }
});
