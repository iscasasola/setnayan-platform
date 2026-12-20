## 2026-12-20 · fix(seating): the 3D room cancels a two-finger touch, so iOS's own pinch no longer fights the orbit's zoom

On an iPhone the seat plan's 3D view did not zoom properly: iOS starts its own pinch from the raw touches, which the
orbit's `touch-action: none` does not stop, and it fought OrbitControls' two-finger zoom. The room's wrapper now cancels
every `touchstart` / `touchmove` of two or more fingers (non-passive), as the 2D plan (#9146) and the Grid do; pointer
events still reach the orbit. One finger is untouched, so a tap still picks and a drag still turns the room.
Held by `lib/the-plan-pinch-is-the-plans-own.test.ts` test 5.

SPEC IMPACT: None

## 2026-12-20 · feat(seating): two fingers slide the 3D room, inside a fence

Owner, 20 Dec 2026, on an iPhone: *"cannot navigate around"*, then chose "Two fingers also slide". It supersedes the
10 Dec "just rotatable" ruling (DECISION_LOG 13cee0bf) for the two-finger drag only. One finger still turns the room; two
fingers now pinch to zoom AND drag to slide the view along the floor (`TOUCH.DOLLY_PAN`, `screenSpacePanning={false}`).
`OrbitFence` holds the look-at point on the tables' box (`lib/room-orbit-fence.ts` `fenceTarget`), moving the camera
with it, so the room never slides off the screen. A new composition (Build ↔ Play) re-centres the view. The mouse is
unchanged. Held by `seating/lab/the-3d-room-only-turns.test.ts`.

SPEC IMPACT: DECISION_LOG row added (supersedes 13cee0bf for the two-finger drag).
