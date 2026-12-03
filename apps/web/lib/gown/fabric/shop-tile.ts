/**
 * 👗 A shop's own cloth on the mannequin: which repeat tile the stage asks for, and at what true size.
 *
 * Prototype (Carmina builder `_fabrics.html`): the fabric library keeps the cm with each saved photo and a scanned
 * swatch is "saved as a true-size tile"; on pick the stage prints that tile at that size (`fabSizeSet` → `fabScale`).
 * So a tile is only printed when BOTH are known: its picture and its true size. A plain cloth has no tile and makes no
 * request; a tile whose size is not known is not printed either (never a guessed size) — the stock weave stays.
 */

/** What the stage loads: the tile's public URL and the cm its square side covers on real cloth. */
export type GownShopTile = { url: string; cm: number; /** Bumped to ask for a failed tile again. */ n?: number };

/** The same span a scanned swatch can measure (`gownSwatchCm` holds its answer inside it). */
export const GOWN_SHOP_TILE_CM = { min: 0.5, max: 120 } as const;

/** The tile to ask for, or null: no tile (a plain cloth), or no true size on record. */
export function gownShopTileOf(f: { tileUrl: string | null; tileCm: number | null } | null | undefined): GownShopTile | null {
  if (!f || !f.tileUrl) return null;
  const cm = f.tileCm;
  if (typeof cm !== 'number' || !Number.isFinite(cm) || cm < GOWN_SHOP_TILE_CM.min || cm > GOWN_SHOP_TILE_CM.max) return null;
  return { url: f.tileUrl, cm };
}

export type GownShopTileState = 'none' | 'loading' | 'on' | 'failed';

/**
 * Loads one tile, once, and tells the caller how it went. `load` is the browser's own image load (the stage passes it),
 * so this stays testable without a DOM. A newer ask makes an older answer stale: `live()` says whether to keep it.
 */
export async function gownShopTileLoad<T>(tile: GownShopTile, load: (url: string) => Promise<T>, live: () => boolean): Promise<{ state: 'on'; tile: T; wcm: number; hcm: number } | { state: 'failed' } | null> {
  try {
    const got = await load(tile.url);
    return live() ? { state: 'on', tile: got, wcm: tile.cm, hcm: tile.cm } : null;
  } catch {
    return live() ? { state: 'failed' } : null;
  }
}
