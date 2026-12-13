/**
 * apple-sheet-passes-the-two-step-gate.test.ts — the owner's iPhone, 13 Dec 2026: with two-step sign-in on, "Continue
 * with Apple" went to an error and back to /login, while Google worked.
 *
 * The phone app's Apple sheet makes its session in the web view, then asks the server for the one-time landing marker
 * (and to write that session as real server cookies). That ask was a SERVER ACTION, and the two-step gate answers a
 * server action from a session that still owes its code with a 401 on any page not open to it (and runs it signed
 * out on one that is). So the marker was never minted. Held here:
 *  · the ask is a POST to a route under /auth (open to an owed session) and is NOT a server action;
 *  · the route refuses anything not from this site (the protection a server action had from Next);
 *  · no server action mints the marker any more.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { isSameSiteRequest, NATIVE_SESSION_ROUTE } from './native-oauth-plan';
import { isOpenToAnOwedSession } from './auth/two-step-gate';

const SELF = 'https://www.setnayan.com';

test('the route is under /auth, which the two-step gate leaves open to a session that owes its code', () => {
  assert.equal(NATIVE_SESSION_ROUTE, '/auth/native-session');
  assert.ok(isOpenToAnOwedSession(NATIVE_SESSION_ROUTE));
  assert.ok(existsSync(join(process.cwd(), 'app/auth/native-session/route.ts')));
});

test('same site only: Origin must be this site; Sec-Fetch-Site, when sent, must be same-origin', () => {
  assert.equal(isSameSiteRequest({ origin: SELF, fetchSite: 'same-origin', self: SELF }), true);
  assert.equal(isSameSiteRequest({ origin: SELF, fetchSite: null, self: SELF }), true, 'an older web view sends no Sec-Fetch-Site');
  assert.equal(isSameSiteRequest({ origin: 'https://evil.example', fetchSite: 'cross-site', self: SELF }), false);
  assert.equal(isSameSiteRequest({ origin: SELF, fetchSite: 'cross-site', self: SELF }), false);
  assert.equal(isSameSiteRequest({ origin: null, fetchSite: null, self: SELF }), false, 'no Origin, no marker');
  assert.equal(isSameSiteRequest({ origin: 'https://setnayan.com', fetchSite: 'same-site', self: SELF }), false, 'the apex is another origin');
  assert.equal(isSameSiteRequest({ origin: SELF, fetchSite: 'same-origin', self: ['http://internal:3000', SELF] }), true, 'the Host the browser used counts');
});

test('the sheet asks the route with fetch, never a server action; no server action mints the marker', () => {
  const sheet = stripComments(readFileSync(join(process.cwd(), 'lib/native-oauth.ts'), 'utf8'));
  assert.match(sheet, /fetch\(NATIVE_SESSION_ROUTE,/);
  assert.doesNotMatch(sheet, /native-marker-action|issueNativeLandingMarker/);
  assert.equal(existsSync(join(process.cwd(), 'app/auth/native-marker-action.ts')), false, 'the old server action is gone');
  const route = stripComments(readFileSync(join(process.cwd(), 'app/auth/native-session/route.ts'), 'utf8'));
  assert.doesNotMatch(route, /'use server'/);
  assert.match(route, /export async function POST\(/);
  assert.match(route, /status: 403/);
});
