/**
 * GUARD — the "You" card (owner 2026-09-22: "small card for signup") is a
 * first-run SUBSET of the profile page, reached right after the account exists,
 * and every door into it and out of it is the one the plan names.
 *
 * Source-read guards, because the page and the action are server code that
 * ends in redirect(); the DECISIONS are executed by lib/signup-landing.test.ts.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FORMAL_NAME_FIELDS } from '@/lib/formal-name';
import { PRESENCE_MARKERS } from '@/lib/profile-personal-info-patch';
import { stripComments } from '@/lib/strip-comments';

const strip = stripComments;
// The page reads the account; `YouCard` draws it (split 2026-10-21 so /dev/you-lab can draw the real card).
// The card's claims are read across BOTH, so the split cannot hide one.
const PAGE_ONLY = strip(readFileSync('app/signup/you/page.tsx', 'utf8'));
const CARD = strip(readFileSync('app/signup/you/_components/you-card.tsx', 'utf8'));
// 🖼 The photo upload is drawn by `ProfilePhotoField` (the photo + the logo's align/zoom control, owner 2026-11-06),
// so what it posts is read there — only while the card mounts it.
const PHOTO_FIELD = /<ProfilePhotoField\b/.test(CARD) ? strip(readFileSync('app/_components/profile-photo-field.tsx', 'utf8')) : '';
const PAGE = `${PAGE_ONLY}\n${CARD}\n${PHOTO_FIELD}`;
const ACTIONS = strip(readFileSync('app/signup/you/actions.ts', 'utf8'));
const FIELD = strip(readFileSync('app/signup/you/_components/account-name-field.tsx', 'utf8'));
// The Display name is its own Field-template row (`TypedRow`, 1 Nov 2026) — its post name is read there.
const NAME_FIELD = strip(readFileSync('app/signup/you/_components/display-name-field.tsx', 'utf8'));
const SIGNUP_ACTIONS = strip(readFileSync('app/signup/actions.ts', 'utf8'));
const CALLBACK = strip(readFileSync('app/auth/callback/route.ts', 'utf8'));
const count = (s: string, re: RegExp) => (s.match(new RegExp(re.source, 'g')) || []).length;

test('the card posts to saveYou, and nothing else', () => {
  // The page hands the card saveYou; the card's one form posts exactly what it was handed.
  assert.match(PAGE_ONLY, /<YouCard\b[^>]*\baction=\{saveYou\}/);
  assert.equal(count(PAGE_ONLY, /<form\b/), 0, 'the page draws no form of its own');
  assert.equal(count(CARD, /<form\b[^>]*action=\{action\}/), 1);
  assert.equal(count(CARD, /<form\b/), 1, 'a second form on the card would post to something else');
});

test('the card posts the name only — the rest moved to Profile (guided first login, DECISION_LOG 2026-12-07)', () => {
  // A raw box posts by `name`; a Field-template row (`TypedRow`) by `fieldName` — both are what the form posts.
  const posted = new Set([...`${PAGE}\n${NAME_FIELD}`.matchAll(/\b(?:name|fieldName)=(?:"([^"]+)"|\{([^}]+)\})/g)].map((m) => m[1] ?? m[2]));
  for (const n of ['display_name', 'next']) assert.ok(posted.has(n), `${n} is not posted by the You card`);
  // The photo, the @name, the formal name and the phone are asked later, on the profile page; none is posted here,
  // so `planYouCard` (which patches only what a form carries) leaves any saved value alone.
  for (const n of ['phone', 'profile_photo_url', 'slug', 'public_summary_consent', 'f', 'PRESENCE_MARKERS.profile_photo_url']) {
    assert.ok(!posted.has(n), `${n} is back on the You card`);
  }
  assert.doesNotMatch(CARD, /<AccountNameField\b|<ProfilePhotoField\b|FORMAL_NAME_FIELDS/);
  // …and the profile page still asks every one of them.
  const PROFILE = strip(readFileSync('app/dashboard/(account)/profile/page.tsx', 'utf8'));
  assert.match(PROFILE, /phone/);
  assert.ok(FORMAL_NAME_FIELDS.length === 5);
  assert.equal(PRESENCE_MARKERS.profile_photo_url, 'has_profile_photo_url');
  // The action keeps its one rule for an @name a form does carry (it never writes over an existing one).
  assert.match(ACTIONS, /planYouCard\(formData, \{\s*slug:/);
  void FIELD;
});

test('the Discover tick left the card: off by default, switched on in the Event Hub privacy settings', () => {
  assert.doesNotMatch(PAGE, /public_summary_consent/, 'the consent tick is back on the You card');
  const PRIVACY = strip(readFileSync('app/dashboard/[eventId]/website/privacy/page.tsx', 'utf8'));
  assert.match(PRIVACY, /setShowcaseConsent/, 'the Event Hub privacy page no longer holds the switch');
});

test('Continue names what happens, and the step line replaces the "You" eyebrow', () => {
  assert.match(CARD, /<SubmitButton\b[^>]*>\s*Continue\b/);
  assert.match(CARD, /<FirstRunStepLine step=\{firstRunStepNumber\(\{ at: 'you' \}\)\}/);
  assert.doesNotMatch(CARD, /hr-ov-eyebrow/);
  assert.doesNotMatch(CARD, /everything here lives under Profile/, 'the footnote is cut');
});

test('a signed-out visitor is sent to /signup, and Later goes exactly where Done goes', () => {
  assert.match(PAGE, /if \(!user\) redirect\(`\/signup\?next=\$\{encodeURIComponent\(next\)\}`\)/);
  assert.match(PAGE, /<Link href=\{next\}[^>]*>\s*Later/);
  assert.match(ACTIONS, /redirect\(next\);\s*\}\s*$/m, 'Done lands on `next` after the write');
});

test('the availability check fails CLOSED — an errored probe never reads as available', () => {
  assert.match(ACTIONS, /catch \{\s*return \{ state: 'unknown', slug \};/);
  assert.match(ACTIONS, /if \(conflict === 'unverified'\) return \{ state: 'unknown', slug \};/);
  assert.match(FIELD, /Could not check right now/, 'the person is told the check did not run');
  assert.match(FIELD, /Checking…/, 'the in-flight moment is shown, not skipped');
});

test('both doors into the card go through lib/signup-landing — one rule, one place', () => {
  // `fromEvent` joined 2026-09-25: a guest signing up FROM AN INVITATION skips
  // the card and goes back to it (owner "1. yes"; lib/signup-landing.ts). The
  // rule still lives in one place — the helper decides, the action only asks.
  assert.match(SIGNUP_ACTIONS, /redirect\(signupLanding\(\{ accountType, next, fromEvent \}\)\)/, '/signup’s action');
  assert.match(CALLBACK, /landing = youHref\(fallbackNext\)/, 'the OAuth callback');
  // …and not one arriving from an invitation (the event-connect return).
  assert.match(
    CALLBACK,
    /accountType === 'customer' &&\s*!isEventConnectNext\(fallbackNext\) &&\s*isBrandNewAccount\(/,
    'only a brand-new CUSTOMER from outside an invitation meets the card',
  );
  assert.match(CALLBACK, /NextResponse\.redirect\(new URL\(landing, url\.origin\)\)/, 'and the final redirect uses it');
  assert.doesNotMatch(SIGNUP_ACTIONS, /'\/signup\/you'/, 'no second copy of the path in the action');
});
