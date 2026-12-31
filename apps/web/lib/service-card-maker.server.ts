import 'server-only';

import { needsBiggerPlan, type PlanRoom } from '@/lib/plan-room';
import { isServiceCardId } from '@/lib/service-card-id';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  VENDOR_CATEGORY_LABEL,
  isCanonicalService,
  type VendorCategory,
} from '@/lib/vendors';
import { primaryTileForVendorCategory } from '@/lib/vendor-category-taxonomy';
import {
  fetchVendorCoverages,
  getCoverageTaxonomy,
  resolveCoverageLabels,
  type CoverageParent,
} from '@/lib/vendor-coverages';
import { getVendorServableEventTypes } from '@/lib/event-types-db';
import { FAITH_REGISTRY } from '@/lib/faith-registry';
import { DAILY_CAPACITY_MAX, planHasBranches } from '@/lib/vendor-tier-caps';
import { fetchCapsWithAddOns } from '@/lib/vendor-ultra-addons';
import { bookingsPerDateHelp } from '@/lib/card-bookings-per-date';
import { isAvailabilityStyle, type AvailabilityStyle } from '@/lib/availability-styles';
import { parentsOfKind, standingForCategory } from '@/lib/vendor-category-parents';
import { buildLeafIndex, cardKindLabel, humanizeKind, type LeafIndex } from '@/lib/service-card-kind';
import type { TradeMatch } from '@/lib/kind-search-trades';
import { reviewedAliasesByLiveTrade } from '@/lib/service-trade-aliases';
import { getReviewedTradeAliasRows } from '@/lib/service-trade-aliases-db';
import { getServiceMergeForwards } from '@/lib/service-merge-forward-db';
import {
  coverageAskFor,
  signupCoveredLeaves,
  supplierTypeForShop,
  type SupplierType,
} from '@/lib/service-card-maker';
import { fetchVendorBranches, branchIsUsable } from '@/lib/vendor-branches';
import { createAdminClient } from '@/lib/supabase/admin';
import { isCardState } from '@/lib/card-merge';
import { liveKindGroups } from '@/lib/service-card-kind-groups';
import { fetchShopGiftPacks, fetchShopGiftStock } from '@/lib/shop-gifts.server';
import { freeByKind, type FreeByKind, type ShopGiftPack } from '@/lib/shop-gifts';
import type { CategoryGroup, MakerEditing, MakerSchedule } from '@/app/vendor-dashboard/services/_components/canvas-maker';
import type { CanvasInitial } from '@/lib/canvas-initial';
import { displayUrlForStoredAsset } from '@/lib/uploads';
import { bracketsToDrafts, discountsToDrafts, inclusionsToDrafts } from '@/lib/vendor-service-drafts';
import type { VendorServiceDiscount, VendorServiceInclusion, VendorServicePriceBracket } from '@/lib/vendor-services';
import { rowToDraft, type PaymentScheduleItemRow } from '@/lib/vendor-service-payment-schedules';
import type { VendorServiceTimeSlot } from '@/lib/vendor-time-slots';
import type { AudienceOption } from '@/lib/canvas-audience-groups';
import { fetchCategoryChipRefinementsMany, type CategoryRefinements } from '@/lib/vendor-service-attributes';
import { loadCardCheckRules, type CardCheckRules } from '@/lib/service-card-checks.server';
import { installedAvTemplates, readTemplatesLayout, type AvTemplate } from '@/lib/toolkit-templates';
import { SCHEDULE_OR_HALL_POOLS } from '@/lib/schedule-pool-kinds';

/**
 * service-card-maker.server.ts — EVERYTHING THE SIMPLER MAKER READS, read once, for all three doors.
 *
 * `/services/new` (the kind is asked on the card) · `/services/new/[category]` (the kind came with the address: a
 * copy `?from=`, a couple's link `?claim=`) · `/services/[serviceId]` (an existing card — the edit sheet). Before
 * 2026-10-14 the first two pages each carried their own copy of these reads; one loader means one count of requests
 * and one place a refusal rule is asked.
 *
 * Every read fails SOFT to "less to choose from" — never to an empty maker nobody can finish, never to a refusal.
 *
 * REQUESTS (2026-10-14, counted from the code — re-count with `grep -n "from('" this file + the readers it calls):
 * the shared ones the old `/services/new` already made, LESS the coverage re-read `coverageParents()` made (the
 * families are derived from the coverages read here) and LESS `getTaxonomy()` (legacy kind labels come from the
 * coverage tree already read), PLUS the shop's schedules (pools + which kind books on which).
 */

export type MakerContext = {
  categoryOptions: CategoryGroup[];
  tradeOptions: TradeMatch[];
  coverageNames: string[];
  otherCategories: { value: string; label: string }[];
  coverages: { id: number; label: string }[];
  eventTypeOptions: AudienceOption[];
  faithOptions: AudienceOption[];
  coverageAudience: Record<number, { eventTypes: string[]; faiths: string[] }>;
  coverageAllowed: Record<number, string[] | null>;
  firstCardEver: boolean;
  supplierType: SupplierType;
  folderOfKind: Record<string, string>;
  coverageAsk: Record<string, { leaf: string; label: string }>;
  /** 🚪 How many kinds of business the plan still has room for (`lib/plan-room.ts`). `null` = no limit, or unread. */
  planRoom: PlanRoom;
  schedules: MakerSchedule[];
  scheduleOfKind: Record<string, string>;
  branches: { id: string; label: string; usable: boolean }[];
  leaves: LeafIndex;
  /** A covered kind the shop has exactly one of — the maker pre-picks it. */
  onlyKind: string | null;
  /**
   * ➕ Every kind that already has a card on this shop, once each — the Add-a-service picker's "On your shop" rows.
   * 🔒 `null` = the read was REFUSED, never `[]`: an empty list would offer to add what may already be on the shop as if
   * nothing were there. The picker says so and offers nothing (`AddServicePicker`).
   */
  ownKinds: string[] | null;
  /**
   * A card's bookings per date, inside the plan (owner 2026-11-06): `cap` = the plan's number plus any bought
   * "+1 booking per date"; `help` = the words beside the field. Set on every plan (Free · Verified 1, owner 2026-11-06);
   * the type stays nullable for the editor's existing blank-field path.
   */
  bookingsPerDate: { cap: number | null; help: string | null };
  /**
   * 🗓 The recommended Availability style per service (step 3): every `canonical_service_taxonomy` row an admin set
   * (step 2). `null` = the read was REFUSED — the maker then draws no recommendation, never "Not set".
   */
  availabilityOf: Record<string, AvailabilityStyle> | null;
  /**
   * 🧩 The availability templates the shop installed from the Toolkit (`store_layout.templates.av`) — the Availability
   * row's "From a template". `null` = the shop row could not be read (the row then offers none, never guessed).
   */
  avTemplates: AvTemplate[] | null;
  kindLabel: (kind: string) => string;
  /**
   * 🗂 THE SERVICES ROW'S SECOND LINE (Card Maker HYBRID, owner-approved 17 Nov): where a service sits in the live
   * taxonomy, "Group › Category" (e.g. "Venues & Simbahan › Reception Venues"). Read from the same tree the kind sheet
   * groups by — never typed. `null` = not a live service (an old kind, Other): the row then says nothing.
   */
  kindPath: (kind: string) => string | null;
  /**
   * 🎁 THE CARD'S GIFT ROW (makers prototype 7 Nov 2026 § 3) — the giftable packs on the live catalogue and what this
   * shop can still offer of each kind. `null` = could not be read (the row then offers No gift · Setnayan gift and
   * lists the packs as unreadable — never as empty stock).
   */
  giftPacks: ShopGiftPack[] | null;
  giftFree: FreeByKind | null;
  /**
   * 🃏 THE CARD CHECKS — FIX BEFORE CREATE (owner 2026-10-26): the claim words this shop may not use + the live trades
   * with their reviewed aliases. Read in the same batch as everything else (2 requests for the words; the trades ride
   * the per-request cache of the taxonomy and aliases this loader already reads). Each half `null` when unread.
   */
  checkRules: CardCheckRules;
};

export async function loadMakerContext(
  supabase: SupabaseClient,
  vendorProfileId: string,
  opts: {
    fixedCategory?: string | null;
    withKindList?: boolean;
    /** The kind comes with the address, but the plan has no room for it: read the list too, so another can be picked. */
    kindListWithoutRoom?: boolean;
  } = {},
): Promise<MakerContext> {

  let coveragesUnread = false;
  const [ownRowsRes, tierRes, tree, vendorCoverages, eventTypes, poolsRes, poolCatsRes, giftPacks, giftStock, checkRules, availabilityRes] = await Promise.all([
    supabase.from('vendor_services').select('category').eq('vendor_profile_id', vendorProfileId),
    supabase.from('vendor_profiles').select('tier_state, is_founder, services, store_layout').eq('vendor_profile_id', vendorProfileId).maybeSingle(),
    getCoverageTaxonomy().catch(() => [] as CoverageParent[]),
    fetchVendorCoverages(supabase, vendorProfileId).catch(() => {
      coveragesUnread = true;
      return [];
    }),
    getVendorServableEventTypes().catch(() => []),
    supabase
      .from('vendor_schedule_pools')
      .select('pool_id, calendar_name, pool_label, daily_booking_capacity')
      .eq('vendor_profile_id', vendorProfileId)
      .eq('is_active', true)
      .or(SCHEDULE_OR_HALL_POOLS),
    supabase
      .from('vendor_schedule_pool_categories')
      .select('category_key, pool_id')
      .eq('vendor_profile_id', vendorProfileId),
    // 🎁 the Gift row — in the same batch, never one read after another. Each fails soft to null (logged inside).
    // 🔒 The catalogue's gift price is withheld from a session (G6): the packs are read with the service role.
    fetchShopGiftPacks(createAdminClient()).catch(() => null),
    fetchShopGiftStock(supabase, vendorProfileId).catch(() => null),
    // 🃏 the card checks — fails soft per half (never to an empty list, which would read as "nothing to fix").
    loadCardCheckRules(vendorProfileId).catch((): CardCheckRules => ({ claimWords: null, trades: null })),
    // 🗓 the Availability row's "Recommended for …" (step 3) — only the services an admin has set; same batch.
    supabase
      .from('canonical_service_taxonomy')
      .select('canonical_service, availability_style')
      .not('availability_style', 'is', null)
      .then(
        (r) => r,
        () => ({ data: null, error: { message: 'availability read threw' } }),
      ),
  ]);
  if (availabilityRes.error) console.error('[supabase-error] lib/service-card-maker.server.ts · from:canonical_service_taxonomy.select (availability)', availabilityRes.error);
  const availabilityOf: Record<string, AvailabilityStyle> | null = availabilityRes.error ? null : {};
  if (availabilityOf) {
    for (const r of (availabilityRes.data ?? []) as { canonical_service: string; availability_style: unknown }[]) {
      if (isAvailabilityStyle(r.availability_style)) availabilityOf[r.canonical_service] = r.availability_style;
    }
  }
  const coverageLabels = await resolveCoverageLabels().catch(() => null);

  if (ownRowsRes.error) console.error('[supabase-error] lib/service-card-maker.server.ts · from:vendor_services.select (own kinds)', ownRowsRes.error);
  const ownCategories = ((ownRowsRes.data ?? []) as { category: string }[]).map((r) => r.category);
  const cardsByCategory: Record<string, number> = {};
  for (const c of ownCategories) cardsByCategory[c] = (cardsByCategory[c] ?? 0) + 1;

  const tierRow = tierRes.data as { tier_state?: string | null; is_founder?: boolean | null; services?: string[] | null; store_layout?: unknown } | null;
  // The plan's allowances PLUS the Ultra add-ons the shop bought (owner 2026-11-06), the same read as the save's.
  const baseCaps = await fetchCapsWithAddOns(supabase, vendorProfileId, tierRow?.tier_state);
  // No plan cap since 2026-11-18 (ruling 17): the ceiling is the same on every plan.
  const bookingsPerDate = {
    cap: DAILY_CAPACITY_MAX,
    help: bookingsPerDateHelp(),
  };
  // Founder override, identical to the save's (owner 2026-06-09).
  const caps =
    tierRow?.is_founder === true
      ? { ...baseCaps, parentCategories: Infinity, serviceCardsTotal: Infinity }
      : baseCaps;

  const leaves = buildLeafIndex(tree);
  // The families already claimed — cards ∪ coverages, the SAME union the save counts (coverageParents() reads the
  // coverages again; they are already here).
  /* 🧰 THE KIND PICKED AT SIGN-UP COUNTS AS COVERED (owner-approved 2026-11-14, cut 3 of the supplier's eleven jobs —
     DECISION_LOG "THE SEVEN SUPPLIER CUTS ARE APPROVED": "never re-ask the category picked at sign-up"). A one-kind
     sign-up writes `vendor_profiles.services` but no coverage row (`app/open-shop/actions.ts` writes coverages only
     when services were ADDED), so the maker opened on the whole catalogue and then asked "Add Florals to what you
     do?". Its live leaves now stand beside the coverage rows: listed under "What you cover", pre-picked when it is
     the shop's one kind, and never asked about. Nothing is written — the read only. */
  const signupLeaves = (tierRow?.services ?? []).filter(
    (s, i, all) => leaves.label.has(s) && all.indexOf(s) === i && !vendorCoverages.some((c) => c.canonical_service === s),
  );
  const coveredLeafSet = new Set([...vendorCoverages.map((c) => c.canonical_service), ...signupLeaves]);
  /* 🧰 …and the COARSE category sign-up stores first counts as covered too (walk step 3, 2026-11-16 — "Add Florals to
     what you do?" after Create): each sign-up entry resolves through `coverageLeafForKind`, the same rule the question
     asks with. Only the covered set grows — what "What you cover" lists is unchanged. Read only. */
  for (const leaf of signupCoveredLeaves(tierRow?.services, leaves)) coveredLeafSet.add(leaf);
  const existingParents = new Set<string>([
    ...ownCategories.flatMap((c) => parentsOfKind(c, leaves)),
    ...[...coveredLeafSet].map((l) => leaves.folder.get(l)).filter((f): f is string => Boolean(f)),
  ]);
  // 🚪 The room the plan has, counted as the save counts it. A half that could not be read = no word about it at all.
  const planRoom: PlanRoom =
    tierRes.error || ownRowsRes.error || coveragesUnread || tree.length === 0 || caps.parentCategories === Infinity
      ? null
      : {
          covers: caps.parentCategories,
          taken: [
            ...new Set([
              ...ownCategories.flatMap((c) => parentsOfKind(c, leaves)),
              ...vendorCoverages.map((c) => leaves.folder.get(c.canonical_service)).filter((f): f is string => Boolean(f)),
            ]),
          ],
          kindsOf: Object.fromEntries(
            [...leaves.folder.keys(), ...(opts.fixedCategory ? [opts.fixedCategory] : [])].map((k) => [k, parentsOfKind(k, leaves)]),
          ),
        };
  const withKindList =
    (opts.withKindList ?? true) ||
    (opts.kindListWithoutRoom === true && !!opts.fixedCategory && needsBiggerPlan(planRoom, opts.fixedCategory));
  const standingOf = (key: string) =>
    standingForCategory(key, {
      existingParents,
      cardsByCategory,
      parentCategories: caps.parentCategories,
      leaves,
    });

  // Legacy kind labels from the tree already read (tile → label) — `getTaxonomy()` is no longer a second read.
  const tileLabel = new Map<string, string>();
  for (const p of tree) for (const b of p.branches) tileLabel.set(b.tileId, b.label);
  const labelFor = (cat: VendorCategory): string => {
    const tile = primaryTileForVendorCategory(cat);
    return (tile ? tileLabel.get(tile) : undefined) ?? VENDOR_CATEGORY_LABEL[cat];
  };
  const kindLabel = (kind: string): string =>
    cardKindLabel(kind, leaves, isCanonicalService(kind) ? labelFor(kind as VendorCategory) : null);

  // ── The kind list: the shop's own words first (owner 2026-08-28 "yes their own words") ──
  const coverageKindOptions = vendorCoverages.map((c) => {
    const st = standingOf(c.canonical_service);
    return {
      value: c.canonical_service,
      label: coverageLabels ? coverageLabels.leafLabel(c.canonical_service) : humanizeKind(c.canonical_service),
      standing: st.standing === 'locked' ? ('locked' as const) : ('covered' as const),
      why: st.standing === 'locked' ? st.why : undefined,
    };
  });
  /* 🧰 …and the kind picked at sign-up, beside them (cut 3) — the same row shape, so it is listed and pre-picked alike. */
  const signupKindOptions = signupLeaves.map((kind) => {
    const st = standingOf(kind);
    return {
      value: kind,
      label: coverageLabels ? coverageLabels.leafLabel(kind) : humanizeKind(kind),
      standing: st.standing === 'locked' ? ('locked' as const) : ('covered' as const),
      why: st.standing === 'locked' ? st.why : undefined,
    };
  });
  coverageKindOptions.push(...signupKindOptions);
  const leadWithOwnWords = coverageKindOptions.some((o) => o.standing === 'covered');
  // "Something else" — the LIVE taxonomy (Admin › Categories), one fold per top-level group (owner 2026-11-04: "why
  // is it that i only see these categories when we have a whole spectrum"; 2026-10-26 "the taxonomy has one source").
  // The hard-coded SERVICE_GROUPS list no longer draws this sheet. lib/service-card-kind-groups.ts
  const liveGroups: CategoryGroup[] = withKindList
    ? liveKindGroups({
        tree,
        standingOf,
        ownCategories,
        leadWithOwnWords,
        kindLabel,
        alreadyListed: new Set(coverageKindOptions.map((o) => o.value)),
      })
    : [];
  const categoryOptions: CategoryGroup[] = withKindList
    ? [
        ...(coverageKindOptions.length > 0
          ? [{ key: 'your-coverage', label: 'What you cover', options: coverageKindOptions }]
          : []),
        ...liveGroups,
      ]
    : [];

  // ── Every live trade, for the search band (C1 2026-08-28) — reviewed aliases ride along (C2) ──
  let tradeOptions: TradeMatch[] = [];
  if (withKindList) {
    const liveTradeKeys = new Set<string>(
      tree.flatMap((p) => p.branches.flatMap((b) => b.leaves.map((l) => l.canonicalService))),
    );
    const [aliasRows, mergeForwards] = await Promise.all([
      getReviewedTradeAliasRows().catch(() => []),
      getServiceMergeForwards().catch(() => ({})),
    ]);
    const aliasesByLiveKey = reviewedAliasesByLiveTrade(aliasRows, mergeForwards, liveTradeKeys);
    tradeOptions = tree.flatMap((p) =>
      p.branches.flatMap((b) =>
        b.leaves.map((l) => {
          const st = standingOf(l.canonicalService);
          return {
            key: l.canonicalService,
            label: l.label,
            branch: b.label,
            standing: st.standing,
            why: st.standing === 'locked' ? st.why : undefined,
            aliases: aliasesByLiveKey.get(l.canonicalService),
          };
        }),
      ),
    );
  }

  // ── 🏷 which kinds would ask "Add <kind> to what you do?" — every kind the sheet can offer ──
  const coverageAsk: Record<string, { leaf: string; label: string }> = {};
  const askable = new Set<string>([
    ...categoryOptions.flatMap((g) => g.options.map((o) => o.value)),
    ...tradeOptions.map((t) => t.key),
    ...(opts.fixedCategory ? [opts.fixedCategory] : []),
  ]);
  for (const k of askable) {
    const a = coverageAskFor(k, leaves, coveredLeafSet);
    if (a) coverageAsk[k] = { leaf: a.leaf, label: coverageLabels ? coverageLabels.leafLabel(a.leaf) : a.label };
  }

  const folderOfKind: Record<string, string> = {};
  for (const [k, f] of leaves.folder) folderOfKind[k] = f;

  const supplierType = supplierTypeForShop([
    ...vendorCoverages.map((c) => ({ kind: c.canonical_service, folder: leaves.folder.get(c.canonical_service) ?? null })),
    ...ownCategories.map((c) => ({ kind: c, folder: leaves.folder.get(c) ?? null })),
  ]);

  // ── Schedules — the shop's active pools and which kind books on which (Schedule row) ──
  const pools = ((poolsRes.data ?? []) as {
    pool_id: string;
    calendar_name: string | null;
    pool_label: string | null;
    daily_booking_capacity: number | null;
  }[]).map((p) => ({
    id: p.pool_id,
    name: (p.calendar_name?.trim() || (p.pool_label ? kindLabel(p.pool_label) : '') || 'Main').slice(0, 60),
    perDay: p.daily_booking_capacity ?? null,
  }));
  const activePool = new Set(pools.map((p) => p.id));
  const scheduleOfKind: Record<string, string> = {};
  for (const r of (poolCatsRes.data ?? []) as { category_key: string; pool_id: string }[]) {
    if (activePool.has(r.pool_id)) scheduleOfKind[r.category_key] = r.pool_id;
  }

  // ── Branches (Pro includes some, Ultra includes more + buys — owner 2026-11-04) — only a live branch may be chosen ──
  // A lapsed branch stays LISTED (not choosable) so a card filed under it keeps naming it — dropping it would
  // relabel that card "You" and the save would move it (owner 2026-08-28 "paid").
  const branches = planHasBranches(tierRow?.tier_state ?? null)
    ? (await fetchVendorBranches(supabase, vendorProfileId, createAdminClient()).catch(() => []))
        .filter((b) => b.status !== 'cancelled')
        .map((b) => ({ id: b.branch_id, label: b.branch_label, usable: branchIsUsable(b.status) }))
    : [];

  // ── Audience (who it's for) ──
  const allowedByLeaf = new Map<string, string[] | null>();
  for (const p of tree) for (const b of p.branches) for (const l of b.leaves) allowedByLeaf.set(l.canonicalService, l.allowedEventTypes);
  const coverageAudience: Record<number, { eventTypes: string[]; faiths: string[] }> = {};
  const coverageAllowed: Record<number, string[] | null> = {};
  for (const c of vendorCoverages) {
    coverageAudience[c.id] = { eventTypes: c.event_types ?? [], faiths: c.faiths ?? [] };
    coverageAllowed[c.id] = allowedByLeaf.get(c.canonical_service) ?? null;
  }

  const coveredChoices = coverageKindOptions.filter((o) => o.standing === 'covered');
  /* 🗂 "Group › Category" for each live service — a level is never said twice in a row (as `pathLabel`). */
  const kindPathOf = new Map<string, string>();
  for (const p of tree)
    for (const b of p.branches)
      for (const l of b.leaves) if (!kindPathOf.has(l.canonicalService)) kindPathOf.set(l.canonicalService, b.label && b.label !== p.label ? `${p.label} › ${b.label}` : p.label);

  return {
    categoryOptions,
    tradeOptions,
    coverageNames: vendorCoverages
      .map((c) => (coverageLabels ? coverageLabels.leafLabel(c.canonical_service) : c.canonical_service))
      .filter((n): n is string => typeof n === 'string' && n.length > 0),
    otherCategories: Array.from(new Set(ownCategories))
      .filter((c) => c !== opts.fixedCategory)
      .map((c) => ({ value: c, label: kindLabel(c) })),
    coverages: vendorCoverages.map((c) => ({
      id: c.id,
      label: coverageLabels ? coverageLabels.pathLabel(c.canonical_service) : c.canonical_service,
    })),
    eventTypeOptions: eventTypes.map((e) => ({ key: e.key, label: e.label })),
    faithOptions: FAITH_REGISTRY.map((f) => ({ key: f.faithCol, label: f.label })),
    coverageAudience,
    coverageAllowed,
    firstCardEver: ownCategories.length === 0,
    supplierType,
    folderOfKind,
    coverageAsk,
    planRoom,
    schedules: pools,
    scheduleOfKind,
    branches,
    leaves,
    onlyKind: coveredChoices.length === 1 ? (coveredChoices[0]?.value ?? null) : null,
    ownKinds: ownRowsRes.error ? null : Array.from(new Set(ownCategories)),
    bookingsPerDate,
    availabilityOf,
    avTemplates: tierRes.error || !tierRow ? null : installedAvTemplates(readTemplatesLayout((tierRow.store_layout as { templates?: unknown } | null)?.templates)),
    kindLabel,
    kindPath: (kind: string) => kindPathOf.get(kind) ?? null,
    giftPacks,
    giftFree: freeByKind(giftStock),
    checkRules,
  };
}

/**
 * The kind's chip details ("Details" fold) — its schema and the shop's saved values, two reads, made only when the
 * kind is known on the server (a fixed kind, a one-trade shop, an existing card). Fails soft to null (the fold then
 * points at the full details tool).
 */
export async function loadKindDetails(
  supabase: SupabaseClient,
  vendorProfileId: string,
  kind: string | null,
): Promise<{ refinements: CategoryRefinements; values: Record<string, unknown> } | null> {
  if (!kind) return null;
  try {
    const [schemas, payloadRes] = await Promise.all([
      fetchCategoryChipRefinementsMany(supabase, [kind]),
      supabase
        .from('vendor_service_attributes')
        .select('attribute_payload')
        .eq('vendor_profile_id', vendorProfileId)
        .eq('canonical_service', kind)
        .maybeSingle(),
    ]);
    const refinements = schemas.get(kind);
    if (!refinements) return null;
    return {
      refinements,
      values: ((payloadRes.data as { attribute_payload?: Record<string, unknown> | null } | null)?.attribute_payload ?? {}) as Record<string, unknown>,
    };
  } catch {
    return null;
  }
}

export type CardForEdit = {
  category: string;
  initial: CanvasInitial;
  editing: MakerEditing;
  /** Parts that could not be read. NON-EMPTY BLOCKS SAVE — the save replace-alls these lists, so saving over an
   *  unread (empty-looking) list would erase what the card really holds. Said on the card, never shown as "none". */
  unread: string[];
};

/**
 * AN EXISTING CARD, OPENED IN THE MAKER (the edit sheet). Every list the one save replaces is read HERE with its
 * error checked — the shared fetchers degrade a refused read to an empty list, which on a screen that saves the list
 * back would delete it. Owner-scoped on every read. `null` = no such card of this shop's. `'unread'` = the card's own
 * row could not be read: the card may well be there, so the page says "Couldn't load this card", never "not found"
 * (final check A5-G3-01).
 */
export async function loadCardForEdit(
  supabase: SupabaseClient,
  vendorProfileId: string,
  serviceId: string,
): Promise<CardForEdit | null | 'unread'> {
  if (!isServiceCardId(serviceId)) return null;
  // 🔀 What the server holds, looked at BEFORE the boxes are read: a change in between is then somebody else's, and the
  // save keeps it (`lib/card-merge.ts`). Unread = the page says so, as for the card itself.
  const { data: opened, error: openedError } = await createAdminClient().rpc('vendor_card_as_it_stands', {
    p_vendor_profile_id: vendorProfileId,
    p_service_id: serviceId,
  });
  if (openedError) {
    console.error('[supabase-error] lib/service-card-maker.server.ts · rpc:vendor_card_as_it_stands', openedError);
    return 'unread';
  }
  if (!isCardState(opened)) return null;
  const { data: row, error } = await supabase
    .from('vendor_services')
    .select(
      'vendor_service_id,category,title,pricing_basis,starting_price_php,base_pax,added_pax_price_php,per_pax_price_php,min_pax,hour_base_php,min_hours,extra_hour_php,unit_word,unit_base_php,initial_units,extra_unit_php,price_max,crew_size,crew_meal_included,transport_included,transport_flat_fee_php,recommended_lead_time_months,last_minute_end_months,last_minute_surcharge_pct,includes_setnayan_gift,gift_pack_code,coverage_id,primary_photo_r2_key,showcase_video_r2_key,showcase_photo_r2_keys,is_active,daily_capacity,availability_style,order_lead_days,usual_prep_days,branch_id,exclusive_perk_text,description,video_url,pay_plan_id',
    )
    .eq('vendor_service_id', serviceId)
    .eq('vendor_profile_id', vendorProfileId)
    .maybeSingle();
  if (error) console.error('[supabase-error] lib/service-card-maker.server.ts · from:vendor_services.select (card for edit)', error);
  if (error) return 'unread';
  if (!row) return null;
  const c = row as Record<string, unknown> & {
    category: string;
    title: string | null;
    primary_photo_r2_key: string | null;
    showcase_video_r2_key: string | null;
    showcase_photo_r2_keys: string[] | null;
  };

  const [disc, inc, brk, links, sched, addons, slots, member] = await Promise.all([
    supabase
      .from('vendor_service_discounts')
      .select('vendor_service_id,discount_type,rate,unit,min_lead_months,expires_at,conditions_md,sort_order')
      .eq('vendor_service_id', serviceId)
      .order('sort_order', { ascending: true }),
    supabase
      .from('vendor_service_inclusions')
      .select('vendor_service_id,label,sort_order')
      .eq('vendor_service_id', serviceId)
      .order('sort_order', { ascending: true }),
    supabase
      .from('vendor_service_price_brackets')
      .select('vendor_service_id,min_pax,max_pax,price_php,sort_order')
      .eq('vendor_service_id', serviceId)
      .order('sort_order', { ascending: true }),
    supabase
      .from('vendor_service_links')
      .select('linked_canonical_service,display_order')
      .eq('vendor_service_id', serviceId)
      .eq('vendor_profile_id', vendorProfileId)
      .order('display_order', { ascending: true }),
    supabase
      .from('vendor_service_payment_schedules')
      .select('*')
      .eq('vendor_service_id', serviceId)
      .order('seq', { ascending: true }),
    supabase
      .from('vendor_service_addons')
      .select('label,from_price_php,sort_order')
      .eq('vendor_service_id', serviceId)
      .order('sort_order', { ascending: true }),
    supabase
      .from('vendor_service_time_slots')
      .select('slot_id,vendor_service_id,slot_label,start_time,end_time,slot_capacity,display_order')
      .eq('vendor_service_id', serviceId)
      .eq('vendor_profile_id', vendorProfileId)
      .eq('is_active', true)
      .order('display_order', { ascending: true }),
    supabase
      .from('vendor_schedule_calendar_services')
      .select('pool_id')
      .eq('vendor_service_id', serviceId)
      .maybeSingle(),
  ]);
  const unread: string[] = [];
  if (disc.error) unread.push('discounts');
  if (inc.error) unread.push('what’s included');
  if (brk.error) unread.push('prices by guest count');
  if (links.error) unread.push('comes with');
  if (sched.error) unread.push('payment schedule');
  if (addons.error) unread.push('add-ons');
  if (slots.error) unread.push('time slots');

  const mediaRefs = [c.primary_photo_r2_key, c.showcase_video_r2_key, ...(c.showcase_photo_r2_keys ?? [])].filter(
    (k): k is string => typeof k === 'string' && k.length > 0,
  );
  const mediaDisplayUrls: Record<string, string> = {};
  await Promise.all(
    mediaRefs.map(async (ref) => {
      const url = await displayUrlForStoredAsset(ref).catch(() => null);
      if (url) mediaDisplayUrls[ref] = url;
    }),
  );

  const n = (v: unknown): number | null => (typeof v === 'number' ? v : v == null ? null : Number(v));
  const str = (v: unknown): string => (v == null ? '' : String(v));
  const initial: CanvasInitial = {
    sourceServiceId: serviceId,
    sourceTitle: c.title?.trim() || null,
    sourceWasOtherCategory: false,
    title: c.title?.trim() || '',
    description: typeof c.description === 'string' ? c.description : '',
    videoUrl: typeof c.video_url === 'string' ? c.video_url : '',
    includesSetnayanGift: c.includes_setnayan_gift === true,
    giftPackCode: typeof c.gift_pack_code === 'string' && c.gift_pack_code.length > 0 ? c.gift_pack_code : null,
    coverageId: str(c.coverage_id),
    crewSize: str(c.crew_size),
    recommendedLeadTimeMonths: str(c.recommended_lead_time_months),
    lastMinuteEndMonths: str(c.last_minute_end_months),
    lastMinuteSurchargePct: str(c.last_minute_surcharge_pct),
    pricing: {
      pricing_basis: (c.pricing_basis as 'fixed' | 'per_pax' | 'per_hour' | 'per_unit' | null) ?? 'fixed',
      starting_price_php: n(c.starting_price_php),
      base_pax: n(c.base_pax),
      added_pax_price_php: n(c.added_pax_price_php),
      per_pax_price_php: n(c.per_pax_price_php),
      min_pax: n(c.min_pax),
      hour_base_php: n(c.hour_base_php),
      min_hours: n(c.min_hours),
      extra_hour_php: n(c.extra_hour_php),
      // 📦 Card Maker part 7 (migration 20271352223098).
      unit_word: typeof c.unit_word === 'string' && c.unit_word.trim() !== '' ? c.unit_word : null,
      unit_base_php: n(c.unit_base_php),
      initial_units: n(c.initial_units),
      extra_unit_php: n(c.extra_unit_php),
      price_max: n(c.price_max),
    },
    included: {
      crew_meal_included: c.crew_meal_included === true,
      transport_included: c.transport_included === true,
      transport_flat_fee_php: n(c.transport_flat_fee_php),
    },
    brackets: bracketsToDrafts((brk.data ?? []) as VendorServicePriceBracket[]),
    discounts: discountsToDrafts((disc.data ?? []) as VendorServiceDiscount[]),
    inclusions: inclusionsToDrafts((inc.data ?? []) as VendorServiceInclusion[]),
    linkedCategories: ((links.data ?? []) as { linked_canonical_service: string }[]).map((l) => l.linked_canonical_service),
    coverPhotoR2Key: c.primary_photo_r2_key ?? null,
    showcaseVideoR2Key: c.showcase_video_r2_key ?? null,
    showcasePhotoR2Keys: c.showcase_photo_r2_keys ?? [],
    mediaDisplayUrls,
    // Choices are create-only in the save; the edit sheet keeps them as they are and never re-posts them.
    customization: { status: 'none_linked' },
  };
  const editing: MakerEditing = {
    serviceId,
    // The worth a line once carried is shown nowhere (owner 11 Nov 2026), so it is not sent to the page either.
    opened: JSON.stringify({ ...opened, inclusions: opened.inclusions.map((i) => ({ label: i.label })) }),
    payPlanId: typeof c.pay_plan_id === 'string' ? c.pay_plan_id : null,
    isActive: c.is_active === true,
    coverUrl: c.primary_photo_r2_key ? (mediaDisplayUrls[c.primary_photo_r2_key] ?? null) : null,
    coverKey: c.primary_photo_r2_key ?? null,
    dailyCapacity: str(c.daily_capacity),
    availabilityStyle: isAvailabilityStyle(c.availability_style) ? c.availability_style : null,
    orderLeadDays: str(c.order_lead_days),
    usualPrepDays: str(c.usual_prep_days),
    branchId: str(c.branch_id),
    schedule: ((sched.data ?? []) as PaymentScheduleItemRow[]).map(rowToDraft),
    addons: ((addons.data ?? []) as { label: string; from_price_php: number | null }[]).map((a) => ({
      label: a.label,
      price: a.from_price_php != null ? String(a.from_price_php) : '',
    })),
    slots: (slots.data ?? []) as VendorServiceTimeSlot[],
    poolId: (member.data as { pool_id?: string | null } | null)?.pool_id ?? null,
    legacyPromise: typeof c.exclusive_perk_text === 'string' && c.exclusive_perk_text.trim() ? c.exclusive_perk_text.trim() : null,
  };
  return { category: c.category, initial, editing, unread };
}
