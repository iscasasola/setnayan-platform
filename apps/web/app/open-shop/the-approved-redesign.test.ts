/**
 * GUARD — the supplier sign-up redesign the owner approved on 2026-11-06 (DECISION_LOG: "SUPPLIER SIGN-UP REDESIGN —
 * FOUR CALLS ANSWERED", "EVERY EVENT TYPE STARTS TICKED", "REDESIGN APPROVED"; the contract is
 * `prototypes/open_shop_redesign_2026-11-06/` in the specs repo).
 *
 * What is EXECUTED here: the error → box mapping (`openShopErrorField`), every shared sentence the door can show
 * owning a box on the step that draws it. What is READ: the wiring the owner can see and a refactor could quietly
 * undo — the step order, the server refusing what the browser refuses, the coordinator list read from the constant,
 * the photo tiles using the shipped photo + fallback, the stale-build button, and errors drawn under their box.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { stripComments } from '@/lib/strip-comments';
import { OPEN_SHOP_ERRORS, OPEN_SHOP_PHONE_BOX_ERROR } from '@/lib/open-shop-validation';
import { OPEN_SHOP_ACCOUNT_ERRORS } from '@/lib/open-shop-account';
import { TERMS_REQUIRED_MESSAGE } from '@/lib/terms-agreement';
import { openShopErrorField, openShopErrorWords, OPEN_SHOP_FIELD_STEP } from '@/lib/open-shop-error-field';

const WEB = join(__dirname, '..', '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const WIZARD = read('app/open-shop/_components/open-shop-wizard.tsx');
const ACTIONS = read('app/open-shop/actions.ts');
const PAGE = read('app/open-shop/page.tsx');
const PICKER = read('app/_components/service-picker.tsx');
const PANE = read('app/_components/auth/sign-in-here-panel.tsx');
const LINK = read('app/_components/auth/sign-in-here-link.tsx');
const CITY_PIN = read('app/open-shop/_components/city-pin.tsx');
const PHONE = read('app/open-shop/_components/phone-field.tsx');
const CARDS = read('app/open-shop/_components/service-cards.tsx');
const SHEET = read('app/open-shop/_components/plan-sheet.tsx');
const LAB = read('app/dev/open-shop-lab/page.lab.tsx');
const METER = read('lib/open-shop-more-services.ts');

/* ── every sentence has a box, and the box is on the step the server sends you to ─────────────────────────────── */

test('every refusal the door can show names its box — none falls through to "somewhere"', () => {
  const sentences: Array<[string, string]> = [
    ...Object.entries(OPEN_SHOP_ERRORS).map(([k, v]) => [k, v] as [string, string]),
    ...Object.entries(OPEN_SHOP_ACCOUNT_ERRORS).map(([k, v]) => [k, v] as [string, string]),
    ['terms', TERMS_REQUIRED_MESSAGE],
    ['phoneBox', OPEN_SHOP_PHONE_BOX_ERROR],
  ];
  // The one sentence no box owns: the account could not be created just now — drawn above the button that retries.
  const SUBMIT_ONLY = new Set(['accountFailed']);
  for (const [key, sentence] of sentences) {
    const field = openShopErrorField(sentence);
    if (SUBMIT_ONLY.has(key)) assert.equal(field, 'submit', `${key} claims a box`);
    else assert.notEqual(field, 'submit', `${key} ("${sentence}") has no box — it would float above the button`);
  }
  assert.equal(openShopErrorField(null), null);
  assert.equal(openShopErrorField('something new'), 'submit', 'an unknown sentence must still be SHOWN');
});

test('the box a refusal belongs to is on the step the server redirects to', () => {
  const STEP_OF: Record<string, number> = {};
  for (const m of ACTIONS.matchAll(/redirect\(\s*'\/open-shop\?step=(\d)&error='\s*\+\s*encodeURIComponent\(OPEN_SHOP_ERRORS\.([A-Za-z]+)\)/g)) {
    STEP_OF[m[2]!] = Number(m[1]);
  }
  assert.ok(Object.keys(STEP_OF).length >= 8, 'anti-vacuity: the scan found too few redirects');
  for (const [key, step] of Object.entries(STEP_OF)) {
    const field = openShopErrorField(OPEN_SHOP_ERRORS[key as keyof typeof OPEN_SHOP_ERRORS]);
    assert.ok(field && field !== 'submit', `${key} has no box`);
    assert.equal(OPEN_SHOP_FIELD_STEP[field as keyof typeof OPEN_SHOP_FIELD_STEP], step, `${key}: the server sends step=${step}, its box is on another step`);
  }
});

test('the phone box says the approved sentence, whichever way the number was refused', () => {
  // Words revised by the owner 2026-11-07 (PR #7351): no leading 0 beside the fixed +63.
  assert.equal(OPEN_SHOP_PHONE_BOX_ERROR, 'Use 9XX XXX YYYY, or a landline like 2 8XXX YYYY.');
  assert.doesNotMatch(OPEN_SHOP_ERRORS.contactPhoneNotPh, /09XX/);
  assert.equal(openShopErrorWords(OPEN_SHOP_ERRORS.contactPhoneNotPh), OPEN_SHOP_PHONE_BOX_ERROR);
  assert.equal(OPEN_SHOP_ERRORS.events, 'Pick at least one event.');
  assert.match(PHONE, /state\.state === 'error' \? OPEN_SHOP_PHONE_BOX_ERROR/);
});

/* ── the order: 1 Name · 2 What you do · 3 Where you are · 4 About you · 5 Your account (prototype v16) ──────────── */

// 🔁 RETARGETED 2026-12-01 — owner: the sign-up is TWO steps ("we want to make it simpler" · "just search or search
// manually" · "yes, pin after opening"; prototype `open_shop_two_steps_2026-12-01.html`). Every box the door still asks sits on
// ONE of two panels, pinned by the panel's own `data-open-shop-page`; what moved to after opening is asserted ABSENT.
test('two screens in the approved order — 1 · Your shop, 2 · Your account (owner 2026-12-01)', () => {
  const panel = (p: 'shop' | 'account') => {
    const at = WIZARD.indexOf(`data-open-shop-page="${p}"`);
    assert.ok(at > 0, `no ${p} panel`);
    return WIZARD.slice(at, p === 'shop' ? WIZARD.indexOf('data-open-shop-page="account"') : WIZARD.indexOf('data-open-shop-bar=""'));
  };
  const shop = panel('shop');
  const account = panel('account');
  for (const box of [/name="shop_name"/, /<ServicePicker\b/, /<CityPin\s+key=\{restoredPlace \?\? 'typed'\}\s+located\b/, /<PhoneField\b/, /<InBusinessSinceInput\b/, /<VenueSizeFields\b/]) {
    assert.match(shop, box, `step 1 lost ${box}`);
  }
  assert.match(shop, /id="open-shop-in_business_since_year"/);
  for (const box of [/name="contact_name"|\{nameBox\}/, /name="contact_email"/, /name="password"/, /name=\{TERMS_FIELD\}/, /name="contact_position"/, /<PillSelector<ShopRole>/]) {
    assert.match(account, box, `step 2 lost ${box}`);
  }
  // Moved to after opening — not asked at the door. (CityPin came back for step 1's location on 8 Dec — DECISION_LOG 2026-12-08, “WHERE ARE YOU LOCATED?”.)
  for (const gone of [/<EventTiles\b/, /<ServicesAtEvents\b/, /<ServiceCards\b/, /<FirstCardDraft\b/, /<PlanOnLastScreen\b/, /<FileUpload\b/, /data-onboarding-fact=/]) {
    assert.doesNotMatch(WIZARD, gone, `${gone} is back on the sign-up door`);
  }
  assert.match(read('app/_components/in-business-since-input.tsx'), /name="in_business_since_year"/);
  assert.match(read('app/vendor-dashboard/shop/_components/editable-row.tsx'), /<InBusinessSinceInput\b/, 'Your details draws its own year box again');
  // The ONE dropdown on the door is Door C's coordination service (owner 19 Nov); the role is three chips, not a list.
  assert.equal((WIZARD.match(/<PickMenu\b/g) ?? []).length, 1, 'a second dropdown appeared on the door');
  // PC1 (20 Nov): the "Coordination · Picked" row sits above it — a row, not a second control.
  assert.match(WIZARD, /data-onboarding-coordination="">\s*(?:\{\s*\}\s*)?<span[^>]*data-onboarding-coordination-picked=""[^]*?<\/span>\s*<\/span>\s*<PickMenu\s+label="Your main coordination service"/);
  assert.match(WIZARD, /2: OPEN_SHOP_STEP_HEADS\.account,/);
  // Two segments in the step bar.
  assert.match(WIZARD, /\(\[1, 2\] as Step\[\]\)\.map\(\(n\) => \(\s*<div key=\{n\} className="h-1 flex-1/);
});

test('the server runs the same order, and refuses what the browser refuses', () => {
  const i = (s: string) => {
    const n = ACTIONS.indexOf(s);
    assert.ok(n > 0, `${s} is missing from becomeVendor`);
    return n;
  };
  // 🔁 2026-12-01: step 1's boxes first (name · service · the events it posts · city · number · year), then step 2's
  // (the contact name, the email), then the account is made.
  const order = [
    'OPEN_SHOP_ERRORS.shopName',
    'OPEN_SHOP_ERRORS.service',
    'OPEN_SHOP_ERRORS.events',
    'OPEN_SHOP_ERRORS.extraEvents',
    'openShopLocationError({',
    'OPEN_SHOP_ERRORS.contactPhone',
    'OPEN_SHOP_ERRORS.inBusinessSince',
    'OPEN_SHOP_ERRORS.contactName',
    'await createVendorAccountForShop(',
  ].map(i);
  assert.deepEqual([...order].sort((a, b) => a - b), order, 'becomeVendor checks the fields out of screen order');
  // A posted pin still keeps its rule (an unconfirmed one is refused); a missing pin is not refused (owner 2026-12-01).
  assert.match(ACTIONS, /hasPin: parseCoordPair\(formData\.get\('hq_latitude'\), formData\.get\('hq_longitude'\)\) !== null/);
  assert.match(ACTIONS, /confirmed: formData\.get\('location_confirmed'\) === 'yes'/);
  assert.match(ACTIONS, /if \(locationError\) redirect\('\/open-shop\?step=1&error=' \+ encodeURIComponent\(locationError\)\)/);
  // No events → refused; the silent ['wedding'] fallback is gone.
  assert.match(ACTIONS, /if \(submittedEventTypes\.length === 0\)\s*redirect\('\/open-shop\?step=1&error=' \+ encodeURIComponent\(OPEN_SHOP_ERRORS\.events\)\)/);
  assert.doesNotMatch(ACTIONS, /:\s*\['wedding'\]/, 'an empty event set is quietly turned into weddings again');
});

/* ── step 2: the coordinator door, and every event ticked ─────────────────────────────────────────────────────── */

test('?as=coordinator opens on COORDINATOR_TRADE_SERVICES — read from the constant, never a word search', () => {
  assert.match(PAGE, /coordinator=\{arrivedAs === 'coordinator'\}/);
  assert.match(PICKER, /new Set\(COORDINATOR_TRADE_SERVICES\)/);
  assert.match(PICKER, /COORDINATOR_TRADE_SET\.has\(l\.canonicalService\)/);
  assert.match(PICKER, /Coordination services/);
  assert.match(PICKER, /Not a coordinator\?/);
  assert.match(PICKER, /Search all services/);
  // 🔁 2026-12-01: step 1 is "Your coordination shop", Coordination pre-picked in the ONE dropdown, read from the constant.
  assert.match(WIZARD, /1: coordinator \? OPEN_SHOP_STEP_HEADS\.coordination : OPEN_SHOP_STEP_HEADS\.shop/);
  assert.match(WIZARD, /const set = new Set\(COORDINATOR_TRADE_SERVICES\);/);
  assert.match(WIZARD, /label="Not a coordinator\? Search all services"\s*onClick=\{\(\) => \{\s*setAllServices\(true\);/);
});

// 🔁 RETARGETED 2026-12-01 (owner: "Events you serve · all are ticked by default anyway" moved to after opening): the
// door draws no event tiles; it POSTS every event the main service serves, ticked. The full roster is still the default.
test('every event type starts ticked — the full roster, not the column default', () => {
  assert.match(PAGE, /eventTypeOptions\.map\(\(e\) => e\.key\)/, 'the page no longer hands in the whole roster');
  assert.doesNotMatch(WIZARD, /\['wedding'\]/, 'the wizard falls back to weddings again');
  assert.match(WIZARD, /const roster = eventTypeOptions\.map\(\(e\) => e\.key\);/);
  assert.match(WIZARD, /type="hidden" name="event_types" value=\{k\}/);
});

// 🔁 2026-12-01 (two-step sign-up): the door no longer draws events, so its tiles + per-event chips were deleted
// (`ugat-both-ends`: a component nothing mounts). These assert they stay gone.
test('the event tiles left with the events question (two-step door, owner 2026-12-01)', () => {
  assert.equal(existsSync(join(WEB, 'app/open-shop/_components/event-tiles.tsx')), false, 'the event tiles are back — mount them or delete them');
  assert.doesNotMatch(WIZARD, /<EventTiles\b/);
});

/* ── step 3: the pin's answer is the step's primary action ─────────────────────────────────────────────────────── */

test('"Is this your address?" — the full address, a full-width "Yes, that’s right", the lookup state, the pane', () => {
  assert.match(CITY_PIN, /Is this your address\?/);
  // 🌗 2 Dec 2026: the house pill, not the legacy `.button-primary` (its words went navy on the blue in dark).
  assert.match(CITY_PIN, /className=\{actionButtonClass\('brand', \{ main: true, extra: 'w-full' \}\)\}\s+data-open-shop-yes=""/);
  assert.match(CITY_PIN, /data-open-shop-map-busy=""/);
  assert.match(CITY_PIN, /createPortal\(confirmCard, sideSlot\)/);
  // 🔁 2026-12-01 the pin left the door; 🔁 8 Dec 2026 (DECISION_LOG 2026-12-08, “WHERE ARE YOU LOCATED?”) it is back for "Where are you located?" only — with the
  // card in place under the map (no side pane on the door) and the located flow opted in.
  assert.match(WIZARD, /<CityPin\s+key=\{restoredPlace \?\? 'typed'\}\s+located\b[\s\S]{0,400}sideSlot=\{null\}/);
});

/* ── step 2, v14 → v16: one card per category, the plan explained on Continue, events per service ─────────────── */

test('v16 ① · one plain card per CATEGORY; a blank "Also do …?" row; a dashed "Another category" frame → tile → row', () => {
  // 🔁 2026-12-01: Door B holds ONE main service (owner: "just search or search manually") — the cards are the claim
  // door's (and Shop's) piece now; the wizard must not grow them back.
  assert.doesNotMatch(WIZARD, /<ServiceCards\b/, 'more services can be added at the sign-up door again');
  assert.match(WIZARD, /What do you do\?/);
  // The card is the tier-2 category (the tree's branch), never the group.
  assert.match(CARDS, /categoryId: b\.tileId,\s*categoryLabel: b\.label,/);
  assert.match(CARDS, /buttonText=\{`Also do \$\{remain\.map\(\(x\) => x\.label\)\.join\(', '\)\}\?`\}/);
  assert.match(CARDS, /<PickMenu\b/, 'the blank row is the house dropdown, never a raw <select>');
  assert.match(CARDS, /Every \{cat\} service is on your list/);
  assert.match(CARDS, /data-open-shop-another-category=""[\s\S]{0,200}Another category/);
  // "Another category" never offers a category already on the list, nor a service already picked.
  assert.match(CARDS, /excludeCategories=\{new Set\(byCat\.map\(\(c\) => c\.id\)\)\}/);
  assert.match(CARDS, /excludeServices=\{pickedKeys\}/);
  assert.match(PICKER, /cats: p\.branches\.filter\(\(b\) => !exclude\?\.has\(b\.tileId\)\)/);
  // The card a pick lands in scrolls into view and flashes once.
  assert.match(CARDS, /setFlash\(leaf\.canonicalService\)/);
  assert.match(CARDS, /scrollIntoView\(\{ block: 'center', behavior: 'smooth' \}\)/);
  assert.match(CARDS, /data-\[flash\]:shadow-/);
  // The v8 shapes are gone.
  assert.doesNotMatch(WIZARD + CARDS, /More in \{|A different category|Add another service|Same events as/);
});

test('owner 7 Nov · a category with ONE service adds it on the tap — no drill-in row, no specialty auto-picked', () => {
  const tap = PICKER.slice(PICKER.indexOf('<CategoryTiles'), PICKER.indexOf('const coordinatorView'));
  assert.match(tap, /if \(only && only\.length === 1 && offered\(only\[0\]!\)\) \{[\s\S]*?onPick\(only\[0\]!\);\s*return;/);
  assert.doesNotMatch(tap, /setPicks|onPicksChange/, 'the tap picks a specialty for them');
});

test('v16 ② → 19 Nov · "Before you continue" sits on the LAST screen, only past Free; its box gates Open my shop', () => {
  // 🚪 SUPERSEDED placement (owner 19 Nov: "the plan sits on this last screen"): the same body, drawn on You're all set.
  // 19 Nov fix (PB5): "I understand how this works." is on the last screen for EVERY new shop — inside the plan when the
  // picks are past Free, on its own (`PlanAgree`) when they are not — and it gates Open my shop either way.
  // 🔁 2026-12-01 (two steps): ONE main service always fits Free, so the sign-up door draws no plan and asks no "I
  // understand" — and the server never required one. The claim door keeps the shipped sheet (asserted below).
  assert.doesNotMatch(WIZARD, /PlanOnLastScreen|PlanAgree|PLAN_AGREE_ERROR|planAgreed/, 'a plan question is back on the sign-up door');
  assert.doesNotMatch(ACTIONS, /PLAN_AGREE|plan_agree/, 'the server asks for a plan agreement the door no longer draws');
  assert.match(SHEET, /export function PlanAgree\(/);
  assert.match(SHEET, /Before you continue/);
  assert.match(SHEET, /tip\.ladder\.map\(/);
  assert.match(SHEET, /export function PlanOnLastScreen/);
  // The claim door still draws it as its own slide, and the shipped Sheet still holds it there.
  assert.match(SHEET, /<Sheet open=\{open\}/);
  // No number or peso typed on this screen — the ladder is TIER_CAPS'.
  assert.doesNotMatch(SHEET + CARDS, /₱|\b\d+ (categories|per category|km)\b/);
  assert.match(METER, /export function planLadder\(\)/);
  // The one-line hint + ⓘ stays inline under the cards.
  assert.match(CARDS, /What each plan adds shows before you continue\./);
});

test('v16 ③ · specialties compile: picks in ink + "+ Add" when closed, every chip + Done when open, one open at a time', () => {
  assert.match(CARDS, /summary\.join\(' · '\)/);
  // v18/v19 BUTTON_RULE — pills by meaning, never text links: grey "+ Add" / "+ Specialties (optional)" when closed;
  // open = every chip + one fit row of ⌃ grey · Remove red · ✓ Done green.
  assert.match(CARDS, /<ActionButton tone="neutral" icon=\{Plus\} label="Add"/);
  assert.match(CARDS, /<ActionButton tone="neutral" icon=\{Plus\} label=\{`\$\{word\} \(optional\)`\}/);
  assert.match(CARDS, /<ActionButton tone="ok" icon=\{Check\} label="Done"/);
  assert.match(CARDS, /<ActionButton tone="danger" icon=\{Trash2\} label="Remove"/);
  // 🔁 2026-12-01: specialties moved to after opening (prototype "Years in business, specialties, extra categories") —
  // the sign-up door asks none; the claim door still does, through the same loader.
  assert.doesNotMatch(WIZARD, /openSpecialty|SPECIALTIES_FIELD/, 'specialties are back on the sign-up door');
  // From the shipped refinement schema, written through the ONE merge.
  // Ruling 5820: the read moved to the ONE loader every picker door shares; the page calls it.
  assert.match(PAGE, /getServicePickerSpecialties\(supabase, serviceTree\)/);
  assert.match(read('lib/service-picker-tree.server.ts'), /fetchCategoryChipRefinementsMany\(/);
  assert.match(ACTIONS, /await mergeServiceRefinements\(admin, vendorProfileId as string, svc, fd, admin\)/);
});

test('v16 ④ → v19 · under each ticked event, ONLY the services it takes as chips; none on → refused', () => {
  // v19 (owner 7 Nov): no greyed chips, no "isn't offered" lines; the count is of the offered ones.
  assert.equal(existsSync(join(WEB, 'app/open-shop/_components/services-at-events.tsx')), false, 'the per-event chips are back — mount them or delete them');
  // 🔁 2026-12-01: the per-event choices moved to after opening — the door asks none.
  assert.doesNotMatch(WIZARD, /serviceOnNoEvent|<ServicesAtEvents\b/, 'per-event services are back on the sign-up door');
  // The server keeps each service's own events and refuses one on no event.
  assert.match(ACTIONS, /parseEventListField\(formData\.get\(MAIN_SERVICE_EVENTS_FIELD\)\)/);
  assert.match(ACTIONS, /if \(!ev\) redirect\('\/open-shop\?step=1&error=' \+ encodeURIComponent\(OPEN_SHOP_ERRORS\.extraEvents\)\)/);
  assert.equal(OPEN_SHOP_ERRORS.extraEvents, 'Pick at least one event for each service.');
});

test('v16 ⑤ · three equal buttons; Email opens email + password in place with ONE hint; the leak check speaks on submit', () => {
  // 🚪 SUPERSEDED (owner "approve!" on P2/PB2, 19 Nov — "Email boxes show at once"): Google · Apple, "or", then the
  // email and password boxes, all drawn together — no "Continue with Email" button to open them.
  assert.match(WIZARD, /<OAuthButtonRow next="\/open-shop"[\s\S]{0,400}data-open-shop-or=""/);
  assert.doesNotMatch(WIZARD, /\{OAUTH_VERB\} Email/);
  assert.match(WIZARD, /<PasswordField\s+id="open-shop-password"\s+mode="new"\s+quiet\b/);
  // v19 — the ONE rule line is the field's own (`QuietRule`), drawn only once the box holds something.
  assert.doesNotMatch(WIZARD, /open-shop-password-hint/, 'a second, static hint came back');
  assert.doesNotMatch(WIZARD, /or with email/, 'the "or with email" divider is back');
  assert.match(WIZARD, />\s*Open my shop\s*<\/SubmitButton>/); // PB5's button word
});

test('the door never refuses a service for the plan, and writes each one’s events to vendor_coverages', () => {
  assert.match(ACTIONS, /await insertCoverage\(admin, vendorProfileId as string, \{ \.\.\.row, faiths: \[\] \}\)/);
  assert.doesNotMatch(ACTIONS, /addCoverageForCardKind|parentCategories/, 'a plan cap reached the door');
  // Coverages first, the profile patch last — the patch keeps index 0 the coarse category.
  assert.ok(ACTIONS.indexOf('await insertCoverage(') < ACTIONS.indexOf(".update(patch)"));
  assert.match(METER, /by\.length <= caps\.parentCategories && list\.length <= caps\.serviceCardsTotal/);
  assert.doesNotMatch(METER, /parentCategories:\s*\d|serviceCardsTotal:\s*\d/, 'a plan number is typed into the meter');
  // 🔁 2026-12-01: the sign-up door names no plan — after the pick it says only "You can add more services after."
  assert.doesNotMatch(WIZARD, /data-open-shop-plan-hint/, 'the plan hint is back on the sign-up door');
  assert.match(WIZARD, /You can add more services after\./);
  // The lab never ships.
  assert.match(LAB, /if \(process\.env\.NODE_ENV === 'production'\) notFound\(\);/);
});

/* ── errors under their box; the stale build; the sign-in pane ────────────────────────────────────────────────── */

test('no banner at the top — each error is drawn under its box and tied to it', () => {
  assert.doesNotMatch(WIZARD, /\{banner && !taken &&/, 'the top banner is back');
  assert.match(WIZARD, /id=\{`open-shop-err-\$\{field\}`\}/);
  for (const f of ['shop_name', 'contact_name', 'contact_email', 'password']) {
    assert.match(WIZARD, new RegExp(`aria-describedby=\\{describedBy\\('${f}'[,)]`), `${f} is not tied to its error`);
  }
  // 🔁 8 Dec 2026 (DECISION_LOG 2026-12-08, “WHERE ARE YOU LOCATED?”): the place is CityPin's; its refusal is drawn right under it, by CityPin.
  assert.match(WIZARD, /error=\{errorFor\('location'\)\}/);
  assert.match(CITY_PIN, /aria-describedby=\{error \? 'open-shop-err-location' : undefined\}/);
});

test('a page left open across a deploy: the button becomes "Tap Reload to keep going", the draft parked first', () => {
  const hook = read('app/open-shop/_components/use-stale-build.ts');
  assert.match(hook, /shouldOfferReload\(LOADED_BUILD_VERSION, serving\)/);
  assert.match(hook, /fetch\('\/api\/health'/);
  assert.match(WIZARD, /Tap Reload to keep going/);
  const reload = WIZARD.slice(WIZARD.indexOf('const reloadKeepingDraft'), WIZARD.indexOf('const restoredRef'));
  assert.ok(reload.indexOf('saveDraft({ reload: true })') < reload.indexOf('window.location.reload()'), 'the reload runs before the draft is parked');
});

test('"Sign in" opens the ONE sign-in panel as the third pane (SidePanel ≥768, sheet on a phone), in place', () => {
  // One login everywhere (owner-locked 2026-07-18; seam-invariants "there is exactly one sign-in panel"): the door
  // does not get its own copy — it asks the shipped panel for its pane mode.
  assert.match(WIZARD, /<SignInHereLink href=\{signInHref\} pane\b/);
  assert.match(LINK, /openSignIn\(pane \? \{ pane: true \} : undefined\)/);
  assert.match(PANE, /if \(options\.pane\) \{[\s\S]*?<SidePanel[\s\S]*?size="wide"[\s\S]*?phone="sheet"/);
  assert.match(PANE, /router\.refresh\(\)/);
  // In place: the panel's ONLY push is to the profile page a `/` sign-in is handed (22 Nov 2026, "start on their
  // profile page" — lib/a-sign-in-starts-on-the-profile-page.test.ts). The open-shop door's `next` is never `/`, so
  // here it still only refreshes.
  assert.deepEqual(PANE.match(/router\.push\([^)]*\)/g) ?? [], ['router.push(landing)']);
});
