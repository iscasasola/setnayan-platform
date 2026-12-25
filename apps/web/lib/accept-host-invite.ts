import type { SupabaseClient } from '@supabase/supabase-js';
import type { HostInviteRow } from './event-moderators';
import { logQueryError } from './supabase/error-detect';

export type InviteAcceptance = 'accepted' | 'already' | 'withdrawn' | 'refused';

/**
 * Put the invited person in the seat their invitation describes.
 *
 * ONE SEAT PER PERSON PER EVENT (`event_moderators_event_id_user_id_key`), and a removed seat keeps its row. So a
 * person who has been on this event before cannot be stamped on the invitation's own row: their earlier row takes what
 * the invitation says, and the invitation is closed.
 *
 * THE HOSTS' LATEST WORD WINS. An invitation sent before the hosts removed or changed that seat opens nothing:
 *   · 'withdrawn' — their seat was removed after this invitation went out;
 *   · 'already'   — they hold a seat now that this invitation does not raise. It is left exactly as the hosts set it.
 */
export async function acceptInviteIntoSeat(
  admin: SupabaseClient,
  invite: HostInviteRow,
  userId: string,
): Promise<InviteAcceptance> {
  const now = new Date().toISOString();
  const { data: held, error: heldError } = await admin
    .from('event_moderators')
    .select('moderator_id, role_subtype, accepted_at, removed_at')
    .eq('event_id', invite.event_id)
    .eq('user_id', userId)
    .neq('moderator_id', invite.moderator_id)
    .maybeSingle();
  if (heldError) {
    logQueryError('acceptInviteIntoSeat.held', heldError, { moderator_id: invite.moderator_id }, 'graceful_degrade');
    return 'refused';
  }

  if (!held) {
    const { data, error } = await admin
      .from('event_moderators')
      .update({ user_id: userId, accepted_at: now, invitation_token: null, updated_at: now })
      .eq('moderator_id', invite.moderator_id)
      .is('accepted_at', null)
      .is('removed_at', null)
      .select('moderator_id');
    if (error) logQueryError('acceptInviteIntoSeat.accept', error, { moderator_id: invite.moderator_id }, 'graceful_degrade');
    return !error && (data ?? []).length > 0 ? 'accepted' : 'refused';
  }

  const seat = held as { moderator_id: string; role_subtype: string; accepted_at: string | null; removed_at: string | null };
  const sent = invite.invitation_sent_at ? new Date(invite.invitation_sent_at).getTime() : 0;
  if (seat.removed_at) {
    if (sent <= new Date(seat.removed_at).getTime()) return 'withdrawn';
  } else if (
    seat.role_subtype !== 'viewer' ||
    invite.role_subtype === 'viewer' ||
    (seat.accepted_at !== null && sent <= new Date(seat.accepted_at).getTime())
  ) {
    return 'already';
  }

  const { data: said, error: saidError } = await admin
    .from('event_moderators')
    .select('permissions_json')
    .eq('moderator_id', invite.moderator_id)
    .maybeSingle();
  if (saidError || !said) {
    if (saidError) logQueryError('acceptInviteIntoSeat.permissions', saidError, { moderator_id: invite.moderator_id }, 'graceful_degrade');
    return 'refused';
  }
  const { data: back, error: backError } = await admin
    .from('event_moderators')
    .update({
      role_subtype: invite.role_subtype,
      display_label: invite.display_label,
      permissions_json: (said as { permissions_json: unknown }).permissions_json,
      invited_by_user_id: invite.invited_by_user_id,
      invitation_email: invite.invitation_email,
      invitation_sent_at: invite.invitation_sent_at,
      accepted_at: now,
      removed_at: null,
      removal_reason: null,
      opened_by_event_vendor_id: null,
      updated_at: now,
    })
    .eq('moderator_id', seat.moderator_id)
    .select('moderator_id');
  if (backError || (back ?? []).length === 0) {
    if (backError) logQueryError('acceptInviteIntoSeat.seat', backError, { moderator_id: seat.moderator_id }, 'graceful_degrade');
    return 'refused';
  }

  // The seat is open. What follows is tidying: the consent follows the person's seat, and the link is spent.
  const { error: consentError } = await admin
    .from('coordinator_access_consents')
    .update({ moderator_id: seat.moderator_id })
    .eq('event_id', invite.event_id)
    .eq('moderator_id', invite.moderator_id);
  if (consentError) logQueryError('acceptInviteIntoSeat.consent', consentError, { moderator_id: invite.moderator_id }, 'graceful_degrade');
  const { error: spentError } = await admin
    .from('event_moderators')
    .update({ removed_at: now, removal_reason: 'accepted_on_their_earlier_seat', invitation_token: null, updated_at: now })
    .eq('moderator_id', invite.moderator_id);
  if (spentError) logQueryError('acceptInviteIntoSeat.spent', spentError, { moderator_id: invite.moderator_id }, 'graceful_degrade');
  return 'accepted';
}
