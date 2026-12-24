import type { SupabaseClient } from '@supabase/supabase-js';
import { paymentWasLogged } from '@/lib/payment-logged';
import { computeVatFromBase } from '@/lib/receipts';

export type OrderStatus =
  | 'draft'
  | 'submitted'
  | 'awaiting_payment'
  | 'paid'
  | 'fulfilled'
  | 'lapsed'
  | 'cancelled'
  | 'refunded';

// 'resubmit_requested' added 2026-05-29 Day 3 of the voucher + inline-checkout
// sprint alongside migration 20260529010000_voucher_system_day1.sql (which
// already added the value to public.payment_status enum) — Day 3 wires the
// admin 3-state action (Approve · Reject · Request resubmit) end-to-end.
// Semantically the payment is back in the "needs more proof" state but
// distinct from 'pending' because the admin already reviewed it once and
// left a note for the couple at payments.admin_resubmit_notice.
export type PaymentStatus = 'pending' | 'matched' | 'rejected' | 'resubmit_requested';

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  draft: 'Draft',
  submitted: 'Submitted',
  awaiting_payment: 'Awaiting payment',
  paid: 'Paid',
  fulfilled: 'Fulfilled',
  // Subscription expired naturally (term ended, no refund). See
  // apps/web/lib/subscriptions.ts + 20260602000000 migration.
  lapsed: 'Lapsed',
  cancelled: 'Cancelled',
  refunded: 'Refunded',
};

/**
 * 🧾 THE ORDER SLIP'S SMALL LINE, BY THE ORDER'S REAL STATE (C4, walk 27 Nov 2026). "Becomes your transaction receipt
 * once the payment is confirmed." is true ONLY while the payment is unconfirmed (`awaiting_payment` / `submitted`). A
 * `paid` or `fulfilled` order used to say it too — telling a host whose money HQ confirmed that it was not confirmed.
 * Those two now say "Paid. This is your receipt." — the owner's ruling, 29 Nov 2026 (DECISION_LOG "C4"); every other
 * state keeps the line it had.
 */
/** C4 — owner ruling 29 Nov 2026, verbatim. */
export const PAID_SLIP_LINE = 'Paid. This is your receipt.';

export function orderSlipLegal(status: OrderStatus): string {
  if (status === 'awaiting_payment' || status === 'submitted') return 'Becomes your transaction receipt once the payment is confirmed.';
  if (status === 'paid' || status === 'fulfilled') return PAID_SLIP_LINE;
  return 'No transaction receipt — no payment was confirmed for this order.';
}

export const ORDER_STATUS_TONE: Record<OrderStatus, string> = {
  draft: 'bg-ink/5 text-ink/70',
  submitted: 'bg-sky-100 text-sky-800',
  awaiting_payment: 'bg-warn-100 text-warn-900',
  paid: 'bg-success-100 text-success-800',
  fulfilled: 'bg-success-200 text-success-900',
  lapsed: 'bg-ink/15 text-ink/70',
  cancelled: 'bg-ink/10 text-ink/55',
  refunded: 'bg-violet-100 text-violet-800',
};

export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  pending: 'Pending review',
  matched: 'Matched',
  rejected: 'Rejected',
  resubmit_requested: 'Resubmit requested',
};

export const PAYMENT_STATUS_TONE: Record<PaymentStatus, string> = {
  pending: 'bg-warn-100 text-warn-900',
  matched: 'bg-success-100 text-success-800',
  rejected: 'bg-danger-100 text-danger-800',
  // Amber matches the "pending review" register since the payment is back
  // in the queue waiting for the couple's next upload — operationally
  // adjacent to 'pending', visually distinct only via the label text.
  resubmit_requested: 'bg-warn-100 text-warn-900',
};

export type OrderRow = {
  order_id: string;
  public_id: string;
  event_id: string | null;
  user_id: string;
  service_key: string | null;
  description: string;
  requested_total_php: number;
  confirmed_total_php: number | null;
  status: OrderStatus;
  reference_code: string;
  admin_notes: string | null;
  created_at: string;
  updated_at: string;
};

export type PaymentRow = {
  payment_id: string;
  order_id: string;
  user_id: string;
  amount_php: number;
  channel: string;
  reference_number: string | null;
  screenshot_url: string | null;
  paid_at: string;
  status: PaymentStatus;
  admin_notes: string | null;
  // The free-text notice the admin leaves when picking "Request resubmit"
  // (3-state action, Day 3 of the voucher + inline-checkout sprint). The
  // couple sees this verbatim on the order detail page banner so they know
  // what to fix on their next upload. Column added by migration
  // 20260529010000_voucher_system_day1.sql.
  admin_resubmit_notice: string | null;
  reviewed_by_user_id: string | null;
  reviewed_at: string | null;
  created_at: string;
};

const ORDER_SELECT =
  'order_id,public_id,event_id,user_id,service_key,description,requested_total_php,confirmed_total_php,status,reference_code,admin_notes,created_at,updated_at';

/**
 * PostgREST `.or()` predicate that DROPS vendor-payer orders from a couple /
 * co-host event-orders read while KEEPING legacy null-service_key ad-hoc orders.
 *
 * WHY: the vendor Booking Fee (lib/booking-fee-lock.server.ts) mints a
 * VENDOR-payer order stamped with the COUPLE'S event_id (so the vendor's own pay
 * screen can scope it) — `service_key` = `vendor_booking_fee__{chargeId}`,
 * `user_id` = the vendor's account. A couple must NOT see what their vendor is
 * charged. Every vendor-billing order is `vendor_`-prefixed (mirrors
 * {@link isVatInclusiveServiceKey}) and none belong in a couple's event-order
 * list, so excluding `vendor_%` is correct and never hides a legit couple order
 * (customer SKUs are UPPER_SNAKE like `SETNAYAN_AI`).
 *
 * DEFENSE-IN-DEPTH belt: the real guard is RLS (orders_owner_read now requires
 * the order's payer to be an event member — see
 * 20271102603681_orders_exclude_vendor_payer_from_event_reads.sql). This filter is a
 * second layer so a couple-facing list can never surface the fee order even if
 * the RLS guard were ever loosened.
 *
 * Null-safe: `service_key IS NULL OR service_key NOT LIKE 'vendor_%'` — a bare
 * `.not('service_key','like',…)` would drop NULL rows (NOT NULL ⇒ NULL ⇒
 * filtered), silently hiding legacy ad-hoc orders that have no service_key.
 */
export const COUPLE_ORDERS_HIDE_VENDOR_FILTER =
  'service_key.is.null,service_key.not.like.vendor_*';

const PAYMENT_SELECT =
  'payment_id,order_id,user_id,amount_php,channel,reference_number,screenshot_url,paid_at,status,admin_notes,admin_resubmit_notice,reviewed_by_user_id,reviewed_at,created_at';

export async function fetchOrdersForEvent(
  supabase: SupabaseClient,
  eventId: string,
): Promise<OrderRow[]> {
  const { data, error } = await supabase
    .from('orders')
    .select(ORDER_SELECT)
    .eq('event_id', eventId)
    // Belt over RLS: never surface the vendor-payer booking-fee order (or any
    // vendor_-billing order) in a couple/co-host event-orders list.
    .or(COUPLE_ORDERS_HIDE_VENDOR_FILTER)
    .order('created_at', { ascending: false });
  if (error) throw new Error(`fetchOrdersForEvent failed: ${error.message}`);
  return (data ?? []) as OrderRow[];
}

export async function fetchOrderById(
  supabase: SupabaseClient,
  orderId: string,
): Promise<OrderRow | null> {
  const { data, error } = await supabase
    .from('orders')
    .select(ORDER_SELECT)
    .eq('order_id', orderId)
    .maybeSingle();
  if (error) throw new Error(`fetchOrderById failed: ${error.message}`);
  return (data ?? null) as OrderRow | null;
}

export async function fetchPaymentsForOrder(
  supabase: SupabaseClient,
  orderId: string,
): Promise<PaymentRow[]> {
  const { data, error } = await supabase
    .from('payments')
    .select(PAYMENT_SELECT)
    .eq('order_id', orderId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(`fetchPaymentsForOrder failed: ${error.message}`);
  return (data ?? []) as PaymentRow[];
}

/**
 * THE APP'S MONEY TEXT — `₱2,499` · `₱837.50` · `—` for an absent figure.
 *
 * 🔴 IT USED TO DROP THE CENTAVOS, AND THE OWNER CAUGHT IT ON A REAL BILL
 * (2026-09-20). Charge `S89F-HMS91HGPAK` is 83,750 centavos; order
 * `S89O-DW67KBQADN` / reference `SN9B7485DD` stores `requested_total_php =
 * 837.50` and its one `payments` row stores `amount_php = 837.50`. This
 * function printed **₱838** — twice on `/vendor-dashboard/booking-fees/<id>`,
 * once under the headline "Amount to send" and once inside the copyable
 * PAYMENT INSTRUCTIONS block — and again on the payment-log row.
 *
 * 🔑 THAT IS NOT A WRONG LABEL. IT IS AN INSTRUCTION TO SEND A DIFFERENT
 * AMOUNT. A supplier who does as told transfers ₱838 against a ₱837.50 charge,
 * so every reconciliation after it is 50 centavos out — on a screen whose whole
 * purpose is to name the figure to type into GCash.
 *
 * ⚖ THE RULE IS NOT NEW AND IS NOT A TASTE DECISION — it is the one the
 * database already uses. SQL `public.booking_fee_php_text` (migration
 * `20271177298989_the_owner_sets_the_booking_fee.sql`) is documented as
 * `100000 → '₱100,000' · 50 → '₱50' · 1500.5 → '₱1,500.50'`, and `pesoText` in
 * `lib/setnayan-gift.ts` is its TypeScript mirror — a db test already pins the
 * two together. This is the third copy of that same rule and it agrees with
 * both: **centavos appear exactly when the amount has them.**
 *
 * ✅ SO NOTHING THAT SHOWS A WHOLE PESO CHANGES. `₱2,499` is still `₱2,499`;
 * only a figure that genuinely carries centavos stops lying about itself.
 *
 * 🔑 WHY THE DIGITS COME FROM `toFixed` AND NOT FROM `Intl`. `Intl` rounds the
 * decimal value and `toFixed` rounds the binary double, so they part company on
 * a half-centavo (2.675 is "2.68" to Intl, "2.67" to toFixed). `payAmount` in
 * `lib/pay-amount.ts` — the figure the `/pay` QR carries in EMV tag 54 — is
 * built on `toFixed(2)` for exactly that reason, and `/pay` is where a supplier
 * lands FROM this fee page. Starting from the same expression makes the two
 * screens agree structurally instead of coincidentally.
 *
 * ⛔ `payAmount` STAYS SEPARATE and this does not replace it: it must print
 * `₱49.00` for a whole peso, because the wallet is about to fill in `49.00`.
 * This one drops a `.00` the QR keeps.
 */
/**
 * THE MONEY FORMATTER, RE-EXPORTED — the definition moved to `lib/php.ts`
 * (2026-09-20) so that `lib/budget.ts` and `lib/vendors.ts` could stop carrying
 * their own `formatPhp` that rounded ₱837.50 to ₱838. The name stays here
 * because ~30 files import it from `@/lib/orders` and PR #5744's guard,
 * `app/vendor-dashboard/booking-fees/the-exact-peso-reaches-every-surface.test.ts`,
 * asserts those imports by module path.
 */
export { formatPhp } from './php';

/**
 * Compute the running totals for an order. The order's *_total_php columns
 * store the **pre-VAT base** (the value Setnayan quotes). The couple pays
 * the **gross** = base + VAT, so headlineTotal/remaining/matched all run on
 * the gross figure. Receipts later record pre-VAT, VAT, and gross.
 */
export function computeOrderTotals(
  order: OrderRow,
  payments: PaymentRow[],
  /** Effective rate from platform_settings (getEffectiveVatRatePct). 0 ⇒ no VAT line. */
  vatRatePct = 0,
) {
  const matched = payments
    .filter((p) => p.status === 'matched')
    .reduce((acc, p) => acc + Number(p.amount_php), 0);
  // 🧾 RW-37: the bill's own placeholder row (no reference, no screenshot) is not a payment awaiting review.
  const pending = payments
    .filter((p) => p.status === 'pending' && paymentWasLogged(p))
    .reduce((acc, p) => acc + Number(p.amount_php), 0);
  const base = Number(order.confirmed_total_php ?? order.requested_total_php);
  const { preVat, vat, gross, rate } = computeVatFromBase(base, vatRatePct);
  return {
    matched,
    pending,
    base: preVat,
    vat,
    vatRatePct: rate,
    gross,
    headlineTotal: gross,
    remaining: Math.max(0, gross - matched),
  };
}

/**
 * Vendor-billing SKUs (branch add-ons, tiers, tokens) are quoted as **all-in
 * "charm" prices** — the ₱999 / ₱2,499 / … a vendor sees IS the gross they pay,
 * with 12% VAT already baked in (owner-locked 2026-07-05). Customer SKUs, by
 * contrast, store a pre-VAT base and add 12% at pay time (see the customer
 * checkout's "incl. 12% VAT" line). So an order's stored `*_total_php` means
 * "gross" for vendor keys and "pre-VAT base" for everyone else.
 *
 * Detected by the `vendor_` service-key prefix — every vendor-billing order
 * (e.g. `vendor_additional_branch__{id}`) uses it, and no customer SKU does
 * (those are UPPER_SNAKE like `SETNAYAN_AI`). WHY this matters: without it, the
 * shortfall guard treated ₱999 as a base, demanded ₱999×1.12=₱1,118.88, and
 * stranded every vendor order in "matched but never promoted" limbo.
 */
export function isVatInclusiveServiceKey(serviceKey: string | null | undefined): boolean {
  return typeof serviceKey === 'string' && serviceKey.startsWith('vendor_');
}

/**
 * WHAT A COUPLE READS AS THE TOTAL OF ONE SETNAYAN ORDER — VAT included, everywhere (owner, 25 Dec 2026). Orders said
 * ₱1,120 while Budget and Documents said ₱1,000 for the same order. This is the figure Orders has always printed
 * (`computeVatFromBase(…).gross`), in one place, so no page can print the stored pre-VAT base by itself.
 *
 * DISPLAY ONLY: nothing stored, charged or receipted is computed here. A supplier's bill (`vendor_…`) is already
 * all-in, so it is returned as it is. NULL = there is no readable amount, never ₱0.
 */
export function orderTotalShown(
  order: {
    requested_total_php: number | string | null | undefined;
    confirmed_total_php?: number | string | null;
    service_key?: string | null;
  },
  /** `getEffectiveVatRatePct` — required on purpose, like `computeVatFromBase`'s. */
  vatRatePct: number,
): number | null {
  const raw = order.confirmed_total_php ?? order.requested_total_php;
  const base = raw === null || raw === undefined ? NaN : Number(raw);
  if (!Number.isFinite(base)) return null;
  return isVatInclusiveServiceKey(order.service_key) ? base : computeVatFromBase(base, vatRatePct).gross;
}

/**
 * The GROSS amount owed on an order, net of any applied voucher. Base =
 * `confirmed_total_php` once an admin has confirmed it; otherwise the requested
 * quote minus the voucher discount (`requested_total_php` stores the PRE-voucher
 * base; the voucher reconciles into `confirmed_total_php` on approval).
 *
 * For customer SKUs the stored total is a pre-VAT base, so gross = base + 12%.
 * For `vatInclusive` orders (vendor charm prices) the stored total ALREADY is
 * the gross, so it's returned as-is (no VAT built on top) — see
 * {@link isVatInclusiveServiceKey}. Used by the payment-approval shortfall guard
 * so a short/partial transfer can't silently promote an order to 'paid'.
 * Pure + unit-testable.
 */
export function orderGrossOwed(opts: {
  requestedTotalPhp: number;
  confirmedTotalPhp: number | null;
  voucherDiscountPhp?: number;
  vatInclusive?: boolean;
  /** Effective rate from platform_settings. Omitted ⇒ 0 — never a hardcoded 12. */
  vatRatePct?: number;
}): number {
  const base =
    opts.confirmedTotalPhp != null
      ? opts.confirmedTotalPhp
      : Math.max(0, opts.requestedTotalPhp - (opts.voucherDiscountPhp ?? 0));
  if (opts.vatInclusive) return Math.round(base * 100) / 100;
  return computeVatFromBase(base, opts.vatRatePct ?? 0).gross;
}

/**
 * Tolerance (in PHP) absorbed when comparing the matched-payment total against
 * the gross owed — covers centavo rounding accumulated across multiple partial
 * payments. Was an inline `const SHORTFALL_TOLERANCE_PHP = 1` inside
 * approvePayment; hoisted so the reconciliation predicate + its tests share
 * one source of truth.
 */
export const ORDER_SHORTFALL_TOLERANCE_PHP = 1;

/**
 * True iff the matched-payment total covers the gross owed (within the centavo
 * tolerance) — i.e. the order is FULLY reconciled and may legitimately reach
 * status='paid'. A short/partial transfer returns false. Pure + unit-testable.
 */
export function orderReconciledToPaid(args: {
  matchedTotalPhp: number;
  owedPhp: number;
  tolerancePhp?: number;
}): boolean {
  const tol = args.tolerancePhp ?? ORDER_SHORTFALL_TOLERANCE_PHP;
  return args.matchedTotalPhp >= args.owedPhp - tol;
}

/**
 * The provisioning gate for admin payment approval.
 *
 * SKU activation (flip events.setnayan_ai_active, materialise Papic seats, run
 * the concierge state machine, …) must fire ONLY when the order actually
 * reaches status='paid' — that means the admin ticked "Also mark order as
 * paid" (promoteOrder) AND the matched payments fully reconcile the amount
 * owed (reconciledToPaid). Approving a ₱1 payment on a ₱X order, or approving
 * with promote unchecked, must NOT provision the full SKU.
 *
 * Pure boolean of the two decisions so a mutation to either the AND or the
 * underlying comparison is caught by tests.
 */
export function shouldProvisionOnApproval(args: {
  promoteOrder: boolean;
  reconciledToPaid: boolean;
}): boolean {
  return args.promoteOrder && args.reconciledToPaid;
}

/**
 * Case-insensitive: does the payment's reference number CONTAIN the order's
 * reference code? The couple is told to paste the code ('SN' + 8 hex) into the
 * transfer note, so the bank/GCash reference the admin recorded should contain
 * it. Mirrors the inline `matchesRef` the admin payments queue already computed;
 * hoisted so the decisive-match predicate + its tests share one definition.
 */
export function referenceContainsCode(
  referenceNumber: string | null | undefined,
  referenceCode: string | null | undefined,
): boolean {
  if (!referenceNumber || !referenceCode) return false;
  return referenceNumber.toUpperCase().includes(referenceCode.toUpperCase());
}

/**
 * The DECISIVE-MATCH predicate that gates one-click and batch approval.
 *
 * A pending payment is a "clean match" — safe to approve without the full
 * confirm modal — iff BOTH:
 *   1. its reference number contains the order's reference code, AND
 *   2. this SINGLE payment on its own FULLY reconciles the gross owed
 *      (orderReconciledToPaid) — a partial / short transfer is NOT clean.
 *
 * Deliberately a strict SUBSET of what approvePayment's shortfall guard allows,
 * so the fast path can never approve something the guard would reject:
 *   • `owed` is computed EXACTLY as the guard computes it — same orderGrossOwed
 *     args, same implicit (unset ⇒ 0) VAT rate — so a decisive match here always
 *     clears the guard there.
 *   • it tests THIS payment ALONE against the full owed; when prior matched
 *     payments already exist the real guard sums them (only more likely to
 *     reconcile), so single-payment cover ⟹ the guard passes.
 *   • a null requested total (legacy ad-hoc order with no reconciliation basis)
 *     is NOT decisive — those keep the full manual confirm.
 *
 * Pure + unit-testable. Both the queue UI and the server action call this, so
 * the client can never flag as clean a row the server wouldn't independently
 * agree is clean.
 */
export function isDecisivePaymentMatch(args: {
  referenceNumber: string | null | undefined;
  referenceCode: string | null | undefined;
  amountPhp: number;
  requestedTotalPhp: number | null | undefined;
  confirmedTotalPhp: number | null | undefined;
  voucherDiscountPhp?: number;
  serviceKey: string | null | undefined;
}): boolean {
  if (!referenceContainsCode(args.referenceNumber, args.referenceCode)) return false;
  // No stored total to reconcile against → not decisive; needs a human.
  if (args.requestedTotalPhp == null) return false;
  const owed = orderGrossOwed({
    requestedTotalPhp: Number(args.requestedTotalPhp),
    confirmedTotalPhp: args.confirmedTotalPhp != null ? Number(args.confirmedTotalPhp) : null,
    voucherDiscountPhp: args.voucherDiscountPhp ?? 0,
    // Match the guard exactly (approvePayment passes no vatRatePct → 0).
    vatInclusive: isVatInclusiveServiceKey(args.serviceKey),
  });
  return orderReconciledToPaid({ matchedTotalPhp: Number(args.amountPhp), owedPhp: owed });
}
