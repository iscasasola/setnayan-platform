/**
 * lib/supplier-cocktail-room.ts — 🍸 THE SUPPLIER'S COCKTAIL EDITOR SHOWS THE FOYER, AND CANNOT MOVE IT (7 Dec 2026).
 *
 * The couple's seat plan lets the second room (the cocktail area — the "Foyer" at Cale-Ice) sit OUTSIDE the hall: a
 * foyer below the hall's front wall lives at y past 100 % of the hall (Cale-Ice sample: hall 54 × 18 m, foyer 54 × 8 m,
 * `cocktail_y` ≈ 122, `cocktail_h` ≈ 44). The supplier's editor drew its canvas as the hall alone (`aspectRatio` of the
 * hall, `overflow-hidden`), so that whole foyer — the room and every booth in it — was clipped out of sight.
 *
 * This frames the canvas on the hall AND the cocktail room together, the way the A3 print grows its page to everything
 * drawn (`lib/seating-pdf.ts`, minX/minY/maxX/maxY), and reads the parts the couple drew there through the seat plan's
 * own engine (`lib/seat-plan-engine/venue-parts.ts`): the doors, the free-standing pieces with their kind, each booth's
 * shape. Read-only — the owner, 6 Dec 2026: *"rooms are locked by venue"*; nothing here moves a room.
 *
 * Coordinates: like every couple part, a place is PERCENT of the hall (top-left origin), a size METRES. The frame maps
 * hall percent → canvas percent. Pure: no React, no Supabase.
 */
import {
  doorCentreM,
  doorWidthM,
  floorPieceOf,
  parseDoors,
  partShapeOf,
  standingTablesOf,
  venueRoomsOf,
  type FloorPieceKind,
  type PartShape,
  type VenueDoor,
  type VenueRooms,
} from '@/lib/seat-plan-engine/venue-parts';
import { roomBoxM } from '@/lib/seat-plan-engine/geometry';
import { PLACE_PCT, clampPlacePct } from '@/lib/floor-plan-row';
import { partSizeOf } from '@/lib/seat-plan-part-size';

type Venue = { width_m: number | null; length_m: number | null };
type RoomBox = { x: number; y: number; w: number; h: number };

/** The canvas: the hall (0–100) and the cocktail room, in hall percent, and the canvas's own width ÷ height. */
export type CocktailFrame = { minX: number; minY: number; maxX: number; maxY: number; aspect: number };

/** The hall's own width ÷ length — the 4 : 3 board when the couple has not set a room size (as the editor always drew). */
export function hallAspectOf(venue: Venue): number {
  return venue.width_m && venue.length_m && venue.width_m > 0 && venue.length_m > 0 ? venue.width_m / venue.length_m : 4 / 3;
}

/**
 * The frame: the hall, grown to hold the cocktail room and every placed point (a sign, a standing piece) that lies
 * outside it, so nothing the couple placed is clipped. Points are held to the room band (-80..180) first.
 */
export function cocktailFrameOf(input: {
  venue: Venue;
  cocktail: RoomBox;
  points?: ReadonlyArray<{ x: number | null; y: number | null }>;
}): CocktailFrame {
  let minX = 0;
  let minY = 0;
  let maxX = 100;
  let maxY = 100;
  const grow = (x0: number, y0: number, x1: number, y1: number) => {
    if (![x0, y0, x1, y1].every(Number.isFinite)) return;
    minX = Math.min(minX, x0);
    minY = Math.min(minY, y0);
    maxX = Math.max(maxX, x1);
    maxY = Math.max(maxY, y1);
  };
  const c = input.cocktail;
  grow(c.x - c.w / 2, c.y - c.h / 2, c.x + c.w / 2, c.y + c.h / 2);
  for (const p of input.points ?? []) {
    if (p.x === null || p.y === null) continue;
    const x = clampPlacePct(p.x);
    const y = clampPlacePct(p.y);
    grow(x, y, x, y);
  }
  const aspect = hallAspectOf(input.venue) * ((maxX - minX) / (maxY - minY));
  return { minX, minY, maxX, maxY, aspect };
}

/** Hall percent → canvas percent (a place). */
export const frameLeft = (f: CocktailFrame, x: number) => ((x - f.minX) / (f.maxX - f.minX)) * 100;
export const frameTop = (f: CocktailFrame, y: number) => ((y - f.minY) / (f.maxY - f.minY)) * 100;
/** Hall percent → canvas percent (a size). */
export const frameWidth = (f: CocktailFrame, w: number) => (w / (f.maxX - f.minX)) * 100;
export const frameHeight = (f: CocktailFrame, h: number) => (h / (f.maxY - f.minY)) * 100;
/** A pointer's travel across the canvas (canvas percent) → the same travel on the plan (hall percent). */
export const planDX = (f: CocktailFrame, dxCanvas: number) => (dxCanvas / 100) * (f.maxX - f.minX);
export const planDY = (f: CocktailFrame, dyCanvas: number) => (dyCanvas / 100) * (f.maxY - f.minY);

/** Where a dragged sign may go: inside the frame and the room band (the event_floor_signs CHECK). */
export function signInFrame(f: CocktailFrame, x: number, y: number): { x: number; y: number } {
  return {
    x: Math.max(Math.max(f.minX, PLACE_PCT.min), Math.min(Math.min(f.maxX, PLACE_PCT.max), x)),
    y: Math.max(Math.max(f.minY, PLACE_PCT.min), Math.min(Math.min(f.maxY, PLACE_PCT.max), y)),
  };
}

/**
 * Where a new sign starts: just below the room, as it always did — unless that is off the canvas (a foyer below the
 * hall has nothing under it), then just inside the room's bottom edge. Never outside the frame.
 */
export function newSignSpot(f: CocktailFrame, room: RoomBox): { x: number; y: number } {
  const below = room.y + room.h / 2 + 4;
  const y = below <= Math.min(f.maxY, PLACE_PCT.max) ? below : room.y + room.h / 2 - Math.min(4, room.h / 4);
  return signInFrame(f, room.x, y);
}

/** The rooms in metres, for the engine's door and piece geometry (the default board when the room is not sized). */
function roomsFor(venue: Venue, cocktail: RoomBox) {
  return venueRoomsOf({
    venue_width_m: venue.width_m,
    venue_length_m: venue.length_m,
    cocktail_enabled: true,
    cocktail_x: cocktail.x,
    cocktail_y: cocktail.y,
    cocktail_w: cocktail.w,
    cocktail_h: cocktail.h,
  });
}

/** A door as the supplier's canvas draws it: its centre on its wall and its width along it, in hall percent. */
export type CocktailDoor = { id: string; kind: 'main' | 'service'; room: 'hall' | 'second'; x: number; y: number; horizontal: boolean; span: number };

/**
 * The saved doors (`event_floor_plan.doors`), read by the engine's own parser. NULL = a plan that never saved a door
 * list: its doors are the old Entrance / Service columns, which this editor already draws as before (the entrance
 * marker), so none is added here.
 */
export function cocktailDoorsOf(raw: unknown, venue: Venue, cocktail: RoomBox): CocktailDoor[] {
  return doorsDrawnOf(parseDoors(raw) ?? [], roomsFor(venue, cocktail));
}

/**
 * Doors the engine has already read, on their rooms, as the supplier's canvas draws them. The one drawing of a door
 * for both supplier maps: this foyer editor and the read-only seat plan (`lib/supplier-seat-plan.ts`, 8 Dec 2026).
 */
export function doorsDrawnOf(doors: readonly VenueDoor[], rooms: VenueRooms): CocktailDoor[] {
  const { w: W, d: D } = rooms.box;
  return doors.flatMap((d) => {
    const c = doorCentreM(rooms, d);
    if (!c) return [];
    const horizontal = d.wall === 'top' || d.wall === 'bottom';
    const span = horizontal ? (doorWidthM(d) / W) * 100 : (doorWidthM(d) / D) * 100;
    return [{ id: d.id, kind: d.kind, room: d.room, x: (c.x / W) * 100, y: (c.y / D) * 100, horizontal, span }];
  });
}

/** A free-standing piece (standing table · coffee table · chair) as drawn: its centre and its footprint, in hall percent. */
export type CocktailPiece = { id: string; kind: FloorPieceKind; label: string; shape: PartShape; x: number; y: number; w: number; h: number };

/** The free-standing pieces (`event_floor_plan.standing_tables`), each at its own kind's size (`floorPieceOf`). */
export function cocktailPiecesOf(raw: unknown, venue: Venue): CocktailPiece[] {
  const box = roomBoxM({ venue_width_m: venue.width_m, venue_length_m: venue.length_m });
  return standingTablesOf(raw).map((t) => {
    const p = floorPieceOf(t);
    return { id: t.id, kind: p.kind, label: p.label, shape: p.shape, x: t.x, y: t.y, w: (p.w / box.w) * 100, h: (p.l / box.d) * 100 };
  });
}

/**
 * A booth's footprint in hall percent — its saved size, or its type's default — and its shape (a round booth is one
 * size across: `width_m`). Null when the room has no size: a metre cannot be drawn on a board with no scale.
 */
export function boothFootprintOf(
  b: { width_m?: number | null; length_m?: number | null; shape?: unknown },
  venue: Venue,
): { w: number; h: number; shape: PartShape } | null {
  const box = roomBoxM({ venue_width_m: venue.width_m, venue_length_m: venue.length_m });
  if (box.isDefault) return null;
  const shape = partShapeOf(b.shape);
  const sz = partSizeOf('booth', { w: b.width_m ?? null, l: b.length_m ?? null });
  const l = shape === 'round' ? sz.w : sz.l;
  return { w: (sz.w / box.w) * 100, h: (l / box.d) * 100, shape };
}
