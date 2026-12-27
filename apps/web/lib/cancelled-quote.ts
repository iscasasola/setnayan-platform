/**
 * A QUOTE WHOSE BOOKING WAS CANCELLED SAYS SO, AND OFFERS THE NEXT STEP.
 *
 * Owner, 25 Dec 2026 ("yes to all four small choices"): after a couple cancels a booking its quote went on saying
 * "Accepted · not booked yet" with nothing to press. It reads "Cancelled" to both sides, and the couple can ask that
 * shop again. The old accepted price must never quietly become a new booking.
 *
 * ── HOW IT IS KNOWN (no new column, no new status) ──────────────────────────
 *   · Cancelling retires the accepted quote (`cancelled-quote.server.ts` writes `superseded`, the one status every
 *     reader of "the accepted quote" already ignores). A quote retired by a NEWER quote is never the newest, so the
 *     newest quote being `superseded` means: its booking was cancelled and nothing has replaced it.
 *   · A booking cancelled before this shipped still has an `accepted` quote. Accepting always puts the shop on the
 *     event's suppliers in the same transaction, so `accepted` with no supplier row (`bookingGone`) means the same. So does a pick whose
 *     agreed booking was undone AFTER the quote was accepted.
 *
 * Pure. `bookingGone` is set only by a read that SUCCEEDED; unknown is never "cancelled".
 */
import type { LockRequestState } from './lock-request-state';

export const QUOTE_CANCELLED_WORD = 'Cancelled';
export const ASK_THIS_SHOP_AGAIN = 'Ask this shop again';
export const ASKED_AGAIN_LINE = 'You asked this shop again. Their new quote will show here.';
/** The couple's own message in the same conversation. It names no price: the shop sends a new quote. */
export const ASK_AGAIN_MESSAGE = 'Hi! We cancelled our booking with you, and we would like to ask again. Could you send us a new quote?';
/** The same ask where no booking is known: a quote can be over without one, as when a package was asked for and not agreed. */
export const ASK_AGAIN_NO_BOOKING_MESSAGE = 'Hi! We would like to ask you again. Could you send us a new quote?';
export const ASK_AGAIN_MESSAGES: readonly string[] = [ASK_AGAIN_MESSAGE, ASK_AGAIN_NO_BOOKING_MESSAGE];

export type CancelledQuoteFacts = {
  status: string;
  /** Is this the newest quote between this event and this shop? */
  isLatest: boolean;
  handshake?: { state: LockRequestState; bookingGone?: boolean } | null;
};

export function quoteWasCancelled({ status, isLatest, handshake = null }: CancelledQuoteFacts): boolean {
  if (!isLatest) return false;
  if (status === 'superseded') return true;
  return status === 'accepted' && handshake?.bookingGone === true;
}

/** When a pick's AGREED booking was undone while the shop stayed on the list; null when it was not. */
export function bookingUndoneAt(row: {
  lock_request_state: string | null;
  lock_agreed_at: string | null;
  lock_request_cancelled_at: string | null;
}): string | null {
  return row.lock_request_state === 'cancelled' && row.lock_agreed_at ? row.lock_request_cancelled_at : null;
}

/** Ask again only while no booking stands and none is being asked for. */
export function mayAskAgain(facts: CancelledQuoteFacts): boolean {
  const state = facts.handshake?.state ?? null;
  return quoteWasCancelled(facts) && state !== 'locked' && state !== 'requested';
}

/** The ids of the quotes, among these rows, that read "Cancelled": the newest sent one of each pair, when retired. */
export function cancelledQuoteIds(
  rows: readonly { proposal_id: string; status: string; created_at: string; event_id?: string | null }[],
): ReadonlySet<string> {
  const newest = new Map<string, { proposal_id: string; status: string; created_at: string }>();
  for (const r of rows) {
    if (r.status === 'draft') continue;
    const key = r.event_id ?? '';
    const best = newest.get(key);
    if (!best || r.created_at > best.created_at) newest.set(key, r);
  }
  return new Set([...newest.values()].filter((r) => r.status === 'superseded').map((r) => r.proposal_id));
}
