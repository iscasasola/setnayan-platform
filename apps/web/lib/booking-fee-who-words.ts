/**
 * WHO PAYS THE BOOKING FEE, IN WORDS — the ONE place every page quotes.
 *
 * ⚖ OWNER 9 Dec 2026 (specs DECISION_LOG "BOOKING FEE — ALL NINE RECOMMENDATIONS APPROVED", 7): *a booking a verified
 * shop brings is always free, every time.* It replaces the 16 Nov rule (the first supplier to bring the event, or a new
 * client for a number of months), so no sentence names "first", an event's one free place, or a length of time any more.
 * A booking is FREE when
 *   · a VERIFIED shop brought the client (its invite, booking QR, shortlist QR or own link) before Setnayan showed them
 *     the shop, whoever the event is for (24 Dec 2026), or
 *   · the couple's own Suppliers › Find invite created the shop, on a "For you" event.
 * Every other booking carries the fee. The bill itself is `booking_fee_attribution_for` + `booking_fee_import_is_free`
 * (SQL, migration 20271393170031); these words must say what they do — change both together.
 * ⚠ No price here, ever: the rate is read from the admin fee table where a sentence shows it.
 * 🔒 lib/no-fee-wording.test.ts · lib/the-fee-words-match-the-rule.test.ts
 */

/** The free booking, on every public page and in the app. */
export const SUPPLIER_FREE_BOOKING_LINE = 'Bring your own client and they book you free, every time.';

/** Who the free booking is for. A public page that promises the free booking to a supplier says this right after it. */
export const FEE_FREE_VERIFIED_ONLY = 'Verified shops only.';

/** The full rule, to a supplier (second person): the line above, then the verified-only fact (99b6ab50). */
export const FEE_FREE_RULE = `${SUPPLIER_FREE_BOOKING_LINE} ${FEE_FREE_VERIFIED_ONLY}`;

/** The same rule in Tagalog, for the Tagalog feature pages. */
export const FEE_FREE_RULE_TL =
  'Kapag ikaw ang nagdala ng kliyente, libre ang booking nila sa iyo, sa bawat pagkakataon. Para lang sa verified na shops.';

/** The same rule about a supplier (third person) — help, SEO answers, llms.txt. */
export const FEE_FREE_RULE_THIRD =
  "A verified supplier's booking is free every time the supplier brings the client to Setnayan.";

/** What sits behind the rule's ⓘ in the supplier's own app — the one case that surprises people. */
export const FEE_FREE_DETAIL =
  'If they first found your shop on Setnayan, the usual fee applies, even when you invite them later.';

/** The full rule with that detail — the SUPPLIER'S OWN APP AND RECEIPTS (the notice before Agree, the Booking fees page). */
export const FEE_FREE_RULE_IN_APP = `${FEE_FREE_RULE} ${FEE_FREE_DETAIL}`;

/** Where a sentence used to say "only on couples Setnayan brings you". Second person. */
export const FEE_SCOPE = 'unless you bring the client';

/** The same, third person ("…a supplier pays a booking fee, unless…"). */
export const FEE_SCOPE_THIRD = 'unless the supplier brings the client';

/** The /for-suppliers fee part's rule line (the 23 Nov redesign's place, the 9 Dec rule's words). */
export const FEE_OWN_CLIENT_LINE = `Free for the clients you bring. ${FEE_FREE_VERIFIED_ONLY}`;

/** The short chip. */
export const FEE_FREE_CHIP = 'Bring your own client and your booking is free';
