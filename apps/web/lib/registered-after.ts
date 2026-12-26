/**
 * 🤝 A BOOKING REGISTERED AFTER THE EVENT (`event_vendors.work_credit_id`, migration 20271408058269).
 *
 * The shop worked the event and registered it afterwards. Setnayan does not know what the couple paid and does not ask:
 * the booking counts at its total, owes nothing, and is not called paid. An ordinary booking made after its day has no such
 * mark and owes as usual: never read this off "the event is over".
 *
 * Its own read, not one more column in a wider select: until the migration has landed the column is unknown, and a select
 * naming it would be refused whole. Then nothing is registered (`42703`), which is true.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { logQueryError } from './supabase/error-detect';

export const PAYMENTS_NOT_TRACKED = 'Payments not tracked';
export const WORKED_YOUR_EVENT = 'Worked your event';
/** The payment card's one line, on the couple's side and on the shop's. */
export const WORKED_YOUR_EVENT_LINE = 'Worked your event. Payments are not tracked here.';
export const REGISTERED_AFTER_LINE = 'Registered after the event. Payments are not tracked here.';

const NONE: ReadonlySet<string> = new Set();

/** The booking ids registered after the event, by event or by booking. null = the read was refused. */
export async function readRegisteredAfter(
  db: SupabaseClient,
  by: { eventId: string } | { vendorIds: readonly string[] },
): Promise<ReadonlySet<string> | null> {
  if ('vendorIds' in by && by.vendorIds.length === 0) return NONE;
  const q = db.from('event_vendors').select('vendor_id').not('work_credit_id', 'is', null);
  const { data, error } = await ('eventId' in by ? q.eq('event_id', by.eventId) : q.in('vendor_id', [...by.vendorIds]));
  if (error) {
    if (error.code === '42703') return NONE;
    logQueryError('readRegisteredAfter', error, 'eventId' in by ? { event_id: by.eventId } : {}, 'graceful_degrade');
    return null;
  }
  return new Set(((data ?? []) as { vendor_id: string }[]).map((r) => r.vendor_id));
}
