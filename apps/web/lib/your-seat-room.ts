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

export type YourSeatRoomShape = {
  w: number;
  d: number;
  stage: { xPct: number; yPct: number; wPct: number; hPct: number };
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
  return { w: box.w, d: box.d, stage: { xPct: x, yPct: y, wPct: w, hPct: h } };
}

/** The 3D room's data, asked from the page — the endpoint `/venue` already polls, with the guest's own key. */
export function venueSceneUrl(slug: string, token: string | null | undefined): string {
  const t = (token ?? '').trim();
  return `/api/venue-scene/${encodeURIComponent(slug)}${t ? `?t=${encodeURIComponent(t)}` : ''}`;
}
