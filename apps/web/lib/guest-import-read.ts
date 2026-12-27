import type { SupabaseClient } from '@supabase/supabase-js';
import type { ExistingGuest } from '@/lib/guest-import-file';
import { readAllPages } from '@/lib/read-all-pages';
import { logQueryError } from '@/lib/supabase/error-detect';

const GUEST_COLUMNS =
  'guest_id,first_name,last_name,name_prefix,gender,middle_name,name_suffix,side,group_category,role,mobile,plus_one_count,plus_one_of_guest_id,rsvp_status,passed_away,entry_source';

export type GuestRead = ExistingGuest & { rsvp_status: string; passed_away: boolean | null; entry_source: string | null };

/**
 * The guests a file is matched against: everyone on the event's list, read to its END. One answer carries at most 1,000
 * rows, and a guest who is missing here is added a second time — so a list that is refused or not whole is `null`, and
 * the caller stops. (Not `fetchGuestsByEventMeasured`: that one answers replies as the list draws them, and a file is
 * matched against what is saved.)
 */
export async function readGuestsToMatch(supabase: SupabaseClient, eventId: string, callSite: string): Promise<GuestRead[] | null> {
  const { rows, error, complete } = await readAllPages(
    async (from, to) => {
      const { data, error: refused, count } = await supabase
        .from('guests')
        .select(GUEST_COLUMNS, { count: 'exact' })
        .eq('event_id', eventId)
        .is('deleted_at', null)
        .order('guest_id')
        .range(from, to);
      return { rows: data, error: refused?.message ?? null, total: count };
    },
    { pageSize: 1000 },
  );
  if (complete) return rows as GuestRead[];
  logQueryError(callSite, { message: error ?? 'the guest list was not read to its end' }, { eventId }, 'graceful_degrade');
  return null;
}
