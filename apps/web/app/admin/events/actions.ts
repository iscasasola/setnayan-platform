'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import {
  collectEventMediaRefs,
  sweepEventMedia,
} from '@/lib/event-media-sweep';
import { buildEventDeleteAuditRow } from '@/lib/admin-event-delete-audit';
import { snapshotEventForAudit } from '@/lib/admin-event-delete-audit.server';
import type { PapicFaceMode } from '@/lib/papic-face-mode';
import {
  GUEST_LIST_REOPEN_ACTION,
  guestListReopenPatch,
  reopenLanded,
} from '@/lib/admin-reopen-guest-list';
import { clearHomeShelf } from '@/lib/home-shelf-clear';
import { adminCanRefusal, requireAdminCan } from '@/lib/admin/can.server';
import {
  EVENT_FEE_WAIVE_INTENT,
  EVENT_FEE_WAIVER_AREA,
  EVENT_FEE_WAIVER_LEVEL,
  isEventFeeWaiverIntent,
} from '@/lib/admin/event-fee-waiver';
import { after } from 'next/server';
import {
  DOOR_AREA,
  DOOR_LEVEL,
  DOOR_NOTICE,
  DOOR_RESTORE_PARAM,
  DOOR_TOAST_PARAM,
  cleanDoorFind,
  cleanReason,
  isDoorIntent,
  isDoorToastOutcome,
} from '@/lib/admin-guest-door';
import { eventActReason, typedNameMatches } from '@/lib/admin-help/event';
import {
  adminCheckInGuest,
  adminReissueGuestQr,
  adminUndoCheckIn,
  sendQrReplacedBySupportNotice,
} from '@/lib/admin-guest-door.server';

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: me } = await supabase
    .from('users')
    .select('is_internal, is_team_member, account_type')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!(me?.is_internal || me?.is_team_member || me?.account_type === 'admin')) {
    throw new Error('Forbidden');
  }
  return { adminUserId: user.id };
}

/**
 * Hard-delete an event. Most child tables (guests, event_members, seating,
 * budget, schedule, RSVPs) CASCADE on events.event_id, so they go with it.
 * Orders + payouts have ON DELETE SET NULL on event_id, so their audit
 * trail survives but loses the event link. Not reversible — admins who
 * want recoverability should set archived=TRUE instead via the existing
 * archive flow.
 *
 * V1 admin-only — no soft "0 confirmed vendors" gate like couple-side
 * self-delete (0021 § 10.1). Admin is expected to read the confirm prompt
 * and proceed knowingly.
 */
export async function deleteEvent(formData: FormData) {
  const { adminUserId } = await requireAdmin();
  const eventIdRaw = String(formData.get('event_id') ?? '').trim();
  if (!/^[0-9a-f-]{36}$/i.test(eventIdRaw)) {
    throw new Error('Invalid event_id');
  }
  const eventId = eventIdRaw;
  /*
    🗑 DELETE MOVED ONTO THE EVENT'S OWN RECORD (owner 11 Dec 2026, "ADMIN FIND AND HELP ANYONE" ruling 24): it left
    the Events list, where a Delete sat on every row, and now sits in the record's Danger fold with a reason and the
    event's name typed out. Both are checked HERE, on the server, against the row this action reads — a crafted post
    without them deletes nothing. A refusal lands back on the record with its sentence (EVENT_DELETE_ERROR).
  */
  const refuse = (code: string): never => redirect(`/admin/events/${encodeURIComponent(eventId)}?error=${code}#danger`);
  // A8·D-3: "remove an event" is Deletions · Escalated (lib/admin/areas.ts).
  if (await adminCanRefusal('deletions', 'escalated')) refuse('delete_not_allowed');
  await requireAdminCan('deletions', 'escalated');
  const reason = eventActReason('event.delete', formData.get('reason'), formData.get('reason_note'));
  if (!reason) refuse('delete_reason_missing');

  const admin = createAdminClient();

  /*
    📓 WHO REMOVED IT, AND WHAT WAS IN IT — COLLECTED BEFORE, WRITTEN AFTER.

    `admin_audit_log` has recorded admin actions since June (23 distinct action
    values in prod, append-only by database trigger). The most destructive
    action in the console was not one of them: this function ran, a celebration
    ceased to exist, and nothing anywhere said it had happened or who did it.

    The snapshot has to be taken HERE, for the same reason the media refs are —
    afterwards there is nothing left to name it. The guest and vendor counts
    come back as NULL rather than 0 when they cannot be read, because "we could
    not check" and "there were none" are different sentences and only one of
    them is true.
  */
  const snapshot = await snapshotEventForAudit(admin, eventId);
  // The typed name is checked against the row read HERE (the snapshot), never a posted copy. No snapshot = the
  // event could not be read, and an unread event is never deleted.
  if (!snapshot) refuse('delete_event_unread');
  if (!typedNameMatches(formData.get('typed_name'), snapshot?.display_name ?? null)) refuse('delete_name_mismatch');

  // 🔒 THE ADDRESS IS HELD BY THE DATABASE, NOT HERE.
  //
  // This action used to write the `event_closed` hold itself. That covered the
  // admin path and ONLY the admin path — prod carries a live RLS policy
  // (`couple_can_delete_event`) letting a couple delete their own wedding
  // straight through PostgREST, with no server action involved and no hold
  // written. Removing the button closes the button, not the door.
  //
  // Migration `20271138150255` moves it into a BEFORE DELETE trigger, so every
  // path — this one, a direct API call, and one nobody has written yet — holds
  // the word. Writing it here too would be a second, driftable copy.
  /*
    🚨 THE FILES GO TOO — AND UNTIL 2026-08-28 THEY DID NOT.

    The couple's own removal collects every R2 object first and sweeps them
    after the row is gone, because afterwards there is nothing left to name
    them: the keys live on the photo rows and on the celebration itself, and
    both disappear with the DELETE. This path did not, so an admin removal left
    the photographs sitting in storage — unreachable, because the rows that
    named them were gone — while the product's own confirmation tells the couple
    "your photos and everything about this celebration are deleted for good".

    A promise made on one screen is not kept by the path that happens to run.
    Collected BEFORE, swept AFTER, best-effort: the celebration is already gone
    by then and a failed object delete must not turn a completed removal into an
    error message.
  */
  const mediaRefs = await collectEventMediaRefs(eventId);
  // Not read to its end = nothing is removed; the press is tried again.
  if (mediaRefs === null) return refuse('delete_files_unread');

  const { data: deleted, error } = await admin.from('events').delete().eq('event_id', eventId).select('event_id');
  // The home page remembers this for 60 s — forget it now (lib/home-shelf-clear.ts).
  clearHomeShelf('events');
  if (error) {
    logQueryError('deleteEvent', error);
    refuse('delete_failed');
  }
  if (!deleted || deleted.length === 0) refuse('delete_event_unread');

  let media = { collected: mediaRefs.length, swept: 0, failed: 0 };
  if (mediaRefs.length > 0) {
    const swept = await sweepEventMedia(mediaRefs);
    media = { collected: mediaRefs.length, swept: swept.deleted, failed: swept.failed };
    if (swept.failed > 0) {
      console.error(
        `[admin-delete-event] ${swept.failed} of ${mediaRefs.length} files could not be removed`,
      );
    }
  }

  /*
    Written AFTER the delete has actually succeeded, so a refused delete can
    never leave a record of a wipe that did not happen. The cost of that order
    is the opposite risk — the row is gone and the audit insert fails — so that
    failure is shouted rather than swallowed: Sentry is live in production and
    captures a server-side console.error, which makes an unlogged deletion
    visible somewhere even when its own log could not be written.

    Non-fatal by the same contract as lib/admin-data-access.ts: the celebration
    is already gone by this point, and turning a completed removal into a red
    error screen would tell the admin the opposite of what happened.
  */
  try {
    const { error: auditError } = await admin
      .from('admin_audit_log')
      .insert(
        buildEventDeleteAuditRow({ eventId, adminUserId, snapshot, media, reason }),
      );
    if (auditError) {
      console.error(
        `[admin-delete-event] AUDIT WRITE FAILED for ${eventId} — the celebration is deleted and unrecorded: ${auditError.message}`,
      );
    }
  } catch (e) {
    console.error(
      `[admin-delete-event] AUDIT WRITE THREW for ${eventId} — the celebration is deleted and unrecorded:`,
      e,
    );
  }

  revalidatePath('/admin/events');
  revalidatePath('/admin/accounts');
  redirect('/admin/accounts?tab=events&saved=event_deleted');
}

/**
 * Turn face auto-tagging ON or OFF for ONE event (`events.papic_face_mode`).
 *
 * ── WHY THIS ACTION HAS TO EXIST ────────────────────────────────────────────
 * `papic_face_mode` decides whether a guest's face descriptor is stored at all:
 * `faceVectorForMode` HARD-NULLS the vector on anything but an explicit
 * `mode_a`, at the DB boundary, so a crafted POST cannot slip one through.
 *
 * Until now NOTHING IN THE APP COULD WRITE THAT COLUMN. Every event in
 * production sat in `mode_b`, the column is revoked from `authenticated` and
 * `anon` (migration 20271005100000), and no server action, admin surface or
 * script ever set it. So the face models the owner activated on 2026-06-19 ran
 * and stored nothing — the feature was on at the app and off at the wall, with
 * no switch in between. Owner decision 2026-08-04: "on".
 *
 * ── WHY IT IS ADMIN-ONLY, AND STAYS ADMIN-ONLY ──────────────────────────────
 * The migration revoked this column from hosts deliberately: it is the
 * biometric switch, and it is DPIA-relevant. `service_role` keeps UPDATE, so an
 * admin action is the intended path — the DPO decides, per event, on the
 * record. Do NOT add a host-facing control without a DPO ruling.
 *
 * ⚠ THE MIGRATION'S OWN NOTE ON THIS COLUMN IS STALE. It says mode_a "turns on
 * 128-d face embedding for EVERY guest with no per-guest opt-in roster." There
 * IS a per-guest opt-in, enforced server-side on BOTH enrolment writers:
 * `biometric_consent` must be ticked, `age_affirmation` (18+) must be ticked,
 * and the RSVP path additionally refuses any guest the host marked
 * `face_recognition_excluded`. No tick, no vector — regardless of mode. What
 * mode_a changes is whether a CONSENTING adult's descriptor is kept.
 *
 * Every event type, christening and debut included, honours what this writes
 * (owner 2026-10-01, "ELEVEN OWNER ANSWERS" #8); the couple's own decline
 * still overrides it.
 */
export async function setEventFaceMode(formData: FormData): Promise<void> {
  const { adminUserId } = await requireAdmin();

  const eventId = String(formData.get('event_id') ?? '').trim();
  // Where to land afterwards: the per-event admin page, or the Events list.
  // Only these two — never a posted URL.
  const redirectBack = (outcome: 'saved' | 'error', code: string): never =>
    redirect(
      formData.get('from') === 'event' && eventId
        ? `/admin/events/${encodeURIComponent(eventId)}?${outcome}=${code}`
        : `/admin/accounts?tab=events&${outcome}=${code}`,
    );
  if (!eventId) redirectBack('error', 'missing_event');

  /*
    🚪 THE ADMIN AT THE DOOR — check in · undo a check-in · reissue a guest's QR (lib/admin-guest-door.ts). Three
    more intents on this action for the same budget reason as the reopen below. Gated Help & messages · basic, and
    each lands on the event page's Door fold with the true outcome.
  */
  const intent = formData.get('intent');
  if (isDoorIntent(intent)) {
    // The search typed in the Door rides back, so the rows the admin was working on stay on screen.
    const find = cleanDoorFind(formData.get('find'));
    const findQs = find ? `&find=${encodeURIComponent(find)}` : '';
    const backToDoor = (outcome: string, guestId?: string): never => {
      const base = `/admin/events/${encodeURIComponent(eventId)}`;
      // ⚡ Check in / undo / already: the Door's own toast (with Undo) says it — lib/admin-guest-door.ts · DOOR_TOAST.
      if (guestId && isDoorToastOutcome(outcome)) {
        redirect(`${base}?${DOOR_TOAST_PARAM}=${outcome}&guest=${encodeURIComponent(guestId)}${findQs}#door`);
      }
      const kind = outcome in DOOR_NOTICE ? 'saved' : 'error';
      const guest = guestId && kind === 'saved' && intent === 'guest_reissue_qr' ? `&guest=${encodeURIComponent(guestId)}` : '';
      redirect(`${base}?${kind}=${outcome}${guest}${findQs}#door`);
    };
    const refusal = await adminCanRefusal(DOOR_AREA, DOOR_LEVEL);
    if (refusal) backToDoor('door_not_allowed');
    const guestId = String(formData.get('guest_id') ?? '').trim();
    if (!/^[0-9a-f-]{36}$/i.test(guestId)) backToDoor('door_missing_guest');

    let outcome: string;
    if (intent === 'guest_check_in') {
      // ↩ The toast's Undo of an undo puts the check-in back as it was (lib/admin-guest-door.ts · checkInToRestore).
      outcome = await adminCheckInGuest(eventId, guestId, adminUserId, { restore: formData.get(DOOR_RESTORE_PARAM) === '1' });
    } else if (intent === 'guest_undo_check_in') {
      outcome = await adminUndoCheckIn(eventId, guestId, adminUserId);
    } else {
      const reason = cleanReason(formData.get('reason'));
      if (!reason) backToDoor('door_reason_missing');
      outcome = await adminReissueGuestQr(eventId, guestId, adminUserId, reason as string);
      if (outcome === 'guest_qr_reissued') after(() => sendQrReplacedBySupportNotice(eventId, guestId));
    }
    revalidatePath(`/admin/events/${eventId}`);
    revalidatePath(`/dashboard/${eventId}/guests/checkin`);
    revalidatePath(`/dashboard/${eventId}/guests`);
    backToDoor(outcome, guestId);
  }

  /*
    🎉 THE BOOKING FEE FOR THIS EVENT (owner 13 Dec 2026; lib/admin/event-fee-waiver.ts). Another intent here for the
    same budget reason. Gated like every booking-fee switch (Prices & promos · escalated), done by the one SQL writer
    (`booking_fee_event_waive` / `_unwaive`), audited, and said back on the event page with the true outcome.
  */
  if (isEventFeeWaiverIntent(intent)) {
    if (await adminCanRefusal(EVENT_FEE_WAIVER_AREA, EVENT_FEE_WAIVER_LEVEL)) redirectBack('error', 'fee_waiver_not_allowed');
    const feeAdmin = createAdminClient();
    const waive = intent === EVENT_FEE_WAIVE_INTENT;
    const { data: answer, error: feeErr } = waive
      ? await feeAdmin.rpc('booking_fee_event_waive', { p_event_id: eventId, p_by: adminUserId, p_reason: 'Waived by an admin' })
      : await feeAdmin.rpc('booking_fee_event_unwaive', { p_event_id: eventId });
    if (feeErr) {
      logQueryError('admin/events.setEventFaceMode.feeWaiver', feeErr, { event_id: eventId, intent });
      redirectBack('error', 'fee_waiver_failed');
    }
    const { error: auditErr } = await feeAdmin.from('admin_audit_log').insert({
      action: waive ? 'event_booking_fee_waive' : 'event_booking_fee_charge',
      target_id: eventId,
      actor_user_id: adminUserId,
      metadata: { table: 'booking_fee_event_waivers', result: answer ?? null },
    });
    // The change is saved; a missing audit row is logged, never a silent gap.
    if (auditErr) logQueryError('admin/events.setEventFaceMode.feeWaiver.audit', auditErr);
    // The supplier's pages read the gate per request (readEventFeeCharges); only the admin record is cached here.
    revalidatePath(`/admin/events/${eventId}`);
    redirectBack('saved', waive ? 'fee_waived' : 'fee_charged');
  }

  const admin = createAdminClient();

  /*
    🔓 REOPEN A FINALIZED GUEST LIST — a second intent on this action, because
    the server-action budget is at its ceiling and a new export would breach it.

    Clears the stamp and the frozen count — the same two columns the host's own
    Reopen clears (lib/admin-reopen-guest-list.ts). Only the host's Finalize
    closes a list now, so no date is moved. Through the
    service-role client, which is what `guard_pax_finalize_columns` permits and
    what `guard_guest_edits_when_locked` exempts. The row is `.select()`ed back
    so "saved" is only ever said about a write that landed.
  */
  if (formData.get('intent') === 'reopen_guest_list') {
    const { data: before, error: beforeError } = await admin
      .from('events')
      .select('guest_count_locked_at, final_pax')
      .eq('event_id', eventId)
      .maybeSingle();
    if (beforeError) {
      logQueryError('setEventFaceMode:reopen:before', beforeError);
      redirectBack('error', 'reopen_read_failed');
    }
    if (!before) redirectBack('error', 'reopen_not_found');

    const patch = guestListReopenPatch();
    const { data: after, error: updateError } = await admin
      .from('events')
      .update(patch)
      .eq('event_id', eventId)
      .select('guest_count_locked_at, final_pax');
    if (updateError) {
      logQueryError('setEventFaceMode:reopen', updateError);
      redirectBack('error', 'reopen_failed');
    }
    if (!reopenLanded(after)) redirectBack('error', 'reopen_not_applied');

    // Non-fatal by the same contract as deleteEvent: the list IS reopened by
    // now, so a failed audit write is shouted, not turned into an error page.
    const { error: auditError } = await admin.from('admin_audit_log').insert({
      action: GUEST_LIST_REOPEN_ACTION,
      target_table: 'events',
      target_id: eventId,
      actor_user_id: adminUserId,
      before_json: before,
      after_json: patch,
    });
    if (auditError) {
      console.error(
        `[admin-reopen-guest-list] AUDIT WRITE FAILED for ${eventId} — the list is reopened and unrecorded: ${auditError.message}`,
      );
    }

    revalidatePath(`/admin/events/${eventId}`);
    redirectBack('saved', 'guest_list_reopened');
  }

  const raw = String(formData.get('face_mode') ?? '').trim();
  // Only the two real modes are writable, and anything unrecognised falls to
  // mode_b — the safe side. Never trust a posted string into a biometric gate.
  const mode: PapicFaceMode = raw === 'mode_a' ? 'mode_a' : 'mode_b';

  // `.select()` the row back: an update that matched nothing resolves with no
  // error, and this used to return silently either way — so a switch that did
  // not move looked exactly like one that did.
  const { data: updated, error } = await admin
    .from('events')
    .update({ papic_face_mode: mode })
    .eq('event_id', eventId)
    .select('papic_face_mode');
  if (error) {
    logQueryError('setEventFaceMode', error);
    redirectBack('error', 'face_mode_failed');
  }
  if (updated?.length !== 1 || updated[0]?.papic_face_mode !== mode) {
    redirectBack('error', 'face_mode_not_applied');
  }

  revalidatePath('/admin/accounts');
  revalidatePath('/admin/events');
  revalidatePath(`/admin/events/${eventId}`);
  redirectBack('saved', mode === 'mode_a' ? 'face_mode_on' : 'face_mode_off');
}
