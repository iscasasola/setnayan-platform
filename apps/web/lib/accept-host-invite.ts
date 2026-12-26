import type { SupabaseClient } from '@supabase/supabase-js';
import { logQueryError } from './supabase/error-detect';

const ANSWERS = ['accepted', 'already', 'withdrawn', 'spent', 'expired', 'wrong_account'] as const;
export type InviteAcceptance = (typeof ANSWERS)[number] | 'refused';

/** The database has no `accept_event_invitation` yet (the app can be live a moment before its migration). */
const NOT_THERE = new Set(['PGRST202', '42883']);

/**
 * Accept an invitation to help with an event. The database decides, in one write (`accept_event_invitation`): the link is
 * unused, in date and sent to this account; one person has one seat per event, so a person who has been here before gets
 * that seat again with what this invitation gives; and the hosts' latest word wins over an earlier invitation.
 */
export async function acceptEventInvitation(
  admin: SupabaseClient,
  invite: { moderator_id: string },
  token: string,
  userId: string,
): Promise<InviteAcceptance> {
  const { data, error } = await admin.rpc('accept_event_invitation', { p_token: token, p_user_id: userId });
  if (!error) return ANSWERS.find((a) => a === data) ?? 'refused';
  if (!NOT_THERE.has(error.code ?? '')) {
    logQueryError('acceptEventInvitation', error, { moderator_id: invite.moderator_id }, 'graceful_degrade');
    return 'refused';
  }
  const now = new Date().toISOString();
  const { data: seated, error: seatError } = await admin
    .from('event_moderators')
    .update({ user_id: userId, accepted_at: now, invitation_token: null, updated_at: now })
    .eq('moderator_id', invite.moderator_id)
    .eq('invitation_token', token)
    .is('accepted_at', null)
    .is('removed_at', null)
    .select('moderator_id');
  if (seatError) logQueryError('acceptEventInvitation.seat', seatError, { moderator_id: invite.moderator_id }, 'graceful_degrade');
  return !seatError && (seated ?? []).length > 0 ? 'accepted' : 'refused';
}
