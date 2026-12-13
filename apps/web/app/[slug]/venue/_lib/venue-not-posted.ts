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
 */
export function venueNotPostedWords(
  eventDate: string | null | undefined,
  eventDatePrecision: string | null | undefined,
  now: Date = new Date(),
): { title: string; line: string | null; dayHasCome: boolean } {
  if (seatDayHasCome(eventDate, eventDatePrecision, now)) {
    return {
      title: 'No 3D room for this event',
      line: 'The hosts didn’t post a room plan. Ask the welcome desk for your table.',
      dayHasCome: true,
    };
  }
  // Before the day the page writes its own "Come back on the day…" sentence through
  // `withDayNote`, so an event with no date never prints a hole (a-dateless-event-prints-no-hole).
  return { title: 'The 3D room opens on the day', line: null, dayHasCome: false };
}
