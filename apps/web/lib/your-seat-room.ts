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
import { roomBoxM, type TableType } from '@/lib/seat-plan-engine/geometry';
import { relayJoinedSets } from '@/lib/seat-plan-engine/sets';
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

/** 🐍 What the guest map's own rows leave out (`fetchPublicTables` never hands on a set's id): a piece's set and turn. */
export type GuestMapJoin = { table_id: string; link_group_id: string | null; rotation_deg: number | null };

/**
 * 🐍 THE GUEST'S MAP LAYS A JOINED SET WHERE THE HOST'S PLAN DOES (owner 15 Dec 2026). A serpentine saved apart (its room
 * changed size after it was laid) stands welded again in the 2D plan, the print and both 3D rooms (`relayJoinedSets`);
 * the guest's map reads the same call, in the same room (`roomBoxM` of the floor row, walls when it has a size). Only
 * x_pos / y_pos change, and only on the pieces that move; the set's id and turn are read here and never handed on.
 * Pure. 🔒 lib/the-guests-room-rejoins-a-serpentine.test.ts
 */
export function relaidGuestMapTables<T extends { table_id: string; table_type: string; capacity: number; x_pos: number | null; y_pos: number | null }>(
  tables: readonly T[],
  joins: ReadonlyArray<GuestMapJoin>,
  floorRow: Record<string, unknown> | null | undefined,
): T[] {
  const by = new Map(joins.map((j) => [j.table_id, j]));
  const room = roomBoxM({ venue_width_m: num(floorRow?.venue_width_m), venue_length_m: num(floorRow?.venue_length_m) });
  const relaid = relayJoinedSets(
    tables.map((t) => ({
      table_id: t.table_id,
      table_type: t.table_type as TableType,
      capacity: t.capacity,
      link_group_id: by.get(t.table_id)?.link_group_id ?? null,
      rotation_deg: by.get(t.table_id)?.rotation_deg ?? 0,
      x_pos: t.x_pos,
      y_pos: t.y_pos,
    })),
    room,
    !room.isDefault,
  );
  if (Object.keys(relaid).length === 0) return [...tables];
  return tables.map((t) => {
    const p = relaid[t.table_id];
    return p ? { ...t, x_pos: p.x, y_pos: p.y } : t;
  });
}

/** The 3D room's data, asked from the page — the endpoint `/venue` already polls, with the guest's own key. */
export function venueSceneUrl(slug: string, token: string | null | undefined): string {
  const t = (token ?? '').trim();
  return `/api/venue-scene/${encodeURIComponent(slug)}${t ? `?t=${encodeURIComponent(t)}` : ''}`;
}
