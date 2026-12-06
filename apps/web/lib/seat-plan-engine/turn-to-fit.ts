/**
 * 🔄 A DRAGGED TABLE TURNS ITSELF TO FIT (owner, 6 Dec 2026, verbatim: *"when a long,serpentine or any table is being
 * drag, it should be able to auto rotate to fit in spaces so it will be easy for them to drag and drop them without
 * necessarily rotating the table"*).
 *
 * While a table (or a joined set) is dragged, the editor asks this helper for the angle to draw it at. The table keeps
 * the angle it was picked up at whenever that angle fits. Only when it does not fit here does it turn, by the smallest
 * step that does: 15°, then 30°, … up to a half turn, each way. A turn that already fits is kept while it still fits, so
 * the table does not flip from one side to the other as the finger moves.
 *
 * A round table looks the same at every angle, and a sweetheart table faces the guests, so neither turns.
 *
 * Pure: the caller says what "fits" means (the placement oracle, the walls) through `fits`.
 */
import type { TableShapeHint } from './geometry';

/** The step a table turns by while it is dragged, in degrees (the rotate buttons' step). */
export const TURN_STEP_DEG = 15;

/** Shapes that turn themselves while dragged. */
export function turnsToFit(shape: TableShapeHint | null | undefined): boolean {
  return shape === 'long_banquet' || shape === 'family_head' || shape === 'serpentine' || shape === 'square';
}

const norm = (d: number) => ((Math.round(d) % 360) + 360) % 360;

/** The turns tried, smallest first: 0, then +15, −15, +30, −30 … up to 180. */
export function turnSteps(step = TURN_STEP_DEG): number[] {
  const out = [0];
  for (let d = step; d < 180; d += step) out.push(d, -d);
  out.push(180);
  return out;
}

/**
 * The angle to draw a dragged table at.
 *
 * @param startDeg the angle the table was picked up at
 * @param fits     does the table (or the set) fit here at this absolute angle?
 * @param held     the turn already shown on this drag, if any — kept while it still fits
 * @returns `startDeg` when that fits, else the nearest fitting angle, else `null` (nothing fits here)
 */
export function turnToFit(startDeg: number, fits: (deg: number) => boolean, held?: number | null): number | null {
  const start = norm(startDeg);
  if (fits(start)) return start;
  if (held !== null && held !== undefined && norm(held) !== start && fits(norm(held))) return norm(held);
  for (const d of turnSteps()) {
    if (d === 0) continue;
    const deg = norm(start + d);
    if (fits(deg)) return deg;
  }
  return null;
}
