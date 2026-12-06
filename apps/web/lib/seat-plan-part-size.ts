/**
 * 📐 EVERY PART OF THE ROOM HAS A SIZE: the seat plan's Room step (owner 2 Dec 2026, "Yes, both"; drawing
 * `prototypes/seat_plan_simple_2026-12-02`, "W/L ± ½ m"). Migration 20271374645024 added the columns:
 *   · booths and signs: `width_m`, `length_m`;
 *   · the floor row: `speakers_width_m`, `speakers_length_m`, `entrance_width_m`, `service_entrance_width_m`.
 * NULL is the shipped default footprint, so no stored plan changes. Pure: the editor, the PDF and the test read it.
 */
import { BOOTH_FOOTPRINT_M } from '@/lib/seating-3d';
import { PART_SIZE_MAX_M, PART_SIZE_MIN_M } from '@/lib/floor-plan-row';

export type SizedPart = 'booth' | 'sign' | 'speakers' | 'entrance' | 'service';

/** The ½ m step the drawing names. */
export const PART_SIZE_STEP_M = 0.5;

/**
 * The footprint a part has when no size is stored: the sizes the plan already drew — booths `BOOTH_FOOTPRINT_M`, and the
 * printed plan's entrance (3 m), service door (2.4 m) and sign (1.6 × 0.6 m); speakers, never drawn sized, take 1 × 1 m.
 * Doors have a width only: their depth is the wall (or, for a walk-through, `entrance_depth_m`).
 */
export const PART_DEFAULT_M: Record<SizedPart, { w: number; l: number | null }> = {
  booth: { w: BOOTH_FOOTPRINT_M.w, l: BOOTH_FOOTPRINT_M.d },
  sign: { w: 1.6, l: 0.6 },
  speakers: { w: 1, l: 1 },
  entrance: { w: 3, l: null },
  service: { w: 2.4, l: null },
};

/** Does this part have a length as well as a width? Doors do not. */
export function partHasLength(kind: SizedPart): boolean {
  return PART_DEFAULT_M[kind].l !== null;
}

/** The size a part is drawn at: its stored size, else its default. */
export function partSizeOf(kind: SizedPart, stored: { w?: number | null; l?: number | null }): { w: number; l: number } {
  const d = PART_DEFAULT_M[kind];
  return { w: stored.w ?? d.w, l: stored.l ?? d.l ?? 0 };
}

/** One ½ m step up or down, held to the DB CHECK (0.5–60 m). */
export function stepPartSize(current: number, dir: 1 | -1): number {
  const next = Math.round((current + dir * PART_SIZE_STEP_M) * 2) / 2;
  return Math.max(PART_SIZE_MIN_M, Math.min(PART_SIZE_MAX_M, next));
}

/** Whether a step this way is possible (the counter's grey sign). */
export function canStepPartSize(current: number, dir: 1 | -1): boolean {
  return dir === 1 ? current < PART_SIZE_MAX_M : current > PART_SIZE_MIN_M;
}

/** A length in metres to the nearest 10 cm, without a trailing ".0": 8 · 8.4 · 0.5. */
export function metresWord(n: number): string {
  const r = Math.round(n * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}

/**
 * 📐 A BOXED PART SAYS ITS SIZE ON THE FLOOR (owner 6 Dec 2026: *"room boxed elements can have measurements"*): the
 * words drawn on the stage, the dance floor, the cocktail area, a booth's footprint and the truss — "8 × 4 m", or
 * "6 m across" for a round one. The same words its row and its counters use.
 */
export function boxSizeWords(w: number, l: number, round = false): string {
  return round ? `${metresWord(w)} m across` : `${metresWord(w)} × ${metresWord(l)} m`;
}

/** "2 × 1 m" / "3 m wide": how a part's size is said on its row. */
export function partSizeWords(kind: SizedPart, size: { w: number; l: number }): string {
  return partHasLength(kind) ? boxSizeWords(size.w, size.l) : `${metresWord(size.w)} m wide`;
}

/**
 * A part's centre (in % of the room) moved just enough that its footprint stays inside the walls, or null when the
 * part is bigger than the room on a side. A booth stands against a wall, so growing it slides it inward, never out.
 */
export function keepPartInRoom(
  at: { x: number; y: number },
  size: { w: number; l: number },
  room: { w: number; l: number },
): { x: number; y: number } | null {
  if (size.w > room.w || size.l > room.l) return null;
  const hw = (size.w / room.w) * 50;
  const hl = (size.l / room.l) * 50;
  return { x: Math.min(100 - hw, Math.max(hw, at.x)), y: Math.min(100 - hl, Math.max(hl, at.y)) };
}
