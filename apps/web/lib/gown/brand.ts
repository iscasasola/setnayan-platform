/**
 * 👗 gown/brand — the gown stage's sizes for the ONE maker branding (`lib/maker-brand.ts`, shared by every maker since
 * 2 Dec: the Cake Maker and the Shoe Maker carry the same corner mark and floor print). Only the gown's own numbers live
 * here: the print is 0.42 m wide and sits 3 cm past her hem.
 *
 * 🔒 lib/gown/brand.test.ts · lib/maker-brand.test.ts
 */
import { MAKER_BRAND_BY, MAKER_BRAND_MARK_URL, MAKER_BRAND_NAME, MAKER_FLOOR_PRINT, makerFloorLogoOn, makerFloorPictureBox, makerFloorPrintZ, type MakerBrand } from '@/lib/maker-brand';

/** What the stage shows. `logoUrl` null = the shop has no logo (the Setnayan mark goes on the floor). */
export type GownBrand = MakerBrand;

export const GOWN_BRAND_MARK_URL = MAKER_BRAND_MARK_URL;
export const GOWN_BRAND_BY = MAKER_BRAND_BY;
export const GOWN_BRAND_NAME = MAKER_BRAND_NAME;

/** The prototype's floor print on a 0.42 m plane. */
export const GOWN_FLOOR_PRINT = {
  ...MAKER_FLOOR_PRINT,
  widthM: 0.42,
  /** The gap between her hem's reach and the print's near edge (m). */
  gapM: 0.03,
} as const;

/** Where the print's centre sits in front of her (m, along +z): past the hem's reach plus half the print's depth. */
export const gownFloorPrintZ = (reachM: number): number => makerFloorPrintZ(reachM, GOWN_FLOOR_PRINT.widthM, GOWN_FLOOR_PRINT.gapM);

export const gownFloorPictureBox = makerFloorPictureBox;

/** The shop's switch, read from its Gown Maker options (absent = on, the prototype's default). */
export const gownFloorLogoOn = makerFloorLogoOn;
