import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { BOOKED_BY_PAYMENT_EMBED, withEmbeddedPayments } from './booked-by-payment';
import { isBookedStatus } from './booked-status';
import { pricedByTheHead, type Booking, type Follow, type Quote } from './priced-by-the-head';
import { logQueryError } from './supabase/error-detect';

/**
 * 👥 THE BOOKED SUPPLIERS PRICED BY THE HEAD, each with the guests its price is for (`event_vendors.vendor_id` → count).
 *
 * The count is one the booking HOLDS: the accepted quote's `billed_pax`, when the quote has a price per guest, or the
 * guests agreed on a supplier priced per guest. A booking that holds none has `null`: it is never worked out from the
 * guest list or from the hosts' planned count (`pax_quote_base` of any other booking is that count, and is not read).
 * `null` for the whole answer = a read was refused: nothing is said. A set price with a charge for each added guest is in the list with
 * `null` too: the count it covers isn't on the booking.
 */
export async function readPricedByTheHead(supabase: SupabaseClient, eventId: string): Promise<Map<string, number | null> | null> {
  const [bookings, quotes, follows] = await Promise.all([
    supabase
      .from('event_vendors')
      .select(`vendor_id, status, manual_vendor_id, marketplace_vendor_id, package_role, pricing_basis, pax_quote_base, service_id, ${BOOKED_BY_PAYMENT_EMBED}`)
      .eq('event_id', eventId)
      .is('archived_at', null),
    supabase.from('vendor_proposals').select('vendor_profile_id, line_items, merge_snapshot').eq('event_id', eventId).eq('status', 'accepted'),
    supabase.from('event_vendor_guest_follow').select('event_vendor_id, agreed_guests, billed_guests').eq('event_id', eventId),
  ]);
  const refused = bookings.error ?? quotes.error ?? follows.error;
  if (refused) {
    logQueryError('readPricedByTheHead', refused, { event_id: eventId }, 'graceful_degrade');
    return null;
  }
  // One added by hand and paid is booked too, as Budget says it (`lib/booked-by-payment.ts`).
  const rows = withEmbeddedPayments((bookings.data ?? []) as unknown as Array<Booking & Parameters<typeof withEmbeddedPayments>[0][number]>).filter((r) => isBookedStatus(r.status));
  const serviceIds = [...new Set(rows.flatMap((r) => (r.service_id ? [r.service_id] : [])))];
  const charging = serviceIds.length > 0 ? await supabase.from('vendor_services').select('vendor_service_id').in('vendor_service_id', serviceIds).gt('added_pax_price_php', 0) : { data: [], error: null };
  if (charging.error) {
    logQueryError('readPricedByTheHead · services', charging.error, { event_id: eventId }, 'graceful_degrade');
    return null;
  }
  return pricedByTheHead(rows, (quotes.data ?? []) as Quote[], (follows.data ?? []) as Follow[], new Set((charging.data ?? []).map((s) => s.vendor_service_id as string)));
}
