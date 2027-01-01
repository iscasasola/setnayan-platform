import { followFromRows } from './claimed-per-guest-follow';
import { quoteFollowsGuestList, type FollowLine } from './quote-pax-follow';
import { agreedCountFromRow } from './self-added-price-basis';

export type Booking = { vendor_id: string; marketplace_vendor_id: string | null; package_role: string | null; pricing_basis: string | null; pax_quote_base: number | string | null; service_id: string | null };
export type Quote = { vendor_profile_id: string; line_items: FollowLine[] | null; merge_snapshot: { billed_pax?: unknown } | null; resolved_at: string | null };
/** A change both sides agreed to (`vendor_change_orders`, accepted). */
export type Change = { event_vendor_id: string; acknowledged_at: string | null };
export type Follow = { event_vendor_id: string; agreed_guests: number | null; billed_guests: number | null };

/** Which booked suppliers are priced by the head, and for how many (`readPricedByTheHead` reads the rows and says the rule). */
export function pricedByTheHead(bookings: readonly Booking[], quotes: readonly Quote[], follows: readonly Follow[], changes: readonly Change[], noAddedCharge: ReadonlySet<string>): Map<string, number | null> {
  const out = new Map<string, number | null>();
  // A change agreed after the price was ("25 guests instead of 40") moves the total, not the count kept beside it: that count
  // is then not known. A time that is missing counts as after.
  const changedSince = (id: string, since: string | null) =>
    changes.some((c) => c.event_vendor_id === id && (c.acknowledged_at === null || since === null || Date.parse(c.acknowledged_at) >= Date.parse(since)));
  for (const b of bookings) {
    // A line of a package carries no price of its own; its anchor does.
    if (b.package_role !== null && b.package_role !== 'anchor') continue;
    const quote = b.marketplace_vendor_id ? quotes.find((q) => q.vendor_profile_id === b.marketplace_vendor_id && quoteFollowsGuestList(q.line_items)) : undefined;
    if (quote) {
      const billed = quote.merge_snapshot?.billed_pax;
      out.set(b.vendor_id, typeof billed === 'number' && billed > 0 && !changedSince(b.vendor_id, quote.resolved_at) ? Math.floor(billed) : null);
    } else if (b.pricing_basis === 'per_pax') {
      const agreed = agreedCountFromRow('per_pax', b);
      out.set(b.vendor_id, changedSince(b.vendor_id, null) ? null : followFromRows(agreed, follows.find((f) => f.event_vendor_id === b.vendor_id))?.billedGuests ?? agreed);
    } else if (b.service_id !== null && !noAddedCharge.has(b.service_id)) {
      // A set price with a charge for each added guest: the count it covers isn't on the booking. A card that
      // could not be read (hidden, taken down) may charge too, so it counts the same.
      out.set(b.vendor_id, null);
    }
  }
  return out;
}

/**
 * Does locking the guest list at `heads` leave every price as it is? Only when a booked supplier is priced by the head, and
 * each of them is already priced for that many guests or more: a price may go up when the count passes the one it was
 * agreed for (owner, 12 Nov). A count that isn't known, or a read that was refused, is a no: nothing is promised.
 */
export function lockMovesNoPrice(pricedFor: ReadonlyMap<string, number | null> | null, heads: number | null): boolean {
  if (pricedFor === null || pricedFor.size === 0 || heads === null) return false;
  return [...pricedFor.values()].every((n) => n !== null && n >= heads);
}
