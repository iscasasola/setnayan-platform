import 'server-only';

import { createAdminClient } from '@/lib/supabase/admin';
import { SCANS_ARE_FOR } from '@/lib/vendor-duties';
import { findRefusalWords, scanRefusalWords } from '@/lib/supplier-scan';

/**
 * Why the scanner refused, in words. The database answers `not_your_booking` for two different things: the shop isn't
 * booked for this service here, or it is and this person doesn't work the day. Somebody with the camera open when the
 * shop changes who works the day must read the second one in full, with who can switch them on.
 *
 * Only somebody who has or had a place at the shop is told apart; everybody else reads the first sentence.
 */
export async function scanRefusalFor(
  who: { userId: string; eventId: string; coverageId: number },
  error: { message?: string; code?: string } | null | undefined,
  say: (code: string) => string = scanRefusalWords,
): Promise<string> {
  const code = `${error?.message ?? ''} ${error?.code ?? ''}`;
  if (!/not_your_booking/.test(code)) return say(code);
  return (await bookedButNotTheirs(who).catch(() => false)) ? SCANS_ARE_FOR : say(code);
}

export const findRefusalFor = (who: { userId: string; eventId: string; coverageId: number }, error: { message?: string; code?: string } | null | undefined) =>
  scanRefusalFor(who, error, findRefusalWords);

async function bookedButNotTheirs({ userId, eventId, coverageId }: { userId: string; eventId: string; coverageId: number }): Promise<boolean> {
  const admin = createAdminClient();
  const { data: shop } = await admin.rpc('supplier_scan_service_booked', { p_event_id: eventId, p_coverage_id: coverageId });
  if (typeof shop !== 'string') return false;
  const [seat, lent] = await Promise.all([
    admin.from('vendor_team_members').select('vendor_team_member_id').eq('vendor_profile_id', shop).eq('user_id', userId).limit(1),
    admin.from('vendor_event_access_grants').select('grant_id').eq('vendor_profile_id', shop).eq('event_id', eventId).eq('grantee_user_id', userId).limit(1),
  ]);
  return (seat.data?.length ?? 0) > 0 || (lent.data?.length ?? 0) > 0;
}
