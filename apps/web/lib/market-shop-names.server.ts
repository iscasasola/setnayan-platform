import 'server-only';

/**
 * market-shop-names.server.ts — THE ONE WAY A MARKETPLACE SHOP IS NAMED IN A COUPLE'S SEARCH.
 *
 * Lifted out of the bench's whole-market search (`vendors/_actions/bench-marketplace-search.ts`) unchanged, so that
 * Suppliers › Find's card grid (`lib/find-grid.server.ts`, owner 3 Dec 2026) names a shop exactly as that search does:
 * every shop's real name and logo show (owner ruling 2026-11-16 (15)); a stand-in only for a shop with no business name
 * (`isShopNameWithheld`); a verified shop's name is never gated (keyed on `verification_state`, not tier).
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { resolveVendorDisplayName, isShopNameWithheld } from '@/lib/vendors';
import { isTrueNameTier } from '@/lib/vendor-tier-caps';

/** The `vendor_market_stats` columns a named shop needs. */
export const MARKET_SHOP_FIELDS =
  'vendor_profile_id, business_name, business_slug, logo_url, location_city, avg_rating_overall, review_count, services';

export type MarketStatsRow = {
  vendor_profile_id: string;
  business_name: string | null;
  business_slug: string | null;
  logo_url: string | null;
  location_city: string | null;
  avg_rating_overall: number | string | null;
  review_count: number | null;
  services: string[] | null;
};

export type BenchMarketResult = {
  vendorProfileId: string;
  name: string;
  /** TRUE when `name` is still the hybrid-anonymity placeholder (logo also hidden). */
  nameAnonymized: boolean;
  city: string | null;
  logoUrl: string | null;
  rating: number | null;
  reviewCount: number | null;
  slug: string | null;
  /** The shop's canonical services (`vendor_market_stats.services`) — which category row its cards are under. */
  tiles: string[];
  /** Setnayan verified the shop (`vendor_profiles.verification_state`). */
  verified: boolean;
};

type ProfRow = {
  vendor_profile_id: string;
  screen_name: string | null;
  name_revealed_at: string | null;
  tier_state: string | null;
  verification_state: string | null;
};

/** Name every shop in `stats`, in the order given. One `vendor_profiles` read. */
export async function namedMarketShops(admin: SupabaseClient, stats: readonly MarketStatsRow[]): Promise<BenchMarketResult[]> {
  if (stats.length === 0) return [];
  const ids = stats.map((r) => r.vendor_profile_id);
  const { data: profRows } = await admin
    .from('vendor_profiles')
    .select('vendor_profile_id, screen_name, name_revealed_at, tier_state, verification_state')
    .in('vendor_profile_id', ids);
  const profById = new Map<string, ProfRow>();
  for (const p of (profRows as ProfRow[] | null) ?? []) profById.set(p.vendor_profile_id, p);

  return stats.map((r) => {
    const prof = profById.get(r.vendor_profile_id);
    const isPaidTier = isTrueNameTier(prof?.tier_state ?? null);
    // Open-it-up lock: a VERIFIED vendor's name is never gated. Keyed on
    // verification_state (not tier) so an UNVERIFIED vendor surfaced here (this
    // discovery read is NOT verification-gated at the query layer) stays a
    // placeholder — the de-gate can't leak an unverified real business name.
    const isVerified = prof?.verification_state === 'verified';
    const name = resolveVendorDisplayName({
      business_name: r.business_name,
      screen_name: prof?.screen_name ?? null,
      name_revealed_at: prof?.name_revealed_at ?? null,
      services: r.services,
      isPaidTier,
      is_verified: isVerified,
      primary_canonical_service: r.services?.[0] ?? null,
      location_city: r.location_city,
    });
    const rating = r.avg_rating_overall != null ? Number(r.avg_rating_overall) : null;
    return {
      vendorProfileId: r.vendor_profile_id,
      name,
      // Ruling 2026-11-16 (15): withheld only when no real name is on file — an unverified shop is named.
      nameAnonymized: isShopNameWithheld({ business_name: r.business_name }),
      city: r.location_city ?? null,
      // 🏷 Every shop's logo shows with its real name (owner ruling 2026-11-16 (15)).
      logoUrl: r.logo_url ?? null,
      rating: rating != null && rating > 0 ? rating : null,
      reviewCount: r.review_count ?? null,
      slug: r.business_slug ?? null,
      tiles: r.services ?? [],
      verified: isVerified,
    };
  });
}
