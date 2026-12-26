import type { SupabaseClient } from '@supabase/supabase-js';
import { logQueryError } from '@/lib/supabase/error-detect';

/**
 * The packages booked now, by supplier row: `event_vendors.vendor_id` → the booking its page opens.
 *
 * For a host. A package that was let go stays on its rows' record, so the link alone does not say a package is booked.
 * A refused read is logged and answers "none": the rows then draw no link, and nothing else on them changes.
 */
export async function readBookedPackages(supabase: SupabaseClient, eventId: string): Promise<Map<string, string>> {
  const [packages, rows] = await Promise.all([
    supabase.from('event_vendor_packages').select('booking_id').eq('event_id', eventId).eq('status', 'locked'),
    supabase.from('event_vendors').select('vendor_id, event_vendor_package_id').eq('event_id', eventId).not('event_vendor_package_id', 'is', null),
  ]);
  const refused = packages.error ?? rows.error;
  if (refused) {
    logQueryError('readBookedPackages', refused, { event_id: eventId }, 'graceful_degrade');
    return new Map();
  }
  const booked = new Set((packages.data ?? []).map((b) => b.booking_id as string));
  return new Map(
    (rows.data ?? [])
      .filter((r) => booked.has(r.event_vendor_package_id as string))
      .map((r) => [r.vendor_id as string, r.event_vendor_package_id as string]),
  );
}
