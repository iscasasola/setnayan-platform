/**
 * GUARD — "Open your shop", the owner's 2026-11-06 live gate walk (DECISION_LOG 2026-11-06 "OPEN YOUR SHOP — THE
 * GATE-WALK FIXES"; plan `plans/open-shop-fixes-2026-11-06/PLAN.md`, Session A, items A1–A10).
 *
 * The pure rules are executed in their own tests (`lib/open-shop-phone.test.ts`, `lib/open-shop-logo.test.ts`,
 * `lib/taxonomy-search-close-matches.test.ts`, `tests/db/a-shop-logo-keeps-its-frame.db.test.ts`). This file holds
 * the WIRING — that each screen still draws the rule — read from the source with comments stripped, the shape this
 * folder's other guards use (`four-steps.test.ts`).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { stripComments } from '@/lib/strip-comments';
import { TIER_CAPS, categoryLadder } from '@/lib/vendor-tier-caps';

const WEB = join(__dirname, '..', '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

const WIZARD = read('app/open-shop/_components/open-shop-wizard.tsx');
const ACTIONS = read('app/open-shop/actions.ts');
const PAGE = read('app/open-shop/page.tsx');
const ACCOUNT = read('lib/open-shop-account.server.ts');
const PICKER = read('app/_components/service-picker.tsx');
const CITY_PIN = read('app/open-shop/_components/city-pin.tsx');
const TAKEN = read('app/open-shop/_components/taken-sign-in.tsx');
const LOGO_SCREEN = read('app/open-shop/logo/_components/add-your-logo.tsx');
// The logo screen's checks are decided by its gate (awaited by its layout before streaming), so the page is read with it.
const LOGO_PAGE = read('app/open-shop/logo/gate.ts') + read('app/open-shop/logo/page.tsx');
const FRAME = read('app/_components/picture-frame-control.tsx');

/* ── A1 · email confirm on the shop door ─────────────────────────────────────────────────────────────────────── */

test('A1 · the confirm flip runs ONLY when verification is not required — the /signup switch', () => {
  assert.match(ACCOUNT, /const mustConfirm = isEmailVerificationRequired\(\);/);
  const flips = [...ACCOUNT.matchAll(/email_confirm: true/g)];
  assert.equal(flips.length, 1, 'one flip, no second ungated one');
  assert.match(
    ACCOUNT,
    /mustConfirm \? Promise\.resolve\(null\) : admin\.auth\.admin\.updateUserById\(userId, \{ email_confirm: true \}\)/,
    'the flip is not behind the verification switch',
  );
});

test('A1 · flag on → nobody is signed in, the shop opens, the page says "We sent a link to <email>"', () => {
  assert.match(ACCOUNT, /if \(mustConfirm\) return \{ ok: 'check-email', user: \{ id: userId, email \} \};/);
  // Returned BEFORE the direct sign-in, which an unconfirmed account would be refused.
  assert.ok(ACCOUNT.indexOf("if (mustConfirm) return") < ACCOUNT.indexOf('signInWithPassword'));
  // The wizard's link lands on the dashboard (the default); only the claim door names its own slide (7 Nov).
  assert.match(ACCOUNT, /const confirmNext = input\.confirmNext \?\? '\/vendor-dashboard';/, 'the link does not land on the dashboard');
  assert.match(ACCOUNT, /mustConfirm \? confirmNext : '\/open-shop'/);
  // 19 Nov fix (review: "on the Email way the approved card and the welcome are dropped"): the wizard's link now lands on
  // Today's WELCOME — carrying the drafted card when one was approved — never on a bare dashboard.
  assert.match(ACTIONS, /confirmNext: afterConfirm,/, 'the wizard link no longer lands on the welcome');
  assert.match(ACTIONS, /firstCardCarryPath\(WELCOME_OPENED_PATH, \{\s*state: 'waiting'/);
  assert.match(ACTIONS, /checkEmail = created\.user\.email;/);
  // W1-B4 (walk 16 Nov 2026): the address is parked in a cookie; the URL carries only the flag.
  // …and `after` (the same welcome — a service's name and price, never a person's detail) for that screen's "sign in".
  assert.match(ACTIONS, /if \(checkEmail\) \{\s*await parkSentTo\(checkEmail\);[\s\S]{0,200}redirect\(`\/open-shop\?check_inbox=\$\{CHECK_INBOX_FLAG\}&after=\$\{encodeURIComponent\(afterConfirm\)\}`\);/);
  // The shop is written for that account first: the check-email redirect is after the shop's own update.
  assert.ok(ACTIONS.indexOf('if (checkEmail) {') > ACTIONS.indexOf('.update(patch)'));
  assert.match(PAGE, /sentTo=\{guest \? sentTo : null\}/);
  // `sent` is a global toast word (toast-from-params) — the landing must never use it.
  assert.doesNotMatch(ACTIONS, /open-shop\?sent=/);
  assert.match(WIZARD, /We sent a link to \{sentTo\} — tap it to finish/);
});

test('A1 · flag off → today’s behaviour: flipped, signed in — and no welcome mail of our own', () => {
  assert.match(ACCOUNT, /confirmed = !mustConfirm && confirmResult\.status === 'fulfilled';/);
  // DECISION_LOG 2026-11-07 "ONE EMAIL AT SIGN-UP": Supabase's confirm email is the welcome, so this door sends no
  // Resend welcome on EITHER side of the switch (lib/the-journey-words-say-what-happens.test.ts holds the copy).
  assert.doesNotMatch(ACCOUNT, /\bsendEmail\(/, 'the shop door mails a welcome of its own again');
  assert.match(ACCOUNT, /signInWithPassword\(\{ email, password \}\)/);
});

test('A1 · the account is created only after every field of the shop has passed', () => {
  const create = ACTIONS.indexOf('await createVendorAccountForShop(');
  // The location refusal is `locationStepError({…})` since 2026-11-06 (pin · yes · city, the wizard's own rule) —
  // retargeted from the bare `OPEN_SHOP_ERRORS.locationCity` it replaced; `events` joined the same day.
  // 🔁 2026-12-01 (two steps): the door's location rule is `openShopLocationError` (the city; a posted pin keeps its
  // rule), and the number · year · contact name join the list — every refusal still runs before the account exists.
  for (const refusal of ['OPEN_SHOP_ERRORS.shopName', 'OPEN_SHOP_ERRORS.slugTaken', 'OPEN_SHOP_ERRORS.service', 'OPEN_SHOP_ERRORS.events', 'openShopLocationError({', 'OPEN_SHOP_ERRORS.contactPhone', 'OPEN_SHOP_ERRORS.inBusinessSince', 'OPEN_SHOP_ERRORS.contactName']) {
    const at = ACTIONS.indexOf(refusal);
    assert.ok(at > 0 && at < create, `${refusal} is checked after the account exists — a refusal then strands an unconfirmed account`);
  }
});

/* ── A2 · logo off step 1, asked after the shop opens ────────────────────────────────────────────────────────── */

test('A2 · the signed-out wizard has no upload; a new shop opens on "Add your logo and cover photo", then Today', () => {
  assert.doesNotMatch(WIZARD, /<FileUpload\b/);
  // 🔁 RETARGETED 2026-12-01 — owner: "we want logo and cover photo" (asked right after opening, the two-step sign-up).
  // SUPERSEDES 19 Nov's "no longer forced between the door and Today": the door's last redirect is the logo + cover
  // screen, carrying where it would have gone (Today's welcome) as `next`; it stays reachable from the welcome too.
  assert.match(ACTIONS, /redirect\(logoAndCoverPath\(viaInvite\(/);
  assert.match(read('lib/supplier-onboarding.ts'), /export const LOGO_AND_COVER_PATH = '\/open-shop\/logo';/);
  assert.match(read('lib/supplier-onboarding.ts'), /\{ key: 'logo', label: 'Add your logo', href: '\/open-shop\/logo' \}/);
});

test('A2 · the logo screen: round preview, the shared framer, Skip → Today, saved by My Shop’s own logo save', () => {
  // 🔁 2026-12-01: the title is the shared LOGO_AND_COVER_TITLE ("Add your logo and cover photo").
  assert.match(LOGO_SCREEN, /LOGO_AND_COVER_TITLE/);
  assert.match(LOGO_SCREEN, /roundPreview/);
  assert.match(LOGO_SCREEN, /<PictureFrameControl\b/);
  // W1-B21: Skip goes to `doneHref` — Today by default, the plan offer when one was picked.
  assert.match(LOGO_SCREEN, /label="Skip for now" href=\{doneHref\}/);
  assert.match(LOGO_SCREEN, /doneHref = '\/vendor-dashboard',/);
  assert.match(LOGO_SCREEN, /saveAction = updateVendorProfileField/);
  assert.match(LOGO_SCREEN, /useActionState<[^>]*>\([\s\S]{0,200}?notThroughAction<FieldSaveResult \| null>\(saveAction, \{ ok: false, error: NOT_THROUGH \}\),\s*null,?\s*\)/); // 📶 a lost request says so (15 Dec 2026; the shared form wrapper, 19 Dec)
  assert.match(LOGO_SCREEN, /form\.set\('field', 'logo'\)/);
  assert.match(LOGO_PAGE, /resolveOwnedActiveShop\(supabase, user\.id\)/, 'the screen reads the same shop the save writes');
  assert.match(LOGO_PAGE, /logo_focal_x, logo_focal_y, logo_zoom/);
});

test('A2 → A3 · the frame posts under the column names (x / y / zoom), whole numbers', () => {
  assert.match(FRAME, /const inputNames = picture \? PICTURE_FRAME_FIELDS\[picture\] : null;/);
  assert.match(FRAME, /name=\{inputNames\.x\}/);
  assert.match(FRAME, /name=\{inputNames\.y\}/);
  assert.match(FRAME, /name=\{inputNames\.zoom\}/);
  assert.match(FRAME, /const posted = storedPictureFrame\(frame\)/);
});

test('A2 · My Shop’s logo row carries the same control, and its save writes the frame', () => {
  const row = read('app/vendor-dashboard/shop/_components/editable-row.tsx');
  // `pickedFiles` = a photo a door outside chose (Shop › Logo menu › Upload photo, Build 3): the same control, fed once.
  assert.match(row, /<LogoRowControl data=\{data\} onDirty=\{onDirty\}(?: pickedFiles=\{pickedFiles\})? \/>/);
  assert.match(row, /<PictureFrameControl\b[\s\S]{0,200}picture="logo"/);
  const save = read('app/vendor-dashboard/actions.ts');
  const logoCase = save.slice(save.indexOf("case 'logo': {"), save.indexOf("case 'business_name': {"));
  assert.match(logoCase, /formCarriesLogoFrame\(formData\)/);
  assert.match(logoCase, /logoFrameColumns\(logoRef \? readLogoFrameFromForm\(formData\) : DEFAULT_LOGO_FRAME\)/);
});

test('A2 · the logo surfaces draw through logoFrameStyle (the framer through pictureFrameStyle, the same function)', () => {
  for (const f of ['app/_components/vendor-avatar.tsx', 'app/v/[slug]/page.tsx', 'app/vendor-dashboard/shop/_components/editable-row.tsx']) {
    assert.match(read(f), /logoFrameStyle\(/, `${f} draws the logo without its frame`);
  }
  assert.match(FRAME, /pictureFrameStyle\(frame\)/);
  assert.match(read('lib/open-shop-logo.ts'), /return pictureFrameStyle\(frame\);/);
  // THE ONE BUILD (C4): Shop's logo now sits on the cover (`shop-cover.tsx`), handed the frame by the page.
  assert.match(read('app/vendor-dashboard/shop/page.tsx'), /logoFrame: readLogoFrame\(profile\)/);
  assert.match(read('app/vendor-dashboard/shop/_components/shop-cover.tsx'), /frame=\{d\.logoFrame\}/);
});

/* ── A3 · primary service, simpler ───────────────────────────────────────────────────────────────────────────── */

test('A3 → v11 · search on top, the CATEGORIES as photo tiles under their group headings, a category → its services as rows', () => {
  // v11 (owner, prototype 6 Nov): "categories are photo tiles on the first screen" — the group icon grid (A3) became the
  // category grid; one tap on a category shows its services, so there is still no third tap between.
  assert.ok(PICKER.indexOf('aria-label="Search services"') < PICKER.indexOf('data-open-shop-categories'));
  assert.match(PICKER, /data-open-shop-categories=""/);
  assert.match(PICKER, /balancedRows\(cats\)/, 'rows that fill the width (4 → 2+2, 5 → 3+2)');
  assert.match(PICKER, /data-open-shop-category-services=\{opened\.category\.tileId\}/);
  assert.match(PICKER, /All categories/);
  assert.doesNotMatch(PICKER, /openBranch|data-open-shop-groups/, 'the group grid (a third tap) is back');
});

test('A4 · the picker calls the SHARED ranker with reviewed aliases — no private substring search', () => {
  assert.match(PICKER, /rankTaxonomyOptionsWithClose\(flat, q, 30\)/);
  assert.match(PICKER, /aliases: l\.aliases/);
  assert.doesNotMatch(PICKER, /\.startsWith\(q\)|\.includes\(q\)/, 'the private search is back');
  assert.match(PICKER, /Close matches/);
  // The page reads the tree through the ONE loader every Add-a-service door shares (ruling 5820) — the aliases ride there.
  assert.match(PAGE, /await getServicePickerTree\(\)/);
  assert.match(read('lib/service-picker-tree.server.ts'), /reviewedAliasesByLiveTrade\(/);
  // Never auto-picked: a close match is a row the vendor taps, like any hit.
  assert.doesNotMatch(PICKER, /onPick\(close\[0\]/);
});

/* ── A5 · plan limit at the pick ─────────────────────────────────────────────────────────────────────────────── */

// 🔁 RETARGETED 2026-12-01 — owner: "we want to make it simpler" (two steps, ONE main service). The door no longer says
// anything about plans — one main service always fits Free — so the A5 hint has no screen to sit on. What still holds:
// the door names no plan, and the ladder that Shop and /for-suppliers read is TIER_CAPS', never typed.
test('A5 → 1 Dec · the door names no plan; the categories per plan are still read from TIER_CAPS', () => {
  assert.doesNotMatch(WIZARD, /How many categories you can run depends on your plan|Categories per plan|planCategories/);
  assert.doesNotMatch(PAGE, /categoryLadder\(\)/, 'the sign-up reads the plan ladder again');
  const ladder = categoryLadder();
  assert.ok(ladder.length >= 2);
  // Owner 2026-11-22 "FINAL LADDER": no category cap on any paid size — one row for all three.
  const paid = ladder.find((l) => /\bPlus\b/.test(l.plan))!;
  assert.equal(paid.plan, 'Plus, Pro and Ultra');
  assert.equal(TIER_CAPS.solo.parentCategories, Infinity);
  assert.equal(paid.categories, 'every category', 'the words are not TIER_CAPS’');
  assert.ok(!ladder.some((l) => /Custom/.test(l.plan)), 'Custom is retired from the app (2026-11-06)');
});

/* ── A6 · events you serve: Select all · Clear ───────────────────────────────────────────────────────────────── */

// 🔁 RETARGETED 2026-12-01 — owner (two-step sign-up): "Events you serve · all are ticked by default anyway" moved to
// after opening, so the door has no Select all · Clear to dim. The rule the pair protected — the shop serves every event
// its service can, unless the supplier says otherwise — is now the door's post (all ticked) plus the dashboard's editor.
test('A6 → 1 Dec · no event controls on the door — every event posted ticked, edited on the dashboard', () => {
  assert.doesNotMatch(WIZARD, /label="Select all"|label="Clear"/, 'event controls are back on the sign-up door');
  assert.match(WIZARD, /name="event_types"/);
  assert.match(read('app/vendor-dashboard/services/_components/coverage-panel.tsx'), /name="event_types"/);
});

/* ── A7 · phone box (rules executed in lib/open-shop-phone.test.ts) ──────────────────────────────────────────── */

test('A7 · the wizard draws the +63 box and refills it from a draft', () => {
  // The box now also draws its own refusal (owner 2026-11-06: every error under its box).
  assert.match(WIZARD, /<PhoneField digits=\{phoneDigits\} onDigits=\{setPhoneDigits\} error=\{errorFor\('contact_phone'\)\} \/>/);
  assert.match(WIZARD, /if \(d\.phone\) setPhoneDigits\(phoneDigitsFromTyped\(d\.phone\)\);/);
});

/* ── A8 · email already has an account → sign in right here ──────────────────────────────────────────────────── */

test('A8 · "taken" comes ONLY from the submit, and turns step 3 into the shipped in-place sign-in', () => {
  assert.match(ACCOUNT, /error: OPEN_SHOP_ACCOUNT_ERRORS\.emailTaken, taken: true/);
  assert.match(ACTIONS, /const takenParam = created\.taken \? '&taken=1' : '';/);
  assert.match(PAGE, /emailTaken=\{taken === '1'\}/);
  assert.match(WIZARD, /useState\(guest && emailTaken\)/);
  assert.match(WIZARD, /\{taken \? \(\s*<TakenSignIn/);
  assert.match(TAKEN, /useActionState\(\s*(?:\/\/[^\n]*\n\s*)?notThroughAction\(signInInPlace, \{ \.\.\.SIGN_IN_IN_PLACE_INITIAL, error: NOT_THROUGH \}, formRef\),\s*SIGN_IN_IN_PLACE_INITIAL,\s*\)/); // 📶 a lost sign-in says so in place, the typing kept (19 Dec 2026)
  assert.match(TAKEN, /<TurnstileField action="login" \/>/);
  assert.match(TAKEN, /router\.refresh\(\)/, 'success must refresh in place, never navigate (the typing stays)');
  assert.doesNotMatch(TAKEN, /router\.push|redirect\(/);
});

test('A8 · never checked while typing (it would reveal who has an account)', () => {
  for (const src of [WIZARD, TAKEN]) {
    assert.doesNotMatch(src, /lookupSignInDoor|emailExists|checkEmail\(|fetch\(/);
  }
});

/* ── A9 · location blocked → say so ──────────────────────────────────────────────────────────────────────────── */

test('A9 · a refused "Use my location" says what to do, under the map', () => {
  const ask = CITY_PIN.slice(CITY_PIN.indexOf('const useMyLocation'), CITY_PIN.indexOf('const copy ='));
  assert.match(ask, /setLocationRefused\(true\)/, 'the refusal is silent again');
  assert.match(CITY_PIN, /Couldn&rsquo;t get your location — type your address or drag the pin\./);
  assert.ok(CITY_PIN.indexOf('data-location-refused') > CITY_PIN.indexOf('ref={mapDivRef}'), 'the line is not under the map');
});

/* ── A10 · fee box → ⓘ ───────────────────────────────────────────────────────────────────────────────────────── */

test('A10 · one line, the numbers inside the ⓘ, still before "Open my shop"', () => {
  const at = WIZARD.indexOf('data-testid="open-shop-fee-disclosure"');
  assert.ok(at > 0);
  const line = WIZARD.slice(at, WIZARD.indexOf('</p>', WIZARD.indexOf('</InfoTip>', at)));
  // The sentence IS the ⓘ's label (2026-11-06). Walk 13 Nov (F-W1-12): it ends with a full stop like every other line.
  assert.match(line, /label="Free to open, free to run\. You pay only when a host books you through Setnayan\."/);
  assert.match(line, /<InfoTip[\s\S]*\{feeNotice\.detail\}/, 'the numbers left the ⓘ');
  assert.ok(at < WIZARD.indexOf('pendingLabel="Opening your shop…"'), 'the fee line moved below the button');
});
