/**
 * 🏷 maker-brand — the ONE branding every maker's 3D preview carries (owner 1–2 Dec 2026: *"gown maker has branding on
 * the preview screen. with 1 on the lower left of the preview pane and a logo on the floor of the preview. we want this
 * applied to all makers"* · *"including cake and shoe maker"*). Lifted as-is from the Gown Maker's Carmina branding
 * (specs PR #21; owner 30 Nov *"do both"*, 1 Dec *"show setnayan logo on the floor even without shop logo"*).
 *
 *   · Corner mark: always on, bottom-left of the preview pane. The shop's logo with "made with Setnayan" under it, or the
 *     Setnayan line alone when the shop has no logo. HTML, not 3D, so it costs nothing a frame.
 *   · Floor print: one flat, see-through plane on the floor in front of the piece. The shop's logo with "Setnayan" in
 *     small type under it, or the Setnayan mark when the shop has no logo. A shop's switch turns it off; the corner stays.
 *   · The logo is the shop's own (`vendor_profiles.logo_url`), read where the maker opens. Nothing is uploaded here.
 *
 * Each maker only says how big its print is and how far in front of its piece it sits (a gown is a person, a cake is a
 * table piece); the picture, the type, the ink and the corner mark are this file's and never differ between makers.
 * Drawn by `app/_components/plan3d/kit/maker-brand.tsx`. 🔒 lib/maker-brand.test.ts
 */

/** What the stage shows. `logoUrl` null = the shop has no logo (the Setnayan mark goes on the floor). */
export type MakerBrand = { logoUrl: string | null; floor: boolean };

/** No shop logo known, print on: what a maker shows until the shop's logo is passed in. */
export const MAKER_BRAND_DEFAULT: MakerBrand = { logoUrl: null, floor: true };

/** The Setnayan mark (the brand's own file; `0015_main_website/setnayan_logo.svg` in the specs corpus). */
export const MAKER_BRAND_MARK_URL = '/brand/setnayan-mark.svg';
export const MAKER_BRAND_BY = 'made with';
export const MAKER_BRAND_NAME = 'Setnayan';

/** The prototype's floor print picture: a 1024 × 640 canvas, 82% opacity, the caption band 112 px tall. */
export const MAKER_FLOOR_PRINT = {
  px: { w: 1024, h: 640, band: 112, font: 58 },
  opacity: 0.82,
  /** The print's ink: a warm dark grey, as if printed on the stage floor (texture ink, not a UI colour). */
  ink: 'rgba(60,52,44,0.72)',
  /** The same ink on a dark studio floor (the Cake Maker's studio follows the theme; the gown's does not). */
  inkDark: 'rgba(236,228,216,0.72)',
  /** A shop logo is shrunk to this on its long side before it is drawn. */
  logoMaxPx: 384,
} as const;

/** The print's depth on the floor (m) for a print `widthM` wide. */
export const makerFloorPrintDepth = (widthM: number): number => widthM * (MAKER_FLOOR_PRINT.px.h / MAKER_FLOOR_PRINT.px.w);

/** Where the print's centre sits in front of the piece (m, along +z): past its reach, a gap, then half the print. */
export function makerFloorPrintZ(reachM: number, widthM: number, gapM: number): number {
  return Math.max(0, reachM) + gapM + makerFloorPrintDepth(widthM) / 2;
}

/** The picture's box on the canvas: fit inside, above the caption band (a mark gets more air than a shop's logo). */
export function makerFloorPictureBox(nw: number, nh: number, own: boolean): { x: number; y: number; w: number; h: number } {
  const { w: W, h: H, band } = MAKER_FLOOR_PRINT.px;
  const k = Math.min((W - 40) / Math.max(1, nw), (H - band - (own ? 40 : 90)) / Math.max(1, nh)), w = nw * k, h = nh * k;
  return { x: (W - w) / 2, y: (H - band - h) / 2 + 10, w, h };
}

/**
 * The shop's logo a maker may draw: `vendor_profiles.logo_url` only when it is a plain https URL (an upload holds a
 * storage key, never handed to the browser raw), else null and the placeholder stays. The Ring Maker's rule, shared
 * by the bag, cake and gown makers (owner 22 Dec 2026: *"keep building the next versions of the makers"*).
 */
export const makerShopLogoUrl = (raw: string | null | undefined): string | null =>
  typeof raw === 'string' && /^https:\/\/[^\s]+$/.test(raw.trim()) ? raw.trim() : null;

/** A shop's switch, read from its maker options (absent = on, the prototype's default). */
export const makerFloorLogoOn = (o: { floorLogo?: boolean } | null | undefined): boolean => o?.floorLogo !== false;

/**
 * Paint the floor print on a `MAKER_FLOOR_PRINT.px` canvas: the picture, then "Setnayan" in the caption band. `own` =
 * the picture is the shop's logo (shrunk to `logoMaxPx` first). `pic` null clears the canvas.
 */
export function paintMakerFloorPrint(
  g: CanvasRenderingContext2D,
  pic: { naturalWidth: number; naturalHeight: number } | null,
  own: boolean,
  dark = false,
): void {
  const { w: W, h: H, band, font } = MAKER_FLOOR_PRINT.px;
  g.clearRect(0, 0, W, H);
  if (!pic) return;
  const s = own ? Math.min(1, MAKER_FLOOR_PRINT.logoMaxPx / Math.max(pic.naturalWidth, pic.naturalHeight)) : 1;
  const b = makerFloorPictureBox(pic.naturalWidth * s, pic.naturalHeight * s, own);
  g.drawImage(pic as CanvasImageSource, b.x, b.y, b.w, b.h);
  g.fillStyle = dark ? MAKER_FLOOR_PRINT.inkDark : MAKER_FLOOR_PRINT.ink;
  g.font = `600 ${font}px "Hanken Grotesk", -apple-system, "Segoe UI", sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(MAKER_BRAND_NAME, W / 2, H - band / 2);
}
