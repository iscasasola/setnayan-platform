'use client';

/**
 * ⭐ ASK FOR APPLE'S RATING ONCE AFTER EACH COMPLETED BOOKING (1.1 build 12; owner 8 Dec 2026: "Suppliers too").
 *
 * Renders nothing. It gets the booking rows the Bookings surface ALREADY read (no new read) and, after the page is
 * shown, asks `lib/native-review.ts` for Apple's sheet for at most ONE booking this device has not asked about yet.
 * Mounted only when that read succeeded, so a failed read asks nothing.
 *
 * "Completed" is the ONE predicate the Bookings list and the thread pill use, `rowReadsCompleted`
 * (lib/vendor-thread-stage.ts), plus `completion_disputed_at` empty: a disputed booking is no moment to ask.
 * "Has rated" is never stored: Apple alone knows, and suppresses.
 */
import { useEffect } from 'react';
import { rowReadsCompleted } from '@/lib/vendor-thread-stage';
import { nativeReviewAvailable, ratingAlreadyAsked, rateAskedBookingKey, scheduleRatingAsk } from '@/lib/native-review';

export type RateBookingFacts = {
  public_id: string | null;
  completion_status: string | null;
  customer_confirmed_received_at: string | null;
  status: string | null;
  completion_disputed_at: string | null;
};

/** The booking to ask about now, or null. Pure: the device keys come in as `asked`. */
export function pickCompletedBookingToRate(
  rows: readonly RateBookingFacts[],
  asked: (key: string) => boolean,
): RateBookingFacts | null {
  return (
    rows.find(
      (r) =>
        Boolean(r.public_id) &&
        rowReadsCompleted(r) &&
        !r.completion_disputed_at &&
        !asked(rateAskedBookingKey(r.public_id as string)),
    ) ?? null
  );
}

export function RateAfterBooking({ rows }: { rows: readonly RateBookingFacts[] }) {
  useEffect(() => {
    if (!nativeReviewAvailable()) return;
    const pick = pickCompletedBookingToRate(rows, ratingAlreadyAsked);
    return pick?.public_id ? scheduleRatingAsk(rateAskedBookingKey(pick.public_id)) : undefined;
  }, [rows]);
  return null;
}
