'use client';

/**
 * ⭐ ASK FOR APPLE'S RATING ONCE AFTER EACH SUCCESSFUL EVENT (1.1 build 12; owner 8 Dec 2026: "we want them to rate for
 * every successful event. if they have not rated the app yet.").
 *
 * Renders nothing. It gets My Home's Finished shelf, already read and already ordered most recent first by
 * `splitEventBoard` (no new read, no second sort), and, after the page is shown, asks `lib/native-review.ts` for
 * Apple's sheet for at most ONE event: the first on that shelf this device has not asked about yet. Mounted only when
 * the events read succeeded, so a failed read asks nothing.
 *
 * "Successful" is the ONE reader the Finished shelf uses, `isFinishedEvent` (lib/event-board.ts), asked about the DATE
 * only, plus `archived` false: an archived event may be one the host gave up on, which is no moment to ask. Hosts only:
 * `member_type === 'couple'` (the couple and co-hosts). "Has rated" is never stored: Apple alone knows, and suppresses.
 */
import { useEffect } from 'react';
import { isFinishedEvent, manilaTodayISO } from '@/lib/event-board';
import { nativeReviewAvailable, ratingAlreadyAsked, rateAskedEventKey, scheduleRatingAsk } from '@/lib/native-review';

export type RateEventFacts = {
  public_id: string;
  member_type: string;
  event_date: string | null;
  event_end_date: string | null;
  event_date_precision?: string | null;
  archived: boolean | null;
};

/** The event to ask about now, or null: the first in the shelf's own order. Pure: the device keys come in as `asked`. */
export function pickFinishedEventToRate(
  events: readonly RateEventFacts[],
  todayISO: string,
  asked: (key: string) => boolean,
): RateEventFacts | null {
  return (
    events.find(
      (e) =>
        e.member_type === 'couple' &&
        !e.archived &&
        Boolean(e.public_id) &&
        // The DATE half of the Finished shelf's own reader: `archived` is answered above, so it is passed as false.
        isFinishedEvent({ event_date: e.event_date, event_end_date: e.event_end_date, event_date_precision: e.event_date_precision, archived: false }, todayISO) &&
        !asked(rateAskedEventKey(e.public_id)),
    ) ?? null
  );
}

export function RateAfterEvent({ events }: { events: readonly RateEventFacts[] }) {
  useEffect(() => {
    if (!nativeReviewAvailable()) return;
    const pick = pickFinishedEventToRate(events, manilaTodayISO(), ratingAlreadyAsked);
    return pick ? scheduleRatingAsk(rateAskedEventKey(pick.public_id)) : undefined;
  }, [events]);
  return null;
}
