import type { SupabaseClient } from '@supabase/supabase-js';
import { ASK_AGAIN_MESSAGE, ASK_AGAIN_NO_BOOKING_MESSAGE, bookingUndoneAt } from './cancelled-quote';
import { lockRequestStateOf } from './lock-request-state';

type PickRow = {
  vendor_id: string;
  status: string | null;
  lock_request_state: string | null;
  lock_agreed_at: string | null;
  lock_request_cancelled_at: string | null;
  archived_at: string | null;
  archived_by_lock_of: string | null;
  total_cost_php: number | string | null;
};

/**
 * RETIRE THE ACCEPTED QUOTE OF A BOOKING THAT IS GONE — so its price can never become a new booking.
 *
 * Owner, 25 Dec 2026: "The old accepted price must not silently become a new booking." The deposit, the payment plan,
 * the booking fee and the Book button all read the one `accepted` quote; `superseded` is the status they already
 * ignore, and the shop's next quote is priced afresh. Called where a booking is cancelled, and again where a shop comes
 * back onto the event, which also covers bookings cancelled before this shipped.
 *
 * `admin` = the service client: a couple cannot write a quote's status themselves, so the CALLER has already checked
 * that this person hosts the event. Never throws: the cancel (or the ask) has its own answer, and a failure is logged.
 *
 * ACCEPTED IS NOT BOOKED, AND NOT CANCELLED EITHER. A couple who accepted and has not pressed Book yet keeps their
 * quote. So it is retired only when one of these is true, and never while a booking stands or is being asked for:
 *   · `cancelled`: the caller has just cancelled the booking;
 *   · nothing of this shop is left on the event. Accepting always puts the shop there, so an accepted quote with no pick
 *     is a booking that was cancelled or a shop that was taken off. Ask this BEFORE adding a new pick. A pick set aside
 *     because another shop was booked (`archived_by_lock_of`) is still there: it comes back by itself;
 *   · the pick itself says its agreed booking was undone, for quotes accepted before that moment only.
 */
export async function retireQuoteOfCancelledBooking(
  admin: SupabaseClient,
  { eventId, vendorProfileId, cancelled = false }: { eventId: string; vendorProfileId: string | null; cancelled?: boolean },
): Promise<'retired' | 'none' | 'kept' | 'failed'> {
  if (!eventId || !vendorProfileId) return 'none';
  try {
    const { data: picks, error: picksError } = await admin
      .from('event_vendors')
      .select('vendor_id, status, lock_request_state, lock_agreed_at, lock_request_cancelled_at, archived_at, archived_by_lock_of, total_cost_php')
      .eq('event_id', eventId)
      .eq('marketplace_vendor_id', vendorProfileId);
    if (picksError) throw new Error(picksError.message);
    const rows = ((picks ?? []) as PickRow[]).filter((r) => !r.archived_at || r.archived_by_lock_of);
    const live = rows.filter((r) => !r.archived_at);
    if (live.some((r) => ['locked', 'requested'].includes(lockRequestStateOf(r, true)))) return 'kept';
    const undoneAt = cancelled || rows.length === 0 ? null : (live.map(bookingUndoneAt).find(Boolean) ?? null);
    if (!cancelled && rows.length > 0 && !undoneAt) return 'kept';

    let accepted = admin
      .from('vendor_proposals')
      .update({ status: 'superseded', updated_at: new Date().toISOString() })
      .eq('event_id', eventId)
      .eq('vendor_profile_id', vendorProfileId)
      .eq('status', 'accepted');
    if (undoneAt) accepted = accepted.lt('resolved_at', undoneAt);
    const { data: retired, error } = await accepted.select('total_centavos');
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

/**
 * The couple's words when they ask a shop again. "We cancelled our booking with you" only where the event shows one: an
 * agreed booking that was undone, or a package that was let go. Otherwise, and when it cannot be read, the words that are
 * true either way.
 */
export async function askAgainMessage(admin: SupabaseClient, { eventId, vendorProfileId }: { eventId: string; vendorProfileId: string }): Promise<string> {
  const [picks, packages] = await Promise.all([
    admin.from('event_vendors').select('lock_request_state, lock_agreed_at, lock_request_cancelled_at').eq('event_id', eventId).eq('marketplace_vendor_id', vendorProfileId),
    admin.from('event_vendor_packages').select('booking_id, vendor_packages!inner(vendor_profile_id)').eq('event_id', eventId).eq('status', 'released').eq('vendor_packages.vendor_profile_id', vendorProfileId).limit(1),
  ]);
  for (const { error } of [picks, packages]) if (error) console.error('[supabase-error] askAgainMessage', { eventId, vendorProfileId, error: error.message });
  const undone = ((picks.data ?? []) as Parameters<typeof bookingUndoneAt>[0][]).some((r) => bookingUndoneAt(r));
  return undone || (packages.data ?? []).length > 0 ? ASK_AGAIN_MESSAGE : ASK_AGAIN_NO_BOOKING_MESSAGE;
}
