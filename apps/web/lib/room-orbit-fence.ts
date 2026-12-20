/**
 * 🧭 THE 3D ROOM SLIDES, INSIDE ITS FENCE (owner, 20 Dec 2026, on an iPhone: *"3d is the one not zooming properly and
 * cannot navigate around"*, then picked *"Two fingers also slide"*). It supersedes the 10 Dec "just rotatable" ruling
 * for the two-finger drag only: one finger still turns the room, two fingers pinch to zoom AND drag to slide the view
 * along the floor, like a map. The point the camera looks at never leaves the tables' own box (`contentBounds`), so the
 * room can never be slid off the screen.
 *
 * `fenceTarget` returns how far the look-at point must move back to stand inside the box (0, 0 when it already does).
 * The camera moves by the same amount, so the view slides back without turning.
 */
export type FenceBox = { minX: number; maxX: number; minZ: number; maxZ: number };

export function fenceTarget(target: { x: number; z: number }, box: FenceBox): { dx: number; dz: number } {
  const x = Math.min(box.maxX, Math.max(box.minX, target.x));
  const z = Math.min(box.maxZ, Math.max(box.minZ, target.z));
  return { dx: x - target.x || 0, dz: z - target.z || 0 };
}
