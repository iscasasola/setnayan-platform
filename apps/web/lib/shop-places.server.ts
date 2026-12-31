import 'server-only';

import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { loadVenueBookings, resolveEventVenues, type EventVenueColumns } from '@/lib/event-venues';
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
  return (await readEventPlaces(eventId))?.rows ?? null;
}

/** The event's places as the page draws them, and what the notice of a new place needs beside them. */
export type EventPlacesRead = {
  rows: ShopPlace[];
  /** The ceremony's place is known: one row then stands for both. */
  ceremonyKnown: boolean;
  /** The Setnayan shop that is booked as each place, if any. */
  shops: { ceremony: string | null; event: string | null };
  /** Every read answered. Not sure = shown, but never told as news. */
  sure: boolean;
};

/** The one read behind the page (`readShopPlaces`) and the notice (`lib/place-moved.server.ts`). Null = not read. */
export async function readEventPlaces(eventId: string): Promise<EventPlacesRead | null> {
  try {
    const admin = createAdminClient();
    let sure = true;
    const [row, bookings] = await Promise.all([
      admin.from('events').select(PLACE_COLUMNS).eq('event_id', eventId).maybeSingle(),
      loadVenueBookings(admin, eventId, undefined, undefined, () => {
        sure = false;
      }),
    ]);
    if (row.error) logQueryError('readEventPlaces', row.error, { event_id: eventId }, 'graceful_degrade');
    if (!row.data) return null;
    const event = row.data as EventVenueColumns;
    const { std_film_ceremony_name, ceremony_venue_address, ceremony_venue_latitude, ceremony_venue_longitude } = event;
    const ceremonyAlone = resolveEventVenues({ ...bookings, reception: null }, { std_film_ceremony_name, ceremony_venue_address, ceremony_venue_latitude, ceremony_venue_longitude });
    const shopOf = (key: string | null | undefined) => (key?.startsWith('p:') ? key.slice(2) : null);
    return {
      rows: shopPlaces(resolveEventVenues(bookings, event)),
      ceremonyKnown: ceremonyAlone.some((v) => v.role === 'ceremony'),
      shops: { ceremony: shopOf(bookings.ceremony?.placeKey), event: shopOf(bookings.reception?.placeKey) },
      sure,
    };
  } catch (e) {
    console.error('[readEventPlaces] not read:', e);
    return null;
  }
}
