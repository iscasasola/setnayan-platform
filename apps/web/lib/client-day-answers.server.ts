import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { BOOKED_EVENT_VENDOR_STATUSES } from '@/lib/booked-status';
import { countNewDayHolds, type DayBlockRow, type NewDayHolds } from '@/lib/new-day-holds';
import { NOT_AVAILABLE_COLUMNS, notAvailableWindowFilter } from '@/lib/not-available';
import { logQueryError } from '@/lib/supabase/error-detect';
import { readDateChangeAsks, readDeletionRequests } from '@/lib/vendor-overview-desk-reads';
import { dateChangeCardOf, deleteRequestCardOf, type WhatsNewCard } from '@/lib/vendor-overview';

/** The bookings and closed days the shop has on `day`, other than this event's own. Null = it could not be read. */
export async function readNewDayHolds(admin: SupabaseClient, vendorProfileId: string, eventId: string, day: string): Promise<NewDayHolds | null> {
  const [booked, blocks] = await Promise.all([
    admin
      .from('event_vendors')
      .select('event_id, events!event_vendors_event_id_fkey!inner(event_date, event_date_precision)')
      .eq('marketplace_vendor_id', vendorProfileId)
      .in('status', [...BOOKED_EVENT_VENDOR_STATUSES])
      .is('archived_at', null)
      .neq('event_id', eventId)
      .eq('events.event_date', day)
      .eq('events.event_date_precision', 'day'),
    admin
      .from('vendor_calendar_blocks')
      .select(`block_source, blocked_at, blocked_until, ${NOT_AVAILABLE_COLUMNS}`)
      .eq('vendor_profile_id', vendorProfileId)
      .neq('block_source', 'setnayan_booking')
      .lte('blocked_at', `${day}T23:59:59+08:00`)
      .or(notAvailableWindowFilter(`${day}T00:00:00+08:00`)),
  ]);
  if (booked.error || blocks.error) {
    logQueryError('client-day-answers: the new day', booked.error ?? blocks.error, { event_id: eventId }, 'graceful_degrade');
    return null;
  }
  return countNewDayHolds(day, (booked.data ?? []) as Array<{ event_id: string }>, (blocks.data ?? []) as DayBlockRow[]);
}

export type ClientDayAnswerCard = Extract<WhatsNewCard, { kind: 'date_change' | 'delete_request' }>;

/**
 * 🗓 THE TWO ANSWERS THAT LEFT TODAY, FOR ONE CLIENT (THE ONE BUILD A8, 8 Nov 2026 — owner v112 *"Jump"*): the open
 * date-change asks (Move · Unlock) and the open delete request (Agree to remove · Keep it) for THIS event, read with
 * the very readers the Today desk used (`readDateChangeAsks`, `readDeletionRequests`) and shaped by the same mappers
 * (`dateChangeCardOf`, `deleteRequestCardOf`) — so the card on Details is the card Today held.
 *
 * Admin-scoped to this shop's own rows (`vendor_profile_id` / `marketplace_vendor_id`), like the desk.
 * 🔴 `complete: false` = a read was refused or short — Details says the requests could not load, never "none".
 */
export async function readClientDayAnswers(
  admin: SupabaseClient,
  vendorProfileId: string,
  eventId: string,
  meta: { coupleName: string | null; eventDate: string | null },
): Promise<{ cards: ClientDayAnswerCard[]; complete: boolean }> {
  const [dates, deletions] = await Promise.all([
    readDateChangeAsks(admin, vendorProfileId).catch((e: unknown) => ({ rows: [], error: String(e), complete: false })),
    readDeletionRequests(admin, vendorProfileId).catch((e: unknown) => ({ rows: [], error: String(e), complete: false })),
  ]);
  if (dates.error) logQueryError('client-day-answers: date changes', { message: dates.error }, { event_id: eventId }, 'graceful_degrade');
  if (deletions.error) logQueryError('client-day-answers: delete requests', { message: deletions.error }, { event_id: eventId }, 'graceful_degrade');
  const cards: ClientDayAnswerCard[] = [
    ...(await Promise.all(
      dates.rows
        .filter((r) => r.event_id === eventId)
        .map((r) => dateChangeCardOf(r, meta.coupleName))
        .map(async (c) => (c.proposedPrecision === 'day' ? { ...c, newDayHolds: await readNewDayHolds(admin, vendorProfileId, eventId, c.proposedDate) } : c)),
    )),
    ...deletions.rows
      .filter((r) => r.event_id === eventId)
      .map((r) => deleteRequestCardOf({ eventId: r.event_id, eventVendorId: r.vendor_id, requestedAt: r.delete_requested_at }, meta)),
  ];
  return { cards, complete: dates.complete && deletions.complete };
}
