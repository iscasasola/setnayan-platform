/**
 * lib/seat-plan-square.ts — THE SQUARE TABLE'S SEAT COUNT (seat plan in three steps, Tables · drawing
 * `prototypes/seat_plan_simple_2026-12-02`). A square seats 4–12 with chairs spread on all four sides
 * (`squareSideCounts`). Its −/+ changes the table's capacity and re-spreads the chairs, so a square never
 * shows a gap the way a removed chair does on the other styles.
 *
 * Going smaller never drops a guest silently: a guest whose chair goes away moves to a free chair that
 * stays. − is refused (grey) when every chair is taken. A locked guest is never moved.
 *
 * Pure: no request, no React. The server action (`updateTableType` with a `capacity`) and the editor read it.
 */
import { SQUARE_SEATS, TABLE_TYPE_CATALOG, type TableType } from './seat-plan-engine/geometry';

/** The most seats a table of this style can have: a square up to 12, every other style its catalog count. */
export function maxSeatsOfType(type: TableType): number {
  if (type === 'square') return SQUARE_SEATS.max;
  return TABLE_TYPE_CATALOG.find((t) => t.type === type)?.defaultCapacity ?? 8;
}

/** The fewest seats a table of this style can have when its count is chosen (only a square chooses). */
export function minSeatsOfType(type: TableType): number {
  return type === 'square' ? SQUARE_SEATS.min : 1;
}

/** Clamp a seat count into what the style allows. */
export function clampSeatsOfType(type: TableType, n: number): number {
  const max = maxSeatsOfType(type);
  const min = minSeatsOfType(type);
  if (!Number.isFinite(n)) return max;
  return Math.min(max, Math.max(min, Math.round(n)));
}

export type SquareSeated = { guest_id: string; seat_number: number | null; locked?: boolean };

export type SquareResize = {
  /** Guests that move to a chair that stays (`seat` is 0-based). */
  moves: { guest_id: string; seat: number }[];
  /** Guests with no chair left (only when more guests sit here than the new count). */
  unseat: string[];
  /** A locked guest would have to move or leave: the table keeps its count. */
  refusedLocked: boolean;
};

/**
 * Plan a square's resize to `capacity` chairs. Guests in chairs 0..capacity-1 stay put; the rest move into the
 * lowest free chairs; anyone left over is unseated (the editor's − never asks for that: it is grey when full).
 */
export function planSquareResize(here: ReadonlyArray<SquareSeated>, capacity: number): SquareResize {
  const cap = Math.max(0, Math.floor(capacity));
  const stays = here.filter((a) => a.seat_number !== null && a.seat_number >= 0 && a.seat_number < cap);
  const movers = here
    .filter((a) => !stays.includes(a))
    .slice()
    .sort((a, b) => (a.seat_number ?? Number.MAX_SAFE_INTEGER) - (b.seat_number ?? Number.MAX_SAFE_INTEGER));
  const taken = new Set(stays.map((a) => a.seat_number as number));
  const free: number[] = [];
  for (let i = 0; i < cap; i++) if (!taken.has(i)) free.push(i);
  const moves: SquareResize['moves'] = [];
  const unseat: string[] = [];
  for (const m of movers) {
    const seat = free.shift();
    if (seat === undefined) unseat.push(m.guest_id);
    else moves.push({ guest_id: m.guest_id, seat });
  }
  const touched = new Set([...moves.map((m) => m.guest_id), ...unseat]);
  const refusedLocked = here.some((a) => a.locked === true && touched.has(a.guest_id));
  return { moves, unseat, refusedLocked };
}

export type SquareCounter = {
  value: number;
  /** The count − asks for, or null (grey). */
  less: number | null;
  /** The count + asks for, or null (grey). */
  more: number | null;
  lessLabel: string;
  moreLabel: string;
  line: string;
};

/** The −/+ for a square: − is grey at 4 or when every chair is taken; + is grey at 12. */
export function squareCounter(capacity: number, seated: number): SquareCounter {
  const cap = clampSeatsOfType('square', capacity);
  const full = seated >= cap;
  const less = cap > SQUARE_SEATS.min && !full ? cap - 1 : null;
  const more = cap < SQUARE_SEATS.max ? cap + 1 : null;
  return {
    value: cap,
    less,
    more,
    lessLabel: less !== null ? 'One seat less' : full ? 'Every seat is taken' : `A square seats at least ${SQUARE_SEATS.min}`,
    moreLabel: more !== null ? 'One seat more' : `A square seats at most ${SQUARE_SEATS.max}`,
    line: `${seated} seated · of ${cap} chairs`,
  };
}
