/**
 * vendor-service-public.ts — COUPLE-FACING reads of the service-card child
 * tables (service-card redesign · Phase 4, migration 20270502342558 activated).
 *
 * These fetchers surface a vendor's service-card enrichment to couples on the
 * public profile: inclusions (words only — no peso), the single BEST
 * applicable discount, and the Fixed-basis pax brackets. They are deliberately
 * SEPARATE from `lib/vendor-services.ts` (which the vendor-dashboard forms own)
 * so the public render path never depends on the vendor-write module.
 *
 * Scope + safety:
 *   • These run under the server-role admin client on the public profile page
 *     (which bypasses RLS), so we scope the read ourselves — only child rows
 *     belonging to the caller-supplied `serviceIds` are returned, and the
 *     caller only ever passes ids of ALREADY-ACTIVE services on an
 *     ALREADY-PUBLISHED vendor. The child tables' own public-read policies add
 *     the same published+active gate for any authenticated (non-admin) reader.
 *   • Every fetch is fail-soft: a missing table / RLS hiccup / unapplied
 *     migration degrades to an empty map rather than crashing the profile.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
// READ-ONLY type imports from the vendor-write module (we do not touch it).
import type { DiscountType, VendorServiceDiscount } from '@/lib/vendor-services';
import {
  applicableLeadTimeTier,
  isLeadTimeTier,
  leadTimeTierLabel,
} from '@/lib/vendor-lead-time-tier';

// ── Inclusions ──────────────────────────────────────────────────────────────
/**
 * A line included in a service card's price — WORDS ONLY (owner 11 Nov 2026: "The inclusions should not have a
 * price"; a priced thing is its own service card or an Extra). `worth_php` stays in the table, hidden — never read for display.
 */
export type VendorServiceInclusion = {
  vendor_service_id: string;
  label: string;
  sort_order: number;
};

/**
 * Inclusions for a set of service ids, grouped by service and pre-sorted by
 * sort_order. Fail-soft to an empty map.
 */
export async function fetchInclusionsByService(
  supabase: SupabaseClient,
  serviceIds: string[],
): Promise<Map<string, VendorServiceInclusion[]>> {
  const out = new Map<string, VendorServiceInclusion[]>();
  if (serviceIds.length === 0) return out;
  const { data, error } = await supabase
    .from('vendor_service_inclusions')
    .select('vendor_service_id,label,sort_order')
    .in('vendor_service_id', serviceIds)
    .order('sort_order', { ascending: true });
  if (error) {
    console.error('[supabase-error] lib/vendor-service-public.ts · from:vendor_service_inclusions.select', error);
    return out;
  }
  for (const row of (data ?? []) as VendorServiceInclusion[]) {
    const list = out.get(row.vendor_service_id) ?? [];
    list.push(row);
    out.set(row.vendor_service_id, list);
  }
  return out;
}

// ── Price brackets (Fixed-basis pax tiers) ──────────────────────────────────
/** A locked price for a guest-count band on a Fixed-basis service. */
export type VendorServicePriceBracket = {
  vendor_service_id: string;
  /** null = from 0. */
  min_pax: number | null;
  /** null = "any size" (open bracket ⇒ a flat price). */
  max_pax: number | null;
  price_php: number;
  sort_order: number;
};

/**
 * Fixed-basis pax brackets for a set of service ids, grouped by service and
 * pre-sorted by sort_order. Fail-soft to an empty map.
 */
export async function fetchPriceBracketsByService(
  supabase: SupabaseClient,
  serviceIds: string[],
): Promise<Map<string, VendorServicePriceBracket[]>> {
  const out = new Map<string, VendorServicePriceBracket[]>();
  if (serviceIds.length === 0) return out;
  const { data, error } = await supabase
    .from('vendor_service_price_brackets')
    .select('vendor_service_id,min_pax,max_pax,price_php,sort_order')
    .in('vendor_service_id', serviceIds)
    .order('sort_order', { ascending: true });
  if (error) {
    console.error('[supabase-error] vendor-service-public: vendor_service_price_brackets', error);
    return out;
  }
  for (const row of (data ?? []) as VendorServicePriceBracket[]) {
    const list = out.get(row.vendor_service_id) ?? [];
    list.push(row);
    out.set(row.vendor_service_id, list);
  }
  return out;
}

// ── Serves (coverage event types + faiths, couple-facing) ───────────────────
/** The who-they-serve declaration behind a service card's `coverage_id`. */
export type VendorServiceCoverage = {
  id: number;
  /** event_type_vocab keys (never empty — DB CHECK). */
  event_types: string[];
  /** TITLE-CASE faithCol values; EMPTY = all faiths welcomed (column contract,
   *  migration 20270502342558). */
  faiths: string[];
};

/**
 * Coverage rows (event_types + faiths) for a set of `coverage_id`s, keyed by
 * id — feeds the public service card's "Serves" line. Fail-soft to an empty
 * map (services without a coverage / a missing table just render no line).
 */
export async function fetchCoveragesByIdPublic(
  supabase: SupabaseClient,
  coverageIds: number[],
): Promise<Map<number, VendorServiceCoverage>> {
  const out = new Map<number, VendorServiceCoverage>();
  if (coverageIds.length === 0) return out;
  const { data, error } = await supabase
    .from('vendor_coverages')
    .select('id,event_types,faiths')
    .in('id', coverageIds);
  if (error) {
    console.error('[supabase-error] lib/vendor-service-public.ts · from:vendor_coverages.select', error);
    return out;
  }
  for (const row of (data ?? []) as VendorServiceCoverage[]) {
    out.set(row.id, {
      id: row.id,
      event_types: row.event_types ?? [],
      faiths: row.faiths ?? [],
    });
  }
  return out;
}

// ── Discounts (couple sees the single BEST applicable one) ──────────────────
/**
 * Discounts for a set of service ids, grouped by service (public read path).
 * Mirrors the vendor-dashboard's fetchDiscountsByService but lives here so the
 * public surface owns its own read. Fail-soft to an empty map.
 */
export async function fetchDiscountsByServicePublic(
  supabase: SupabaseClient,
  serviceIds: string[],
): Promise<Map<string, VendorServiceDiscount[]>> {
  const out = new Map<string, VendorServiceDiscount[]>();
  if (serviceIds.length === 0) return out;
  const { data, error } = await supabase
    .from('vendor_service_discounts')
    .select(
      'vendor_service_id,discount_type,rate,unit,min_lead_months,expires_at,conditions_md,sort_order',
    )
    .in('vendor_service_id', serviceIds)
    .order('sort_order', { ascending: true });
  if (error) {
    console.error('[supabase-error] vendor-service-public: vendor_service_discounts', error);
    return out;
  }
  for (const row of (data ?? []) as VendorServiceDiscount[]) {
    const list = out.get(row.vendor_service_id) ?? [];
    list.push(row);
    out.set(row.vendor_service_id, list);
  }
  return out;
}

/** Human labels for the 5 discount types, benefit-forward (sell the value). */
const DISCOUNT_TYPE_LABEL: Record<DiscountType, string> = {
  early_booking: 'early booking',
  off_peak: 'off-season',
  bundle: 'bundle',
  promo: 'limited-time',
  returning: 'returning couple',
};

export type BestDiscount = {
  /** Short badge copy, e.g. "20% off · early booking" or "₱2,000 off · bundle". */
  label: string;
  /** Peso value saved on the anchor, used only to rank; not shown directly. */
  savingsPhp: number;
  type: DiscountType;
  /**
   * The lead-time rung this badge came from, when it came from one:
   *   • a number → the couple's event date QUALIFIED them for this tier and the
   *     label names it ("Booked 6+ months ahead · −10%");
   *   • 'up-to'  → no event date in context (anonymous view), so the badge
   *     advertises the ladder without claiming the couple qualifies;
   *   • null     → not a lead-time tier at all (unchanged behaviour).
   */
  leadTier: number | 'up-to' | null;
  /**
   * 🏷 The shop offer this badge came from (Build 6 Lane D, `offerCandidatesFor` in lib/offers.ts), or null when it
   * came from the card's own `vendor_service_discounts` row. The Offer Maker reads it to say "wins here".
   */
  offerId?: string | null;
  /** True when it came from an "Event date in a season" offer: with no event date it is only advertised, never applied. */
  eventWindow?: boolean;
};

/**
 * 📅 Does this discount count only for some event days: an early-booking rung, or an event season? Until the hosts have
 * picked the exact day it is shown and never applied (owner 2 Jan 2027) — a month or a year is not a day.
 */
export function needsTheEventDay(d: VendorServiceDiscount): boolean {
  return isLeadTimeTier(d) || Boolean(d.event_from && d.event_to);
}

/** Options for {@link pickBestDiscount}. Both are injected — never ambient. */
export type PickBestDiscountOptions = {
  /**
   * The couple's event date (ISO YYYY-MM-DD) when a signed-in couple with an
   * event is viewing. Absent/null = the anonymous public view.
   */
  eventDate?: string | null;
  /** The hosts are looking, with an event whose exact day is not picked yet: a discount that needs the day says so. */
  dayNotPicked?: boolean;
  /** The clock. Injected for determinism; defaults to the real current time. */
  now?: Date;
};

/**
 * Pick the single BEST applicable discount to show a couple among the several a
 * vendor may offer on one service.
 *
 * Heuristic (simple + honest — documented in the changelog):
 *   1. Drop expired discounts (`expires_at` in the past). A discount with no
 *      expiry never expires.
 *   2. LEAD-TIME LADDER (owner-locked 2026-07-27). `early_booking` rows that
 *      carry a `min_lead_months` threshold are ladder rungs, and the couple's
 *      event date picks among them — never chat:
 *        • event date known → only the ONE rung they qualify for survives
 *          (`applicableLeadTimeTier`: largest threshold ≤ months away). Rungs
 *          they are too late for are dropped outright, so the card can never
 *          dangle a discount they cannot have.
 *        • no event date (anonymous) → every rung stays in the running and the
 *          winning one is labelled "up to", because we cannot claim they
 *          qualify.
 *      Thresholdless rows (any type, incl. a legacy early_booking) are untouched.
 *   3. Among the survivors, pick the one that saves the couple the MOST pesos on
 *      the "from ₱X" anchor:
 *        • pct → anchor × rate / 100
 *        • php → rate (capped at the anchor so a flat amount ≥ price reads as
 *          "up to ₱anchor off", never a negative price)
 *   4. Ties break by sort_order (the vendor's own display priority), which the
 *      fetch already applied — so a stable pick falls out of the ordered list.
 *
 * Returns null when there is no applicable discount or no positive anchor to
 * measure savings against (a pct discount is meaningless without a base price).
 *
 * DISPLAY ONLY — services are inquiry-based; the vendor confirms the final price
 * in their reply. Nothing here feeds a charge path.
 */
export function pickBestDiscount(
  discounts: ReadonlyArray<VendorServiceDiscount> | undefined,
  anchorPhp: number | null,
  opts: PickBestDiscountOptions = {},
): BestDiscount | null {
  if (!discounts || discounts.length === 0) return null;
  const nowDate = opts.now ?? new Date();
  const now = nowDate.getTime();
  const hasAnchor = anchorPhp !== null && anchorPhp > 0;

  // The one rung the couple's event date qualifies them for (null when there is
  // no event date in context, no ladder, or they are booking too late).
  const qualifiedTier = applicableLeadTimeTier(discounts, opts.eventDate, nowDate);
  const hasEventDate = Boolean(opts.eventDate);

  let best: BestDiscount | null = null;
  for (const d of discounts) {
    // 1 — skip expired.
    if (d.expires_at && Date.parse(d.expires_at) <= now) continue;

    // 2 — ladder gate. A rung only survives if it is THE tier for this couple;
    // with no event date every rung survives but can only be advertised "up to".
    const isRung = isLeadTimeTier(d);
    if (isRung && hasEventDate && d !== qualifiedTier) continue;

    // 2b — 🏷 an offer for an EVENT season ("Event date in a season", Build 6 Lane D): with the couple's event date
    // known, an event outside the window drops it — the card never dangles an offer they cannot have.
    if (hasEventDate && d.event_from && d.event_to) {
      const day = String(opts.eventDate).slice(0, 10);
      if (day < d.event_from || day > d.event_to) continue;
    }

    // 3 — compute peso savings on the anchor.
    let savingsPhp: number;
    if (d.unit === 'pct') {
      // A percentage is only meaningful with a positive base price.
      if (!hasAnchor) continue;
      const afterPct = (anchorPhp as number) - Math.round(((anchorPhp as number) * d.rate) / 100);
      // An offer that mixes % and ₱: the ₱ comes off what is left after the %, never below ₱0 (owner 9 Nov).
      const thenPhp = d.then_php && d.then_php > 0 ? Math.min(d.then_php, Math.max(0, afterPct)) : 0;
      savingsPhp = (anchorPhp as number) - Math.max(0, afterPct) + thenPhp;
    } else {
      // Flat peso amount; cap at the anchor so a ≥-price flat never over-counts.
      savingsPhp = hasAnchor ? Math.min(d.rate, anchorPhp as number) : d.rate;
    }
    if (savingsPhp <= 0) continue;

    if (best === null || savingsPhp > best.savingsPhp) {
      const amount =
        d.unit === 'pct'
          ? `${formatRate(d.rate)}%`
          : `₱${Math.round(d.rate).toLocaleString('en-PH')}`;
      let label: string;
      let leadTier: number | 'up-to' | null = null;
      if (isRung && hasEventDate && d.offer) {
        leadTier = d.min_lead_months as number;
        label = `${leadTimeTierLabel(leadTier)} · −${d.offer.label.replace(/ off$/, '')}`;
      } else if (d.offer && !isRung) {
        // A shop offer reads as the offer pill couples see (the prototype's badgeFor): "10% + ₱5,000 off".
        label = d.offer.label;
      } else if (isRung && hasEventDate) {
        // The couple qualifies — name the tier in the owner's own words.
        leadTier = d.min_lead_months as number;
        label = `${leadTimeTierLabel(leadTier)} · −${amount}`;
      } else if (isRung) {
        // Anonymous: advertise the ladder without claiming they qualify.
        leadTier = 'up-to';
        label = `Save up to ${amount} booking early`;
      } else {
        label = `${amount} off · ${DISCOUNT_TYPE_LABEL[d.discount_type]}`;
      }
      if (!hasEventDate && opts.dayNotPicked && needsTheEventDay(d)) label = `${label} · once you pick the day`;
      best = { label, savingsPhp, type: d.discount_type, leadTier, offerId: d.offer?.id ?? null, eventWindow: Boolean(d.event_from && d.event_to) };
    }
  }
  return best;
}

/** Trim a numeric rate to a clean display (drop a trailing .0). */
function formatRate(rate: number): string {
  return Number.isInteger(rate) ? String(rate) : String(Number(rate.toFixed(1)));
}
