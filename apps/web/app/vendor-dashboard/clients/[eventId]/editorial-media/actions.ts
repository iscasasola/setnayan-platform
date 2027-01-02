'use server';

// ============================================================================
// Vendor "From Your Vendors" editorial-media submit (iteration 0046, Inc 2).
//
// A vendor who is the couple's RECOMMENDED / first-pick for a category on an
// event (event_vendors.selection_match_rank = 1) may submit up to 3 photos +
// up to 3 five-second clips of their day-of service. Each is checked by the
// picture screen, then the hosts choose what enters their Story; adding closes 30
// days after the event (lib/story-photo-adds.ts). Clips arrive already baked to a forward+reverse boomerang.
//
// The eligibility gate + the 3-each cap are enforced HERE (not RLS): the
// recommended-pick link runs event_vendors(selection_match_rank=1).service_id
// → vendor_services.vendor_profile_id, which the vendor can't read under RLS,
// so the action resolves it with the admin client and inserts on their behalf.
// ============================================================================

import { after } from 'next/server';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { dayReach } from '@/lib/vendor-role';
import { DAY_IS_NOT_YOURS } from '@/lib/vendor-duties';
import { callerEventFeeBlocksAction } from '@/lib/caller-event-fee-gate.server';
import { screenEditorialVendorMedia } from '@/lib/nsfw-screen';
import { storyAddsRefusal } from '@/lib/story-photo-adds';
import { editorialVendorMediaPolicy, parseClientRef } from '@/lib/r2-client-ref';
import {
  getEditorialEligibility,
  MAX_PER_TYPE,
  type SubmitMediaItem,
} from '@/lib/editorial-vendor-media';

export async function submitVendorEditorialMedia(
  eventId: string,
  items: SubmitMediaItem[],
): Promise<{ ok: true; inserted: number } | { ok: false; error: string }> {
  if (!Array.isArray(items) || items.length === 0) {
    return { ok: false, error: 'Nothing to submit.' };
  }
  // Validate shape early.
  for (const it of items) {
    if (it.type !== 'photo' && it.type !== 'clip') return { ok: false, error: 'Bad media type.' };
    if (typeof it.stillRef !== 'string' || !it.stillRef) return { ok: false, error: 'Missing image.' };
    if (it.type === 'clip' && !it.boomerangRef) return { ok: false, error: 'A clip needs its boomerang.' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Please sign in.' };
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) return { ok: false, error: 'No supplier profile.' };
  // The rows are written with the server's rights: who may work this event's day is asked before anything else.
  if (!(await dayReach(supabase, user.id, profile.vendor_profile_id, eventId))) return { ok: false, error: DAY_IS_NOT_YOURS };
  // The booking fee unlocks the event (owner, 2026-09-20 · items 5 + 6: the portfolio and the story).
  const feeBlocked = await callerEventFeeBlocksAction(supabase, eventId);
  if (feeBlocked) return { ok: false, error: feeBlocked };

  // ── SEC-1 lane #3: pin both refs to THIS vendor, on THIS event ─────────────
  //
  // Deliberately here rather than in the shape loop above: the policy is now
  // TENANTED (`editorial-vendor/{vendorProfileId}/{eventId}/`), so it cannot be
  // evaluated until the vendor is known. It previously ran early against a FLAT
  // prefix, which could only contain the ref to the right bucket — never prove it
  // belonged to this vendor, or to this couple's event.
  //
  // Both halves matter, because these refs are presigned onto the couple's PUBLIC
  // editorial site (`app/[slug]/…/editorial/data.ts`) and read server-side by
  // `lib/nsfw-screen.ts`: a vendor must not be able to attach another vendor's
  // media, nor their OWN media from a different couple's event, to this event.
  {
    const policy = editorialVendorMediaPolicy(profile.vendor_profile_id, eventId);
    for (const it of items) {
      if (!parseClientRef(it.stillRef, policy)) {
        return { ok: false, error: 'That image reference isn’t valid — re-upload and try again.' };
      }
      if (it.boomerangRef && !parseClientRef(it.boomerangRef, policy)) {
        return { ok: false, error: 'That clip reference isn’t valid — re-upload and try again.' };
      }
    }
  }

  const admin = createAdminClient();

  // 1. Eligibility gate — must be the couple's recommended pick, while adding is open (lib/story-photo-adds.ts).
  const eligibility = await getEditorialEligibility(admin, eventId, profile.vendor_profile_id);
  if (eligibility.unread) return { ok: false, error: 'Couldn’t check this event right now. Try again in a moment.' };
  const { eventVendorId, creditId, adds, gate } = eligibility;
  if (!eventVendorId && !creditId) {
    return {
      ok: false,
      error: 'Only the hosts’ recommended supplier for a category can add editorial media.',
    };
  }
  if (adds !== 'open') return { ok: false, error: storyAddsRefusal(adds, gate) };

  // 2. Cap — at most 3 photos + 3 clips per vendor per event (existing + new).
  const { data: existing, error: existingError } = await admin
    .from('editorial_vendor_media')
    .select('media_type')
    .eq('event_id', eventId)
    .eq('vendor_profile_id', profile.vendor_profile_id);
  // A refused count is not "none added yet": the cap would be skipped.
  if (existingError) {
    logQueryError('submitVendorEditorialMedia.count', existingError, { event_id: eventId }, 'graceful_degrade');
    return { ok: false, error: 'Couldn’t check what you already added. Nothing was sent. Try again in a moment.' };
  }
  const counts = { photo: 0, clip: 0 };
  for (const r of (existing ?? []) as Array<{ media_type: 'photo' | 'clip' }>) {
    if (r.media_type === 'photo' || r.media_type === 'clip') counts[r.media_type] += 1;
  }
  for (const it of items) counts[it.type] += 1;
  if (counts.photo > MAX_PER_TYPE || counts.clip > MAX_PER_TYPE) {
    return {
      ok: false,
      error: `Up to ${MAX_PER_TYPE} photos and ${MAX_PER_TYPE} clips per event.`,
    };
  }

  // 3. Insert (admin — the recommended-pick gate above is the trust boundary).
  const baseSort = (existing ?? []).length;
  const payload = items.map((it, i) => ({
    event_id: eventId,
    vendor_profile_id: profile.vendor_profile_id,
    event_vendor_id: eventVendorId,
    media_type: it.type,
    boomerang_r2_key: it.type === 'clip' ? it.boomerangRef ?? null : null,
    still_r2_key: it.stillRef,
    caption: it.caption?.slice(0, 140) || null,
    sort_order: baseSort + i,
    created_by: user.id,
  }));
  const { data: inserted, error } = await admin
    .from('editorial_vendor_media')
    .insert(payload)
    .select('media_id, still_r2_key');
  if (error) return { ok: false, error: 'Could not save your media.' };

  // 4. NSFW screen each new row off the response (fire-and-forget). The public
  //    editorial fails closed (only 'clean' shows), so nothing surfaces until
  //    these settle.
  const rows = (inserted ?? []) as Array<{ media_id: string; still_r2_key: string }>;
  after(async () => {
    await Promise.allSettled(
      rows.map((r) =>
        screenEditorialVendorMedia({ mediaId: r.media_id, stillR2Key: r.still_r2_key }),
      ),
    );
  });

  revalidatePath(`/vendor-dashboard/clients/${eventId}/editorial-media`);
  return { ok: true, inserted: rows.length };
}

export async function deleteVendorEditorialMedia(
  eventId: string,
  mediaId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Please sign in.' };
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) return { ok: false, error: 'No supplier profile.' };
  const reach = await dayReach(supabase, user.id, profile.vendor_profile_id, eventId);
  if (!reach) return { ok: false, error: DAY_IS_NOT_YOURS };
  // The booking fee unlocks the event (owner, 2026-09-20 · items 5 + 6: the portfolio and the story).
  const feeBlocked = await callerEventFeeBlocksAction(supabase, eventId);
  if (feeBlocked) return { ok: false, error: feeBlocked };

  const admin = createAdminClient();
  // Scope the delete to THIS vendor's own row on THIS event — never another's.
  let gone = admin
    .from('editorial_vendor_media')
    .delete()
    .eq('media_id', mediaId)
    .eq('event_id', eventId)
    .eq('vendor_profile_id', profile.vendor_profile_id);
  // Event Crew takes away only what they added; whoever may change the client, any of the shop's.
  if (reach === 'day') gone = gone.eq('created_by', user.id);
  const { data: removed, error } = await gone.select('media_id');
  if (error) return { ok: false, error: 'Could not remove that.' };
  if (!removed || removed.length === 0) {
    return { ok: false, error: reach === 'day' ? 'You can remove only what you added.' : 'That one is already gone.' };
  }
  revalidatePath(`/vendor-dashboard/clients/${eventId}/editorial-media`);
  return { ok: true };
}
