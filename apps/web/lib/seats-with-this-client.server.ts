import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { logQueryError } from '@/lib/supabase/error-detect';

/**
 * WHICH SEATS OF A SHOP HAVE THIS CLIENT: they hold the card the booking was made on, or handle (or cover) its chat. The
 * first two of the database's three ways (`clients_given_to_me`), asked here about the whole team instead of the person
 * signed in; the third, the switch on Hub › Crew, is the list this answer stands beside.
 *
 * `admin` = the server's client: the caller has already checked that this person manages the shop. Null = not read.
 */
export async function seatsWithThisClient(admin: SupabaseClient, vendorProfileId: string, eventId: string): Promise<Set<string> | null> {
  const [booked, chats] = await Promise.all([
    admin.from('event_vendors').select('service_id').eq('marketplace_vendor_id', vendorProfileId).eq('event_id', eventId).not('service_id', 'is', null),
    admin.from('chat_threads').select('handled_by_member_id, covering_member_id').eq('vendor_profile_id', vendorProfileId).eq('event_id', eventId).eq('kind', 'supplier'),
  ]);
  const cards = [...new Set(((booked.data ?? []) as { service_id: string }[]).map((r) => r.service_id))];
  const held = cards.length > 0 && !booked.error
    ? await admin.from('vendor_service_agents').select('vendor_team_member_id').in('vendor_service_id', cards)
    : { data: [], error: null };
  const failed = booked.error ?? chats.error ?? held.error;
  if (failed) {
    logQueryError('seatsWithThisClient', failed, { vendorProfileId, eventId }, 'graceful_degrade');
    return null;
  }
  return new Set([
    ...((held.data ?? []) as { vendor_team_member_id: string }[]).map((r) => r.vendor_team_member_id),
    ...((chats.data ?? []) as { handled_by_member_id: string | null; covering_member_id: string | null }[])
      .map((t) => t.covering_member_id ?? t.handled_by_member_id)
      .filter((id): id is string => Boolean(id)),
  ]);
}

/** The roles that work the clients given to them (`may_work_the_day`): having the client opens the day for these alone. */
export function worksGivenClients(seat: { role: string; duty?: string | null }): boolean {
  return seat.role === 'agent' || seat.duty === 'event_crew';
}
