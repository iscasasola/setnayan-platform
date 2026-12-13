import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { fetchVendorRoomEvents } from '@/lib/vendor-room-access';
import { eventFeeBlocksAction } from '@/lib/vendor-event-fee-access.server';

// Its own file on purpose: only the gated supplier writes import it. Kept out of vendor-event-fee-access.server.ts,
// which the cached public shop page reaches, so the caller's shop and bookings reads never ride along there.
/**
 * `eventFeeBlocksAction` for an action that has not resolved the caller's shop
 * yet — the SAME check in the same order every per-event supplier action uses
 * (signed in → own shop → booked on this event → fee settled), not a new one.
 *
 * Returns the fee refusal, or `null` when the action may go on. `null` also
 * when the caller has no shop or the shop is not booked here: that is not this
 * gate's question, and the action's own check, its RPC or RLS refuses it in its
 * own words. A booked shop whose fee read fails is UNLOCKED, exactly like
 * `eventFeeBlocksAction` (fail open).
 */
export async function callerEventFeeBlocksAction(
  supabase: SupabaseClient,
  eventId: string,
): Promise<string | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) return null;
  const bookings = await fetchVendorRoomEvents(supabase, profile.vendor_profile_id);
  if (!bookings.some((b) => b.eventId === eventId)) return null;
  return eventFeeBlocksAction(profile.vendor_profile_id, eventId);
}
