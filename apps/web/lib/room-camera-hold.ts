/**
 * 🎥 THE 3D ROOM HOLDS STILL (owner, 23 Dec 2026, in the browser: *"it is vibrating"* · *"i cannot move the camera angle
 * as well"*). The room's camera eased back to its opening view whenever its box changed size by a pixel, or the plan's
 * rows were read again. Each time it dropped the angle the person had turned to and parked the orbit for two seconds.
 * On a wide ballroom the opening view also stood further out than the orbit allows, so every ease drifted out and then
 * snapped back in. A box that kept changing size shook, and could not be turned.
 *
 * Now only a new composition (Build ↔ Play, or a room of another size) moves the camera by itself.
 */

/** The point the opening view looks at: the middle of the room, half a metre up. */
export const ROOM_LOOK_AT = { x: 0, y: 0.5, z: 0 } as const;

type P3 = { x: number; y: number; z: number };

/** The opening view, never further out than the orbit's own `maxDistance`: past it the orbit pulls the camera in with a
 *  jerk the moment it takes over. The direction is kept, so the view only stands closer. */
export function restWithinOrbit(rest: P3, maxDistance: number): P3 {
  const dx = rest.x - ROOM_LOOK_AT.x;
  const dy = rest.y - ROOM_LOOK_AT.y;
  const dz = rest.z - ROOM_LOOK_AT.z;
  const dist = Math.hypot(dx, dy, dz);
  if (!(dist > maxDistance) || !(maxDistance > 0)) return { x: rest.x, y: rest.y, z: rest.z };
  const k = maxDistance / dist;
  return { x: ROOM_LOOK_AT.x + dx * k, y: ROOM_LOOK_AT.y + dy * k, z: ROOM_LOOK_AT.z + dz * k };
}

/** How close (m) the camera still counts as standing in the opening view. */
const AT_REST_M = 0.05;

/**
 * What a new box size does to the camera:
 *  · `retarget` — it is still easing: it lands on the opening view for the new shape, without starting again;
 *  · `refit`    — nobody has moved it: it stands in the opening view for the new shape, at once, the orbit never parked;
 *  · `keep`     — the person turned, zoomed or slid it: it is theirs.
 */
export function onRoomResized(s: { easing: boolean; camera: P3; lookAt: P3 | null; rest: P3 }): 'retarget' | 'refit' | 'keep' {
  if (s.easing) return 'retarget';
  const off = (a: P3, b: P3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  const slid = s.lookAt !== null && off(s.lookAt, ROOM_LOOK_AT) > AT_REST_M;
  return slid || off(s.camera, s.rest) > AT_REST_M ? 'keep' : 'refit';
}
