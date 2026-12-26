import type { SupabaseClient } from '@supabase/supabase-js';
import { logQueryError } from '@/lib/supabase/error-detect';

/**
 * Does this person host an event: a `couple` member of at least one? The hosts' first-run tour asks it
 * (`app/dashboard/layout.tsx`): its first steps are a host's own setup and Love Story. A read that did not come back
 * is a no, and is said in the log: no tour starts on a guess.
 */
export async function hostsAnEvent(supabase: SupabaseClient, userId: string): Promise<boolean> {
  const { data, error } = await supabase.from('event_members').select('event_id').eq('user_id', userId).eq('member_type', 'couple').limit(1);
  if (error) {
    logQueryError('hostsAnEvent', error, { user_id: userId }, 'graceful_degrade');
    return false;
  }
  return (data ?? []).length > 0;
}
