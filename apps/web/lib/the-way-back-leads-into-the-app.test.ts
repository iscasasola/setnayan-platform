/**
 * GUARD — Connect pressed in the phone app is finished in the phone app. Google and Instagram open in the phone's own
 * browser, where the app's sign-in is not; the answer is handed on with nothing read or spent, and the app asks who is
 * here (`cameBackAs`) before the code is used.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { appUrlToPath } from './app-url-path';
import { loginErrorFromParam, SIGNED_OUT_ON_THE_WAY } from './human-auth-error';
import { memoriesNotice } from './memories-notice';
import { appReturnLink, backToTheApp, stateFrom } from './oauth-app-return';
import { hostWayBackWords } from './oauth-way-back-words';
import { stripComments } from './strip-comments';

const IPHONE_APP = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 SetnayanApp SetnayanSignIn/1';
const ANDROID_APP = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 SetnayanApp';
const DESKTOP_APP = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15 SetnayanApp/desktop';
const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const STATE = 'ab'.repeat(24);
const CODE = '4/0AbCd-_"><script>';

const req = (ua: string, path = '/', cookies: Record<string, string> = {}) => ({
  headers: { get: (n: string) => (n.toLowerCase() === 'user-agent' ? ua : null) },
  cookies: { get: (n: string) => (n in cookies ? { value: cookies[n]! } : undefined) },
  nextUrl: new URL(path, 'https://www.setnayan.com'),
});
const answer = (at: string, state: string) => `${at}?${new URLSearchParams({ state, code: CODE, scope: 'x', authuser: '1' })}`;

const CALLBACKS = ['/api/oauth/drive/callback', '/api/oauth/photo-delivery/callback', '/api/vendor/instagram/callback', '/api/oauth/youtube/callback', '/api/tiktok/auth/callback'];

for (const at of CALLBACKS) {
  // The phone's browser is signed out, or somebody else is signed in there: the page is the same, as nobody is asked.
  for (const [who, cookies] of [['signed out', {}], ['somebody else', { 'sb-x-auth-token': 'theirs' }]] as const) {
    test(`${at} · started in the app, back in the browser ${who}: handed to the app, whole, and only there`, async () => {
      for (const app of [IPHONE_APP, ANDROID_APP]) {
        const state = stateFrom(req(app), STATE);
        const back = req(SAFARI, answer(at, state), cookies);
        const inApp = appUrlToPath(appReturnLink(back));
        assert.ok(inApp, 'the app would ignore this link');
        const u = new URL(inApp, 'https://www.setnayan.com');
        assert.equal(u.pathname, at);
        assert.deepEqual([...u.searchParams], [['code', CODE], ['state', state]]);
        assert.equal(backToTheApp(req(app, inApp)), null, 'the app carries on, where the person is asked');

        const page = backToTheApp(back)!;
        assert.equal(page.headers.get('cache-control'), 'no-store');
        assert.equal(page.headers.get('referrer-policy'), 'no-referrer');
        const html = await page.text();
        assert.ok(html.indexOf('history.replaceState(null') > 0 && html.indexOf('history.replaceState(null') < html.indexOf('<body>'));
        assert.ok(!html.includes('"><script>'), 'the address is written escaped');
        assert.equal(html.match(/<a /g)?.length, 1);
      }
    });
  }
}

test('a start in a browser or the desktop app is not marked and never leaves for the phone app', () => {
  for (const ua of [SAFARI, DESKTOP_APP]) {
    assert.equal(stateFrom(req(ua), STATE), STATE);
    assert.equal(backToTheApp(req(ua, answer(CALLBACKS[0]!, STATE))), null);
  }
});

test('Cancel on Google leads back to the app too', () => {
  const link = appReturnLink(req(SAFARI, `/api/oauth/drive/callback?error=access_denied&state=${stateFrom(req(IPHONE_APP), STATE)}`));
  assert.match(appUrlToPath(link)!, /^\/api\/oauth\/drive\/callback\?state=\w+-app&error=access_denied$/);
});

test('each start marks its state, and each answer is handed on before anything is read or spent', () => {
  const src = (f: string) => stripComments(readFileSync(join(import.meta.dirname, '../app', f), 'utf8'));
  for (const [f, n] of [['api/oauth/drive/start/route.ts', 2], ['api/oauth/photo-delivery/start/route.ts', 1], ['api/vendor/instagram/connect/route.ts', 1], ['api/oauth/youtube/start/route.ts', 1], ['api/oauth/youtube/pool/start/route.ts', 1], ['api/tiktok/auth/start/route.ts', 1]] as const) {
    assert.equal(src(f).split('const state = stateFrom(req, ').length - 1, n, f);
  }
  for (const at of CALLBACKS) {
    const get = src(`${at.slice(1)}/route.ts`).split('export async function GET')[1]!;
    const handed = get.indexOf('if (toApp) return toApp;');
    assert.ok(handed > 0 && handed < get.indexOf('searchParams') && handed < get.indexOf('createAdminClient('), at);
  }
});

test('signed out in a browser: the sign-in card says why, and the page after it says the same', () => {
  const back = stripComments(readFileSync(join(import.meta.dirname, 'oauth-way-back.server.ts'), 'utf8'));
  assert.match(back, /loginRedirectPath\(target\.pathname \+ target\.search \+ target\.hash\)/);
  assert.match(loginErrorFromParam(SIGNED_OUT_ON_THE_WAY)!, /^You’re signed out here, so nothing is connected yet\./);
  for (const reason of ['signed_out', 'someone_else', 'not_a_host']) {
    assert.equal(memoriesNotice({ drive_error: reason })!.text, hostWayBackWords(reason, 'Google Drive'));
  }
});
