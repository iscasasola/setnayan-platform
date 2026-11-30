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
 *
 * 🔒 app/admin/studio/makers-open-for-admins-only.test.ts — also fails if a maker's tool gate is read anywhere except
 *    through `readShopMakerOpen`.
 */
import type { PaidStoreTool } from '@/lib/supplier-store';

export type MakerKey = 'cake' | 'gown' | 'shoe';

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
  // 👟 Owner: "a plan, prototype only, not to build yet" (specs prototypes/shoe_maker_2026-11-28/).
  { key: 'shoe', title: 'Shoe Maker', built: 'prototype', tool: null },
];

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
