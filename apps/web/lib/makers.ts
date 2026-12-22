/**
 * 🛠 THE MAKERS — ONE REGISTRY, ONE RULE FOR WHO MAY OPEN ONE.
 *
 * Owner, 30 Nov 2026: *"allow admin account to access these makers anytime. Cake maker, Gown maker, shoe maker"* ·
 * *"setnayan Admin accounts. not supplier admin accounts. suppliers need to purchase these"* · *"and all future makers"*.
 *
 *   · Every maker is a row in `MAKERS`. A new maker is added HERE, and from that moment it is open to a Setnayan admin
 *     (Admin › Studio › Makers draws one row per entry) with no other change — `canOpenMaker` lets an admin in to any
 *     maker built in the app.
 *   · A shop opens a maker only when it holds it: bought in the Toolkit (DECISION_LOG 2026-11-28 "Suppliers buy the
 *     makers from the Toolkit"), read through `readShopMakerOpen` (`lib/makers.server.ts`), which asks this same rule.
 *     A supplier's own shop admin is NOT a Setnayan admin: it is the shop, and it buys.
 *   · A maker that is only a prototype (`built: 'prototype'`) opens for nobody in the app — there is nothing to open.
 *   · A maker in the app with `tool: null` would be built but not on sale: an admin opens it, and no shop can hold it,
 *     because there is nothing to buy (`readShopMakerOpen` answers false). The Bouquet Maker is (phase B1, 22 Dec 2026);
 *     the other five are on sale.
 *
 * 🔒 app/admin/studio/makers-open-for-admins-only.test.ts — also fails if a maker's tool gate is read anywhere except
 *    through `readShopMakerOpen`.
 */
import type { PaidStoreTool } from '@/lib/supplier-store';

export type MakerKey = 'cake' | 'gown' | 'shoe' | 'jewellery' | 'bag' | 'bouquet';

export type Maker = {
  key: MakerKey;
  /** The name Setnayan staff know it by. */
  title: string;
  /** The name suppliers see in the Toolkit, when it differs. */
  toolkitTitle?: string;
  /** In the app, or still a prototype in the specs repo only. */
  built: 'app' | 'prototype';
  /** The Toolkit tool a shop buys to open it; null while there is nothing to buy. */
  tool: PaidStoreTool | null;
};

export const MAKERS: readonly Maker[] = [
  { key: 'cake', title: 'Cake Maker', built: 'app', tool: 'cake_tool' },
  { key: 'gown', title: 'Gown Maker', toolkitTitle: 'Attire Maker', built: 'app', tool: 'attire_tool' },
  // 👟 Owner, 20 Dec 2026: "gown, cake, shoemaker, ring maker, bag maker" — the designer is in the app. Owner, 21 Dec
  // 2026: "make ring maker and other makers live" — ON SALE (specs SHOE_MAKER_PLAN_2026-12-12 §8): its two price rows
  // are switched on by migration 20271388628040, with the free week every maker has.
  { key: 'shoe', title: 'Shoe Maker', built: 'app', tool: 'shoe_tool' },
  // 💍 Owner, 21 Dec 2026: "make ring maker and other makers live" (specs RING_MAKER_PLAN_2026-12-12, R2 → R5). On sale
  // in the Toolkit as the Jewellery Maker (`jewelry_tool`, its two stored price rows switched on by migration at R5).
  { key: 'jewellery', title: 'Ring Maker', toolkitTitle: 'Jewellery Maker', built: 'app', tool: 'jewelry_tool' },
  // 👜 Owner, 21 Dec 2026: "make ring maker and other makers live" — the Bag Maker is built (specs
  // BAG_MAKER_PLAN_2026-12-12 B2–B4) and sold in the Toolkit as `bag_tool`, for `bridal_bags_clutches` shops
  // (`BAG_KINDS`, lib/bag-maker.ts).
  { key: 'bag', title: 'Bag Maker', built: 'app', tool: 'bag_tool' },
  // 💐 Owner, 22 Dec 2026: "keep building the next versions of the makers" — the Bouquet Maker's approved prototype (P5)
  // is in the app, phase B1 of specs BOUQUET_MAKER_PLAN_2026-12-22: ADMIN ONLY, NOT ON SALE. `tool: null` — there is no
  // Toolkit tool, no price row and no migration, so no shop can hold it (`readShopMakerOpen` answers false); a Setnayan
  // admin opens it on a sample florist. Its services stay in `PLANNED_MAKER_SERVICES.bouquet` until it is sold (B3).
  { key: 'bouquet', title: 'Bouquet Maker', built: 'app', tool: null },
];

/**
 * 🧵 THE SERVICES EACH MAKER NOT YET BUILT IS FOR — owner 2026-12-01, specs DECISION_LOG "WHICH SUPPLIER SERVICES EACH
 * MAKER IS FOR" (taxonomy service keys). RECORDED, NOT WIRED: nothing reads this until a maker is built, and that build
 * turns its list into the maker's own gate (as `CAKE_KINDS` in lib/cake-maker.ts and `GOWN_KINDS` in lib/gown-maker.ts
 * are for the two live makers; those are the one source for Cake and Gown, so they are not copied here).
 *   · Stylist has no row in `MAKERS` on purpose: Admin › Studio › Makers draws one row per
 *     entry, so a row would show a maker that does not exist yet. Each gets its row when it is built. Jewellery got
 *     its row 21 Dec 2026 (the Ring Maker), and so did Bag (the Bag Maker); the Ring's list is `JEWELLERY_KINDS` in lib/ring-maker.ts, pinned equal to this.
 *     Bouquet got its row 22 Dec 2026 (B1, admin only, `tool: null`); its list below is still only recorded — nothing
 *     sells it to these services until its sale phase (specs BOUQUET_MAKER_PLAN_2026-12-22, B3).
 *   · Jewellery: the headpiece and tiara were offered as "maybe"; the owner added them the same day ("include headpiece
 *     and tiara too"). Veil, garter and corsage are out.
 *   · Bag: `bridal_bags_clutches` is the new service the same ruling adds (`loot_bags` are giveaways, not bags). The Bag
 *     Maker is built now; `BAG_KINDS` (lib/bag-maker.ts) is its gate.
 */
export type PlannedMakerKey = 'shoe' | 'bag' | 'stylist' | 'bouquet' | 'jewellery';
export const PLANNED_MAKER_SERVICES: Readonly<Record<PlannedMakerKey, readonly string[]>> = {
  shoe: ['custom_made_shoes'],
  bag: ['bridal_bags_clutches'],
  stylist: [
    'stylist_decorator',
    'proposal_setup',
    'balloon_decor',
    'capiz_native_decor',
    'hacienda_heritage_decor',
    'mandap_decor',
    'maranao_okir_decor',
    'double_happiness_decor',
    'chuppah_rental',
    'tea_set_styling',
  ],
  bouquet: ['bridal_bouquet_specialty', 'florals', 'garden_wedding_florist', 'beach_wedding_florist'],
  jewellery: ['engagement_ring', 'wedding_ring', 'bridal_jewellery', 'bridal_headpiece', 'flower_girl_tiara'],
};

export function makerOf(key: MakerKey): Maker {
  const m = MAKERS.find((x) => x.key === key);
  if (!m) throw new Error(`Unknown maker: ${key}`);
  return m;
}

/** Who is asking: a Setnayan staff admin (`requireAdmin` / `public.is_admin`), and whether the shop holds the maker. */
export type MakerViewer = { setnayanAdmin: boolean; shopHolds?: boolean };

/** THE rule. A Setnayan admin opens every maker built in the app, always; anyone else only when the shop holds it. */
export function canOpenMaker(viewer: MakerViewer, maker: Maker): boolean {
  if (maker.built !== 'app') return false;
  if (viewer.setnayanAdmin) return true;
  return viewer.shopHolds === true;
}
