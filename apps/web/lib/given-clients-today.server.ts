import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { logQueryError } from '@/lib/supabase/error-detect';
import { createAdminClient } from '@/lib/supabase/admin';
import { openTimeAsk } from '@/lib/chat-pin-facts.server';
import { readClientsGivenToMe } from '@/lib/clients-given-to-me.server';
import { currentHandlerOf, readHandledByForShop } from '@/lib/handled-by.server';
import { withSomebodyElse } from '@/lib/shop-notice-people';
import { bookingsWithNoCallTime, crewDayRows, givenTodayRows, shopDayRows, type GivenBooking, type GivenTodayRow } from '@/lib/given-clients-today';
import { callTimeIsSet } from '@/lib/supplier-own-times';
import { manilaToday } from '@/lib/std-views';
import { shortDay, UPCOMING_READ_CAP } from '@/lib/supplier-today';
import { fetchVendorOverviewData } from '@/lib/vendor-overview';
import { fetchVendorRoomEventsDetailed } from '@/lib/vendor-room-access';

export type GivenClientsToday = { rows: GivenTodayRow[]; clients: number; complete: boolean };

/**
 * Of the clients given to somebody, the ones that wait on them: a card gives them its clients until one of those is handed
 * to somebody else, and then it waits on that person. `read: false` = who has them could not be read.
 */
export async function clientsWaitingOn(
  admin: SupabaseClient,
  args: { vendorProfileId: string; userId: string; given: ReadonlySet<string> },
): Promise<{ events: Set<string>; read: boolean }> {
  const events = new Set(args.given);
  const [handled, seats] = await Promise.all([
    readHandledByForShop(admin, args.vendorProfileId),
    admin.from('vendor_team_members').select('vendor_team_member_id, user_id').eq('vendor_profile_id', args.vendorProfileId).is('deactivated_at', null),
  ]);
  if (seats.error) logQueryError('clientsWaitingOn.seats', seats.error, { vendor_profile_id: args.vendorProfileId }, 'graceful_degrade');
  if (handled === null || seats.error) return { events, read: false };
  const live = (seats.data ?? []) as Array<{ vendor_team_member_id: string; user_id: string }>;
  for (const eventId of args.given) if (withSomebodyElse(currentHandlerOf(handled.get(eventId)), live, args.userId)) events.delete(eventId);
  return { events, read: true };
}

/**
 * What waits on this person, for the clients given to them (`my_given_clients`, the database's own list for the caller).
 * The desk is the shop's own reader, cut to those clients here on the server: nothing about another client leaves it.
 * A read that was refused or fell short says so (`complete: false`) and is never drawn as "nothing waits".
 */
export async function readGivenClientsToday(
  supabase: SupabaseClient,
  args: { vendorProfileId: string; services: string[]; userId: string },
): Promise<GivenClientsToday> {
  const { data, error } = await supabase.rpc('my_given_clients');
  if (error) {
    logQueryError('readGivenClientsToday.given', error, { vendor_profile_id: args.vendorProfileId }, 'graceful_degrade');
    return { rows: [], clients: 0, complete: false };
  }
  let given = new Set(
    ((data ?? []) as Array<{ vendor_profile_id: string; event_id: string }>)
      .filter((g) => g.vendor_profile_id === args.vendorProfileId)
      .map((g) => g.event_id),
  );
  if (given.size === 0) return { rows: [], clients: 0, complete: true };
  const { events, read: holdersRead } = await clientsWaitingOn(createAdminClient(), { ...args, given });
  given = events;
  if (given.size === 0) return { rows: [], clients: 0, complete: true };
  // Their own bookings, not the desk's next five: those are the whole shop's.
  const [desk, room] = await Promise.all([
    fetchVendorOverviewData(supabase, args.vendorProfileId, args.services, true).catch((e: unknown) => {
      console.error('[readGivenClientsToday] desk read failed:', e);
      return null;
    }),
    fetchVendorRoomEventsDetailed(supabase, args.vendorProfileId).catch(() => ({ events: [], complete: false })),
  ]);
  if (!desk) return { rows: [], clients: given.size, complete: false };
  const today = manilaToday();
  const ahead = givenAhead(room.events, given, today);
  const now = Date.now();
  const times = await bookingsWithNoCallTime(ahead, now, (eventId) => hasCallTime(supabase, args.vendorProfileId, eventId));
  return {
    rows: givenTodayRows({ cards: desk.whatsNew, given, onTheDay: ahead.filter((b) => b.date === today), noCallTime: times.none, dayWords: shortDay, now }),
    clients: given.size,
    complete: holdersRead && !desk.deskIncomplete && room.complete && !times.short,
  };
}

/** The next booked days of these events, soonest first, one row per event. */
function givenAhead(events: readonly { eventId: string; eventName: string | null; bookedDate: string }[], given: ReadonlySet<string>, today: string): GivenBooking[] {
  const ahead = new Map<string, GivenBooking>();
  for (const b of [...events].sort((x, y) => x.bookedDate.localeCompare(y.bookedDate))) {
    if (b.bookedDate < today || !given.has(b.eventId) || ahead.has(b.eventId) || ahead.size >= UPCOMING_READ_CAP) continue;
    ahead.set(b.eventId, { eventId: b.eventId, eventName: b.eventName?.trim() || 'Their event', date: b.bookedDate });
  }
  return [...ahead.values()];
}

/** The days Event Crew were given (`clients_given_to_me`, the same question as the Hub's own changes). No client, no money. */
export async function readCrewDays(supabase: SupabaseClient, vendorProfileId: string): Promise<GivenClientsToday> {
  const [given, room] = await Promise.all([
    readClientsGivenToMe(supabase, vendorProfileId),
    fetchVendorRoomEventsDetailed(supabase, vendorProfileId).catch(() => ({ events: [], complete: false })),
  ]);
  if (given === null || given === 'before') return { rows: [], clients: 0, complete: false };
  const today = manilaToday();
  const ahead = givenAhead(room.events, given, today);
  return { rows: crewDayRows(ahead, today, shortDay), clients: given.size, complete: room.complete };
}

/** The shop's event days, for a Helper: they read every client, and change nothing. A day leaves the list when it is over. */
export async function readShopDays(supabase: SupabaseClient, vendorProfileId: string): Promise<GivenClientsToday> {
  const room = await fetchVendorRoomEventsDetailed(supabase, vendorProfileId).catch(() => ({ events: [], complete: false }));
  const all = new Set(room.events.map((e) => e.eventId));
  const today = manilaToday();
  return { rows: shopDayRows(givenAhead(room.events, all, today), today, shortDay), clients: all.size, complete: room.complete };
}

/**
 * The chat's own question (`lib/chat-pin-facts.server.ts`): a timed moment on the hosts' schedule, a time kept here, or one
 * the shop already asked the hosts for (then it waits on them).
 */
async function hasCallTime(supabase: SupabaseClient, vendorProfileId: string, eventId: string): Promise<boolean | null> {
  const [rpc, own, ask] = await Promise.all([
    supabase.rpc('chat_call_time_for', { p_event_id: eventId, p_vendor_profile_id: vendorProfileId }),
    supabase.from('supplier_own_times').select('call_clock').eq('event_id', eventId).eq('vendor_profile_id', vendorProfileId).maybeSingle(),
    openTimeAsk(supabase, eventId, vendorProfileId),
  ]);
  const refused = rpc.error ?? own.error ?? ask.error;
  if (refused) {
    logQueryError('readGivenClientsToday.callTime', refused, { event_id: eventId }, 'graceful_degrade');
    return null;
  }
  return Boolean(ask.data) || callTimeIsSet((rpc.data as string | null) ?? null, (own.data as { call_clock: string | null } | null)?.call_clock ?? null);
}
