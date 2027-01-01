import { readQueuePlace } from '@/lib/verify-queue.server';
import 'server-only';
import { readRenewalView } from '@/lib/papers-renewal.server';
import { seedRenewalDraft } from '@/lib/papers-renewal';
import { manilaDateKey, renewalOpenOn } from '@/lib/verified-badge';

import { readLogoFrame } from '@/lib/open-shop-logo';
import { setupPapers, type SetupPaper } from '@/lib/setup-papers';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/admin';
import { readClaimedTeamInvite } from '@/lib/vendor-invites';
import { logQueryError } from '@/lib/supabase/error-detect';
import {
  businessProfileChecklist,
  profileGaps,
  fetchVendorBusinessStartDate,
  type BusinessProfileItem,
  type VendorProfileRow,
} from '@/lib/vendor-profile';
import {
  REQUIRED_DOC_SLOT_KEYS,
  VENDOR_DOC_SLOTS,
  countCompleteRequiredSlots,
  countCompleteVendorSlots,
  PapersAreTheOwners,
  fetchLatestApplication,
  requiredDocsComplete,
  seedDraftAfterSendBack,
  sentBackSlotKeys,
  verificationSubmitMissing,
  type DocUploadMap,
} from '@/lib/vendor-verification';
import { fetchVendorBranches, fetchBranchFeePhp, branchRequestOf, type VendorBranchView } from '@/lib/vendor-branches';
import { BRANCH_PAPER_SLOTS, branchPapersComplete } from '@/lib/vendor-branch-papers';
import type { InlineDocsPayload } from '../shop/inline-docs-actions';
import { fetchPlatformSettings } from '@/lib/platform-settings';
import { openRailDetails } from '@/lib/payment-channels';
import { isTierAtLeast, canBuyExtraBranches } from '@/lib/vendor-tier-caps';
import { displayUrlForStoredAsset } from '@/lib/uploads';
import { fetchVendorServicePickerVocab } from '@/lib/vendor-service-vocab';
import { shopCategoryCount } from '@/lib/shop-category-count';
import { reachCeilingKm } from '@/lib/vendor-service-radius';
import { getTaxonomy } from '@/lib/taxonomy-db';
import { readServiceLabels, serviceLabelOf } from '@/lib/service-labels';
import { fetchCorrectionRequests, identityLockOf, type LockedIdentityFieldKey, type VendorCorrectionRequestRow } from '@/lib/vendor-corrections';
import {
  fetchPendingSignupCoverageSuggestion,
  type PendingCoverageSuggestion,
} from '@/lib/vendor-signup-coverage-suggest-reader';
import { fetchOwnPaymentMethodsMeasured, type VendorPaymentMethodRow } from '@/lib/vendor-payment-methods';
import { detailsProgress, type DetailsProgress } from '@/lib/supplier-details';
import { isStoreShellRequest } from '@/lib/request-platform';
import {
  loadDeepSearchOffer,
  loadLastDeepSearch,
  type DeepSearchOffer,
  type LastDeepSearch,
} from '@/lib/vendor-deep-search-offer';
import type { ProfileFieldData } from '../shop/_components/editable-row';
import { loadClaimWordsFor } from '@/lib/service-card-checks.server';
import type { ClaimWord } from '@/lib/service-card-checks';
import type { VerifySummary } from '../shop/_components/verify-section';
import type { PayInfo } from '../_components/branch-manager';

/**
 * YOUR DETAILS — every read the one list needs, started at once and awaited once (step 5).
 *
 * 🔑 THESE ARE MY SHOP'S DOOR-1 READS, MOVED. Until 2026-10-14 My Shop paid for all of them on every visit to draw
 * the Profile tile, the papers and the Branch tile; those panels now live here, so Shop no longer reads them and
 * this page reads them only when a supplier opens their details. The shapes they build (`ProfileFieldData`,
 * `VerifySummary`, the branch panel's props) are byte-for-byte the ones `shop/page.tsx` built — the editors are the
 * same components.
 *
 * Two merges, each one request fewer: the plan, the two shop switches, the travel distances, the start date and the
 * page's About paragraph are ALL columns of the shop's own row, read in ONE select (the shop page split them only
 * for a deploy-order window that closed months ago — every column is applied). A refused read degrades to the
 * column defaults and is logged, exactly as each split probe did.
 *
 * Payment methods are read here ONCE and handed to the embedded payment surface (`preloaded`), so the "N of 6" line
 * and the fold below it never ask twice.
 */
export type DetailsData = {
  vendorId: string;
  businessName: string;
  slug: string | null;
  isVerified: boolean;
  tier: string | null;
  checklist: BusinessProfileItem[];
  profileComplete: boolean;
  /** Unfinished profile items but the logo — its own first step (`profileGaps`, owner 2026-10-22). */
  fieldsLeft: number;
  profileFields: ProfileFieldData;
  /**
   * "What you do" in words — each of `profileFields.services` by its TAXONOMY name, never its key. Build 5 F5
   * (2026-11-10): the line read "pabati · day_of_coordinator", because `serviceLabels` names only the 30 coarse
   * categories and a service-level key fell through to itself. The coarse label wins, then the admin's service name
   * (`canonical_service_schemas.display_name_en`, `lib/service-labels.ts` — the one source), then the key's own words.
   */
  serviceNames: string[];
  businessStartDate: string | null;
  compatibleVenueSettings: string[] | null;
  compatibleCeremonyTypes: string[] | null;
  venueType: string | null;
  tagline: string | null;
  website: string | null;
  about: string | null;
  /**
   * 🚫 The claim words this shop may not use — the shop name's and the tagline's live fair-presentation notes (owner
   * 2026-11-08). `null` = unread: the word check waits for the save, which asks again.
   */
  fairWords: ClaimWord[] | null;
  sameDayAvailable: boolean;
  socialFeatureOptOut: boolean;
  /** 🪪 false = the shop's own row was refused: its switches and plan are unknown (final check A5-G5-05). */
  visibilityMeasured: boolean;
  socialAlreadyFeatured: boolean;
  openCorrections: VendorCorrectionRequestRow[];
  /**
   * 🏷 The locked fields this shop changes ONLY by request today (`identityLockOf`, owner 2026-10-29): the web
   * address always; every identity field once verified; a name/address Setnayan set up. The ask card offers these;
   * My Shop's rows for them become "Ask to change" (or "Asked · waiting") instead of a save the server refuses.
   */
  requestOnly: LockedIdentityFieldKey[];
  /** Setnayan pre-created this shop for them (says why the name asks). */
  setUpBySetnayan: boolean;
  pendingCoverageSuggestion: PendingCoverageSuggestion | null;
  verify: VerifySummary;
  verifyMeasured: boolean;
  /**
   * 🧾 The three required papers, one row each (Today's step 5 — `lib/setup-papers.ts`). NULL when the application
   * read was refused — the step then says it could not load them, never "none sent".
   */
  papers: SetupPaper[] | null;
  /** Required papers in, of how many — the documents row's line ("1 of 3 in"). */
  docsIn: number;
  docsTotal: number;
  branch: {
    city: string | null;
    branchLocations: number;
    tier: string | null;
    hqLat: number | null;
    hqLng: number | null;
    reachKm: number;
    innerRadiusKm: number | null;
    outerRadiusKm: number | null;
    /** Null when the branches could not be read — said as such, never as "no branches". */
    branches: VendorBranchView[] | null;
    /** The live `vendor_additional_branch` price; null when unread or not sold to this shop — no figure shown. */
    branchFeePhp: number | null;
    branchPay: PayInfo;
    /** 🏬 The main shop is verified (`verification_state`), so a branch may be added (owner 8 Dec 2026); null when unread. */
    shopVerified: boolean | null;
    vendorProfileId: string;
    /** The open branch request's own papers, in the upload place's shape; undefined when unread, null when none. */
    branchRequestPapers: InlineDocsPayload | null | undefined;
    /** Verified — an unverified shop's 0 km says why. */
    isVerified?: boolean;
    /** The plan was read (false → Where you work says so, never a false 0 km). */
    tierMeasured?: boolean;
  };
  pay: { methods: VendorPaymentMethodRow[]; measured: boolean };
  /** 🔎 What Run Deep Search does for this shop now (`loadDeepSearchOffer` — the Deep Search page's own resolver).
   *  Null in the App Store / Play Store shell, which refuses Deep Search — no card there. */
  deepSearch: DeepSearchOffer | null;
  /** The last search, or that it could not be read. */
  lastDeepSearch: LastDeepSearch;
  /** 🗓 "On Setnayan since" — the shop row's `created_at` (read-only). */
  onSetnayanSince: string | null;
  logoUnavailable: boolean;
  progress: DetailsProgress;
  /**
   * 🎁 The shop came from Setnayan's own invite (prototype `supplier_personal_invite_2026-10-23` frame B4): the
   * staged rows read "from your invite". False when it did not — or when that could not be read (said nothing).
   */
  fromInvite?: boolean;
  /** The logo is in — the Name and logo row then stops asking for it. */
  hasLogo?: boolean;
};

type OwnRow = {
  tier_state?: string | null;
  tier_expires_at?: string | null;
  verification_state?: string | null;
  same_day_available?: boolean | null;
  social_feature_opt_out?: boolean | null;
  social_featured_at?: string | null;
  inner_radius_km?: number | null;
  outer_radius_km?: number | null;
  microsite_about?: string | null;
};

export async function loadDetailsData(
  supabase: SupabaseClient,
  profile: VendorProfileRow,
  /** Today's six setup steps mount parts of this list but never the Deep Search card — they skip its reads. */
  opts: { deepSearch?: boolean; /** The waiting asks, when the page read them for a Shop Manager too. */ corrections?: Promise<VendorCorrectionRequestRow[]> } = {},
): Promise<DetailsData> {
  const withDeepSearch = opts.deepSearch !== false;
  const vendorId = profile.vendor_profile_id;

  // 📍 `ownMeasured`: the plan behind Where you work's reach. Refused, the reach is NOT drawn as Free's 0 km (that
  // would tell a paying shop to get verified) — Where you work says the plan could not be read.
  let ownMeasured = true;
  const ownRead = (async (): Promise<OwnRow> => {
    try {
      const { data, error } = await supabase
        .from('vendor_profiles')
        .select(
          'tier_state, tier_expires_at, verification_state, same_day_available, social_feature_opt_out, social_featured_at, inner_radius_km, outer_radius_km, microsite_about',
        )
        .eq('vendor_profile_id', vendorId)
        .maybeSingle();
      // ⚠ Their plan, their switches, their travel distances. Refused, each reads as its default — the switches OFF,
      // ⚠ the distances "not set" — and the reason reaches the logs.
      if (error) {
        ownMeasured = false;
        logQueryError('VendorDetails.ownRow', error, { vendorId }, 'graceful_degrade');
      }
      return (data ?? {}) as OwnRow;
    } catch {
      ownMeasured = false;
      return {};
    }
  })();

  // The start date has its own guarded reader; it is one more column of the same row, read beside it.
  const startDateRead = fetchVendorBusinessStartDate(supabase, vendorId);

  let verifyMeasured = true;
  /** This login isn't the shop's owner: the papers are the owner's, so nothing about them is read or asked for here. */
  let papersAreTheOwners = false;
  // 📄 Papers renewal — the shop's renewal day, lapse and last approval, off its own self view (`readRenewalView`).
  const renewalRead = readRenewalView(supabase, vendorId);
  const appRead = fetchLatestApplication(supabase, vendorId).catch((err) => {
    papersAreTheOwners = err instanceof PapersAreTheOwners;
    if (!papersAreTheOwners) logQueryError('VendorDetails.latestApplication', err, { vendorId });
    verifyMeasured = false;
    return null;
  });
  const logoRead = (async () => {
    try {
      const url = profile.logo_url ? await displayUrlForStoredAsset(profile.logo_url) : null;
      return { map: profile.logo_url && url ? { [profile.logo_url]: url } : {}, unavailable: false };
    } catch (err) {
      logQueryError('VendorDetails.logoDisplayUrl', err, { vendorId, hasLogo: !!profile.logo_url });
      return { map: {} as Record<string, string>, unavailable: !!profile.logo_url };
    }
  })();
  const vocabRead = fetchVendorServicePickerVocab();
  const serviceLabelsRead = readServiceLabels();
  const correctionsRead = opts.corrections ?? fetchCorrectionRequests(supabase, { status: 'open', vendorProfileId: vendorId });
  const suggestionRead = fetchPendingSignupCoverageSuggestion(vendorId, profile.services ?? []).catch((err) => {
    logQueryError('VendorDetails.coverageSuggestion', err, { vendorId });
    return null;
  });
  const branchesRead = fetchVendorBranches(supabase, vendorId, createAdminClient()).catch((err) => {
    // Refused, the manager says it could not read them — never "no extra branches yet".
    logQueryError('VendorDetails.branches', err, { vendorId });
    return null;
  });
  // 🏬 The ONE open branch request's own papers (owner 8 Dec 2026), read through the shop's own RLS read of
  // `vendor_branch_papers` once the branches are in — the upload place draws them in branch mode.
  const branchRequestPapersRead = branchesRead.then((bs) => (bs ? readBranchRequestPapers(supabase, bs) : undefined));
  const branchPayRead = (async () => {
    const own = await ownRead;
    let branchFeePhp: number | null = null;
    let branchPay: PayInfo = { accounts: [], open: [] };
    // Only an Ultra shop's manager can BUY a branch (owner 2026-11-04 — Pro's are included, no fee), so only it pays
    // for the fee + rails reads.
    if (canBuyExtraBranches(own.tier_state ?? null)) {
      const [fee, settings] = await Promise.all([
        fetchBranchFeePhp(supabase).catch((err) => {
          logQueryError('VendorDetails.branchFee', err, { vendorId });
          return null;
        }),
        fetchPlatformSettings(supabase).catch((err) => {
          logQueryError('VendorDetails.platformSettings', err, { vendorId });
          return null;
        }),
      ]);
      branchFeePhp = fee;
      if (settings) branchPay = openRailDetails(settings);
    }
    return { branchFeePhp, branchPay };
  })();
  const payRead = fetchOwnPaymentMethodsMeasured(supabase, vendorId);
  // 🔎 Deep Search (Supplier dashboard v13 note 2): the same offer `/vendor-dashboard/deep-search` makes — it waits for
  // the plan + verification in the shop row above, and nothing else — and the last search, started with the rest.
  // 🔒 The App Store / Play Store shell refuses Deep Search (a web-only route — `lib/store-shell.ts`), so there
  // the card is not drawn and none of its reads run.
  const storeShellRead = isStoreShellRequest();
  // The two loaders log their own refusals (`logQueryError`) and say `measured: false` — nothing is swallowed here.
  const deepSearchRead = (async () => {
    const [own, storeShell] = await Promise.all([ownRead, storeShellRead]);
    if (storeShell || !withDeepSearch) return null;
    return loadDeepSearchOffer(supabase, createAdminClient(), {
      vendorProfileId: vendorId,
      tier: own.tier_state ?? null,
      tierExpiresAt: own.tier_expires_at ?? null,
      verification: own.verification_state ?? null,
    });
  })();
  const lastDeepSearchRead = (async (): Promise<LastDeepSearch> => {
    if ((await storeShellRead) || !withDeepSearch) return { measured: true, last: null };
    return loadLastDeepSearch(supabase, createAdminClient(), vendorId);
  })();
  const inviteRead = (async () => readClaimedTeamInvite(createAdminClient(), vendorId))().catch((err) => {
    // Unread → "from your invite" is simply not said; never a false claim.
    logQueryError('VendorDetails.claimedInvite', err, { vendorId }, 'graceful_degrade');
    return null;
  });

  // 🚫 The claim-word list (2 requests, in parallel with the rest) — the name and tagline notes draw from it.
  // Never throws: an unread list is logged where it is read and comes back `null` (the notes then wait for the save).
  const fairWordsRead = loadClaimWordsFor(vendorId);

  const [own, businessStartDate, app, logo, vocab, openCorrections, suggestion, branches, { branchFeePhp, branchPay }, pay, deepSearch, lastDeepSearch, fairWords, branchRequestPapers] =
    await Promise.all([
      ownRead,
      startDateRead,
      appRead,
      logoRead,
      vocabRead,
      correctionsRead,
      suggestionRead,
      branchesRead,
      branchPayRead,
      payRead,
      deepSearchRead,
      lastDeepSearchRead,
      fairWordsRead,
      branchRequestPapersRead,
    ]);
  const fromInvite = (await inviteRead) !== null;
  const canonicalLabels = await serviceLabelsRead;
  const serviceNames = ((profile.services ?? []) as string[]).map(
    (s) => vocab.serviceLabels?.[s] ?? serviceLabelOf(canonicalLabels, s),
  );


  const completion = businessProfileChecklist(profile);
  // 🔁 Approved papers, and the renewal is open: what is in and what is still asked for is read off the renewal, the same
  // papers the upload place draws (`loadInlineDocs`). The renewal day not read → nothing about the papers is claimed.
  const renewal = await renewalRead;
  if (app?.status === 'approved' && renewal === null) verifyMeasured = false;
  const renewalOpen = renewal !== null && renewalOpenOn(renewal);
  const uploads = (
    app?.status === 'approved' && renewalOpen
      ? seedRenewalDraft(app.doc_uploads as Record<string, unknown> | null, manilaDateKey(new Date()), app.application_id)
      : app?.status === 'rejected'
        ? // 📨 Sent back: the paper that needs a new copy is not in, so it is never "4 of 4" with a Submit under it.
          seedDraftAfterSendBack(app.doc_uploads as DocUploadMap)
        : (app?.doc_uploads ?? {})
  ) as DocUploadMap;
  const verify: VerifySummary = {
    // The shop's own state says when its papers are being checked, to the whole team.
    status: papersAreTheOwners ? (own.verification_state === 'pending_review' ? 'pending_review' : null) : ((app?.status as VerifySummary['status']) ?? null),
    ownersOnly: papersAreTheOwners,
    vendorComplete: countCompleteVendorSlots(uploads),
    vendorTotal: VENDOR_DOC_SLOTS.length,
    requiredIn: countCompleteRequiredSlots(uploads),
    requiredDocsIn: requiredDocsComplete(uploads),
    // A send-back that named its papers says its reason on those papers only (owner 2026-11-14, "Only the named one").
    decisionReason: sentBackSlotKeys(uploads).length > 0 ? null : ((app?.decision_reason as string | null) ?? null),
    measured: verifyMeasured,
    submitMissing: verificationSubmitMissing({ uploads }),
    renewal,
    renewalOpen,
    // 🎫 The ticket and place in line while the papers wait (owner 2 Dec 2026).
    queue: await readQueuePlace(app),
  };
  const requiredIn = verify.requiredIn;
  const isVerified = profile.public_visibility === 'verified';
  const lock = identityLockOf(profile);
  const tier = own.tier_state ?? null;

  const profileFields: ProfileFieldData = {
    business_name: profile.business_name ?? '',
    business_owner_name: profile.business_owner_name ?? '',
    hq_address: profile.hq_address ?? '',
    location_city: profile.location_city ?? '',
    hq_latitude: profile.hq_latitude ?? null,
    hq_longitude: profile.hq_longitude ?? null,
    contact_phone: profile.contact_phone ?? '',
    contact_email: profile.contact_email ?? '',
    in_business_since_year: profile.in_business_since_year ? String(profile.in_business_since_year) : '',
    fairWords,
    venue_width_m: profile.venue_width_m != null ? String(profile.venue_width_m) : '',
    venue_length_m: profile.venue_length_m != null ? String(profile.venue_length_m) : '',
    capacity_min: profile.capacity_min != null ? String(profile.capacity_min) : '',
    capacity_max: profile.capacity_max != null ? String(profile.capacity_max) : '',
    logo_url: profile.logo_url ?? null,
    logoFrame: readLogoFrame(profile),
    logoDisplayMap: logo.map,
    services: (profile.services ?? []) as string[],
    // 🔢 F-W1-03: counted as sign-up counts them — opening a shop writes the coarse key AND the leaf, so
    // `services.length` read "2 categories" for one.
    serviceCategoryCount: shopCategoryCount((profile.services ?? []) as string[], await getTaxonomy()),
    serviceLabels: vocab.serviceLabels,
    extraServiceLeaves: vocab.extraServiceLeaves,
    vendorProfileId: vendorId,
  };

  const progress = detailsProgress({
    checklist: completion.items,
    docs: {
      measured: verifyMeasured,
      ownersOnly: papersAreTheOwners,
      isVerified,
      status: verify.status,
      requiredIn,
      requiredTotal: REQUIRED_DOC_SLOT_KEYS.size,
    },
    payMethods: pay.measured ? pay.methods.length : null,
  });

  const about = own.microsite_about?.trim() || null;

  return {
    vendorId,
    businessName: profile.business_name ?? 'Your shop',
    slug: profile.business_slug ?? null,
    isVerified,
    tier,
    checklist: completion.items,
    profileComplete: completion.complete,
    fieldsLeft: profileGaps(completion).fieldsLeft,
    profileFields,
    serviceNames,
    businessStartDate,
    compatibleVenueSettings: profile.compatible_venue_settings ?? null,
    compatibleCeremonyTypes: profile.compatible_ceremony_types ?? null,
    venueType: profile.venue_type ?? null,
    tagline: profile.tagline,
    fairWords,
    website: profile.website,
    about,
    sameDayAvailable: own.same_day_available === true,
    visibilityMeasured: ownMeasured,
    socialFeatureOptOut: own.social_feature_opt_out === true,
    socialAlreadyFeatured: own.social_featured_at != null,
    openCorrections,
    requestOnly: lock.requestOnly,
    setUpBySetnayan: lock.setUpBySetnayan,
    pendingCoverageSuggestion: suggestion,
    verify,
    verifyMeasured,
    papers: setupPapers({ measured: verifyMeasured, status: (app?.status as string | null) ?? null, uploads }),
    docsIn: requiredIn,
    docsTotal: REQUIRED_DOC_SLOT_KEYS.size,
    branch: {
      city: profile.location_city ?? null,
      branchLocations: 1 + (branches ?? []).filter((b) => b.status === 'active').length,
      tier,
      hqLat: profile.hq_latitude ?? null,
      hqLng: profile.hq_longitude ?? null,
      // Reach is verification, never the plan (owner 2026-11-19): ∞ verified · 0 unverified.
      reachKm: reachCeilingKm(isVerified),
      innerRadiusKm: own.inner_radius_km ?? null,
      outerRadiusKm: own.outer_radius_km ?? null,
      branches,
      branchFeePhp,
      branchPay,
      isVerified,
      tierMeasured: ownMeasured,
      shopVerified: ownMeasured ? own.verification_state === 'verified' : null,
      vendorProfileId: vendorId,
      branchRequestPapers,
    },
    pay,
    deepSearch,
    lastDeepSearch,
    onSetnayanSince: profile.created_at ?? null,
    logoUnavailable: logo.unavailable,
    progress,
    fromInvite,
    hasLogo: Boolean(profile.logo_url),
  };
}

/**
 * 🏬 The open branch request's papers, in the ONE upload place's shape (`PaperUploadPlace`, branch mode). Its two
 * slots only; editable while a draft or sent back; the branch's confirmed address rides as `registered_address`, so
 * the pin card closes once the permit's address is the branch's. `undefined` = the read failed (said as such).
 */
async function readBranchRequestPapers(
  supabase: SupabaseClient,
  branches: VendorBranchView[],
): Promise<InlineDocsPayload | null | undefined> {
  const request = branchRequestOf(branches);
  if (!request) return null;
  const { data, error } = await supabase
    .from('vendor_branch_papers')
    .select('doc_uploads')
    .eq('branch_id', request.branch_id)
    .maybeSingle();
  if (error) {
    logQueryError('VendorDetails.branchPapers', error, { branchId: request.branch_id });
    return undefined;
  }
  const docMap = (((data as { doc_uploads?: unknown } | null)?.doc_uploads ?? {}) as DocUploadMap) ?? {};
  const waiting = request.review_state === 'waiting';
  return {
    applicationId: null,
    status: waiting ? 'pending_review' : 'draft',
    editable: !waiting,
    docMap,
    seedDisplayUrls: {},
    vendorComplete: BRANCH_PAPER_SLOTS.filter((k) => Boolean((docMap as Record<string, { r2_key?: unknown } | undefined>)[k]?.r2_key)).length,
    vendorTotal: BRANCH_PAPER_SLOTS.length,
    allComplete: branchPapersComplete(docMap),
    registrationNumberRaw: null,
    registrationNumberNeedsReview: false,
    identityValues: { registered_address: request.branch_address ?? null },
  };
}
