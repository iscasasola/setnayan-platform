/**
 * Shared validation contract for the /open-shop vendor wizard.
 *
 * WHY THIS FILE EXISTS: step 2 of the wizard had ZERO client validation while
 * the server rejected three of its fields. A blank phone or `juan@gmail`
 * reached the server, which redirected to `?error=`, and the wizard remounted
 * at STEP 1 with every step-2 value gone — none of them had ever been written
 * to the DB that the `defaults` prop reads from. The vendor retyped everything.
 *
 * Client and server now import the SAME regex and the SAME strings, so they
 * cannot drift into disagreeing about what "valid" means — which is the failure
 * mode that turns a client gate into a second bug rather than a fix.
 *
 * Kept out of `actions.ts` deliberately: that module is `'use server'`, so it
 * may only export async functions.
 */

/**
 * Is the shop logo required to FINISH registration?
 *
 * FALSE since 2026-07-21 (owner decision 4: "shop logo is only required before
 * verification. starting your shop can start as name, next is completing the
 * profile, then verification."). This softens iteration 0022 § 2.1b from
 * mandatory-at-registration to mandatory-before-verification.
 *
 * The requirement did NOT disappear — it MOVED one stage later. The logo is
 * still all of:
 *   • a `businessProfileChecklist` item (lib/vendor-profile.ts) — so it is
 *     counted in the My Shop completeness ring and named, by label, in the
 *     itemised checklist the vendor sees;
 *   • required to SUBMIT for verification, via `verificationSubmitMissing`
 *     (lib/vendor-verification.ts), which gates on that checklist's `complete`;
 *   • required to PUBLISH, via the save-time gate in
 *     app/vendor-dashboard/actions.ts.
 *
 * Both the client wizard and the `becomeVendor` server action read THIS
 * constant, so the two layers cannot drift into disagreeing about whether the
 * logo is required — the exact bug class this module exists to prevent.
 *
 * Typed `boolean` (not the literal `false`) on purpose: the call sites stay
 * real branches rather than being narrowed away, so flipping this one value is
 * all it takes to restore the old rule.
 */
export const OPEN_SHOP_LOGO_REQUIRED: boolean = false;

/**
 * What the logo step SAYS while the logo is not required here — the label beside
 * "Shop logo" and the line under the upload. ONE pair, so the two cannot disagree.
 *
 * 🔑 THEY DID (live check 2026-10-23): the label said "optional" and the line said
 * "Needed before your shop is approved". Both halves were partly true and read as a
 * contradiction. The rule (owner decision 4, 2026-07-21; `open-shop-logo-gate.test.ts`):
 * not needed to OPEN the shop; needed before VERIFICATION — the logo is a
 * business-profile checklist row and `verificationSubmitMissing` refuses to submit
 * the papers while the profile is incomplete. So: "can wait", and the one thing it
 * waits for, named in the dashboard's own words ("Get verified").
 * Held by app/open-shop/the-logo-step-says-one-thing.test.ts.
 */
export const LOGO_LATER = {
  label: 'can wait',
  hint: 'You’ll need it to get verified — add it now or later.',
} as const;

/** Light email shape check — enough to keep obviously-broken strings out. */
export const OPEN_SHOP_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidOpenShopEmail(raw: string): boolean {
  const t = raw.trim().toLowerCase();
  return t.length > 0 && t.length <= 254 && OPEN_SHOP_EMAIL_RE.test(t);
}

/**
 * The exact copy the server redirects with. The client renders these verbatim
 * so a vendor never sees two different sentences for the same rejection.
 */
export const OPEN_SHOP_ERRORS = {
  shopName: 'Give your shop a name.',
  // Still the correct sentence if OPEN_SHOP_LOGO_REQUIRED is ever flipped back
  // on; unused by the wizard while the logo is optional at registration.
  logo: 'Add your shop logo.',
  service: 'Pick your primary service.',
  // The address is CHOSEN at onboarding and can never be renamed (owner
  // 2026-08-10), so both refusals have to be actionable in the moment.
  slugShape: 'Your web address needs 3–32 letters, numbers or hyphens.',
  slugTaken: 'That web address is taken — pick another.',
  // The field is labelled "Your name" and is filled from the signed-in
  // account. "Owner name" named a person the vendor cannot see on screen, so
  // a correct refusal read as a refusal of the WRONG box — owner 2026-08-10:
  // "we only ask Your name." The string dates from when the field was called
  // owner name; the label moved and the message did not.
  contactName: 'Add your name.',
  contactPhone: 'Add a contact number.',
  // Owner-locked 2026-08-10: the number must belong to where the shop is. Names
  // both accepted shapes, because "invalid" alone leaves someone re-typing the
  // same number wondering what is wrong with it.
  // Owner 2026-11-07 (PR #7351): the box already shows a fixed +63, so the example never starts with 0 — mobile after
  // +63 is 10 digits, a Metro Manila landline 9.
  contactPhoneNotPh:
    'That doesn’t look like a Philippine number. Use 9XX XXX YYYY, or a landline like 2 8XXX YYYY.',
  contactEmail: 'Add a valid company email.',
  // 🗓 Owner 1 Dec 2026, "Ask it in signup" (DECISION_LOG 48fb86cf): asked on Check your shop, refused when missing —
  // the basic-setup hold counts it, so a shop opened without it is locked out of its own Shop page.
  inBusinessSince: 'Add the year you started.',
  // 📏 A venue's room (controller 1 Dec 2026): the checklist counts it for a venue, so the door requires the pair.
  venueSize: 'Add your room’s width and length.',
  // ⚠ WAS "Add the city you serve." — a coverage question, on a step headed
  // "Where you are", for a box that is checked against the vendor's DTI, BIR
  // and Mayor's Permit and is locked afterwards. It invited "Metro Manila" or a
  // city they travel to into a field that must say where they physically are —
  // and prod already shows a vendor putting the wrong thing in this box.
  locationCity: 'Add the city your business is in.',
  // Owner-locked 2026-08-10: the pin is REQUIRED, and confirming it is what
  // completes the step. Two separate refusals because they are two separate
  // things to do — telling someone to "confirm" when there is nothing on the
  // map yet is a dead end dressed as an instruction.
  locationPin: 'Place your pin on the map — type your address, or tap the map.',
  // Only reachable once a pin exists — a geocode the vendor never looked at.
  locationConfirm: 'Check the address on the map, then tap “Yes, that’s right”.',
  // 🎟 Owner 2026-11-06 ("SUPPLIER SIGN-UP REDESIGN APPROVED", call 3): every event type starts ticked, and at least
  // one must stay — a shop that serves no event would never show to a couple. Refused in the browser AND here.
  events: 'Pick at least one event.',
  // 🧺 Owner 2026-11-06 (prototype v16, "Events you serve"): under each ticked event every picked service is a chip,
  // all on, untick per event — and a service left on for NO picked event is refused (the prototype's `v2e` sentence).
  extraEvents: 'Pick at least one event for each service.',
} as const;

/**
 * The phone sentence UNDER the fixed +63 box on the door (owner 2026-11-06, "SUPPLIER SIGN-UP REDESIGN APPROVED",
 * call 2; words revised 2026-11-07). The box already shows +63, so its own sentence starts at the 9. The shared `contactPhoneNotPh` sentence
 * (with `09XX`) is unchanged everywhere else, including the server's redirect — the door draws THIS one for it.
 */
export const OPEN_SHOP_PHONE_BOX_ERROR = 'Use 9XX XXX YYYY, or a landline like 2 8XXX YYYY.';
