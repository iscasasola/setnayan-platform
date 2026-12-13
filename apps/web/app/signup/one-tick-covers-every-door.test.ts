/**
 * one-tick-covers-every-door.test.ts — the sign-up card asks for the Terms ONCE (owner 2026-10-22, "Yes to all":
 * Host 1 option B, prototype `journey_fixes_2026-10-22.html`).
 *
 * ── THE DEFECT ──────────────────────────────────────────────────────────────
 * /signup's clickwrap box belonged to the email form. Under the Google / Apple buttons sat a SENTENCE — "By continuing
 * with Google or Apple, you agree…" — which recorded nothing (browsewrap). So every new Google / Apple account had no
 * agreement on file, and `needsTermsAgreement` showed it a whole second screen ("One quick thing") before anything
 * else. Email sign-ups were never asked twice; Google / Apple sign-ups always were.
 *
 * ── THE PROPERTY ────────────────────────────────────────────────────────────
 *   1. ONE box for every door — since 24 Nov 2026 ABOVE Google / Apple (owner, DECISION_LOG "Sign in and Create
 *      account: simple, dark, a forming logo": "the Terms tick above Google/Apple (it still gates all three)"; it
 *      amends 22 Oct's "just above Create user account"). Unticked, required, one of the email form's fields through
 *      `form=`, and the Google / Apple row below it sits inside its gate.
 *   2. The tick travels only as a tick: an httpOnly cookie the SERVER sets from an affirmative posted tick, never
 *      OAuth `state` (Supabase owns that) and never a URL parameter (anyone can type one).
 *   3. The callback records it — only where nothing is on record — and spends it.
 *   4. No tick, no record: the one-time re-ask still catches every account without the stamp.
 *   5. The phone app's own Google / Apple code (1.0 in App Review) knows nothing of any of this.
 *
 * Comments stripped before matching (`lib/strip-comments.ts`), so a fix's own explanation is never the finding.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import {
  SIGNUP_TERMS_COOKIE_MAX_AGE,
  TERMS_VERSION,
  carriedTermsAgreement,
  needsTermsAgreement,
  signupTermsCarried,
} from '@/lib/terms-agreement';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const code = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

// ── THE RULE, EXECUTED ─────────────────────────────────────────────────────

// SABOTAGE: make `signupTermsCarried` return true for an absent cookie → RED.
test('only a carried tick for the version in force is an agreement', () => {
  for (const v of [undefined, null, '', 'on', 'true', '2026-01-01']) {
    assert.equal(signupTermsCarried(v as never), false, `${JSON.stringify(v)} is not a tick for ${TERMS_VERSION}`);
  }
  assert.equal(signupTermsCarried(TERMS_VERSION), true);
  assert.ok(SIGNUP_TERMS_COOKIE_MAX_AGE > 0 && SIGNUP_TERMS_COOKIE_MAX_AGE <= 60 * 60, 'one round trip, not a standing pass');
});

// SABOTAGE: drop `eventConnect &&` from carriedTermsAgreement → RED (the RSVP tick would stamp any sign-in).
test('the callback records an agreement only on a tick somebody performed', () => {
  const none = { eventConnect: true, rsvpCookie: undefined, signupCookie: undefined };
  assert.equal(carriedTermsAgreement(none), false, 'nothing carried → nothing recorded');
  assert.equal(carriedTermsAgreement({ ...none, signupCookie: TERMS_VERSION }), true, 'the sign-up card tick');
  assert.equal(carriedTermsAgreement({ ...none, eventConnect: false, signupCookie: TERMS_VERSION }), true);
  assert.equal(carriedTermsAgreement({ ...none, rsvpCookie: TERMS_VERSION }), true, 'the RSVP page tick, on its route');
  assert.equal(
    carriedTermsAgreement({ ...none, eventConnect: false, rsvpCookie: TERMS_VERSION }),
    false,
    'the RSVP tick stays bound to the event-connect route, as before',
  );
});

test('an account with no stamp still meets the one-time re-ask', () => {
  assert.equal(needsTermsAgreement({ terms_version: null }), true);
  assert.equal(needsTermsAgreement({ terms_version: TERMS_VERSION }), false);
});

// ── THE CARD ───────────────────────────────────────────────────────────────

// SABOTAGE: move the box back below the OAuth row → RED (owner 24 Nov 2026: agree first, then choose how).
// SABOTAGE: drop `form={SIGNUP_FORM_ID}` from the box → RED (the email door would post no tick).
// SABOTAGE: drop `required`, or add `defaultChecked` → RED (clickwrap is an unticked box the person ticks).
// SABOTAGE: put `<OAuthTermsLine />` back under the row → RED.
test('/signup: ONE box, above Google / Apple, unticked and required, gating all three doors, and no browsewrap line', () => {
  const page = code('app/signup/page.tsx');
  const box = page.indexOf('name={TERMS_FIELD}');
  assert.ok(box > 0, 'the Terms box is gone from /signup');
  assert.equal(page.split('name={TERMS_FIELD}').length - 1, 1, 'exactly one box — the tick is asked once');
  // The reading order (owner 24 Nov 2026): agree → choose how (Google · Apple · or email + password) → create.
  for (const after of ['<OAuthButtonRow', '<DesktopOAuthButtons', '<NativeOAuthButtons', '<form action={signUp}', 'name="email"', 'name="password"', '<SubmitButton']) {
    const at = page.indexOf(after);
    assert.ok(at > 0, `${after} moved — this guard is pointed at nothing`);
    assert.ok(box < at, `the Terms box must sit ABOVE ${after} — the card reads agree, then choose how, then create`);
  }
  const tag = page.match(/<input id=\{TERMS_BOX_ID\}[^>]*>/)?.[0] ?? '';
  assert.match(page, /<input id=\{TERMS_BOX_ID\} name=\{TERMS_FIELD\}/, 'the gate must name THIS box');
  // Outside the email form, the box still belongs to it: the email door posts the tick and the browser refuses an
  // unticked submit, exactly as when it sat inside.
  assert.match(tag, /\bform=\{SIGNUP_FORM_ID\}/, 'the box must belong to the email form, or the email door posts no tick');
  assert.match(page, /<form action=\{signUp\} id=\{SIGNUP_FORM_ID\}/, 'the email form must carry the id the box names');
  assert.match(tag, /\brequired\b/, 'the box must be required — no tick, no email account');
  assert.match(tag, /type="checkbox"/, 'the box must be a box');
  assert.doesNotMatch(tag, /\b(?:defaultChecked|checked)\b/, 'the box starts UNTICKED — a ticked box is not an agreement');
  const wrap = page.indexOf('<TermsFirst boxId={TERMS_BOX_ID}>');
  const close = page.indexOf('</TermsFirst>');
  for (const row of ['<OAuthButtonRow', '<DesktopOAuthButtons', '<NativeOAuthButtons']) {
    const at = page.indexOf(row);
    assert.ok(wrap > 0 && wrap < at && at < close, `${row} must sit inside <TermsFirst> — ungated, it skips the tick`);
  }
  assert.doesNotMatch(page, /<OAuthTermsLine/, 'the "By continuing…" line is browsewrap — the box above is the agreement');
  assert.doesNotMatch(tag, /data-password-only/, 'the box must never fold away with the password half — it covers Google too');
  // `GoogleAddressDoor` hides every `[data-password-only]`: the box's LABEL must not fold away either.
  const label = page.match(/<label htmlFor=\{TERMS_BOX_ID\}[^>]*>/)?.[0] ?? '';
  assert.ok(label, 'the box has lost its label — the label is the 44 px press');
  assert.doesNotMatch(label, /data-password-only/, 'the Terms row must never fold away with the password half');
  // "Use email" folds the email half away — the box must sit outside that fold, or Google / Apple could not be ticked for.
  const fold = page.indexOf('<UseEmailFold');
  assert.ok(fold < 0 || box < fold, 'the Terms box must sit outside the "Use email" fold — it gates Google / Apple too');
});

// SABOTAGE: let the gate carry before checking `box.checked` → RED.
test('the gate refuses an unticked box before it carries anything', () => {
  const gate = code('app/_components/auth/terms-first.tsx');
  const check = gate.indexOf('if (!box.checked)');
  const carry = gate.indexOf('carrySignupTerms(');
  assert.ok(check > 0 && carry > check, 'the tick is carried only after the box is read as ticked');
  assert.match(gate, /e\.preventDefault\(\);\s*e\.stopPropagation\(\);/, 'an unticked press must go nowhere');
});

// SABOTAGE: delete the `hasAgreedToTerms` check from the carry action → RED.
test('the carry is set by the server, from an affirmative tick, and nothing else', () => {
  const action = code('app/auth/terms-carry-action.ts');
  assert.match(action, /^'use server';/, 'a server action — a page cannot set an httpOnly cookie, and must not');
  const gate = action.indexOf('if (!hasAgreedToTerms(formData.get(TERMS_FIELD)))');
  const set = action.indexOf('jar.set(SIGNUP_TERMS_COOKIE, TERMS_VERSION');
  assert.ok(gate > 0 && set > gate, 'the cookie is set only past the fail-closed tick check');
  assert.match(action, /jar\.set\(SIGNUP_TERMS_COOKIE, TERMS_VERSION, \{\s*httpOnly: true/, 'readable by the page = forgeable by the page');
});

// SABOTAGE: drop `.is('terms_accepted_at', null)` from the callback write → RED.
test('the callback records the carried tick, never over an earlier one, and spends it', () => {
  const cb = code('app/auth/callback/route.ts');
  assert.match(cb, /signupCookie: request\.cookies\.get\(SIGNUP_TERMS_COOKIE\)\?\.value/, 'the callback does not read the sign-up tick');
  assert.match(
    cb,
    /update\(\{ terms_accepted_at: new Date\(\)\.toISOString\(\), terms_version: TERMS_VERSION \}\)\s*\.eq\('user_id', userId\)\s*\.is\('terms_accepted_at', null\)/,
    'an agreement on record is never rewritten',
  );
  assert.match(cb, /res\.cookies\.set\(SIGNUP_TERMS_COOKIE, '', \{ path: SIGNUP_TERMS_COOKIE_PATH, maxAge: 0 \}\)/, 'the tick is one round trip — spent');
  // 13 Dec 2026: the landing also forgets the OAuth provider stamp (lib/oauth-failure.ts) — an outer wrapper; the tick is still spent.
  assert.match(cb, /return (?:forgetProvider\()?spendSignupTerms\(spend\(NextResponse\.redirect\(new URL\(landing, url\.origin\)\)\)\)\)?;/);
  assert.doesNotMatch(cb, /searchParams\.get\('(terms|state)'\)/, 'a URL parameter is a claim, not a tick');
});

// SABOTAGE: record on the desktop loopback without `opts.agreed` → RED.
test('the desktop loopback (no callback) records the tick itself, only when ticked', () => {
  const desk = code('lib/desktop-oauth.ts');
  assert.match(desk, /if \(opts\.agreed\) \{[\s\S]{0,400}await acceptTermsNow\(fd\)/, 'the desktop door records only a tick');
  const btns = code('app/_components/desktop-oauth-buttons.tsx');
  assert.match(btns, /const agreed = box instanceof HTMLInputElement && box\.checked;/);
});

// SABOTAGE: import TermsFirst / carrySignupTerms into lib/native-oauth.ts → RED.
test('the phone app’s own Google / Apple code is untouched by the tick', () => {
  for (const f of ['lib/native-oauth.ts', 'app/_components/native-oauth-buttons.tsx']) {
    assert.doesNotMatch(code(f), /terms|Terms/, `${f} learned about the Terms — the native sheet is in App Review; gate it from outside`);
  }
});
