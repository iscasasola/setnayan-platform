'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { uploadPublicAsset } from '@/lib/storage';
import { emitAdminNotice, emitNotification } from '@/lib/notification-emit';
import { FLAG_TYPE_LABEL, isFlagType } from '@/lib/force-majeure';
import { disputeEvidencePolicy, parseClientRef } from '@/lib/r2-client-ref';
import { refuseLimitedHelper } from '@/lib/host-gate';
import { routes } from '@/lib/routes';

/**
 * Couple-side: file a force-majeure flag against an event.
 *
 * Validates the flag type + a 30+ char description, optionally narrows the
 * scope to a specific event_vendor row, uploads any attached evidence files
 * to R2 (paths under `force-majeure/<eventId>/`), then inserts the flag via
 * the user's RLS-bound client. Membership is enforced by RLS — the INSERT
 * fails with a policy violation if the caller isn't a couple on the target
 * event.
 *
 * After the insert lands, fans out an in-app notification (+ email when
 * Resend is configured) to every internal/team-pool admin so the Disputes
 * Handler picks it up promptly.
 */
export async function fileForceMajeureFlag(formData: FormData) {
  await refuseLimitedHelper(formData.get('event_id'), null);
  const eventId = formData.get('event_id');
  const flagType = formData.get('flag_type');
  const description = formData.get('description');
  const eventVendorIdRaw = formData.get('event_vendor_id');

  if (typeof eventId !== 'string' || eventId.length === 0) {
    throw new Error('Missing event');
  }
  if (!isFlagType(flagType)) {
    throw new Error('Pick a flag type');
  }
  if (typeof description !== 'string' || description.trim().length < 30) {
    throw new Error('Description must be at least 30 characters');
  }
  if (description.trim().length > 4000) {
    throw new Error('Description must be 4000 characters or fewer');
  }

  // `event_vendor_id` is optional — "Whole event" sends an empty string.
  const eventVendorId =
    typeof eventVendorIdRaw === 'string' && eventVendorIdRaw.trim().length > 0
      ? eventVendorIdRaw.trim()
      : null;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // Evidence — two supported shapes (see the matching note in
  // app/dashboard/[eventId]/orders/actions.ts):
  //
  //   (1) New flow: `<FileUpload name="evidence_refs" multiple>` ships
  //       direct-to-R2 client-side and emits one hidden input per ref
  //       (`r2://bucket/key`). We accept up to 5 well-formed refs.
  //
  //   (2) Legacy flow: `<input type="file" name="evidence" multiple>` for
  //       any half-deployed traffic. We pipe each file through
  //       `uploadPublicAsset` like before.
  //
  // Both branches contribute to the same `evidence_urls` array on the flag
  // row — the column is TEXT[] so r2:// refs and http(s) URLs coexist
  // happily. Render-side resolution lives in `displayUrlsForStoredAssets`.
  const evidenceUrls: string[] = [];
  const refStrings = formData.getAll('evidence_refs');
  for (const r of refStrings) {
    if (typeof r !== 'string') continue;
    const trimmed = r.trim();
    if (trimmed.length === 0) continue;
    if (!trimmed.startsWith('r2://')) continue;
    // 🔒 The WRITE half (N4 part 3). This used to keep ANY `r2://` ref — any
    // bucket, any folder — so a couple could file a stranger's private file
    // (a payment proof, a government ID) as their own "evidence" and have the
    // server sign it back to them. Only the uploader's own folder is kept now.
    if (!parseClientRef(trimmed, disputeEvidencePolicy(eventId))) continue;
    if (evidenceUrls.includes(trimmed)) continue;
    evidenceUrls.push(trimmed);
    if (evidenceUrls.length >= 5) break;
  }
  if (evidenceUrls.length === 0) {
    const files = formData.getAll('evidence');
    for (const f of files) {
      if (!(f instanceof File) || f.size === 0) continue;
      const result = await uploadPublicAsset({
        pathPrefix: `force-majeure/${eventId}`,
        file: f,
      });
      if (!result.ok) {
        // A2-S1 (SW-RAWDB): a fixed key; the upload's own words go to the log, never into the address.
        console.error('[force-majeure] evidence upload refused:', result.error);
        return redirect(`/dashboard/${eventId}/disputes?error=upload_failed`);
      }
      evidenceUrls.push(result.publicUrl);
      if (evidenceUrls.length >= 5) break;
    }
  }

  const { data: inserted, error } = await supabase
    .from('force_majeure_flags')
    .insert({
      event_id: eventId,
      event_vendor_id: eventVendorId,
      couple_user_id: user.id,
      flag_type: flagType,
      description: description.trim(),
      evidence_urls: evidenceUrls,
    })
    .select('flag_id, public_id')
    .single();
  if (error) throw new Error(error.message);

  // Notify every admin. Uses the admin client because the caller (a couple)
  // can't enumerate other users through RLS.
  try {
    const admin = createAdminClient();
    const { data: adminUsers } = await admin
      .from('users')
      .select('user_id')
      .or('is_internal.eq.true,is_team_member.eq.true');
    if (adminUsers && adminUsers.length > 0) {
      const flagPublicId = (inserted?.public_id as string | undefined) ?? '';
      const flagId = (inserted?.flag_id as string | undefined) ?? '';
      const summary = description.trim().slice(0, 140);
      await Promise.all(
        adminUsers.map((row) =>
          emitAdminNotice({
            userId: row.user_id as string,
            type: 'force_majeure_filed',
            title: `Force-majeure flag · ${flagPublicId || 'new'}`,
            body: `${FLAG_TYPE_LABEL[flagType]} — ${summary}${
              summary.length === 140 ? '…' : ''
            }`,
            relatedUrl: routes.admin.forceMajeure.detail(flagId),
          }),
        ),
      );
    }
  } catch (e) {
    // Notifications fail soft — don't roll back the user's filed flag.
    console.error('[force-majeure] admin fan-out failed:', e);
  }

  // dispute_filed signal → the NAMED vendor (cross-actor audit 2026-06-07).
  // The admin fan-out above tells the Setnayan team; when the couple scoped
  // the flag to a specific vendor, that vendor should also know a flag
  // concerns one of their bookings so they can prepare a response. Only
  // marketplace-linked vendors get notified — an off-platform/manual vendor
  // has no Setnayan account. event_vendor_id FK targets event_vendors.vendor_id
  // (see migration 20260514110000), so we resolve vendor_id → marketplace_
  // vendor_id → vendor_profiles.user_id. Best-effort + fail-soft.
  if (eventVendorId) {
    try {
      const admin = createAdminClient();
      const { data: evRow } = await admin
        .from('event_vendors')
        .select('marketplace_vendor_id')
        .eq('vendor_id', eventVendorId)
        .eq('event_id', eventId)
        .maybeSingle();
      const marketplaceVendorId =
        (evRow as { marketplace_vendor_id: string | null } | null)
          ?.marketplace_vendor_id ?? null;
      if (marketplaceVendorId) {
        const { data: profileRow } = await admin
          .from('vendor_profiles')
          .select('user_id')
          .eq('vendor_profile_id', marketplaceVendorId)
          .maybeSingle();
        const vendorUserId =
          (profileRow as { user_id: string | null } | null)?.user_id ?? null;
        if (vendorUserId) {
          await emitNotification({
            userId: vendorUserId,
            type: 'dispute_filed',
            title: 'A flag was filed on one of your bookings',
            body: `${FLAG_TYPE_LABEL[flagType]} — a couple filed a flag concerning their booking with you. The Setnayan team is reviewing it and will reach out if anything is needed from you.`,
            relatedUrl: routes.vendorDashboard.customersBookings(),
          });
        }
      }
    } catch (e) {
      // Fail-soft — the flag is already filed; never block the couple.
      console.error('[force-majeure] vendor notify failed:', e);
    }
  }

  revalidatePath(`/dashboard/${eventId}/disputes`);
  redirect(`/dashboard/${eventId}/disputes?filed=1`);
}
