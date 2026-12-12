/**
 * 🧱 ROOM PARTS STAY INSIDE THE ROOM AND NEVER OVERLAP (controller ruling 10 Dec 2026 on the owner-approved seat plan
 * redesign, part 3): a room part (the stage, the dance floor, a booth — the bar, the buffet, the cake table — a sized
 * sign or speakers, a standing table, a coffee table, a chair, a tunnel) that is dragged or resized
 *   · into a wall stops at the wall;
 *   · into another part stops at that part's edge. Two parts may TOUCH (owner 6 Dec 2026: "for room, no gaps are needed
 *     from wall and other room"); they never overlap.
 *
 * Pure: no React, no Supabase, nothing runs on import. It works in METRES on the engine's own shapes (`ShapeM`: a box
 * by its top-left corner and size, or a circle by its centre and radius) and the engine's own rooms (`VenueRooms`: the
 * hall at the origin, the second room where the couple docked it). A part's stored place is percent of the hall canvas
 * and its size metres (`venue-parts.ts` header); `shapeAtPct` turns one into a `ShapeM`, and `obstaclesFromZones` turns
 * the editor's no-table zones (`zonesFor`, px on the canvas) into the other parts, so no second model of a part exists.
 *
 * ROTATION. No room part turns freely today: the stage, the dance floor and the second room have no facing; a booth has
 * none either; a coffee table turns only a quarter, and `floorPieceOf` already hands back its size as it stands (w and l
 * swapped), so a turned piece is just a box of other proportions here. A sign's `rotation_deg` is the way its arrow
 * points; its footprint is checked unturned everywhere (`fixtureZonesFor`). So the rule handles boxes and circles,
 * not turned boxes. If a free turn ever lands, this file is where its footprint is added.
 *
 * WHAT DOES NOT COUNT AS ANOTHER PART: the truss hangs overhead (`blocksTables('truss') === false`; the dance floor
 * stands under it), the second room is a ROOM a part may stand in, a door is part of its wall, and the floor in front
 * of a door is a keep-clear for tables, not a part. The caller leaves them out (`obstaclesFromZones` does).
 *
 * LEGACY OVERLAP. A part that already overlaps another when it is picked up (a plan saved before this rule) is never
 * stuck to it and never jumps off it: the parts it overlaps at its start are passed through, so it can be dragged out.
 * Once apart, they count again on the next step.
 *
 * 🔒 lib/room-parts-stay-inside.test.ts
 */
import type { OracleZone } from './seating';
import type { RectM, ShapeM, VenueRooms } from './seat-plan-engine/venue-parts';

/** Another part the moving one may not overlap: its id (said back when it stops there) and its floor in metres. */
export type RoomPartObstacle = { id: string; shape: ShapeM };
/** Why a move or a resize did not reach what the hand asked for: a wall, another part (`partId`), or nothing. */
export type RoomPartStop = { stop: 'wall' | 'part' | null; partId: string | null };
export type RoomPartResult = { shape: ShapeM } & RoomPartStop;

/** Within this many metres two edges count as touching, not overlapping (float drift from percent ↔ metres). */
const TOUCH_EPS_M = 1e-6;
/** A contact is found to within this many metres (a tenth of a millimetre: far under a drawn pixel). */
const CONTACT_TOL_M = 1e-4;

// ── Shapes ──────────────────────────────────────────────────────────────────

/** A shape's centre, in metres. */
export function centreOfShape(s: ShapeM): { x: number; y: number } {
  return s.kind === 'circle' ? { x: s.cx, y: s.cy } : { x: s.x + s.w / 2, y: s.y + s.h / 2 };
}
/** The same shape with its centre here. */
function placeAt(s: ShapeM, x: number, y: number): ShapeM {
  return s.kind === 'circle' ? { ...s, cx: x, cy: y } : { ...s, x: x - s.w / 2, y: y - s.h / 2 };
}
/** Half its size across (x) and down (y). */
function halfOf(s: ShapeM): { hx: number; hy: number } {
  return s.kind === 'circle' ? { hx: s.r, hy: s.r } : { hx: s.w / 2, hy: s.h / 2 };
}

/**
 * Do two parts OVERLAP? Touching is not overlapping (owner 6 Dec 2026: parts keep no gap from each other). A round part
 * is its circle, never its box's corners (`round-parts-are-circles.test.ts`).
 */
export function partsOverlap(a: ShapeM, b: ShapeM): boolean {
  if (a.kind === 'circle' && b.kind === 'circle') return Math.hypot(a.cx - b.cx, a.cy - b.cy) < a.r + b.r - TOUCH_EPS_M;
  if (a.kind === 'circle' || b.kind === 'circle') {
    const c = a.kind === 'circle' ? a : (b as Extract<ShapeM, { kind: 'circle' }>);
    const r = (a.kind === 'circle' ? b : a) as Extract<ShapeM, { kind: 'rect' }>;
    const dx = Math.max(r.x - c.cx, 0, c.cx - (r.x + r.w));
    const dy = Math.max(r.y - c.cy, 0, c.cy - (r.y + r.h));
    // Touching the box's inside wall is still inside: a centre in the box always overlaps.
    return Math.hypot(dx, dy) < c.r - TOUCH_EPS_M;
  }
  const ra = a as RectM;
  const rb = b as RectM;
  const ox = Math.min(ra.x + ra.w, rb.x + rb.w) - Math.max(ra.x, rb.x);
  const oy = Math.min(ra.y + ra.h, rb.y + rb.h) - Math.max(ra.y, rb.y);
  return ox > TOUCH_EPS_M && oy > TOUCH_EPS_M;
}

// ── Rooms ───────────────────────────────────────────────────────────────────

const hasWalls = (rooms: VenueRooms) => rooms.box.w > 0 && rooms.box.d > 0;
const pointIn = (R: RectM, x: number, y: number) => x >= R.x && x <= R.x + R.w && y >= R.y && y <= R.y + R.h;

/**
 * The room a part belongs to when its centre is here: the hall first (a shared wall is the hall's), then the second
 * room; a centre in neither goes to the nearer one (the hall on a tie). The same choice a dragged floor piece makes
 * (`keepFloorPieceInRoom`), so a part crosses from the hall to the foyer whole and never stops astride the wall.
 */
export function roomForCentre(rooms: VenueRooms, x: number, y: number): RectM {
  if (pointIn(rooms.hall, x, y)) return rooms.hall;
  if (rooms.second && pointIn(rooms.second, x, y)) return rooms.second;
  const off = (R: RectM) => Math.hypot(Math.max(R.x - x, 0, x - (R.x + R.w)), Math.max(R.y - y, 0, y - (R.y + R.h)));
  return rooms.second && off(rooms.second) < off(rooms.hall) ? rooms.second : rooms.hall;
}

/** Is the whole part inside one of the rooms (to the touch)? */
function insideSomeRoom(rooms: VenueRooms, s: ShapeM): boolean {
  const { x, y } = centreOfShape(s);
  const { hx, hy } = halfOf(s);
  const e = TOUCH_EPS_M;
  const holds = (R: RectM | null) => R !== null && x - hx >= R.x - e && x + hx <= R.x + R.w + e && y - hy >= R.y - e && y + hy <= R.y + R.h + e;
  return holds(rooms.hall) || holds(rooms.second);
}

/**
 * Slide a part just enough that it is inside `R` — flush on the wall it was pushed into. On a side where the part is
 * bigger than the room it is centred (it can be nowhere better). A part already inside keeps its place exactly.
 */
function slideInto(s: ShapeM, R: RectM): ShapeM {
  const { x, y } = centreOfShape(s);
  const { hx, hy } = halfOf(s);
  const keep = (at: number, lo: number, span: number, half: number) =>
    span < 2 * half ? lo + span / 2 : Math.min(lo + span - half, Math.max(lo + half, at));
  const nx = keep(x, R.x, R.w, hx);
  const ny = keep(y, R.y, R.h, hy);
  return nx === x && ny === y ? s : placeAt(s, nx, ny);
}

// ── The sweep: how far a part travels before it touches another ─────────────

/** The first part (of `blockers`) the shape overlaps, or null. */
function firstHit(s: ShapeM, blockers: readonly RoomPartObstacle[]): RoomPartObstacle | null {
  for (const b of blockers) if (partsOverlap(s, b.shape)) return b;
  return null;
}

/**
 * Travel from `from` towards `to` (centres, metres) and stop where the part first touches a blocker. Sampled no coarser
 * than the thinnest thing in the way, so a fast drag never passes THROUGH a thin part, then the contact is found by
 * halving to a tenth of a millimetre. Returns the furthest free centre and what stopped it.
 */
function sweep(
  s: ShapeM,
  from: { x: number; y: number },
  to: { x: number; y: number },
  blockers: readonly RoomPartObstacle[],
): { at: { x: number; y: number }; hit: RoomPartObstacle | null } {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy);
  if (len === 0 || blockers.length === 0) return { at: to, hit: null };
  const at = (t: number) => ({ x: from.x + dx * t, y: from.y + dy * t });
  const shapeAt = (t: number) => {
    const p = at(t);
    return placeAt(s, p.x, p.y);
  };
  const { hx, hy } = halfOf(s);
  let thinnest = 2 * Math.min(hx, hy);
  for (const b of blockers) {
    const h = halfOf(b.shape);
    thinnest = Math.min(thinnest, 2 * Math.min(h.hx, h.hy));
  }
  const step = Math.max(0.005, thinnest / 2);
  const n = Math.min(20000, Math.max(1, Math.ceil(len / step)));
  let lo = 0;
  let hi = -1;
  let hit: RoomPartObstacle | null = null;
  for (let i = 1; i <= n; i++) {
    const h = firstHit(shapeAt(i / n), blockers);
    if (h) {
      hi = i / n;
      hit = h;
      break;
    }
    lo = i / n;
  }
  if (hi < 0) return { at: to, hit: null };
  while ((hi - lo) * len > CONTACT_TOL_M) {
    const mid = (lo + hi) / 2;
    const h = firstHit(shapeAt(mid), blockers);
    if (h) {
      hi = mid;
      hit = h;
    } else lo = mid;
  }
  return { at: at(lo), hit };
}

// ── Move ────────────────────────────────────────────────────────────────────

/**
 * 🧱 THE RULE FOR A MOVE. `part` is where the part stands now; `to` is where the hand puts its centre (metres).
 * Returns the nearest place it is allowed to be:
 *   1. the walls: the room under `to` (`roomForCentre`), and the part slid inside it, flush on the wall it was pushed
 *      into;
 *   2. the other parts: it travels from where it stands towards that place and stops at the first part it touches,
 *      then slides along that part's edge for the rest of the way (so dragging a stage along the bar's side still
 *      moves it). A part never ends up overlapping one it did not overlap before.
 * A board with no room size (the free board) has no walls and no metres: the part goes where the hand puts it.
 */
export function movePartInside(
  rooms: VenueRooms,
  others: readonly RoomPartObstacle[],
  part: ShapeM,
  to: { x: number; y: number },
): RoomPartResult {
  if (!hasWalls(rooms)) return { shape: placeAt(part, to.x, to.y), stop: null, partId: null };
  const asked = placeAt(part, to.x, to.y);
  const walled = slideInto(asked, roomForCentre(rooms, to.x, to.y));
  const target = centreOfShape(walled);
  const wallStopped = Math.abs(target.x - to.x) > TOUCH_EPS_M || Math.abs(target.y - to.y) > TOUCH_EPS_M;
  // A part it already overlaps (an old plan) is passed through: it can always be dragged out.
  const blockers = others.filter((o) => !partsOverlap(part, o.shape));
  const from = centreOfShape(part);

  const straight = sweep(part, from, target, blockers);
  if (!straight.hit) return { shape: walled, stop: wallStopped ? 'wall' : null, partId: null };

  // Stopped by a part: slide along its edge for what is left, across then down, or down then across — whichever ends
  // nearer where the hand is (across first on a tie).
  const slide = (first: 'x' | 'y') => {
    let p = straight.at;
    let hit: RoomPartObstacle | null = straight.hit;
    for (const axis of first === 'x' ? (['x', 'y'] as const) : (['y', 'x'] as const)) {
      const goal = axis === 'x' ? { x: target.x, y: p.y } : { x: p.x, y: target.y };
      const r = sweep(part, p, goal, blockers);
      p = r.at;
      if (r.hit) hit = r.hit;
    }
    return { p, hit, gap: Math.hypot(target.x - p.x, target.y - p.y) };
  };
  const a = slide('x');
  const b = slide('y');
  const best = b.gap < a.gap - CONTACT_TOL_M ? b : a;
  const reached = best.gap <= CONTACT_TOL_M;
  let shape = reached ? walled : placeAt(part, best.p.x, best.p.y);
  // The path ran outside every room (a foyer docked off to one side) and stopped there: go where it was asked if that
  // is free, else stay where it stood. Never left outside the walls.
  if (!insideSomeRoom(rooms, shape)) shape = firstHit(walled, blockers) ? part : walled;
  const stoppedByPart = !reached && shape !== walled;
  return {
    shape,
    stop: stoppedByPart ? 'part' : wallStopped ? 'wall' : null,
    partId: stoppedByPart ? (best.hit?.id ?? straight.hit.id) : null,
  };
}

// ── Resize ──────────────────────────────────────────────────────────────────

/**
 * How a resize holds the part:
 *   · 'centre'   — it grows about its centre (the ½ m counters, a typed size, a round floor's "Across"); against a wall
 *                  it stops at that wall and grows the other way, the way a booth already slides inward as it grows
 *                  (`keepPartInRoom`);
 *   · 'top-left' — the top-left corner stays put and the bottom-right one follows the hand (the stage and dance floor's
 *                  corner grip, `resizeFromCorner`).
 */
export type ResizeAnchor = 'centre' | 'top-left';

/**
 * 🧱 THE RULE FOR A RESIZE. `part` is the part as it stands; `to` the size the hand asks for, in metres (`w` across,
 * `l` down; a round part is `w` across and `l` is not read). Returns the nearest size it is allowed to have: it grows
 * until a wall or another part stops it, and no further. Across is settled first, then down, so a part that may not
 * get wider can still get longer. Shrinking is never refused. Bigger than its room: it stops at the room's size.
 * The size that comes back is exact (it may land between ½ m steps); a ½ m counter rounds it down with `halfM`.
 */
export function resizePartInside(
  rooms: VenueRooms,
  others: readonly RoomPartObstacle[],
  part: ShapeM,
  to: { w: number; l: number },
  anchor: ResizeAnchor = 'centre',
): RoomPartResult {
  const c0 = centreOfShape(part);
  const R = roomForCentre(rooms, c0.x, c0.y);
  const walls = hasWalls(rooms);
  const blockers = walls ? others.filter((o) => !partsOverlap(part, o.shape)) : [];
  let stop: RoomPartStop = { stop: null, partId: null };

  const build = (w: number, l: number): ShapeM => {
    if (part.kind === 'circle') {
      const s: ShapeM = { kind: 'circle', cx: c0.x, cy: c0.y, r: w / 2 };
      return walls ? slideInto(s, R) : s;
    }
    if (anchor === 'top-left') return { kind: 'rect', x: part.x, y: part.y, w, h: l };
    const s: ShapeM = { kind: 'rect', x: c0.x - w / 2, y: c0.y - l / 2, w, h: l };
    return walls ? slideInto(s, R) : s;
  };
  /** The largest size between `from` and `want` (one side) that hits no part; `want` capped at the wall first. */
  const settle = (from: number, want: number, wallMax: number, at: (v: number) => ShapeM): number => {
    if (want <= from) return want; // shrinking is never refused
    let goal = want;
    if (walls && goal > wallMax + TOUCH_EPS_M) {
      goal = Math.max(from, wallMax);
      if (goal < want) stop = { stop: 'wall', partId: null };
    }
    if (goal <= from || blockers.length === 0) return goal;
    const hitAt = (v: number) => firstHit(at(v), blockers);
    if (!hitAt(goal)) return goal;
    // Grow in small steps (no thinner than the thinnest part, so it never jumps a thin one), then halve to the contact.
    let thinnest = Infinity;
    for (const b of blockers) {
      const h = halfOf(b.shape);
      thinnest = Math.min(thinnest, 2 * Math.min(h.hx, h.hy));
    }
    const step = Math.max(0.005, thinnest / 2);
    const n = Math.min(20000, Math.max(1, Math.ceil((goal - from) / step)));
    let lo = from;
    let hi = goal;
    let hit = hitAt(goal);
    for (let i = 1; i <= n; i++) {
      const v = from + ((goal - from) * i) / n;
      const h = hitAt(v);
      if (h) {
        hi = v;
        hit = h;
        break;
      }
      lo = v;
    }
    while (hi - lo > CONTACT_TOL_M) {
      const mid = (lo + hi) / 2;
      const h = hitAt(mid);
      if (h) {
        hi = mid;
        hit = h;
      } else lo = mid;
    }
    stop = { stop: 'part', partId: hit?.id ?? null };
    return lo;
  };

  if (part.kind === 'circle') {
    // A round part always grows about its centre (it has no corner to hold), up to the room's narrower side.
    const d = settle(2 * part.r, Math.max(0, to.w), Math.min(R.w, R.h), (v) => build(v, v));
    return { shape: build(d, d), ...stop };
  }
  const wallMaxW = anchor === 'top-left' ? R.x + R.w - part.x : R.w;
  const wallMaxL = anchor === 'top-left' ? R.y + R.h - part.y : R.h;
  const w = settle(part.w, Math.max(0, to.w), wallMaxW, (v) => build(v, part.h));
  const l = settle(part.h, Math.max(0, to.l), wallMaxL, (v) => build(w, v));
  return { shape: build(w, l), ...stop };
}

// ── From the editor's zones ─────────────────────────────────────────────────

/** Zones that are not parts: the second room is a room a part stands in, and a door's front is a keep-clear for tables. */
const NOT_A_PART = (id: string) => id === 'cocktail' || id.startsWith('door_front-');

/**
 * The other parts, in metres, from the editor's no-table zones (`zonesFor`: px on the canvas, centre + size, a round
 * one checked as the circle inside its box). It already holds every part with a floor — the stage, the dance floor,
 * booths, sized signs and speakers, standing tables, tunnels — and never the truss. The moving part (`movingId`), the
 * second room and the door fronts are left out. Needs the room's scale (`pxPerMeter`); a free board has none.
 */
export function obstaclesFromZones(zones: readonly OracleZone[], pxPerMeter: number, movingId: string): RoomPartObstacle[] {
  if (!(pxPerMeter > 0)) return [];
  const out: RoomPartObstacle[] = [];
  for (const z of zones) {
    if (z.id === movingId || NOT_A_PART(z.id)) continue;
    const cx = z.x / pxPerMeter;
    const cy = z.y / pxPerMeter;
    const w = z.w / pxPerMeter;
    const h = z.h / pxPerMeter;
    out.push({
      id: z.id,
      shape: z.round ? { kind: 'circle', cx, cy, r: Math.min(w, h) / 2 } : { kind: 'rect', x: cx - w / 2, y: cy - h / 2, w, h },
    });
  }
  return out;
}

// ── The editor's units: percent of the hall canvas ──────────────────────────

/** Where the rule lets a part stand, as the editor stores it: its centre in percent of the hall canvas. */
export type PartPlacePct = { x: number; y: number } & RoomPartStop;
/** The size the rule lets a part have: its centre in percent, its size in metres (`l` = `w` for a round part). */
export type PartSizePct = { x: number; y: number; w: number; l: number } & RoomPartStop;

/** The part itself and every other part, in metres, from the editor's zones; null when it has no floor there. */
function partAndOthers(
  rooms: VenueRooms,
  zones: readonly OracleZone[],
  pxPerMeter: number,
  zoneId: string,
): { part: ShapeM; others: RoomPartObstacle[] } | null {
  if (!(pxPerMeter > 0) || !hasWalls(rooms)) return null;
  const self = zones.find((z) => z.id === zoneId);
  if (!self || NOT_A_PART(zoneId)) return null;
  const part = obstaclesFromZones([self], pxPerMeter, '')[0]?.shape;
  return part ? { part, others: obstaclesFromZones(zones, pxPerMeter, zoneId) } : null;
}

/**
 * 🧱 THE RULE FOR A DRAG, in the editor's units. `zones` are the editor's no-table zones (`zonesFor`) drawn on a canvas
 * of the room's own size (`box × pxPerMeter`), `zoneId` the dragged part's own zone, `to` where the hand puts its centre
 * (percent). Returns where it may stand, or null when the rule has nothing to say (a free board, or a part with no
 * floor such as an unsized sign): the caller then keeps its own clamp.
 */
export function dragPartPct(
  rooms: VenueRooms,
  zones: readonly OracleZone[],
  pxPerMeter: number,
  zoneId: string,
  to: { x: number; y: number },
): PartPlacePct | null {
  const at = partAndOthers(rooms, zones, pxPerMeter, zoneId);
  if (!at) return null;
  const { w: W, d: D } = rooms.box;
  const r = movePartInside(rooms, at.others, at.part, { x: (to.x / 100) * W, y: (to.y / 100) * D });
  const c = centreOfShape(r.shape);
  return { x: (c.x / W) * 100, y: (c.y / D) * 100, stop: r.stop, partId: r.partId };
}

/**
 * 🧱 THE RULE FOR A RESIZE, in the editor's units: `to` is the size the hand asks for in metres. Returns the centre the
 * part ends at (percent; a 'centre' resize may slide it off a wall) and the size it may have, or null as `dragPartPct`.
 */
export function resizePartPct(
  rooms: VenueRooms,
  zones: readonly OracleZone[],
  pxPerMeter: number,
  zoneId: string,
  to: { w: number; l: number },
  anchor: ResizeAnchor = 'centre',
): PartSizePct | null {
  const at = partAndOthers(rooms, zones, pxPerMeter, zoneId);
  if (!at) return null;
  const { w: W, d: D } = rooms.box;
  const r = resizePartInside(rooms, at.others, at.part, to, anchor);
  const c = centreOfShape(r.shape);
  const w = r.shape.kind === 'circle' ? 2 * r.shape.r : r.shape.w;
  const l = r.shape.kind === 'circle' ? 2 * r.shape.r : r.shape.h;
  return { x: (c.x / W) * 100, y: (c.y / D) * 100, w, l, stop: r.stop, partId: r.partId };
}
