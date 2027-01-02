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
 *                          a refused read SAYS so (`unread`), never a silent "everyone" or "no one";
 *   · saved first        — `savedGoesFirst` (owner 20 Nov): a shop already on My list leads only when the venue is
 *                          known inside its reach (`reachAdmits`, the category search's own rule) and the date was
 *                          checked free. Unknown is not true: such a shop keeps its normal place.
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
import { haversineKm } from '@/lib/geo';
import { effectiveOuterRadiusKm, isVerifiedForReach, reachAdmits } from '@/lib/vendor-service-radius';
import { savedFirst, savedGoesFirst } from '@/lib/saved-first';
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
  /** Marketplace shops already on My list — their cards say "In your list", and they may go first. */
  inList: ReadonlySet<string>;
  /** Where the event is held (the reception, else the region) — null when no place is known. */
  venue: { latitude: number; longitude: number } | null;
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
    // Nobody is listed, for any date: only when the whole answer was read and no name narrowed it.
    const noneListed = all.length === 0 && (rows ?? []).length <= FIND_GRID_SHOPS && !args.query.trim();
    const inScope = all.slice(0, FIND_GRID_SHOPS);
    const trustRead = await fetchTrustSearchSteps(
      admin,
      inScope.map((r) => r.vendor_profile_id),
    );
    const steps = trustRead === TRUSTED_BY_UNREADABLE ? null : trustRead;
    const ordered = [...inScope].sort((a, b) => compareTrust(steps, a.vendor_profile_id, b.vendor_profile_id));
    const [shops, cards, noes] = await Promise.all([
      namedMarketShops(admin, ordered),
      fetchMarketCategoryCards(
        admin,
        ordered.map((r) => r.vendor_profile_id),
        services,
        new Date(),
      ),
      admin.from('chat_threads').select('thread_id, vendor_profile_id').eq('event_id', args.eventId).eq('kind', 'supplier').eq('inquiry_status', 'declined'),
    ]);
    // Unread, the card only offers Add as before: the chat itself still says that the supplier declined.
    if (noes.error) logQueryError('readFindGrid: who said no', noes.error, { event_id: args.eventId }, 'graceful_degrade');
    const saidNo = new Map(((noes.data ?? []) as Array<{ thread_id: string; vendor_profile_id: string | null }>).flatMap((t) => (t.vendor_profile_id ? [[t.vendor_profile_id, t.thread_id] as const] : [])));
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
    const items = findGridItems({ shops, cards: kept.cards, tileOfService, inList: args.inList, saidNo });
    const inReach = await readSavedReach(
      admin,
      args.venue,
      [...new Set(items.filter((i) => i.inList).map((i) => i.profileId))],
    );
    // Every card left was checked free on the date only when the calendar read answered for a real date.
    const freeOnDate = kept.availability === 'checked' ? true : null;
    return {
      items: savedFirst(items, (i) => savedGoesFirst({ saved: i.inList, inReach: inReach.get(i.profileId) ?? null, freeOnDate })),
      availability: args.days === null ? 'unread' : kept.availability,
      days: [...days],
      more,
      noneListed,
    };
  } catch (err) {
    console.error('[find-grid] read threw', err);
    return null;
  }
}

/**
 * Is the venue inside each saved shop's reach? The category search's own rule: straight-line distance from the shop's
 * pin (`hq_latitude/longitude`) against its effective outer ring (`effectiveOuterRadiusKm` + `reachAdmits`). A shop
 * with no pin, no venue, or a failed read is UNKNOWN (absent from the map), never "in reach".
 */
async function readSavedReach(
  admin: SupabaseClient,
  venue: { latitude: number; longitude: number } | null,
  profileIds: readonly string[],
): Promise<Map<string, boolean>> {
  const out = new Map<string, boolean>();
  if (!venue || profileIds.length === 0) return out;
  const [pins, profs] = await Promise.all([
    admin.from('vendor_market_stats').select('vendor_profile_id, hq_latitude, hq_longitude').in('vendor_profile_id', profileIds),
    admin.from('vendor_profiles').select('vendor_profile_id, verification_state, outer_radius_km').in('vendor_profile_id', profileIds),
  ]);
  if (pins.error || profs.error) {
    logQueryError('readFindGrid: saved reach', pins.error ?? profs.error, { count: profileIds.length });
    return out;
  }
  const profById = new Map(
    ((profs.data ?? []) as { vendor_profile_id: string; verification_state: string | null; outer_radius_km: number | null }[]).map((p) => [
      p.vendor_profile_id,
      p,
    ]),
  );
  for (const r of (pins.data ?? []) as { vendor_profile_id: string; hq_latitude: number | null; hq_longitude: number | null }[]) {
    if (r.hq_latitude == null || r.hq_longitude == null) continue;
    const prof = profById.get(r.vendor_profile_id);
    if (!prof) continue;
    const km = Math.round(haversineKm(venue.latitude, venue.longitude, r.hq_latitude, r.hq_longitude) * 10) / 10;
    out.set(r.vendor_profile_id, reachAdmits(km, effectiveOuterRadiusKm(prof.outer_radius_km, isVerifiedForReach(prof.verification_state))));
  }
  return out;
}
