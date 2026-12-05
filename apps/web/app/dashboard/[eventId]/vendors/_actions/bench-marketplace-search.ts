'use server';

/**
 * searchMarketplaceForBench — a lean, whole-marketplace text search for the
 * Shortlist bench's inline results (2026-07-10). A couple typing in the bench
 * search sees, below their filtered shortlist, the top matching vendors from the
 * WHOLE marketplace — so they can discover a vendor they haven't shortlisted
 * without leaving the flow (the "See all in the marketplace" row still deep-links
 * to /explore for the full ranked experience).
 *
 * Correctness — reuses the SAME primitives the category-search overlay uses so
 * behaviour can't drift:
 *   • Findable scope (2026-11-07, DECISION_LOG "AN UNVERIFIED SHOP IS FINDABLE
 *     UNTIL ITS FIRST INQUIRY"): the ONE findable rule (`lib/findable-shop.ts`).
 *     This read USED to lean on the couple's RLS client, whose policy is
 *     verified-only — so it could never show a not-yet-decided shop the ruling
 *     says a couple must find. It now reads on the service-role client WITH the
 *     gate, after the signed-in check below; the policy is not widened.
 *   • Demo scope (owner 2026-11-06): the EVENT's own — a real event never lists a demo shop (for anybody,
 *     the demo cookie included); a demo event (`events.is_sample`) lists ONLY demo shops. `demoScopeFor` +
 *     `eventSearchScopeFor`, exactly as the category search (one rule, `lib/demo-vendor-exclusion.ts`).
 *   • Names: `resolveVendorDisplayName` — every shop's real name and logo show (owner ruling 2026-11-16 (15));
 *     a stand-in only for a shop with no business name (`isShopNameWithheld`).
 */

import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { fetchTrustSearchSteps, TRUSTED_BY_UNREADABLE } from '@/lib/vendor-trusted-by';
import { compareTrust } from '@/lib/trust-rank';
import { demoScopeFor } from '@/lib/demo-scope';
import { eventSearchScopeOf, eventScopeUnreadable, shopInEventScope } from '@/lib/demo-vendor-exclusion';
import { readDemoVendorIds } from '@/lib/demo-vendors';
import { FINDABLE_SHOP_GATE } from '@/lib/findable-shop';
import { namedMarketShops, MARKET_SHOP_FIELDS, type BenchMarketResult, type MarketStatsRow } from '@/lib/market-shop-names.server';

export type { BenchMarketResult };

/** 🔌 `unreadable` — the shops could not be read; the page says so instead of drawing no shops. */
export type BenchMarketSearch = { results: BenchMarketResult[]; unreadable: boolean };

const MAX_RESULTS = 8;

export async function searchMarketplaceForBench(eventId: string, rawQuery: string): Promise<BenchMarketSearch> {
  const tokens = (rawQuery ?? '')
    .toLowerCase()
    .split(/\s+/)
    .map((t) => t.replace(/[^a-z0-9]/g, ''))
    .filter((t) => t.length >= 2)
    .slice(0, 4);
  if (tokens.length === 0) return { results: [], unreadable: false };

  // Couple-only: signed in first, then the findable market read.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { results: [], unreadable: false };
  const admin = createAdminClient();

  let q = admin
    .from('vendor_market_stats')
    .select(MARKET_SHOP_FIELDS)
    // 🔎 The ONE findable rule (lib/findable-shop.ts).
    .match(FINDABLE_SHOP_GATE)
    .order('review_count', { ascending: false, nullsFirst: false })
    .limit(24);
  // Each token must match name/tagline/city somewhere (AND across tokens, OR within).
  for (const token of tokens) {
    q = q.or(`business_name.ilike.%${token}%,tagline.ilike.%${token}%,location_city.ilike.%${token}%`);
  }
  const { data: rows, error } = await q;
  // 🔌 A refused read is not "no shop by that name" (reads-are-honest, 2026-11-02 audit #22).
  if (error) return { results: [], unreadable: true };

  // 🧪 The event's own demo scope (`lib/demo-scope.ts`). A refused demo-id read is "could not look", never a list
  // that might hand a real couple a demo shop.
  const [demoScope, demoIds] = await Promise.all([demoScopeFor(admin, eventId), readDemoVendorIds(admin)]);
  const scope = eventSearchScopeOf(demoScope, demoIds);
  if (eventScopeUnreadable(scope)) return { results: [], unreadable: true };
  const inScope = ((rows as MarketStatsRow[] | null) ?? []).filter((r) => shopInEventScope(scope, r.vendor_profile_id));
  // 🤝 TRUST (owner 21 Nov 2026, "TRUSTED SHOPS RANK HIGHER IN SEARCH"): every row here already matched the typed words
  // (the fit), so trust is the first key after it, then the shipped review order (Array#sort is stable). The ONE reader
  // (lib/vendor-trusted-by.ts); a refused read leaves the review order exactly as it was.
  const trustRead = await fetchTrustSearchSteps(
    admin,
    inScope.map((r) => r.vendor_profile_id),
  );
  const trustSteps = trustRead === TRUSTED_BY_UNREADABLE ? null : trustRead;
  const stats = [...inScope]
    .sort((a, b) => compareTrust(trustSteps, a.vendor_profile_id, b.vendor_profile_id))
    .slice(0, MAX_RESULTS);
  if (stats.length === 0) return { results: [], unreadable: false };

  const results = await namedMarketShops(admin, stats);
  return { results, unreadable: false };
}
