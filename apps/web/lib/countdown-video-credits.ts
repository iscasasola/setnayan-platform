/**
 * ⏳ WHAT ADDING COUNTDOWN PHOTOS COSTS, SAID BEFORE ANYTHING IS UPLOADED (owner, 8 Dec 2026: a photo uploaded for the
 * countdown video costs 1 Papic credit — `PAPIC_COUNTDOWN_PHOTO_COST`, a named exception to the ×3 upload rule).
 *
 *   · every number is asked of `papicCaptureCost(…, 'countdown')` — the SAME function both seams charge with — so a
 *     second copy of the price can never drift from what the couple pays;
 *   · picks from photos already on Setnayan (the Event Hub, the Story gallery, the Papic library) cost nothing: only a
 *     NEW upload reaches this;
 *   · a balance that could not be read is said as such — never "0 credits", never "free" (the honest-read rule).
 *
 * Pure — no React, no I/O — so lib/countdown-video-credits.test.ts drives it directly.
 */
import { papicCaptureCost } from '@/lib/papic-cameras-pure';
import { countNoun, formatCount } from '@/lib/format-number';

/** What ONE photo uploaded for the countdown costs. */
export function countdownPhotoCost(): number {
  return papicCaptureCost('photo', null, 'countdown');
}

/** "1 Papic credit" · "12 Papic credits". */
export function papicCredits(n: number): string {
  return countNoun(n, 'Papic credit', 'Papic credits');
}

export type CountdownSpend =
  /** The pot covers it (or could not be read — the server still decides each photo). */
  | { ok: true; cost: number; line: string }
  /** Short: nothing is uploaded; say so with the way to get more credits. */
  | { ok: false; cost: number; left: number; line: string };

/**
 * The line said before `n` new photos go up, and whether they may. `pot` is the presign gate's own read
 * (`papic_capture_points_available`) or null when it failed.
 */
export function countdownSpend(n: number, pot: number | null): CountdownSpend {
  const count = Math.max(0, Math.floor(n));
  const cost = count * countdownPhotoCost();
  const photosLine = countNoun(count, 'photo', 'photos');
  if (pot === null || !Number.isFinite(pot)) {
    return { ok: true, cost, line: `Adding ${photosLine} uses ${papicCredits(cost)}. We couldn’t check how many you have.` };
  }
  const left = Math.max(0, Math.floor(pot));
  if (cost > left) {
    return {
      ok: false,
      cost,
      left,
      line: `${count === 1 ? 'This photo needs' : `These ${formatCount(count)} photos need`} ${papicCredits(cost)}. You have ${formatCount(left)}. Nothing was uploaded.`,
    };
  }
  return { ok: true, cost, line: `Adding ${photosLine} uses ${formatCount(cost)} of your ${papicCredits(left)}.` };
}

/** The standing line under the upload button: the price of one photo, or why the balance is not a number. */
export function countdownCreditsLine(pot: number | null): string {
  const each = `Each new photo uses ${papicCredits(countdownPhotoCost())}. Photos already on Setnayan are free.`;
  if (pot === null || !Number.isFinite(pot)) return `${each} We couldn’t check your credits just now.`;
  return `${each} You have ${formatCount(Math.max(0, Math.floor(pot)))}.`;
}
