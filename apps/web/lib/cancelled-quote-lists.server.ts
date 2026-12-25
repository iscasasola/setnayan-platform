import type { SupabaseClient } from '@supabase/supabase-js';
import { bookingUndoneAt, cancelledQuoteIds, quoteWasCancelled } from './cancelled-quote';
import { logQueryError } from './supabase/error-detect';

export type ListedQuote = { proposal_id: string; status: string; created_at: string; event_id: string | null; resolved_at?: string | null };

/**
 * WHICH QUOTES IN A SHOP'S LISTS READ "CANCELLED", bookings cancelled before 25 Dec 2026 included.
 *
 * Since that day a cancel retires the accepted quote, and `cancelledQuoteIds` sees it from the rows alone. An older one is
 * still `accepted`, and the chat card knows it from the couple's list: accepting always puts the shop there, so no pick
 * left (or an agreed booking undone after the accept) means cancelled. This asks the same question once for a whole list.
 *
 * `admin` = the service client: a shop cannot read a couple's list, and only yes or no leaves here. Pass every quote this
 * shop sent to these events. A read that fails names nothing cancelled that the rows do not already say.
 */
export async function cancelledQuoteIdsInLists(
  admin: SupabaseClient,
  vendorProfileId: string,
  quotes: readonly ListedQuote[],
): Promise<ReadonlySet<string>> {
  const known = cancelledQuoteIds(quotes);
  const newest = new Map<string, ListedQuote>();
  for (const q of quotes) {
    if (!q.event_id || q.status === 'draft') continue;
    const best = newest.get(q.event_id);
    if (!best || q.created_at > best.created_at) newest.set(q.event_id, q);
  }
  const accepted = [...newest.values()].filter((q) => q.status === 'accepted');
  if (accepted.length === 0) return known;

  const { data, error } = await admin
    .from('event_vendors')
    .select('event_id, lock_request_state, lock_agreed_at, lock_request_cancelled_at')
    .eq('marketplace_vendor_id', vendorProfileId)
    .in('event_id', accepted.map((q) => q.event_id as string))
    // A pick set aside because another shop was booked is still there: it comes back by itself.
    .or('archived_at.is.null,archived_by_lock_of.not.is.null');
  if (error || !data) {
    logQueryError('cancelledQuoteIdsInLists', error, { vendorProfileId }, 'graceful_degrade');
    return known;
  }
  const picks = data as { event_id: string; lock_request_state: string | null; lock_agreed_at: string | null; lock_request_cancelled_at: string | null }[];
  const ids = new Set(known);
  for (const q of accepted) {
    const mine = picks.filter((p) => p.event_id === q.event_id);
    const undone = mine.map(bookingUndoneAt).find(Boolean) ?? null;
    const bookingGone = mine.length === 0 || (undone !== null && !!q.resolved_at && Date.parse(q.resolved_at) < Date.parse(undone));
    if (quoteWasCancelled({ status: q.status, isLatest: true, handshake: { state: 'none', bookingGone } })) ids.add(q.proposal_id);
  }
  return ids;
}
