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
import { tunnelRect, type RectM, type Tunnel, type VenueDoor, type VenueRooms } from './venue-parts';

/** Overlaps under a centimetre are a shared edge, not an overlap (two tunnels may stand side by side). */
const EDGE_M = 0.01;

/** Do two metre rectangles share floor (more than an edge)? */
export function rectsOverlapM(a: RectM, b: RectM): boolean {
  return a.x < b.x + b.w - EDGE_M && b.x < a.x + a.w - EDGE_M && a.y < b.y + b.h - EDGE_M && b.y < a.y + a.h - EDGE_M;
}

function rectOf(rooms: VenueRooms, doors: readonly VenueDoor[], t: Tunnel): RectM | null {
  const door = doors.find((d) => d.id === t.doorId);
  return door ? tunnelRect(rooms, door, t) : null;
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
