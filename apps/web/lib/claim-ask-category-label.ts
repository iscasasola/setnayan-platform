import { homeTileForRow } from '@/lib/shortlist-taxonomy';
import { VENDOR_CATEGORY_LABEL, type VendorCategory } from '@/lib/vendors';

/**
 * 🏷 The service the couple PICKED, not the enum it is stored under (dec18 walk, 13 Dec 2026): a Food Carts record is
 * stored as `misc` with `category_key = 'food_cart'`, and the card read "Miscellaneous · Approve to give them what a
 * booked miscellaneous sees". The tile wins only where `homeTileForRow` agrees it is this row's tile; a row with no
 * `category_key` reads exactly as before.
 */
export function claimAskCategoryLabel(
  category: VendorCategory | null,
  categoryKey: string | null,
  tileLabel: Readonly<Record<string, string>>,
): string {
  return (category && pickedTileLabel(category, categoryKey, tileLabel)) || (category && VENDOR_CATEGORY_LABEL[category]) || 'Supplier';
}

/**
 * The label of the tile the couple picked for a row, or null when the row carries no `category_key` or one that is not
 * its own tile (`homeTileForRow` decides). Shared by the approve card and the claim door's record (dec18 walk). The
 * labels are the ONE taxonomy's (`(await getTaxonomy()).tileLabel`, Admin › Categories), handed in by the server reader.
 */
export function pickedTileLabel(
  category: string,
  categoryKey: string | null | undefined,
  tileLabel: Readonly<Record<string, string>>,
): string | null {
  const key = (categoryKey ?? '').trim();
  if (!category || !key) return null;
  const tile = homeTileForRow({ category, category_key: key });
  return tile && tile === key ? (tileLabel[tile] ?? null) : null;
}
