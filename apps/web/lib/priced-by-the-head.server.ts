import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { BOOKED_BY_PAYMENT_EMBED, withEmbeddedPayments } from './booked-by-payment';
import { isBookedStatus } from './booked-status';
import { pricedByTheHead, type Booking, type Change, type Follow, type Quote } from './priced-by-the-head';
import { logQueryError } from './supabase/error-detect';

/**
 * 👥 THE BOOKED SUPPLIERS PRICED BY THE HEAD, each with the guests its price is for (`event_vendors.vendor_id` → count).
 *
 * The count is one the booking HOLDS: the accepted quote's `billed_pax`, when the quote has a price per guest, or the
 * guests agreed on a supplier priced per guest. A booking that holds none has `null`: it is never worked out from the
 * guest list or from the hosts' planned count (`pax_quote_base` of any other booking is that count, and is not read).
 * `null` for the whole answer = a read was refused: nothing is said. A set price with a charge for each added guest is in the list with
 * `null` too: the count it covers isn't on the booking, and so is a count with an accepted change after it.
 */
export async function readPricedByTheHead(supabase: SupabaseClient, eventId: string): Promise<Map<string, number | null> | null> {
  const [bookings, quotes, follows, changes] = await Promise.all([
    supabase
      .from('event_vendors')
      .select(`vendor_id, status, manual_vendor_id, marketplace_vendor_id, package_role, pricing_basis, pax_quote_base, service_id, ${BOOKED_BY_PAYMENT_EMBED}`)
      .eq('event_id', eventId)
      .is('archived_at', null),
    supabase.from('vendor_proposals').select('vendor_profile_id, line_items, merge_snapshot, resolved_at').eq('event_id', eventId).eq('status', 'accepted'),
    supabase.from('event_vendor_guest_follow').select('event_vendor_id, agreed_guests, billed_guests').eq('event_id', eventId),
    supabase.from('vendor_change_orders').select('event_vendor_id, acknowledged_at').eq('event_id', eventId).eq('status', 'accepted'),
  ]);
  const refused = bookings.error ?? quotes.error ?? follows.error ?? changes.error;
  if (refused) {
    logQueryError('readPricedByTheHead', refused, { event_id: eventId }, 'graceful_degrade');
    return null;
  }
  // One added by hand and paid is booked too, as Budget says it (`lib/booked-by-payment.ts`).
  const rows = withEmbeddedPayments((bookings.data ?? []) as unknown as Array<Booking & Parameters<typeof withEmbeddedPayments>[0][number]>).filter((r) => isBookedStatus(r.status));
  const serviceIds = [...new Set(rows.flatMap((r) => (r.service_id ? [r.service_id] : [])))];
  const cards = serviceIds.length > 0 ? await supabase.from('vendor_services').select('vendor_service_id, added_pax_price_php').in('vendor_service_id', serviceIds) : { data: [], error: null };
  if (cards.error) {
    logQueryError('readPricedByTheHead · services', cards.error, { event_id: eventId }, 'graceful_degrade');
    return null;
  }
  // Only a card that answered, and charges nothing for added guests, is left out of the list.
  const noCharge = new Set((cards.data ?? []).filter((s) => !(Number(s.added_pax_price_php ?? 0) > 0)).map((s) => s.vendor_service_id as string));
  return pricedByTheHead(rows, (quotes.data ?? []) as Quote[], (follows.data ?? []) as Follow[], (changes.data ?? []) as Change[], noCharge);
}
