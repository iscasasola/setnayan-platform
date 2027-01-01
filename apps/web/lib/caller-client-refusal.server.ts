import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';

import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { clientChangeRefusal, dayChangeRefusal } from '@/lib/vendor-role';

/**
 * `clientChangeRefusal` for an action that has not resolved the caller's shop yet: signed in → own shop → may this person
 * change this client. Null when they may, and when they have no shop (the action's own check refuses that in its own words).
 */
export async function callerClientRefusal(supabase: SupabaseClient, eventId: string): Promise<string | null> {
  return askedOf(clientChangeRefusal, supabase, eventId);
}

/** The same for what belongs to the event's day (`dayChangeRefusal`): the booth's poster and words. */
export async function callerDayRefusal(supabase: SupabaseClient, eventId: string): Promise<string | null> {
  return askedOf(dayChangeRefusal, supabase, eventId);
}

async function askedOf(ask: typeof clientChangeRefusal, supabase: SupabaseClient, eventId: string): Promise<string | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  return profile ? ask(supabase, user.id, profile.vendor_profile_id, eventId) : null;
}
