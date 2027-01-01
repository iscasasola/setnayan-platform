import {
  paidSupplierIds,
  supplierStandingWord,
  type BookedByPaymentRow,
  type SupplierStandingWord,
} from '@/lib/booked-by-payment';
import { timesMarkOf, type ScheduleMarkFacts, type TimesMark } from '@/lib/supplier-schedule-marks';

/**
 * schedule-suppliers.ts (pure; the read is `schedule-suppliers-read.ts`) — WHO THE SCHEDULE NAMES ON AN ITEM, AND HOW THEY STAND.
 *
 * Owner, 2026-10-20 (DECISION_LOG "A CLAIMED SUPPLIER ARRIVES BOOKED IF PAID…"):
 * *"Schedule will have booked or shortlisted if there is no booking yet."* ⇒
 * an item the couple gave to a supplier shows that supplier by its SHOP name,
 * with "Booked" — or "Shortlisted" when there is no booking yet — before and
 * after the supplier claims the couple's link.
 *
 *   · NAME — the shop's own name once the record is bonded to a shop (after the
 *     couple approves the claim), else the name the couple typed. A shop whose
 *     name the couple cannot read falls back to the typed name.
 *   · STANDING — `supplierStandingWord`, the ONE booked-if-paid resolver
 *     (lib/booked-by-payment.ts): a booked status, or a hand-added supplier with
 *     a recorded payment, reads Booked.
 *   · LIVE ROWS ONLY. A record a claim merged onto the shop's row is archived,
 *     and its items now point at the surviving row (`claim_link_record_to_shop`,
 *     migration 20271280900282), so the archived copy is not offered again.
 */

export type ScheduleSupplier = {
  vendor_id: string;
  /** The shop name, or the couple's own name for them. */
  vendor_name: string;
  standing: SupplierStandingWord;
  /** ✅ The supplier pressed Confirm my times / Seen (`lib/supplier-schedule-marks.ts`) — absent when neither. */
  times?: TimesMark;
};

export type ScheduleSupplierRow = {
  vendor_id: string;
  vendor_name: string | null;
  status: string | null;
  marketplace_vendor_id: string | null;
  manual_vendor_id: string | null;
  vendor_payments?: Array<{ payment_refused_at: string | null }> | null;
  /** What ended a booking (`bookingEnded`). */
  booking_ends?: BookedByPaymentRow['booking_ends'];
  date_answers?: BookedByPaymentRow['date_answers'];
};

/** Pure: rows (+ shop names by shop id) → what the schedule names. Booked first, then by name. */
export function scheduleSuppliersFrom(
  rows: ReadonlyArray<ScheduleSupplierRow>,
  shopNames: ReadonlyMap<string, string>,
  /** ✅ Seen / Confirm my times, by shop (`readScheduleSuppliers`). Omitted → no mark is said. */
  marks?: ReadonlyMap<string, ScheduleMarkFacts>,
): ScheduleSupplier[] {
  const paid = paidSupplierIds(
    rows.flatMap((r) => (r.vendor_payments ?? []).map((p) => ({ vendor_id: r.vendor_id, payment_refused_at: p.payment_refused_at }))),
  );
  const named = rows.map((r): ScheduleSupplier => {
    const shop = r.marketplace_vendor_id ? (shopNames.get(r.marketplace_vendor_id) ?? '').trim() : '';
    const times = r.marketplace_vendor_id ? timesMarkOf(marks?.get(r.marketplace_vendor_id))?.word : undefined;
    return {
      vendor_id: r.vendor_id,
      vendor_name: shop || (r.vendor_name ?? '').trim() || 'Supplier',
      standing: supplierStandingWord(r, paid),
      ...(times ? { times } : {}),
    };
  });
  return named.sort(
    (a, b) => Number(b.standing === 'Booked') - Number(a.standing === 'Booked') || a.vendor_name.localeCompare(b.vendor_name),
  );
}
