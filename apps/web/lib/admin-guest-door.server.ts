import 'server-only';

import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { logQueryError } from '@/lib/supabase/error-detect';
import { doorVerdict } from '@/lib/request-key';
import { sendEmail } from '@/lib/email';
import { buildInvitationUrl } from '@/lib/qr';
import { resolveEventOwnerSlug } from '@/lib/public-event-url';
import {
  DOOR_AREA,
  DOOR_AUDIT_ACTION,
  checkInToRestore,
  reissueOutcome,
  type DoorAuditRow,
  type DoorIntent,
} from '@/lib/admin-guest-door';

/**
 * The writes behind the admin's door buttons (see `admin-guest-door.ts` for why they exist).
 *
 * Every function answers an OUTCOME CODE from DOOR_NOTICE / DOOR_ERROR — never throws for a refusal — so the action
 * can land the admin on the event page with the true sentence. "Saved" is only ever said about a write that came back.
 */

type Admin = ReturnType<typeof createAdminClient>;

/** The guest, on THIS event and not removed. null = not there; 'unread' = the read was refused (not the same thing). */
async function readGuestOnEvent(admin: Admin, eventId: string, guestId: string) {
  const { data, error } = await admin
    .from('guests')
    .select('guest_id, entry_source, deleted_at, custom_tags')
    .eq('guest_id', guestId)
    .eq('event_id', eventId)
    .is('deleted_at', null)
    .maybeSingle();
  if (error) {
    logQueryError('admin-guest-door:guest', error);
    return 'unread' as const;
  }
  return data;
}

/** One audit row. Non-fatal by the deleteEvent contract: the write already landed, so a failed log is shouted. */
async function audit(
  admin: Admin,
  intent: DoorIntent,
  row: { eventId: string; guestId: string; adminUserId: string; before?: unknown; after?: unknown; reason?: string | null },
) {
  const { error } = await admin.from('admin_audit_log').insert({
    action: DOOR_AUDIT_ACTION[intent],
    area: DOOR_AREA,
    target_table: 'guests',
    target_id: row.guestId,
    actor_user_id: row.adminUserId,
    before_json: (row.before ?? null) as never,
    after_json: (row.after ?? null) as never,
    reason: row.reason ?? null,
    metadata: { event_id: row.eventId },
  });
  if (error) {
    console.error(
      `[admin-guest-door] AUDIT WRITE FAILED (${intent}) for guest ${row.guestId} — it happened and is unrecorded: ${error.message}`,
    );
  }
}

/**
 * ↩ The check-in an Undo just took away, when THIS admin's latest Door row for the guest is that undo, minutes ago
 * (`checkInToRestore`). null = stamp now. A refused read is also null: the guest is still checked in, only at now.
 */
async function undoneCheckIn(admin: Admin, guestId: string, adminUserId: string) {
  const { data, error } = await admin
    .from('admin_audit_log')
    .select('action, actor_user_id, created_at, before_json')
    .eq('target_table', 'guests')
    .eq('target_id', guestId)
    .in('action', [DOOR_AUDIT_ACTION.guest_check_in, DOOR_AUDIT_ACTION.guest_undo_check_in])
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    logQueryError('admin-guest-door:latest door row', error);
    return null;
  }
  return checkInToRestore(data as DoorAuditRow | null, adminUserId, Date.now());
}

/**
 * Check a guest in for the hosts, the same row the desk writes (`method` = manual_search, by = the admin). With
 * `restore` (the toast's Undo of an undo), the row the undo deleted comes back with its own time, method and checker.
 */
export async function adminCheckInGuest(
  eventId: string,
  guestId: string,
  adminUserId: string,
  opts: { restore?: boolean } = {},
): Promise<string> {
  const admin = createAdminClient();
  const guest = await readGuestOnEvent(admin, eventId, guestId);
  if (guest === 'unread') return 'door_guest_read_failed';
  if (!guest) return 'door_guest_not_on_event';
  // The door's own rule: a request the couple has not accepted admits nobody — support does not get round it.
  if (doorVerdict(guest as never).kind !== 'valid') return 'door_not_confirmed';

  const was = opts.restore ? await undoneCheckIn(admin, guestId, adminUserId) : null;
  const { data: inserted, error } = await admin
    .from('guest_checkins')
    .insert({
      event_id: eventId,
      guest_id: guestId,
      checked_in_by_user_id: was ? was.checked_in_by_user_id : adminUserId,
      method: was?.method ?? 'manual_search',
      ...(was ? { checked_in_at: was.checked_in_at } : {}),
    })
    .select('checked_in_at')
    .single();
  if (error) {
    // 23505 = already checked in (one row per guest): the earlier time stands, nothing to record.
    if ((error as { code?: string }).code === '23505') return 'guest_already_checked_in';
    logQueryError('admin-guest-door:check-in', error);
    return 'door_check_in_failed';
  }
  await audit(admin, 'guest_check_in', { eventId, guestId, adminUserId, after: was ? { ...inserted, restored_after_undo: true } : inserted });
  return 'guest_checked_in';
}

/** Undo a check-in. The deleted row is `.select()`ed back so "undone" is only said when one was there. */
export async function adminUndoCheckIn(eventId: string, guestId: string, adminUserId: string): Promise<string> {
  const admin = createAdminClient();
  const { data: removed, error } = await admin
    .from('guest_checkins')
    .delete()
    .eq('event_id', eventId)
    .eq('guest_id', guestId)
    .select('checked_in_at, method, checked_in_by_user_id');
  if (error) {
    logQueryError('admin-guest-door:undo', error);
    return 'door_undo_failed';
  }
  if (!removed || removed.length === 0) return 'door_undo_nothing';
  await audit(admin, 'guest_undo_check_in', { eventId, guestId, adminUserId, before: removed[0] });
  return 'guest_check_in_undone';
}

/**
 * Replace the guest's QR through the ONE audited path every rotation uses, `rotate_guest_qr_token`. Called with the
 * admin's OWN session (not the service role), so the database decides from auth.uid() that this is an admin — and
 * records actor_kind 'admin' plus the reason on `guest_qr_rotations`. An admin is not rate-limited there.
 *
 * The guest gets the same heads-up the host's reissue sends when there is an email on the row: NO token and NO link,
 * so the email can never leak access. The admin hands over the new link from the page.
 */
export async function adminReissueGuestQr(
  eventId: string,
  guestId: string,
  adminUserId: string,
  reason: string,
): Promise<string> {
  const admin = createAdminClient();
  const guest = await readGuestOnEvent(admin, eventId, guestId);
  if (guest === 'unread') return 'door_guest_read_failed';
  if (!guest) return 'door_guest_not_on_event';

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('rotate_guest_qr_token', { p_guest_id: guestId, p_reason: reason });
  if (error) {
    logQueryError('admin-guest-door:reissue', error);
    return 'door_reissue_failed';
  }
  const res = data as { ok?: boolean; reason?: string; actor_kind?: string; rotated_at?: string } | null;
  const outcome = reissueOutcome(res);
  if (outcome !== 'guest_qr_reissued') return outcome;

  await audit(admin, 'guest_reissue_qr', {
    eventId,
    guestId,
    adminUserId,
    reason,
    after: { rotated_at: res?.rotated_at ?? null, actor_kind: res?.actor_kind ?? null },
  });
  return outcome;
}

/** Best-effort, after the response: the no-token heads-up email. Never affects the rotation. */
export async function sendQrReplacedBySupportNotice(eventId: string, guestId: string): Promise<void> {
  try {
    const admin = createAdminClient();
    const [{ data: guest }, { data: event }] = await Promise.all([
      admin.from('guests').select('first_name, display_name, email').eq('guest_id', guestId).maybeSingle(),
      admin.from('events').select('display_name').eq('event_id', eventId).maybeSingle(),
    ]);
    if (!guest?.email) return;
    const name = guest.display_name || guest.first_name || 'there';
    const eventName = event?.display_name ?? 'your event';
    await sendEmail({
      to: guest.email,
      subject: `Your QR code for ${eventName} was replaced`,
      text: [
        `Hi ${name},`,
        '',
        `Your personal QR code and invitation link for ${eventName} were just replaced by Setnayan support.`,
        '',
        'Your RSVP, seat, and photos are unchanged — only the QR code itself is new.',
        'Your old printed QR and any previously shared links no longer work.',
        '',
        'Your host or Setnayan support will give you the new one — for your security, we never send the new code by email.',
        '',
        "If you didn't expect this, please contact your host.",
      ].join('\n'),
    });
  } catch {
    // best-effort — a failed email never affects the rotation itself
  }
}

/** How long after their own reissue an admin may see the new link on the event page (it lands there by redirect). */
export const REISSUED_LINK_WINDOW_MINUTES = 10;
/** The reader's "not this admin's reissue" answer (not a door outcome, so not a toast). */
export const LINK_NOT_YOURS = 'not_yours' as const;

/**
 * The guest's NEW invitation link, shown once to the admin who just reissued it (the hosts share it from then on).
 *
 * 🔒 Only right after THIS admin's own reissue: a `guest_qr_rotations` row for this guest, by `actorUserId` as
 * `actor_kind = 'admin'`, in the last REISSUED_LINK_WINDOW_MINUTES. The page's `?saved=guest_qr_reissued&guest=` is
 * only a redirect hint anyone can type, so it never decides by itself (post-merge review of #8982, 12 Dec 2026: any
 * admin could read any guest's live link, unaudited, by editing the address). The caller also checks the help area.
 *
 * Answers the link · 'not_yours' (no recent own reissue — show no link) · null (a read failed).
 */
export async function readGuestInvitationLink(
  eventId: string,
  guestId: string,
  actorUserId: string,
): Promise<string | typeof LINK_NOT_YOURS | null> {
  const admin = createAdminClient();
  const since = new Date(Date.now() - REISSUED_LINK_WINDOW_MINUTES * 60_000).toISOString();
  const { data: rotation, error: rErr } = await admin
    .from('guest_qr_rotations')
    .select('rotation_id')
    .eq('event_id', eventId)
    .eq('guest_id', guestId)
    .eq('actor_kind', 'admin')
    .eq('actor_user_id', actorUserId)
    .gte('created_at', since)
    .limit(1)
    .maybeSingle();
  if (rErr) {
    logQueryError('admin-guest-door:link rotation', rErr);
    return null;
  }
  if (!rotation) return LINK_NOT_YOURS;
  const [{ data: guest, error: gErr }, { data: event, error: eErr }] = await Promise.all([
    admin.from('guests').select('qr_token').eq('guest_id', guestId).eq('event_id', eventId).is('deleted_at', null).maybeSingle(),
    admin.from('events').select('slug').eq('event_id', eventId).maybeSingle(),
  ]);
  if (gErr) logQueryError('admin-guest-door:link guest', gErr);
  if (eErr) logQueryError('admin-guest-door:link event', eErr);
  const token = guest?.qr_token as string | null | undefined;
  const slug = event?.slug as string | null | undefined;
  if (!token || !slug) return null;
  const ownerSlug = await resolveEventOwnerSlug(admin, eventId);
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? 'https://www.setnayan.com').replace(/\/+$/, '');
  return buildInvitationUrl({ appUrl, slug, qrToken: token, ownerSlug });
}
