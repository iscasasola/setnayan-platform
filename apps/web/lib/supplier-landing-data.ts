import 'server-only';
/**
 * supplier-landing-data.ts — reads the service cards the /suppliers pages are
 * built from, and reduces each to a `LandingCard` (the pure rules live in
 * `supplier-landing.ts`).
 *
 * WHAT COUNTS, each rule derived from the one place it is already defined:
 *   · the card is active and not a demo row (`vendor_services.is_demo`);
 *   · its shop is FINDABLE by the one rule (`lib/findable-shop.ts`, 2026-11-07:
 *     verified, or not yet decided until its first inquiry) — never a re-typed
 *     visibility check — and is not a demo shop;
 *   · its category files under a tile the marketplace shows (`marketplaceHidden`,
 *     `hiddenCategories`, `ADMIN_ONLY_TILES` all exclude);
 *   · its EVENT TYPES are its own coverage's, else its shop's, else wedding —
 *     the same precedence `vendor_coverages.event_types` documents;
 *   · its CITIES are its branch's, else the shop's plus every active branch's;
 *   · its PRICE is withheld when the shop hides prices publicly
 *     (`fetchVendorsHidingPricesPublicly`, fail-open to showing, as everywhere).
 *
 * 🔑 THROWS on a failed read. A caller that caught it and rendered "0 suppliers"
 * would publish a convincing lie to a search engine; the page instead fails and
 * Next serves its error, which is not indexed.
 *
 * ⏭ SCALE: every page reads every live card (one query, paged at 1,000). That
 * is cheap while the marketplace is small and wrong once it is large — at that
 * point cache `loadLandingCards` behind `unstable_cache` (keyed on nothing,
 * revalidated hourly like the sitemaps). Named here so it is a decision, not a
 * surprise.
 */
import { cache } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/admin';
import { getTaxonomy } from '@/lib/taxonomy-db';
import type { TaxonomySnapshot } from '@/lib/taxonomy-db';
import { ADMIN_ONLY_TILES, type WeddingTile } from '@/lib/taxonomy';
import { VENDOR_CATEGORIES, type VendorCategory } from '@/lib/vendors';
import { primaryTileForVendorCategory } from '@/lib/vendor-category-taxonomy';
import { FINDABLE_INPUT_COLUMNS, findableShopGate, isShopFindable } from '@/lib/findable-shop';
import { fetchVendorsHidingPricesPublicly } from '@/lib/vendor-service-attributes';
import { getEventTypeVocab } from '@/lib/event-types-db';
import type { MarketplaceServiceCard } from '@/lib/marketplace-service-cards';
import type { VendorServiceRow } from '@/lib/vendor-services';
import { hasVerifiedBadge } from '@/lib/verified-badge';
import { cityKeyFor, type LandingCard, type PricingBasis } from '@/lib/supplier-landing';

/** The columns the card face needs — the marketplace loader's own list. */
const SERVICE_COLS =
  'vendor_service_id,public_id,vendor_profile_id,category,title,starting_price_php,' +
  'added_pax_price_php,crew_size,crew_meal_required,is_active,created_at,updated_at,' +
  'pricing_basis,per_pax_price_php,min_pax,hour_base_php,min_hours,extra_hour_php,' +
  'crew_meal_included,transport_included,transport_flat_fee_php,showcase_video_r2_key,' +
  'showcase_photo_r2_keys,primary_photo_r2_key,branch_id,recommended_lead_time_months,' +
  'last_minute_end_months,last_minute_surcharge_pct,daily_capacity,exclusive_perk_text,' +
  'base_pax,coverage_id,includes_setnayan_gift,is_demo';

const SHOP_COLS = `vendor_profile_id,business_name,business_slug,location_city,logo_url,event_types,is_demo,is_findable,next_renewal_due_at,${FINDABLE_INPUT_COLUMNS.replace(/\s+/g, '')}`;

const PAGE = 1000;

export type LandingSource = {
  /** Reduced cards, for the pure rules. Same order as `faces`. */
  cards: LandingCard[];
  /** The full rows, for drawing each card with the shared card face. */
  faces: MarketplaceServiceCard[];
  taxonomy: TaxonomySnapshot;
  /** Event-type key → label, from the live vocabulary. */
  eventLabel: Map<string, string>;
  /** True when the taxonomy says a tile applies to an event type. */
  tileServesEvent: (tile: string, event: string) => boolean;
};

function tileForCategory(category: string, taxonomy: TaxonomySnapshot): string | null {
  const entry = taxonomy.map[category];
  if (entry) return entry.marketplaceHidden ? null : (entry.tile ?? null);
  if ((VENDOR_CATEGORIES as readonly string[]).includes(category)) {
    return primaryTileForVendorCategory(category as VendorCategory);
  }
  return null;
}

function priceFor(row: Record<string, unknown>, basis: PricingBasis): number | null {
  const pick =
    basis === 'per_pax' ? row.per_pax_price_php : basis === 'per_hour' ? row.hour_base_php : row.starting_price_php;
  const n = typeof pick === 'number' ? pick : Number(pick);
  return Number.isFinite(n) && n > 0 ? n : null;
}

async function readAll(admin: SupabaseClient): Promise<Array<Record<string, unknown>>> {
  const out: Array<Record<string, unknown>> = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await admin
      .from('vendor_services')
      .select(`${SERVICE_COLS},vendor_profiles!inner(${SHOP_COLS})`)
      .eq('is_active', true)
      // 🔎 The ONE findable rule (lib/findable-shop.ts, DECISION_LOG 2026-11-07).
      .match(findableShopGate('vendor_profiles'))
      .order('created_at', { ascending: false })
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`supplier landing: service cards read failed: ${error.message}`);
    out.push(...((data ?? []) as unknown as Array<Record<string, unknown>>));
    if (!data || data.length < PAGE) return out;
  }
}

export const loadLandingCards = cache(async (): Promise<LandingSource> => {
  const admin = createAdminClient();
  const [rows, taxonomy, vocab] = await Promise.all([readAll(admin), getTaxonomy(), getEventTypeVocab()]);

  // Findable shops only (the one rule, and its twin on the row in hand), and
  // never a demo card or demo shop.
  // 🧪 DELIBERATELY STILL EXCLUDING DEMO (2026-11-06), although demo shops are public now: these /suppliers pages are
  // the INDEXED landing pages (`app/sitemap-suppliers.xml/route.ts` builds its list from this same read) and they
  // print counts ("N suppliers in …"). A demo is never indexed and demo numbers never count in real totals (owner,
  // DECISION_LOG 2026-11-06 "DEMO SHOPS + DEMO EVENTS"). Demo shops show on Explore and the front page, marked.
  const live = rows.filter((r) => {
    const shop = (r.vendor_profiles ?? {}) as Record<string, unknown>;
    return shop.is_findable === true && isShopFindable(shop) && shop.is_demo !== true && r.is_demo !== true;
  });

  const coverageIds = [
    ...new Set(live.map((r) => r.coverage_id).filter((id): id is number => typeof id === 'number')),
  ];
  const shopIds = [...new Set(live.map((r) => String(r.vendor_profile_id)))];

  const [coverageRes, hiding, branchRes] = await Promise.all([
    coverageIds.length
      ? admin.from('vendor_coverages').select('id,event_types').in('id', coverageIds)
      : Promise.resolve({ data: [], error: null }),
    fetchVendorsHidingPricesPublicly(admin, shopIds),
    // Only an ACCEPTED, active, uncancelled branch is a place the supplier actually is (owner 8 Dec 2026: a branch is
    // live only after Setnayan accepts its own papers).
    shopIds.length
      ? admin
          .from('vendor_branches')
          .select('branch_id,parent_vendor_profile_id,branch_city')
          .in('parent_vendor_profile_id', shopIds)
          .eq('review_state', 'accepted')
          .eq('branch_subscription_active', true)
          .is('cancelled_at', null)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (branchRes.error) throw new Error(`supplier landing: branches read failed: ${branchRes.error.message}`);
  const branchCity = new Map<string, string | null>();
  const branchCitiesByShop = new Map<string, string[]>();
  for (const b of (branchRes.data ?? []) as Array<{ branch_id: string; parent_vendor_profile_id: string; branch_city: string | null }>) {
    const key = cityKeyFor(b.branch_city);
    branchCity.set(b.branch_id, key);
    if (key) branchCitiesByShop.set(b.parent_vendor_profile_id, [...(branchCitiesByShop.get(b.parent_vendor_profile_id) ?? []), key]);
  }
  if (coverageRes.error) throw new Error(`supplier landing: coverages read failed: ${coverageRes.error.message}`);
  const coverageEvents = new Map<number, string[]>();
  for (const c of (coverageRes.data ?? []) as Array<{ id: number; event_types: string[] | null }>) {
    if (c.event_types && c.event_types.length) coverageEvents.set(c.id, c.event_types);
  }

  const cards: LandingCard[] = [];
  const faces: MarketplaceServiceCard[] = [];
  for (const r of live) {
    const category = String(r.category ?? '');
    const tile = tileForCategory(category, taxonomy);
    if (tile && (ADMIN_ONLY_TILES.has(tile as WeddingTile) || taxonomy.hiddenCategories[tile])) continue;

    const shop = (r.vendor_profiles ?? {}) as Record<string, unknown>;
    const shopEvents = Array.isArray(shop.event_types) ? (shop.event_types as string[]) : [];
    const eventTypes =
      (typeof r.coverage_id === 'number' ? coverageEvents.get(r.coverage_id) : undefined) ??
      (shopEvents.length ? shopEvents : ['wedding']);
    const basis = (['fixed', 'per_pax', 'per_hour'] as const).includes(r.pricing_basis as PricingBasis)
      ? (r.pricing_basis as PricingBasis)
      : 'fixed';
    const shopId = String(r.vendor_profile_id);

    cards.push({
      serviceId: String(r.vendor_service_id),
      shopId,
      tile,
      eventTypes,
      // 🔑 BRANCHES (owner 2026-09-27: "a supplier can also have a branch. so
      // they have 2 locations or more"). A card filed under a branch is offered
      // in THAT branch's city; a main-shop card is offered in the main city AND
      // every active branch city, because the supplier is present in each. A
      // card on a lapsed or cancelled branch falls back to the main shop's city.
      cityKeys: (() => {
        const branchId = typeof r.branch_id === 'string' ? r.branch_id : null;
        const own = branchId && branchCity.has(branchId) ? branchCity.get(branchId) ?? null : null;
        if (own) return [own];
        const main = cityKeyFor(shop.location_city as string | null);
        return [...new Set([...(main ? [main] : []), ...(branchCitiesByShop.get(shopId) ?? [])])];
      })(),
      pricingBasis: basis,
      pricePhp: hiding.has(shopId) ? null : priceFor(r, basis),
    });
    const { vendor_profiles: _shop, ...service } = r;
    faces.push({
      row: service as unknown as VendorServiceRow,
      vendorProfileId: shopId,
      businessName: String(shop.business_name ?? ''),
      businessSlug: (shop.business_slug as string | null) ?? null,
      locationCity: (shop.location_city as string | null) ?? null,
      businessLogoRef: (shop.logo_url as string | null) ?? null,
      // Always false here: the filter above keeps demo shops off these indexed pages.
      isDemo: false,
      // The Verified pill on the card's shop line: the BADGE rule (lapses at its deadline) — lib/verified-badge.ts.
      verified: hasVerifiedBadge({
        verification_state: (shop.verification_state as string | null) ?? null,
        next_renewal_due_at: (shop.next_renewal_due_at as string | null) ?? null,
      }),
    });
  }

  const eventLabel = new Map(vocab.map((t) => [t.key, t.label]));
  const tileServesEvent = (tile: string, event: string) => {
    const allowed = taxonomy.tileEventTypes[tile];
    return allowed == null || allowed.includes(event);
  };
  return { cards, faces, taxonomy, eventLabel, tileServesEvent };
});
