import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';

import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { clientChangeRefusal } from '@/lib/vendor-role';

/**
 * `clientChangeRefusal` for an action that has not resolved the caller's shop yet: signed in → own shop → may this person
 * change this client. Null when they may, and when they have no shop (the action's own check refuses that in its own words).
 */
export async function callerClientRefusal(supabase: SupabaseClient, eventId: string): Promise<string | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  return profile ? clientChangeRefusal(supabase, user.id, profile.vendor_profile_id, eventId) : null;
}
