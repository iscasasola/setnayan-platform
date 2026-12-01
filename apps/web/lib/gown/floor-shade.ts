/**
 * 👗 gown/floor-shade — where the floor's shade lies (Carmina stage vs the v213 prototype: a soft contact patch at her hem
 * and a soft cast shade laid away from the key light). Pure numbers; the stage paints two flat pictures from them once.
 * No shadow map and no light: phones stay cool (lib/gown/scenes.ts).
 * 🔒 lib/gown/floor-shade.test.ts
 */
import { GOWN_FLOOR_SHADE } from './scenes';

export type GownFloorShadeIn = {
  /** The scene's key light position (world, the stage's own units). */
  keyP: readonly [number, number, number];
  /** Her height on the stage and how far her hem reaches from her centre (m). */
  h: number;
  hemReach: number;
};

export type GownFloorShadeLay = {
  /** The contact patch's side (a square, centred under her). */
  contact: number;
  /** The cast shade: its yaw on the floor (radians about up, so its +x runs away from the light), its length along that
   *  way, its width across, and how far its centre sits from her centre. `tail` = the far end's width ÷ the near end's. */
  cast: { yaw: number; len: number; width: number; centre: number; tail: number };
};

export function gownFloorShadeLay(o: GownFloorShadeIn): GownFloorShadeLay {
  const [kx, ky, kz] = o.keyP, across = Math.hypot(kx, kz), hem = Math.max(0.05, o.hemReach);
  // The light's own slope: a body h tall throws its top h × across ÷ up from her feet (a low sun throws long, capped).
  const reach = Math.min(GOWN_FLOOR_SHADE.castMaxK * o.h, (o.h * across) / Math.max(0.1, ky));
  const dx = across > 1e-6 ? -kx / across : 0, dz = across > 1e-6 ? -kz / across : -1;
  const len = reach + hem;
  return {
    contact: GOWN_FLOOR_SHADE.contactK * 2 * hem + GOWN_FLOOR_SHADE.contactPad,
    // Plane +x → world (cos yaw, 0, −sin yaw): yaw turns it onto the way away from the light.
    cast: { yaw: Math.atan2(-dz, dx), len, width: 2 * hem * 1.1, centre: (reach - hem) / 2, tail: Math.min(1, 0.45 / (2 * hem)) },
  };
}
