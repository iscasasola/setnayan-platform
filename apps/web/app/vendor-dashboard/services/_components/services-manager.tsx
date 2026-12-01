import Link from 'next/link';
import { SERVICE_REQUESTS_HREF, SERVICE_REQUEST_NEW_HREF, unseenDecision } from '@/lib/service-requests';
import { loadMyRequests, loadRequestTree } from '@/lib/service-requests.server';
import { DecisionNotice, RequestStatusPill } from '../requests/_components/request-bits';
import { giftLimitPctOrDefault } from '@/lib/setnayan-gift';
import { reachTally, serviceReach } from '@/lib/service-reach';
import { Fragment, cache } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getCurrentUser } from '@/lib/auth';
import { redirect } from 'next/navigation';
import {
  ChevronDown,
  ChevronRight,
  Gift,
  Plus,
  Tag,
} from 'lucide-react';
import { EmptyState } from '@/app/_components/states/empty-state';
import { serviceCardListLine } from '@/lib/service-card-list-line';
import { ServiceCardListFace } from './service-card-list-face';
import { createClient } from '@/lib/supabase/server';
import { ServicesEmptyCard } from '@/app/vendor-dashboard/shop/_components/services-empty-card';
import { createAdminClient } from '@/lib/supabase/admin';
import { readCardBadges } from '@/lib/card-badges.server';
import { readShopSeals } from '@/lib/shop-seals.server';
import { CardBadgeRow } from '@/app/_components/card-badges/card-badge-row';
import { CardLockedMedals } from '@/app/_components/card-badges/card-locked-medals';
import type { CardBadgesRead } from '@/lib/card-badges';
import { fetchOwnVendorProfile, type VendorProfileRow } from '@/lib/vendor-profile';
import { CardRecordSection } from '@/app/_components/card-record-section';
import { cardRecordHasSomethingToSayToTheShop } from '@/lib/service-card-record';
import { cardRecordEnabled } from '@/lib/card-record-flag';
import { readPlanHolds } from '@/lib/service-plan-hold.server';
import { getGiftLimitPct } from '@/lib/gift-limit-settings.server';
import { HOLD_WORDS } from '@/lib/service-plan-hold';
import { StayOnSection } from './stay-on-section';
import { ServiceCardItem, ServiceCardItemFooter } from './service-card-item';
import { UndoToastHost } from '@/app/dashboard/[eventId]/guests/_components/undo-toast';
import { BOOKINGS_UNREAD, deleteWarningLines, openBookingsRefusal, readCardBookings } from '@/lib/service-open-bookings';
import { readShareTargets } from '@/lib/service-share-targets.server';
import { offerServiceInterest } from '@/app/vendor-dashboard/messages/[threadId]/actions';
import {
  fetchServiceCardRecords,
  type CompiledCardRecord,
} from '@/lib/service-card-record';
import {
  fetchVendorServices,
  fetchDiscountsByServiceRead,
  fetchInclusionsByServiceRead,
} from '@/lib/vendor-services';
import { fetchVendorBranches, branchIsUsable } from '@/lib/vendor-branches';
import { logQueryError } from '@/lib/supabase/error-detect';
import { tierCaps, planHasBranches } from '@/lib/vendor-tier-caps';
import {
  VENDOR_CATEGORIES,
  VENDOR_CATEGORY_LABEL,
  SERVICE_GROUPS,
  groupDisplayOptions,
  type VendorCategory,
  displayServiceLabel,
} from '@/lib/vendors';
import { formatPhp } from '@/lib/php';
import { buildLeafIndex } from '@/lib/service-card-kind';
import { NOT_IN_WHAT_YOU_DO, cardIsOutsideCoverage } from '@/lib/service-card-maker';
import { getTaxonomy } from '@/lib/taxonomy-db';
import { labelForVendorCategory } from '@/lib/vendor-category-taxonomy';
import { iconForVendorCategory } from '@/lib/vendor-service-tools';
import { SubmitButton } from '@/app/_components/submit-button';
import { Field } from '@/app/_components/forms/field';
import {
  createVendorService,
  removeVendorServiceFromList,
  toggleVendorServiceActive,
} from '../actions';
import {
  fetchVendorCoverages,
  getCoverageTaxonomy,
  resolveCoverageLabels,
} from '@/lib/vendor-coverages';
import { getVendorServableEventTypes } from '@/lib/event-types-db';
import { buildServiceCardCongrats } from '@/lib/service-card-congrats';
import { FAITH_REGISTRY } from '@/lib/faith-registry';
import {
  SERVICE_PICKER_ANCHOR_ID,
  SERVICE_MAKER_HREF,
  servicePickerRequested,
  PROPOSE_CATEGORY_ANCHOR_ID,
  proposeCategoryRequested,
} from '@/lib/service-picker-anchor';
import { CoveragePanel } from './coverage-panel';
import { PricingBasisEditor, IncludedFlags } from './pricing-basis-editor';
import { ShowcaseMediaFields } from './showcase-media-fields';
import { ServiceCardLivePreview } from './service-card-live-preview';
import { ServiceCardView } from '@/app/_components/service-card-view';
import { toServiceCard } from '@/lib/service-card-view-model';
import { RefinementsEditor } from './refinements-editor';
import {
  fetchCategoryChipRefinementsMany,
  fetchVendorServiceAttributes,
  type CategoryRefinements,
} from '@/lib/vendor-service-attributes';
import { FileUpload } from '@/app/_components/file-upload';
import { displayUrlForStoredAsset } from '@/lib/uploads';
import {
  InclusionsEditor,
  DiscountsEditor,
  PriceBracketsEditor,
  type DiscountDraft,
  type InclusionDraft,
  type BracketDraft,
} from './service-list-editors';
import { formatCount } from '@/lib/format-number';

export type ServicesManagerSearch = {
  saved?: string;
  error?: string;
  add?: string;
  requested?: string;
  /**
   * "I came here to make a service card" — set by every Create-a-service link
   * in the product (see `lib/service-picker-anchor.ts`).
   *
   * 🔑 IT IS A QUERY PARAM BECAUSE A `#fragment` NEVER REACHES THE SERVER, and
   * the server is what picks the tab and opens the drawer. The button used to
   * carry only a fragment, so it arrived here as no signal at all: a supplier
   * with zero cards landed on Coverage with the picker shut, and the button
   * appeared to do nothing.
   */
  newcard?: string;
  /**
   * Set by commitVendorService on a CREATE only — 'live' | 'draft', the new
   * card's actual state. Triggers the congratulations banner (owner
   * 2026-07-28): care for the card, substance over count, events document onto
   * the card, "you now have X active cards". Absent on edits and other saves.
   */
  created?: string;
  /**
   * How many blank customization names the last save filled in for the vendor
   * (★ Customization step · flag-dark). A blank name is auto-named, never
   * refused (owner-locked 2026-07-27) — this is the "and here is what we
   * called them" half of that promise. Absent on every other save.
   */
  autonamed?: string;
  /**
   * "I clicked the reason a kind was greyed in the maker" — set by
   * `PROPOSE_CATEGORY_HREF` (lib/service-picker-anchor.ts). Lands on Tools,
   * scrolled to "Tell us what you do" (spec S3, owner 2026-08-28: the greyed
   * pill's reason should lead to the intake, not the pricing page).
   */
  wantCategory?: string;
  /** 🏷 The Service cards ⚙'s "Categories" door (`?show=categories`): the categories panel opens under the list. */
  show?: string;
};

/**
 * ⚡ THE SERVICE LIST'S READS, IN ONE ROUND (owner 18 Nov: every page under 0.7 s; supplier walk 24 Nov: the Shop's
 * stream ended 1.5–2.4 s in, and the card list was its last second). Every read starts at once; the only chains are
 * the true ones — the per-card reads wait for the card ids, the medals and the branches wait for the plan row.
 *
 * `cache()`d per request on (session client, shop row) — both are themselves request-cached, so the Shop page can
 * START this read with its own batch (`preloadServicesManager`) and the list below picks up the same promise.
 * Every read keeps its own honest-failure shape (unread → null / `ok: false`, said on the page, never "none").
 */
const readServicesManager = cache(async (supabase: SupabaseClient, profile: VendorProfileRow) => {
  // 🧭 Which cards the PLAN holds (owner 2026-11-06, SERVICES LIFE CYCLE) — its own read, so a database without the
  // columns degrades to "every card as it always was" (null), never to a claim that nothing is held.
  // 🎁 The gift limit is the admin setting (C2 → C4, THE ONE BUILD spec §5 #3) — read beside the list, never typed.
  const servicesRead = fetchVendorServices(supabase, profile.vendor_profile_id);
  const idsRead = servicesRead.then((services) => services.map((s) => s.vendor_service_id));

  // CARD RECORD (owner-locked 2026-07-28) — the vendor's own view of what each
  // card has compiled: booked count, event-type mix, anonymized ledger, and the
  // medal case with the distance to the next medal. This is the "take care of
  // your card" payoff, so it renders for DRAFT and PAUSED cards too.
  //
  // Same de-identified reader the public card uses — a vendor sees no more about
  // their own couples here than a stranger does, because the aggregates are the
  // only thing the RPC can return, and its minimum-N floor applies to the
  // vendor's own view too. Read as the signed-in vendor (the RPC is granted to
  // `authenticated`, never to anon). ONE batched call for every card on the
  // page. Flag-gated: OFF costs not one extra query.
  const cardRecordRead = cardRecordEnabled()
    ? idsRead.then((serviceIdList) => fetchServiceCardRecords(supabase, serviceIdList))
    : Promise.resolve(new Map<string, CompiledCardRecord>());

  // 🔒 WHO BOOKED EACH CARD, AND WHICH BOOKINGS ARE STILL OPEN (owner 10 Nov on PR #7464: no delete and no turning off
  // until every booking is complete). ONE read for every card on the page, on the ADMIN client because
  // `event_vendors` admits no shop — `serviceIdList` is this shop's own cards, read on its own session above. A refused
  // read is `null`: the swipe then says "could not check" and deletes nothing (never "nobody booked").
  // 🔗 WHERE SHARE CAN POST (owner 2026-11-11: "It is share to an client event. To enter to a chat.") — this shop's
  // client events, ONE read for the whole page, beside the bookings read. A refused read is `null` and the Share sheet
  // says so (never "no client events"); the post (`offerServiceCore`) asks the server again before it writes.
  const cardBookingsRead = idsRead.then((serviceIdList) => readCardBookings(createAdminClient(), serviceIdList));
  const shareTargetsRead = readShareTargets(supabase, createAdminClient(), profile.vendor_profile_id);

  // Child-table lists (multi-discount + free inclusions + Fixed pax brackets ·
  // migration 20270502342558), grouped by service for the off-peak nudge, row
  // badge, and the Phase 3b list editors on each form. Batched into one round-trip.
  // V-4 (supplier audit 2026-11-17): the outcomes are kept — a refused read drew every card with no "What's included"
  // and no discount, which reads as "you never added any". Unread is said once over the cards.
  const discountsReadP = idsRead.then((serviceIdList) => fetchDiscountsByServiceRead(supabase, serviceIdList));
  const inclusionsReadP = idsRead.then((serviceIdList) => fetchInclusionsByServiceRead(supabase, serviceIdList));

  // Presigned display URLs for existing showcase media (Phase 3c) so the edit
  // forms render thumbnails of what's already uploaded. Only refs that exist;
  // resolved in parallel; fail-soft per ref (a signing hiccup degrades to a
  // filename chip in FileUpload, never a broken page).
  const showcaseRead = servicesRead.then(async (services): Promise<Record<string, string>> => {
    const showcaseRefs = Array.from(
      new Set(
        services.flatMap((s) => [
          ...(s.primary_photo_r2_key ? [s.primary_photo_r2_key] : []),
          ...(s.showcase_video_r2_key ? [s.showcase_video_r2_key] : []),
          ...(s.showcase_photo_r2_keys ?? []),
        ]),
      ),
    );
    return Object.fromEntries(
      (
        await Promise.all(
          showcaseRefs.map(async (ref) => {
            try {
              const url = await displayUrlForStoredAsset(ref);
              return url ? ([ref, url] as const) : null;
            } catch {
              return null;
            }
          }),
        )
      ).filter((e): e is readonly [string, string] => e !== null),
    );
  });

  // The tier / verification soft-probe. (The links, time slots and payment schedules this list used to read for
  // its inline editors are read by the card's own screen now — /vendor-dashboard/services/[serviceId].)
  // `Promise.resolve` turns the builder's PromiseLike into a real Promise (one with `.catch`) and starts it now.
  const tierProbeRead = Promise.resolve(
    supabase
      .from('vendor_profiles')
      .select('tier_state, verification_state, name_revealed_at, screen_name')
      .eq('vendor_profile_id', profile.vendor_profile_id)
      .maybeSingle(),
  ).then(
    (r) => r,
    (err: unknown) => ({ data: null, error: err }),
  );
  const planRead = tierProbeRead.then((tierProbeRes) => {
    // V-3 (supplier audit 2026-11-17): the error was never read, so a REFUSED plan read hid every branch and relabelled
    // each card "assigned to You" — the "silent lie" the branch comment below forbids. Bound, logged, and honoured.
    const tierUnread = Boolean(tierProbeRes.error);
    if (tierUnread) logQueryError('ServicesManager.tierProbe', tierProbeRes.error, { vendorProfileId: profile.vendor_profile_id }, 'graceful_degrade');
    const row = tierProbeRes.data as { tier_state?: string | null; verification_state?: string | null } | null;
    return { tierUnread, tier: row?.tier_state ?? null, shopVerified: row?.verification_state === 'verified' };
  });

  // 🏅 EACH CARD'S MEDALS (owner 17 Nov, "badges and seal is still not visible") — the SAME read the public shop page
  // makes (`readShopSeals` → `readCardBadges`, J3), so the shop sees on its own cards exactly the medals couples see. A
  // refused read is `unreadable` and draws nothing (never "no medals").
  const cardBadgesRead: Promise<CardBadgesRead> = planRead
    .then(async ({ shopVerified }): Promise<CardBadgesRead> => {
      const seals = await readShopSeals(profile.vendor_profile_id, shopVerified);
      if (!seals) return { kind: 'unreadable' };
      return readCardBadges(createAdminClient(), {
        vendorProfileId: profile.vendor_profile_id,
        shopVerified,
        verifiedPartner: seals.seals.includes('verified_partner'),
      });
    })
    .catch((): CardBadgesRead => ({ kind: 'unreadable' }));

  // Ultra (enterprise) — rank-derived, not a hard equality.
  // The service-role ORDER reader matters here: a shop's second manager
  // cannot see the order its owner paid, so without it every branch would
  // read as unpaid to them and the gate below would refuse a live branch.
  // Branches on Pro (included) and Ultra (included + bought) — owner 2026-11-04, "branches 0,0,3,10".
  // An unread plan still reads the branches: their LABELS must survive, or every card says "assigned to You".
  const branchesRead = planRead.then(async ({ tier, tierUnread }) =>
    planHasBranches(tier) || tierUnread
      ? (
          await fetchVendorBranches(
            supabase,
            profile.vendor_profile_id,
            createAdminClient(),
          )
        ).filter((b) => b.status !== 'cancelled')
      : [],
  );

  // ── Service requests (own rows only) ────────────────────────────────────
  // ⚠ SERVICE REQUESTS THEY HAVE SENT US AND ARE WAITING ON. A refused read is SAID below ("We couldn't load your
  // ⚠ requests"), never drawn as "none" — the supplier would see no sign they ever asked, and ask again.
  // The read + the card counts are `loadMyRequests` (lib/service-requests.server.ts), shared with "Your requests".
  const [
    services,
    planHolds,
    giftLimitPct,
    cardRecordByService,
    cardBookings,
    shareRead,
    vendorCoveragesRead,
    coverageTree,
    coverageLabels,
    eventVocab,
    discountsRead,
    inclusionsRead,
    showcaseDisplayUrls,
    tierProbeRes,
    plan,
    cardBadges,
    allBranches,
    myRequestsRead,
    requestTree,
    tax,
  ] = await Promise.all([
    servicesRead,
    readPlanHolds(supabase, profile.vendor_profile_id),
    getGiftLimitPct(createAdminClient()),
    cardRecordRead,
    cardBookingsRead,
    shareTargetsRead,
    // ── Coverage-first rework: first-class coverages + the LIVE taxonomy tree ──
    // (parent → branch → leaf, read from the admin taxonomy so admin edits flow
    // through with no deploy). Each read fails soft to empty so the page renders.
    // 🔎 EXCEPT the shop's own categories (supplier dashboard audit, 2026-11-17): read as [] on a refusal, every card
    // said "not in what you do" and the panel said "Nothing yet". `null` = unread, and the render says so instead.
    fetchVendorCoverages(supabase, profile.vendor_profile_id).catch((e: unknown) => {
      console.error('[services] fetchVendorCoverages failed:', e);
      return null;
    }),
    getCoverageTaxonomy().catch(() => []),
    resolveCoverageLabels().catch(() => null),
    getVendorServableEventTypes().catch(() => []),
    discountsReadP,
    inclusionsReadP,
    showcaseRead,
    tierProbeRead,
    planRead,
    cardBadgesRead,
    branchesRead,
    loadMyRequests(supabase, profile.vendor_profile_id),
    loadRequestTree(),
    // Live admin-taxonomy DISPLAY labels for the category picker — null when unread (the static labels are drawn).
    getTaxonomy().catch(() => null),
  ]);
  return {
    services,
    planHolds,
    giftLimitPct,
    cardRecordByService,
    cardBookings,
    shareRead,
    vendorCoveragesRead,
    coverageTree,
    coverageLabels,
    eventVocab,
    discountsRead,
    inclusionsRead,
    showcaseDisplayUrls,
    tierProbeRes,
    tierUnread: plan.tierUnread,
    cardBadges,
    allBranches,
    myRequestsRead,
    requestTree,
    tax,
  };
});

/**
 * ⚡ Start the service list's reads NOW (the Shop page calls this beside its own batch, once the shop is known), so the
 * list — drawn after the cover's reads — finds them already on their way. A failure is not handled here: the list
 * awaits the same promise and meets it there, exactly as if it had started the reads itself.
 */
export function preloadServicesManager(supabase: SupabaseClient, profile: VendorProfileRow): void {
  readServicesManager(supabase, profile).catch(() => undefined);
}

export async function VendorServicesManager({
  search,
  basePath = '/vendor-dashboard/services',
  toolsByCoverage = {},
  face = 'shop',
}: {
  search: ServicesManagerSearch;
  basePath?: string;
  /**
   * 🏷 `list` — the Service cards tab (five tabs, owner 1 Dec 2026; drawing `prototypes/supplier_five_tabs_2026-12-01`
   * frames `cards` · `cards-empty`): the SAME reads and the SAME card pieces, drawn as one framed list — photo · name ·
   * From ₱ · the Online/Offline switch — and nothing else on the face: no medals, no locked badges, no meta line. The
   * deep-link answers (saved, created, ?add, ?newcard) and "Which services stay on" are unchanged. `shop` (default) is
   * the Shop page's card list, as shipped.
   */
  face?: 'shop' | 'list';
  /** Each service's "Tools on every event" line (the Event Hub's own tools), by coverage id — drawn under its heading. */
  toolsByCoverage?: Readonly<Record<number, string>>;
}) {
  // ⚡ The session and the shop are this request's own cached reads (`getCurrentUser`, `fetchOwnVendorProfile`): the
  // layout and the Shop page already asked them, so these lines cost no trip. (This used to call
  // `supabase.auth.getUser()` itself — one more round trip to the auth server on every Shop and Services visit.)
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  const supabase = await createClient();

  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) redirect('/vendor-dashboard');

  // ⚡ EVERY READ IN ONE ROUND (`readServicesManager` below): the list used to wait for each read before starting the
  // next — about twelve trips in single file, the last second of the Shop's stream (measured 24 Nov on live, signed in).
  const {
    services,
    planHolds,
    giftLimitPct,
    cardRecordByService,
    cardBookings,
    shareRead,
    vendorCoveragesRead,
    coverageTree,
    coverageLabels,
    eventVocab,
    discountsRead,
    inclusionsRead,
    showcaseDisplayUrls,
    tierProbeRes,
    cardBadges,
    allBranches,
    myRequestsRead,
    requestTree,
    tax,
  } = await readServicesManager(supabase, profile);

  /**
   * ONE clock for every card in this list, mirroring the public profile's own
   * note: the early-booking ladder must not be able to resolve two different
   * tiers within a single render. Hoisted here rather than taken per row, which
   * is what a `new Date()` inside the map would silently do.
   */
  const cardListNow = new Date();
  const shareTargets = shareRead.status === 'ok' ? shareRead.targets : null;

  const coveragesUnread = vendorCoveragesRead === null;
  const vendorCoverages = vendorCoveragesRead ?? [];
  const serviceCountByCoverage = services.reduce<Record<number, number>>(
    (m, s) => {
      if (s.coverage_id != null) m[s.coverage_id] = (m[s.coverage_id] ?? 0) + 1;
      return m;
    },
    {},
  );
  // Leaf → its allowed event types, from the same live tree the browse drills.
  // Feeds the serves EDIT sheet so its chips match what the server will keep
  // (parseEventTypes enforces this set on save). Fail-soft: if the tree read
  // failed (empty), every lookup misses → null → the sheet renders the full
  // vocab, exactly the pre-fix behaviour — never a false restriction.
  const allowedByLeaf = new Map<string, string[] | null>();
  for (const p of coverageTree)
    for (const b of p.branches)
      for (const l of b.leaves) allowedByLeaf.set(l.canonicalService, l.allowedEventTypes);
  const coverageItems = vendorCoverages.map((c) => {
    const pathLabel = coverageLabels
      ? coverageLabels.pathLabel(c.canonical_service)
      : c.canonical_service;
    // "Parent › Branch › Leaf" → grouping key + pill label for Your coverage.
    const segments = pathLabel.split(' › ');
    return {
      id: c.id,
      canonicalService: c.canonical_service,
      pathLabel,
      parentLabel: segments[0] ?? pathLabel,
      leafLabel: segments[segments.length - 1] ?? pathLabel,
      eventTypes: c.event_types,
      faiths: c.faiths ?? [],
      serviceCount: serviceCountByCoverage[c.id] ?? 0,
      allowedEventTypes: allowedByLeaf.get(c.canonical_service) ?? null,
    };
  });
  const eventTypeOptions = eventVocab.map((e) => ({ key: e.key, label: e.label }));
  const faithOptions = FAITH_REGISTRY.map((f) => ({ key: f.faithCol, label: f.label }));
  // Distinct tier-1 parent folders the vendor's coverages touch (for the "Parents
  // N of M" counter). Maps each covered leaf → its parent folder via the live tree.
  const leafToParentFolder = new Map<string, string>();
  for (const p of coverageTree)
    for (const b of p.branches)
      for (const l of b.leaves) leafToParentFolder.set(l.canonicalService, p.folderId);
  const coveredParentCount = new Set(
    vendorCoverages
      .map((c) => leafToParentFolder.get(c.canonical_service))
      .filter((f): f is string => Boolean(f)),
  ).size;
  const coverageLabelById = new Map(coverageItems.map((c) => [c.id, c.pathLabel]));
  // 🏷 A card whose kind is outside "what you do" is invisible to supplier discovery — its row says so (owner
  // 2026-10-14: "Not now → card saves … and the card's row says 'not in what you do'").
  const coveredLeaves = buildLeafIndex(coverageTree);
  const coveredLeafSet = new Set(vendorCoverages.map((c) => c.canonical_service));
  // Group the service list by coverage (in the coverage panel's order; unassigned
  // cards last). A stable sort keeps each group's created_at order; the render
  // below emits a group header when the coverage changes.
  // 🗂 GROUPED BY CATEGORY (Build 3 Lane E item 7, owner: *"the services grouped in categories under. They are all
  // services"*): each card sits under its Group › Category — the first two levels of the one taxonomy's path
  // (`resolveCoverageLabels().pathLabel`, never hard-coded) — in the coverage panel's order; cards with no category last.
  const groupOfPath = (path: string) => {
    const seg = path.split(' › ');
    return seg.length > 1 && seg[1] !== seg[0] ? `${seg[0]} › ${seg[1]}` : (seg[0] ?? path);
  };
  const groupLabelOf = (svc: { coverage_id?: number | null; category: string }): string => {
    const cov = svc.coverage_id != null ? coverageItems.find((c) => c.id === svc.coverage_id) : undefined;
    if (cov) return groupOfPath(cov.pathLabel);
    return coverageLabels ? groupOfPath(coverageLabels.pathLabel(svc.category)) : 'Not filed under a category';
  };
  const groupOrder = new Map<string, number>();
  for (const c of coverageItems) {
    const g = groupOfPath(c.pathLabel);
    if (!groupOrder.has(g)) groupOrder.set(g, groupOrder.size);
  }
  const listedServices = [...services].sort((a, b) => {
    const ra = groupOrder.get(groupLabelOf(a)) ?? 9998;
    const rb = groupOrder.get(groupLabelOf(b)) ?? 9998;
    return ra !== rb ? ra - rb : groupLabelOf(a).localeCompare(groupLabelOf(b));
  });
  const discountsByService = discountsRead.byService;
  const inclusionsByService = inclusionsRead.byService;
  const cardExtrasUnread = !discountsRead.ok || !inclusionsRead.ok;

  // #1 multi-service-per-leaf: a category can now hold several listings, so we
  // track a COUNT per category (not just presence) to show on the picker.
  const serviceCountByCategory = services.reduce<Record<string, number>>(
    (m, s) => {
      m[s.category] = (m[s.category] ?? 0) + 1;
      return m;
    },
    {},
  );

  const tierRow = tierProbeRes.data as {
    tier_state?: string | null;
    verification_state?: string | null;
    name_revealed_at?: string | null;
    screen_name?: string | null;
  } | null;
  const tier: string | null = tierRow?.tier_state ?? null;
  const badgesNow = Date.now();
  const caps = tierCaps(tier);

  // Owner 2026-08-28 — "paid". Only a paid, in-window branch may be CHOSEN.
  // The picker used to offer every non-cancelled branch, so a branch nobody
  // had paid for was fully usable. The server refuses it too; this is the
  // half that means a vendor never meets that refusal by accident.
  const branches = allBranches.filter((b) => branchIsUsable(b.status));
  const showBranchPicker = allBranches.length > 0;
  // Labels come from ALL branches, not just the choosable ones: a card already
  // filed under a lapsed branch must keep naming it. Dropping it here would
  // have relabelled that card "assigned to You" — a silent lie about where the
  // vendor filed their own work.
  const branchLabelById = new Map(allBranches.map((b) => [b.branch_id, b.branch_label]));
  const inactiveBranchIds = new Set(
    allBranches.filter((b) => !branchIsUsable(b.status)).map((b) => b.branch_id),
  );

  const requestsMeasured = myRequestsRead.ok;
  const myRequests = myRequestsRead.ok ? myRequestsRead.value : [];
  const requestNotice = unseenDecision(myRequests);
  const waitingRequests = myRequests.filter((r) => r.status === 'pending').length;

  // If ?add=<category> is in the URL, the "Add service" form for that category
  // is the expanded one. #1: a category can hold multiple listings.
  const addCategory =
    typeof search.add === 'string' &&
    (VENDOR_CATEGORIES as readonly string[]).includes(search.add)
      ? (search.add as VendorCategory)
      : null;

  // Inline refinement chips (v20 card gap): the leaf's chip-shaped,
  // category-specific facets (multi_select / enum / boolean) surfaced right on
  // each card form. `vendor_services.category` IS a canonical_service, so we
  // load the schema (chip fields only) + the vendor's saved payload per
  // category in play. Both reads fail soft to empty — the chips just don't
  // render, the card still works. Keyed by canonical_service.
  // Only the inline add form (the wizard-off fallback, `?add=`) draws refinements now — read them only then.
  const refinementCategories = addCategory ? [addCategory] : [];
  const [refinementsByCategory, refinementPayloads] =
    refinementCategories.length > 0
      ? await Promise.all([
          fetchCategoryChipRefinementsMany(supabase, refinementCategories).catch(
            () => new Map<string, CategoryRefinements>(),
          ),
          fetchVendorServiceAttributes(supabase, profile.vendor_profile_id).catch(() => []),
        ])
      : [new Map<string, CategoryRefinements>(), []];
  const refinementPayloadByCategory = new Map<string, Record<string, unknown>>(
    refinementPayloads.map((p) => [
      p.canonical_service,
      (p.attribute_payload ?? {}) as Record<string, unknown>,
    ]),
  );

  // Guided "create a service" wizard (LIVE by default). The "Add a service"
  // / "Add coverage" links open it; kill-switch falls back to the inline form.
  const wizardEnabled = process.env.NEXT_PUBLIC_SERVICE_WIZARD_ENABLED !== 'false';

  // Live admin-taxonomy DISPLAY labels for the category picker (`tax`, read in the one round above; null = unread).
  const labelFor = (cat: VendorCategory): string =>
    tax ? labelForVendorCategory(cat, tax) : VENDOR_CATEGORY_LABEL[cat];

  // ⛔ The Off-Season Promos nudge LEFT (DECISION_LOG 2026-11-11 "NO OFF-SEASON OFFER BUILD — THE OFFER MAKER ALREADY
  // SOLVES IT"): it opened ONE card's editor with a typed off_peak discount (`?offpeak=1`) — a second way to make an
  // offer that skipped the Offer Maker's lock. The off-season offer is Shop › Makers › Offer Maker → Who gets it →
  // Event date in a season, which opens on the shop's slow months (lib/vendor-lean-months.ts). No pointer line here.

  // "Add a service" / "Add coverage" → a category chooser. The guided wizard
  // needs a category (route /services/new/[category]); when the wizard is off,
  // each category opens the inline ?add= form on this page instead.
  const categoryHref = (cat: VendorCategory): string =>
    wizardEnabled
      ? `/vendor-dashboard/services/new/${cat}`
      : `${basePath}?add=${cat}#add-${cat}`;
  // ✂ The per-shop "Tools" view left this page (Lane E item 7: "Most of the tools are already handled by hub for each of
  // the event") — every tool it held has a home, listed in the PR: On-the-day per event, Moodboard library + Song bank
  // in Portfolio and Shop › Makers › Specialized tools, Manpower no door (owner), the category request below.

  // Did they arrive by pressing a "Create a service card" link anywhere in the
  // product? That is an INTENT, and it outranks the coverage-first default.
  const pickerRequested = servicePickerRequested(search.newcard);

  // Did they arrive from the maker's own "your plan can't hold this yet" line
  // (S3, owner 2026-08-28)? Also an intent — lands on Tools, at the form.
  const wantsCategoryForm = proposeCategoryRequested(search.wantCategory);

  // The "Tell us what you do" form draws only when it was asked for: from the maker's "Search what you offer" no-match
  // and its locked-kind reason (`PROPOSE_CATEGORY_HREF`), or coming back with `?requested=1`. The Coverage · Service
  // cards · Tools picker that used to land here is gone (Lane E item 7).
  const showProposeForm = search.requested || wantsCategoryForm;

  return (
    <div className="space-y-6">
      {search.error ? (
        <p
          role="alert"
          className="rounded-md border px-4 py-3 text-sm"
          style={{ borderColor: 'var(--m-blush-deep)', background: 'var(--m-blush)', color: 'var(--m-ink)' }}
        >
          {safeDecode(search.error)}
        </p>
      ) : null}
      {/* A decision on one of their service requests they have not opened yet (owner ruling 4) — leaves once read. */}
      {requestNotice ? <DecisionNotice r={requestNotice} tree={requestTree} /> : null}
      {search.created === 'live' || search.created === 'draft' ? (
        (() => {
          // The congratulations moment (owner 2026-07-28) — replaces the plain
          // "Services updated." for a CREATE. The active count is the same
          // services array this page renders, so the number can never drift.
          const congrats = buildServiceCardCongrats({
            activeCount: services.filter((s) => s.is_active).length,
            isDraft: search.created === 'draft',
          });
          return (
            <div
              role="status"
              className="space-y-1.5 rounded-md border px-4 py-3 text-sm"
              style={{ borderColor: 'var(--m-sage)', background: 'var(--m-sage)', color: 'var(--m-ink)' }}
            >
              <p className="font-semibold">{congrats.headline}</p>
              {congrats.care.map((line) => (
                <p key={line}>{line}</p>
              ))}
              <p className="font-medium">{congrats.count}</p>
              {Number(search.autonamed) > 0 ? (
                <p style={{ color: 'var(--m-slate)' }}>
                  {search.autonamed} customization line
                  {Number(search.autonamed) === 1 ? '' : 's'} had no name, so we
                  named {Number(search.autonamed) === 1 ? 'it' : 'them'} for you —
                  rename any time.
                </p>
              ) : null}
            </div>
          );
        })()
      ) : search.saved ? (
        <p
          role="status"
          className="rounded-md border px-4 py-3 text-sm"
          style={{ borderColor: 'var(--m-sage)', background: 'var(--m-sage)', color: 'var(--m-ink)' }}
        >
          Services updated.
          {Number(search.autonamed) > 0
            ? ` ${search.autonamed} customization line${
                Number(search.autonamed) === 1 ? '' : 's'
              } had no name, so we named ${
                Number(search.autonamed) === 1 ? 'it' : 'them'
              } for you — rename any time.`
            : ''}
        </p>
      ) : null}
      {search.requested ? (
        <p
          role="status"
          className="rounded-md border px-4 py-3 text-sm"
          style={{ borderColor: 'var(--m-sage)', background: 'var(--m-sage)', color: 'var(--m-ink)' }}
        >
          Thanks — we&rsquo;ll review your service request and get back to you.
          There&rsquo;s always a place for what you do.
        </p>
      ) : null}

      {/* ONE LIST (Lane E item 7) — no Coverage · Service cards · Tools picker. */}

      {/* ── YOUR SERVICE CARDS ──────────────────────────────────────────── */}
      <section className="space-y-3">
        {/* ✂ The "Your services · + Add a service" header left (Lane E item 6): the section's head and its ＋ (New bundle ·
            New service) are Shop's (`shop-services-head.tsx`), the same two choices as the thumb row's ＋. */}
        {/* Category chooser — opens the guided wizard for the chosen category
            (or the inline ?add= form when the wizard is off). Both "Add a
            service" and "Add coverage" jump here. */}
        {/* 🔑 `open` MUST INCLUDE THE PICKER REQUEST, OR THE FIX IS HALF A FIX.
            Landing on the right tab in front of a shut drawer is the same dead
            end one step later: the anchor scrolls to a closed `<details>` and
            the supplier still has nothing to press. `scroll-mt-24` keeps it
            clear of the sticky bar once it is open. */}
        {/* ✂ "Add a service or coverage" is no longer a standing dropdown (Lane E item 6: "No need to add coverage. Just add
            services"). The category chooser draws ONLY for a deep link that asks for it (`?newcard=1`, `?add=<cat>` —
            the wizard-off fallback), open on arrival, so a link already sent still lands on something to press. */}
        {addCategory !== null || pickerRequested ? (
        <details
          id={SERVICE_PICKER_ANCHOR_ID}
          className="scroll-mt-24 bg-[rgb(var(--sn-frame-bg))] rounded-[var(--sn-frame-radius)] shadow-sn-frame"
          open={addCategory !== null || pickerRequested}
        >
          <summary
            className="flex cursor-pointer select-none items-center justify-between gap-2 px-4 py-3 text-sm font-medium"
            style={{ color: 'var(--m-ink)' }}
          >
            <span className="inline-flex items-center gap-2">
              <Plus aria-hidden className="h-4 w-4" strokeWidth={2} style={{ color: 'var(--m-orange-2)' }} />
              Pick a category
            </span>
            <ChevronDown aria-hidden className="h-4 w-4" strokeWidth={1.75} style={{ color: 'var(--m-slate-3)' }} />
          </summary>
          <div className="space-y-4 border-t px-4 pb-4 pt-4" style={{ borderColor: 'var(--m-line)' }}>
            <p className="text-[13px]" style={{ color: 'var(--m-slate-2)' }}>
              Pick a category — a category can hold more than one listing, so
              you can add another even where you already have coverage.
            </p>
            {SERVICE_GROUPS.map((group) => (
              <div key={group.key} className="space-y-1.5">
                <p className="tabular-nums text-[12px] uppercase tracking-[0.15em]" style={{ color: 'var(--m-slate-3)' }}>
                  {group.label}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {/* Collapse legacy keys that share a taxonomy label (e.g.
                      photographer + videographer → one "Photo & Video" pill). */}
                  {groupDisplayOptions(group.members, labelFor).map((opt) => {
                    const Icon = iconForVendorCategory(opt.primaryKey);
                    const count = opt.keys.reduce(
                      (n, k) => n + (serviceCountByCategory[k] ?? 0),
                      0,
                    );
                    return (
                      <Link
                        key={opt.primaryKey}
                        href={categoryHref(opt.primaryKey)}
                        className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors"
                        style={{
                          borderColor: count > 0 ? 'var(--m-orange-3)' : 'var(--m-line)',
                          background: 'var(--m-paper)',
                          color: 'var(--m-ink)',
                        }}
                      >
                        <Icon aria-hidden className="h-4 w-4" strokeWidth={1.75} style={{ color: 'var(--m-slate)' }} />
                        {opt.label}
                        {count > 0 ? (
                          <span className="tabular-nums text-[12px] uppercase tracking-[0.1em]">{formatCount(count)} added</span>
                        ) : (
                          <Plus aria-hidden className="h-3.5 w-3.5" strokeWidth={2} style={{ color: 'var(--m-slate-4)' }} />
                        )}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </details>
        ) : (
          <span id={SERVICE_PICKER_ANCHOR_ID} className="block scroll-mt-24" aria-hidden />
        )}

        {/* Inline add form when deep-linked via ?add=<category> (wizard-off
            fallback path). */}
        {addCategory ? (
          <div
            // The one next step on the page (the add form a link opened) — the only framed thing: the warm surface (rule 2).
            className="space-y-3 rounded-[var(--m-r-lg)] p-5"
            id={`add-${addCategory}`}
            style={{ background: 'var(--m-paper-2)' }}
          >
            <h3 className="text-base font-semibold" style={{ color: 'var(--m-ink)' }}>
              Add: {labelFor(addCategory)}
            </h3>
            <AddServiceForm
              addCategory={addCategory}
              labelFor={labelFor}
              showBranchPicker={showBranchPicker}
              branches={branches}
              basePath={basePath}
              vendorProfileId={profile.vendor_profile_id}
              refinements={refinementsByCategory.get(addCategory) ?? null}
              refinementInitial={refinementPayloadByCategory.get(addCategory) ?? {}}
              giftLimitPct={giftLimitPct}
            />
          </div>
        ) : null}

        {/* One honest line about the whole list. Rendered ONLY when a card is
            actually short — a shop whose cards are all priced is told nothing,
            because a permanent green tick is noise. "N of M reaching everyone
            they could" never becomes a score to climb: full reach is the
            ceiling, and it costs one number. */}
        {(() => {
          if (face === 'list') return null;
          const tally = reachTally(listedServices);
          if (!tally || tally.full === tally.total) return null;
          const short = tally.total - tally.full;
          return (
            <p
              // Read-only, so one line on the page — no tinted box (rule 2); the template's dark grey (rule 13).
              className="px-1 py-1 text-[13px]"
              style={{ color: 'var(--m-slate-2)' }}
            >
              <span className="font-semibold">
                {formatCount(tally.full)} of {formatCount(tally.total)} {tally.total === 1 ? 'card is' : 'cards are'} reaching
                everyone {tally.total === 1 ? 'it' : 'they'} could.
              </span>{' '}
              {short === 1 ? 'One card has' : `${short} cards have`} no price, so we can’t tell
              which couples {short === 1 ? 'it' : 'they'} suit.
            </p>
          );
        })()}

        {/* 🧭 "Which services stay on" — only when the plan holds fewer than the shop has (owner 2026-11-06). */}
        <StayOnSection supabase={supabase} vendorProfileId={profile.vendor_profile_id} userId={user.id} />

        {face === 'list' ? (
          services.length === 0 ? (
            // 🧾 The Service cards tab, empty (drawing frame `cards-empty`): the house Empty — what it is, how it fills.
            // The tab's one main button, "Add a service card", is the action (never a second one here).
            <div className="sn-frame" data-service-cards-empty="">
              <EmptyState Icon={Tag} title="No service cards yet" blurb="Couples book from your cards." readPermitted />
            </div>
          ) : (
            <ul className="sn-frame divide-y divide-[color:var(--m-line)]" data-service-card-list="">
              {listedServices.map((svc) => {
                const cardName = svc.title?.trim() || displayServiceLabel(svc.category);
                const editHref = `/vendor-dashboard/services/${svc.vendor_service_id}`;
                const coverUrl = svc.primary_photo_r2_key ? showcaseDisplayUrls[svc.primary_photo_r2_key] ?? null : null;
                const planHold = planHolds?.get(svc.vendor_service_id) ?? null;
                // The from-price is the SEARCH's own pricing function (`serviceReach` → smart-sort), never re-computed;
                // the line's words are `serviceCardListLine` (one place).
                const line = serviceCardListLine({
                  isActive: svc.is_active,
                  hasPhoto: Boolean(svc.primary_photo_r2_key),
                  fromPhp: serviceReach(svc).startsAtPhp,
                });
                return (
                  <ServiceCardItem
                    key={svc.vendor_service_id}
                    layout="row"
                    liId={`svc-${svc.vendor_service_id}`}
                    live={svc.is_active}
                    nameLower={cardName.toLowerCase()}
                    face={
                      <ServiceCardListFace
                        vendorServiceId={svc.vendor_service_id}
                        href={editHref}
                        name={cardName}
                        line={line}
                        coverUrl={coverUrl}
                        icon={iconForVendorCategory(svc.category)}
                      />
                    }
                    row={{
                      vendorServiceId: svc.vendor_service_id,
                      cardName,
                      isActive: svc.is_active,
                      held: planHold?.hold === 'held',
                      editHref,
                    }}
                    action={toggleVendorServiceActive}
                    deleteRefusal={
                      cardBookings
                        ? openBookingsRefusal(cardBookings.get(svc.vendor_service_id)?.open ?? [])
                        : BOOKINGS_UNREAD
                    }
                    warningLines={deleteWarningLines(cardBookings?.get(svc.vendor_service_id)?.picked ?? 0)}
                    remove={removeVendorServiceFromList}
                  />
                );
              })}
            </ul>
          )
        ) : services.length === 0 ? (
          // 🧾 EMPTY LOOKS FINISHED (Lane E): one line + New service — the shared part (`services-empty-card.tsx`).
          <ServicesEmptyCard />
        ) : (
          <>
          {cardExtrasUnread ? (
            <p role="status" className="text-sm font-medium" style={{ color: 'rgb(var(--color-warn))' }} data-shop-card-extras-unread="">
              Couldn&rsquo;t load your cards&rsquo; inclusions and discounts. Nothing changed — refresh to try again.
            </p>
          ) : null}
          <ul className="space-y-5" data-shop-card-list="">
            {listedServices.map((svc, i) => {
              const showCovHeader = i === 0 || groupLabelOf(listedServices[i - 1]!) !== groupLabelOf(svc);
              const covHeaderLabel = groupLabelOf(svc);
              // The group's "Tools on every event" line — every coverage under this heading, said once.
              const groupTools = showCovHeader
                ? [
                    ...new Set(
                      listedServices
                        .filter((x) => groupLabelOf(x) === covHeaderLabel && x.coverage_id != null)
                        .flatMap((x) => (toolsByCoverage[x.coverage_id as number] ?? '').split(' · '))
                        .filter(Boolean),
                    ),
                  ].join(' · ')
                : '';
              const Icon = iconForVendorCategory(svc.category);
              // PRICE DECIDES REACH (S5). The old label for a priceless card
              // read `quote on request` — a phrase that tells the shop nothing
              // is wrong. It is: a card we cannot price is one we cannot match
              // to a couple's budget, and the couple sees no figure. The claim
              // is derived from the SEARCH's own pricing function
              // (lib/service-reach → smart-sort), never written a second time.
              const reach = serviceReach(svc);
              // The coverage's own level, only when it says something the group heading above and the card's category do
              // not already say — never a repeated level, the same on every card (owner 17 Nov: the first card alone read
              // "Styling, Flowers & Lights › Lights & Sounds › Lights & Sounds").
              const coveragePath = svc.coverage_id ? coverageLabelById.get(svc.coverage_id) : undefined;
              const coverageLeafWord = coveragePath?.split(' › ').pop() ?? '';
              const coverageSaid = new Set([...covHeaderLabel.split(' › '), displayServiceLabel(svc.category)]);
              const coverageLeaf = coverageLeafWord && !coverageSaid.has(coverageLeafWord) ? ` · ${coverageLeafWord}` : '';
              const priceLabel =
                reach.startsAtPhp != null
                  ? `from ${formatPhp(reach.startsAtPhp)}`
                  : 'no price set';
              const paxLabel =
                svc.added_pax_price_php && svc.added_pax_price_php > 0
                  ? `+${formatPhp(svc.added_pax_price_php)}/${svc.category === 'crew_meals' ? 'meal' : 'guest'}`
                  : 'flat';
              const branchLabel =
                svc.branch_id && branchLabelById.has(svc.branch_id)
                  ? `${branchLabelById.get(svc.branch_id) as string}${
                      inactiveBranchIds.has(svc.branch_id) ? ' (not active)' : ''
                    }`
                  : 'You';
              // Multi-discount (Phase 3b · migration 20270502342558). The row
              // badge shows the FIRST discount + a "+N" when there are more; the
              // full list is edited in the DiscountsEditor below.
              const svcDiscountList =
                discountsByService.get(svc.vendor_service_id) ?? [];
              const svcDiscount = svcDiscountList[0] ?? null;
              const svcInclusions =
                inclusionsByService.get(svc.vendor_service_id) ?? [];
              const planHold = planHolds?.get(svc.vendor_service_id) ?? null;
              // 🃏 THE CARD HOLDS EVERYTHING — the face, then (inside the card's own frame, `footInFace`) one meta line and
              // the row: Edit · Share icons, the Online/Offline switch, a computer's hover Delete; swipe left to delete
              // (owner 10 Nov on PR #7464; one card, owner 17 Nov). No second frame around card + row. Tapping the card face opens the Card
              // Maker, the same door as Edit. 🔒 ../the-card-menu-row-is-edit-share-go-online.test.ts
              const editHref = `/vendor-dashboard/services/${svc.vendor_service_id}`;
              const cardName = svc.title?.trim() || displayServiceLabel(svc.category);
              return (
                <Fragment key={svc.vendor_service_id}>
                  {showCovHeader ? (
                    <li className="px-1 pb-1 pt-3 first:pt-1" data-shop-card-group="">
                      <p
                        className="tabular-nums text-[12px] font-medium uppercase tracking-[0.15em]"
                        style={{ color: 'var(--m-slate-3)' }}
                        data-shop-card-group-label=""
                      >
                        {covHeaderLabel}
                      </p>
                      {groupTools ? (
                        <p className="mt-1 text-[12px] leading-snug text-[color:var(--m-slate-2)]" data-shop-service-tools="">
                          <span className="font-medium text-[color:var(--m-slate-2)]">Tools on every event · </span>
                          {groupTools}
                        </p>
                      ) : null}
                    </li>
                  ) : null}
                <ServiceCardItem
                  liId={`svc-${svc.vendor_service_id}`}
                  // 🔎 Shop's thumb row narrows these in place (THE ONE BUILD, `shop-services-thumb.tsx`): its words,
                  // whether it is live, and its name for "Sort · Name". The <li> draws NO frame (owner 10 Nov on
                  // PR #7464: "You placed the service card inside another frame. No.").
                  live={svc.is_active}
                  nameLower={(svc.title?.trim() || displayServiceLabel(svc.category)).toLowerCase()}
                  face={
                    <div className="relative" data-card-face={svc.vendor_service_id}>
                      {/* THE COUPLE'S OWN CARD, not a vendor-side lookalike.
                          Same `toServiceCard` the public profile calls and the
                          same `ServiceCardView` it renders - owner 2026-09-08:
                          "there is already a template of how a service card
                          looks like. all we want is for that to show instead of
                          this."

                          `detailsEnabled={false}` and no `onOpen`: this list is
                          a server component and the card here is to be LOOKED
                          at. Every interactive branch in the view is already
                          gated on `detailsEnabled`, so it renders inert without
                          a client wrapper existing only to satisfy a type. */}
                      <ServiceCardView
                        card={toServiceCard(
                          svc,
                          svcInclusions,
                          svcDiscountList,
                          undefined,
                          {
                            photos: (svc.showcase_photo_r2_keys ?? [])
                              .map((k) => showcaseDisplayUrls[k])
                              .filter((u): u is string => !!u),
                            videoUrl: svc.showcase_video_r2_key
                              ? showcaseDisplayUrls[svc.showcase_video_r2_key] ?? null
                              : null,
                          },
                          false,
                          null,
                          cardListNow,
                          null,
                          null,
                          false,
                        )}
                        detailsEnabled={false}
                        path={displayServiceLabel(svc.category)}
                        coverUrl={svc.primary_photo_r2_key ? showcaseDisplayUrls[svc.primary_photo_r2_key] ?? null : null}
                        footer={<ServiceCardItemFooter />}
                      />
                      <Link
                        href={editHref}
                        aria-label={`Open ${cardName} in the Card Maker`}
                        className="absolute inset-0 rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
                        data-card-face-opens=""
                      />
                    </div>
                  }
                  row={{
                    vendorServiceId: svc.vendor_service_id,
                    cardName,
                    isActive: svc.is_active,
                    held: planHold?.hold === 'held',
                    editHref,
                    share: { targets: shareTargets, share: offerServiceInterest },
                  }}
                  action={toggleVendorServiceActive}
                  deleteRefusal={
                    cardBookings
                      ? openBookingsRefusal(cardBookings.get(svc.vendor_service_id)?.open ?? [])
                      : BOOKINGS_UNREAD
                  }
                  warningLines={deleteWarningLines(cardBookings?.get(svc.vendor_service_id)?.picked ?? 0)}
                  remove={removeVendorServiceFromList}
                  footInFace
                  below={
                    <>
                    {cardBadges.kind === 'ok' && (cardBadges.byCard[svc.vendor_service_id]?.length ?? 0) > 0 ? (
                      <div data-card-medals="">
                        <CardBadgeRow badges={cardBadges.byCard[svc.vendor_service_id]!} cardName={cardName} shopName={null} now={badgesNow} />
                      </div>
                    ) : null}
                    {/* 🔒 The medals this card can still earn, in their real art with a small lock (owner 18 Nov, v36).
                        The supplier's own list only — never a couple's card. Only on an honest read: an unread badge
                        set draws nothing, never "everything locked". */}
                    {cardBadges.kind === 'ok' ? (
                      <CardLockedMedals held={cardBadges.byCard[svc.vendor_service_id] ?? []} />
                    ) : null}
                    {/* ONE meta line (owner 17 Nov, "i see so many spaces"): the price basis · the branch · the
                        coverage · the reach this card's price is earning — on the card itself, every time the shop
                        looks at the list, not in a report they would have to go and find.
                        ⛔ TWO STATES ONLY. A bigger price never earns more reach; that would be selling placement. */}
                    <p className="truncate text-[13px]" style={{ color: 'var(--m-slate-2)' }} data-card-meta="">
                      {paxLabel} · assigned to {branchLabel}
                      {coverageLeaf}
                      {planHold?.hold === 'held' ? '' : svc.is_active ? '' : ' · hidden'}
                      {' · '}
                      <span
                        style={{ color: reach.level === 'full' ? undefined : 'var(--m-orange-deep)' }}
                        data-card-reach={reach.level}
                      >
                        {reach.label}
                        {reach.level === 'full' ? '' : ' · open the card'}
                      </span>
                    </p>
                    {planHold?.hold === 'held' ? (
                      <p className="text-[13px]" style={{ color: 'var(--m-orange-deep)' }} data-plan-hold="held">
                        {HOLD_WORDS.rowLine}
                      </p>
                    ) : planHold?.hold === 'scheduled' && planHold.startsOn ? (
                      <p className="text-[13px]" style={{ color: 'var(--m-slate-2)' }} data-plan-hold="scheduled">
                        {HOLD_WORDS.scheduledLine(planHold.startsOn)}
                      </p>
                    ) : null}
                    {svcDiscount ? (
                      <DiscountBadge
                        type={svcDiscount.discount_type}
                        value={svcDiscount.rate}
                        unit={svcDiscount.unit}
                        expiresAt={svcDiscount.expires_at}
                        extraCount={svcDiscountList.length - 1}
                      />
                    ) : null}
                    {!coveragesUnread && cardIsOutsideCoverage(svc.category, coveredLeaves, coveredLeafSet) ? (
                      <p className="text-[13px]" style={{ color: 'rgb(var(--color-warn))' }} data-card-outside="">
                        {NOT_IN_WHAT_YOU_DO}
                      </p>
                    ) : null}
                  {/* Card record — outside <details> on purpose: the whole point
                      is that the vendor SEES what the card has compiled without
                      opening the editor. Renders only once the card has
                      something true to say — a booking, or enough picks to
                      clear the disclosure floor; a brand-new card stays clean. */}
                  {(() => {
                    const rec = cardRecordByService.get(svc.vendor_service_id);
                    if (!cardRecordHasSomethingToSayToTheShop(rec)) return null;
                    return (
                      <CardRecordSection record={rec} variant="vendor" compact />
                    );
                  })()}
                    </>
                  }
                />
                </Fragment>
              );
            })}
          </ul>
          </>
        )}
        {/* The one Undo toast for the cards' swipe-delete (`deleteWithUndo`); it dedupes, so once is enough. */}
        <UndoToastHost />
      </section>

      {/* Service requests — "Can't find yours? Tell us what you do" (spec 0023 §3.2c; owner rulings 2026-11-13).
          The form itself moved to its own page, behind the category browse (ruling 1: pick the category, then name
          it); what stays here is the way in, the "Your requests" row and the promise that nothing waits on us. Also
          where a plan-locked kind in the maker sends a supplier (S3, owner 2026-08-28) — so the heading branches. */}
      {/* 🏷 The Service cards tab keeps "Your requests" behind its ⚙ (Trade requests); a refused read is still said. */}
      {showProposeForm || !requestsMeasured || (face === 'shop' && myRequests.length > 0) ? (
      <section
        id={PROPOSE_CATEGORY_ANCHOR_ID}
        className="space-y-4 bg-[rgb(var(--sn-frame-bg))] rounded-[var(--sn-frame-radius)] shadow-sn-frame p-5"
        data-service-requests=""
      >
        <div className="space-y-1">
          {wantsCategoryForm ? (
            // The return half of "must come back to the card being made"
            // (S3). The maker itself already offers a half-finished card back
            // on return (lib/canvas-draft-keep.ts) — this is the explicit door
            // back to it, not a second copy of that mechanism.
            <Link
              href={SERVICE_MAKER_HREF}
              className="inline-flex min-h-11 items-center text-[13px] font-medium underline underline-offset-2"
              style={{ color: 'var(--m-slate)' }}
            >
              ← Back to your card
            </Link>
          ) : null}
          <h2 className="text-base font-semibold" style={{ color: 'var(--m-ink)' }}>
            {wantsCategoryForm ? "Want to add that kind of service?" : "Requests"}
          </h2>
          {/* Nothing here is a gate. A supplier who cannot find their trade must
              be able to finish their card today and correct it later — the card
              is universal (owner, 2026-08-28: "the card is universal fit for any
              service"). Said on the screen, not only in a docblock. */}
          <p className="max-w-prose text-sm" style={{ color: 'var(--m-slate)' }}>
            You don&rsquo;t have to wait for us. Make your card under{' '}
            <strong>Miscellaneous</strong> now — it shows under your category&rsquo;s Others, and moves to your own
            kind the moment we add it.
          </p>
        </div>
        {!requestsMeasured ? (
          <p role="alert" className="text-sm" style={{ color: 'var(--m-ink)' }}>
            <strong>We couldn&rsquo;t load your requests.</strong> Any
            request you have already sent us is still with us and still being
            reviewed — it is not shown here right now.
          </p>
        ) : null}
        <ul className="divide-y bg-[rgb(var(--sn-frame-bg))] rounded-[var(--sn-frame-radius)] shadow-sn-frame">
          {myRequests.length > 0 ? (
            <li>
              <Link href={SERVICE_REQUESTS_HREF} className="flex min-h-12 items-center gap-3 px-3 py-2 text-sm" data-your-requests-row="">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium" style={{ color: 'var(--m-ink)' }}>Your requests</span>
                  <span className="block text-[13px]" style={{ color: 'var(--m-slate-2)' }}>
                    {waitingRequests ? `${waitingRequests} waiting · ` : ''}
                    {myRequests.length} sent
                  </span>
                </span>
                {waitingRequests ? <RequestStatusPill status="pending" movedTo={null} /> : null}
                <ChevronRight aria-hidden className="h-4 w-4 shrink-0" strokeWidth={1.75} style={{ color: 'var(--m-slate-3)' }} />
              </Link>
            </li>
          ) : null}
          <li>
            <Link
              href={wantsCategoryForm ? `${SERVICE_REQUEST_NEW_HREF}?wantCategory=1` : SERVICE_REQUEST_NEW_HREF}
              className="flex min-h-12 items-center gap-3 px-3 py-2 text-sm font-semibold"
              style={{ color: 'var(--m-orange-deep)' }}
            >
              <span className="min-w-0 flex-1">Can&rsquo;t find yours? Tell us what you do</span>
              <ChevronRight aria-hidden className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            </Link>
          </li>
        </ul>
      </section>
      ) : (
        <span id={PROPOSE_CATEGORY_ANCHOR_ID} className="block scroll-mt-24" aria-hidden />
      )}

      {/* 🗂 THE CATEGORIES YOU SERVE — the events and faiths each one serves (the shipped panel, unchanged). Not a third
          section to pick any more: it folds shut at the foot of the one list, and opens in place (Lane E reading — see
          the PR: "No need to add coverage" retires ADDING it here; what each category serves is still edited here). */}
      {/* 🏷 On the Service cards tab it draws only when its ⚙'s "Categories" door asked (`?show=categories`), open. */}
      {face === 'shop' || search.show === 'categories' ? (
      <details
        id="categories"
        open={face === 'list' || undefined}
        className="scroll-mt-24 bg-[rgb(var(--sn-frame-bg))] rounded-[var(--sn-frame-radius)] shadow-sn-frame"
        data-shop-categories-fold=""
      >
        <summary className="flex min-h-12 cursor-pointer select-none items-center justify-between gap-2 px-4 py-3 text-[14px] font-medium text-ink">
          <span>
            Your categories
            <span className="block text-[13px] font-normal text-[color:var(--m-slate-2)]">the events and faiths each one serves</span>
          </span>
          <ChevronDown aria-hidden className="h-4 w-4 shrink-0" strokeWidth={1.75} style={{ color: 'var(--m-slate-3)' }} />
        </summary>
        <div className="border-t px-4 pb-4 pt-3" style={{ borderColor: 'var(--m-line)' }}>
          <CoveragePanel
            tree={coverageTree}
            coverages={coverageItems}
            coveragesUnread={coveragesUnread}
            eventTypeOptions={eventTypeOptions}
            faithOptions={faithOptions}
            parentUsage={{ used: coveredParentCount, cap: caps.parentCategories }}
          />
        </div>
      </details>
      ) : null}
    </div>
  );
}

/**
 * The inline "Add: <Category>" form (wizard-off fallback). Identical fields to
 * the pre-reskin add form; kept intact so a deep-linked ?add= still works.
 */
function AddServiceForm({
  addCategory,
  labelFor,
  showBranchPicker,
  branches,
  basePath,
  vendorProfileId,
  refinements,
  refinementInitial,
  giftLimitPct,
}: {
  addCategory: VendorCategory;
  labelFor: (cat: VendorCategory) => string;
  showBranchPicker: boolean;
  branches: { branch_id: string; branch_label: string }[];
  basePath: string;
  vendorProfileId: string;
  refinements: CategoryRefinements | null;
  refinementInitial: Record<string, unknown>;
  /** 🎁 `platform_settings.gift_limit_pct`, read once by the manager. */
  giftLimitPct: number;
}) {
  return (
    <>
    <form action={createVendorService} className="space-y-4">
      <input type="hidden" name="category" value={addCategory} />
      {/* v20: the live card preview — mirrors this form as you type. */}
      <ServiceCardLivePreview leafPathLabel={labelFor(addCategory)} />
      <Field
        label="Cover photo"
        htmlFor={`new-cover-${addCategory}`}
        help="The first thing couples see on this card. Required to publish."
      >
        {/* watermark: owner-locked 2026-07-03 — covers carry the SETNAYAN
            watermark like all marketplace photos. */}
        <FileUpload
          bucket="media"
          pathPrefix={`vendors/${vendorProfileId}/services`}
          name="primary_photo_r2_key"
          unsavedHint="press Add service below"
          maxSizeMB={5}
          acceptedTypes={['image/png', 'image/jpeg', 'image/webp']}
          mark="supplier"
          frame="square"
          previews="service-card"
          compressImage
          variant="square"
        />
      </Field>
      <Field
        label="Service name (optional)"
        htmlFor={`new-title-${addCategory}`}
        help="Name this listing so couples can tell your offerings apart — e.g. 'Classic Booth' vs '360 Booth'."
      >
        <input
          id={`new-title-${addCategory}`}
          name="title"
          type="text"
          maxLength={80}
          placeholder={labelFor(addCategory)}
          className="input-field"
        />
      </Field>
      <PricingBasisEditor
        idPrefix={`new-${addCategory}`}
        category={addCategory}
        defaults={{
          pricing_basis: 'fixed',
          starting_price_php: null,
          base_pax: null,
          added_pax_price_php: null,
          per_pax_price_php: null,
          min_pax: null,
          hour_base_php: null,
          min_hours: null,
          extra_hour_php: null,
        }}
        fixedExtra={<PriceBracketsEditor initial={[]} />}
      />
      <Field label="Crew size" htmlFor={`new-crew-${addCategory}`} help="How many people you bring on the day.">
        <input
          id={`new-crew-${addCategory}`}
          name="crew_size"
          type="number"
          min={0}
          step={1}
          className="input-field"
        />
      </Field>
      {/* ⚖ The supplier's own number — the save keeps it inside the plan's bookings per date per card (owner 2026-11-06). */}
      <Field
        label="Bookings per day (optional)"
        htmlFor={`new-cap-${addCategory}`}
        help="How many of this you can serve in a day — e.g. 2 photobooths → 2."
      >
        <input
          id={`new-cap-${addCategory}`}
          name="daily_capacity"
          type="number"
          min={1}
          step={1}
          className="input-field"
        />
      </Field>
      <IncludedFlags
        idPrefix={`new-${addCategory}`}
        category={addCategory}
        defaults={{ crew_meal_included: false, transport_included: false, transport_flat_fee_php: null }}
      />
      <LastMinuteFields idPrefix={`new-${addCategory}`} />
      {showBranchPicker ? (
        <BranchSelect id={`new-branch-${addCategory}`} branches={branches} defaultValue="" />
      ) : null}
      <DiscountsEditor initial={[]} />
      <InclusionsEditor initial={[]} />
      <ShowcaseMediaFields vendorProfileId={vendorProfileId} unsavedHint="press Add service below" />
      <SetnayanGiftField idPrefix={`new-${addCategory}`} giftOn={false} limitPct={giftLimitPct} />
      <div className="flex items-center justify-between">
        <Link href={basePath} className="text-[13px]" style={{ color: 'var(--m-slate-2)' }}>
          Cancel
        </Link>
        <SubmitButton className="button-primary" pendingLabel="Adding…">
          Add service
        </SubmitButton>
      </div>
    </form>
    {/* Refinement chips — category-level, saved on their own (sibling of the
        create form). Available before the first listing exists since they key
        on the category, not the service row. */}
    {refinements ? (
      <div className="mt-3">
        <RefinementsEditor
          canonicalService={addCategory}
          refinements={refinements}
          initial={refinementInitial}
          leafLabel={labelFor(addCategory)}
        />
      </div>
    ) : null}
    </>
  );
}

/**
 * Last-minute booking fields (Setnayan AI §4). Unchanged behaviour; restyled to
 * the editorial palette.
 */
function LastMinuteFields({
  idPrefix,
  leadDefault,
  endDefault,
  surchargeDefault,
}: {
  idPrefix: string;
  leadDefault?: number | null;
  endDefault?: number | null;
  surchargeDefault?: number | null;
}) {
  return (
    <div className="space-y-2 border-t pt-3" style={{ borderColor: 'var(--m-line)' }}>
      <p className="text-sm font-medium" style={{ color: 'var(--m-ink)' }}>
        Last-minute bookings
      </p>
      <p className="text-[13px]" style={{ color: 'var(--m-slate-2)' }}>
        Setnayan AI surfaces you to couples close to their date. Set your
        comfortable lead time, how late you&rsquo;ll still take a rush booking,
        and an optional surcharge for it.
      </p>
      <Field
        label="Recommended lead time (months)"
        htmlFor={`${idPrefix}-lm-lead`}
        help="Book-by-here, no rush. Fractional OK — 0.5 ≈ 2 weeks. Blank = no lead time, always bookable."
      >
        <input
          id={`${idPrefix}-lm-lead`}
          name="recommended_lead_time_months"
          type="number"
          min={0}
          step="0.5"
          defaultValue={leadDefault ?? ''}
          className="input-field"
        />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          label="Accept until (months before)"
          htmlFor={`${idPrefix}-lm-end`}
          help="Latest you&rsquo;ll accept. Blank = up to the night before."
        >
          <input
            id={`${idPrefix}-lm-end`}
            name="last_minute_end_months"
            type="number"
            min={0}
            step={1}
            defaultValue={endDefault ?? ''}
            className="input-field"
          />
        </Field>
        <Field label="Late surcharge (%)" htmlFor={`${idPrefix}-lm-pct`} help="Optional, 0–100. Blank = same price.">
          <input
            id={`${idPrefix}-lm-pct`}
            name="last_minute_surcharge_pct"
            type="number"
            min={0}
            max={100}
            step={1}
            defaultValue={surchargeDefault ?? ''}
            className="input-field"
          />
        </Field>
      </div>
      <p className="text-[13px]" style={{ color: 'var(--m-slate-3)' }}>
        Make sure you can honor bookings all the way up to your &ldquo;accept
        until&rdquo; point.
      </p>
    </div>
  );
}

/**
 * Branch-scoped grouping picker (Branches V1.x) — Enterprise-with-branches only.
 */
function BranchSelect({
  id,
  branches,
  defaultValue,
  inactiveOption = null,
}: {
  id: string;
  branches: { branch_id: string; branch_label: string }[];
  defaultValue: string;
  /**
   * The branch this card is ALREADY filed under, when that branch is no longer
   * paid for. It is offered so the value the card holds is still on the list —
   * a <select> whose defaultValue names no option silently falls back to the
   * first one, so leaving it out would move the card to "Main (no branch)" the
   * next time the vendor saved an unrelated field, with nothing said. It is
   * marked, and the server refuses it for any card not already on it.
   */
  inactiveOption?: { branch_id: string; branch_label: string } | null;
}) {
  return (
    <Field
      label="Branch"
      htmlFor={id}
      help="Which location offers this service. Only branches you have paid for can be chosen."
    >
      <select id={id} name="branch_id" defaultValue={defaultValue} className="input-field cursor-pointer">
        <option value="">Main (no branch)</option>
        {branches.map((b) => (
          <option key={b.branch_id} value={b.branch_id}>
            {b.branch_label}
          </option>
        ))}
        {inactiveOption ? (
          <option key={inactiveOption.branch_id} value={inactiveOption.branch_id}>
            {inactiveOption.branch_label} (not active)
          </option>
        ) : null}
      </select>
    </Field>
  );
}

// ── Discount type labels ─────────────────────────────────────────────────────
const DISCOUNT_TYPE_LABELS: Record<string, string> = {
  early_booking: 'Early Booking',
  off_peak: 'Off-Peak',
  bundle: 'Package Bundle',
  promo: 'Limited-Time Promo',
  returning: 'Returning Couple',
};

// ── Child-list DB rows → editor drafts (Phase 3b) ────────────────────────────
// The fetched rows carry ISO/number values; the editors take string-typed draft
// rows. These map one to the other (dates → YYYY-MM-DD for <input type="date">).
/**
 * The Setnayan gift — a yes or a no, and the retired free text shown back.
 *
 * ── WHAT CHANGED, AND WHY BOTH HALVES ARE HERE (owner 2026-09-09) ──────────
 * This was a 500-character free-text box. The gift is now ONE thing — Papic
 * credits — sized at 40% of the booking fee, capped at the 50,000-credit rung,
 * and computed from a price that does not exist while a card is advertised. So
 * there is no amount to set and no product to pick: *"it is either a yes or a
 * no"*. The control is a pair of radios.
 *
 * 🔑 THE OLD TEXT IS STILL SHOWN, READ-ONLY, WHEN A CARD HAS ONE. Retiring it
 * as the CONTROL is not the same as deleting it as DATA: the two cards live in
 * production when this shipped promise "Free 1-hour extension for Setnayan
 * couples" and "FREE", and those promises are still live in chat. A supplier
 * who can no longer see what their own card says would have no way to know what
 * they are still bound to.
 *
 * ⚠ RADIOS, NOT A CHECKBOX. An unchecked checkbox submits nothing, and the save
 * RPC treats a MISSING key as "leave the stored value alone" — the rule that
 * stops this retirement from erasing those two rows. A radio pair always sends
 * one value, so "no" is a real answer rather than an absence.
 */
function SetnayanGiftField({
  idPrefix,
  giftOn,
  legacyPerkText,
  limitPct,
}: {
  idPrefix: string;
  giftOn: boolean;
  legacyPerkText?: string;
  /**
   * 🎁 The gift limit, % of the booking fee — the ADMIN SETTING `platform_settings.gift_limit_pct` (C2, THE ONE BUILD
   * spec §5 #3). Absent → its ruled default (`giftLimitPctOrDefault`), never a typed "40".
   */
  limitPct?: number | null;
}) {
  const cap = giftLimitPctOrDefault(limitPct);
  return (
    <div className="space-y-2 border-t pt-3" style={{ borderColor: 'var(--m-line)' }}>
      <div className="flex items-center gap-2">
        <Gift aria-hidden className="h-4 w-4" strokeWidth={1.75} style={{ color: 'var(--m-orange-2)' }} />
        <p className="text-sm font-semibold" style={{ color: 'var(--m-ink)' }}>
          Setnayan gift
        </p>
        <span
          className="inline-flex items-center rounded-full px-2 py-0.5 tabular-nums text-[12px] uppercase tracking-[0.1em]"
          style={{ background: 'var(--m-paper-2)', color: 'var(--m-slate-2)' }}
        >
          Optional
        </span>
      </div>
      <p className="text-[13px]" style={{ color: 'var(--m-slate)' }}>
        Say yes and every couple who books this card gets free Papic photos for their
        event — a real Setnayan product, given in your name. How many is worked out from
        your booking fee and appears on the quote, so there is nothing here to set. It is added
        to your lock bill beside the fee, capped at {cap}% of it.
      </p>
      <fieldset className="flex gap-2">
        <legend className="sr-only">Include a Setnayan gift</legend>
        {[
          { value: 'on', label: 'Yes, include it', on: true },
          { value: 'off', label: 'No, not on this card', on: false },
        ].map((opt) => (
          <label
            key={opt.value}
            className="flex min-h-[44px] flex-1 cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm"
            style={{ borderColor: 'var(--m-orange-3)', background: 'var(--m-paper)', color: 'var(--m-ink)' }}
          >
            <input
              type="radio"
              name="includes_setnayan_gift"
              id={`${idPrefix}-gift-${opt.value}`}
              value={opt.value}
              defaultChecked={giftOn === opt.on}
            />
            {opt.label}
          </label>
        ))}
      </fieldset>
      {legacyPerkText?.trim() ? (
        <p className="text-[13px]" style={{ color: 'var(--m-slate)' }}>
          <span className="font-medium" style={{ color: 'var(--m-ink)' }}>
            This card also still promises:
          </span>{' '}
          &ldquo;{legacyPerkText.trim()}&rdquo; — your own wording, from before the gift became a
          yes/no. It is still revealed in chat and still binding. It can no longer be edited here;
          ask Setnayan to change or remove it.
        </p>
      ) : null}
    </div>
  );
}

/**
 * Inline discount badge shown on the service row for the FIRST (best-ordered)
 * discount, with a "+N" suffix when the service carries more (multi-discount ·
 * Phase 3b). Renders the first row's value with its unit (% or ₱).
 */
function DiscountBadge({
  type,
  value,
  unit,
  expiresAt,
  extraCount = 0,
}: {
  type: string;
  value: number | null;
  unit?: 'pct' | 'php';
  expiresAt: string | null;
  extraCount?: number;
}) {
  const label = DISCOUNT_TYPE_LABELS[type] ?? type;
  const expired = expiresAt ? new Date(expiresAt) < new Date() : false;
  if (expired) return null;
  const valueLabel =
    value != null ? (unit === 'php' ? ` · ${formatPhp(value)}` : ` · ${value}%`) : '';
  return (
    <span
      className="hidden shrink-0 items-center gap-1 rounded-full px-2 py-0.5 tabular-nums text-[12px] uppercase tracking-[0.1em] sm:inline-flex"
      style={{ background: 'var(--m-orange-4)', color: 'var(--m-orange-deep)' }}
    >
      <Tag className="h-3 w-3" strokeWidth={2} />
      {label}
      {valueLabel}
      {extraCount > 0 ? ` +${formatCount(extraCount)}` : ''}
    </span>
  );
}

/**
 * `searchParams` arrive decoded already. A second `decodeURIComponent` threw a `URIError` on any message holding a
 * bare `%` ("…between 0 and 100%."), and that broke the whole Shop page (supplier dashboard audit, 2026-11-17).
 * The try keeps an older double-encoded link readable.
 */
function safeDecode(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}
