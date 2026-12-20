## 2026-12-20 · fix(seating): a two-finger touch on the 2D plan is cancelled, so iOS's own pinch no longer fights the plan's

On an iPhone the 2D seat plan still shook and was pushed back on a pinch after #9136 cancelled WebKit's `gesture*`
events: iOS also starts its own pinch from the raw touches, which the canvas's `touch-none` does not stop. The canvas now
cancels every `touchstart` / `touchmove` of two or more fingers (non-passive), as the Grid already did; the pointer
events still arrive, so the plan's own pinch runs alone. One finger is never cancelled, so taps and pans are unchanged.
`lib/plan-pinch.ts` `planTouchIsPinch`, held by `lib/the-plan-pinch-is-the-plans-own.test.ts`.

SPEC IMPACT: None
