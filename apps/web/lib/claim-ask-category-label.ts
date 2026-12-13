import { homeTileForRow } from '@/lib/shortlist-taxonomy';
import { WEDDING_TILE_LABEL } from '@/lib/taxonomy';
import { VENDOR_CATEGORY_LABEL, type VendorCategory } from '@/lib/vendors';

/**
 * 🏷 The service the couple PICKED, not the enum it is stored under (dec18 walk, 13 Dec 2026): a Food Carts record is
 * stored as `misc` with `category_key = 'food_cart'`, and the card read "Miscellaneous · Approve to give them what a
 * booked miscellaneous sees". The tile wins only where `homeTileForRow` agrees it is this row's tile; a row with no
 * `category_key` reads exactly as before.
 */
export function claimAskCategoryLabel(category: VendorCategory | null, categoryKey: string | null): string {
  return (category && pickedTileLabel(category, categoryKey)) || (category && VENDOR_CATEGORY_LABEL[category]) || 'Supplier';
}

/**
 * The label of the tile the couple picked for a row, or null when the row carries no `category_key` or one that is not
 * its own tile (`homeTileForRow` decides). Shared by the approve card and the claim door's record (dec18 walk).
 */
export function pickedTileLabel(category: string, categoryKey: string | null | undefined): string | null {
  const key = (categoryKey ?? '').trim();
  if (!category || !key) return null;
  const tile = homeTileForRow({ category, category_key: key });
  return tile && tile === key ? (WEDDING_TILE_LABEL[tile] ?? null) : null;
}
