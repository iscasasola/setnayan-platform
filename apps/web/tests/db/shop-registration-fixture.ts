/**
 * A test shop that may open a branch holds a DTI/SEC registration number.
 *
 * ⚖ Owner 2026-11-22 ("UNLIMITED = ONE REGISTERED BUSINESS"): every branch carries its shop's registration number, so
 * the database (`vendor_branches_carry_shop_registration`, migration 20271359913146) refuses a branch opened under a
 * shop with none. Tests that are about something else and just need a branch give the shop a number first.
 *
 * The number is derived from the shop's own id, so it is unique per shop and never collides with the one-verified-
 * shop-per-number rule. A shop that already holds a number keeps it.
 */
import type { PGlite } from '@electric-sql/pglite';

export async function giveShopARegistrationNumber(db: PGlite, vendorProfileId: string): Promise<void> {
  await db.query(
    `UPDATE public.vendor_profiles
        SET registration_number_raw = COALESCE(registration_number_raw, 'TEST-' || replace(vendor_profile_id::text, '-', ''))
      WHERE vendor_profile_id = $1`,
    [vendorProfileId],
  );
  // 🏬 Owner 8 Dec 2026 ("papers first, one at a time"): a branch opens only under a VERIFIED main shop
  // (`vendor_branches_need_verified_shop`, migration 20271381219862) — so a shop readied for a branch is verified too,
  // the way every approval writes it: the state, the stamp and the listing together.
  await db.query(
    `UPDATE public.vendor_profiles
        SET verification_state = 'verified'::public.vendor_verification_state,
            last_verified_at = COALESCE(last_verified_at, NOW()),
            public_visibility = 'verified'::public.vendor_public_visibility
      WHERE vendor_profile_id = $1 AND verification_state IS DISTINCT FROM 'verified'::public.vendor_verification_state`,
    [vendorProfileId],
  );
}

/**
 * 🏬 Accept a test branch the way an admin does (owner 8 Dec 2026): file its two papers, then `accepted`. A shop holds
 * ONE branch that is not accepted yet (`vendor_branches_one_request_at_a_time`), so a test that needs several
 * branches of one shop accepts each before opening the next. Superuser writes, as the rest of these fixtures.
 */
export async function acceptBranchForTest(db: PGlite, branchId: string): Promise<void> {
  await db.query(
    `INSERT INTO public.vendor_branch_papers (branch_id, vendor_profile_id, doc_uploads)
     SELECT b.branch_id, b.parent_vendor_profile_id,
            jsonb_build_object('mayors_permit', jsonb_build_object('r2_key', 'r2://vendor-verification/vendors/' || b.parent_vendor_profile_id || '/verification/branches/' || b.branch_id || '/permit.pdf'),
                               'bir_2303', jsonb_build_object('r2_key', 'r2://vendor-verification/vendors/' || b.parent_vendor_profile_id || '/verification/branches/' || b.branch_id || '/bir.pdf'))
       FROM public.vendor_branches b WHERE b.branch_id = $1
     ON CONFLICT (branch_id) DO UPDATE SET doc_uploads = EXCLUDED.doc_uploads`,
    [branchId],
  );
  await db.query(
    `UPDATE public.vendor_branches SET review_state = 'accepted', reviewed_at = NOW() WHERE branch_id = $1`,
    [branchId],
  );
}

/**
 * Seed a pair that was verified under one registration number BEFORE 22 Nov 2026, when one verified shop per number
 * became the rule. Such pairs can exist in production (the rule takes no badge back), and the mechanisms built for
 * them — one free first booking / one trial per business — must keep working on them. The rule's trigger is switched
 * off for exactly the seeding write, then back on.
 */
export async function seededBeforeTheOneVerifiedShopRule<T>(db: PGlite, write: () => Promise<T>): Promise<T> {
  await db.query('ALTER TABLE public.vendor_profiles DISABLE TRIGGER vendor_profiles_one_verified_per_registration');
  try {
    return await write();
  } finally {
    await db.query('ALTER TABLE public.vendor_profiles ENABLE TRIGGER vendor_profiles_one_verified_per_registration');
  }
}
