/**
 * 🎞 A CLIP'S STILL IS NEVER BLACK (owner, 13 Dec 2026: the photo behind the veil is a frame of the cover video).
 *
 * cale-ice's stored still came out pure black (1280×719, mean brightness 0, measured 13 Dec): the still was grabbed on
 * the couple's phone by drawing the <video> onto a canvas the moment it reported `seeked`, and WebKit can hand back an
 * empty (black) frame at that moment, or the clip opened on a black lead-in. `extractPosterFrame`
 * (`app/dashboard/[eventId]/_components/std-media-picker.tsx`) now tries these moments in turn, waits for a painted
 * frame, and keeps the first one that is not near-black. If every one is black it keeps NO still (no poster beats a
 * black one).
 *
 * Pure: `lib/still-frame.test.ts` runs it.
 */

/** Mean brightness (0–255, Rec. 601 luma) below which a frame counts as black. A night shot sits well above this. */
export const STILL_BLACK_LUMA = 12;

/** The mean luma of RGBA pixels (a canvas's `getImageData().data`). An empty buffer is 0. */
export function meanLuma(rgba: ArrayLike<number>): number {
  const px = Math.floor(rgba.length / 4);
  if (px === 0) return 0;
  let sum = 0;
  for (let i = 0; i < px * 4; i += 4) sum += 0.299 * rgba[i]! + 0.587 * rgba[i + 1]! + 0.114 * rgba[i + 2]!;
  return sum / px;
}

/** Is this frame (RGBA pixels) too dark to be anyone's photo? */
export function isNearBlack(rgba: ArrayLike<number>, threshold: number = STILL_BLACK_LUMA): boolean {
  return meanLuma(rgba) < threshold;
}

/**
 * The moments a still is tried at, in order: ~1 s in (past most lead-ins), then 2 s and 3 s, then a quarter and half way.
 * A clip of 2 s or less is tried at its middle (the old rule for a very short clip). Each moment is inside the clip,
 * none twice; a clip with no known length is tried at its start only.
 */
export function stillTryTimes(durationS: number): number[] {
  if (!Number.isFinite(durationS) || durationS <= 0) return [0];
  if (durationS <= 2) return [Math.round((durationS / 2) * 1000) / 1000];
  const last = durationS - 0.05;
  const out: number[] = [];
  for (const t of [1, 2, 3, durationS * 0.25, durationS * 0.5]) {
    const at = Math.round(Math.min(t, last) * 1000) / 1000;
    if (!out.some((x) => Math.abs(x - at) < 0.05)) out.push(at);
  }
  return out;
}
