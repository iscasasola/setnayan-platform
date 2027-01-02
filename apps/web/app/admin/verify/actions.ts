'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { headers } from 'next/headers';
import { verifyBackHref } from '@/lib/admin/verify-back';
import { createClient } from '@/lib/supabase/server';
import { endOfHold } from '@/lib/papers-hold.server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import {
  parseVisibility,
  type VendorPublicVisibility,
} from '@/lib/vendor-visibility';
import {
  parseVerificationState,
  type VerificationState,
} from '@/lib/vendor-verification';

/** The papers a send-back names — every `sent_back_slots` box the reviewer ticked (`markSentBack` validates them). */
function readSentBackSlots(formData: FormData): string[] {
  return formData
    .getAll('sent_back_slots')
    .filter((v): v is string => typeof v === 'string')
    .map((v) => v.trim())
    .filter(Boolean);
}
import { notifyVendorStatusChange } from '@/lib/vendor-status-notify';
import { R2_BUCKETS, r2SignedGet } from '@/lib/r2';
import { contentDispositionAttachment } from '@/lib/content-disposition';
import { verificationEvidenceSnapshot } from '@/lib/verification-checks-server';
import { resolveDocumentLocation } from '@/lib/verification-checks';
import { vendorExperienceEnabled } from '@/lib/vendor-experience';
import { permitDeadlineFrom } from '@/lib/verified-badge';
import { permitFiled } from '@/lib/paper-intake.server';
import { emitNotification } from '@/lib/notification-emit';
import { applyShopStatus } from '@/lib/shop-status.server';
import { shopStatusRefusalForAdmin } from '@/lib/shop-status';
import { plainRefusal } from '@/lib/admin/plain-refusal';
import { verifyRefusalFor } from '@/lib/one-registered-business.server';
import { safeNext } from '@/lib/safe-next';
import { pickedReason, workBackHref } from '@/lib/admin/supplier-work';
import {
  DEEP_SEARCH_MODEL,
  DEEP_SEARCH_LITE_MODEL,
  DEEP_SEARCH_CHAT_MODEL,
  runDeepSearchOrLite,
  buildDeepSearchChatPrompt,
  buildVendorStudyPrompt,
  parseDossierText,
  type DeepSearchInputs,
} from '@/lib/vendor-deep-search';
import { clearHomeShelf } from '@/lib/home-shelf-clear';
import { revalidateShopPage } from '@/lib/shop-page-cache';
import { grantVerificationPlanReward } from '@/lib/verification-plan-reward.server';
import { applyApplicationDecision } from '@/lib/verification-decision.server';
import { routes } from '@/lib/routes';
import { decideBranchRequest, type BranchDecision } from '@/lib/vendor-branch-review.server';

/** A8·E-9: back to the surface, tab and shop the press came from, with this press's flash. */
async function verifyBack(flash: Record<string, string>): Promise<never> {
  redirect(verifyBackHref((await headers()).get('referer'), flash));
}

/**
 * Server actions backing the admin Verification Queue. Two surfaces share
 * this file:
 *
 *   • `vendor_profiles.public_visibility` transitions (hidden / coming_soon /
 *     verified / archived) — the marketplace-side state from PR #56.
 *     Approve / Reject / Archive flips per § 3.2 of 0023.
 *
 *   • `vendor_verification_applications` decisions — Approve / Reject /
 *     Demote per the 2026-05-16 Vendor Verification flow lock. Each
 *     decision writes:
 *       1. The application row's `decision` + `decision_reason` + `decided_at`
 *       2. The vendor_profiles.verification_state transition
 *       3. A vendor_tier_history audit row (from_state, to_state, reason)
 *       4. An admin_audit_log row for the broader admin action stream
 *
 * Single-admin authority per 0023 § 4.3. State-transition audit is
 * idempotent-safe — re-running a decision on an already-decided application
 * no-ops without flipping history.
 */

type AdminUser = { user_id: string };

async function requireAdmin(): Promise<AdminUser> {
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
  return { user_id: user.id };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function readFormString(formData: FormData, key: string): string {
  const raw = formData.get(key);
  return typeof raw === 'string' ? raw.trim() : '';
}

// ---------------------------------------------------------------------------
// PART A — vendor_profiles.public_visibility transitions
//
// Carried over from PR #56. Distinct from the verification_state work below;
// `public_visibility` governs marketplace listing visibility and is set
// independently of the verification workflow.
// ---------------------------------------------------------------------------

async function transitionVendorVisibility(opts: {
  actor: AdminUser;
  vendorProfileId: string;
  nextVisibility: VendorPublicVisibility;
  reason?: string | null;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const admin = createAdminClient();
  const now = new Date().toISOString();

  const { data: existing, error: readErr } = await admin
    .from('vendor_profiles')
    .select(
      'vendor_profile_id, public_visibility, business_name, verification_state',
    )
    .eq('vendor_profile_id', opts.vendorProfileId)
    .maybeSingle();

  if (readErr) return { ok: false, error: plainRefusal('AdminVerifyActions (readErr)', readErr) };
  if (!existing) return { ok: false, error: 'Supplier not found.' };

  const before = parseVisibility(existing.public_visibility);
  if (before === opts.nextVisibility) {
    return { ok: true }; // idempotent no-op
  }

  // When this visibility flip publishes the vendor to the marketplace
  // (nextVisibility === 'verified'), also advance the verification_state so
  // the vendor dashboard's `verification_state` stops disagreeing with the
  // marketplace `public_visibility`. Mirrors the Applications-path approve
  // (applyApplicationDecision case 'approved'): verified + last_verified_at +
  // a one-year next_renewal_due_at + a vendor_tier_history audit row. Other
  // transitions (hidden / coming_soon / archived) leave verification_state
  // untouched — they're marketplace-listing moderation, not de-verification.
  const fromState = parseVerificationState(existing.verification_state);
  const shouldVerify = opts.nextVisibility === 'verified';
  const toState: VerificationState = shouldVerify ? 'verified' : fromState;
  const stateChanges = shouldVerify && toState !== fromState;

  // 🔒 ONE VERIFIED SHOP PER REGISTRATION NUMBER (owner 2026-11-22): asked before the audit row and the update.
  if (shouldVerify) {
    const oneBusiness = await verifyRefusalFor(opts.vendorProfileId, fromState, admin);
    if (oneBusiness) return { ok: false, error: oneBusiness };
  }

  // 🔴 THIS IS THE ONE-CLICK THAT HAS GRANTED EVERY BADGE PRODUCTION HAS EVER
  // ISSUED, AND IT NEVER READ A DOCUMENT. Measured 2026-09-09: prod holds two
  // shops, both `verified`, both with every identity column NULL, one
  // `vendor_visibility_change` row whose timestamp matches a shop's
  // `last_verified_at` to the tenth of a second — and the only verification
  // application ever created is still a draft with two empty slots. So this
  // path, not the applications queue, is the real front door, and until now it
  // recorded nothing about what anybody had looked at.
  //
  // ⚖ It still does not REFUSE. That is the owner's ruling to make and he has
  // not made it; what the desk owes him meanwhile is a record.
  const evidence = shouldVerify
    ? await verificationEvidenceSnapshot(opts.vendorProfileId)
    : null;
  const { error: auditErr } = await admin.from('admin_audit_log').insert({
    action: 'vendor_visibility_change',
    target_table: 'vendor_profiles',
    target_id: opts.vendorProfileId,
    before_json: {
      public_visibility: before,
      verification_state: fromState,
    },
    after_json: {
      public_visibility: opts.nextVisibility,
      verification_state: toState,
    },
    reason: opts.reason ?? null,
    actor_user_id: opts.actor.user_id,
    ...(evidence ? { metadata: { evidence_at_grant: evidence } } : {}),
  });
  if (auditErr) return { ok: false, error: plainRefusal('AdminVerifyActions (audit log)', auditErr) };

  const updatePayload: Record<string, unknown> = {
    public_visibility: opts.nextVisibility,
    updated_at: now,
  };
  if (shouldVerify) {
    const renewalDue = new Date(now);
    renewalDue.setUTCFullYear(renewalDue.getUTCFullYear() + 1);
    updatePayload.verification_state = toState;
    updatePayload.last_verified_at = now;
    updatePayload.next_renewal_due_at = renewalDue.toISOString();
    Object.assign(updatePayload, await endOfHold(opts.vendorProfileId));
  }

  const { error: updErr } = await admin
    .from('vendor_profiles')
    .update(updatePayload)
    .eq('vendor_profile_id', opts.vendorProfileId);
  if (updErr) return { ok: false, error: plainRefusal('AdminVerifyActions (updErr)', updErr) };
  revalidateShopPage(opts.vendorProfileId);

  // vendor_tier_history audit row — only when verification_state actually
  // moved (matches Step 3 of applyApplicationDecision). No application drove
  // this transition, so application_id is null.
  if (stateChanges) {
    const { error: historyErr } = await admin
      .from('vendor_tier_history')
      .insert({
        vendor_profile_id: opts.vendorProfileId,
        from_state: fromState,
        to_state: toState,
        application_id: null,
        admin_user_id: opts.actor.user_id,
        reason: opts.reason ?? null,
        metadata: {
          source: 'admin_visibility_transition',
          public_visibility: opts.nextVisibility,
        },
      });
    if (historyErr) return { ok: false, error: plainRefusal('AdminVerifyActions (historyErr)', historyErr) };
  }

  /*
    📣 THE BEST NEWS THE PRODUCT EVER HAS FOR A SUPPLIER — CTRL-B2 build 4.

    This function wrote an audit row and a tier-history row and called NO
    NOTIFIER. "Couples can now find you" reached a supplier only if they
    happened to log in, and the whole point of going live is that they can stop
    checking. Measured 2026-09-22: `grep -c notify` over this function → 0.

    🔑 BOTH HALVES, OR NEITHER. An emitted notification whose type is missing
    from `EMAIL_ENABLED_TYPES` is a tray badge reaching nobody away from the
    console. `vendor_status_change` is already on that allowlist — checked, not
    assumed, and asserted by the guard so it cannot drop off later.

    Best-effort: the shop is already live, and a failed notification must not
    make the admin think the transition failed and re-run it.
  */
  try {
    const { data: owner } = await admin
      .from('vendor_profiles')
      .select('user_id, business_name')
      .eq('vendor_profile_id', opts.vendorProfileId)
      .maybeSingle();
    const ownerRow = owner as { user_id: string | null; business_name: string | null } | null;
    if (ownerRow?.user_id) {
      const live = opts.nextVisibility === 'verified';
      const name = ownerRow.business_name ?? 'Your shop';
      await emitNotification({
        userId: ownerRow.user_id,
        type: 'vendor_status_change',
        title: live ? `${name} is live on Setnayan` : `${name} is no longer listed`,
        body: live
          ? 'Couples can find you and send enquiries now. Add your services and packages so they can see what you offer.'
          : 'Your shop has been taken off the marketplace. Open your dashboard to see what is needed.',
        relatedUrl: routes.vendorDashboard.index(),
      });
    }
  } catch (e) {
    console.error('[transitionVendorVisibility] going-live notify failed:', e);
  }

  return { ok: true };
}

export async function approveVendor(formData: FormData) {
  const actor = await requireAdmin();
  const vendorProfileId = readFormString(formData, 'vendor_profile_id');
  if (!vendorProfileId) throw new Error('Missing vendor_profile_id.');

  const result = await transitionVendorVisibility({
    actor,
    vendorProfileId,
    nextVisibility: 'verified',
    reason: readFormString(formData, 'reason') || null,
  });
  if (!result.ok) {
    redirect(`/admin/verify?error=${encodeURIComponent(result.error)}`);
  }

  revalidatePath('/admin/verify');
  revalidatePath('/admin/vendors');
  revalidatePath('/'); // 2026-11-12: the marketplace lives on Discover now (/explore forwards to /)
  await verifyBack({ approved: '1' });
}

/**
 * ⏸ THE ADMIN'S PAUSE — owner 2026-11-16, answer 3 to PR #7890 ("yes"): the admin's "Hide" BECOMES Pause, one
 * control. This export REPLACED `rejectVendor` (which set `public_visibility = 'hidden'`) — renamed, not added, so
 * the server-action count is unchanged.
 *
 * Why the old Hide had to go: `hidden` is also where every shop Setnayan has not decided yet rests, and since 15 Nov
 * such a shop is booked through its own page while `hidden` — so hiding an UNVERIFIED shop changed nothing (the gap
 * PR #7828 flagged). Pause is `paused_at`, which every gate reads for verified and unverified shops alike: no list,
 * no new ask or booking, no new import, and "This shop is paused" on its QR. Existing bookings and chats continue.
 *
 * `status` is `paused` or `open`. Runs `applyShopStatus` (lib/shop-status.server.ts) — the same path as the
 * supplier's own Shop status — which calls the database door on the admin's OWN session (the door checks
 * `is_admin()`), writes the audit row and tells the shop.
 */
export async function setVendorPause(formData: FormData) {
  await requireAdmin();
  const vendorProfileId = readFormString(formData, 'vendor_profile_id');
  if (!vendorProfileId) throw new Error('Missing vendor_profile_id.');
  const status = readFormString(formData, 'status') === 'open' ? 'open' : 'paused';

  const result = await applyShopStatus({
    vendorProfileId,
    status,
    reason: readFormString(formData, 'reason') || null,
  });
  if (!result.ok) {
    redirect(`/admin/verify?surface=visibility&error=${encodeURIComponent(shopStatusRefusalForAdmin(result.reason))}`);
  }

  revalidatePath('/admin/verify');
  revalidatePath('/admin/vendors');
  revalidatePath('/'); // 2026-11-12: the marketplace lives on Discover now (/explore forwards to /)
  redirect(`/admin/verify?surface=visibility&${status === 'open' ? 'unpaused' : 'paused'}=1`);
}

export async function archiveVendor(formData: FormData) {
  const actor = await requireAdmin();
  const vendorProfileId = readFormString(formData, 'vendor_profile_id');
  if (!vendorProfileId) throw new Error('Missing vendor_profile_id.');

  const result = await transitionVendorVisibility({
    actor,
    vendorProfileId,
    nextVisibility: 'archived',
    reason: readFormString(formData, 'reason') || null,
  });
  if (!result.ok) {
    redirect(`/admin/verify?error=${encodeURIComponent(result.error)}`);
  }

  revalidatePath('/admin/verify');
  revalidatePath('/admin/vendors');
  revalidatePath('/'); // 2026-11-12: the marketplace lives on Discover now (/explore forwards to /)
  await verifyBack({ archived: '1' });
}


/**
 * Confirm a vendor's declared "in business since YYYY" against the DTI
 * registration document already in their verification checklist. Stamps
 * experience_verified_at + the confirming admin, which flips the card badge
 * from "self-reported" to a verified trust check. Flag + schema gated
 * (NEXT_PUBLIC_VENDOR_EXPERIENCE_ENABLED + migration 20270209420471). The
 * declared year auto-unverifies on the vendor's next change — the inline
 * `updateVendorProfileField` ('in_business_since_year'), which is the only
 * writer since the full-form `saveVendorProfile` was deleted 2026-08-09.
 */
export async function verifyVendorExperience(formData: FormData) {
  const actor = await requireAdmin();
  if (!vendorExperienceEnabled()) {
    redirect('/admin/verify?error=Experience+verification+is+not+enabled');
  }
  const vendorProfileId = readFormString(formData, 'vendor_profile_id');
  if (!vendorProfileId) throw new Error('Missing vendor_profile_id.');

  const admin = createAdminClient();
  const { error } = await admin
    .from('vendor_profiles')
    .update({
      experience_verified_at: new Date().toISOString(),
      experience_verified_by: actor.user_id,
    })
    .eq('vendor_profile_id', vendorProfileId);
  if (error) {
    redirect(`/admin/verify?error=${encodeURIComponent(plainRefusal('AdminVerifyActions (redirect)', error))}`);
  }

  revalidateShopPage(vendorProfileId);
  revalidatePath('/admin/verify');
  revalidatePath('/'); // 2026-11-12: the marketplace lives on Discover now (/explore forwards to /)
  await verifyBack({ saved: '1', msg: 'Experience verified — the badge shows on their card.' });
}

// ---------------------------------------------------------------------------
// PART B — vendor_verification_applications decisions
//
// One server action per decision: approve, reject, demote, set in-review.
// Each writes:
//   1. The application row's `decision` (when applicable) + decided_at +
//      admin_user_id + decision_reason + status flip.
//   2. The vendor's `verification_state` flip + side-effects:
//        - approved   → 'verified' + last_verified_at + next_renewal_due_at
//        - rejected   → 'rejected' (vendor must start a new app)
//        - demoted    → 'demoted' + last_demoted_at + demotion_count++
//   3. A vendor_tier_history audit row.
//   4. An admin_audit_log row.
// ---------------------------------------------------------------------------

/**
 * VERIFY FROM THE WORK LIST — Approve, or "Needs a fix" with a reason from the list (owner 2026-10-28, ADMIN SUPPLIER
 * SLICE: "Approve, or Needs a fix with a reason from a list — the shop sees it on its setup step 5"). Moved here from
 * `app/admin/work/actions.ts` (was `approveVerificationFromWorkList`) so the decision engine above could stop being
 * an exported route — +0 actions.
 *
 * ⚠ THIS IS THE BADGE COUPLES TRUST, so it reuses the SAME engine the verify page uses — never a hand-written status.
 * "Needs a fix" is the engine's `rejected` (the shop's step 5 reads it as "Needs a fix" + `decision_reason`).
 *
 * 🔑 A NEEDS-A-FIX WITHOUT A REASON FROM THE LIST IS REFUSED — the shop would be told "fix it" with nothing to fix.
 * The refusal returns to the SAME list with the reason in the URL; the admin never leaves Work.
 */
export async function settleVerificationFromWorkList(formData: FormData): Promise<void> {
  const actor = await requireAdmin();
  const back = safeNext(formData.get('back'), '/admin/work');
  const applicationId = readFormString(formData, 'application_id');
  const decision = readFormString(formData, 'decision') || 'approve';
  if (!applicationId) redirect(workBackHref(back, 'missing'));
  if (decision !== 'approve' && decision !== 'needs_fix') {
    throw new Error('Choose approve or needs_fix.');
  }
  const reason = decision === 'needs_fix' ? pickedReason('docs', formData.get('reason')) : null;
  if (decision === 'needs_fix' && !reason) {
    redirect(workBackHref(back, 'refused', 'Pick the reason the shop will see.'));
  }

  const result = await applyApplicationDecision({
    actor,
    applicationId,
    decision: decision === 'approve' ? 'approved' : 'rejected',
    reason,
    sentBackSlots: decision === 'needs_fix' ? readSentBackSlots(formData) : undefined,
  });
  if (!result.ok) redirect(workBackHref(back, 'refused', result.error));

  revalidatePath('/admin/work');
  revalidatePath('/admin');
  revalidatePath('/admin/verify');
  revalidatePath('/admin/vendors');
  revalidatePath('/'); // 2026-11-12: the marketplace lives on Discover now (/explore forwards to /)
  revalidatePath('/vendor-dashboard/verify');
  redirect(workBackHref(back, decision === 'approve' ? 'approved' : 'sent-back'));
}

/**
 * 🏬 A BRANCH REQUEST'S DECISION (owner 8 Dec 2026, "papers first, one at a time"). Folded into Approve and Send back
 * (`branch_id` on the form) because the server-action ceiling has no headroom; `decideBranchRequest` is the one writer.
 */
async function settleBranchRequest(actor: AdminUser, formData: FormData, decision: BranchDecision): Promise<never> {
  const result = await decideBranchRequest({
    actorUserId: actor.user_id,
    branchId: readFormString(formData, 'branch_id'),
    decision,
    reason: readFormString(formData, 'reason') || null,
  });
  if (!result.ok) redirect(`/admin/verify?error=${encodeURIComponent(result.error)}`);
  revalidatePath('/admin/verify');
  revalidatePath('/admin/vendors');
  revalidatePath(`/admin/vendors/${result.vendorProfileId}`);
  revalidatePath('/vendor-dashboard/profile');
  revalidatePath('/vendor-dashboard/branches');
  revalidateShopPage(result.vendorProfileId);
  redirect(`/admin/verify?${decision === 'accept' ? 'branch_accepted' : 'branch_sent_back'}=1`);
}

export async function approveApplication(formData: FormData) {
  const actor = await requireAdmin();
  if (readFormString(formData, 'branch_id')) await settleBranchRequest(actor, formData, 'accept');
  const applicationId = readFormString(formData, 'application_id');
  if (!applicationId) throw new Error('Missing application_id.');

  // The Mayor's Permit's printed "valid until", read off the paper by the
  // reviewer. Blank = not recorded (the one-year renewal applies); anything
  // else must be a real, current date — a permit that has already run out, or
  // one "valid" for years, is a misread, and approving on it would start the
  // badge's clock from a wrong day.
  const permitRaw = readFormString(formData, 'permit_valid_until');
  let permitDeadlineIso: string | null = null;
  if (permitRaw) {
    // Last year's permit counts by the day the shop SENT it, never by the day somebody looks at it.
    const { data: sent, error: sentErr } = await createAdminClient()
      .from('vendor_verification_applications')
      .select('doc_uploads, submitted_at')
      .eq('application_id', applicationId)
      .maybeSingle();
    if (sentErr || !sent) {
      if (sentErr) console.error('[approveApplication] papers read failed', sentErr.message);
      redirect(`/admin/verify?error=${encodeURIComponent('We couldn’t read these papers just now. Nothing was changed. Try again.')}`);
    }
    const parsed = permitDeadlineFrom(permitRaw, new Date(), permitFiled(sent.doc_uploads, sent.submitted_at as string | null).sentOn);
    if (!parsed.ok) {
      redirect(`/admin/verify?error=${encodeURIComponent(parsed.error)}`);
    }
    permitDeadlineIso = parsed.deadlineIso;
  }

  const result = await applyApplicationDecision({
    actor,
    applicationId,
    decision: 'approved',
    reason: readFormString(formData, 'reason') || null,
    permitDeadlineIso,
  });
  if (!result.ok) {
    redirect(`/admin/verify?error=${encodeURIComponent(result.error)}`);
  }

  revalidatePath('/admin/verify');
  revalidatePath('/admin/vendors');
  revalidatePath('/'); // 2026-11-12: the marketplace lives on Discover now (/explore forwards to /)
  revalidatePath('/vendor-dashboard/verify');
  redirect('/admin/verify?app_approved=1&status=approved');
}

export async function rejectApplication(formData: FormData) {
  const actor = await requireAdmin();
  if (readFormString(formData, 'branch_id')) await settleBranchRequest(actor, formData, 'send_back');
  const applicationId = readFormString(formData, 'application_id');
  const reason = readFormString(formData, 'reason');
  if (!applicationId) throw new Error('Missing application_id.');
  if (!reason) {
    redirect(
      `/admin/verify?error=${encodeURIComponent('Rejection reason is required.')}`,
    );
  }

  const result = await applyApplicationDecision({
    actor,
    applicationId,
    decision: 'rejected',
    reason,
    sentBackSlots: readSentBackSlots(formData),
  });
  if (!result.ok) {
    redirect(`/admin/verify?error=${encodeURIComponent(result.error)}`);
  }

  revalidatePath('/admin/verify');
  revalidatePath('/admin/vendors');
  revalidatePath('/'); // 2026-11-12: the marketplace lives on Discover now (/explore forwards to /)
  revalidatePath('/vendor-dashboard/verify');
  redirect('/admin/verify?app_rejected=1&status=rejected');
}

/**
 * Demote a verified vendor — used for moderation actions against an existing
 * verified vendor (e.g. 3+ disputes in 30 days; manual admin override).
 * Doesn't decide any specific application row; flips the vendor tier from
 * 'verified' → 'demoted' and bumps demotion_count.
 *
 * Form payload: vendor_profile_id + reason. application_id is optional —
 * if provided we still write a tier_history row pointing at it.
 */
export async function demoteVendor(formData: FormData) {
  const actor = await requireAdmin();
  const vendorProfileId = readFormString(formData, 'vendor_profile_id');
  const applicationId =
    readFormString(formData, 'application_id') || crypto.randomUUID();
  const reason = readFormString(formData, 'reason');
  if (!vendorProfileId) throw new Error('Missing vendor_profile_id.');
  if (!reason) {
    redirect(
      `/admin/verify?error=${encodeURIComponent('Demotion reason is required.')}`,
    );
  }

  // We synthesize a placeholder application_id only for routing into the
  // shared decision helper, but the helper's `case 'demoted'` doesn't touch
  // the application row. The "application_id" we pass is the most recent
  // approved one (if any) so the audit log carries a useful pointer.
  const admin = createAdminClient();
  const { data: latestApp } = await admin
    .from('vendor_verification_applications')
    .select('application_id')
    .eq('vendor_profile_id', vendorProfileId)
    .eq('status', 'approved')
    .order('decided_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  // Reroute through the application-level helper using the latest approved
  // app's id (or fall through with the synthesised id which the helper
  // tolerates because it doesn't write to the row on demote).
  const targetAppId = latestApp?.application_id ?? applicationId;
  const result = await applyApplicationDecisionForDemote({
    actor,
    vendorProfileId,
    targetAppId,
    reason,
  });
  if (!result.ok) {
    redirect(`/admin/verify?error=${encodeURIComponent(result.error)}`);
  }

  revalidatePath('/admin/verify');
  revalidatePath('/admin/vendors');
  revalidatePath('/'); // 2026-11-12: the marketplace lives on Discover now (/explore forwards to /)
  redirect('/admin/verify?demoted=1&status=demoted');
}

/**
 * Specialized helper for the demote path so the main `applyApplicationDecision`
 * doesn't have to round-trip the application_id (vs vendor_profile_id).
 * Writes verification_state + tier_history + admin_audit_log; never touches
 * the application row.
 */
async function applyApplicationDecisionForDemote(opts: {
  actor: AdminUser;
  vendorProfileId: string;
  targetAppId: string;
  reason: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const admin = createAdminClient();
  const now = new Date().toISOString();

  const { data: vendor, error: vendorErr } = await admin
    .from('vendor_profiles')
    .select('vendor_profile_id,verification_state,demotion_count')
    .eq('vendor_profile_id', opts.vendorProfileId)
    .maybeSingle();
  if (vendorErr) return { ok: false, error: plainRefusal('AdminVerifyActions (vendorErr)', vendorErr) };
  if (!vendor) return { ok: false, error: 'Supplier not found.' };

  const fromState = parseVerificationState(vendor.verification_state);
  if (fromState === 'demoted') {
    return { ok: true }; // idempotent
  }

  const { error: updErr } = await admin
    .from('vendor_profiles')
    .update({
      verification_state: 'demoted',
      last_demoted_at: now,
      demotion_count: (vendor.demotion_count ?? 0) + 1,
      updated_at: now,
    })
    .eq('vendor_profile_id', opts.vendorProfileId);
  // The home page remembers this for 60 s — forget it now (lib/home-shelf-clear.ts).
  clearHomeShelf('shops');
  if (updErr) return { ok: false, error: plainRefusal('AdminVerifyActions (updErr)', updErr) };
  revalidateShopPage(opts.vendorProfileId);

  // Best-effort tier_history insert — UUIDs that don't match a real row will
  // FK-violate; in that case fall back to a null application_id.
  let appIdForHistory: string | null = opts.targetAppId;
  const { data: appExists } = await admin
    .from('vendor_verification_applications')
    .select('application_id')
    .eq('application_id', opts.targetAppId)
    .maybeSingle();
  if (!appExists) appIdForHistory = null;

  await admin.from('vendor_tier_history').insert({
    vendor_profile_id: opts.vendorProfileId,
    from_state: fromState,
    to_state: 'demoted',
    application_id: appIdForHistory,
    admin_user_id: opts.actor.user_id,
    reason: opts.reason,
    metadata: { source: 'admin_queue_demote' },
  });

  await admin.from('admin_audit_log').insert({
    action: 'vendor_verification_demoted',
    target_table: 'vendor_profiles',
    target_id: opts.vendorProfileId,
    before_json: { verification_state: fromState },
    after_json: { verification_state: 'demoted' },
    reason: opts.reason,
    actor_user_id: opts.actor.user_id,
  });

  // Cross-account signal (Phase B · 2026-06-19): tell the vendor they were
  // demoted + why. Best-effort — never rolls back the demotion.
  await notifyVendorStatusChange({
    vendorProfileId: opts.vendorProfileId,
    decision: 'demoted',
    reason: opts.reason,
  });

  return { ok: true };
}

/**
 * Flip a pending_review row → in_review so the queue UI shows "this admin is
 * actively reviewing". Optional bookkeeping action (the queue still works
 * without it).
 */
export async function setApplicationInReview(formData: FormData) {
  const actor = await requireAdmin();
  const applicationId = readFormString(formData, 'application_id');
  if (!applicationId) throw new Error('Missing application_id.');

  const result = await applyApplicationDecision({
    actor,
    applicationId,
    decision: 'set_in_review',
    reason: null,
  });
  if (!result.ok) {
    redirect(`/admin/verify?error=${encodeURIComponent(result.error)}`);
  }

  revalidatePath('/admin/verify');
  redirect('/admin/verify?in_review=1&status=in_review');
}

/**
 * "Run deep search" — live web due-diligence dossier (owner 2026-07-03).
 *
 * Takes the vendor's website + social link + shop name + location, runs the
 * Claude web_search research pass (lib/vendor-deep-search.ts), and stores the
 * structured result in vendor_web_dossiers (admin-only RLS). Synchronous —
 * the admin waits on the run (typically 1–3 minutes; the verify page sets
 * maxDuration accordingly). A failure is stored on the row and surfaced in
 * the queue instead of throwing.
 */
export async function runVendorDeepSearchAction(formData: FormData) {
  const adminUser = await requireAdmin();
  const applicationId = readFormString(formData, 'application_id');
  const vendorProfileId = readFormString(formData, 'vendor_profile_id');
  if (!vendorProfileId) throw new Error('Missing vendor_profile_id.');

  const admin = createAdminClient();

  const inputs = await resolveDeepSearchInputs(admin, vendorProfileId, applicationId);
  if (!inputs) {
    redirect(`/admin/verify?error=${encodeURIComponent('Supplier not found.')}`);
  }
  if (!inputs.business_name && !inputs.website && !inputs.social_url) {
    redirect(
      `/admin/verify?error=${encodeURIComponent(
        'Nothing to search — this supplier has no name, website, or social link yet.',
      )}`,
    );
  }

  // Ledger row first, so a crashed run is visible as 'running' → re-runnable.
  const { data: inserted, error: insErr } = await admin
    .from('vendor_web_dossiers')
    .insert({
      vendor_profile_id: vendorProfileId,
      application_id: applicationId || null,
      status: 'running',
      requested_by: adminUser.user_id,
      inputs,
      // Planned model — the AI dossier (Haiku) when the key is configured,
      // otherwise the free keyless Lite pass. The completion update below
      // overwrites this with whatever actually ran.
      model: process.env.ANTHROPIC_API_KEY ? DEEP_SEARCH_MODEL : DEEP_SEARCH_LITE_MODEL,
    })
    .select('id')
    .single();
  if (insErr || !inserted) {
    redirect(
      `/admin/verify?error=${encodeURIComponent(insErr ? plainRefusal('AdminVerifyActions (deep search start)', insErr) : 'Could not start deep search.')}`,
    );
  }
  const dossierId = (inserted as { id: number }).id;

  try {
    const { dossier, model } = await runDeepSearchOrLite(inputs);
    await admin
      .from('vendor_web_dossiers')
      .update({ status: 'complete', dossier, model, completed_at: new Date().toISOString() })
      .eq('id', dossierId);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Deep search failed.';
    await admin
      .from('vendor_web_dossiers')
      .update({ status: 'failed', error: message.slice(0, 2000), completed_at: new Date().toISOString() })
      .eq('id', dossierId);
    revalidatePath('/admin/verify');
    // The reason is kept on the dossier row; the screen gets a sentence.
    redirect(`/admin/verify?error=${encodeURIComponent('Deep search failed — the reason is saved with the search. Try again.')}`);
  }

  revalidatePath('/admin/verify');
  await verifyBack({ deep_search: '1' });
}

/**
 * Resolve the deep-search inputs for a vendor: the profile snapshot + the social
 * link from the application's doc uploads. Shared by the run action, the
 * copy-prompt action, and the manual-paste action. Returns null if the vendor
 * profile is gone.
 */
async function resolveDeepSearchInputs(
  admin: ReturnType<typeof createAdminClient>,
  vendorProfileId: string,
  applicationId: string,
): Promise<DeepSearchInputs | null> {
  const { data: vendorRow, error: vendorErr } = await admin
    .from('vendor_profiles')
    .select('business_name, website, location_city, services')
    .eq('vendor_profile_id', vendorProfileId)
    .maybeSingle();
  if (vendorErr) {
    // "Vendor not found." at the call site otherwise reads identically for a
    // refused read and a deleted profile — keep the real reason in the logs.
    logQueryError('app/admin/verify/actions.ts: resolveDeepSearchInputs vendor_profiles', vendorErr, {
      vendor_profile_id: vendorProfileId,
    });
  }
  if (vendorErr || !vendorRow) return null;

  let socialUrl: string | null = null;
  if (applicationId) {
    const { data: appRow } = await admin
      .from('vendor_verification_applications')
      .select('doc_uploads')
      .eq('application_id', applicationId)
      .maybeSingle();
    const uploads = (appRow as { doc_uploads?: Record<string, unknown> } | null)?.doc_uploads;
    const social = uploads?.social_media as { url?: unknown } | undefined;
    if (social && typeof social.url === 'string') socialUrl = social.url;
  }

  return {
    business_name: (vendorRow.business_name as string | null) ?? '',
    website: (vendorRow.website as string | null) ?? null,
    social_url: socialUrl,
    location_city: (vendorRow.location_city as string | null) ?? null,
    claimed_services: ((vendorRow.services as string[] | null) ?? []).filter(Boolean),
  };
}

/**
 * Build the free "run it in your own AI chat" research prompt for a vendor and
 * return it to the client to copy. No API cost — the admin pastes it into
 * Gemini / ChatGPT / Copilot, which does the web research, then pastes the JSON
 * result back via saveManualDossierAction. Returns { ok, prompt } or { ok:false }.
 */
export async function getDeepSearchChatPromptAction(
  vendorProfileId: string,
  applicationId: string,
): Promise<{ ok: true; prompt: string } | { ok: false; error: string }> {
  await requireAdmin();
  if (!vendorProfileId) return { ok: false, error: 'Missing supplier.' };
  const admin = createAdminClient();
  const inputs = await resolveDeepSearchInputs(admin, vendorProfileId, applicationId || '');
  if (!inputs) return { ok: false, error: 'Supplier not found.' };
  if (!inputs.business_name && !inputs.website && !inputs.social_url) {
    return {
      ok: false,
      error: 'Nothing to search — this supplier has no name, website, or social link yet.',
    };
  }
  return { ok: true, prompt: buildDeepSearchChatPrompt(inputs) };
}

/**
 * Build the staff "study this vendor for fit + interview prep" prompt and return
 * it to the client to copy. Same free web-research idea as the dossier prompt,
 * but the output is a readable fit brief + interview questions (no JSON,
 * no paste-back). Vendors are public businesses, so this is proportionate.
 */
export async function getVendorStudyPromptAction(
  vendorProfileId: string,
  applicationId: string,
): Promise<{ ok: true; prompt: string } | { ok: false; error: string }> {
  await requireAdmin();
  if (!vendorProfileId) return { ok: false, error: 'Missing supplier.' };
  const admin = createAdminClient();
  const inputs = await resolveDeepSearchInputs(admin, vendorProfileId, applicationId || '');
  if (!inputs) return { ok: false, error: 'Supplier not found.' };
  if (!inputs.business_name && !inputs.website && !inputs.social_url) {
    return {
      ok: false,
      error: 'Nothing to study — this supplier has no name, website, or social link yet.',
    };
  }
  return { ok: true, prompt: buildVendorStudyPrompt(inputs) };
}

/**
 * Store a dossier the admin got for FREE by pasting the copy-prompt into an AI
 * chat and pasting the chat's JSON answer back. Parses the fenced json block
 * (same parser the API path uses) and saves it as a completed dossier tagged
 * with the manual-chat model. Mirrors the run action's insert.
 */
export async function saveManualDossierAction(formData: FormData) {
  const adminUser = await requireAdmin();
  const applicationId = readFormString(formData, 'application_id');
  const vendorProfileId = readFormString(formData, 'vendor_profile_id');
  const pasted = readFormString(formData, 'pasted_result');
  if (!vendorProfileId) throw new Error('Missing vendor_profile_id.');
  if (!pasted || pasted.trim().length === 0) {
    redirect(`/admin/verify?error=${encodeURIComponent('Paste the AI chat’s result first.')}`);
  }

  const dossier = parseDossierText(pasted);
  if (!dossier) {
    redirect(
      `/admin/verify?error=${encodeURIComponent(
        'Could not read a dossier from that paste — make sure you copied the whole reply, including the ```json { … } ``` block at the end.',
      )}`,
    );
  }

  const admin = createAdminClient();
  const inputs = await resolveDeepSearchInputs(admin, vendorProfileId, applicationId);

  const { error: insErr } = await admin.from('vendor_web_dossiers').insert({
    vendor_profile_id: vendorProfileId,
    application_id: applicationId || null,
    status: 'complete',
    requested_by: adminUser.user_id,
    inputs: inputs ?? {},
    model: DEEP_SEARCH_CHAT_MODEL,
    dossier,
    completed_at: new Date().toISOString(),
  });
  if (insErr) {
    redirect(`/admin/verify?error=${encodeURIComponent(plainRefusal('AdminVerifyActions (redirect)', insErr))}`);
  }

  revalidatePath('/admin/verify');
  await verifyBack({ deep_search: '1' });
}

// ---------------------------------------------------------------------------
// PART D — the reviewer can open the paper
//
// 🔴 UNTIL THIS SHIPPED, NOBODY COULD OPEN A SINGLE DOCUMENT FROM THIS QUEUE.
// The checklist drawer showed a green tick per slot and nothing else; the only
// place in the whole product that opened a verification file was
// /admin/verification-docs, a STORAGE-HYGIENE page listing raw R2 keys with no
// idea which application they belong to. So an automated mismatch report that
// escalates to a human escalated to nowhere: the human it woke up could read
// the finding and not the paper it was about.
//
// 🔑 NOTHING NEW IS INVENTED HERE. `r2SignedGet` + `contentDispositionAttachment`
// are exactly what `viewVerificationDoc` already uses on that page, including
// the 120-second life and the `attachment` disposition — a browser that renders
// a JPEG inline turns "check what this is" into "a government ID is now in the
// tab history".
//
// ⚠ AND THE KEY IS RE-DERIVED FROM THE APPLICATION, NOT TRUSTED FROM THE FORM.
// The hygiene page gates on `is_internal`; THIS queue admits `is_internal ||
// is_team_member || account_type = 'admin'`, a strictly wider room. Handing the
// wider room a reader that opens any key in the government-ID bucket would be a
// silent widening of who can read a stranger's passport. Binding the key to the
// application under review keeps the reach exactly "the documents on the
// application in front of you".
// ---------------------------------------------------------------------------

/**
 * Every R2 key one `doc_uploads` slot carries, in whatever shape it was written
 * (a single `{ r2_key }`, or the portfolio's ARRAY of them).
 *
 * Local to this file on purpose: `lib/verification-checks-server.ts` imports
 * `server-only`, which resolves through Next's bundler alias and NOT through
 * node — importing it here would be fine, but the duplicate is four lines and
 * keeps this action independent of the checks module's build constraints.
 */
function keysInSlotValue(value: unknown): string[] {
  const out: string[] = [];
  const push = (v: unknown) => {
    if (typeof v === 'string' && v.trim()) out.push(v.trim());
  };
  if (value == null) return out;
  if (Array.isArray(value)) {
    for (const item of value) push((item as { r2_key?: unknown })?.r2_key);
    return out;
  }
  if (typeof value === 'object') push((value as { r2_key?: unknown }).r2_key);
  return out;
}

export async function openApplicationDocument(formData: FormData) {
  await requireAdmin();
  // 🏬 A branch request's own paper (owner 8 Dec 2026): the same checks — the file is on THIS branch's papers and
  // filed under ITS shop — then the same short private link. Folded here (no server-action headroom).
  if (readFormString(formData, 'branch_id')) await openBranchPaper(formData);
  const applicationId = readFormString(formData, 'application_id');
  const slotKey = readFormString(formData, 'slot_key');
  const requestedKey = readFormString(formData, 'r2_key');
  if (!applicationId || !slotKey || !requestedKey) {
    redirect('/admin/verify?error=Missing+document+reference');
  }

  const admin = createAdminClient();
  const { data: app, error } = await admin
    .from('vendor_verification_applications')
    .select('application_id, vendor_profile_id, doc_uploads')
    .eq('application_id', applicationId)
    .maybeSingle();
  // ⚠ Supabase RESOLVES with { error } — a refused read arrives as data:null and
  // would otherwise read exactly like "no such application".
  if (error) {
    redirect(`/admin/verify?error=${encodeURIComponent(plainRefusal('AdminVerifyActions (redirect)', error))}`);
  }
  if (!app) {
    redirect('/admin/verify?error=Application+not+found');
  }

  const uploads = (app.doc_uploads ?? {}) as Record<string, unknown>;
  const allowed = keysInSlotValue(uploads[slotKey]);
  if (!allowed.includes(requestedKey)) {
    redirect('/admin/verify?error=That+document+is+not+on+this+application');
  }

  // 🔑 THE BUCKET COMES OUT OF THE STORED REFERENCE, NEVER FROM A CONSTANT.
  // `doc_uploads` holds `r2://bucket/key`, and the vendor-side writer accepts
  // TWO buckets — the private verification one for the four documents, the
  // PUBLIC media one for portfolio samples. Signing a hardcoded bucket with the
  // whole `r2://…` string as the key mints a perfectly valid link to an object
  // that does not exist: the reviewer presses Open, gets nothing, and blames
  // the browser.
  const where = resolveDocumentLocation(
    requestedKey,
    Object.values(R2_BUCKETS),
    R2_BUCKETS.vendorVerification,
  );
  if (where.kind !== 'r2') {
    redirect('/admin/verify?error=That+document+is+not+a+file+we+hold');
  }

  // ⚠ AND THE FILE MUST BE FILED UNDER THIS SHOP.
  // Both vendor-side writers pin an `r2://…` ref to the vendor's own two
  // folders — and both let a BARE value through unvalidated (`!ref.startsWith
  // ('r2://')`), which their own SEC-1 comments call write pollution. So a
  // stored bare key can name ANOTHER shop's folder. The desk's tenancy check
  // reports that as a mismatch; this refuses to hand the file over as well,
  // because an application approved on the strength of somebody else's
  // paperwork is the harm, not the download.
  //
  // 🔑 Refuses only on a PARSED and DIFFERENT owner — never on an unparsed one.
  // A portfolio key is `vendors/<id>/portfolio/…`, a shape this deliberately
  // still places; a path shape we do not recognise at all yields no id, and
  // refusing on "we could not tell" would break every legitimate future layout.
  const keyOwner = /^vendors\/([^/]+)\//.exec(where.key)?.[1] ?? null;
  if (keyOwner !== null && keyOwner !== app.vendor_profile_id) {
    redirect('/admin/verify?error=That+file+is+filed+under+a+different+shop');
  }

  // 📄 "READ IT AGAIN" (owner 2026-11-14) — the twin of Admin › Payments'
  // button. It rides THIS action rather than a new export because the
  // server-action ceiling has no headroom, and because every check above
  // (admin · the file is on this application · filed under this shop) is
  // exactly the check a re-read needs. The reader writes only
  // `doc_uploads[slot].read`; it never approves, refuses or edits the profile.
  // `after()`, as in payments: the new read shows on the next refresh.
  if (readFormString(formData, 'intent') === 'read') {
    after(async () => {
      const { readVerificationPaper } = await import('@/lib/verification-paper-read.server');
      await readVerificationPaper({ admin, applicationId, slotKey });
    });
    revalidatePath('/admin/verify');
    await verifyBack({ reread: '1' });
  }

  const url = await r2SignedGet({
    bucket: where.bucket as (typeof R2_BUCKETS)[keyof typeof R2_BUCKETS],
    key: where.key,
    expiresIn: 120,
    responseContentDisposition: contentDispositionAttachment(
      where.key.split('/').pop() || `${slotKey}`,
    ),
  });
  redirect(url);
}

async function openBranchPaper(formData: FormData): Promise<never> {
  const branchId = readFormString(formData, 'branch_id');
  const slotKey = readFormString(formData, 'slot_key');
  const requestedKey = readFormString(formData, 'r2_key');
  if (!branchId || !slotKey || !requestedKey) redirect('/admin/verify?error=Missing+document+reference');
  const admin = createAdminClient();
  const { data, error } = await admin
    .from('vendor_branch_papers')
    .select('vendor_profile_id, doc_uploads')
    .eq('branch_id', branchId)
    .maybeSingle();
  if (error) redirect(`/admin/verify?error=${encodeURIComponent(plainRefusal('AdminVerifyActions (branch paper)', error))}`);
  if (!data) redirect('/admin/verify?error=That+branch+has+no+papers');
  const uploads = ((data as { doc_uploads?: unknown }).doc_uploads ?? {}) as Record<string, unknown>;
  if (!keysInSlotValue(uploads[slotKey]).includes(requestedKey)) {
    redirect('/admin/verify?error=That+document+is+not+on+this+branch');
  }
  const where = resolveDocumentLocation(requestedKey, Object.values(R2_BUCKETS), R2_BUCKETS.vendorVerification);
  if (where.kind !== 'r2') redirect('/admin/verify?error=That+document+is+not+a+file+we+hold');
  const keyOwner = /^vendors\/([^/]+)\//.exec(where.key)?.[1] ?? null;
  if (keyOwner !== null && keyOwner !== (data as { vendor_profile_id: string }).vendor_profile_id) {
    redirect('/admin/verify?error=That+file+is+filed+under+a+different+shop');
  }
  const url = await r2SignedGet({
    bucket: where.bucket as (typeof R2_BUCKETS)[keyof typeof R2_BUCKETS],
    key: where.key,
    expiresIn: 120,
    responseContentDisposition: contentDispositionAttachment(where.key.split('/').pop() || `${slotKey}`),
  });
  redirect(url);
}
