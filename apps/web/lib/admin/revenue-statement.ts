/**
 * revenue-statement.ts — what Setnayan has actually earned, in one read.
 *
 * ── THE DEFECT (register M16, measured 2026-09-22) ──────────────────────────
 * `/admin/money` is **a nav landing of cards** — 63 lines, a ledger component
 * and a grid of links. There is no revenue statement, no period total, no
 * fee/receipt/refund roll-up. **The owner cannot state revenue without writing
 * SQL**, with real money already collected.
 *
 * ── THE THREE NUMBERS, AND WHY THEY ARE THREE ──────────────────────────────
 * 🔑 THEY ARE NOT INTERCHANGEABLE AND MUST NEVER BE ADDED TOGETHER.
 *
 *   · **Software** — `orders` that reached `paid`/`fulfilled`. What customers
 *     bought from Setnayan directly.
 *   · **Booking fees** — `booking_fee_charges` at `paid`. What suppliers were
 *     billed for an introduction. A *different* revenue line with a different
 *     payer, which is exactly the distinction the off-platform money ruling turns on.
 *   · **Refunds** — `order_refunds`, SUBTRACTED. Money given back is not
 *     revenue, and a statement that omits it overstates every period.
 *
 * ⚠ `receipts` is reported SEPARATELY and never summed into the total. A
 * receipt is a document issued about money, not a second receipt of it —
 * counting both would double every peso. It is here because the gap between
 * "orders paid" and "receipts issued" is the thing an accountant asks about.
 *
 * ── PURE, SO IT IS EXECUTED ────────────────────────────────────────────────
 * The page is a server component and cannot be imported by a test. The
 * arithmetic — the part that can be got wrong — lives here.
 */

import { chargeIdFromBookingFeeLockServiceKey } from '@/lib/booking-fee-lock';
import { orderGrossOwed } from '@/lib/orders';

type PaidOrder = {
  service_key: string | null;
  requested_total_php: number | string | null;
  confirmed_total_php?: number | string | null;
  voucher_discount_centavos?: number | string | null;
};

/** What was really paid on an order: an admin's price, or the price less a discount code. The amount its receipt says. */
export function paidOnOrder(o: Omit<PaidOrder, 'service_key'>): number {
  return orderGrossOwed({
    requestedTotalPhp: Number(o.requested_total_php ?? 0),
    confirmedTotalPhp: o.confirmed_total_php == null ? null : Number(o.confirmed_total_php),
    voucherDiscountPhp: Number(o.voucher_discount_centavos ?? 0) / 100,
  });
}

/** What Setnayan kept of a paid order: less what was given back. Given back with no refund on record (Apple's own way) = nothing. */
export function keptOfOrder(
  o: Omit<PaidOrder, 'service_key'> & { status: string; order_refunds?: readonly { refund_amount_centavos: number | string | null }[] | null },
): number {
  const back = o.order_refunds ?? [];
  if (o.status === 'refunded' && back.length === 0) return 0;
  return Math.max(0, paidOnOrder(o) - back.reduce((a, r) => a + Number(r.refund_amount_centavos ?? 0), 0) / 100);
}

/**
 * 🧾 EACH PAID ORDER IN ITS REAL KIND (admin walk 13 Nov 2026, F-A-02). A supplier pays a booking fee through an
 * ORDER keyed `vendor_booking_fee__<chargeId>` — so a paid fee sat in "Software sales" while "Booking fees" read
 * "0 paid · ₱0". The total was right and the split was wrong. Fee orders now count under Booking fees; a paid
 * `booking_fee_charges` row is added only when no paid order already carries that charge, so nothing counts twice.
 *
 * ↩ `returned`: orders that were paid and then given back, with a refund on record (30 Dec 2026). The refund is subtracted,
 * so the sale it takes back stays in: a full refund comes to ₱0 and a part refund to what was kept. They are counted
 * apart, because no receipt is owed for them.
 */
export function splitPaidRevenue(
  orders: readonly PaidOrder[],
  paidCharges: readonly { charge_id: string; amount_charged_centavos: number | string | null }[],
  returned: readonly PaidOrder[] = [],
): { softwarePhp: number; paidOrderCount: number; bookingFeePhp: number; paidFeeCount: number; paidFeeOrderCount: number; returnedOrderCount: number; returnedFeeCount: number } {
  let softwarePhp = 0;
  let paidOrderCount = 0;
  let bookingFeePhp = 0;
  let paidFeeCount = 0;
  let paidFeeOrderCount = 0;
  const billed = new Set<string>();
  for (const o of orders) {
    const php = paidOnOrder(o);
    const chargeId = chargeIdFromBookingFeeLockServiceKey(o.service_key);
    if (chargeId) {
      billed.add(chargeId);
      bookingFeePhp += php;
      paidFeeCount += 1;
      paidFeeOrderCount += 1;
    } else {
      softwarePhp += php;
      paidOrderCount += 1;
    }
  }
  let returnedOrderCount = 0;
  let returnedFeeCount = 0;
  for (const o of returned) {
    const php = paidOnOrder(o);
    // Its own charge may still stand at paid: the order says it, so the charge doesn't say it again.
    const chargeId = chargeIdFromBookingFeeLockServiceKey(o.service_key);
    if (chargeId) billed.add(chargeId);
    if (o.service_key?.startsWith('vendor_booking_fee')) {
      bookingFeePhp += php;
      returnedFeeCount += 1;
    } else {
      softwarePhp += php;
      returnedOrderCount += 1;
    }
  }
  for (const c of paidCharges) {
    if (billed.has(c.charge_id)) continue;
    bookingFeePhp += Number(c.amount_charged_centavos ?? 0) / 100;
    paidFeeCount += 1;
  }
  return { softwarePhp, paidOrderCount, bookingFeePhp, paidFeeCount, paidFeeOrderCount, returnedOrderCount, returnedFeeCount };
}

export type RevenueInput = {
  /** PHP from orders that reached paid/fulfilled. */
  softwarePhp: number;
  /** PHP from booking-fee charges at `paid`. */
  bookingFeePhp: number;
  /** PHP returned, as a POSITIVE number. */
  refundedPhp: number;
  /** How many receipts have been issued, and for how much. */
  receiptCount: number;
  receiptPhp: number;
  /** Counts, so a zero total can be told from a zero-row read. */
  paidOrderCount: number;
  paidFeeCount: number;
  /** Booking fees paid through an ORDER — orders too, so a receipt can be owed for them (F-A-02). */
  paidFeeOrderCount?: number;
};

export type RevenueStatement = RevenueInput & {
  /** software + booking fees − refunds. Never includes receipts. */
  netPhp: number;
  /** Gross before refunds, so the refund line has something to be a share of. */
  grossPhp: number;
  /**
   * Orders paid but not receipted. **The number an accountant asks for**, and
   * the reason `receipts` is reported beside the total rather than inside it.
   */
  unreceiptedOrderCount: number;
};

/** Round to the centavo, never to the peso. ₱837.50 must not read ₱838. */
function money(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

export function revenueStatement(input: RevenueInput): RevenueStatement {
  const gross = money(input.softwarePhp + input.bookingFeePhp);
  return {
    ...input,
    softwarePhp: money(input.softwarePhp),
    bookingFeePhp: money(input.bookingFeePhp),
    refundedPhp: money(input.refundedPhp),
    receiptPhp: money(input.receiptPhp),
    grossPhp: gross,
    netPhp: money(gross - input.refundedPhp),
    unreceiptedOrderCount: Math.max(0, input.paidOrderCount + (input.paidFeeOrderCount ?? 0) - input.receiptCount),
  };
}

/**
 * The sentence under the total.
 *
 * 🔑 IT SAYS WHAT IS **NOT** IN THE NUMBER. A total with no scope is the thing
 * that sends somebody to the database — which is the whole defect. Every
 * exclusion this statement makes is named here rather than assumed.
 */
export function revenueScopeNote(s: RevenueStatement): string {
  const parts = [
    'Software sales plus booking fees, less refunds.',
    'Receipts are shown separately and are NOT added in — a receipt is a document about money, not a second receipt of it.',
  ];
  if (s.unreceiptedOrderCount > 0) {
    parts.push(
      `${s.unreceiptedOrderCount} paid order${s.unreceiptedOrderCount === 1 ? '' : 's'} ${s.unreceiptedOrderCount === 1 ? 'has' : 'have'} no receipt issued.`,
    );
  }
  parts.push('Setnayan is not VAT-registered, so every figure is VAT-exclusive at 0%.');
  return parts.join(' ');
}
