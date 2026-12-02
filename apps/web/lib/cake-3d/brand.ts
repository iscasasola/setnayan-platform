/**
 * 🎂 cake-3d/brand — the Cake Maker's sizes for the ONE maker branding (`lib/maker-brand.ts`; owner 1–2 Dec 2026: the
 * gown's corner mark and floor logo on every maker, "including cake and shoe maker"). Only the cake's own numbers live
 * here: a cake is a table piece, not a person, so its print follows the cake's size instead of the gown's fixed 0.42 m.
 *
 *   · Width: 1.1 × the cake's reach in front of its centre (the board, or the cupcake ring), between 16 and 32 cm.
 *   · Place: on the floor in front of the board, 2 cm past it, on the side the studio camera opens on.
 *
 * 🔒 lib/maker-brand.test.ts
 */
import { makerFloorPrintZ } from '@/lib/maker-brand';

export const CAKE_FLOOR_PRINT = { perReach: 1.1, minM: 0.16, maxM: 0.32, gapM: 0.02 } as const;

/** How wide the print is (m) for a cake that reaches `reachM` in front of its centre. */
export function cakeFloorPrintWidth(reachM: number): number {
  return Math.min(CAKE_FLOOR_PRINT.maxM, Math.max(CAKE_FLOOR_PRINT.minM, reachM * CAKE_FLOOR_PRINT.perReach));
}

/** Where its centre sits (m, along +z). */
export const cakeFloorPrintZ = (reachM: number): number => makerFloorPrintZ(reachM, cakeFloorPrintWidth(reachM), CAKE_FLOOR_PRINT.gapM);
