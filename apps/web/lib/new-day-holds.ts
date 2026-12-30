import { blockClosesDay, notAvailableShapeOf } from '@/lib/not-available';

/**
 * 🗓 WHAT THE SHOP ALREADY HAS ON THE DAY A CLIENT ASKS TO MOVE TO, said above "Move to <date>" (walk, 30 Dec 2026: the page
 * said the new date "clashes with your calendar" inside a tip and never with what). Numbers only, no other client's name:
 * the teammate who answers may not be the one who has those clients. `null` = it could not be read, which is said too.
 */
export type NewDayHolds = { bookings: number; closed: boolean };

export function newDayHoldsWords(holds: NewDayHolds | null | undefined, day: string): string | null {
  if (holds === undefined) return null;
  if (holds === null) return `Couldn’t check what you already have on ${day}. Look at your calendar first.`;
  if (holds.bookings > 0) return `You already have ${holds.bookings === 1 ? 'a booking' : `${holds.bookings} bookings`} on ${day}.`;
  return holds.closed ? `Your calendar is closed on ${day}.` : null;
}

export type DayBlockRow = { block_source: string; blocked_at: string; blocked_until: string; repeat_rule?: string; repeat_until?: string | null; day_part?: string };

/** One booking per event, plus each outside client; any other block that takes the whole day closes it. */
export function countNewDayHolds(day: string, booked: readonly { event_id: string }[], blocks: readonly DayBlockRow[]): NewDayHolds {
  const onDay = blocks.filter((b) => blockClosesDay(notAvailableShapeOf(b), day));
  const outside = onDay.filter((b) => b.block_source === 'external_client').length;
  return { bookings: new Set(booked.map((b) => b.event_id)).size + outside, closed: onDay.length > outside };
}
