import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { fetchVendorRoomEvents } from '@/lib/vendor-room-access';

/**
 * A BOOKED SUPPLIER ON THE HOSTS' ADDRESS GOES TO THEIR OWN CLIENT PAGE, NEVER A 404.
 *
 * `/dashboard/<event>` is the hosts', and their coordinator's by a seat. A supplier without one (an old bookmark, a
 * notice's link) is sent to the page they do have for that client. Asked only after the event layout found neither a
 * couple row nor a seat. Null = no shop of theirs is booked here, or it could not be read: the caller refuses as before.
 */
export async function supplierClientPageFor(
  supabase: SupabaseClient,
  userId: string,
  eventId: string,
): Promise<string | null> {
  try {
    const shop = await fetchOwnVendorProfile(supabase, userId);
    if (!shop) return null;
    const booked = await fetchVendorRoomEvents(supabase, shop.vendor_profile_id);
    return booked.some((b) => b.eventId === eventId) ? `/vendor-dashboard/clients/${eventId}` : null;
  } catch (error) {
    console.error('[supplierClientPageFor] unread:', error instanceof Error ? error.message : error, { event_id: eventId });
    return null;
  }
}
