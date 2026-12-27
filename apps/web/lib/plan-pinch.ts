/**
 * 🤏 WebKit's own pinch, on the 2D seat plan (owner, 17 Dec 2026, on a phone: "when i try to zoom in, it shows and
 * zooms a bit but retracts back … like snapping back to a specific position only").
 *
 * Safari and the iPhone app send a pinch twice: as the fingers (pointer events — the plan's own pinch) and as WebKit's
 * `gesturestart` / `gesturechange`, which is the PAGE's zoom. iOS ignores `touch-action` for a deliberate pinch
 * (globals.css, `zoom-guard.tsx`), so the plan's `touch-none` never stopped it — and the plan was the one place the app
 * let WebKit's gesture through (`data-allow-zoom`). The page's zoom took the pinch over: the plan zoomed a little,
 * the fingers were cancelled, and the page's zoom sprang back.
 *
 * Now the plan cancels WebKit's gesture itself, always. It zooms from the gesture only when no finger is on the plan —
 * a Mac trackpad in Safari, whose pinch is a gesture and never a wheel — so two fingers are zoomed once, by the pointers.
 */
export function planGestureStep(lastScale: number, scale: number, fingersDown: number): number | null {
  if (fingersDown > 0 || !(scale > 0) || !(lastScale > 0)) return null;
  return scale / lastScale;
}

/**
 * 🤏 …AND THE FINGERS THEMSELVES (owner, 20 Dec 2026, after the gesture was cancelled: *"Still snaps back"* · *"it is
 * shaking trying to zoom but is pushing back still"*). Cancelling WebKit's `gesture*` was not enough on an iPhone: iOS
 * also starts its own pinch from the raw touches, and the plan's `touch-none` does not stop it. Two zooms ran at once —
 * the plan's, from the pointers, and iOS's, which bounced back — so the plan shook and was pushed back. The Grid never
 * did this: it cancels a two-finger `touchmove` itself (`seat-room-grid.tsx`). The plan now does the same, for every
 * touch of two or more fingers. One finger is never cancelled, so a tap still clicks and a pan still pans.
 */
export function planTouchIsPinch(touches: number): boolean {
  return touches >= 2;
}

/** Where a read-only picture stands in its frame: how much larger (`k`), and how far its corner is moved, in px. */
export type PictureView = { k: number; x: number; y: number };
export const WHOLE_PICTURE: PictureView = { k: 1, x: 0, y: 0 };
const CLOSEST = 4;

/**
 * 🤏 A guest's read-only floor plan (`pinch-picture.tsx`): two fingers bring it closer about the point between them and
 * carry it along; one finger moves a plan that is already close. It never leaves its frame, and never gets smaller than it.
 */
export function pictureStep(
  view: PictureView,
  from: { x: number; y: number; apart: number },
  to: { x: number; y: number; apart: number },
  frame: { w: number; h: number },
): PictureView {
  const grow = from.apart > 0 && to.apart > 0 ? to.apart / from.apart : 1;
  const k = Math.min(CLOSEST, Math.max(1, view.k * grow));
  const keep = (at: number, was: number, now: number, size: number) =>
    Math.min(0, Math.max(size * (1 - k), now - ((was - at) * k) / view.k));
  return { k, x: keep(view.x, from.x, to.x, frame.w) + 0, y: keep(view.y, from.y, to.y, frame.h) + 0 };
}
