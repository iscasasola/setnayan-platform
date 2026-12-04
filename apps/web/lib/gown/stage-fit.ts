/**
 * 👗 gown/stage-fit — where the stage's camera stands so the whole picture shows: her head, the gown down to the hem,
 * and the floor in front of the hem where the shop's print lies (Carmina stage, specs PR #21 shots). The camera stands a
 * little above her middle and looks slightly down, as in the prototype, and comes back no closer than it must.
 *
 * Pure numbers (no three.js), so the fit, the close-up's way back and the orbit's centre all read one answer.
 * 🔒 lib/gown/stage-fit.test.ts
 */

export type GownStageFitIn = {
  /** Her height on the stage, floor to the top of her head (m). */
  h: number;
  /** Her widest reach side to side (m). */
  width: number;
  /** How far in front of her centre the lowest thing on screen lies on the floor: the print's near edge, or the hem (m). */
  nearZ: number;
  /** Width the floor's front needs side to side (the print, m); 0 when nothing lies there. */
  floorWidth: number;
  /** The camera's vertical field of view (radians) and the canvas's width ÷ height. */
  vfov: number;
  aspect: number;
};

export type GownStageFit = { dist: number; camY: number; tgtY: number };

/** The eye's height, as a share of her height (a little above her middle). */
export const GOWN_FIT_EYE = 0.55;
/** Air kept above her head and below the floor's front, as a share of the half-screen. */
export const GOWN_FIT_AIR = 0.98;

export function gownStageFit(o: GownStageFitIn): GownStageFit {
  const camY = o.h * GOWN_FIT_EYE, top = o.h * 1.01, near = Math.max(0, o.nearZ);
  const t = Math.tan(o.vfov / 2), room = 2 * Math.atan(t * GOWN_FIT_AIR);
  const span = (d: number) => Math.atan((top - camY) / d) + Math.atan(camY / (d - near));
  // The nearest stand where head and floor both fit (the span only shrinks as the camera steps back).
  let lo = near + 0.15, hi = near + 40;
  for (let i = 0; i < 48; i++) {
    const mid = (lo + hi) / 2;
    if (span(mid) > room) lo = mid;
    else hi = mid;
  }
  // Side to side: her at the centre, and the floor's front (nearer the camera, so it looks wider).
  const th = Math.tan(o.vfov / 2) * o.aspect * GOWN_FIT_AIR;
  const dist = Math.max(hi, (o.width * 0.6) / th, near + (o.floorWidth * 0.55) / th);
  // Look at the middle of what must show.
  const pitch = (Math.atan((top - camY) / dist) - Math.atan(camY / (dist - near))) / 2;
  return { dist, camY, tgtY: camY + dist * Math.tan(pitch) };
}
