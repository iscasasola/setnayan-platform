import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { isBookedStatus } from '@/lib/booked-status';
import { logQueryError } from '@/lib/supabase/error-detect';

/**
 * The shop's package on this event waits for the shop's answer: it can be taken back, and takes no change order yet.
 *
 * Asked after the database refused a quote or a booked code because of that package, and the caller has shown that the
 * event is this person's. A read that fails says false: the sentence for a booked package names no wrong step.
 */
export async function packageIsOnlyAskedFor(at: { eventId: string; vendorProfileId: string }): Promise<boolean> {
  const { data, error } = await createAdminClient()
    .from('event_vendors')
    .select('status')
    .eq('event_id', at.eventId)
    .eq('marketplace_vendor_id', at.vendorProfileId)
    .eq('package_role', 'anchor')
    .is('archived_at', null)
    .limit(1);
  if (error) logQueryError('packageIsOnlyAskedFor', error, { event_id: at.eventId }, 'graceful_degrade');
  const main = (data ?? [])[0] as { status: string | null } | undefined;
  return main !== undefined && !isBookedStatus(main.status);
}
