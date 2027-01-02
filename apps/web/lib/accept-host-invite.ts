import type { SupabaseClient } from '@supabase/supabase-js';
import { logQueryError } from './supabase/error-detect';

const ANSWERS = ['accepted', 'already', 'withdrawn', 'spent', 'expired', 'wrong_account', 'someone_else'] as const;
export type InviteAcceptance = (typeof ANSWERS)[number] | 'refused';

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
  logQueryError('acceptEventInvitation', error, { moderator_id: invite.moderator_id }, 'graceful_degrade');
  return 'refused';
}
