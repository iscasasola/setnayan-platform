/**
 * your-seat-room.ts — the guest's "Your seat" map grows into the 3D room, in place. Pure.
 *
 * Owner, 4 Dec 2026, on the drawing "Your seat, 2D and 3D" ("Ok build it"): on the Event Hub a guest sees where they
 * are seated on the map, then taps 3D and the same room grows up out of that map — the glide the couple's seat plan
 * uses — and they browse it. 2D folds it back down. Only when the couple's setting is **Both** (`seatViewParts` gives
 * the walk as a link); "2D map" keeps the map alone and "3D walk" keeps its big door.
 *
 * For the glide to land, the 2D map has to be the room's true picture: the venue's proportions and the stage where it
 * really stands. Both come from `event_floor_plan`, the same row `public_venue_scene` builds the 3D room from, on the
 * same 0–100 grid over the same metres (`roomBoxM`, `pctToWorldM`).
 */
import { roomBoxM } from '@/lib/seat-plan-engine/geometry';
import { hallSectionsOf, sectionBounds, trussesOf } from '@/lib/seat-plan-engine/venue-parts';

/**
 * 🏛 The venue parts the guest's map draws (drawing `seat_plan_venue_parts_2026-12-05`: sections "drawn in … the guest's
 * map", the truss "drawn as a frame in … the guest's map"). Percent of the hall, like everything else on the map.
 */
export type YourSeatRoomParts = {
  dividers: { at: number; open: boolean }[];
  sections: { name: string; x0: number; x1: number }[];
  trusses: { xPct: number; yPct: number; wPct: number; hPct: number }[];
};

export type YourSeatRoomShape = {
  w: number;
  d: number;
  stage: { xPct: number; yPct: number; wPct: number; hPct: number };
  /** Absent or empty = the map as before. */
  parts?: YourSeatRoomParts;
};

const num = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
};

/**
 * The room's shape from its `event_floor_plan` row — or null when the row is unread or has no stage to place, and then
 * the map stays its plain 4:3 picture (the switch still works; the top view is fitted instead of measured).
 */
export function roomShapeOf(row: Record<string, unknown> | null | undefined): YourSeatRoomShape | null {
  if (!row) return null;
  const x = num(row.stage_x);
  const y = num(row.stage_y);
  const w = num(row.stage_w);
  const h = num(row.stage_h);
  if (x === null || y === null || w === null || h === null || w <= 0 || h <= 0) return null;
  const box = roomBoxM({ venue_width_m: num(row.venue_width_m), venue_length_m: num(row.venue_length_m) });
  const sections = hallSectionsOf(row.hall_sections);
  const trusses = trussesOf(row.trusses);
  const parts: YourSeatRoomParts | undefined =
    sections.dividers.length > 0 || trusses.length > 0
      ? {
          dividers: sections.dividers.map((dv) => ({ at: dv.at, open: dv.open })),
          sections: sectionBounds(sections),
          trusses: trusses.map((t) => ({ xPct: t.x, yPct: t.y, wPct: (t.widthM / box.w) * 100, hPct: (t.lengthM / box.d) * 100 })),
        }
      : undefined;
  return { w: box.w, d: box.d, stage: { xPct: x, yPct: y, wPct: w, hPct: h }, ...(parts ? { parts } : {}) };
}

/** The 3D room's data, asked from the page — the endpoint `/venue` already polls, with the guest's own key. */
export function venueSceneUrl(slug: string, token: string | null | undefined): string {
  const t = (token ?? '').trim();
  return `/api/venue-scene/${encodeURIComponent(slug)}${t ? `?t=${encodeURIComponent(t)}` : ''}`;
}
