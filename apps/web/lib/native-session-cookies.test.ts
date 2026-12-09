/**
 * THE APPLE SHEET'S SESSION REACHES THE LANDING AS SERVER COOKIES (fix, 9 Dec 2026).
 *
 * In the phone app the Apple session was only ever script-written cookies, and the page after the callback's 307
 * rendered signed out (lib/native-session-cookies.ts). The callback now re-writes it through the server client.
 * This file holds that with the REAL @supabase/ssr server client (no stub of the library), a stubbed network:
 *   1. the session in the request's cookies comes back out of `setAll` as `sb-<ref>-auth-token` cookies;
 *   2. no session → nothing written, false;
 *   3. Supabase refuses the token → nothing written, false (the landing goes on as before);
 *   4. the callback calls it on the `?native=1` branch, before the redirect is built;
 *   5. (the owner's own attempt, 9 Dec: after a sign-out NO server request saw the session) the page hands the two
 *      tokens to the marker action, which writes them as server cookies even when the request carries NONE;
 *   6. a bad shape or a refused token adopts nothing;
 *   7. the page sends the session and the action adopts it.
 *
 * SABOTAGES (each run, each red, restored):
 *   · native-session-cookies.ts: return before `setSession`          → test 1 RED
 *   · route.ts: drop the `writeSessionAsServerCookies` call          → test 4 RED
 *   · native-session-cookies.ts: adopt returns before `setSession`  → test 5 RED
 *   · native-oauth.ts: stop sending `session` to the action         → test 7 RED
 *
 * Run: `npx tsx lib/native-session-cookies.test.ts` from apps/web.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createServerClient } from '@supabase/ssr';
import { stripComments } from '@/lib/strip-comments';
import { adoptSessionAsServerCookies, writeSessionAsServerCookies, type SessionRewriter } from './native-session-cookies';

const URL_ = 'https://abcdefghijkl.supabase.co';
const KEY = 'sb-abcdefghijkl-auth-token';

const b64url = (s: string) => Buffer.from(s).toString('base64url');
const now = Math.floor(Date.now() / 1000);
const accessToken = [
  b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' })),
  b64url(JSON.stringify({ sub: 'u-1', exp: now + 3600, iat: now, role: 'authenticated', aud: 'authenticated' })),
  'sig',
].join('.');
const user = { id: 'u-1', aud: 'authenticated', role: 'authenticated', app_metadata: { provider: 'apple' }, user_metadata: {} };
const session = {
  access_token: accessToken,
  refresh_token: 'r-1',
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: now + 3600,
  user,
};

/** The cookie the BROWSER client writes after `signInWithIdToken` (one chunk is enough here). */
const browserCookie = { name: KEY, value: `base64-${b64url(JSON.stringify(session))}` };

function serverClient(cookies: { name: string; value: string }[], userStatus: number) {
  const written: { name: string; value: string }[] = [];
  const client = createServerClient(URL_, 'anon-key', {
    global: {
      fetch: (async (input: RequestInfo | URL) => {
        const u = String(input);
        if (u.endsWith('/auth/v1/user')) {
          return new Response(JSON.stringify(userStatus === 200 ? user : { message: 'invalid JWT', code: 'bad_jwt' }), {
            status: userStatus,
            headers: { 'content-type': 'application/json' },
          });
        }
        return new Response('{}', { status: 404, headers: { 'content-type': 'application/json' } });
      }) as typeof fetch,
    },
    cookies: {
      getAll: () => cookies,
      setAll: (list: { name: string; value: string }[]) => list.forEach(({ name, value }) => written.push({ name, value })),
    },
  });
  return { auth: client.auth as unknown as SessionRewriter, written };
}

const settle = () => new Promise((r) => setTimeout(r, 20));

test('1 · the request session comes back out as server-set sb-…-auth-token cookies', async () => {
  const { auth, written } = serverClient([browserCookie], 200);
  assert.equal(await writeSessionAsServerCookies(auth), true);
  await settle();
  const session_ = written.filter((c) => c.name.startsWith(KEY) && c.value);
  assert.ok(session_.length > 0, `expected ${KEY} cookies on the response, got ${JSON.stringify(written.map((c) => c.name))}`);
  const joined = session_.map((c) => c.value).join('');
  const decoded = JSON.parse(Buffer.from(joined.replace(/^base64-/, ''), 'base64url').toString('utf8'));
  assert.equal(decoded.access_token, accessToken);
  assert.equal(decoded.refresh_token, 'r-1');
});

test('2 · no session in the request → nothing written, false', async () => {
  const { auth, written } = serverClient([], 200);
  assert.equal(await writeSessionAsServerCookies(auth), false);
  await settle();
  assert.deepEqual(written.filter((c) => c.value), []);
});

test('3 · Supabase refuses the token → nothing set, false, no throw', async () => {
  const { auth, written } = serverClient([browserCookie], 401);
  assert.equal(await writeSessionAsServerCookies(auth), false);
  await settle();
  assert.deepEqual(written.filter((c) => c.name.startsWith(KEY) && c.value), []);
});

test('4 · the callback re-writes the session on the ?native=1 branch, before the redirect', () => {
  const src = stripComments(readFileSync(join(process.cwd(), 'app/auth/callback/route.ts'), 'utf8'));
  const call = src.indexOf('if (nativeSession) await writeSessionAsServerCookies(supabase.auth)');
  assert.ok(call > 0, 'the native branch must call writeSessionAsServerCookies(supabase.auth)');
  assert.ok(call > src.indexOf('freshNativeSession(supabase)'), 'only after the fresh native session is confirmed');
  assert.ok(call < src.lastIndexOf('NextResponse.redirect(new URL(landing'), 'before the landing redirect is built');
});

test('5 · the page\'s tokens become server cookies even when the request carries none', async () => {
  const { auth, written } = serverClient([], 200);
  const adopted = await adoptSessionAsServerCookies(auth, { access_token: accessToken, refresh_token: 'r-1' });
  assert.equal(adopted?.id, 'u-1');
  await settle();
  const joined = written.filter((c) => c.name.startsWith(KEY) && c.value).map((c) => c.value).join('');
  assert.ok(joined, `expected ${KEY} cookies, got ${JSON.stringify(written.map((c) => c.name))}`);
  const decoded = JSON.parse(Buffer.from(joined.replace(/^base64-/, ''), 'base64url').toString('utf8'));
  assert.equal(decoded.access_token, accessToken);
  assert.equal(decoded.refresh_token, 'r-1');
});

test('6 · a bad shape or a refused token adopts nothing and writes no session', async () => {
  for (const input of [undefined, null, 'x', { access_token: accessToken }, { access_token: 1, refresh_token: 'r' }, { access_token: 'a'.repeat(9000), refresh_token: 'r' }]) {
    const { auth, written } = serverClient([], 200);
    assert.equal(await adoptSessionAsServerCookies(auth, input), null);
    await settle();
    assert.deepEqual(written.filter((c) => c.value), []);
  }
  const { auth, written } = serverClient([], 401);
  assert.equal(await adoptSessionAsServerCookies(auth, { access_token: accessToken, refresh_token: 'r-1' }), null);
  await settle();
  assert.deepEqual(written.filter((c) => c.name.startsWith(KEY) && c.value), []);
});

test('7 · the Apple sheet sends its session to the marker action, and the action adopts it', () => {
  const sheet = stripComments(readFileSync(join(process.cwd(), 'lib/native-oauth.ts'), 'utf8'));
  assert.match(sheet, /const \{ data: signedIn, error \} = await supabase\.auth\.signInWithIdToken\(/);
  assert.match(sheet, /issueNativeLandingMarker\(\{ appleAuthorizationCode, session \}\)/);
  const action = stripComments(readFileSync(join(process.cwd(), 'app/auth/native-marker-action.ts'), 'utf8'));
  const adopt = action.indexOf('adoptSessionAsServerCookies((await createClient()).auth, input.session)');
  assert.ok(adopt > 0, 'the marker action must adopt input.session');
  assert.ok(adopt < action.indexOf('jar.set(NATIVE_LANDING_COOKIE'), 'before the marker is minted');
});
