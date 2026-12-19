/**
 * Two rules for how the 3D room is seen (owner, 17 Dec 2026: "the 3d still has the black ceiling? remove it if the
 * view is covering the 3d plan. but when on perspective it should show"). Pure, so the test runs them with numbers.
 * 🔒 lib/the-3d-ceiling-is-seen-from-inside.test.ts
 */

type Room = { w: number; d: number };
type Point = { x: number; y: number; z: number };

/** 🏛 A ceiling is there only for a camera standing INSIDE the room's box (a seat's eye, a walk), under the roof line.
 *  From anywhere else (the overview, a low orbit, the 2D → 3D glide) it would be a dark lid over the tables. */
export function ceilingShows(camera: Point, room: Room, height: number): boolean {
  return Math.abs(camera.x) < room.w / 2 && Math.abs(camera.z) < room.d / 2 && camera.y < height;
}

/** 🌫 The overview's haze starts past the room's far side from wherever the camera is (`distance` to the room's centre),
 *  so no zoom ever fogs the tables out; only what lies beyond the room fades. */
export function overviewFogRange(distance: number, room: Room): { near: number; far: number } {
  // Half the floor's diagonal: the farthest any corner can be from the room's centre.
  const near = distance + Math.hypot(room.w, room.d) / 2;
  return { near, far: near + Math.max(room.w, room.d) * 2 };
}
