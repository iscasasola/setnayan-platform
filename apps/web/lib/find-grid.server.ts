import 'server-only';

/**
 * readFindGrid — SUPPLIERS › FIND: every service card that can serve the date and place, across every category the
 * event lists (owner 3 Dec 2026, "Approve it"; drawing `prototypes/suppliers_simplest_2026-12-02/` S1 · S2 · S3).
 *
 *   "find is just searching all the suppliers unless they pick a specific category?" — the owner, 3 Dec.
 *
 * NOTHING HERE IS NEW MACHINERY. It is the per-category Find read (`vendors/_actions/inline-more-row.ts`) asked once
 * over the whole scope instead of once per category, with the SAME pieces:
 *   · who may be listed  — the ONE findable rule (`FINDABLE_SHOP_GATE`) and the event's own demo scope
 *                          (`demoScopeFor` + `eventSearchScopeOf`), exactly as the bench's whole-market search;
 *   · how a shop is named — `namedMarketShops` (the bench search's own naming, lifted into one reader);
 *   · the order          — trust first (`compareTrust`, owner 21 Nov "TRUSTED SHOPS RANK HIGHER IN SEARCH"), then
 *                          the shipped review order;
 *   · the cards          — `fetchMarketCategoryCards` (every active, unlinked card under the services in scope);
 *   · the date           — `readCardRefusals` + `keepFreeCards`: a card not free on the event's date is never shown;
 *                          a refused read SAYS so (`unread`), never a silent "everyone" or "no one".
 * Which categories are in scope is the bench's own (`readFindList` — event type, faith, hidden), handed in.
 *
 * `null` = the shops or the cards could not be read: Find says "Couldn't read suppliers", never an empty grid.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { FINDABLE_SHOP_GATE } from '@/lib/findable-shop';
import { demoScopeFor } from '@/lib/demo-scope';
import { readDemoVendorIds } from '@/lib/demo-vendors';
import { eventScopeUnreadable, eventSearchScopeOf, shopInEventScope } from '@/lib/demo-vendor-exclusion';
import { fetchTrustSearchSteps, TRUSTED_BY_UNREADABLE } from '@/lib/vendor-trusted-by';
import { compareTrust } from '@/lib/trust-rank';
import { fetchMarketCategoryCards } from '@/lib/bench-service-cards';
import { readCardRefusals } from '@/lib/bench-bookable-days.server';
import { getCanonicalBuckets, servicesInTile } from '@/lib/vendor-counts';
import { keepFreeCards } from '@/lib/find-service-cards';
import { logQueryError } from '@/lib/supabase/error-detect';
import { MARKET_SHOP_FIELDS, namedMarketShops, type MarketStatsRow } from '@/lib/market-shop-names.server';
import { findGridItems, findQueryTokens, FIND_GRID_SHOPS, type FindGridRead, type FindScopeTile } from '@/lib/find-grid';

export async function readFindGrid(args: {
  admin: SupabaseClient;
  eventId: string;
  /** The categories this event lists (`readFindList`'s scope), in the list's order. */
  scope: readonly FindScopeTile[];
  /** `?c=` — one category, or null for every category in scope. */
  tile: string | null;
  /** `?q=` — a name, a city or a word. */
  query: string;
  /** The event's dates (`resolveProbeWindow` dayKeys); null = they could not be read. */
  days: readonly string[] | null;
  /** Marketplace shops already on My list — their cards say "In your list". */
  inList: ReadonlySet<string>;
}): Promise<FindGridRead | null> {
  const { admin } = args;
  const scope = args.tile ? args.scope.filter((t) => t.tile === args.tile) : args.scope;
  const buckets = await getCanonicalBuckets();
  // service → the category it is listed under on THIS page (the first in scope wins, so a card is drawn once).
  const tileOfService = new Map<string, FindScopeTile>();
  for (const t of scope) {
    for (const s of [...servicesInTile(buckets, t.tile), t.tile]) if (!tileOfService.has(s)) tileOfService.set(s, t);
  }
  const services = [...tileOfService.keys()];
  if (services.length === 0) return { items: [], availability: 'checked', days: [...(args.days ?? [])], more: false };

  try {
    let q = admin
      .from('vendor_market_stats')
      .select(MARKET_SHOP_FIELDS)
      // 🔎 The ONE findable rule (lib/findable-shop.ts).
      .match(FINDABLE_SHOP_GATE)
      .not('business_name', 'is', null)
      .neq('business_name', '')
      .overlaps('services', services)
      .order('review_count', { ascending: false, nullsFirst: false })
      .limit(FIND_GRID_SHOPS + 1);
    // Each word must match the name, the tagline or the city (AND across words, OR within) — the bench search's rule.
    for (const token of findQueryTokens(args.query)) {
      q = q.or(`business_name.ilike.%${token}%,tagline.ilike.%${token}%,location_city.ilike.%${token}%`);
    }
    const [{ data: rows, error }, demoScope, demoIds] = await Promise.all([q, demoScopeFor(admin, args.eventId), readDemoVendorIds(admin)]);
    if (error) {
      logQueryError('readFindGrid: vendor_market_stats', error, { event_id: args.eventId });
      return null;
    }
    const eventScope = eventSearchScopeOf(demoScope, demoIds);
    if (eventScopeUnreadable(eventScope)) return null;
    const all = ((rows as MarketStatsRow[] | null) ?? []).filter((r) => shopInEventScope(eventScope, r.vendor_profile_id));
    const more = all.length > FIND_GRID_SHOPS;
    const inScope = all.slice(0, FIND_GRID_SHOPS);
    const trustRead = await fetchTrustSearchSteps(
      admin,
      inScope.map((r) => r.vendor_profile_id),
    );
    const steps = trustRead === TRUSTED_BY_UNREADABLE ? null : trustRead;
    const ordered = [...inScope].sort((a, b) => compareTrust(steps, a.vendor_profile_id, b.vendor_profile_id));
    const [shops, cards] = await Promise.all([
      namedMarketShops(admin, ordered),
      fetchMarketCategoryCards(
        admin,
        ordered.map((r) => r.vendor_profile_id),
        services,
        new Date(),
      ),
    ]);
    if (cards === null) return null;
    const days = args.days ?? [];
    const refused =
      args.days === null
        ? null
        : await readCardRefusals({
            admin,
            serviceIds: cards.map((c) => c.serviceId).filter((id): id is string => Boolean(id)),
            days,
          });
    const kept = keepFreeCards(cards, refused, args.days === null ? ['?'] : days);
    return {
      items: findGridItems({ shops, cards: kept.cards, tileOfService, inList: args.inList }),
      availability: args.days === null ? 'unread' : kept.availability,
      days: [...days],
      more,
    };
  } catch (err) {
    console.error('[find-grid] read threw', err);
    return null;
  }
}
