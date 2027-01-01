import 'server-only';

import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { readInChunks } from '@/lib/read-all-pages';
import { BOOKED_EVENT_VENDOR_STATUSES } from '@/lib/booked-status';
import { resolveEventFeeGates } from '@/lib/vendor-event-fee-access.server';
import { loadVenueBookings, PLACE_CATEGORIES, resolveEventVenues, type EventVenueColumns } from '@/lib/event-venues';
import { reconcileStageWithPayload, type EventAccessStage, type EventAccessDecision, type RedactableBrief } from '@/lib/event-access-stage';
import { shopPlaces, type ShopPlace } from '@/lib/shop-places';

const PLACE_COLUMNS =
  'venue_name, venue_address, venue_latitude, venue_longitude, std_film_ceremony_name, std_film_venue_name, ceremony_venue_address, ceremony_venue_latitude, ceremony_venue_longitude';

/**
 * The event's places for a shop that is BOOKED and may read the event's place today. The caller proves the booking
 * and hands over the shop's fee gate and brief; this reads with the service role, so a fee that is due, that could not be
 * read, or that the database itself held the brief back for reads nothing. `null` = the caller keeps the typed place it has.
 */
export async function readShopPlaces(
  eventId: string,
  may: { booked: boolean; gate: { stage: EventAccessStage; access: Pick<EventAccessDecision, 'reason'> }; brief: RedactableBrief | null },
): Promise<ShopPlace[] | null> {
  if (!may.booked || !may.brief || may.gate.access.reason === 'fee_unreadable') return null;
  if (reconcileStageWithPayload(may.gate.stage, may.brief) !== 'unlocked') return null;
  try {
    const admin = createAdminClient();
    const [row, bookings] = await Promise.all([
      admin.from('events').select(PLACE_COLUMNS).eq('event_id', eventId).maybeSingle(),
      loadVenueBookings(admin, eventId),
    ]);
    if (row.error) logQueryError('readShopPlaces', row.error, { event_id: eventId }, 'graceful_degrade');
    return row.data ? shopPlaces(resolveEventVenues(bookings, row.data as EventVenueColumns)) : null;
  } catch (e) {
    console.error('[readShopPlaces] not read:', e);
    return null;
  }
}

/**
 * THE PLACES OF MANY EVENTS, for a list. Ungated: only for events whose place the caller may read already. One read of
 * the events and one that asks which of them have a booked place; only those read their bookings. An event that could not be
 * read is not in the answer, and no place in a list beats a wrong one.
 */
export async function placesOfEvents(eventIds: readonly string[]): Promise<Map<string, ShopPlace[]>> {
  const out = new Map<string, ShopPlace[]>();
  const ids = [...new Set(eventIds)];
  if (ids.length === 0) return out;
  const admin = createAdminClient();
  const [events, booked] = await Promise.all([
    readInChunks<EventVenueColumns & { event_id: string }>(ids, (part) => admin.from('events').select(`event_id, ${PLACE_COLUMNS}`).in('event_id', part)),
    readInChunks<{ event_id: string }>(ids, (part) =>
      admin
        .from('event_vendors')
        .select('event_id')
        .in('event_id', part)
        .in('category', [...PLACE_CATEGORIES])
        .in('status', [...BOOKED_EVENT_VENDOR_STATUSES])
        .is('archived_at', null),
    ),
  ]);
  const refused = events.error ?? booked.error;
  if (refused) {
    logQueryError('placesOfEvents', refused, { events: ids.length }, 'graceful_degrade');
    return out;
  }
  const withBooking = new Set((booked.rows ?? []).map((r) => r.event_id));
  await Promise.all(
    (events.rows ?? []).map(async (e) => {
      const bookings = withBooking.has(e.event_id) ? await loadVenueBookings(admin, e.event_id) : { ceremony: null, reception: null };
      out.set(e.event_id, shopPlaces(resolveEventVenues(bookings, e)));
    }),
  );
  return out;
}

/**
 * THE SAME, AS THE SHOP'S PAGE OF EACH CLIENT SAYS IT (coordinator, 1 Jan 2027: every list follows the page's gate). A booked
 * event whose fee gate is open has its places; an event not booked yet keeps its typed place while the page shows it. Any
 * other event is not in the answer: its list says the area, or nothing.
 */
export async function readListedPlaces(shopId: string, events: ReadonlyArray<{ eventId: string; booked: boolean; typed?: string | null }>): Promise<Map<string, ShopPlace[]>> {
  const out = new Map<string, ShopPlace[]>();
  try {
    const idsOf = (booked: boolean) => [...new Set(events.filter((e) => e.booked === booked).map((e) => e.eventId))];
    const [bookedIds, otherIds] = [idsOf(true), idsOf(false)];
    const [feeOf, before] = await Promise.all([resolveEventFeeGates(shopId, bookedIds), resolveEventFeeGates(shopId, otherIds, { booked: false })]);
    const open = bookedIds.filter((id) => feeOf.get(id)?.stage === 'unlocked' && feeOf.get(id)?.access.reason !== 'fee_unreadable');
    for (const [id, places] of await placesOfEvents(open)) out.set(id, places);
    for (const e of events) {
      const typed = e.typed?.trim();
      if (!e.booked && typed && before.get(e.eventId)?.stage === 'unlocked') out.set(e.eventId, [{ label: 'Venue', name: typed, address: null }]);
    }
  } catch (e) {
    console.error('[readListedPlaces] not read:', e);
  }
  return out;
}
