'use server';

import { plainSaveError } from '@/lib/plain-save-error';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { everyCopyIsNowStale } from '@/lib/a-withdrawal-reaches-every-copy.server';
import { isKwentoModerator } from '@/lib/security/kwento-moderation-authz';
import { executeCleanupDelete } from '@/lib/cleanup-delete';
import { EVENT_MEDIA_KEY_SETS, planPapicRowDeletes } from '@/lib/event-media-sweep-core';
import { filesOnlyThisPhotoNames } from '@/lib/papic-files-named-elsewhere.server';
import { refuseLimitedHelper, limitedHelperRefusal } from '@/lib/host-gate';

// Iteration 0012 Papic — couple-side UGC moderation actions.
//
// Powers the couple/host gallery-moderation surface (Apple guideline 1.2 /
// Google Play UGC). Three actions, all gated on the caller being a COUPLE on
// the target event:
//   * reportCapture  — files a user_reports row that routes BOTH to the
//                       couple's own queue (event RLS) AND to Setnayan admins
//                       (is_admin RLS on user_reports). This closes the
//                       previously dead-ended report path.
//   * hideCapture     — sets papic_guest_captures.hidden_at so the photo drops
//                       out of the couple's gallery + any public surface.
//   * blockUploader   — EVENT-SCOPED block (owner-locked): inserts an
//                       event_blocked_users row so the uploading guest can no
//                       longer deposit photos into THIS event's gallery. The
//                       block never leaks to other events.
//
// The reads use the RLS-bound server client (the couple's own session); the
// writes use the admin client AFTER the app-level couple check, matching the
// existing add-ons/papic/actions.ts storage-target pattern (events/captures
// writes are RLS-gated and the couple's own session can't always satisfy the
// admin-only or service-definer write rules).

const REASONS = [
  'nudity_sexual',
  'violence',
  'hate_harassment',
  'spam',
  'not_my_event',
  'other',
] as const;
type Reason = (typeof REASONS)[number];

function isReason(v: FormDataEntryValue | null): v is Reason {
  return typeof v === 'string' && (REASONS as readonly string[]).includes(v);
}

function nullIfBlank(raw: FormDataEntryValue | null): string | null {
  if (typeof raw !== 'string') return null;
  const t = raw.trim();
  return t.length > 0 ? t : null;
}

/**
 * Verify the caller is signed in and a couple on the target event. Returns the
 * authenticated user id on success; redirects otherwise.
 */
async function requireCouple(eventId: string): Promise<{ userId: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: membership } = await supabase
    .from('event_members')
    .select('member_type')
    .eq('event_id', eventId)
    .eq('user_id', user.id)
    .maybeSingle();
  if (!membership || membership.member_type !== 'couple') {
    redirect(`/dashboard/${eventId}`);
  }
  return { userId: user.id };
}

const MODERATION_PATH = (eventId: string) =>
  `/dashboard/${eventId}/studio/papic/moderation`;

/**
 * WHERE A PHOTO ACTION LANDS. The photo's own sheet on the event's Memories (owner 2026-10-23: moderation lives on
 * the photo, in Memories — "the separate moderation page and the padlock go") sends `back=memories`, and the action
 * returns there; anything else returns to the moderation page as before. A fixed choice, never a free path.
 */
function photoActionHome(formData: FormData, eventId: string): string {
  return formData.get('back') === 'memories' ? `/dashboard/${eventId}/memories` : MODERATION_PATH(eventId);
}

/**
 * ✋ LONG-PRESS SELECT (owner 3 Dec 2026, "Approve all" on `prototypes/long_press_select_2026-12-03/`): the event
 * Memories bar hides and deletes MANY photos through these SAME actions — never a new one (the server-action budget).
 * The form then carries `back=select` and one entry per photo, and the action ANSWERS (`SelectAnswer`) instead of
 * redirecting, so the bar's one toast can say what really happened ("6 deleted · 2 kept"). Every photo is re-checked
 * here against THIS event: the client's list is a wish, never a permission.
 */
export type SelectAnswer =
  | { ok: true; done: string[]; missing: number; failed: number }
  | { ok: false; error: string };

function fromSelect(formData: FormData): boolean {
  return formData.get('back') === 'select';
}

/** The ids a form names under `key` — one from the viewer, many from select — trimmed, blank-free, once each. */
function formIds(formData: FormData, key: string): string[] {
  const out = new Set<string>();
  for (const v of formData.getAll(key)) if (typeof v === 'string' && v.trim()) out.add(v.trim());
  return [...out];
}

type PapicTable = 'papic_photos' | 'papic_guest_captures';
/** The photos a delete names: `pick` = "table:id" (select), else the viewer's one `table` + `id`. Null = none valid. */
function photoPicks(formData: FormData): { table: PapicTable; id: string }[] | null {
  const many = formIds(formData, 'pick').flatMap((p) => {
    const [table, id] = p.split(':');
    return (table === 'papic_photos' || table === 'papic_guest_captures') && id ? [{ table: table as PapicTable, id }] : [];
  });
  if (many.length > 0) return many;
  const table = formData.get('table');
  const id = formData.get('id');
  if (table !== 'papic_photos' && table !== 'papic_guest_captures') return null;
  if (typeof id !== 'string' || id.length === 0) return null;
  return [{ table, id }];
}

/**
 * File a report against a guest capture. Records a user_reports row visible to
 * both the couple and Setnayan admins. The capture must belong to the event.
 */
export async function reportCapture(eventId: string, formData: FormData) {
  await refuseLimitedHelper(eventId, 'photos');
  const { userId } = await requireCouple(eventId);
  const home = photoActionHome(formData, eventId);
  const captureId = formData.get('capture_id');
  const reason = formData.get('reason');
  const details = nullIfBlank(formData.get('details'));

  if (typeof captureId !== 'string' || captureId.length === 0) {
    redirect(`${home}?error=bad_input`);
  }
  if (!isReason(reason)) {
    redirect(`${home}?error=bad_reason`);
  }

  const admin = createAdminClient();

  // Confirm the capture belongs to this event before filing the report.
  const { data: cap } = await admin
    .from('papic_guest_captures')
    .select('capture_id')
    .eq('capture_id', captureId)
    .eq('event_id', eventId)
    .maybeSingle();
  if (!cap) {
    redirect(`${home}?error=not_found`);
  }

  const { error } = await admin.from('user_reports').insert({
    reporter_user_id: userId,
    event_id: eventId,
    target_type: 'photo',
    target_id: captureId,
    reason,
    details,
  });
  if (error) {
    redirect(`${home}?error=report_failed`);
  }

  revalidatePath(MODERATION_PATH(eventId));
  revalidatePath(`/dashboard/${eventId}/memories`);
  redirect(`${home}?reported=1`);
}

/**
 * Hide (or unhide) a guest capture. Hiding sets hidden_at so the photo drops
 * out of the couple's gallery + any public surface; unhide clears it.
 */
export async function setCaptureHidden(eventId: string, formData: FormData): Promise<SelectAnswer> {
  await refuseLimitedHelper(eventId, 'photos');
  await requireCouple(eventId);
  const home = photoActionHome(formData, eventId);
  const bulk = fromSelect(formData);
  const captureIds = formIds(formData, 'capture_id');
  const hide = formData.get('hide') === '1';

  if (captureIds.length === 0) {
    if (bulk) return { ok: false, error: 'Pick a photo first.' };
    redirect(`${home}?error=bad_input`);
  }

  const admin = createAdminClient();
  // The event_id predicate binds every id to THIS event; the rows it returns are the photos really changed.
  const { data: changed, error } = await admin
    .from('papic_guest_captures')
    .update({ hidden_at: hide ? new Date().toISOString() : null })
    .in('capture_id', captureIds)
    .eq('event_id', eventId)
    .select('capture_id');
  if (error) {
    if (bulk) return { ok: false, error: hide ? 'We couldn’t hide those photos — nothing changed.' : 'We couldn’t show those photos again — nothing changed.' };
    redirect(`${home}?error=hide_failed`);
  }

  // "Drops out of any public surface" (above) — including the cached ones.
  await everyCopyIsNowStale(eventId);
  revalidatePath(MODERATION_PATH(eventId));
  revalidatePath(`/dashboard/${eventId}/memories`);
  if (bulk) {
    const done = (changed ?? []).map((r) => (r as { capture_id: string }).capture_id);
    return { ok: true, done, missing: captureIds.length - done.length, failed: 0 };
  }
  redirect(`${home}?${hide ? 'hidden' : 'unhidden'}=1`);
}

/**
 * Hide (or unhide) a SEAT photo — one taken on a camera seat by a paparazzo,
 * which is how a vendor or a coordinator shoots too.
 *
 * ⚠ WHY THIS EXISTS. Owner-locked 2026-08-07: *"host can delete any photo and
 * that's it."* The host could already hide any GUEST upload (setCaptureHidden),
 * but seat photos — the main Papic captures — had no host-facing removal at
 * all. `papic_photos.hidden_at` existed and EVERY reader already honoured it
 * (the guest download route, the single-photo route and the couple's library
 * all filter on it), but the only writer was the Setnayan admin acting on a
 * user report. A column with no host-side writer is a control the host does not
 * have, and "delete any photo" was therefore untrue for the majority of photos.
 *
 * Hiding sets hidden_at so the photo drops out of the couple's gallery and
 * every public surface; unhide clears it. Deliberately the SAME reversible
 * mechanism as the guest path — the file itself is retained until the six-month
 * originals sweep, so a mis-click is recoverable.
 */
export async function setSeatPhotoHidden(eventId: string, formData: FormData): Promise<SelectAnswer> {
  await refuseLimitedHelper(eventId, 'photos');
  await requireCouple(eventId);
  const home = photoActionHome(formData, eventId);
  const bulk = fromSelect(formData);
  const photoIds = formIds(formData, 'photo_id');
  const hide = formData.get('hide') === '1';

  if (photoIds.length === 0) {
    if (bulk) return { ok: false, error: 'Pick a photo first.' };
    redirect(`${home}?error=bad_input`);
  }

  const admin = createAdminClient();
  // The event_id predicate is the tenancy binding: a photo id from another
  // wedding matches nothing rather than being hidden by this couple.
  const { data: changed, error } = await admin
    .from('papic_photos')
    .update({ hidden_at: hide ? new Date().toISOString() : null })
    .in('photo_id', photoIds)
    .eq('event_id', eventId)
    .select('photo_id');
  if (error) {
    if (bulk) return { ok: false, error: hide ? 'We couldn’t hide those photos — nothing changed.' : 'We couldn’t show those photos again — nothing changed.' };
    redirect(`${home}?error=hide_failed`);
  }

  /*
    A SEAT PHOTO IS WHAT THE STORY IS BUILT FROM. Hiding one changes what the
    story, the recap, both prints and the share card may show, and each is cached
    on its own clock — so without this the photograph the host just took down
    stayed on the keepsake for five minutes and on the card for an hour.
    Unhiding widens the same surfaces, and is exactly as urgent.
  */
  await everyCopyIsNowStale(eventId);
  revalidatePath(MODERATION_PATH(eventId));
  revalidatePath(`/dashboard/${eventId}/memories`);
  if (bulk) {
    const done = (changed ?? []).map((r) => (r as { photo_id: string }).photo_id);
    return { ok: true, done, missing: photoIds.length - done.length, failed: 0 };
  }
  redirect(`${home}?${hide ? 'hidden' : 'unhidden'}=1`);
}

/**
 * Block (event-scoped) the guest who uploaded a capture. The blocked guest can
 * no longer deposit photos into THIS event's gallery; the block never leaks to
 * other events (owner-locked). Idempotent via the (event_id, blocked_guest_id)
 * unique constraint.
 */
export async function blockUploader(eventId: string, formData: FormData) {
  await refuseLimitedHelper(eventId, 'photos');
  const { userId } = await requireCouple(eventId);
  const home = photoActionHome(formData, eventId);
  const guestId = formData.get('guest_id');
  const reason = nullIfBlank(formData.get('reason'));

  if (typeof guestId !== 'string' || guestId.length === 0) {
    redirect(`${home}?error=bad_input`);
  }

  const admin = createAdminClient();

  // Confirm the guest belongs to this event.
  const { data: guest } = await admin
    .from('guests')
    .select('guest_id')
    .eq('guest_id', guestId)
    .eq('event_id', eventId)
    .maybeSingle();
  if (!guest) {
    redirect(`${home}?error=not_found`);
  }

  const { error } = await admin.from('event_blocked_users').upsert(
    {
      event_id: eventId,
      blocked_guest_id: guestId,
      blocked_by_user_id: userId,
      reason,
    },
    { onConflict: 'event_id,blocked_guest_id', ignoreDuplicates: true },
  );
  if (error) {
    redirect(`${home}?error=block_failed`);
  }

  revalidatePath(MODERATION_PATH(eventId));
  revalidatePath(`/dashboard/${eventId}/memories`);
  redirect(`${home}?blocked=1`);
}

/**
 * Couple override for the always-on NSFW screen: restore a single capture the
 * classifier withheld (moderation_state='nsfw_blocked' → 'clean'). The screen
 * itself can never be disabled (corpus hard constraint) — this only approves
 * ONE photo, and only from the 'nsfw_blocked' state so it can't race or
 * clobber consent/faceblock verdicts. Works on both capture tables.
 */
export async function approveScreenedCapture(eventId: string, formData: FormData) {
  await refuseLimitedHelper(eventId, 'photos');
  await requireCouple(eventId);
  const home = photoActionHome(formData, eventId);
  const table = formData.get('table');
  const id = formData.get('id');

  if (
    (table !== 'papic_guest_captures' && table !== 'papic_photos') ||
    typeof id !== 'string' ||
    id.length === 0
  ) {
    redirect(`${home}?error=bad_input`);
  }
  const idColumn = table === 'papic_photos' ? 'photo_id' : 'capture_id';

  const admin = createAdminClient();
  const { error } = await admin
    .from(table as string)
    .update({ moderation_state: 'clean' })
    .eq(idColumn, id)
    .eq('event_id', eventId)
    .eq('moderation_state', 'nsfw_blocked');
  if (error) {
    redirect(`${home}?error=approve_failed`);
  }

  revalidatePath(MODERATION_PATH(eventId));
  revalidatePath(`/dashboard/${eventId}/memories`);
  redirect(`${home}?approved=1`);
}

/**
 * Lift an event-scoped block so the guest's camera works again on this event.
 */
export async function unblockUploader(eventId: string, formData: FormData) {
  await refuseLimitedHelper(eventId, 'photos');
  await requireCouple(eventId);
  const home = photoActionHome(formData, eventId);
  const guestId = formData.get('guest_id');
  if (typeof guestId !== 'string' || guestId.length === 0) {
    redirect(`${home}?error=bad_input`);
  }

  const admin = createAdminClient();
  const { error } = await admin
    .from('event_blocked_users')
    .delete()
    .eq('event_id', eventId)
    .eq('blocked_guest_id', guestId);
  if (error) {
    redirect(`${home}?error=unblock_failed`);
  }

  revalidatePath(MODERATION_PATH(eventId));
  revalidatePath(`/dashboard/${eventId}/memories`);
  redirect(`${home}?unblocked=1`);
}

// ─── Kwento (photo_messages) moderation — 0012 § Kwento P2 ───────────────────
// The couple/coordinator moderates via their OWN session: status updates ride
// the photo_messages_moderate RLS policy; the wall gate goes through the
// wall_approve_caption / wall_clear_caption DEFINER RPCs which re-check
// membership INTERNALLY per call (owner-locked one-tap approve-to-wall).

type KwentoActionResult = { ok: true } | { ok: false; error: string };

function kwentoPath(eventId: string): string {
  return `/dashboard/${eventId}/studio/papic/moderation`;
}

/** The Kwento queue renders on the moderation page AND the P3 /live console. */
function revalidateKwentoSurfaces(eventId: string): void {
  revalidatePath(kwentoPath(eventId));
  revalidatePath(`/dashboard/${eventId}/live`);
}

export async function approveKwento(
  eventId: string,
  messageId: string,
): Promise<KwentoActionResult> {
  const helperRefusal = await limitedHelperRefusal(eventId, 'photos');
  if (helperRefusal) return { ok: false, error: helperRefusal };
  if (!messageId?.trim()) return { ok: false, error: 'missing_input' };
  const supabase = await createClient();
  const { error } = await supabase
    .from('photo_messages')
    .update({
      status: 'approved',
      reviewed_by_couple_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('message_id', messageId)
    .eq('event_id', eventId)
    .eq('status', 'pending');
  if (error) return { ok: false, error: plainSaveError('papicModeration', error) };
  revalidateKwentoSurfaces(eventId);
  return { ok: true };
}

export async function rejectKwento(
  eventId: string,
  messageId: string,
): Promise<KwentoActionResult> {
  const helperRefusal = await limitedHelperRefusal(eventId, 'photos');
  if (helperRefusal) return { ok: false, error: helperRefusal };
  if (!messageId?.trim()) return { ok: false, error: 'missing_input' };
  const supabase = await createClient();
  const { error } = await supabase
    .from('photo_messages')
    .update({
      status: 'rejected',
      wall_eligible: false,
      reviewed_by_couple_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('message_id', messageId)
    .eq('event_id', eventId);
  if (error) return { ok: false, error: plainSaveError('papicModeration', error) };
  revalidateKwentoSurfaces(eventId);
  return { ok: true };
}

/** The owner-locked ONE-TAP wall gate (flagged can never pass — DB CHECK). */
export async function kwentoToWall(
  eventId: string,
  messageId: string,
): Promise<KwentoActionResult> {
  const helperRefusal = await limitedHelperRefusal(eventId, 'photos');
  if (helperRefusal) return { ok: false, error: helperRefusal };
  if (!messageId?.trim()) return { ok: false, error: 'missing_input' };
  const supabase = await createClient();
  const { error } = await supabase.rpc('wall_approve_caption', {
    p_message_id: messageId,
  });
  if (error) {
    return {
      ok: false,
      error: error.message.includes('kwento:not_clean')
        ? 'Held messages can never go on Memory lane.'
        : plainSaveError('papicModeration.approve', error),
    };
  }
  revalidateKwentoSurfaces(eventId);
  return { ok: true };
}

export async function kwentoOffWall(
  eventId: string,
  messageId: string,
): Promise<KwentoActionResult> {
  const helperRefusal = await limitedHelperRefusal(eventId, 'photos');
  if (helperRefusal) return { ok: false, error: helperRefusal };
  if (!messageId?.trim()) return { ok: false, error: 'missing_input' };
  const supabase = await createClient();
  const { error } = await supabase.rpc('wall_clear_caption', {
    p_message_id: messageId,
  });
  if (error) return { ok: false, error: plainSaveError('papicModeration', error) };
  revalidateKwentoSurfaces(eventId);
  return { ok: true };
}

/** Per-(event, guest) message block — the harassment lever (0012 § abuse). */
export async function blockKwentoGuest(
  eventId: string,
  guestId: string,
): Promise<KwentoActionResult> {
  const helperRefusal = await limitedHelperRefusal(eventId, 'photos');
  if (helperRefusal) return { ok: false, error: helperRefusal };
  if (!guestId?.trim()) return { ok: false, error: 'missing_input' };
  const supabase = await createClient();

  // Authority gate (defense-in-depth). The guest_message_blocks_manage WITH
  // CHECK is now tightened to member_type IN ('couple','coordinator') by
  // migration 20270920030000 (it previously gated on current_event_ids, which
  // admits a plain guest on INSERT — letting ANY guest silence any other). This
  // app-level check mirrors that RLS gate so we (a) fail with a friendly
  // 'forbidden' instead of a raw RLS violation and (b) stay closed even if the
  // policy ever regresses. Only the couple or an accepted coordinator on THIS
  // event may block, resolved from event_members.member_type like the
  // couple-side moderation actions above.
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'unauthorized' };
  const { data: membership } = await supabase
    .from('event_members')
    .select('member_type')
    .eq('event_id', eventId)
    .eq('user_id', user.id)
    .maybeSingle();
  if (!isKwentoModerator(membership?.member_type)) {
    return { ok: false, error: 'forbidden' };
  }

  const { error } = await supabase.from('guest_message_blocks').insert({
    event_id: eventId,
    guest_id: guestId,
  });
  if (error && !error.message.includes('uq_guest_message_block')) {
    return { ok: false, error: plainSaveError('papicModeration.block', error) };
  }
  revalidateKwentoSurfaces(eventId);
  return { ok: true };
}


/**
 * DELETE FOREVER — the host's genuine erasure of one photograph.
 *
 * ─── THE RULING THIS IMPLEMENTS ────────────────────────────────────────────
 * Owner, 2026-08-10 (DECISION_LOG row 3099, ruling 7): *"Delete a photo" means
 * DELETE EVERYWHERE — genuine erasure, the one exception to the
 * compress-never-delete rule.* The same row records what was true until now:
 * *"today it hides the photo and the file survives to the six-month sweep."*
 *
 * 🔑 HIDE IS NOT DELETE, AND BOTH STAY. `setCaptureHidden` / `setSeatPhotoHidden`
 * remain the reversible option and remain the default — a mis-click there is
 * recoverable. This is the irreversible one, and it is the only place in the
 * couple-facing product where a photograph is destroyed rather than withheld, so
 * it is gated by a confirm dialog that names what it does.
 *
 * ─── WHAT "EVERYWHERE" MEANS, CONCRETELY ───────────────────────────────────
 * A photograph is up to TEN files, not one. The list lives once, in
 * `lib/event-media-sweep-core.ts`, shared with the celebration-wide sweep,
 * precisely so no deletion path can carry a short copy of it — removing only
 * `r2_object_key` would leave the display, tile, thumbnail, poster, web clip,
 * wall-safe and three face-blocked copies fetchable at their own plain URLs.
 * Then the row goes, and with it every gallery, story, print, recap and
 * share-card read that joins to it; `everyCopyIsNowStale` throws away the cached
 * ones, exactly as the hide path already does.
 *
 * ─── EVERY OBJECT MUST BE THIS PHOTOGRAPH'S OWN ────────────────────────────
 * 🔒 The keys are columns a non-admin can write, and this runs with the admin
 * client — the class `lib/cleanup-delete-scope.ts` exists to close. So the refs
 * are PROVEN against the row's own tenant folder (a seat photo's event, a guest
 * upload's guest) and deleted through `executeCleanupDelete`, which refuses
 * anything the planner did not mint. A ref that is not this row's own is
 * REFUSED, counted, and the row is kept — see below for why that is the safe
 * direction.
 *
 * ─── ORDER: OBJECTS FIRST, ROW SECOND ──────────────────────────────────────
 * The ordering `vendor-identity-retention.ts` already settled, for its reason:
 * clearing the pointer first leaves the file addressable with nothing left to
 * say whose it was. Refs are collected, objects deleted, and only then the row.
 *
 * ⚠ A ZERO-ROW DELETE IS SUCCESS-SHAPED. PostgREST returns no error when the
 * filters match nothing, so the tenancy question is asked by the READS first: a
 * photo id from another wedding matches nothing there and is reported as not
 * found rather than as a successful deletion of nothing. A row that was THIS
 * event's and is gone by the time of the DELETE was removed by a second press,
 * and is done (live, Dec 2026: `DB ZERO ROW · DELETE papic_photos`).
 */
export async function deletePhotoForever(eventId: string, formData: FormData): Promise<SelectAnswer> {
  await refuseLimitedHelper(eventId, 'photos');
  await requireCouple(eventId);
  const home = photoActionHome(formData, eventId);
  // ✋ One photo from its viewer, or many from long-press select (`back=select`) — the SAME steps for each, below.
  const bulk = fromSelect(formData);
  const picks = photoPicks(formData);

  if (picks === null) {
    if (bulk) return { ok: false, error: 'Pick a photo first.' };
    redirect(`${home}?error=bad_input`);
  }

  const admin = createAdminClient();
  const out = { done: [] as string[], missing: 0, failed: 0 };

  for (const { table, id } of picks) {
    const idColumn = table === 'papic_photos' ? 'photo_id' : 'capture_id';

    /*
      Collect BEFORE the delete — the rule `event-media-sweep.ts` states: after the
      row is gone there is nothing left to say which objects were its. The
      `event_id` predicate is the tenancy binding, applied on the READ as well as
      the delete, so another wedding's photograph is never even enumerated.
      `guest_id` comes with the keys because it is the guest table's tenant.
    */
    const columns = [
      idColumn,
      ...(table === 'papic_guest_captures' ? ['guest_id'] : []),
      ...EVENT_MEDIA_KEY_SETS.papic,
    ];
    const { data: row, error: readError } = await admin
      .from(table)
      .select(columns.join(','))
      .eq(idColumn, id)
      .eq('event_id', eventId)
      .maybeSingle();
    /*
      🪤 A REFUSED READ IS NOT AN EMPTY GALLERY. Deleting the row after a failed
      read would destroy the only record of which files were this photograph's,
      orphaning every one of them permanently. Fail closed; the host can retry.
    */
    if (readError) {
      if (bulk) { out.failed += 1; continue; }
      redirect(`${home}?error=delete_failed`);
    }
    if (!row) {
      if (bulk) { out.missing += 1; continue; }
      redirect(`${home}?error=not_found`);
    }

    const rowRecord = row as unknown as Record<string, unknown>;
    const plan = planPapicRowDeletes({
      table,
      eventId,
      guestId: rowRecord.guest_id,
      row: rowRecord,
    });

    /*
      A FILE ANOTHER RECORD NAMES IS KEPT, and this photograph still goes: the same question a guest's own delete asks.
      No answer (the question failed) deletes nothing and keeps the row. `null` is a photograph another press just
      finished: nothing of it is deleted here, and the re-read below says it is done.
    */
    let mine: Awaited<ReturnType<typeof filesOnlyThisPhotoNames>>;
    try {
      mine = await filesOnlyThisPhotoNames(admin, { table, id }, plan.deletes);
    } catch (err) {
      console.error(`[delete-photo-forever] could not ask who else names the files of ${table} ${id}`, err);
      if (bulk) { out.failed += 1; continue; }
      redirect(`${home}?error=delete_failed`);
    }

    let filesFailed = 0;
    for (const target of mine ?? []) {
      try {
        await executeCleanupDelete(target);
      } catch (err) {
        filesFailed += 1;
        console.error('[delete-photo-forever] could not delete', target.key, err);
      }
    }
    /*
      🔒 IF ANY FILE SURVIVED, THE ROW STAYS — and a REFUSED ref counts as a
      survivor just as loudly as a failed delete. This is the whole difference
      between this action and a hide: the host is told the photograph is gone, so
      it must be gone. Keeping the row keeps the keys, which keeps the deletion
      retryable and keeps a refusal investigable; dropping it here would strand
      exactly the copies this action exists to remove, with nothing left able to
      name them.
    */
    if (filesFailed > 0 || plan.refused > 0) {
      if (plan.refused > 0) {
        console.error(
          `[delete-photo-forever] REFUSED ${plan.refused} ref(s) on ${table} ${id} that are not ` +
            'this photograph’s own — those objects are kept, and so is the row.',
        );
      }
      if (bulk) { out.failed += 1; continue; }
      redirect(`${home}?error=delete_partial`);
    }

    /*
      🔁 ALREADY GONE IS DONE (live, Dec 2026: `DB ZERO ROW · DELETE papic_photos`, 6 times). The files above take
      seconds; a second press — a co-host on another phone, a second tab, the viewer and the select bar — read the
      same row, deleted the same files, and its DELETE then matched no row, filed as a failed write. The row was read
      for THIS event above (the tenancy check), so a row gone now was removed by that other press: the photograph is
      gone, which is what the host asked. So it is looked at once more, right before the DELETE, and a row already
      gone is done, not a fault. Only the admin client deletes here, so a zero match is never an RLS refusal.
    */
    const { data: still, error: stillError } = await admin
      .from(table)
      .select(idColumn)
      .eq(idColumn, id)
      .eq('event_id', eventId)
      .maybeSingle();
    if (stillError) {
      console.error(`[delete-photo-forever] could not re-read ${table} ${id} before the delete: ${stillError.message}`);
      if (bulk) { out.failed += 1; continue; }
      redirect(`${home}?error=delete_failed`);
    }
    if (!still) {
      out.done.push(id);
      continue;
    }

    // 🖼 Off the Our Day poster, which keeps a photo by its file: the same rule a guest's own delete uses. Before the row
    // goes, so a failure here leaves the photo listed and the host can press again.
    if (mine && mine.length > 0) {
      const { error: posterError } = await admin.rpc('papic_day_poster_lets_go', {
        p_event_id: eventId,
        p_files: mine.map((t) => `r2://${t.bucket}/${t.key}`),
      });
      if (posterError) {
        console.error(`[delete-photo-forever] could not take ${table} ${id} off the poster`, posterError);
        if (bulk) { out.failed += 1; continue; }
        redirect(`${home}?error=delete_failed`);
      }
    }

    // No rows asked back: the two reads above already proved the row is this event's and still there. A zero match
    // now only means the other press won in the milliseconds since the re-read — the photograph is gone, and done.
    const { error: deleteError } = await admin
      .from(table)
      .delete()
      .eq(idColumn, id)
      .eq('event_id', eventId);
    if (deleteError) {
      if (bulk) { out.failed += 1; continue; }
      redirect(`${home}?error=delete_failed`);
    }
    out.done.push(id);
  }

  // Same reach as the hide path: the story, the recap, both prints and the share
  // card each cache on their own clock, and the photograph is now gone from all
  // of them.
  await everyCopyIsNowStale(eventId);
  revalidatePath(MODERATION_PATH(eventId));
  revalidatePath(`/dashboard/${eventId}/memories`);
  if (bulk) return { ok: true, ...out };
  redirect(`${home}?deleted=1`);
}
