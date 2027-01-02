/**
 * 💰 WHAT A SUPPLIER'S MONEY CARD SAYS BEFORE THE BOOKING (the hosts' page of one supplier, 2 Jan 2027).
 *
 * A shop that isn't booked yet has no agreed total on the event's books, so the card fell back to the shop's listed
 * price and printed it as the whole Budget: "₱650" for a caterer whose accepted quote said ₱32,500.
 *
 *   · an accepted quote → its total is the Budget, and what is left of it is the Remaining. A newer quote that still
 *     waits changes nothing: the accepted one stands.
 *   · no accepted quote, a price on the hosts' own list → that price, as the page's head says (`priceBeforeBooking`).
 *   · neither → nothing is agreed, so there is no Budget and no Remaining. The listed price is an estimate
 *     and reads as what it is, "₱650 / guest".
 *
 * Only this card asks. The event's own totals count booked suppliers and are untouched (`lib/budget.ts`).
 */
import { formatPhp } from './php';
import type { VendorBudgetSummary, VendorControlledLineItem } from './budget';

export type CardBeforeBooking =
  | { kind: 'accepted'; totalPhp: number }
  | { kind: 'nothing_agreed'; estimate: string | null };

type Facts = Pick<VendorBudgetSummary, 'vendorControlledItems' | 'itemizedTotal' | 'agreedTotalStands' | 'noAgreedTotal'> & {
  vendor: { marketplace_vendor_id: string | null; total_cost_php?: number | null };
};

/** A listed price with what it is for: "₱650 / guest", "₱3,000 / hour", or the plain amount. */
export function listedPriceWords(item: Pick<VendorControlledLineItem, 'amount_php' | 'per'>): string {
  return item.per ? `${formatPhp(item.amount_php)} / ${item.per}` : formatPhp(item.amount_php);
}

/** Null = the card says what it always said: booked, ended, typed by the hosts, a package, or a total that stands. */
export function cardBeforeBooking(
  summary: Facts,
  at: { booked: boolean; ended: boolean; acceptedQuoteTotalCentavos: number | null },
): CardBeforeBooking | null {
  const { vendor, vendorControlledItems: items } = summary;
  if (at.booked || at.ended || vendor.marketplace_vendor_id === null) return null;
  if (summary.agreedTotalStands || summary.noAgreedTotal || items.some((i) => i.source_kind === 'package')) return null;
  const packaged = vendor as { package_role?: string | null; event_vendor_package_id?: string | null };
  if (packaged.package_role || packaged.event_vendor_package_id) return null;
  if (at.acceptedQuoteTotalCentavos !== null && at.acceptedQuoteTotalCentavos > 0) {
    return { kind: 'accepted', totalPhp: at.acceptedQuoteTotalCentavos / 100 };
  }
  const typed = Number(vendor.total_cost_php ?? 0);
  if (typed > 0) return { kind: 'nothing_agreed', estimate: formatPhp(typed) };
  const listed = items.find((i) => i.source_kind === 'service');
  const own = summary.itemizedTotal - (listed?.amount_php ?? 0);
  // The hosts' own lines beside a price for one guest can't be added to it: the listed price is said alone.
  const estimate = listed ? (listed.per || own <= 0 ? listedPriceWords(listed) : formatPhp(summary.itemizedTotal)) : summary.itemizedTotal > 0 ? formatPhp(summary.itemizedTotal) : null;
  return { kind: 'nothing_agreed', estimate };
}
