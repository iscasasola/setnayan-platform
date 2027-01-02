import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { readClientsGivenToMe } from '@/lib/clients-given-to-me.server';
import { CREW_DAY_NOT_GIVEN } from '@/lib/crew-days';
import { ROLE_NOT_READ_NOTHING_SAVED } from '@/lib/vendor-role';
import { logQueryError } from '@/lib/supabase/error-detect';

/** The seats that open the clients and days they were given, and no other. */
const WORKS_GIVEN_DAYS = ['event_crew', 'account_manager', 'branch_manager'] as const;

/**
 * Which of this shop's days are open to whoever is signed in: `'all'` for the owner, a Shop Manager and a seat that only
 * looks; for Event Crew, an Account and a Branch Manager the events they were given (`clients_given_to_me`, the
 * database's own question, asked of THIS shop). `'unread'` = it could not be told.
 */
export async function readCrewDaysOf(client: SupabaseClient, vendorProfileId: string): Promise<ReadonlySet<string> | 'all' | 'unread'> {
  const seats = await Promise.all(WORKS_GIVEN_DAYS.map((duty) => client.rpc('current_vendor_duty_ids', { p_duty: duty })));
  const error = seats.find((s) => s.error)?.error;
  if (error) {
    logQueryError('readCrewDaysOf', error, { vendor_profile_id: vendorProfileId }, 'graceful_degrade');
    return 'unread';
  }
  if (!seats.some((s) => ((s.data ?? []) as string[]).includes(vendorProfileId))) return 'all';
  const given = await readClientsGivenToMe(client, vendorProfileId);
  return given === null || given === 'before' ? 'unread' : given;
}

/** Of these events, the ones this person's day opens: every one, except for a seat that works the ones it was given. Not read = none. */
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
