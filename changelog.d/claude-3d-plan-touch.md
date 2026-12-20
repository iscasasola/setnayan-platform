## 2026-12-20 · fix(seating): the 3D room cancels a two-finger touch, so iOS's own pinch no longer fights the orbit's zoom

On an iPhone the seat plan's 3D view did not zoom properly: iOS starts its own pinch from the raw touches, which the
orbit's `touch-action: none` does not stop, and it fought OrbitControls' two-finger zoom. The room's wrapper now cancels
every `touchstart` / `touchmove` of two or more fingers (non-passive), as the 2D plan (#9146) and the Grid do; pointer
events still reach the orbit. One finger is untouched, so a tap still picks and a drag still turns the room.
Held by `lib/the-plan-pinch-is-the-plans-own.test.ts` test 5.

SPEC IMPACT: None
