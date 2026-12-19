/**
 * 🏷 THE ROOM'S NAME IS NEVER UNDER THE 2D | 3D | GRID SWITCH (QA walk, 16 Dec 2026). The room's name and size are
 * written in the room's top-left corner, inside the plan (they pan and zoom with it); the switch floats at the top left
 * of the plan's frame. On a wide screen the room is centred, and at 1280–1440 its corner stood right under the switch:
 * "Your room · 34 × 24 m" was half covered. When the two meet, the name steps clear by the shorter way — along the wall
 * or down from it — and stays where it is otherwise (a phone, where the room starts lower, is unchanged).
 *
 * Pure: boxes on the screen in, a step on the screen out (the editor turns it into the plan's own scale).
 * 🔒 lib/the-room-name-clears-the-look-switch.test.ts
 */
export type ScreenBox = { left: number; top: number; right: number; bottom: number };

export const ROOM_NAME_GAP_PX = 6;

export function roomNameStep(name: ScreenBox, over: ScreenBox | null | undefined, gap: number = ROOM_NAME_GAP_PX): { x: number; y: number } {
  if (!over || over.right <= over.left || over.bottom <= over.top) return { x: 0, y: 0 };
  const meets = name.left < over.right + gap && name.right > over.left - gap && name.top < over.bottom + gap && name.bottom > over.top - gap;
  if (!meets) return { x: 0, y: 0 };
  const along = over.right + gap - name.left;
  const down = over.bottom + gap - name.top;
  return along <= down ? { x: Math.ceil(along), y: 0 } : { x: 0, y: Math.ceil(down) };
}
