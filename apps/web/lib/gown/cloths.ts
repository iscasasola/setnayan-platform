/**
 * 👗 The shop's own cloths on the bride's Fabric step (approved drawing: build-sessions/gown-fabric-picker/drawing.html,
 * owner 2 Dec 2026). Pure rules; the screen is `app/_components/gown-maker/gown-cloth-pick.tsx`.
 *
 *   · the Fabric menu of types stays; a second menu lists only the shop's cloths OF THE CHOSEN TYPE, "Any <type>" first;
 *   · a shop with no cloths of that type → the second menu is not drawn (the step looks as it did);
 *   · the shop's cloths could not be read → the types still work and the menu's place says so, never an empty list;
 *   · a cloth's pattern is printed only when its tile AND its true size are known (`gownShopTileOf`).
 * The bride never gets a price here: the "open" read sends the public columns only.
 */
import { gownShopTileOf, type GownShopTile, type GownShopTileState } from '@/lib/gown/fabric/shop-tile';

/** One cloth of the shop, as a bride may see it (no price). */
export type GownShopCloth = {
  id: string;
  kind: 'fabric' | 'lace';
  name: string;
  code: string | null;
  typeId: string | null;
  thumbUrl: string | null;
  tileUrl: string | null;
  tileCm: number | null;
  /** The colours it comes in (the cloth's own, product data). */
  colours: { name: string | null; hex: string }[];
};
/** The read, as it reached the screen: a failed read is `unread`, never an empty list. */
export type GownShopClothsRead = { status: 'ok'; cloths: readonly GownShopCloth[] } | { status: 'unread' };

export const GOWN_CLOTH_ANY = 'any';
export const GOWN_CLOTHS_UNREAD = 'Couldn’t read the shop’s cloths.';
export const GOWN_CLOTH_PATTERN_LOADING = 'Loading the pattern…';
export const GOWN_CLOTH_PATTERN_FAILED = 'Couldn’t load this cloth’s pattern.';

export type GownClothStep =
  | { view: 'none' }
  | { view: 'unread' }
  | { view: 'pick'; cloths: GownShopCloth[]; picked: GownShopCloth | null };

/** What the Fabric step draws under the type menu. A pick of another type, or one the shop no longer lists, reads as "Any". */
export function gownClothStep(read: GownShopClothsRead | null | undefined, typeId: string, fabricRef: string | null): GownClothStep {
  if (!read) return { view: 'none' };
  if (read.status === 'unread') return { view: 'unread' };
  const cloths = read.cloths.filter((c) => c.kind === 'fabric' && c.typeId === typeId);
  if (!cloths.length) return { view: 'none' };
  return { view: 'pick', cloths, picked: cloths.find((c) => c.id === fabricRef) ?? null };
}

/** Does this cloth carry a pattern the stage can print? (a tile with its true size on record) */
export const gownClothPatterned = (c: Pick<GownShopCloth, 'tileUrl' | 'tileCm'>): boolean => gownShopTileOf(c) !== null;

/** The tile the stage asks for; `n` counts her "Try again" so a failed tile is asked for afresh. */
export function gownClothTile(picked: GownShopCloth | null, n: number): GownShopTile | null {
  const t = gownShopTileOf(picked);
  return t ? { ...t, n } : null;
}

/** The line under the menu for the stage's tile state (null = nothing to say). */
export function gownClothTileNote(state: GownShopTileState): { kind: 'loading' | 'failed'; words: string } | null {
  if (state === 'loading') return { kind: 'loading', words: GOWN_CLOTH_PATTERN_LOADING };
  if (state === 'failed') return { kind: 'failed', words: GOWN_CLOTH_PATTERN_FAILED };
  return null;
}
