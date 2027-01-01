import 'server-only';

import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { readInChunks } from '@/lib/read-all-pages';
import { BOOKED_BY_PAYMENT_EMBED, withEmbeddedPayments } from '@/lib/booked-by-payment';
import { resolveEventFeeGates } from '@/lib/vendor-event-fee-access.server';
import {
  applyVenueChoices,
  coord,
  loadVenueBookings,
  pickVenueBookingRows,
  pickVenueBookings,
  PLACE_CATEGORIES,
  readVenueChoices,
  resolveEventVenues,
  VENUE_CHOICES_KEY,
  type EventVenueColumns,
  type PlaceRecord,
  type VenueBookingRow,
  type VenueBookingRows,
} from '@/lib/event-venues';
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

const BOOKING_COLUMNS =
  `event_id, vendor_id, category, status, vendor_name, updated_at, archived_at, manual_vendor_id, source_venue_directory_id, marketplace_vendor_id, linked_vendor_profile_id, ${BOOKED_BY_PAYMENT_EMBED}`;

/**
 * THE PLACES OF MANY EVENTS, for a list. Ungated: only for events whose place the caller may read already.
 *
 * At most six reads, however many events: the events and their booked places; then, for the booked ones, the hosts' choices and
 * where each place is recorded. The picking is `event-venues`' own, event by event, so a list and a page cannot differ
 * (`a-list-reads-places-in-six-reads.test.ts` gives both the same rows). No photos: a list shows none. An event that could not
 * be read is not in the answer: in a list, no place is better than a wrong one.
 */
export async function placesOfEvents(eventIds: readonly string[]): Promise<Map<string, ShopPlace[]>> {
  const out = new Map<string, ShopPlace[]>();
  const ids = [...new Set(eventIds)];
  if (ids.length === 0) return out;
  const admin = createAdminClient();
  const [events, booked] = await Promise.all([
    readInChunks<EventVenueColumns & { event_id: string }>(ids, (part) => admin.from('events').select(`event_id, ${PLACE_COLUMNS}`).in('event_id', part)),
    readInChunks<VenueBookingRows[number] & { event_id: string }>(ids, (part) =>
      admin
        .from('event_vendors')
        .select(BOOKING_COLUMNS)
        .in('event_id', part)
        .in('category', [...PLACE_CATEGORIES])
        .is('archived_at', null),
    ),
  ]);
  const refused = events.error ?? booked.error;
  if (refused) {
    logQueryError('placesOfEvents', refused, { events: ids.length }, 'graceful_degrade');
    return out;
  }
  const rowsOf = new Map<string, VenueBookingRow[]>();
  for (const r of withEmbeddedPayments(booked.rows)) rowsOf.set(r.event_id, [...(rowsOf.get(r.event_id) ?? []), r]);
  const winners = [...rowsOf.values()].flatMap((rows) => {
    const won = pickVenueBookingRows(rows);
    return [won.ceremony, won.reception].filter((r): r is VenueBookingRow => r !== null);
  });
  const idsOf = (pick: (r: VenueBookingRow) => Array<string | null | undefined>) => [...new Set(winners.flatMap(pick).filter((x): x is string => Boolean(x)))];
  /** What could not be read is left out, as on the page: the name stands without its address. */
  const read = async (table: string, of: string[], chunk: Parameters<typeof readInChunks>[1]) => {
    const { rows, error } = await readInChunks<Record<string, unknown>>(of, chunk);
    if (error) logQueryError(`placesOfEvents.${table}`, error, { ids: of.length }, 'graceful_degrade');
    return error ? [] : rows;
  };
  const record = (r: Record<string, unknown>, of: 'address' | 'hq'): PlaceRecord => ({
    address: ((of === 'hq' ? r.hq_address : r.address) as string | null) ?? null,
    latitude: coord(r[`${of}_latitude`]),
    longitude: coord(r[`${of}_longitude`]),
  });
  const [choices, cards, listed, shops] = await Promise.all([
    read('choices', [...rowsOf.keys()], (part) => admin.from('invitation_widgets').select(`event_id, choices:config_json->${VENUE_CHOICES_KEY}`).in('event_id', part).eq('widget_type', 'venue_map')),
    read('cards', idsOf((r) => [r.manual_vendor_id]), (part) => admin.from('event_manual_vendors').select('manual_vendor_id, event_id, address, address_latitude, address_longitude').in('manual_vendor_id', part)),
    read('directory', idsOf((r) => [r.source_venue_directory_id]), (part) => admin.from('venue_directory').select('venue_directory_id, hq_address, hq_latitude, hq_longitude').in('venue_directory_id', part)),
    read('shops', idsOf((r) => [r.marketplace_vendor_id, r.linked_vendor_profile_id]), (part) => admin.from('vendor_profiles').select('vendor_profile_id, hq_address, hq_latitude, hq_longitude').in('vendor_profile_id', part)),
  ]);
  const chosen = new Map(choices.map((c) => [String(c.event_id), c.choices]));
  const directory = new Map(listed.map((r) => [String(r.venue_directory_id), record(r, 'hq')]));
  const profile = new Map(shops.map((r) => [String(r.vendor_profile_id), record(r, 'hq')]));
  // A contact card answers for its own event only.
  const cardsOf = new Map<string, Map<string, PlaceRecord>>();
  for (const c of cards) {
    const of = cardsOf.get(String(c.event_id)) ?? new Map<string, PlaceRecord>();
    cardsOf.set(String(c.event_id), of.set(String(c.manual_vendor_id), record(c, 'address')));
  }
  for (const e of events.rows) {
    const bookings = pickVenueBookings(rowsOf.get(e.event_id) ?? [], { manual: cardsOf.get(e.event_id), directory, profile });
    const choice = readVenueChoices({ [VENUE_CHOICES_KEY]: chosen.get(e.event_id) }, e.event_id);
    out.set(e.event_id, shopPlaces(resolveEventVenues(applyVenueChoices(bookings, choice, e.event_id), e)));
  }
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
