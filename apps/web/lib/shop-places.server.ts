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
