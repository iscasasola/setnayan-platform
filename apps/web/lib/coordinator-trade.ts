import type { SupabaseClient } from '@supabase/supabase-js';
import { BOOKED_EVENT_VENDOR_STATUSES, isBookedStatus } from './booked-status';
/**
 * THE ONE ANSWER TO "IS THIS SHOP A COORDINATOR?" (2026-10-19).
 *
 * `vendor_profiles.services` holds the COARSE category first ('planner_coordinator',
 * written by /open-shop and by a couple's claim link) and then the shop's
 * canonical LEAF ('wedding_coordination', 'day_of_coordinator', …). Every day-of
 * coordinator gate asked for the TILE key `'coordinator'` instead — a value no
 * shop writer ever puts in `services` — so the day-of inbox, Run the day, the
 * floor command and find-my-seat were closed to every real coordinator, and a
 * coordinator who joined from the couple's own link (services =
 * ['planner_coordinator']) was a "general" supplier everywhere.
 *
 * One list, three names for one trade: the tile, the coarse category, and every
 * canonical leaf the taxonomy files under the coordinator tile.
 *
 * 🔒 MIRRORED IN SQL by `public.services_make_a_coordinator(text[])` (migration
 * 20271280303462; T1 20271349668764 drops the folded
 * `gender_separated_reception_coordinator`), which every coordinator gate in the database now calls.
 * `coordinator-trade-is-one-list.test.ts` fails if this list drifts from the
 * taxonomy OR from the SQL copy.
 */
export const COORDINATOR_TRADE_SERVICES: readonly string[] = [
  'coordinator',
  'planner_coordinator',
  'wedding_coordination',
  'wedding_planner_partial',
  'day_of_coordinator',
  'destination_wedding_specialist',
  'pamamanhikan_coordinator',
  'despedida_planner',
  'sponsor_coordinator',
  'religious_venue_coordinator',
  'inc_wedding_coordinator',
  'mahr_coordination',
  'setnayan_concierge',
];

const COORDINATOR_TRADE_SET: ReadonlySet<string> = new Set(COORDINATOR_TRADE_SERVICES);

/**
 * 🚪 The coordinator door's PRE-PICK (Door C, owner 19 Nov): the coordination service a new coordinator most likely
 * is — the one EARLIEST in `COORDINATOR_TRADE_SERVICES` (coordinator · planner first), never the first in the service
 * tree's order. Tree order put "Despedida" first, so every coordinator opened as a despedida planner (walk 22 Nov).
 * The dropdown itself keeps the tree's order and words; only the default is chosen here. Null = no coordination leaf.
 */
export function firstCoordinationPick<T extends { key: string }>(leaves: readonly T[]): T | null {
  let best: T | null = null;
  let bestAt = Infinity;
  for (const l of leaves) {
    const at = COORDINATOR_TRADE_SERVICES.indexOf(l.key);
    if (at >= 0 && at < bestAt) {
      best = l;
      bestAt = at;
    }
  }
  return best;
}

/** True when any of the shop's services is the coordinator trade, under any of its names. */
export function isCoordinatorTrade(services: readonly string[] | null | undefined): boolean {
  return (services ?? []).some((s) => COORDINATOR_TRADE_SET.has(s));
}

/** True when the shop lists services and EVERY one of them is the coordinator trade: it does nothing else. */
export function onlyCoordinates(services: readonly string[] | null | undefined): boolean {
  return (services ?? []).length > 0 && (services ?? []).every((s) => COORDINATOR_TRADE_SET.has(s));
}

/** The `event_vendors.status` values that mean BOOKED — the one set in `lib/booked-status.ts` (C2), re-exported so
 *  the coordinator gates keep their names. `current_coordinator_booked_event_ids()` reads the same SQL twin. */
export { BOOKED_EVENT_VENDOR_STATUSES };

/** Is this `event_vendors.status` one that means BOOKED? The one test (`isBookedStatus`), under its old name. */
export const isBookedEventVendorStatus = isBookedStatus;

/**
 * 🧭 THE BOOKED COORDINATOR (owner 8 Nov 2026: *"only coordinator and hosts has the final say"*) — the TS mirror of
 * `public.is_booked_coordinator(event)` (migration 20271329284628): the shop is BOOKED on the event AND its services
 * are the coordinator trade. A `wedding_planner_external` SEAT does not make anybody the coordinator — the seat says
 * what they were handed; this says who they are. Pass either the booking statuses of the shop's rows on the event or
 * an already-resolved `booked` boolean.
 */
export function isBookedCoordinator(input: {
  services: readonly string[] | null | undefined;
  booked?: boolean;
  bookingStatuses?: readonly (string | null | undefined)[];
}): boolean {
  const booked =
    input.booked === true ||
    (input.bookingStatuses ?? []).some((s) => isBookedStatus(s));
  return booked && isCoordinatorTrade(input.services);
}

/** One booked row's shop, as the people who act for it — the owner and every team member. */
export type ShopBookingOnEvent = {
  status: string | null | undefined;
  services: readonly string[] | null | undefined;
  /** The shop owner's and team members' account ids. */
  userIds: readonly (string | null | undefined)[];
  /**
   * The database's own answer for THIS booking (`booking_is_a_coordinators` — what the hosts booked,
   * owner 30 Nov 2026). When given it decides; absent (not read), only a shop that does nothing but coordination is one.
   */
  coordinatorBooking?: boolean;
};

/**
 * For each person acting for a shop on the event: are they a BOOKED supplier here, and are they the BOOKED
 * COORDINATOR (`isBookedCoordinator`)? The per-user input the supplier cap (`supplierProposesOnly`) needs — the TS
 * twin of `public.supplier_proposes_only_for(event, user)`. A person on two shops is the coordinator if either is.
 */
export function bookedSupplierFacts(
  rows: readonly ShopBookingOnEvent[],
): Map<string, { bookedSupplier: boolean; bookedCoordinator: boolean }> {
  const out = new Map<string, { bookedSupplier: boolean; bookedCoordinator: boolean }>();
  for (const row of rows) {
    if (!isBookedStatus(row.status)) continue;
    const coordinator = row.coordinatorBooking ?? onlyCoordinates(row.services);
    for (const id of row.userIds) {
      if (!id) continue;
      const prev = out.get(id);
      out.set(id, { bookedSupplier: true, bookedCoordinator: (prev?.bookedCoordinator ?? false) || coordinator });
    }
  }
  return out;
}

/**
 * 🧭 IS THIS BOOKING A COORDINATOR'S? — the ONE rule, and it is the DATABASE's: `public.booking_is_a_coordinators`
 * (migration 20271417500466), read by RPC so TypeScript holds no second copy. It follows what the hosts BOOKED (owner
 * 30 Nov 2026, "Yes, seat follows card"): the booked card, a service asked for on the line, a line of its package or the
 * line's own category is coordination; or the hosts already said so for a shop that offers it; or the shop does nothing
 * but coordination and the booking names no other service. Every list is `services_make_a_coordinator`, mirrored by
 * `isCoordinatorTrade`.
 * An answer that could not be read is NOT a coordinator (said in the log): access is never opened on a guess.
 */
export async function bookingIsACoordinators(
  admin: SupabaseClient,
  row: { eventVendorId: string | null | undefined },
): Promise<boolean> {
  if (!row.eventVendorId) return false;
  const { data, error } = await admin.rpc('booking_is_a_coordinators', { p_event_vendor_id: row.eventVendorId });
  if (error) {
    console.error('[bookingIsACoordinators] the booking fact unread — no seat opened:', error.message, { event_vendor_id: row.eventVendorId });
    return false;
  }
  return data === true;
}

/**
 * The same fact for many bookings at once (one RPC each, in parallel): the ids among `eventVendorIds` that ARE a
 * coordinator's. An unread answer is left out (not a coordinator — the narrower promise) and said in the log.
 */
export async function bookingsThatAreACoordinators(
  admin: SupabaseClient,
  eventVendorIds: readonly string[],
): Promise<Set<string>> {
  const answers = await Promise.all(
    [...new Set(eventVendorIds)].map(async (id) => ((await bookingIsACoordinators(admin, { eventVendorId: id })) ? id : null)),
  );
  return new Set(answers.filter((id): id is string => id !== null));
}

/**
 * 🧭 AM I THE BOOKED COORDINATOR OF THIS EVENT? — the caller's own answer, `public.is_booked_coordinator(event)`, which
 * asks `booking_is_a_coordinators` of each of the caller's booked rows. For the supplier's own screens, which hold only
 * their own session. A refused read answers yes only for a shop that does nothing but coordination (`onlyCoordinates`) —
 * a shop with other services may be on the event for one of those — and is said in the log. The database re-checks every
 * write.
 */
export async function askIsBookedCoordinator(
  client: SupabaseClient,
  eventId: string,
  shopServices: readonly string[] | null | undefined,
): Promise<boolean> {
  const { data, error } = await client.rpc('is_booked_coordinator', { p_event_id: eventId });
  if (error) {
    console.error('[askIsBookedCoordinator] unread — only a shop that does nothing else is one:', error.message, { event_id: eventId });
    return onlyCoordinates(shopServices);
  }
  return data === true;
}

/**
 * 🧭 IS THIS SHOP THE COORDINATOR OF THIS EVENT? — the same fact asked of ONE shop's booked rows on it, for the screens
 * and actions that act as that shop (a person may own two). `null` when it could not be read: the caller opens nothing
 * on it and says so. The CALLER has proved the shop is booked here; the admin client reads the rows (no shop reads
 * `event_vendors`).
 */
export async function shopCoordinatesEvent(
  admin: SupabaseClient,
  { eventId, vendorProfileId }: { eventId: string; vendorProfileId: string },
): Promise<boolean | null> {
  const { data, error } = await admin
    .from('event_vendors')
    .select('vendor_id')
    .eq('event_id', eventId)
    .eq('marketplace_vendor_id', vendorProfileId)
    .in('status', [...BOOKED_EVENT_VENDOR_STATUSES]);
  if (error || !data) {
    console.error('[shopCoordinatesEvent] the bookings unread:', error?.message, { event_id: eventId });
    return null;
  }
  const answers = await Promise.all(
    (data as { vendor_id: string }[]).map((r) => admin.rpc('booking_is_a_coordinators', { p_event_vendor_id: r.vendor_id })),
  );
  if (answers.some((a) => a.data === true)) return true;
  const unread = answers.find((a) => a.error);
  if (unread) {
    console.error('[shopCoordinatesEvent] the booking fact unread:', unread.error?.message, { event_id: eventId });
    return null;
  }
  return false;
}
