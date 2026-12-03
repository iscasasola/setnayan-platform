/**
 * lib/find-categories.server.ts — the read behind Find's Still need chips, folder sheet and word search
 * (drawing `prototypes/suppliers_simplest_2026-12-02/` S1 · S13 · S14 · S15; rules in `lib/find-categories.ts`).
 *
 * Nothing new is asked of the database. The page hands in the folders it already built (`buildShortlistFolders`,
 * the bench's own scope: event type, faith, hidden), and this adds the three soft facts the shipped Find list reads:
 *   · booked     — a supplier on the event whose status is locked (the page's own rows; their read failing turns the
 *                  whole page into "Couldn't read", so by the time Find draws, what is booked was measured);
 *   · counts     — verified suppliers per category, the ONE count `readFindList` shows (`fetchVendorCountsByService`
 *                  rolled up by `rollUpCountsToTile`); a failed count → no numbers, never 0;
 *   · words      — the services under each category and the admin's REVIEWED search words
 *                  (`canonical_service_aliases`, resolved through merges to a live trade). A failed alias read is
 *                  "no extra words", the state before search words existed.
 */
import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ShortlistFolder } from '@/lib/shortlist-taxonomy';
import type { TaxonomySnapshot } from '@/lib/taxonomy-db';
import { buildFindList } from '@/lib/supplier-find';
import { servicesByTileFrom } from '@/lib/supplier-find-read';
import { fetchVendorCountsByService, getCanonicalBuckets, rollUpCountsToTile } from '@/lib/vendor-counts';
import { getReviewedTradeAliasRows } from '@/lib/service-trade-aliases-db';
import { getServiceMergeForwards } from '@/lib/service-merge-forward-db';
import { reviewedAliasesByLiveTrade } from '@/lib/service-trade-aliases';
import { findCategoryModelOf, fitsLineOf, type FindCategoryModel } from '@/lib/find-categories';

/** tile → the services under it plus every reviewed search word of those services. */
export function wordsByTileFrom(
  map: TaxonomySnapshot['map'],
  aliasesByService: ReadonlyMap<string, readonly string[]>,
): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const [tile, services] of servicesByTileFrom(map)) out.set(tile, [...services]);
  for (const [service, aliases] of aliasesByService) {
    const tile = map[service]?.tile;
    if (!tile) continue;
    const arr = out.get(tile) ?? [];
    for (const a of aliases) if (!arr.includes(a)) arr.push(a);
    out.set(tile, arr);
  }
  return out;
}

export async function readFindCategories(args: {
  admin: SupabaseClient;
  folders: ReadonlyArray<Pick<ShortlistFolder, 'tiles'>>;
  eventType: string | null;
  ceremonyType: string | null;
  /** The type's own word for itself ("wedding", "celebration") — the fits line for a non-wedding. */
  typeWord: string | null;
  solemn: boolean;
  /** The type's usual categories, in order (`starterTilesFor`). */
  usual: readonly string[];
  taxonomy: TaxonomySnapshot;
}): Promise<FindCategoryModel> {
  const booked = new Set<string>();
  for (const f of args.folders) {
    for (const t of f.tiles as ReadonlyArray<{ tile: string; vendors: ReadonlyArray<{ status: string }> }>) {
      if (t.vendors.some((v) => v.status === 'locked')) booked.add(t.tile);
    }
  }
  const [counts, aliasRows, forwards] = await Promise.all([
    Promise.all([fetchVendorCountsByService(args.admin), getCanonicalBuckets()])
      .then(([perCanonical, buckets]) => new Map([...rollUpCountsToTile(perCanonical, buckets)].map(([t, c]) => [t as string, c.total])))
      .catch((err) => {
        console.error('[find-categories] counts read failed', err);
        return null;
      }),
    getReviewedTradeAliasRows(),
    getServiceMergeForwards(),
  ]);
  const aliasesByService = reviewedAliasesByLiveTrade(aliasRows, forwards, new Set(Object.keys(args.taxonomy.map)));
  const list = buildFindList({ folders: args.folders, eventType: args.eventType, solemn: args.solemn, booked, counts });
  return findCategoryModelOf({
    list,
    usual: args.usual,
    wordsByTile: wordsByTileFrom(args.taxonomy.map, aliasesByService),
    bookedMeasured: true,
    fits: fitsLineOf({ eventType: args.eventType, ceremonyType: args.ceremonyType, typeLabel: args.typeWord }),
  });
}
