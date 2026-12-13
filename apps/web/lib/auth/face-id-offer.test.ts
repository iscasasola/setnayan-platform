/**
 * face-id-offer.test.ts — "SIGN IN FASTER NEXT TIME WITH FACE ID?" (owner, 13 Dec 2026; plan #8879 § 5.3, P6o).
 *
 * Held: asked once per sign-in (a marker set by every server sign-in path, deleted when read); only when the switch
 * is on, the device can, the account has no passkey yet (a list that was READ), not on the sign-in pages, not in
 * another app's web view or the desktop app, and not for 30 days after Not now. Turn on is Profile's own enrolment;
 * nothing blocks the landing. Pure rules executed; wiring read from source, with neutralisation cases.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import {
  FACE_ID_OFFER_SNOOZE_DAYS,
  hasJustSignedIn,
  inEmbeddedWebView,
  isSignInPath,
  JUST_SIGNED_IN_COOKIE,
  mayOffer,
  offerFits,
  snoozedUntil,
  type OfferInput,
} from './face-id-offer';
import { PASSKEY_WORDS as W } from './passkey-words';

const read = (rel: string) => stripComments(readFileSync(join(process.cwd(), rel), 'utf8'));
const NOW = Date.UTC(2026, 11, 13);
const base: OfferInput = { switchOn: true, justSignedIn: true, pathname: '/dashboard', embedded: false, snoozedUntilMs: null, nowMs: NOW };

test('asked right after a sign-in, with the switch on, off the sign-in pages', () => {
  assert.equal(mayOffer(base), true);
  assert.equal(mayOffer({ ...base, switchOn: false }), false, 'the switch off: never');
  assert.equal(mayOffer({ ...base, justSignedIn: false }), false, 'no sign-in just now: never');
  for (const p of ['/login', '/login/code', '/auth/callback', '/signup/you']) {
    assert.equal(mayOffer({ ...base, pathname: p }), false, `${p} waits for the page after`);
  }
  assert.equal(isSignInPath('/loginx'), false);
});

test('never in another app\'s web view; the Setnayan iPhone app and Safari are fine', () => {
  assert.equal(mayOffer({ ...base, embedded: true }), false);
  assert.equal(inEmbeddedWebView('Mozilla/5.0 (iPhone) [FBAN/FBIOS;FBAV/400.0]'), true);
  assert.equal(inEmbeddedWebView('Mozilla/5.0 (iPhone) Instagram 300.0'), true);
  assert.equal(inEmbeddedWebView('Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36'), true);
  assert.equal(inEmbeddedWebView('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1'), false);
  assert.equal(inEmbeddedWebView('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 SetnayanApp/1.0.1'), false);
});

test('Not now: 30 days on this device, then it may ask again', () => {
  const until = snoozedUntil(NOW);
  assert.equal(until - NOW, FACE_ID_OFFER_SNOOZE_DAYS * 86_400_000);
  assert.equal(FACE_ID_OFFER_SNOOZE_DAYS, 30);
  assert.equal(mayOffer({ ...base, snoozedUntilMs: until, nowMs: NOW + 29 * 86_400_000 }), false);
  assert.equal(mayOffer({ ...base, snoozedUntilMs: until, nowMs: until + 1 }), true);
});

test('only when the device can AND the account has no passkey (a list that was read)', () => {
  assert.equal(offerFits(true, { ok: true, count: 0 }), true);
  assert.equal(offerFits(true, { ok: true, count: 1 }), false, 'already has Face ID on Setnayan');
  assert.equal(offerFits(false, { ok: true, count: 0 }), false, 'no Face ID / fingerprint here');
  assert.equal(offerFits(true, { ok: false }), false, 'a list that could not be read asks nothing');
});

test('the marker: read from the cookie header exactly', () => {
  assert.equal(hasJustSignedIn(`a=1; ${JUST_SIGNED_IN_COOKIE}=1; b=2`), true);
  assert.equal(hasJustSignedIn(`a=1; x${JUST_SIGNED_IN_COOKIE}=1`), false);
  assert.equal(hasJustSignedIn(''), false);
});

test('every server path that completes a sign-in sets the marker, beside the last-login stamp', () => {
  for (const rel of ['app/login/actions.ts', 'app/auth/callback/route.ts', 'app/auth/confirm/route.ts']) {
    assert.match(read(rel), /await stampLastLogin\(supabase\);\s*await markJustSignedIn\(\);/, rel);
  }
  const mark = read('lib/login-activity.ts');
  assert.match(mark, /jar\.set\(JUST_SIGNED_IN_COOKIE, '1'/);
  assert.match(mark, /httpOnly: false/, 'the browser reads it once and deletes it');
});

/** Fails when the gate stops being once-per-sign-in or stops checking the rules. */
function assertGate(src: string): void {
  assert.match(src, /if \(show \|\| !passkeysOn\(\)\) return;/, 'the switch, first');
  assert.match(src, /if \(!hasJustSignedIn\(document\.cookie\)\) return;/);
  assert.match(src, /if \(isSignInPath\(pathname\)\) return;/);
  const del = src.indexOf('Max-Age=0');
  const decide = src.indexOf('mayOffer(');
  assert.ok(del > 0 && del < decide, 'the marker is deleted BEFORE deciding: once per sign-in, whatever happens');
  assert.match(src, /dynamic\(\(\) => import\('\.\/face-id-offer-sheet'\)/, 'the sheet is its own chunk');
}

test('the gate: switch, marker, path, delete-then-decide, sheet fetched only then', () => {
  assertGate(read('app/_components/face-id-offer-gate.tsx'));
  assert.match(read('app/layout.tsx'), /<FaceIdOfferGate \/>/);
});

test('neutralisation: a gate that keeps the marker, or skips the switch, fails', () => {
  const g = read('app/_components/face-id-offer-gate.tsx');
  assert.throws(() => assertGate(g.replace('Max-Age=0', 'Max-Age=600')));
  assert.throws(() => assertGate(g.replace('if (show || !passkeysOn()) return;', 'if (show) return;')));
});

test('the sheet: Profile\'s own enrolment; Not now snoozes; the desktop app never; nothing blocks the landing', () => {
  const s = read('app/_components/face-id-offer-sheet.tsx');
  assert.match(s, /api\s*=\s*supabasePasskeys/);
  assert.match(s, /await api\.add\(\)/, 'the same enrolment as Profile › Quick sign-in');
  assert.match(s, /if \(isTauri\(\)\) \{\s*done\.current\(\);\s*return;/);
  assert.match(s, /\}, \[api\]\);/, 'the check runs once per sheet, not on every parent render');
  assert.match(s, /offerFits\(can, list\.ok/);
  assert.match(s, /<Sheet open=\{open\} onClose=\{notNow\}/, 'closing it is Not now');
  assert.match(s, /localStorage\.setItem\(FACE_ID_OFFER_SNOOZE_KEY, String\(snoozedUntil\(Date\.now\(\)\)\)\)/);
  assert.doesNotMatch(s, /router\.(push|replace)|location\.(assign|href)/, 'it never moves the person off their page');
});

test('the words name the device\'s own check', () => {
  assert.equal(W.offerTitle('Face ID'), 'Sign in faster next time with Face ID?');
  assert.equal(W.offerTitle('Windows Hello'), 'Sign in faster next time with Windows Hello?');
  assert.equal(W.turnOn('fingerprint'), 'Turn on fingerprint');
  assert.equal(W.notNow, 'Not now');
});
