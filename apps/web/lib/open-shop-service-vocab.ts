/**
 * PURE half of the /open-shop service picker — no I/O, no `server-only`, so a
 * unit or db test can import it directly. The fetching half lives in
 * `lib/open-shop-service-tree.ts` and composes this.
 *
 * Split for the same reason `booking-fee-gate.ts` is split out of
 * `booking-fee-charge.ts`: the safety-critical predicate has to be testable
 * without a Next.js server runtime. The first attempt put `isFirstPartyService`
 * behind `import 'server-only'` and the db test could not load it at all —
 * a guard you cannot run is not a guard.
 */

export type PickerLeaf = {
  canonicalService: string;
  label: string;
  /** The branch this leaf hangs off — needed to resolve its coarse category. */
  tileId: string;
  /** Allowed event types (vocab keys); null = universal. */
  allowedEventTypes: string[] | null;
};
export type PickerBranch = { tileId: string; label: string; leaves: PickerLeaf[] };
export type PickerParent = { folderId: string; label: string; branches: PickerBranch[] };

/**
 * 🔴 First-party Setnayan service keys — the picker must never offer one.
 *
 * NINE OF THEM ARE ORDINARY MARKETPLACE-VISIBLE LEAVES IN THE ADMIN TAXONOMY,
 * sitting beside the real trades (verified in production 2026-08-09):
 * `setnayan_papic`, `setnayan_ai_edited_highlight` and
 * `setnayan_save_the_date_mp4` under Documentary › Photo & Video, next to
 * `photography`; `setnayan_panood` under Livestream; `setnayan_patiktok` under
 * Booths › Photo Booth; `setnayan_concierge` under Planning › Coordinator; and
 * `setnayan_pakanta` / `setnayan_pailaw` / `setnayan_custom_monogram` under
 * Design › Digital Services.
 *
 * `vendor_market_stats` computes `is_setnayan_service` by array-membership of
 * `vendor_profiles.services` against exactly those keys, and `/explore` excludes
 * every row where it is true. A vendor who picked one would finish onboarding,
 * get verified, and **never appear in the marketplace** — no error, no log.
 *
 * A PREFIX RULE, NOT A COPIED LIST: a tenth SKU named `setnayan_*` is covered
 * the day it is seeded. `tests/db/open-shop-service-tree.db.test.ts` asserts the
 * convention still holds against the live view, so a first-party key that breaks
 * it fails CI rather than shipping a vendor into invisibility.
 */
export function isFirstPartyService(canonicalService: string): boolean {
  return canonicalService.startsWith('setnayan_');
}

/** The coverage tree as `getCoverageTaxonomy` builds it (structurally — no import, so this file stays I/O-free). */
type TreeIn = readonly {
  folderId: string;
  label: string;
  branches: readonly { tileId: string; label: string; leaves: readonly { canonicalService: string; label: string; allowedEventTypes: string[] | null }[] }[];
}[];

/**
 * The tree the vendor drills: the coverage tree minus the first-party SKUs, with branches and parents that end up
 * empty pruned again — an empty branch is a dead tap. Pure, so the db test runs the same pruning on the replayed
 * taxonomy (`getOpenShopServiceTree` is this over the live read).
 */
export function pickerTreeFrom(tree: TreeIn): PickerParent[] {
  const out: PickerParent[] = [];
  for (const parent of tree) {
    const branches: PickerBranch[] = [];
    for (const branch of parent.branches) {
      const leaves: PickerLeaf[] = branch.leaves
        .filter((l) => !isFirstPartyService(l.canonicalService))
        .map((l) => ({
          canonicalService: l.canonicalService,
          label: l.label,
          tileId: branch.tileId,
          allowedEventTypes: l.allowedEventTypes,
        }));
      if (leaves.length === 0) continue;
      branches.push({ tileId: branch.tileId, label: branch.label, leaves });
    }
    if (branches.length === 0) continue;
    out.push({ folderId: parent.folderId, label: parent.label, branches });
  }
  return out;
}

/**
 * 🍩 THE SERVICE A CLAIM FILES WHEN THE SUPPLIER PICKS NO "WHICH ONE?" (18 Dec walk, #9046 row B7).
 *
 * A shop that joins from a couple's link got a coverage — the row its scanner, its stub and its Explore listing hang
 * off — only for a service whose optional "Which one?" it answered. Skipped, Shop › Scanner said "Add a service first"
 * and the supplier the couple approved could not scan on the day. So the couple's own record files one: the record
 * service's tile (`event_vendors.category_key`, e.g. Food Carts) and coarse category (`event_vendors.category`, e.g.
 * catering), read in this order, each looked up in the SAME picker tree (never a first-party SKU, never a retired or
 * hidden leaf):
 *   1 · the tile is itself a leaf of that tile (Photo Booth → `photo_booth`, Catering → `catering`);
 *   2 · the tile has exactly ONE leaf (Live Cooking Stations → `live_cooking_station`);
 *   3 · the tile has its generic leaf, `<tile>_generic` (Food Carts → `food_cart_generic`);
 *   4 · the coarse category is itself a leaf anywhere in the tree (catering, mobile_bar, choir …).
 * None → null: nothing is filed and Shop › Scanner keeps its door to Your services. Never a guess among many leaves.
 */
export function recordServiceLeaf(tree: readonly PickerParent[], service: { category: string; tileId: string | null }): string | null {
  const tile = service.tileId ? tree.flatMap((p) => p.branches).find((b) => b.tileId === service.tileId) : undefined;
  if (tile) {
    const own = (key: string) => tile.leaves.find((l) => l.canonicalService === key)?.canonicalService ?? null;
    const byTile = own(tile.tileId);
    if (byTile) return byTile;
    if (tile.leaves.length === 1) return tile.leaves[0]!.canonicalService;
    const generic = own(`${tile.tileId}_generic`);
    if (generic) return generic;
  }
  if (service.category) {
    for (const p of tree) for (const b of p.branches) for (const l of b.leaves) if (l.canonicalService === service.category) return l.canonicalService;
  }
  return null;
}
