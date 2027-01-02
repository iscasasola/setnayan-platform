'use server';

/**
 * searchCategoryVendors — backend for the in-place Category Search overlay
 * (the full-page sheet that replaces the marketplace JUMP from the Vendors
 * tab + event-Home vendor buttons). Results are HARD-SCOPED to one plan
 * group's canonical services so the couple can never drift to another
 * category.
 *
 * Result order (owner-locked 2026-05-31):
 *   1. Favorites          — cross-event personal favorites (V1.x; no backing
 *                           table yet, so this tier is empty for now and the
 *                           list starts at Boosted — graceful).
 *   2. Boosted services   — vendors with an active ad (ad_rank > 0), in
 *                           ad_rank order.
 *   3. Top 10 reviews     — of the rest, the 10 highest by review_count then
 *                           avg rating.
 *   4. The rest           — ordered by distance from the reception venue →
 *                           ceremony venue → target location → wherever the
 *                           couple is (we use the event's stored coords; when
 *                           there are none we keep the review order).
 *
 * Reuses the canonical per-category ranked query (fetchWizardVendorRecommendations)
 * + hybrid-anonymity name resolution (resolveVendorDisplayName) so a Free /
 * Verified vendor's real name stays hidden until first reply.
 */

import { knownEventDay, lastPossibleEventDay } from '@/lib/event-date-words';
import { CONFIRMED_VENDOR_STATUSES } from '@/lib/events';
import { logQueryError } from '@/lib/supabase/error-detect';
import { savedGoesFirst } from '@/lib/saved-first';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { readNearAnchors } from '@/lib/find-near-anchors.server';
import type { EventVenueColumns } from '@/lib/event-venues';
import { demoScopeFor } from '@/lib/demo-scope';
import { resolveVendorDisplayName, isShopNameWithheld } from '@/lib/vendors';
import { hasVerifiedBadge } from '@/lib/verified-badge';
import { isTrueNameTier } from '@/lib/vendor-tier-caps';
import { effectiveOuterRadiusKm, isVerifiedForReach, reachAdmits } from '@/lib/vendor-service-radius';
// The ladder's own vocabulary lives in the PURE module that enforces the
// boundary, so "which rung is protected?" has one answer in the codebase.
import type { LadderTier } from '@/lib/inline-more-order';
import { fetchWizardVendorRecommendations } from '@/lib/wizard-recommendations';
import { findSuppliersWithNoBookingLeft } from '@/lib/bench-bookable-days.server';
import {
  ACCOMMODATION_CATEGORY,
  isAccommodationCategory,
  cardFits,
  fitDateScope,
  fitDaysToAsk,
  fitOptions,
  leavesBenchSearch,
  refusalKey,
  type EventFitDates,
  type UnbookableScope,
} from '@/lib/bench-bookable-days';
import { regionPin } from '@/lib/your-place';
import { findEmptyState, findEmptyWords } from '@/lib/supplier-find-empty';
import { getTaxonomy } from '@/lib/taxonomy-db';
import {
  buildCoupleFaithSet,
  passesEventTypeFilter,
  passesFaithFilter,
} from '@/lib/taxonomy-filters';
import { computeCompatScore } from '@/lib/compat-score';
import { tallySavedGalleryPhotos } from '@/lib/moodboard-gallery';
import { buildEventBrief, type EventBriefSource } from '@/lib/event-brief';
import { fetchFirstLookConfig, isFirstLookEligible } from '@/lib/firstlook';
import { isSetnayanAiActiveForEvent } from '@/lib/setnayan-ai';
import {
  resolveSetnayanAiPaywallEnabled,
} from '@/lib/integration-config';
import {
  monthsToWedding,
  lastMinuteZone,
  resolveLastMinuteStart,
  isLastMinuteSearchable,
  categoryEmptyForGenericSearch,
  type LastMinuteZone,
} from '@/lib/last-minute';
import { PLAN_GROUPS } from '@/lib/wedding-plan-groups';
import {
  getCanonicalBuckets,
  servicesForPlanGroup,
  servicesInTile,
  type CanonicalBuckets,
} from '@/lib/vendor-counts';
import { getEventPreferences } from '@/lib/event-preferences';
import {
  fetchCategoryFacets,
  matchVendorFacets,
  sanitizeFacetSelection,
  hasFacetSelection,
  type FacetDimension,
  type FacetSelection,
  type VendorFacetMatch,
} from '@/lib/vendor-facets';
import { resolveFacetSchemaKeys } from '@/lib/vendor-facet-schema-map';
import { isSmartSortEnabled } from '@/lib/smart-sort-flag';
import {
  cheapestStartsAt,
  priceFitScore,
  budgetPressure,
  PRICE_FIT_NEUTRAL,
  type ServicePricingRow,
} from '@/lib/smart-sort';
import { priceablePax, resolveLivePax } from '@/lib/pax';
import { resolveAllocationInputs } from '@/lib/budget-allocation-data';
import { computeBudgetAllocation } from '@/lib/budget-allocation';
import { refuseLimitedHelper } from '@/lib/host-gate';
import { liveTierState } from '@/lib/vendor-tier-lapse';
import { fetchTrustSearchSteps, TRUSTED_BY_UNREADABLE } from '@/lib/vendor-trusted-by';
import { compareTrust } from '@/lib/trust-rank';

export type CategoryVendorResult = {
  vendorProfileId: string;
  name: string;
  /** TRUE when `name` is still the hybrid-anonymity placeholder (Free /
   *  Verified vendor that hasn't replied yet — name_revealed_at IS NULL,
   *  not venue-exempt, not paid-tier). The overlay surfaces a "Real name
   *  shown after they reply" subline so couples don't read the
   *  taxonomy-and-city placeholder as a fake listing
   *  ([[project_setnayan_vendor_hybrid_anonymity]]). */
  nameAnonymized: boolean;
  city: string | null;
  logoUrl: string | null;
  /** The matching service card's COVER (resolved), when it has one — what the
   *  card shows before the logo. See lib/bench-card-image. */
  photoUrl: string | null;
  rating: number | null;
  reviewCount: number | null;
  /** Confirmed bookings on Setnayan; null = unknown (CYC-15b). */
  bookedCount?: number | null;
  /** km from the event's reception/ceremony/target coords; null when unknown. */
  distanceKm: number | null;
  /** km from the CEREMONY venue's pin — read only by Find's "Nearest to ceremony" (owner 2026-10-30). */
  ceremonyDistanceKm?: number | null;
  verified: boolean;
  boosted: boolean;
  /** Compatibility score (0–100) + tier · lib/compat-score · the §2 GATE+SCORE
   *  soft layer (Customer_Vendor_Marketplace_Architecture_2026-06-04 §2).
   *  DISPLAY-only in this PR — the result ORDER stays the owner-locked
   *  2026-05-31 tier ladder (Favorites → Boosted → top-reviews → nearest).
   *  Re-ranking the non-boosted tier by score is a separate, sign-off-gated
   *  change. */
  /** null when Setnayan Assist is OFF (Manual mode) — the pill is hidden. */
  compatScore: number | null;
  compatTier: 'strong' | 'good' | 'fair' | null;
  /** First-Look Window (Wave 2): the vendor replies to recent inquiries within
   *  the admin SLA + clears the response-rate floor → it earned a ranking
   *  head-start (lib/firstlook + lib/compat-score) AND we badge it "Replies
   *  fast". False = no head-start (sat at neutral, never penalized). */
  respondsFast: boolean;
  /** Last-minute mechanic (Setnayan AI §4). True when this vendor's matched
   *  service is in its last-minute window (END ≤ R ≤ leaf START) AND visible
   *  to this couple → render the "Last-minute" badge. AI-only by nature
   *  (last-minute vendors are hidden in generic search). */
  lastMinuteAvailable: boolean;
  /** The vendor's optional last-minute surcharge % (0–100) when in the window;
   *  null = flat (the badge shows without a price note). */
  lastMinuteSurchargePct: number | null;
  /** Already in this event's picks → render "✓ Added", not an Add button. */
  alreadyAdded: boolean;
  /**
   * Relationship depth between this couple's event and the vendor (0–3).
   *   3 = deposit_paid or completed  → "Your vendor"
   *   2 = vendor_event_unlocks row   → "You're in conversation"
   *   1 = event_vendors row (any non-declined, non-withdrawn status) → "In your shortlist"
   *   0 = no relationship
   * Used to float known vendors to the top and render a contextual badge.
   */
  relationshipDepth: 0 | 1 | 2 | 3;
  /** Service-radius coverage (`reachAdmits`: the shop's own declared outer ring vs
   *  the reception anchor). TRUE = in reach ("✓ Serves your area"); FALSE = out of
   *  range. TRUE when distance is unknown / the shop declared no ring / it is
   *  unverified (unscoped; kept out of search by `is_findable`). No plan sets a
   *  radius since 2026-11-19 — "verified sets its own range". */
  withinRadius: boolean;
  /** A finite service radius in km — a verified shop's own declared outer
   *  ring — or null = unscoped (no ring declared, or not verified). Never a
   *  plan allowance since 2026-11-19. */
  serviceRadiusKm: number | null;
  /** Facet refinement (lib/vendor-facets · vendor_service_attributes ⋈ the
   *  couple's facet picks/seed). How many of the selected facet dimensions this
   *  vendor's attributes overlap. null = the vendor carries NO facet data for
   *  this category, so it can't be judged (never down-ranked/filtered for it —
   *  graceful degrade). 0 = tagged but matches none of the picks. */
  facetMatchCount: number | null;
  /** How many facet dimensions the couple has values selected on (0 = none →
   *  the facet layer is inert and the UI shows no match cue). Same for every
   *  row of a given search. */
  facetSelectedCount: number;
  /** Service-date availability (lib/vendor-availability · vendor_calendar_blocks
   *  vs events.event_date). FALSE = the vendor has a calendar block covering the
   *  event date → badge + down-rank (NOT removed). Always TRUE when the event has
   *  no locked date, the vendor has no blocks, or the calendar read returns
   *  nothing (fail-open — never wrongly flag a vendor unavailable). */
  serviceDateAvailable: boolean;
  /**
   * MB10 — how many of this event's inspiration-board photos came out of THIS
   * shop's gallery. Drives the "You saved 2 of their photos" marker, which is
   * what turns inspiration into discovery.
   *
   * ⚠ `null` MEANS UNKNOWN, NOT ZERO. The tally read failed, and the list says
   * so once in its header instead of quietly telling every couple that none of
   * their saves belong to anybody. 0 is a measured, real answer.
   */
  savedGalleryPhotoCount: number | null;
  /**
   * WHICH RUNG OF THE OWNER-LOCKED LADDER PUT THIS ROW WHERE IT IS.
   *
   * 🔑 It is surfaced for exactly one reason: so a caller can order the TAIL and
   * nothing else. The couple's chosen sort reaches the bottom tier only (owner
   * 2026-09-09, *"bottom tier only"*) — relationship depth, paid placement and
   * top-reviews are what Setnayan SELLS, and no algorithm may move them. Before
   * this field the tiers existed only as local variables in this file, so every
   * caller downstream saw one flat list and could not have respected the
   * boundary even if it wanted to.
   *
   * ⚠ IT NAMES THE RUNG, NOT THE POSITION. The service-date down-rank below
   * stable-partitions busy vendors to the end, so a `boosted` row can legally
   * sit after a `tail` row in the returned array. A caller must therefore
   * re-order tail rows WITHIN THE SLOTS THEY ALREADY OCCUPY rather than assume
   * the tail is a contiguous suffix (`lib/inline-more-order.ts` does).
   *
   * ⚠ And it is the ladder's verdict, not a re-derivation: a consumer that
   * recomputed "is this boosted / well reviewed?" from the public fields would
   * be a second definition of the tier boundary, free to drift from this one.
   */
  ladderTier: LadderTier;
  /**
   * The vendor's cheapest pax-adjusted "starts at" for this category, in PHP —
   * or null when nothing priced could be read.
   *
   * ⚠ THIS IS NOT A QUOTE. The bench carousel's "Lowest price" reads a real
   * quoted total; there is no quote for a shop the couple has not contacted, so
   * the comparable fact here is the service floor. Any copy built on it must say
   * "starting price", never "price" — they are different promises.
   *
   * The read behind it (`startsAtByVendor`) already ran unconditionally for the
   * FREE budget-fit score; only its exposure is new. The flag-gated smart-sort
   * internals (`_startsAt` → `budgetPressure`) are deliberately left alone, so
   * that shipped behaviour is byte-identical either way.
   */
  startsAtPhp: number | null;
};

export type CategorySearchResult = {
  results: CategoryVendorResult[];
  /**
   * MB10 — TRUE when the saved-gallery-photo tally could not be read, so every
   * row's `savedGalleryPhotoCount` is null. The overlay says this ONCE in its
   * header rather than printing "we couldn't check" beside twenty shops — but
   * it does say it. Optional + absent on the happy path, so the off-path
   * result shape is unchanged.
   */
  savedPhotoTallyFailed?: boolean;
  /** 🔌 TRUE when the suppliers could not be READ (the event or the vendor read was refused) — the overlay says
   *  "Couldn't load suppliers · Try again", never "No … suppliers here yet" (reads-are-honest, audit #22). */
  unreadable?: boolean;
  total: number;
  /** Null when the event has no stored coords (distance tier falls back to
   *  review order + the overlay hides distance chips). */
  hasReceptionCoords: boolean;
  /** 🃏 Card 14's distance line (owner 20 Nov, "straight line, about X km"): TRUE when every `distanceKm` above was
   *  measured from the event's VENUE (the reception anchor). FALSE when it came from the Region's centre — then the
   *  overlay asks for the venue, exactly as Find's cards do (`askVenue`), and never calls it "from your venue".
   *  Set only where results are returned; absent means the same as false. */
  distanceFromVenue?: boolean;
  /** TRUE only on the §4 edge-#2 empty state: Setnayan AI is OFF and the WHOLE
   *  group is already in (or past) its last-minute zone, so generic search
   *  shows nothing — yet last-minute vendors COULD still take the date with AI
   *  on. The overlay swaps its bare "no vendors" copy for a calm, capability-
   *  framed unlock CTA. Optional + defaults false → only ever set when an admin
   *  has seeded `last_minute_start` (none in prod), so this stays dormant. */
  isLastMinuteLocked?: boolean;
  /** The selectable facet catalog for this category's refinement chips
   *  (lib/vendor-facets). Empty when no schema/attributes exist for the scoped
   *  services → the overlay renders no facet section (graceful degrade). */
  facets: FacetDimension[];
  /** The couple's saved-preference seed (dimension → values) the overlay uses as
   *  the DEFAULT facet selection. Empty when no prefs are saved. */
  facetDefaults: FacetSelection;
  /** Smart-sort "raise your budget?" pressure (lib/smart-sort · budgetPressure).
   *  TRUE only when NEXT_PUBLIC_SMART_SORT_ENABLED is on AND the couple has a
   *  per-category budget AND every priced option shown starts above it — so the
   *  soft re-rank alone can't help and the overlay nudges the couple to lift the
   *  budget. Omitted entirely when the flag is off (off-path shape is unchanged). */
  budgetPressure?: boolean;
  /** Present ONLY when this search ranked on a budget the couple never stated —
   *  their feel band and guest count, turned into a figure (lib/budget-band-money).
   *
   *  🔑 IT IS NOT OPTIONAL POLISH. The band-derived budget moves the
   *  second-largest dimension of the match %, so without this a couple is ranked
   *  against a number they were never shown and cannot correct. Set only when the
   *  estimate ACTUALLY produced a budget for THIS category — an estimate that
   *  changed nothing here must not claim it did. */
  budgetEstimate?: {
    /** The whole-celebration figure we searched with, in PHP. */
    eventBudgetPhp: number;
    /** The band the couple chose, in their words ("Classic"). Null if unnamed. */
    bandLabel: string | null;
    /** The guest count the figure was built from. */
    pax: number | null;
  };
  /** How many suppliers the date hide (`hideUnbookable`) removed — absent when it removed nobody. With no results
   *  left it is the "Nobody is free on <date>" case, not an empty category (lib/supplier-find-empty.ts). */
  hiddenForDate?: number;
  /** The date(s) the hide judged them on. */
  hiddenForDateScope?: UnbookableScope | null;
  /** The sentence for that case, worded HERE so a client list (the search sheet) never imports the date writer.
   *  Present only when the hide removed somebody AND nothing is left — the "Nobody is free on <date>" case. */
  nobodyFreeWords?: string;
};

/** The hide's count, its date, and — with nothing left — the sentence that says so. */
function hiddenForDateFields(
  hiddenForDate: number,
  found: number,
  scope: UnbookableScope | null,
): Pick<CategorySearchResult, 'hiddenForDate' | 'hiddenForDateScope' | 'nobodyFreeWords'> {
  const empty = findEmptyState({ found, shown: found, hiddenForDate, filtering: false });
  return {
    hiddenForDate,
    hiddenForDateScope: scope,
    ...(empty === 'nobody_free' ? { nobodyFreeWords: findEmptyWords(empty, scope) } : {}),
  };
}

const EMPTY: CategorySearchResult = {
  results: [],
  total: 0,
  hasReceptionCoords: false,
  facets: [],
  facetDefaults: {},
};

/** Forward scope → canonical services. Tightest-first: a leaf's single
 *  canonical hint, else its tile's canonical set, else the whole parent
 *  folder (guarantees a non-empty scope for parent-level groups). Mirrors
 *  the marketplace [Search] deep-link's scoping sources.
 *
 *  ── TILE SCOPE WINS WHEN GIVEN (2026-07-29) ─────────────────────────────
 *  The Vendors-tab BENCH is built from TILES, not plan groups, and a `tile`
 *  input means "the couple tapped THIS row". It is preferred over the group for
 *  two independent reasons:
 *
 *   1. **Coverage.** Only 22 of the 69 wedding tiles are the `catalogTile` of
 *      any plan group. Without a tile branch two thirds of the bench could not
 *      open the in-place overlay at all and would keep jumping to `/explore` —
 *      which is the owner's complaint.
 *   2. **Correct width.** For 13 of those 22 the group is much NARROWER than
 *      the row, because `subcategoryHint` collapses it to a single canonical:
 *      "Coordinator" would search 1 of its 12 canonical services, "Catering" 1
 *      of 5, "Hair & makeup" 1 of 6. Scoping a row to a fraction of itself reads
 *      as "the search is missing vendors" — a worse bug than the page jump.
 *
 *  The tile is never WIDER than the row either (it is the row), so it is the
 *  only scope that is exactly right. `groupId` keeps its other two jobs
 *  untouched — the last-minute config key (`planning_deadlines.ref_key`) and
 *  the Budget-Planner allocation leaf — and both already fail open on a miss.
 *
 *  No `tile` ⇒ the shipped group path, byte for byte. That is the accordion. */
/**
 * The values a vendor's `services` may hold for this scope to match them.
 *
 * ⚠ THIS IS NOT "the canonicals of a tile" — that question belongs to
 * `servicesInTile` (and its const fallback `canonicalServicesForTile`), and
 * answering it there breaks something.
 * `taxonomy-tile-reachability.test.ts` reads its `length > 0` to decide a tile
 * is ALIVE and to self-clean `KNOWN_DEAD_TILES`; widen it and every tile looks
 * healthy, silently retiring a real regression detector. The first draft of
 * this fix did exactly that, and that guard caught it.
 *
 * ── WHY THE TILE ID BELONGS HERE (measured 2026-09-08) ────────────────────
 * A shop with two live, priced, verified cards was findable on the bench's
 * **Live Band** row and invisible on **Host / MC**:
 *
 *     live_band  → canonicals: live_band, band_live_music
 *                  overlap with the shop's stored services: live_band
 *     host_mc    → canonicals: host_emcee, tea_ceremony_master
 *                  overlap with the shop's stored services: NONE
 *
 * The shop stores TILE IDS in `vendor_profiles.services`. `live_band` matched
 * only because its tile id and one of its canonicals are the same string — a
 * coincidence, not a mechanism. **53 of the 78 wedding tiles** have an id that
 * is no canonical (`reception`, `ceremony_venue`, `coordinator`, `cake`,
 * `florist` …), so this was never one broken category — and each row reported
 * the CATEGORY as empty rather than the lookup as missed.
 *
 * 🔑 A VOCABULARY THE PRODUCT SAVES HAS TO BE ONE ITS READERS ACCEPT — the same
 * conclusion `/services/new/[category]` reached the same day.
 */
function canonicalsForScope(groupId: string, tile: string, buckets: CanonicalBuckets): string[] {
  if (tile) {
    const fromTile = servicesInTile(buckets, tile);
    // Widen, never replace: a shop stored the CORRECT way must keep matching.
    if (fromTile.length > 0) {
      return fromTile.includes(tile) ? fromTile : [...fromTile, tile];
    }
    // A tile with no canonicals at all (`editorial`) falls through to the group
    // rather than returning an empty scope that would read as "no vendors".
  }
  const g = PLAN_GROUPS.find((x) => x.id === groupId);
  if (!g) return [];
  return servicesForPlanGroup(buckets, g);
}

/** Haversine great-circle distance in km. */
function distanceKm(
  aLat: number,
  aLng: number,
  bLat: number,
  bLng: number,
): number {
  const R = 6371;
  const dLat = ((bLat - aLat) * Math.PI) / 180;
  const dLng = ((bLng - aLng) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((aLat * Math.PI) / 180) *
      Math.cos((bLat * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
}

export async function searchCategoryVendors(input: {
  eventId: string;
  /** Plan group to scope to. May be `''` when the caller is the bench and the
   *  row's tile is finer than every plan group — `tile` then carries the scope. */
  groupId: string;
  /** Bench TILE scope (2026-07-29). Optional and additive: the accordion still
   *  passes only `groupId` and behaves exactly as before. See `canonicalsForScope`. */
  tile?: string | null;
  query?: string;
  verifiedOnly?: boolean;
  maxKm?: number | null;
  /** "Show vendors farther away" expander: when TRUE, return ONLY the
   *  out-of-range vendors (the in-range set is already on screen from the
   *  default fetch), each tagged withinRadius=false + sorted nearest-first. */
  includeFarther?: boolean;
  /** Facet refinement picks (dimension key → chosen values). undefined = initial
   *  load → seed from the couple's saved event_vendor_preferences. A provided
   *  object (even {}) is an EXPLICIT selection that overrides the seed. Matching
   *  vendors float up within the tier ladder (soft rank) + optionally hard-filter
   *  (facetHardFilter). Inert until vendors carry facet tags. */
  facets?: Record<string, string[]>;
  /** When TRUE, hard-drop vendors that carry facet tags but match ZERO selected
   *  facets. Vendors with no facet data are NEVER dropped (graceful degrade). */
  facetHardFilter?: boolean;
  /** H6 (owner 2026-09-11) — BENCH ONLY: drop suppliers with no booking left on
   *  the couple's date (every in-scope card refused by the booking path, on the
   *  day, or on every day of a month-only date). Suppliers the couple already
   *  knows are never dropped. Off by default, so every other caller — the
   *  unlock, the 3-state fallback, the free-venue shortlist — is unchanged.
   *  See lib/bench-bookable-days. */
  hideUnbookable?: boolean;
}): Promise<CategorySearchResult> {
  await refuseLimitedHelper(input.eventId, 'vendors');
  const eventId = String(input.eventId ?? '').trim();
  const groupId = String(input.groupId ?? '').trim();
  const tile = String(input.tile ?? '').trim();
  // Either key alone is a valid scope; neither is not.
  if (!eventId || (!groupId && !tile)) return EMPTY;

  // Smart-sort SOFT re-rank gate (NEXT_PUBLIC_SMART_SORT_ENABLED · lib/smart-sort-flag).
  // OFF by default: every smart-sort read + comparator below is guarded by this
  // flag, so the owner-locked tier ladder + result shape stay byte-identical to
  // today until the flag flips on. Nothing here ever hard-filters — it only
  // reorders WITHIN the existing tail tier and surfaces a budget-pressure nudge.
  const smartSort = isSmartSortEnabled();

  const groupCanonicals = canonicalsForScope(groupId, tile, await getCanonicalBuckets());
  if (groupCanonicals.length === 0) return EMPTY;

  // Auth + membership gate in one RLS-bounded read: events RLS restricts to
  // members, so a non-member gets `ev === null` and we bail. This also gives
  // us the reception coords + compat context for the query.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return EMPTY;

  const { data: ev, error: evError } = await supabase
    .from('events')
    .select(
      'venue_latitude, venue_longitude, ceremony_venue_latitude, ceremony_venue_longitude, ceremony_type, secondary_ceremony_type, venue_setting, event_type, estimated_pax, planning_mode, setnayan_ai_active, event_date, event_date_precision, event_end_date, date_candidates, date_window_start, date_window_end, region',
    )
    .eq('event_id', eventId)
    .maybeSingle();
  if (evError) {
    logQueryError('searchCategoryVendors.event', evError, { event_id: eventId }, 'graceful_degrade');
    return { ...EMPTY, unreadable: true };
  }
  if (!ev) return EMPTY; // not a member of this event

  // Outer-gate scoping (2026-06-11) — the SAME shared predicates the /vendors
  // marketplace uses (lib/taxonomy-filters), so the two couple surfaces can
  // never disagree: drop canonicals whose tile doesn't serve this event's
  // type (NULL = universal, fail-open) and faith-tagged canonicals that don't
  // match the couple's rite(s) (union of primary + secondary; untagged always
  // pass; non-wedding events never faith-narrow). Unmapped canonicals are
  // admitted (admit-unknown — never empty a result by metadata gap).
  const tax = await getTaxonomy();
  const faithSet = buildCoupleFaithSet({
    eventType: (ev.event_type as string | null) ?? null,
    ceremonyType: (ev.ceremony_type as string | null) ?? null,
    secondaryCeremonyType: (ev.secondary_ceremony_type as string | null) ?? null,
  });
  const canonicals = groupCanonicals.filter((c) => {
    const meta = tax.map[c];
    if (!meta) return true;
    if (!passesFaithFilter(meta.faith ?? null, faithSet)) return false;
    const tileId = meta.tile ?? null;
    return passesEventTypeFilter(
      tileId ? (tax.tileEventTypes[tileId] ?? null) : null,
      (ev.event_type as string | null) ?? null,
    );
  });
  if (canonicals.length === 0) return EMPTY;

  // ── Facet refinement catalog + seed (lib/vendor-facets) ───────────────────
  // Structured-attribute refinement: the couple can filter/rank by category
  // facets (cuisine, edit aesthetic, service style, …). Both reads use the
  // RLS-scoped session client and graceful-degrade to empty:
  //   • the facet catalog (canonical_service_schemas + shared_attribute_groups,
  //     RLS read-all) drives the overlay's chips;
  //   • the couple's saved event_vendor_preferences (RLS host-scoped) seed the
  //     DEFAULT selection when the caller passes no explicit picks.
  // Effective selection = explicit input.facets when provided (even {} = a real
  // "cleared" override), else the saved-pref seed. Inert until vendors carry
  // facet tags (vendor_service_attributes is empty in prod) → zero regression.
  //
  // The three facet reads key on the ATTRIBUTE-SCHEMA canonical, which is the
  // taxonomy canonical for every real category (identity) — resolveFacetSchemaKeys
  // is a no-op there. It only rewrites the couple of plan-group `subcategoryHint`
  // slugs that aren't `canonical_service_schemas` rows (stylist → stylist_decorator,
  // choreographer → entourage_choreographer) so a search scoped to one of those
  // stops querying a dead key. The vendor RESULT scoping below keeps using the raw
  // `canonicals`, so which vendors show up never changes (lib/vendor-facet-schema-map).
  const facetCanonicals = resolveFacetSchemaKeys(canonicals);
  const facetCatalog = await fetchCategoryFacets(supabase, facetCanonicals);
  let facetDefaults: FacetSelection = {};
  if (facetCatalog.length > 0) {
    const prefMap = await getEventPreferences(supabase, eventId);
    const seedRaw: Record<string, unknown> = {};
    for (const svc of facetCanonicals) {
      const pref = prefMap[svc];
      if (!pref) continue;
      for (const [k, v] of Object.entries(pref.attribute_payload)) {
        // Union pref values per dimension across the scoped services.
        const prior = Array.isArray(seedRaw[k]) ? (seedRaw[k] as unknown[]) : [];
        seedRaw[k] = [...prior, ...(Array.isArray(v) ? v : [v])];
      }
    }
    facetDefaults = sanitizeFacetSelection(facetCatalog, seedRaw);
  }
  const facetSelection: FacetSelection =
    input.facets !== undefined
      ? sanitizeFacetSelection(facetCatalog, input.facets)
      : facetDefaults;
  const facetSelected = hasFacetSelection(facetSelection);
  const facetSelectedCount = Object.values(facetSelection).filter(
    (v) => v.length > 0,
  ).length;

  // Setnayan AI matching (the "% match" pill + reception-proximity sort) is FREE
  // for every couple as of 2026-07-12 — basic matching is table stakes (a free PH
  // rival gives it away), so it no longer hides behind the AI paywall. `aiActive`
  // now governs only the paid concierge perks (e.g. last-minute vendor visibility
  // below), NOT the match score. (Supersedes owner 2026-06-08 "govern now,
  // monetize next" for matching specifically.)
  const aiPaywallEnabled = await resolveSetnayanAiPaywallEnabled();
  const aiActive = isSetnayanAiActiveForEvent(
    ev as { planning_mode?: string | null; setnayan_ai_active?: boolean | null },
    { paywallEnabled: aiPaywallEnabled },
  );
  // The Event Brief is the deterministic read-model the scorer reads (Rule 1,
  // 2026-07-12). Built from the event row; admit-unknown, so a thin row is fine.
  // We read the couple's faith list from it to feed the compat faithFit dim.
  const brief = buildEventBrief(ev as unknown as EventBriefSource);
  const coupleFaiths = brief.constraints.ceremony.faiths;

  // 📍 The reception's pin and the ceremony's (owner 2026-10-30, "Reception + Ceremony") — the Event Hub's own two
  // venues (a booked venue's pin, else the couple's own), read with the service role only AFTER the membership read
  // above came back with this event. The reception is what every distance here has always meant.
  const anchors = await readNearAnchors(createAdminClient(), eventId, ev as EventVenueColumns);
  // 📍 No pin yet → the event's Region, read as its curated centroid (owner 2026-11-13, "fit reads candidates +
  // Region + span"; `regionPin`). Only `events.region` — never `style_preferences.search_areas` or the film's city.
  const regionAnchor = anchors.reception ? null : regionPin((ev as { region?: string | null }).region ?? null);
  const lat = anchors.reception?.latitude ?? regionAnchor?.latitude ?? null;
  const lng = anchors.reception?.longitude ?? regionAnchor?.longitude ?? null;
  const hasCoords = lat !== null && lng !== null;

  // ── Last-minute config (Setnayan AI §4) ──────────────────────────────────
  // Platform-set per-leaf START lives in planning_deadlines (kind=
  // 'last_minute_start'): a category default (scope='category', ref_key =
  // groupId) + optional per-leaf overrides (scope='leaf', ref_key = canonical).
  // No rows → dormant: every zone resolves to 'normal', nothing is filtered or
  // badged. The vendor's per-service END/surcharge is read later from
  // vendor_services.
  // 📅 With a month or a year alone the LAST day it can still be is asked, so nobody is called last-minute, or left out,
  // from a stand-in first day; the extra charge itself is named only for a picked day (owner 2 Jan 2027).
  const eventDate = (ev.event_date as string | null) ?? null;
  const eventPrecision = (ev.event_date_precision as string | null) ?? null;
  const dayPicked = knownEventDay(eventDate, eventPrecision) != null;
  const monthsRemaining = monthsToWedding(lastPossibleEventDay(eventDate, eventPrecision));
  const admin = createAdminClient();
  const leafStartByCanonical = new Map<string, number>();
  let groupStartMonths: number | null = null;
  {
    const { data: lmRows } = await admin
      .from('planning_deadlines')
      .select('ref_key, scope, offset_value, offset_unit')
      .eq('kind', 'last_minute_start')
      .eq('is_active', true)
      .in('ref_key', [groupId, ...canonicals]);
    for (const row of lmRows ?? []) {
      const r = row as {
        ref_key: string;
        scope: string;
        offset_value: number;
        offset_unit: string;
      };
      // Normalize to months (START is authored in months, but keep weeks/days
      // safe in case an admin picks another unit).
      const months =
        r.offset_unit === 'week'
          ? r.offset_value / 4.345
          : r.offset_unit === 'day'
            ? r.offset_value / 30.4375
            : r.offset_value;
      if (r.scope === 'category' && r.ref_key === groupId) {
        groupStartMonths = months;
      } else if (r.scope === 'leaf') {
        leafStartByCanonical.set(r.ref_key, months);
      }
    }
  }

  // §4 START is now VENDOR-OWNED per service (recommended_lead_time_months,
  // 2026-06-16) — the platform planning_deadlines START is only a soft fallback
  // when a vendor's recommended lead time is null. So we read vendor_services
  // whenever there's a LOCKED DATE (monthsRemaining != null): without a date
  // nothing can ever be last-minute (lastMinuteZone returns 'normal' for null R),
  // so the read — and the whole mechanic — stays dormant. DARK BY DATA: with a
  // date but no recommended lead times set on any service AND no platform START
  // (today's prod state), every service resolves to start=null → zone 'normal' →
  // no filter, no badge — identical to today.
  const lastMinuteActive = monthsRemaining != null;

  // Edge #2 — AI-off-empty rule. When AI is off and the WHOLE group is already
  // in (or past) its last-minute zone, the standard search shows NOTHING. The
  // group is fully last-minute only when every in-scope leaf has a configured
  // START and R ≤ the smallest of them; if any leaf is dormant (no START) the
  // category isn't fully last-minute → never empty (the per-vendor filter below
  // still hides any individual last-minute vendors when AI is off).
  const effectiveStarts = canonicals.map(
    (c) => leafStartByCanonical.get(c) ?? groupStartMonths,
  );
  const groupEffectiveStart = effectiveStarts.some((s) => s == null)
    ? null
    : Math.min(...(effectiveStarts as number[]));
  if (
    categoryEmptyForGenericSearch({
      aiActive,
      monthsRemaining,
      groupStartMonths: groupEffectiveStart,
    })
  ) {
    // §4 edge #2: AI off + whole group already in its last-minute zone → generic
    // search is empty, but last-minute vendors could still take the date with AI
    // on. Flag it so the overlay shows a capability-framed unlock CTA instead of
    // the bare "no vendors" copy. Only reachable once an admin seeds a START.
    return {
      ...EMPTY,
      hasReceptionCoords: hasCoords,
      isLastMinuteLocked: true,
      facets: facetCatalog,
      facetDefaults,
    };
  }

  // Vendors already in this event's picks (RLS-bounded to the user's events)
  // → render "✓ Added" instead of an Add button.
  const { data: pickRows, error: pickErr } = await supabase
    .from('event_vendors')
    .select('marketplace_vendor_id')
    .eq('event_id', eventId)
    .not('marketplace_vendor_id', 'is', null);
  // ⛔ A refused read used to fall through as "nothing added": every supplier the couple
  // had already added was drawn with a fresh Add button instead of "✓ Added". Same
  // answer as the other refusals in this action — say the list could not be read.
  if (pickErr) {
    logQueryError('searchCategoryVendors.picks', pickErr, { event_id: eventId }, 'graceful_degrade');
    return { ...EMPTY, unreadable: true };
  }
  const addedIds = new Set<string>(
    (pickRows ?? [])
      .map((r) => (r as { marketplace_vendor_id: string | null }).marketplace_vendor_id)
      .filter((v): v is string => typeof v === 'string'),
  );

  // ── Relationship depth (for the contextual badge + top-of-results float) ──
  // Two lightweight reads: event_vendors (shortlisted/contracted/etc.) and
  // vendor_event_unlocks (vendor opened the inquiry = "in conversation").
  // Both are scoped to this event and keyed on marketplace_vendor_id /
  // vendor_profile_id respectively. The admin client is used so RLS doesn't
  // restrict the read (couple RLS already gates the outer `ev` check above).
  const [evRows, unlockRows] = await Promise.all([
    admin
      .from('event_vendors')
      .select('marketplace_vendor_id, status')
      .eq('event_id', eventId)
      .not('marketplace_vendor_id', 'is', null),
    admin
      .from('vendor_event_unlocks')
      .select('vendor_profile_id')
      .eq('event_id', eventId),
  ]);

  // Build a depth map keyed by vendor_profile_id.
  // Depth 3: deposit_paid / complete (aliases: 'delivered', 'contracted' are depth-1
  // variants but task spec says depth 3 = deposit_paid or completed — keep spec exact).
  const depthMap = new Map<string, 0 | 1 | 2 | 3>();
  for (const row of evRows.data ?? []) {
    const r = row as { marketplace_vendor_id: string | null; status: string | null };
    if (!r.marketplace_vendor_id) continue;
    const s = r.status ?? '';
    const d: 0 | 1 | 2 | 3 =
      s === 'deposit_paid' || s === 'complete'
        ? 3
        : s === 'declined' || s === 'withdrawn'
          ? 0
          : 1;
    // Keep the highest depth seen for this vendor.
    const prev = depthMap.get(r.marketplace_vendor_id) ?? 0;
    if (d > prev) depthMap.set(r.marketplace_vendor_id, d);
  }
  // Depth 2: vendor_event_unlocks row exists (vendor opened the inquiry).
  // Only upgrade from 1→2; 3 already beats it.
  for (const row of unlockRows.data ?? []) {
    const r = row as { vendor_profile_id: string };
    const prev = depthMap.get(r.vendor_profile_id) ?? 0;
    if (prev < 2) depthMap.set(r.vendor_profile_id, 2);
  }

  // Ranked category query (boosted → review_count → rating) + live search.
  // (`admin` is created above for the last-minute config read.)

  // 🧪 Demo scope (owner 2026-11-06, `lib/demo-scope.ts`): inside a REAL event the search never lists a demo shop —
  // for everybody, an admin with the demo cookie included; inside a DEMO event (`events.is_sample`) it lists ONLY demo
  // shops. ONE rule with the bench's whole-marketplace search (`lib/demo-vendor-exclusion.ts`).
  const demoScope = await demoScopeFor(admin, eventId);

  let recsRefused = false;
  const recs = await fetchWizardVendorRecommendations(admin, {
    onReadRefused: () => {
      recsRefused = true;
    },
    canonicalServices: canonicals,
    demoScope,
    ceremonyType: (ev.ceremony_type as string | null) ?? null,
    // Mixed/interfaith weddings: admit vendors fit for the secondary rite too
    // (additive — never excludes). CLAUDE.md 2026-06-01 + 2026-06-02.
    secondaryCeremonyType: (ev.secondary_ceremony_type as string | null) ?? null,
    venueSetting: (ev.venue_setting as string | null) ?? null,
    // Leaf-match parity with onboarding (2026-06-04): event-type + pax. Region
    // is intentionally NOT forced here — the dashboard already scopes location
    // via the reception coords + the grid's client-side region picker; a
    // server-side region filter would fight that picker. Venue_type is
    // onboarding-only (the dashboard stores just the coarse venue_setting).
    eventType: (ev.event_type as string | null) ?? null,
    pax: (ev.estimated_pax as number | null) ?? null,
    // Service-radius gate (`reachAdmits`, lib/vendor-service-radius.ts).
    // The dashboard Services surface is the ONLY caller that passes anchor coords.
    // Since 2026-11-19 no plan sets a radius; a verified shop's own declared
    // outer ring still limits who finds it ("verified sets its own range").
    // Null coords (event has no venue lat/lng) → radius scope off (fail-open).
    anchorLat: lat,
    anchorLng: lng,
    // Expander: stop excluding out-of-range vendors so the action can return
    // the farther set. Over-fetch a bit wider so the far group is well-stocked.
    includeOutOfRadius: input.includeFarther === true,
    searchQuery: input.query,
    limit: input.includeFarther === true ? 100 : 60,
  });
  if (recsRefused) return { ...EMPTY, unreadable: true };
  if (recs.length === 0)
    return { ...EMPTY, hasReceptionCoords: hasCoords, facets: facetCatalog, facetDefaults };

  // Resolve hybrid-anonymity display names: a Free / Verified vendor's real
  // name is hidden until first reply, so we need screen_name + name_revealed_at
  // (+ services for the venue-exemption) — the rec view doesn't carry them.
  const ids = recs.map((r) => r.vendor_profile_id);

  // ── Facet match + service-date availability (RLS-scoped, graceful-degrade) ──
  // Both use the SESSION client (never admin): the couple's own session gates
  // what they may read (vendor_service_attributes public-visible rows; calendar
  // blocks per the vendor calendar RLS). Both fail-open — a missing table, an
  // RLS-denied read, or no data yields an empty map, so the search is unchanged.
  const facetByVendor: Map<string, VendorFacetMatch> = facetSelected
    ? await matchVendorFacets(supabase, ids, facetCanonicals, facetSelection)
    : new Map<string, VendorFacetMatch>();

  // Service-date availability: flag vendors whose vendor_calendar_blocks cover
  // the event's locked date. Couples can't read vendor_calendar_blocks directly
  // (no couple RLS SELECT — deliberate: labels + full calendars are private), so
  // we ask the SCOPED `vendors_blocked_on_date` RPC (SECURITY DEFINER · migration
  // 20270721314905) which returns ONLY the busy subset of the candidate ids for
  // the couple's ONE event date — no labels, no other dates leak. No locked
  // date / no blocks / RPC error → nobody is flagged (fail-open, never wrongly
  // mark a vendor busy). Owner-picked privacy model (2026-07-11).
  // 📅 THE DAYS THE FIT JUDGES (owner 2026-11-13, DECISION_LOG "ONE MAIN DATE SPAN PER EVENT" + "FIND KEEPS A SUPPLIER
  // FREE ON ANY ONE CANDIDATE DATE"): the main span once the date is set, else the candidate dates or the window,
  // else a month. Accommodation reads them as every night ±1 (`fitOptions`). One answer — `fitDateScope`.
  const fitDates: EventFitDates = {
    eventDate: (ev.event_date as string | null) ?? null,
    precision: (ev.event_date_precision as string | null) ?? null,
    endDate: (ev as { event_end_date?: string | null }).event_end_date ?? null,
    candidates: (ev as { date_candidates?: unknown }).date_candidates ?? null,
    windowStart: (ev as { date_window_start?: string | null }).date_window_start ?? null,
    windowEnd: (ev as { date_window_end?: string | null }).date_window_end ?? null,
  };
  const fitScope = fitDateScope(fitDates);
  const unavailableIds = new Set<string>();
  if (fitScope && ids.length > 0) {
    // One `vendors_blocked_on_date` call per day asked (the RPC takes ONE date), started together. A vendor is
    // flagged only when NO way of fitting is wholly unblocked — free on any one candidate / any day of the span
    // keeps them; an accommodation search needs every night ±1. A failed day reads unblocked (fail-open).
    const fitCategory =
      canonicals.length > 0 && canonicals.every(isAccommodationCategory) ? ACCOMMODATION_CATEGORY : null;
    const options = fitOptions(fitScope, fitCategory);
    const days = fitDaysToAsk(fitScope, fitCategory === ACCOMMODATION_CATEGORY);
    try {
      const answers = await Promise.all(
        days.map((day) =>
          supabase.rpc('vendors_blocked_on_date', {
            p_vendor_ids: ids,
            p_event_date: day,
          }),
        ),
      );
      const blocked = new Set<string>();
      answers.forEach(({ data: blockedRows }, i) => {
        for (const r of (blockedRows ?? []) as { vendor_profile_id: string | null }[]) {
          if (r.vendor_profile_id) blocked.add(refusalKey(r.vendor_profile_id, days[i]!));
        }
      });
      for (const id of ids) {
        if (!cardFits(id, blocked, options, fitCategory === ACCOMMODATION_CATEGORY)) unavailableIds.add(id);
      }
    } catch {
      // Fail-open: leave unavailableIds empty so the search is unchanged.
    }
  }

  // H6 · no booking left on the couple's date → leaves the BENCH search. The
  // down-rank above stays for everything else; this only runs when the bench
  // asks for it, and fails open (lib/bench-bookable-days.server). The refusals
  // are read server-side with the admin client (the RPC is service_role-only);
  // only the filtered list below ever reaches the browser. Membership was
  // already proven by the RLS-bounded events read above.
  const noBookingLeft =
    input.hideUnbookable === true
      ? await findSuppliersWithNoBookingLeft({
          admin,
          supplierIds: ids,
          canonicals,
          dates: fitDates,
        })
      : new Set<string>();

  const { data: profRows } = await admin
    .from('vendor_profiles')
    .select('vendor_profile_id, screen_name, name_revealed_at, services, tier_state, tier_expires_at, verification_state, outer_radius_km')
    .in('vendor_profile_id', ids);
  const profById = new Map<
    string,
    {
      screen_name: string | null;
      name_revealed_at: string | null;
      services: string[] | null;
      tier_state: string | null;
      outer_radius_km: number | null;
    }
  >();
  for (const p of profRows ?? []) {
    const row = p as {
      vendor_profile_id: string;
      screen_name: string | null;
      name_revealed_at: string | null;
      services: string[] | null;
      tier_state: string | null;
      tier_expires_at?: string | null;
      verification_state?: string | null;
      outer_radius_km?: number | null;
    };
    profById.set(row.vendor_profile_id, {
      screen_name: row.screen_name,
      name_revealed_at: row.name_revealed_at,
      services: row.services,
      // A plan whose paid days ended reads as the sweep will write it — never its old reach (`liveTierState`).
      tier_state: liveTierState(row, Date.now()),
      // The shop's own declared outer ring — it limits who finds a verified shop (owner 2026-11-19).
      outer_radius_km: row.outer_radius_km ?? null,
    });
  }

  // ── MB10 · "You saved N of their photos" ─────────────────────────────────
  // The whole reason a supplier uploads to the inspiration gallery: the couple
  // who saved their bouquet can find them HERE, in the list where they pick
  // who to hire. Board row → library asset → shop, tallied per shop.
  //
  // 🔑 `null` IS NOT ZERO. A failed read must not render as "none of your saves
  // are theirs" — that is the exact shape of failure this repo keeps finding
  // (a refused guest read told a couple with 180 names their wedding was
  // empty). The map stays null and the overlay says so once, in its header.
  //
  // Read through `admin`, not the session client, deliberately: membership is
  // already proven above (`ev === null` bails), and the couple's own count must
  // not shrink because a shop later went unverified or the supplier retired the
  // photo. They saved it; it is still on their board; it still counts.
  let savedPhotosByVendor: Map<string, number> | null = null;
  try {
    const { data: savedRows, error: savedErr } = await admin
      .from('event_inspiration_assets')
      .select('library_asset_id, asset:moodboard_library_assets ( vendor_profile_id )')
      .eq('event_id', eventId)
      .is('removed_at', null)
      .not('library_asset_id', 'is', null);
    if (savedErr) throw new Error(savedErr.message);
    savedPhotosByVendor = tallySavedGalleryPhotos(
      ((savedRows ?? []) as unknown as Array<{
        library_asset_id: string | null;
        asset: { vendor_profile_id: string | null } | null;
      }>).map((r) => ({
        library_asset_id: r.library_asset_id,
        vendor_profile_id: r.asset?.vendor_profile_id ?? null,
      })),
    );
  } catch {
    savedPhotosByVendor = null; // unknown, and said out loud — never a fake 0
  }

  // ── First-Look Window (Wave 2) ───────────────────────────────────────────
  // Read the admin-managed config defensively (lib/firstlook — the two columns
  // may still be mid-apply in prod, so this is a dedicated try/catch reader that
  // falls back to {sla 24h, weight 0.10} and never folds into fetchPlatformSettings)
  // + batch-fetch each candidate's responsiveness from vendor_activity_stats
  // (mirrors the /explore PR #6 read). Fail-soft: an empty map means no vendor
  // earns the boost (respondsFast=false → neutral in the score, never a penalty).
  const firstLook = await fetchFirstLookConfig(supabase);
  const activityByVendor = new Map<
    string,
    { avg_response_minutes: number | null; response_rate_pct: number | null }
  >();
  // 📖 CYC-15b (owner 2026-11-15): each shop's confirmed bookings, read beside the activity (same wait) — a shop with
  // bookings and no reviews reads "No reviews yet", never "New to Setnayan". A refused read leaves the map null (unknown).
  let bookedByVendor: Map<string, number> | null = null;
  {
    const [{ data: actRows, error: actErr }, booked] = await Promise.all([
      admin
        .from('vendor_activity_stats')
        .select('vendor_profile_id, avg_response_minutes, response_rate_pct')
        .in('vendor_profile_id', ids),
      admin
        .from('event_vendors')
        .select('marketplace_vendor_id')
        .in('marketplace_vendor_id', ids)
        .in('status', [...CONFIRMED_VENDOR_STATUSES]),
    ]);
    if (booked.error) {
      console.warn('[category-search] booked counts fetch failed', booked.error.message);
    } else {
      bookedByVendor = new Map();
      for (const b of (booked.data ?? []) as { marketplace_vendor_id: string | null }[]) {
        if (b.marketplace_vendor_id) bookedByVendor.set(b.marketplace_vendor_id, (bookedByVendor.get(b.marketplace_vendor_id) ?? 0) + 1);
      }
    }
    if (actErr) {
      console.warn(
        '[category-search] vendor_activity_stats fetch failed',
        actErr.message,
      );
    } else {
      for (const row of actRows ?? []) {
        const r = row as {
          vendor_profile_id: string;
          avg_response_minutes: number | null;
          response_rate_pct: number | null;
        };
        activityByVendor.set(r.vendor_profile_id, {
          avg_response_minutes: r.avg_response_minutes ?? null,
          response_rate_pct: r.response_rate_pct ?? null,
        });
      }
    }
  }

  // Per-vendor last-minute zone (§4, vendor-owned START 2026-06-16): the START
  // is the vendor's own per-service RECOMMENDED LEAD TIME
  // (recommended_lead_time_months); the platform leaf/group START is only a soft
  // fallback when that is null. END + surcharge stay per-service. Pick each
  // vendor's MOST-AVAILABLE in-scope service (normal ≻ last_minute ≻ expired) so
  // a vendor still 'normal' on one of its services stays searchable. With no
  // recommended lead AND no platform START → start=null → 'normal' for everyone
  // (no filter, no badge) — the dark-by-data default.
  const lmByVendor = new Map<
    string,
    { zone: LastMinuteZone; surchargePct: number | null }
  >();
  if (lastMinuteActive) {
    const { data: svcRows } = await admin
      .from('vendor_services')
      .select(
        'vendor_profile_id, category, recommended_lead_time_months, last_minute_end_months, last_minute_surcharge_pct',
      )
      .in('vendor_profile_id', ids)
      .in('category', canonicals);
    const svcByVendor = new Map<
      string,
      Array<{ category: string; lead: number | null; end: number | null; pct: number | null }>
    >();
    for (const s of svcRows ?? []) {
      const row = s as {
        vendor_profile_id: string;
        category: string;
        recommended_lead_time_months: number | null;
        last_minute_end_months: number | null;
        last_minute_surcharge_pct: number | null;
      };
      const list = svcByVendor.get(row.vendor_profile_id) ?? [];
      list.push({
        category: row.category,
        lead: row.recommended_lead_time_months,
        end: row.last_minute_end_months,
        pct: row.last_minute_surcharge_pct,
      });
      svcByVendor.set(row.vendor_profile_id, list);
    }
    const ZONE_RANK: Record<LastMinuteZone, number> = {
      normal: 0,
      last_minute: 1,
      expired: 2,
    };
    for (const id of ids) {
      // Matched via vendor_profiles.services but no in-scope vendor_services row
      // → one synthetic service (no recommended lead → platform-START fallback,
      // END=0 = until the night before).
      const svcs =
        svcByVendor.get(id) ?? [{ category: '', lead: null, end: null, pct: null }];
      let best: { zone: LastMinuteZone; surchargePct: number | null } | null = null;
      for (const c of svcs) {
        // START = vendor's recommended lead time first; platform leaf/group START
        // is only a soft fallback when the vendor hasn't set one (resolveLastMinuteStart
        // owns the dark-by-data rule: both null → null → 'normal').
        const platformStart =
          c.category && leafStartByCanonical.has(c.category)
            ? leafStartByCanonical.get(c.category)!
            : groupStartMonths;
        const start = resolveLastMinuteStart({
          recommendedLeadMonths: c.lead,
          platformFallbackMonths: platformStart,
        });
        const zone = lastMinuteZone({
          monthsRemaining,
          startMonths: start,
          endMonths: c.end,
        });
        const pick = { zone, surchargePct: dayPicked && zone === 'last_minute' ? c.pct : null };
        if (!best || ZONE_RANK[zone] < ZONE_RANK[best.zone]) best = pick;
      }
      lmByVendor.set(id, best ?? { zone: 'normal', surchargePct: null });
    }
  }

  // ── Smart-sort SOFT price-fit signal (flag-gated · lib/smart-sort) ─────────
  // PROGRESSIVE constraint math: the vendor's "starts at" adapts to the couple's
  // LIVE pax (per-head × headcount for pax-priced services), then a SOFT [0,1]
  // price-fit score ranks toward the couple's REMAINING per-category budget. All
  // three reads are done ONLY when the flag is on, so the off-path issues the
  // exact same queries as today. Each read fails open (→ null → neutral fit → no
  // reorder) so a smart-sort read can never break the search.
  //   • livePax          — lib/pax resolveLivePax (frozen final_pax / live count).
  //   • categoryBudgetPhp — the couple's recommended ₱ for THIS category, from the
  //                         Budget Planner allocation (leaf keyed by groupId).
  //   • startsAtByVendor  — each vendor's cheapest pax-adjusted floor across its
  //                         in-scope, standalone (non-linked) active services.
  let livePax: number | null = null;
  let categoryBudgetPhp: number | null = null;
  /** Set only when the couple stated no figure AND the band-derived estimate
   *  produced a budget for THIS category — i.e. only when it really decided
   *  something here. */
  let budgetEstimate: CategorySearchResult['budgetEstimate'] = undefined;
  const startsAtByVendor = new Map<string, number | null>();
  // Budget-fit is now part of the FREE compat score (2026-07-12), so the price +
  // budget reads run for EVERY search, not only when smart-sort is on. Each read
  // fails open (→ null → neutral fit) so it can never break the search; the
  // smart-sort SOFT re-rank + "raise your budget" pressure below stay flag-gated.
  {
    try {
      // Owner Add 35: an unread count is no budget fit (neutral), never the estimate.
      livePax = priceablePax(await resolveLivePax(supabase, eventId));
    } catch {
      livePax = null;
    }
    try {
      const alloc = await resolveAllocationInputs(supabase, eventId);
      // PRICE DECIDES REACH: a couple who picked a budget FEEL and never typed a
      // figure used to be indistinguishable from a couple who answered nothing —
      // no budget → neutral fit → their answer decided which shops they saw not
      // at all. The band-derived estimate is opted into HERE, explicitly, and
      // only for searching; the Budget Planner still reads `budgetPhp` alone,
      // because a money plan is the couple's to state, not ours to guess.
      const searchBudgetPhp = alloc.budgetPhp ?? alloc.estimatedBudgetPhp;
      if (searchBudgetPhp != null) {
        const result = computeBudgetAllocation({
          budgetPhp: searchBudgetPhp,
          leaves: alloc.leaves,
          config: alloc.config,
        });
        // The Budget Planner leaf ids share the plan-group namespace with the
        // search's groupId (reception_venue, catering, photography, …); no match
        // (a group the planner doesn't benchmark) → null → neutral fit.
        const leaf = result.leaves.find((l) => l.canonicalService === groupId);
        categoryBudgetPhp = leaf ? leaf.amountPhp : null;
        if (alloc.budgetSource === 'band' && categoryBudgetPhp != null) {
          budgetEstimate = {
            eventBudgetPhp: searchBudgetPhp,
            bandLabel: alloc.budgetBandLabel,
            pax: alloc.pax,
          };
        }
      }
    } catch {
      categoryBudgetPhp = null;
      budgetEstimate = undefined;
    }
    if (ids.length > 0) {
      try {
        const { data: priceRows } = await admin
          .from('vendor_services')
          .select(
            'vendor_profile_id, pricing_basis, starting_price_php, per_pax_price_php, base_pax, added_pax_block, added_pax_price_php, min_pax, hour_base_php, extra_hour_php, min_hours',
          )
          .in('vendor_profile_id', ids)
          .in('category', canonicals)
          .eq('is_active', true)
          // Linked-only rows are auto-covered components with no standalone
          // market price — excluding them keeps the "starts at" a real floor
          // (mirrors lib/budget-allocation-data's median source).
          .eq('is_linked_only', false);
        const svcByVendor = new Map<string, ServicePricingRow[]>();
        for (const row of (priceRows ?? []) as Array<
          ServicePricingRow & { vendor_profile_id: string }
        >) {
          const list = svcByVendor.get(row.vendor_profile_id) ?? [];
          list.push(row);
          svcByVendor.set(row.vendor_profile_id, list);
        }
        for (const [vid, svcs] of svcByVendor) {
          startsAtByVendor.set(vid, cheapestStartsAt(svcs, livePax).startsAtPhp);
        }
      } catch {
        // Fail-open: no pricing → neutral price-fit → no reorder.
      }
    }
  }

  // Shape every rec, then partition into the locked tier ladder.
  //
  // `ladderTier` is OMITTED here and only added by the mapper at the bottom.
  // A shaped row cannot know its rung yet — it is assigned by the four assembly
  // steps below — so carrying the public field through this literal would mean
  // writing a value that is a guess at this point in the function. The
  // provisional stamp lives on `_tier` instead, and the public field is that
  // stamp, published once, after the ladder has actually run.
  type Shaped = Omit<CategoryVendorResult, 'ladderTier'> & {
    _adRank: number;
    _reviews: number;
    _rating: number;
    _depth: 0 | 1 | 2 | 3;
    /** Survives the last-minute filter (expired → never · last_minute → AI only). */
    _searchable: boolean;
    /** Matched facet-dimension count for the soft rank (0 when untagged / no
     *  selection); the nullable public field is `facetMatchCount`. */
    _facetMatch: number;
    /** Smart-sort SOFT price-fit in [0,1] (lib/smart-sort · priceFitScore). Always
     *  PRICE_FIT_NEUTRAL when the flag is off or budget/price is unknown, so the
     *  tail comparator that reads it is a no-op then (byte-identical order). */
    _priceFit: number;
    /** Pax-adjusted cheapest "starts at" PHP (null = no usable price). Feeds the
     *  budget-pressure nudge; internal, and FLAG-GATED — do not read it for the
     *  public `startsAtPhp`, which must be populated whether smart-sort is on or
     *  off. */
    _startsAt: number | null;
    /** Which rung of the ladder this row landed on. Assigned once, below, where
     *  the four tiers are actually built — never inferred from the public
     *  fields. */
    _tier: LadderTier;
  };
  // 🤝 TRUST, the search signal (owner 21 Nov 2026, "TRUSTED SHOPS RANK HIGHER IN SEARCH"): each row's trust step from
  // the ONE reader (lib/vendor-trusted-by.ts). It is a key INSIDE each rung, right after that rung's fit keys (depth,
  // the couple's facets) — it never adds a row (`recs` already passed every fit gate: kind of work, area/reach, date),
  // and the busy-on-the-date down-rank below still runs after it. A refused read leaves every row on step 0, so the
  // ladder is exactly as before.
  const trustRead = await fetchTrustSearchSteps(
    admin,
    recs.map((r) => r.vendor_profile_id),
  );
  const trustSteps = trustRead === TRUSTED_BY_UNREADABLE ? null : trustRead;
  const byTrust = (a: { vendorProfileId: string }, b: { vendorProfileId: string }) =>
    compareTrust(trustSteps, a.vendorProfileId, b.vendorProfileId);
  const shaped: Shaped[] = recs.map((r) => {
    const prof = profById.get(r.vendor_profile_id);
    const name = resolveVendorDisplayName({
      business_name: r.business_name ?? null,
      screen_name: prof?.screen_name ?? null,
      name_revealed_at: prof?.name_revealed_at ?? null,
      services: prof?.services ?? null,
      // Phase C: Pro/Enterprise reveal real business_name day-1. Open-it-up
      // lock: a VERIFIED vendor's name is never gated (revealed on any tier).
      isPaidTier: isTrueNameTier(prof?.tier_state ?? null),
      is_verified: r.verification_state === 'verified',
      primary_canonical_service: prof?.services?.[0] ?? null,
      location_city: r.location_city ?? null,
    });
    // TRUE only when there is no real name to show (ruling 2026-11-16 (15): an unverified shop is named by its
    // business name, so "unverified" alone withholds nothing).
    const nameAnonymized = isShopNameWithheld({ business_name: r.business_name ?? null });
    const vLat = (r.hq_latitude as number | null) ?? null;
    const vLng = (r.hq_longitude as number | null) ?? null;
    const dKm =
      hasCoords && vLat !== null && vLng !== null
        ? Math.round(distanceKm(lat as number, lng as number, vLat, vLng) * 10) / 10
        : null;
    const ceremonyKm =
      anchors.ceremony && vLat !== null && vLng !== null
        ? Math.round(distanceKm(anchors.ceremony.latitude, anchors.ceremony.longitude, vLat, vLng) * 10) / 10
        : null;
    // Service-radius coverage — the same rule as the recs radiusOk gate (`reachAdmits`). Since 2026-11-19 no PLAN sets
    // a radius (owner: "unlock the range. not plan dependend anymore"), but "verified sets its own range": a verified
    // shop is within only inside its own declared outer ring (∞ when it declared none); unverified reads 0 = unscoped.
    const radiusKm = effectiveOuterRadiusKm(
      profById.get(r.vendor_profile_id)?.outer_radius_km ?? null,
      isVerifiedForReach((r.verification_state as string | null) ?? null),
    );
    const withinRadius = reachAdmits(dKm, radiusKm);
    const serviceRadiusKm =
      Number.isFinite(radiusKm) && radiusKm > 0 ? radiusKm : null;
    const adRank = (r.ad_rank as number | null) ?? 0;
    // First-Look eligibility: replied within the admin SLA AND cleared the
    // response-rate floor. respondsFast only ever RAISES the score (the boost
    // blend in compat-score is (1-bw)·raw + bw·1 for fast responders; a non-fast
    // vendor sits at neutral, never a penalty). Surfaced on the row for the badge.
    const respondsFast = isFirstLookEligible(
      activityByVendor.get(r.vendor_profile_id),
      firstLook.slaHours,
    );
    // Budget fit: the vendor's pax-adjusted floor vs the couple's per-category
    // budget. Null when either is unknown → neutral (admit-unknown).
    const vendorStartsAt = startsAtByVendor.get(r.vendor_profile_id) ?? null;
    const budgetFitRatio =
      vendorStartsAt != null && categoryBudgetPhp != null
        ? priceFitScore(vendorStartsAt, categoryBudgetPhp)
        : null;
    // Faith fit: does the vendor explicitly declare one of the couple's faiths?
    // compatible_ceremony_types NULL → "serves all" → undefined (neutral, never a
    // penalty — the gate already guaranteed compatibility).
    const vendorFaiths = r.compatible_ceremony_types ?? null;
    const faithMatch =
      coupleFaiths.length > 0 && Array.isArray(vendorFaiths)
        ? vendorFaiths.some((t) => coupleFaiths.includes(t))
        : undefined;
    // Refinement fit: concrete music song-overlap first, else the general
    // preference-facet match — both already computed by the recommender (used
    // only for badges until now), now feeding the displayed %.
    const songOverlapRatio =
      r.song_pick_total && r.song_pick_total > 0
        ? (r.song_overlap_count ?? 0) / r.song_pick_total
        : null;
    const preferenceMatchRatio =
      r.preference_matched === true
        ? Math.min(1, 0.7 + 0.1 * Math.max(0, (r.preference_matched_dimensions ?? 1) - 1))
        : null;
    // Setnayan AI matching is FREE for every couple (2026-07-12) — always compute
    // the % match; the paid layer is the concierge, not the score.
    const compat = computeCompatScore({
      distanceKm: dKm,
      avgRating: r.avg_rating_overall ?? null,
      reviewCount: r.review_count ?? null,
      verified: r.public_visibility === 'verified',
      boosted: adRank > 0,
      songOverlapRatio,
      preferenceMatchRatio,
      budgetFitRatio,
      faithMatch,
      respondsFast,
      boostWeight: firstLook.boostWeight,
    });
    const compatScore: number | null = compat.score;
    const compatTier: 'strong' | 'good' | 'fair' | null = compat.tier;
    const lm = lmByVendor.get(r.vendor_profile_id) ?? {
      zone: 'normal' as LastMinuteZone,
      surchargePct: null,
    };
    const searchable = isLastMinuteSearchable(lm.zone, aiActive);
    // Facet match: null when the vendor carries no facet data (unjudgeable →
    // never down-ranked/filtered on facets); a number (possibly 0) when tagged.
    const fm = facetByVendor.get(r.vendor_profile_id);
    const facetMatchCount = fm ? fm.matchedCount : null;
    const serviceDateAvailable = !unavailableIds.has(r.vendor_profile_id);
    // Smart-sort SOFT price-fit (flag-gated): neutral when off / no price / no
    // budget, so the tail comparator never reorders in those cases.
    const startsAt = smartSort
      ? (startsAtByVendor.get(r.vendor_profile_id) ?? null)
      : null;
    const priceFit = smartSort
      ? priceFitScore(startsAt, categoryBudgetPhp)
      : PRICE_FIT_NEUTRAL;
    return {
      vendorProfileId: r.vendor_profile_id,
      name,
      nameAnonymized,
      city: r.location_city ?? null,
      logoUrl: r.logo_url ?? null,
      // The recommendations read already resolved the matching card's cover
      // (primary_photo_url); the bench dropped it and drew a monogram.
      photoUrl: r.primary_photo_url ?? null,
      // A shop with 0 reviews carries avg_rating_overall = 0 (the view
      // COALESCEs it, never NULL) — `?? null` let that 0 pass straight
      // through as a "real" rating, which is how the category-search
      // overlay's and the bench "more" row's shared feed rendered
      // "☆ 0.0 · 0" for a brand-new shop (owner ruling 2026-09-11: a shop
      // with no reviews shows "New", never "0.0"). Null it here, once, at
      // the shared source both surfaces read.
      rating:
        typeof r.avg_rating_overall === 'number' && r.avg_rating_overall > 0
          ? r.avg_rating_overall
          : null,
      reviewCount: r.review_count ?? null,
      bookedCount: bookedByVendor ? (bookedByVendor.get(r.vendor_profile_id) ?? 0) : null,
      distanceKm: dKm,
      ceremonyDistanceKm: ceremonyKm,
      // Q7/Q4/Q5 (owner 2026-09-11): the Verified BADGE follows its own
      // deadline (hasVerifiedBadge), separate from public_visibility (listing/
      // bookability, untouched — a shop past its badge deadline stays listed).
      verified: hasVerifiedBadge({
        verification_state: r.verification_state,
        next_renewal_due_at: r.next_renewal_due_at,
      }),
      boosted: adRank > 0,
      compatScore,
      compatTier,
      respondsFast,
      lastMinuteAvailable: lm.zone === 'last_minute' && searchable,
      lastMinuteSurchargePct: lm.zone === 'last_minute' ? lm.surchargePct : null,
      alreadyAdded: addedIds.has(r.vendor_profile_id),
      relationshipDepth: depthMap.get(r.vendor_profile_id) ?? 0,
      withinRadius,
      serviceRadiusKm,
      facetMatchCount,
      facetSelectedCount,
      serviceDateAvailable,
      // MB10 — measured per shop, or null when the tally read failed. NEVER a
      // literal 0 here: `savedPhotosByVendor?.get(...) ?? 0` would turn a dead
      // read into a confident "you saved none of theirs".
      savedGalleryPhotoCount:
        savedPhotosByVendor === null
          ? null
          : (savedPhotosByVendor.get(r.vendor_profile_id) ?? 0),
      _adRank: adRank,
      _reviews: r.review_count ?? 0,
      _rating: r.avg_rating_overall ?? 0,
      _depth: depthMap.get(r.vendor_profile_id) ?? 0,
      _searchable: searchable,
      _facetMatch: fm?.matchedCount ?? 0,
      _priceFit: priceFit,
      _startsAt: startsAt,
      // NOT flag-gated, unlike `_startsAt` above: the couple's "Lowest price"
      // must be able to order the tail whether or not smart-sort is switched on.
      startsAtPhp: startsAtByVendor.get(r.vendor_profile_id) ?? null,
      // Provisional. The four assembly steps below overwrite it for the three
      // tiers ABOVE the tail; anything they do not touch really is the tail, so
      // the safe default is the only tier that may be re-ordered.
      _tier: 'tail' as LadderTier,
    };
  });

  // Last-minute filter (§4): drop expired vendors for everyone, and last-minute
  // vendors when Setnayan AI is off — applied before tiering so counts + tiers
  // stay coherent. Dormant categories leave every vendor _searchable=true.
  const searchableShaped = shaped.filter((s) => s._searchable);

  // Relationship-depth tier: vendors this couple already knows float above
  // everything else, sorted depth-DESC then by the normal ad/review order.
  // Depth 0 vendors fall through to the original tier ladder below unchanged.
  //
  // 🔖 Saved first (owner 20 Nov, `lib/saved-first.ts`): a supplier only SAVED to this event (depth 1) leads only when
  // the venue is in their reach (a KNOWN distance inside their radius) AND the calendar check ran on a date and found
  // them free. Otherwise it falls into the ladder below like anyone else. Depth 2-3 (talking, booked) are unchanged.
  const withRelationship = searchableShaped
    .filter(
      (s) =>
        s._depth > 1 ||
        (s._depth === 1 &&
          savedGoesFirst({
            saved: true,
            inReach: s.distanceKm !== null ? s.withinRadius : null,
            freeOnDate: fitScope !== null ? s.serviceDateAvailable : null,
          })),
    )
    .sort(
      (a, b) =>
        b._depth - a._depth ||
        (facetSelected ? b._facetMatch - a._facetMatch : 0) ||
        byTrust(a, b) ||
        b._adRank - a._adRank ||
        b._reviews - a._reviews ||
        b._rating - a._rating,
    );
  const withRelationshipIds = new Set(withRelationship.map((s) => s.vendorProfileId));
  const noRelationshipShaped = searchableShaped.filter(
    (s) => !withRelationshipIds.has(s.vendorProfileId),
  );

  // Tier 1 favorites: empty until the cross-event favorites table ships (V1.x).
  // Tier 2 boosted: ad_rank desc (within the no-relationship pool).
  const boosted = noRelationshipShaped
    .filter((s) => s.boosted)
    .sort(
      (a, b) =>
        b._adRank - a._adRank ||
        (facetSelected ? b._facetMatch - a._facetMatch : 0) ||
        byTrust(a, b),
    );
  const rest0 = noRelationshipShaped.filter((s) => !s.boosted);
  // Tier 3 top-10 by review_count then rating. When the couple has an active
  // facet selection, matched vendors float to the front of this tier first (the
  // soft rank), so an explicit refinement surfaces matches into the top tier.
  const byReview = [...rest0].sort(
    (a, b) =>
      (facetSelected ? b._facetMatch - a._facetMatch : 0) ||
      byTrust(a, b) ||
      b._reviews - a._reviews ||
      b._rating - a._rating,
  );
  const top10 = byReview.slice(0, 10);
  const top10Ids = new Set(top10.map((s) => s.vendorProfileId));
  // Tier 4 the rest, nearest-first when we have coords, else keep review order.
  const tail = rest0.filter((s) => !top10Ids.has(s.vendorProfileId));
  tail.sort((a, b) => {
    // Facet soft rank leads (only when the couple has an active selection), so a
    // matching vendor floats above the distance/review order within the tail.
    if (facetSelected && b._facetMatch !== a._facetMatch) {
      return b._facetMatch - a._facetMatch;
    }
    // 🤝 TRUST — right after fit (owner 21 Nov 2026), before price-fit, distance and reviews.
    const trustDiff = byTrust(a, b);
    if (trustDiff !== 0) return trustDiff;
    // Smart-sort SOFT price-fit re-rank (flag-gated · lib/smart-sort). Scoped to
    // the TAIL tier ONLY — the relationship / boosted / top-reviews tiers stay
    // exactly as the owner-locked ladder puts them, so this never reorders across
    // a tier boundary. Because priceFitScore returns a flat 1.0 for EVERY vendor
    // within budget, all affordable vendors tie here and fall through to the
    // existing distance→review order unchanged; only OVER-budget vendors sink
    // (proportionally to how far over). Off-path (`!smartSort`) this term is a
    // no-op (all _priceFit === PRICE_FIT_NEUTRAL) → byte-identical tail order.
    if (smartSort && b._priceFit !== a._priceFit) {
      return b._priceFit - a._priceFit;
    }
    // Reception-proximity sort is now FREE for every couple (2026-07-12) — it's
    // part of match-based sort, no longer gated on `aiActive`. Falls back to
    // review/rating order only when the event has no reception coords.
    if (hasCoords) {
      const da = a.distanceKm ?? Number.POSITIVE_INFINITY;
      const db = b.distanceKm ?? Number.POSITIVE_INFINITY;
      if (da !== db) return da - db;
    }
    return b._reviews - a._reviews || b._rating - a._rating;
  });

  // Stamp the rung each row landed on, at the one place that knows. Done here
  // rather than inside each `.filter()` above so the four lines read as one
  // statement of the ladder and cannot fall out of step with the concatenation
  // on the next line.
  for (const s of withRelationship) s._tier = 'relationship';
  for (const s of boosted) s._tier = 'boosted';
  for (const s of top10) s._tier = 'top_reviews';
  for (const s of tail) s._tier = 'tail';

  let ordered = [...withRelationship, ...boosted, ...top10, ...tail];

  // Show-farther expander: the default fetch already shows the in-range set, so
  // return ONLY the out-of-range vendors here (nearest-first), tagged for the
  // "farther away" section. The default fetch (includeFarther=false) keeps the
  // full in-range ladder above — all withinRadius=true (the recs gate filtered
  // the far ones out), so the partition is a no-op there.
  if (input.includeFarther) {
    ordered = ordered
      .filter((s) => !s.withinRadius)
      .sort(
        (a, b) =>
          (a.distanceKm ?? Number.POSITIVE_INFINITY) -
          (b.distanceKm ?? Number.POSITIVE_INFINITY),
      );
  }

  // Client filters (applied here so the count + tiers stay coherent).
  if (input.verifiedOnly) ordered = ordered.filter((s) => s.verified);
  if (typeof input.maxKm === 'number' && hasCoords) {
    ordered = ordered.filter(
      (s) => s.distanceKm !== null && s.distanceKm <= (input.maxKm as number),
    );
  }
  // Optional HARD facet filter: drop vendors that carry facet tags but match
  // ZERO selected facets. A vendor with no facet data (facetMatchCount === null)
  // is unjudgeable → always kept (graceful degrade). Only active when the couple
  // asked for it AND has a live selection.
  if (input.facetHardFilter && facetSelected) {
    ordered = ordered.filter(
      (s) => s.facetMatchCount === null || s.facetMatchCount > 0,
    );
  }
  let hiddenForDate = 0;
  if (noBookingLeft.size > 0) {
    const before = ordered.length;
    ordered = ordered.filter((s) => !leavesBenchSearch(s, noBookingLeft));
    hiddenForDate = before - ordered.length;
  }
  // Service-date availability DOWN-RANK (never remove): stable-partition busy
  // vendors to the bottom, preserving each group's tier order. No-op when the
  // event has no locked date / nobody is flagged (fail-open).
  if (unavailableIds.size > 0) {
    ordered = [
      ...ordered.filter((s) => s.serviceDateAvailable),
      ...ordered.filter((s) => !s.serviceDateAvailable),
    ];
  }

  // Smart-sort "raise your budget?" pressure (flag-gated): TRUE when the couple
  // has a per-category budget but EVERY priced option shown starts above it — so
  // the soft re-rank alone can't surface anything affordable and the overlay
  // nudges the couple to lift the category budget. Computed over the final shown
  // set; one affordable vendor clears it (lib/smart-sort · budgetPressure).
  const budgetRaisePressure =
    smartSort && categoryBudgetPhp != null
      ? budgetPressure(
          ordered.map((s) => s._startsAt),
          categoryBudgetPhp,
        )
      : false;

  const results: CategoryVendorResult[] = ordered.map((s) => ({
    vendorProfileId: s.vendorProfileId,
    name: s.name,
    nameAnonymized: s.nameAnonymized,
    city: s.city,
    logoUrl: s.logoUrl,
    photoUrl: s.photoUrl,
    rating: s.rating,
    reviewCount: s.reviewCount,
    distanceKm: s.distanceKm,
    ceremonyDistanceKm: s.ceremonyDistanceKm,
    verified: s.verified,
    boosted: s.boosted,
    compatScore: s.compatScore,
    compatTier: s.compatTier,
    respondsFast: s.respondsFast,
    lastMinuteAvailable: s.lastMinuteAvailable,
    lastMinuteSurchargePct: s.lastMinuteSurchargePct,
    alreadyAdded: s.alreadyAdded,
    relationshipDepth: s.relationshipDepth,
    withinRadius: s.withinRadius,
    serviceRadiusKm: s.serviceRadiusKm,
    facetMatchCount: s.facetMatchCount,
    facetSelectedCount: s.facetSelectedCount,
    serviceDateAvailable: s.serviceDateAvailable,
    savedGalleryPhotoCount: s.savedGalleryPhotoCount,
    ladderTier: s._tier,
    startsAtPhp: s.startsAtPhp,
  }));

  return {
    results,
    total: results.length,
    hasReceptionCoords: hasCoords,
    distanceFromVenue: anchors.reception != null,
    facets: facetCatalog,
    facetDefaults,
    // Only present when the tally actually failed → the happy-path shape is
    // byte-identical to before MB10.
    ...(savedPhotosByVendor === null ? { savedPhotoTallyFailed: true } : {}),
    // Only present when the flag is on → off-path result shape is unchanged.
    ...(smartSort ? { budgetPressure: budgetRaisePressure } : {}),
    // NOT flag-gated: the band-derived budget is not either, so a couple ranked
    // on an estimate must be told regardless of the smart-sort switch.
    ...(budgetEstimate ? { budgetEstimate } : {}),
    // 2026-11-13 "we only show what fits" — absent unless the hide removed somebody, so every other result keeps its
    // shape; an empty list then says "Nobody is free on <date>", never "No supplier lists this yet"
    // (lib/supplier-find-empty.ts). The date is the hide's own (`fitDateScope`, the scope the hide judged on).
    ...(hiddenForDate > 0 ? hiddenForDateFields(hiddenForDate, results.length, fitScope) : {}),
  };
}
