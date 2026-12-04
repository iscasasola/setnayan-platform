import 'server-only';

import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { IN_LINE_STATUSES, type QueuePlace } from '@/lib/verify-queue';

/**
 * 🎫 Where this shop's submission stands in the verification line (see `lib/verify-queue.ts`).
 *
 * The count is an AGGREGATE over other shops' applications, which the supplier's own session cannot see (RLS), so it
 * is read with the service role — and only a NUMBER leaves this function: no other shop's id, name or paper. A failed
 * read returns `ahead: null`, which the line says out loud; it never becomes "you're next".
 *
 * Null when the application is not waiting (no ticket, never submitted, or decided).
 */
export async function readQueuePlace(app: {
  public_id?: string | null;
  status?: string | null;
  submitted_at?: string | null;
} | null): Promise<QueuePlace | null> {
  if (!app?.public_id || !app.submitted_at) return null;
  if (!(IN_LINE_STATUSES as readonly string[]).includes(app.status ?? '')) return null;
  if (app.status === 'in_review') return { ticket: app.public_id, ahead: 0, beingChecked: true };
  try {
    const admin = createAdminClient();
    const { count, error } = await admin
      .from('vendor_verification_applications')
      .select('application_id', { count: 'exact', head: true })
      .in('status', [...IN_LINE_STATUSES])
      .lt('submitted_at', app.submitted_at);
    if (error || count === null) {
      logQueryError('VerifyQueue.ahead', error ?? new Error('no count'), { ticket: app.public_id });
      return { ticket: app.public_id, ahead: null, beingChecked: false };
    }
    return { ticket: app.public_id, ahead: count, beingChecked: false };
  } catch (err) {
    logQueryError('VerifyQueue.ahead', err, { ticket: app.public_id });
    return { ticket: app.public_id, ahead: null, beingChecked: false };
  }
}
