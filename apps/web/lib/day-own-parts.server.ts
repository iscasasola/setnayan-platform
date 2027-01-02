import 'server-only';
import type { createAdminClient } from './supabase/admin';

/**
 * Which moments of the day's program name THIS shop (the hosts tag them, `responsible_vendor_ids`): ids alone. The page
 * already asked who is booked and when; the words and times come from the program it read. Null = not read, and then the
 * page says nothing about a part.
 */
export async function readOwnParts(
  admin: ReturnType<typeof createAdminClient>,
  eventId: string,
  vendorProfileId: string,
): Promise<string[] | null> {
  const mine = await admin.from('event_vendors').select('vendor_id').eq('event_id', eventId).eq('marketplace_vendor_id', vendorProfileId);
  if (mine.error) {
    console.error('[supabase-error] lib/day-own-parts.server.ts · from:event_vendors.select', mine.error);
    return null;
  }
  const ids = (mine.data ?? []).map((r) => r.vendor_id as string);
  if (ids.length === 0) return [];
  const parts = await admin.from('event_schedule_blocks').select('block_id').eq('event_id', eventId).overlaps('responsible_vendor_ids', ids);
  if (parts.error) {
    console.error('[supabase-error] lib/day-own-parts.server.ts · from:event_schedule_blocks.select', parts.error);
    return null;
  }
  return (parts.data ?? []).map((r) => r.block_id as string);
}
