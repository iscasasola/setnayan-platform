/**
 * lib/story-seat-plan.ts — 🪑 "WHERE EVERYONE SAT" AT A BIG EVENT. The story's plan drew every table at one size with its
 * first letter inside, so a hundred tables were a tangle of circles that all said "T" (guest walk after the event, 27 Dec
 * 2026). The sizes follow the guest map's own rule (`wayShrink`, `WAY_SCALE`), so the two maps cannot disagree about it.
 *
 * Pure, and drawn on the server: nobody measures the page, so the plan is sized for the smallest box it is drawn in. In a
 * wider one the same tables only stand further apart. 🔒 lib/a-big-events-seat-plan-is-readable.test.ts
 */
import type { RoomTable } from './story-room';
import { WAY_SCALE, wayShrink } from './wayfinding-room';

/** The smallest box the plan is drawn in, CSS px: a 360 px phone, and the lower of its two shapes. */
export const PLAN_BOX = { w: 320, h: 350 } as const;
/** The same for the tilted room. */
export const TILTED_BOX = { w: 320, h: 315 } as const;

/** What stands inside a table: its number ("Table 12" → "12"), a short name whole, else its first letter. */
export function tableMark(label: string): string {
  const name = label.trim();
  if (name.length <= 3) return name;
  return /\s(\d{1,3}\p{L}?|\p{L})$/u.exec(name)?.[1] ?? name.slice(0, 1);
}

export type PlanTable = RoomTable & {
  mark: string;
  /** CSS px. */
  w: number;
  h: number;
  shapeClass: 'rounded-full' | 'rounded-md';
  /** The mark fits inside; the reader's own table always wears its own. */
  marked: boolean;
};

/** About how wide a mark is in the small type, with a little air on both sides. */
const markPx = (mark: string) => 6 + mark.length * 6.5;

/** Every table as the plan draws it. Up to the guest map's own number of tables they stand exactly as they always did. */
export function planTables(tables: readonly RoomTable[], ownId: string | null, box: { w: number; h: number }): PlanTable[] {
  const sized = tables.map((t) => {
    const long = t.shape === 'long_banquet' || t.shape === 'family_head' || t.shape === 'serpentine';
    return { t, w: long ? 96 : 48, h: long ? 40 : 48, round: !long && t.shape !== 'square', square: t.shape === 'square' };
  });
  const smaller = wayShrink(
    sized.map(({ t, w, h, round }) => ({ id: t.id, x: (t.xPct / 100) * box.w, z: (t.yPct / 100) * box.h, w, d: h, round, name: t.label.trim() })),
    ownId,
    { ordinary: WAY_SCALE.plainOrdinary, gap: WAY_SCALE.plainGap },
  );
  const at = (t: RoomTable) => [(t.xPct / 100) * box.w, (t.yPct / 100) * box.h] as const;
  /** The reader's own table is kept larger than the rest, but only until it would cover the number of the one beside it. */
  const ownRoom = (own: (typeof sized)[number]) => {
    const [x, y] = at(own.t);
    const beside = sized.filter((o) => o !== own).map((o) => Math.hypot(at(o.t)[0] - x, at(o.t)[1] - y) - markPx(tableMark(o.t.label)) / 2);
    return Math.max(markPx(tableMark(own.t.label)), Math.min(...beside) * 2) / Math.max(own.w, own.h);
  };
  return sized.map((s) => {
    const { t, w, h, square } = s;
    const shrunk = smaller.get(t.id) ?? 1;
    const k = t.id === ownId && smaller.size > 0 ? Math.min(shrunk, ownRoom(s)) : shrunk;
    const mark = tableMark(t.label);
    return { ...t, mark, w: Math.round(w * k * 10) / 10, h: Math.round(h * k * 10) / 10, shapeClass: square ? 'rounded-md' : 'rounded-full', marked: t.id === ownId || (w * k >= markPx(mark) && h * k >= 18) };
  });
}
