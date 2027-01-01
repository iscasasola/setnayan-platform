import { followFromRows } from './claimed-per-guest-follow';
import { quoteFollowsGuestList, type FollowLine } from './quote-pax-follow';
import { agreedCountFromRow } from './self-added-price-basis';

export type Booking = { vendor_id: string; marketplace_vendor_id: string | null; package_role: string | null; pricing_basis: string | null; pax_quote_base: number | string | null };
export type Quote = { vendor_profile_id: string; line_items: FollowLine[] | null; merge_snapshot: { billed_pax?: unknown } | null };
export type Follow = { event_vendor_id: string; agreed_guests: number | null; billed_guests: number | null };

/** Which booked suppliers are priced by the head, and for how many (`readPricedByTheHead` reads the rows and says the rule). */
export function pricedByTheHead(bookings: readonly Booking[], quotes: readonly Quote[], follows: readonly Follow[]): Map<string, number | null> {
  const out = new Map<string, number | null>();
  for (const b of bookings) {
    // A line of a package carries no price of its own; its anchor does.
    if (b.package_role !== null && b.package_role !== 'anchor') continue;
    const quote = b.marketplace_vendor_id ? quotes.find((q) => q.vendor_profile_id === b.marketplace_vendor_id && quoteFollowsGuestList(q.line_items)) : undefined;
    if (quote) {
      const billed = quote.merge_snapshot?.billed_pax;
      out.set(b.vendor_id, typeof billed === 'number' && billed > 0 ? Math.floor(billed) : null);
    } else if (b.pricing_basis === 'per_pax') {
      const agreed = agreedCountFromRow('per_pax', b);
      out.set(b.vendor_id, followFromRows(agreed, follows.find((f) => f.event_vendor_id === b.vendor_id))?.billedGuests ?? agreed);
    }
  }
  return out;
}
