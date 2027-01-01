/**
 * WHERE THE EVENT IS, AS A BOOKED SHOP READS IT (coordinator, 31 Dec 2026): the ceremony's place and the reception's, the
 * same two the hosts see (`resolveEventVenues`), or one line when they are one place. Pure; the read is
 * `lib/shop-places.server.ts`.
 *
 * 🔒 Who may read them did not change: the page asks only where it already shows the event's typed place.
 */
import type { EventVenue } from '@/lib/event-venues';

export type ShopPlace = { label: 'Venue' | 'Ceremony' | 'Reception'; name: string | null; address: string | null };

/** The rows, in the order of the day. A place that is only a pin on the map has nothing to read, so it is no row. */
export function shopPlaces(venues: readonly EventVenue[]): ShopPlace[] {
  const said = venues.filter((v) => v.name || v.address);
  return said.map((v) => ({
    label: v.role === 'ceremony' ? 'Ceremony' : v.role === 'reception' && said.length > 1 ? 'Reception' : 'Venue',
    name: v.name,
    address: v.address,
  }));
}

/** Every place's name on one line ("San Agustin Church · Blue Lake House"), or null when none has a name. */
export function shopPlaceNames(places: readonly ShopPlace[]): string | null {
  return places.map((p) => p.name).filter(Boolean).join(' · ') || null;
}
