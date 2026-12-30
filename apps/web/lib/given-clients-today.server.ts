import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { logQueryError } from '@/lib/supabase/error-detect';
import { createAdminClient } from '@/lib/supabase/admin';
import { currentHandlerOf, readHandledByForShop } from '@/lib/handled-by.server';
import { withSomebodyElse } from '@/lib/shop-notice-people';
import { givenTodayRows, type GivenBooking, type GivenTodayRow } from '@/lib/given-clients-today';
import { callTimeIsSet } from '@/lib/supplier-own-times';
import { manilaToday } from '@/lib/std-views';
import { shortDay, UPCOMING_READ_CAP } from '@/lib/supplier-today';
import { fetchVendorOverviewData } from '@/lib/vendor-overview';
import { fetchVendorRoomEventsDetailed } from '@/lib/vendor-room-access';

export type GivenClientsToday = { rows: GivenTodayRow[]; clients: number; complete: boolean };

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
  const given = new Set(
    ((data ?? []) as Array<{ vendor_profile_id: string; event_id: string }>)
      .filter((g) => g.vendor_profile_id === args.vendorProfileId)
      .map((g) => g.event_id),
  );
  if (given.size === 0) return { rows: [], clients: 0, complete: true };
  // A card gives them its clients until one of those is handed to somebody else: then it waits on that person, not here.
  const admin = createAdminClient();
  const [handled, seats] = await Promise.all([
    readHandledByForShop(admin, args.vendorProfileId),
    admin.from('vendor_team_members').select('vendor_team_member_id, user_id').eq('vendor_profile_id', args.vendorProfileId).is('deactivated_at', null),
  ]);
  if (seats.error) logQueryError('readGivenClientsToday.seats', seats.error, { vendor_profile_id: args.vendorProfileId }, 'graceful_degrade');
  const holdersRead = handled !== null && !seats.error;
  if (holdersRead) {
    const live = (seats.data ?? []) as Array<{ vendor_team_member_id: string; user_id: string }>;
    for (const eventId of [...given]) if (withSomebodyElse(currentHandlerOf(handled.get(eventId)), live, args.userId)) given.delete(eventId);
    if (given.size === 0) return { rows: [], clients: 0, complete: true };
  }
  // Their own bookings, not the desk's next five: those are the whole shop's.
  const [desk, room] = await Promise.all([
    fetchVendorOverviewData(supabase, args.vendorProfileId, args.services, true).catch((e: unknown) => {
      console.error('[readGivenClientsToday] desk read failed:', e);
      return null;
    }),
    fetchVendorRoomEventsDetailed(supabase, args.vendorProfileId).catch(() => ({ events: [], complete: false })),
  ]);
  if (!desk) return { rows: [], clients: given.size, complete: false };
  const ahead = new Map<string, GivenBooking>();
  const today = manilaToday();
  for (const b of [...room.events].sort((x, y) => x.bookedDate.localeCompare(y.bookedDate))) {
    if (b.bookedDate < today || !given.has(b.eventId) || ahead.has(b.eventId) || ahead.size >= UPCOMING_READ_CAP) continue;
    ahead.set(b.eventId, { eventId: b.eventId, eventName: b.eventName?.trim() || 'Their event', date: b.bookedDate });
  }
  const times = await Promise.all([...ahead.values()].map((b) => hasCallTime(supabase, args.vendorProfileId, b.eventId)));
  // A call time that could not be read is not "none": no row is drawn, and the list says it is short.
  const noCallTime = [...ahead.values()].filter((_, i) => times[i] === false);
  return {
    rows: givenTodayRows({ cards: desk.whatsNew, given, onTheDay: [...ahead.values()].filter((b) => b.date === today), noCallTime, dayWords: shortDay, now: Date.now() }),
    clients: given.size,
    complete: holdersRead && !desk.deskIncomplete && room.complete && !times.includes(null),
  };
}

/** The chat's own question (`lib/chat-pin-facts.server.ts`): a timed moment on the hosts' schedule, or a time kept here. */
async function hasCallTime(supabase: SupabaseClient, vendorProfileId: string, eventId: string): Promise<boolean | null> {
  const [rpc, own] = await Promise.all([
    supabase.rpc('chat_call_time_for', { p_event_id: eventId, p_vendor_profile_id: vendorProfileId }),
    supabase.from('supplier_own_times').select('call_clock').eq('event_id', eventId).eq('vendor_profile_id', vendorProfileId).maybeSingle(),
  ]);
  const refused = rpc.error ?? own.error;
  if (refused) {
    logQueryError('readGivenClientsToday.callTime', refused, { event_id: eventId }, 'graceful_degrade');
    return null;
  }
  return callTimeIsSet((rpc.data as string | null) ?? null, (own.data as { call_clock: string | null } | null)?.call_clock ?? null);
}
