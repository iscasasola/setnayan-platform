import type { SupabaseClient } from '@supabase/supabase-js';
import { isBookedStatus } from '@/lib/booked-status';
import { logQueryError } from '@/lib/supabase/error-detect';

/**
 * The couple's suppliers without those who declined the inquiry. A shop that said no is on their list, but it can take no
 * day with them: it is not asked for its days and covers no category. One
 * that is booked stays, whatever was answered before. A refused read leaves the list as it is.
 */
export async function withoutWhoSaidNo<V extends { marketplace_vendor_id: string | null; status: string | null }>(
  supabase: SupabaseClient,
  eventId: string,
  vendors: readonly V[],
): Promise<V[]> {
  if (!vendors.some((v) => v.marketplace_vendor_id)) return [...vendors];
  const { data, error } = await supabase.from('chat_threads').select('vendor_profile_id').eq('event_id', eventId).eq('inquiry_status', 'declined');
  if (error) logQueryError('lib/said-no.server.ts withoutWhoSaidNo', error, { event_id: eventId }, 'graceful_degrade');
  const no = new Set(((data ?? []) as { vendor_profile_id: string }[]).map((t) => t.vendor_profile_id));
  return vendors.filter((v) => !v.marketplace_vendor_id || isBookedStatus(v.status) || !no.has(v.marketplace_vendor_id));
}
