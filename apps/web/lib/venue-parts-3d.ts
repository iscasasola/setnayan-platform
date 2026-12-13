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
  floorPieceOf,
  sectionBounds,
  tunnelPlaceOf,
  venuePartsStateOf,
  venueRoomsOf,
  type FloorPieceKind,
  type VenuePartsState,
  type VenueRoomKey,
  type VenueRooms,
} from '@/lib/seat-plan-engine/venue-parts';
import type { ObstacleDisc, Vec2 } from '@/lib/seating-3d';

/** The parts a 3D floor carries: the saved list plus the rooms it was placed in. */
export type VenueParts3DInput = { parts: VenuePartsState; rooms: VenueRooms };

/** Standing (cocktail) tables are bar height; a coffee table is low (owner 6 Dec 2026, "coffee table (for hotels)");
 *  a truss hangs well over the tallest guest. A loose chair is the room's own chair (`instanced-chairs`' seat). */
export const STANDING_TABLE_HEIGHT_M = 1.1;
export const COFFEE_TABLE_HEIGHT_M = 0.45;
export const TRUSS_HEIGHT_M = 4.2;
export const TUNNEL_HEIGHT_M = 2.6;
/** 🏛 A CLOSED hall divider stands as a low airwall panel: well above a seated guest's shoulder, low enough that the
 *  room's overview still sees over it into the next section (drawing 5 Dec 2026, part 1: "a line you set open or
 *  closed"). An open divider is only a dashed line on the floor. */
export const AIRWALL_HEIGHT_M = 1.2;
export const AIRWALL_THICKNESS_M = 0.12;
/** A section's name hangs this high over its section, near the back wall — clear of the stage, the heads and the
 *  backdrop, under the truss (`TRUSS_HEIGHT_M`). */
export const SECTION_SIGN_HEIGHT_M = 3.2;
/** How far in from the back wall a section's name hangs. */
export const SECTION_SIGN_INSET_M = 1;

export type Door3D = { id: string; kind: 'main' | 'service'; room: VenueRoomKey; at: Vec2; rotY: number; widthM: number };
export type Tunnel3D = { id: string; centre: Vec2; w: number; d: number; along: 'x' | 'z' };
/**
 * 🛋 A free-standing piece: a standing table, a coffee table or a loose chair (`standing_tables`, owner 6 Dec 2026).
 * Its size and shape are the engine's `floorPieceOf` — the one the 2D no-overlap check stands on — so the 3D can never
 * draw a coffee table as a bar table. `w` × `d` is its footprint in world metres (x × z); `r` is half its smaller side
 * (a round piece's radius). Never a seat: no chairs are ever drawn round it.
 */
export type Standing3D = { id: string; kind: FloorPieceKind; round: boolean; at: Vec2; w: number; d: number; r: number };
export type Truss3D = { id: string; centre: Vec2; w: number; d: number };
/**
 * 🏛 A hall section divider (drawing 5 Dec 2026, part 1): a line across the hall's full depth at world `x`, from the
 * back wall (`z0`) to the front wall (`z1`) — where 2D draws it (`venue-parts-layer.tsx`: `left: at%`, full height).
 * Open: a dashed line on the floor. Closed: a low airwall a guest cannot walk through (`venuePartObstacles3D`).
 */
export type Divider3D = { id: string; open: boolean; x: number; z0: number; z1: number };
/** A section's name over its own section (`sectionBounds`, left to right): `at` is the point it hangs over, near the
 *  back wall; `widthM` the section's width (the name never runs wider). */
export type Section3D = { name: string; at: Vec2; widthM: number };
export type VenueParts3D = {
  doors: Door3D[];
  tunnels: Tunnel3D[];
  standing: Standing3D[];
  trusses: Truss3D[];
  dividers: Divider3D[];
  sections: Section3D[];
};

const EMPTY: VenueParts3D = { doors: [], tunnels: [], standing: [], trusses: [], dividers: [], sections: [] };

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
    doors.push({ id: d.id, kind: d.kind, room: d.room, at: mToWorld(rooms, room, c.x, c.y), rotY, widthM: doorWidthM(d) * (rotY ? sz : sx) });
  }

  const tunnels: Tunnel3D[] = [];
  for (const t of parts.tunnels) {
    // 🚇 On its door or free (`tunnelPlaceOf`, the one reader): the 3D stands it where the 2D drew it.
    const place = tunnelPlaceOf(rooms, parts.doors, t);
    if (!place) continue;
    const r = place.rect;
    tunnels.push({
      id: t.id,
      centre: mToWorld(rooms, room, r.x + r.w / 2, r.y + r.h / 2),
      w: r.w * sx,
      d: r.h * sz,
      // The walk runs straight away from its door (`tunnelPlaceOf`): across a top / bottom wall's room, along z; from a
      // side wall, along x. Never from which side is longer — a short, wide tunnel (6 × 2 m) is still walked lengthways.
      along: place.along === 'x' ? 'x' : 'z',
    });
  }

  const standing: Standing3D[] = parts.standing.map((s) => {
    // The whole piece goes in (never only its kind), so whatever the engine reads off it — its size today, a turn
    // tomorrow — the 3D follows with no edit here.
    const p = floorPieceOf(s);
    const round = p.shape === 'round';
    const w = round ? p.w * Math.min(sx, sz) : p.w * sx;
    const d = round ? p.w * Math.min(sx, sz) : p.l * sz;
    return { id: s.id, kind: p.kind, round, at: pctToWorld(s.x, s.y, room), w, d, r: Math.min(w, d) / 2 };
  });

  const trusses: Truss3D[] = parts.trusses.map((t) => ({
    id: t.id,
    centre: pctToWorld(t.x, t.y, room),
    w: t.widthM * sx,
    d: t.lengthM * sz,
  }));

  // (1) Sections: a divider's `at` and a section's bounds are percent across the HALL (never the canvas), so they are
  // read through the hall's own box in metres — the same box every door and tunnel above stands on.
  const H = rooms.hall;
  const acrossHall = (pct: number) => H.x + (pct / 100) * H.w;
  const dividers: Divider3D[] = parts.sections.dividers.map((dv) => {
    const back = mToWorld(rooms, room, acrossHall(dv.at), H.y);
    const front = mToWorld(rooms, room, acrossHall(dv.at), H.y + H.h);
    return { id: dv.id, open: dv.open, x: back.x, z0: back.z, z1: front.z };
  });
  const inset = Math.min(SECTION_SIGN_INSET_M, H.h / 2);
  const sections: Section3D[] = sectionBounds(parts.sections).map((b) => ({
    name: b.name,
    at: mToWorld(rooms, room, (acrossHall(b.x0) + acrossHall(b.x1)) / 2, H.y + inset),
    widthM: ((b.x1 - b.x0) / 100) * H.w * sx,
  }));

  return { doors, tunnels, standing, trusses, dividers, sections };
}

/** An OPEN divider's dashes down the floor (dash and gap in metres): each dash's centre `z` and length, from the back
 *  wall to the front — the 2D plan's dashed line, laid on the 3D floor. Pure, so the scene only draws them. */
export const DIVIDER_DASH_M = { dash: 0.5, gap: 0.35 } as const;
export function dividerDashes3D(dv: Divider3D): Array<{ z: number; len: number }> {
  const lo = Math.min(dv.z0, dv.z1);
  const span = Math.abs(dv.z1 - dv.z0);
  const { dash, gap } = DIVIDER_DASH_M;
  const n = Math.max(1, Math.floor((span + gap) / (dash + gap)));
  // Centred along the hall, so both walls end on the same short margin.
  const used = n * dash + (n - 1) * gap;
  const start = lo + Math.max(0, (span - used) / 2);
  return Array.from({ length: n }, (_, i) => ({ z: start + i * (dash + gap) + Math.min(dash, span) / 2, len: Math.min(dash, span) }));
}

/** A door frame's two posts, in world metres (the frame `venue-parts-3d.tsx` draws: ± half its width along the wall). */
export function doorPosts3D(d: Door3D): [Vec2, Vec2] {
  const h = d.widthM / 2;
  return d.rotY
    ? [
        { x: d.at.x, z: d.at.z - h },
        { x: d.at.x, z: d.at.z + h },
      ]
    : [
        { x: d.at.x - h, z: d.at.z },
        { x: d.at.x + h, z: d.at.z },
      ];
}

/** A piece's footprint as discs (with a body's clearance): one for a round piece; along a rectangle's long side, enough
 *  discs that each covers its own slice corner to corner — so a guest never walks through a coffee table's end. */
function pieceDiscs(s: Standing3D, bodyR: number): ObstacleDisc[] {
  if (s.round) return [{ c: s.at, r: s.r + bodyR }];
  const long = Math.max(s.w, s.d);
  const short = Math.min(s.w, s.d);
  const n = Math.max(1, Math.ceil(long / short - 1e-9));
  const step = long / n;
  const r = Math.hypot(step, short) / 2 + bodyR;
  return Array.from({ length: n }, (_, i) => {
    const u = -long / 2 + step * (i + 0.5);
    return { c: s.w >= s.d ? { x: s.at.x + u, z: s.at.z } : { x: s.at.x, z: s.at.z + u }, r };
  });
}

/** A closed airwall's discs: this big, this far apart along it — closer than two radii, so no gap opens between two
 *  of them for a walker to slip through. */
export const AIRWALL_DISC_R = 0.15;
export const AIRWALL_DISC_STEP_M = 0.25;

/**
 * What a walking guest steps around: each free-standing piece at its own footprint (with a body's clearance), each
 * door frame's two posts, each tunnel's two side walls, and each CLOSED airwall along the hall's whole depth (an open
 * divider is a line on the floor, walked over). The truss is overhead and never an obstacle (drawing § 6: "never blocks
 * tables" — nor people).
 */
export function venuePartObstacles3D(p: VenueParts3D, bodyR = 0.3): ObstacleDisc[] {
  const out: ObstacleDisc[] = p.standing.flatMap((s) => pieceDiscs(s, bodyR));
  // The posts are thin (0.1 m): a small disc each, so the door's mouth between them stays open.
  for (const d of p.doors) for (const c of doorPosts3D(d)) out.push({ c, r: 0.2 });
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
  for (const dv of p.dividers) {
    if (dv.open) continue;
    const len = dv.z1 - dv.z0;
    const steps = Math.max(1, Math.ceil(Math.abs(len) / AIRWALL_DISC_STEP_M));
    for (let i = 0; i <= steps; i++) out.push({ c: { x: dv.x, z: dv.z0 + (i / steps) * len }, r: AIRWALL_DISC_R });
  }
  return out;
}

/**
 * 🚪 Whether a CLOSED airwall stands between two points: the straight walk from `a` to `b` crosses a closed divider's
 * line inside the hall's depth. An open divider never does; a walk that passes the line outside the hall (through the
 * second room) does not either.
 */
export function walledApart(p: VenueParts3D, a: Vec2, b: Vec2): boolean {
  return p.dividers.some((dv) => crossesAirwall(dv, a, b));
}

/** Whether the straight walk from `a` to `b` crosses this divider as a CLOSED airwall, inside the hall's depth. */
function crossesAirwall(dv: Divider3D, a: Vec2, b: Vec2): boolean {
  if (dv.open || (a.x - dv.x) * (b.x - dv.x) >= 0) return false;
  const z = a.z + ((dv.x - a.x) / (b.x - a.x)) * (b.z - a.z);
  return z >= Math.min(dv.z0, dv.z1) && z <= Math.max(dv.z0, dv.z1);
}

/** How far short of a closed airwall a walk the guest steers themselves stops: the wall's own discs and a body. */
export const AIRWALL_STOP_M = AIRWALL_DISC_R + 0.3;

/**
 * 🚪 Where a walk the guest steers themselves ends (a tap on the floor, "Walk to this booth", a tap on the dance floor):
 * at `b` — unless a closed airwall stands between, and then on `a`'s own side of the first wall on the straight line,
 * `gapM` short of it (or at `a`, when the guest already stands that close). The walk's steering (`steerPath`) only
 * pushes a path off nearby discs; it cannot route round a wall the hall's whole depth, so handed a point past one it
 * walks straight through. Returns `b` itself (the same object) whenever nothing is in the way. Pure.
 */
export function stopShortOfAirwall(p: VenueParts3D, a: Vec2, b: Vec2, gapM = AIRWALL_STOP_M): Vec2 {
  let first: Divider3D | null = null;
  for (const dv of p.dividers) {
    if (!crossesAirwall(dv, a, b)) continue;
    if (!first || Math.abs(dv.x - a.x) < Math.abs(first.x - a.x)) first = dv;
  }
  if (!first) return b;
  const t = (first.x - Math.sign(b.x - a.x) * gapM - a.x) / (b.x - a.x);
  if (t <= 0) return { x: a.x, z: a.z };
  return { x: a.x + t * (b.x - a.x), z: a.z + t * (b.z - a.z) };
}

/**
 * 🚪 Where a walk to `target` comes in. The room's entrance — unless a closed airwall stands between the two (a guest
 * seated in Quezon 3 with the wall to Quezon 2 shut cannot walk through it): then the door of the target's own side of
 * the wall that is nearest the target, a Main door of the hall before a Service door, before a door of the second room.
 * With no door on that side the entrance stands (the walk is honest that there is no way in). Pure: every 3D room's
 * walk-in starts here, so none of them sends a guest through a wall it draws.
 */
export function walkInFrom(p: VenueParts3D, entrance: Vec2, target: Vec2): Vec2 {
  if (!walledApart(p, entrance, target)) return entrance;
  const open = p.doors.filter((d) => !walledApart(p, d.at, target));
  const rank = (d: Door3D) => (d.room === 'hall' ? 0 : 2) + (d.kind === 'main' ? 0 : 1);
  const best = open
    .slice()
    .sort((x, y) => rank(x) - rank(y) || Math.hypot(x.at.x - target.x, x.at.z - target.z) - Math.hypot(y.at.x - target.x, y.at.z - target.z))[0];
  return best ? best.at : entrance;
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
  entrance_width_m?: number | null;
  service_entrance_enabled?: boolean;
  service_entrance_x?: number;
  service_entrance_y?: number;
  service_entrance_width_m?: number | null;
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
