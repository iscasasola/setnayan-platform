import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { inBatches, UNBOOKABLE_MAX_DAYS } from './bench-bookable-days';
import { dateFitOf, type CalendarTruth } from './calendar-truth';
import { readCalendarTruth } from './calendar-truth.server';
import { linesRefusedOn } from './date-clash.server';
import { CONFIRMED_VENDOR_STATUSES } from './events';
import type { MatrixVendorState } from './schedule-matrix';
import type { EventVendorRow } from './vendors';

/**
 * 🗓 "CAN THEY TAKE THIS DAY?" FOR EVERY DOOR THAT RANKS DAYS — Help me choose (Suppliers and the Maker), Find your date
 * and the candidate dates. A full, closed or held day counts, never only a blocked one:
 *   · a BOOKED supplier is asked what its seat will be asked (`linesRefusedOn`, the same question the pick itself asks),
 *     so a day offered here is not refused a moment later, and the event's own seat never counts against it;
 *   · any other supplier goes by the calendar truth (`readCalendarTruth`): refused · free · no calendar yet.
 * The two halves are what `buildScheduleMatrix` takes. The caller has already proven that the viewer is on the event.
 */
type Picked = Pick<EventVendorRow, 'vendor_id' | 'marketplace_vendor_id' | 'status'>;
const isBooked = (v: Picked) => (CONFIRMED_VENDOR_STATUSES as readonly string[]).includes(v.status);

export function askTheirDays(admin: SupabaseClient, eventId: string, vendors: readonly EventVendorRow[]) {
  return {
    truth: (days: readonly string[], ids: readonly string[]) => readCalendarTruth({ admin, supplierIds: ids, days }),
    refusedLines: (days: readonly string[]) => linesRefusedOn(admin, eventId, vendors.filter(isBooked), days),
  };
}

/** One supplier's state on one day, from the two halves — the rule `buildScheduleMatrix` folds by. */
export function stateOnDay(
  v: Picked,
  day: string,
  read: { truth: ReadonlyMap<string, CalendarTruth>; refusedLines: ReadonlyMap<string, ReadonlySet<string>> },
): MatrixVendorState {
  if (!v.marketplace_vendor_id) return 'unknown';
  if (isBooked(v)) return read.refusedLines.get(v.vendor_id)?.has(day) ? 'booked' : 'open';
  const fit = dateFitOf(read.truth.get(v.marketplace_vendor_id), day);
  return fit === 'booked' ? 'booked' : fit === 'free' ? 'open' : 'unknown';
}

/** The same two halves over a list of days of any length (the calendar answers 31 days a call). Unread THROWS. */
export async function readTheirDays(admin: SupabaseClient, eventId: string, vendors: readonly EventVendorRow[], days: readonly string[]) {
  const ask = askTheirDays(admin, eventId, vendors);
  const ids = [...new Set(vendors.filter((v) => !isBooked(v)).flatMap((v) => v.marketplace_vendor_id ?? []))];
  const [parts, refusedLines] = await Promise.all([
    Promise.all(inBatches(days, UNBOOKABLE_MAX_DAYS).map((some) => ask.truth(some, ids))),
    ask.refusedLines(days),
  ]);
  const truth = new Map<string, CalendarTruth>();
  for (const part of parts) {
    if (!part) throw new Error('the suppliers’ calendars could not be read');
    for (const [id, t] of part) truth.set(id, { set: t.set, refused: new Set([...(truth.get(id)?.refused ?? []), ...t.refused]) });
  }
  return { truth, refusedLines };
}
