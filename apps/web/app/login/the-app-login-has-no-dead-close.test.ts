/**
 * the-app-login-has-no-dead-close.test.ts — the sign-in card's ✕ never points
 * at a door the app bounces straight back to /login.
 *
 * ── WHAT SHIPPED (Apple check 2026-10-19, row #3 — guideline 2.1) ────────────
 * The phone and desktop apps open ON /login. Its ✕ (and Escape, and the
 * backdrop) went to "/", and middleware's brochure bounce sent "/" back to
 * /login inside the app — so the first button on the first screen App Review
 * sees did nothing. The fix then was to draw no ✕ in the app.
 *
 * ── WHAT CHANGED (owner 2026-11-02, "let everything go live") ───────────────
 * DECISION_LOG "EVERY PAGE HELD BACK FROM THE APP FOR APPLE GOES LIVE IN THE
 * APP TOO": the bounce is gone and the apps open "/" (Discover) like the
 * website. So the ✕ is a real way out in the app as well, and the card draws it
 * there too — one target, "/", everywhere.
 *
 * ── WHAT CHANGED AGAIN (owner 2026-12-02, Q10 of "MY HOME SIMPLER") ────────
 * The apps open on sign-in for anyone signed out: middleware sends a signed-out
 * PAGE OPEN of "/" in the app to /login (lib/app-login-first.ts). A ✕ to a bare
 * "/" would be dead again, so the ✕ opens Discover at DISCOVER_FROM_SIGN_IN_HREF
 * — the same page, carrying the one mark that rule never sends back.
 *
 * ── WHAT THIS GUARDS — A PROPERTY ───────────────────────────────────────────
 *   1. The ✕ target is read from the page (not retyped) and RUN through the
 *      login-first rule exactly as the app sends it (iPhone, Android, desktop;
 *      signed out; a full page open): it is never sent back to /login. Nor does
 *      the store shell's paid-feature gate refuse it.
 *   2. The ✕ still opens Discover ("/"), a page that exists — and middleware
 *      really runs the rule (so the target is tested against what ships).
 *   3. `null` (kept for any card with nowhere to go) still draws no ✕ and makes
 *      Escape and the backdrop do nothing.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { isStoreShellWebOnlyPath } from '@/lib/store-shell';
import { APP_SIGNED_OUT_FIRST_SCREEN, DISCOVER_FROM_SIGN_IN_HREF, appLoginFirstRedirect } from '@/lib/app-login-first';

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const src = (rel: string) => readFileSync(join(WEB, rel), 'utf8');

/** How each app opens a page, signed out (apps/mobile/capacitor.config.ts · src-tauri/tauri.conf.json). */
const APPS: Array<[string, string, string | null]> = [
  ['iPhone', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 SetnayanApp SetnayanSignIn/1 SetnayanIAP/3 SetnayanPush/1', 'capacitor'],
  ['Android', 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 SetnayanApp SetnayanSignIn/1', null],
  ['desktop', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15 SetnayanApp/desktop', 'tauri'],
];

function openInApp(href: string, ua: string, clientType: string | null): string | null {
  const url = new URL(href, 'https://setnayan.com');
  return appLoginFirstRedirect({
    method: 'GET',
    pathname: url.pathname,
    searchParams: url.searchParams,
    userAgent: ua,
    clientType,
    signedIn: false,
    door: false,
    headers: new Headers(),
  });
}

test('the /login ✕ goes to Discover, and the app never sends it back to /login', () => {
  // The ✕ target, read from the page: string literals and the shared Discover constant.
  const page = stripComments(src('app/login/page.tsx'));
  const props = page.match(/dismissHref=\{([^}]*)\}|dismissHref="([^"]*)"/);
  assert.ok(props, '/login no longer passes dismissHref — re-point this guard');
  const expr = props![1] ?? `'${props![2]}'`;
  const targets = [...expr.matchAll(/'([^']*)'/g)].map((x) => x[1]!);
  if (/\bDISCOVER_FROM_SIGN_IN_HREF\b/.test(expr)) {
    assert.match(page, /import \{[^}]*\bDISCOVER_FROM_SIGN_IN_HREF\b[^}]*\} from '@\/lib\/app-login-first'/);
    targets.push(DISCOVER_FROM_SIGN_IN_HREF);
  }
  assert.ok(targets.length > 0, `cannot read a target from dismissHref={${expr}}`);

  for (const t of targets) {
    assert.notEqual(new URL(t, 'https://setnayan.com').pathname, '/login', 'the ✕ lands back on /login');
    assert.equal(isStoreShellWebOnlyPath(t), false, `the ✕ goes to ${t}, which the iPhone app refuses (store-shell gate)`);
    assert.equal(isStoreShellWebOnlyPath(t, true), false, `the ✕ goes to ${t}, which the iPhone app refuses where Apple sells`);
    // 1 · Run the login-first rule on the ✕ target, as each app opens it signed out: never back to /login.
    for (const [app, ua, ct] of APPS) {
      assert.equal(openInApp(t, ua, ct), null, `in the ${app} app the ✕ (${t}) is sent back to /login — a dead ✕ (Apple 2.1, 19 Oct 2026)`);
    }
  }

  // 2 · The ✕ opens Discover: the page at "/".
  assert.ok(
    targets.some((t) => new URL(t, 'https://setnayan.com').pathname === '/'),
    `the ✕ no longer goes to Discover ("/"): dismissHref={${expr}}`,
  );
  assert.ok(existsSync(join(WEB, 'app/(hub)/page.tsx')) || existsSync(join(WEB, 'app/(shell)/page.tsx')), '"/" has no page');

  // …and a bare "/" IS sent to sign-in in each app (so the mark above is load-bearing, not decoration).
  for (const [app, ua, ct] of APPS) assert.equal(openInApp('/', ua, ct), APP_SIGNED_OUT_FIRST_SCREEN, `the ${app} app no longer opens on sign-in`);

  // Middleware runs that one rule — no second copy of the app question there.
  const mw = stripComments(src('middleware.ts'));
  assert.match(mw, /appLoginFirstRedirect\(/, 'middleware no longer runs the login-first rule — this guard tests nothing that ships');
  assert.doesNotMatch(
    mw,
    /APP_EXCLUDED_MARKETING_PATHS|isCapacitorClient|SetnayanApp|setnayan-client-type/,
    'middleware asks "is this the app?" with a second reader — the one rule is lib/app-login-first.ts',
  );
});

test('dismissHref null draws no ✕, and Escape and the backdrop do nothing', () => {
  const modal = stripComments(src('app/login/_components/sign-in-card-modal.tsx'));
  assert.match(modal, /dismissHref\?: string \| null/);
  assert.match(modal, /const dismissible = dismissHref !== null;/);
  assert.match(modal, /const dismiss = \(\) => \{\s*if \(dismissHref === null\) return;/, 'Escape / backdrop would still navigate');
  // Every ✕ in the card sits behind `dismissible`.
  // Final check A1-172: the ✕ is a real link when there is a page to go to, and the button (router.back) otherwise —
  // two spellings of the one ✕, and BOTH sit behind `dismissible`.
  const xs = modal.match(/aria-label="Close"/g) ?? [];
  assert.equal(xs.length, 2, 'the link ✕ and the back ✕ expected');
  const first = modal.indexOf('aria-label="Close"');
  const second = modal.indexOf('aria-label="Close"', first + 1);
  assert.match(modal.slice(Math.max(0, first - 200), first), /\{dismissible && dismissHref \? \(\s*<a href=\{dismissHref\}/, 'the link ✕ renders without asking whether there is anywhere to go');
  assert.match(modal.slice(first, second), /\) : dismissible \? \(\s*<button/, 'the back ✕ renders without asking whether there is anywhere to go');
  assert.match(modal.slice(second), /^[\s\S]*?\) : null\}/, 'with nowhere to go, no ✕ at all');
});
