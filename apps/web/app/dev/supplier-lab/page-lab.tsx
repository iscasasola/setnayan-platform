/**
 * Your details · Your page · Your collections on fixture data (simpler supplier dashboard step 5) — the REAL screens,
 * the prototype's own three suppliers (`supplier_easy_dashboard_2026-10-14_fable.html`, moments 6 · 7 · 8: the parish,
 * the caterer, the studio). Drawn only by `/dev/supplier-lab` (404 in production).
 *
 *   ?s=details&who=parish|caterer|studio      Your details (the parish: 4 of 6 · left: documents · how clients pay you)
 *   ?s=details&invited=1[&asked=1]            🏷 a shop Setnayan set up: the name asks to change (asked = waiting)
 *   ?s=page&who=…                             Your page   (&draft=1 seeds a waiting change, as if one were made)
 *   ?s=collections&who=…                      Your collections (Shop › Gallery since v13)
 *   ?s=services&who=…[&fail=1]                🧰 Shop › Services (v13, S5): the pinned row's figures + one row per service
 *                                             with its tools; &fail=1 = the read refused — "—", never 0
 *   ?s=analytics[&shop=sample|new][&locked=1][&fail=1]  📈 Shop › Analytics — the carousel on fixture shops (`analytics-lab.tsx`)
 *   ?s=avatar                                 the account panel with the supplier's rows (press the avatar)
 *
 * Every editor posts its SHIPPED action; with no session each one refuses — nothing is written from here. The payment
 * surface reads the database itself, so the lab hands the fold a stand-in with the fixture's methods.
 */
import { shopCategoryCount } from '@/lib/shop-category-count';
import { fallbackSnapshot } from '@/lib/taxonomy-snapshot';
import { LAB_FAIR_WORDS } from '../lab-fair-words';
import { detailsProgress } from '@/lib/supplier-details';
import { vendorPaywallApplies } from '@/lib/vendor-feature-gate';
import { pageSavedFrom } from '@/lib/supplier-page-draft';
import { DEFAULT_MICROSITE } from '@/lib/vendor-microsite';
import type { CollectionsInput } from '@/lib/supplier-collections';
import type { VendorPaymentMethodRow } from '@/lib/vendor-payment-methods';
import { ShopSettingsRows } from '@/app/vendor-dashboard/shop/_components/shop-settings-rows';
import { VerifySection } from '@/app/vendor-dashboard/shop/_components/verify-section';
import { walletRowSubline, walletRowTitle } from '@/lib/shop-wallet';
import { formatPhp } from '@/lib/php';
import { DetailsScreen } from '@/app/vendor-dashboard/profile/_components/details-screen';
import type { DetailsData } from '@/app/vendor-dashboard/profile/details-data';
import { BranchPanel } from '@/app/vendor-dashboard/shop/_components/branch-panel';
import { reachCeilingKm } from '@/lib/vendor-service-radius';
import { ShopSegments } from '@/app/vendor-dashboard/shop/_components/shop-segments';
import { ShopServiceRows } from '@/app/vendor-dashboard/shop/_components/shop-service-rows';
import { servicesFigures, shopServiceRows, type ShopCardLite } from '@/lib/shop-services-summary';
import { galleryFigures, pageFigures } from '@/lib/shop-section-figures';
import { PageParts, type PageClientData } from '@/app/vendor-dashboard/website/_components/page-parts';
import { pagePlanLines } from '@/app/vendor-dashboard/website/page-data';
import { DomainManager } from '@/app/vendor-dashboard/website/_domain-manager';
import { CollectionsList } from '@/app/vendor-dashboard/collections/_components/collections-list';
import { GalleryMedia } from '@/app/vendor-dashboard/shop/_components/gallery-media';
import { SupplierThumbRow } from '@/app/vendor-dashboard/_components/supplier-thumb-row';
import { OpenFoldButton } from '@/app/vendor-dashboard/_components/open-fold-button';
import { AccountSwitcher } from '@/app/_components/account-switcher/account-switcher';
import { supplierAvatarRows } from '@/app/vendor-dashboard/_components/supplier-avatar-rows';
import { LabSeedDraft } from './lab-seed-draft';
import { AnalyticsLab } from './analytics-lab';
import { firstPlanWith, FIRST_PAID_SIZE, tierCaps, TIER_LABEL } from '@/lib/vendor-tier-caps';
import type { DeepSearchOffer, LastDeepSearch } from '@/lib/vendor-deep-search-offer';
import { shopBadgeTier, tierName } from '@/lib/badge-tiers';
import { BadgeEarnedLine } from '@/app/vendor-dashboard/_components/badge-earned-line';
import { badgePrintSvg } from '@/lib/shop-badge-print';
import { VERIFIED_PRINT_LABEL } from '@/lib/print-badges-v84';
import { VERIFIED_V84_SIDE, verifiedV84Svg } from '@/lib/verified-v84-art';
import { ShopBadgePill } from '@/app/_components/shop-badge-pill';
import { MILESTONE_THRESHOLDS } from '@/lib/service-card-record';
import { shopBadges, type ShopBadgeFacts, type TrackerFacts } from '@/lib/shop-badges';
import { ReviewReplies } from '@/app/vendor-dashboard/website/_components/review-replies';
import type { GuestReviewsRead } from '@/lib/guest-reviews';
import { setupPapers, type SetupPaper } from '@/lib/setup-papers';
import { DOC_SLOTS, REQUIRED_DOC_COUNT, REQUIRED_DOC_SLOT_KEYS } from '@/lib/vendor-verification';
import type { InlineDocsPayload } from '@/app/vendor-dashboard/shop/inline-docs-actions';
import { formatCount } from '@/lib/format-number';
import type { ReviewWithCouple } from '@/lib/reviews';
import { ServiceCardsLab } from './service-cards-lab';

/** 💬 The lab's two reviews for Page › Reviews and stories' reply-in-place list — one waiting, one answered. */
const LAB_REVIEWS: ReviewWithCouple[] = [
  { review_id: 'r1', public_id: 'S89R-LAB0000001', vendor_profile_id: 'lab', event_id: null, couple_user_id: null, rating_overall: 5, rating_communication: 5, rating_quality: 5, rating_value: 4, rating_on_time: 5, body: 'Beautiful ceremony, very organised.', vendor_reply: null, vendor_reply_at: null, created_at: '2026-10-20T08:00:00Z', booked_through_setnayan: true, via_vendor_import: false, couple_display_name: 'Reyes' },
  { review_id: 'r2', public_id: 'S89R-LAB0000002', vendor_profile_id: 'lab', event_id: null, couple_user_id: null, rating_overall: 4, rating_communication: 4, rating_quality: 5, rating_value: 4, rating_on_time: 4, body: 'They caught moments we never saw.', vendor_reply: 'Thank you — it was a joy to be there.', vendor_reply_at: '2026-10-02T08:00:00Z', created_at: '2026-10-01T08:00:00Z', booked_through_setnayan: false, via_vendor_import: true, couple_display_name: 'Cruz' },
];

/** ⭐ The lab's guest reviews (owner, 6 Nov) — one waiting for a reply, one answered. */
const LAB_GUEST_REVIEWS: GuestReviewsRead = {
  state: 'rows',
  stats: { count: 2, average: 4.5 },
  rows: [
    { review_id: 'g1', vendor_profile_id: 'lab', event_id: 'lab', service_id: null, rating_overall: 5, line: 'The flowers by the aisle were the first thing everyone photographed.', capture_id: null, shown_as: 'name', vendor_reply: null, vendor_reply_at: null, hidden_at: null, created_at: '2026-10-21T08:00:00Z', shown_name: 'Gabriel D.', service_title: 'Garden bridal bouquet' },
    { review_id: 'g2', vendor_profile_id: 'lab', event_id: 'lab', service_id: null, rating_overall: 4, line: null, capture_id: null, shown_as: 'initials', vendor_reply: 'Salamat po!', vendor_reply_at: '2026-10-22T08:00:00Z', hidden_at: null, created_at: '2026-10-21T09:00:00Z', shown_name: 'M. S.', service_title: null },
  ],
};

export const PAGE_LAB_STATES = ['details', 'page', 'collections', 'avatar', 'badge-today', 'badge-tiers', 'services', 'analytics', 'service-cards'] as const;
export type PageLabState = (typeof PAGE_LAB_STATES)[number];
type Who = 'parish' | 'caterer' | 'studio';

type Fixture = {
  name: string;
  owner: string;
  services: string[];
  labels: Record<string, string>;
  city: string;
  address: string;
  phone: string;
  email: string;
  since: number;
  verified: boolean;
  docsIn: number;
  status: DetailsData['verify']['status'];
  pay: { label: string; provider: string }[];
  about: string;
  outerKm: number | null;
  tier: string;
  rating: number;
  reviews: number;
  photos: number;
  videos: number;
  collections: CollectionsInput;
};

const FIX: Record<Who, Fixture> = {
  parish: {
    name: 'San Agustin Parish',
    owner: 'Fr. Ramon Cruz',
    services: ['church'],
    labels: { church: 'Church · wedding venue' },
    city: 'Intramuros, Manila',
    address: 'General Luna St, Intramuros, Manila',
    phone: '0917 555 4421',
    email: 'parish@sanagustin.ph',
    since: 1607,
    verified: false,
    docsIn: 1,
    status: 'draft',
    pay: [],
    about: 'A 16th-century church. Weddings Monday to Saturday.',
    outerKm: null,
    tier: 'free',
    rating: 4.9,
    reviews: 12,
    photos: 6,
    videos: 0,
    collections: {
      page: { photos: 6, videos: 0, shown: true },
      cards: { cards: 2, photos: 5, videos: 0 },
      albums: { photos: 0, events: 0 },
      own: { items: 0 },
      delivered: { couples: 0, items: 0 },
      instagram: { configured: true, connected: false, posts: 0, shown: 0 },
      moodboard: { allowed: false, looks: 0, declined: 0 },
    },
  },
  caterer: {
    name: "Tita Nena's Catering",
    owner: 'Nena Bautista',
    services: ['catering'],
    labels: { catering: 'Caterer · buffet' },
    city: 'Tagaytay',
    address: 'Aguinaldo Hwy, Tagaytay',
    phone: '0918 555 2210',
    email: 'nena@gmail.com',
    since: 2014,
    verified: true,
    docsIn: REQUIRED_DOC_COUNT,
    status: 'approved',
    pay: [
      { label: 'GCash', provider: 'GCash' },
      { label: 'BDO', provider: 'BDO' },
    ],
    about: 'Home-style Filipino buffet since 2014.',
    outerKm: 30,
    tier: 'solo',
    rating: 4.7,
    reviews: 19,
    photos: 14,
    videos: 1,
    collections: {
      page: { photos: 14, videos: 1, shown: true },
      cards: { cards: 1, photos: 6, videos: 0 },
      albums: { photos: 48, events: 3 },
      own: { items: 24 },
      delivered: { couples: 2, items: 5 },
      instagram: { configured: true, connected: true, posts: 60, shown: 12 },
      moodboard: { allowed: false, looks: 0, declined: 0 },
    },
  },
  studio: {
    name: 'Lumina Studio',
    owner: 'Paolo Reyes',
    services: ['photo_video', 'same_day_edit'],
    labels: { photo_video: 'Photo & video studio', same_day_edit: 'Same-day edit' },
    city: 'Makati',
    address: 'Legazpi Village, Makati',
    phone: '0917 555 8800',
    email: 'hello@lumina.ph',
    since: 2019,
    verified: true,
    docsIn: REQUIRED_DOC_COUNT,
    status: 'approved',
    pay: [
      { label: 'BDO', provider: 'BDO' },
      { label: 'GCash', provider: 'GCash' },
    ],
    about: 'Documentary wedding films and stills since 2019.',
    outerKm: 50,
    tier: 'pro',
    rating: 4.8,
    reviews: 31,
    photos: 24,
    videos: 4,
    collections: {
      page: { photos: 24, videos: 4, shown: true },
      cards: { cards: 3, photos: 15, videos: 2 },
      albums: { photos: 312, events: 9 },
      own: { items: 95 },
      delivered: { couples: 9, items: 14 },
      instagram: { configured: true, connected: true, posts: 30, shown: 24, postsAtLeast: true },
      moodboard: { allowed: true, looks: 18, declined: 1 },
    },
  },
};

/** 🔎 The Deep Search card's offer, as `loadDeepSearchOffer` would answer for this plan (nothing run yet this month). */
function labDeepSearchOffer(tier: string, verified: boolean): DeepSearchOffer {
  // Lab fixture (dev-only route): the paid plans include a month's searches (owner 2026-11-22) — never sold; the
  // allowance is a sample, never read by a real page.
  const included = tier === 'solo' || tier === 'pro' || tier === 'enterprise';
  return {
    verified,
    included,
    eligible: verified && included,
    tier,
    allowance: included ? { read: true, perMonth: 1, used: 0, left: 1, resetsAtIso: '2026-12-10T05:00:00.000Z' } : { read: false },
  };
}

/** The studio ran one search (its PDF is offered); the caterer never has; the parish is not verified. */
function labLastDeepSearch(who: Who): LastDeepSearch {
  if (who !== 'studio') return { measured: true, last: null };
  return {
    measured: true,
    last: {
      usedAt: '2026-10-20T03:00:00Z',
      status: 'complete',
      dossierId: 1,
      createdAt: '2026-10-20T03:00:00Z',
      dossier: {
        business_summary: 'Documentary wedding films and stills, Makati.',
        detected_services: ['Wedding film', 'Same-day edit', 'Photo coverage', 'Prenup shoot'],
        price_signals: [{ label: 'Full-day film', price: 'PHP 85,000', source_url: null }],
        web_presence: [{ platform: 'Instagram', url: null, note: '4,120 followers' }],
        ads_findings: null,
        consistency_flags: ['An old phone number on a 2023 listing'],
        category_match: 'match',
        confidence: 'high',
      },
    },
  };
}

function detailsFixture(who: Who): DetailsData {
  const f = FIX[who];
  const checklist = [
    { key: 'logo', label: 'Logo', surface: 'profile' as const, ok: true },
    { key: 'business_name', label: 'Shop name', surface: 'profile' as const, ok: true },
    { key: 'business_owner_name', label: 'Owner name', surface: 'profile' as const, ok: true },
    { key: 'maps_pin', label: 'Address', surface: 'profile' as const, ok: true },
    { key: 'contact_phone', label: 'Phone', surface: 'profile' as const, ok: true },
    { key: 'contact_email', label: 'Email', surface: 'profile' as const, ok: true },
    { key: 'in_business_since_year', label: 'In business since', surface: 'profile' as const, ok: true },
    { key: 'services', label: 'Services covered', surface: 'profile' as const, ok: true },
  ];
  const methods = f.pay.map(
    (p, i) =>
      ({
        payment_method_id: `pm-${i}`,
        method_type: 'bank',
        label: p.label,
        provider: p.provider,
      }) as unknown as VendorPaymentMethodRow,
  );
  const verify: DetailsData['verify'] = {
    status: f.status,
    vendorComplete: f.docsIn,
    vendorTotal: 8,
    requiredIn: Math.min(f.docsIn, REQUIRED_DOC_COUNT),
    requiredDocsIn: f.docsIn >= REQUIRED_DOC_COUNT,
    decisionReason: null,
    submitMissing: f.docsIn >= REQUIRED_DOC_COUNT ? [] : [`the ${formatCount(REQUIRED_DOC_COUNT)} required documents`],
  };
  return {
    vendorId: `lab-${who}`,
    businessName: f.name,
    slug: who,
    isVerified: f.verified,
    tier: f.tier,
    checklist,
    profileComplete: true,
    fieldsLeft: 0,
    profileFields: {
      business_name: f.name,
      business_owner_name: f.owner,
      hq_address: f.address,
      location_city: f.city,
      hq_latitude: 14.5547,
      hq_longitude: 121.0244,
      contact_phone: f.phone,
      contact_email: f.email,
      in_business_since_year: String(f.since),
      fairWords: LAB_FAIR_WORDS,
      venue_width_m: '',
      venue_length_m: '',
      capacity_min: '',
      capacity_max: '',
      logo_url: null,
      logoDisplayMap: {},
      services: f.services,
      // F-W1-03: counted by the REAL helper over the lab's own services (never a typed number).
      serviceCategoryCount: shopCategoryCount(f.services, fallbackSnapshot()),
      serviceLabels: f.labels,
      extraServiceLeaves: [],
      vendorProfileId: `lab-${who}`,
    },
    serviceNames: f.services.map((k: string) => f.labels?.[k] ?? k),
    businessStartDate: null,
    compatibleVenueSettings: null,
    compatibleCeremonyTypes: null,
    venueType: who === 'parish' ? 'church' : null,
    tagline: null,
    fairWords: LAB_FAIR_WORDS,
    website: null,
    about: f.about,
    sameDayAvailable: false,
    visibilityMeasured: true,
    socialFeatureOptOut: false,
    socialAlreadyFeatured: false,
    openCorrections: [],
    requestOnly: ['business_slug'],
    setUpBySetnayan: false,
    pendingCoverageSuggestion: null,
    verify,
    verifyMeasured: true,
    papers: labPapers(verify.status, f.docsIn),
    docsIn: f.docsIn,
    docsTotal: REQUIRED_DOC_COUNT,
    branch: {
      city: f.city,
      branchLocations: 1,
      tier: f.tier,
      hqLat: 14.5547,
      hqLng: 121.0244,
      // The verification ceiling (∞ verified · 0 unverified) — reach is not a plan allowance (owner 2026-11-19).
      reachKm: reachCeilingKm(f.verified),
      innerRadiusKm: f.outerKm ? 10 : null,
      outerRadiusKm: f.outerKm,
      isVerified: f.verified,
      tierMeasured: true,
      branches: [],
      branchFeePhp: 0,
      branchPay: { accounts: [], open: [] } as unknown as DetailsData['branch']['branchPay'],
      shopVerified: f.verified,
      vendorProfileId: 'lab-shop',
      branchRequestPapers: null,
    },
    pay: { methods, measured: true },
    deepSearch: labDeepSearchOffer(f.tier, f.verified),
    lastDeepSearch: labLastDeepSearch(who),
    onSetnayanSince: '2026-10-03T02:00:00Z',
    logoUnavailable: false,
    progress: detailsProgress({
      checklist,
      docs: { measured: true, isVerified: f.verified, status: f.status, requiredIn: f.docsIn, requiredTotal: REQUIRED_DOC_COUNT },
      payMethods: methods.length,
    }),
  };
}

/**
 * 🎁 A shop fresh from Setnayan's personal invite (prototype `supplier_personal_invite_2026-10-23` frame B4): the
 * admin staged the name, the category and the email; nothing else is in yet. `?s=details&invited=1`.
 */
/**
 * 🧰 A NEW SHOP, for Today's six steps (`?easy=setup`, owner 2026-10-28): fresh from the invite (B4) — name and email
 * in, the rest to do; `docs` sets how its papers stand (none · checking · fix, with the admin's reason).
 */
/** 🧾 How the lab's papers stand (`&docs=`): none · some (one uploaded, a draft) · checking · fix · unread (the read refused). */
export type LabDocs = 'none' | 'some' | 'checking' | 'fix' | 'unread';

/** The lab's required papers — the first `n` on file, read by the SAME rule the page uses (`setupPapers`). */
/** A lab paper's stored ref — the shape `/api/upload` writes (`<prefix>/<uuid>-<file name>`): the first is a photo, the rest PDFs. */
const labPaperRef = (key: string, i: number) =>
  `r2://vendor-verification/vendors/lab-invited/verification/${key}/0b7d2c4e-5f61-4a8b-9c3d-2e1f0a9b8c7d-${i === 0 ? 'dti-certificate.jpg' : `${key}.pdf`}`;
const LAB_PAPER_KEYS = DOC_SLOTS.filter((s) => REQUIRED_DOC_SLOT_KEYS.has(s.key)).map((s) => s.key);
/** The lab's preview for the photo paper (a public image — the lab signs nothing). */
export const LAB_PAPER_URLS: Record<string, string> = { [labPaperRef(LAB_PAPER_KEYS[0] ?? '', 0)]: '/placeholders/vendor.webp' };

export function labPapers(status: string | null, n: number, measured = true): SetupPaper[] | null {
  const uploads = Object.fromEntries(LAB_PAPER_KEYS.slice(0, n).map((k, i) => [k, { r2_key: labPaperRef(k, i) }]));
  return setupPapers({ measured, status, uploads });
}

/**
 * 🧾 The lab's papers as Today's ONE upload place reads them (`SetupPaperPlace` → `PaperUploadPlace`, 15 Nov 2026) —
 * the same `InlineDocsPayload` `loadInlineDocs` returns, built from the same first-`n` refs as `labPapers`.
 */
export function labPaperPayload(docs: LabDocs = 'none'): InlineDocsPayload {
  const status = docs === 'checking' ? 'pending_review' : docs === 'fix' ? 'rejected' : docs === 'some' ? 'draft' : null;
  const n = docs === 'some' ? 1 : docs === 'checking' ? REQUIRED_DOC_COUNT : 0;
  const docMap = Object.fromEntries(LAB_PAPER_KEYS.slice(0, n).map((k, i) => [k, { r2_key: labPaperRef(k, i) }]));
  return {
    applicationId: status ? 'lab-application' : null,
    status: status as InlineDocsPayload['status'],
    editable: status !== 'pending_review',
    docMap: docMap as InlineDocsPayload['docMap'],
    seedDisplayUrls: LAB_PAPER_URLS,
    vendorComplete: n,
    vendorTotal: REQUIRED_DOC_COUNT,
    allComplete: n >= REQUIRED_DOC_COUNT,
    registrationNumberRaw: null,
    registrationNumberNeedsReview: false,
    identityValues: {},
  };
}

export function labSetupDetails(docs: LabDocs = 'none', stage: 'fresh' | 'details' = 'fresh'): DetailsData {
  const d = invitedDetailsFixture();
  const checklist = stage === 'details' ? d.checklist.map((i) => ({ ...i, ok: true })) : d.checklist;
  const status = docs === 'checking' ? 'pending_review' : docs === 'fix' ? 'rejected' : docs === 'some' ? 'draft' : null;
  const n = docs === 'none' || docs === 'unread' ? 0 : docs === 'some' ? 1 : docs === 'fix' ? 3 : REQUIRED_DOC_COUNT;
  return {
    ...d,
    checklist,
    profileComplete: stage === 'details',
    fieldsLeft: checklist.filter((i) => !i.ok && i.key !== 'logo').length,
    docsIn: n,
    verifyMeasured: docs !== 'unread',
    papers: labPapers(status, n, docs !== 'unread'),
    verify: {
      ...d.verify,
      status: status as DetailsData['verify']['status'],
      requiredIn: n,
      requiredDocsIn: docs === 'checking',
      decisionReason: docs === 'fix' ? 'The BIR 2303 photo is cut off at the bottom — upload the whole page.' : null,
    } as DetailsData['verify'],
  };
}

function invitedDetailsFixture(asked = false): DetailsData {
  const base = detailsFixture('caterer');
  const has = new Set(['business_name', 'contact_email', 'services']);
  const checklist = base.checklist.map((i) => ({ ...i, ok: has.has(i.key) }));
  return {
    ...base,
    vendorId: 'lab-invited',
    businessName: 'Tita Nena’s Catering',
    isVerified: false,
    tier: 'pro',
    checklist,
    profileComplete: false,
    fieldsLeft: checklist.filter((i) => !i.ok && i.key !== 'logo').length,
    profileFields: {
      ...base.profileFields,
      business_name: 'Tita Nena’s Catering',
      business_owner_name: '',
      hq_address: '',
      location_city: '',
      contact_phone: '',
      contact_email: 'nena@gmail.com',
      in_business_since_year: '',
      services: ['catering'],
      serviceLabels: { catering: 'Catering' },
      vendorProfileId: 'lab-invited',
    },
    serviceNames: ['Catering'],
    about: null,
    docsIn: 0,
    pay: { methods: [], measured: true },
    verify: { ...base.verify, status: null, vendorComplete: 0, requiredIn: 0, requiredDocsIn: false } as DetailsData['verify'],
    progress: detailsProgress({
      checklist,
      docs: { measured: true, isVerified: false, status: null, requiredIn: 0, requiredTotal: REQUIRED_DOC_COUNT },
      payMethods: 0,
    }),
    fromInvite: true,
    hasLogo: false,
    // 🏷 Setnayan set this shop up (owner 2026-10-29): the name it typed changes by request; the blank address is
    // hers to create. `&asked=1` — a name change already waiting on Setnayan.
    requestOnly: ['business_slug', 'business_name'],
    setUpBySetnayan: true,
    openCorrections: asked
      ? [
          {
            id: 1,
            public_id: 'S89C-LABASKED01',
            vendor_profile_id: 'lab-invited',
            field_key: 'business_name',
            current_value: 'Tita Nena’s Catering',
            requested_value: 'Tita Nena’s Kitchen',
            note: null,
            status: 'open',
            created_at: '2026-10-29T01:00:00Z',
            resolved_at: null,
            resolved_by: null,
          },
        ]
      : [],
  };
}

/** The site's own sample wedding photos (public/realstories) — the lab's portfolio. */
const SAMPLE_PHOTOS = [
  '/realstories/jack-jill-g1.jpg',
  '/realstories/john-jane-g2.jpg',
  '/realstories/maria-juan-g1.jpg',
  '/realstories/sofia-reyes-c1.jpg',
  '/realstories/jack-jill-g3.jpg',
  '/realstories/maria-juan-g3.jpg',
];

/** 🏅 The badges' lab facts — the caterer sits at 96 of 100 (the prototype's frame), the studio has just reached 50,
 *  the parish is not verified yet and has no completed events. */
const LAB_BADGE_EVENTS: Record<Who, { events: number; unreviewed: number; awards: string[] }> = {
  parish: { events: 0, unreviewed: 0, awards: [] },
  caterer: { events: 96, unreviewed: 3, awards: [] },
  studio: { events: 50, unreviewed: 2, awards: ["Setnayan's Top Pick"] },
};
/* 🏅 The facts the earned line reads, per lab case: Verified alone (the owner’s live shot) · a 50-event milestone. */
const EARNED_FACTS: Record<string, ShopBadgeFacts> = {
  verified: { verified: true, completedEvents: 0, trusted: null, inBusinessSinceYear: null, awards: [], nowYear: 2026 },
  milestone: { verified: true, completedEvents: 50, trusted: null, inBusinessSinceYear: null, awards: [], nowYear: 2026 },
};

/** 🏅 The lab's award queue, from its facts: Verified, and the Completed bookings tier its events reach (no session). */
function labAwardsUrl(f: { verified: boolean; completedEvents: number | null }): string {
  const queue: Array<{ kind: 'seal' | 'badge'; key: string; title: string; earnedAt: string }> = [];
  if (f.verified) queue.push({ kind: 'seal', key: 'verified', title: 'SETNAYAN Verified', earnedAt: '2026-11-01T00:00:00Z' });
  const tier = shopBadgeTier('completed_bookings', f.completedEvents);
  if (tier) queue.push({ kind: 'badge', key: `completed_bookings:${tier}`, title: `${tierName(tier)} Completed bookings`, earnedAt: '2026-11-10T00:00:00Z' });
  return `data:application/json,${encodeURIComponent(JSON.stringify({ queue }))}`;
}

/** The earned line exactly as Today mounts it (above the screen), its facts and print file handed in as data: URIs —
 *  `?s=clear&earned=verified|milestone` (page.tsx's Today states). Lives here, beside `badge-today`, so the lab's one
 *  print-file draw stays in one file (lib/every-logo-plays.test.ts's STILL entry for this file). */
/** The Today line's one print file (it saves only Setnayan Verified): the REAL badge file, v84 art, as a data: URI. */
function labVerifiedFile(verified: boolean): Record<string, string> {
  if (!verified) return {};
  const art = { badge: { kind: 'verified' as const, key: 'verified' as const, label: VERIFIED_PRINT_LABEL }, w: VERIFIED_V84_SIDE, h: VERIFIED_V84_SIDE, svg: verifiedV84Svg({ uid: 'labv', size: VERIFIED_V84_SIDE, word: false }), png: null };
  return { verified: `data:image/svg+xml;base64,${Buffer.from(badgePrintSvg([art])).toString('base64')}` };
}

export function LabEarnedLine({ which }: { which: string }) {
  const facts = EARNED_FACTS[which];
  if (!facts) return null;
  const files = labVerifiedFile(facts.verified);
  return (
    <BadgeEarnedLine
      factsUrl={`data:application/json,${encodeURIComponent(JSON.stringify({ vendorId: `lab-earned-${which}`, facts }))}`}
      awardsUrl={labAwardsUrl(facts)}
      labFiles={files}
    />
  );
}

export function labBadgeFacts(who: Who): TrackerFacts {
  const f = FIX[who];
  const b = LAB_BADGE_EVENTS[who];
  return {
    verified: f.verified,
    completedEvents: b.events,
    trusted: { trusted_avg_rating: f.rating, trusted_review_count: f.reviews },
    inBusinessSinceYear: f.since,
    awards: b.awards,
    nowYear: 2026,
    unreviewed: b.unreviewed,
  };
}

function pageFixture(who: Who): PageClientData {
  const f = FIX[who];
  const portfolio = SAMPLE_PHOTOS.map((url, i) => ({ key: `p${i}`, url }));
  const services = f.services.map((key) => ({ key, label: f.labels[key] ?? key }));
  return {
    vendorId: `lab-${who}`,
    businessName: f.name,
    publicPath: `/${who}`,
    displayHost: 'www.setnayan.com',
    live: f.verified,
    visible: true,
    isVerified: f.verified,
    kindWord: services[0]?.label ?? null,
    whereLine: f.outerKm ? `${f.city} · travels up to ${f.outerKm} km` : `${f.city} · couples come to you`,
    yearsLabel: `${2026 - f.since} yrs in business`,
    rating: f.rating,
    reviewCount: f.reviews,
    reviewTotals: { hosts: f.reviews, guests: 0 },
    saved: pageSavedFrom(
      { ...DEFAULT_MICROSITE, about: f.about, featuredServiceIds: f.services.slice(0, 1) },
      f.services,
      portfolio.map((p) => p.key),
    ),
    services,
    portfolio,
    photoCount: f.photos,
    videoCount: f.videos,
    reviews: [
      { id: 'r1', label: 'Reyes · “Beautiful ceremony, very organised.”' },
      { id: 'r2', label: 'Cruz · “They caught moments we never saw.”' },
    ],
    stories: who === 'studio' ? [{ id: 's1', label: 'Ana & Miguel — Tagaytay · Mar 2026' }] : [],
    // The same question the real page asks — false for every plan while the owner's switch is off.
    personalizeAsks: vendorPaywallApplies(f.tier !== 'free'),
    proAsks: vendorPaywallApplies(f.tier === 'pro'),
    addressAsks: vendorPaywallApplies(tierCaps(f.tier).customWebsiteName),
    addressPlan: TIER_LABEL[firstPlanWith((c) => c.customWebsiteName) ?? 'pro'],
    proPartsPlan: TIER_LABEL[firstPlanWith((c) => c.premiumPage) ?? 'pro'],
    personalizePlan: TIER_LABEL[FIRST_PAID_SIZE],
    storeShell: false,
    plans: pagePlanLines(),
    fairWords: LAB_FAIR_WORDS,
  };
}

/**
 * 💳 `&port=48|50|spend|short|unread` on collections — the portfolio priced by the free room, then the shop wallet
 * (frames port-48 · port-50 · port-spend · F3 · F1). Fake refs with flat tile images; nothing is stored.
 */
/** 🧰 The lab shops' services and cards (v13 S5) — two services for the caterer, one with no card yet for the parish. */
function labServiceRows(who: Who) {
  const card = (id: string, cov: number | null, category: string, price: number, on = true): ShopCardLite => ({
    vendor_service_id: id,
    coverage_id: cov,
    category,
    is_active: on,
    starting_price_php: price,
  });
  const fx: Record<Who, { cov: { id: number; canonical_service: string }[]; cards: ShopCardLite[]; labels: Record<string, string> }> = {
    parish: {
      cov: [
        { id: 1, canonical_service: 'reception' },
        { id: 2, canonical_service: 'officiants' },
      ],
      cards: [card('c1', 1, 'church', 25_000), card('c2', 1, 'church', 38_000, false)],
      labels: { reception: 'Church wedding', officiants: 'Officiant' },
    },
    caterer: {
      cov: [
        { id: 1, canonical_service: 'catering' },
        { id: 2, canonical_service: 'cake' },
      ],
      cards: [card('c1', 1, 'catering', 45_000), card('c2', 1, 'catering', 65_000), card('c3', 1, 'catering', 95_000), card('c4', 2, 'cake', 8_500, false)],
      labels: { catering: 'Catering', cake: 'Wedding cake' },
    },
    studio: {
      cov: [{ id: 1, canonical_service: 'photographer' }],
      cards: [card('c1', 1, 'photographer', 55_000)],
      labels: { photographer: 'Photo & video' },
    },
  };
  const f = fx[who];
  return shopServiceRows(f.cov, f.cards, (cs) => f.labels[cs] ?? cs);
}

function labPortfolio(who: string, port: string | undefined) {
  // One flat 1×1 PNG stands in for every photo (a still raster — never an SVG, which would read as a logo draw).
  const tile = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGO4dm4fAATgAmPxoKUWAAAAAElFTkSuQmCC';
  const ref = (k: string) => `r2://setnayan-media/vendors/lab-${who}/portfolio/${k}.jpg`;
  const count = port === '48' || port === 'unread' ? 48 : port ? 50 : 0;
  const refs = Array.from({ length: count }, (_, i) => ref(`p${i}`));
  const picked = port === 'spend' || port === 'short' ? ['n1', 'n2', 'n3'].map(ref) : undefined;
  const displayMap = Object.fromEntries([...refs, ...(picked ?? [])].map((r) => [r, tile]));
  const walletBalance = port === 'unread' ? null : port === 'short' ? 1 : 128;
  return { refs, picked, displayMap, walletBalance };
}

export function PageLab({ state, who: rawWho, draft, invited = false, asked = false, port, fail = false, gear = false, domains = false, shop, win, locked = false, none = false }: { state: PageLabState; /** 🏷 `&none=1` on service-cards — a shop with no cards yet. */ none?: boolean; /** 🔒 `&locked=1` on analytics — an unverified shop: counts only + the shared lock (Build 6 Lane I). */ locked?: boolean; /** 📈 `&shop=setnaprod|sample|new` on analytics. */ shop?: string; /** 📈 `&win=12` on analytics — the 12-month window open first. */ win?: string; who?: string; draft?: boolean; /** 🌐 `&domains=1` on page — two own addresses on the list (one live, one waiting), for the swipe-to-delete rows (2026-11-03). */ domains?: boolean; /** ⚙ `&gear=1` on details — the Shop ⚙'s sheet open (2026-10-31). */ gear?: boolean; /** A refused read — the figures say "—", never 0. */ fail?: boolean; /** 🎁 `&invited=1` on details — fresh from a personal invite (B4). */ invited?: boolean; /** 🏷 `&asked=1` with invited — a name change waiting. */ asked?: boolean; port?: string }) {
  const who: Who = rawWho === 'caterer' || rawWho === 'studio' ? rawWho : 'parish';
  if (state === 'badge-tiers') {
    /* 🏅 Every step's pill (the material climbs) on a light and a dark ground, and the Verified pill on the four
       grounds of the approved prototype — the side-by-side sheet for pill.png and tiers.png. */
    const step = (n: number) => shopBadges({ verified: false, completedEvents: n, trusted: null, inBusinessSinceYear: null, awards: [], nowYear: 2026 })[0]!;
    const verified = shopBadges({ verified: true, completedEvents: null, trusted: null, inBusinessSinceYear: null, awards: [], nowYear: 2026 })[0]!;
    return (
      <div className="min-h-screen space-y-6 bg-cream p-4 text-ink" data-lab-badge-tiers="">
        <div className="flex flex-wrap items-center gap-3" data-lab-grounds="">
          {(['light', 'dark', 'colour', 'white'] as const).map((g) => (
            <div key={g} className="rounded-2xl p-4" style={{ background: g === 'dark' ? '#151312' : g === 'colour' ? '#1f3a2c' : g === 'white' ? '#fff' : '#F7F2E8' }}>
              <ShopBadgePill badge={verified} ground={g} size="md" />
            </div>
          ))}
        </div>
        {(['light', 'dark'] as const).map((g) => (
          <div key={g} className="flex flex-wrap items-center gap-x-3 gap-y-6 rounded-2xl p-4 pt-6" style={{ background: g === 'dark' ? '#151312' : '#F7F2E8' }} data-lab-tiers={g}>
            {MILESTONE_THRESHOLDS.map((n) => (
              <ShopBadgePill key={n} badge={step(n)} ground={g} size="sm" />
            ))}
          </div>
        ))}
      </div>
    );
  }
  if (state === 'badge-today') {
    /* 🏅 The Today line (`badge-earned-line.tsx`) on lab facts: its facts and its print file are handed in as data:
       URIs, so nothing leaves the machine and Save to print saves the REAL outlined file for this lab shop. */
    const bf = labBadgeFacts(who);
    const files = labVerifiedFile(bf.verified);
    return (
      <div className="min-h-screen bg-cream px-4 pt-4 text-ink" data-lab-badge-today="">
        <BadgeEarnedLine
          factsUrl={`data:application/json,${encodeURIComponent(JSON.stringify({ vendorId: `lab-${who}`, facts: bf }))}`}
          awardsUrl={labAwardsUrl(bf)}
          labFiles={files}
        />
        <p className="text-[13px] text-ink/60">Today&rsquo;s rows continue below.</p>
      </div>
    );
  }
  if (state === 'service-cards') {
    /* 🏷 THE SERVICE CARDS TAB (five tabs, owner 1 Dec 2026): the page's REAL pieces — title + ⚙, the list rows
       (the couple's own card + its row, `ServiceCardItem`), the empty state, the thumb row's Add — over SAMPLE cards.
       The page itself reads through `VendorServicesManager`; this draws the same parts with no database. */
    return <ServiceCardsLab empty={none} />;
  }
  if (state === 'services') {
    const rows = fail ? null : labServiceRows(who);
    return (
      <section className="mx-auto w-full max-w-3xl space-y-4 px-4 pb-32 pt-4 sm:px-6" data-lab-shop-services="">
        <ShopSegments on="services" figures={servicesFigures(rows)} />
        {/* 🎟 Each service's claim scanner — the first two are on (Once), the rest Off (lab only; nothing saves). ✍ The first
            carries the supplier's one line on the guest's stub; the second has none yet (an empty field with its counter). */}
        <ShopServiceRows
          rows={rows}
          scan={rows ? new Map(rows.flatMap((r, i) => (r.coverageId != null ? [[r.coverageId, { enabled: i <= 1, mode: 'once' as const, stubLine: i === 0 ? 'Same-day edit on screen' : null }] as const] : []))) : null}
        />
        <p className="text-[13px] text-ink/55" data-lab-stand-in="cards">
          The cards list (the shipped services manager) draws here — it reads the database itself.
        </p>
      </section>
    );
  }
  if (state === 'analytics') {
    /* 📈 The real "Analytics, growing" screen on the approved prototype's fixture shops (`analytics-lab.tsx`). */
    return <AnalyticsLab shop={shop} fail={fail} locked={locked} />;
  }
  if (state === 'avatar') {
    return (
      <div className="flex justify-end p-4" data-lab-avatar="">
        <AccountSwitcher
          data={{
            userId: 'lab',
            displayName: 'Paolo Reyes',
            email: 'hello@lumina.ph',
            isAnonymous: false,
            photoUrl: null,
            events: [],
            eventsMeasured: true,
            context: { hasVendor: true, vendorName: FIX[who].name, isAdmin: false, canOpenShop: false, shops: [] },
          }}
          shopRows={supplierAvatarRows()}
        />
      </div>
    );
  }
  if (state === 'details') {
    const d = invited ? invitedDetailsFixture(asked) : detailsFixture(who);
    return (
      <DetailsScreen
        d={d}
        gearBody={
          gear ? (
            <ShopSettingsRows
              planLine="Supplier Plus · Papic credits · receipts"
              wallet={{ title: walletRowTitle(fail ? null : 128), line: fail ? walletRowSubline({ balance: null, pendingPack: null }, formatPhp) : 'Portfolio and any event · packs you bought' }}
              plan={
                <p className="text-sm text-ink/60" data-lab-stand-in="plan">
                  The Plan screen draws here — your plan, what it gives you, receipts (it reads the database itself; see
                  /dev/supplier-plan-lab?s=plan for the same screen on fixtures).
                </p>
              }
              team={
                <p className="text-sm text-ink/60" data-lab-stand-in="team">
                  The Helpers screen draws here (it reads the database itself; see /dev/supplier-plan-lab?s=helpers).
                </p>
              }
              docs={{
                isVerified: d.isVerified,
                docsIn: d.docsIn,
                docsTotal: d.docsTotal,
                measured: d.verifyMeasured,
                row: d.progress.rows.find((r) => r.key === 'docs')!,
                section: (
                  <VerifySection
                    vendorProfileId={d.vendorId}
                    isVerified={d.isVerified}
                    verify={d.verify}
                  />
                ),
              }}
            />
          ) : null
        }
        branchBody={<BranchPanel {...d.branch} />}
        payBody={
          <p className="text-sm text-ink/60" data-lab-stand-in="pay">
            {d.pay.methods.length ? `${d.pay.methods.length} payment options` : 'No payment options yet'} — the shipped
            payment surface draws here (it reads the database itself, so the lab shows this line instead).
          </p>
        }
      />
    );
  }
  if (state === 'page') {
    const d = pageFixture(who);
    return (
      <section className="mx-auto w-full max-w-3xl space-y-4 px-4 pb-32 pt-4 sm:px-6" data-supplier-page="" data-lab-draft={draft ? '' : undefined}>
        <ShopSegments on="page" figures={pageFigures({ views30: fail ? null : 86, reviewCount: fail ? null : d.reviewCount, rating: d.rating, reviews: fail ? null : { hosts: d.reviewCount ?? 0, guests: 0 } })} />
        <h1 className="sr-only">Your page</h1>
        {draft ? <LabSeedDraft vendorId={d.vendorId} /> : null}
        <PageParts
          d={d}
          domainBody={
            <DomainManager
              initial={
                domains
                  ? [
                      { domain_id: 'lab-domain-1', domain: 'sny.lightsandlace.ph', verified: true },
                      { domain_id: 'lab-domain-2', domain: 'book.lightsandlace.com', verified: false },
                    ]
                  : []
              }
            />
          }
          reviewsBody={<ReviewReplies reviews={fail ? null : LAB_REVIEWS} vendorName={d.businessName} capped={false} guestReviews={fail ? { state: 'refused' } : LAB_GUEST_REVIEWS} />}
        />
      </section>
    );
  }
  const f = FIX[who];
  const lp = labPortfolio(who, port);
  return (
    <>
      <section className="mx-auto w-full max-w-3xl space-y-4 px-4 pb-32 pt-4 sm:px-6" data-supplier-collections="">
        <ShopSegments on="gallery" figures={galleryFigures({ photos: f.collections.page?.photos ?? 0, videos: f.collections.page?.videos ?? 0, credits: fail ? null : lp.walletBalance })} />
        <h1 className="sn-h1">Your collections</h1>
        <CollectionsList vendorId="lab"
          input={f.collections}
          groups={{ events: [], services: [], inspiration: 'off', stories: [] }}
          gallery={
            <GalleryMedia
              vendorProfileId={`lab-${who}`}
              portfolioRefs={lp.refs}
              portfolioDisplayMap={lp.displayMap}
              portfolioMax={Infinity}
              labPicked={lp.picked}
              galleryVideoLinks={[]}
              igConfigured={false}
              igConnection={null}
              igUnavailable={false}
              igMedia={[]}
              igFlash={null}
            />
          }
        />
      </section>
      <SupplierThumbRow name="collections" label="Your collections">
        <OpenFoldButton anchor="gallery-media" label="Add photos" icon="photo" />
      </SupplierThumbRow>
    </>
  );
}
