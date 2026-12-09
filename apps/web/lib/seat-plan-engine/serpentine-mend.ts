/**
 * 🐍 A BROKEN SERPENTINE IS MENDED, NEVER LOCKED (review of #8828, 7 Dec 2026).
 *
 * Owner, 6 Dec 2026, on Cale-Ice Table 1: *"they do not link properly"* · *"why does it intersect with itself?"*. Its four
 * pieces were saved with their spots turned 195° and their angles 210°: every piece faces 15° — one turn step — past the
 * spot it stands at, and every joint is open 0.6 m.
 *
 * Two rules live here, both pure:
 *
 *   1 · `setTurnBreaksSerpentine` — a set write is refused only when it BREAKS a serpentine: whole before, apart after. A
 *       serpentine that was already apart is turned as asked (a rigid turn keeps it exactly as apart as it was); refusing
 *       every turn of it (the #8828 guard) locked the couple out of their own table with a message that blamed the turn.
 *   2 · `serpentineMend` — the poses that make an apart serpentine whole again, with the least change:
 *         a · every piece turned on its own spot by the same step (15°, −15°, 30° …) — the skew Table 1 was saved with;
 *         b · else every piece after the first laid again off it, keeping the serpentine's bend (the reshape's own lay).
 *
 * Poses are in any one unit (metres or canvas pixels) with each piece's `scale` in that unit, as `serpentineIsWhole` reads.
 */
import { growEndOfFirst, serpentineBendOf, serpentineChainPoses, serpentineIsWhole, type PiecePose } from './sets';
import { turnSteps } from './turn-to-fit';

const norm360 = (d: number) => ((d % 360) + 360) % 360;

/** Does a set write break a serpentine that was whole? (Already apart before → never: it is turned, not broken.) */
export function setTurnBreaksSerpentine(before: ReadonlyArray<PiecePose>, after: ReadonlyArray<PiecePose>): boolean {
  return serpentineIsWhole(before) && !serpentineIsWhole(after);
}

export type SerpentineMend =
  /** Every piece turned by `turn` degrees on its own spot. */
  | { how: 'turn'; turn: number; poses: PiecePose[] }
  /** Every piece after the first laid again off it. */
  | { how: 'relay'; poses: PiecePose[] };

/**
 * The poses that make an apart serpentine whole, in the order given (pass it in chain order, `orderUnitMembers`), or null
 * when it is already whole (or has fewer than two pieces: one piece is always whole).
 */
export function serpentineMend(ordered: ReadonlyArray<PiecePose>): SerpentineMend | null {
  if (ordered.length < 2 || serpentineIsWhole(ordered)) return null;
  for (const turn of turnSteps()) {
    if (turn === 0) continue;
    const poses = ordered.map((p) => ({ ...p, rot: norm360(p.rot + turn) }));
    if (serpentineIsWhole(poses)) return { how: 'turn', turn, poses };
  }
  const bend = serpentineBendOf(ordered) ?? 'curve';
  return { how: 'relay', poses: serpentineChainPoses({ ...ordered[0]! }, ordered.length, bend, growEndOfFirst(ordered)) };
}
