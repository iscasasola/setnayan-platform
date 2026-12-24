import type { SupabaseClient } from '@supabase/supabase-js';
import { lockRequestStateOf } from './lock-request-state';

/**
 * RETIRE THE ACCEPTED QUOTE OF A BOOKING THAT IS GONE — so its price can never become a new booking.
 *
 * Owner, 25 Dec 2026: "The old accepted price must not silently become a new booking." The deposit, the payment plan,
 * the booking fee and the Book button all read the one `accepted` quote; `superseded` is the status they already
 * ignore, and the shop's next quote is priced afresh. Called where a booking is cancelled, and again where a shop comes
 * back onto the event, which also covers bookings cancelled before this shipped.
 *
 * `admin` = the service client: a couple cannot write a quote's status themselves, so the CALLER has already checked
 * that this person hosts the event. Refuses while a booking stands or is being asked for. Never throws: the cancel (or
 * the ask) has its own answer, and a failure is logged.
 */
export async function retireQuoteOfCancelledBooking(
  admin: SupabaseClient,
  { eventId, vendorProfileId }: { eventId: string; vendorProfileId: string | null },
): Promise<'retired' | 'none' | 'kept' | 'failed'> {
  if (!eventId || !vendorProfileId) return 'none';
  try {
    const { data: picks, error: picksError } = await admin
      .from('event_vendors')
      .select('vendor_id, status, lock_request_state, total_cost_php')
      .eq('event_id', eventId)
      .eq('marketplace_vendor_id', vendorProfileId)
      .is('archived_at', null);
    if (picksError) throw new Error(picksError.message);
    const rows = (picks ?? []) as { vendor_id: string; status: string | null; lock_request_state: string | null; total_cost_php: number | string | null }[];
    if (rows.some((r) => ['locked', 'requested'].includes(lockRequestStateOf(r, true)))) return 'kept';

    const { data: retired, error } = await admin
      .from('vendor_proposals')
      .update({ status: 'superseded', updated_at: new Date().toISOString() })
      .eq('event_id', eventId)
      .eq('vendor_profile_id', vendorProfileId)
      .eq('status', 'accepted')
      .select('total_centavos');
    if (error) throw new Error(error.message);
    const totals = ((retired ?? []) as { total_centavos: number | string | null }[]).map((r) => Number(r.total_centavos ?? 0));
    if (totals.length === 0) return 'none';

    // A pick still on the list carries the price the accept wrote. Only that price is cleared, never one typed since.
    for (const r of rows) {
      if (r.total_cost_php == null || !totals.includes(Math.round(Number(r.total_cost_php) * 100))) continue;
      const { error: priceError } = await admin
        .from('event_vendors')
        .update({ total_cost_php: null, updated_at: new Date().toISOString() })
        .eq('vendor_id', r.vendor_id);
      if (priceError) throw new Error(priceError.message);
    }
    return 'retired';
  } catch (e) {
    console.error('[cancelled-quote] the old accepted quote was not retired', { eventId, vendorProfileId, error: e instanceof Error ? e.message : String(e) });
    return 'failed';
  }
}
