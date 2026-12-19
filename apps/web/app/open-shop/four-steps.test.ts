/**
 * GUARD — every server rejection must name the step that owns the field.
 *
 * Owner 2026-08-10 restructured onboarding into four steps, one question each.
 * The wizard holds all four on ONE always-mounted form and nothing is written
 * until the final submit — so if the server rejects a field and does not say
 * WHICH step it belongs to, the wizard remounts at step 1 and **silently
 * discards everything typed on later steps**.
 *
 * 🔑 THE COST OF GETTING THIS WRONG QUADRUPLED WITH THE RESTRUCTURE. Under two
 * steps a mis-pointed rejection threw away one screen. Under four, a step-4
 * rejection landing on step 1 throws away three — including the map pin, which
 * is the most effortful thing on the whole flow.
 *
 * 🔁 RETARGETED 2026-12-01 — owner: *"we want to make it simpler"* (two steps: 1 · Your shop · 2 · Your account; prototype
 * `open_shop_two_steps_2026-12-01.html`). The rule this file holds is unchanged — a refusal lands on the screen that
 * holds its box — and the map below now names the TWO steps.
 *
 * It is guarded by reading the source rather than by running the action because
 * `becomeVendor` calls `redirect()`, which throws a Next.js control-flow signal;
 * asserting on that is asserting on a framework internal. The mapping is a flat,
 * literal fact in the file — the right shape to read directly.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { OPEN_SHOP_STEP_COUNT, refusalStep } from '../../lib/open-shop-error-field';

const ACTIONS = readFileSync('app/open-shop/actions.ts', 'utf8');
const WIZARD = readFileSync('app/open-shop/_components/open-shop-wizard.tsx', 'utf8');
const PAGE = readFileSync('app/open-shop/page.tsx', 'utf8');
// The city + address inputs live in CityPin, not the wizard — a field the
// wizard validates may legitimately be rendered by a child component.
const CITY_PIN = readFileSync('app/open-shop/_components/city-pin.tsx', 'utf8');
// ☎ The number box moved into its own component (A7, 2026-11-06) — it renders `contact_phone` as a hidden E.164 input.
const PHONE_FIELD = readFileSync('app/open-shop/_components/phone-field.tsx', 'utf8');
// 🗓 The year box is the ONE shared with Your details (owner 1 Dec 2026, "Ask it in signup") — it renders `in_business_since_year`.
const SINCE_FIELD = readFileSync('app/_components/in-business-since-input.tsx', 'utf8');
// 📏 The room boxes are the ONE set shared with Your details — `box('venue_width_m', …)` posts `name={name}`.
const ROOM_FIELDS = readFileSync('app/_components/venue-size-fields.tsx', 'utf8').replace(/box\('([a-z_]+)'/g, 'name="$1"');
// The account-creation refusals (owner 2026-09-22) live in a pure module; its
// catalogue keys are read so a NEW refusal there cannot ship without a step here.
const ACCOUNT_MODULE = readFileSync('lib/open-shop-account.ts', 'utf8')
  .split('OPEN_SHOP_ACCOUNT_ERRORS = {')[1]!
  .split('} as const;')[0]!;

/** Which step each shared error string belongs to. */
const OWNS: Record<string, number> = {
  shopName: 1,
  logo: 1,
  slugShape: 1,
  slugTaken: 1,
  // 🚪 RE-ORDERED 2026-11-19 (owner, supplier onboarding "BOTH DOORS APPROVED"): 1 · Open your shop (the name AND the
  // main service, one screen) · 2 · Create your account (SECOND) · 3 · Check your shop (a sheet per fact) · 4 · the
  // first card · 5 · You're all set. A refusal lands on the screen whose list holds its box, and that box's sheet opens.
  service: 1,
  // 🔁 2026-12-01: the two-step door posts the events itself (all ticked) — a refusal about them is step 1's, under
  // "What do you do?" (the main service decides which events it can serve).
  events: 1,
  extraEvents: 1,
  // The city is on step 1 (the pin moved to after opening — owner 2026-12-01).
  locationPin: 1,
  locationConfirm: 1,
  locationCity: 1,
  // The contact name is the account's (or the Email way's "Your name") — step 2, Your account.
  contactName: 2,
  contactPhone: 1,
  // Owner-locked 2026-08-10: the number must belong to where the shop is. Same
  // screen as the number itself — a refusal that sends someone to a different
  // screen than the box it is about is a refusal they cannot act on.
  contactPhoneNotPh: 1,
  // 🗓 "Add the year you started." (owner 1 Dec 2026, "Ask it in signup") — step 1, Your shop.
  inBusinessSince: 1,
  // 📏 "Add your room’s width and length." (controller 1 Dec 2026) — a venue's room, step 1.
  venueSize: 1,
  contactEmail: 2,
  // The account screen is SECOND: every refusal about the password or the email's account belongs to the screen that
  // asked for them. lib/open-shop-account.ts owns these strings; the step is owned HERE.
  password: 2,
  passwordLeaked: 2,
  blacklisted: 2,
  emailTaken: 2,
  // No box owns it — drawn above the button that retries, which is on the last screen (step 2 since 2026-12-01).
  accountFailed: 2,
  // "Pick how you’ll sign in." — the browser's own (the account screen's three buttons); the server never sends it.
  way: 2,
};

test('META: every error the action redirects with is accounted for here', () => {
  // Without this, a NEW rejection could be added with no step and this suite
  // would keep passing — it would simply never look at it.
  // Both catalogues: the wizard's field errors and the account-creation errors.
  // A `decision.error` / `created.error` redirect carries its step from the pure
  // module, so the catalogue scan below also covers the strings that module
  // hands the action, by reading the module's own key list.
  const used = new Set([
    ...[...ACTIONS.matchAll(/OPEN_SHOP_ERRORS\.([A-Za-z]+)/g)].map((m) => m[1]!),
    ...[...ACTIONS.matchAll(/OPEN_SHOP_ACCOUNT_ERRORS\.([A-Za-z]+)/g)].map((m) => m[1]!),
    ...[...ACCOUNT_MODULE.matchAll(/^  ([A-Za-z]+):\s*$|^  ([A-Za-z]+): '/gm)].map((m) => (m[1] ?? m[2])!),
  ]);
  const unmapped = [...used].filter((k) => !(k in OWNS));
  assert.deepEqual(
    unmapped,
    [],
    `these rejections have no step in this test: ${unmapped.join(', ')} — add them, ` +
      'or a vendor gets bounced to step 1 and loses everything they typed after it',
  );
});

test('each rejection carries the step that owns its field', () => {
  const wrong: string[] = [];
  for (const [key, step] of Object.entries(OWNS)) {
    const re = new RegExp(
      `redirect\\(\\s*'/open-shop\\?([^']*)'\\s*\\+\\s*encodeURIComponent\\(OPEN_SHOP_(?:ACCOUNT_)?ERRORS\\.${key}\\)`,
    );
    const m = re.exec(ACTIONS);
    if (!m) continue; // not every string is used on a redirect path
    const qs = m[1]!;
    if (!qs.includes(`step=${step}`)) {
      wrong.push(`${key}: expected step=${step}, redirect carries "${qs}"`);
    }
  }
  assert.deepEqual(
    wrong,
    [],
    'a rejection points at the wrong step — the vendor lands on a screen that ' +
      'does not contain the field being complained about, and loses the ones ' +
      `after it:\n  ${wrong.join('\n  ')}`,
  );
});

test('the page accepts every step the action can send', () => {
  // The other half: if the page only parsed some steps, a redirect naming another would silently fall back to step 1.
  // 🔁 2026-12-01: two steps — the page clamps whatever `?step=` says through the ONE step rule (`refusalStep`), so an
  // older page's 3 · 4 · 5 (and the account module's 5) lands on the last step, never on step 1.
  assert.match(PAGE, /initialStep=\{refusalStep\(null, Number\(step\) \|\| undefined\)\}/, 'page.tsx no longer parses ?step= through refusalStep');
  assert.equal(refusalStep(null, 1), 1);
  assert.equal(refusalStep(null, 2), 2);
  for (const n of [3, 4, 5]) assert.equal(refusalStep(null, n), 2, `step=${n} must land on the last step`);
  assert.equal(refusalStep(null, undefined), 1);
});

test('the wizard renders exactly two screens, and only the last one submits', () => {
  // 🚪 1 Dec 2026: 1 · Your shop · 2 · Your account.
  for (const gate of ["step === 1 ? `space-y-5 ${slide}` : 'hidden'", "step === ACCOUNT_STEP ? `space-y-5 ${slide}` : 'hidden'"]) {
    assert.ok(WIZARD.includes(gate), `the screen gated by ${gate} is missing`);
  }
  assert.match(WIZARD, /const ACCOUNT_STEP: Step = 2;/);
  assert.equal(OPEN_SHOP_STEP_COUNT, 2);
  for (const gone of ['CHECK_STEP', 'CARD_STEP', 'TOTAL_STEPS', 'step === 3']) {
    assert.ok(!WIZARD.includes(gone), `a third screen (${gone}) is back on the two-step door`);
  }
  // A SubmitButton on step 1 would post a half-filled form. It must sit in the `step < ACCOUNT_STEP ? … : …` false
  // branch — i.e. after the Continue.
  const cont = WIZARD.indexOf('step < ACCOUNT_STEP ? (');
  const submit = WIZARD.indexOf('<SubmitButton');
  assert.ok(cont !== -1 && submit > cont, 'the submit button is not gated behind the last step');
});

test('the removed chrome has not crept back', () => {
  // Owner: "remove these kind of details: (less is more)". Comments are stripped
  // first — the tombstones naming what was removed must not fail their own rule.
  // JSX comments, /* block */ comments AND /** docblocks */ all come out. The
  // tombstones deliberately NAME what was removed; a rule that failed on its own
  // explanation would push the next person to delete the explanation.
  const visible = WIZARD.replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');
  for (const gone of ['Free during launch', 'How couples reach you', 'Step {step} of']) {
    assert.ok(!visible.includes(gone), `"${gone}" is back on the form`);
  }
  assert.ok(!/from 'lucide-react';[\s\S]{0,80}Store/.test(WIZARD), 'the shop icon is back');
});

test('🔴 the form ref is ATTACHED, not just declared', () => {
  // THIS SHIPPED BROKEN. `validateStep` reads steps 3 and 4 off `formRef` by
  // field name. The ref was declared and read but never attached to the <form>,
  // so `formRef.current` was null, every read returned '', and step 3 refused a
  // name that was plainly in the box. The vendor could not continue AT ALL.
  //
  // 🔑 IT FAILED SILENTLY IN THE WORST WAY: optional chaining meant no crash, no
  // console error, and a validation message that named a real field — so it read
  // as "the form is being strict", not "the form is broken". tsc is happy with a
  // declared-and-unused ref, and eslint is too.
  assert.ok(
    /ref=\{formRef\}/.test(WIZARD),
    'formRef is not attached to the <form>. validateStep reads every step-3 and ' +
      'step-4 field through it, so without this the wizard rejects correctly ' +
      'filled fields and nobody can finish onboarding.',
  );
  // And it must be on the FORM, not on some other element — a ref attached to a
  // <div> types fine here and still returns null from `.elements`.
  const formTag = WIZARD.slice(WIZARD.indexOf('<NotThroughForm'), WIZARD.indexOf('<NotThroughForm') + 240);
  assert.ok(
    formTag.includes('ref={formRef}'),
    'formRef is attached somewhere, but not to the <form> element itself',
  );
});

test('every field validateStep asks for actually exists on the form', () => {
  // The other half of the same failure: a ref that IS attached still returns
  // undefined for a name nobody rendered — a rename of `contact_phone` would
  // reintroduce the identical dead end, one field at a time.
  // 🔁 2026-12-01: the two-step wizard reads every box through `readBox` / `boxEl` (one name each).
  const asked = [...WIZARD.matchAll(/(?:readBox|boxEl)\('([a-z_]+)'\)/g)].map((m) => m[1]!);
  assert.ok(asked.length >= 3, `validateStep reads suspiciously few fields: ${asked}`);
  const missing = asked.filter((n) => !new RegExp(`name="${n}"`).test(WIZARD + CITY_PIN + PHONE_FIELD + SINCE_FIELD + ROOM_FIELDS));
  assert.deepEqual(
    missing,
    [],
    `validateStep reads fields that no input renders: ${missing.join(', ')} — ` +
      'the value comes back undefined and the step can never pass',
  );
});

test('the error banner can be CLEARED — one value, not two', () => {
  // 🪤 The banner used to render `stepError ?? error`, where `error` is a bare
  // prop fed from `?error=` that nothing can clear. A vendor bounced by the
  // server, who then fixed the field and passed the step, watched the identical
  // red sentence stay on screen — indistinguishable from still being refused.
  //
  // Reintroducing the fallback is a one-character-looking change (`??`) that
  // silently restores a message the vendor can never get rid of, so it is pinned
  // rather than left to review.
  const visible = WIZARD.replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');
  assert.ok(
    !/stepError\s*\?\?\s*error/.test(visible),
    'the banner falls back to the un-clearable `error` prop again',
  );
  assert.ok(
    /useState<string \| null>\(error \?\? null\)/.test(visible),
    'the banner is no longer SEEDED from the server error — a server rejection ' +
      'would arrive with nothing shown at all, which is worse than a stale one',
  );
});

test('the refusal names the field the vendor can actually see', () => {
  // Owner 2026-08-10: "we only ask Your name." A refusal that names a box which
  // is not on screen reads as the form rejecting the wrong thing.
  const VALIDATION = readFileSync('lib/open-shop-validation.ts', 'utf8');
  assert.ok(
    !/contactName:\s*'Add the owner name\.'/.test(VALIDATION),
    'the refusal says "owner name" while the field is labelled "Your name"',
  );
  // The asterisks left the labels with the 2026-11-06 redesign (the prototype draws none) — the label itself stays.
  // 🔁 2026-12-01: the box is drawn by the step's own `label()` helper.
  const label = /label\('Your name', 'open-shop-contact_name'\)/.test(WIZARD);
  assert.ok(label, 'the field label changed — re-check that the refusal still matches it');
});

test('🔴 Enter cannot submit the form', () => {
  // Owner 2026-08-10: "when i tried searching on the map and pressed enter, it
  // just completed without me seeing if the address was correct." A form
  // implicitly submits on Enter, and with all four steps on ONE form the submit
  // button is the LAST step's — so Enter in the address box created the shop.
  assert.ok(
    /onKeyDown=\{onFormKeyDown\}/.test(WIZARD),
    'the form no longer intercepts Enter — pressing it in any text field will ' +
      'submit and create the shop, at whatever address is on screen',
  );
  assert.ok(
    /if \(e\.key !== 'Enter'\) return;[\s\S]{0,400}e\.preventDefault\(\)/.test(WIZARD),
    'the Enter handler no longer calls preventDefault — implicit submission is back',
  );
  // And it must NOT advance past the last step, or Enter becomes the submit
  // button again by another route.
  assert.ok(
    // 🚪 19 Nov: Enter advances only BEFORE the first card (its three ways are buttons), never on the last screen.
    // 🔁 2026-12-01: two steps — Enter advances from step 1 only, never on the account step (the submit's screen).
    /if \(step < ACCOUNT_STEP\) (?:next|go)\(\)/.test(WIZARD),
    'the Enter handler advances unconditionally — on the last step that is a submit',
  );
});

// 🔁 RETARGETED 2026-12-01 — owner: "yes, pin after opening. build it". The door no longer draws the map, so the
// "confirm the guessed pin" rule is no longer asked HERE; what remains is that the door delegates to the tested rule
// (`openShopLocationError`, lib/open-shop-location-gate.test.ts) in BOTH halves — and that rule still refuses an
// unconfirmed pin whenever one IS posted. CityPin (still the dashboard's address editor) keeps its own guards below.
test('the door delegates "where" to the tested rule, in the browser and on the server', () => {
  // 🔁 8 Dec 2026 (DECISION_LOG 2026-12-08, “WHERE ARE YOU LOCATED?”): the located CityPin reports the pin and the yes; the same rule refuses an unconfirmed one.
  assert.match(WIZARD, /openShopLocationError\(\{ hasPin: located\.hasPin, confirmed: located\.confirmed, city \}\)/, 'the wizard no longer delegates the place to the tested rule');
  assert.match(ACTIONS, /const locationError = openShopLocationError\(\{[\s\S]{0,200}confirmed: formData\.get\('location_confirmed'\) === 'yes'/, 'the server no longer runs the door rule');
  assert.ok(/location_confirmed/.test(CITY_PIN), 'CityPin no longer emits the confirmation a posted pin is checked against');
});

test('the map repaints when its step becomes visible', () => {
  // All four panels are always mounted; step 4 is display:none until reached.
  // Leaflet measures its container ONCE, so a map created at 0×0 believes it is
  // 0×0 forever — no tiles, no pin, nothing moves. To the vendor that reads as
  // "the map does not update as I type", with no error to explain it.
  assert.ok(
    /invalidateSize/.test(CITY_PIN),
    'CityPin never calls invalidateSize — the map is created inside a hidden ' +
      'panel and will render blank',
  );
  assert.ok(
    /ResizeObserver/.test(CITY_PIN),
    'the invalidateSize call is not driven by a ResizeObserver, so nothing fires ' +
      'it at the moment the panel stops being hidden',
  );
});

test('the confirmation cannot be answered before the lookup replies', () => {
  // 🔴 A DEFECT I SHIPPED, found by an adversarial sweep before the owner hit
  // it. `setPin` is synchronous, so the card used to appear the instant the map
  // was tapped — carrying the PREVIOUS answer, with a live Yes button. Tap it in
  // that window on mobile data and the green tick appeared, then vanished when
  // the lookup landed and cleared `confirmed` over the top. Press "Open my
  // shop" in between and you were refused about a button you had just pressed.
  assert.ok(
    /\{pin && !confirmed && !detecting \? \(/.test(CITY_PIN),
    'the confirmation card renders while the lookup is still running — a tap on it ' +
      'answers a question about the previous pin and is then silently undone',
  );
});

test('moving the pin voids the old agreement BEFORE anything is awaited', () => {
  // The other half. Clearing after the await is what created the window; the
  // moment the place changes there is nothing left to have agreed to.
  const body = CITY_PIN.slice(
    CITY_PIN.indexOf('const resolve = async'),
    CITY_PIN.indexOf('await detectShopCity'),
  );
  assert.ok(
    /setConfirmed\(false\);/.test(body),
    'the confirmation is cleared only after the network call — that is the race',
  );
  assert.ok(
    /setProposed\(null\);/.test(body),
    'the previous answer is left on the card during the lookup',
  );
});

test('a slow reply for an older pin cannot overwrite a newer one', () => {
  assert.ok(
    /const seq = \(resolveSeq\.current \+= 1\);/.test(CITY_PIN) &&
      /if \(seq !== resolveSeq\.current\) return;/.test(CITY_PIN),
    'pin resolutions have no generation token — the spot tapped first can win over ' +
      'the spot tapped second',
  );
});

test('the action forwards the pure module’s step, never a hard-coded one, for account refusals', () => {
  // `decideOpenShopAccount` and `createVendorAccountForShop` each return the step
  // that owns the refused field (executed by lib/open-shop-account.test.ts). The
  // action must carry THAT step into the redirect — a literal here would let the
  // module say 4 while the wizard lands on 3.
  assert.match(ACTIONS, /redirect\(`\/open-shop\?step=\$\{decision\.step\}&error=` \+ encodeURIComponent\(decision\.error\)\)/);
  // `&taken=1` (A8, 2026-11-06) rides between them when the module says the email has an account — the step is
  // still the module's own.
  assert.match(
    ACTIONS,
    /redirect\(`\/open-shop\?step=\$\{created\.step\}\$\{takenParam\}&error=` \+ encodeURIComponent\(created\.error\)\)/,
  );
});

test('signed out, the wizard asks for a password and the agreement on the account screen — and only then', () => {
  // Both live INSIDE the `guest` gate: a signed-in vendor is never asked to agree
  // again or to choose a password for an account they already have.
  const pw = WIZARD.indexOf('name="password"');
  assert.notEqual(pw, -1, 'no password field');
  // 🔁 2026-12-01: the Email way's boxes (name · email · password) sit in ONE guest-gated block.
  assert.ok(/\{guest \? \([^]{0,400}?<div className=\{taken \? 'hidden' : 'space-y-4'\} data-open-shop-email-way=""[^]*?name="password"/.test(WIZARD), 'the password field is not gated on `guest`');
  // 🚪 19 Nov: the account screen is SECOND, so the box sits in its panel (hidden, still MOUNTED, once they move on —
  // the one submit is on the last screen and must still post it).
  assert.ok(/\{guest \? \(\s*<div className="max-w-\[620px\] space-y-1">[^]*?name=\{TERMS_FIELD\}/.test(WIZARD), 'the terms box is not gated on `guest`');
  const accountPanel = WIZARD.indexOf("step === ACCOUNT_STEP ? `space-y-5 ${slide}` : 'hidden'");
  const terms = WIZARD.indexOf('name={TERMS_FIELD}');
  const bar = WIZARD.indexOf('data-open-shop-bar=""');
  assert.ok(accountPanel !== -1 && accountPanel < terms && terms < bar, 'the terms box is not on the account screen');
  // and the box is UNTICKED — no defaultChecked anywhere near it (clickwrap, CTRL-B3)
  const termsBlock = WIZARD.slice(WIZARD.indexOf('name={TERMS_FIELD}'), WIZARD.indexOf('name={TERMS_FIELD}') + 200);
  assert.equal(termsBlock.includes('defaultChecked'), false, 'the agreement is pre-ticked');
});
