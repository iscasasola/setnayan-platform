import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { logQueryError } from '@/lib/supabase/error-detect';

/**
 * WHOSE CLIENTS OPEN, for somebody on the team who works their own clients (the rank 'agent': Account Manager, Branch
 * Manager). The question is the database's, asked in one place (`clients_given_to_me`): their service, the client they
 * handle, or a day they were given. The client's page and its brief ask it through `get_vendor_event_brief`, the
 * clients list through this read, so the list never shows a client whose page is closed.
 */

/**
 * The events, or why there is no answer: `'before'` = this database does not have the question yet (the list is then
 * narrowed as it was), `null` = the read failed.
 */
export async function readClientsGivenToMe(supabase: SupabaseClient, vendorProfileId: string): Promise<ReadonlySet<string> | 'before' | null> {
  const { data, error } = await supabase.rpc('clients_given_to_me', { p_vendor_profile_id: vendorProfileId });
  if (error?.code === 'PGRST202') return 'before';
  if (error || !Array.isArray(data)) {
    logQueryError('readClientsGivenToMe', error ?? { message: 'no list' }, { vendor_profile_id: vendorProfileId }, 'graceful_degrade');
    return null;
  }
  return new Set(data as string[]);
}
