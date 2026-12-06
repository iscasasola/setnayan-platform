/**
 * lib/seat-plan-engine/walls.ts — a room's four walls and the one nearest-wall rule. No imports, so any engine file
 * (and lib/seating through `./venue-parts`) can use it without an import cycle. `plan.ts` re-exports both.
 */

/** A wall, as drawn on screen: top · right · bottom · left. */
export type PlanWall = 'top' | 'right' | 'bottom' | 'left';

/**
 * The wall nearest a point (percent). ⚖ Ties go top · bottom · left · right — the order the couple editor's
 * walk-through entrance has always tested them in, so moving its inline copy here changed nothing it draws.
 */
export function nearestWall(x: number, y: number): PlanWall {
  const dTop = y;
  const dBottom = 100 - y;
  const dLeft = x;
  const dRight = 100 - x;
  const min = Math.min(dTop, dBottom, dLeft, dRight);
  if (min === dTop) return 'top';
  if (min === dBottom) return 'bottom';
  if (min === dLeft) return 'left';
  return 'right';
}
