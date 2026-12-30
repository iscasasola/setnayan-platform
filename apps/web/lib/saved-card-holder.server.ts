import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { logQueryError } from '@/lib/supabase/error-detect';
import { savedCardStanding, type SavedCardHolder, type SavedCardSeat } from '@/lib/saved-card-holder';

/** Whose card this is and whether it may be charged now. A read that fails is `unread`, which is never charged. */
export async function readSavedCardHolder(admin: SupabaseClient, vendorProfileId: string, addedBy: string | null): Promise<SavedCardHolder> {
  if (!addedBy) return { standing: 'unknown', name: null };
  const [shop, seats, person] = await Promise.all([
    admin.from('vendor_profiles').select('user_id').eq('vendor_profile_id', vendorProfileId).maybeSingle(),
    admin.from('vendor_team_members').select('user_id, role, duty, deactivated_at, paused_by_plan_at').eq('vendor_profile_id', vendorProfileId).eq('user_id', addedBy),
    admin.from('users').select('display_name').eq('user_id', addedBy).maybeSingle(),
  ]);
  if (shop.error || seats.error) {
    logQueryError('readSavedCardHolder', shop.error ?? seats.error, { vendor_profile_id: vendorProfileId }, 'graceful_degrade');
    return { standing: 'unread', name: null };
  }
  return {
    standing: savedCardStanding({
      addedBy,
      ownerId: (shop.data as { user_id: string | null } | null)?.user_id ?? null,
      seats: (seats.data ?? []) as SavedCardSeat[],
    }),
    name: person.error ? null : ((person.data as { display_name: string | null } | null)?.display_name?.trim() || null),
  };
}
