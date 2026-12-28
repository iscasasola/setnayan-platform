/**
 * 📅 BOOKED, AND THE DAY IS NOT SET YET. A booking whose event has only a month ("July 2027") takes no day of the shop's
 * calendar, so the shop is told in words: over that month, and above its yes to another ask in the same month.
 */
import { isBookedStatus } from './booked-status';
import { knownEventDate } from './event-date-words';

/** `month` is "2027-07". */
export type BookedDayNotSet = { month: string; name: string };

type Row = {
  event_id: string;
  status: string | null;
  display_name: string | null;
  event_date: string | null;
  event_date_precision?: string | null;
};

/** The shop's booked events that have a month and no day, one for each event, by month and name. */
export function bookedDayNotSet(rows: readonly Row[]): BookedDayNotSet[] {
  const seen = new Map<string, BookedDayNotSet>();
  for (const r of rows) {
    if (!isBookedStatus(r.status)) continue;
    const known = knownEventDate(r.event_date, r.event_date_precision);
    if (!known || known.length !== 7) continue;
    seen.set(r.event_id, { month: known, name: r.display_name?.trim() || 'A client' });
  }
  return [...seen.values()].sort((a, b) => a.month.localeCompare(b.month) || a.name.localeCompare(b.name));
}

/** Null = nothing to say. */
export function bookedDayNotSetLine(names: readonly string[] | null | undefined): string | null {
  return names?.length ? `Booked, day not set yet: ${names.join(', ')}` : null;
}
