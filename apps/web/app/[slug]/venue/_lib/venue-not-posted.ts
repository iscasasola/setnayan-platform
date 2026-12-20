import { seatDayHasCome } from '@/lib/guests-may-see-seats';

/**
 * 🏛 THE "NO 3D ROOM" PLATE SAYS WHAT IS TRUE (walk #8925 L2, 9 Dec 2026).
 *
 * `public_venue_scene` answers `{published: false}` when the event has no room
 * plan to show. Before the day that can still change, so "opens on the day" is
 * honest. On the day it is not: nothing will open, and a guest standing at the
 * venue was told to come back to a room that does not exist. On or after the
 * day the plate says plainly that no 3D room was posted.
 *
 * The day test is THE one in `lib/guests-may-see-seats.ts`, the same rule the
 * seat doors use, so the plate and the doors never disagree about "the day".
 *
 * 🕯 AFTER THE DAY (guest walk round 2, 20 Dec 2026): "Ask the welcome desk for your table." is an errand for a day
 * that is over — there is no desk to ask. `dayOver` is The Day's own closing instant (06:00 the morning after the
 * LAST day, at the venue: `theDayIsOverAt(theDayFor(event))`, the seat pass's rule), so a three-day event keeps the
 * line through its last evening. After it the plate says only that no room plan was posted.
 */
const VENUE_NOT_POSTED_LINE = 'The hosts didn’t post a room plan.';
/** Only while there is a desk to ask: on the day(s), never after The Day has closed. */
export const VENUE_ASK_THE_DESK = 'Ask the welcome desk for your table.';

export function venueNotPostedWords(
  eventDate: string | null | undefined,
  eventDatePrecision: string | null | undefined,
  now: Date = new Date(),
  dayOver = false,
): { title: string; line: string | null; dayHasCome: boolean } {
  if (seatDayHasCome(eventDate, eventDatePrecision, now)) {
    return {
      title: 'No 3D room for this event',
      line: dayOver ? VENUE_NOT_POSTED_LINE : `${VENUE_NOT_POSTED_LINE} ${VENUE_ASK_THE_DESK}`,
      dayHasCome: true,
    };
  }
  // Before the day the page writes its own "Come back on the day…" sentence through
  // `withDayNote`, so an event with no date never prints a hole (a-dateless-event-prints-no-hole).
  return { title: 'The 3D room opens on the day', line: null, dayHasCome: false };
}
