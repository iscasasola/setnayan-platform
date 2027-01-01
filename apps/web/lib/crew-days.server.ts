import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { readClientsGivenToMe } from '@/lib/clients-given-to-me.server';
import { CREW_DAY_NOT_GIVEN } from '@/lib/crew-days';
import { ROLE_NOT_READ_NOTHING_SAVED } from '@/lib/vendor-role';
import { logQueryError } from '@/lib/supabase/error-detect';

/**
 * Which of this shop's days are open to whoever is signed in: `'all'` for everybody but Event Crew, for Event Crew the
 * events they were given (`clients_given_to_me`, the database's own question). `'unread'` = it could not be told.
 */
export async function readCrewDaysOf(client: SupabaseClient, vendorProfileId: string): Promise<ReadonlySet<string> | 'all' | 'unread'> {
  const { data, error } = await client.rpc('current_vendor_duty_ids', { p_duty: 'event_crew' });
  if (error) {
    logQueryError('readCrewDaysOf', error, { vendor_profile_id: vendorProfileId }, 'graceful_degrade');
    return 'unread';
  }
  if (!((data ?? []) as string[]).includes(vendorProfileId)) return 'all';
  const given = await readClientsGivenToMe(client, vendorProfileId);
  return given === null || given === 'before' ? 'unread' : given;
}

/** Of these events, the ones this person's day opens: every one, except for Event Crew. Not read = none. */
export async function onlyMyCrewDays(client: SupabaseClient, vendorProfileId: string, eventIds: readonly string[]): Promise<string[]> {
  const ids = [...new Set(eventIds)];
  if (ids.length === 0) return ids;
  const days = await readCrewDaysOf(client, vendorProfileId);
  return days === 'all' ? ids : days === 'unread' ? [] : ids.filter((id) => days.has(id));
}

/** Said when the login has the event but the shop isn't booked on it. */
export const NOT_BOOKED_HERE = 'You are not booked on this event.';

/** What a tool answers when the event isn't among the days it was asked for. */
export async function notBookedWords(client: SupabaseClient, vendorProfileId: string, eventId: string): Promise<string> {
  const days = await readCrewDaysOf(client, vendorProfileId);
  if (days === 'unread') return ROLE_NOT_READ_NOTHING_SAVED;
  return days === 'all' || days.has(eventId) ? NOT_BOOKED_HERE : CREW_DAY_NOT_GIVEN;
}
