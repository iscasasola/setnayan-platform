/**
 * a-screen-reads-itself-once.test.ts — opening Event settings reads its rows once, also for a host who holds a guest pass.
 *
 * A cookie on a server action's answer makes Next draw the whole page again into that answer. Event settings re-reads
 * its rows after every fresh draw of the page (`renderKey`), so a cookie set on EVERY write is an endless read.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NextRequest } from 'next/server';
import { SignJWT } from 'jose';
import { HUB_BUST_COOKIE, HUB_BUST_EXEMPT_PATHS, isSignedInScreen } from './hub-view-key';
import { stripComments } from './strip-comments';
import { forgetHubStampsForTest, hubViewRewritePath } from './hub-view-route';

const MW = stripComments(readFileSync(join(__dirname, '..', 'middleware.ts'), 'utf8'));

/** The middleware's own condition, run as it is written. */
function movesTheCopy(method: string, pathname: string, cookies: string[]): boolean {
  const from = MW.indexOf("  if (\n    request.method !== 'GET' &&");
  const to = MW.indexOf(') {', from);
  assert.ok(from > 0 && to > from, 'premise: the cache-bust condition is found');
  const condition = MW.slice(MW.indexOf('(', from) + 1, to);
  const run = new Function(
    'request', 'HUB_BUST_EXEMPT_PATHS', 'isSignedInScreen', 'GUEST_SESSION_COOKIE_NAME', 'GUEST_PASS_BOOK_COOKIE_NAME',
    `return (${condition});`,
  );
  const request = { method, nextUrl: { pathname }, cookies: { has: (n: string) => cookies.includes(n) } };
  return run(request, HUB_BUST_EXEMPT_PATHS, isSignedInScreen, 'pass', 'book');
}

test('a write from a signed-in screen sets no cookie, whoever holds a pass', () => {
  for (const path of ['/dashboard', '/dashboard/abc', '/dashboard/abc/guests', '/vendor-dashboard/clients/x', '/admin/work', '/u/ana/dashboard/abc']) {
    assert.equal(movesTheCopy('POST', path, ['pass', 'book']), false, path);
  }
});

test('a guest’s own write still gives them a fresh copy, and so does the sign-out', () => {
  for (const path of ['/maria-juan', '/maria-juan/invite/reply', '/papic/me/x', '/auth/sign-out', '/api/upload', '/dashboard-party', '/u/ana']) {
    assert.equal(movesTheCopy('POST', path, ['pass']), true, path);
  }
  assert.equal(movesTheCopy('POST', '/maria-juan', []), false, 'nobody’s pass, nobody’s copy');
  assert.equal(movesTheCopy('GET', '/maria-juan', ['pass']), false, 'reading is not writing');
  assert.equal(movesTheCopy('POST', '/api/hub/seen', ['pass']), false, 'looking is not writing');
});

test('a host who holds a guest pass reads their own change: signed in, and signed out after it', async () => {
  const secret = 'lab-guest-session-not-a-secret-0123456789abcdef';
  const env = { ...process.env };
  process.env.GUEST_SESSION_SECRET = secret;
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:9';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'lab-service-role-not-a-secret-0123456789abcdef';
  delete process.env.HUB_CACHE_DISABLED;
  delete process.env.NEXT_PUBLIC_U_NESTING_CUTOVER;
  const EV = '22222222-0001-4000-8000-000000000001';
  let rev = 9;
  const fetcher = (async (u: string | URL | Request) =>
    String(u).includes('/rest/v1/events?')
      ? new Response(JSON.stringify([{ event_date: null, venue_latitude: null, venue_longitude: null }]), { status: 200 })
      : new Response(JSON.stringify([{ event_id: EV, rev }]), { status: 200 })) as typeof fetch;
  const pass = await new SignJWT({ guest_id: '33330001-0001-4000-8000-000000000001', event_id: EV, qr_token: 'qr1' })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('1h')
    .sign(new TextEncoder().encode(secret));
  const open = (cookie: string) => hubViewRewritePath(new NextRequest('http://localhost/lab-party', { headers: { cookie } }), fetcher);
  const mine = `setnayan_guest_session=${pass}`;
  try {
    forgetHubStampsForTest();
    const before = await open(mine);
    assert.ok(before, 'premise: signed out with the pass, the page comes from a copy');
    assert.equal(await open(`${mine}; sb-lab-auth-token=x`), null, 'signed in: drawn live, never from a copy');
    assert.equal(await open(`${mine}; sb-lab-auth-token.0=x; sb-lab-auth-token.1=y`), null, 'signed in, the session in two parts');
    // The host changes the event in /dashboard (no cookie moves), then signs out with the pass still there.
    rev = 10;
    assert.equal(movesTheCopy('POST', '/dashboard/abc', ['pass']), false);
    const signedOut = await open(`${mine}; ${HUB_BUST_COOKIE}=abc123`);
    assert.ok(signedOut && signedOut !== before, 'the sign-out is a write with the pass: another copy, at once');
    // Another phone with a pass and no write of its own: the event's own number names another copy.
    forgetHubStampsForTest();
    const elsewhere = await open(mine);
    assert.ok(elsewhere && elsewhere !== before, 'a change of the event is another copy for every guest, as before');
  } finally {
    process.env = env;
    forgetHubStampsForTest();
  }
});
