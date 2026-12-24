import 'server-only';

/**
 * THE SUPPLIER COMP a second admin runs from Approvals.
 *
 * A plain server module, NOT a "use server" file (24 Dec 2026): every export of one of those is a door the browser can
 * knock on, and only server code runs this. Moved here as it was, word for word.
 */

import { revalidatePath } from 'next/cache';
import { createAdminClient } from '@/lib/supabase/admin';
import { nextPhotoChallengeExpiry, fetchVendorPhotoChallengePricePhp, VENDOR_PHOTO_CHALLENGE_FALLBACK_PHP } from '@/lib/vendor-photo-challenge';
import { revalidateShopPage } from '@/lib/shop-page-cache';

/**
 * Where a `setVendorTier` / `issueVendorSkuComp` form came from, for the
 * optional `return_to` field. Same shape as free-windows-actions.ts's
 * `RETURN_TARGETS` — an allowlist, not a bare passthrough, so a form field
 * can never become an open redirect. `/admin/gifts` is the only surface that
 * posts here besides each action's own default page.
 */
export const GIFTS_RETURN_TARGET = '/admin/gifts';

/**
 * The grant itself. Called ONLY by the approvals dispatcher, after a different
 * admin has confirmed — the four-eyes rule is enforced by the atomic claim and
 * by `admin_approval_four_eyes` in the database, never by this function.
 */
export async function executeVendorSkuComp(
  admin: ReturnType<typeof createAdminClient>,
  input: {
    vendorProfileId: string;
    sku: string;
    reason: string;
    initiatedByAdminId: string;
    confirmingAdminId: string;
  },
): Promise<void> {
  const { vendorProfileId, sku, reason, initiatedByAdminId, confirmingAdminId } = input;

  const { data: vendor } = await admin
    .from('vendor_profiles')
    .select('business_name, public_id, papic_challenge_expires_at')
    .eq('vendor_profile_id', vendorProfileId)
    .maybeSingle();
  if (!vendor) throw new Error('Supplier not found.');

  const currentExpiry =
    (vendor as { papic_challenge_expires_at?: string | null }).papic_challenge_expires_at ??
    null;
  // Stacks from the LATER of now / the current expiry (same rule the vendor's
  // own free-activation path uses) — a comp on top of a live subscription
  // extends it rather than truncating time the vendor already has.
  const newExpiry = nextPhotoChallengeExpiry(currentExpiry, Date.now());

  const { error: grantErr } = await admin
    .from('vendor_profiles')
    .update({ papic_challenge_expires_at: newExpiry })
    .eq('vendor_profile_id', vendorProfileId);
  if (grantErr) throw new Error(grantErr.message);

  // The comp's recorded retail value — the catalogue row, else the guarded fallback exactly as before (admin record only).
  const pricePhp = (await fetchVendorPhotoChallengePricePhp(admin)) ?? VENDOR_PHOTO_CHALLENGE_FALLBACK_PHP;

  const { error: insertErr } = await admin.from('comp_grants').insert({
    user_id: null,
    vendor_profile_id: vendorProfileId,
    source: 'external_promo',
    scope: 'specific_skus',
    scoped_skus: [sku],
    expiry: newExpiry,
    retail_value_centavos: pricePhp * 100,
    rationale: reason,
    granted_by: initiatedByAdminId,
    // The column that was always null. This is what it was for.
    approved_by: confirmingAdminId,
  });
  if (insertErr) {
    // The entitlement write already succeeded — rolling it back would take
    // away what the admins just confirmed granting. Same "don't undo a real
    // grant over an audit-row failure" call issueCompGrant makes; log for
    // Sentry rather than throw.
    console.error('[executeVendorSkuComp] comp_grants insert failed', insertErr.message);
  }

  const { error: auditErr } = await admin.from('admin_audit_log').insert({
    action: 'vendor_sku_comp_issued',
    target_id: vendorProfileId,
    actor_user_id: confirmingAdminId,
    metadata: {
      business_name: vendor.business_name,
      public_id: vendor.public_id,
      sku,
      from_expires_at: currentExpiry,
      to_expires_at: newExpiry,
      retail_value_centavos: pricePhp * 100,
      reason,
      initiated_by: initiatedByAdminId,
      approved_by: confirmingAdminId,
    },
  });
  if (auditErr) {
    console.error('[executeVendorSkuComp] audit log insert failed', auditErr.message);
  }

  revalidateShopPage(vendorProfileId);
  revalidatePath(`/admin/vendors/${vendorProfileId}/plan`);
  revalidatePath('/admin/vendors');
  revalidatePath(GIFTS_RETURN_TARGET);
}
