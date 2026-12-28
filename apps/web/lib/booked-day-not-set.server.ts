import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { BOOKED_EVENT_VENDOR_STATUSES } from './booked-status';
import { bookedDayNotSet } from './booked-day-not-set';
import { readClientsOpenToMe } from './clients-given-to-me.server';
import { lastPossibleEventDay } from './event-date-words';
import { logQueryError } from './supabase/error-detect';
import { createClient } from './supabase/server';

type EventBits = { display_name: string | null; event_date: string | null; event_date_precision: string | null };
const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? v[0] : v) ?? null;

/**
 * For an ask the shop is about to answer: the names of its other bookings in the ask's month whose day is not set yet.
 * A client that doesn't open for whoever is reading keeps its place without its name.
 * Null when it could not be read (logged); the line is then left out and the yes stands as it did.
 *
 * MUST be called with the service-role client, after the page proved the caller owns this shop.
 */
export async function readBookedDayNotSetForAsk(
  admin: SupabaseClient,
  args: { vendorProfileId: string | null | undefined; eventVendorId: string },
): Promise<string[] | null> {
  if (!args.vendorProfileId) return null;
  const ask = await admin
    .from('event_vendors')
    .select('event_id, events!event_vendors_event_id_fkey!inner(event_date)')
    .eq('vendor_id', args.eventVendorId)
    .eq('marketplace_vendor_id', args.vendorProfileId)
    .maybeSingle();
  if (ask.error) {
    logQueryError('readBookedDayNotSetForAsk.ask', ask.error, { eventVendorId: args.eventVendorId }, 'graceful_degrade');
    return null;
  }
  const row = ask.data as { event_id: string; events: { event_date: string | null } | { event_date: string | null }[] | null } | null;
  // A month is stored as its first day, so the stored day names the month at either precision.
  const month = one(row?.events)?.event_date?.slice(0, 7);
  if (!row || !month) return [];
  const booked = await admin
    .from('event_vendors')
    .select('event_id, status, events!event_vendors_event_id_fkey!inner(display_name, event_date, event_date_precision)')
    .eq('marketplace_vendor_id', args.vendorProfileId)
    .in('status', [...BOOKED_EVENT_VENDOR_STATUSES])
    .is('archived_at', null)
    .neq('event_id', row.event_id)
    .eq('events.event_date_precision', 'month')
    .gte('events.event_date', `${month}-01`)
    .lte('events.event_date', lastPossibleEventDay(`${month}-01`, 'month'));
  if (booked.error) {
    logQueryError('readBookedDayNotSetForAsk.booked', booked.error, { eventVendorId: args.eventVendorId }, 'graceful_degrade');
    return null;
  }
  const rows = ((booked.data ?? []) as unknown as { event_id: string; status: string | null; events: EventBits | EventBits[] | null }[]).flatMap((b) => {
    const e = one(b.events);
    return e ? [{ event_id: b.event_id, status: b.status, ...e }] : [];
  });
  if (rows.length === 0) return [];
  // Whose names are said is the reader's own question, so it is asked with their session.
  const open = await readClientsOpenToMe(await createClient(), args.vendorProfileId, rows.map((r) => r.event_id));
  return bookedDayNotSet(rows, open).map((b) => b.name);
}
