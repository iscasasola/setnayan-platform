/**
 * 🔁 A SESSION SIGNED OUT ON ANOTHER DEVICE NEVER LOOPS (review 3 of #8896 › B1, F1, F3).
 *
 * a session ended from elsewhere ("Sign out other devices", a password reset, an admin) is gone at the auth server, but the
 * laptop's access token still verifies LOCALLY (`getClaims`, ES256) for up to an hour. Before this fix the gate read
 * the auth server's "session_not_found" as "could not check" → owed → `/login/code` → no user → `/login` → gated →
 * "too many redirects", for everyone, flag or no flag.
 *
 * These run the REAL `updateSession` + `sessionFirst` with a real ES256-signed token in a real `@supabase/ssr` cookie;
 * only the network is a stand-in (the auth server's JWKS and `/user`). A browser is modelled by following redirects.
 */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const WEB = join(__dirname, '..', '..');
const SUPABASE = 'https://abcdefgh.supabase.co';
const COOKIE = 'sb-abcdefgh-auth-token';
const SUB = '11111111-2222-3333-4444-555555555555';
const SID = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';

/** What the stand-in auth server answers on GET /auth/v1/user. */
let userAnswer: () => Response = () => new Response('{}', { status: 500 });
let calls: string[] = [];
let jwks: unknown;
/** When false the stand-in JWKS answers 503 (a cold or failing key fetch). */
let jwksUp = true;
let token = '';
let anonToken = '';
const realFetch = globalThis.fetch;
const env = { ...process.env };

const b64url = (b: ArrayBuffer | Uint8Array | string) =>
  Buffer.from(typeof b === 'string' ? b : b instanceof Uint8Array ? b : new Uint8Array(b))
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

before(async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = SUPABASE;
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key-for-a-test-0123456789';
  process.env.GUEST_SESSION_SECRET = 'test-secret-0123456789abcdef-0123456789';
  process.env.TWO_STEP_SIGN_IN_ENABLED = 'true'; // the gate is OFF unless this is on (review 4 › B3; tested below)
  const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  // A second key that is NOT in the cached key set, so verifying the anonymous token always fetches the keys again
  // (and, with the key server down, fails): the unchecked path, for real.
  const pair2 = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  jwks = { keys: [{ ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid: 'k1', alg: 'ES256', use: 'sig' }] };
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: 'ES256', kid: 'k1', typ: 'JWT' }));
  const body = b64url(
    JSON.stringify({
      sub: SUB,
      session_id: SID,
      role: 'authenticated',
      aud: 'authenticated',
      aal: 'aal1',
      amr: [{ method: 'password', timestamp: now }],
      iat: now,
      exp: now + 3600,
    }),
  );
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, pair.privateKey, new TextEncoder().encode(`${head}.${body}`));
  token = `${head}.${body}.${b64url(sig)}`;
  const head2 = b64url(JSON.stringify({ alg: 'ES256', kid: 'k2', typ: 'JWT' }));
  const body2 = b64url(
    JSON.stringify({
      sub: '99999999-2222-3333-4444-555555555555',
      session_id: 'bbbbbbbb-bbbb-cccc-dddd-eeeeeeeeeeee',
      role: 'authenticated',
      aud: 'authenticated',
      aal: 'aal1',
      amr: [{ method: 'anonymous', timestamp: now }],
      is_anonymous: true,
      iat: now,
      exp: now + 3600,
    }),
  );
  const sig2 = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, pair2.privateKey, new TextEncoder().encode(`${head2}.${body2}`));
  anonToken = `${head2}.${body2}.${b64url(sig2)}`;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    calls.push(url);
    if (url.endsWith('/.well-known/jwks.json'))
      return jwksUp ? new Response(JSON.stringify(jwks), { status: 200 }) : new Response('{}', { status: 503 });
    if (url.endsWith('/auth/v1/user')) return userAnswer();
    return new Response('{}', { status: 404 });
  }) as typeof fetch;
});
after(() => {
  globalThis.fetch = realFetch;
  process.env = env;
});

function sessionCookie(access = token): string {
  const now = Math.floor(Date.now() / 1000);
  const session = {
    access_token: access,
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: now + 3600,
    refresh_token: 'refresh-for-a-test',
    user: { id: SUB, aud: 'authenticated', role: 'authenticated' },
  };
  return `${COOKIE}=base64-${b64url(JSON.stringify(session))}`;
}

/** A browser: follow the middleware's redirects (and, for a page, what the page itself answers) up to 5 hops. */
async function browse(start: string, init: { method?: string; headers?: Record<string, string>; access?: string } = {}) {
  const { NextRequest, NextResponse } = await import('next/server');
  const { sessionFirst } = await import('@/lib/supabase/middleware');
  let url = `https://www.setnayan.com${start}`;
  const hops: string[] = [];
  const users: Array<string | null> = [];
  let last: Response | null = null;
  for (let i = 0; i < 5; i++) {
    const req = new NextRequest(url, { method: init.method ?? 'GET', headers: { cookie: sessionCookie(init.access), ...init.headers } });
    last = await sessionFirst(req, async (r, session) => {
      users.push(session.user?.id ?? null);
      return NextResponse.next({ request: r });
    });
    const to = last.headers.get('location');
    if (!to || last.status < 300 || last.status >= 400) break;
    hops.push(new URL(to).pathname + new URL(to).search);
    url = new URL(to, url).href;
  }
  return { hops, users, last: last! };
}

test('B1 · signed out on another device (session_not_found): signed out, no redirect at all, public or private', async () => {
  userAnswer = () =>
    new Response(JSON.stringify({ code: 'session_not_found', msg: 'Session from session_id claim in JWT does not exist' }), {
      status: 403,
      headers: { 'x-supabase-api-version': '2024-01-01' },
    });
  for (const path of ['/', '/dashboard', '/u/x/dashboard', '/explore']) {
    calls = [];
    const r = await browse(path);
    assert.deepEqual(r.hops, [], `${path}: the gate redirected a signed-out session: ${r.hops.join(' → ')}`);
    assert.deepEqual(r.users, [null], `${path}: a session the auth server says is gone must reach the page signed out`);
    assert.ok(calls.some((u) => u.endsWith('/auth/v1/user')), 'the factor list was asked for');
  }
});

test('B1 · the same for a deleted or banned account', async () => {
  for (const code of ['user_not_found', 'user_banned']) {
    userAnswer = () => new Response(JSON.stringify({ code, msg: code }), { status: code === 'user_banned' ? 403 : 404, headers: { 'x-supabase-api-version': '2024-01-01' } });
    const r = await browse('/dashboard');
    assert.deepEqual(r.hops, [], code);
  }
});

test('B1 · the auth server could not answer (500, busy): a public page renders; a private one is sent ONCE and stops', async () => {
  for (const answer of [
    () => new Response('{}', { status: 500 }),
    () => new Response(JSON.stringify({ code: 'over_request_rate_limit' }), { status: 429, headers: { 'x-supabase-api-version': '2024-01-01' } }),
  ]) {
    userAnswer = answer;
    const pub = await browse('/');
    assert.deepEqual(pub.hops, [], 'a public page is not held when the check could not run');
    const priv = await browse('/dashboard');
    assert.deepEqual(priv.hops, ['/login/code?check=1&next=%2Fdashboard'], 'one hop to the code step, marked check=1');
    assert.equal(priv.last.status, 200, 'the code step is open: the browser stops there');
  }
});

test('B1 · /login and the code step are open: neither can send a session back to the other', async () => {
  const { isOpenToAnOwedSession } = await import('./two-step-gate');
  assert.ok(isOpenToAnOwedSession('/login'));
  assert.ok(isOpenToAnOwedSession('/login/code'));
  // The code page with no user after a check that could not run draws a door, it does not redirect.
  const page = readFileSync(join(WEB, 'app/login/code/page.tsx'), 'utf8');
  assert.match(
    page,
    /if \(!user \|\| user\.is_anonymous \|\| !assurance\.signedIn\) \{[\s\S]{0,300}if \(unsure\) return <CodeStepCard mode="signed-out"[\s\S]{0,120}\/>;\s*redirect\(signInHref\);/,
    'the !user branch must render "Couldn\'t check" + Sign in when check=1, and redirect only otherwise',
  );
});

test('F1 · a server action from a session that owes its code: 401 on a gated path; signed-out on an open one', async () => {
  // A verified aal1 session with a verified authenticator: owed.
  userAnswer = () =>
    new Response(JSON.stringify({ id: SUB, aud: 'authenticated', factors: [{ id: 'f1', factor_type: 'totp', status: 'verified' }] }), { status: 200 });
  const action = { method: 'POST', headers: { 'next-action': 'a1b2c3', 'content-type': 'text/plain' } };
  const gated = await browse('/dashboard', action);
  assert.equal(gated.last.status, 401, 'an action is answered 401, never a redirect a fetch cannot use');
  assert.deepEqual(gated.users, [], 'the action never reached the routing');
  // On an open path (the help form, sign-in) the action runs, but as a signed-out visitor: its id can name ANY action.
  for (const path of ['/help', '/login', '/auth/anything']) {
    const open = await browse(path, action);
    assert.equal(open.last.status, 200, path);
    assert.deepEqual(open.users, [null], `${path}: an owed session's action must run signed out`);
    const forwarded = open.last.headers.get('x-middleware-request-cookie') ?? '';
    assert.ok(!forwarded.includes(COOKIE), `${path}: the session cookie was forwarded to the action`);
  }
  // A plain page on an open path is untouched (the code step itself, sign-in).
  const page = await browse('/login/code');
  assert.deepEqual(page.hops, []);
});

test('F2 · the private list holds the signed-in tools and the two-segment places', async () => {
  const { isPrivatePath } = await import('./two-step-gate');
  for (const p of ['/samahan', '/samahan/x', '/budget', '/guest-list', '/seat-plan', '/panood/control', '/panood/program/x', '/papic/seat/tok', '/u/x/panood/control']) {
    assert.ok(isPrivatePath(p), p);
  }
  for (const p of ['/panood', '/papic', '/explore', '/maria-and-jose']) assert.ok(!isPrivatePath(p), p);
});

test('F3 · a request with no session cookie costs nothing: no network call, no Set-Cookie (cached hub and shop stay cacheable)', async () => {
  const { NextRequest, NextResponse } = await import('next/server');
  const { sessionFirst } = await import('@/lib/supabase/middleware');
  for (const path of ['/maria-and-jose/cached/v1.7.a.-.-.-', '/v/setnaprod/cached', '/maria-and-jose', '/dashboard']) {
    calls = [];
    const out = await sessionFirst(new NextRequest(`https://www.setnayan.com${path}`), async (r) => NextResponse.next({ request: r }));
    assert.deepEqual(calls, [], `${path}: a cookieless request reached the network`);
    assert.equal(out.headers.get('set-cookie'), null, `${path}: a cookieless request got a Set-Cookie (a cached copy would be refused)`);
    assert.equal(out.status, 200, `${path}: a cookieless request was redirected`);
  }
});

test('B2 · an anonymous guest (Papic / Panood) is never held, even when the token could not be checked (JWKS 503)', async () => {
  jwksUp = false;
  try {
    const action = { method: 'POST', headers: { 'next-action': 'a1b2c3', 'content-type': 'text/plain' }, access: anonToken };
    calls = [];
    const shot = await browse('/papic', action);
    assert.ok(calls.some((u) => u.endsWith('/.well-known/jwks.json')), 'the key fetch really failed (the unchecked path ran)');
    assert.equal(shot.last.status, 200, "a guest's photo action was refused");
    for (const path of ['/papic/seat/tok', '/maria/seat/claim']) {
      const r = await browse(path, { access: anonToken });
      assert.deepEqual(r.hops, [], `${path}: a guest was sent to the code step`);
    }
  } finally {
    jwksUp = true;
  }
});

test('B3 · flag OFF: the gate does nothing (an account with an authenticator, at aal1): no redirect, no cookie, no auth read', async () => {
  process.env.TWO_STEP_SIGN_IN_ENABLED = '';
  try {
    userAnswer = () =>
      new Response(JSON.stringify({ id: SUB, aud: 'authenticated', factors: [{ id: 'f1', factor_type: 'totp', status: 'verified' }] }), { status: 200 });
    for (const [path, init] of [
      ['/dashboard', {}],
      ['/', {}],
      ['/dashboard', { method: 'POST', headers: { 'next-action': 'a1b2c3', 'content-type': 'text/plain' } }],
    ] as const) {
      calls = [];
      const r = await browse(path, init);
      assert.deepEqual(r.hops, [], `${path}: held with the flag off`);
      assert.equal(r.last.status, 200, path);
      assert.deepEqual(r.users, [SUB], `${path}: the session reached the page as itself`);
      assert.equal(r.last.headers.get('set-cookie'), null, `${path}: a cookie was set with the flag off`);
      assert.deepEqual(calls.filter((u) => u.endsWith('/auth/v1/user')), [], `${path}: the gate asked the auth server with the flag off`);
    }
  } finally {
    process.env.TWO_STEP_SIGN_IN_ENABLED = 'true';
  }
});

test('F2 (review 4) · articles/write, signup/you and the host-only event pages are private; a file name opens nothing private', async () => {
  const { isPrivatePath, isOpenToAnOwedSession } = await import('./two-step-gate');
  for (const p of ['/articles/write', '/signup/you', '/maria-and-jose/everyone', '/maria-and-jose/print', '/u/x/maria/everyone']) {
    assert.ok(isPrivatePath(p), p);
  }
  for (const p of ['/articles', '/articles/a-story', '/signup', '/everyone', '/print', '/maria-and-jose']) assert.ok(!isPrivatePath(p), p);
  assert.ok(!isOpenToAnOwedSession('/dashboard/x.json'), 'a file name under a private path rendered its layouts');
  assert.ok(isOpenToAnOwedSession('/robots.txt') && isOpenToAnOwedSession('/sw.js') && isOpenToAnOwedSession('/sitemap-help.xml'));
});
