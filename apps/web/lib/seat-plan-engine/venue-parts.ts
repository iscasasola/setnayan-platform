/**
 * lib/seat-plan-engine/venue-parts.ts — 🪑🏛 THE SIX VENUE PARTS OF THE ROOM STEP (owner, 5 Dec 2026, "Yes, approve").
 *
 * Drawing: corpus `prototypes/seat_plan_venue_parts_2026-12-05/index.html` (the Cale-Ice floor plan). Ruling:
 * DECISION_LOG 2026-12-05 "SIX VENUE PARTS IN THE SEAT PLAN'S ROOM STEP". Storage: migration
 * `20271377659809_seat_plan_venue_parts.sql` (JSONB lists + columns on `event_floor_plan`, `shape` on booths).
 *
 *   (1) hall sections   named dividers across one hall, each open or closed           `hallSectionsOf`, `sectionBounds`
 *   (2) doors           any number, Main or Service, any wall of the hall or the       `floorDoorsOf`, `doorsClash`
 *                       second room, a point along it — today's Entrance + Service
 *                       door are its first two (read, never rewritten)
 *   (3) standing table  round 0.8 m, no chairs: never a seat, never auto-seated        `standingTablesOf`
 *                       — and, the same part (owner 6 Dec 2026, "allow to add … chairs, stand tables, coffee
 *                       table (for hotels)"), a COFFEE TABLE 1.2 × 0.6 m or a loose CHAIR 0.5 m: never a seat
 *                       either (a lounge, not the seat plan's count)                    `floorPieceOf`
 *                       — a coffee table turns a quarter (7 Dec 2026), stored `rot: 90` `turnFloorPiece`
 *                       and slid in off a wall so it stays inside its room            `turnFloorPieceInRoom`
 *                       — and a dragged piece stays inside the room it is let go in   `keepFloorPieceInRoom`
 *   (4) round shapes    a booth or the dance floor is Rectangle or Round ("Across");    `partShapeOf`, `danceRaiseOf`
 *                       the dance floor can be Raised, 0.1–1 m
 *   (5) tunnel          Width 1.5–6 m, Length 2 m up to the room's depth, joined to a  `floorTunnelsOf`, `tunnelRect`
 *                       Main door, in the hall or the second room; replaces the
 *                       Entrance's Walk-through (which reads as a tunnel of the same
 *                       depth on the same door)
 *   (6) truss           an overhead frame; never blocks a table or a booth             `trussesOf`, `blocksTables`
 *
 * Coordinates: like every couple part, a part's place is PERCENT of the hall canvas (top-left origin; the second room
 * may sit outside 0–100), and sizes are METRES. Geometry below works in metres (`roomBoxM`). Pure: no React, no
 * Supabase, nothing runs on import.
 */
import { roomBoxM } from './geometry';
import type { PlanDoorKind } from './plan';
import { nearestWall, type PlanWall } from './walls';

// ── Limits (the drawing's own numbers) ──────────────────────────────────────

/** A standing (cocktail) table: round, this many metres across. Fixed size. */
export const STANDING_TABLE_M = 0.8;
/** A door's width along its wall. */
export const DOOR_WIDTH_M = { min: 1, max: 4, standard: 2 } as const;
/** A tunnel's width across and its shortest length ("shorter than that is a door"). Its longest is the room's depth. */
export const TUNNEL_M = { minWidth: 1.5, maxWidth: 6, minLength: 2, standardWidth: 3, standardLength: 6 } as const;
/** The shipped Walk-through had no width of its own; it carries over at the narrowest tunnel. */
export const LEGACY_WALKTHROUGH_WIDTH_M = TUNNEL_M.minWidth;
/** A raised dance floor's height. */
export const DANCE_HEIGHT_M = { min: 0.1, max: 1, standard: 0.3 } as const;
/** A section of the hall is at least this wide. */
export const SECTION_MIN_M = 2;
/** The truss's standard size, until the stylist sends theirs. */
export const TRUSS_STANDARD_M = { w: 6, l: 6 } as const;
/** How many of each a plan may hold (the migration's CHECKs). */
export const VENUE_PART_MAX = { doors: 40, tunnels: 40, standing: 200, trusses: 20, dividers: 12 } as const;

/**
 * 🏪 How many booths and signs one plan holds: ONE number each, read by the editor's ＋ (`addBooth`, `addSign`), the
 * save (`saveBooths`, `saveSigns`, via `parseBoothsPayload`) and the venue's bars (`landHallBars`), so the screen can
 * never make more than the save takes (8 Dec 2026: Cale-Ice's 21 booths met a hidden 12, and every save was lost).
 * 40 booths = the doors' cap: a 43 m hall's walls (~115 m) take 40 booths of a few metres each. Signs stay 24.
 * No table CHECK holds these; the supplier's cocktail RPCs cap the foyer alone at 16, inside this.
 */
export const FLOOR_BOOTHS_MAX = 40;
export const FLOOR_SIGNS_MAX = 24;
/** The plan's own words when the ＋ is pressed at the cap, and when a save carries too many (a co-host added too). */
export const BOOTHS_AT_CAP_WORDS = `A plan holds up to ${FLOOR_BOOTHS_MAX} booths. Remove one to add another.`;
export const BOOTHS_OVER_CAP_WORDS = `This plan has more than ${FLOOR_BOOTHS_MAX} booths. Remove one, then save again.`;
export const SIGNS_AT_CAP_WORDS = `A plan holds up to ${FLOOR_SIGNS_MAX} signs. Remove one to add another.`;
export const SIGNS_OVER_CAP_WORDS = `This plan has more than ${FLOOR_SIGNS_MAX} signs. Remove one, then save again.`;
/** A save the server refused for a reason the host can act on; `message` is the plan's own words, said as a failure. */
export class FloorSaveRefused extends Error {}

// ── Types ───────────────────────────────────────────────────────────────────

/** The hall, or the second room (the shipped "Cocktail area", named by the couple — the Foyer at Cale-Ice). */
export type VenueRoomKey = 'hall' | 'second';
export type PartShape = 'rect' | 'round';

/** A door: the engine's PlanDoor (`at` = percent along its wall, left→right / top→bottom) plus its room and width. */
export type VenueDoor = {
  id: string;
  kind: PlanDoorKind;
  room: VenueRoomKey;
  wall: PlanWall;
  at: number;
  /** Metres along the wall; null = the standard width. */
  widthM: number | null;
};

export type HallDivider = { id: string; /** percent across the hall, left → right */ at: number; open: boolean };
/** Names run left to right, one more than the dividers. */
export type HallSections = { dividers: HallDivider[]; names: string[] };

/** 🛋 What a free-standing piece is (owner 6 Dec 2026): a standing (cocktail) table, a coffee table, or a loose chair.
 *  All three are the one stored list (`standing_tables`); a piece with no kind is a standing table (every one saved
 *  before 6 Dec). None is ever a seat: the plan's seats are its tables' chairs. */
export type FloorPieceKind = 'standing' | 'coffee' | 'chair';
/** 🔄 How a piece stands: 0 = as `FLOOR_PIECES` draws it (a coffee table the long way across), 90 = a quarter turn
 *  (the long way down the room). Stored only when 90, so an unturned piece is stored exactly as before. */
export type FloorPieceTurn = 0 | 90;
export type StandingTable = { id: string; x: number; y: number; kind?: FloorPieceKind; rot?: FloorPieceTurn };

/** Each piece's size in metres and its shape, unturned. A coffee table is the long way across. */
export const FLOOR_PIECES: Readonly<Record<FloorPieceKind, { label: string; w: number; l: number; shape: PartShape; hint: string }>> = {
  standing: { label: 'Standing table', w: STANDING_TABLE_M, l: STANDING_TABLE_M, shape: 'round', hint: 'm across · no chairs' },
  coffee: { label: 'Coffee table', w: 1.2, l: 0.6, shape: 'rect', hint: 'm · for a lounge' },
  chair: { label: 'Chair', w: 0.5, l: 0.5, shape: 'rect', hint: 'm · a loose chair' },
};
const FLOOR_PIECE_KINDS: readonly FloorPieceKind[] = ['standing', 'coffee', 'chair'];
export const isFloorPieceKind = (v: unknown): v is FloorPieceKind => FLOOR_PIECE_KINDS.includes(v as FloorPieceKind);
const kindOf = (v: unknown): FloorPieceKind => (isFloorPieceKind(v) ? v : 'standing');
/** 🔄 A piece turns when a quarter turn changes the floor it takes: a rectangle longer one way (the coffee table, owner
 *  6 Dec 2026 "Still open: turning a coffee table"). A round standing table never; a chair is square and has one way
 *  to face in every view (its back to the stage), so it stays as it is. */
export function floorPieceTurns(t: Pick<StandingTable, 'kind'>): boolean {
  const p = FLOOR_PIECES[kindOf(t.kind)];
  return p.shape === 'rect' && p.w !== p.l;
}
/**
 * A piece's kind, its size and its shape — a piece saved with no kind (or an unknown one) is a standing table. `w` is
 * across the room and `l` down it AS IT STANDS: a turned coffee table is 0.6 × 1.2 m. Every reader of a piece's floor
 * (the 2D layer, the no-overlap check, Auto arrange, the 3D and the A3 print) takes its size from here, so a turn is
 * one fact read everywhere.
 */
export function floorPieceOf(
  t: Pick<StandingTable, 'kind' | 'rot'>,
): { kind: FloorPieceKind; rot: FloorPieceTurn } & (typeof FLOOR_PIECES)[FloorPieceKind] {
  const kind = kindOf(t.kind);
  const p = FLOOR_PIECES[kind];
  return t.rot === 90 && floorPieceTurns({ kind }) ? { kind, rot: 90, ...p, w: p.l, l: p.w } : { kind, rot: 0, ...p };
}
/** The piece a quarter turn later (a turned one turns back). A piece that does not turn comes back as it was. */
export function turnFloorPiece(t: StandingTable): StandingTable {
  if (!floorPieceTurns(t)) return t;
  if (t.rot !== 90) return { ...t, rot: 90 };
  const back: StandingTable = { id: t.id, x: t.x, y: t.y };
  if (t.kind) back.kind = t.kind;
  return back;
}
/**
 * 🔄 The turn as the dock makes it: a quarter turn, with the piece slid just enough that its turned floor stays inside
 * the room it stands in (the hall, or the second room when its centre is there), the way a booth slides inward as it
 * grows (`keepPartInRoom`). Without it a coffee table against the back wall, turned 0.6 × 1.2 m, pokes 0.3 m through
 * the wall. A piece well inside turns exactly where it stands; one standing in neither room turns where it stands.
 */
export function turnFloorPieceInRoom(rooms: VenueRooms, t: StandingTable): StandingTable {
  const next = turnFloorPiece(t);
  const { w: W, d: D } = rooms.box;
  if (next === t || !(W > 0 && D > 0)) return next;
  const R = roomHoldingPiece(rooms, t);
  return R ? slidePieceInto(rooms, next, R) : next;
}
/**
 * 🧱 A DRAGGED PIECE NEVER LEAVES ITS ROOM (7 Dec 2026, the seat-plan audit's U16: the drag only held a piece to the
 * board's -80..180 % band, so a standing table, a coffee table or a chair could be let go half through a wall, or in
 * the gap beside a foyer narrower than the hall — in no room at all). The room it is dropped in is the one its centre
 * is in, the hall or the second room; a centre in neither goes to the nearer of the two. Then it slides in just enough
 * that its floor as it stands (`floorPieceOf`, turned or not) is inside that room's walls — the turn's own slide
 * (`turnFloorPieceInRoom`), so a piece crosses from the hall to the foyer whole and never stops astride the wall.
 * A piece well inside keeps its place to the last digit. 🔒 lib/seat-plan-engine/the-venue-layout-comes-back.test.ts
 */
export function keepFloorPieceInRoom(rooms: VenueRooms, t: StandingTable): StandingTable {
  const { w: W, d: D } = rooms.box;
  if (!(W > 0 && D > 0)) return t;
  return slidePieceInto(rooms, t, roomHoldingPiece(rooms, t) ?? nearerRoom(rooms, t));
}
/** The room a piece's centre stands in — the hall first (a shared wall belongs to it), then the second room — or null. */
function roomHoldingPiece(rooms: VenueRooms, t: Pick<StandingTable, 'x' | 'y'>): RectM | null {
  const xm = (t.x / 100) * rooms.box.w;
  const ym = (t.y / 100) * rooms.box.d;
  const holds = (R: RectM | null): R is RectM => R !== null && xm >= R.x && xm <= R.x + R.w && ym >= R.y && ym <= R.y + R.h;
  return holds(rooms.hall) ? rooms.hall : holds(rooms.second) ? rooms.second : null;
}
/** For a centre in no room: the room whose walls are nearer (the hall on a tie). */
function nearerRoom(rooms: VenueRooms, t: Pick<StandingTable, 'x' | 'y'>): RectM {
  const xm = (t.x / 100) * rooms.box.w;
  const ym = (t.y / 100) * rooms.box.d;
  const off = (R: RectM) => Math.hypot(Math.max(R.x - xm, 0, xm - (R.x + R.w)), Math.max(R.y - ym, 0, ym - (R.y + R.h)));
  return rooms.second && off(rooms.second) < off(rooms.hall) ? rooms.second : rooms.hall;
}
/** Slide a piece just enough that its floor is inside `R` (centred in it when the room is narrower than the piece). */
function slidePieceInto(rooms: VenueRooms, t: StandingTable, R: RectM): StandingTable {
  const { w: W, d: D } = rooms.box;
  const xm = (t.x / 100) * W;
  const ym = (t.y / 100) * D;
  const p = floorPieceOf(t);
  const slide = (at: number, lo: number, span: number, half: number) =>
    span < 2 * half ? lo + span / 2 : Math.min(lo + span - half, Math.max(lo + half, at));
  const nx = slide(xm, R.x, R.w, p.w / 2);
  const ny = slide(ym, R.y, R.h, p.l / 2);
  // Only a side that moved is rewritten, so a piece well inside keeps its stored place to the last digit.
  return nx === xm && ny === ym ? t : { ...t, ...(nx !== xm ? { x: (nx / W) * 100 } : {}), ...(ny !== ym ? { y: (ny / D) * 100 } : {}) };
}
/** The same piece on the same floor: one place and one turn (a turned piece takes other floor, even unmoved). */
export function floorPieceUnmoved(was: StandingTable, now: StandingTable): boolean {
  return was.id === now.id && was.x === now.x && was.y === now.y && floorPieceOf(was).rot === floorPieceOf(now).rot;
}

/** 'in' = inside its door's room; 'out' = outside it (a door the hall shares with the second room: in that room). */
export type TunnelSide = 'in' | 'out';
/** The way a tunnel is walked: down the page ('y', from a top / bottom wall) or across it ('x', from a side wall). */
export type TunnelAlong = 'x' | 'y';
/**
 * 🚇 A tunnel stands on a Main door (`doorId`), or — dragged off every door (owner 8 Dec 2026: *"the tunnel doesn't
 * move … or free move to a space"*) — FREE: `doorId` null and `free` its centre (canvas percent, like a standing
 * table) and the way it is walked. A free tunnel keeps its `side`, so it stands the same way again on the next door.
 */
export type Tunnel = {
  id: string;
  doorId: string | null;
  side: TunnelSide;
  widthM: number;
  lengthM: number;
  free?: { x: number; y: number; along: TunnelAlong };
};

export type TrussFrom = 'standard' | 'stylist';
export type Truss = { id: string; x: number; y: number; widthM: number; lengthM: number; from: TrussFrom };

/** A box in metres (top-left + size). */
export type RectM = { x: number; y: number; w: number; h: number };
/** A circle in metres (centre + radius). */
export type CircleM = { cx: number; cy: number; r: number };
export type ShapeM = ({ kind: 'rect' } & RectM) | ({ kind: 'circle' } & CircleM);

// ── Small parsers ───────────────────────────────────────────────────────────

const WALLS: ReadonlySet<string> = new Set(['top', 'right', 'bottom', 'left']);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
};
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
/** Half-metre step — the editor's size step. */
export const halfM = (v: number) => Math.round(v * 2) / 2;
const id = (v: unknown, fallback: string) => (typeof v === 'string' && v.length > 0 && v.length <= 64 ? v : fallback);
/** A list stored as JSONB, or JSON text posted by a form. Anything else → null ("not saved"). */
function listOf(raw: unknown): unknown[] | null {
  if (typeof raw === 'string') {
    try {
      return listOf(JSON.parse(raw));
    } catch {
      return null;
    }
  }
  return Array.isArray(raw) ? raw : null;
}
/** Canvas percent for a part's place: the second room may sit outside the hall (the cocktail_x band). */
const pctPlace = (v: unknown, fallback: number) => clamp(num(v) ?? fallback, -80, 180);
/** A stored turn in degrees that is an odd quarter (90, 270, -90 …): the piece stands the other way. */
const isQuarterTurn = (v: unknown) => {
  const n = num(v);
  return n !== null && Math.abs(((n % 180) + 180) % 180 - 90) < 1e-9;
};

// ── (4) Round shapes + the raised dance floor ───────────────────────────────

export function partShapeOf(v: unknown): PartShape {
  return v === 'round' ? 'round' : 'rect';
}

/** The dance floor's raise: null = flat. Height on the 0.1 m step, inside 0.1–1 m. */
export function danceRaiseOf(fp: { dance_raised?: boolean | null; dance_height_m?: number | string | null }): number | null {
  if (!fp.dance_raised) return null;
  const h = num(fp.dance_height_m) ?? DANCE_HEIGHT_M.standard;
  return clamp(Math.round(h * 10) / 10, DANCE_HEIGHT_M.min, DANCE_HEIGHT_M.max);
}

// ── (2) Doors ───────────────────────────────────────────────────────────────

function parseDoor(raw: unknown, i: number): VenueDoor | null {
  if (!isObj(raw)) return null;
  const wall = typeof raw.wall === 'string' && WALLS.has(raw.wall) ? (raw.wall as PlanWall) : null;
  const at = num(raw.at);
  if (!wall || at === null) return null;
  const w = num(raw.width_m ?? raw.widthM);
  return {
    id: id(raw.id, `door-${i + 1}`),
    kind: raw.kind === 'service' ? 'service' : 'main',
    room: raw.room === 'second' ? 'second' : 'hall',
    wall,
    at: clamp(Math.round(at * 10) / 10, 0, 100),
    widthM: w === null ? null : clamp(halfM(w), DOOR_WIDTH_M.min, DOOR_WIDTH_M.max),
  };
}

/** The saved doors list, or null when the plan never saved one (it then reads as today's two doors). */
export function parseDoors(raw: unknown): VenueDoor[] | null {
  const list = listOf(raw);
  if (!list) return null;
  return list
    .slice(0, VENUE_PART_MAX.doors)
    .map(parseDoor)
    .filter((d): d is VenueDoor => d !== null);
}

/** A door dropped anywhere lands on the nearest wall of the hall, at the point along it — UNCLAMPED, so a carried-over
 *  door is drawn exactly where the plan's Entrance always pointed. */
function legacyDoorAt(x: number, y: number): { wall: PlanWall; at: number } {
  const wall = nearestWall(x, y);
  return { wall, at: clamp(Math.round((wall === 'top' || wall === 'bottom' ? x : y) * 10) / 10, 0, 100) };
}

/** The legacy-door ids: a plan that never saved a list reads its Entrance and Service door under these. */
export const LEGACY_DOOR_ID = { entrance: 'entrance', service: 'service' } as const;

type LegacyDoorFields = {
  entrance_enabled: boolean;
  entrance_x: number;
  entrance_y: number;
  entrance_width_m?: number | null;
  service_entrance_enabled: boolean;
  service_entrance_x: number;
  service_entrance_y: number;
  service_entrance_width_m?: number | null;
};

/**
 * THE ONE READER of a plan's doors. A saved list wins (even an empty one: the couple removed every door). A plan
 * that never saved one reads as it always drew: the Entrance (a Main door) and the Service door, on the hall's
 * nearest wall, at their own widths.
 */
export function floorDoorsOf(fp: LegacyDoorFields & { doors?: unknown }): VenueDoor[] {
  const saved = parseDoors(fp.doors);
  if (saved) return saved;
  const out: VenueDoor[] = [];
  const widthOf = (w: number | null | undefined) =>
    w == null || !Number.isFinite(Number(w)) ? null : clamp(halfM(Number(w)), DOOR_WIDTH_M.min, DOOR_WIDTH_M.max);
  if (fp.entrance_enabled) {
    out.push({ id: LEGACY_DOOR_ID.entrance, kind: 'main', room: 'hall', ...legacyDoorAt(fp.entrance_x, fp.entrance_y), widthM: widthOf(fp.entrance_width_m) });
  }
  if (fp.service_entrance_enabled) {
    out.push({
      id: LEGACY_DOOR_ID.service,
      kind: 'service',
      room: 'hall',
      ...legacyDoorAt(fp.service_entrance_x, fp.service_entrance_y),
      widthM: widthOf(fp.service_entrance_width_m),
    });
  }
  return out;
}

export function doorWidthM(d: Pick<VenueDoor, 'widthM'>): number {
  return d.widthM ?? DOOR_WIDTH_M.standard;
}

/** The room rects in metres: the hall at the origin, the second room where the couple docked it. */
export type VenueRooms = { hall: RectM; second: RectM | null; box: { w: number; d: number } };

export function venueRoomsOf(fp: {
  venue_width_m?: number | null;
  venue_length_m?: number | null;
  cocktail_enabled?: boolean;
  cocktail_x?: number;
  cocktail_y?: number;
  cocktail_w?: number;
  cocktail_h?: number;
}): VenueRooms {
  const box = roomBoxM(fp);
  const second =
    fp.cocktail_enabled && fp.cocktail_x != null && fp.cocktail_y != null && fp.cocktail_w != null && fp.cocktail_h != null
      ? {
          x: ((fp.cocktail_x - fp.cocktail_w / 2) / 100) * box.w,
          y: ((fp.cocktail_y - fp.cocktail_h / 2) / 100) * box.d,
          w: (fp.cocktail_w / 100) * box.w,
          h: (fp.cocktail_h / 100) * box.d,
        }
      : null;
  return { hall: { x: 0, y: 0, w: box.w, h: box.d }, second, box: { w: box.w, d: box.d } };
}

export function roomRectOf(rooms: VenueRooms, room: VenueRoomKey): RectM | null {
  return room === 'second' ? rooms.second : rooms.hall;
}

const horizontal = (w: PlanWall) => w === 'top' || w === 'bottom';

/** A wall's length in metres. */
export function wallLengthM(rooms: VenueRooms, d: Pick<VenueDoor, 'room' | 'wall'>): number {
  const R = roomRectOf(rooms, d.room);
  if (!R) return 0;
  return horizontal(d.wall) ? R.w : R.h;
}

/** A door's centre in metres, on its wall. */
export function doorCentreM(rooms: VenueRooms, d: Pick<VenueDoor, 'room' | 'wall' | 'at'>): { x: number; y: number } | null {
  const R = roomRectOf(rooms, d.room);
  if (!R) return null;
  const t = d.at / 100;
  if (d.wall === 'top') return { x: R.x + t * R.w, y: R.y };
  if (d.wall === 'bottom') return { x: R.x + t * R.w, y: R.y + R.h };
  if (d.wall === 'left') return { x: R.x, y: R.y + t * R.h };
  return { x: R.x + R.w, y: R.y + t * R.h };
}

/** The door's span along its wall, metres from the wall's start. */
function doorSpan(rooms: VenueRooms, d: VenueDoor): [number, number] {
  const len = wallLengthM(rooms, d);
  const c = (d.at / 100) * len;
  const half = doorWidthM(d) / 2;
  return [c - half, c + half];
}

/**
 * Door spacing (the drawing's "It stops at the corner or at the next door"): a door fits inside its wall, and two
 * doors on the same wall of the same room never overlap. Returns the reason in the editor's words, or null.
 */
export function doorsClash(rooms: VenueRooms, doors: readonly VenueDoor[], d: VenueDoor): string | null {
  const len = wallLengthM(rooms, d);
  if (len <= 0) return 'That room is not on the plan.';
  const w = doorWidthM(d);
  if (w > len) return 'The door is wider than that wall.';
  const [a, b] = doorSpan(rooms, d);
  if (a < -0.01 || b > len + 0.01) return 'It stops at the corner.';
  for (const o of doors) {
    if (o.id === d.id || o.room !== d.room || o.wall !== d.wall) continue;
    const [oa, ob] = doorSpan(rooms, o);
    if (a < ob - 0.01 && oa < b - 0.01) return 'It stops at the next door.';
  }
  return null;
}

/** Move a door along its wall by metres (a half-metre step); null when it would clash. */
export function moveDoorAlong(rooms: VenueRooms, doors: readonly VenueDoor[], d: VenueDoor, deltaM: number): VenueDoor | null {
  const len = wallLengthM(rooms, d);
  if (len <= 0) return null;
  const next = { ...d, at: Math.round((((d.at / 100) * len + deltaM) / len) * 1000) / 10 };
  return doorsClash(rooms, doors, next) ? null : next;
}

/** "＋ Door": a Main door on the hall's bottom (front) wall, at the first free half metre from the middle out. */
export function addVenueDoor(rooms: VenueRooms, doors: readonly VenueDoor[], newId: string): VenueDoor | null {
  for (const wall of ['bottom', 'top', 'left', 'right'] as const) {
    const len = wallLengthM(rooms, { room: 'hall', wall });
    if (len < DOOR_WIDTH_M.standard) continue;
    const mid = len / 2;
    for (let k = 0; k <= len * 2; k++) {
      const off = (k % 2 === 0 ? 1 : -1) * Math.ceil(k / 2) * 0.5;
      const at = ((mid + off) / len) * 100;
      if (at < 0 || at > 100) continue;
      const d: VenueDoor = { id: newId, kind: 'main', room: 'hall', wall, at: Math.round(at * 10) / 10, widthM: DOOR_WIDTH_M.standard };
      if (!doorsClash(rooms, doors, d)) return d;
    }
  }
  return null;
}

/**
 * 🚇 EVERY FREE SPOT FOR A NEW HALL DOOR — each wall, half a metre at a time, from its middle outward (the order
 * `addVenueDoor` tries them). A tunnel added where no door is free stands its door at the spot with the most clear floor
 * (owner 6 Dec 2026: *"if there are no doors add a tunnel on an open space"*), so the caller weighs them all.
 */
export function freeDoorSpots(rooms: VenueRooms, doors: readonly VenueDoor[], newId: string): VenueDoor[] {
  const out: VenueDoor[] = [];
  for (const wall of ['bottom', 'top', 'left', 'right'] as const) {
    const len = wallLengthM(rooms, { room: 'hall', wall });
    if (len < DOOR_WIDTH_M.standard) continue;
    const mid = len / 2;
    for (let k = 0; k <= len * 2; k++) {
      const off = (k % 2 === 0 ? 1 : -1) * Math.ceil(k / 2) * 0.5;
      const at = ((mid + off) / len) * 100;
      if (at < 0 || at > 100) continue;
      const d: VenueDoor = { id: newId, kind: 'main', room: 'hall', wall, at: Math.round(at * 10) / 10, widthM: DOOR_WIDTH_M.standard };
      if (!doorsClash(rooms, doors, d)) out.push(d);
    }
  }
  return out;
}

/**
 * A hall door on the wall the second room is docked against opens into that room (the Foyer's doors at Cale-Ice).
 * Such a door's tunnel may stand on either side.
 */
export function doorIsShared(rooms: VenueRooms, d: VenueDoor): boolean {
  const S = rooms.second;
  if (!S || d.room !== 'hall') return false;
  const c = doorCentreM(rooms, d);
  if (!c) return false;
  const w = doorWidthM(d) / 2;
  const eps = 0.26;
  if (d.wall === 'bottom') return Math.abs(S.y - c.y) < eps && c.x - w >= S.x - eps && c.x + w <= S.x + S.w + eps;
  if (d.wall === 'top') return Math.abs(S.y + S.h - c.y) < eps && c.x - w >= S.x - eps && c.x + w <= S.x + S.w + eps;
  if (d.wall === 'left') return Math.abs(S.x + S.w - c.x) < eps && c.y - w >= S.y - eps && c.y + w <= S.y + S.h + eps;
  return Math.abs(S.x - c.x) < eps && c.y - w >= S.y - eps && c.y + w <= S.y + S.h + eps;
}

/**
 * The legacy columns a doors list writes back (so every reader of entrance_* / service_entrance_* keeps drawing the
 * same doors): the first Main door of the hall is the Entrance, the first Service door of the hall the Service door.
 * Points are percent of the hall canvas.
 */
export function legacyDoorColumns(
  doors: readonly VenueDoor[],
  tunnels: readonly Tunnel[],
): {
  entrance_enabled: boolean;
  entrance_x?: number;
  entrance_y?: number;
  entrance_kind: 'door' | 'tunnel';
  entrance_depth_m?: number;
  entrance_width_m?: number | null;
  service_entrance_enabled: boolean;
  service_entrance_x?: number;
  service_entrance_y?: number;
  service_entrance_width_m?: number | null;
} {
  const pt = (d: VenueDoor) =>
    d.wall === 'top' ? { x: d.at, y: 0 } : d.wall === 'bottom' ? { x: d.at, y: 100 } : d.wall === 'left' ? { x: 0, y: d.at } : { x: 100, y: d.at };
  const main = doors.find((d) => d.kind === 'main' && d.room === 'hall');
  const service = doors.find((d) => d.kind === 'service' && d.room === 'hall');
  // Only a tunnel INSIDE the hall is the shipped inward Walk-through; one standing in the second room is not.
  const tunnel = main ? tunnels.find((t) => t.doorId === main.id && t.side === 'in') : undefined;
  return {
    entrance_enabled: Boolean(main),
    ...(main ? { entrance_x: pt(main).x, entrance_y: pt(main).y, entrance_width_m: main.widthM } : {}),
    entrance_kind: tunnel ? 'tunnel' : 'door',
    ...(tunnel ? { entrance_depth_m: clamp(tunnel.lengthM, 1.5, 8) } : {}),
    service_entrance_enabled: Boolean(service),
    ...(service ? { service_entrance_x: pt(service).x, service_entrance_y: pt(service).y, service_entrance_width_m: service.widthM } : {}),
  };
}

// ── (5) Tunnels ─────────────────────────────────────────────────────────────

function parseTunnel(raw: unknown, i: number): Tunnel | null {
  if (!isObj(raw)) return null;
  const doorId = raw.door_id ?? raw.doorId;
  const joined = typeof doorId === 'string' && doorId.length > 0;
  // 🚇 A free tunnel (no door) says where it stands; one with neither a door nor a place is nonsense and is dropped.
  const fx = num(raw.x);
  const fy = num(raw.y);
  if (!joined && (fx === null || fy === null)) return null;
  const t: Tunnel = {
    id: id(raw.id, `tunnel-${i + 1}`),
    doorId: joined ? doorId : null,
    side: raw.side === 'out' ? 'out' : 'in',
    widthM: clamp(halfM(num(raw.width_m ?? raw.widthM) ?? TUNNEL_M.standardWidth), TUNNEL_M.minWidth, TUNNEL_M.maxWidth),
    // Stored ≥ 1.5 m: a carried-over Walk-through of 1.5 m keeps its depth when the plan is saved. A NEW length
    // below 2 m is refused by the editor's rule (`tunnelSizeProblem`), not rewritten here.
    lengthM: Math.max(LEGACY_WALKTHROUGH_WIDTH_M, halfM(num(raw.length_m ?? raw.lengthM) ?? TUNNEL_M.standardLength)),
  };
  if (!joined) t.free = { x: pctPlace(fx, 50), y: pctPlace(fy, 50), along: raw.along === 'x' ? 'x' : 'y' };
  return t;
}

/**
 * A tunnel as the floor row stores it — one shape for the editor's post, the write side and the hall's landing. A
 * tunnel on a door is stored exactly as it always was; a free one adds its place (`x`, `y`, canvas percent) and `along`.
 */
export type StoredTunnel = {
  id: string;
  door_id: string | null;
  side: TunnelSide;
  width_m: number;
  length_m: number;
  x?: number;
  y?: number;
  along?: TunnelAlong;
};
export function storedTunnelOf(t: Tunnel): StoredTunnel {
  const base: StoredTunnel = { id: t.id, door_id: t.doorId, side: t.side, width_m: t.widthM, length_m: t.lengthM };
  if (t.doorId !== null || !t.free) return base;
  const at = (v: number) => Math.round(v * 100) / 100;
  return { ...base, door_id: null, x: at(t.free.x), y: at(t.free.y), along: t.free.along };
}

export function parseTunnels(raw: unknown): Tunnel[] | null {
  const list = listOf(raw);
  if (!list) return null;
  return list
    .slice(0, VENUE_PART_MAX.tunnels)
    .map(parseTunnel)
    .filter((t): t is Tunnel => t !== null);
}

/**
 * THE ONE READER of a plan's tunnels. A saved list wins. A plan that never saved one: an Entrance set to Walk-through
 * reads as ONE tunnel of the same depth on the same door, standing inside the hall (where it always stood).
 */
export function floorTunnelsOf(fp: {
  tunnels?: unknown;
  entrance_enabled: boolean;
  entrance_kind: 'door' | 'tunnel' | string;
  entrance_depth_m: number;
}): Tunnel[] {
  const saved = parseTunnels(fp.tunnels);
  if (saved) return saved;
  if (!fp.entrance_enabled || fp.entrance_kind !== 'tunnel') return [];
  return [
    {
      id: 'tunnel-entrance',
      doorId: LEGACY_DOOR_ID.entrance,
      side: 'in',
      widthM: LEGACY_WALKTHROUGH_WIDTH_M,
      // The shipped depth (1.5–8 m) — kept as it is even under the new 2 m floor, so the plan draws the same.
      lengthM: clamp(Number(fp.entrance_depth_m) || 3, 1.5, 8),
    },
  ];
}

/** Which room a tunnel stands in. */
export function tunnelRoom(rooms: VenueRooms, door: VenueDoor, t: Pick<Tunnel, 'side'>): VenueRoomKey {
  return t.side === 'out' && doorIsShared(rooms, door) ? 'second' : door.room;
}

/** The longest a tunnel may run from this door: the depth of the room it stands in, less half a metre. */
export function tunnelMaxLengthM(rooms: VenueRooms, door: VenueDoor, t: Pick<Tunnel, 'side'>): number {
  const R = roomRectOf(rooms, tunnelRoom(rooms, door, t));
  if (!R) return 0;
  return Math.floor(((horizontal(door.wall) ? R.h : R.w) - 0.5) * 2) / 2;
}

/** Why a tunnel's size is refused, in the editor's words; null when it fits. A free tunnel fits inside one room. */
export function tunnelSizeProblem(rooms: VenueRooms, door: VenueDoor | undefined, t: Tunnel): string | null {
  if (t.doorId === null && t.free) {
    if (t.widthM < TUNNEL_M.minWidth) return `A tunnel is at least ${TUNNEL_M.minWidth} m wide.`;
    if (t.widthM > TUNNEL_M.maxWidth) return `A tunnel is up to ${TUNNEL_M.maxWidth} m wide.`;
    if (t.lengthM < TUNNEL_M.minLength) return `A tunnel is at least ${TUNNEL_M.minLength} m long. Shorter than that is a door.`;
    return roomHoldingRect(rooms, freeTunnelRect(rooms, t)) ? null : 'It stops at the wall: a tunnel stands inside one room.';
  }
  if (!door) return 'A tunnel leads to a Main door. Add a door first.';
  if (door.kind !== 'main') return 'A tunnel leads to a Main door.';
  if (t.widthM < TUNNEL_M.minWidth) return `A tunnel is at least ${TUNNEL_M.minWidth} m wide.`;
  if (t.widthM > TUNNEL_M.maxWidth) return `A tunnel is up to ${TUNNEL_M.maxWidth} m wide.`;
  if (t.lengthM < TUNNEL_M.minLength) return `A tunnel is at least ${TUNNEL_M.minLength} m long. Shorter than that is a door.`;
  const max = tunnelMaxLengthM(rooms, door, t);
  if (t.lengthM > max) return `The room is ${max + 0.5} m deep here, so this tunnel can be up to ${max} m long.`;
  return null;
}

/** The tunnel's footprint in metres: its mouth on the door, running straight away from it into the room it stands in. */
export function tunnelRect(rooms: VenueRooms, door: VenueDoor, t: Tunnel): RectM | null {
  const c = doorCentreM(rooms, door);
  if (!c) return null;
  const outward = tunnelRoom(rooms, door, t) !== door.room;
  // Inside the room: away from the wall, inward. Outside: the other way.
  if (horizontal(door.wall)) {
    const down = (door.wall === 'top') !== outward;
    return { x: c.x - t.widthM / 2, y: down ? c.y : c.y - t.lengthM, w: t.widthM, h: t.lengthM };
  }
  const right = (door.wall === 'left') !== outward;
  return { x: right ? c.x : c.x - t.lengthM, y: c.y - t.widthM / 2, w: t.lengthM, h: t.widthM };
}

/** The way a tunnel on this door is walked: across the page from a side wall, down it from a top / bottom wall. */
export function tunnelAlongOf(door: Pick<VenueDoor, 'wall'>): TunnelAlong {
  return door.wall === 'left' || door.wall === 'right' ? 'x' : 'y';
}

/** A free tunnel's footprint in metres: centred on its place, its length along the way it is walked. */
export function freeTunnelRect(rooms: VenueRooms, t: Pick<Tunnel, 'widthM' | 'lengthM'> & { free?: Tunnel['free'] }): RectM {
  const f = t.free ?? { x: 50, y: 50, along: 'y' as const };
  const cx = (f.x / 100) * rooms.box.w;
  const cy = (f.y / 100) * rooms.box.d;
  const w = f.along === 'x' ? t.lengthM : t.widthM;
  const h = f.along === 'x' ? t.widthM : t.lengthM;
  return { x: cx - w / 2, y: cy - h / 2, w, h };
}

/** The room (the hall first, then the second room) that holds a whole rectangle, or null: it pokes through a wall. */
export function roomHoldingRect(rooms: VenueRooms, r: RectM): RectM | null {
  const e = 0.01;
  const holds = (R: RectM | null): R is RectM => R !== null && r.x >= R.x - e && r.y >= R.y - e && r.x + r.w <= R.x + R.w + e && r.y + r.h <= R.y + R.h + e;
  return holds(rooms.hall) ? rooms.hall : holds(rooms.second) ? rooms.second : null;
}

/** The longest a free tunnel may be where it stands: up to the nearer wall of its room on each side, both ways. */
export function freeTunnelMaxLengthM(rooms: VenueRooms, t: Tunnel): number {
  const r = freeTunnelRect(rooms, t);
  const R = roomHoldingRect(rooms, r) ?? rooms.hall;
  const along = t.free?.along ?? 'y';
  const c = along === 'x' ? r.x + r.w / 2 : r.y + r.h / 2;
  const lo = along === 'x' ? R.x : R.y;
  const hi = along === 'x' ? R.x + R.w : R.y + R.h;
  return Math.max(0, Math.floor(2 * Math.min(c - lo, hi - c) * 2) / 2);
}

/**
 * 🚇 THE ONE READER OF WHERE A TUNNEL STANDS (owner 8 Dec 2026): on its door (`tunnelRect`, walked away from the
 * door), or free (`freeTunnelRect`). Every surface that draws or keeps clear of a tunnel reads it here — the 2D
 * editor, the no-table zones and Auto arrange, the 3D, the A3 print, the supplier's seat plan and the hall's landing —
 * so a dragged tunnel is the same tunnel everywhere. Null: its door is gone (it is not drawn).
 */
export function tunnelPlaceOf(
  rooms: VenueRooms,
  doors: readonly VenueDoor[],
  t: Tunnel,
): { rect: RectM; along: TunnelAlong; door: VenueDoor | null } | null {
  if (t.doorId === null) return t.free ? { rect: freeTunnelRect(rooms, t), along: t.free.along, door: null } : null;
  const door = doors.find((d) => d.id === t.doorId);
  const rect = door ? tunnelRect(rooms, door, t) : null;
  return door && rect ? { rect, along: tunnelAlongOf(door), door } : null;
}

// ── (1) Hall sections ───────────────────────────────────────────────────────

export function hallSectionsOf(raw: unknown): HallSections {
  let v = raw;
  if (typeof v === 'string') {
    try {
      v = JSON.parse(v);
    } catch {
      v = null;
    }
  }
  if (!isObj(v) || !Array.isArray(v.dividers)) return { dividers: [], names: [] };
  const dividers = v.dividers
    .slice(0, VENUE_PART_MAX.dividers)
    .map((d, i): HallDivider | null => {
      if (!isObj(d)) return null;
      const at = num(d.at);
      if (at === null || at <= 0 || at >= 100) return null;
      return { id: id(d.id, `divider-${i + 1}`), at: Math.round(at * 10) / 10, open: d.open !== false };
    })
    .filter((d): d is HallDivider => d !== null)
    .sort((a, b) => a.at - b.at);
  if (dividers.length === 0) return { dividers: [], names: [] };
  const given = Array.isArray(v.names) ? v.names : [];
  const names = Array.from({ length: dividers.length + 1 }, (_, i) => {
    const n = given[i];
    return typeof n === 'string' && n.trim().length > 0 ? n.trim().slice(0, 40) : `Section ${i + 1}`;
  });
  return { dividers, names };
}

/** Each section, left to right, as percent bounds across the hall. Empty when the hall has no dividers. */
export function sectionBounds(s: HallSections): Array<{ name: string; x0: number; x1: number }> {
  if (s.dividers.length === 0) return [];
  const xs = [0, ...s.dividers.map((d) => d.at), 100];
  return s.names.map((name, i) => ({ name, x0: xs[i] ?? 0, x1: xs[i + 1] ?? 100 }));
}

/** The section a point stands in (percent across the hall), or null for a hall with no sections. */
export function sectionAt(s: HallSections, xPct: number): string | null {
  const b = sectionBounds(s);
  if (b.length === 0) return null;
  return (b.find((q) => xPct >= q.x0 && xPct < q.x1) ?? b[b.length - 1])?.name ?? null;
}

/** Move a divider by metres; null when a section would be narrower than `SECTION_MIN_M`. */
export function moveDivider(s: HallSections, dividerId: string, deltaM: number, hallWidthM: number): HallSections | null {
  const i = s.dividers.findIndex((d) => d.id === dividerId);
  if (i < 0 || hallWidthM <= 0) return null;
  const minPct = (SECTION_MIN_M / hallWidthM) * 100;
  const lo = (s.dividers[i - 1]?.at ?? 0) + minPct;
  const hi = (s.dividers[i + 1]?.at ?? 100) - minPct;
  const at = Math.round(((s.dividers[i]?.at ?? 0) + (deltaM / hallWidthM) * 100) * 10) / 10;
  if (at < lo - 0.01 || at > hi + 0.01) return null;
  return { ...s, dividers: s.dividers.map((d, k) => (k === i ? { ...d, at } : d)) };
}

/** "＋ Section divider": splits the widest section in two. Null when every section is already at its narrowest. */
export function addDivider(s: HallSections, newId: string, hallWidthM: number): HallSections | null {
  if (s.dividers.length >= VENUE_PART_MAX.dividers || hallWidthM <= 0) return null;
  const bounds = s.dividers.length === 0 ? [{ name: 'Section 1', x0: 0, x1: 100 }] : sectionBounds(s);
  let wi = 0;
  bounds.forEach((b, i) => {
    const w = bounds[wi];
    if (w && b.x1 - b.x0 > w.x1 - w.x0) wi = i;
  });
  const widest = bounds[wi];
  if (!widest || ((widest.x1 - widest.x0) / 100) * hallWidthM < SECTION_MIN_M * 2) return null;
  const mid = (widest.x0 + widest.x1) / 2;
  const at = Math.round(((halfM((mid / 100) * hallWidthM) / hallWidthM) * 100) * 10) / 10;
  const dividers = [...s.dividers, { id: newId, at, open: true }].sort((a, b) => a.at - b.at);
  const names = s.dividers.length === 0 ? ['Section 1', 'Section 2'] : [...s.names.slice(0, wi + 1), `Section ${s.names.length + 1}`, ...s.names.slice(wi + 1)];
  return { dividers, names };
}

/** Remove a divider: the section to its right joins the one to its left. */
export function removeDivider(s: HallSections, dividerId: string): HallSections {
  const i = s.dividers.findIndex((d) => d.id === dividerId);
  if (i < 0) return s;
  const dividers = s.dividers.filter((_, k) => k !== i);
  if (dividers.length === 0) return { dividers: [], names: [] };
  return { dividers, names: s.names.filter((_, k) => k !== i + 1) };
}

// ── (3) Standing tables ─────────────────────────────────────────────────────

export function standingTablesOf(raw: unknown): StandingTable[] {
  const list = listOf(raw) ?? [];
  return list
    .slice(0, VENUE_PART_MAX.standing)
    .map((r, i): StandingTable | null =>
      isObj(r)
        ? {
            id: id(r.id, `standing-${i + 1}`),
            x: pctPlace(r.x, 50),
            y: pctPlace(r.y, 50),
            // Only a coffee table or a chair says what it is; a standing table stays exactly as it was stored.
            ...(r.kind === 'coffee' || r.kind === 'chair' ? { kind: r.kind } : {}),
            // 🔄 A quarter turn (any odd quarter: 90, 270, -90) is kept on a piece that turns; 0 or a half turn takes
            // the same floor as unturned and is not stored.
            ...(floorPieceTurns({ kind: kindOf(r.kind) }) && isQuarterTurn(r.rot) ? { rot: 90 as const } : {}),
          }
        : null,
    )
    .filter((t): t is StandingTable => t !== null);
}

// ── (6) Truss ───────────────────────────────────────────────────────────────

export function trussesOf(raw: unknown): Truss[] {
  const list = listOf(raw) ?? [];
  return list
    .slice(0, VENUE_PART_MAX.trusses)
    .map((r, i): Truss | null =>
      isObj(r)
        ? {
            id: id(r.id, `truss-${i + 1}`),
            x: pctPlace(r.x, 50),
            y: pctPlace(r.y, 50),
            widthM: clamp(halfM(num(r.width_m ?? r.widthM) ?? TRUSS_STANDARD_M.w), 0.5, 60),
            lengthM: clamp(halfM(num(r.length_m ?? r.lengthM) ?? TRUSS_STANDARD_M.l), 0.5, 60),
            from: r.from === 'stylist' ? 'stylist' : 'standard',
          }
        : null,
    )
    .filter((t): t is Truss => t !== null);
}

// ── What stops a table (the no-overlap rule and Lay out tables) ─────────────

/**
 * The room part kinds and whether a table keeps the walkway from them. The truss hangs OVERHEAD: tables, the dance
 * floor and booths stand under it, so it never blocks. A standing table and a tunnel take floor.
 */
export type VenuePartKind = 'standing' | 'tunnel' | 'truss' | 'door_front';
export function blocksTables(kind: VenuePartKind): boolean {
  return kind !== 'truss';
}

/** Shortest gap between two shapes (metres); 0 when they touch or overlap. A round part is a circle. */
export function shapeGapM(a: ShapeM, b: ShapeM): number {
  if (a.kind === 'circle' && b.kind === 'circle') return Math.max(0, Math.hypot(a.cx - b.cx, a.cy - b.cy) - a.r - b.r);
  if (a.kind === 'circle' || b.kind === 'circle') {
    const c = (a.kind === 'circle' ? a : b) as CircleM;
    const r = (a.kind === 'circle' ? b : a) as RectM;
    const dx = Math.max(r.x - c.cx, 0, c.cx - r.x - r.w);
    const dy = Math.max(r.y - c.cy, 0, c.cy - r.y - r.h);
    return Math.max(0, Math.hypot(dx, dy) - c.r);
  }
  const ra = a as RectM;
  const rb = b as RectM;
  const dx = Math.max(0, Math.max(ra.x, rb.x) - Math.min(ra.x + ra.w, rb.x + rb.w));
  const dy = Math.max(0, Math.max(ra.y, rb.y) - Math.min(ra.y + ra.h, rb.y + rb.h));
  return Math.hypot(dx, dy);
}

/** A part centred at a canvas percent, sized in metres, as a metre shape (a round part as its circle). */
export function shapeAtPct(
  box: { w: number; d: number },
  xPct: number,
  yPct: number,
  wM: number,
  lM: number,
  shape: PartShape,
): ShapeM {
  const cx = (xPct / 100) * box.w;
  const cy = (yPct / 100) * box.d;
  if (shape === 'round') return { kind: 'circle', cx, cy, r: wM / 2 };
  return { kind: 'rect', x: cx - wM / 2, y: cy - lM / 2, w: wM, h: lM };
}

/** The keep-clear box in front of a Main door of the hall (Lay out tables leaves it empty), metres. */
export function doorFrontRect(rooms: VenueRooms, d: VenueDoor, depthM = 2.2): RectM | null {
  const c = doorCentreM(rooms, d);
  if (!c) return null;
  const w = doorWidthM(d) + 1;
  if (d.wall === 'top') return { x: c.x - w / 2, y: c.y, w, h: depthM };
  if (d.wall === 'bottom') return { x: c.x - w / 2, y: c.y - depthM, w, h: depthM };
  if (d.wall === 'left') return { x: c.x, y: c.y - w / 2, w: depthM, h: w };
  return { x: c.x - depthM, y: c.y - w / 2, w: depthM, h: w };
}

/**
 * Everything on the floor that a seated table keeps clear of, from the six parts, in metres: standing tables, the
 * tunnels, and the floor in front of every Main door of the hall. NEVER the truss (it hangs overhead).
 */
export function venuePartObstaclesM(
  rooms: VenueRooms,
  parts: { doors: readonly VenueDoor[]; tunnels: readonly Tunnel[]; standing: readonly StandingTable[]; trusses?: readonly Truss[] },
): Array<{ kind: VenuePartKind; id: string; shape: ShapeM }> {
  const out: Array<{ kind: VenuePartKind; id: string; shape: ShapeM }> = [];
  for (const s of parts.standing) {
    const p = floorPieceOf(s);
    out.push({ kind: 'standing', id: s.id, shape: shapeAtPct(rooms.box, s.x, s.y, p.w, p.l, p.shape) });
  }
  for (const t of parts.tunnels) {
    const r = tunnelPlaceOf(rooms, parts.doors, t)?.rect;
    if (r) out.push({ kind: 'tunnel', id: t.id, shape: { kind: 'rect', ...r } });
  }
  for (const d of parts.doors) {
    if (d.kind !== 'main' || d.room !== 'hall') continue;
    const r = doorFrontRect(rooms, d);
    if (r) out.push({ kind: 'door_front', id: d.id, shape: { kind: 'rect', ...r } });
  }
  // parts.trusses: never — a truss hangs overhead (`blocksTables('truss') === false`).
  return out;
}

/** The floor row fields the six parts are read from (the stored JSON lists + the room + the second room). */
export type VenuePartsFloor = LegacyDoorFields & {
  doors?: unknown;
  tunnels?: unknown;
  standing_tables?: unknown;
  entrance_kind: string;
  entrance_depth_m: number;
  venue_width_m?: number | null;
  venue_length_m?: number | null;
  cocktail_enabled?: boolean;
  cocktail_x?: number;
  cocktail_y?: number;
  cocktail_w?: number;
  cocktail_h?: number;
};

/**
 * The six parts' no-table zones as CENTRE + SIZE in percent of the hall canvas — the shape `OracleZone` takes once
 * scaled to px (the 2D drop check `zonesFor` and Auto arrange `solveAutoLayout` both push these). A round standing
 * table rides as its bounding box (the oracle's zones are boxes). Never the truss.
 */
export function venuePartZonesPct(fp: VenuePartsFloor): Array<{ id: string; x: number; y: number; w: number; h: number; round?: boolean }> {
  const rooms = venueRoomsOf(fp);
  const obstacles = venuePartObstaclesM(rooms, {
    doors: floorDoorsOf(fp),
    tunnels: floorTunnelsOf(fp),
    standing: standingTablesOf(fp.standing_tables),
  });
  const { w: W, d: D } = rooms.box;
  return obstacles.map((o) => {
    const r: RectM =
      o.shape.kind === 'circle'
        ? { x: o.shape.cx - o.shape.r, y: o.shape.cy - o.shape.r, w: o.shape.r * 2, h: o.shape.r * 2 }
        : o.shape;
    const zone = { id: `${o.kind}-${o.id}`, x: ((r.x + r.w / 2) / W) * 100, y: ((r.y + r.h / 2) / D) * 100, w: (r.w / W) * 100, h: (r.h / D) * 100 };
    // A round part is checked as a circle (drawing § 4), never its box.
    return o.shape.kind === 'circle' ? { ...zone, round: true } : zone;
  });
}

// ── The editor's state of the six parts, and what it posts ─────────────────

/** Everything the Room step edits for the six parts, read once from the floor row. */
export type VenuePartsState = {
  doors: VenueDoor[];
  tunnels: Tunnel[];
  sections: HallSections;
  standing: StandingTable[];
  trusses: Truss[];
  danceShape: PartShape;
  /** null = flat; else the platform's height in metres. */
  danceRaiseM: number | null;
};

export function venuePartsStateOf(
  fp: VenuePartsFloor & {
    hall_sections?: unknown;
    trusses?: unknown;
    dance_shape?: unknown;
    dance_raised?: boolean | null;
    dance_height_m?: number | null;
  },
): VenuePartsState {
  return {
    doors: floorDoorsOf(fp),
    tunnels: floorTunnelsOf(fp),
    sections: hallSectionsOf(fp.hall_sections),
    standing: standingTablesOf(fp.standing_tables),
    trusses: trussesOf(fp.trusses),
    danceShape: partShapeOf(fp.dance_shape),
    danceRaiseM: danceRaiseOf({ dance_raised: fp.dance_raised ?? false, dance_height_m: fp.dance_height_m ?? null }),
  };
}

/** The fields the editor posts for the six parts (the form's strings, `venuePartsFrom`'s input) — also its base. */
export function venuePartsPostFields(s: VenuePartsState): Record<string, string> {
  return {
    doors: JSON.stringify(s.doors.map((d) => ({ id: d.id, kind: d.kind, room: d.room, wall: d.wall, at: d.at, width_m: d.widthM }))),
    tunnels: JSON.stringify(s.tunnels.map(storedTunnelOf)),
    hall_sections: JSON.stringify(s.sections),
    standing_tables: JSON.stringify(s.standing),
    trusses: JSON.stringify(s.trusses.map((t) => ({ id: t.id, x: t.x, y: t.y, width_m: t.widthM, length_m: t.lengthM, from: t.from }))),
    dance_shape: s.danceShape,
    dance_raised: s.danceRaiseM === null ? 'false' : 'true',
    dance_height_m: s.danceRaiseM === null ? '' : String(s.danceRaiseM),
  };
}

/** Only the posted fields that differ from the base the screen started from (an untouched part is never re-sent). */
export function venuePartsChanged(base: VenuePartsState, now: VenuePartsState): Record<string, string> {
  const a = venuePartsPostFields(base);
  const b = venuePartsPostFields(now);
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(b)) if (a[k] !== v) out[k] = v;
  // The raise travels as a pair.
  if ('dance_raised' in out || 'dance_height_m' in out) {
    out.dance_raised = b.dance_raised ?? 'false';
    out.dance_height_m = b.dance_height_m ?? '';
  }
  // A tunnel's door rides with it: changed doors re-send the tunnels so a dropped door drops its tunnel.
  if ('doors' in out) out.tunnels = b.tunnels ?? '[]';
  return out;
}

// ── The write side: one parser for what the editor posts ────────────────────

type Get = (key: string) => unknown;

/**
 * The six parts' columns from a posted form — written ONLY when the screen sends them (the `seatPlanSettingsFrom`
 * rule), so an older page that never draws them can never wipe a plan's doors or truss by saving its stage. When the
 * doors (or tunnels) are sent, the legacy entrance_* / service_entrance_* columns are written from them too.
 */
export function venuePartsFrom(get: Get): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const sent = (k: string) => {
    const v = get(k);
    return v !== undefined && v !== null;
  };
  let doors: VenueDoor[] | null = null;
  let tunnels: Tunnel[] | null = null;
  if (sent('doors')) {
    doors = parseDoors(get('doors')) ?? [];
    out.doors = doors.map((d) => ({ id: d.id, kind: d.kind, room: d.room, wall: d.wall, at: d.at, width_m: d.widthM }));
  }
  if (sent('tunnels')) {
    const ids = doors ? new Set(doors.filter((d) => d.kind === 'main').map((d) => d.id)) : null;
    // A tunnel stays joined to a Main door: one whose door is gone (or turned Service) goes with it. A free tunnel
    // (dragged off every door) has no door to lose and stays.
    tunnels = (parseTunnels(get('tunnels')) ?? []).filter((t) => !ids || t.doorId === null || ids.has(t.doorId));
    out.tunnels = tunnels.map(storedTunnelOf);
  }
  if (doors) Object.assign(out, legacyDoorColumns(doors, tunnels ?? []));
  if (sent('hall_sections')) {
    const s = hallSectionsOf(get('hall_sections'));
    out.hall_sections = s.dividers.length === 0 ? null : s;
  }
  if (sent('standing_tables')) out.standing_tables = standingTablesOf(get('standing_tables'));
  if (sent('trusses')) {
    out.trusses = trussesOf(get('trusses')).map((t) => ({ id: t.id, x: t.x, y: t.y, width_m: t.widthM, length_m: t.lengthM, from: t.from }));
  }
  if (sent('dance_shape')) out.dance_shape = partShapeOf(get('dance_shape'));
  if (sent('dance_raised')) {
    const raised = get('dance_raised') === 'true';
    out.dance_raised = raised;
    out.dance_height_m = raised ? danceRaiseOf({ dance_raised: true, dance_height_m: get('dance_height_m') as string }) : null;
  }
  return out;
}
