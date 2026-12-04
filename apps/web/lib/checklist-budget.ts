/**
 * Checklist budget health-check — server-side function.
 *
 * Design: Adaptive_Checklist_Design_2026-06-17.md §5 "Three-tier budget model"
 *
 * Formula:
 *   buffer = events.estimated_budget_centavos
 *            − committed  (sum from event_vendors at contracted/deposit_paid/delivered/complete)
 *            − projected  (admin-seeded market ranges from budget_leaf_benchmarks per
 *                          unlocked plan group)
 *            − paperwork  (static estimate by ceremony_type)
 *
 * NOTE on vendor_market_stats: that view is a VENDOR DIRECTORY (business_name,
 * location, ratings, ads) — it carries NO price columns. Per-plan-group market
 * ranges come from `budget_leaf_benchmarks` (admin-seeded p25_php / benchmark_php /
 * p75_php, migrated in 20260826000000 + seeded in 20260829000000). That is the
 * canonical market-rate source used by the budget-allocation engine
 * (lib/budget-allocation-data.ts) and re-used here.
 */

import 'server-only';

import { createClient } from '@/lib/supabase/server';
import {
  CHECKLIST_BUDGET_TIERS,
  BUDGET_PAPERWORK_TASK_KEYS,
  checklistTier3PlanGroups,
} from './checklist';
import { PICK_TO_GROUP } from './onboarding-availability';
import { isBudgetTruthEnabled } from './budget-truth-flag';
import {
  attributeCommitted,
  groupsCarryingMoney,
  type CommittedVendorRow,
} from './checklist-budget-attribution';
import { CHANGE_LINES_EMBED } from './agreed-total-and-its-changes';
import { logQueryError } from './supabase/error-detect';
import { mergeBookingMoney, readBookingMoney } from './event-vendor-money';
import { BOOKED_EVENT_VENDOR_STATUSES } from '@/lib/booked-status';

// ─── Public types ─────────────────────────────────────────────────────────────

export type BudgetTier = 'tier1' | 'tier2' | 'tier3' | 'paperwork';

export type PlanGroupBudgetLine = {
  /** plan_group_id (matches budget_leaf_benchmarks.plan_group_id) */
  planGroupId: string;
  tier: BudgetTier;
  /**
   * Committed centavos from contracted/deposit_paid/delivered/complete
   * event_vendors rows whose covers_plan_groups includes this plan group.
   * Includes total_cost_php + transport_php + food_allowance_php (all lines).
   */
  committedCentavos: number;
  /**
   * Market-rate lower bound (budget_leaf_benchmarks.p25_php × 100).
   * 0 when the vendor is already committed (committed takes precedence).
   */
  projectedMinCentavos: number;
  /**
   * Market-rate upper bound (budget_leaf_benchmarks.p75_php × 100).
   * 0 when the vendor is already committed.
   */
  projectedMaxCentavos: number;
  /** true when the couple has at least one vendor at contracted or later for this group. */
  isCommitted: boolean;
};

export type ChecklistBudgetHealth = {
  totalBudgetCentavos: number;
  committedCentavos: number;
  /** Sum of projectedMinCentavos across all uncommitted lines. */
  projectedMinCentavos: number;
  /** Sum of projectedMaxCentavos across all uncommitted lines. */
  projectedMaxCentavos: number;
  /** Static paperwork estimate (varies by ceremony_type). */
  paperworkCentavos: number;
  /** total − committed − projectedMin − paperwork */
  bestCaseBufferCentavos: number;
  /** total − committed − projectedMax − paperwork */
  worstCaseBufferCentavos: number;
  isOverBudgetBestCase: boolean;
  isOverBudgetWorstCase: boolean;
  lines: PlanGroupBudgetLine[];
  /**
   * BUD-3 · R2 — real commitments the LEGACY rule threw away (a vendor with an
   * empty `covers_plan_groups` was skipped outright). ₱810,000 across 12 rows
   * on prod, reported as ₱0. Reported rather than silently folded in, per
   * §18.5 rule 8: nothing disappears, and nothing REappears, without saying so.
   *
   * 0 under flag OFF by construction.
   */
  recoveredCentavos: number;
  /** How many committed vendors those pesos came from. */
  recoveredCount: number;
};

// ─── Statuses that lock in a vendor cost ─────────────────────────────────────

/** vendor_status values that mean the couple has committed to this vendor */
const COMMITTED_STATUSES = BOOKED_EVENT_VENDOR_STATUSES;

// ─── Internal helpers ─────────────────────────────────────────────────────────

/**
 * Paperwork costs by ceremony type.
 * These are rough PH estimates; the budget UI labels them "estimated."
 *
 * Components:
 *   marriage_license   ~₱500    (civil registrar — all types)
 *   psa_cenomar        ~₱730    (₱365 × 2 documents — all types)
 *   church_fee         ~₱10,000 (parish package — church only)
 *   pre_cana           ~₱3,000  (diocese seminar — church only)
 *   civil_ceremony_fee ~₱2,000  (civil rites — civil only)
 */
function estimatePaperworkCentavos(ceremonyType: string | null): number {
  // Base: marriage license + PSA CENOMAR (applies to all ceremony types)
  const base = (500 + 730) * 100; // ₱1,230 → 123,000 centavos

  if (ceremonyType === 'church' || ceremonyType === 'religious') {
    // + church package fee ~₱10,000 + pre-Cana ~₱3,000
    return base + 10_000_00 + 3_000_00;
  }
  if (ceremonyType === 'civil') {
    // + civil ceremony fee ~₱2,000
    return base + 2_000_00;
  }
  // mixed / beach / garden / destination / other — just the base docs
  return base;
}

// ─── Main export ──────────────────────────────────────────────────────────────

/**
 * A read behind the health check was REFUSED — distinct from `null` ("no budget
 * set yet"), so the checklist never hides the card as if the couple had no
 * budget, and never draws it over a committed total it failed to read (S41b).
 */
export const BUDGET_HEALTH_UNREADABLE = 'unreadable' as const;

/**
 * Compute the budget health-check for a single event.
 *
 * Returns `null` when the event has no `estimated_budget_centavos` (budget not
 * yet set during onboarding). Callers should render a "set your budget" CTA
 * rather than a health-check UI. Returns {@link BUDGET_HEALTH_UNREADABLE} when
 * the budget or the committed suppliers could not be read.
 */
export async function computeBudgetHealth(
  eventId: string,
): Promise<ChecklistBudgetHealth | null | typeof BUDGET_HEALTH_UNREADABLE> {
  const supabase = await createClient();

  // ── 1. Fetch event core ──────────────────────────────────────────────────
  const { data: event, error: eventError } = await supabase
    // SEC-2b: public.events_host, not public.events — this select names a column
    // (budget / birth data / Drive folder) that is SELECT-denied to `authenticated`
    // on the base table by 20271008731642. The view is the couple/moderator-scoped
    // read path; same columns, same row shape, guests get zero rows.
    .from('events_host')
    .select(
      'estimated_budget_centavos, estimated_pax, ceremony_type, region, style_preferences',
    )
    .eq('event_id', eventId)
    .single();

  if (eventError) {
    // Refused, not "budget not set". Returning null here HID the card exactly
    // as if the couple had never set a budget — so it says so instead (S41b).
    logQueryError('checklist-budget: events_host budget', eventError, { event_id: eventId });
    return BUDGET_HEALTH_UNREADABLE;
  }
  if (!event || !event.estimated_budget_centavos) {
    // Budget not yet set — nothing to display.
    return null;
  }

  const totalBudget = event.estimated_budget_centavos as number;

  // ── 2. Derive plan groups in scope ────────────────────────────────────────
  // The couple's interested_categories (onboarding picks) live inside the
  // style_preferences JSONB column. Convert them to plan_group_ids via PICK_TO_GROUP.
  const stylePrefs = (event.style_preferences ?? {}) as Record<string, unknown>;
  const rawPicks = Array.isArray(stylePrefs.interested_categories)
    ? (stylePrefs.interested_categories as string[])
    : [];

  // Map onboarding picker keys → plan group IDs (dedup; unknown picks silently dropped).
  const pickedPlanGroups = Array.from(
    new Set(
      rawPicks.map((pick) => PICK_TO_GROUP[pick]).filter((g): g is string => Boolean(g)),
    ),
  );

  // Tier 1 + Tier 2 are always in scope regardless of picks.
  const tier1 = [...CHECKLIST_BUDGET_TIERS.tier1] as string[];
  const tier2 = [...CHECKLIST_BUDGET_TIERS.tier2] as string[];
  const tier3 = checklistTier3PlanGroups(pickedPlanGroups);

  const allPlanGroups = Array.from(new Set([...tier1, ...tier2, ...tier3]));

  // ── 3. Fetch committed event_vendors ─────────────────────────────────────
  // A vendor is "committed" when status is contracted | deposit_paid | delivered | complete.
  // total_cost_php + transport_php + food_allowance_php = full vendor cost.
  // covers_plan_groups links a vendor row to additional plan groups it satisfies.
  //
  // The booking's change lines ride in the SAME read, so a supplier's committed
  // cost is the agreed total NOW, not the price the lock wrote (owner
  // 2026-09-11, "Show the total now"). `vendorCostCentavos` folds them.
  // 🔒 the three amounts come from event_vendor_money_read (#5936), not the row select.
  const [{ data: vendorRows, error: vendorsRowError }, money] = await Promise.all([
    supabase
      .from('event_vendors')
      .select(`vendor_id, covers_plan_groups, status, category, ${CHANGE_LINES_EMBED}`)
      .eq('event_id', eventId)
      .in('status', [...COMMITTED_STATUSES]),
    readBookingMoney(supabase, eventId).then(
      (m) => ({ m, error: null as unknown }),
      (error: unknown) => ({ m: null, error }),
    ),
  ]);
  const vendorsError = vendorsRowError ?? (money.error ? money.error : null);
  const vendors = vendorRows && money.m ? mergeBookingMoney(vendorRows as Array<{ vendor_id: string }>, money.m) : null;
  if (vendorsError) {
    // A refused read must not pass for "nothing committed". It used to degrade
    // to [] and draw the card from market ranges alone — a buffer computed as if
    // no supplier were booked, on a money screen. Now the card says it could
    // not check (S41b).
    logQueryError('computeBudgetHealth (committed event_vendors)', vendorsError, {
      event_id: eventId,
    });
    return BUDGET_HEALTH_UNREADABLE;
  }

  const committedVendors = (vendors ?? []) as CommittedVendorRow[];

  // Build a map: plan_group_id → total committed centavos.
  //
  // BUD-3 · R2. A vendor row covers its `covers_plan_groups` array and the full
  // package cost is attributed to the PRIMARY entry. The LEGACY rule SKIPPED a
  // row whose array was empty — which lost the money AND left the plan group
  // looking un-booked, so the health card substituted a market guess for a
  // service already paid for. ₱810,000 across 12 rows on prod, reported as ₱0.
  //
  // Flag ON attributes through `bucketForVendor` — the resolver's own mapping,
  // which falls back to the vendor's category and lands the genuinely
  // unmappable in 'other'. One mapping, both surfaces.
  const budgetTruth = isBudgetTruthEnabled();
  const {
    byGroup: committedByGroup,
    recoveredCentavos,
    recoveredCount,
  } = attributeCommitted({ enabled: budgetTruth, vendors: committedVendors });

  // ── 4. Fetch admin-seeded market benchmarks ──────────────────────────────
  // budget_leaf_benchmarks has per-plan_group_id price anchors:
  //   p25_php = low range (25th percentile / floor)
  //   p75_php = high range (75th percentile)
  //   benchmark_php = typical midpoint
  // We use p25_php as projectedMin and p75_php as projectedMax.
  // NULL means admin hasn't seeded that leaf yet → fall back to benchmark_php ± 20%.
  const { data: benchmarkRows } = await supabase
    .from('budget_leaf_benchmarks')
    .select('plan_group_id, benchmark_php, p25_php, p75_php')
    .eq('is_active', true);

  const benchmarkMap = new Map<
    string,
    { benchmark: number | null; p25: number | null; p75: number | null }
  >();
  for (const row of benchmarkRows ?? []) {
    benchmarkMap.set(row.plan_group_id as string, {
      benchmark: row.benchmark_php as number | null,
      p25: row.p25_php as number | null,
      p75: row.p75_php as number | null,
    });
  }

  // ── 5. Build per-plan-group lines ────────────────────────────────────────
  function tierFor(pgId: string): BudgetTier {
    if ((tier1 as string[]).includes(pgId)) return 'tier1';
    if ((tier2 as string[]).includes(pgId)) return 'tier2';
    return 'tier3';
  }

  const lines: PlanGroupBudgetLine[] = [];
  let totalCommitted = 0;
  let totalProjectedMin = 0;
  let totalProjectedMax = 0;

  // BUD-3 · the second half of R2, unnamed in the spec: even a vendor WITH
  // `covers_plan_groups` is dropped from the total when that group sits outside
  // the couple's tier-1/2/3 scope, because this loop only ever visited
  // `allPlanGroups`. Widen it to every bucket that actually carries money.
  const extraGroups = groupsCarryingMoney({
    enabled: budgetTruth,
    byGroup: committedByGroup,
    inScope: allPlanGroups,
  });

  for (const pgId of [...allPlanGroups, ...extraGroups]) {
    const isCommitted = committedByGroup.has(pgId);
    const committedCentavos = committedByGroup.get(pgId) ?? 0;

    let projectedMinCentavos = 0;
    let projectedMaxCentavos = 0;

    if (!isCommitted) {
      // Use admin-seeded benchmark ranges. If p25/p75 are NULL, derive from benchmark ± 20%.
      const bm = benchmarkMap.get(pgId);
      if (bm) {
        if (bm.p25 !== null && bm.p75 !== null) {
          projectedMinCentavos = bm.p25 * 100;
          projectedMaxCentavos = bm.p75 * 100;
        } else if (bm.benchmark !== null) {
          // Fallback: ± 20% around the benchmark midpoint
          projectedMinCentavos = Math.round(bm.benchmark * 0.8) * 100;
          projectedMaxCentavos = Math.round(bm.benchmark * 1.2) * 100;
        }
        // If both are null (admin hasn't seeded this leaf) → stays at 0.
        // The UI should show "estimate unavailable" for this line.
      }
    }

    totalCommitted += committedCentavos;
    totalProjectedMin += projectedMinCentavos;
    totalProjectedMax += projectedMaxCentavos;

    lines.push({
      planGroupId: pgId,
      tier: tierFor(pgId),
      committedCentavos,
      projectedMinCentavos,
      projectedMaxCentavos,
      isCommitted,
    });
  }

  // ── 6. Paperwork estimate ─────────────────────────────────────────────────
  const paperworkCentavos = estimatePaperworkCentavos(event.ceremony_type as string | null);

  // ── 7. Buffer computation ─────────────────────────────────────────────────
  const bestCaseBufferCentavos =
    totalBudget - totalCommitted - totalProjectedMin - paperworkCentavos;
  const worstCaseBufferCentavos =
    totalBudget - totalCommitted - totalProjectedMax - paperworkCentavos;

  return {
    totalBudgetCentavos: totalBudget,
    committedCentavos: totalCommitted,
    projectedMinCentavos: totalProjectedMin,
    projectedMaxCentavos: totalProjectedMax,
    paperworkCentavos,
    bestCaseBufferCentavos,
    worstCaseBufferCentavos,
    isOverBudgetBestCase: bestCaseBufferCentavos < 0,
    isOverBudgetWorstCase: worstCaseBufferCentavos < 0,
    lines,
    recoveredCentavos,
    recoveredCount,
  };
}

/**
 * Re-export the paperwork estimator for use on the budget detail page,
 * which displays each paperwork task's estimated cost inline.
 */
export { estimatePaperworkCentavos };

/**
 * The task keys that carry real out-of-pocket paperwork costs —
 * re-exported for consumers that need both the health-check and the task list.
 */
export { BUDGET_PAPERWORK_TASK_KEYS };
