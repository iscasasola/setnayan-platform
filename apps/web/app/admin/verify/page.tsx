import Link from 'next/link';
import { CopyButton } from '@/app/_components/copy-button';
import Image from 'next/image';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import {
  countOtherClusterAccounts,
  type ClusterRow,
} from '@/lib/identity-cluster-linkage';
import { displayServiceLabel } from '@/lib/vendors';
import {
  phoneLookupVariants,
  shopsSharingPhone,
  type OtherShop,
  type PhoneShop,
} from '@/lib/shared-contact-phone';
import { SharedPhoneNote } from './_components/shared-phone-note';
import { BranchRequests } from './_components/branch-requests';
import { FormFlash } from '@/app/_components/forms/form-flash';
import {
  VENDOR_PUBLIC_VISIBILITY_LABEL,
  parseVisibility,
  type VendorPublicVisibility,
} from '@/lib/vendor-visibility';
import {
  APPLICATION_TYPE_NAME,
  DOC_SLOTS,
  REQUIRED_DOC_SLOT_KEYS,
  SOCIAL_PLATFORM_LABEL,
  computeSlaTone,
  countCompleteSlots,
  feeLabelForCentavos,
  formatSlaCountdown,
  isSlotComplete,
  parseApplicationStatus,
  parseClientReferences,
  parsePortfolioRefs,
  parseSocialLinks,
  parseVerificationState,
  resolveApplicationFeeCentavos,
  type ApplicationStatus,
  type DocUpload,
  type DocUploadMap,
  type SlaTone,
  type VerificationState,
} from '@/lib/vendor-verification';
import { VerificationStateBadge } from '@/app/_components/verification/verification-status-card';
import { SubmitButton } from '@/app/_components/submit-button';
import { PillLink, PillTrack } from '@/app/_components/pill-track';
import { ConfirmForm } from '@/app/_components/confirm-form';
import { BadgeCheck } from 'lucide-react';
import {
  approveApplication,
  approveVendor,
  archiveVendor,
  demoteVendor,
  rejectApplication,
  setVendorPause,
  openApplicationDocument,
  runVendorDeepSearchAction,
  setApplicationInReview,
  verifyVendorExperience,
} from './actions';
import { FINDABLE_INPUT_COLUMNS, findLockState } from '@/lib/findable-shop';
import { isShopPaused } from '@/lib/shop-status';
import { FindLine } from './_components/find-line';
import { vendorExperienceEnabled } from '@/lib/vendor-experience';
import {
  adTransparencyLinks,
  DEEP_SEARCH_LITE_MODEL,
  type DossierRow,
  type VendorDossier,
} from '@/lib/vendor-deep-search';
import { DeepSearchChat } from './_components/deep-search-chat';
import { FreeBookingMatchNote } from './_components/free-booking-match-note';
import {
  buildFreeBookingMatches,
  type BusinessMatchRow,
  type FreeBookingMatch,
} from '@/lib/business-free-booking-match';
import { displayUrlForStoredAsset } from '@/lib/uploads';
import {
  buildVerificationChecks,
  buildVerificationChecksForVendors,
  readPayoutNameFacts,
  readRegistrationClaimFailures,
  type VerificationChecksReport,
} from '@/lib/verification-checks-server';
import {
  grantWarning,
  sortForReview,
  summaryLine,
  type CheckResult,
} from '@/lib/verification-checks';
import { bypassState, founderVouchExpiry } from '@/lib/verification-bypass';
import { ULTRA_SETS } from '@/lib/verification-plan-reward';
import {
  BADGE_REMINDER_DAYS,
  badgeDeadline,
  deadlineLabel,
  manilaDaysUntil,
  defaultPermitValidUntil,
  manilaDateKey,
} from '@/lib/verified-badge';
import { LAST_YEARS_PERMIT, lastYearsPermitTaken } from '@/lib/papers-due';
import { permitFiled } from '@/lib/paper-intake.server';
import {
  grantVerificationBypass,
  revokeVerificationBypass,
} from '@/app/admin/vendors/verification-bypass-actions';

import { requireAdmin } from '@/lib/admin/require-admin';
import { PageMasthead } from '@/app/_components/page-masthead';
import { formatCount } from '@/lib/format-number';
import { formatLongDate } from '@/lib/format-date';
import { AUTO_CHECK_AUDIT_ACTION, formatManilaDateTime } from '@/lib/auto-verify-audit';
import { VERIFICATION_PAIRS, parsePaperRead } from '@/lib/verification-pairs';
import {
  classifyPaperQr,
  isReadableSlotKey,
  slotR2Key,
  type QrVerdict,
} from '@/lib/verification-paper-read';
import { deadlineAfterHold } from '@/lib/papers-hold';
import { readHeldShops } from '@/lib/papers-hold.server';
import { manilaStampLabel } from '@/lib/admin/manila-stamp';
import { NOT_READ_AUTOMATICALLY, paperNotRead } from '@/lib/paper-intake-shared';
import { KeptForm } from '@/app/admin/_components/kept-form';
export const metadata = { title: 'Verification queue · Admin' };

/**
 * 🪤 `logo_url` DOES NOT ALWAYS HOLD A URL. A logo uploaded through the shop
 * editor is stored as an `r2://bucket/key` reference; a browser cannot fetch
 * that, so <Image> renders a broken-image glyph while throwing nothing and
 * logging nothing. This is the queue the team approves shops from — a card with
 * no logo is a shop that is harder to recognise at a glance.
 *
 * Swallows presign failures on purpose: <Avatar> already falls back to the
 * vendor's initials, and taking the whole verification queue down because one
 * R2 signature could not be minted would be a worse outcome than no picture.
 */
async function resolveDisplayUrl(value: string | null | undefined): Promise<string | null> {
  try {
    return await displayUrlForStoredAsset(value);
  } catch {
    return null;
  }
}

// Deep search runs a live web research pass inside a server action — give the
// route enough wall-clock for it (typically 1–3 minutes).
export const maxDuration = 300;

type Props = {
  searchParams: Promise<{
    surface?: string; // 'applications' (default) | 'visibility'
    status?: string;
    /** 🔦 ONE shop's application — the per-shop Verify address Focus opens (`?shop=<vendor_profile_id>`). */
    shop?: string;
    approved?: string;
    rejected?: string;
    archived?: string;
    paused?: string;
    unpaused?: string;
    app_approved?: string;
    app_rejected?: string;
    branch_accepted?: string;
    branch_sent_back?: string;
    demoted?: string;
    in_review?: string;
    deep_search?: string;
    reread?: string;
    error?: string;
  }>;
};

type VendorVisibilityRow = {
  vendor_profile_id: string;
  public_id: string;
  business_name: string;
  business_slug: string | null;
  tagline: string | null;
  logo_url: string | null;
  services: string[];
  location_city: string | null;
  hq_address: string | null;
  contact_email: string | null;
  public_visibility: VendorPublicVisibility;
  created_at: string;
  /** Read for the badge-deadline line only (owner 2026-09-11 · Q4 + Q5). */
  verification_state?: string | null;
  next_renewal_due_at?: string | null;
  /** 🔎 The find lock (DECISION_LOG 2026-11-07) — read for the Find line + the lift. */
  find_locked_at?: string | null;
  find_lock_reason?: string | null;
  find_lock_lifted_at?: string | null;
  fraud_suspended_at?: string | null;
  fraud_banned_at?: string | null;
  fraud_tombstoned?: boolean | null;
  /** False once the shop's papers lapsed (migration 20271348041863). */
  papers_current?: boolean | null;
  /** ⏸ Set while the shop is paused (migration 20271350091032) — read by `isShopFindable` via FINDABLE_INPUT_COLUMNS. */
  paused_at?: string | null;
};

type ApplicationRow = {
  application_id: string;
  public_id: string;
  vendor_profile_id: string;
  application_type: 'initial' | 'annual_renewal' | 'post_demotion';
  fee_php_centavos: number;
  status: ApplicationStatus;
  doc_uploads: DocUploadMap;
  docs_complete: boolean;
  submitted_at: string | null;
  sla_due_at: string | null;
  decision: 'approved' | 'rejected' | null;
  decision_reason: string | null;
  decided_at: string | null;
  admin_user_id: string | null;
  created_at: string;
  vendor: {
    vendor_profile_id: string;
    business_name: string;
    business_slug: string | null;
    contact_email: string | null;
    contact_phone: string | null;
    location_city: string | null;
  hq_address: string | null;
    verification_state: VerificationState;
    /** The day the approval it has runs to. Absent on the rows that send nothing back. */
    renewalDueAt?: string | null;
    /** Its papers came in time and wait on us: the badge stays meanwhile, and `renewalDueAt` is its TRUE day. */
    renewalHeld?: boolean;
    demotion_count: number;
    inBusinessSinceYear: number | null;
    experienceVerifiedAt: string | null;
    /** Government registration number the vendor submitted (raw). */
    registrationNumberRaw: string | null;
    /** TRUE when that number DUPLICATED another shop's registered identity —
     *  the anti-farm flag (migration 20270925937630). */
    registrationNumberNeedsReview: boolean;
    /** How many OTHER accounts share this vendor owner's identity cluster
     *  (device/address/payment linkage, `identity_clusters` matview). Surfaced
     *  only alongside the duplicate-reg flag so a farmer using a fresh permit but
     *  the same fingerprint is still catchable. null when there is no linkage /
     *  no matview row. DORMANT (always null) until device-fingerprint capture is
     *  enabled — the matview is empty without it. */
    identityClusterOtherAccounts: number | null;
    /** OTHER owners' shops carrying this shop's contact number (owner 2026-11-06,
     *  "A CONTACT NUMBER ON TWO ACCOUNTS" — lenient, flagged here, never refused).
     *  [] = checked, no match · null = could not be checked (the card says so). */
    sharedPhoneShops: OtherShop[] | null;
  };
};

/**
 * Admin Verification Queue.
 *
 * Two surfaces, switched by ?surface= (default 'applications'):
 *   • applications — Vendor Verification flow queue (locked 2026-05-16).
 *     Tabs: pending / in_review / approved / rejected / demoted / all.
 *     Per-row actions: Set in review · Approve · Reject (reason) · Demote.
 *     SLA badge turns amber at 3 BD, red at 5 BD per 0006 § "Setnayan SLA".
 *
 *   • visibility — Vendor marketplace listing visibility queue from PR #56.
 *     Tabs: hidden / verified / archived / all. (`coming_soon` retired
 *     2026-07-27 — reachable only via `all`, for historical rows.)
 *     Per-row actions: Approve → Verified · Reject → Hidden · Archive.
 *
 * Per 0023 § 3.2 + 0006 § Vendor Verification flow + decision log 2026-05-16.
 */
export default async function AdminVerifyPage({ searchParams }: Props) {
  await requireAdmin();
  const search = await searchParams;
  const surface = search.surface === 'visibility' ? 'visibility' : 'applications';

  return (
    <div className="mx-auto w-full max-w-6xl xl:max-w-7xl 2xl:max-w-screen-2xl px-4 py-8 sm:px-6 lg:px-8">
      {/*
       * Atelier-Glass chrome — eyebrow uses .sn-eye, heading uses .sn-h1 (Hanken
       * Grotesk). Matches admin overview + couple/vendor dashboard treatment.
       * Logic + queue table preserved.
       */}
      <PageMasthead
        title="Verification queue"
      />

      <FlashBanner search={search} />

      <SurfaceTabs current={surface} />

      {surface === 'applications' ? <BranchRequests /> : null}

      {surface === 'applications' ? (
        <ApplicationsSurface statusParam={search.status} error={search.error} shopParam={search.shop} />
      ) : (
        <VisibilitySurface statusParam={search.status} error={search.error} />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Surface tabs (top-level)
// ---------------------------------------------------------------------------

function SurfaceTabs({ current }: { current: 'applications' | 'visibility' }) {
  const tabs: Array<{ key: 'applications' | 'visibility'; label: string }> = [
    { key: 'applications', label: 'Applications' },
    { key: 'visibility', label: 'Listing visibility' },
  ];
  return (
    <PillTrack as="nav" className="mb-4" aria-label="Verification surfaces">
      {tabs.map((t) => {
        const active = current === t.key;
        return (
          <PillLink key={t.key} on={active} href={`/admin/verify?surface=${t.key}`} aria-pressed={active} className="px-3">
            {t.label}
          </PillLink>
        );
      })}
    </PillTrack>
  );
}

function FlashBanner({
  search,
}: {
  search: Awaited<Props['searchParams']>;
}) {
  if (search.error) {
    return <FormFlash tone="error">{decodeURIComponent(search.error)}</FormFlash>;
  }
  if (search.app_approved === '1') {
    return (
      <p className="mb-4 rounded-md border border-success-200 bg-success-50 px-4 py-3 text-sm text-success-800">
        Application approved — supplier is now verified.
      </p>
    );
  }
  if (search.app_rejected === '1') {
    return (
      <p className="mb-4 rounded-md border border-ink/15 bg-ink/5 px-4 py-3 text-sm text-ink/75">
        Application rejected — supplier was notified with the decision reason.
      </p>
    );
  }
  if (search.branch_accepted === '1') {
    return <FormFlash tone="success">Branch accepted — it is live, and the supplier was told.</FormFlash>;
  }
  if (search.branch_sent_back === '1') {
    return <FormFlash tone="success">Branch sent back — the supplier was told what to fix.</FormFlash>;
  }
  if (search.demoted === '1') {
    return (
      <p className="mb-4 rounded-md border border-warn-300 bg-warn-50 px-4 py-3 text-sm text-warn-900">
        Supplier demoted — verified-tier perks revoked + 3-stage payout
        reinstated for any legacy bookings still routing through Setnayan.
      </p>
    );
  }
  if (search.in_review === '1') {
    return (
      <p className="mb-4 rounded-md border border-ink/15 bg-ink/5 px-4 py-3 text-sm text-ink/75">
        Application marked as in review.
      </p>
    );
  }
  if (search.reread === '1') {
    return (
      <p className="mb-4 rounded-md border border-ink/15 bg-ink/5 px-4 py-3 text-sm text-ink/75">
        Reading the paper again — the new reading shows when you refresh. It is evidence only; you still decide.
      </p>
    );
  }
  if (search.deep_search === '1') {
    return (
      <p className="mb-4 rounded-md border border-success-200 bg-success-50 px-4 py-3 text-sm text-success-800">
        Deep search complete — the dossier is on the application card.
      </p>
    );
  }
  if (search.approved === '1') {
    return (
      <p className="mb-4 rounded-md border border-success-200 bg-success-50 px-4 py-3 text-sm text-success-800">
        Supplier approved — they&rsquo;re now publicly bookable.
      </p>
    );
  }
  if (search.rejected === '1') {
    return (
      <p className="mb-4 rounded-md border border-ink/15 bg-ink/5 px-4 py-3 text-sm text-ink/75">
        Supplier visibility rejected — they stay in their current state.
      </p>
    );
  }
  if (search.paused === '1') {
    return (
      <p className="mb-4 rounded-md border border-ink/15 bg-ink/5 px-4 py-3 text-sm text-ink/75">
        Shop paused — it takes no new bookings or clients, and its QR says it is paused. Existing bookings carry on.
      </p>
    );
  }
  if (search.unpaused === '1') {
    return (
      <p className="mb-4 rounded-md border border-success-200 bg-success-50 px-4 py-3 text-sm text-success-800">
        Shop unpaused — it takes new bookings again.
      </p>
    );
  }
  if (search.archived === '1') {
    return (
      <p className="mb-4 rounded-md border border-ink/15 bg-ink/5 px-4 py-3 text-sm text-ink/75">
        Supplier archived — they no longer appear in browse.
      </p>
    );
  }
  return null;
}

// ---------------------------------------------------------------------------
// PART A — Applications surface
// ---------------------------------------------------------------------------

async function ApplicationsSurface({
  statusParam,
  error,
  shopParam,
}: {
  statusParam?: string;
  error?: string;
  shopParam?: string;
}) {
  const tabFilter = parseApplicationsTab(statusParam);
  const admin = createAdminClient();
  /*
    🔦 THE PER-SHOP VERIFY ADDRESS (Focus at Spotlight level, owner approved 18 Nov 2026): a supplier found in Focus
    with papers waiting opens HERE, on its own application, instead of the whole queue. Only a uuid is read —
    anything else is ignored and the whole queue shows.
  */
  const shopId = typeof shopParam === 'string' && /^[0-9a-f-]{36}$/i.test(shopParam) ? shopParam.toLowerCase() : null;

  // Read applications joined with their vendor row. We don't use a foreign-key
  // joined select via Supabase JS because the relationship hasn't been declared
  // in the schema cache here — two round trips is fine for queue volumes.
  const { data: appData, error: appErr } = await admin
    .from('vendor_verification_applications')
    .select(
      'application_id,public_id,vendor_profile_id,application_type,fee_php_centavos,status,doc_uploads,docs_complete,submitted_at,sla_due_at,decision,decision_reason,decided_at,admin_user_id,created_at',
    )
    .in('status', tabFilter.statuses)
    .match(shopId ? { vendor_profile_id: shopId } : {})
    .order('submitted_at', { ascending: true, nullsFirst: false })
    .limit(200);

  if (appErr) {
    logQueryError('AdminVerifyPage (vendor_verification_applications)', appErr);
  }

  const apps = (appData ?? []) as Omit<ApplicationRow, 'vendor'>[];
  const vendorIds = Array.from(new Set(apps.map((a) => a.vendor_profile_id)));

  // Latest deep-search dossier per vendor (soft probe — degrades to empty on a
  // pre-migration DB). Rows arrive newest-first; first one per vendor wins.
  const dossierMap: Record<string, DossierRow> = {};
  if (vendorIds.length > 0) {
    const { data: dossierRows } = await admin
      .from('vendor_web_dossiers')
      .select(
        'id, vendor_profile_id, application_id, status, inputs, dossier, error, model, created_at, completed_at',
      )
      .in('vendor_profile_id', vendorIds)
      .order('created_at', { ascending: false })
      .limit(200)
      .then((r) => (r.error ? { data: null } : r));
    for (const row of (dossierRows ?? []) as DossierRow[]) {
      if (!dossierMap[row.vendor_profile_id]) dossierMap[row.vendor_profile_id] = row;
    }
  }

  // Declared experience (flag + schema gated; soft-probe degrades on 42703 so a
  // pre-migration DB never breaks the queue). Keyed by vendor_profile_id.
  const expMap: Record<string, { year: number | null; verifiedAt: string | null }> = {};
  if (vendorExperienceEnabled() && vendorIds.length > 0) {
    const { data: expRows } = await admin
      .from('vendor_profiles')
      .select('vendor_profile_id, in_business_since_year, experience_verified_at')
      .in('vendor_profile_id', vendorIds)
      .then((r) => (r.error ? { data: null } : r));
    for (const v of (expRows ?? []) as Array<{ vendor_profile_id: string; in_business_since_year?: number | null; experience_verified_at?: string | null }>) {
      expMap[v.vendor_profile_id] = {
        year: v.in_business_since_year ?? null,
        verifiedAt: v.experience_verified_at ?? null,
      };
    }
  }

  // Government registration number + anti-farm collision flag (migration
  // 20270925937630). Separate soft-probe (NOT folded into the vendor select
  // below) so a pre-migration DB degrades to defaults instead of erroring the
  // whole vendor read. Keyed by vendor_profile_id.
  const regMap: Record<string, { raw: string | null; needsReview: boolean }> = {};
  if (vendorIds.length > 0) {
    const { data: regRows } = await admin
      .from('vendor_profiles')
      .select('vendor_profile_id, registration_number_raw, registration_number_needs_review')
      .in('vendor_profile_id', vendorIds)
      .then((r) => (r.error ? { data: null } : r));
    for (const v of (regRows ?? []) as Array<{
      vendor_profile_id: string;
      registration_number_raw?: string | null;
      registration_number_needs_review?: boolean | null;
    }>) {
      regMap[v.vendor_profile_id] = {
        raw: v.registration_number_raw ?? null,
        needsReview: Boolean(v.registration_number_needs_review),
      };
    }
  }

  // Identity-cluster linkage for vendors already soft-flagged on a duplicate reg
  // number. READ-ONLY of the existing `identity_clusters` matview — we never
  // CAPTURE a fingerprint here (that stays DPO-gated behind
  // NEXT_PUBLIC_DEVICE_FINGERPRINT_ENABLED). Goal: a farmer who typed a fresh
  // permit but signed up on the same device/account footprint still surfaces.
  // DORMANT until capture is enabled — the matview is empty without it, so every
  // probe below returns nothing and the value stays null. Keyed by
  // vendor_profile_id → count of OTHER accounts in the owner's cluster.
  const clusterLinkMap: Record<string, number> = {};
  const flaggedVendorIds = vendorIds.filter((id) => regMap[id]?.needsReview);
  if (flaggedVendorIds.length > 0) {
    // vendor_profile_id → owner user_id (soft-probe; degrade to none on error).
    const { data: ownerRows } = await admin
      .from('vendor_profiles')
      .select('vendor_profile_id, user_id')
      .in('vendor_profile_id', flaggedVendorIds)
      .then((r) => (r.error ? { data: null } : r));
    const ownerByVendor = new Map<string, string>();
    for (const row of (ownerRows ?? []) as Array<{ vendor_profile_id: string; user_id: string | null }>) {
      if (row.user_id) ownerByVendor.set(row.vendor_profile_id, row.user_id);
    }
    const ownerUserIds = Array.from(new Set(ownerByVendor.values()));
    if (ownerUserIds.length > 0) {
      // Each flagged owner's own cluster row (matview may be absent/empty pre-capture).
      const { data: ownRows } = await admin
        .from('identity_clusters')
        .select('user_id, cluster_id')
        .in('user_id', ownerUserIds)
        .then((r) => (r.error ? { data: null } : r));
      const flaggedOwnRows = ((ownRows ?? []) as ClusterRow[]).map((r) => ({
        user_id: String(r.user_id),
        cluster_id: String(r.cluster_id),
      }));
      const clusterIds = Array.from(new Set(flaggedOwnRows.map((r) => r.cluster_id)));
      let memberRows: ClusterRow[] = [];
      if (clusterIds.length > 0) {
        // Full membership of those clusters (to size each one).
        const { data: sizeRows } = await admin
          .from('identity_clusters')
          .select('user_id, cluster_id')
          .in('cluster_id', clusterIds)
          .then((r) => (r.error ? { data: null } : r));
        memberRows = ((sizeRows ?? []) as ClusterRow[]).map((r) => ({
          user_id: String(r.user_id),
          cluster_id: String(r.cluster_id),
        }));
      }
      const othersByUser = countOtherClusterAccounts(flaggedOwnRows, memberRows);
      for (const [vendorProfileId, userId] of ownerByVendor) {
        const others = othersByUser[userId];
        if (others && others > 0) clusterLinkMap[vendorProfileId] = others;
      }
    }
  }

  // Every shop on screen, with its owner — the input to the shared-number check below.
  const phoneReviewed: PhoneShop[] = [];
  let vendorMap: Record<string, ApplicationRow['vendor']> = {};
  // A refused shop-details read leaves every card with a blank name and blank
  // contacts — and the automatic checks below would then "find" mismatches on a
  // legitimate shop. So on a refusal the checks are skipped and the screen says so.
  let vendorReadFailed = false;
  if (vendorIds.length > 0) {
    const { data: vendorData, error: vendorErr } = await admin
      .from('vendor_profiles')
      .select(
        'vendor_profile_id,user_id,business_name,business_slug,contact_email,contact_phone,location_city,hq_address,verification_state,demotion_count,next_renewal_due_at',
      )
      .in('vendor_profile_id', vendorIds);
    if (vendorErr) {
      logQueryError('AdminVerifyPage (vendor_profiles)', vendorErr);
      vendorReadFailed = true;
    }
    const heldShops = await readHeldShops(vendorIds);
    vendorMap = Object.fromEntries(
      (vendorData ?? []).map((v) => [
        v.vendor_profile_id,
        {
          vendor_profile_id: v.vendor_profile_id,
          business_name: v.business_name ?? '',
          business_slug: v.business_slug ?? null,
          contact_email: v.contact_email ?? null,
          contact_phone: v.contact_phone ?? null,
          location_city: v.location_city ?? null,
          hq_address: v.hq_address ?? null,
          verification_state: parseVerificationState(v.verification_state),
          // Not read whether it is held → the day may be a moved one: no day is said.
          renewalDueAt: heldShops === null ? null : heldShops.get(v.vendor_profile_id)?.trueDueAt ?? (v.next_renewal_due_at as string | null) ?? null,
          renewalHeld: heldShops?.has(v.vendor_profile_id) ?? false,
          demotion_count: (v.demotion_count as number | null) ?? 0,
          inBusinessSinceYear: expMap[v.vendor_profile_id]?.year ?? null,
          experienceVerifiedAt: expMap[v.vendor_profile_id]?.verifiedAt ?? null,
          registrationNumberRaw: regMap[v.vendor_profile_id]?.raw ?? null,
          registrationNumberNeedsReview: regMap[v.vendor_profile_id]?.needsReview ?? false,
          identityClusterOtherAccounts: clusterLinkMap[v.vendor_profile_id] ?? null,
          sharedPhoneShops: null,
        },
      ]),
    );
    for (const v of vendorData ?? []) phoneReviewed.push(v as PhoneShop);
  }

  // Optional: a "demoted" tab also surfaces vendor rows that aren't tied to a
  // pending application — vendors who got auto-demoted via the dispute cron.
  let demotedFallback: ApplicationRow['vendor'][] = [];
  let demotedReadFailed = false;
  if (statusParam === 'demoted') {
    const { data: demotedVendors, error: demotedErr } = await admin
      .from('vendor_profiles')
      .select(
        'vendor_profile_id,user_id,business_name,business_slug,contact_email,contact_phone,location_city,hq_address,verification_state,demotion_count',
      )
      .eq('verification_state', 'demoted')
      .order('last_demoted_at', { ascending: false })
      .limit(100);
    if (demotedErr) {
      demotedReadFailed = true;
      logQueryError('AdminVerifyPage (vendor_profiles demoted)', demotedErr);
    }
    demotedFallback = (demotedVendors ?? []).map((v) => ({
      vendor_profile_id: v.vendor_profile_id,
      business_name: v.business_name ?? '',
      business_slug: v.business_slug ?? null,
      contact_email: v.contact_email ?? null,
      contact_phone: v.contact_phone ?? null,
      location_city: v.location_city ?? null,
      hq_address: v.hq_address ?? null,
      verification_state: parseVerificationState(v.verification_state),
      demotion_count: (v.demotion_count as number | null) ?? 0,
      inBusinessSinceYear: null,
      experienceVerifiedAt: null,
      registrationNumberRaw: regMap[v.vendor_profile_id]?.raw ?? null,
      registrationNumberNeedsReview: regMap[v.vendor_profile_id]?.needsReview ?? false,
      identityClusterOtherAccounts: clusterLinkMap[v.vendor_profile_id] ?? null,
      sharedPhoneShops: null,
    }));
    for (const v of demotedVendors ?? []) phoneReviewed.push(v as PhoneShop);
  }

  // ── THE SAME NUMBER ON ANOTHER OWNER'S SHOP (owner 2026-11-06) ──────────
  // DECISION_LOG "A CONTACT NUMBER ON TWO ACCOUNTS — LENIENT NOW, FLAGGED TO
  // ADMIN": sign-up never refuses a number already on another shop (no SMS in
  // V1, so nobody can prove a number; a block would let a squatter lock the real
  // owner out). The reviewer is told instead, and the papers decide. One owner's
  // own shops may share a number — `shopsSharingPhone` drops those.
  // READ-ONLY, and an exact `in (…)` on the column (every stored spelling of
  // each number on screen), never a scan of every shop.
  // 🔑 A REFUSED READ IS NOT "NO MATCH": the card says it could not check.
  const variants = Array.from(new Set(phoneReviewed.flatMap((r) => phoneLookupVariants(r.contact_phone))));
  let sharedPhoneMap: Record<string, OtherShop[]> | null = {};
  if (variants.length > 0) {
    const { data: phoneRows, error: phoneErr } = await admin
      .from('vendor_profiles')
      .select('vendor_profile_id,user_id,business_name,business_slug,contact_phone')
      .in('contact_phone', variants)
      .limit(1000);
    if (phoneErr) {
      logQueryError('AdminVerifyPage (shared contact phone)', phoneErr);
      sharedPhoneMap = null;
    } else {
      sharedPhoneMap = shopsSharingPhone(phoneReviewed, (phoneRows ?? []) as PhoneShop[]);
    }
  }
  for (const v of [...Object.values(vendorMap), ...demotedFallback]) {
    v.sharedPhoneShops = sharedPhoneMap === null ? null : (sharedPhoneMap[v.vendor_profile_id] ?? []);
  }

  const fullRows: ApplicationRow[] = apps.map((a) => ({
    ...a,
    application_type: a.application_type as ApplicationRow['application_type'],
    status: parseApplicationStatus(a.status),
    doc_uploads: (a.doc_uploads ?? {}) as DocUploadMap,
    vendor: vendorMap[a.vendor_profile_id] ?? {
      vendor_profile_id: a.vendor_profile_id,
      business_name: '',
      business_slug: null,
      contact_email: null,
      contact_phone: null,
      location_city: null,
      hq_address: null,
      verification_state: 'unverified',
      demotion_count: 0,
      inBusinessSinceYear: null,
      experienceVerifiedAt: null,
      registrationNumberRaw: null,
      registrationNumberNeedsReview: false,
      identityClusterOtherAccounts: null,
      sharedPhoneShops: null,
    },
  }));

  // ── THE DESK'S CHECKS, ONE REPORT PER APPLICATION ────────────────────────
  // Owner 2026-09-09: *"we need to be informed which on the verification needs
  // manual checking. the rest will be automatic … we want an automation to also
  // tell us if there are mismatches."* THE UNIT IS THE CHECK — four clean and
  // one mismatch is four-fifths done, and the reviewer opens only the fifth.
  //
  // Run here rather than inside the card so the fan-out is visible and bounded:
  // this is one storage HEAD per filed document, and the queue reads up to 200
  // applications. `buildVerificationChecks` never throws — a shop with
  // malformed JSONB comes back as manual marks, not as a 500 on the whole queue.
  const checksMap: Record<string, VerificationChecksReport> = {};
  // SUP-27: the payout-name facts for every shop on screen, in one batch.
  const payoutNames = await readPayoutNameFacts(fullRows.map((r) => r.vendor_profile_id));
  // 🔢 A Submit whose paper's number could not be saved shows "Claim failed" on the check, never only in a log.
  const claimFailures = await readRegistrationClaimFailures(fullRows.map((r) => r.vendor_profile_id));
  const checkReports = vendorReadFailed ? [] : await Promise.all(
    fullRows.map(async (r) => ({
      id: r.application_id,
      report: await buildVerificationChecks({
        vendorProfileId: r.vendor_profile_id,
        businessName: r.vendor.business_name,
        docUploads: r.doc_uploads,
        contactEmail: r.vendor.contact_email,
        contactPhone: r.vendor.contact_phone,
        hqAddress: r.vendor.hq_address,
        registrationNumberRaw: r.vendor.registrationNumberRaw,
        registrationNumberNeedsReview: r.vendor.registrationNumberNeedsReview,
        registrationClaimFailure: claimFailures[r.vendor_profile_id] ?? null,
        inBusinessSinceYear: r.vendor.inBusinessSinceYear,
        experienceVerifiedAt: r.vendor.experienceVerifiedAt,
        payoutNames: payoutNames[r.vendor_profile_id],
      }),
    })),
  );
  for (const { id, report } of checkReports) checksMap[id] = report;

  // ── CLEAN PAPERS VERIFY THE SHOP ON SUBMIT — what the machine decided ────
  // One JSON row per submission (`lib/auto-verify.server.ts`); the latest per
  // application. A refused read is said on the card, never shown as "no check".
  const autoMap: Record<string, AutoCheckRow> = {};
  let autoReadFailed = false;
  if (fullRows.length > 0) {
    const { data: autoRows, error: autoErr } = await admin
      .from('admin_audit_log')
      .select('target_id,created_at,metadata')
      .eq('action', AUTO_CHECK_AUDIT_ACTION)
      .in('target_id', fullRows.map((r) => r.application_id))
      .order('created_at', { ascending: false })
      .limit(1000);
    if (autoErr) {
      autoReadFailed = true;
      logQueryError('AdminVerifyPage (admin_audit_log auto checks)', autoErr);
    }
    for (const row of (autoRows ?? []) as Array<{ target_id: string; created_at: string; metadata: unknown }>) {
      if (autoMap[row.target_id]) continue;
      const parsed = parseAutoCheckRow(row.metadata, row.created_at);
      if (parsed) autoMap[row.target_id] = parsed;
    }
  }
  const shownRows = tabFilter.autoOnly ? fullRows.filter((r) => autoMap[r.application_id]?.decision === 'verify') : fullRows;

  // ── ONE FREE FIRST BOOKING PER BUSINESS (owner 2026-11-06) ──────────────
  // DECISION_LOG "…THE NEW-ACCOUNT LOOPHOLE IS CLOSED AT THE VERIFICATION
  // DESK": the registration number, phone and payout account are matched
  // against other shops, and the match shows here with links (read-only). The
  // match is `booking_fee_business_matches` — the SAME function the charge
  // asks, so the desk and the bill agree on who is one business.
  // 🔑 A REFUSED READ IS NOT "NO MATCH": the card says it could not check.
  const freeBookingMatchMap = await readFreeBookingMatches(admin, fullRows.map((r) => r.vendor_profile_id));

  // Post-demotion re-verification fee, resolved from service_catalog (retired
  // inactive by the 20260702 migration → ₱0 / "Free"). Never hardcoded so the
  // demoted-vendor card can't advertise a fee that no longer exists.
  const postDemotionFeeCentavos = await resolveApplicationFeeCentavos(
    admin,
    'post_demotion',
  );

  const listUnread = demotedReadFailed || (autoReadFailed && statusParam === 'auto');
  return (
    <>
      <ApplicationsTabs current={statusParam ?? 'pending_review'} />

      {shopId ? (
        <p className="mb-3 text-sm text-ink/75" data-verify-one-shop="">
          Showing one shop&apos;s application.{' '}
          <Link href={`/admin/verify?status=${encodeURIComponent(statusParam ?? 'pending_review')}`} className="underline underline-offset-2">
            Show the whole queue
          </Link>
        </p>
      ) : null}

      {appErr ? (
        <FormFlash tone="error">
          Verification applications couldn&apos;t load right now. We&apos;ve logged the issue — refresh in a moment.
        </FormFlash>
      ) : null}

      {vendorReadFailed ? (
        <FormFlash tone="error">
          Supplier shop details couldn&apos;t load, so names show as blank and the automatic checks were skipped &mdash; a blank is not a mismatch. Refresh to try again.
        </FormFlash>
      ) : null}

      {error ? null : null}

      {autoReadFailed ? (
        <FormFlash tone="error">
          The automatic checks couldn&apos;t load, so this list can&apos;t say which shops were verified automatically. Refresh to try again.
        </FormFlash>
      ) : null}

      {/* A8·E-10: a failed read (the automatic checks on the Auto tab, or the demoted list) shows only its "couldn't
          load" line — never the empty hint under it (`listUnread`). */}
      {demotedReadFailed ? (
        <FormFlash tone="error">
          The demoted suppliers couldn&apos;t load. Refresh to try again.
        </FormFlash>
      ) : null}

      {appErr ? null : shownRows.length === 0 && demotedFallback.length === 0 ? (
        listUnread ? null : (
          <p className="rounded-card border border-dashed border-ink/15 bg-white/50 p-10 text-center text-sm text-[color:var(--sn-ink-400)]">
            {tabFilter.emptyHint}
          </p>
        )
      ) : (
        <>
          <ul className="grid grid-cols-1 gap-3">
            {shownRows.map((r) => (
              <li key={r.application_id}>
                <ApplicationCard
                  application={r}
                  autoCheck={autoMap[r.application_id] ?? null}
                  dossierRow={dossierMap[r.vendor_profile_id] ?? null}
                  checks={checksMap[r.application_id] ?? null}
                  freeBookingMatch={freeBookingMatchMap[r.vendor_profile_id] ?? null}
                />
              </li>
            ))}
          </ul>

          {demotedFallback.length > 0 ? (
            <section className="mt-8 space-y-2">
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-ink/55">
                Currently demoted (no pending application)
              </p>
              <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {demotedFallback.map((v) => (
                  <li key={v.vendor_profile_id}>
                    <DemotedVendorCard
                      vendor={v}
                      reverificationFeeCentavos={postDemotionFeeCentavos}
                    />
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      )}
    </>
  );
}

/**
 * The same-business match for every shop on screen, in three reads however many
 * shops there are: the match (one RPC), the matched shops' names, and this
 * shop's own bookings billed inside its free place. A failed match read leaves
 * every card "could not check"; a failed names read leaves names unreadable,
 * never the match empty.
 */
async function readFreeBookingMatches(
  admin: ReturnType<typeof createAdminClient>,
  vendorProfileIds: string[],
): Promise<Record<string, FreeBookingMatch>> {
  const ids = Array.from(new Set(vendorProfileIds.filter(Boolean)));
  if (ids.length === 0) return {};
  const [matchRes, withheldRes] = await Promise.all([
    admin.rpc('booking_fee_business_matches', { p_vendor_profile_ids: ids }),
    admin
      .from('booking_fee_ledger')
      .select('vendor_profile_id, free_booking_withheld_reason, is_free_booking')
      .in('vendor_profile_id', ids)
      .or('free_booking_withheld_reason.not.is.null,is_free_booking.eq.true'),
  ]);
  if (matchRes.error) logQueryError('AdminVerifyPage (booking_fee_business_matches)', matchRes.error);
  if (withheldRes.error) logQueryError('AdminVerifyPage (booking_fee_ledger withheld)', withheldRes.error);
  const rows = matchRes.error ? null : ((matchRes.data ?? []) as BusinessMatchRow[]);
  const otherIds = Array.from(new Set((rows ?? []).map((r) => r.other_vendor_profile_id)));
  const names: Record<string, string> = {};
  if (otherIds.length > 0) {
    const { data: nameRows, error: nameErr } = await admin
      .from('vendor_profiles')
      .select('vendor_profile_id, business_name')
      .in('vendor_profile_id', otherIds);
    if (nameErr) logQueryError('AdminVerifyPage (matched shop names)', nameErr);
    for (const n of (nameRows ?? []) as Array<{ vendor_profile_id: string; business_name: string | null }>) {
      names[n.vendor_profile_id] = n.business_name ?? '';
    }
  }
  return buildFreeBookingMatches({
    reviewedIds: ids,
    rows,
    names,
    withheldRows: withheldRes.error
      ? null
      : ((withheldRes.data ?? []) as Array<{
          vendor_profile_id: string;
          free_booking_withheld_reason: string | null;
          is_free_booking: boolean | null;
        }>),
  });
}

function parseApplicationsTab(raw: string | undefined): {
  statuses: ApplicationStatus[];
  emptyHint: string;
  autoOnly?: boolean;
} {
  switch (raw) {
    case 'in_review':
      return {
        statuses: ['in_review'],
        emptyHint: 'No applications in active review.',
      };
    case 'approved':
      return {
        statuses: ['approved'],
        emptyHint: 'No recently approved applications.',
      };
    case 'auto':
      // Approved applications whose latest automatic check said `verify`
      // (filtered after the audit read below).
      return {
        statuses: ['approved'],
        emptyHint: 'No shop has been verified automatically yet.',
        autoOnly: true,
      };
    case 'rejected':
      return {
        statuses: ['rejected'],
        emptyHint: 'No rejected applications.',
      };
    case 'demoted':
      return {
        statuses: [],
        emptyHint:
          'No suppliers currently demoted. (Demote happens when a verified supplier accumulates 3+ disputes in 30 days.)',
      };
    case 'all':
      return {
        statuses: [
          'draft',
          'pending_review',
          'in_review',
          'approved',
          'rejected',
          'withdrawn',
        ],
        emptyHint: 'No applications on file.',
      };
    case 'pending':
    case 'pending_review':
    default:
      return {
        statuses: ['pending_review'],
        emptyHint: 'No applications waiting for review.',
      };
  }
}

function ApplicationsTabs({ current }: { current: string }) {
  const tabs: ReadonlyArray<{ key: string; label: string }> = [
    { key: 'pending_review', label: 'Pending' },
    { key: 'in_review', label: 'In review' },
    { key: 'approved', label: 'Approved' },
    { key: 'auto', label: 'Verified automatically' },
    { key: 'rejected', label: 'Rejected' },
    { key: 'demoted', label: 'Demoted' },
    { key: 'all', label: 'All' },
  ];
  // Normalise legacy ?status=pending to pending_review.
  const normalized = current === 'pending' ? 'pending_review' : current;
  return (
    <nav className="mb-4 flex flex-wrap gap-2" aria-label="Application status">
      {tabs.map((t) => {
        const active = normalized === t.key;
        return (
          <Link
            key={t.key}
            href={`/admin/verify?surface=applications&status=${t.key}`}
            aria-pressed={active}
            className={`sn-chip${active ? ' selected' : ''}`}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}

function ApplicationCard({
  application,
  autoCheck,
  dossierRow,
  checks,
  freeBookingMatch,
}: {
  application: ApplicationRow;
  /** The latest automatic check on this application, or null when none ran. */
  autoCheck: AutoCheckRow | null;
  dossierRow: DossierRow | null;
  /** null when the checks could not be built at all — the card says so. */
  checks: VerificationChecksReport | null;
  /** Same-business shops + the free first booking. null = could not check (said on the card). */
  freeBookingMatch: FreeBookingMatch | null;
}) {
  const completeCount = countCompleteSlots(application.doc_uploads);
  const slaTone = computeSlaTone(
    application.submitted_at,
    application.decided_at,
  );
  const slaText = formatSlaCountdown(
    application.submitted_at,
    application.decided_at,
  );

  return (
    <article className="sn-row space-y-4 p-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-base font-semibold text-ink">
            {application.vendor.business_name || 'Unnamed supplier'}
          </p>
          <p className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-[0.15em] text-ink/55">
            <span>{application.public_id}</span>
            <span aria-hidden>·</span>
            <span>{APPLICATION_TYPE_NAME[application.application_type]}</span>
            <span aria-hidden>·</span>
            <span>{feeLabelForCentavos(application.fee_php_centavos)}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SlaBadge tone={slaTone} label={slaText} />
          {application.vendor.registrationNumberNeedsReview ? (
            <span
              className="inline-flex items-center rounded-full border border-amber-400/60 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-amber-700"
              title={
                application.vendor.registrationNumberRaw
                  ? `Submitted registration number "${application.vendor.registrationNumberRaw}" duplicates another shop's — possible perk-farming. Investigate before approving.`
                  : "Submitted registration number duplicates another shop's — investigate before approving."
              }
            >
              Duplicate reg #
            </span>
          ) : null}
          {application.vendor.registrationNumberNeedsReview &&
          application.vendor.identityClusterOtherAccounts &&
          application.vendor.identityClusterOtherAccounts > 0 ? (
            <span
              className="inline-flex items-center rounded-full border border-rose-400/60 bg-rose-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-rose-700"
              title={`This account shares a device/identity cluster with ${application.vendor.identityClusterOtherAccounts} other account${application.vendor.identityClusterOtherAccounts === 1 ? '' : 's'} (identity_clusters linkage). A fresh permit on the same footprint — investigate for perk-farming before approving.`}
            >
              +{application.vendor.identityClusterOtherAccounts} linked acct
              {application.vendor.identityClusterOtherAccounts === 1 ? '' : 's'}
            </span>
          ) : null}
          <VerificationStateBadge state={application.vendor.verification_state} />
          <StatusBadge status={application.status} />
        </div>
      </header>

      {(application.status === 'pending_review' || application.status === 'in_review') &&
      application.vendor.verification_state === 'verified' &&
      application.vendor.renewalDueAt ? (
        <RenewalDates dueAt={application.vendor.renewalDueAt} held={application.vendor.renewalHeld === true} permitEndsOn={lastYearsPermitOf(application.doc_uploads, application.submitted_at)} />
      ) : null}

      <FreeBookingMatchNote match={freeBookingMatch} />

      <div className="grid gap-3 text-xs text-ink/65 sm:grid-cols-2">
        <div className="space-y-0.5">
          {application.vendor.contact_email ? (
            <p className="flex flex-wrap items-center gap-2">
              {application.vendor.contact_email}
              <CopyButton value={application.vendor.contact_email} label="Copy" />
            </p>
          ) : null}
          {application.vendor.contact_phone ? (
            <p className="flex flex-wrap items-center gap-2">
              {application.vendor.contact_phone}
              <CopyButton value={application.vendor.contact_phone} label="Copy" />
            </p>
          ) : null}
          {application.vendor.contact_phone ? (
            <SharedPhoneNote shops={application.vendor.sharedPhoneShops} />
          ) : null}
          {/* ── THE ADDRESS THE VENDOR CLAIMS (2026-08-10) ────────────────────
              Three of the required documents state a registered business
              address — DTI/SEC, BIR 2303 and the Mayor's Permit — and comparing
              them against what the vendor typed is the ONLY thing that makes an
              address true. The map pin proves nothing: anyone can drop one
              anywhere. Until now this screen showed the CITY alone, so a
              reviewer held a permit naming a full street and had nothing on
              screen to check it against. */}
          {application.vendor.hq_address ? (
            <p className="text-ink/80">{application.vendor.hq_address}</p>
          ) : null}
          {application.vendor.location_city ? (
            <p>{application.vendor.location_city}</p>
          ) : null}
          {application.vendor.registrationNumberRaw ? (
            <p>
              Reg #:{' '}
              <span className="font-medium text-ink">
                {application.vendor.registrationNumberRaw}
              </span>
            </p>
          ) : null}
        </div>
        <div className="space-y-0.5">
          <p>
            Checklist:{' '}
            <span className="font-medium text-ink">{formatCount(completeCount)}</span>/
            {formatCount(DOC_SLOTS.length)} items complete
          </p>
          {application.submitted_at ? (
            <p>
              Submitted{' '}
              {manilaStampLabel(application.submitted_at)}
            </p>
          ) : null}
          {application.decided_at ? (
            <p>
              Decided{' '}
              {manilaStampLabel(application.decided_at)}
            </p>
          ) : null}
          {application.vendor.demotion_count > 0 ? (
            <p className="text-warn-700">
              Prior demotions: {formatCount(application.vendor.demotion_count)}
            </p>
          ) : null}
        </div>
      </div>

      {application.decision_reason ? (
        <p className="rounded-md border border-ink/15 bg-ink/[0.03] px-3 py-2 text-xs text-ink/75">
          <span className="font-medium">Decision reason:</span>{' '}
          {application.decision_reason}
        </p>
      ) : null}

      {(() => {
        // W1-B41 (live walk, 18 Nov 2026): "Typed by the supplier" showed when nothing had been typed (every send had
        // failed). A paper kept after three tries says so; "typed" only when the supplier's values are on file.
        const kept = (['dti_certificate', 'bir_2303', 'mayors_permit'] as const)
          .map((k) => typedBySupplier(application.doc_uploads?.[k] as DocUpload))
          .filter((t): t is NonNullable<typeof t> => t !== null);
        if (kept.length === 0) return null;
        const keptNote = kept.some((t) => Object.keys(t.values).length > 0)
          ? 'Typed by the supplier after 3 tries. Compare it with the kept file by hand.'
          : 'Kept after 3 unreadable tries — nothing typed. Check the kept file by hand.';
        return (
          <p className="rounded-md border border-warn-300 bg-warn-50 px-3 py-2 text-xs font-medium text-warn-900">
            {keptNote}
          </p>
        );
      })()}

      {(() => {
        const unread = DOC_SLOTS.filter((s) => paperNotRead(application.doc_uploads?.[s.key])).map((s) => s.label);
        return unread.length === 0 ? null : (
          <p className="rounded-md border border-warn-300 bg-warn-50 px-3 py-2 text-xs font-medium text-warn-900" data-not-read="">
            {NOT_READ_AUTOMATICALLY}: {unread.join(' · ')}. Open each one and check it by hand.
          </p>
        );
      })()}

      {autoCheck ? <AutoCheckBlock auto={autoCheck} application={application} /> : null}

      <CheckResultsBlock checks={checks} />

      {/* ⚠ This summary said "12-doc checklist" for months while DOC_SLOTS held
          EIGHT — four slots were pruned on 2026-07-03 and the label was not.
          Derived from the array now, so it cannot drift again. */}
      <details className="rounded-md border border-ink/10 bg-cream/60">
        <summary className="cursor-pointer px-3 py-2 text-xs text-ink/65">
          {DOC_SLOTS.length}-item checklist
        </summary>
        <ul className="space-y-2 px-3 pb-3 text-xs">
          {DOC_SLOTS.map((slot) => {
            const v = application.doc_uploads?.[slot.key];
            const complete = isSlotComplete(slot.key, v);
            const tone = complete
              ? 'text-success-700'
              : slot.kind === 'upload'
                ? 'text-warn-700'
                : 'text-ink/60';
            return (
              <li key={slot.key} className="space-y-1">
                <div className={`flex items-center gap-2 ${tone}`}>
                  <span className="inline-flex h-4 w-5 items-center justify-center rounded-full bg-ink/5 font-mono text-[9px]">
                    {slot.number}
                  </span>
                  <span className="font-medium">{slot.label}</span>
                </div>
                <SlotDocuments
                  applicationId={application.application_id}
                  slotKey={slot.key}
                  documents={checks?.documents ?? []}
                />
                <SlotDetail slotKey={slot.key} value={v} />
                <SlotRead applicationId={application.application_id} slotKey={slot.key} value={v} />
                {slot.key === 'mayors_permit' && lastYearsPermitOf(application.doc_uploads, application.submitted_at) ? (
                  <p className="ml-7 text-sn-sm font-medium text-ink" data-last-years-permit="">
                    {LAST_YEARS_PERMIT.team}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      </details>

      {vendorExperienceEnabled() && application.vendor.inBusinessSinceYear != null ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-ink/10 bg-cream/60 px-3 py-2 text-xs">
          <span className="text-ink/75">
            Declared:{' '}
            <span className="font-medium text-ink">
              in business since {application.vendor.inBusinessSinceYear}
            </span>{' '}
            — confirm against the DTI document above.
          </span>
          {application.vendor.experienceVerifiedAt ? (
            <span className="inline-flex items-center gap-1 font-medium text-success-700">
              <BadgeCheck aria-hidden className="h-4 w-4" strokeWidth={2} />
              Experience verified
            </span>
          ) : (
            <ConfirmForm
              action={verifyVendorExperience}
              title="Confirm this supplier's experience?"
              confirmLabel="Confirm — matches DTI"
              destructive={false}
              message={`Marks "in business since ${application.vendor.inBusinessSinceYear}" as verified against their DTI registration — a verified experience badge then shows on their card.`}
            >
              <input type="hidden" name="vendor_profile_id" value={application.vendor.vendor_profile_id} />
              <SubmitButton
                pendingLabel="Verifying…"
                className="inline-flex h-9 items-center rounded-md border border-ink/20 px-3 text-xs text-ink/70 hover:bg-ink/5"
              >
                Confirm — matches DTI
              </SubmitButton>
            </ConfirmForm>
          )}
        </div>
      ) : null}

      <DeepSearchBlock application={application} dossierRow={dossierRow} />

      <ActionRow application={application} checks={checks} />
    </article>
  );
}

/**
 * Deep search — live web due-diligence dossier (owner 2026-07-03). Admin
 * triggers a Claude web_search research pass over the vendor's website +
 * social link + name + location; the structured result renders here with
 * source links, plus always-on deterministic deep links into Meta Ad Library
 * and Google Ads Transparency (the public "search their ads" surfaces).
 */
function DeepSearchBlock({
  application,
  dossierRow,
}: {
  application: ApplicationRow;
  dossierRow: DossierRow | null;
}) {
  const adsLinks = adTransparencyLinks(
    application.vendor.business_name || 'Setnayan supplier',
  );
  const dossier: VendorDossier | null =
    dossierRow?.status === 'complete' ? dossierRow.dossier : null;
  // Which mode ran (or will run): AI when the key is configured, else the free
  // keyless Lite pass. For a completed row, trust the stored model; otherwise
  // reflect what the next run will do based on the environment.
  const aiConfigured = Boolean(process.env.ANTHROPIC_API_KEY);
  const ranLite = dossierRow?.model === DEEP_SEARCH_LITE_MODEL;
  const modeLabel = dossierRow?.status === 'complete'
    ? (ranLite ? 'Lite · no AI (free)' : 'AI-generated')
    : (aiConfigured ? 'AI-generated' : 'Lite · free · no AI');

  return (
    <div className="space-y-2 rounded-md border border-ink/10 bg-cream/60 px-3 py-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-ink/55">
          Deep search · {modeLabel}
        </p>
        <form action={runVendorDeepSearchAction}>
          <input
            type="hidden"
            name="application_id"
            value={application.application_id}
          />
          <input
            type="hidden"
            name="vendor_profile_id"
            value={application.vendor_profile_id}
          />
          <SubmitButton
            pendingLabel="Researching… (1–3 min)"
            className="inline-flex h-9 items-center rounded-md border border-ink/20 px-3 text-xs text-ink/70 hover:bg-ink/5"
          >
            {dossierRow ? 'Re-run deep search' : 'Run deep search'}
          </SubmitButton>
        </form>
      </div>

      {dossierRow?.status === 'failed' ? (
        <p className="rounded-md border border-terracotta/30 bg-terracotta/5 px-3 py-2 text-xs text-terracotta-700">
          Last run failed: {dossierRow.error ?? 'unknown error'}
        </p>
      ) : null}

      {dossierRow?.status === 'running' ? (
        <p className="text-xs text-ink/55">
          A run started {manilaStampLabel(dossierRow.created_at)}{' '}
          and hasn&rsquo;t finished — if it&rsquo;s been more than a few minutes,
          re-run it.
        </p>
      ) : null}

      {dossier ? (
        <div className="space-y-2 text-xs text-ink/75">
          <p>{dossier.business_summary}</p>

          <div className="flex flex-wrap items-center gap-2">
            <CategoryMatchBadge value={dossier.category_match} />
            <span className="rounded-full bg-ink/5 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.15em] text-ink/55">
              confidence · {dossier.confidence}
            </span>
            {dossierRow?.completed_at ? (
              <span className="font-mono text-[10px] uppercase tracking-[0.15em] text-ink/45">
                {manilaStampLabel(dossierRow.completed_at)}
              </span>
            ) : null}
          </div>

          {dossier.consistency_flags.length > 0 ? (
            <ul className="space-y-1 rounded-md border border-warn-300 bg-warn-50 px-3 py-2 text-warn-900">
              {dossier.consistency_flags.map((flag) => (
                <li key={flag}>⚑ {flag}</li>
              ))}
            </ul>
          ) : (
            <p className="text-success-700">
              No inconsistencies flagged between the claim and the web.
            </p>
          )}

          {dossier.detected_services.length > 0 ? (
            <p>
              <span className="font-medium text-ink">Serves:</span>{' '}
              {dossier.detected_services.join(' · ')}
            </p>
          ) : null}

          {dossier.price_signals.length > 0 ? (
            <div>
              <p className="font-medium text-ink">Published prices found:</p>
              <ul className="mt-1 space-y-0.5">
                {dossier.price_signals.map((p, i) => (
                  <li key={`${p.label}-${i}`}>
                    {p.label} — <span className="font-medium text-ink">{p.price}</span>
                    {p.source_url ? (
                      <>
                        {' '}
                        <a
                          href={p.source_url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-mulberry underline"
                        >
                          source
                        </a>
                      </>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {dossier.web_presence.length > 0 ? (
            <div>
              <p className="font-medium text-ink">Web presence:</p>
              <ul className="mt-1 space-y-0.5">
                {dossier.web_presence.map((w, i) => (
                  <li key={`${w.platform}-${i}`}>
                    {w.url ? (
                      <a
                        href={w.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-mulberry underline"
                      >
                        {w.platform}
                      </a>
                    ) : (
                      <span className="font-medium">{w.platform}</span>
                    )}
                    {w.note ? <> — {w.note}</> : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {dossier.ads_findings ? (
            <p>
              <span className="font-medium text-ink">Ads:</span>{' '}
              {dossier.ads_findings}
            </p>
          ) : null}
        </div>
      ) : null}

      <p className="text-xs text-ink/55">
        Check their live ads directly:{' '}
        {adsLinks.map((l, i) => (
          <span key={l.href}>
            {i > 0 ? ' · ' : null}
            <a
              href={l.href}
              target="_blank"
              rel="noreferrer"
              className="text-mulberry underline"
            >
              {l.label}
            </a>
          </span>
        ))}
      </p>

      {/* What they will actually show couples — the cards, with take-down and remove-photo (7 Nov registration). */}
      <Link
        href={`/admin/vendors/${application.vendor_profile_id}#cards`}
        className="inline-flex min-h-[44px] items-center text-sm font-medium text-ink underline underline-offset-2"
      >
        See their service cards
      </Link>

      <DeepSearchChat
        vendorProfileId={application.vendor_profile_id}
        applicationId={application.application_id}
      />
    </div>
  );
}

function CategoryMatchBadge({
  value,
}: {
  value: VendorDossier['category_match'];
}) {
  const tone: Record<VendorDossier['category_match'], string> = {
    match: 'bg-success-100 text-success-800',
    partial: 'bg-warn-100 text-warn-900',
    mismatch: 'bg-terracotta/10 text-terracotta-700',
    unknown: 'bg-ink/8 text-ink/55',
  };
  return (
    <span
      className={`rounded-full px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.15em] ${tone[value]}`}
    >
      category · {value}
    </span>
  );
}

/**
 * THE DESK — one line per check, mismatches first.
 *
 * ── WHAT THE OWNER ASKED FOR, AND WHAT THIS IS NOT ──────────────────────────
 * *"we need to be informed which on the verification needs manual checking. the
 * rest will be automatic unless all needs manual. we want an automation to also
 * tell us if there are mismatches."* (2026-09-09)
 *
 * So there is **no overall verdict anywhere in this block**, deliberately. A
 * single "ready / not ready" pill is the thing a tired reviewer reads instead of
 * the ten results underneath it, and it would quietly re-create the one-click
 * approval this desk exists to give evidence to.
 *
 * 🔑 A MISMATCH SHOWS BOTH VALUES AND BOTH SOURCES. "Needs review" makes the
 * human redo the check the machine already did; naming the two sides means they
 * open one document and finish.
 *
 * 🔒 Three outcomes, three different jobs:
 *   · MISMATCH — something disagrees. Read it, then open the paper.
 *   · FOR YOU  — nobody has decided this. Split again by `alwaysHuman`, because
 *                "a person was always going to do this" and "a source did not
 *                answer just now" are different problems and only one of them
 *                is a fault.
 *   · CLEAR    — the machine confirmed it. Collapsed by default; the whole
 *                point is that the reviewer does not spend attention here.
 */
function CheckResultsBlock({ checks }: { checks: VerificationChecksReport | null }) {
  if (!checks) {
    return (
      <p className="rounded-md border border-warn-400/50 bg-warn-50/60 px-3 py-2 text-xs text-warn-700">
        The automatic checks could not run for this shop. Everything below is unchecked — treat
        the whole application as manual.
      </p>
    );
  }
  const ordered = sortForReview(checks.results);
  const attention = ordered.filter((r) => r.outcome !== 'pass');
  const clear = ordered.filter((r) => r.outcome === 'pass');

  return (
    <section className="rounded-md border border-ink/10 bg-white/60 p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink/55">
          Automatic checks
        </p>
        <p className="text-xs font-medium text-ink/80">{summaryLine(checks.summary)}</p>
      </div>

      {attention.length > 0 ? (
        <ul className="mt-2 space-y-2">
          {attention.map((r) => (
            <CheckLine key={r.key} result={r} />
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-xs text-success-700">
          Nothing here needs you — every check the machine can make came back clean.
        </p>
      )}

      {clear.length > 0 ? (
        <details className="mt-2">
          <summary className="cursor-pointer text-[11px] text-ink/55">
            {clear.length} check{clear.length === 1 ? '' : 's'} already clear
          </summary>
          <ul className="mt-1 space-y-1 pl-1">
            {clear.map((r) => (
              <li key={r.key} className="text-[11px] text-success-700">
                <span className="font-medium">{r.label}</span>
                <span className="text-ink/60"> — {r.detail}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}

function CheckLine({ result }: { result: CheckResult }) {
  const isMismatch = result.outcome === 'mismatch';
  const tone = isMismatch
    ? 'border-danger-400/50 bg-danger-50/50'
    : 'border-ink/15 bg-ink/[0.02]';
  return (
    <li className={`rounded-md border px-3 py-2 ${tone}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`inline-flex items-center rounded-full px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em] ${
            isMismatch
              ? 'border border-danger-400/60 bg-danger-50 text-danger-700'
              : 'border border-ink/20 bg-white text-ink/70'
          }`}
        >
          {isMismatch ? 'mismatch' : result.alwaysHuman ? 'always yours' : 'for you'}
        </span>
        <span className="text-xs font-medium text-ink">{result.label}</span>
      </div>
      <p className="mt-1 text-[11px] text-ink/75">{result.detail}</p>

      {result.disagreement ? (
        <dl className="mt-2 grid gap-2 sm:grid-cols-2">
          {[result.disagreement.left, result.disagreement.right].map((side, i) => (
            <div key={i} className="rounded-md border border-ink/10 bg-white/80 px-2 py-1.5">
              <dt className="font-mono text-[9px] uppercase tracking-[0.12em] text-ink/50">
                {side.label}
              </dt>
              <dd className="mt-0.5 break-words text-[11px] font-medium text-ink">{side.value}</dd>
              <dd className="mt-0.5 break-words text-[10px] text-ink/55">from {side.source}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      {result.reason ? (
        <p className="mt-1 text-[11px] text-ink/60">{result.reason}</p>
      ) : null}
    </li>
  );
}

/**
 * 🔴 THE REVIEWER CAN OPEN THE PAPER. Until this shipped they could not open a
 * single document from this queue — the drawer showed a tick per slot and the
 * only opener in the product lived on a storage-hygiene page listing raw R2
 * keys with no idea which application they belonged to. An automated mismatch
 * report that escalates to a human who cannot see the document has escalated to
 * nowhere, which is why the two halves had to ship together.
 *
 * The link is minted by a server action (120 seconds, `attachment` disposition,
 * key re-derived from the application) — never rendered into the page. A
 * presigned URL sitting in the HTML of a queue listing 200 shops is 200
 * long-lived links to government IDs in one document.
 */
function SlotDocuments({
  applicationId,
  slotKey,
  documents,
}: {
  applicationId: string;
  slotKey: string;
  documents: ReadonlyArray<{
    slotKey: string;
    r2Key: string;
    existsInStorage: boolean | null;
  }>;
}) {
  const mine = documents.filter((d) => d.slotKey === slotKey);
  if (mine.length === 0) return null;
  return (
    <ul className="ml-7 flex flex-wrap gap-1.5">
      {mine.map((d, i) => (
        <li key={d.r2Key}>
          <form action={openApplicationDocument}>
            <input type="hidden" name="application_id" value={applicationId} />
            <input type="hidden" name="slot_key" value={slotKey} />
            <input type="hidden" name="r2_key" value={d.r2Key} />
            <SubmitButton
              pendingLabel="Opening…"
              className="inline-flex h-8 items-center gap-1 rounded-md border border-ink/20 bg-white px-2 text-[11px] text-ink/75 hover:bg-ink/5"
            >
              {/* A file we KNOW is missing must not offer a plain "Open" — the
                  reviewer would press it, get nothing, and blame the browser. */}
              {d.existsInStorage === false
                ? `Open ${mine.length > 1 ? i + 1 : ''} — file missing`
                : `Open${mine.length > 1 ? ` ${i + 1}` : ''}`}
            </SubmitButton>
          </form>
        </li>
      ))}
    </ul>
  );
}

/**
 * Reviewer-facing detail for the three structured vendor slots (owner
 * 2026-07-03 field redesign): the client references (name · contact · event ·
 * date), the social/website links, and the portfolio COUNT. These read from the
 * doc_uploads JSONB directly — no presigned URL needed (the reviewer opens the
 * portfolio files from the vendor's own shop). Every other slot renders
 * nothing extra.
 */
function SlotDetail({ slotKey, value }: { slotKey: string; value: DocUpload }) {
  if (slotKey === 'client_references') {
    const refs = parseClientReferences(value);
    if (refs.length === 0) return null;
    return (
      <ul className="ml-7 space-y-1">
        {refs.map((r, i) => (
          <li
            key={i}
            className="rounded-md border border-ink/10 bg-ink/[0.02] px-2 py-1 text-[11px] text-ink/75"
          >
            <span className="font-medium text-ink">{r.name || 'Unnamed'}</span>
            {r.contact_number ? <span> · {r.contact_number}</span> : null}
            {r.event ? <span> · {r.event}</span> : null}
            {r.date ? <span> · {r.date}</span> : null}
          </li>
        ))}
      </ul>
    );
  }
  if (slotKey === 'social_media') {
    const links = parseSocialLinks(value);
    const entries = Object.entries(links);
    if (entries.length === 0) return null;
    return (
      <ul className="ml-7 space-y-0.5">
        {entries.map(([key, url]) => (
          <li key={key} className="text-[11px] text-ink/75">
            <span className="font-medium text-ink">
              {SOCIAL_PLATFORM_LABEL[key] ?? key}:
            </span>{' '}
            <a
              href={url.includes('://') ? url : `https://${url}`}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="break-all text-terracotta-700 underline decoration-terracotta/40 underline-offset-2 hover:decoration-terracotta"
            >
              {url}
            </a>
          </li>
        ))}
      </ul>
    );
  }
  if (slotKey === 'portfolio_samples') {
    const count = parsePortfolioRefs(value).length;
    if (count === 0) return null;
    return (
      <p className="ml-7 text-[11px] text-ink/60">
        {formatCount(count)} photo{count === 1 ? '' : 's'} uploaded — view in the supplier&apos;s shop.
      </p>
    );
  }
  return null;
}

/** W1-B41: "Typed by the supplier" only when something was typed; otherwise the paper reads as kept. */
function typedTitle(typed: NonNullable<ReturnType<typeof typedBySupplier>>) {
  return Object.keys(typed.values).length > 0 ? (
    <>Typed by the supplier · Try {formatCount(typed.attempts)} of {formatCount(3)} — compare it with the paper by hand</>
  ) : (
    <>Kept after 3 unreadable tries · Try {formatCount(typed.attempts)} of {formatCount(3)} — check the paper by hand</>
  );
}

/**
 * 📄 WHAT THE READER SAW ON THIS PAPER (owner 2026-11-14) — in plain words,
 * never the raw block. Evidence for the reviewer, beside the Open button; it
 * decides nothing. "Read it again" rides `openApplicationDocument` with
 * `intent=read` (the server-action ceiling has no headroom for a new export).
 */
function SlotRead({
  applicationId,
  slotKey,
  value,
}: {
  applicationId: string;
  slotKey: string;
  value: DocUpload;
}) {
  if (!isReadableSlotKey(slotKey)) return null;
  // `value` is this paper's own entry; the finder takes the whole map, as the reader does.
  const r2Key = slotR2Key({ [slotKey]: value }, slotKey);
  if (!r2Key) return null;
  const read = parsePaperRead(value);
  const pair = VERIFICATION_PAIRS.find((p) => p.slotKey === slotKey);
  const labelOf = (k: string) => TYPED_LABEL[k] ?? pair?.fields.find((f) => f.key === k)?.label ?? k;
  const typed = typedBySupplier(value);
  return (
    <div className="ml-7 space-y-1 rounded-md border border-ink/10 bg-ink/[0.02] px-2 py-1.5 text-[11px] text-ink/75">
      {typed ? (
        /* 🧾 THE REQUEST CARD (approved papers demo, DECISION_LOG 7e4de291): three photos could not be read, so the
           supplier typed the details and this paper waits for a person. The kept file is the Open button above. */
        <div className="space-y-1 rounded-md border border-warn-300 bg-warn-50 px-2 py-1.5">
          <p className="font-semibold text-ink">{typedTitle(typed)}</p>
          {Object.keys(typed.values).length > 0 ? (
            <ul className="space-y-0.5">
              {Object.entries(typed.values).map(([k, v]) => (
                <li key={k}>
                  {labelOf(k)}: <span className="font-mono text-ink">{v}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p>Nothing typed yet — the supplier has not sent the details.</p>
          )}
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium text-ink">
          {read
            ? (read.readAs ?? 'The words on this paper were not read — open it and check.')
            : paperNotRead(value)
              ? `${NOT_READ_AUTOMATICALLY}. Open it and check it by hand.`
              : 'Nobody has read this paper yet.'}
        </span>
        <form action={openApplicationDocument} className="ml-auto">
          <input type="hidden" name="application_id" value={applicationId} />
          <input type="hidden" name="slot_key" value={slotKey} />
          <input type="hidden" name="r2_key" value={r2Key} />
          <input type="hidden" name="intent" value="read" />
          <SubmitButton
            pendingLabel="Reading…"
            className="rounded px-2 py-0.5 text-[11px] font-semibold underline underline-offset-2 hover:opacity-80"
          >
            {read ? 'Read it again' : 'Read it'}
          </SubmitButton>
        </form>
      </div>
      <PaperQrLine verdict={classifyPaperQr(read)} />
      {read ? (
        <ul className="space-y-0.5">
          {Object.entries(read.values).map(([k, v]) => (
            <li key={k}>
              {labelOf(k)}: <span className="font-mono text-ink">{v}</span>
            </li>
          ))}
          {read.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
          {read.unreadable.map((k) => (
            <li key={`u-${k}`} className="text-warn-700">
              {labelOf(k)}: could not make it out — check the paper.
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

type AutoCheckRow = {
  decision: 'verify' | 'to_admin';
  reason: string;
  at: string;
  checks: Array<{ key: string; label: string; pass: boolean; detail: string }>;
};

/** Defensive read of one `vendor_verification_auto_check` row. Malformed → null (never "passed"). */
function parseAutoCheckRow(metadata: unknown, at: string): AutoCheckRow | null {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return null;
  const m = metadata as Record<string, unknown>;
  const decision = m.decision === 'verify' ? 'verify' : m.decision === 'to_admin' ? 'to_admin' : null;
  if (!decision) return null;
  const checks = Array.isArray(m.checks)
    ? m.checks
        .filter((c): c is Record<string, unknown> => Boolean(c) && typeof c === 'object')
        .map((c) => ({
          key: String(c.key ?? ''),
          label: String(c.label ?? ''),
          pass: c.pass === true,
          detail: String(c.detail ?? ''),
        }))
    : [];
  return { decision, reason: typeof m.reason === 'string' ? m.reason : '', at, checks };
}

/**
 * ✅ WHAT THE AUTOMATIC CHECK DECIDED (approved design "Supplier Verification
 * Redesign", admin C/D). Verified automatically → "Why it passed · N of 6
 * checks" and one tap to take the badge off. Waiting → the EXACT failing
 * reason, first, then every check. Plain words; never the raw JSON.
 */
function AutoCheckBlock({ auto, application }: { auto: AutoCheckRow; application: ApplicationRow }) {
  const passed = auto.checks.filter((c) => c.pass).length;
  const verified = auto.decision === 'verify';
  return (
    <section
      className={`space-y-2 rounded-md border px-3 py-2.5 text-xs ${
        verified ? 'border-success-200 bg-success-50' : 'border-warn-300 bg-warn-50'
      }`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold text-ink">
          {verified ? 'Verified automatically' : 'Waiting for Setnayan'}
        </span>
        <span className="text-ink/60">{formatManilaDateTime(auto.at)}</span>
        {verified && application.status === 'approved' ? (
          <ConfirmForm
            action={demoteVendor}
            title="Take the badge off?"
            confirmLabel="Take it off"
            destructive
            message="Their Verified badge and Pro perks come off. They stay listed and bookable, and they're told why."
            className="ml-auto"
          >
            <input type="hidden" name="vendor_profile_id" value={application.vendor_profile_id} />
            <input type="hidden" name="application_id" value={application.application_id} />
            <input type="hidden" name="reason" value="A person at Setnayan looked again at the automatic verification and took the badge off." />
            <SubmitButton
              pendingLabel="Taking it off…"
              className="inline-flex h-9 items-center rounded-full border border-[color:var(--sn-danger)]/45 bg-[var(--sn-danger-soft)] px-3 text-xs font-medium text-[color:var(--sn-danger)]"
            >
              Take the badge off
            </SubmitButton>
          </ConfirmForm>
        ) : null}
      </div>
      {!verified ? <p className="font-medium text-warn-900">Why it waits: {auto.reason}</p> : null}
      {auto.checks.length > 0 ? (
        <>
          <p className="text-ink/70">
            {verified ? 'Why it passed' : 'The checks'} · {formatCount(passed)} of {formatCount(auto.checks.length)} checks
          </p>
          <ul className="space-y-1">
            {auto.checks.map((c) => (
              <li key={c.key} className="flex gap-2">
                <span aria-hidden className={c.pass ? 'text-success-700' : 'text-warn-700'}>
                  {c.pass ? '✓' : '✗'}
                </span>
                <span>
                  <span className="font-medium text-ink">{c.label}</span>
                  <span className="block text-ink/70">{c.detail}</span>
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}

/** The typed-form keys, labelled the way the supplier saw them (paper-upload-place.tsx TYPED_FIELDS). */
const TYPED_LABEL: Record<string, string> = {
  permit_number: 'Permit number',
  valid_until: 'Good until',
  registered_business_name: 'Registered name',
  registration_number_raw: 'Registration number',
  tin_number: 'TIN',
  registered_address: 'Registered address',
  date_registered: 'Date registered',
};

/** A paper the supplier TYPED after three unreadable tries — or null. Defensive: a malformed slot is not "typed". */
function typedBySupplier(value: DocUpload): { attempts: number; values: Record<string, string> } | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  if (v.manual !== true) return null;
  const typed = v.typed && typeof v.typed === 'object' && !Array.isArray(v.typed) ? (v.typed as Record<string, unknown>) : {};
  const values: Record<string, string> = {};
  for (const [k, x] of Object.entries(typed)) if (typeof x === 'string' && x.trim()) values[k] = x.trim();
  return { attempts: typeof v.attempts === 'number' ? v.attempts : 3, values };
}

/**
 * 🔳 THE QR'S LINK, FOR THE REVIEWER ONLY. One tap opens it in a new tab; the
 * server never fetches it. The label is decided by `classifyPaperQr` — a strict
 * host check, so a look-alike reads "⚠ Not a government site".
 */
function PaperQrLine({ verdict }: { verdict: QrVerdict }) {
  if (verdict.kind === 'none') return null;
  if (verdict.kind === 'unreadable') {
    return <p className="text-warn-700">{verdict.label}</p>;
  }
  if (verdict.kind === 'text') {
    return (
      <p>
        {verdict.label}: <span className="break-all font-mono text-ink">{verdict.text.slice(0, 200)}</span>
      </p>
    );
  }
  return (
    <p className={verdict.kind === 'official' ? 'text-success-700' : 'text-warn-700'}>
      QR:{' '}
      <a
        href={verdict.href}
        target="_blank"
        rel="noopener noreferrer"
        className="font-semibold underline underline-offset-2"
      >
        {verdict.label}
      </a>{' '}
      <span className="break-all font-mono text-[10px] text-ink/60">{verdict.href.slice(0, 200)}</span>
    </p>
  );
}

/** The printed day of last year's permit when it is taken all the same (`lastYearsPermitTaken`), else null. */
function lastYearsPermitOf(docUploads: unknown, submittedAt: string | null): string | null {
  const { endsOn, sentOn } = permitFiled(docUploads, submittedAt);
  const today = manilaDateKey(new Date());
  return lastYearsPermitTaken(endsOn, { sentOn: sentOn ?? today, today }) ? endsOn : null;
}

/** What every grant does to the shop, said the same way wherever it is offered. */
const GRANT_CONSEQUENCE =
  'Approving flips this supplier to Verified — their public listing goes live, the verified badge appears, Pro/Ultra unlock, and they are notified.';

/**
 * The sentence the grant dialog shows, warning first.
 *
 * A `null` report is NOT "clean" — it is "the checks did not run", which is the
 * one state that most deserves to be said out loud before a badge is handed
 * over. `grantWarning` already treats a zero-check summary that way, so an
 * absent report is fed one rather than being quietly skipped.
 */
function grantDialogMessage(checks: VerificationChecksReport | null): string {
  const warning = grantWarning(
    checks?.summary ?? {
      total: 0,
      passed: 0,
      mismatched: 0,
      manual: 0,
      allManual: false,
      allClear: false,
    },
  );
  return warning
    ? `${warning} ${GRANT_CONSEQUENCE}`
    : `Every automatic check came back clean. ${GRANT_CONSEQUENCE}`;
}

function ActionRow({
  application,
  checks,
}: {
  application: ApplicationRow;
  checks: VerificationChecksReport | null;
}) {
  const approveMessage = grantDialogMessage(checks);
  // 📄 Offered, never written: the reviewer types the date themselves.
  const permitReadExpiry = parsePaperRead(application.doc_uploads?.mayors_permit)?.expiresOn ?? null;
  // 🗓 Last year's permit, sent in time: its own day is filled in, and the badge's day is this year's 30 March.
  const lastYears = lastYearsPermitOf(application.doc_uploads, application.submitted_at);
  const isPendingOrReview =
    application.status === 'pending_review' ||
    application.status === 'in_review';
  const isApproved = application.status === 'approved';

  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-ink/10 pt-4">
      {application.status === 'pending_review' ? (
        <form action={setApplicationInReview}>
          <input
            type="hidden"
            name="application_id"
            value={application.application_id}
          />
          <SubmitButton
            pendingLabel="Marking…"
            className="inline-flex h-11 items-center rounded-md border border-ink/20 px-3 text-xs text-ink/70 hover:bg-ink/5"
          >
            Mark in review
          </SubmitButton>
        </form>
      ) : null}

      {isPendingOrReview ? (
        <ConfirmForm
          action={approveApplication}
          title="Approve this application?"
          confirmLabel="Approve → Verified"
          destructive={false}
          /* ⚖ THE WARNING DOES NOT REFUSE, AND THAT IS THE OWNER'S CALL TO
             CHANGE. Offered "refuse with an override" on 2026-09-09 he did not
             take it — he asked for the automation instead. What this sentence
             buys is that nobody can press Approve while BELIEVING the paper was
             checked, because the dialog says in the same breath what was not.
             When he rules that it should hard-refuse, the refusal goes in
             `approveApplication` and this is already the message it refuses with. */
          message={approveMessage}
        >
          <input
            type="hidden"
            name="application_id"
            value={application.application_id}
          />
          <input type="hidden" name="reason" value="" />
          {/* 🔑 THE BADGE'S DEADLINE (owner 2026-09-11 · Q5). The shop is
              reminded 60 days before this date and the Verified badge comes
              off on it — the shop stays listed and bookable. Prefilled with
              31 December because a Mayor's Permit runs for the calendar year;
              the label tells the reviewer to read the paper. Blank = the
              one-year renewal. Validated server-side (`permitDeadlineFrom`). */}
          {permitReadExpiry ? (
            <p className="w-full text-xs text-ink/70">
              The permit reads: valid until <span className="font-medium text-ink">{formatLongDate(permitReadExpiry)}</span> — check it against the paper before you enter it below.
            </p>
          ) : null}
          <label className="flex items-center gap-2 text-xs text-ink/70">
            <span>Mayor&rsquo;s Permit valid until (as printed) · recorded — the badge renews on {deadlineLabel(deadlineAfterHold(new Date(), application.vendor.renewalHeld ? application.vendor.renewalDueAt ?? null : null, lastYears))}</span>
            <input
              type="date"
              name="permit_valid_until"
              defaultValue={lastYears ?? defaultPermitValidUntil()}
              title={`Recorded with the approval. Every verified shop renews on 30 March of the next year (of this year, when it is approved on last year’s permit): reminded ${BADGE_REMINDER_DAYS} days before, and the Verified badge comes off that day if the papers are not renewed (the shop stays listed and bookable).`}
              className="h-9 rounded-md border border-ink/20 bg-white px-2 text-xs text-ink"
            />
          </label>
          <SubmitButton
            pendingLabel="Approving…"
            className="button-primary h-9 px-3 text-xs"
          >
            Approve → Verified
          </SubmitButton>
        </ConfirmForm>
      ) : null}

      {isPendingOrReview ? (
        <details className="relative max-sm:w-full">
          <summary className="inline-flex h-9 cursor-pointer items-center rounded-md border border-terracotta/30 bg-terracotta/5 px-3 text-xs text-terracotta-700">
            Reject…
          </summary>
          <KeptForm
            action={rejectApplication}
            className="mt-2 w-full space-y-2 sm:absolute sm:right-0 sm:z-10 sm:w-72 rounded-md border border-ink/15 bg-cream p-3 shadow-lg"
          >
            <input
              type="hidden"
              name="application_id"
              value={application.application_id}
            />
            {/* 🔁 A renewal: sending it back takes nothing away (`applyApplicationDecision`). "Demote" does. */}
            {application.vendor.verification_state === 'verified' ? (
              <p className="text-xs text-ink" data-keeps-approval="">
                {!application.vendor.renewalDueAt
                  ? 'This shop stays verified.'
                  : Date.parse(application.vendor.renewalDueAt) > Date.now()
                    ? `This shop stays verified until ${deadlineLabel(application.vendor.renewalDueAt)}.`
                    : `This shop’s approval ran to ${deadlineLabel(application.vendor.renewalDueAt)}.`}
              </p>
            ) : null}
            {/* 📨 A SEND-BACK NAMES ONLY THE PAPER THAT NEEDS A NEW COPY (owner 2026-11-14, "Only the named one"):
                tick one or more — only those read "Needs a new copy" with the reason; the rest keep their state. */}
            <fieldset className="space-y-1" data-send-back-papers="">
              <legend className="text-xs text-ink/65">Which paper needs a new copy? (at least one)</legend>
              {DOC_SLOTS.filter((s) => REQUIRED_DOC_SLOT_KEYS.has(s.key)).map((s) => (
                <label key={s.key} className="flex items-center gap-2 text-xs text-ink">
                  <input type="checkbox" name="sent_back_slots" value={s.key} />
                  {s.label}
                </label>
              ))}
            </fieldset>
            <label
              className="block text-xs text-ink/65"
              htmlFor={`reason-${application.application_id}`}
            >
              Reason (required — shown on the named paper)
            </label>
            <textarea
              id={`reason-${application.application_id}`}
              name="reason"
              required
              minLength={5}
              rows={3}
              className="block w-full rounded-md border border-ink/20 bg-cream px-2 py-1 text-xs text-ink"
            />
            <SubmitButton
              pendingLabel="Rejecting…"
              className="inline-flex h-11 items-center rounded-md bg-terracotta/15 px-3 text-xs font-medium text-terracotta-700 hover:bg-terracotta/25"
            >
              Confirm reject
            </SubmitButton>
          </KeptForm>
        </details>
      ) : null}

      {isApproved ? (
        <details className="relative max-sm:w-full">
          <summary className="inline-flex h-9 cursor-pointer items-center rounded-md border border-warn-300 bg-warn-50 px-3 text-xs text-warn-900">
            Demote…
          </summary>
          <KeptForm
            action={demoteVendor}
            className="mt-2 w-full space-y-2 sm:absolute sm:right-0 sm:z-10 sm:w-72 rounded-md border border-ink/15 bg-cream p-3 shadow-lg"
          >
            <input
              type="hidden"
              name="vendor_profile_id"
              value={application.vendor_profile_id}
            />
            <input
              type="hidden"
              name="application_id"
              value={application.application_id}
            />
            <label
              className="block text-xs text-ink/65"
              htmlFor={`demote-reason-${application.application_id}`}
            >
              Reason (required)
            </label>
            <textarea
              id={`demote-reason-${application.application_id}`}
              name="reason"
              required
              minLength={5}
              rows={3}
              className="block w-full rounded-md border border-ink/20 bg-cream px-2 py-1 text-xs text-ink"
            />
            <SubmitButton
              pendingLabel="Demoting…"
              className="inline-flex h-11 items-center rounded-md bg-warn-100 px-3 text-xs font-medium text-warn-900 hover:bg-warn-200"
            >
              Confirm demote
            </SubmitButton>
          </KeptForm>
        </details>
      ) : null}
    </div>
  );
}

function DemotedVendorCard({
  vendor,
  reverificationFeeCentavos,
}: {
  vendor: ApplicationRow['vendor'];
  /** Resolved from service_catalog (retired → ₱0 renders as "Free"). */
  reverificationFeeCentavos: number;
}) {
  return (
    <article className="space-y-2 rounded-xl border border-warn-300/60 bg-warn-50/40 p-4">
      <p className="text-sm font-semibold text-ink">
        {vendor.business_name || 'Unnamed supplier'}
      </p>
      <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-ink/55">
        {vendor.location_city ?? '—'} · demotions: {formatCount(vendor.demotion_count)}
      </p>
      <p className="text-xs text-ink/65">
        Re-verification fee:{' '}
        <span className="font-medium">
          {feeLabelForCentavos(reverificationFeeCentavos)}
        </span>. Supplier has to submit a new{' '}
        <span className="font-medium">post_demotion</span> application to climb
        back.
      </p>
    </article>
  );
}

// ---------------------------------------------------------------------------
// PART B — Visibility surface (preserved from PR #56)
// ---------------------------------------------------------------------------

async function VisibilitySurface({
  statusParam,
  error,
}: {
  statusParam?: string;
  error?: string;
}) {
  const statusFilter = parseVisibilityTab(statusParam);
  const admin = createAdminClient();
  const base = admin
    .from('vendor_profiles')
    .select(
      `vendor_profile_id,public_id,business_name,business_slug,tagline,logo_url,services,location_city,contact_email,created_at,next_renewal_due_at,find_lock_reason,find_lock_lifted_at, ${FINDABLE_INPUT_COLUMNS}`,
    );
  // 🔎 No "Out of Find" tab since 15 Nov ("Verified only"): every shop not yet verified is out of Find, and no lock
  // decides it, so the lift queue it served is gone.
  const { data, error: queryError } = await base
    .in('public_visibility', statusFilter)
    .order('created_at', { ascending: false })
    .limit(200);

  if (queryError) {
    logQueryError('AdminVerifyPage (vendor_profiles visibility)', queryError);
  }

  const vendors = (data ?? []) as VendorVisibilityRow[];
  // Resolved ONCE, in one batch, before any card is drawn — the row callback
  // below is not async, so a stored `r2://` reference cannot be turned into
  // something fetchable inside it. Indexed by position.
  const logoDisplayUrls = await Promise.all(vendors.map((v) => resolveDisplayUrl(v.logo_url)));

  // 🔴 THIS SURFACE'S APPROVE BUTTON IS THE ONE THAT HAS ISSUED EVERY BADGE
  // PRODUCTION HAS EVER GRANTED — measured 2026-09-09: two shops, both verified,
  // every identity column NULL, and the single `vendor_visibility_change` audit
  // row matching one shop's `last_verified_at` to the tenth of a second. The
  // applications queue below has never decided anything. So the checks belong
  // HERE at least as much as they belong there, and a shop with no application
  // at all is the normal input rather than an edge case.
  // TWO queries for the whole screen, never two per card — this list reads up
  // to 200 rows and a per-card builder would open 400+ concurrent round trips
  // from one render.
  const heldShops = await readHeldShops(vendors.map((v) => v.vendor_profile_id));
  const visibilityChecks = await buildVerificationChecksForVendors(
    vendors.map((v) => v.vendor_profile_id),
  );

  // ── THE THIRD WAY TO GRANT THIS BADGE, AND UNTIL NOW THE ONLY UNREACHABLE ONE ──
  // `grantVerificationBypass` shipped merged on 2026-09-07 with the owner's
  // rulings attached (same badge · no cap · documents due in six months) and
  // NEVER GOT A SCREEN: measured, its only references in the whole repo were its
  // own test and the generated admin-jobs inventory, and `vendor_verification_
  // bypasses` holds zero rows. A fence over the two buttons and not over this
  // would not be a fence — and a vouch is the MOST accountable of the three
  // doors (a mandatory reason, an audit row, a deadline the sweep enforces),
  // so leaving it unreachable pushed every real vouch through the door that
  // carries none of that. Soft probe: a pre-migration DB degrades to no rows.
  const bypassMap: Record<string, { expiresAt: string | null; expiredAt: string | null }> = {};
  if (vendors.length > 0) {
    const { data: bypassRows } = await admin
      .from('vendor_verification_bypasses')
      .select('vendor_profile_id, expires_at, expired_at')
      .in(
        'vendor_profile_id',
        vendors.map((v) => v.vendor_profile_id),
      )
      .then((r) => (r.error ? { data: null } : r));
    for (const row of (bypassRows ?? []) as Array<{
      vendor_profile_id: string;
      expires_at: string | null;
      expired_at: string | null;
    }>) {
      bypassMap[row.vendor_profile_id] = {
        expiresAt: row.expires_at ?? null,
        expiredAt: row.expired_at ?? null,
      };
    }
  }

  return (
    <>
      <VisibilityTabs current={statusParam ?? 'hidden'} />

      {queryError ? (
        <FormFlash tone="error">
          Supplier visibility queue couldn&apos;t load right now. We&apos;ve logged the issue — refresh in a moment.
        </FormFlash>
      ) : null}

      {error ? null : null}

      {/* A8·E-10: under a failed read only the "couldn't load" line shows — never "Queue is empty". */}
      {queryError ? null : vendors.length === 0 ? (
        <p className="rounded-card border border-dashed border-ink/15 bg-white/50 p-10 text-center text-sm text-[color:var(--sn-ink-400)]">
          Queue is empty for this filter. Try widening the status.
        </p>
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {vendors.map((v, i) => (
            <li key={v.vendor_profile_id}>
              <VerifyCard
                held={heldShops === null ? null : heldShops.has(v.vendor_profile_id)}
                vendor={v}
                logoDisplayUrl={logoDisplayUrls[i] ?? null}
                checks={visibilityChecks[v.vendor_profile_id] ?? null}
                bypass={bypassMap[v.vendor_profile_id] ?? null}
              />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

// 🔒 Owner 2026-07-27 — `coming_soon` is retired. The default tab is now
// `hidden`, which is where every unapproved, rejected, demoted and un-frozen
// shop rests, so the queue still opens on "things awaiting a decision".
// `coming_soon` survives ONLY inside the `all` tab, so historical rows written
// before the retirement remain findable rather than vanishing from the console.
function parseVisibilityTab(raw: string | undefined): VendorPublicVisibility[] {
  switch (raw) {
    case 'all':
      return ['hidden', 'coming_soon', 'verified', 'archived'];
    case 'verified':
      return ['verified'];
    case 'archived':
      return ['archived'];
    case 'hidden':
    default:
      return ['hidden'];
  }
}

function VisibilityTabs({ current }: { current: string }) {
  const tabs: ReadonlyArray<{ key: string; label: string }> = [
    { key: 'hidden', label: 'Not listed' },
    { key: 'verified', label: 'Verified' },
    { key: 'archived', label: 'Archived' },
    { key: 'all', label: 'All' },
  ];
  return (
    <nav className="mb-4 flex flex-wrap gap-2" aria-label="Visibility status">
      {tabs.map((t) => {
        const active = current === t.key;
        return (
          <Link
            key={t.key}
            href={`/admin/verify?surface=visibility&status=${t.key}`}
            aria-pressed={active}
            className={`sn-chip${active ? ' selected' : ''}`}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}

/**
 * VOUCH FOR A SHOP — the third grant door, given the screen it never had.
 *
 * ── WHY THIS IS A MOUNT, NOT A NEW FEATURE ──────────────────────────────────
 * `grantVerificationBypass` merged on 2026-09-07 (PR #5298) carrying the
 * owner's own rulings — **same badge** a couple sees, **no cap** on how many may
 * run, documents owed in six months — and then had no caller anywhere in the
 * product. Measured before this shipped: its only references in the repo were
 * its own unit test and the generated admin-jobs inventory, and its table held
 * zero rows. A fix nobody can reach is no fix.
 *
 * 🔑 AND MOUNTING IT IS THE FENCE, NOT A HOLE IN ONE. Of the three ways to hand
 * out this badge, the vouch is the ONLY one that demands a written reason and
 * sets a deadline — and past that deadline the BADGE comes off by itself while
 * the shop stays listed and bookable (owner 2026-09-11 · Q4 + Q5). Leaving it unreachable did not prevent vouching — it pushed
 * every real vouch through the plain Approve button, which records none of that
 * and expires never. That is exactly how production ended up with two verified
 * shops and no paperwork.
 *
 * ⚠ The reason is enforced SERVER-SIDE (≥ 8 characters, stored on the audit
 * row). `required` here is a courtesy to the person typing, never the control.
 */
function VouchControls({
  vendorProfileId,
  businessName,
  vouch,
  alreadyListed,
}: {
  vendorProfileId: string;
  businessName: string | null;
  vouch: ReturnType<typeof bypassState>;
  /** A shop already showing to couples has nothing to be listed-now FOR. */
  alreadyListed: boolean;
}) {
  if (vouch.kind === 'active' || vouch.kind === 'satisfied') {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] ${
            vouch.kind === 'satisfied'
              ? 'border-success-400/60 bg-success-50 text-success-700'
              : vouch.urgent
                ? 'border-danger-400/60 bg-danger-50 text-danger-700'
                : 'border-ink/25 bg-ink/5 text-ink/70'
          }`}
          title={
            vouch.kind === 'satisfied'
              ? 'Vouched for, and the documents landed. The deadline no longer applies.'
              : 'Verified on Setnayan’s word. If the documents miss the deadline the Verified badge comes off by itself — the shop stays listed and bookable.'
          }
        >
          {vouch.kind === 'satisfied'
            ? 'Vouched · papers in'
            : `Vouched · ${vouch.daysLeft}d left`}
        </span>
        <ConfirmForm
          action={revokeVerificationBypass}
          title="Withdraw this listing now?"
          confirmLabel="Withdraw"
          message={`${businessName || 'This shop'} stops showing to couples immediately. Their documents are still owed — this only takes back the listing you vouched for.`}
        >
          <input type="hidden" name="vendor_profile_id" value={vendorProfileId} />
          <SubmitButton
            pendingLabel="Withdrawing…"
            className="inline-flex h-9 items-center rounded-md border border-ink/20 px-3 text-xs text-ink/70 hover:bg-ink/5"
          >
            Withdraw vouch
          </SubmitButton>
        </ConfirmForm>
      </div>
    );
  }

  // Nothing to vouch FOR: the shop is already showing to couples, so a vouch
  // would add a six-month deadline to a listing that is not waiting on one.
  if (alreadyListed) return null;

  return (
    <details className="relative max-sm:w-full">
      <summary className="inline-flex h-9 cursor-pointer items-center rounded-md border border-ink/20 px-3 text-xs text-ink/70">
        Founders verification…
      </summary>
      <form
        action={grantVerificationBypass}
        className="mt-2 w-full space-y-2 sm:absolute sm:right-0 sm:z-10 sm:w-80 rounded-md border border-ink/15 bg-cream p-3 shadow-lg"
      >
        <input type="hidden" name="vendor_profile_id" value={vendorProfileId} />
        <p className="text-[11px] leading-relaxed text-ink/70">
          Verifies {businessName || 'this shop'} now on Setnayan&rsquo;s word, with no documents
          today. Their documents are due by {deadlineLabel(founderVouchExpiry(new Date()))}, with
          next year&rsquo;s verification. Couples see the same Verified badge as a fully checked
          shop — miss the deadline and the badge comes off by itself; the shop stays listed and
          bookable. Their reward: {ULTRA_SETS.founders} &times; 4 weeks of Ultra&rsquo;s tools (once per shop; not Ultra&rsquo;s
          monthly gifts), plus
          the Verified badge&rsquo;s own Papic gift and 4 weeks of Papic Challenges.
        </p>
        <label className="block text-xs text-ink/65">
          Why are you vouching for them?
          <textarea
            name="reason"
            required
            minLength={8}
            rows={3}
            className="mt-1 w-full rounded-md border border-ink/20 bg-white px-2 py-1 text-xs text-ink"
            placeholder="Worked their last three weddings with us; owner known personally."
          />
        </label>
        <SubmitButton
          pendingLabel="Verifying…"
          className="button-primary h-9 w-full px-3 text-xs"
        >
          Founders verification → Verified
        </SubmitButton>
      </form>
    </details>
  );
}

/**
 * A renewal's two days, on its card: the one the shop's approval runs to, and the one an Approve gives. The queue stays
 * first come, first served (the shop is told its place in it, `lib/verify-queue.ts`), so a near day is marked here.
 */
function RenewalDates({ dueAt, held, permitEndsOn }: { dueAt: string; held: boolean; permitEndsOn: string | null }) {
  const dueMs = Date.parse(dueAt);
  if (!Number.isFinite(dueMs)) return null;
  const now = new Date();
  const days = Math.max(1, manilaDaysUntil(dueMs, now));
  const past = dueMs <= now.getTime();
  const near = past || days <= RENEWAL_MARK_DAYS;
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink/70" data-renewal-dates="">
      {near ? (
        <span className="rounded-full border border-warn-300 bg-warn-50 px-2 py-0.5 font-medium text-warn-900">
          {past ? 'Renewal day passed' : `${formatCount(days)} ${days === 1 ? 'day' : 'days'} left`}
        </span>
      ) : null}
      <span>
        {past ? 'Was approved until' : 'Approved until'} {deadlineLabel(dueAt)}
      </span>
      {held ? <span data-renewal-held="">Its papers came in time. Its badge stays until you answer.</span> : null}
      <span>Approve: verified until {deadlineLabel(deadlineAfterHold(now, held ? dueAt : null, permitEndsOn))}</span>
    </p>
  );
}

/** A waiting renewal is marked with its days left from here on. */
const RENEWAL_MARK_DAYS = 14;

/**
 * Where this shop's Verified badge stands against its deadline — so the
 * reviewer sees a lapse the day it happens, not when a supplier writes in.
 * Says nothing when there is no deadline to speak of.
 *
 * ⚖ A LAPSE IS THE BADGE ONLY (owner 2026-09-11 · Q5): the line says so in the
 * same breath, because the natural misreading of "badge off" on an admin desk
 * is "the shop is down", and it is not.
 */
function BadgeDeadlineLine({
  verificationState,
  deadline,
  held,
}: {
  /** Papers sent in time, waiting on us: the date on the row is a moved one. `null` = not read. */
  held: boolean | null;
  verificationState: string | null;
  deadline: string | null;
}) {
  const state = badgeDeadline({ verification_state: verificationState, next_renewal_due_at: deadline });
  if (state.kind === 'none' || !deadline || held === null) return null;
  if (held) return <p className="text-xs text-ink/60">Verified badge stays while its papers wait for our answer.</p>;
  const date = deadlineLabel(deadline);
  if (state.kind === 'lapsed') {
    return (
      <p className="text-xs text-warn-900">
        Verified badge off since {date} — the shop is still listed and bookable.
      </p>
    );
  }
  return (
    <p className={`text-xs ${state.kind === 'reminder' ? 'text-warn-900' : 'text-ink/60'}`}>
      Verified badge until {date} ({state.daysLeft} {state.daysLeft === 1 ? 'day' : 'days'} left)
      {state.kind === 'reminder' ? ` — inside the ${BADGE_REMINDER_DAYS}-day reminder window.` : '.'}
    </p>
  );
}

function VerifyCard({
  held,
  vendor,
  logoDisplayUrl,
  checks,
  bypass,
}: {
  held: boolean | null;
  vendor: VendorVisibilityRow;
  // Already resolved by the async parent — never `vendor.logo_url` raw.
  logoDisplayUrl: string | null;
  /** null when the checks could not run — treated as "unchecked", not "clean". */
  checks: VerificationChecksReport | null;
  /** The shop's vouch row, when it is listed on Setnayan's word. */
  bypass: { expiresAt: string | null; expiredAt: string | null } | null;
}) {
  const visibility = parseVisibility(vendor.public_visibility);
  /** ⏸ The admin's Pause (and a supplier's own) — `paused_at`, read through FINDABLE_INPUT_COLUMNS. */
  const paused = isShopPaused(vendor);
  const vouch = bypassState({
    expiresAt: bypass?.expiresAt ?? null,
    // The desk does not re-read the applications table per card; a shop whose
    // documents landed has its deadline CLEARED by the sweep, so a live
    // `expires_at` is itself the signal that they have not.
    documentsApproved: false,
  });
  const slug = vendor.business_slug ?? null;
  return (
    <article className="sn-row flex h-full flex-col gap-3 p-4">
      <header className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar logoUrl={logoDisplayUrl} name={vendor.business_name || 'Supplier'} />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-ink">
              {vendor.business_name || 'Unnamed'}
            </p>
            {slug ? (
              <p className="truncate font-mono text-[10px] uppercase tracking-[0.15em] text-ink/55">
                /{slug}
              </p>
            ) : null}
          </div>
        </div>
        <div className="flex flex-col items-end gap-1">
          <VisibilityBadge value={visibility} />
          {paused ? (
            <span data-shop-paused className="text-xs font-medium text-ink/70">
              Paused
            </span>
          ) : null}
        </div>
      </header>

      {vendor.tagline ? <p className="text-xs text-ink/65">{vendor.tagline}</p> : null}

      <div className="space-y-0.5 text-xs text-ink/65">
        {vendor.contact_email ? <p>{vendor.contact_email}</p> : null}
        {vendor.location_city ? <p>{vendor.location_city}</p> : null}
        {vendor.services.length > 0 ? (
          <p>
            {vendor.services.slice(0, 3).map(displayServiceLabel).join(', ')}
            {vendor.services.length > 3 ? ` +${vendor.services.length - 3}` : ''}
          </p>
        ) : null}
      </div>

      <CheckResultsBlock checks={checks} />

      <BadgeDeadlineLine
        verificationState={vendor.verification_state ?? null}
        deadline={vendor.next_renewal_due_at ?? null}
        held={held}
      />

      <FindLine vendorProfileId={vendor.vendor_profile_id} state={findLockState(vendor)} liftedAt={vendor.find_lock_lifted_at ?? null} />

      <Link
        href={`/admin/vendors/${vendor.vendor_profile_id}#cards`}
        className="inline-flex min-h-[44px] w-fit items-center text-xs font-medium text-ink underline underline-offset-2"
      >
        See their service cards
      </Link>

      <div className="mt-auto flex flex-wrap items-center gap-2 pt-2">
        {visibility !== 'verified' ? (
          <ConfirmForm
            action={approveVendor}
            title="Make this supplier public?"
            confirmLabel="Approve → Verified"
            destructive={false}
            /* ⚖ WARNS, DOES NOT REFUSE — the owner's ruling to make (see
               `grantDialogMessage`). What it removes is the possibility of
               pressing this while believing somebody had checked the paper. */
            message={`${
              grantWarning(
                checks?.summary ?? {
                  total: 0,
                  passed: 0,
                  mismatched: 0,
                  manual: 0,
                  allManual: false,
                  allClear: false,
                },
              ) ?? 'Every automatic check came back clean.'
            } This makes the supplier publicly bookable on the marketplace (visibility → Verified) and notifies them.`}
          >
            <input type="hidden" name="vendor_profile_id" value={vendor.vendor_profile_id} />
            <SubmitButton pendingLabel="Approving…" className="button-primary h-9 px-3 text-xs">
              Approve → Verified
            </SubmitButton>
          </ConfirmForm>
        ) : null}

        <VouchControls
          vendorProfileId={vendor.vendor_profile_id}
          businessName={vendor.business_name}
          vouch={vouch}
          alreadyListed={visibility === 'verified'}
        />
        {/* ⏸ Owner 2026-11-16 (answer 3 to PR #7890): the admin's "Hide" BECAME Pause — one control. A pause holds
            for verified and unverified shops alike (Hide did nothing to an unverified one). A closed (archived) shop
            has nothing to pause. */}
        {visibility !== 'archived' ? (
          paused ? (
            <ConfirmForm
              action={setVendorPause}
              title="Unpause this shop?"
              confirmLabel="Unpause"
              destructive={false}
              message="The shop takes new bookings and clients again, and its QR works as before."
            >
              <input type="hidden" name="vendor_profile_id" value={vendor.vendor_profile_id} />
              <input type="hidden" name="status" value="open" />
              <SubmitButton pendingLabel="Unpausing…" className="button-secondary h-9 px-3 text-xs">
                Unpause
              </SubmitButton>
            </ConfirmForm>
          ) : (
            <ConfirmForm
              action={setVendorPause}
              title="Pause this shop?"
              confirmLabel="Pause"
              message="The shop leaves every list and takes no new bookings or clients; its page and QR say it is paused. Couples who already booked keep their bookings and can still message it. Unpause any time."
            >
              <input type="hidden" name="vendor_profile_id" value={vendor.vendor_profile_id} />
              <input type="hidden" name="status" value="paused" />
              <SubmitButton pendingLabel="Pausing…" className="button-secondary h-9 px-3 text-xs">
                Pause
              </SubmitButton>
            </ConfirmForm>
          )
        ) : null}
        {visibility !== 'archived' ? (
          <ConfirmForm
            action={archiveVendor}
            title="Archive this supplier?"
            confirmLabel="Archive"
            message="This archives the supplier — permanently removed from marketplace browse."
          >
            <input type="hidden" name="vendor_profile_id" value={vendor.vendor_profile_id} />
            <SubmitButton
              pendingLabel="Archiving…"
              className="inline-flex h-11 items-center rounded-md border border-ink/20 px-3 text-xs text-ink/70 hover:bg-ink/5"
            >
              Archive
            </SubmitButton>
          </ConfirmForm>
        ) : null}
      </div>

      <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-ink/45">
        {vendor.public_id}
      </p>
    </article>
  );
}

// ---------------------------------------------------------------------------
// Badges
// ---------------------------------------------------------------------------

function SlaBadge({ tone, label }: { tone: SlaTone; label: string }) {
  const palette: Record<SlaTone, string> = {
    on_track: 'bg-success-50 text-success-800 border-success-200',
    warning: 'bg-warn-50 text-warn-900 border-warn-300',
    overdue: 'bg-terracotta/10 text-terracotta-700 border-terracotta/30',
    closed: 'bg-ink/5 text-ink/55 border-ink/15',
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.15em] ${palette[tone]}`}
      title="We answer in 3 to 5 business days. Amber after 3, red after 5."
    >
      Our answer · {label}
    </span>
  );
}

function StatusBadge({ status }: { status: ApplicationStatus }) {
  const tone: Record<ApplicationStatus, string> = {
    draft: 'bg-ink/5 text-ink/65',
    pending_review: 'bg-warn-100 text-warn-900',
    in_review: 'bg-warn-50 text-warn-900 border border-warn-300',
    approved: 'bg-success-100 text-success-800',
    rejected: 'bg-terracotta/10 text-terracotta-700',
    withdrawn: 'bg-ink/8 text-ink/55',
  };
  const label: Record<ApplicationStatus, string> = {
    draft: 'Draft',
    pending_review: 'Pending',
    in_review: 'In review',
    approved: 'Approved',
    rejected: 'Rejected',
    withdrawn: 'Withdrawn',
  };
  return (
    <span
      className={`rounded-full px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.15em] ${tone[status]}`}
    >
      {label[status]}
    </span>
  );
}

function VisibilityBadge({ value }: { value: VendorPublicVisibility }) {
  const tone: Record<VendorPublicVisibility, string> = {
    coming_soon: 'bg-warn-100 text-warn-900',
    verified: 'bg-success-100 text-success-800',
    hidden: 'bg-ink/8 text-ink/65',
    archived: 'bg-ink/8 text-ink/45',
  };
  return (
    <span
      className={`rounded-full px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.15em] ${tone[value]}`}
    >
      {VENDOR_PUBLIC_VISIBILITY_LABEL[value]}
    </span>
  );
}

function Avatar({ logoUrl, name }: { logoUrl: string | null; name: string }) {
  if (logoUrl) {
    return (
      <span className="inline-flex h-10 w-10 shrink-0 overflow-hidden rounded-full border border-ink/10 bg-cream">
        <Image
          src={logoUrl}
          alt={`${name} logo`}
          width={40}
          height={40}
          loading="lazy"
          className="h-full w-full object-cover"
        />
      </span>
    );
  }
  const initials = name
    .split(/\s+/)
    .map((p) => p.charAt(0).toUpperCase())
    .slice(0, 2)
    .join('');
  return (
    <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-terracotta/15 font-mono text-xs font-semibold text-terracotta-700">
      {initials || '?'}
    </span>
  );
}
