'use client';

/**
 * 👗 The shop's branding on the gown stage (Carmina branding, specs PR #21). Since 2 Dec it is the ONE maker branding
 * (`maker-brand.tsx`, rules in lib/maker-brand.ts) that every maker carries; these are the gown's names for it, with
 * the gown's sizes (lib/gown/brand.ts).
 *
 *   · `GownFloorBrand` (inside the Canvas): the floor print in front of her hem.
 *   · `GownCornerMark` (HTML over the stage): the shop's logo with "made with Setnayan", always on.
 */
import { GOWN_FLOOR_PRINT, gownFloorPrintZ, type GownBrand } from '@/lib/gown/brand';
import { MakerCornerMark, MakerFloorBrand } from './maker-brand';

export type { GownBrand };

/** `reach` = how far her hem (or her body, undressed) reaches in front of her centre, in metres. */
export function GownFloorBrand({ brand, reach }: { brand: GownBrand; reach: number }) {
  return <MakerFloorBrand brand={brand} widthM={GOWN_FLOOR_PRINT.widthM} z={gownFloorPrintZ(reach)} maker="gown" />;
}

/** Always on, bottom-left of the stage; never takes a tap (the stage's own buttons stay pressable). */
export function GownCornerMark({ logoUrl, shopName }: { logoUrl: string | null; shopName?: string }) {
  return <MakerCornerMark logoUrl={logoUrl} shopName={shopName} maker="gown" />;
}
