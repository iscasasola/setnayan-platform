/**
 * THE APPLE SHEET'S SESSION REACHES THE LANDING AS SERVER COOKIES (fix, 9 Dec 2026).
 *
 * In the phone app the Apple session was only ever script-written cookies, and the page after the callback's 307
 * rendered signed out (lib/native-session-cookies.ts). The callback now re-writes it through the server client.
 * This file holds that with the REAL @supabase/ssr server client (no stub of the library), a stubbed network:
 *   1. the session in the request's cookies comes back out of `setAll` as `sb-<ref>-auth-token` cookies;
 *   2. no session → nothing written, false;
 *   3. Supabase refuses the token → nothing written, false (the landing goes on as before);
 *   4. the callback calls it on the `?native=1` branch, before the redirect is built.
 *
 * SABOTAGES (each run, each red, restored):
 *   · native-session-cookies.ts: return before `setSession`          → test 1 RED
 *   · route.ts: drop the `writeSessionAsServerCookies` call          → test 4 RED
 *
 * Run: `npx tsx lib/native-session-cookies.test.ts` from apps/web.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createServerClient } from '@supabase/ssr';
import { stripComments } from '@/lib/strip-comments';
import { writeSessionAsServerCookies, type SessionRewriter } from './native-session-cookies';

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
      setAll: (list) => list.forEach(({ name, value }) => written.push({ name, value })),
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
