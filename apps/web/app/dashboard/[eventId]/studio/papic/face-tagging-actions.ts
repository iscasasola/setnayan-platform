'use server';

import { papicCardHref, papicSeatBack, withQuery, hrefPath } from '@/lib/papic-home-href';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { eraseEventFaceTaggingSelfies } from '@/lib/face-selfie-erase';
import { refuseLimitedHelper } from '@/lib/host-gate';

/**
 * The couple turns face tagging off — or back on — for their own event.
 *
 * ── ONLY EVER NARROWS ───────────────────────────────────────────────────────
 * Setting this to true forces the event to mode_b whatever an admin chose.
 * Setting it back to false only RESTORES the admin's setting; it cannot switch
 * face tagging on where an admin has not, and cannot touch the
 * christening/debut lock. So "on" here means "I don't object", never "enable".
 *
 * ── WHY SERVICE-ROLE, AND WHY THAT IS SAFE ──────────────────────────────────
 * `events` UPDATE is column-privileged and its RLS is ROW-level, so any column
 * the `authenticated` role can write is writable by anyone who can update the
 * row at all. This column is therefore withheld and the write goes through the
 * admin client — AFTER the membership check below, which is what actually
 * authorises it. Exactly the shape the livestream audience switch uses.
 */
export async function setCoupleFaceTaggingDeclined(formData: FormData): Promise<void> {
  await refuseLimitedHelper(formData.get('event_id'), 'photos');
  const eventId = String(formData.get('event_id') ?? '').trim();
  const declined = String(formData.get('declined') ?? '') === '1';
  const back = papicCardHref(eventId);
  if (!eventId) redirect('/dashboard');

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(back)}`);

  // THE AUTHORISATION. Only a `couple` member of this event may decide this —
  // not a coordinator, not a supplier, not any other member type. Read with the
  // caller's own client so RLS applies to the check itself.
  const { data: membership } = await supabase
    .from('event_members')
    .select('user_id')
    .eq('event_id', eventId)
    .eq('user_id', user.id)
    .eq('member_type', 'couple')
    .maybeSingle();

  if (!membership) redirect(back);

  const admin = createAdminClient();
  // 🧽 Turned on again before "off" has erased everything: finish that first, or a selfie the couple's "off" should have
  // erased would be in use again. Not finished: it stays off, and the card says so. (It touches nothing while already on.)
  const cleared = declined || (await eraseEventFaceTaggingSelfies(admin, eventId)).finished;
  const { error } = cleared
    ? await admin
        .from('events')
        .update({ face_tagging_declined_by_couple: declined })
        .eq('event_id', eventId)
    : { error: null };

  if (error) redirect(withQuery(back, `faceTagging=error`));

  // 🧽 OFF ERASES, IT DOES NOT PAUSE (owner 2026-09-30, DECISION_LOG "FACE
  // DATA: THREE OWNER ANSWERS": *"the couple turning tagging off erases (not
  // just pauses)"*). Every guest's face-tagging selfie at this event goes — the
  // image, the vector, the selfie-as-avatar — through the same narrow erase as
  // sign-out; tags already made stay (a tag is not face data). Turning it back
  // on restores nothing: guests who want tagging give a new selfie on the day.
  // After the flag write, so no enrolment can land between the erase and the
  // switch (`enrollGuestFace` reads the switch through `resolveFaceTagging`).
  const finished = declined ? (await eraseEventFaceTaggingSelfies(admin, eventId)).finished : cleared;

  revalidatePath(hrefPath(back));
  // 🖼 Saved from inside the Papic card (`return_to=memories`, its seat since 2026-11-08; `home` = Today, kept — a fixed
  // word → a fixed path, `papicSeatBack`): back there, the card open.
  const seatBack = papicSeatBack(eventId, formData.get('return_to'));
  if (seatBack) {
    revalidatePath(`/dashboard/${eventId}`);
    revalidatePath(seatBack);
    redirect(seatBack);
  }
  redirect(withQuery(back, `faceTagging=${finished ? (declined ? 'off' : 'on') : 'erasing'}`));
}
