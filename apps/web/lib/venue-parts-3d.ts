/**
 * 🏛 THE SIX VENUE PARTS, IN THE 3D ROOM (owner 5 Dec 2026, drawing `seat_plan_venue_parts_2026-12-05`):
 * "the 3D view draws what 2D saves". Pure: the saved parts (`VenuePartsState`, read once through the engine's
 * `venuePartsStateOf`) become world-space pieces (metres, origin the room centre, the same linear map as every
 * table: `pctToWorld`). The scene (`app/_components/plan3d/venue-parts-3d.tsx`) only draws what this returns,
 * so a 2D save and the 3D room can never disagree about where a door or a standing table is.
 */
// The engine modules directly (not `lib/seating-3d`): that file reads `venuePartObstacles3D` from here, so a value
// import back would be a cycle.
import { pctToWorldM as pctToWorld } from '@/lib/seat-plan-engine/geometry';
import {
  doorCentreM,
  doorWidthM,
  STANDING_TABLE_M,
  tunnelRect,
  venuePartsStateOf,
  venueRoomsOf,
  type VenuePartsState,
  type VenueRooms,
} from '@/lib/seat-plan-engine/venue-parts';
import type { ObstacleDisc, Vec2 } from '@/lib/seating-3d';

/** The parts a 3D floor carries: the saved list plus the rooms it was placed in. */
export type VenueParts3DInput = { parts: VenuePartsState; rooms: VenueRooms };

/** Standing (cocktail) tables are bar height; a truss hangs well over the tallest guest. */
export const STANDING_TABLE_HEIGHT_M = 1.1;
export const TRUSS_HEIGHT_M = 4.2;
export const TUNNEL_HEIGHT_M = 2.6;

export type Door3D = { id: string; kind: 'main' | 'service'; at: Vec2; rotY: number; widthM: number };
export type Tunnel3D = { id: string; centre: Vec2; w: number; d: number; along: 'x' | 'z' };
export type Standing3D = { id: string; at: Vec2; r: number };
export type Truss3D = { id: string; centre: Vec2; w: number; d: number };
export type VenueParts3D = { doors: Door3D[]; tunnels: Tunnel3D[]; standing: Standing3D[]; trusses: Truss3D[] };

const EMPTY: VenueParts3D = { doors: [], tunnels: [], standing: [], trusses: [] };

/** Hall metres (origin the hall's top-left) → world metres. */
function mToWorld(rooms: VenueRooms, room: { w: number; d: number }, xM: number, yM: number): Vec2 {
  return pctToWorld((xM / rooms.box.w) * 100, (yM / rooms.box.d) * 100, room);
}

/** Every venue part as a world-space piece. No parts (an older floor, the demo room) → nothing. */
export function venueParts3D(input: VenueParts3DInput | null | undefined, room: { w: number; d: number }): VenueParts3D {
  if (!input) return EMPTY;
  const { parts, rooms } = input;
  const sx = room.w / rooms.box.w;
  const sz = room.d / rooms.box.d;

  const doors: Door3D[] = [];
  for (const d of parts.doors) {
    const c = doorCentreM(rooms, d);
    if (!c) continue;
    // A door on a top / bottom wall spans x; on a side wall it spans z (the frame turns a quarter).
    const rotY = d.wall === 'left' || d.wall === 'right' ? Math.PI / 2 : 0;
    doors.push({ id: d.id, kind: d.kind, at: mToWorld(rooms, room, c.x, c.y), rotY, widthM: doorWidthM(d) * (rotY ? sz : sx) });
  }

  const byId = new Map(parts.doors.map((d) => [d.id, d]));
  const tunnels: Tunnel3D[] = [];
  for (const t of parts.tunnels) {
    const door = byId.get(t.doorId);
    const r = door ? tunnelRect(rooms, door, t) : null;
    if (!r) continue;
    tunnels.push({
      id: t.id,
      centre: mToWorld(rooms, room, r.x + r.w / 2, r.y + r.h / 2),
      w: r.w * sx,
      d: r.h * sz,
      // The walk runs along the tunnel's long side.
      along: r.w >= r.h ? 'x' : 'z',
    });
  }

  const standing: Standing3D[] = parts.standing.map((s) => ({
    id: s.id,
    at: pctToWorld(s.x, s.y, room),
    r: (STANDING_TABLE_M / 2) * Math.min(sx, sz),
  }));

  const trusses: Truss3D[] = parts.trusses.map((t) => ({
    id: t.id,
    centre: pctToWorld(t.x, t.y, room),
    w: t.widthM * sx,
    d: t.lengthM * sz,
  }));

  return { doors, tunnels, standing, trusses };
}

/**
 * What a walking guest steps around: each standing table (with a body's clearance) and each tunnel's two side walls.
 * The truss is overhead and never an obstacle (drawing § 6: "never blocks tables" — nor people).
 */
export function venuePartObstacles3D(p: VenueParts3D, bodyR = 0.3): ObstacleDisc[] {
  const out: ObstacleDisc[] = p.standing.map((s) => ({ c: s.at, r: s.r + bodyR }));
  for (const t of p.tunnels) {
    // A row of small discs down each side wall: the walk goes through the middle, never through a wall.
    const len = t.along === 'x' ? t.w : t.d;
    const half = (t.along === 'x' ? t.d : t.w) / 2;
    const steps = Math.max(2, Math.ceil(len / 0.5));
    for (let i = 0; i <= steps; i++) {
      const u = -len / 2 + (i / steps) * len;
      for (const side of [-half, half]) {
        out.push({ c: t.along === 'x' ? { x: t.centre.x + u, z: t.centre.z + side } : { x: t.centre.x + side, z: t.centre.z + u }, r: 0.12 });
      }
    }
  }
  return out;
}

/**
 * The parts a 3D floor carries, read from the saved plan row. A plan that never saved any venue part returns null,
 * so its 3D room stays exactly as it was (its Entrance and Walk-through keep their own meshes).
 */
export function savedVenueParts(fp: {
  doors?: unknown;
  tunnels?: unknown;
  hall_sections?: unknown;
  standing_tables?: unknown;
  trusses?: unknown;
  dance_shape?: string | null;
  dance_raised?: boolean | null;
  dance_height_m?: number | null;
  venue_width_m?: number | null;
  venue_length_m?: number | null;
  entrance_enabled?: boolean;
  entrance_x?: number;
  entrance_y?: number;
  entrance_kind?: string;
  entrance_depth_m?: number;
  service_entrance_enabled?: boolean;
  service_entrance_x?: number;
  service_entrance_y?: number;
  cocktail_enabled?: boolean;
  cocktail_x?: number;
  cocktail_y?: number;
  cocktail_w?: number;
  cocktail_h?: number;
}): VenueParts3DInput | null {
  const listed = (v: unknown) => Array.isArray(v) && v.length > 0;
  const saved = fp.doors != null || fp.tunnels != null || listed(fp.standing_tables) || listed(fp.trusses) || fp.hall_sections != null;
  if (!saved) return null;
  return { parts: venuePartsStateOf(fp as Parameters<typeof venuePartsStateOf>[0]), rooms: venueRoomsOf(fp) };
}
