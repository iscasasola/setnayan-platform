/**
 * 👗 gown/brand — the shop's branding on the gown stage (Carmina branding, specs PR #21; owner 30 Nov *"do both"*, and
 * 1 Dec *"show setnayan logo on the floor even without shop logo"*).
 *
 *   · Corner mark: always on, bottom-left of the stage. It shows the shop's logo with "made with Setnayan" under it, or
 *     the Setnayan line alone when the shop has no logo. HTML, not 3D, so it costs nothing a frame.
 *   · Floor print: one flat, see-through plane on the floor in front of her hem. It shows the shop's logo with "Setnayan"
 *     in small type under it, or the Setnayan mark when the shop has no logo. The shop's switch (`floorLogo` in its Gown
 *     Maker options, next to its other gown settings) turns either off; the corner stays.
 *   · The logo is the shop's own (`vendor_profiles.logo_url`), read where the maker opens. Nothing is uploaded here.
 *
 * 🔒 lib/gown/brand.test.ts
 */

/** What the stage shows. `logoUrl` null = the shop has no logo (the Setnayan mark goes on the floor). */
export type GownBrand = { logoUrl: string | null; floor: boolean };

/** The Setnayan mark (the brand's own file; `0015_main_website/setnayan_logo.svg` in the specs corpus). */
export const GOWN_BRAND_MARK_URL = '/brand/setnayan-mark.svg';
export const GOWN_BRAND_BY = 'made with';
export const GOWN_BRAND_NAME = 'Setnayan';

/** The prototype's floor print: a 1024 × 640 canvas on a 0.42 m plane, 82% opacity, the caption band 112 px tall. */
export const GOWN_FLOOR_PRINT = {
  px: { w: 1024, h: 640, band: 112, font: 58 },
  widthM: 0.42,
  opacity: 0.82,
  /** The gap between her hem's reach and the print's near edge (m). */
  gapM: 0.03,
  /** The print's ink: a warm dark grey, as if printed on the stage floor (texture ink, not a UI colour). */
  ink: 'rgba(60,52,44,0.72)',
  /** A shop logo is shrunk to this on its long side before it is drawn. */
  logoMaxPx: 384,
} as const;

/** Where the print's centre sits in front of her (m, along +z): past the hem's reach plus half the print's depth. */
export function gownFloorPrintZ(reachM: number): number {
  const half = (GOWN_FLOOR_PRINT.widthM * (GOWN_FLOOR_PRINT.px.h / GOWN_FLOOR_PRINT.px.w)) / 2;
  return Math.max(0, reachM) + GOWN_FLOOR_PRINT.gapM + half;
}

/** The picture's box on the canvas: fit inside, above the caption band (a mark gets more air than a shop's logo). */
export function gownFloorPictureBox(nw: number, nh: number, own: boolean): { x: number; y: number; w: number; h: number } {
  const { w: W, h: H, band } = GOWN_FLOOR_PRINT.px;
  const k = Math.min((W - 40) / Math.max(1, nw), (H - band - (own ? 40 : 90)) / Math.max(1, nh)), w = nw * k, h = nh * k;
  return { x: (W - w) / 2, y: (H - band - h) / 2 + 10, w, h };
}

/** The shop's switch, read from its options (absent = on, the prototype's default). */
export const gownFloorLogoOn = (o: { floorLogo?: boolean } | null | undefined): boolean => o?.floorLogo !== false;
