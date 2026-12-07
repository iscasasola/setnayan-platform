/**
 * 🧭 A FREE BOARD'S 3D ROOM HOLDS EVERYTHING THE COUPLE PLACED.
 *
 * A couple who never set a room size plans on the FREE board: its percent is the default 20 × 30 m box's
 * (`DEFAULT_ROOM_M`, the 2D editor's coordinate room), and the board grows past 0–100 % as they add tables — the
 * default grid alone puts a 20th table at 256 % across. The 3D room drew its floor, walls and grid at the default box,
 * so a table at 140 % stood in the dark past the room's edge (the seating lab's own "Known v1 limit").
 *
 * The fix grows the ROOM, never the layout: the 3D room becomes the smallest box that holds the default box and every
 * placed thing (each table with its walk-round clearance, the stage, the dance floor, the doors, booths, signs, objects,
 * the second room and the venue parts), and every percent is re-read against that box — so every table, chair and
 * part stands at exactly the metres it stood at before, only now on the floor and inside the walls. Nothing is
 * squeezed (the 2D print's `fitFloorTransform` shrinks a layout into its box; in 3D that would draw tables closer than
 * the couple placed them). A sized room never changes: its walls are real. Neither does a free board whose things all
 * sit inside the default box. Pure: no React, no three.js.
 */
import { tableAvoidR, roomSize, pctToWorld, venueObjectDims, BOOTH_FOOTPRINT_M } from './seating-3d';
import type { Lab3DBooth, Lab3DFloor, Lab3DFloorExtras, Lab3DSceneObject, Lab3DSign, Lab3DTable } from './seating-3d';
import { floorPieceOf, type RectM, type VenueRooms } from './seat-plan-engine/venue-parts';

type Room = { w: number; d: number };
type Placed = { xPct: number; yPct: number };

export type FreeBoardInput<B extends Placed = Lab3DBooth, G extends Placed = Placed> = {
  floor: Lab3DFloor;
  tables: readonly Lab3DTable[];
  floorExtras: Lab3DFloorExtras;
  sceneObjects: readonly Lab3DSceneObject[];
  booths: readonly B[];
  signs: readonly Lab3DSign[];
  ghostBooths: readonly G[];
};

export type FreeBoard3D<B extends Placed = Lab3DBooth, G extends Placed = Placed> = {
  /** The room the 3D draws — the default box, or the grown one. */
  room: Room;
  /** True when the room grew past the default box (every percent below is re-read against it). */
  grown: boolean;
  /**
   * 📐 The box the 2D plan draws (its room wall, `[data-seat-room-wall]`) in this 3D world: the default box's size, and
   * where its centre now stands. A grown room's origin is its own centre, so the default box sits off it. The 2D ↔ 3D
   * glide lands on this box (`RoomGlide`'s `planBox`), and shared-room positions are sent relative to its centre (the
   * guest's /venue never grows, so its world is this box's).
   */
  box: { w: number; d: number; centre: { x: number; z: number } };
  floor: Lab3DFloor;
  tables: Lab3DTable[];
  floorExtras: Lab3DFloorExtras;
  sceneObjects: Lab3DSceneObject[];
  booths: B[];
  signs: Lab3DSign[];
  ghostBooths: G[];
};

/** Things sitting this little past the default box (a percent of rounding) do not grow the room. */
const SLACK_PCT = 0.5;

/** The percent box (of the default room) a placed thing needs, grown into `b`. */
function holdM(b: { x0: number; x1: number; y0: number; y1: number }, room: Room, xPct: number, yPct: number, halfWM: number, halfDM: number) {
  const hx = (halfWM / room.w) * 100;
  const hy = (halfDM / room.d) * 100;
  b.x0 = Math.min(b.x0, xPct - hx);
  b.x1 = Math.max(b.x1, xPct + hx);
  b.y0 = Math.min(b.y0, yPct - hy);
  b.y1 = Math.max(b.y1, yPct + hy);
}

/**
 * The 3D room of a plan, and its things re-read against it. A sized room (or a free board that fits its default box)
 * comes back exactly as given — the same objects — with the room `roomSize` always gave.
 */
export function freeBoard3D<B extends Placed, G extends Placed>(input: FreeBoardInput<B, G>): FreeBoard3D<B, G> {
  const { floor } = input;
  const room0 = roomSize(floor);
  const same: FreeBoard3D<B, G> = {
    room: room0,
    grown: false,
    box: { w: room0.w, d: room0.d, centre: { x: 0, z: 0 } },
    floor,
    tables: input.tables as Lab3DTable[],
    floorExtras: input.floorExtras,
    sceneObjects: input.sceneObjects as Lab3DSceneObject[],
    booths: input.booths as B[],
    signs: input.signs as Lab3DSign[],
    ghostBooths: input.ghostBooths as G[],
  };
  const sized = floor.venueWidthM != null && floor.venueLengthM != null && floor.venueWidthM > 0 && floor.venueLengthM > 0;
  if (sized) return same;

  const b = { x0: 0, x1: 100, y0: 0, y1: 100 };
  const holdPct = (xPct: number, yPct: number, wPct: number, hPct: number) => {
    b.x0 = Math.min(b.x0, xPct - wPct / 2);
    b.x1 = Math.max(b.x1, xPct + wPct / 2);
    b.y0 = Math.min(b.y0, yPct - hPct / 2);
    b.y1 = Math.max(b.y1, yPct + hPct / 2);
  };
  for (const t of input.tables) {
    // The walker's own clearance ring (`tableAvoidR`, ≥ 2 m — `contentBounds`' margin): its chairs and a guest walking
    // round them stand on the floor too.
    const r = Math.max(2, tableAvoidR(t));
    holdM(b, room0, t.xPct, t.yPct, r, r);
  }
  holdPct(floor.stage.xPct, floor.stage.yPct, floor.stage.wPct, floor.stage.hPct);
  if (floor.dance.enabled) holdPct(floor.dance.xPct, floor.dance.yPct, floor.dance.wPct, floor.dance.hPct);
  // A door stands ON its wall: its own point, never a margin past it (or every board with a door would grow).
  if (floor.entrance.enabled) holdPct(floor.entrance.xPct, floor.entrance.yPct, 0, 0);
  const ex = input.floorExtras;
  if (ex.cocktailEnabled) holdPct(ex.cocktailX, ex.cocktailY, ex.cocktailW, ex.cocktailH);
  if (ex.serviceEntranceEnabled) holdPct(ex.serviceEntranceX, ex.serviceEntranceY, 0, 0);
  for (const o of input.sceneObjects) {
    const d = venueObjectDims(o.kind);
    const r = Math.max(d.w, d.d) / 2 + 0.5;
    holdM(b, room0, o.xPct, o.yPct, r, r);
  }
  const boothR = Math.max(BOOTH_FOOTPRINT_M.w, BOOTH_FOOTPRINT_M.d) / 2 + 0.5;
  for (const x of input.booths) holdM(b, room0, x.xPct, x.yPct, boothR, boothR);
  for (const x of input.ghostBooths) holdM(b, room0, x.xPct, x.yPct, boothR, boothR);
  for (const x of input.signs) holdM(b, room0, x.xPct, x.yPct, 0.5, 0.5);
  const vp = floor.venueParts;
  if (vp) {
    for (const s of vp.parts.standing) {
      const p = floorPieceOf(s);
      holdM(b, room0, s.x, s.y, p.w / 2 + 0.5, p.l / 2 + 0.5);
    }
    for (const t of vp.parts.trusses) holdM(b, room0, t.x, t.y, t.widthM / 2, t.lengthM / 2);
  }

  const grown = b.x0 < -SLACK_PCT || b.y0 < -SLACK_PCT || b.x1 > 100 + SLACK_PCT || b.y1 > 100 + SLACK_PCT;
  if (!grown) return same;

  const spanX = b.x1 - b.x0;
  const spanY = b.y1 - b.y0;
  const room: Room = { w: (room0.w * spanX) / 100, d: (room0.d * spanY) / 100 };
  const X = (p: number) => ((p - b.x0) * 100) / spanX;
  const Y = (p: number) => ((p - b.y0) * 100) / spanY;
  const W = (p: number) => (p * 100) / spanX;
  const D = (p: number) => (p * 100) / spanY;
  const at = <T extends Placed>(t: T): T => ({ ...t, xPct: X(t.xPct), yPct: Y(t.yPct) });

  // The venue parts' rooms are metres on the default box: the hall (and the second room) keep their size and move by
  // the box's growth, so a door's `at` along its wall, a tunnel and a section — all read off those rooms — follow.
  let venueParts = vp ?? null;
  if (vp) {
    const dx = (-b.x0 / 100) * room0.w;
    const dy = (-b.y0 / 100) * room0.d;
    const move = (r: RectM): RectM => ({ ...r, x: r.x + dx, y: r.y + dy });
    const rooms: VenueRooms = { hall: move(vp.rooms.hall), second: vp.rooms.second ? move(vp.rooms.second) : null, box: { w: room.w, d: room.d } };
    venueParts = {
      rooms,
      parts: {
        ...vp.parts,
        standing: vp.parts.standing.map((s) => ({ ...s, x: X(s.x), y: Y(s.y) })),
        trusses: vp.parts.trusses.map((t) => ({ ...t, x: X(t.x), y: Y(t.y) })),
      },
    };
  }

  return {
    room,
    grown: true,
    // The default box's own centre (50 %, 50 % of it), re-read like every other point.
    box: { w: room0.w, d: room0.d, centre: pctToWorld(X(50), Y(50), room) },
    floor: {
      ...floor,
      stage: { xPct: X(floor.stage.xPct), yPct: Y(floor.stage.yPct), wPct: W(floor.stage.wPct), hPct: D(floor.stage.hPct) },
      entrance: { ...floor.entrance, xPct: X(floor.entrance.xPct), yPct: Y(floor.entrance.yPct) },
      dance: { ...floor.dance, xPct: X(floor.dance.xPct), yPct: Y(floor.dance.yPct), wPct: W(floor.dance.wPct), hPct: D(floor.dance.hPct) },
      venueParts,
    },
    tables: input.tables.map(at),
    floorExtras: {
      ...ex,
      serviceEntranceX: X(ex.serviceEntranceX),
      serviceEntranceY: Y(ex.serviceEntranceY),
      cocktailX: X(ex.cocktailX),
      cocktailY: Y(ex.cocktailY),
      cocktailW: W(ex.cocktailW),
      cocktailH: D(ex.cocktailH),
    },
    sceneObjects: input.sceneObjects.map(at),
    booths: input.booths.map(at),
    signs: input.signs.map(at),
    ghostBooths: input.ghostBooths.map(at),
  };
}
