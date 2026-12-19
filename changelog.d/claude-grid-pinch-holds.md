## 2026-12-20 · fix(seat plan): a pinch on the 2D plan stays where the fingers leave it on an iPhone

Owner, on a phone: "when i try to zoom in, it shows and zooms a bit but retracts back … like snapping back to a
specific position only."

- The 2D plan was the one place the app let WebKit's pinch gesture through (`data-allow-zoom`, so `<ZoomGuard/>`
  skipped it). iOS ignores `touch-action` for a deliberate pinch, so the plan's `touch-none` never stopped that
  gesture becoming the PAGE's zoom. The page's zoom took the pinch over and sprang back.
- The plan's canvas now cancels `gesturestart` and `gesturechange` itself and no longer wears `data-allow-zoom`.
  Cancelling a WebKit gesture never stops the fingers' pointer events, so the plan's own pinch still runs.
- A Mac trackpad in Safari pinches with a gesture, never a wheel, and now zooms the plan about the pointer. This
  happens only when no finger is on the plan, so a phone's two fingers are zoomed once (`lib/plan-pinch.ts`).
- Checked in Chrome at phone size: the 2D plan's pinch logic and the Grid's both hold their zoom after the fingers
  lift, so the fault was iOS's own gesture and not the plan's arithmetic. This could not be measured on an iPhone
  from here because the simulator is not set up yet. Held by `lib/the-plan-pinch-is-the-plans-own.test.ts`, which
  fails if the canvas wears `data-allow-zoom` again or the gesture can zoom while a finger is down.
- The guest's read-only floor plan (`your-seat-styles.tsx`) still hands pinch to the browser. The comments in
  `zoom-guard.tsx`, `layout.tsx` and `globals.css` now say that, not that the editor is the exception.

SPEC IMPACT: None.
