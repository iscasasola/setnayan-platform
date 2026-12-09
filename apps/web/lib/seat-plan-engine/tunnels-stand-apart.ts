/**
 * 🚇 TWO TUNNELS NEVER STAND ON EACH OTHER (review of #8829, 7 Dec 2026).
 *
 * Add › Tunnel with no free Main door stands a new door at the open wall spot with the most clear floor (owner 6 Dec
 * 2026: *"if there are no doors add a tunnel on an open space"*). "Clear" was tested against the tables only, so the
 * floor in front of an existing tunnel counted as clear: on a 42.93 × 14.7 m hall whose one Main door, mid bottom wall,
 * already had its 3 m tunnel (x 19.96–22.96 m), the first free spot (bottom, 45.3 %) got a tunnel at x 17.95–20.95 m —
 * the two overlapped by 0.98 m and the plan saved them so.
 *
 * Here a tunnel's floor is taken floor for every other tunnel: the new one is shortened or moved on, and a change that
 * would make two tunnels overlap (a door slid along its wall, a tunnel widened) is refused. Pure; metres.
 */
import {
  floorPieceOf,
  shapeAtPct,
  tunnelAlongOf,
  tunnelPlaceOf,
  tunnelSizeProblem,
  type RectM,
  type ShapeM,
  type StandingTable,
  type Tunnel,
  type TunnelAlong,
  type VenueDoor,
  type VenueRooms,
} from './venue-parts';

/** Overlaps under a centimetre are a shared edge, not an overlap (two tunnels may stand side by side). */
const EDGE_M = 0.01;

/** Do two metre rectangles share floor (more than an edge)? */
export function rectsOverlapM(a: RectM, b: RectM): boolean {
  return a.x < b.x + b.w - EDGE_M && b.x < a.x + a.w - EDGE_M && a.y < b.y + b.h - EDGE_M && b.y < a.y + a.h - EDGE_M;
}

function rectOf(rooms: VenueRooms, doors: readonly VenueDoor[], t: Tunnel): RectM | null {
  return tunnelPlaceOf(rooms, doors, t)?.rect ?? null;
}

/** The other tunnel whose floor `t` would stand on (with `doors` as they would be), or null. */
export function tunnelOnTunnel(rooms: VenueRooms, doors: readonly VenueDoor[], tunnels: readonly Tunnel[], t: Tunnel): Tunnel | null {
  const r = rectOf(rooms, doors, t);
  if (!r) return null;
  for (const o of tunnels) {
    if (o.id === t.id) continue;
    const or = rectOf(rooms, doors, o);
    if (or && rectsOverlapM(r, or)) return o;
  }
  return null;
}

/**
 * A change of the parts that makes two tunnels overlap — the first pair that overlaps in `next` but did not in `was`,
 * or null. Two that already overlapped before (an older plan) are left alone: the change did not make them.
 */
export function newTunnelOverlap(
  rooms: VenueRooms,
  was: { doors: readonly VenueDoor[]; tunnels: readonly Tunnel[] },
  next: { doors: readonly VenueDoor[]; tunnels: readonly Tunnel[] },
): [Tunnel, Tunnel] | null {
  const overlapped = (s: typeof was, a: Tunnel, b: Tunnel): boolean => {
    const ra = rectOf(rooms, s.doors, a);
    const rb = rectOf(rooms, s.doors, b);
    return !!ra && !!rb && rectsOverlapM(ra, rb);
  };
  const ts = next.tunnels;
  for (let i = 0; i < ts.length; i++) {
    for (let j = i + 1; j < ts.length; j++) {
      const a = ts[i]!;
      const b = ts[j]!;
      if (!overlapped(next, a, b)) continue;
      const a0 = was.tunnels.find((t) => t.id === a.id);
      const b0 = was.tunnels.find((t) => t.id === b.id);
      if (a0 && b0 && overlapped(was, a0, b0)) continue;
      return [a, b];
    }
  }
  return null;
}

// ── 🚇 Dragging a tunnel (owner 8 Dec 2026) ─────────────────────────────────
//
// *"the tunnel doesn't move it needs to snap to doors. or free move to a space"* — and, on review, *"the location of the
// tunnel is correct. the control to move it is wrong"* ("Outside only"): a door catches a dragged tunnel and it stands
// there as tunnels always stand (its own `side`, untouched); let go away from every door it stays where it was dropped.

/**
 * How near a door's spot a dragged tunnel's middle must come for the door to catch it, metres. The doors' own drag has
 * no distance (`snapDoor` takes the nearest wall, wherever the press is), so this one is picked: HALF A STANDARD DOOR
 * (`DOOR_WIDTH_M.standard` / 2 = 1 m) past the tunnel's own outline on that door. Over its spot or within a metre of
 * it, it clicks in; a metre and more clear of it, it moves free — a tunnel on a door does not jump off at a nudge.
 */
export const TUNNEL_SNAP_M = 1;

/** Does a tunnel's floor overlap a part's shape (more than an edge)? */
function overlapsShape(r: RectM, s: ShapeM): boolean {
  if (s.kind === 'rect') return rectsOverlapM(r, s);
  const dx = Math.max(r.x - s.cx, 0, s.cx - r.x - r.w);
  const dy = Math.max(r.y - s.cy, 0, s.cy - r.y - r.h);
  return Math.hypot(dx, dy) < s.r - EDGE_M;
}

/** Distance from a point to a rectangle (0 inside it), metres. */
function pointToRectM(px: number, py: number, r: RectM): number {
  return Math.hypot(Math.max(r.x - px, 0, px - r.x - r.w), Math.max(r.y - py, 0, py - r.y - r.h));
}

/** The floor `t` would take that another tunnel or a floor piece already holds, as a reason in the editor's words. */
function takenFloor(rooms: VenueRooms, parts: TunnelDragParts, t: Tunnel, r: RectM): string | null {
  for (const o of parts.tunnels) {
    if (o.id === t.id) continue;
    const or = rectOf(rooms, parts.doors, o);
    if (or && rectsOverlapM(r, or)) return 'That would put one tunnel on another.';
  }
  for (const s of parts.standing) {
    const p = floorPieceOf(s);
    if (overlapsShape(r, shapeAtPct(rooms.box, s.x, s.y, p.w, p.l, p.shape))) return `That would put the tunnel on a ${p.label.toLowerCase()}.`;
  }
  return null;
}

export type TunnelDragParts = { doors: readonly VenueDoor[]; tunnels: readonly Tunnel[]; standing: readonly StandingTable[] };

/**
 * One step of a tunnel's drag: its middle is at (`xPct`, `yPct`) of the canvas. Returns the tunnel there (`next`), or
 * why the step is refused (`refused`, in the editor's words — the drag does not take it, as a door stops at the next
 * door, and the editor says the reason when the tunnel is let go short of the finger):
 *   · a Main door with no other tunnel catches it when the press is within `TUNNEL_SNAP_M` of where the tunnel would
 *     stand on that door — its own side and size, `tunnelSizeProblem` and no taken floor permitting; the nearest such
 *     spot wins;
 *   · otherwise it is FREE there, the way it was walked, at its size — refused if it pokes out of its room (the hall or
 *     the second room) or stands on another tunnel or a floor piece.
 * The tables are checked on the drop, as for a standing table (the editor's `releaseVpart`).
 */
export type TunnelDragStep = { next: Tunnel; refused?: undefined } | { next?: undefined; refused: string };
export function tunnelDragTo(rooms: VenueRooms, parts: TunnelDragParts, t: Tunnel, xPct: number, yPct: number): TunnelDragStep {
  const px = (xPct / 100) * rooms.box.w;
  const py = (yPct / 100) * rooms.box.d;
  let best: { t: Tunnel; d: number } | null = null;
  for (const door of parts.doors) {
    if (door.kind !== 'main') continue;
    if (parts.tunnels.some((o) => o.id !== t.id && o.doorId === door.id)) continue;
    const on: Tunnel = { id: t.id, doorId: door.id, side: t.side, widthM: t.widthM, lengthM: t.lengthM };
    if (tunnelSizeProblem(rooms, door, on)) continue;
    const r = rectOf(rooms, parts.doors, on);
    if (!r || pointToRectM(px, py, r) > TUNNEL_SNAP_M) continue;
    if (takenFloor(rooms, parts, on, r)) continue;
    const d = Math.hypot(px - (r.x + r.w / 2), py - (r.y + r.h / 2));
    if (!best || d < best.d) best = { t: on, d };
  }
  if (best) return { next: best.t };
  // It is walked the way it was: along its door's walk, or a free tunnel's own way.
  const door = t.doorId === null ? null : parts.doors.find((d) => d.id === t.doorId);
  const along: TunnelAlong = door ? tunnelAlongOf(door) : (t.free?.along ?? 'y');
  const free: Tunnel = { id: t.id, doorId: null, side: t.side, widthM: t.widthM, lengthM: t.lengthM, free: { x: xPct, y: yPct, along } };
  const why = tunnelSizeProblem(rooms, undefined, free);
  if (why) return { refused: why };
  const r = rectOf(rooms, parts.doors, free);
  const taken = r ? takenFloor(rooms, parts, free, r) : 'That room is not on the plan.';
  return taken ? { refused: taken } : { next: free };
}
