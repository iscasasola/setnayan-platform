/**
 * Booking-Fee send-gate RULES — pure + env-driven, NO database, NO `server-only`.
 * Split out of lib/booking-fee-charge.ts so the safety-critical logic (attribution,
 * the two-key fail-safe, the send decision) is unit-testable. The DB-touching
 * wrappers + the async gate live in booking-fee-charge.ts and compose these.
 */

/**
 * The fee is off until this flag is set (default off — same value client +
 * server, mirroring isPaymentGatedLockEnabled). While off, no fee is computed,
 * charged, or gated: the proposal send behaves exactly as it does today.
 */
export function isBookingFeeEnabled(): boolean {
  const v = process.env.NEXT_PUBLIC_BOOKING_FEE_ENABLED;
  return v === 'true' || v === '1' || v === 'TRUE';
}

/**
 * Whether a payment rail is live enough to actually collect a fee. The chosen
 * rail is PayMongo (owner 2026-07-23, superseding Maya). Rail-AGNOSTIC by design:
 * the owner flips this one flag once the rail is KYC-approved AND the checkout
 * (PR-4) is wired — the gate doesn't care which gateway settles the charge.
 */
function isBookingFeeRailLive(): boolean {
  const v = process.env.NEXT_PUBLIC_BOOKING_FEE_RAIL_LIVE;
  return v === 'true' || v === '1' || v === 'TRUE';
}

/**
 * TWO-KEY enforcement. The gate only ever blocks a send when BOTH the feature
 * flag is on AND a live payment rail exists. Without a rail there is no way to pay
 * a computed fee, so a hard gate would trap a sourced vendor's proposal
 * unsendable — the exact harm the model exists to remove. So the flag alone is
 * inert; enforcement wakes only once the owner has done PayMongo KYC and shipped
 * the checkout (PR-4), then flipped NEXT_PUBLIC_BOOKING_FEE_RAIL_LIVE.
 */
export function isBookingFeeEnforced(): boolean {
  return isBookingFeeEnabled() && isBookingFeeRailLive();
}

/**
 * The fee schedule in force. Stamped on every charge (the app always passes this
 * value explicitly to the ledger RPC — see booking-fee-charge.ts) so a future
 * reprice cannot silently rewrite history. Bumped 2026-11-20 for the owner's
 * schedule (5% on the first ₱100,000, then 3% above; floor ₱50; locked at
 * ₱100,000; unverified shops flat 5%, locked too), which supersedes the
 * 2026-07-25 taper (5% then 1%, no cap). Twin of SQL
 * `public.booking_fee_schedule_version()`. Charges written under an older string stay
 * readable as such; nothing is re-priced retroactively. The ledger migration's
 * SQL DEFAULT ('2026-07-23-flat2') is the historical fallback and is never used
 * on the app path.
 */
export const BOOKING_FEE_SCHEDULE_VERSION = '2026-11-20-taper5-3-cap100k';

export type BookingFeeAttribution = 'sourced' | 'import';

export type BookingFeeChargeStatus =
  | 'pending'
  | 'paid'
  | 'failed'
  | 'expired'
  | 'waived_import'
  | 'waived_free5'
  | 'waived_promo'
  /** The launch offer — one of the first N Setnayan-sourced bookings. */
  | 'waived_launch'
  /** Owner 2026-10-12 #9 — a booking cancelled before its event, fee unpaid. */
  | 'cancelled_unbilled'
  /** Owner 2026-12-09 (6) — paid, its booking ended, its money moved to the shop's next fee. */
  | 'carried_over';

export type OpenChargeResult = {
  charge_id: string;
  status: BookingFeeChargeStatus;
  amount_charged_centavos: number;
  computed_fee_centavos: number;
  attribution: BookingFeeAttribution;
  reused: boolean;
};

export type FeeGateResult =
  | { cleared: true }
  | { cleared: false; chargeId: string; amountCentavos: number };

/**
 * inquiry_source values that make a (vendor, event) relationship Setnayan-SOURCED
 * (billable) — i.e. the couple discovered the vendor THROUGH the marketplace.
 *
 * Anything else is an IMPORT and free forever: NULL, no thread at all,
 * host_manual, invite_claim, degree, and **website**.
 *
 * ⚠ 'website' was REMOVED 2026-07-26. The 2026-07-21 build plan listed it as
 * billable with the sign-off flagged open (#3d-iv); the owner closed it — a
 * couple arriving through the vendor's OWN link is a client the vendor brought
 * ("bringing in clients will give them free access"), so it is an import.
 * Charging it would bill vendors for their own audience and push them
 * off-platform, which is the opposite of "monetize ACCESS, not the deal".
 *
 * ⚠ EXPORTED so `booking-fee-gate.test.ts` can assert it against the SQL mirror
 * `public.booking_fee_is_sourced_surface`. The two must never drift: SQL decides
 * what is actually charged, this decides what the app believes.
 */
export const SOURCED_INQUIRY_SOURCES: ReadonlySet<string> = new Set([
  'explore',
  'search',
  'shortlist',
  'first_pick',
  'favorites',
  'auto_build',
  'editorial',
  'influencer',
  // 💳 An organic arrival on the shop page (owner 2026-11-13: "their website, we charge them"; migration
  // 20271345227050). The supplier's own link / QR is stamped 'website' and stays an import.
  'shop_page',
]);

/** Map a thread's inquiry_source to the fee attribution axis (sourced | import). */
export function bookingFeeAttribution(
  inquirySource: string | null | undefined,
): BookingFeeAttribution {
  return inquirySource && SOURCED_INQUIRY_SOURCES.has(inquirySource)
    ? 'sourced'
    : 'import';
}

/**
 * The pure send decision, given the charge that was opened (or null on an RPC
 * error). FAIL-OPEN on null — a transient error must never trap a live proposal
 * send (the missed fee is recoverable, a blocked vendor is a lost deal). A
 * paid/waived_import charge clears; a pending charge blocks (routes to checkout).
 */
export function decideFeeGate(charge: OpenChargeResult | null): FeeGateResult {
  if (!charge) return { cleared: true };
  if (charge.status === 'paid' || charge.status === 'waived_import') {
    return { cleared: true };
  }
  return {
    cleared: false,
    chargeId: charge.charge_id,
    amountCentavos: charge.amount_charged_centavos,
  };
}

/**
 * WHO SHOWED THE COUPLE THIS SHOP — THE THREE RECORDED FACTS (owner "APPROVE
 * ALL", DECISION_LOG 2026-10-12, answer 8; booking-fee audit build list items 9
 * and 10; "Add your own" = rule B, 2026-10-10).
 *
 * "Setnayan showed them first" = only facts recorded BEFORE the booking (for a
 * couple's hand-typed record: before the record was made):
 *   · a chat started from Setnayan — a thread whose `inquiry_source` is a
 *     sourced surface (the rule every booking always had);
 *   · a save from Find — an `event_vendors` row for this shop on this event
 *     stamped `host_marketplace_search` / `auto_cascade_from_finalize` (the row
 *     itself, or an earlier one when the booking is a hand-typed record);
 *   · a profile view for this event FROM A SETNAYAN SURFACE — a
 *     `vendor_profile_views(event_id, shop)` row before that moment whose
 *     `source` is a sourced surface (Explore, search / Find, the shortlist …).
 *     A view through the supplier's OWN link never counts (owner 2026-10-12).
 * Never sourced, whatever else is true: a row the SUPPLIER brought (their
 * invite, their Locked QR, a reused booking) — they brought the couple.
 * A hand-typed record counts only when it is tied to THIS shop: the shop
 * claimed the couple's link, or the server stamped a match
 * (`event_manual_vendors.leak_match_vendor_profile_id`). "Not them?" cancels
 * only the NAME match (answer 8) — it is never stamped; the facts above stand.
 *
 * ⚠ THE APP'S BELIEF, NOT THE BILL. SQL decides what is charged:
 * `public.booking_fee_attribution_for_event` carries the same arms, and
 * `public.booking_fee_attribution_for` adds ONE more that this per-event mirror cannot see (HOLE 3, migration
 * 20271352180500, owner LOCKED §3 "every repeat"): the same COUPLE, sourced to this shop on an earlier event, is
 * sourced here too. And
 * `tests/db/add-your-own-fee-rule.db.test.ts` runs every case of
 * `lib/fee-rule-b-cases.ts` through both and requires the same answer.
 * Fails SAFE to import.
 */
/**
 * 🔖 THE SHORTLIST QR IS AN IMPORT QR (owner 2026-11-16, DECISION_LOG 1abf35b — supersedes d7f4b97f "the Shortlist QR
 * stays free but is not an import"). Shop › Promote's "Shortlist" QR (`/vendor-invite/<slug>` →
 * `importVendorToEventShortlist`) is one of the supplier's own QRs, so it follows the import rule
 * (owner 9 Dec 2026, 7): a verified shop that brings the couple books them free, every time; an unverified shop always
 * pays (99b6ab50). SQL decides that (`booking_fee_attribution_for`).
 */
export const SHORTLIST_QR_SOURCE = 'vendor_shortlist_qr';
export const SETNAYAN_SAVE_SOURCES: ReadonlySet<string> = new Set(['host_marketplace_search', 'auto_cascade_from_finalize']);
export const SUPPLIER_BROUGHT_SOURCES: ReadonlySet<string> = new Set(['vendor_invite', 'vendor_locked_qr', 'reuse_accept', SHORTLIST_QR_SOURCE]);

export type BookingAttributionFacts = {
  /** `inquiry_source` of every thread this event has with the shop. */
  threadSources: ReadonlyArray<string | null>;
  /** `event_vendors.source` of the booking row. */
  rowSource: string | null;
  /** The booking row is a couple's hand-typed record (`manual_vendor_id` set). */
  rowIsManualRecord: boolean;
  /** A hand-typed record: claimed by this shop, or matched to it. A marketplace row: always true. */
  recordTiedToShop: boolean;
  /** `source` of every OTHER marketplace row for this shop on this event made before the booking moment. */
  savesBefore: ReadonlyArray<string | null>;
  /** `source` of every profile view of this shop for this event before the booking moment. Only a view from a
   *  Setnayan surface counts — one through the supplier's own link (`profile_direct`, `website`, none) never does. */
  viewSourcesBefore: ReadonlyArray<string | null>;
};

export function bookingFeeAttributionFromFacts(f: BookingAttributionFacts): BookingFeeAttribution {
  if (f.threadSources.some((s) => bookingFeeAttribution(s) === 'sourced')) return 'sourced';
  // 🎟 Owner 2026-11-16 (DECISION_LOG d4899cd5 point 4): a row the supplier brought is a Setnayan booking when Setnayan
  // showed the couple the shop FIRST — an earlier save on Setnayan or a Setnayan profile view. Otherwise this per-event
  // mirror says 'import', meaning only "no Setnayan fact here": whether the import is FREE (the shop was verified
  // when it brought them, and Setnayan had not found them for it on an earlier event) is decided in SQL by
  // `booking_fee_attribution_for` + `booking_fee_import_is_free`, which read across events.
  if (f.rowSource && SUPPLIER_BROUGHT_SOURCES.has(f.rowSource)) {
    if (f.savesBefore.some((s) => s != null && SETNAYAN_SAVE_SOURCES.has(s))) return 'sourced';
    if (f.viewSourcesBefore.some((s) => bookingFeeAttribution(s) === 'sourced')) return 'sourced';
    return 'import';
  }
  if (!f.recordTiedToShop) return 'import';
  // Judged by the row's SOURCE: a Find save that a claimed record merged onto (it now carries the record's
  // manual_vendor_id too) is still a save from Find.
  if (f.rowSource && SETNAYAN_SAVE_SOURCES.has(f.rowSource)) return 'sourced';
  if (f.savesBefore.some((s) => s != null && SETNAYAN_SAVE_SOURCES.has(s))) return 'sourced';
  if (f.viewSourcesBefore.some((s) => bookingFeeAttribution(s) === 'sourced')) return 'sourced';
  return 'import';
}

/**
 * THE OWNER'S PRICE CHECK (2026-10-10, answer 2): "10% allowance +-. so if
 * 100,000 that is between 90-110k". `tolerance` is the FRACTION stored in
 * `platform_settings.fee_leak_price_tolerance` (0.10). Inclusive at both ends:
 * ₱90,000 and ₱110,000 are both "the same price" as a ₱100,000 quote. A missing
 * or non-positive figure on either side is never a match.
 */
export function priceWithinTolerance(typedPhp: number | null, quotePhp: number | null, tolerance: number): boolean {
  if (typedPhp == null || quotePhp == null) return false;
  if (!Number.isFinite(typedPhp) || !Number.isFinite(quotePhp) || typedPhp <= 0 || quotePhp <= 0) return false;
  if (!Number.isFinite(tolerance) || tolerance < 0) return false;
  // Compared in centavos so 0.1 × 100,000 is exactly 10,000 (no float edge at the boundary).
  const typed = Math.round(typedPhp * 100);
  const quote = Math.round(quotePhp * 100);
  const allowance = Math.round(quote * tolerance);
  return Math.abs(typed - quote) <= allowance;
}

/** The default the migration writes — used only when the setting cannot be read (fail to the owner's number). */
export const FEE_LEAK_PRICE_TOLERANCE_DEFAULT = 0.1;

/**
 * The `vendor_profile_views.source` a supplier opened in Find's sheet (on the
 * couple's Suppliers page) is recorded with. Find IS Setnayan's search for this
 * event, so it is the sourced `search` surface — the most common way a couple
 * sees a shop (owner 2026-10-12, "fix the problems"). Written by
 * `fetchInlineMoreRow`'s sheet branch; read by fee rule B.
 */
export const FIND_SHEET_VIEW_SOURCE = 'search';
