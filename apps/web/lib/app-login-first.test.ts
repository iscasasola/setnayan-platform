/**
 * lib/app-login-first.test.ts — the apps open on sign-in for anyone signed out (owner 2 Dec 2026, Q10), and nothing
 * else moves: the website, a signed-in person, every other page, a tap inside the app, a business door app and the
 * sign-in card's ✕ (Discover at `DISCOVER_FROM_SIGN_IN_HREF`) all go on exactly as before.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  APP_SIGNED_OUT_FIRST_SCREEN,
  DISCOVER_FROM_SIGN_IN_HREF,
  appLoginFirstRedirect,
  type AppLoginFirstRequest,
} from './app-login-first';

const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 SetnayanApp SetnayanSignIn/1 SetnayanIAP/3 SetnayanPush/1';
const ANDROID_UA =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 SetnayanApp SetnayanSignIn/1';
const DESKTOP_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15 SetnayanApp/desktop';
const SAFARI_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

function req(href: string, over: Partial<AppLoginFirstRequest> = {}): AppLoginFirstRequest {
  const url = new URL(href, 'https://setnayan.com');
  return {
    method: 'GET',
    pathname: url.pathname,
    searchParams: url.searchParams,
    userAgent: IPHONE_UA,
    clientType: null,
    signedIn: false,
    door: false,
    headers: new Headers(),
    ...over,
  };
}

test('a signed-out app opening "/" starts on /login — iPhone, Android and desktop, by user agent or by cookie', () => {
  assert.equal(APP_SIGNED_OUT_FIRST_SCREEN, '/login');
  for (const ua of [IPHONE_UA, ANDROID_UA, DESKTOP_UA]) assert.equal(appLoginFirstRedirect(req('/', { userAgent: ua })), '/login', ua);
  // The client-type cookie alone (an older shell whose user agent carries no token).
  for (const ct of ['capacitor', 'tauri']) assert.equal(appLoginFirstRedirect(req('/', { userAgent: SAFARI_UA, clientType: ct })), '/login', ct);
  assert.equal(appLoginFirstRedirect(req('/', { method: 'HEAD' })), '/login', 'HEAD answers as GET does');
  // A query a link may carry (utm words) does not open Discover — only the ✕'s own mark does.
  assert.equal(appLoginFirstRedirect(req('/?utm_source=fb')), '/login');
});

test('the website is unchanged', () => {
  assert.equal(appLoginFirstRedirect(req('/', { userAgent: SAFARI_UA })), null);
  assert.equal(appLoginFirstRedirect(req('/', { userAgent: null })), null);
  assert.equal(appLoginFirstRedirect(req('/', { userAgent: SAFARI_UA, clientType: 'web' })), null);
});

test('a signed-in app user is unchanged (they already land on My Home)', () => {
  for (const ua of [IPHONE_UA, ANDROID_UA, DESKTOP_UA]) assert.equal(appLoginFirstRedirect(req('/', { userAgent: ua, signedIn: true })), null);
});

test('every other page stays reachable in the app', () => {
  for (const p of ['/login', '/signup', '/features', '/for-suppliers', '/pricing', '/explore', '/download', '/marco-marga', '/dashboard', '/help']) {
    assert.equal(appLoginFirstRedirect(req(p)), null, p);
  }
});

test('the sign-in card ✕ (Discover) is never sent back to /login — no loop', () => {
  const x = new URL(DISCOVER_FROM_SIGN_IN_HREF, 'https://setnayan.com');
  assert.equal(x.pathname, '/', 'the ✕ opens Discover, the page at "/"');
  for (const ua of [IPHONE_UA, ANDROID_UA, DESKTOP_UA]) assert.equal(appLoginFirstRedirect(req(DISCOVER_FROM_SIGN_IN_HREF, { userAgent: ua })), null);
});

test('a tap inside the app (an RSC fetch, a prefetch, an action) still opens Discover', () => {
  const moves: Array<Record<string, string>> = [{ 'sec-fetch-dest': 'empty' }, { purpose: 'prefetch' }, { 'sec-purpose': 'prefetch' }];
  for (const h of moves) {
    assert.equal(appLoginFirstRedirect(req('/', { headers: new Headers(h) })), null, JSON.stringify(h));
  }
  assert.equal(appLoginFirstRedirect(req('/', { method: 'POST' })), null, 'a Server Action');
  // A page open says so (or says nothing): still sent to sign-in.
  assert.equal(appLoginFirstRedirect(req('/', { headers: new Headers({ 'sec-fetch-dest': 'document', 'sec-fetch-mode': 'navigate' }) })), '/login');
});

test('a business door app keeps its own front page', () => {
  assert.equal(appLoginFirstRedirect(req('/', { door: true })), null);
});
