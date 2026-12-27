import 'server-only';

import { logQueryError } from '@/lib/supabase/error-detect';
import { REQUEST_ENTRY_SOURCE } from '@/lib/guests';
import { readRememberedRequest } from '@/lib/request-key.server';
import type { createAdminClient } from '@/lib/supabase/admin';

/**
 * ⏳ A REQUEST THAT WAITS, SAID TO THE ACCOUNT IT IS FOR. Somebody who asked to join an event that is private now meets
 * the lock screen, which told them to ask — the very thing they had done. The answer here is a yes or a no, and never
 * the request itself: an email address on a request was typed by whoever asked, so its holder is told that one waits
 * and nothing the asker wrote (no name, no answer, no key). `here` is true only when THIS browser sent it: its own
 * remembered key opens the request's page, as it always has.
 *
 * A read that fails is logged and answered with null: the lock screen then reads as it did, which is never untrue.
 */
export type WaitingRequest = { here: boolean } | null;

export async function waitingRequestOf(
  admin: ReturnType<typeof createAdminClient>,
  eventId: string,
  user: { id: string; email?: string | null; email_confirmed_at?: string | null },
): Promise<WaitingRequest> {
  const remembered = await readRememberedRequest(eventId);
  if (remembered?.state.kind === 'pending') return { here: true };

  const claim = await admin
    .from('guest_claims')
    .select('target_guest_id')
    .eq('event_id', eventId)
    .eq('claimer_user_id', user.id)
    .eq('status', 'pending_review')
    .limit(1);
  if (claim.error) logQueryError('waitingRequestOf.claim', claim.error, { event_id: eventId }, 'graceful_degrade');
  const asked = (claim.data ?? []).map((c) => c.target_guest_id as string | null).find(Boolean) ?? null;
  // An address nobody has confirmed proves nothing about whose it is.
  const email = user.email && user.email_confirmed_at ? user.email.trim() : '';
  if (!asked && !email) return null;

  const base = admin.from('guests').select('guest_id').eq('event_id', eventId).eq('entry_source', REQUEST_ENTRY_SOURCE).is('deleted_at', null);
  const row = await (asked ? base.eq('guest_id', asked) : base.ilike('email', email.replace(/[\\%_]/g, '\\$&'))).limit(1);
  if (row.error) logQueryError('waitingRequestOf.request', row.error, { event_id: eventId }, 'graceful_degrade');
  return row.data && row.data.length > 0 ? { here: false } : null;
}
